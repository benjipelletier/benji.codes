// Work under way on this device. Kept outside the pages, so it carries on while you move between them.
import { useSyncExternalStore } from 'react';
import { kept, type Kept } from './device';
import { analyse, save, type Step } from './process';

export interface Job {
  id: string;
  name: string;
  recordedAt: string;
  step: Step | null;
  error?: string;
  /** The recording is still only on this device. */
  unsaved: boolean;
}

let jobs: Job[] = [];
const ears = new Set<() => void>();
const NONE: Job[] = [];

function set(id: string, change: Partial<Job> | null) {
  jobs = change ? jobs.map((j) => (j.id === id ? { ...j, ...change } : j)) : jobs.filter((j) => j.id !== id);
  ears.forEach((tell) => tell());
}

export function useJobs() {
  return useSyncExternalStore(
    (tell) => {
      ears.add(tell);
      return () => ears.delete(tell);
    },
    () => jobs,
    () => NONE,
  );
}

function begin(job: Omit<Job, 'step'>, step: Step) {
  jobs = [{ ...job, step }, ...jobs.filter((j) => j.id !== job.id)];
  ears.forEach((tell) => tell());
}

const busy = (id: string) => jobs.some((j) => j.id === id && j.step);
const message = (e: unknown) => (e instanceof TypeError ? "Couldn't reach the site. Check your connection." : (e as Error).message);

/** Saves a recording from this device, then works out what was played. */
export async function start(k: Kept) {
  if (busy(k.id)) return;
  begin({ ...k, unsaved: true }, { step: 'saving' });
  try {
    const sound = await save(k, (step) => set(k.id, { step }));
    set(k.id, { unsaved: false });
    await analyse(k.id, (step) => set(k.id, { step }), sound);
    set(k.id, null);
  } catch (e) {
    set(k.id, { step: null, error: message(e) });
  }
}

/** Carries on with a saved recording from where it got to. */
export async function finish(s: Pick<Job, 'id' | 'name' | 'recordedAt'>) {
  if (busy(s.id)) return;
  begin({ id: s.id, name: s.name, recordedAt: s.recordedAt, unsaved: false }, { step: 'notes' });
  try {
    await analyse(s.id, (step) => set(s.id, { step }));
    set(s.id, null);
  } catch (e) {
    set(s.id, { step: null, error: message(e) });
  }
}

/** Recordings a closed tab or lost connection left on this device. */
export async function resume() {
  for (const k of await kept().catch(() => [])) if (!jobs.some((j) => j.id === k.id)) await start(k);
}

export async function retry(job: Job) {
  if (!job.unsaved) return finish(job);
  const k = (await kept()).find((x) => x.id === job.id);
  if (k) return start(k);
}

export function describe(step: Step): string {
  const percent = step.progress ? ` ${Math.round(step.progress * 100)}%` : '';
  if (step.step === 'saving') return `Saving${percent}`;
  if (step.step === 'notes') return `Finding the notes${percent}`;
  return 'Working out what you played';
}
