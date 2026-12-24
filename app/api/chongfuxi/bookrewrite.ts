// The easy version of a chapter written by the app (books.ts), for the agent
// can post it too: on a press, never by itself, since each go costs a model
// call. A chapter is written a stretch of chunks at a time, each stretch
// measured against the corpus and tried again with what was too hard, up to
// TRIES_MAX times, the nearest to the band kept. One request makes one try:
// the reader calls again with the step it is handed, so a long chapter never
// runs into the server's time limit and the text fills in as it is read.
//
// Look up's model and effort (never lower), on the key the app already has.

import Anthropic from "@anthropic-ai/sdk";
import type { BookRewriteStep } from "@chongfuxi/lib/api";
import { LEVEL_NAME, OWN_FEET, REWRITTEN, TRIES_MAX, bandFor, hanCount, type RewrittenLevel } from "@chongfuxi/lib/books";
import type { Dict } from "@chongfuxi/lib/dict";
import { BookError, measureChapter, offerText, rowOf, textsOf, type Offered } from "./books";
import type { Sql } from "./db";
import { EFFORT, MODEL } from "./lookup";
import { knownWords } from "./paragraph";

/** Chinese characters of the original written in one go, about. */
const STRETCH = 2400;
/** Strongest known deck words shown to the writer. */
const KNOWN_SHOWN = 500;
const HAN = /[㐀-鿿]/;

const HOW: Record<RewrittenLevel, string> = {
  1: `Write 简单版: the same story told simply. Short sentences, one thing each. Everyday words in place of literary, rare or technical ones. Dialect and slang into plain Mandarin. Break up long descriptions, but lose nothing the plot needs: who does what, what is found, what is said, what is frightening.`,
  2: `Write 进阶版: the same text in plain standard Mandarin. Untangle long sentences and turn dialect and slang into ordinary words, but stay close to the original's own wording and detail.`,
};

const SYSTEM = `You rewrite chapters of Chinese books for one learner, so they can follow the story now and read the original after. You get a stretch of the chapter cut into numbered chunks, and rewrite each chunk.

Rules, whatever the level:
- Chunk for chunk: chunk 4 of yours tells exactly what chunk 4 of the original tells, no more. Keep its paragraphs apart with a line break, and keep dialogue as dialogue.
- Keep every word under KEEP in the chunk that has it, as written: the learner is there to meet those words. Make the sentence around each one easy, so it can be guessed.
- Names of people and places stay as they are.
- Other words should be ones the learner knows. HARD lists words of the original they don't know: say those another way. KNOWN is a sample of what they do know.
- Simplified Chinese only. No notes, no pinyin, no English, nothing added to the story.
- Don't copy the original's sentences where they are hard; say it in your own.`;

const SCHEMA = {
  type: "object",
  properties: {
    chunks: {
      type: "array",
      items: {
        type: "object",
        properties: { index: { type: "integer" }, text: { type: "string" } },
        required: ["index", "text"],
        additionalProperties: false,
      },
    },
  },
  required: ["chunks"],
  additionalProperties: false,
};

/** The stretch of chunks starting at `from`. */
function stretch(chunks: string[], from: number): number {
  let n = 0;
  let to = from;
  while (to < chunks.length && (to === from || n + hanCount(chunks[to]) <= STRETCH)) n += hanCount(chunks[to++]);
  return to;
}

export interface Rewritten extends Offered {
  /** The next try or stretch to ask for; null when the level is written. */
  next: BookRewriteStep | null;
}

/**
 * One try at a stretch of a level: { id, write: level, from? } to begin (at
 * the first chunk not read), then { id, write: level, step } with each
 * `next` until it is null.
 */
export async function rewriteStep(sql: Sql, owner: string, dict: Dict, input: Record<string, unknown>): Promise<Rewritten> {
  const key = process.env.CHONGFUXI_ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY;
  if (!key) throw new BookError("No Anthropic API key is set (CHONGFUXI_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY).");
  const r = await rowOf(sql, owner, Number(input.id) || 0);
  const level = REWRITTEN.find((l) => l === input.write);
  if (!level) throw new BookError("No such level to write.");
  const last = r.chunks.length;
  const whole = (v: unknown, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < max ? v : null);
  const given = (input.step ?? null) as Record<string, unknown> | null;
  const texts = (await textsOf(sql, owner, r.id)).get(level)?.texts ?? [];
  const from = whole(given ? given.from : input.from, last) ?? 0;
  const to = stretch(r.chunks, from);
  const tries = given ? (whole(given.tries, TRIES_MAX) ?? 0) : 0;
  const scope = r.chunks.flatMap((_, i) => (i >= from && i < to ? [i] : []));

  const old = r.chunks.map((_, i) => texts[i] ?? null);
  const m = await measureChapter(sql, owner, dict, r, new Map([[level, old]]));
  const original = m.share(3);
  if (original > OWN_FEET) throw new BookError("You know over 98% of the original: read that.");
  const band = bandFor(level, original);
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const must = new Set([...m.ranked.values()].filter((w) => w.tier === "must").map((w) => w.word));
  const hard = m.unknownIn(3, scope).map((u) => u.word).filter((w) => !must.has(w));
  const known = await knownWords(sql, owner, KNOWN_SHOWN);
  const chunks = scope.map((index) => ({ index, text: r.chunks[index], KEEP: [...must].filter((w) => r.chunks[index].includes(w)) }));
  const parts = [
    `<book>《${r.book}》 ${r.title}</book>`,
    HOW[level],
    `Aim: the learner should know ${pct(band.min)} to ${pct(band.max)} of the words you use (KEEP words count as not known).`,
    `NAMES: ${[...m.names].join("、") || "none"}`,
    `HARD: ${hard.slice(0, 200).join("、") || "none"}`,
    `KNOWN: ${known.join("、")}`,
  ];
  // Another try: what stands now, and what was wrong with it.
  if (tries > 0 && scope.every((i) => old[i])) {
    const share = m.share(level, scope);
    const tooHard = m.unknownIn(level, scope).map((u) => u.word).filter((w) => !must.has(w));
    parts.push(
      `LAST TRY, which measured ${Math.round(share * 1000) / 10}% known:\n${JSON.stringify(scope.map((index) => ({ index, text: old[index] })))}`,
      share < band.min
        ? `That is too hard. Say these another way: ${tooHard.slice(0, 60).join("、")}.`
        : share > band.max
          ? `That is too easy. Use more of the original's own words and detail.`
          : `The share is right. Put back any KEEP word that is missing.`,
    );
  }
  parts.push(`<chunks>\n${JSON.stringify(chunks)}\n</chunks>`);

  const message = await new Anthropic({ apiKey: key }).messages.create({
    model: MODEL,
    max_tokens: 16_000,
    system: SYSTEM,
    output_config: { effort: EFFORT, format: { type: "json_schema", schema: SCHEMA as unknown as Record<string, unknown> } },
    messages: [{ role: "user", content: parts.join("\n\n") }],
  });
  console.log("book rewrite", JSON.stringify({ id: r.id, level, from, to, tries: tries + 1, model: MODEL, usage: message.usage }));
  const raw = message.content.flatMap((c) => (c.type === "text" ? [c.text] : [])).join("");
  let out: { chunks?: Array<{ index?: unknown; text?: unknown }> };
  try {
    out = JSON.parse(raw);
  } catch {
    throw new BookError(message.stop_reason === "refusal" ? `The model declined to write this part of ${LEVEL_NAME[level].zh}.` : "The rewrite came back malformed. Try again.");
  }
  const got = new Map<number, string>();
  for (const c of out.chunks ?? []) if (typeof c.index === "number" && scope.includes(c.index) && typeof c.text === "string" && HAN.test(c.text)) got.set(c.index, c.text.trim());
  if (!got.size) throw new BookError("The rewrite came back empty. Try again.");
  const offered = await offerText(sql, owner, dict, r, level, got, "app", tries);
  // A chunk left out is asked for again with the rest of its stretch.
  const gaps = scope.some((i) => offered.missing.includes(i));
  const again = (!!offered.advice || gaps) && offered.tries < TRIES_MAX;
  const next = again ? { from, to, tries: offered.tries } : to < last ? { from: to, to: stretch(r.chunks, to), tries: 0 } : null;
  return { ...offered, next };
}
