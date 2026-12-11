// 晋江文学城 (jjwxc.net), read for the catalogue: its library (作品库, every
// novel by score, 50 a page, 200 pages), its title search, a novel's details
// from the app's JSON API, and a chapter's text. The pages are GB18030; the
// API is UTF-8 JSON. Parsing is kept apart from fetching so it can be tested on
// saved pages. Requests are spaced out by the callers:
// a few hundred a night, never the whole site at once. Exploring asks for one
// page of the filtered library (bookbase.php) as the owner scrolls.

import { JJ_FACETS, JJ_SORTS, type ExploreQuery, type JjFacet } from "@chongfuxi/lib/api";

export const JJ_SOURCE = "晋江文学城";
const WWW = "https://www.jjwxc.net";
const API = "https://app.jjwxc.net/androidapi";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const TIMEOUT_MS = 15_000;
/** The library's last page (it shows 200). */
export const LIBRARY_PAGES = 200;

export class JjError extends Error {}

/** A novel as a list shows it: enough to put it in the catalogue before it is levelled. */
export interface JjListed {
  novelId: number;
  title: string;
  author: string | null;
  /** The one-line pitch (一句话简介), when the list gives it. */
  pitch: string | null;
  tags: string[];
  /** 原创-言情-近代现代-爱情 */
  genre: string | null;
  finished: boolean | null;
  /** Characters written. */
  size: number | null;
  /** 作品积分, the site's own popularity score. */
  score: number | null;
  /** 主角 and 配角 as the search page lists them. */
  names: string[];
}

/** A novel's details from the app API. */
export interface JjInfo {
  novelId: number;
  title: string;
  author: string | null;
  cover: string | null;
  intro: string | null;
  pitch: string | null;
  tags: string[];
  genre: string | null;
  finished: boolean | null;
  size: number | null;
  chapters: number | null;
  /** The first chapter that must be bought (chapters before it are free). */
  vipFrom: number | null;
  favourites: number | null;
  names: string[];
  locked: boolean;
}

export const novelUrl = (id: number) => `${WWW}/onebook.php?novelid=${id}`;
export const chapterUrl = (id: number, chapter: number) => `${WWW}/onebook.php?novelid=${id}&chapterid=${chapter}`;
/** The phone page a novel is read on: where the catalogue sends the owner. */
export const readUrl = (id: number) => `https://m.jjwxc.net/book2/${id}`;
export const novelIdOf = (url: string): number | null => {
  const m = url.match(/jjwxc\.net\/(?:onebook\.php\?novelid=|book2\/)(\d+)/);
  return m ? Number(m[1]) : null;
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}
/** HTML to plain lines: <br> and block ends to newlines, tags dropped, entities decoded, blank lines and full-width indent gone. */
export function htmlText(html: string): string {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|h\d)>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .split("\n")
    .map((l) => l.replace(/^[\s　]+|[\s　]+$/g, ""))
    .filter(Boolean)
    .join("\n");
}
const num = (s: string | undefined | null): number | null => {
  if (!s) return null;
  const n = Number(s.replace(/[,\s]/g, ""));
  return Number.isFinite(n) ? n : null;
};
const tagsOf = (s: string | null | undefined): string[] =>
  (s ?? "")
    .split(/[\s,，、]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12);
/** Names from "主角：温以凡，桑延 ┃ 配角：…" or "主角：温以凡，桑延". */
export function namesIn(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(/(?:主角|配角)：([^┃|<\n]*)/g))
    for (const n of m[1].split(/[，,、\s]+/)) {
      const name = n.replace(/[（(].*$/, "").trim();
      if (/^[㐀-鿿·]{2,8}$/.test(name) && !out.includes(name)) out.push(name);
    }
  return out.slice(0, 40);
}

/** The library's and the rankings' rows (作品库, 排行榜): one per novel. */
export function parseLibrary(html: string): JjListed[] {
  const out: JjListed[] = [];
  // The filtered library (bookbase.php) has a grid of covers above its table: only the table's rows.
  const at = html.indexOf('class="cytable"');
  for (const row of (at >= 0 ? html.slice(at) : html).split(/<tr\b/i).slice(1)) {
    // The book's link carries its pitch and tags: in rel (the library, rankings), or in
    // title (the filtered library: "简介：pitch&#10;标签：tags").
    const book =
      row.match(/href="onebook\.php\?novelid=(\d+)"[^>]*?rel="([\s\S]*?)"[^>]*class="tooltip">([^<]+)<\/a>/) ??
      row.match(/href="onebook\.php\?novelid=(\d+)"[^>]*?title="(简介[\s\S]*?)"[^>]*>([^<]+)<\/a>/);
    if (!book) continue;
    const novelId = Number(book[1]);
    if (out.some((x) => x.novelId === novelId)) continue;
    const author = row.match(/oneauthor\.php\?authorid=\d+"[^>]*>([^<]+)<\/a>/)?.[1]?.trim() ?? null;
    // rel: the library's is "pitch<br />标签：tags"; a ranking's is the whole blurb.
    const rel = htmlText(decodeEntities(book[2]));
    const tagLine = rel.match(/标签：(.*)$/m)?.[1] ?? null;
    const pitch = rel.split("\n").find((l) => !l.startsWith("标签："))?.replace(/^简介：/, "").trim() || null;
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => htmlText(m[1]));
    const genre = cells.find((c) => /^[^\s]+-[^\s]+-/.test(c)) ?? null;
    const state = cells.find((c) => c === "完结" || c === "连载" || c === "连载中" || c === "暂停");
    const numbers = cells.filter((c) => /^[\d,]+$/.test(c)).map((c) => num(c)!);
    // Rank (rankings only) comes first; then size, then score.
    const [size, score] = numbers.length >= 3 ? numbers.slice(-2) : numbers.length === 2 ? numbers : [numbers[0] ?? null, null];
    out.push({
      novelId,
      title: decodeEntities(book[3]).trim(),
      author: author && decodeEntities(author),
      pitch: pitch ? pitch.slice(0, 120) : null,
      tags: tagsOf(tagLine),
      genre,
      finished: state ? state === "完结" : null,
      size: size ?? null,
      score: score ?? null,
      names: [],
    });
  }
  return out;
}

/** The title search's results. */
export function parseSearch(html: string): JjListed[] {
  const out: JjListed[] = [];
  for (const block of html.split(/<h3 class="title">/).slice(1)) {
    const id = block.match(/onebook\.php\?novelid=(\d+)/)?.[1];
    if (!id || out.some((x) => x.novelId === Number(id))) continue;
    const titleHtml = block.match(/<a[^>]*onebook\.php\?novelid=\d+[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? "";
    const intro = htmlText(block.match(/<div class="intro">([\s\S]*?)<\/div>/)?.[1] ?? "");
    const info = htmlText(block.match(/<div class="info">([\s\S]*?)<\/div>/)?.[1] ?? "").replace(/\n/g, " ");
    const title = htmlText(titleHtml).replace(/\n/g, "");
    if (!title) continue;
    out.push({
      novelId: Number(id),
      title,
      author: info.match(/作者：\s*([^┃]+?)\s*┃/)?.[1]?.trim() ?? null,
      pitch: intro ? intro.split("\n")[0].slice(0, 120) : null,
      tags: [],
      genre: info.match(/文章类型：\s*([^\s┃]+)/)?.[1] ?? null,
      finished: /进度：完结/.test(info) ? true : /进度：连载/.test(info) ? false : null,
      size: null,
      score: null,
      names: namesIn(info),
    });
  }
  return out;
}

/** A novel's details from the app API's JSON (novelbasicinfo). */
export function parseInfo(json: unknown): JjInfo | null {
  const j = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const id = num(String(j.novelId ?? ""));
  const title = typeof j.novelName === "string" ? decodeEntities(j.novelName).trim() : "";
  if (!id || !title) return null;
  const s = (k: string) => (typeof j[k] === "string" && (j[k] as string).trim() ? (j[k] as string).trim() : null);
  const names = new Set<string>(namesIn(`${s("protagonist") ?? ""} ┃ ${s("costar") ?? ""}`));
  if (Array.isArray(j.characters))
    for (const c of j.characters as Array<Record<string, unknown>>) {
      const n = typeof c?.character_name === "string" ? c.character_name.trim() : "";
      if (/^[㐀-鿿·]{2,8}$/.test(n)) names.add(n);
    }
  const intro = s("novelIntro");
  const cover = s("novelCover");
  return {
    novelId: id,
    title,
    author: s("authorName"),
    cover: cover && /^https:\/\//.test(cover) && j.isSystemCover !== "1" ? cover : null,
    intro: intro ? htmlText(decodeEntities(intro)).slice(0, 1200) : null,
    pitch: s("novelIntroShort"),
    tags: tagsOf(s("novelTags")),
    genre: s("novelClass"),
    finished: s("novelStep") === "2" ? true : s("novelStep") ? false : null,
    size: num(s("novelSize")),
    chapters: num(s("novelChapterCount")) ?? num(s("maxChapterId")),
    vipFrom: num(s("vipChapterid")) || null,
    favourites: num(s("novelbefavoritedcount")),
    names: [...names].slice(0, 40),
    locked: s("islock") !== null && s("islock") !== "0",
  };
}

/** A chapter's text from its page: the lines of the chapter, without the title lines above it. */
export function parseChapter(html: string): string {
  const at = html.indexOf('id="paragraph_comment_content"');
  if (at < 0) return "";
  const start = html.indexOf(">", at) + 1;
  // The chapter is one run of text with <br>s, closed by the first </div>.
  const end = html.indexOf("</div>", start);
  const lines = htmlText(html.slice(start, end < 0 ? undefined : end)).split("\n");
  // 《书名》, date/author and 第一章 head the chapter: dropped.
  while (lines.length && (lines[0].length < 20 && !/[。！？…”]$/.test(lines[0]))) lines.shift();
  return lines.join("\n");
}

let last = 0;
/** One request at a time, at least this far apart (ms), from this server. */
const GAP_MS = 400;
async function get(url: string): Promise<Response> {
  const wait = last + GAP_MS - Date.now();
  last = Math.max(Date.now(), last + GAP_MS);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,application/json" }, signal: ctl.signal, cache: "no-store" });
    if (!res.ok) throw new JjError(`晋江 answered ${res.status}`);
    return res;
  } catch (e) {
    if (e instanceof JjError) throw e;
    throw new JjError("晋江 couldn't be reached");
  } finally {
    clearTimeout(timer);
  }
}
const gbk = async (res: Response) => new TextDecoder("gb18030").decode(await res.arrayBuffer());
/** The site wants its search words in GB18030, percent-encoded. */
export function gbkQuery(s: string): string {
  // TextEncoder only does UTF-8, so each character is looked up through a decoder's inverse: built once.
  return [...s].map((ch) => (/^[A-Za-z0-9]$/.test(ch) ? ch : (GBK.get(ch) ?? encodeURIComponent(ch)))).join("");
}
const GBK = (() => {
  // Every two-byte GB18030 code decodes to one character: the inverse is the encoder for Han.
  const map = new Map<string, string>();
  const dec = new TextDecoder("gb18030");
  for (let a = 0x81; a <= 0xfe; a++)
    for (let b = 0x40; b <= 0xfe; b++) {
      if (b === 0x7f) continue;
      const ch = dec.decode(new Uint8Array([a, b]));
      if (ch.length === 1 && !map.has(ch)) map.set(ch, `%${a.toString(16).toUpperCase()}%${b.toString(16).toUpperCase()}`);
    }
  return map;
})();

/** A page of the library, by score (1 to LIBRARY_PAGES). */
export async function fetchLibrary(page: number): Promise<JjListed[]> {
  return parseLibrary(await gbk(await get(`${WWW}/bookbase_slave.php?t=0&booktype=&opt=&orderstr=2&endstr=&page=${page}`)));
}
/** The library filtered as 晋江's own 作品库 page filters it (bookbase.php), 100 novels a page. */
export const EXPLORE_PER_PAGE = 100;

/** The query's address on 晋江, every facet checked against those it offers. */
export function exploreUrl(q: ExploreQuery): string {
  const pick = (f: JjFacet) => ((JJ_FACETS[f].values as ReadonlyArray<readonly [string, string, string]>).some(([v]) => v === q[f]) ? q[f]! : "0");
  const sort = JJ_SORTS.some(([v]) => v === q.sort) ? q.sort! : "2";
  const page = Math.max(1, Math.min(Math.floor(Number(q.page) || 1), 1000));
  // One word: two (美食,校园) come back as neither, a list of unrelated books.
  const kw = (q.keywords ?? "").trim().split(/[\s,，、]+/)[0].slice(0, 30);
  return (
    `${WWW}/bookbase.php?fw=0&yc=0&xx=${pick("xx")}&mainview=0&sd=${pick("sd")}&lx=${pick("lx")}&bq=-1` +
    `&sortType=${sort}&isfinish=${pick("isfinish")}&collectiontypes=ors&searchkeywords=${gbkQuery(kw)}&page=${page}`
  );
}
/** The last page a filtered library page links to (its m_p), or null. */
export const lastPageOf = (html: string): number | null => num(html.match(/[?&]m_p=(\d+)/)?.[1]);

/** A page of the library, filtered and ordered as asked, and how many pages there are. */
export async function exploreLibrary(q: ExploreQuery): Promise<{ novels: JjListed[]; pages: number | null }> {
  const html = await gbk(await get(exploreUrl(q)));
  return { novels: parseLibrary(html), pages: lastPageOf(html) };
}

/** Novels whose title has the words. */
export async function searchTitles(q: string, page = 1): Promise<JjListed[]> {
  return parseSearch(await gbk(await get(`${WWW}/search.php?kw=${gbkQuery(q)}&t=1&p=${page}`)));
}
export async function fetchInfo(id: number): Promise<JjInfo> {
  const res = await get(`${API}/novelbasicinfo?novelId=${id}`);
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new JjError("晋江's novel details weren't readable");
  }
  const info = parseInfo(json);
  if (!info) throw new JjError("晋江 has no such novel");
  return info;
}
/** A chapter's text, and the characters its page's keywords name (主角：…), for novels the API lists none for. */
export async function fetchChapter(id: number, chapter: number): Promise<{ text: string; names: string[] }> {
  const html = await gbk(await get(chapterUrl(id, chapter)));
  return { text: parseChapter(html), names: namesIn(html.match(/<meta name="Keywords" content="([^"]*)"/i)?.[1] ?? "") };
}
