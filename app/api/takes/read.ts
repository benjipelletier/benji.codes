// What the pages are told about a session, worked out from its row and what the model said.
import type { Heard, Stretch } from '@takes/lib/types';
import { MODEL_NAME } from './model';
import { clips, join } from '@takes/lib/timeline';

interface Listen { id: number; clip: number; started_at: string; finished_at: string | null; heard: Heard[] | null; error: string | null }

/** Longer than a route may run: past this, a listen that never finished has died. */
export const GIVEN_UP = 6 * 60_000;

/** The same without what's only the owner's business: why something failed. */
export const forVisitors = (s: Session): Session => ({ ...s, clips: s.clips.map((c) => (c.done ? c : { done: false })) });

/** Postgres rows are loosely typed; these are takes_sessions rows with their listens. */
export function summary(row: Record<string, any>) {
  const stretches = (row.stretches ?? null) as Stretch[] | null;
  const listens = (row.listens ?? []) as Listen[];
  const parts = stretches && row.length ? clips(stretches, row.length) : [];
  const state = parts.map((_, i) => {
    const mine = listens.filter((l) => l.clip === i);
    const good = mine.filter((l) => l.heard).pop();
    const last = mine[mine.length - 1];
    if (good) return { done: true as const, heard: good.heard! };
    return {
      done: false as const,
      running: Boolean(last && !last.finished_at && Date.now() - +new Date(last.started_at) < GIVEN_UP),
      error: last?.error ?? null,
    };
  });
  const heard = state.flatMap((s) => (s.done ? s.heard : [])).sort((a, b) => a.start - b.start);
  return {
    id: row.id as string,
    name: row.name as string,
    recordedAt: row.recorded_at as string,
    length: row.length as number | null,
    /** The model that listens, as people write it. */
    model: MODEL_NAME,
    saved: Boolean(row.original),
    audio: Boolean(row.audio),
    /** One entry for each clip the model is sent; empty until the notes are in. */
    clips: state.map((s) => (s.done ? { done: true } : s)) as { done: boolean; running?: boolean; error?: string | null }[],
    blocks: stretches ? join(stretches, heard) : [],
  };
}

export type Session = ReturnType<typeof summary>;
