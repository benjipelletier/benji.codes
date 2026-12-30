import { issueSignedToken } from '@vercel/blob';
import { handleUploadPresigned } from '@vercel/blob/client';
import { ownerOnly, refuse } from '@takes/lib/session';
import { db, isId } from '../db';

/** Lets the owner's device send one file straight to the private store, past the 4.5 MB a route may take. */
export const POST = ownerOnly(async (request) => {
  const body = await request.json().catch(() => null);
  if (body?.type !== 'blob.generate-presigned-url') return refuse(400, 'Bad request');
  const [, id, kind] = /^takes\/([^/]+)\/(original|audio)\.[a-z0-9]{1,5}$/.exec(body.payload?.pathname ?? '') ?? [];
  if (!isId(id)) return refuse(400, 'Bad file');
  const sql = await db();
  // Only a file that room was kept for, and no bigger.
  const [file] = await sql`SELECT size FROM takes_files WHERE session_id = ${id} AND kind = ${kind} AND path = ${body.payload.pathname}`;
  if (!file) return refuse(409, 'No room was kept for this file');
  const answer = await handleUploadPresigned({
    request,
    body,
    // Only checks messages from the store that a file has arrived, which are refused above.
    webhookPublicKey: process.env.BLOB_WEBHOOK_PUBLIC_KEY || 'unused',
    getSignedToken: async (pathname) => {
      const limits = {
        allowedContentTypes: ['audio/*', 'video/*'],
        maximumSizeInBytes: file.size,
        validUntil: Date.now() + 60 * 60_000,
      };
      return {
        token: await issueSignedToken({ pathname, operations: ['put'], ...limits }),
        // Sending it again after a dropped connection replaces it.
        urlOptions: { ...limits, access: 'private', allowOverwrite: true },
      };
    },
  });
  return Response.json(answer);
});
