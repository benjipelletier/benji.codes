import OpenAI from 'openai';
import { get } from '@vercel/blob';
import { ownerOnly, refuse } from '@takes/lib/session';
import { cut } from '@takes/lib/mp3';
import { written } from '@takes/lib/notes';
import { ANSWER, PROMPT } from '@takes/lib/prompt';
import { clips, clock } from '@takes/lib/timeline';
import type { Bookmark, Heard, Stretch } from '@takes/lib/types';
import { LATEST } from '@takes/lib/versions';
import { book, BUSY } from '../../../blob';
import { db, isId } from '../../../db';
import { GIVEN_UP } from '../../../read';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Minutes of sound the model may be sent in any 24 hours, whoever asks: about $1.40 for each 60. */
const DAILY = Number(process.env.TAKES_DAILY_MINUTES || 120) * 60;
/** And in any 31 days: about $5. */
const MONTHLY = Number(process.env.TAKES_MONTHLY_MINUTES || 210) * 60;

const seconds = (clock: string) => clock.trim().split(':').reduce((t, part) => t * 60 + Number(part), 0);

/** The model's answer, with times from the start of the session. */
function placed(text: string, start: number, end: number): { heard: Heard[]; bookmarks: Bookmark[] } {
  const { blocks, bookmarks } = JSON.parse(text) as { blocks: any[]; bookmarks: any[] };
  const heard = blocks
    .map((b) => ({
      ...b,
      start: start + seconds(b.start),
      end: Math.min(start + seconds(b.end), end),
      passes: b.passes.map((p: any) => ({ start: start + seconds(p.start), complete: p.complete })).filter((p: any) => p.start >= 0),
    }))
    .filter((b) => b.end > b.start);
  return { heard, bookmarks: bookmarks.map((b) => ({ at: start + seconds(b.at), note: String(b.note).trim() })).filter((b) => b.at < end) };
}

/**
 * Has the model listen to one clip. This is the only thing in Takes that costs money, so
 * the time is booked before the call, against a limit nothing in the request can change.
 */
export const POST = ownerOnly<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const { id } = await params;
  const { clip } = (await request.json().catch(() => null)) ?? {};
  if (!process.env.TAKES_OPENAI_API_KEY) return refuse(503, 'The recording is saved. To work it out, the site needs TAKES_OPENAI_API_KEY set in Vercel.');
  const sql = await db();
  const [row] = isId(id) ? await sql`SELECT * FROM takes_sessions WHERE id = ${id}` : [];
  if (!row?.audio || !row.stretches) return refuse(404, 'Nothing to listen to yet');
  const stretches = row.stretches as Stretch[];
  const part = Number.isInteger(clip) ? clips(stretches, row.length)[clip] : undefined;
  if (!part) return refuse(400, 'No such clip');
  const already = async () => {
    const [same] = await sql`SELECT heard IS NOT NULL AS done FROM takes_listens WHERE session_id = ${id} AND clip = ${clip} AND version = ${LATEST.number}
      AND (heard IS NOT NULL OR (finished_at IS NULL AND started_at > now() - ${GIVEN_UP / 1000}::float8 * interval '1 second')) LIMIT 1`;
    return same && Response.json({ done: same.done }); // already heard, or being heard now
  };
  const early = await already(); // before fetching the file, as a waiting page asks again and again
  if (early) return early;
  const [{ size }] = await sql`SELECT coalesce(max(size), 0)::float8 AS size FROM takes_files WHERE session_id = ${id} AND kind = 'audio'`;
  if (!(await book(sql, { simple: 1, sent: size }))) return refuse(429, BUSY);
  const file = await get(row.audio, { access: 'private' });
  if (file?.statusCode !== 200) return refuse(404, 'The file is missing');
  const sound = cut(new Uint8Array(await new Response(file.stream).arrayBuffer()), ...part);
  if (!sound.seconds) return refuse(422, "Couldn't read the sound");

  // One statement after a lock, so two requests at once can't both take the last of the limit.
  const [, booked] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(hashtext('takes_listens'))`,
    sql`INSERT INTO takes_listens (session_id, clip, version, seconds)
      SELECT ${id}::uuid, ${clip}::int, ${LATEST.number}::int, ${sound.seconds}::float8
      WHERE (SELECT coalesce(sum(seconds), 0) FROM takes_listens WHERE started_at > now() - interval '24 hours') + ${sound.seconds}::float8 <= ${DAILY}::float8
        AND (SELECT coalesce(sum(seconds), 0) FROM takes_listens WHERE started_at > now() - interval '31 days') + ${sound.seconds}::float8 <= ${MONTHLY}::float8
        AND NOT EXISTS (SELECT 1 FROM takes_listens WHERE session_id = ${id}::uuid AND clip = ${clip}::int AND version = ${LATEST.number}::int
          AND (heard IS NOT NULL OR (finished_at IS NULL AND started_at > now() - ${GIVEN_UP / 1000}::float8 * interval '1 second')))
      RETURNING id`,
  ]);
  if (!booked.length) {
    const late = await already();
    if (late) return late;
    const [{ month }] = await sql`SELECT coalesce(sum(seconds), 0)::float8 AS month FROM takes_listens WHERE started_at > now() - interval '31 days'`;
    if (month + sound.seconds > MONTHLY) return refuse(429, `That would go over the limit of ${MONTHLY / 60} minutes a month. The recording is saved, and can be worked out later.`);
    return refuse(429, `That would go over the limit of ${DAILY / 60} minutes a day. The recording is saved; try again tomorrow.`);
  }
  const listen = booked[0].id;

  const before = await sql`SELECT DISTINCT b->>'tune' AS tune FROM takes_listens, jsonb_array_elements(heard) b
    WHERE session_id = ${id} AND clip < ${clip} AND version = ${LATEST.number} AND b->>'tune' IS NOT NULL`;
  const known = (row.bookmarks as number[]).filter((t) => t >= part[0] && t < part[1]);
  const prompt = [
    PROMPT,
    before.length && `Tunes played earlier in this session: ${before.map((b) => b.tune).join(', ')}.`,
    known.length && `Bookmarks already noticed, some made by tapping without a word: about ${known.map((t) => clock(t - part[0])).join(', ')}. There may be others.`,
    `The notes:\n\n${written(stretches, ...part) || '(none found)'}`,
  ].filter(Boolean).join('\n\n');

  try {
    const openai = new OpenAI({ apiKey: process.env.TAKES_OPENAI_API_KEY, maxRetries: 0, timeout: 285_000 });
    const answer = await openai.responses.create({
      model: LATEST.model,
      store: false,
      max_output_tokens: 32_000,
      text: { format: { type: 'json_schema', name: 'heard', strict: true, schema: ANSWER } },
      input: [
        {
          role: 'user',
          content: [
            { type: 'input_text', text: prompt },
            // Newer than this SDK's types, which have an older shape for audio.
            { type: 'input_audio', audio_url: `data:audio/mpeg;base64,${Buffer.from(sound.mp3).toString('base64')}`, format: { type: 'audio/mpeg' } } as any,
          ],
        },
      ],
    });
    const { heard, bookmarks } = placed(answer.output_text, ...part);
    await sql`UPDATE takes_listens SET finished_at = now(), heard = ${JSON.stringify(heard)}::jsonb, bookmarks = ${JSON.stringify(bookmarks)}::jsonb WHERE id = ${listen}`;
    return Response.json({ done: true });
  } catch (e) {
    const refused = e instanceof OpenAI.APIError && e.status ? e : null;
    const error = refused ? `OpenAI refused: ${(refused.error as { message?: string })?.message ?? refused.message}` : `The model gave no usable answer (${e instanceof Error ? e.message : e})`;
    console.error('[takes]', error);
    await sql`UPDATE takes_listens SET finished_at = now(), error = ${error.slice(0, 500)}, seconds = CASE WHEN ${Boolean(refused)} THEN 0 ELSE seconds END WHERE id = ${listen}`;
    return refuse(502, error);
  }
});
