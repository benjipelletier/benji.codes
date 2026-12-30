import { get } from '@vercel/blob';
import { ownerOnly, refuse } from '@takes/lib/session';
import { db, isId } from '../../../db';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** The recording, for playing back; ?original=1 for the file as it was recorded. */
export const GET = ownerOnly<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const { id } = await params;
  const sql = await db();
  const [row] = isId(id) ? await sql`SELECT original, audio FROM takes_sessions WHERE id = ${id}` : [];
  const original = new URL(request.url).searchParams.has('original');
  const path = original ? row?.original : row?.audio;
  if (!path) return refuse(404, 'No such recording');
  // Players ask for the part they need, and Safari won't play without it.
  const range = request.headers.get('range');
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
