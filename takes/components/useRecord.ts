import { useEffect, useRef } from 'react';
import type { Block, Note } from '@takes/lib/types';

export const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const KINDS: Record<Block['type'], string> = { head: '#4f7cff', comping: '#f5b83d', solo: '#ef6a6a', exercise: '#3fb68b', talking: '#8f9bb3', other: '#8f9bb3' };
const TURN = Math.PI * 2;
const RIM = 9; // how wide the ring of blocks is
/** The hole in the middle, as a share of the record. */
const HOLE = 0.34;

export interface Part { start: number; end: number; type: Block['type'] }
export interface Look {
  /** Seconds, once round. */
  length: number;
  /** In order of when they start. */
  notes: Note[];
  /** The moment under the needle. */
  needle: number;
  /** The needle stays at the top and the record turns; otherwise the needle goes round. */
  turning: boolean;
  /** The twelve note names round the edge, in fifths. */
  names?: boolean;
  /** Or a ring of what was played. */
  parts?: Part[];
}

/** Round the rim in fifths, so the notes of a key sit side by side. */
const place = (pitch: number) => (((pitch * 7) % 12) / 12) * TURN - Math.PI / 2;

/** Blue in the bass through coral to amber at the top, like the blocks. */
function colour(pitch: number, alpha: number) {
  const stops = [[79, 124, 255], [239, 106, 140], [255, 200, 90]];
  const x = Math.min(1, Math.max(0, (pitch - 36) / 48)) * 2;
  const i = Math.min(1, Math.floor(x));
  const [r, g, b] = stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * (x - i)));
  return `rgb(${r} ${g} ${b} / ${alpha})`;
}

/**
 * A recording drawn as a record: time runs once round it, low notes near the middle, high
 * ones near the edge. The shape in the middle leans towards whichever notes are passing.
 * `look` is asked on every frame, so what it returns needn't go through React.
 */
export function useRecord(look: (passed: number, still: boolean) => Look) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ask = useRef(look);
  useEffect(() => {
    ask.current = look;
  });
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    const disc = document.createElement('canvas');
    const d = disc.getContext('2d')!;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lean = new Float32Array(12);
    let drawn: Note[] | null = null;
    let count = 0;
    let size = 0;
    let frame = 0;
    let last = performance.now();
    let before = '';
    let calm = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const passed = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { length, notes, needle, turning, names, parts } = ask.current(passed, still);
      const scale = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(canvas.clientWidth * scale);
      if (!w) return;
      // Nothing to redraw once it's stopped and the shape has settled.
      const state = [w, length, notes.length, needle, turning, parts?.length].join();
      calm = state === before ? calm + passed : 0;
      before = state;
      if (calm > 1.5 && drawn === notes) return;

      if (w !== size) {
        size = canvas.width = canvas.height = disc.width = disc.height = w;
        drawn = null;
      }
      const edge = w / 2 - (names ? 20 : 8) * scale;
      const R = parts ? edge - (RIM + 6) * scale : edge;
      const hole = edge * HOLE;
      const angle = (t: number) => (length ? t / length : 0) * TURN - Math.PI / 2;
      const radius = (p: number) => hole + (R * 0.97 - hole) * Math.min(1, Math.max(0, (p - 31) / 58));
      const arc = (c: CanvasRenderingContext2D, [a, b, p]: Note, wide: number, style: string) => {
        c.strokeStyle = style;
        c.lineWidth = wide * scale;
        c.beginPath();
        c.arc(0, 0, radius(p), angle(a), Math.max(angle(b), angle(a) + 0.006));
        c.stroke();
      };

      // Notes are only ever drawn once each onto the disc, which is then turned whole.
      if (drawn !== notes) {
        d.setTransform(1, 0, 0, 1, w / 2, w / 2);
        d.clearRect(-w, -w, 2 * w, 2 * w);
        d.lineCap = 'round';
        for (let i = 0; i < 9; i++) {
          d.strokeStyle = 'rgb(255 255 255 / .05)';
          d.lineWidth = scale;
          d.beginPath();
          d.arc(0, 0, hole + ((R - hole) * i) / 8, 0, TURN);
          d.stroke();
        }
        drawn = notes;
        count = 0;
      }
      for (; count < notes.length; count++) arc(d, notes[count], 2.2, colour(notes[count][2], 0.8));

      g.setTransform(1, 0, 0, 1, w / 2, w / 2);
      g.clearRect(-w, -w, 2 * w, 2 * w);
      g.save();
      if (turning) g.rotate(-(angle(needle) + Math.PI / 2));
      g.drawImage(disc, -w / 2, -w / 2);
      // What's under the needle glows, and fades as it leaves.
      const tail = length / 16;
      const now12 = new Float32Array(12);
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      for (let i = notes.length - 1; i >= 0; i--) {
        const n = notes[i];
        const gone = needle - n[1];
        if (n[0] > needle || gone > tail) {
          if (needle - n[0] > tail + 20) break;
          continue;
        }
        const glow = (1 - Math.max(0, gone) / tail) ** 2;
        arc(g, n, 7, colour(n[2], 0.2 * glow));
        arc(g, n, 2.6, colour(n[2], glow));
        if (parts && gone < 0.15) arc(g, n, 5, 'rgb(255 255 255 / .9)'); // sounding this moment
        if (gone < (parts ? 0.3 : 1.5)) now12[n[2] % 12] += 1;
      }
      g.globalCompositeOperation = 'source-over';
      g.lineCap = 'butt';
      for (const p of parts ?? []) {
        const on = needle >= p.start && needle < p.end;
        g.strokeStyle = KINDS[p.type];
        g.lineWidth = RIM * scale;
        g.globalAlpha = on ? 1 : 0.75;
        g.shadowColor = KINDS[p.type];
        g.shadowBlur = on ? 14 * scale : 0;
        g.beginPath();
        g.arc(0, 0, edge - (RIM / 2) * scale, angle(p.start), Math.max(angle(p.end) - 0.012, angle(p.start) + 0.01));
        g.stroke();
      }
      g.globalAlpha = 1;
      g.shadowBlur = 0;
      g.rotate(angle(needle));
      if (length) {
        const tip = parts ? edge + 4 * scale : R;
        const beam = g.createLinearGradient(hole, 0, tip, 0);
        beam.addColorStop(0, 'rgb(255 255 255 / 0)');
        beam.addColorStop(1, 'rgb(255 255 255 / .95)');
        g.strokeStyle = beam;
        g.lineWidth = (parts ? 2 : 1.5) * scale;
        g.beginPath();
        g.moveTo(hole, 0);
        g.lineTo(tip, 0);
        g.stroke();
      }
      g.restore();

      // The shape: how much of each of the twelve notes there is just now.
      const most = Math.max(1, ...now12);
      for (let p = 0; p < 12; p++) lean[p] += (now12[p] / most - lean[p]) * (still ? 1 : Math.min(1, passed * 5));
      const points = Array.from({ length: 12 }, (_, i) => {
        const p = (i * 7) % 12;
        const r = hole * ((parts ? 0.7 : 0.55) + (parts ? 0.32 : 0.42) * lean[p]);
        return [Math.cos(place(p)) * r, Math.sin(place(p)) * r];
      });
      const fill = g.createRadialGradient(0, 0, 0, 0, 0, hole);
      fill.addColorStop(0, 'rgb(79 124 255 / .15)');
      fill.addColorStop(1, 'rgb(239 106 140 / .75)');
      g.fillStyle = fill;
      g.beginPath();
      points.forEach(([x, y], i) => {
        const [nx, ny] = points[(i + 1) % 12];
        if (!i) g.moveTo((points[11][0] + x) / 2, (points[11][1] + y) / 2);
        g.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
      });
      g.fill();

      if (!names) return;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `600 ${12 * scale}px ${getComputedStyle(canvas).fontFamily}`;
      for (let p = 0; p < 12; p++) {
        g.fillStyle = `rgb(255 255 255 / ${0.4 + 0.6 * lean[p]})`;
        g.fillText(NAMES[p], Math.cos(place(p)) * (R + 11 * scale), Math.sin(place(p)) * (R + 11 * scale));
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return ref;
}
