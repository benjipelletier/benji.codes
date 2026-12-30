'use client';

import { useEffect, useRef, useState } from 'react';
import type { Job } from '@takes/lib/jobs';
import { live, type Live } from '@takes/lib/live';
import { clock } from '@takes/lib/timeline';
import type { Note } from '@takes/lib/types';

const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const TURN = Math.PI * 2;
/** Round the rim in fifths, so the notes of a key sit side by side. */
const place = (pitch: number) => (((pitch * 7) % 12) / 12) * TURN - Math.PI / 2;

/** Blue in the bass through coral to amber at the top, as on the timeline. */
function colour(pitch: number, alpha: number) {
  const stops = [[79, 124, 255], [239, 106, 140], [255, 200, 90]];
  const x = Math.min(1, Math.max(0, (pitch - 36) / 48)) * 2;
  const i = Math.min(1, Math.floor(x));
  const [r, g, b] = stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * (x - i)));
  return `rgb(${r} ${g} ${b} / ${alpha})`;
}

/**
 * The recording as a record: time runs once round it, low notes near the middle, high ones
 * near the edge. It fills in as notes are found. Then it turns under the needle while the
 * model listens, and the shape in the middle leans towards whichever notes are passing.
 */
function useRecord(id: string, listening: boolean) {
  const ref = useRef<HTMLCanvasElement>(null);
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
    let at = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const l: Live = live(id);
      const passed = Math.min(0.1, (now - last) / 1000);
      last = now;
      const scale = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(canvas.clientWidth * scale);
      if (!w) return;
      if (w !== size) {
        size = canvas.width = canvas.height = disc.width = disc.height = w;
        drawn = null;
      }
      const R = w / 2 - 20 * scale;
      const hole = R * 0.36;
      const angle = (t: number) => (l.length ? t / l.length : 0) * TURN - Math.PI / 2;
      const radius = (p: number) => hole + (R * 0.97 - hole) * Math.min(1, Math.max(0, (p - 31) / 58));
      const arc = (c: CanvasRenderingContext2D, [a, b, p]: Note, wide: number, alpha: number) => {
        c.strokeStyle = colour(p, alpha);
        c.lineWidth = wide * scale;
        c.beginPath();
        c.arc(0, 0, radius(p), angle(a), Math.max(angle(b), angle(a) + 0.006));
        c.stroke();
      };

      // Notes are only ever drawn once each onto the disc, which is then turned whole.
      if (drawn !== l.notes) {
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
        drawn = l.notes;
        count = 0;
      }
      for (; count < l.notes.length; count++) arc(d, l.notes[count], 2.2, 0.8);

      const turning = listening && l.length > 0;
      if (turning && !still) at = (at + (passed * l.length) / Math.min(90, Math.max(20, l.length / 8))) % l.length;
      const needle = turning ? at : l.upto;
      const turn = turning ? -(angle(at) + Math.PI / 2) : 0;

      g.setTransform(1, 0, 0, 1, w / 2, w / 2);
      g.clearRect(-w, -w, 2 * w, 2 * w);
      g.save();
      g.rotate(turn);
      g.drawImage(disc, -w / 2, -w / 2);
      // What's under the needle glows, and fades as it leaves.
      const tail = l.length / 16;
      const now12 = new Float32Array(12);
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      for (let i = l.notes.length - 1; i >= 0; i--) {
        const n = l.notes[i];
        const gone = needle - n[1];
        if (n[0] > needle || gone > tail) {
          if (needle - n[0] > tail + 20) break; // in order of when they start
          continue;
        }
        const glow = 1 - Math.max(0, gone) / tail;
        arc(g, n, 7, 0.2 * glow * glow);
        arc(g, n, 2.6, glow * glow);
        if (gone < 1.5) now12[n[2] % 12] += 1;
      }
      g.rotate(angle(needle));
      if (l.length) {
        const beam = g.createLinearGradient(hole, 0, R, 0);
        beam.addColorStop(0, 'rgb(255 255 255 / 0)');
        beam.addColorStop(1, 'rgb(255 255 255 / .85)');
        g.strokeStyle = beam;
        g.lineWidth = 1.5 * scale;
        g.beginPath();
        g.moveTo(hole, 0);
        g.lineTo(R, 0);
        g.stroke();
      }
      g.restore();

      // The shape: how much of each of the twelve notes there is just now.
      const most = Math.max(1, ...now12);
      for (let p = 0; p < 12; p++) lean[p] += (now12[p] / most - lean[p]) * (still ? 1 : Math.min(1, passed * 5));
      const points = Array.from({ length: 12 }, (_, i) => {
        const p = (i * 7) % 12;
        const r = hole * (0.55 + 0.42 * lean[p]);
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
  }, [id, listening]);
  return ref;
}

/** True things about the notes, to read while waiting. */
function facts({ notes, beats, length }: Live): string[] {
  if (!notes.length) return [];
  const each = new Array<number>(12).fill(0);
  let low = notes[0][2];
  let high = low;
  for (const [, , p] of notes) {
    each[p % 12]++;
    low = Math.min(low, p);
    high = Math.max(high, p);
  }
  const top = each.indexOf(Math.max(...each));
  const name = (p: number) => `${NAMES[p % 12]}${Math.floor(p / 12) - 1}`;
  return [
    `It has ${notes.length.toLocaleString('en-US')} notes and the sound itself to go on`,
    `The note you played most is ${NAMES[top]}, ${each[top].toLocaleString('en-US')} times`,
    beats ? `Your playing has about ${beats.toLocaleString('en-US')} beats in it` : '',
    `You went from ${name(low)} up to ${name(high)}`,
    `It's matching the melody and chords to tunes it knows`,
    `That's ${clock(length)} of sound, once round the record`,
  ].filter(Boolean);
}

export function Analysis({ job }: { job: Job }) {
  const { step, progress = 0, model, part } = job.step!;
  const listening = step === 'listening';
  const canvas = useRecord(job.id, listening);
  const [, again] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => again((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, []);
  const l = live(job.id);
  const waited = l.since ? (Date.now() - l.since) / 1000 : 0;
  const known = listening ? facts(l) : [];
  const who = model ?? 'The model';
  const title = step === 'saving' ? 'Saving your recording' : step === 'notes' ? 'Finding every note' : `${who} is listening`;
  const line =
    step === 'saving' ? 'Keep this page open'
    : step === 'notes' ? (l.length ? `${clock(l.upto)} of ${clock(l.length)}. Keep this page open` : 'Opening the sound. Keep this page open')
    : known.length ? known[Math.floor(waited / 5) % known.length] : 'Working out what you played';
  const stage = { saving: 0, notes: 1, listening: 2 }[step];
  return (
    <div className="tk-analysis">
      <div className="tk-record">
        <canvas ref={canvas} aria-hidden="true" />
        <span className="tk-middle">{listening ? clock(waited) : `${Math.round(progress * 100)}%`}</span>
      </div>
      <h2 role="status">{title}</h2>
      <p key={line.replace(/^[\d:]+ of.*/, '')} className="tk-fact">{line}</p>
      <ol className="tk-steps">
        {[
          ['Recording', 'Saved to your site'],
          ['Notes', 'Basic Pitch, on this device'],
          ['Tunes', part && part[1] > 1 ? `${who}, part ${part[0]} of ${part[1]}` : who],
        ].map(([what, by], i) => (
          <li key={what} className={i < stage ? 'done' : i === stage ? 'now' : ''}><b>{what}</b><span>{by}</span></li>
        ))}
      </ol>
    </div>
  );
}
