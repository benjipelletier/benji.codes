// The catalogue: things to watch or read, levelled for the owner, on a page of
// its own (the owner: "scroll through a whole catalogue of things that have
// been guesstimated leveled for me… later on we can build the suggestion
// engine"; and it should be exhaustive, or at least dynamic).
//
// Knowing an item is cheap and levelling it is not, so the two are apart. A
// nightly crawl puts 晋江文学城's library into the index from its list pages
// (title, author, pitch, tags, genre, length, score: jjwxc.ts); an item is
// levelled later, from its first chapter, when the owner scrolls to it or by
// the next night's batch. A live search asks 晋江 for titles the index lacks.
// The owner's agent (Muse) can hand items in too, each with its sample.
//
// Levelling splits the sample into words as the text analyser splits them and
// keeps only the words, with how often each is said: never the text. The
// share known is cached on the row (for sorting and filtering thousands) and
// worked out again against the deck for the items on screen and, nightly, for
// the rest, so items get easier as words are learnt.
//
// Any link can be added by hand too (a web page, a PDF of a book, a 晋江
// novel): read on the server, levelled at once, and only its words kept.
//
// Exploring asks 晋江's filtered library live (pairing, era, type, finished,
// a tag word, its orders, random too) for the owner to browse what they
// don't know to search for; each page's novels join the index on the way.
//
// Owner only, like the episodes: titles, blurbs and covers are other people's.

import type { CatalogBand, CatalogDetail, CatalogItem, CatalogKind, CatalogPage, CatalogQuery, CatalogSort, CatalogStatus, ExplorePage, ExploreQuery } from "@chongfuxi/lib/api";
import type { Dict } from "@chongfuxi/lib/dict";
import type { Sql } from "./db";
import { AgentError } from "./agent";
import { wordReader } from "./analyse";
import { FetchError, fetchDocument } from "./fetchtext";
import { JJ_SOURCE, LIBRARY_PAGES, EXPLORE_PER_PAGE, JjError, exploreLibrary, fetchChapter, fetchInfo, fetchLibrary, novelIdOf, novelUrl, readUrl, searchTitles, type JjListed } from "./jjwxc";
import { fetchSource } from "./reading";
import { wordLooks } from "./review";
import { guessNames } from "@chongfuxi/lib/cast";

/** Items in one hand-in from Muse; the catalogue's size; a sample's characters; the words kept from one. */
export const CATALOG_PER_POST = 25;
export const CATALOG_MAX = 20_000;
const SAMPLE_MAX = 40_000;
const BAG_MAX = 5000;
/** Names an item may give, counted as known (a novel's characters, a show's cast). */
const NAMES_MAX = 60;
/** New words shown on an item, most said first. */
const NEW_SHOWN = 16;
/** Items a page of the list; levelled at once when asked from the screen. */
export const CATALOG_PAGE = 30;
export const LEVEL_AT_ONCE = 4;
/** A chapter 1 shorter than this (Han characters) brings chapter 2 along, when it is free. */
const SAMPLE_WANT = 1500;
/** A novel that couldn't be levelled is tried again after this many days. */
const RETRY_DAYS = 7;
/** The nightly crawl: library pages, novels levelled, and how long it may run (ms). */
export const CRAWL_PAGES = 15;
export const CRAWL_LEVEL = 150;
const CRAWL_BUDGET_MS = 240_000;
/** A cached level older than this (hours) is worked out again by the nightly crawl. */
const STALE_HOURS = 20;

export const CATALOG_KINDS: CatalogKind[] = ["show", "channel", "video", "novel", "book", "article", "podcast", "other"];
/**
 * Levels by the share of words known, from the episodes' experience: a drama
 * at 80% is work even with prep; 85–92% is what prep is for; above, it can be
 * just watched or read.
 */
export const CATALOG_BANDS: Array<{ key: CatalogBand; label: string; min: number }> = [
  { key: "easy", label: "Easy", min: 0.92 },
  { key: "prep", label: "With prep", min: 0.85 },
  { key: "stretch", label: "Stretch", min: 0.75 },
  { key: "hard", label: "Hard", min: 0 },
];
export const bandOf = (known: number): CatalogBand => CATALOG_BANDS.find((b) => known >= b.min)!.key;
const BAND_SQL: Record<CatalogBand, string> = {
  easy: "known >= 0.92",
  prep: "known >= 0.85 and known < 0.92",
  stretch: "known >= 0.75 and known < 0.85",
  hard: "known < 0.75",
};

const HAN = /[㐀-鿿]/;

let ready = false;
async function ensureCatalog(sql: Sql) {
  if (ready) return;
  await sql`
    create table if not exists chongfuxi_catalog (
      owner_email text not null,
      id bigint generated always as identity,
      url text not null,
      source text not null,
      kind text not null,
      ext_id bigint,
      title text not null,
      title_en text,
      creator text,
      image text,
      summary text,
      tags text[] not null default '{}',
      units int,
      score double precision,
      meta jsonb not null default '{}'::jsonb,
      sample_label text,
      names text[] not null default '{}',
      bag jsonb,
      tokens int,
      chars int,
      first_known real,
      known real,
      new_words int,
      known_at timestamptz,
      level_error text,
      levelled_at timestamptz,
      status text not null default 'new',
      status_at timestamptz,
      added_at timestamptz not null default now(),
      primary key (owner_email, id),
      unique (owner_email, url)
    )
  `;
  await sql`create index if not exists chongfuxi_catalog_known on chongfuxi_catalog (owner_email, known desc nulls last)`;
  await sql`create index if not exists chongfuxi_catalog_score on chongfuxi_catalog (owner_email, score desc nulls last)`;
  await sql`
    create table if not exists chongfuxi_catalog_crawl (
      owner_email text not null,
      source text not null,
      next_page int not null default 1,
      at timestamptz,
      report jsonb,
      primary key (owner_email, source)
    )
  `;
  ready = true;
}

const text = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() ? v.trim().replace(/\s+/g, " ").slice(0, max) : null);
const httpUrl = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString().slice(0, 600) : null;
  } catch {
    return null;
  }
};

type Meta = {
  pitch?: string | null;
  genre?: string | null;
  finished?: boolean | null;
  size?: number | null;
  favourites?: number | null;
  vipFrom?: number | null;
  read?: string | null;
};

type Row = {
  id: number;
  url: string;
  source: string;
  kind: CatalogKind;
  title: string;
  title_en: string | null;
  creator: string | null;
  image: string | null;
  summary: string | null;
  tags: string[];
  units: number | null;
  score: number | null;
  meta: Meta;
  sample_label: string | null;
  names: string[];
  bag: Record<string, number> | null;
  tokens: number | null;
  chars: number | null;
  first_known: number | null;
  known: number | null;
  new_words: number | null;
  level_error: string | null;
  status: CatalogStatus;
  added_at: string;
};

type Reader = Awaited<ReturnType<typeof wordReader>>;

/** An item's level now: the share of its sample's words known, and its distinct words not known. */
function levelOf(r: { bag: Record<string, number>; names: string[]; tokens: number }, reader: Reader) {
  const names = new Set(r.names);
  let known = 0;
  let fresh = 0;
  for (const [w, n] of Object.entries(r.bag)) {
    if (names.has(w) || reader.known(w)) known += n;
    else fresh++;
  }
  return { known: r.tokens ? Math.round((known / r.tokens) * 1000) / 1000 : 0, newWords: fresh };
}

/** A sample's words, as the analyser splits them, with how often each is said: what is kept of it. */
function bagOf(body: string, names: string[], reader: Reader) {
  const words = reader.split(body, names);
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  const bag = Object.fromEntries([...counts].sort((a, b) => b[1] - a[1]).slice(0, BAG_MAX));
  const tokens = Object.values(bag).reduce((a, b) => a + b, 0);
  const chars = [...body].filter((c) => HAN.test(c)).length;
  return { bag, tokens, chars, words: words.length };
}

function itemOf(r: Row): CatalogItem {
  const known = r.known === null ? null : Number(r.known);
  return {
    id: Number(r.id),
    url: r.url,
    read: r.meta?.read ?? r.url,
    source: r.source,
    kind: r.kind,
    title: r.title,
    titleEn: r.title_en,
    creator: r.creator,
    image: r.image,
    tags: r.tags ?? [],
    pitch: r.meta?.pitch ?? null,
    genre: r.meta?.genre ?? null,
    finished: r.meta?.finished ?? null,
    size: r.meta?.size ?? null,
    units: r.units,
    sample: r.sample_label,
    words: r.tokens,
    known,
    firstKnown: r.first_known === null ? null : Number(r.first_known),
    band: known === null ? null : bandOf(known),
    newWords: r.new_words,
    levelError: r.bag ? null : r.level_error,
    status: r.status,
    addedAt: Date.parse(r.added_at),
  };
}

const COLUMNS = `id, url, source, kind, title, title_en, creator, image, summary, tags, units, score, meta, sample_label, names,
  tokens, chars, first_known, known, new_words, level_error, status, added_at, bag is not null as levelled`;

/** Rows levelled again against the deck now, their cached levels brought up to date. */
async function relevel(sql: Sql, owner: string, reader: Reader, ids: number[]): Promise<Map<number, { known: number; newWords: number }>> {
  const out = new Map<number, { known: number; newWords: number }>();
  if (!ids.length) return out;
  const rows = (await sql.query(
    `select id, bag, names, tokens, known, new_words from chongfuxi_catalog where owner_email = $1 and id = any($2::bigint[]) and bag is not null`,
    [owner, ids],
  )) as unknown as Array<{ id: number; bag: Record<string, number>; names: string[]; tokens: number; known: number | null; new_words: number | null }>;
  const changed: Array<{ id: number; known: number; newWords: number }> = [];
  for (const r of rows) {
    const l = levelOf(r, reader);
    out.set(Number(r.id), l);
    if (r.known === null || Math.abs(Number(r.known) - l.known) > 0.0005 || r.new_words !== l.newWords) changed.push({ id: Number(r.id), ...l });
  }
  if (changed.length) {
    await sql.query(
      `update chongfuxi_catalog c set known = x.known, new_words = x.new_words
       from unnest($2::bigint[], $3::real[], $4::int[]) as x(id, known, new_words)
       where c.owner_email = $1 and c.id = x.id`,
      [owner, changed.map((c) => c.id), changed.map((c) => c.known), changed.map((c) => c.newWords)],
    );
  }
  if (out.size) await sql.query(`update chongfuxi_catalog set known_at = now() where owner_email = $1 and id = any($2::bigint[])`, [owner, [...out.keys()]]);
  return out;
}

/** A page of the catalogue: filtered, sorted, its items levelled now. Owner only. */
export async function listCatalog(sql: Sql, owner: string, dict: Dict, query: CatalogQuery = {}): Promise<CatalogPage> {
  await ensureCatalog(sql);
  const where: string[] = ["owner_email = $1"];
  const args: unknown[] = [owner];
  const arg = (v: unknown) => {
    args.push(v);
    return `$${args.length}`;
  };
  const status = query.status ?? "open";
  if (status === "open") where.push(`status in ('new', 'want')`);
  else where.push(`status = ${arg(status)}`);
  if (query.source) where.push(`source = ${arg(query.source)}`);
  const q = query.q?.trim().slice(0, 40);
  if (q) {
    const like = arg(`%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
    where.push(
      `(title ilike ${like} or coalesce(title_en, '') ilike ${like} or coalesce(creator, '') ilike ${like} or array_to_string(tags, ' ') ilike ${like}
        or coalesce(meta->>'genre', '') ilike ${like} or coalesce(meta->>'pitch', '') ilike ${like})`,
    );
  }
  const base = where.join(" and ");
  const bandWhere = query.band === "unlevelled" ? "bag is null" : query.band ? BAND_SQL[query.band] : null;
  const order: Record<CatalogSort, string> = {
    easy: "known desc nulls last, score desc nulls last, id",
    popular: "score desc nulls last, id",
    new: "added_at desc, id desc",
  };
  const offset = Math.max(0, Math.min(Number(query.offset) || 0, 100_000));
  const [rows, counts, sources] = await Promise.all([
    sql.query(
      `select ${COLUMNS} from chongfuxi_catalog where ${base}${bandWhere ? ` and ${bandWhere}` : ""}
       order by ${order[query.sort ?? "easy"]} limit ${CATALOG_PAGE} offset ${offset}`,
      args,
    ) as unknown as Promise<Array<Row & { levelled: boolean }>>,
    sql.query(
      `select count(*)::int as all,
        count(*) filter (where ${BAND_SQL.easy})::int as easy, count(*) filter (where ${BAND_SQL.prep})::int as prep,
        count(*) filter (where ${BAND_SQL.stretch})::int as stretch, count(*) filter (where ${BAND_SQL.hard})::int as hard,
        count(*) filter (where bag is null)::int as unlevelled
       from chongfuxi_catalog where ${base}`,
      args,
    ) as unknown as Promise<Array<Record<string, number>>>,
    sql.query(`select source, count(*)::int as n from chongfuxi_catalog where owner_email = $1 group by source order by n desc`, [owner]) as unknown as Promise<
      Array<{ source: string; n: number }>
    >,
  ]);
  const levelled = rows.filter((r) => r.levelled).map((r) => Number(r.id));
  if (levelled.length) {
    const now = await relevel(sql, owner, await wordReader(sql, owner, dict), levelled);
    for (const r of rows) {
      const l = now.get(Number(r.id));
      if (l) {
        r.known = l.known;
        r.new_words = l.newWords;
      }
    }
  }
  const c = counts[0] ?? {};
  const [crawl] = (await sql`select at, report from chongfuxi_catalog_crawl where owner_email = ${owner} and source = ${JJ_SOURCE}`) as unknown as Array<{
    at: string | null;
    report: NonNullable<CatalogPage["crawl"]>["report"];
  }>;
  return {
    items: rows.map((r) => itemOf({ ...r, bag: r.levelled ? {} : null })),
    offset,
    more: rows.length === CATALOG_PAGE,
    counts: { all: c.all ?? 0, easy: c.easy ?? 0, prep: c.prep ?? 0, stretch: c.stretch ?? 0, hard: c.hard ?? 0, unlevelled: c.unlevelled ?? 0 },
    sources: sources.map((s) => ({ source: s.source, count: s.n })),
    crawl: crawl?.at ? { at: Date.parse(crawl.at), report: crawl.report } : null,
  };
}

/** One item with its blurb, names and the new words its sample says most. Owner only. */
export async function catalogDetail(sql: Sql, owner: string, dict: Dict, id: number): Promise<CatalogDetail | null> {
  await ensureCatalog(sql);
  const [r] = (await sql.query(`select ${COLUMNS}, bag from chongfuxi_catalog where owner_email = $1 and id = $2`, [owner, id])) as unknown as Array<
    Row & { levelled: boolean }
  >;
  if (!r) return null;
  if (!r.bag) return { ...itemOf(r), summary: r.summary, names: r.names, newList: [] };
  const reader = await wordReader(sql, owner, dict);
  const now = (await relevel(sql, owner, reader, [Number(r.id)])).get(Number(r.id));
  if (now) {
    r.known = now.known;
    r.new_words = now.newWords;
  }
  const names = new Set(r.names);
  const fresh = Object.entries(r.bag)
    .filter(([w]) => !names.has(w) && HAN.test(w) && !reader.known(w))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, NEW_SHOWN);
  const look = await wordLooks(sql, owner, fresh.map(([w]) => w));
  return {
    ...itemOf(r),
    summary: r.summary,
    names: r.names,
    newList: fresh.map(([word, count]) => ({ word, count, pinyin: look(word)?.p ?? null, gloss: look(word)?.gloss ?? null })),
  };
}

/** The owner's mark on an item: want it (Muse may bring it into Watch), not for me, or back to new. */
export async function markCatalog(sql: Sql, owner: string, id: number, status: unknown): Promise<boolean> {
  await ensureCatalog(sql);
  if (status !== "want" && status !== "hidden" && status !== "new") throw new AgentError("status is want, hidden or new");
  const rows = (await sql`
    update chongfuxi_catalog set status = ${status}, status_at = now() where owner_email = ${owner} and id = ${id} returning id
  `) as unknown as Array<{ id: number }>;
  return rows.length > 0;
}

// ----------------------------------------------------------------- 晋江 --

/** Novels from a list or search into the index, not levelled: new ones added, known ones' details freshened. */
async function indexNovels(sql: Sql, owner: string, novels: JjListed[]): Promise<number[]> {
  if (!novels.length) return [];
  const rows = (await sql.query(
    `insert into chongfuxi_catalog (owner_email, url, source, kind, ext_id, title, creator, tags, score, meta, names)
     select $1, x.url, $2, 'novel', x.ext_id, x.title, x.creator, x.tags, x.score, x.meta, x.names
     from jsonb_to_recordset($3::jsonb) as x(url text, ext_id bigint, title text, creator text, tags text[], score double precision, meta jsonb, names text[])
     on conflict (owner_email, url) do update set
       title = excluded.title, creator = coalesce(excluded.creator, chongfuxi_catalog.creator),
       tags = case when cardinality(excluded.tags) > 0 then excluded.tags else chongfuxi_catalog.tags end,
       score = coalesce(excluded.score, chongfuxi_catalog.score),
       meta = chongfuxi_catalog.meta || jsonb_strip_nulls(excluded.meta),
       names = case when cardinality(chongfuxi_catalog.names) > 0 then chongfuxi_catalog.names else excluded.names end
     returning id`,
    [
      owner,
      JJ_SOURCE,
      JSON.stringify(
        novels.map((n) => ({
          url: novelUrl(n.novelId),
          ext_id: n.novelId,
          title: n.title.slice(0, 160),
          creator: n.author?.slice(0, 80) ?? null,
          tags: n.tags,
          score: n.score,
          meta: { pitch: n.pitch, genre: n.genre, finished: n.finished, size: n.size, read: readUrl(n.novelId) },
          names: n.names,
        })),
      ),
    ],
  )) as unknown as Array<{ id: number }>;
  return rows.map((r) => Number(r.id));
}

/**
 * A 晋江 novel levelled: its details from the app API (cover, blurb, tags,
 * characters, chapters) and its first chapter's words (the second's too when
 * the first is short and free). A novel that can't be read is marked with why,
 * and tried again after RETRY_DAYS.
 */
async function levelNovel(sql: Sql, owner: string, reader: Reader, id: number, novelId: number): Promise<boolean> {
  try {
    const info = await fetchInfo(novelId);
    if (info.locked) throw new JjError("locked on 晋江");
    const first = await fetchChapter(novelId, 1);
    let body = first.text;
    let label = "第1章";
    if ([...body].filter((c) => HAN.test(c)).length < SAMPLE_WANT && (info.chapters ?? 0) >= 2 && (!info.vipFrom || info.vipFrom > 2)) {
      body += "\n" + (await fetchChapter(novelId, 2)).text;
      label = "第1–2章";
    }
    if (!HAN.test(body)) throw new JjError("chapter 1 has no text (it may need signing in)");
    // 晋江 names the leads; the rest of the cast is guessed from the text (lib/cast.ts).
    const names = [...new Set([...info.names, ...first.names, ...guessNames(body, reader.isWord)])].slice(0, NAMES_MAX);
    const b = bagOf(body.slice(0, SAMPLE_MAX), names, reader);
    if (b.words < 30) throw new JjError("chapter 1 is too short to level");
    const level = levelOf({ bag: b.bag, names, tokens: b.tokens }, reader);
    await sql.query(
      `update chongfuxi_catalog set
         title = $3, creator = coalesce($4, creator), image = $5, summary = $6,
         tags = case when cardinality($7::text[]) > 0 then $7::text[] else tags end, units = $8,
         meta = meta || jsonb_strip_nulls($9::jsonb), names = $10, sample_label = $11,
         bag = $12::jsonb, tokens = $13, chars = $14, first_known = $15, known = $15, new_words = $16,
         known_at = now(), levelled_at = now(), level_error = null
       where owner_email = $1 and id = $2`,
      [
        owner,
        id,
        info.title.slice(0, 160),
        info.author?.slice(0, 80) ?? null,
        info.cover,
        info.intro,
        info.tags,
        info.chapters,
        JSON.stringify({ pitch: info.pitch, genre: info.genre, finished: info.finished, size: info.size, favourites: info.favourites, vipFrom: info.vipFrom }),
        names,
        label,
        JSON.stringify(b.bag),
        b.tokens,
        b.chars,
        level.known,
        level.newWords,
      ],
    );
    return true;
  } catch (e) {
    if (!(e instanceof JjError)) throw e;
    await sql`update chongfuxi_catalog set level_error = ${e.message}, levelled_at = now() where owner_email = ${owner} and id = ${id}`;
    return false;
  }
}

/** Items not yet levelled, levelled now (晋江 novels; others wait for Muse). At most LEVEL_AT_ONCE. Owner only. */
export async function levelItems(sql: Sql, owner: string, dict: Dict, ids: number[]): Promise<CatalogItem[]> {
  await ensureCatalog(sql);
  const want = ids.filter((x) => Number.isInteger(x)).slice(0, LEVEL_AT_ONCE);
  if (!want.length) return [];
  const rows = (await sql.query(
    `select id, ext_id from chongfuxi_catalog where owner_email = $1 and id = any($2::bigint[]) and bag is null and source = $3 and ext_id is not null`,
    [owner, want, JJ_SOURCE],
  )) as unknown as Array<{ id: number; ext_id: number }>;
  if (rows.length) {
    const reader = await wordReader(sql, owner, dict);
    for (const r of rows) await levelNovel(sql, owner, reader, Number(r.id), Number(r.ext_id));
  }
  const after = (await sql.query(`select ${COLUMNS} from chongfuxi_catalog where owner_email = $1 and id = any($2::bigint[])`, [owner, want])) as unknown as Array<
    Row & { levelled: boolean }
  >;
  return after.map((r) => itemOf({ ...r, bag: r.levelled ? {} : null }));
}

/**
 * A page of 晋江's library as filtered and ordered, live: its novels put in
 * the index (a mark or level kept) and given back in 晋江's order, levelled
 * now where they have been, the rest to be levelled as they are scrolled to.
 * Those marked Not for me are left out. Owner only.
 */
export async function exploreJj(sql: Sql, owner: string, dict: Dict, q: ExploreQuery): Promise<ExplorePage> {
  await ensureCatalog(sql);
  const page = Math.max(1, Math.min(Math.floor(Number(q.page) || 1), 1000));
  let got: Awaited<ReturnType<typeof exploreLibrary>>;
  try {
    got = await exploreLibrary({ ...q, page });
  } catch (e) {
    if (e instanceof JjError) throw new AgentError(e.message);
    throw e;
  }
  await indexNovels(sql, owner, got.novels);
  const urls = got.novels.map((n) => novelUrl(n.novelId));
  const rows = urls.length
    ? ((await sql.query(`select ${COLUMNS} from chongfuxi_catalog where owner_email = $1 and url = any($2::text[])`, [owner, urls])) as unknown as Array<
        Row & { levelled: boolean }
      >)
    : [];
  const byUrl = new Map(rows.map((r) => [r.url, r]));
  const shown = urls.map((u) => byUrl.get(u)).filter((r): r is Row & { levelled: boolean } => !!r && r.status !== "hidden");
  const levelled = shown.filter((r) => r.levelled).map((r) => Number(r.id));
  if (levelled.length) {
    const now = await relevel(sql, owner, await wordReader(sql, owner, dict), levelled);
    for (const r of shown) {
      const l = now.get(Number(r.id));
      if (l) {
        r.known = l.known;
        r.new_words = l.newWords;
      }
    }
  }
  return {
    items: shown.map((r) => itemOf({ ...r, bag: r.levelled ? {} : null })),
    page,
    pages: got.pages,
    more: got.pages ? page < got.pages : got.novels.length >= EXPLORE_PER_PAGE,
    hidden: rows.filter((r) => r.status === "hidden").length,
  };
}

/** 晋江's title search, its results put in the index (to be levelled as they are scrolled to). Owner only. */
export async function searchJj(sql: Sql, owner: string, q: string): Promise<{ found: number; added: number }> {
  await ensureCatalog(sql);
  const words = q.trim().slice(0, 30);
  if (!HAN.test(words)) throw new AgentError("search 晋江 in Chinese");
  let novels: JjListed[];
  try {
    novels = await searchTitles(words);
  } catch (e) {
    if (e instanceof JjError) throw new AgentError(e.message);
    throw e;
  }
  const [{ n: before }] = (await sql`select count(*)::int as n from chongfuxi_catalog where owner_email = ${owner}`) as unknown as Array<{ n: number }>;
  await indexNovels(sql, owner, novels);
  const [{ n: after }] = (await sql`select count(*)::int as n from chongfuxi_catalog where owner_email = ${owner}`) as unknown as Array<{ n: number }>;
  return { found: novels.length, added: after - before };
}

/**
 * The nightly crawl, a step at a time so being stopped loses nothing: the next
 * library pages into the index (a cursor walks the 200 pages, then starts
 * over, freshening scores), then the most popular novels not levelled, then
 * the cached levels gone stale. `budget` (ms) bounds it.
 */
export async function crawlCatalog(sql: Sql, owner: string, dict: Dict, opts: { pages?: number; level?: number; budget?: number } = {}) {
  await ensureCatalog(sql);
  const start = Date.now();
  const budget = opts.budget ?? CRAWL_BUDGET_MS;
  const left = () => budget - (Date.now() - start);
  const report = { pages: 0, indexed: 0, levelled: 0, failed: 0, relevelled: 0, errors: [] as string[] };
  const [cur] = (await sql`
    insert into chongfuxi_catalog_crawl (owner_email, source) values (${owner}, ${JJ_SOURCE})
    on conflict (owner_email, source) do update set source = excluded.source
    returning next_page
  `) as unknown as Array<{ next_page: number }>;
  let page = cur.next_page;
  for (let i = 0; i < (opts.pages ?? CRAWL_PAGES) && left() > 20_000; i++) {
    try {
      const novels = await fetchLibrary(page);
      report.indexed += (await indexNovels(sql, owner, novels)).length;
      report.pages++;
      page = page >= LIBRARY_PAGES || !novels.length ? 1 : page + 1;
      await sql`update chongfuxi_catalog_crawl set next_page = ${page} where owner_email = ${owner} and source = ${JJ_SOURCE}`;
    } catch (e) {
      if (!(e instanceof JjError)) throw e;
      report.errors.push(`page ${page}: ${e.message}`);
      break;
    }
  }
  const reader = await wordReader(sql, owner, dict);
  const todo = (await sql.query(
    `select id, ext_id from chongfuxi_catalog
     where owner_email = $1 and source = $2 and ext_id is not null and bag is null and status <> 'hidden'
       and (levelled_at is null or levelled_at < now() - make_interval(days => $3))
     order by score desc nulls last limit $4`,
    [owner, JJ_SOURCE, RETRY_DAYS, opts.level ?? CRAWL_LEVEL],
  )) as unknown as Array<{ id: number; ext_id: number }>;
  for (const r of todo) {
    if (left() < 15_000) break;
    if (await levelNovel(sql, owner, reader, Number(r.id), Number(r.ext_id))) report.levelled++;
    else report.failed++;
  }
  while (left() > 5_000) {
    const stale = (await sql.query(
      `select id from chongfuxi_catalog where owner_email = $1 and bag is not null and (known_at is null or known_at < now() - make_interval(hours => $2))
       order by known_at nulls first limit 200`,
      [owner, STALE_HOURS],
    )) as unknown as Array<{ id: number }>;
    if (!stale.length) break;
    report.relevelled += (await relevel(sql, owner, reader, stale.map((s) => Number(s.id)))).size;
  }
  await sql`update chongfuxi_catalog_crawl set at = now(), report = ${JSON.stringify(report)}::jsonb where owner_email = ${owner} and source = ${JJ_SOURCE}`;
  return report;
}

// ----------------------------------------------------------------- Muse --

const BRIEF = `The catalogue: everything the learner could watch or read next, levelled against their deck, on a page of its own for them to scroll and pick from. 晋江文学城 novels come in by themselves (the app crawls its library nightly and levels chapter 1 as they are scrolled to), so add other sources: shows, YouTube channels, podcasts, articles. Fill it in bulk: many items, each levelled by a sample, not one perfect pick. It is not a suggestion: they choose.

POST { items: [...] } to /api/chongfuxi/agent/catalog, up to ${CATALOG_PER_POST} at once. Each item:
{ "url" (its page: a channel, a playlist, a show's page; it identifies the item, and sending it again replaces it),
  "source" (where it is from, as they'd say it: "YouTube", "腾讯视频"…),
  "kind" (${CATALOG_KINDS.join(" | ")}: show for a drama or series, channel for a YouTube channel or playlist),
  "title" (in Chinese when it has a Chinese title), "titleEn"?, "creator"? (channel, author, or network),
  "image"? (a thumbnail or cover URL), "summary"? (one or two lines on what it is), "tags"? (up to 8: genre, setting, register),
  "units"? (how many episodes, videos or chapters), "names"? (the characters' names in the sample, counted as known),
  "sample": { "label" ("Episode 1", "第1章", or the video's title), "text"? (its subtitles or text), "url"? (or a link the app fetches: a YouTube video with Chinese captions, or a page) } }
The sample is the first episode or chapter (for a channel, a typical recent video), at least a few hundred characters, at most ${SAMPLE_MAX}. Send the text when you have it: the app's server is often refused by YouTube. Only its words are kept, so it is levelled again as the deck grows.
GET gives the brief and the items the learner wants ("want": bring them into Watch through /api/chongfuxi/agent/episodes, episode by episode, or into a page as a passage); ?status=new|hidden|done for the others. Once one is in Watch, POST { done: [url] }. DELETE { urls: [...] } takes items out.`;

/** What Muse sees: the brief, the bands and the items with one mark (want by default), levelled now. */
export async function catalogMaterial(sql: Sql, owner: string, dict: Dict, status: CatalogStatus = "want") {
  await ensureCatalog(sql);
  const rows = (await sql.query(`select ${COLUMNS} from chongfuxi_catalog where owner_email = $1 and status = $2 order by status_at desc nulls last limit 500`, [
    owner,
    status,
  ])) as unknown as Array<Row & { levelled: boolean }>;
  const now = await relevel(sql, owner, await wordReader(sql, owner, dict), rows.filter((r) => r.levelled).map((r) => Number(r.id)));
  const items = rows.map((r) => {
    const l = now.get(Number(r.id));
    return itemOf({ ...r, bag: r.levelled ? {} : null, known: l?.known ?? r.known, new_words: l?.newWords ?? r.new_words });
  });
  const [{ n }] = (await sql`select count(*)::int as n from chongfuxi_catalog where owner_email = ${owner}`) as unknown as Array<{ n: number }>;
  return { brief: BRIEF, bands: CATALOG_BANDS, kinds: CATALOG_KINDS, count: n, max: CATALOG_MAX, status, items };
}

/** Muse's hand-in: items added or replaced, levelled from their samples; and items marked brought into Watch. */
export async function writeCatalog(sql: Sql, owner: string, dict: Dict, input: Record<string, unknown>) {
  await ensureCatalog(sql);
  const done: string[] = [];
  if (Array.isArray(input.done)) {
    const urls = input.done.map(httpUrl).filter((u): u is string => !!u);
    if (urls.length) {
      const rows = (await sql`
        update chongfuxi_catalog set status = 'done', status_at = now() where owner_email = ${owner} and url = any(${urls}::text[]) returning url
      `) as unknown as Array<{ url: string }>;
      done.push(...rows.map((r) => r.url));
    }
  }
  const given = Array.isArray(input.items) ? input.items : [];
  if (!given.length && !done.length) throw new AgentError("give { items: [...] } or { done: [url] }");
  if (given.length > CATALOG_PER_POST) throw new AgentError(`at most ${CATALOG_PER_POST} items at once`);
  const [{ n }] = (await sql`select count(*)::int as n from chongfuxi_catalog where owner_email = ${owner}`) as unknown as Array<{ n: number }>;
  let room = CATALOG_MAX - n;
  const reader = given.length ? await wordReader(sql, owner, dict) : null;
  const written: Array<{ url: string; id: number; known: number; band: CatalogBand; words: number; replaced: boolean }> = [];
  const failed: Array<{ url: string | null; why: string }> = [];
  for (const raw of given) {
    const it = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const url = httpUrl(it.url);
    const fail = (why: string) => failed.push({ url: url ?? (typeof it.url === "string" ? it.url.slice(0, 200) : null), why });
    if (!url) {
      fail("url must be an http(s) link");
      continue;
    }
    if (novelIdOf(url)) {
      fail("晋江 novels come in by themselves: no need to send them");
      continue;
    }
    const title = text(it.title, 160);
    const source = text(it.source, 40);
    if (!title || !source) {
      fail("title and source are required");
      continue;
    }
    const kind = CATALOG_KINDS.includes(it.kind as CatalogKind) ? (it.kind as CatalogKind) : "other";
    const sample = (it.sample && typeof it.sample === "object" ? it.sample : {}) as Record<string, unknown>;
    let body = typeof sample.text === "string" ? sample.text : "";
    const sampleUrl = httpUrl(sample.url);
    if (!HAN.test(body) && sampleUrl) {
      try {
        body = (await fetchSource(sampleUrl)).text;
      } catch (e) {
        fail(e instanceof FetchError ? `sample: ${e.message}` : "sample: could not be fetched");
        continue;
      }
    }
    body = body.slice(0, SAMPLE_MAX);
    if (!HAN.test(body)) {
      fail("sample has no Chinese: give sample.text, or a sample.url the app can fetch");
      continue;
    }
    const names = (Array.isArray(it.names) ? it.names : [])
      .map((x) => text(x, 12))
      .filter((x): x is string => !!x && HAN.test(x))
      .slice(0, NAMES_MAX);
    const b = bagOf(body, names, reader!);
    if (b.words < 30) {
      fail("sample too short: a few hundred characters at least");
      continue;
    }
    const tags = (Array.isArray(it.tags) ? it.tags : [])
      .map((x) => text(x, 24))
      .filter((x): x is string => !!x)
      .slice(0, 8);
    const units = Number.isInteger(it.units) && (it.units as number) > 0 ? Math.min(it.units as number, 100_000) : null;
    const level = levelOf({ bag: b.bag, names, tokens: b.tokens }, reader!);
    const [exists] = (await sql`select id from chongfuxi_catalog where owner_email = ${owner} and url = ${url}`) as unknown as Array<{ id: number }>;
    if (!exists && room <= 0) {
      fail(`the catalogue holds ${CATALOG_MAX} items: DELETE some first`);
      continue;
    }
    const [row] = (await sql`
      insert into chongfuxi_catalog (owner_email, url, source, kind, title, title_en, creator, image, summary, tags, units, sample_label, names,
        bag, tokens, chars, first_known, known, new_words, known_at, levelled_at)
      values (${owner}, ${url}, ${source}, ${kind}, ${title}, ${text(it.titleEn, 160)}, ${text(it.creator, 80)}, ${httpUrl(it.image)},
        ${text(it.summary, 600)}, ${tags}, ${units}, ${text(sample.label, 80)}, ${names}, ${JSON.stringify(b.bag)}::jsonb, ${b.tokens}, ${b.chars},
        ${level.known}, ${level.known}, ${level.newWords}, now(), now())
      on conflict (owner_email, url) do update set
        source = excluded.source, kind = excluded.kind, title = excluded.title, title_en = excluded.title_en, creator = excluded.creator,
        image = excluded.image, summary = excluded.summary, tags = excluded.tags, units = excluded.units, sample_label = excluded.sample_label,
        names = excluded.names, bag = excluded.bag, tokens = excluded.tokens, chars = excluded.chars, first_known = excluded.first_known,
        known = excluded.known, new_words = excluded.new_words, known_at = now(), levelled_at = now(), level_error = null
      returning id
    `) as unknown as Array<{ id: number }>;
    if (!exists) room--;
    written.push({ url, id: Number(row.id), known: level.known, band: bandOf(level.known), words: b.tokens, replaced: !!exists });
  }
  return { written, failed, done };
}

/** Passages a long text is levelled from: this many, spread from its start to its end. */
const PASSAGES = 5;

/** A text short enough whole, else PASSAGES passages spread through it, each starting at a line or sentence. */
export function spreadSample(text: string, max = SAMPLE_MAX): { body: string; label: string } {
  if (text.length <= max) return { body: text, label: "the whole text" };
  const size = Math.floor(max / PASSAGES);
  const parts: string[] = [];
  for (let i = 0; i < PASSAGES; i++) {
    let start = Math.floor(((text.length - size) * i) / (PASSAGES - 1));
    if (i > 0) {
      const next = text.slice(start, start + 400).search(/[\n。！？]/);
      if (next >= 0) start += next + 1;
    }
    parts.push(text.slice(start, start + size));
  }
  return { body: parts.join("\n"), label: `${PASSAGES} passages from start to end` };
}

/** Where a link is from, as a source name: its host without www. */
const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/**
 * A link added by hand, levelled now: a 晋江 novel (indexed and levelled as the
 * crawl does), or any page, PDF or text file (read whole, levelled from all of
 * it or passages spread through it, only its words kept). Added again, it is
 * levelled again. Owner only.
 */
export async function addLink(sql: Sql, owner: string, dict: Dict, input: { url?: unknown; title?: unknown }): Promise<{ id: number; added: boolean }> {
  await ensureCatalog(sql);
  if (typeof input.url !== "string" || !input.url.trim()) throw new AgentError("give a link");
  const novel = novelIdOf(input.url);
  if (novel) {
    let info;
    try {
      info = await fetchInfo(novel);
    } catch (e) {
      throw e instanceof JjError ? new AgentError(e.message) : e;
    }
    const [had] = (await sql`select id from chongfuxi_catalog where owner_email = ${owner} and url = ${novelUrl(novel)}`) as unknown as Array<{ id: number }>;
    const [id] = await indexNovels(sql, owner, [
      { novelId: novel, title: info.title, author: info.author, pitch: info.pitch, tags: info.tags, genre: info.genre, finished: info.finished, size: info.size, score: null, names: info.names },
    ]);
    await levelNovel(sql, owner, await wordReader(sql, owner, dict), id, novel);
    return { id, added: !had };
  }
  let doc: Awaited<ReturnType<typeof fetchDocument>>;
  try {
    doc = await fetchDocument(input.url);
  } catch (e) {
    throw e instanceof FetchError ? new AgentError(e.message) : e;
  }
  const reader = await wordReader(sql, owner, dict);
  const sample = spreadSample(doc.text);
  const names = guessNames(sample.body, reader.isWord).slice(0, NAMES_MAX);
  const b = bagOf(sample.body, names, reader);
  if (b.words < 30) throw new AgentError("too little Chinese there to level: a few hundred characters at least");
  const level = levelOf({ bag: b.bag, names, tokens: b.tokens }, reader);
  const title = text(input.title, 160) ?? text(doc.title, 160) ?? hostOf(doc.url);
  const chars = [...doc.text].filter((c) => HAN.test(c)).length;
  const kind: CatalogKind = doc.format === "pdf" || chars > 60_000 ? "book" : "article";
  const meta = { size: chars, format: doc.format, pages: doc.pages, added: "link" };
  const [had] = (await sql`select id from chongfuxi_catalog where owner_email = ${owner} and url = ${doc.url}`) as unknown as Array<{ id: number }>;
  const [row] = (await sql`
    insert into chongfuxi_catalog (owner_email, url, source, kind, title, tags, meta, sample_label, names,
      bag, tokens, chars, first_known, known, new_words, known_at, levelled_at)
    values (${owner}, ${doc.url}, ${hostOf(doc.url)}, ${kind}, ${title}, ${[]}, ${JSON.stringify(meta)}::jsonb, ${sample.label}, ${names},
      ${JSON.stringify(b.bag)}::jsonb, ${b.tokens}, ${b.chars}, ${level.known}, ${level.known}, ${level.newWords}, now(), now())
    on conflict (owner_email, url) do update set
      kind = excluded.kind, title = excluded.title, meta = chongfuxi_catalog.meta || excluded.meta, sample_label = excluded.sample_label,
      names = excluded.names, bag = excluded.bag, tokens = excluded.tokens, chars = excluded.chars,
      known = excluded.known, new_words = excluded.new_words, known_at = now(), levelled_at = now(), level_error = null
    returning id
  `) as unknown as Array<{ id: number }>;
  return { id: Number(row.id), added: !had };
}

/** Items taken out by their links. */
export async function removeCatalog(sql: Sql, owner: string, input: Record<string, unknown>) {
  await ensureCatalog(sql);
  const urls = (Array.isArray(input.urls) ? input.urls : typeof input.url === "string" ? [input.url] : []).map(httpUrl).filter((u): u is string => !!u);
  if (!urls.length) throw new AgentError("give { urls: [...] }");
  const rows = (await sql`delete from chongfuxi_catalog where owner_email = ${owner} and url = any(${urls}::text[]) returning url`) as unknown as Array<{
    url: string;
  }>;
  return { removed: rows.map((r) => r.url) };
}
