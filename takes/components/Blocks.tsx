import { useState } from 'react';
import Link from 'next/link';
import { isTune, sectionOf, slugOf } from '@takes/lib/progress';
import { clock } from '@takes/lib/timeline';
import type { Block, Pass } from '@takes/lib/types';
import { emoji, Icon, KIND, nameOf, pieces, tempo } from './parts';

interface Piece extends Pass { from: Block }
interface Group { type: Block['type']; section: string | null; blocks: Block[]; pieces: Piece[] }

const SHORT = 20; // a start that came to nothing

/** Everything played, folded: a card for each tune, with one line for each way of playing it. */
export function Blocks({ blocks, now, playFrom }: { blocks: Block[]; now: number; playFrom: (t: number) => void }) {
  const [open, setOpen] = useState('');
  const tunes = new Map<string, { name: string; tune: string | null; groups: Group[] }>();
  const songs: Block[] = [];
  const bits: { start: number; end: number; from: Block }[] = [];
  for (const b of blocks) {
    if (b.type === 'talking' || b.type === 'other') {
      if (b.type === 'other' && b.tune && emoji(b.instrument) === emoji('voice')) songs.push(b);
      else bits.push({ start: b.start, end: b.end, from: b });
      continue;
    }
    const mine: Piece[] = [];
    for (const p of pieces(b)) {
      if (!p.complete && p.end - p.start < SHORT) bits.push({ start: p.start, end: p.end, from: b });
      else mine.push({ ...p, from: b });
    }
    if (!mine.length) continue;
    const name = nameOf(b);
    const card = tunes.get(name.toLowerCase()) ?? { name, tune: isTune(b) ? b.tune : null, groups: [] };
    tunes.set(name.toLowerCase(), card);
    const section = sectionOf(b);
    let g = card.groups.find((x) => x.type === b.type && x.section === section);
    if (!g) card.groups.push((g = { type: b.type, section, blocks: [], pieces: [] }));
    g.blocks.push(b);
    g.pieces.push(...mine);
  }
  const on = (p: { start: number; end: number }) => now >= p.start && now < p.end;
  const flip = (key: string) => setOpen(open === key ? '' : key);

  return (
    <div className="tk-tuneset">
      {[...tunes].map(([key, { name, tune, groups }]) => (
        <section key={key} className="tk-card tk-rows">
          <h2 className="tk-tune">
            <span aria-hidden="true">{emoji(groups[0].blocks[0].instrument)}</span>
            {tune ? <Link href={`/takes/tune/${encodeURIComponent(slugOf(tune))}`}>{name}<Icon name="next" size={17} /></Link> : name}
          </h2>
          <ul>
            {groups.map((g) => {
              const id = `${key} ${g.type} ${g.section}`;
              const whole = g.pieces.filter((p) => p.complete && p.from.passes.length).length;
              const said = [...new Set(g.blocks.map((b) => b.doing).filter(Boolean))];
              const form = g.blocks.find((b) => b.chords) ?? g.blocks[0];
              return (
                <li key={id} className={`k-${g.type}${g.pieces.some(on) ? ' on' : ''}`}>
                  <button type="button" className="tk-simple" aria-expanded={open === id} onClick={() => flip(id)}>
                    <span className="tk-dot" />
                    <span className="tk-what">
                      <strong>{KIND[g.type]}{g.section ? `, ${g.section}` : ''}</strong>
                      <span className="tk-quiet">{tempo({ ...g.blocks[0], passes: g.pieces.filter((p) => p.complete) })}</span>
                    </span>
                    {whole > 0 && <span className="tk-at">{whole}×</span>}
                    <Icon name="down" size={18} />
                  </button>
                  {open === id && (
                    <div className="tk-inside">
                      <div className="tk-tiles">
                        {g.pieces.map((p) => (
                          <button key={p.start} type="button" className={`${p.complete ? '' : 'part'}${on(p) ? ' on' : ''}`} aria-label={`Play from ${clock(p.start)}${p.bpm ? `, ${Math.round(p.bpm)} bpm` : ''}${p.complete ? '' : ', part of it'}`} onClick={() => playFrom(p.start)}>
                            {p.bpm ? Math.round(p.bpm) : clock(p.start)}
                          </button>
                        ))}
                      </div>
                      {said.map((x) => <p key={x}>{x}</p>)}
                      {g.blocks.some((b) => !b.sure) && <p className="tk-quiet">The model wasn&apos;t sure about some of this.</p>}
                      {(form.key || form.form) && <p className="tk-quiet">{[form.key && `Key of ${form.key}`, form.form && `${form.form}${form.bars ? `, ${form.bars} bars` : ''}`].filter(Boolean).join('. ')}</p>}
                      {form.chords && <pre>{form.chords}</pre>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {(songs.length > 0 || bits.length > 0) && (
        <ul className="tk-card tk-rows">
          {songs.map((b) => (
            <li key={b.start} className={`k-other${on(b) ? ' on' : ''}`}>
              <button type="button" className="tk-simple" onClick={() => playFrom(b.start)}><span aria-hidden="true">{emoji(b.instrument)}</span><strong>{b.tune}</strong><span className="tk-at">{clock(b.start)}</span></button>
            </li>
          ))}
          {bits.length > 0 && (
            <li>
              <button type="button" className="tk-simple" aria-expanded={open === 'bits'} onClick={() => flip('bits')}><span aria-hidden="true">💬</span><strong>Talking and short bits</strong><span className="tk-at">{bits.length}</span><Icon name="down" size={18} /></button>
              {open === 'bits' && (
                <ul className="tk-bits">
                  {bits.sort((a, b) => a.start - b.start).map((x) => (
                    <li key={x.start} className={on(x) ? 'k-other on' : 'k-other'}>
                      <button type="button" className="tk-simple" onClick={() => playFrom(x.start)}>
                        <span className="tk-what"><span>{x.from.type === 'talking' ? x.from.tags[0] ?? 'Talking' : x.from.type === 'other' ? x.from.tags[0] ?? nameOf(x.from) : `${KIND[x.from.type]}, ${nameOf(x.from)}`}</span></span>
                        <span className="tk-at">{clock(x.start)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
