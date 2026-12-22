import { neon, NeonQueryFunction } from "@neondatabase/serverless";

/**
 * Hanzillion's player data (scores and the answers people gave) goes in its
 * own Neon database, made from Vercel's Storage tab with the prefix HANZILLION,
 * so Vercel sets HANZILLION_DATABASE_URL (and HANZILLION_POSTGRES_URL, the same
 * database under its other name). Until one is set, the page still works: it
 * shows an estimated score chart and nothing is kept.
 * Nothing personal is stored: no accounts, names, emails or IP addresses.
 */
function connectionString(): string | undefined {
  return process.env.HANZILLION_DATABASE_URL || process.env.HANZILLION_POSTGRES_URL || undefined;
}

// Lazy so the env var isn't read at build time.
let _sql: NeonQueryFunction<false, false> | null = null;

export function getDb() {
  if (!_sql) {
    _sql = neon(connectionString()!) as NeonQueryFunction<false, false>;
  }
  return _sql;
}

export function hasDb(): boolean {
  return Boolean(connectionString());
}

const SCHEMA = [
  // one row per finished dig; total is re-scored on the server
  `create table if not exists hanzillion_plays (
     id bigserial primary key,
     day date not null,
     total smallint not null check (total between 0 and 700),
     tiers smallint[] not null,
     created_at timestamptz not null default now())`,
  `create index if not exists hanzillion_plays_day on hanzillion_plays (day)`,
  // how many players gave each listed answer: the "N players chose this"
  // counts, and what re-weights rarity for future days
  `create table if not exists hanzillion_answers (
     day date not null, q smallint not null, answer text not null,
     tier smallint not null, n integer not null default 0,
     primary key (day, q, answer))`,
  // tries that weren't on the list: the review queue for growing the lists
  `create table if not exists hanzillion_misses (
     day date not null, q smallint not null, answer text not null,
     n integer not null default 0,
     primary key (day, q, answer))`,
];

let ready: Promise<void> | null = null;

/** Create the tables the first time a server instance needs them, so a new
 * database works with no setup step. Every statement is IF NOT EXISTS. */
export function ensureSchema(): Promise<void> {
  ready ??= (async () => {
    const sql = getDb();
    const rows = await sql`select to_regclass('public.hanzillion_misses') is not null as current`;
    if (rows[0]?.current) return;
    await sql.transaction(SCHEMA.map((s) => sql.query(s)));
    console.log("[hanzillion] created the tables");
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}
