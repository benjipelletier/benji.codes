// Books, a chapter at a time (the owner: "a Genius-style annotated reader…
// personalized to my vocabulary corpus, and the text itself can be
// simplified by an LLM"). A chapter comes in as text or a link, is cut into
// chunks, and is read in an easy version or as written, chunk for chunk
// (lib/books.ts says which levels there are and what each aims for).
//
// It is episodes over again (episodes.ts) and uses the same parts: the
// analyser's splitting and its idea of known (analyse.ts), names read as
// names (lib/names.ts), trouble words (troubleIn), must-words filed as a
// list of the agent's (writeList), a word to the deck as one addition
// (addWords), retellings graded by the app's model (gradeAnswer). The
// agent (Muse) preps and annotates it through agent/books; the easy version
// the agent posts there too, or the app writes on a press (bookrewrite.ts).
//
// Two things the shared measure gets wrong for a novel are put right here
// and only here (episodes, readings and their milestones lean on the shared
// one): names count as known, and so do very common words the owner never
// put in the deck (COMMON).
//
// The text is somebody's book: it is served to the owner only, and the list
// anyone can read holds names and figures.

import type {
  BookChapterListed,
  BookChapterView,
  BookLevelState,
  BookMark,
  BookNoteKind,
  BookProgress,
  BookWordAction,
  Retell,
  TextToken,
} from "@chongfuxi/lib/api";
import {
  LEVELS,
  REWRITTEN,
  TRIES_MAX,
  bandFor,
  chunkText,
  hanCount,
  levelsFor,
  outgrown,
  outside,
  paint,
  paragraphsOf,
  withoutFurniture,
  type Band,
  type BookLevel,
  type BookMode,
  type BookSentence,
  type MarkTier,
  type RewrittenLevel,
  type Span,
} from "@chongfuxi/lib/books";
import type { Dict } from "@chongfuxi/lib/dict";
import { readNames } from "@chongfuxi/lib/names";
import { ensureActivity } from "./activity";
import { addWords } from "./additions";
import { AgentError, MUSE_LIST, writeList } from "./agent";
import { TEXT_MAX, analyse } from "./analyse";
import type { Sql } from "./db";
import { troubleIn } from "./episodes";
import { fetchPage } from "./fetchtext";
import { frequencyOf } from "./frequency";
import { ReadingError, gradeAnswer } from "./reading";
import { hskOf } from "./review";
import { simplified } from "./spotify";

export class BookError extends Error {}

const HAN = /[㐀-鿿]/;
const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const list = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => (x ?? {}) as Record<string, unknown>);
const round3 = (x: number) => Math.round(x * 1000) / 1000;

/** A chapter's Chinese characters, at least and at most: a chapter, not a book. */
const CHARS_MIN = 20;
const CHARS_MAX = 40_000;
/**
 * A word used this often per billion (about the 1,200 commonest: 下午, 回答,
 * 不够) counts as known in a book even when the owner never added it, unless
 * it is one of their trouble words, a word prep ranked, or annotated.
 */
const COMMON = 100_000;
const WORDS_MAX = 400;
const NAMES_MAX = 200;
const QUESTIONS_MAX = 8;
const NOTES_MAX = 600;
/** Must-words filed to learn before reading. */
const TEACH_MAX = 30;
/** Words not known given to the agent. */
const WORDS_FOR_AGENT = 400;
const KINDS: BookNoteKind[] = ["trouble", "slang", "grammar", "culture", "meaning", "chengyu", "plot", "dialect"];
const ACTIONS: BookWordAction[] = ["deck", "bookOnly", "known"];

let ready = false;
/** The book tables, made on first use. */
export async function ensureTables(sql: Sql) {
  if (ready) return;
  await sql`
    create table if not exists chongfuxi_book (
      owner_email text not null,
      id bigint generated always as identity,
      title text not null,
      author text,
      source_url text,
      level int not null default 1,
      mode text not null default 'study',
      repeats boolean not null default false,
      at timestamptz not null default now(),
      primary key (owner_email, id),
      unique (owner_email, title)
    )
  `;
  await sql`
    create table if not exists chongfuxi_book_chapter (
      owner_email text not null,
      id bigint generated always as identity,
      book_id bigint not null,
      idx int not null,
      title text not null,
      source_url text,
      chunks jsonb not null,
      prep jsonb,
      prepped_at timestamptz,
      notes jsonb,
      notes_at timestamptz,
      model text,
      known real,
      at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      primary key (owner_email, id),
      unique (owner_email, book_id, title)
    )
  `;
  // A rewrite of a chapter: a text for each of its chunks (null until written), and how it got there.
  await sql`
    create table if not exists chongfuxi_book_text (
      owner_email text not null,
      chapter_id bigint not null,
      level int not null,
      texts jsonb not null,
      tries int not null default 0,
      by text,
      written real,
      at timestamptz not null default now(),
      primary key (owner_email, chapter_id, level)
    )
  `;
  // How far each level is read, on its own.
  await sql`
    create table if not exists chongfuxi_book_progress (
      owner_email text not null,
      chapter_id bigint not null,
      level int not null,
      read int[] not null default '{}',
      chunk int not null default 0,
      done_at timestamptz,
      times int not null default 0,
      at timestamptz not null default now(),
      primary key (owner_email, chapter_id, level)
    )
  `;
  // What the owner did with a word met in a book: one standing choice a word and book.
  await sql`
    create table if not exists chongfuxi_book_word (
      owner_email text not null,
      book_id bigint not null,
      word text not null,
      action text not null,
      chapter_id bigint not null,
      at timestamptz not null default now(),
      primary key (owner_email, book_id, word)
    )
  `;
  await sql`
    create table if not exists chongfuxi_book_retell (
      owner_email text not null,
      chapter_id bigint not null,
      q int not null,
      at timestamptz not null default now(),
      answer text not null,
      result jsonb not null
    )
  `;
  ready = true;
}

interface PrepWord {
  word: string;
  tier: "must" | "nice" | "skip";
  note: string | null;
  keep: boolean | null;
}
interface Prep {
  words: PrepWord[];
  names: string[];
  questions: Array<{ zh: string; en: string }>;
}
interface Note {
  chunk: number;
  quote: string;
  word: string | null;
  tier: MarkTier;
  kind: BookNoteKind;
  pinyin: string | null;
  gloss: string;
  note: string | null;
  keep: boolean;
}

export interface Row {
  id: number;
  bookId: number;
  book: string;
  author: string | null;
  index: number;
  title: string;
  sourceUrl: string | null;
  chunks: string[];
  prep: Prep | null;
  notes: Note[] | null;
  known: number | null;
  prepped: boolean;
  annotated: boolean;
  at: number;
  updatedAt: number;
  level: number;
  mode: string;
  repeats: boolean;
}

export interface TextRow {
  level: BookLevel;
  texts: Array<string | null>;
  tries: number;
  by: string | null;
  written: number | null;
  at: number;
}

export async function rowOf(sql: Sql, owner: string, id: number): Promise<Row> {
  await ensureTables(sql);
  const [r] = (await sql`
    select c.id::int as id, c.book_id::int as "bookId", b.title as book, b.author, c.idx as index, c.title, c.source_url as "sourceUrl",
      c.chunks, c.prep, c.notes, c.known, c.prepped_at is not null as prepped, c.notes_at is not null as annotated,
      (extract(epoch from c.at) * 1000)::double precision as at, (extract(epoch from c.updated_at) * 1000)::double precision as "updatedAt",
      b.level, b.mode, b.repeats
    from chongfuxi_book_chapter c join chongfuxi_book b on b.owner_email = c.owner_email and b.id = c.book_id
    where c.owner_email = ${owner} and c.id = ${id}
  `) as unknown as Row[];
  if (!r) throw new BookError("No such chapter.");
  return r;
}

export async function textsOf(sql: Sql, owner: string, id: number): Promise<Map<BookLevel, TextRow>> {
  const rows = (await sql`
    select level, texts, tries, by, written, (extract(epoch from at) * 1000)::double precision as at
    from chongfuxi_book_text where owner_email = ${owner} and chapter_id = ${id}
  `) as unknown as TextRow[];
  return new Map(rows.map((r) => [r.level, r]));
}

const progressRows = (sql: Sql, owner: string, id: number | null) =>
  sql`
    select chapter_id::int as chapter, level, read, chunk, times, (extract(epoch from done_at) * 1000)::double precision as "doneAt",
      (extract(epoch from at) * 1000)::double precision as at
    from chongfuxi_book_progress where owner_email = ${owner} and (${id}::bigint is null or chapter_id = ${id})
  ` as unknown as Promise<Array<BookProgress & { chapter: number; level: BookLevel }>>;

const progressBy = (rows: Array<BookProgress & { level: BookLevel }>) =>
  Object.fromEntries(rows.map(({ level, read, chunk, times, doneAt, at }) => [level, { read, chunk, times, doneAt, at }])) as BookChapterListed["progress"];

const listed = (r: Row, levels: BookLevel[], progress: BookChapterListed["progress"]): BookChapterListed => ({
  id: r.id,
  bookId: r.bookId,
  book: r.book,
  author: r.author,
  index: r.index,
  title: r.title,
  chars: r.chunks.reduce((n, c) => n + hanCount(c), 0),
  chunks: r.chunks.length,
  known: r.known,
  prepped: r.prepped,
  annotated: r.annotated,
  levels,
  progress,
  at: r.at,
  updatedAt: r.updatedAt,
});

/** The library: every chapter, by book, names and figures only. */
export async function listBooks(sql: Sql, owner: string): Promise<BookChapterListed[]> {
  await ensureTables(sql);
  const [rows, texts, progress] = await Promise.all([
    sql`
      select c.id::int as id, c.book_id::int as "bookId", b.title as book, b.author, c.idx as index, c.title, c.source_url as "sourceUrl",
        c.chunks, null as prep, null as notes, c.known, c.prepped_at is not null as prepped, c.notes_at is not null as annotated,
        (extract(epoch from c.at) * 1000)::double precision as at, (extract(epoch from c.updated_at) * 1000)::double precision as "updatedAt",
        b.level, b.mode, b.repeats
      from chongfuxi_book_chapter c join chongfuxi_book b on b.owner_email = c.owner_email and b.id = c.book_id
      where c.owner_email = ${owner} order by b.at desc, b.id desc, c.idx, c.id
    ` as unknown as Promise<Row[]>,
    sql`
      select chapter_id::int as chapter, level from chongfuxi_book_text
      where owner_email = ${owner} and not (texts @> 'null'::jsonb)
    ` as unknown as Promise<Array<{ chapter: number; level: BookLevel }>>,
    progressRows(sql, owner, null),
  ]);
  return rows.map((r) =>
    listed(
      r,
      LEVELS.filter((l) => l === 3 || texts.some((t) => t.chapter === r.id && t.level === l)),
      progressBy(progress.filter((p) => p.chapter === r.id)),
    ),
  );
}

/** Traditional text made simplified, as the corpus is; simplified text is left exactly as written. */
function toSimplified(text: string): string {
  const s = simplified(text);
  if (s === text) return text;
  const a = [...text];
  const b = [...s];
  const changed = a.filter((c, i) => c !== b[i]).length;
  return changed > hanCount(text) * 0.02 ? s : text;
}

/**
 * A chapter brought in: { title (the book's), chapterTitle, text or
 * sourceUrl, author?, index?, replace? }. With no text the link is fetched
 * and the site's own lines dropped. The same chapter again is the same
 * chapter; with another text it needs `replace`, which starts it over (its
 * rewrites, notes and progress were about the old text).
 */
export async function writeChapter(sql: Sql, owner: string, dict: Dict, input: Record<string, unknown>) {
  await ensureTables(sql);
  const book = str(input.title, 60);
  if (!book) throw new AgentError("Which book? Give its title.");
  const sourceUrl = str(input.sourceUrl, 500) || null;
  if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) throw new AgentError("sourceUrl must be an http or https link.");
  let raw = typeof input.text === "string" ? input.text : "";
  let title = str(input.chapterTitle, 60);
  let text: string;
  if (HAN.test(raw)) text = paragraphsOf(raw).join("\n");
  else {
    if (!sourceUrl) throw new AgentError("Give the chapter's text, or a link to it.");
    const page = await fetchPage(sourceUrl, { prose: true });
    raw = page.text;
    title ||= str((page.title ?? "").split(/[_|｜\-–—]/)[0], 60);
    text = withoutFurniture(raw, title || page.title);
  }
  if (!title) throw new AgentError("Which chapter? Give chapterTitle.");
  text = toSimplified(text);
  const chars = hanCount(text);
  if (chars < CHARS_MIN) throw new AgentError("There is hardly any Chinese in that.");
  if (chars > CHARS_MAX || text.length > TEXT_MAX) throw new AgentError(`That is ${chars.toLocaleString("en-US")} characters: a chapter can have ${CHARS_MAX.toLocaleString("en-US")}. Bring it in in parts.`);
  const chunks = chunkText(text);

  const [b] = (await sql`
    insert into chongfuxi_book (owner_email, title, author, source_url) values (${owner}, ${book}, ${str(input.author, 60) || null}, ${sourceUrl})
    on conflict (owner_email, title) do update set author = coalesce(excluded.author, chongfuxi_book.author)
    returning id::int as id
  `) as unknown as Array<{ id: number }>;
  const [was] = (await sql`
    select id::int as id, chunks from chongfuxi_book_chapter where owner_email = ${owner} and book_id = ${b.id} and title = ${title}
  `) as unknown as Array<{ id: number; chunks: string[] }>;
  let id: number;
  if (was && was.chunks.join("\n") === chunks.join("\n")) id = was.id;
  else if (was) {
    if (input.replace !== true) throw new AgentError(`《${book}》 already has ${title}, with another text. Replacing it starts it over.`);
    id = was.id;
    await sql.transaction([
      sql`
        update chongfuxi_book_chapter set chunks = ${JSON.stringify(chunks)}::jsonb, source_url = coalesce(${sourceUrl}, source_url),
          prep = null, prepped_at = null, notes = null, notes_at = null, known = null, updated_at = now()
        where owner_email = ${owner} and id = ${id}
      `,
      sql`delete from chongfuxi_book_text where owner_email = ${owner} and chapter_id = ${id}`,
      sql`delete from chongfuxi_book_progress where owner_email = ${owner} and chapter_id = ${id}`,
      sql`delete from chongfuxi_book_retell where owner_email = ${owner} and chapter_id = ${id}`,
    ]);
  } else {
    const at = typeof input.index === "number" && Number.isInteger(input.index) && input.index >= 0 ? input.index : null;
    const [c] = (await sql`
      insert into chongfuxi_book_chapter (owner_email, book_id, idx, title, source_url, chunks)
      values (${owner}, ${b.id}, coalesce(${at}::int, (select coalesce(max(idx), 0) + 1 from chongfuxi_book_chapter where owner_email = ${owner} and book_id = ${b.id})),
        ${title}, ${sourceUrl}, ${JSON.stringify(chunks)}::jsonb)
      returning id::int as id
    `) as unknown as Array<{ id: number }>;
    id = c.id;
  }
  const r = await rowOf(sql, owner, id);
  const m = await measureChapter(sql, owner, dict, r, new Map());
  await sql`update chongfuxi_book_chapter set known = ${round3(m.share(3))} where owner_email = ${owner} and id = ${id}`;
  return { id, bookId: b.id, book, chapter: title, chunks: chunks.length, chars, known: round3(m.share(3)), rawKnown: round3(m.rawKnown) };
}

/** The owner's choices about words met in books: in this one, and "known already" in any. */
async function actionsOf(sql: Sql, owner: string, bookId: number) {
  const rows = (await sql`
    select book_id::int as book, word, action, chapter_id::int as chapter from chongfuxi_book_word
    where owner_email = ${owner} and (book_id = ${bookId} or action = 'known')
  `) as unknown as Array<{ book: number; word: string; action: BookWordAction; chapter: number }>;
  const here = new Map(rows.filter((r) => r.book === bookId).map((r) => [r.word, { action: r.action, chapter: r.chapter }]));
  return { here, known: new Set(rows.filter((r) => r.action === "known").map((r) => r.word)) };
}

async function inDeck(sql: Sql, owner: string, words: string[]): Promise<Set<string>> {
  if (!words.length) return new Set();
  const rows = (await sql`
    select word from chongfuxi_word where owner_email = ${owner} and status = 'deck' and word = any(${words}::text[])
  `) as unknown as Array<{ word: string }>;
  return new Set(rows.map((x) => x.word));
}

type Count = { words: number; known: number };
/** Stands in for a name while a line is split: a character no text has. */
const MARK = "\ue000";
const shareOf = (c: Count) => (c.words ? c.known / c.words : 1);

/**
 * A chapter's texts against the corpus, the reader's way: split and judged
 * by the analyser, then names known, the words prep and the notes name kept
 * whole, a word the owner chose for this book still being learnt, one they
 * said they know known, and very common words known (COMMON). `texts` are the
 * rewrites to measure beside the original.
 */
export async function measureChapter(sql: Sql, owner: string, dict: Dict, r: Row, texts: Map<BookLevel, Array<string | null>>) {
  const at: Array<{ level: BookLevel; chunk: number; line: string }> = [];
  for (const [level, chunks] of [[3, r.chunks] as [BookLevel, Array<string | null>], ...texts])
    chunks.forEach((c, chunk) => c && paragraphsOf(c).forEach((line) => at.push({ level, chunk, line })));
  // The names and terms the dictionary lacks go to the splitter as one mark each, or it cuts across their
  // ends (顾三平和 as 顾三 + 平和); they come back as whole words.
  const listedNames = r.prep?.names ?? [];
  const whole = [...new Set([...listedNames, ...(r.prep?.words ?? []).filter((w) => w.tier !== "skip" && !dict.has(w.word)).map((w) => w.word)])]
    .filter((w) => hanCount(w) > 1)
    .sort((x, y) => y.length - x.length);
  const cut = whole.length ? new RegExp(whole.map((w) => w.replace(/[^\p{L}\p{N}]/gu, "\\$&")).join("|"), "gu") : null;
  const taken: string[] = [];
  const hide = (line: string) => (cut ? line.replace(cut, (w) => (taken.push(w), MARK)) : line);
  const split = (ls: string[]) => analyse(sql, owner, dict, { text: ls.join("\n"), kind: "paste", title: r.title, url: null });
  const hidden = at.map((x) => hide(x.line));
  const [a, plain] = await Promise.all([split(hidden), taken.length ? split(at.filter((x) => x.level === 3).map((x) => x.line)) : null]);
  let next = 0;
  const shown = (t: TextToken): TextToken[] =>
    t.t.includes(MARK) ? t.t.split(MARK).flatMap((rest, i): TextToken[] => [...(i ? [{ t: taken[next++], k: "known" as const }] : []), ...(rest ? [{ ...t, t: rest }] : [])]) : [t];
  // The analyser makes a paragraph of each line (none is empty), so they pair up in order.
  const lines = a.paragraphs.map((p) => p.flat().flatMap(shown));
  const count = (ls: TextToken[][]): Count => {
    const ws = ls.flat().filter((t) => t.k);
    return { words: ws.length, known: ws.filter((t) => t.k !== "unknown").length };
  };
  // What the shared measure says of the original: nothing named, nothing counted specially.
  const rawKnown = shareOf(count(plain ? plain.paragraphs.map((p) => p.flat()) : lines.filter((_, i) => at[i].level === 3)));

  const ranked = new Map((r.prep?.words ?? []).map((w) => [w.word, w]));
  const noted = new Set((r.notes ?? []).flatMap((n) => (n.word ? [n.word] : [])));
  const terms = [...new Set([...[...ranked.values()].filter((w) => w.tier !== "skip").map((w) => w.word), ...noted])];
  const read = readNames(lines, [...listedNames, ...terms], (w) => dict.lookup(w).length > 0);
  const names = new Set([...listedNames, ...read.found]);
  const said = [...new Set(read.lines.flat().filter((t) => t.k).map((t) => t.t))];
  const [actions, deck, trouble] = await Promise.all([
    actionsOf(sql, owner, r.bookId),
    inDeck(sql, owner, terms),
    troubleIn(sql, owner, said),
  ]);
  const common = new Set<string>();
  const standing = (t: TextToken): TextToken => {
    if (!t.k) return t;
    if (names.has(t.t) || actions.known.has(t.t)) return { t: t.t, k: "known" };
    const act = actions.here.get(t.t)?.action;
    const must = ranked.get(t.t)?.tier === "must" && !deck.has(t.t);
    // A term joined from its pieces came back as known (lib/names.ts): it is as known as the deck has it.
    const k = terms.includes(t.t) && !deck.has(t.t) ? (must || !dict.has(t.t) ? "unknown" : t.k) : t.k;
    if (k !== "unknown") return { t: t.t, k };
    if (act) return { t: t.t, k: "learning" };
    if (!must && !noted.has(t.t) && !trouble.has(t.t) && ranked.get(t.t)?.tier !== "nice" && (frequencyOf(t.t) ?? 0) >= COMMON) {
      common.add(t.t);
      return { t: t.t, k: "known" };
    }
    return { t: t.t, k: "unknown" };
  };
  const tokens = read.lines.map((l) => l.map(standing));
  /** By level, then chunk: its lines, each with its words. */
  const by = new Map<BookLevel, Array<Array<{ line: string; tokens: TextToken[] }>>>();
  at.forEach((x, i) => {
    const chunks = by.get(x.level) ?? by.set(x.level, r.chunks.map(() => [])).get(x.level)!;
    chunks[x.chunk].push({ line: x.line, tokens: tokens[i] ?? [] });
  });
  const shareIn = (level: BookLevel, chunks?: Iterable<number>): number => {
    const all = by.get(level) ?? [];
    const pick = chunks ? [...chunks].map((i) => all[i] ?? []) : all;
    return shareOf(count(pick.flat().map((l) => l.tokens)));
  };
  /** Words not known at a level (in some of its chunks), said most first. */
  const unknownIn = (level: BookLevel, chunks?: Iterable<number>) => {
    const all = by.get(level) ?? [];
    const out = new Map<string, { count: number; chunks: number[] }>();
    for (const i of chunks ?? all.keys())
      for (const l of all[i] ?? [])
        for (const t of l.tokens) {
          if (t.k !== "unknown") continue;
          const x = out.get(t.t) ?? out.set(t.t, { count: 0, chunks: [] }).get(t.t)!;
          x.count++;
          if (!x.chunks.includes(i)) x.chunks.push(i);
        }
    return [...out].map(([word, x]) => ({ word, ...x })).sort((x, y) => y.count - x.count || x.word.localeCompare(y.word));
  };
  return { a, by, names, found: read.found, trouble, ranked, actions, deck, common, rawKnown, share: shareIn, unknownIn };
}
export type Measured = Awaited<ReturnType<typeof measureChapter>>;

/** The must-words a chunk of the original has. */
const mustIn = (r: Row, chunk: number) => (r.prep?.words ?? []).filter((w) => w.tier === "must" && r.chunks[chunk]?.includes(w.word)).map((w) => w.word);

export interface Offered {
  level: RewrittenLevel;
  /** The new text stands (it was nearer its band than what was there, or there was nothing). */
  kept: boolean;
  /** Share known of the new text, and of the whole level as it now stands. */
  known: number;
  levelKnown: number;
  band: Band;
  fits: boolean;
  tries: number;
  /** Worth another try: outside its band, or must-words dropped, with tries left. */
  retry: boolean;
  advice: string | null;
  /** Must-words the original has in a chunk and the new text doesn't. */
  mustMissing: Array<{ index: number; words: string[] }>;
  /** Words in the new text not known, that aren't must-words: what to replace first. */
  tooHard: string[];
  /** Chunks with no text at this level yet. */
  missing: number[];
}

/** Dropping a must-word counts against a try as much as this much outside the band. */
const MUST_WORTH = 0.002;

/**
 * New text for some of a level's chunks, measured against the corpus as it
 * is now. It stands when nothing was there, or when it is nearer the band
 * than what was. `before` is how many tries came first (the ones kept with
 * the level unless given).
 */
export async function offerText(
  sql: Sql,
  owner: string,
  dict: Dict,
  r: Row,
  level: RewrittenLevel,
  given: Map<number, string>,
  by: string,
  before?: number,
): Promise<Offered> {
  const was = (await textsOf(sql, owner, r.id)).get(level);
  const old = r.chunks.map((_, i) => was?.texts[i] ?? null);
  const next = old.map((t, i) => given.get(i) ?? t);
  const scope = [...given.keys()];
  // Both measured in one go, the old text standing in for the unused middle level.
  const spare: BookLevel = level === 1 ? 2 : 1;
  const had = scope.every((i) => old[i] !== null);
  const m = await measureChapter(sql, owner, dict, r, new Map<BookLevel, Array<string | null>>([[level, next], ...(had ? [[spare, old] as [BookLevel, Array<string | null>]] : [])]));
  const band = bandFor(level, m.share(3));
  const missed = (texts: Array<string | null>) =>
    scope.map((i) => ({ index: i, words: mustIn(r, i).filter((w) => !(texts[i] ?? "").includes(w)) })).filter((x) => x.words.length);
  const mustMissing = missed(next);
  const score = (share: number, dropped: typeof mustMissing) => outside(share, band) + MUST_WORTH * dropped.reduce((n, x) => n + x.words.length, 0);
  const known = m.share(level, scope);
  const kept = !had || score(known, mustMissing) < score(m.share(spare, scope), missed(old));
  const texts = kept ? next : old;
  const missing = texts.flatMap((t, i) => (t === null ? [i] : []));
  const tries = (before ?? was?.tries ?? 0) + 1;
  const levelKnown = m.share(kept ? level : spare);
  if (kept)
    await sql`
      insert into chongfuxi_book_text (owner_email, chapter_id, level, texts, tries, by, written)
      values (${owner}, ${r.id}, ${level}, ${JSON.stringify(texts)}::jsonb, ${tries}, ${by}, ${round3(levelKnown)})
      on conflict (owner_email, chapter_id, level) do update set
        texts = excluded.texts, tries = excluded.tries, by = excluded.by, written = excluded.written, at = now()
    `;
  else await sql`update chongfuxi_book_text set tries = ${tries}, written = ${round3(levelKnown)} where owner_email = ${owner} and chapter_id = ${r.id} and level = ${level}`;
  await sql`update chongfuxi_book_chapter set updated_at = now(), known = ${round3(m.share(3))} where owner_email = ${owner} and id = ${r.id}`;
  const fits = outside(known, band) === 0;
  const tooHard = m
    .unknownIn(level, scope)
    .map((u) => u.word)
    .filter((w) => m.ranked.get(w)?.tier !== "must")
    .slice(0, 40);
  const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
  const advice = [
    known < band.min ? `${pct(known)} known, under ${pct(band.min)}: replace the words in tooHard with easier ones.` : "",
    known > band.max ? `${pct(known)} known, over ${pct(band.max)}: stay nearer the original's own words.` : "",
    mustMissing.length ? "Put the words in mustMissing back." : "",
  ]
    .filter(Boolean)
    .join(" ");
  return {
    level,
    kept,
    known: round3(known),
    levelKnown: round3(levelKnown),
    band,
    fits,
    tries,
    retry: !!advice && tries < TRIES_MAX,
    advice: advice || null,
    mustMissing,
    tooHard,
    missing,
  };
}

/** The agent's rewrites (POST agent/books/levels): { id, chunks: [{ index, level1 }], again? }. */
export async function writeLevels(sql: Sql, owner: string, dict: Dict, input: Record<string, unknown>) {
  const r = await rowOf(sql, owner, Number(input.id) || 0);
  const chunks = list(input.chunks);
  if (!chunks.length) throw new AgentError("Give chunks: [{ index, level1 }].");
  const failed: Array<{ index: unknown; level: number; why: string }> = [];
  const levels: Offered[] = [];
  for (const level of REWRITTEN) {
    const given = new Map<number, string>();
    for (const c of chunks) {
      const v = c[`level${level}`];
      if (v === undefined) continue;
      const i = typeof c.index === "number" ? c.index : -1;
      if (!r.chunks[i]) failed.push({ index: c.index, level, why: "no such chunk" });
      else if (typeof v !== "string" || !HAN.test(v)) failed.push({ index: i, level, why: "no Chinese in it" });
      else if (hanCount(v) > hanCount(r.chunks[i]) * 2 + 60) failed.push({ index: i, level, why: "over twice as long as the original: is it another chunk's?" });
      else given.set(i, paragraphsOf(v).join("\n"));
    }
    if (given.size) levels.push(await offerText(sql, owner, dict, r, level, given, str(input.model, 60) || "Muse", input.again === true ? 0 : undefined));
  }
  if (!levels.length && !failed.length) throw new AgentError(`No level to write: ${REWRITTEN.map((l) => `level${l}`).join(" or ")}.`);
  return { id: r.id, levels, failed };
}

const BRIEF = `Get this chapter of a Chinese book ready for the learner to read. You get its chunks (index, text), the words in it they don't know yet (how often, and in which chunks), the ones they have had trouble with, and what look like names. Four posts, each with { id } and any part again to replace it:

POST /api/chongfuxi/agent/books/prep { id, model, words: [{ word, tier, note, keep }], names: [...], questions: [{ zh, en }] }
- tier: "must" for a word the plot can't be followed without, or worth keeping for good (about 30 at most, the most useful first: they are taught before reading, in this order); "nice" for dialect, flavour and extra vocabulary; "skip" for the rest. A word the dictionary lacks can still be a must (a term of the trade, a thing the story turns on).
- note: a few words on what it means here. keep: true when it is useful beyond this book; false for plot words, rare words and slang.
- names: every person and place in it, so they stop counting as unknown words. Check the candidates given.
- questions: 3 to 5 for retelling it after reading, in Chinese the learner can read, with English.

POST /api/chongfuxi/agent/books/annotations { id, annotations: [{ chunkIndex, quote, word?, tier, kind, pinyin?, gloss, note, keep }] }
- Like Genius, for this reader: only words they don't know, their trouble words, slang and dialect, usage that isn't obvious, culture, chengyu. Leave what they know alone, and never annotate every 把 or 被.
- quote: an exact run of the chunk's text, short. word: the dictionary form, when the quote is one word. kind: trouble, slang, grammar, culture, meaning, chengyu, plot or dialect. For grammar, begin the note with the pattern and a colon (连…都…: ...).
- gloss: what it means in this sentence, not the dictionary's first sense. note: one or two sentences on how it is used here, or what to tell it apart from. No translation of the text.
- Annotate a word once, where it first comes. Dialect is nice-tier with keep false: to recognise, not to learn.
- Annotations for a chunk replace that chunk's.

POST /api/chongfuxi/agent/books/levels { id, model, chunks: [{ index, level1 }] }
- The easy version, unless the learner has the app write it (rewritten.level1.missing says which chunks have none; needed says whether the chapter still wants one). level1 is 简单版: the same chunk retold in short sentences and everyday words, dialect and slang gone, nothing of the plot lost, and its must-words kept in the text (the learner is there to meet them). Chunk for chunk, with its paragraphs where you can. The answer has the measured share and whether to try again: at most ${TRIES_MAX} tries, and the nearest stands. Send { again: true } to start a fresh round later, when they have outgrown it.`;

/** What an agent preps a chapter from (GET agent/books?id=). */
export async function chapterMaterial(sql: Sql, owner: string, dict: Dict, id: number) {
  const r = await rowOf(sql, owner, id);
  const texts = await textsOf(sql, owner, id);
  const m = await measureChapter(sql, owner, dict, r, new Map(REWRITTEN.flatMap((l) => (texts.get(l) ? [[l, texts.get(l)!.texts] as const] : []))));
  const look = (w: string) => lookUp(dict, m, w);
  const original = m.share(3);
  return {
    id,
    book: r.book,
    author: r.author,
    chapter: r.title,
    how: BRIEF,
    known: { original: round3(original), raw: round3(m.rawKnown), ...Object.fromEntries(REWRITTEN.map((l) => [`level${l}`, texts.get(l) ? round3(m.share(l)) : null])) },
    bands: Object.fromEntries(REWRITTEN.map((l) => [`level${l}`, bandFor(l, original)])),
    rewritten: Object.fromEntries(REWRITTEN.map((l) => [`level${l}`, { tries: texts.get(l)?.tries ?? 0, missing: r.chunks.flatMap((_, i) => (texts.get(l)?.texts[i] ? [] : [i])) }])),
    needed: levelsFor(original, () => false),
    chunks: r.chunks.map((text, index) => ({ index, text, must: mustIn(r, index) })),
    unknown: m
      .unknownIn(3)
      .slice(0, WORDS_FOR_AGENT)
      .map((u) => ({ ...u, ...look(u.word) })),
    trouble: [...m.trouble.values()].filter((t) => r.chunks.some((c) => c.includes(t.word))),
    names: { listed: r.prep?.names ?? [], candidates: m.found },
    common: [...m.common],
    prep: r.prep,
    annotations: (r.notes ?? []).map(({ chunk, ...n }) => ({ chunkIndex: chunk, ...n })),
  };
}

function lookUp(dict: Dict, m: Measured, w: string): { pinyin: string | null; gloss: string | null } {
  const known = m.a.unknown.find((u) => u.word === w);
  const entry = dict.lookup(w)[0];
  return {
    pinyin: known?.pinyin ?? m.a.looks[w]?.p ?? entry?.p ?? null,
    gloss: known?.gloss ?? m.a.looks[w]?.gloss ?? (entry ? entry.senses.slice(0, 2).join("; ") : null),
  };
}

/**
 * The agent's prep of a chapter (POST agent/books/prep): { id, model, words:
 * [{ word, tier, note, keep }], names, questions }. A part left out stays as
 * it was. The first TEACH_MAX must-words are filed as the list
 * Muse/<book>/预习/<chapter>, which adds nothing to the deck.
 */
export async function writePrep(sql: Sql, owner: string, dict: Dict, input: Record<string, unknown>) {
  const r = await rowOf(sql, owner, Number(input.id) || 0);
  const given = (k: string) => Array.isArray(input[k]);
  if (!given("words") && !given("names") && !given("questions")) throw new AgentError("Give the words, names or questions.");
  const words = list(input.words)
    .map((w) => ({
      word: str(w.word, 12),
      tier: (w.tier === "must" || w.tier === "skip" ? w.tier : "nice") as PrepWord["tier"],
      note: str(w.note, 300) || null,
      keep: typeof w.keep === "boolean" ? w.keep : null,
    }))
    .filter((w, i, all) => HAN.test(w.word) && all.findIndex((x) => x.word === w.word) === i)
    .slice(0, WORDS_MAX);
  const names = [...new Set((given("names") ? (input.names as unknown[]) : []).map((x) => str(x, 12)).filter((x) => HAN.test(x)))].slice(0, NAMES_MAX);
  const questions = list(input.questions)
    .map((q) => ({ zh: str(q.zh, 200), en: str(q.en, 300) }))
    .filter((q) => HAN.test(q.zh))
    .slice(0, QUESTIONS_MAX);
  const prep: Prep = {
    words: given("words") ? words : (r.prep?.words ?? []),
    names: given("names") ? names : (r.prep?.names ?? []),
    questions: given("questions") ? questions : (r.prep?.questions ?? []),
  };
  await sql`
    update chongfuxi_book_chapter set prep = ${JSON.stringify(prep)}::jsonb, prepped_at = now(), updated_at = now(), model = ${str(input.model, 60) || "Muse"}
    where owner_email = ${owner} and id = ${r.id}
  `;
  const must = prep.words.filter((w) => w.tier === "must").map((w) => w.word);
  const filed = given("words") && must.length ? await writeList(sql, owner, dict, { path: teachPath(r), words: must.slice(0, TEACH_MAX), replace: true }) : null;
  const m = await measureChapter(sql, owner, dict, { ...r, prep }, new Map());
  await sql`update chongfuxi_book_chapter set known = ${round3(m.share(3))} where owner_email = ${owner} and id = ${r.id}`;
  return {
    id: r.id,
    words: prep.words.length,
    must: must.length,
    names: prep.names.length,
    questions: prep.questions.length,
    known: round3(m.share(3)),
    list: filed,
    // Ranked words that aren't in the text as written: a slip, or a dictionary form.
    notInText: prep.words.filter((w) => w.tier !== "skip" && !r.chunks.some((c) => c.includes(w.word))).map((w) => w.word),
  };
}

const teachPath = (r: Row) => [r.book, "预习", r.title];

/** The agent's annotations (POST agent/books/annotations): a chunk's replace that chunk's. Answers with those not taken, and why. */
export async function writeAnnotations(sql: Sql, owner: string, input: Record<string, unknown>) {
  const r = await rowOf(sql, owner, Number(input.id) || 0);
  if (!Array.isArray(input.annotations)) throw new AgentError("Give annotations: [{ chunkIndex, quote, … }].");
  const failed: Array<{ chunkIndex: unknown; quote: string; why: string }> = [];
  const given: Note[] = [];
  for (const x of list(input.annotations)) {
    const chunk = typeof x.chunkIndex === "number" ? x.chunkIndex : -1;
    const quote = str(x.quote, 80);
    const fail = (why: string) => failed.push({ chunkIndex: x.chunkIndex, quote, why });
    if (!r.chunks[chunk]) fail("no such chunk");
    else if (!HAN.test(quote)) fail("no quote");
    else if (!paragraphsOf(r.chunks[chunk]).some((l) => l.includes(quote))) fail("the quote isn't in that chunk as written");
    else if (!str(x.gloss, 300)) fail("no gloss");
    else if (x.kind !== undefined && !KINDS.includes(x.kind as BookNoteKind)) fail(`kind is one of ${KINDS.join(", ")}`);
    else {
      const word = str(x.word, 12);
      const kind = (x.kind as BookNoteKind) ?? "meaning";
      given.push({
        chunk,
        quote,
        word: HAN.test(word) ? word : [...quote].length <= 4 && kind !== "grammar" ? quote : null,
        tier: x.tier === "must" ? "must" : "nice",
        kind,
        pinyin: str(x.pinyin, 80) || null,
        gloss: str(x.gloss, 300),
        note: str(x.note, 600) || null,
        keep: x.keep === true,
      });
    }
  }
  const chunks = new Set(given.map((n) => n.chunk));
  const notes = [...(input.replace === true ? [] : (r.notes ?? []).filter((n) => !chunks.has(n.chunk))), ...given]
    .sort((a, b) => a.chunk - b.chunk || r.chunks[a.chunk].indexOf(a.quote) - r.chunks[b.chunk].indexOf(b.quote))
    .slice(0, NOTES_MAX);
  await sql`update chongfuxi_book_chapter set notes = ${JSON.stringify(notes)}::jsonb, notes_at = now(), updated_at = now() where owner_email = ${owner} and id = ${r.id}`;
  return { id: r.id, written: given.length, annotations: notes.length, chunks: [...chunks], failed };
}

/**
 * The highlights: the agent's notes, then the words prep ranked, the trouble
 * words and every other word not known, each with a card from the dictionary
 * so a chapter can be read before anyone annotates it. A word settled in an
 * earlier chapter, or known already, isn't highlighted again.
 */
async function marksOf(sql: Sql, owner: string, dict: Dict, r: Row, m: Measured) {
  const settled = (w: string | null) => {
    if (!w) return false;
    if (m.actions.known.has(w)) return true;
    const a = m.actions.here.get(w);
    return !!a && a.chapter !== r.id;
  };
  const tokens = m.by.get(3)!.flat().flatMap((l) => l.tokens);
  const said = new Set(tokens.filter((t) => t.k).map((t) => t.t));
  const unknown = new Set(LEVELS.flatMap((l) => m.unknownIn(l).map((u) => u.word)));
  const noted = new Set((r.notes ?? []).flatMap((n) => (n.word ? [n.word] : [])));
  // Words chosen in this chapter keep their highlight while it is read, as chosen.
  const chosen = [...m.actions.here].filter(([, a]) => a.chapter === r.id && a.action !== "known").map(([w]) => w);
  const auto = [...new Set([...m.ranked.keys(), ...chosen, ...m.trouble.keys(), ...unknown])].filter((w) => {
    if (noted.has(w) || settled(w) || m.names.has(w)) return false;
    const tier = m.ranked.get(w)?.tier;
    if (tier === "skip") return m.trouble.has(w);
    if (chosen.includes(w) || m.trouble.has(w)) return true;
    // Ranked, but in the deck by now: learnt, so left alone.
    return tier ? !m.deck.has(w) : unknown.has(w);
  });
  const words = [...new Set([...noted, ...auto])];
  const rows = words.length
    ? ((await sql`select word, status, lists from chongfuxi_word where owner_email = ${owner} and word = any(${words}::text[])`) as unknown as Array<{ word: string; status: string; lists: string[] | null }>)
    : [];
  const corpus = new Map(rows.map((x) => [x.word, x]));
  // As episodes have it: the agent's "not worth keeping" wins, then an HSK list, then the agent's word for it.
  const keeps = (w: string, says: boolean | null) => {
    if (says === false) return false;
    const h = hskOf(corpus.get(w)?.lists ?? []);
    return !!(h.v3 || h.old) || says === true;
  };
  const about = (word: string | null) => ({
    word,
    addable: !!word && (corpus.has(word) || dict.has(word)),
    inDeck: !!word && corpus.get(word)?.status === "deck",
    action: (word && m.actions.here.get(word)?.action) || null,
    trouble: (word && m.trouble.get(word)?.why) || null,
  });
  const marks: Array<BookMark & { chunk: number | null }> = [];
  for (const n of r.notes ?? []) {
    if (settled(n.word ?? n.quote)) continue;
    const look = n.word ? lookUp(dict, m, n.word) : null;
    marks.push({ ...about(n.word), tier: n.tier, kind: n.kind, quote: n.quote, pinyin: n.pinyin ?? look?.pinyin ?? null, gloss: n.gloss, note: n.note, keep: n.keep, by: "agent", chunk: n.chunk });
  }
  for (const w of auto) {
    const p = m.ranked.get(w);
    const t = m.trouble.get(w);
    const look = lookUp(dict, m, w);
    marks.push({
      ...about(w),
      tier: p?.tier === "must" ? "must" : "nice",
      kind: t ? "trouble" : "new",
      quote: w,
      ...look,
      note: p?.note ?? null,
      keep: keeps(w, p?.keep ?? null),
      by: p ? "agent" : "app",
      chunk: null,
    });
  }
  return { marks, said };
}

/** A level's text with its highlights on it, chunk by chunk. */
function laidOut(r: Row, m: Measured, level: BookLevel, marks: Array<BookMark & { chunk: number | null }>): Array<BookSentence[][] | null> {
  const chunks = m.by.get(level);
  if (!chunks) return r.chunks.map(() => null);
  const byWord = new Map<string, number>();
  marks.forEach((k, i) => k.word && !byWord.has(k.word) && byWord.set(k.word, i));
  const seen = new Set<number>();
  // A marked word the splitter never cut out as a word at this level (渗 inside 渗出来) is looked for in the text itself.
  const cut = new Set(chunks.flat().flatMap((l) => l.tokens.map((t) => t.t)));
  const uncut = [...byWord].filter(([w]) => !cut.has(w));
  return chunks.map((lines, c) =>
    lines.length
      ? lines.map(({ line, tokens }) => {
          const spans: Span[] = [];
          let at = 0;
          for (const t of tokens) {
            const from = line.indexOf(t.t, at);
            if (from < 0) continue;
            at = from + t.t.length;
            const k = t.k ? byWord.get(t.t) : undefined;
            if (k !== undefined) spans.push({ from, to: at, m: k });
          }
          for (const [w, k] of uncut) {
            const from = line.indexOf(w);
            if (from >= 0) spans.push({ from, to: from + w.length, m: k });
          }
          // The agent's quotes, in the chunk they are about: exact in the original, in a rewrite only where the words survived.
          marks.forEach((k, i) => {
            if (k.chunk !== c) return;
            const from = line.indexOf(k.quote);
            if (from < 0 || spans.some((s) => s.m === i)) return;
            spans.push({ from, to: from + k.quote.length, m: i });
          });
          return paint(line, spans, seen);
        })
      : null,
  );
}

/** Whether the app can write rewrites and grade answers here. */
export const hasModel = () => !!(process.env.CHONGFUXI_ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY);

/** The chunks of a level the owner hasn't got to: after the last one read, and after where they are. */
export const unreadFrom = (p: BookProgress | undefined) => (p && !p.doneAt ? Math.max(-1, ...p.read, p.read.length || p.chunk ? p.chunk : -1) + 1 : 0);

/** A level begun and not finished. */
export const underWay = (p: BookProgress | undefined) => !!p && !p.doneAt && p.read.length > 0;

/** A chapter opened to read: every level's text with its highlights, measured against the corpus as it is now. Owner only. */
export async function openChapter(sql: Sql, owner: string, dict: Dict, id: number): Promise<BookChapterView> {
  const r = await rowOf(sql, owner, id);
  await ensureActivity(sql);
  const [texts, rows, retells, tapped, next] = await Promise.all([
    textsOf(sql, owner, id),
    progressRows(sql, owner, id),
    sql`
      select q, answer, result, (extract(epoch from at) * 1000)::double precision as at
      from chongfuxi_book_retell where owner_email = ${owner} and chapter_id = ${id} order by at
    ` as unknown as Promise<Array<{ q: number; answer: string; result: Omit<Retell, "q" | "answer" | "at">; at: number }>>,
    sql`
      select word from chongfuxi_activity
      where owner_email = ${owner} and item = ${`chapter:${id}`} and act = 'card' and word is not null
      group by word order by min(at)
    ` as unknown as Promise<Array<{ word: string }>>,
    sql`
      select id::int as id, title from chongfuxi_book_chapter
      where owner_email = ${owner} and book_id = ${r.bookId} and (idx, id) > (${r.index}, ${id}) order by idx, id limit 1
    ` as unknown as Promise<Array<{ id: number; title: string }>>,
  ]);
  const progress = progressBy(rows);
  const m = await measureChapter(sql, owner, dict, r, new Map(REWRITTEN.flatMap((l) => (texts.get(l) ? [[l, texts.get(l)!.texts] as const] : []))));
  const original = m.share(3);
  if (r.known === null || Math.abs(r.known - original) >= 0.0005) {
    r.known = round3(original);
    await sql`update chongfuxi_book_chapter set known = ${r.known} where owner_email = ${owner} and id = ${id}`;
  }
  const { marks } = await marksOf(sql, owner, dict, r, m);
  const text = new Map<BookLevel, Array<BookSentence[][] | null>>(([1, 2, 3] as BookLevel[]).map((l) => [l, laidOut(r, m, l, marks)]));
  const stateOf = (l: BookLevel): BookLevelState => {
    if (l === 3) return { has: true, known: round3(original), band: null, tries: 0, by: null, at: null, outgrown: false };
    const t = texts.get(l);
    const band = bandFor(l, original);
    const has = !!t && r.chunks.every((_, i) => t.texts[i]);
    const from = unreadFrom(progress[l]);
    const left = r.chunks.flatMap((_, i) => (i >= from ? [i] : []));
    return {
      has,
      known: t ? round3(m.share(l)) : null,
      band,
      tries: t?.tries ?? 0,
      by: t?.by ?? null,
      at: t?.at ?? null,
      // A level that was read to the end stays as it was read.
      outgrown: has && !progress[l]?.doneAt && left.length > 0 && outgrown(m.share(l, left), m.share(l), t!.written ?? 0, band),
    };
  };
  const state = { 1: stateOf(1), 2: stateOf(2), 3: stateOf(3) };
  const offered = levelsFor(original, (l) => state[l].has && underWay(progress[l]));
  const saidIn = (w: string) => r.chunks.reduce((n, c) => n + c.split(w).length - 1, 0);
  const must = (r.prep?.words ?? []).filter((w) => w.tier === "must");
  return {
    ...listed(r, LEVELS.filter((l) => state[l].has), progress),
    sourceUrl: r.sourceUrl,
    text: r.chunks.map((_, i) => ({ 1: text.get(1)![i], 2: text.get(2)![i], 3: text.get(3)![i] })),
    marks: marks.map(({ chunk: _chunk, ...k }) => k),
    offered,
    state,
    rawKnown: round3(m.rawKnown),
    common: [...m.common],
    names: [...m.names],
    teach: must.slice(0, TEACH_MAX).map((w) => {
      const k = marks.find((x) => x.word === w.word);
      const look = lookUp(dict, m, w.word);
      return {
        word: w.word,
        pinyin: k?.pinyin ?? look.pinyin,
        gloss: k?.gloss ?? look.gloss,
        note: w.note,
        keep: k?.keep ?? w.keep === true,
        count: saidIn(w.word),
        inDeck: m.deck.has(w.word),
        action: m.actions.known.has(w.word) ? "known" : (m.actions.here.get(w.word)?.action ?? null),
      };
    }),
    list: must.length ? [MUSE_LIST, ...teachPath(r).map((p) => p.replace(/\//g, "／"))].join("/") : null,
    questions: r.prep?.questions ?? [],
    retells: retells.map((t) => ({ ...t.result, q: t.q, answer: t.answer, at: Math.round(t.at) })),
    prefs: {
      level: offered.includes(r.level as BookLevel) ? (r.level as BookLevel) : 3,
      mode: (r.mode === "pleasure" ? "pleasure" : "study") as BookMode,
      repeats: r.repeats,
    },
    tapped: tapped.map((t) => t.word),
    next: next[0] ?? null,
    canWrite: hasModel(),
  };
}

/**
 * Where the owner is: { id, level, chunk, read: [chunks read], done? }. Kept
 * for that level alone. Chunks only ever add up; `done` marks the level
 * finished (again), and a finished level read once more starts a new count.
 */
export async function saveProgress(sql: Sql, owner: string, input: Record<string, unknown>) {
  const r = await rowOf(sql, owner, Number(input.id) || 0);
  const level = LEVELS.find((l) => l === input.level);
  if (!level) throw new BookError("Which level?");
  const within = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < r.chunks.length;
  const chunk = within(input.chunk) ? input.chunk : 0;
  const read = [...new Set((Array.isArray(input.read) ? input.read : []).filter(within))];
  const done = input.done === true;
  const again = input.again === true;
  const [p] = (await sql`
    insert into chongfuxi_book_progress as p (owner_email, chapter_id, level, read, chunk, done_at, times)
    values (${owner}, ${r.id}, ${level}, ${read}::int[], ${chunk}, case when ${done} then now() end, case when ${done} then 1 else 0 end)
    on conflict (owner_email, chapter_id, level) do update set
      read = case when ${again} then excluded.read else (select coalesce(array_agg(distinct x order by x), '{}') from unnest(p.read || excluded.read) x) end,
      chunk = excluded.chunk,
      done_at = case when ${done} then now() when ${again} then null else p.done_at end,
      times = p.times + case when ${done} and (p.done_at is null or ${again}) then 1 else 0 end,
      at = now()
    returning read, chunk, times, (extract(epoch from done_at) * 1000)::double precision as "doneAt", (extract(epoch from at) * 1000)::double precision as at
  `) as unknown as BookProgress[];
  return { progress: p };
}

/** How a book is read, remembered for all its chapters: { id, level?, mode?, repeats? }. */
export async function savePrefs(sql: Sql, owner: string, input: Record<string, unknown>) {
  const r = await rowOf(sql, owner, Number(input.id) || 0);
  const level = LEVELS.includes(input.level as BookLevel) ? (input.level as number) : r.level;
  const mode = input.mode === "study" || input.mode === "pleasure" ? input.mode : r.mode;
  const repeats = typeof input.repeats === "boolean" ? input.repeats : r.repeats;
  await sql`update chongfuxi_book set level = ${level}, mode = ${mode}, repeats = ${repeats} where owner_email = ${owner} and id = ${r.bookId}`;
  return { ok: true };
}

/**
 * What to do with a word met in a chapter: { id, word, action }. "deck" puts
 * it in the deck as any added word goes (a new card, due at once); "bookOnly"
 * keeps it as being learnt in this book and out of the deck; "known" counts
 * it as known in every book, and changes nothing outside them; null takes
 * the last two back.
 */
export async function actOnWord(sql: Sql, owner: string, dict: Dict, input: Record<string, unknown>) {
  const r = await rowOf(sql, owner, Number(input.id) || 0);
  const word = str(input.word, 40);
  if (!HAN.test(word)) throw new BookError("Which word?");
  if (input.action === null) {
    await sql`delete from chongfuxi_book_word where owner_email = ${owner} and word = ${word} and (book_id = ${r.bookId} or action = 'known') and action <> 'deck'`;
    return { word, action: null, milestones: [] };
  }
  const action = ACTIONS.find((a) => a === input.action);
  if (!action) throw new BookError(`action is one of ${ACTIONS.join(", ")}, or null.`);
  let milestones: unknown[] = [];
  if (action === "deck") {
    const [row] = (await sql`select 1 as x from chongfuxi_word where owner_email = ${owner} and word = ${word}`) as unknown as unknown[];
    if (!row && !dict.has(word)) throw new BookError(`${word} isn't in the dictionary, so it can't have a card. Keep it for this book.`);
    milestones = (await addWords(sql, owner, `book:${r.book} ${r.title}`, [word], dict))?.milestones ?? [];
  }
  await sql`
    insert into chongfuxi_book_word (owner_email, book_id, word, action, chapter_id) values (${owner}, ${r.bookId}, ${word}, ${action}, ${r.id})
    on conflict (owner_email, book_id, word) do update set action = excluded.action, chapter_id = excluded.chapter_id, at = now()
  `;
  return { word, action, milestones };
}

/** A retelling question answered, graded against the chapter by the app's model. Owner only. */
export async function gradeChapterAnswer(sql: Sql, owner: string, id: number, q: number, answer: string): Promise<Retell> {
  const r = await rowOf(sql, owner, id);
  const said = answer.trim().slice(0, 600);
  if (!HAN.test(said)) throw new ReadingError("Answer in Chinese.");
  const question = r.prep?.questions[q];
  if (!question) throw new ReadingError("No such question.");
  const result = await gradeAnswer(r.chunks.join("\n"), `${r.book} ${r.title}`, question, said, r.prep?.names ?? []);
  await sql`insert into chongfuxi_book_retell (owner_email, chapter_id, q, answer, result) values (${owner}, ${id}, ${q}, ${said}, ${JSON.stringify(result)}::jsonb)`;
  return { ...result, q, answer: said, at: Date.now() };
}

/** A chapter and what is kept about it, gone; its book too when it was the last. Words sent to the deck stay, and so does its list. */
export async function deleteChapter(sql: Sql, owner: string, id: number) {
  const r = await rowOf(sql, owner, id);
  await sql.transaction([
    sql`delete from chongfuxi_book_text where owner_email = ${owner} and chapter_id = ${id}`,
    sql`delete from chongfuxi_book_progress where owner_email = ${owner} and chapter_id = ${id}`,
    sql`delete from chongfuxi_book_retell where owner_email = ${owner} and chapter_id = ${id}`,
    sql`delete from chongfuxi_book_chapter where owner_email = ${owner} and id = ${id}`,
    sql`
      delete from chongfuxi_book b where owner_email = ${owner} and id = ${r.bookId}
        and not exists (select 1 from chongfuxi_book_chapter c where c.owner_email = b.owner_email and c.book_id = b.id)
    `,
  ]);
  return { deleted: id };
}

