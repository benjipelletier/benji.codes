// Sentences said aloud in a natural voice (the owner: "add audio support for
// sentence cards, natural voice saying them"). Google Cloud Text-to-Speech's
// Mandarin voices (Chirp 3 HD by default), asked once per sentence and voice,
// the MP3 kept in `chongfuxi_audio`, so each costs once. With no key set the
// route says so and the phone's own zh-CN voice speaks instead.

import { createHash } from "node:crypto";
import type { Sql } from "./db";

const ENDPOINT = "https://texttospeech.googleapis.com/v1/text:synthesize";
/** A Mandarin Chirp 3 HD voice; any Cloud TTS voice name works. */
export const DEFAULT_VOICE = "cmn-CN-Chirp3-HD-Aoede";
/** Longer than any sentence card; a guard against being asked for a page. */
export const SPEAK_MAX = 400;
const TIMEOUT_MS = 20_000;

export class VoiceError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const key = () => (process.env.CHONGFUXI_TTS_KEY ?? process.env.GOOGLE_TTS_API_KEY ?? "").trim();
export const voiceName = () => (process.env.CHONGFUXI_TTS_VOICE ?? "").trim() || DEFAULT_VOICE;
export const hasVoice = () => key().length > 0;

let table = false;
async function ensureAudio(sql: Sql) {
  if (table) return;
  await sql`
    create table if not exists chongfuxi_audio (
      owner_email text not null,
      key text not null,
      voice text not null,
      text text not null,
      mp3 text not null,
      at timestamptz not null default now(),
      primary key (owner_email, key)
    )
  `;
  table = true;
}

/** The language code a voice name starts with: cmn-CN-Chirp3-HD-Aoede → cmn-CN. */
const languageOf = (voice: string) => voice.split("-").slice(0, 2).join("-");

/** Ask Google for one text in one voice; the MP3's bytes. */
async function synthesize(text: string, voice: string): Promise<Buffer> {
  const rate = Number(process.env.CHONGFUXI_TTS_RATE);
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key() },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: languageOf(voice), name: voice },
      audioConfig: { audioEncoding: "MP3", ...(rate >= 0.5 && rate <= 2 ? { speakingRate: rate } : {}) },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch((e: unknown) => {
    throw new VoiceError(`The voice service couldn't be reached (${(e as Error).name}).`, 502);
  });
  const json = (await res.json().catch(() => null)) as { audioContent?: string; error?: { message?: string } } | null;
  if (!res.ok || !json?.audioContent) {
    throw new VoiceError(`The voice service said ${res.status}: ${json?.error?.message?.slice(0, 200) ?? "no audio"}`, 502);
  }
  return Buffer.from(json.audioContent, "base64");
}

/** A text said in the configured voice: from the cache, else asked for and kept. */
export async function speak(sql: Sql, owner: string, text: string): Promise<Buffer> {
  const said = text.trim().slice(0, SPEAK_MAX);
  if (!said) throw new VoiceError("Nothing to say.", 400);
  if (!hasVoice()) throw new VoiceError("No voice is set up (CHONGFUXI_TTS_KEY).", 503);
  await ensureAudio(sql);
  const voice = voiceName();
  const k = createHash("sha256").update(`${voice}\n${said}`).digest("hex");
  const [kept] = (await sql`select mp3 from chongfuxi_audio where owner_email = ${owner} and key = ${k}`) as unknown as Array<{ mp3: string }>;
  if (kept) return Buffer.from(kept.mp3, "base64");
  const mp3 = await synthesize(said, voice);
  await sql`
    insert into chongfuxi_audio (owner_email, key, voice, text, mp3)
    values (${owner}, ${k}, ${voice}, ${said}, ${mp3.toString("base64")})
    on conflict (owner_email, key) do nothing
  `;
  return mp3;
}

/** A sentence of the owner's, said: by its id, so only the corpus's own text is ever sent. */
export async function speakSentence(sql: Sql, owner: string, id: number): Promise<Buffer> {
  const [row] = (await sql`select zh from chongfuxi_sentence where owner_email = ${owner} and id = ${id}`) as unknown as Array<{ zh: string }>;
  if (!row) throw new VoiceError("No such sentence.", 404);
  return speak(sql, owner, row.zh);
}
