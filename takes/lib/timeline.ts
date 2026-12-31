// Puts measured times and tempos on what the model said, and flags what doesn't add up.
import type { Block, Bookmark, Heard, Pass, Stretch } from './types';

/** 65 → "1:05" */
export const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

const LONGEST = 18 * 60; // OpenAI takes up to 20 minutes of audio at once

/** Cuts the session into clips the model can take, in the longest silence available. */
export function clips(stretches: Pick<Stretch, 'start' | 'end'>[], length: number): [number, number][] {
  const gaps = stretches.slice(1).map((s, i) => [stretches[i].end, s.start]);
  const out: [number, number][] = [];
  let start = 0;
  while (length - start > LONGEST) {
    const usable = gaps.filter(([a, b]) => start + LONGEST / 3 < (a + b) / 2 && (a + b) / 2 < start + LONGEST);
    const [a, b] = usable.length ? usable.reduce((x, g) => (g[1] - g[0] > x[1] - x[0] ? g : x)) : [start + LONGEST, start + LONGEST];
    out.push([start, (a + b) / 2]);
    start = (a + b) / 2;
  }
  return [...out, [start, length]];
}

/** The measured tempo between two moments, counted at the level the model counts it. */
export function speed(pulse: number[], start: number, end: number, about: number | null): number | null {
  const inside = pulse.filter((t) => start <= t && t < end);
  if (inside.length < 9) return null;
  const gaps = inside.slice(1).map((t, i) => t - inside[i]).sort((a, b) => a - b);
  const cut = gaps.length >> 2;
  const middle = gaps.slice(cut, gaps.length - cut); // leaves out beats either side of a break
  let bpm = (60 * middle.length) / middle.reduce((a, b) => a + b, 0);
  if (about) {
    const off = (k: number) => Math.abs((bpm * k) / about - 1);
    bpm *= [0.5, 2 / 3, 0.75, 1, 4 / 3, 1.5, 2].reduce((x, k) => (off(k) < off(x) ? k : x));
    if (Math.abs(bpm / about - 1) > 0.15) return null;
  }
  return Math.round(bpm * 10) / 10;
}

/** Bookmarks made while recording, with the words the model heard, and any only it heard. */
export function marked(made: number[], heard: Bookmark[]): Bookmark[] {
  const left = [...heard];
  const mine = made.map((at) => {
    const i = left.findIndex((b) => Math.abs(b.at - at) < 6);
    return { at, note: i < 0 ? '' : left.splice(i, 1)[0].note };
  });
  return [...mine, ...left].sort((a, b) => a.at - b.at);
}

export function join(stretches: Stretch[], heard: Heard[]): Block[] {
  const pulse = stretches.flatMap((s) => s.beats);
  const edges = stretches.flatMap((s) => [s.start, s.end]);
  const snap = (t: number) => {
    const near = edges.reduce((x, e) => (Math.abs(e - t) < Math.abs(x - t) ? e : x), Infinity);
    return Math.abs(near - t) <= 3 ? near : t;
  };
  return heard.flatMap((h) => {
    const start = snap(h.start);
    const end = snap(h.end);
    if (end <= start) return [];
    const mine = h.passes.filter((p) => h.start - 3 <= p.start && p.start < h.end).sort((a, b) => a.start - b.start);
    const passes: Pass[] = mine
      .map((p, i) => ({ start: Math.max(p.start, start), end: mine[i + 1]?.start ?? end, complete: p.complete }))
      .filter((p) => p.end > p.start)
      .map((p) => ({ ...p, bpm: speed(pulse, p.start, p.end, h.bpm) }));
    const check: string[] = [];
    if (!h.sure) check.push("the model wasn't sure");
    if (h.bars && h.bpm) {
      const whole = passes.filter((p) => p.complete);
      const odd = whole.filter((p) => {
        const want = (h.bars * (h.beats_in_bar || 4) * 60) / (p.bpm || h.bpm);
        return Math.abs((p.end - p.start) / want - 1) > 0.15;
      }).length;
      if (odd) check.push(`${odd} of the ${whole.length} times through ${odd === 1 ? 'is' : 'are'} the wrong length for ${h.bars} bars`);
    }
    return [{ ...h, start, end, passes, check }];
  });
}
