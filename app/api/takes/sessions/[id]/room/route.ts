import { ownerOnly, refuse } from '@takes/lib/session';
import { reserve } from '../../../blob';
import { db, isId } from '../../../db';

/** Asked before a file is sent, because the upload itself can't pass on why it was refused. */
export const POST = ownerOnly<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const { id } = await params;
  const { path, size } = (await request.json().catch(() => null)) ?? {};
  const kind = /^takes\/[^/]+\/(original|audio)\.[a-z0-9]{1,5}$/.exec(path)?.[1] as 'original' | 'audio' | undefined;
  if (!isId(id) || !kind || !path.startsWith(`takes/${id}/`) || !Number.isInteger(size) || size <= 0) return refuse(400, 'Bad file');
  const sql = await db();
  if (!(await sql`SELECT 1 FROM takes_sessions WHERE id = ${id}`).length) return refuse(404, 'No such recording');
  const full = await reserve(sql, id, kind, path, size);
  return full ? refuse(507, full) : Response.json({ ok: true });
});
