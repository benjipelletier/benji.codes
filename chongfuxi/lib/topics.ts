// Topics: fluency by subject (the owner: "track fluency for sub topics, ultra
// specific… all the really common words at the top level, and getting more
// and more ultra specific"; app/api/chongfuxi/topics.ts). Pure parts: a
// word's tier in a topic, its standing, and a node's fluency.
//
// A topic is a tree of nodes (医疗 Health › 症状 Symptoms › 呼吸道), each
// with its words in four tiers, common to specialist. Fluency is two figures,
// understand and say, each the share of the node's words (its subtree's, each
// once) weighted by tier: a Core word counts for much more than a Specialist
// one, so the figure reads as "how much of real talk on this you'd follow". Stage 2 measures it on real texts; until then it is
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

/**
 * A word's weight in a fluency figure, by its tier: a Core word counts 8
 * times a Specialist one, Everyday 4, Deep 2. It was the word's uses per
 * billion in all Chinese, but a word common outside the topic swamped it:
 * on 节奏与节拍 (rhythm and meter), knowing only 速度 ("speed", tempo here)
 * read as 80%, since 速度 is used a hundred times as often as 节拍. The tier
 * already blends how common the word is with how central it is to the topic.
 */
export const TIER_WEIGHTS = [8, 4, 2, 1] as const;
export const weightOf = (tier: number) => TIER_WEIGHTS[Math.max(0, Math.min(3, tier))];

/** Understand and say for a set of words (each once): weighted shares, 0–1. Within one tier, a plain share. */
export function fluency(words: Array<{ standing: Standing; tier: number }>): { understand: number; say: number; words: number } {
  let all = 0;
  let u = 0;
  let s = 0;
  for (const w of words) {
    const k = weightOf(w.tier);
    all += k;
    if (w.standing === "understand" || w.standing === "say") u += k;
    if (w.standing === "say") s += k;
  }
  return { understand: all ? u / all : 0, say: all ? s / all : 0, words: words.length };
}

/**
 * The meaning a topic shows for a word: the dictionary sense that matches the
 * topic, so 小节 under music theory is "bar (music)", not "a minor matter;
 * trivia" (its first sense). A sense scores a point for each word it shares
 * with the topic's English names (its own and its subtopics', `contextOf`),
 * forms folded together (musical → music, notes → note). The best matching
 * sense, and a second only if it matches as well; null when none matches, to fall back to the usual.
 */
const STOP = new Set(["and", "the", "for", "with", "its", "your", "how", "what", "from", "into", "about", "other", "all", "kinds", "types", "basic", "basics"]);
const stemOf = (w: string) => w.replace(/al$/, "").replace(/s$/, "");

export function contextOf(titles: string[]): Set<string> {
  const out = new Set<string>();
  for (const t of titles) for (const w of t.toLowerCase().match(/[a-z]+/g) ?? []) if (w.length >= 3 && !STOP.has(w)) out.add(stemOf(w));
  return out;
}

export function topicGloss(senses: string[], context: Set<string>): string | null {
  const score = (sense: string) => (sense.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => w.length >= 3 && context.has(stemOf(w))).length;
  // A sense can hold several, "speed; rate; velocity; (music) tempo" (速度): each is its own.
  const each = senses.flatMap((sense) => sense.split(/;\s*/)).filter(Boolean);
  const scored = each.map((sense, i) => ({ sense, i, k: score(sense) })).filter((x) => x.k > 0);
  if (!scored.length) return null;
  scored.sort((a, b) => b.k - a.k || a.i - b.i);
  // A second sense only when it matches as well as the first (音: "note (of musical scale)", not also "reading").
  return scored
    .filter((x) => x.k === scored[0].k)
    .slice(0, 2)
    .map((x) => x.sense)
    .join("; ");
}
