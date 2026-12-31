'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { finish, useJobs } from '@takes/lib/jobs';
import { notesOf, remove, rename, session, type Session } from '@takes/lib/process';
import { clock } from '@takes/lib/timeline';
import type { Note } from '@takes/lib/types';
import { LATEST, price, VERSIONS } from '@takes/lib/versions';
import { Analysis } from './Analysis';
import { day, Icon, KIND, nameOf, pieces, tempo, times } from './parts';
import { Player } from './Player';

/** Never narrower than this, so an hour's session scrolls instead of shrinking. */
const PIXELS_A_SECOND = 0.45;
/** A bookmark is usually about what was just played, so it starts this many seconds before. */
const BEFORE = 10;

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

  const [version, setVersion] = useState<number>();
  const load = useCallback(() => session(id, version).then(setS, (e) => setTrouble(e.message)), [id, version]);
  useEffect(() => void load(), [load, job?.step?.step]);

  const [notes, setNotes] = useState<Note[]>([]);
  const worked = Boolean(s?.clips.length);
  useEffect(() => {
    if (worked) notesOf(id).then(setNotes, () => {}); // the record is only bare without them
  }, [id, worked]);
  const parts = useMemo(() => (s?.blocks ?? []).flatMap((b) => pieces(b).map((p) => ({ start: p.start, end: p.end, type: b.type }))), [s]);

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
  /** True while the record is being turned by hand; the sound moves once it's let go. */
  const held = useRef(false);
  const seek = (t: number, holding: boolean) => {
    held.current = holding && t !== audio.current?.currentTime;
    setNow(t);
    if (!holding) playFrom(t);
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
  const wrong = job?.error ?? s.clips.find((c) => c.error)?.error;
  const current = s.blocks.find((b) => now >= b.start && now < b.end);
  return (
    <main>
      <div className="tk-over">
        <Back />
        {isOwner && s.saved && <a className="tk-get" href={`/api/takes/sessions/${id}/audio?original=1`} aria-label="Download the recording"><Icon name="download" /></a>}
      </div>
      <header className="tk-heading">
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
      </header>
      {s.audio && s.length && !job?.step && (
        <section aria-label="Player">
          <Player audio={audio} length={s.length} notes={notes} parts={parts} playing={playing} toggle={toggle} seek={seek} />
          <p className="tk-current">
            <strong>{current ? nameOf(current) : '\u00a0'}</strong>
            <span>{current ? [KIND[current.type], tempo(current)].filter(Boolean).join(', ') : '\u00a0'}</span>
          </p>
          <div className="tk-scroll" ref={scroller}>
            <div className={`tk-blocks${watched ? ' tk-rise' : ''}`} style={{ width: `max(100%, ${Math.round(s.length * PIXELS_A_SECOND)}px)` }}>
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
              {s.bookmarks.map((b, i) => <i key={i} className="tk-pin" style={{ left: at(b.at) }} />)}
              <i className="tk-head" style={{ left: at(now) }} />
            </div>
          </div>
          <p className="tk-times"><span>{clock(now)}</span><span>{clock(s.length)}</span></p>
          <audio ref={audio} src={`/api/takes/sessions/${id}/audio`} preload="metadata" onTimeUpdate={(e) => !held.current && setNow(e.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
        </section>
      )}
      {trouble && <p className="tk-card tk-alert" role="alert">{trouble}</p>}
      {job?.step ? (
        <section className="tk-card tk-stage"><Analysis job={job} /></section>
      ) : (!s.done || job?.error) && (
        <div className="tk-card tk-trouble">
          <p>{wrong ?? 'Saved, but not worked out yet.'}</p>
          {isOwner && <button type="button" className="tk-button" onClick={() => void finish(s)}>{s.done ? 'Try again' : 'Work it out'}</button>}
        </div>
      )}
      {s.done && !s.blocks.length && <p className="tk-card">No playing was found in this recording.</p>}
      {s.bookmarks.length > 0 && (
        <ol className="tk-card tk-rows tk-pins">
          {s.bookmarks.map((b, i) => (
            <li key={i}>
              <button type="button" className="tk-row" onClick={() => playFrom(Math.max(0, b.at - BEFORE))}>
                <Icon name="flag" size={18} />
                <strong className="tk-what">{b.note || 'Bookmark'}</strong>
                <span className="tk-at">{clock(b.at)}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {s.blocks.length > 0 && (
        <ol className="tk-card tk-rows">
          {s.blocks.map((b) => {
            const more = Boolean(b.key || b.chords || b.doing || b.tags.length);
            return (
              <li key={b.start} className={`k-${b.type}${now >= b.start && now < b.end ? ' on' : ''}`}>
                <div className="tk-line">
                  <button type="button" className="tk-row" onClick={() => playFrom(b.start)}>
                    <span className="tk-what">
                      <strong>{nameOf(b)}</strong>
                      <span className="tk-facts">
                        <span className="tk-kind">{[KIND[b.type], times(b)].filter(Boolean).join(' ')}</span>
                        {b.section && <span>{b.section}</span>}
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
                    {b.doing && <p>{b.doing}</p>}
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
      {s.done && !job?.step && (
        <footer className="tk-version">
          <p>{VERSIONS.find((v) => v.number === s.version)?.what}</p>
          <div>
            {s.versions.map((v) => (
              <button key={v} type="button" aria-pressed={v === s.version} onClick={() => setVersion(v)}>Version {v}</button>
            ))}
          </div>
          {isOwner && !s.versions.includes(LATEST.number) && (
            <>
              <button type="button" className="tk-button" onClick={() => { setVersion(undefined); void finish(s); }}>Analyze again with version {LATEST.number}</button>
              <p>{LATEST.what} Costs about {price(s.length!)}.</p>
            </>
          )}
        </footer>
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
