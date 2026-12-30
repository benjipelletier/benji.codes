import { get } from '@vercel/blob';
import { anyone, refuse } from '@takes/lib/session';
import { book, BUSY, VISITORS_BUSY } from '../../../blob';
import { db, isId } from '../../../db';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** The most sent at once to a player, about 8 minutes. They ask for the rest of the file and then drop it. */
const PART = 4e6;

/** The recording, for anyone to play; ?original=1 for the file as it was recorded, for the owner. */
export const GET = anyone<{ params: Promise<{ id: string }> }>(async (request, { params }, isOwner) => {
  const { id } = await params;
  const sql = await db();
  const [row] = isId(id) ? await sql`SELECT original, audio FROM takes_sessions WHERE id = ${id}` : [];
  const original = new URL(request.url).searchParams.has('original');
  if (original && !isOwner) return refuse(401, 'Not signed in as the owner');
  const path = original ? row?.original : row?.audio;
  const kind = original ? 'original' : 'audio';
  if (!path) return refuse(404, 'No such recording');
  // Players ask for the part they need, and Safari won't play without it.
  const asked = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
  const from = Number(asked?.[1] ?? 0);
  const to = Math.min(asked?.[2] ? Number(asked[2]) : Infinity, from + PART - 1);
  const range = asked && `bytes=${from}-${to}`;
  const [{ size }] = await sql`SELECT coalesce(max(size), 0)::float8 AS size FROM takes_files WHERE session_id = ${id} AND kind = ${kind}`;
  if (!(await book(sql, { visitor: !isOwner, simple: 1, sent: asked ? Math.max(0, Math.min(to + 1, size) - from) : size }))) return refuse(429, isOwner ? BUSY : VISITORS_BUSY);
  const file = await get(path, { access: 'private', headers: range ? { range } : {}, abortSignal: request.signal });
  if (file?.statusCode !== 200) return refuse(404, 'The file is missing');
  const headers = new Headers({ 'cache-control': 'private, no-store', 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff' });
  for (const h of ['content-type', 'content-length', 'content-range']) {
    const v = file.headers.get(h);
    if (v) headers.set(h, v);
  }
  if (original) headers.set('content-disposition', `attachment; filename="${path.split('/').pop()}"`);
  return new Response(file.stream, { status: headers.has('content-range') ? 206 : 200, headers });
});
