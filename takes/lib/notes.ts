// Turns Basic Pitch's output into notes, and the notes into text a model can read.
// Basic Pitch is Spotify's (Apache 2.0); the model is in public/takes/model.
import type { Note, Stretch } from './types';

export const RATE = 22050;
export const WINDOW = 2 * RATE - 256; // samples the model hears at once
const OVERLAP = 30; // frames
export const STEP = WINDOW - OVERLAP * 256;
export const FRAMES = 172; // rows out for each window
export const KEEP = FRAMES - OVERLAP;
const KEYS = 88;
const SHORTEST = 6; // frames, about 70 ms
const SLACK = 11; // frames a note may dip for and still be one note
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** A frame number as seconds: each window's rows cover slightly less than its sound. */
const seconds = (f: number) => (f * 256) / RATE - Math.floor(f / FRAMES) * ((256 / RATE) * (FRAMES - WINDOW / 256) + 0.0018);

/**
 * Basic Pitch's note finder, on flat arrays of 88 keys a row. Notes begin at onset
 * peaks; what's still sounding after that is followed out from its loudest point.
 */
export function findNotes(frames: Float32Array, onsets: Float32Array, start: number, startsOver = 0.5, soundsOver = 0.3): Note[] {
  const n = frames.length / KEYS;
  // A sudden rise in a key counts as an onset too.
  const rise = new Float32Array(frames.length);
  let topOnset = 0;
  let topRise = 0;
  for (const v of onsets) if (v > topOnset) topOnset = v;
  for (let i = 2 * KEYS; i < frames.length; i++) {
    rise[i] = Math.max(0, Math.min(frames[i] - frames[i - KEYS], frames[i] - frames[i - 2 * KEYS]));
    if (rise[i] > topRise) topRise = rise[i];
  }
  const on = new Float32Array(frames.length);
  for (let i = 0; i < on.length; i++) on[i] = Math.max(onsets[i], topRise ? (topOnset * rise[i]) / topRise : 0);

  const left = Float32Array.from(frames);
  const out: Note[] = [];
  const clear = (i: number, k: number) => {
    left[i * KEYS + k] = 0;
    if (k < KEYS - 1) left[i * KEYS + k + 1] = 0;
    if (k > 0) left[i * KEYS + k - 1] = 0;
  };
  const add = (a: number, b: number, k: number) => {
    if (b - a > SHORTEST) out.push([start + seconds(a), start + seconds(b), k + 21]);
  };

  for (let s = n - 2; s > 0; s--) {
    for (let k = KEYS - 1; k >= 0; k--) {
      const at = s * KEYS + k;
      if (on[at] < startsOver || on[at] <= on[at - KEYS] || on[at] <= on[at + KEYS]) continue;
      let i = s + 1;
      let quiet = 0;
      for (; i < n - 1 && quiet < SLACK; i++) quiet = left[i * KEYS + k] < soundsOver ? quiet + 1 : 0;
      i -= quiet;
      if (i - s <= SHORTEST) continue;
      for (let j = s; j < i; j++) clear(j, k);
      add(s, i, k);
    }
  }

  const loud: number[] = [];
  for (let i = 0; i < left.length; i++) if (left[i] > soundsOver) loud.push(i);
  loud.sort((a, b) => frames[b] - frames[a] || a - b);
  for (const at of loud) {
    if (left[at] <= soundsOver) continue;
    const mid = Math.floor(at / KEYS);
    const k = at % KEYS;
    left[at] = 0;
    const follow = (by: 1 | -1) => {
      let i = mid + by;
      let quiet = 0;
      for (; i > 0 && i < n - 1 && quiet < SLACK; i += by) {
        quiet = left[i * KEYS + k] < soundsOver ? quiet + 1 : 0;
        clear(i, k);
      }
      return i - by - by * quiet;
    };
    const b = follow(1);
    const a = follow(-1);
    add(a, b, k);
  }
  return out.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
}

const name = (p: number) => NAMES[p % 12] + (Math.floor(p / 12) - 1);

/** 65.25 → "1:05.3" */
export const fineClock = (t: number) => {
  const tenths = Math.round(t * 10);
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
};

/** How often something was struck on each beat and off-beat of some bars, a chord counting once. */
function rhythm(notes: Note[], pulse: number[]): string {
  const count = (low: number, high: number) => {
    const slots = Array<number>(8).fill(0);
    let last = -1;
    let i = 0;
    for (const [start] of notes.filter((n) => n[2] >= low && n[2] < high).sort((a, b) => a[0] - b[0])) {
      if (start - last < 0.07) continue;
      while (i + 2 < pulse.length && pulse[i + 1] <= start) i++;
      const beat = i + (start - pulse[i]) / (pulse[i + 1] - pulse[i]);
      if (beat < -0.15 || beat >= pulse.length - 1.15) continue;
      last = start;
      const past = beat + 0.15 - Math.floor(beat + 0.15); // 0.15 is on the beat
      slots[(Math.floor(beat + 0.15) % 4) * 2 + (past < 0.45 ? 0 : 1)]++;
    }
    return slots.map((n, k) => `${(k >> 1) + 1}${k % 2 ? '&' : ''}:${n}`).join(' ');
  };
  return `middle ${count(48, 72)} top ${count(72, 128)}`;
}

/** One row for every four beats, and a line on the rhythm after every eight: time, bass, the notes that ring longest, and the top line. */
export function sheet(notes: Note[], pulse: number[], offset = 0): string {
  const rows: string[] = [];
  for (let i = 0; i + 4 < pulse.length; i += 4) {
    const row = i / 4 + 1;
    const edge = pulse.slice(i, i + 5).map((t) => t - 0.06);
    const bar = notes.filter((n) => edge[0] <= n[0] && n[0] < edge[4]);
    const bass: string[] = [];
    const top: string[] = [];
    for (let b = 0; b < 4; b++) {
      const beat = bar.filter((n) => edge[b] <= n[0] && n[0] < edge[b + 1]);
      const low = beat.filter((n) => n[2] < 53).map((n) => n[2]);
      bass.push(low.length ? name(Math.min(...low)) : '.');
      const high = new Map<number, number>();
      for (const n of beat) {
        const slot = Math.round(n[0] / 0.07);
        if (n[2] >= 57) high.set(slot, Math.max(high.get(slot) ?? 0, n[2]));
      }
      top.push([...high].sort((x, z) => x[0] - z[0]).map(([, p]) => name(p)).join(' ') || '-');
    }
    const ring = Array.from({ length: 12 }, (_, p) => ({ p, t: 0 }));
    for (const n of bar) ring[n[2] % 12].t += Math.min(n[1], edge[4]) - n[0];
    const most = ring.filter((r) => r.t > 0).sort((x, z) => z.t - x.t).slice(0, 5).map((r) => NAMES[r.p]).join(' ') || '-';
    rows.push(`${row} ${fineClock(Math.max(0, pulse[i] - offset))} bass ${bass.join(' ')} notes ${most} top ${top.join(' | ')}`);
    if (row % 8 === 0 || i + 8 >= pulse.length) {
      const first = Math.floor((row - 1) / 8) * 32;
      rows.push(`rhythm of rows ${first / 4 + 1} to ${row}: ${rhythm(notes, pulse.slice(first, i + 5))}`);
    }
  }
  return rows.join('\n');
}

/** The notes that fall inside a clip, with times counted from its start. */
export function written(stretches: Stretch[], start: number, end: number): string {
  return stretches
    .map((s) => {
      const text = sheet(s.notes, s.beats.filter((t) => start <= t && t < end), start);
      return text && `=== ${fineClock(Math.max(0, s.start - start))} to ${fineClock(Math.min(s.end, end) - start)}\n${text}`;
    })
    .filter(Boolean)
    .join('\n\n');
}
