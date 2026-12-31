/** Start and end in seconds, and the MIDI number. */
export type Note = [start: number, end: number, pitch: number];

/** Some playing between two silences. */
export interface Stretch {
  start: number;
  end: number;
  beats: number[];
  notes: Note[];
}

export const TYPES = ['head', 'solo', 'comping', 'exercise', 'talking', 'other'] as const;

/** What the model says about one block; times in seconds from the start of the session. */
export interface Heard {
  start: number;
  end: number;
  type: (typeof TYPES)[number];
  tune: string | null;
  maybe: string[];
  /** false if the type or the tune is a guess */
  sure: boolean;
  instrument: string | null;
  key: string | null;
  bpm: number | null;
  beats_in_bar: number | null;
  form: string | null;
  bars: number | null;
  chords: string | null;
  passes: { start: number; complete: boolean }[];
  tags: string[];
  /** Since version 2: the part of the form played, if not all of it. */
  section?: string | null;
  /** Since version 2: what each hand is practising. */
  doing?: string | null;
}

/** Something the player said to find later. */
export interface Bookmark {
  at: number;
  note: string;
}

/** One time through the form. */
export interface Pass {
  start: number;
  end: number;
  complete: boolean;
  /** Measured, not the model's. */
  bpm: number | null;
}

export interface Block extends Omit<Heard, 'passes'> {
  passes: Pass[];
  /** Whatever doesn't add up, for the player to look at. */
  check: string[];
}
