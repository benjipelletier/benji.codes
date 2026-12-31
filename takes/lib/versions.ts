// Every way Takes has worked recordings out, oldest first. Anything that can change an answer
// (the model, prompt.ts, notes.ts, sound.ts, timeline.ts) means a new entry here. Each
// recording keeps what every version made of it, and offers to be done again with the newest.
export interface Version {
  number: number;
  /** As OpenAI names it. */
  model: string;
  /** Goes up only when the notes or beats would come out differently, so they're found again too. */
  reading: number;
  what: string;
}

export const VERSIONS: Version[] = [
  { number: 1, model: 'gpt-6.3-astra', reading: 1, what: 'Tunes, times through, and head, solo, comping or exercise.' },
  { number: 2, model: 'gpt-6.3-astra', reading: 1, what: 'Hears "Takes, bookmark" and what you say after it, parts of a tune such as just the bridge, and what each hand does in an exercise.' },
];

export const LATEST = VERSIONS[VERSIONS.length - 1];

/** gpt-6.3-astra → "GPT-6.3 Astra" */
export const modelName = (model: string) => model.replace(/^gpt-/, 'GPT-').replace(/-([a-z])/g, (_, c: string) => ` ${c.toUpperCase()}`);

/** What the model costs for this much sound, near enough: "$0.27". */
export const price = (seconds: number) => `$${Math.max(0.01, (seconds / 3600) * 1.4).toFixed(2)}`;
