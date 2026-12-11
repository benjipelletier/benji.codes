"use client";

// Saying Chinese aloud. A sentence card's sentence comes from the server in a
// natural voice (`/api/chongfuxi/audio`, app/api/chongfuxi/tts.ts), fetched
// once per sentence and kept as a blob for the page's life; with no voice
// set up, offline, or for any text without an id, the phone's zh-CN voice
// speaks instead.

/** The phone's zh-CN voice, if it has one; silent otherwise. Resolves when it has finished. */
/** Ends the phone voice's current saying, for `hush`: not every phone says when it was cancelled. */
let endSaying: (() => void) | null = null;

export function say(text: string): Promise<void> {
  endSaying?.();
  return new Promise<void>((resolve) => {
    const done = () => {
      if (endSaying === done) endSaying = null;
      resolve();
    };
    endSaying = done;
    try {
      const synth = window.speechSynthesis;
      if (!synth) return done();
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "zh-CN";
      const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith("zh"));
      if (voice) u.voice = voice;
      u.rate = 0.9;
      u.onend = () => done();
      u.onerror = () => done();
      synth.speak(u);
      // Some phones never say it has ended; let the button go after a generous while.
      setTimeout(done, 1500 + text.length * 400);
    } catch {
      // No voice: it goes on silently.
      done();
    }
  });
}

/** Blob URLs of sentences already fetched (null: the server has no voice for it), the newest last. */
const fetched = new Map<number, Promise<string | null>>();
const KEEP = 40;
/** Once the server says it has no voice, ask no more this page. */
let noVoice = false;
let playing: HTMLAudioElement | null = null;

/** Fetch a sentence's audio ahead of time (or now); null when the phone's voice must do. */
export function loadSentence(id: number): Promise<string | null> {
  const had = fetched.get(id);
  if (had) return had;
  if (noVoice) return Promise.resolve(null);
  const p = fetch(`/api/chongfuxi/audio?sentence=${id}`, { signal: AbortSignal.timeout(15_000) })
    .then(async (r) => {
      if (r.status === 503) noVoice = true;
      if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("audio/")) return null;
      return URL.createObjectURL(await r.blob());
    })
    .catch(() => null);
  fetched.set(id, p);
  // A failed fetch may succeed later (back online); keep only what worked.
  void p.then((url) => {
    if (url === null) fetched.delete(id);
  });
  while (fetched.size > KEEP) {
    const [oldest, url] = fetched.entries().next().value!;
    fetched.delete(oldest);
    void url.then((u) => u && URL.revokeObjectURL(u));
  }
  return p;
}

/** Stop whatever is being said. */
export function hush() {
  playing?.pause();
  playing = null;
  endSaying?.();
  try {
    window.speechSynthesis?.cancel();
  } catch {
    // Nothing to stop.
  }
}

/**
 * Say a sentence: its natural recording when there is one, else the phone's
 * voice. Resolves when it has finished (or stopped), so a button can show it
 * is playing.
 */
export async function saySentence(id: number, text: string): Promise<void> {
  hush();
  const url = await loadSentence(id);
  if (!url) return say(text);
  const audio = new Audio(url);
  playing = audio;
  await new Promise<void>((done) => {
    audio.onended = () => done();
    audio.onpause = () => done();
    audio.onerror = () => void say(text).then(done);
    audio.play().catch(() => void say(text).then(done));
  });
  if (playing === audio) playing = null;
}
