// How common each word is (chongfuxi/data/frequency.txt, from wordfreq; see
// chongfuxi/scripts/build-frequency.py): uses per billion words, read once
// per server. Topics put a topic's words in tiers by it and weight fluency
// by it (chongfuxi/lib/topics.ts).

import { readFileSync } from "node:fs";
import { join } from "node:path";

let table: Map<string, number> | null = null;

function load(): Map<string, number> {
  if (table) return table;
  table = new Map();
  const text = readFileSync(join(process.cwd(), "chongfuxi", "data", "frequency.txt"), "utf8");
  for (const line of text.split("\n")) {
    const tab = line.indexOf("\t");
    if (tab > 0) table.set(line.slice(0, tab), Number(line.slice(tab + 1)));
  }
  return table;
}

/** A word's uses per billion words, or null when wordfreq doesn't measure it. */
export function frequencyOf(word: string): number | null {
  return load().get(word) ?? null;
}
