'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { finish, resume, retry, start, useJobs, type Job } from '@takes/lib/jobs';
import { sessions, type Session } from '@takes/lib/process';
import { keepFile, record, type Recording } from '@takes/lib/recorder';
import { Analysis } from './Analysis';
import { mainLine, nextUp, tunesOf } from '@takes/lib/progress';
import { ago, day, emoji, Icon, KIND, minutes } from './parts';
import { SignInOut } from './SignIn';
import { RecordingCard } from './RecordingCard';

function Progress({ job }: { job: Job }) {
  if (job.error)
    return (
      <div className="tk-trouble" role="alert">
        <p>{job.error}</p>
        <p className="tk-quiet">{job.unsaved ? 'The recording is still on this device.' : 'The recording is saved.'}</p>
        <button type="button" className="tk-button" onClick={() => void retry(job)}>Try again</button>
      </div>
    );
  return <Analysis job={job} />;
}

const look = (job?: Job) => `tk-card tk-session${job?.step ? ' tk-stage' : ''}`;

function Card({ s, job, isOwner, current = true }: { s: Session; job?: Job; isOwner: boolean; current?: boolean }) {
  // Each tune once, with what it was played on.
  const tunes = [...new Map(s.blocks.filter((b) => b.tune).map((b) => [b.tune!, emoji(b.instrument)]))];
  return (
    <li className={look(job)}>
      <Link href={`/takes/${s.id}`} className="tk-open">
        <span className="tk-title">
          <strong>{s.name}</strong>
          <span className="tk-quiet">{day(s.recordedAt)}{s.length ? `, ${minutes(s.length)}` : ''}</span>
        </span>
        {tunes.length > 0 && <span className="tk-tunes">{tunes.map(([tune, on]) => <span key={tune}>{on} {tune}</span>)}</span>}
      </Link>
      {job ? <Progress job={job} /> : current && !s.done && s.saved && (
        <div className="tk-trouble">
          <p>{s.clips.find((c) => c.error)?.error ?? "Saved, but not worked out yet."}</p>
          {isOwner && <button type="button" className="tk-button" onClick={() => void finish(s)}>Work it out</button>}
        </div>
      )}
    </li>
  );
}

/** What to go back to, then every tune with how its tempo has moved. */
function Tunes({ list }: { list: Session[] }) {
  const tunes = tunesOf(list);
  const next = nextUp(tunes);
  if (!next) return null;
  return (
    <>
      <Link href={`/takes/tune/${encodeURIComponent(next.tune.slug)}`} className="tk-next">
        <span>Pick up where you left off</span>
        <strong>{next.tune.name}</strong>
        <span>{next.why}</span>
      </Link>
      <h2 className="tk-label">Tunes</h2>
      <ul className="tk-card tk-rows">
        {tunes.map((t) => {
          const l = mainLine(t);
          const last = l ? l.fastest.length - 1 : 0;
          return (
            <li key={t.slug}>
              <Link href={`/takes/tune/${encodeURIComponent(t.slug)}`} className="tk-simple">
                <span className="tk-emoji" aria-hidden="true">{emoji(t.instrument)}</span>
                <span className="tk-what">
                  <strong>{t.name}</strong>
                  {l && <span className="tk-quiet">{KIND[l.type]}{l.section ? `, ${l.section}` : ''} {last > 0 && <>{l.fastest[0]} <span aria-label="to">→</span> </>}{l.fastest[last]} bpm</span>}
                </span>
                <span className="tk-at">{ago(t.sessions[0].recordedAt)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function Home({ isOwner, signedIn }: { isOwner: boolean; signedIn: boolean }) {
  const jobs = useJobs();
  const [list, setList] = useState<Session[] | null>(null);
  const [space, setSpace] = useState('');
  const [trouble, setTrouble] = useState('');
  const [recording, setRecording] = useState<Recording | null>(null);
  const [asking, setAsking] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const load = useCallback(() => sessions().then((d) => {
    setList(d.sessions);
    setSpace(d.room ? `${Math.round(d.used / 1e6)} of ${Math.round(d.room / 1e6)} MB used` : '');
    setTrouble('');
  }, (e) => setTrouble(e.message)), []);

  useEffect(() => void (isOwner && resume()), [isOwner]);
  // Look again whenever something finishes a step.
  const stage = jobs.map((j) => `${j.id}${j.step?.step}`).join();
  const [seen, setSeen] = useState('');
  useEffect(() => void load().then(() => setSeen(stage)), [load, stage]);
  // Leaving would lose the work, though not the recording.
  const busy = Boolean(recording) || jobs.some((j) => j.step && j.step.step !== 'listening');
  useEffect(() => {
    if (!busy) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stay);
    return () => window.removeEventListener('beforeunload', stay);
  }, [busy]);

  const begin = async () => {
    setAsking(true);
    setTrouble('');
    try {
      const r = await record();
      r.onEnd = () => {
        setRecording(null);
        void r.stop().then(() => start(r.kept));
      };
      setRecording(r);
    } catch (e) {
      setTrouble((e as Error).name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for this site in your browser settings.' : `Couldn't start recording: ${(e as Error).message}`);
    }
    setAsking(false);
  };
  const choose = async (files: FileList | null) => {
    for (const f of files ?? []) {
      try {
        await start(await keepFile(f));
      } catch (e) {
        setTrouble(`Couldn't open ${f.name}: ${(e as Error).message}`);
      }
    }
  };

  const working = (s: Session) => jobs.some((j) => j.id === s.id);
  const fresh = jobs.filter((j) => !list?.some((s) => s.id === j.id));
  // Whatever's being worked on, or went wrong, goes first.
  const active = [
    ...fresh.map((j) => (
      <li key={j.id} className={look(j)}>
        <strong>{j.name}</strong>
        <span className="tk-quiet">{day(j.recordedAt)}</span>
        <Progress job={j} />
      </li>
    )),
    ...(list ?? []).filter(working).map((s) => <Card key={s.id} s={s} isOwner={isOwner} job={jobs.find((j) => j.id === s.id)} />),
  ];
  const rest = (list ?? []).filter((s) => !working(s)).map((s) => <Card key={s.id} s={s} isOwner={isOwner} current={seen === stage} />);
  return (
    <main>
      <header className="tk-top">
        <h1>Takes</h1>
        {!isOwner && <SignInOut signedIn={signedIn} />}
        {isOwner && !recording && (
          <div className="tk-actions">
            <button type="button" className="tk-button" onClick={() => file.current?.click()}><Icon name="upload" size={18} />Upload</button>
            <button type="button" className="tk-button tk-dark" disabled={asking} onClick={begin}><Icon name="mic" size={18} />Record</button>
          </div>
        )}
        {isOwner && <input ref={file} type="file" accept="audio/*,video/*,.m4a,.mp3,.wav" multiple hidden onChange={(e) => { void choose(e.target.files); e.target.value = ''; }} />}
      </header>
      {trouble && <p className="tk-card tk-alert" role="alert">{trouble}</p>}
      {recording && <RecordingCard recording={recording} />}
      {active.length > 0 && <ul className="tk-list">{active}</ul>}
      {list && <Tunes list={list} />}
      {rest.length > 0 && <h2 className="tk-label">Sessions</h2>}
      <ul className="tk-list">
        {rest}
      </ul>
      {list?.length === 0 && !fresh.length && !recording && (
        <div className="tk-card tk-empty">
          <strong>Nothing here yet</strong>
          <p>{isOwner ? "Put your phone by the piano, press Record and practise. You'll get back a timeline of what you played." : 'Practice sessions will show up here.'}</p>
        </div>
      )}
      {space && <p className="tk-quiet tk-space">{space}</p>}
    </main>
  );
}
