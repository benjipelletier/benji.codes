import type { NeonQueryFunction } from '@neondatabase/serverless';

type Sql = NeonQueryFunction<false, false>;

/**
 * Vercel's free plan gives Blob 1 GB kept, 10 GB sent, 10,000 simple and 2,000 advanced
 * operations a month, and going over any of them shuts the store for 30 days. So Takes counts
 * its own use before each call and stops at 90%. Vercel's months aren't ours to know, so this
 * looks at the last 31 days. TAKES_BLOB_LIMITS=off lifts it, for a paid plan.
 */
const LIMITS = { kept: 0.9e9, sent: 9e9, simple: 9000, advanced: 1800 };
/** What visitors may use of it between them, so they can't shut the owner out. */
const VISITORS = 0.5;
const OFF = process.env.TAKES_BLOB_LIMITS === 'off';
/** Past any real use, but still a number Postgres can compare. */
const limit = (of: keyof typeof LIMITS) => (OFF ? 1e15 : LIMITS[of]);
export const ROOM = OFF ? null : LIMITS.kept;

export const BUSY = "This month's free file storage allowance is nearly used up, so this is paused to keep Vercel from locking the recordings. It frees up day by day.";

export const VISITORS_BUSY = "That's all the listening visitors get this month. The timelines still work.";

interface Use { sent?: number; simple?: number; advanced?: number; visitor?: boolean }

const LOCK = (sql: Sql) => sql`SELECT pg_advisory_xact_lock(hashtext('takes_blob_use'))`;
const under = (sql: Sql, { sent = 0, simple = 0, advanced = 0 }: Use) => sql`
  (SELECT coalesce(sum(sent), 0) + ${sent}::float8 <= ${limit('sent')}::float8
      AND coalesce(sum(simple), 0) + ${simple}::float8 <= ${limit('simple')}::float8
      AND coalesce(sum(advanced), 0) + ${advanced}::float8 <= ${limit('advanced')}::float8
    FROM takes_blob_use WHERE at > now() - interval '31 days')`;

/** Counts a call to the store before it's made. False means don't make it. */
export async function book(sql: Sql, use: Use): Promise<boolean> {
  const { sent = 0, simple = 0, advanced = 0, visitor = false } = use;
  const [, booked] = await sql.transaction([
    LOCK(sql),
    sql`INSERT INTO takes_blob_use (sent, simple, advanced, visitor)
      SELECT ${sent}::float8, ${simple}::int, ${advanced}::int, ${visitor} WHERE ${under(sql, use)}
        AND (NOT ${visitor}::boolean OR (SELECT coalesce(sum(sent), 0) + ${sent}::float8 <= ${limit('sent') * VISITORS}::float8
            AND coalesce(sum(simple), 0) + ${simple}::float8 <= ${limit('simple') * VISITORS}::float8
          FROM takes_blob_use WHERE visitor AND at > now() - interval '31 days'))
      RETURNING id`,
  ]);
  return booked.length > 0;
}

/** Keeps room for a file about to be sent. An original needs room for its mp3 as well. */
export async function reserve(sql: Sql, id: string, kind: 'original' | 'audio', path: string, size: number): Promise<string | null> {
  // Vercel counts each 8 MB part of a big file, with one to start and one to finish. One more for the signature.
  const use = { advanced: 1 + (size > 20e6 ? Math.ceil(size / 8e6) + 2 : 1) };
  const needs = kind === 'original' ? size * 1.5 : size;
  const [, kept] = await sql.transaction([
    LOCK(sql),
    sql`WITH ok AS (
        INSERT INTO takes_blob_use (sent, simple, advanced)
        SELECT 0, 0, ${use.advanced}::int
        WHERE ${under(sql, use)}
          AND (SELECT coalesce(sum(size), 0) FROM takes_files WHERE NOT (session_id = ${id}::uuid AND kind = ${kind})) + ${needs}::float8 <= ${limit('kept')}::float8
        RETURNING id)
      INSERT INTO takes_files (session_id, kind, path, size)
      SELECT ${id}::uuid, ${kind}, ${path}, ${size}::float8 WHERE EXISTS (SELECT 1 FROM ok)
      ON CONFLICT (session_id, kind) DO UPDATE SET path = excluded.path, size = greatest(takes_files.size, excluded.size)
      RETURNING size`,
  ]);
  if (kept.length) return null;
  const left = LIMITS.kept - (await used(sql));
  return needs > left ? `There isn't room for this: it needs ${Math.ceil(needs / 1e6)} MB and ${Math.max(0, Math.floor(left / 1e6))} MB is left. Delete a session to make room.` : BUSY;
}

export async function used(sql: Sql): Promise<number> {
  const [{ total }] = await sql`SELECT coalesce(sum(size), 0)::float8 AS total FROM takes_files`;
  return total;
}
