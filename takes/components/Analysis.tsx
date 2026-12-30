'use client';

import { useEffect, useRef, useState } from 'react';
import type { Job } from '@takes/lib/jobs';
import { live, type Live } from '@takes/lib/live';
import { clock } from '@takes/lib/timeline';
import { NAMES, useRecord } from './useRecord';


/** The record fills in as notes are found, then goes round while the model listens. */
function useAnalysis(id: string, listening: boolean) {
  const at = useRef(0);
  return useRecord((passed, still) => {
    const l = live(id);
    const turning = listening && l.length > 0;
    if (turning && !still) at.current = (at.current + (passed * l.length) / Math.min(90, Math.max(20, l.length / 8))) % l.length;
    return { length: l.length, notes: l.notes, needle: turning ? at.current : l.upto, turning, names: true };
  });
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
  const canvas = useAnalysis(job.id, listening);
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
