// What the pages are told about a session, worked out from its row and what the model said.
import type { Bookmark, Heard, Stretch } from '@takes/lib/types';
import { clips, join, marked } from '@takes/lib/timeline';
import { LATEST, modelName, VERSIONS } from '@takes/lib/versions';

interface Listen { id: number; clip: number; version: number; bookmarks: Bookmark[] | null; started_at: string; finished_at: string | null; heard: Heard[] | null; error: string | null }

/** Longer than a route may run: past this, a listen that never finished has died. */
export const GIVEN_UP = 6 * 60_000;

/** The same without what's only the owner's business: why something failed. */
export const forVisitors = (s: Session): Session => ({ ...s, clips: s.clips.map((c) => (c.done ? c : { done: false })) });

/**
 * Postgres rows are loosely typed; these are takes_sessions rows with their listens. Shows the
 * newest version that heard all of it, so doing it again hides nothing until it's finished.
 */
export function summary(row: Record<string, any>, wanted?: number) {
  const stretches = (row.stretches ?? null) as Stretch[] | null;
  const listens = (row.listens ?? []) as Listen[];
  const parts = stretches && row.length ? clips(stretches, row.length) : [];
  const latest = parts.map((_, i) => {
    const mine = listens.filter((l) => l.clip === i && l.version === LATEST.number);
    if (mine.some((l) => l.heard)) return { done: true };
    const last = mine[mine.length - 1];
    return {
      done: false,
      running: Boolean(last && !last.finished_at && Date.now() - +new Date(last.started_at) < GIVEN_UP),
      error: last?.error ?? null,
    };
  });
  // One answer for each clip, however often it was asked.
  const answers = (version: number) => [...new Map(listens.filter((l) => l.version === version && l.heard).map((l) => [l.clip, l])).values()];
  const whole = VERSIONS.map((v) => v.number).filter((n) => parts.length > 0 && parts.every((_, i) => answers(n).some((l) => l.clip === i)));
  const shown = wanted && whole.includes(wanted) ? wanted : whole[whole.length - 1] ?? LATEST.number;
  const mine = answers(shown);
  return {
    id: row.id as string,
    name: row.name as string,
    recordedAt: row.recorded_at as string,
    length: row.length as number | null,
    /** The model that listens next, as people write it. */
    model: modelName(LATEST.model),
    saved: Boolean(row.original),
    audio: Boolean(row.audio),
    /** The notes are from an older way of finding them. */
    stale: row.reading < LATEST.reading,
    /** How the newest version is getting on, one entry for each clip; empty until the notes are in. */
    clips: latest as { done: boolean; running?: boolean; error?: string | null }[],
    /** Some version has heard all of it. */
    done: whole.length > 0,
    /** The version these blocks are from, and every one there is to look at. */
    version: shown,
    versions: whole,
    blocks: stretches ? join(stretches, mine.flatMap((l) => l.heard!).sort((a, b) => a.start - b.start)) : [],
    bookmarks: marked((row.bookmarks ?? []) as number[], mine.flatMap((l) => l.bookmarks ?? [])),
  };
}

export type Session = ReturnType<typeof summary>;
