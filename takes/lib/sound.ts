// Finds the stretches of playing and the beats in a recording. The same steps as
// takes/notes.py, which does it with librosa; this runs in the browser.

export const SR = 22050;
const HOP = 128; // fine enough that a bar line doesn't drift over a chorus
const FFT = 2048;
const MIN_GAP = 2.5; // a silence this long separates two stretches of playing
const WINDOW = 24; // seconds of sound behind each tempo reading
const RATE = SR / HOP;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function percentile(xs: Float32Array, q: number) {
  const s = Float32Array.from(xs).sort();
  const at = (q / 100) * (s.length - 1);
  const i = Math.floor(at);
  return s[i] + (at - i) * ((s[i + 1] ?? s[i]) - s[i]);
}

/** Stretches of sound, as [start, end] seconds, split by silences. */
export function playing(y: Float32Array): [number, number][] {
  const hop = 512;
  const n = 1 + Math.floor(y.length / hop);
  const db = new Float32Array(n);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = Math.max(0, i * hop - 1024); j < Math.min(y.length, i * hop + 1024); j++) sum += y[j] * y[j];
    db[i] = Math.sqrt(sum / 2048);
    peak = Math.max(peak, db[i]);
  }
  if (peak < 1e-5) return [];
  let top = -Infinity;
  for (let i = 0; i < n; i++) top = Math.max(top, (db[i] = 20 * Math.log10(Math.max(1e-5, db[i]) / peak)));
  for (let i = 0; i < n; i++) db[i] = Math.max(db[i], top - 80);
  const floor = percentile(db, 3);
  const loud = percentile(db, 90);
  if (loud - floor < 10) return [[0, y.length / SR]]; // no quiet anywhere: one long stretch
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (db[i] <= floor + 0.3 * (loud - floor)) continue;
    const t = (i * hop) / SR;
    const last = out[out.length - 1];
    if (last && t - last[1] < MIN_GAP) last[1] = t;
    else out.push([t, t]);
  }
  return out.filter(([a, b]) => b - a > 1).map(([a, b]) => [a, b + hop / SR]);
}

/** In-place complex FFT, power of two. */
function makeFft(n: number) {
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const rev = new Uint32Array(n);
  for (let i = 1; i < n; i++) rev[i] = (rev[i >> 1] >> 1) | (i & 1 ? n >> 1 : 0);
  return (re: Float64Array, im: Float64Array) => {
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2;
      const step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const a = i + j;
          const b = a + half;
          const x = re[b] * cos[k] + im[b] * sin[k];
          const z = im[b] * cos[k] - re[b] * sin[k];
          re[b] = re[a] - x; im[b] = im[a] - z;
          re[a] += x; im[a] += z;
        }
      }
    }
  };
}

/** librosa's 128 mel bands (Slaney), as [first bin, weights]. */
function melBands(): [number, Float64Array][] {
  const toMel = (f: number) => (f < 1000 ? f / (200 / 3) : 15 + Math.log(f / 1000) / (Math.log(6.4) / 27));
  const toHz = (m: number) => (m < 15 ? m * (200 / 3) : 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)));
  const edge = Array.from({ length: 130 }, (_, i) => toHz((toMel(SR / 2) * i) / 129));
  return Array.from({ length: 128 }, (_, b) => {
    const w: number[] = [];
    let first = -1;
    for (let k = 0; k <= FFT / 2; k++) {
      const f = (k * SR) / FFT;
      const v = Math.min((f - edge[b]) / (edge[b + 1] - edge[b]), (edge[b + 2] - f) / (edge[b + 2] - edge[b + 1]));
      if (v <= 0) {
        if (first >= 0) break;
        continue;
      }
      if (first < 0) first = k;
      w.push((v * 2) / (edge[b + 2] - edge[b]));
    }
    return [Math.max(0, first), Float64Array.from(w)];
  });
}

/** How much new sound starts at each moment (librosa.onset.onset_strength). */
export function onsets(y: Float32Array): Float32Array {
  const n = 1 + Math.floor(y.length / HOP);
  const fft = makeFft(FFT);
  const bands = melBands();
  const hann = Float64Array.from({ length: FFT }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FFT));
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  const db = new Float32Array(n * 128);
  let top = -Infinity;
  const power = [new Float64Array(FFT / 2 + 1), new Float64Array(FFT / 2 + 1)];
  // Two frames at a time: one as the real part, one as the imaginary.
  for (let i = 0; i < n; i += 2) {
    const a = i * HOP - FFT / 2;
    for (let j = 0; j < FFT; j++) {
      re[j] = (y[a + j] ?? 0) * hann[j];
      im[j] = (y[a + HOP + j] ?? 0) * hann[j];
    }
    fft(re, im);
    for (let k = 0; k <= FFT / 2; k++) {
      const m = (FFT - k) % FFT;
      power[0][k] = ((re[k] + re[m]) ** 2 + (im[k] - im[m]) ** 2) / 4;
      power[1][k] = ((im[k] + im[m]) ** 2 + (re[m] - re[k]) ** 2) / 4;
    }
    for (let f = 0; f < 2 && i + f < n; f++) {
      for (let b = 0; b < 128; b++) {
        const [first, w] = bands[b];
        let sum = 0;
        for (let k = 0; k < w.length; k++) sum += w[k] * power[f][first + k];
        const v = 10 * Math.log10(Math.max(1e-10, sum));
        db[(i + f) * 128 + b] = v;
        if (v > top) top = v;
      }
    }
  }
  const env = new Float32Array(n);
  const late = 1 + FFT / (2 * HOP); // the frames are centred, so an onset shows this much late
  for (let i = 1; i < n && i - 1 + late < n; i++) {
    let sum = 0;
    for (let b = 0; b < 128; b++) {
      const rise = Math.max(db[i * 128 + b], top - 80) - Math.max(db[(i - 1) * 128 + b], top - 80);
      if (rise > 0) sum += rise;
    }
    env[i - 1 + late] = sum / 128;
  }
  return env;
}

/** How strongly the sound pulses at each of these tempos. */
function pulse(env: Float32Array, tries: number[]): number[] {
  let mean = 0;
  for (const v of env) mean += v / env.length;
  return tries.map((bpm) => {
    const turn = (2 * Math.PI * bpm) / 60 / RATE;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    let x = 1, z = 0, re = 0, im = 0;
    for (let i = 0; i < env.length; i++) {
      re += (env[i] - mean) * x;
      im += (env[i] - mean) * z;
      const t = x * c - z * s;
      z = x * s + z * c;
      x = t;
    }
    return Math.hypot(re, im);
  });
}

/** The tempo around each mark. One odd passage doesn't count as a change; staying at a new speed does. */
function speeds(env: Float32Array, marks: number[], size: number): number[] {
  const tries = Array.from({ length: 180 }, (_, i) => 90 + i / 2); // one octave, so half and double can't compete
  const score = marks.map((m) => {
    const row = pulse(env.subarray(m, m + size), tries).map((v, i) => v * Math.exp(-0.5 * Math.log2(tries[i] / 125) ** 2));
    const max = Math.max(...row) + 1e-9;
    return row.map((v) => v / max);
  });
  let best = score[0];
  const back: number[][] = [];
  for (const row of score.slice(1)) {
    const from: number[] = [];
    best = row.map((v, i) => {
      let top = -Infinity;
      for (let j = 0; j < tries.length; j++) {
        const reach = best[j] - Math.min(Math.abs(Math.log(tries[i] / tries[j])) * 10, 1.5);
        if (reach > top) { top = reach; from[i] = j; }
      }
      return top + v;
    });
    back.push(from);
  }
  const path = [best.indexOf(Math.max(...best))];
  for (const from of back.reverse()) path.push(from[path[path.length - 1]]);
  return path.reverse().map((i) => tries[i]);
}

/** Beats at a steady tempo, as frame numbers (librosa's dynamic-programming tracker). */
function track(env: Float32Array, bpm: number, tightness = 1000): number[] {
  const n = env.length;
  let mean = 0;
  for (const v of env) mean += v / n;
  let dev = 0;
  for (const v of env) dev += (v - mean) ** 2 / (n - 1);
  if (!(dev > 0)) return [];
  const gap = Math.round((RATE * 60) / bpm);
  const local = new Float64Array(n);
  for (let k = -gap; k <= gap; k++) {
    const w = Math.exp(-0.5 * ((k * 32) / gap) ** 2) / Math.sqrt(dev);
    if (w < 1e-12) continue;
    for (let i = Math.max(0, k); i < Math.min(n, n + k); i++) local[i] += w * env[i - k];
  }
  let max = 0;
  for (const v of local) max = Math.max(max, v);
  const back = new Int32Array(n).fill(-1);
  const total = new Float64Array(n);
  let first = true;
  for (let i = 0; i < n; i++) {
    let best = -Infinity;
    let at = -1;
    for (let j = i - Math.round(gap / 2); j > i - 2 * gap - 1 && j >= 0; j--) {
      const score = total[j] - tightness * Math.log((i - j) / gap) ** 2;
      if (score > best) { best = score; at = j; }
    }
    total[i] = local[i] + (at >= 0 ? best : 0);
    if (first && local[i] < 0.01 * max) continue;
    back[i] = at;
    first = false;
  }
  const peak = (i: number) => i > 0 && total[i] > total[i - 1] && (i === n - 1 || total[i] >= total[i + 1]);
  const peaks: number[] = [];
  for (let i = 0; i < n; i++) if (peak(i)) peaks.push(total[i]);
  if (!peaks.length) return [];
  const enough = median(peaks) / 2;
  let i = n - 1;
  while (i >= 0 && !(peak(i) && total[i] >= enough)) i--;
  const out: number[] = [];
  for (; i >= 0; i = back[i]) out.push(i);
  return out.reverse();
}

/** Times of the beats between two moments. Follows a change of tempo. */
export function beats(y: Float32Array, start: number, end: number): number[] {
  const env = onsets(y.subarray(Math.floor(start * SR), Math.floor(end * SR)));
  const size = Math.floor(WINDOW * RATE);
  const step = Math.floor((WINDOW * RATE) / 2);
  const marks: number[] = [];
  for (let m = 0; m < Math.max(1, env.length - size + 1); m += step) marks.push(m);
  const runs: { from: number; at: number[] }[] = [];
  speeds(env, marks, size).forEach((s, i) => {
    const last = runs[runs.length - 1];
    if (last && Math.abs(s / last.at[last.at.length - 1] - 1) < 0.05) last.at.push(s);
    else runs.push({ from: marks[i], at: [s] });
  });
  return runs.flatMap(({ from, at }, i) => {
    const a = i === 0 ? 0 : from + (step >> 1);
    const z = i + 1 < runs.length ? runs[i + 1].from + (step >> 1) : env.length;
    const part = env.subarray(a, z);
    let bpm = median(at);
    if (Math.max(...at) - Math.min(...at) <= 2) {
      // Steady, so all of it together gives a finer reading.
      const near = Array.from({ length: 80 }, (_, k) => bpm - 2 + k * 0.05);
      const p = pulse(part, near);
      bpm = near[p.indexOf(Math.max(...p))];
    }
    return track(part, bpm).map((f) => start + (a + f) / RATE);
  });
}
