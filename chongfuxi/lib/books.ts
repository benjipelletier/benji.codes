// Reading a book chapter in an easy version and as written (the owner: "a
// Genius-style annotated reader for Chinese text"; two levels, their choice,
// where the first plan had three). The easy version is written once and kept;
// when their vocabulary has outgrown it the reader offers to write it again
// ("we re build only when makes sense": never by itself), and it is gone once
// the original is over 98% known. Pure: how a chapter is cut into chunks that line up across the levels, the
// share of known words each level aims for, and how highlights are laid over
// a text. The server (app/api/chongfuxi/books.ts) and the reader
// (components/Books.tsx) share it.

/** 1 简单版 (short sentences in everyday words, the chapter's must-words kept), 3 原文 (as written). 2 is room for one in between (进阶版), not offered: see LEVELS. */
export type BookLevel = 1 | 2 | 3;
export type RewrittenLevel = 1 | 2;
export type BookMode = "study" | "pleasure";

export const LEVEL_NAME: Record<BookLevel, { zh: string; en: string }> = {
  1: { zh: "简单版", en: "Easy" },
  2: { zh: "进阶版", en: "In between" },
  3: { zh: "原文", en: "Original" },
};

/** The levels offered, easiest first. Put 2 back here and it is on the switch, written and measured like the easy one. */
export const LEVELS: BookLevel[] = [1, 3];
export const REWRITTEN = LEVELS.filter((l): l is RewrittenLevel => l !== 3);
/** The questions wait for this level to be read (the owner reads the easy version through first, then the original). */
export const QUESTIONS_AFTER: BookLevel = 3;

/** Once more than this share of the original is known there is no rewritten version any more (the owner's rule). */
export const OWN_FEET = 0.98;

/**
 * The levels a chapter has now: past OWN_FEET only the original, except that
 * a version the owner is part way through stays until it is finished.
 */
export const levelsFor = (original: number, underWay: (l: BookLevel) => boolean): BookLevel[] =>
  LEVELS.filter((l) => l === 3 || original <= OWN_FEET || underWay(l));

export type MarkTier = "must" | "nice";

/**
 * What each level shows: the tiers highlighted, and whether a tap opens the
 * card. The easy version is for clean reading, must-words only; it carries
 * the chapter's must-words, so their cards open there too. Change it here.
 */
export const LEVEL_SHOWS: Record<BookLevel, { tiers: MarkTier[]; cards: boolean }> = {
  1: { tiers: ["must"], cards: true },
  2: { tiers: ["must", "nice"], cards: true },
  3: { tiers: ["must", "nice"], cards: true },
};

/** Pleasure hides the nice highlights at every level. */
export const showsTier = (level: BookLevel, mode: BookMode, tier: MarkTier) =>
  LEVEL_SHOWS[level].tiers.includes(tier) && (mode === "study" || tier === "must");

export interface Band {
  min: number;
  max: number;
}

/** The share of words known each rewrite aims for (0–1): the owner's figures, to tune. */
export const LEVEL_BAND: Record<RewrittenLevel, Band> = { 1: { min: 0.93, max: 0.97 }, 2: { min: 0.86, max: 0.92 } };
/** Tries at a level before the closest one stands. */
export const TRIES_MAX = 3;
/** A rewrite is a step easier than the original by at least this much, so a chapter that is easy already isn't made harder. */
const STEP: Record<RewrittenLevel, number> = { 1: 0.05, 2: 0.02 };

/** A level's band for a chapter whose original measures `original`: LEVEL_BAND, moved up when the original is nearly there already. */
export function bandFor(level: RewrittenLevel, original: number): Band {
  const band = LEVEL_BAND[level];
  const min = Math.min(Math.max(band.min, original + STEP[level]), level === 1 ? 0.97 : 0.95);
  return { min, max: Math.min(1, Math.max(band.max, min + (band.max - band.min) * 0.75)) };
}

/** How far a share is outside a band (0 inside it). */
export const outside = (share: number, band: Band) => Math.max(0, band.min - share, share - band.max);

/** Writing a level again is offered only when the unread part is this far over its band... */
const DRIFT_OVER = 0.005;
/** ...and the level reads this much easier than when it was written: new words learnt, not a rewrite that landed high. */
const DRIFT_GAIN = 0.01;

/** Whether the owner's vocabulary has outgrown a rewrite. Falling short never counts: words aren't unlearnt. */
export const outgrown = (unread: number, now: number, written: number, band: Band) =>
  unread > band.max + DRIFT_OVER && now >= written + DRIFT_GAIN;

const HAN = /[㐀-鿿]/;
export const hanCount = (s: string) => [...s].filter((c) => HAN.test(c)).length;

/** A chunk is a few paragraphs: closed once it has this many Chinese characters, and never far past the most. */
const CHUNK_MIN = 160;
const CHUNK_MAX = 360;

const END = new Set([..."。！？!?…"]);
const CLOSE = new Set([..."”’」』）)》\""]);

/** A line cut into sentences, nothing dropped: joined back they are the line. */
export function cutSentences(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  const chars = [...line];
  for (let i = 0; i < chars.length; i++) {
    cur += chars[i];
    if (!END.has(chars[i])) continue;
    while (i + 1 < chars.length && (END.has(chars[i + 1]) || CLOSE.has(chars[i + 1]))) cur += chars[++i];
    out.push(cur);
    cur = "";
  }
  if (cur) {
    // What is left with no Chinese in it (a stray quote) stays with the sentence before.
    if (out.length && !HAN.test(cur)) out[out.length - 1] += cur;
    else out.push(cur);
  }
  return out;
}

/** The text's paragraphs: its lines, trimmed (indents too), the empty ones gone. */
export const paragraphsOf = (text: string) =>
  text
    .split(/\r?\n+/)
    .map((l) => l.replace(/^[\s\u3000]+|[\s\u3000]+$/g, ""))
    .filter(Boolean);

/** A chapter cut into chunks of whole paragraphs; only a paragraph longer than a chunk is cut, at a sentence. */
export function chunkText(text: string): string[] {
  const pieces: string[] = [];
  for (const p of paragraphsOf(text)) {
    if (hanCount(p) <= CHUNK_MAX) {
      pieces.push(p);
      continue;
    }
    let cur = "";
    for (const s of cutSentences(p)) {
      if (cur && hanCount(cur) + hanCount(s) > CHUNK_MAX) {
        pieces.push(cur);
        cur = "";
      }
      cur += s;
    }
    if (cur) pieces.push(cur);
  }
  const chunks: string[] = [];
  let cur: string[] = [];
  let size = 0;
  for (const p of pieces) {
    const n = hanCount(p);
    if (cur.length && size + n > CHUNK_MAX) {
      chunks.push(cur.join("\n"));
      cur = [];
      size = 0;
    }
    cur.push(p);
    size += n;
    if (size >= CHUNK_MIN) {
      chunks.push(cur.join("\n"));
      cur = [];
      size = 0;
    }
  }
  if (cur.length) {
    // A last scrap joins the chunk before it.
    if (chunks.length && size < CHUNK_MIN / 3) chunks[chunks.length - 1] += `\n${cur.join("\n")}`;
    else chunks.push(cur.join("\n"));
  }
  return chunks;
}

/** What a site puts around a chapter: links to the next one, the menu, its notices. Only a short line is taken for one. */
const FURNITURE =
  /上一[章页篇节]|下一[章页篇节]|返回|目录|首页|书签|收藏|推荐票|月票|加入书架|书架|手机阅读|手机版|最新章节|全文阅读|在线阅读|免费阅读|本站|版权|转载|备案|ICP|copyright|www\.|\.com|https?:|字体|字号|上翻|键盘|点击|关注|公众号|扫码|评论|登录|注册|当前位置|作者[:：]|更新时间|字数[:：]|阅读量/i;
const FURNITURE_MAX = 40;

/** A fetched page's lines with the site's own taken off, and the chapter's title when it is only repeated as the first line. */
export function withoutFurniture(text: string, title: string | null = null): string {
  const bare = (s: string) => [...s].filter((c) => HAN.test(c)).join("");
  const name = title ? bare(title) : "";
  const lines = paragraphsOf(text).filter((l) => hanCount(l) > FURNITURE_MAX || !FURNITURE.test(l));
  while (lines.length > 1 && name && bare(lines[0]) && hanCount(lines[0]) <= FURNITURE_MAX && (name.includes(bare(lines[0])) || bare(lines[0]).includes(name))) lines.shift();
  return lines.join("\n");
}

/** A stretch of a line with a highlight, by the mark's number. */
export interface Span {
  from: number;
  to: number;
  m: number;
}

/** A run of a sentence: plain, or under a mark. */
export interface Seg {
  t: string;
  /** Index into the chapter's marks. */
  m?: number;
  /** The mark was already met earlier in the chapter at this level. */
  again?: true;
}

export interface BookSentence {
  /** The same for the same words wherever they stand, so what is kept about a sentence (a picture, say) goes when it is rewritten. */
  key: string;
  segs: Seg[];
}

/** A short stable key for a sentence (FNV-1a, 53 bits' worth in two halves). */
export function sentenceKey(zh: string): string {
  let a = 0x811c9dc5;
  let b = 0x1b873593;
  for (let i = 0; i < zh.length; i++) {
    const c = zh.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

/**
 * A line with its highlights laid on, cut into sentences. Longer spans go
 * down first, so a word inside an annotated phrase keeps its own mark.
 * `seen` holds the marks met so far at this level, and grows.
 */
export function paint(line: string, spans: Span[], seen: Set<number>): BookSentence[] {
  const over: Array<Span | null> = new Array(line.length).fill(null);
  for (const s of [...spans].sort((x, y) => y.to - y.from - (x.to - x.from) || x.from - y.from)) for (let i = s.from; i < s.to; i++) over[i] = s;
  const again = new Map<Span, boolean>();
  for (const s of [...spans].sort((x, y) => x.from - y.from || y.to - x.to)) {
    again.set(s, seen.has(s.m));
    seen.add(s.m);
  }
  const out: BookSentence[] = [];
  let at = 0;
  for (const zh of cutSentences(line)) {
    const segs: Seg[] = [];
    for (let i = at; i < at + zh.length; ) {
      const s = over[i];
      let j = i + 1;
      while (j < at + zh.length && over[j] === s) j++;
      const t = line.slice(i, j);
      segs.push(s ? { t, m: s.m, ...(again.get(s) ? { again: true as const } : {}) } : { t });
      i = j;
    }
    out.push({ key: sentenceKey(zh), segs });
    at += zh.length;
  }
  return out;
}
