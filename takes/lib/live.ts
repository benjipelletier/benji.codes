// What's known so far about a recording being worked out, for drawing. It changes many
// times a second, so it's read by the animation and never goes through React.
import type { Note, Stretch } from './types';

export interface Live {
  length: number;
  /** Seconds of the recording gone through so far. */
  upto: number;
  /** Rough while they're being found; the real ones once `beats` is set. */
  notes: Note[];
  beats: number | null;
  /** When the model started listening. */
  since: number | null;
}

const lives = new Map<string, Live>();

export function live(id: string): Live {
  let l = lives.get(id);
  if (!l) lives.set(id, (l = { length: 0, upto: 0, notes: [], beats: null, since: null }));
  return l;
}

export function found(id: string, length: number, stretches: Stretch[]) {
  Object.assign(live(id), { length, upto: length, notes: stretches.flatMap((s) => s.notes), beats: stretches.reduce((n, s) => n + s.beats.length, 0) });
}

export const over = (id: string) => void lives.delete(id);
