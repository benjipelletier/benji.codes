// Reads a recording on the device: where there's playing, its beats, its notes, and an mp3
// small enough to send. Off the main thread, so the page keeps working.
import { Mp3Encoder } from '@breezystack/lamejs';
import { loadGraphModel, type GraphModel } from '@tensorflow/tfjs-converter';
import * as tf from '@tensorflow/tfjs-core';
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm';
import { FRAMES, KEEP, STEP, WINDOW, findNotes } from './notes';
import { SR, beats, playing } from './sound';
import type { Note, Stretch } from './types';

export type FromWorker = { progress: number; upto: number; sketch: Note[] } | { stretches: Stretch[]; mp3: Blob } | { error: string };
const post = (m: FromWorker) => (self as unknown as Worker).postMessage(m);
const SHORTEST = 8; // seconds; there's no harmony to read in less

function encode(y: Float32Array): Blob {
  const encoder = new Mp3Encoder(1, SR, 64);
  const parts: BlobPart[] = [];
  for (let i = 0; i < y.length; i += 57600) {
    const pcm = Int16Array.from(y.subarray(i, i + 57600), (v) => Math.max(-1, Math.min(1, v)) * 32767);
    parts.push(new Uint8Array(encoder.encodeBuffer(pcm)));
  }
  parts.push(new Uint8Array(encoder.flush()));
  return new Blob(parts, { type: 'audio/mpeg' });
}

/** Roughly what's sounding in one window, only for drawing as it goes. */
function sketch(f: Float32Array, edge: number, rows: number, at: number): Note[] {
  const out: Note[] = [];
  for (let k = 0; k < 88; k++) {
    let from = -1;
    for (let i = 0; i <= rows; i++) {
      const on = i < rows && f[edge + i * 88 + k] > 0.35;
      if (on && from < 0) from = i;
      if (!on && from >= 0) {
        if (i - from > 5) out.push([at + (from * 256) / SR, at + (i * 256) / SR, k + 21]);
        from = -1;
      }
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** Runs Basic Pitch over one stretch, two seconds at a time. */
async function hear(model: GraphModel, y: Float32Array, start: number, step: (upto: number, sketch: Note[]) => void) {
  const lead = 15 * 256; // half the overlap, so the first window's trimmed edge is silence
  const want = Math.floor(y.length * (86 / SR));
  const frames = new Float32Array(want * 88);
  const onsets = new Float32Array(want * 88);
  for (let w = 0; w * KEEP < want; w++) {
    const piece = new Float32Array(WINDOW);
    const from = w * STEP - lead;
    piece.set(y.subarray(Math.max(0, from), Math.max(0, from + WINDOW)), Math.max(0, -from));
    const input = tf.tensor(piece, [1, WINDOW, 1]);
    const out = model.execute(input, ['Identity_1', 'Identity_2']) as tf.Tensor[];
    const [f, o] = await Promise.all(out.map((t) => t.data()));
    tf.dispose([input, ...out]);
    const rows = Math.min(KEEP, want - w * KEEP);
    const edge = ((FRAMES - KEEP) / 2) * 88;
    frames.set(f.subarray(edge, edge + rows * 88) as Float32Array, w * KEEP * 88);
    onsets.set(o.subarray(edge, edge + rows * 88) as Float32Array, w * KEEP * 88);
    const at = start + (w * KEEP * 256) / SR;
    step(at + (rows * 256) / SR, sketch(f as Float32Array, edge, rows, at));
  }
  return findNotes(frames, onsets, start);
}

const round = (t: number) => Math.round(t * 1000) / 1000;

self.onmessage = async ({ data: y }: MessageEvent<Float32Array>) => {
  try {
    // WebAssembly rather than the graphics chip: phones' round to half precision.
    setWasmPaths('/takes/wasm/');
    if (!(await tf.setBackend('wasm'))) throw new Error("This browser can't read the sound. It's saved; try from another one.");
    const model = await loadGraphModel(new URL('/takes/model/model.json', self.location.origin).href);
    const found = playing(y);
    const windows = found.reduce((n, [a, b]) => n + (b - a >= SHORTEST ? Math.ceil(((b - a) * SR) / STEP) : 0), 0);
    let done = 0;
    const stretches: Stretch[] = [];
    for (const [start, end] of found) {
      const long = end - start >= SHORTEST;
      const part = y.subarray(Math.floor(start * SR), Math.floor(end * SR));
      stretches.push({
        start: round(start),
        end: round(end),
        beats: long ? beats(y, start, end).map(round) : [],
        notes: long
          ? (await hear(model, part, start, (upto, sketch) => post({ progress: ++done / windows, upto, sketch }))).map((n) => [round(n[0]), round(n[1]), n[2]])
          : [],
      });
    }
    post({ stretches, mp3: encode(y) });
  } catch (e) {
    post({ error: e instanceof Error ? e.message : String(e) });
  }
};
