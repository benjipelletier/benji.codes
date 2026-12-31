// Takes a recording from the device to a finished timeline. Every step is saved as it's
// done, so whatever was interrupted carries on from where it got to, on any device.
import { uploadPresigned } from '@vercel/blob/client';
import type { Session } from '../../app/api/takes/read';
import { forget, soundOf, type Kept } from './device';
import { found, live, over } from './live';
import type { FromWorker } from './sound.worker';
import type { Stretch } from './types';

export type { Session };
export type Step = { step: 'saving' | 'notes' | 'listening'; progress?: number; model?: string; part?: [number, number] };
type Tell = (s: Step) => void;

async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await fetch(`/api/takes/${path}`, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? `The site answered ${r.status}`);
  return data;
}

export const sessions = () => api<{ sessions: Session[]; used: number; room: number | null }>('sessions');
/** As the newest version heard it, or an older one. */
export const session = (id: string, version?: number) => api<{ session: Session }>(`sessions/${id}${version ? `?version=${version}` : ''}`).then((d) => d.session);
/** Every note found, for drawing. */
export const notesOf = (id: string) => api<{ stretches: Stretch[] }>(`sessions/${id}?notes=1`).then((d) => d.stretches.flatMap((s) => s.notes));
export const remove = (id: string) => api(`sessions/${id}`, 'DELETE');
export const rename = (id: string, name: string) => api(`sessions/${id}`, 'PATCH', { name });

const ENDING: Record<string, string> = { 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm', 'video/mp4': 'mp4', 'video/quicktime': 'mov' };

async function send(id: string, kind: 'original' | 'audio', sound: Blob, tell: (progress: number) => void) {
  const path = `takes/${id}/${kind}.${ENDING[sound.type] ?? 'bin'}`;
  await api(`sessions/${id}/room`, 'POST', { path, size: sound.size });
  await uploadPresigned(path, sound, {
    access: 'private',
    handleUploadUrl: '/api/takes/upload',
    contentType: sound.type,
    multipart: sound.size > 20e6,
    onUploadProgress: (e) => tell(e.percentage / 100),
  });
  await api(`sessions/${id}`, 'PATCH', { [kind]: path });
}

/** Saves the recording as it was made. Only then does the device let go of its copy. */
export async function save(k: Kept, tell: Tell): Promise<Blob> {
  tell({ step: 'saving' });
  const sound = await soundOf(k);
  if (!sound.size) {
    await forget(k.id);
    throw new Error('Nothing was recorded');
  }
  const { model } = await api<{ model: string }>('sessions', 'POST', { id: k.id, name: k.name, recordedAt: k.recordedAt, bookmarks: k.bookmarks ?? [] });
  await send(k.id, 'original', sound, (progress) => tell({ step: 'saving', progress, model }));
  await forget(k.id);
  return sound;
}

/** Any audio or video the browser can open, as mono samples. */
async function samples(sound: Blob): Promise<Float32Array> {
  let audio: AudioBuffer;
  try {
    audio = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await sound.arrayBuffer());
  } catch {
    throw new Error("This browser can't open that kind of recording. It's saved; try from another one.");
  }
  const y = audio.getChannelData(0).slice();
  for (let c = 1; c < audio.numberOfChannels; c++) {
    const other = audio.getChannelData(c);
    for (let i = 0; i < y.length; i++) y[i] += other[i];
  }
  if (audio.numberOfChannels > 1) for (let i = 0; i < y.length; i++) y[i] /= audio.numberOfChannels;
  return y;
}

function read(y: Float32Array, tell: (now: Extract<FromWorker, { progress: number }>) => void) {
  const worker = new Worker(new URL('./sound.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Extract<FromWorker, { mp3: Blob }>>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if ('progress' in data) tell(data);
      else if ('error' in data) reject(new Error(data.error));
      else resolve(data);
    };
    worker.onerror = (e) => reject(new Error(e.message || "Couldn't read the sound"));
    worker.postMessage(y, [y.buffer]);
  }).finally(() => worker.terminate());
}

/** Finds the notes here, then has the model listen. Skips whatever is already done. */
export async function analyse(id: string, tell: Tell, sound?: Blob): Promise<Session> {
  let s = await session(id);
  if (!s.audio || !s.clips.length || s.stale) {
    const { model } = s;
    tell({ step: 'notes', model });
    if (!sound) {
      const r = await fetch(`/api/takes/sessions/${id}/audio?original=1`);
      if (!r.ok) throw new Error("Couldn't get the recording back");
      sound = await r.blob();
    }
    over(id); // nothing left from an earlier try
    const y = await samples(sound);
    const length = y.length / 22050;
    const { stretches, mp3 } = await read(y, ({ progress, upto, sketch }) => {
      const l = live(id);
      l.length = length;
      l.upto = upto;
      l.notes.push(...sketch);
      tell({ step: 'notes', progress, model });
    });
    found(id, length, stretches);
    if (!s.audio) await send(id, 'audio', mp3, () => {});
    ({ session: s } = await api<{ session: Session }>(`sessions/${id}`, 'PATCH', { length, stretches }));
  }
  if (!live(id).notes.length && s.length && s.clips.some((c) => !c.done)) {
    await api<{ stretches: Stretch[] }>(`sessions/${id}?notes=1`).then((d) => found(id, s.length!, d.stretches), () => {});
  }
  live(id).since = Date.now();
  // In order: a later clip is told which tunes the earlier ones found.
  for (let clip = 0; clip < s.clips.length; clip++) {
    if (s.clips[clip].done) continue;
    tell({ step: 'listening', model: s.model, part: [clip + 1, s.clips.length] });
    let done = false;
    for (let tries = 0; !done && tries < 45; tries++) {
      if (tries) await new Promise((r) => setTimeout(r, 8000)); // another tab or device already asked
      ({ done } = await api<{ done: boolean }>(`sessions/${id}/listen`, 'POST', { clip }));
    }
    if (!done) throw new Error('The model took too long');
  }
  over(id);
  return session(id);
}
