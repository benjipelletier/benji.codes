import { neon, neonConfig, type NeonQueryFunction } from '@neondatabase/serverless';

let _sql: NeonQueryFunction<false, false> | null = null;

/** Takes' own store when TAKES_DATABASE_URL is set; until then it lives in the jazz database. */
function getDb() {
  if (!_sql) {
    // Local development against a plain Postgres, through a Neon HTTP proxy.
    if (process.env.TAKES_NEON_FETCH_ENDPOINT) neonConfig.fetchEndpoint = process.env.TAKES_NEON_FETCH_ENDPOINT;
    _sql = neon((process.env.TAKES_DATABASE_URL || process.env.JAZZ_DATABASE_URL)!) as NeonQueryFunction<false, false>;
  }
  return _sql;
}

const DDL = [
  // One recording. original and audio are where its files are in the private Blob store:
  // the file as it was recorded, and an mp3 of it for playing back and for the model.
  `CREATE TABLE IF NOT EXISTS takes_sessions (
    id          UUID PRIMARY KEY,
    name        TEXT NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    original    TEXT,
    audio       TEXT,
    length      DOUBLE PRECISION,
    stretches   JSONB
  )`,
  // Every time the model was asked, which is what costs money: the daily limit counts these.
  // seconds is 0 when OpenAI refused, as that isn't billed. Rows outlive a deleted session,
  // so deleting one doesn't hand its minutes back.
  `CREATE TABLE IF NOT EXISTS takes_listens (
    id          BIGSERIAL PRIMARY KEY,
    session_id  UUID NOT NULL,
    clip        INT NOT NULL,
    seconds     DOUBLE PRECISION NOT NULL,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ,
    heard       JSONB,
    error       TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_takes_listens_session ON takes_listens(session_id, clip, id)`,
  `CREATE INDEX IF NOT EXISTS idx_takes_listens_started ON takes_listens(started_at)`,
  `ALTER TABLE takes_listens DROP CONSTRAINT IF EXISTS takes_listens_session_id_fkey`,
  // What's in the Blob store, in bytes, booked before it's sent; and every use of the store
  // (blob.ts), counted against the free plan's limits.
  `CREATE TABLE IF NOT EXISTS takes_files (
    session_id  UUID NOT NULL,
    kind        TEXT NOT NULL,
    path        TEXT NOT NULL,
    size        DOUBLE PRECISION NOT NULL,
    PRIMARY KEY (session_id, kind)
  )`,
  `CREATE TABLE IF NOT EXISTS takes_blob_use (
    id          BIGSERIAL PRIMARY KEY,
    at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    sent        DOUBLE PRECISION NOT NULL,
    simple      INT NOT NULL,
    advanced    INT NOT NULL
  )`,
  // Visitors have a smaller share of the allowance than the whole.
  `ALTER TABLE takes_blob_use ADD COLUMN IF NOT EXISTS visitor BOOLEAN NOT NULL DEFAULT false`,
  `CREATE INDEX IF NOT EXISTS idx_takes_blob_use_at ON takes_blob_use(at)`,
  // Which version (takes/lib/versions.ts) each answer came from, and which found the notes.
  `ALTER TABLE takes_sessions ADD COLUMN IF NOT EXISTS reading INT NOT NULL DEFAULT 1`,
  `ALTER TABLE takes_listens ADD COLUMN IF NOT EXISTS bookmarks JSONB`,
  `ALTER TABLE takes_listens ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1`,
  // Seconds in, for each bookmark made while recording.
  `ALTER TABLE takes_sessions ADD COLUMN IF NOT EXISTS bookmarks JSONB NOT NULL DEFAULT '[]'`,
];

let ready: Promise<void> | null = null;

/** The database, with its tables made on first use. */
export async function db() {
  const sql = getDb();
  ready ??= (async () => {
    const [{ made }] = await sql`SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'takes_sessions' AND column_name = 'bookmarks') AS made`;
    if (!made) await sql.transaction(DDL.map((s) => sql.query(s)));
  })().catch((e) => {
    ready = null;
    throw e;
  });
  await ready;
  return sql;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isId = (id: unknown): id is string => typeof id === 'string' && UUID.test(id);
