'use client';

import { useEffect, useRef, useState } from 'react';
import type { Recording } from '@takes/lib/recorder';
import { clock } from '@takes/lib/timeline';

/** While recording: how long it's been, and proof that it can hear you. */
export function RecordingCard({ recording }: { recording: Recording }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const began = +new Date(recording.kept.recordedAt);
    const ctx = new AudioContext();
    void ctx.resume();
    const ear = ctx.createAnalyser();
    ear.fftSize = 2048;
    ctx.createMediaStreamSource(recording.stream).connect(ear);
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
      void ctx.close();
    };
  }, [recording]);
  return (
    <section className="tk-card tk-recording" aria-label="Recording">
      <p className="tk-live"><i />Recording</p>
      <p className="tk-clock">{clock(seconds)}</p>
      <canvas ref={canvas} aria-hidden="true" />
      <button type="button" className="tk-button tk-stop" onClick={() => void recording.stop()}>Stop and save</button>
      <p className="tk-quiet">Keep the screen on and this page open</p>
    </section>
  );
}
