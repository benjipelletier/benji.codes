'use client';
// Bare controls for trying the workings; replaced once a look is chosen.
import { useEffect, useRef, useState } from 'react';
import { kept, type Kept } from '@takes/lib/device';
import { analyse, save, sessions, type Session, type Step } from '@takes/lib/process';
import { keepFile, record, type Recording } from '@takes/lib/recorder';
import { clock } from '@takes/lib/timeline';

export function Plain() {
  const [list, setList] = useState<Session[]>([]);
  const [step, setStep] = useState<Step | null>(null);
  const [error, setError] = useState('');
  const rec = useRef<Recording | null>(null);
  const [on, setOn] = useState(false);
  const load = () => sessions().then(setList, (e) => setError(e.message));
  const go = async (k: Kept) => {
    setError('');
    try {
      const sound = await save(k, setStep);
      await load();
      await analyse(k.id, setStep, sound);
    } catch (e) {
      setError((e as Error).message);
    }
    setStep(null);
    await load();
  };
  useEffect(() => {
    void load();
    void kept().then(async (ks) => { for (const k of ks) await go(k); });
  }, []);
  return (
    <main>
      <h1>Takes</h1>
      <button onClick={async () => {
        if (on) { await rec.current!.stop(); setOn(false); void go(rec.current!.kept); }
        else { rec.current = await record(); setOn(true); }
      }}>{on ? 'Stop' : 'Record'}</button>
      <input type="file" accept="audio/*,video/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) void go(await keepFile(f)); }} />
      <p id="step">{step && `${step.step} ${Math.round((step.progress ?? 0) * 100)}%`}</p>
      <p id="error">{error}</p>
      {list.map((s) => (
        <section key={s.id}>
          <h2>{s.name}</h2>
          {s.audio && <audio controls preload="metadata" src={`/api/takes/sessions/${s.id}/audio`} />}
          {s.blocks.map((b) => <p key={b.start}>{clock(b.start)} {b.tune} {b.type} {b.passes.length} {b.passes[0]?.bpm}</p>)}
        </section>
      ))}
    </main>
  );
}
