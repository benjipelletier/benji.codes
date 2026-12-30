// What the model is asked. The same as takes/listen.py; change both.
import { TYPES } from './types';

export const PROMPT = `This is part of a musician's practice session, recorded on a phone, possibly with a backing track. You get the recording, and notes that software took from it. Divide it into blocks, in order, so they can find their way back to things.

Use the recording for what kind of playing it is, the instrument, and talking or singing. Use the notes for the harmony: work out the chords bar by bar, find where they repeat, and identify the tune, key and form from that. Then check the two against each other.

How to read the notes: each row is about one bar of 4 beats. It has the row number, the time, the lowest note on each beat, the pitch classes that ring longest, and the highest notes on each beat. There are mistakes in them, octaves can be wrong, rows may start on a beat other than the first, and the tempo may be half or double. A backing track is mixed in with the playing.

Block types:
- head: playing the tune's melody, embellished or not
- solo: improvising over the tune's changes
- comping: playing the chords, with no melody
- exercise: scales, patterns, technique
- talking: speech, or noise that isn't playing
- other: anything else, such as singing; say what it is in the tags

Rules:
- Start a new block when the tune or the type changes, or when they stop and start again. Playing the same thing several times in a row is ONE block.
- passes has one entry for each time through the form in that block, with the time it starts. complete is false for one that is cut short or is a false start. Many tunes have two halves that begin alike: once through means the whole form. Leave it empty for talking.
- tune is the title if you recognise it from the melody or the changes. If you don't, use null and put any guesses in maybe. A wrong title is worse than null.
- If one part of the session tells you the tune, use that title wherever it is played.
- form is such as "AABA", bars is the length of the whole form, and chords is what was played once through it, one bar between each |, with a line break every 4 bars.
- bpm is the tempo you'd count it in at.
- tags are up to four short labels useful to someone looking back at their practice, such as "working on the bridge", "speeding up", "stopped after a slip". No praise and no criticism.
- Skip silence. Times are from the start of this clip, as minutes:seconds.`;

const maybe = (type: string) => ({ type: [type, 'null'] });
const clock = { type: 'string', description: 'minutes:seconds, such as 3:07' };
const object = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const list = (items: unknown) => ({ type: 'array', items });

export const ANSWER = object({
  blocks: list(
    object({
      start: clock,
      end: clock,
      type: { type: 'string', enum: TYPES },
      tune: maybe('string'),
      maybe: list({ type: 'string' }),
      sure: { type: 'boolean', description: 'false if the type or the tune is a guess' },
      instrument: maybe('string'),
      key: maybe('string'),
      bpm: maybe('integer'),
      beats_in_bar: maybe('integer'),
      form: maybe('string'),
      bars: maybe('integer'),
      chords: maybe('string'),
      passes: list(object({ start: clock, complete: { type: 'boolean' } })),
      tags: list({ type: 'string' }),
    }),
  ),
});
