'use client';

import { useEffect, useRef, useState } from 'react';
import { keep } from '@takes/lib/device';
import { listenFor, type Hearing } from '@takes/lib/ear';
import type { Recording } from '@takes/lib/recorder';
import { clock } from '@takes/lib/timeline';
import { Icon } from './parts';

/** Saying "Takes, bookmark" and being heard take about this long. */
const SAID = 1.5;

/** While recording: how long it's been, proof that it can hear you, and bookmarks. */
export function RecordingCard({ recording }: { recording: Recording }) {
  const { kept } = recording;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [seconds, setSeconds] = useState(0);
  const [hearing, setHearing] = useState<Hearing>('loading');
  const [marks, setMarks] = useState<number[]>(kept.bookmarks ?? []);
  /** The bookmark just made, while it fills the screen. */
  const [flash, setFlash] = useState<number | null>(null);

  const change = (next: number[]) => {
    kept.bookmarks = next;
    setMarks(next);
    void keep(kept); // on the device at once, like the sound
  };
  const mark = (ago: number) => {
    const at = Math.max(0, (Date.now() - +new Date(kept.recordedAt)) / 1000 - ago);
    if ((kept.bookmarks ?? []).some((b) => Math.abs(b - at) < 2)) return; // said and tapped
    change([...(kept.bookmarks ?? []), at]);
    setFlash(at);
    navigator.vibrate?.(80);
  };
  const latest = useRef(mark);
  useEffect(() => {
    latest.current = mark;
  });
  useEffect(() => {
    if (flash === null) return;
    const done = setTimeout(() => setFlash(null), 2200);
    return () => clearTimeout(done);
  }, [flash]);

  useEffect(() => {
    const began = +new Date(kept.recordedAt);
    const ctx = new AudioContext();
    void ctx.resume();
    const ear = ctx.createAnalyser();
    ear.fftSize = 2048;
    const sound = ctx.createMediaStreamSource(recording.stream);
    sound.connect(ear);
    const deaf = listenFor(ctx, sound, setHearing, () => latest.current(SAID));
    const wave = new Float32Array(ear.fftSize);
    const levels: number[] = [];
    const tick = setInterval(() => {
      setSeconds((Date.now() - began) / 1000);
      ear.getFloatTimeDomainData(wave);
      const loud = Math.sqrt(wave.reduce((s, v) => s + v * v, 0) / wave.length);
      levels.push(Math.min(1, Math.max(0, 1 + Math.log10(loud + 1e-6) / 3)));
      const c = canvas.current;
      const g = c?.getContext('2d');
      if (!c || !g) return;
      const scale = window.devicePixelRatio || 1;
      const w = (c.width = c.clientWidth * scale);
      const h = (c.height = c.clientHeight * scale);
      const step = 6 * scale;
      if (levels.length > w / step) levels.splice(0, levels.length - Math.ceil(w / step));
      g.fillStyle = getComputedStyle(c).color;
      levels.forEach((v, i) => {
        const tall = Math.max(3 * scale, v * v * h);
        g.beginPath();
        g.roundRect(w - (levels.length - i) * step, (h - tall) / 2, 3.5 * scale, tall, 2 * scale);
        g.fill();
      });
    }, 100);
    return () => {
      clearInterval(tick);
      deaf();
      void ctx.close();
    };
  }, [recording, kept]);
  return (
    <section className="tk-card tk-recording" aria-label="Recording">
      <p className="tk-live"><i />Recording</p>
      <p className="tk-clock">{clock(seconds)}</p>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="tk-say">
        {hearing === 'ready' ? (
          <p><span>Say this to make a bookmark</span><strong>“Takes, bookmark”</strong><span>then a few words, like “nice voicing”</span></p>
        ) : (
          <p><span>{hearing === 'loading' ? 'Getting ready to listen for bookmarks' : "This device can't listen for bookmarks, but you can tap"}</span></p>
        )}
        <button type="button" className="tk-button" onClick={() => mark(0)}><Icon name="flag" size={18} />{hearing === 'ready' ? 'Or tap to bookmark' : 'Bookmark'}</button>
      </div>
      {marks.length > 0 && (
        <ul className="tk-marks" aria-label="Bookmarks">
          {marks.map((at) => (
            <li key={at}><button type="button" aria-label={`Remove the bookmark at ${clock(at)}`} onClick={() => change(marks.filter((m) => m !== at))}><Icon name="flag" size={15} />{clock(at)}<Icon name="close" size={14} /></button></li>
          ))}
        </ul>
      )}
      <button type="button" className="tk-button tk-stop" onClick={() => void recording.stop()}>Stop and save</button>
      <p className="tk-quiet">Keep the screen on and this page open</p>
      <div role="status">
        {flash !== null && (
          <div className="tk-got" key={flash} onClick={() => setFlash(null)}><Icon name="flag" size={96} /><strong>Bookmarked</strong><span>{clock(flash)}</span></div>
        )}
      </div>
    </section>
  );
}
