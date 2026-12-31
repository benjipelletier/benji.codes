'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { sessions, type Session } from '@takes/lib/process';
import { tunesOf } from '@takes/lib/progress';
import { Back, day, emoji, KIND, minutes } from './parts';

/** One tune over every session: how fast each way of playing it has gone. */
export function TunePage({ slug }: { slug: string }) {
  const [list, setList] = useState<Session[] | null>(null);
  const [trouble, setTrouble] = useState('');
  useEffect(() => void sessions().then((d) => setList(d.sessions), (e) => setTrouble(e.message)), []);
  const tune = list && tunesOf(list).find((t) => t.slug === slug);
  const timed = tune ? tune.lines.filter((l) => l.fastest.length) : [];
  return (
    <main>
      <div className="tk-over"><Back /></div>
      {trouble && <p className="tk-card tk-alert" role="alert">{trouble}</p>}
      {list && !tune && <p className="tk-card">This tune isn&apos;t in any session.</p>}
      {tune && (
        <>
          <header className="tk-heading">
            <p className="tk-big" aria-hidden="true">{emoji(tune.instrument)}</p>
            <h1 className="tk-name">{tune.name}</h1>
          </header>
          {timed.length > 0 && (
            <>
              <h2 className="tk-label">Fastest time through, in bpm</h2>
              <ul className="tk-card tk-rows">
                {timed.map((l) => {
                  const last = l.fastest.length - 1;
                  return (
                    <li key={`${l.type} ${l.section}`} className={`tk-simple k-${l.type}`}>
                      <span className="tk-dot" /><strong>{KIND[l.type]}{l.section ? `, ${l.section}` : ''}</strong>
                      <span className="tk-bpm">{last > 0 && <>{l.fastest[0]} <span aria-label="to">→</span> </>}<b>{l.fastest[last]}</b></span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <h2 className="tk-label">Where it was played</h2>
          <ul className="tk-card tk-rows">
            {tune.sessions.map((s) => (
              <li key={s.id}>
                <Link href={`/takes/${s.id}`} className="tk-simple"><span className="tk-what"><strong>{s.name}</strong><span className="tk-quiet">{day(s.recordedAt)}</span></span><span className="tk-at">{minutes(s.seconds)}</span></Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
