'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { finish, useJobs } from '@takes/lib/jobs';
import { remove, rename, session, type Session } from '@takes/lib/process';
import { clock } from '@takes/lib/timeline';
import { Analysis } from './Analysis';
import { day, Icon, KIND, nameOf, pieces, tempo, times } from './parts';

/** Never narrower than this, so an hour's session scrolls instead of shrinking. */
const PIXELS_A_SECOND = 0.45;

/** Neighbouring blocks of the same tune share one label. */
function groups(s: Session) {
  const out: { name: string; start: number; end: number }[] = [];
  for (const b of s.blocks) {
    const last = out[out.length - 1];
    if (last?.name === nameOf(b)) last.end = b.end;
    else out.push({ name: nameOf(b), start: b.start, end: b.end });
  }
  return out;
}

export function SessionPage({ id, isOwner }: { id: string; isOwner: boolean }) {
  const job = useJobs().find((j) => j.id === id);
  const [s, setS] = useState<Session | null>(null);
  const [trouble, setTrouble] = useState('');
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const router = useRouter();
  // Blocks rise into place when they've just been worked out, not on every visit.
  const [watched, setWatched] = useState(false);
  if (job?.step && !watched) setWatched(true);
  const audio = useRef<HTMLAudioElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const load = useCallback(() => session(id).then(setS, (e) => setTrouble(e.message)), [id]);
  useEffect(() => void load(), [load, job?.step?.step]);

  const at = s?.length ? (t: number) => `${(t / s.length!) * 100}%` : () => '0%';
  const playFrom = (t: number) => {
    const a = audio.current;
    if (!a) return;
    a.currentTime = t;
    setNow(t);
    a.play().catch(async (e) => {
      if (e.name === 'AbortError') return;
      // The player doesn't pass on why, so ask again for one byte.
      const r = await fetch(`/api/takes/sessions/${id}/audio`, { headers: { range: 'bytes=0-0' } }).catch(() => null);
      const { error } = r && !r.ok ? await r.json().catch(() => ({})) : {};
      setTrouble(error ?? "Couldn't play the recording");
    });
  };
  const toggle = () => (audio.current?.paused ? playFrom(audio.current.currentTime) : audio.current?.pause());

  // Follow the playhead when it leaves the screen.
  useEffect(() => {
    const box = scroller.current;
    if (!box || !playing || !s?.length) return;
    const x = (now / s.length) * box.scrollWidth;
    if (x < box.scrollLeft || x > box.scrollLeft + box.clientWidth - 24) box.scrollTo({ left: x - 40, behavior: 'smooth' });
  }, [now, playing, s]);

  if (!s) return <main><Back />{trouble && <p className="tk-card tk-alert" role="alert">{trouble}</p>}</main>;
  const step = s.length && s.length > 2400 ? 600 : s.length && s.length > 1000 ? 300 : 120;
  const done = s.clips.length > 0 && s.clips.every((c) => c.done);
  const wrong = job?.error ?? s.clips.find((c) => c.error)?.error;
  return (
    <main>
      <Back />
      <section className="tk-card tk-player">
        {isOwner ? <input
          className="tk-name"
          aria-label="Name of this session"
          defaultValue={s.name}
          maxLength={200}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          onBlur={(e) => {
            const name = e.target.value.trim();
            if (!name) e.target.value = s.name;
            else if (name !== s.name) rename(id, name).then(() => setS({ ...s, name }), (x) => setTrouble(x.message));
          }}
        /> : <h1 className="tk-name">{s.name}</h1>}
        <p className="tk-quiet">{day(s.recordedAt)}{s.length ? `, ${clock(s.length)}` : ''}</p>
        {s.blocks.length > 0 && (
          <div className="tk-scroll" ref={scroller}>
            <div className="tk-time" style={{ width: `max(100%, ${Math.round(s.length! * PIXELS_A_SECOND)}px)` }}>
              <div className={`tk-blocks${watched ? ' tk-rise' : ''}`}>
                {s.blocks.flatMap((b) =>
                  pieces(b).map((p, i) => (
                    <button
                      key={`${b.start} ${p.start}`}
                      type="button"
                      className={`k-${b.type}${p.complete ? '' : ' part'}${now >= p.start && now < p.end ? ' on' : ''}`}
                      style={{ left: at(p.start), width: `calc(${at(p.end - p.start)} - 2px)`, animationDelay: `${(p.start / s.length!) * 1.2}s` }}
                      aria-label={`Play ${nameOf(b)}, ${KIND[b.type]}${b.passes.length > 1 ? ` ${i + 1}` : ''}, from ${clock(p.start)}`}
                      onClick={() => playFrom(p.start)}
                    />
                  )),
                )}
                <i className="tk-head" style={{ left: at(now) }} />
              </div>
              <div className="tk-labels" aria-hidden="true">
                {/* A name with no room to be read is left to the list below. */}
                {groups(s).filter((g) => (g.end - g.start) / s.length! > 0.06).map((g) => <span key={g.start} title={g.name} style={{ left: at(g.start), width: `calc(${at(g.end - g.start)} - 4px)` }}>{g.name}</span>)}
              </div>
              <div className="tk-axis" aria-hidden="true">
                {Array.from({ length: Math.ceil(s.length! / step) }, (_, i) => <span key={i} style={{ left: at(i * step) }}>{clock(i * step)}</span>)}
              </div>
            </div>
          </div>
        )}
        {s.audio && (
          <div className="tk-controls">
            <button type="button" className="tk-play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}><Icon name={playing ? 'pause' : 'play'} size={26} /></button>
            <span className="tk-now">{clock(now)}<span className="tk-quiet"> / {clock(s.length ?? 0)}</span></span>
            {isOwner && <a className="tk-button tk-icon" href={`/api/takes/sessions/${id}/audio?original=1`} aria-label="Download the recording"><Icon name="download" /></a>}
            <audio ref={audio} src={`/api/takes/sessions/${id}/audio`} preload="metadata" onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
          </div>
        )}
      </section>
      {trouble && <p className="tk-card tk-alert" role="alert">{trouble}</p>}
      {job?.step ? (
        <section className="tk-card tk-stage"><Analysis job={job} /></section>
      ) : !done && (
        <div className="tk-card tk-trouble">
          <p>{wrong ?? 'Saved, but not worked out yet.'}</p>
          {isOwner && <button type="button" className="tk-button" onClick={() => void finish(s)}>Work it out</button>}
        </div>
      )}
      {done && !s.blocks.length && <p className="tk-card">No playing was found in this recording.</p>}
      {s.blocks.length > 0 && (
        <ol className="tk-card tk-rows">
          {s.blocks.map((b) => {
            const more = Boolean(b.key || b.chords || b.tags.length);
            return (
              <li key={b.start} className={`k-${b.type}${now >= b.start && now < b.end ? ' on' : ''}`}>
                <div className="tk-line">
                  <button type="button" className="tk-row" onClick={() => playFrom(b.start)}>
                    <span className="tk-what">
                      <strong>{nameOf(b)}</strong>
                      <span className="tk-facts">
                        <span className="tk-kind">{[KIND[b.type], times(b)].filter(Boolean).join(' ')}</span>
                        <span>{tempo(b)}</span>
                      </span>
                    </span>
                    <span className="tk-at">{clock(b.start)}</span>
                  </button>
                  {more && (
                    <button type="button" className="tk-more" aria-expanded={open === b.start} aria-label={`More about ${nameOf(b)} at ${clock(b.start)}`} onClick={() => setOpen(open === b.start ? null : b.start)}>
                      <Icon name="down" size={18} />
                    </button>
                  )}
                </div>
                {b.check.length > 0 && <p className="tk-check">Check this one: {b.check.join('; ')}</p>}
                {open === b.start && (
                  <div className="tk-details">
                    <p>{[b.key && `Key of ${b.key}`, b.form && `${b.form}${b.bars ? `, ${b.bars} bars` : ''}`, b.instrument].filter(Boolean).join('. ')}</p>
                    {b.tags.length > 0 && <p>{b.tags.join(', ')}</p>}
                    {b.chords && <pre>{b.chords}</pre>}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {isOwner && !job?.step && (
        <button
          type="button"
          className="tk-delete"
          onClick={() => {
            if (window.confirm(`Delete "${s.name}" and its recording? This can't be undone.`)) remove(id).then(() => router.push('/takes'), (e) => setTrouble(e.message));
          }}
        >
          Delete session
        </button>
      )}
    </main>
  );
}

const Back = () => <Link href="/takes" className="tk-back"><Icon name="back" size={18} />All sessions</Link>;
