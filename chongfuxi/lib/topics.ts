// Topics: fluency by subject (the owner: "track fluency for sub topics, ultra
// specific… all the really common words at the top level, and getting more
// and more ultra specific"; app/api/chongfuxi/topics.ts). Pure parts: a
// word's tier in a topic, its standing, and a node's fluency.
//
// A topic is a tree of nodes (医疗 Health › 症状 Symptoms › 呼吸道), each
// with its words in four tiers, common to specialist. Fluency is two figures,
// understand and say, each the share of the node's words (its subtree's, each
// once) weighted by how often each is used: a common word counts for much
// more than a rare one, so the figure reads as "how much of real talk on
// this you'd follow". Stage 2 measures it on real texts; until then it is
// predicted from the word list.

export const TIERS = ["Core", "Everyday", "Deep", "Specialist"] as const;
export type TierIndex = 0 | 1 | 2 | 3;

/**
 * A word's tier by how often it is used, uses per billion words
 * (chongfuxi/data/frequency.txt, wordfreq): the bands are wide decades, so
 * a word moves only for a real difference. Unmeasured is specialist.
 */
export const FREQ_BANDS = [2000, 200, 20] as const;
export function tierByFrequency(perBillion: number | null): TierIndex {
  const f = perBillion ?? 0;
  return f >= FREQ_BANDS[0] ? 0 : f >= FREQ_BANDS[1] ? 1 : f >= FREQ_BANDS[2] ? 2 : 3;
}

/**
 * The tier a word is shown in: between the model's sense of the topic and
 * how common the word is, nearer the commoner. Neither alone will do: the
 * frequency list splits phrases (流鼻涕 counts as rare though everyone says
 * it), and a model's idea of "core" drifts. Core from the model and deep by
 * frequency is everyday; specialist and everyday is deep.
 */
export function tierOf(modelTier: number, perBillion: number | null): TierIndex {
  const m = Math.max(0, Math.min(3, Math.round(modelTier)));
  return Math.floor((m + tierByFrequency(perBillion)) / 2) as TierIndex;
}

/** How well a word is known: not in the deck, in it and still being learnt, understood, said too. */
export type Standing = "missing" | "learning" | "understand" | "say";

/** A card at least this strong (FSRS stability, days) is known for fluency's sake, as Stats calls a card mature. */
export const SOLID_DAYS = 21;

export function standingOf(w: { inDeck: boolean; read: number | null; recall: number | null }): Standing {
  if (!w.inDeck) return "missing";
  if ((w.read ?? 0) < SOLID_DAYS) return "learning";
  return (w.recall ?? 0) >= SOLID_DAYS ? "say" : "understand";
}

/** A word's weight in a fluency figure: its uses per billion, a floor for the unmeasured so they still count a little. */
export const WEIGHT_FLOOR = 5;
export const weightOf = (perBillion: number | null) => Math.max(WEIGHT_FLOOR, perBillion ?? 0);

/** Understand and say for a set of words (each once): weighted shares, 0–1. */
export function fluency(words: Array<{ standing: Standing; perBillion: number | null }>): { understand: number; say: number; words: number } {
  let all = 0;
  let u = 0;
  let s = 0;
  for (const w of words) {
    const k = weightOf(w.perBillion);
    all += k;
    if (w.standing === "understand" || w.standing === "say") u += k;
    if (w.standing === "say") s += k;
  }
  return { understand: all ? u / all : 0, say: all ? s / all : 0, words: words.length };
}
