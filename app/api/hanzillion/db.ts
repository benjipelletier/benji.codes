import { neon, NeonQueryFunction } from "@neondatabase/serverless";

/**
 * Hanzillion's player data (scores and the answers people gave) goes in its
 * own Neon database, HANZILLION_DATABASE_URL. Until that is set, the page
 * still works: it shows an estimated score chart and sends nothing anywhere
 * that is kept. Tables: hanzillion/db/schema.sql.
 */
function connectionString(): string | undefined {
  return process.env.HANZILLION_DATABASE_URL || undefined;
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
