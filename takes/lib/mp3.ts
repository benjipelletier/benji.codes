const RATES = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
export const SR = 22050;

/** Cuts seconds a..b out of an mp3 the app made (22.05 kHz mono), between frames, with its real length. */
export function cut(mp3: Uint8Array, a: number, b: number): { mp3: Uint8Array; seconds: number } {
  let from = -1;
  let to = 0;
  let frame = 0;
  let first = 0;
  let i = 0;
  while (i + 4 <= mp3.length) {
    // MPEG-2 layer III, 22.05 kHz: what sound.worker.ts writes.
    if (mp3[i] !== 0xff || (mp3[i + 1] & 0xfe) !== 0xf2 || ((mp3[i + 2] >> 2) & 3) !== 0) {
      i++;
      continue;
    }
    const size = Math.floor((72_000 * RATES[mp3[i + 2] >> 4]) / SR) + ((mp3[i + 2] >> 1) & 1);
    if (size < 24) { i++; continue; }
    const t = (frame * 576) / SR;
    if (t >= b) break;
    if (t >= a && from < 0) { from = i; first = frame; }
    frame++;
    i += size;
    if (from >= 0) to = Math.min(i, mp3.length);
  }
  if (from < 0) return { mp3: new Uint8Array(), seconds: 0 };
  return { mp3: mp3.subarray(from, to), seconds: ((frame - first) * 576) / SR };
}
