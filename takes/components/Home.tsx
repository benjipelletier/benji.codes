'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { describe, finish, resume, retry, start, useJobs, type Job } from '@takes/lib/jobs';
import { sessions, type Session } from '@takes/lib/process';
import { keepFile, record, type Recording } from '@takes/lib/recorder';
import { clock } from '@takes/lib/timeline';
import { day, Icon, Strip } from './parts';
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
  return (
    <div className="tk-working" role="status">
      <span>{describe(job.step!)}</span>
      <span className="tk-bar"><i className={job.step!.progress && job.step!.step !== 'listening' ? '' : 'waiting'} style={{ width: `${(job.step!.progress ?? 0) * 100}%` }} /></span>
      {job.step!.step !== 'listening' && <span className="tk-quiet">Keep this page open</span>}
    </div>
  );
}

function Card({ s, job, isOwner }: { s: Session; job?: Job; isOwner: boolean }) {
  const tunes = [...new Set(s.blocks.map((b) => b.tune).filter(Boolean))];
  const done = s.clips.length > 0 && s.clips.every((c) => c.done);
  return (
    <li className="tk-card tk-session">
      <Link href={`/takes/${s.id}`} className="tk-open">
        <span className="tk-title">
          <strong>{s.name}</strong>
          <span className="tk-quiet">{day(s.recordedAt)}{s.length ? `, ${clock(s.length)}` : ''}</span>
        </span>
        {s.blocks.length > 0 && <Strip session={s} />}
        {tunes.length > 0 && <span className="tk-tunes">{tunes.join(', ')}</span>}
      </Link>
      {job ? <Progress job={job} /> : !done && s.saved && (
        <div className="tk-trouble">
          <p>{s.clips.find((c) => c.error)?.error ?? "Saved, but not worked out yet."}</p>
          {isOwner && <button type="button" className="tk-button" onClick={() => void finish(s)}>Work it out</button>}
        </div>
      )}
    </li>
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
  useEffect(() => void load(), [load, stage]);
  // Leaving would lose the work, though not the recording.
  const working = Boolean(recording) || jobs.some((j) => j.step && j.step.step !== 'listening');
  useEffect(() => {
    if (!working) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stay);
    return () => window.removeEventListener('beforeunload', stay);
  }, [working]);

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

  const fresh = jobs.filter((j) => !list?.some((s) => s.id === j.id));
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
      <ul className="tk-list">
        {fresh.map((j) => (
          <li key={j.id} className="tk-card tk-session">
            <strong>{j.name}</strong>
            <span className="tk-quiet">{day(j.recordedAt)}</span>
            <Progress job={j} />
          </li>
        ))}
        {list?.map((s) => <Card key={s.id} s={s} isOwner={isOwner} job={jobs.find((j) => j.id === s.id)} />)}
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
