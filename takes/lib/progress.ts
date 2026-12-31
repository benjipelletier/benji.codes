// What the sessions say about each tune: how fast it's gone, where, and what to pick up next.
// Only what was measured. How well anything was played isn't known yet.
import type { Session } from './process';
import type { Block, Pass } from './types';

export type Playing = 'head' | 'comping' | 'exercise' | 'solo';
const PLAYING: string[] = ['head', 'comping', 'exercise', 'solo'] satisfies Playing[];

export const isTune = (b: Block) => Boolean(b.tune) && PLAYING.includes(b.type);
export const slugOf = (tune: string) => tune.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

/** The part of the tune played, or null for all of it. Version 1 only said so in the form. */
export const sectionOf = (b: Block): string | null => b.section?.trim().toLowerCase() || /\((.+)\)/.exec(b.form ?? '')?.[1].toLowerCase() || null;

/** One way of playing a tune: comping it, say, or an exercise on its second half. */
export interface Line {
  type: Playing;
  section: string | null;
  /** The fastest whole time through in each session that has one, oldest first. */
  fastest: number[];
  seconds: number;
}

export interface Tune {
  slug: string;
  name: string;
  instrument: string | null;
  lines: Line[];
  /** Newest first. */
  sessions: { id: string; name: string; recordedAt: string; seconds: number }[];
}

/** Whether a time through can be trusted for its tempo. */
function sound(b: Block, p: Pass, whole: number) {
  if (!p.complete || !p.bpm) return false;
  if (!b.bars) return false;
  if (!sectionOf(b) && b.bars < whole) return false; // a few bars over and over
  const want = (b.bars * (b.beats_in_bar || 4) * 60) / p.bpm;
  return Math.abs((p.end - p.start) / want - 1) <= 0.15;
}

/** Every tune played, the latest first. */
export function tunesOf(sessions: Session[]): Tune[] {
  const tunes = new Map<string, Tune>();
  const blocks = sessions.flatMap((s) => s.blocks).filter(isTune);
  const whole = new Map<string, number>();
  for (const b of blocks) whole.set(slugOf(b.tune!), Math.max(whole.get(slugOf(b.tune!)) ?? 0, b.bars ?? 0));
  for (const s of sessions.toSorted((a, b) => +new Date(a.recordedAt) - +new Date(b.recordedAt))) {
    const best = new Map<Line, number>();
    for (const b of s.blocks.filter(isTune)) {
      const slug = slugOf(b.tune!);
      const tune: Tune = tunes.get(slug) ?? { slug, name: b.tune!, instrument: b.instrument, lines: [], sessions: [] };
      tunes.set(slug, tune);
      tune.instrument = b.instrument ?? tune.instrument;
      const seconds = b.end - b.start;
      if (tune.sessions[0]?.id !== s.id) tune.sessions.unshift({ id: s.id, name: s.name, recordedAt: s.recordedAt, seconds: 0 });
      tune.sessions[0].seconds += seconds;
      const section = sectionOf(b);
      let line = tune.lines.find((l) => l.type === b.type && l.section === section);
      if (!line) tune.lines.push((line = { type: b.type as Playing, section, fastest: [], seconds: 0 }));
      line.seconds += seconds;
      for (const p of b.passes) if (sound(b, p, whole.get(slug)!)) best.set(line, Math.max(best.get(line) ?? 0, Math.round(p.bpm!)));
    }
    for (const [line, bpm] of best) line.fastest.push(bpm);
  }
  for (const t of tunes.values()) t.lines.sort((a, b) => PLAYING.indexOf(a.type) - PLAYING.indexOf(b.type) || Number(Boolean(a.section)) - Number(Boolean(b.section)));
  return [...tunes.values()].sort((a, b) => +new Date(b.sessions[0].recordedAt) - +new Date(a.sessions[0].recordedAt) || b.sessions[0].seconds - a.sessions[0].seconds);
}

/** The line that says most about a tune: seen in the most sessions, then played the longest. */
export const mainLine = (t: Tune): Line | undefined =>
  t.lines.filter((l) => l.fastest.length).sort((a, b) => b.fastest.length - a.fastest.length || Number(Boolean(a.section)) - Number(Boolean(b.section)) || b.seconds - a.seconds)[0];

const now = (l: Line) => l.fastest[l.fastest.length - 1];
const SAY: Record<Playing, string> = { head: 'the head', comping: 'comping', exercise: 'the exercise', solo: 'a solo' };

/** The tune to go back to, and why: the one last worked on, and the part of it that's behind. */
export function nextUp(tunes: Tune[]): { tune: Tune; why: string } | null {
  const tune = tunes[0];
  if (!tune) return null;
  const gaps = tune.lines
    .filter((l) => l.section && l.fastest.length)
    .flatMap((part) => {
      const all = tune.lines.find((l) => l.type === part.type && !l.section && l.fastest.length);
      return all && now(part) - now(all) >= 8 ? [{ part, all }] : [];
    })
    .sort((a, b) => now(b.part) - now(b.all) - (now(a.part) - now(a.all)));
  if (gaps.length) {
    const { part, all } = gaps[0];
    return { tune, why: `The ${part.section!.replace(/^the /, '')} is up to ${now(part)} bpm. The whole tune is at ${now(all)}.` };
  }
  const last = tune.lines.filter((l) => l.fastest.length).sort((a, b) => b.seconds - a.seconds)[0];
  const minutes = Math.max(1, Math.round(tune.sessions[0].seconds / 60));
  return { tune, why: last ? `Last time: ${SAY[last.type]}${last.section ? ` on the ${last.section.replace(/^the /, '')}` : ''}, up to ${now(last)} bpm.` : `Last time: ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.` };
}
