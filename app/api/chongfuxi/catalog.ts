// The catalogue: things to watch or read, levelled for the owner. The owner's
// agent (Muse) sources them in bulk (YouTube channels, dramas, 晋江 novels…)
// and hands each in with a sample, its first episode or chapter. The sample is
// split into words as the text analyser splits it and only the words are kept,
// with how often each is said: never the text. So every item is levelled again
// against the deck each time the catalogue is opened, and gets easier as words
// are learnt. The owner scrolls it, marks what to process (Muse then brings it
// into Watch in full) or hides what isn't for them. Choosing for them is a
// later step (the owner: "later on we can build the suggestion engine").
//
// Owner only, like the episodes: titles and summaries are other people's.

import type { CatalogBand, CatalogDetail, CatalogItem, CatalogKind, CatalogStatus } from "@chongfuxi/lib/api";
import type { Dict } from "@chongfuxi/lib/dict";
import type { Sql } from "./db";
import { AgentError } from "./agent";
import { wordReader } from "./analyse";
import { FetchError } from "./fetchtext";
import { fetchSource } from "./reading";
import { wordLooks } from "./review";

/** Items in one hand-in; the catalogue's size; a sample's characters; the words kept from one. */
export const CATALOG_PER_POST = 25;
export const CATALOG_MAX = 3000;
const SAMPLE_MAX = 40_000;
const BAG_MAX = 5000;
/** Names an item may give, counted as known (a novel's characters, a show's cast). */
const NAMES_MAX = 60;
/** New words shown on an item, most said first. */
const NEW_SHOWN = 16;

export const CATALOG_KINDS: CatalogKind[] = ["show", "channel", "video", "novel", "article", "podcast", "other"];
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
      title text not null,
      title_en text,
      creator text,
      image text,
      summary text,
      tags text[] not null default '{}',
      units int,
      sample_label text,
      names text[] not null default '{}',
      bag jsonb not null,
      tokens int not null,
      chars int not null,
      first_known real not null,
      status text not null default 'new',
      status_at timestamptz,
      added_at timestamptz not null default now(),
      measured_at timestamptz not null default now(),
      primary key (owner_email, id),
      unique (owner_email, url)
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
  sample_label: string | null;
  names: string[];
  bag: Record<string, number>;
  tokens: number;
  chars: number;
  first_known: number;
  status: CatalogStatus;
  status_at: string | null;
  added_at: string;
  measured_at: string;
};

type Reader = Awaited<ReturnType<typeof wordReader>>;

/** An item's level now: the share of its sample's words known, and its distinct words not known. */
function levelOf(r: Pick<Row, "bag" | "names" | "tokens">, reader: Reader) {
  const names = new Set(r.names);
  let known = 0;
  let fresh = 0;
  for (const [w, n] of Object.entries(r.bag)) {
    if (names.has(w) || reader.known(w)) known += n;
    else fresh++;
  }
  return { known: r.tokens ? Math.round((known / r.tokens) * 1000) / 1000 : 0, newWords: fresh };
}

function itemOf(r: Row, reader: Reader): CatalogItem {
  const level = levelOf(r, reader);
  return {
    id: Number(r.id),
    url: r.url,
    source: r.source,
    kind: r.kind,
    title: r.title,
    titleEn: r.title_en,
    creator: r.creator,
    image: r.image,
    tags: r.tags ?? [],
    units: r.units,
    sample: r.sample_label,
    words: r.tokens,
    chars: r.chars,
    known: level.known,
    firstKnown: r.first_known,
    band: bandOf(level.known),
    newWords: level.newWords,
    status: r.status,
    addedAt: Date.parse(r.added_at),
  };
}

const COLUMNS = `id, url, source, kind, title, title_en, creator, image, summary, tags, units, sample_label, names, bag, tokens, chars,
  first_known, status, status_at, added_at, measured_at`;

/** Every item, levelled now, newest first. Owner only. */
export async function listCatalog(sql: Sql, owner: string, dict: Dict, status?: CatalogStatus): Promise<CatalogItem[]> {
  await ensureCatalog(sql);
  const rows = (await sql.query(
    `select ${COLUMNS} from chongfuxi_catalog where owner_email = $1 and ($2::text is null or status = $2) order by added_at desc, id desc`,
    [owner, status ?? null],
  )) as unknown as Row[];
  if (!rows.length) return [];
  const reader = await wordReader(sql, owner, dict);
  return rows.map((r) => itemOf(r, reader));
}

/** One item with its summary and the new words its sample says most. Owner only. */
export async function catalogDetail(sql: Sql, owner: string, dict: Dict, id: number): Promise<CatalogDetail | null> {
  await ensureCatalog(sql);
  const [r] = (await sql.query(`select ${COLUMNS} from chongfuxi_catalog where owner_email = $1 and id = $2`, [owner, id])) as unknown as Row[];
  if (!r) return null;
  const reader = await wordReader(sql, owner, dict);
  const names = new Set(r.names);
  const fresh = Object.entries(r.bag)
    .filter(([w]) => !names.has(w) && HAN.test(w) && !reader.known(w))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, NEW_SHOWN);
  const look = await wordLooks(sql, owner, fresh.map(([w]) => w));
  return {
    ...itemOf(r, reader),
    summary: r.summary,
    names: r.names,
    newList: fresh.map(([word, count]) => ({ word, count, pinyin: look(word)?.p ?? null, gloss: look(word)?.gloss ?? null })),
  };
}

/** The owner's mark on an item: process it (Muse brings it into Watch), not for me, or back to new. */
export async function markCatalog(sql: Sql, owner: string, id: number, status: unknown): Promise<boolean> {
  await ensureCatalog(sql);
  if (status !== "want" && status !== "hidden" && status !== "new") throw new AgentError("status is want, hidden or new");
  const rows = (await sql`
    update chongfuxi_catalog set status = ${status}, status_at = now() where owner_email = ${owner} and id = ${id} returning id
  `) as unknown as Array<{ id: number }>;
  return rows.length > 0;
}

const BRIEF = `The catalogue: everything the learner could watch or read next, levelled against their deck, for them to scroll and pick from. Fill it in bulk from a few sources at a time (say YouTube channels or playlists with Chinese captions, Chinese dramas, novels on 晋江文学城): many items, each levelled by a sample, not one perfect pick. It is not a suggestion: they choose.

POST { items: [...] } to /api/chongfuxi/agent/catalog, up to ${CATALOG_PER_POST} at once. Each item:
{ "url" (its page: a channel, a playlist, a show's page, a novel's index; it identifies the item, and sending it again replaces it),
  "source" (where it is from, as they'd say it: "YouTube", "晋江文学城", "腾讯视频"…),
  "kind" (${CATALOG_KINDS.join(" | ")}: show for a drama or series, channel for a YouTube channel or playlist),
  "title" (in Chinese when it has a Chinese title), "titleEn"?, "creator"? (channel, author, or network),
  "image"? (a thumbnail or cover URL), "summary"? (one or two lines on what it is, in English), "tags"? (up to 8: genre, setting, register),
  "units"? (how many episodes, videos or chapters), "names"? (the characters' names in the sample, counted as known),
  "sample": { "label" ("Episode 1", "第1章", or the video's title), "text"? (its subtitles or chapter text), "url"? (or a link the app fetches: a YouTube video with Chinese captions, or a page) } }
The sample is the first episode or chapter (for a channel, a typical recent video), at least a few hundred characters, at most ${SAMPLE_MAX}. Send the text when you have it: the app's server is often refused by YouTube. Only its words are kept, so it is levelled again as the deck grows.
GET gives every item with its level now ("known", the share of words known, and "band": easy at ${CATALOG_BANDS[0].min * 100}% or more, prep from ${CATALOG_BANDS[1].min * 100}%, stretch from ${CATALOG_BANDS[2].min * 100}%, hard below) and their mark: "want" means process it (bring it into Watch through /api/chongfuxi/agent/episodes, episode by episode, or for reading as a passage), "hidden" not for them. ?status=want lists just those. Once one is in Watch, POST { done: [url] }. DELETE { urls: [...] } takes items out.
Spread across levels and kinds rather than only what fits now: they want to see the whole landscape.`;

/** What Muse sees: the brief, the bands and every item with its level and the owner's mark. */
export async function catalogMaterial(sql: Sql, owner: string, dict: Dict, status?: CatalogStatus) {
  const items = await listCatalog(sql, owner, dict, status);
  return { brief: BRIEF, bands: CATALOG_BANDS, kinds: CATALOG_KINDS, count: items.length, max: CATALOG_MAX, items };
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
    const words = reader!.split(body, names);
    if (words.length < 30) {
      fail("sample too short: a few hundred characters at least");
      continue;
    }
    const counts = new Map<string, number>();
    for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
    const bag = Object.fromEntries([...counts].sort((a, b) => b[1] - a[1]).slice(0, BAG_MAX));
    const tokens = Object.values(bag).reduce((a, b) => a + b, 0);
    const chars = [...body].filter((c) => HAN.test(c)).length;
    const tags = (Array.isArray(it.tags) ? it.tags : [])
      .map((x) => text(x, 24))
      .filter((x): x is string => !!x)
      .slice(0, 8);
    const units = Number.isInteger(it.units) && (it.units as number) > 0 ? Math.min(it.units as number, 100_000) : null;
    const level = levelOf({ bag, names, tokens }, reader!);
    const [exists] = (await sql`select id from chongfuxi_catalog where owner_email = ${owner} and url = ${url}`) as unknown as Array<{ id: number }>;
    if (!exists && room <= 0) {
      fail(`the catalogue holds ${CATALOG_MAX} items: DELETE some first`);
      continue;
    }
    const [row] = (await sql`
      insert into chongfuxi_catalog (owner_email, url, source, kind, title, title_en, creator, image, summary, tags, units, sample_label, names, bag, tokens, chars, first_known)
      values (${owner}, ${url}, ${source}, ${kind}, ${title}, ${text(it.titleEn, 160)}, ${text(it.creator, 80)}, ${httpUrl(it.image)},
        ${text(it.summary, 600)}, ${tags}, ${units}, ${text(sample.label, 80)}, ${names}, ${JSON.stringify(bag)}::jsonb, ${tokens}, ${chars}, ${level.known})
      on conflict (owner_email, url) do update set
        source = excluded.source, kind = excluded.kind, title = excluded.title, title_en = excluded.title_en, creator = excluded.creator,
        image = excluded.image, summary = excluded.summary, tags = excluded.tags, units = excluded.units, sample_label = excluded.sample_label,
        names = excluded.names, bag = excluded.bag, tokens = excluded.tokens, chars = excluded.chars, first_known = excluded.first_known,
        measured_at = now()
      returning id
    `) as unknown as Array<{ id: number }>;
    if (!exists) room--;
    written.push({ url, id: Number(row.id), known: level.known, band: bandOf(level.known), words: tokens, replaced: !!exists });
  }
  return { written, failed, done };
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
