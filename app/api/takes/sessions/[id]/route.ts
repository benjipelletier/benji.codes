import { del, head } from '@vercel/blob';
import { anyone, ownerOnly, refuse } from '@takes/lib/session';
import type { Note, Stretch } from '@takes/lib/types';
import { LATEST } from '@takes/lib/versions';
import { book, BUSY } from '../../blob';
import { db, isId } from '../../db';
import { forVisitors, summary } from '../../read';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

async function row(id: string) {
  const sql = await db();
  const [found] = await sql`
    SELECT s.*, (SELECT jsonb_agg(l ORDER BY l.id) FROM takes_listens l WHERE l.session_id = s.id) AS listens
    FROM takes_sessions s WHERE id = ${id}`;
  return found;
}

export const GET = anyone<Context>(async (request, { params }, isOwner) => {
  const { id } = await params;
  const found = isId(id) && (await row(id));
  if (!found || !(isOwner || found.original)) return refuse(404, 'No such recording');
  // For drawing the record.
  const asked = new URL(request.url).searchParams;
  if (asked.has('notes')) return Response.json({ stretches: found.stretches ?? [] });
  const session = summary(found, Number(asked.get('version')) || undefined);
  return Response.json({ session: isOwner ? session : forVisitors(session) });
});

const time = (t: unknown): t is number => typeof t === 'number' && Number.isFinite(t) && t >= 0 && t < 86_400;
const note = (n: unknown): n is Note => Array.isArray(n) && n.length === 3 && n.every(time);
const stretch = (s: any): s is Stretch => time(s?.start) && time(s.end) && Array.isArray(s.beats) && s.beats.every(time) && Array.isArray(s.notes) && s.notes.every(note);

/** Notes that a file has arrived, the notes found in it, or a new name. */
export const PATCH = ownerOnly<Context>(async (request, { params }) => {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body || !isId(id) || !(await row(id))) return refuse(404, 'No such recording');
  const sql = await db();
  for (const kind of ['original', 'audio'] as const) {
    const path = body[kind];
    if (path === undefined) continue;
    if (typeof path !== 'string' || !path.startsWith(`takes/${id}/${kind}.`)) return refuse(400, 'Bad file');
    if (!(await book(sql, { simple: 1 }))) return refuse(429, BUSY);
    try {
      await head(path); // don't take the device's word that it's there
    } catch {
      return refuse(409, "The file hasn't arrived");
    }
    if (kind === 'original') await sql`UPDATE takes_sessions SET original = ${path} WHERE id = ${id}`;
    else await sql`UPDATE takes_sessions SET audio = ${path} WHERE id = ${id}`;
  }
  if (body.stretches !== undefined) {
    if (!time(body.length) || !Array.isArray(body.stretches) || !body.stretches.every(stretch)) return refuse(400, 'Bad notes');
    await sql`UPDATE takes_sessions SET length = ${body.length}, stretches = ${JSON.stringify(body.stretches)}::jsonb, reading = ${LATEST.reading} WHERE id = ${id}`;
  }
  if (typeof body.name === 'string' && body.name.trim()) await sql`UPDATE takes_sessions SET name = ${body.name.trim().slice(0, 200)} WHERE id = ${id}`;
  return Response.json({ session: summary((await row(id))!) });
});

/** Removes a session and its files for good. */
export const DELETE = ownerOnly<Context>(async (_, { params }) => {
  const { id } = await params;
  if (!isId(id)) return refuse(404, 'No such recording');
  const sql = await db();
  const files = await sql`SELECT path FROM takes_files WHERE session_id = ${id}`;
  if (files.length) {
    if (!(await book(sql, { advanced: files.length }))) return refuse(429, BUSY);
    await del(files.map((f) => f.path));
  }
  await sql.transaction([
    sql`DELETE FROM takes_files WHERE session_id = ${id}`,
    sql`UPDATE takes_listens SET heard = NULL, bookmarks = NULL WHERE session_id = ${id}`,
    sql`DELETE FROM takes_sessions WHERE id = ${id}`,
  ]);
  return Response.json({ ok: true });
});
