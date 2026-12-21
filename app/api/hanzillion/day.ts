import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** Hanzillion's days are pre-built JSON files, one per New York date, made by
 * hanzillion/scripts/gen.py. They live outside public/ so a future day can't
 * be fetched early. */
export const HZ_DIR = join(process.cwd(), "hanzillion");

export type Round = { tiers: string[]; [k: string]: unknown };
export type Day = { date: string; n: number; rounds: Round[]; ts: string };

/** Today's date in New York, as YYYY-MM-DD. A new dig opens at midnight there. */
export function nyDate(d = new Date()): string {
  return d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

/** Seconds left until the next midnight in New York. */
export function secondsToNyMidnight(now = new Date()): number {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", hourCycle: "h23", hour: "numeric", minute: "numeric", second: "numeric",
  }).formatToParts(now);
  const g = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return 86400 - (g("hour") * 3600 + g("minute") * 60 + g("second"));
}

/** The file for `date`, or the latest one before it when the generator has
 * fallen behind, so the page never goes blank. */
export function dayFile(date: string): string | null {
  const files = readdirSync(join(HZ_DIR, "days")).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  for (let i = files.length - 1; i >= 0; i--) if (files[i].slice(0, 10) <= date) return files[i];
  return null;
}

export function loadDay(date: string): Day | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const f = dayFile(date);
  if (!f || f.slice(0, 10) !== date) return null;
  return JSON.parse(readFileSync(join(HZ_DIR, "days", f), "utf8")) as Day;
}

/** Each answer's layer, per question: 0 纸 … 5 甲骨. */
export function tierMaps(day: Day): Map<string, number>[] {
  return day.rounds.map((r) => {
    const m = new Map<string, number>();
    r.tiers.forEach((s, t) => { if (s) for (const w of s.split(",")) m.set(w, t); });
    return m;
  });
}

export const POINTS = [10, 25, 40, 60, 80, 100];
