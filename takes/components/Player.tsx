'use client';

import { useRef, type RefObject } from 'react';
import type { Note } from '@takes/lib/types';
import { Icon } from './parts';
import { useRecord, type Part } from './useRecord';

const TURN = Math.PI * 2;

/** The session as a record that plays. Tap it to go to that moment, or turn it to look for one. */
export function Player({ audio, length, notes, parts, playing, toggle, seek }: {
  audio: RefObject<HTMLAudioElement | null>;
  length: number;
  notes: Note[];
  parts: Part[];
  playing: boolean;
  toggle: () => void;
  /** `held` while a finger is still turning it. */
  seek: (t: number, held: boolean) => void;
}) {
  /** Where a finger has turned it to, until the sound catches up. */
  const hand = useRef<{ t: number; angle: number; moved: number } | null>(null);
  const canvas = useRecord(() => ({ length, notes, parts, turning: true, needle: hand.current?.t ?? audio.current?.currentTime ?? 0 }));

  const point = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2;
    const y = e.clientY - box.top - box.height / 2;
    return { angle: Math.atan2(y, x), far: Math.hypot(x, y) / (box.width / 2) };
  };
  return (
    <div className="tk-record tk-spin">
      <canvas
        ref={canvas}
        aria-hidden="true"
        onPointerDown={(e) => {
          const { angle, far } = point(e);
          if (far > 1 || !audio.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          hand.current = { t: audio.current.currentTime, angle, moved: 0 };
        }}
        onPointerMove={(e) => {
          const h = hand.current;
          if (!h) return;
          const { angle } = point(e);
          let by = angle - h.angle;
          if (by > Math.PI) by -= TURN;
          if (by < -Math.PI) by += TURN;
          h.angle = angle;
          h.moved += Math.abs(by);
          h.t = Math.min(length - 0.1, Math.max(0, h.t - (by / TURN) * length));
          if (h.moved > 0.04) seek(h.t, true);
        }}
        onPointerUp={(e) => {
          const h = hand.current;
          hand.current = null;
          if (!h) return;
          // A tap goes to the moment under the finger.
          const tapped = h.t + (((h.angle + Math.PI / 2 + 2 * TURN) % TURN) / TURN) * length;
          seek(h.moved > 0.04 ? h.t : tapped % length, false);
          e.preventDefault();
        }}
        onPointerCancel={() => {
          const h = hand.current;
          hand.current = null;
          if (h) seek(audio.current?.currentTime ?? h.t, true); // it was a scroll after all
        }}
      />
      <button type="button" className="tk-play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}><Icon name={playing ? 'pause' : 'play'} size={30} /></button>
    </div>
  );
}
