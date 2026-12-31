import { anyone, ownerOnly, refuse } from '@takes/lib/session';
import { ROOM, used } from '../blob';
import { db, isId } from '../db';
import { forVisitors, summary } from '../read';
import { LATEST, modelName } from '@takes/lib/versions';

export const dynamic = 'force-dynamic';

export const GET = anyone(async (_, __, isOwner) => {
  const sql = await db();
  const rows = await sql`
    SELECT s.*, (SELECT jsonb_agg(l ORDER BY l.id) FROM takes_listens l WHERE l.session_id = s.id) AS listens
    FROM takes_sessions s ORDER BY recorded_at DESC`;
  if (!isOwner) return Response.json({ sessions: rows.map((r) => summary(r)).filter((s) => s.saved).map(forVisitors), used: 0, room: null });
  return Response.json({ sessions: rows.map((r) => summary(r)), used: await used(sql), room: ROOM });
});

/** Makes room for a recording. The device picks the id, so sending it twice makes one. */
export const POST = ownerOnly(async (request) => {
  const body = await request.json().catch(() => null);
  const at = new Date(body?.recordedAt);
  if (!isId(body?.id) || typeof body.name !== 'string' || !body.name.trim() || Number.isNaN(+at)) return refuse(400, 'Bad recording');
  const bookmarks = body.bookmarks ?? [];
  if (!Array.isArray(bookmarks) || bookmarks.length > 1000 || !bookmarks.every((t) => typeof t === 'number' && t >= 0 && t < 86_400)) return refuse(400, 'Bad bookmarks');
  // Said here because the upload that follows can't pass a reason on.
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) return refuse(503, 'The site has nowhere to keep recordings yet: connect a private Blob store to it in Vercel.');
  const sql = await db();
  await sql`INSERT INTO takes_sessions (id, name, recorded_at, bookmarks) VALUES (${body.id}, ${body.name.trim().slice(0, 200)}, ${at.toISOString()}, ${JSON.stringify(bookmarks)}::jsonb)
    ON CONFLICT (id) DO NOTHING`;
  return Response.json({ id: body.id, model: modelName(LATEST.model) });
});
