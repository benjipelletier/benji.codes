import Link from 'next/link';
import type { Block } from '@takes/lib/types';

const PATHS = {
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  upload: <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />,
  play: <path d="M8.5 5.5v13l10-6.5z" fill="currentColor" />,
  pause: <path d="M8.5 6v12M15.5 6v12" strokeWidth="3.5" />,
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  down: <path d="M6 9l6 6 6-6" />,
  flag: <path d="M6 21V4h12l-3 4.5 3 4.5H6" />,
  close: <path d="M7 7l10 10M17 7L7 17" />,
  download: <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />,
};

export const Icon = ({ name, size = 20 }: { name: keyof typeof PATHS; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {PATHS[name]}
  </svg>
);

export const KIND: Record<Block['type'], string> = { head: 'Head', solo: 'Solo', comping: 'Comping', exercise: 'Exercise', talking: 'Talking', other: 'Other' };

export const nameOf = (b: Block) => b.tune ?? (b.maybe.length ? `Maybe ${b.maybe.join(' or ')}` : b.type === 'talking' ? 'Talking' : b.type === 'exercise' ? 'Exercise' : b.type === 'other' ? b.tags[0] ?? 'Something else' : 'Unknown tune');

export function tempo(b: Block): string {
  const speeds = b.passes.filter((p) => p.bpm).map((p) => Math.round(p.bpm!));
  if (!speeds.length) return b.bpm ? `about ${b.bpm} bpm` : '';
  const low = Math.min(...speeds);
  const high = Math.max(...speeds);
  return high - low < 3 ? `${low} bpm` : `${low} to ${high} bpm`;
}

/** The parts of a block to draw: each time through, or the whole of it. */
export const pieces = (b: Block) => (b.passes.length ? b.passes : [{ start: b.start, end: b.end, complete: true, bpm: null }]);

const INSTRUMENTS: [RegExp, string][] = [
  [/piano|key|organ|rhodes/i, '🎹'], [/voi|sing|vocal|hum|whistl/i, '🎤'], [/sax|clarinet/i, '🎷'], [/trumpet|horn|trombone/i, '🎺'],
  [/guitar|bass|ukulele/i, '🎸'], [/drum|percussion/i, '🥁'], [/violin|cello|fiddle|viola/i, '🎻'],
];
export const emoji = (instrument: string | null) => INSTRUMENTS.find(([is]) => is.test(instrument ?? ''))?.[1] ?? '🎵';

export const minutes = (seconds: number) => `${Math.max(1, Math.round(seconds / 60))} min`;

/** "Today", "3 days ago", or the date once it's over a month. */
export function ago(at: string): string {
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(new Date()) - midnight(new Date(at))) / 86_400_000);
  if (days > 31) return day(at).replace(/^\w+, /, '');
  if (days >= 14) return `${Math.floor(days / 7)} weeks ago`;
  return days < 1 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
}

export const Back = () => <Link href="/takes" className="tk-back"><Icon name="back" size={18} />Takes</Link>;

export function day(at: string): string {
  const d = new Date(at);
  const year = d.getFullYear() === new Date().getFullYear() ? undefined : ('numeric' as const);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year });
}
