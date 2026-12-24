// What the owner does in the app, one line each (the owner: "every
// interaction I make in the app should be recorded somehow, which tracks
// vocab / grammar other specifics I'm not sure about"). Append-only, and a
// record only: nothing here changes a schedule, the deck or a list. Each
// screen's own tables stay what they are (reviews in chongfuxi_review,
// lookups, episode practice, retellings); this holds what none of them do,
// and says so per screen in CLAUDE.md. `detail` is free-form, so a new kind
// of thing needs no new column. The owner's sentences can stand in it, so it
// is read by the owner alone.

import type { Activity } from "@chongfuxi/lib/api";
import type { Sql } from "./db";

/** Events taken in one go, and the size of one's details. */
const BATCH_MAX = 200;
const DETAIL_MAX = 2000;
/** A device's clock this far ahead of ours is wrong: the server's time is used. */
const AHEAD_MS = 5 * 60_000;
/** Older than this (a device long offline) is taken too, but no older. */
const OLDEST_MS = 60 * 86_400_000;

let ready = false;
export async function ensureActivity(sql: Sql) {
  if (ready) return;
  await sql`
    create table if not exists chongfuxi_activity (
      owner_email text not null,
      id bigint generated always as identity,
      at timestamptz not null,
      screen text not null,
      act text not null,
      item text,
      word text,
      grammar text,
      sentence text,
      level int,
      ms int,
      detail jsonb not null default '{}'::jsonb,
      primary key (owner_email, id)
    )
  `;
  await sql`create index if not exists chongfuxi_activity_at on chongfuxi_activity (owner_email, at desc)`;
  await sql`create index if not exists chongfuxi_activity_word on chongfuxi_activity (owner_email, word) where word is not null`;
  await sql`create index if not exists chongfuxi_activity_item on chongfuxi_activity (owner_email, item) where item is not null`;
  ready = true;
}

const str = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
const int = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(max, Math.round(v)) : null);

/** Keep a batch of events; one without a screen or an act is passed over. */
export async function recordActivity(sql: Sql, owner: string, given: unknown): Promise<{ kept: number }> {
  const now = Date.now();
  const rows = (Array.isArray(given) ? given : [])
    .slice(0, BATCH_MAX)
    .map((x) => (x ?? {}) as Record<string, unknown>)
    .map((x) => {
      const at = typeof x.at === "number" && x.at <= now + AHEAD_MS && x.at >= now - OLDEST_MS ? x.at : now;
      const detail = x.detail && typeof x.detail === "object" && !Array.isArray(x.detail) && JSON.stringify(x.detail).length <= DETAIL_MAX ? x.detail : {};
      return {
        at: new Date(at).toISOString(),
        screen: str(x.screen, 30),
        act: str(x.act, 40),
        item: str(x.item, 80),
        word: str(x.word, 24),
        grammar: str(x.grammar, 60),
        sentence: str(x.sentence, 400),
        level: int(x.level, 9),
        ms: int(x.ms, 86_400_000),
        detail,
      };
    })
    .filter((x) => x.screen && x.act);
  if (!rows.length) return { kept: 0 };
  await ensureActivity(sql);
  await sql`
    insert into chongfuxi_activity (owner_email, at, screen, act, item, word, grammar, sentence, level, ms, detail)
    select ${owner}, e.at, e.screen, e.act, e.item, e.word, e.grammar, e.sentence, e.level, e.ms, coalesce(e.detail, '{}'::jsonb)
    from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
      as e(at timestamptz, screen text, act text, item text, word text, grammar text, sentence text, level int, ms int, detail jsonb)
  `;
  return { kept: rows.length };
}

/** The latest events, newest first, and how often each kind happened in the days asked for. */
export async function activityOf(sql: Sql, owner: string, ask: { days: number; screen?: string | null; word?: string | null; limit?: number }) {
  await ensureActivity(sql);
  const days = Math.min(365, Math.max(1, Math.round(ask.days) || 7));
  const screen = ask.screen || null;
  const word = ask.word || null;
  const limit = Math.min(1000, Math.max(1, Math.round(ask.limit ?? 200) || 200));
  const [events, counts, grammar] = await Promise.all([
    sql`
      select (extract(epoch from at) * 1000)::double precision as at, screen, act, item, word, grammar, sentence, level, ms, detail
      from chongfuxi_activity
      where owner_email = ${owner} and at > now() - ${`${days} days`}::interval
        and (${screen}::text is null or screen = ${screen}) and (${word}::text is null or word = ${word})
      order by at desc, id desc limit ${limit}
    ` as unknown as Promise<Array<Record<string, unknown>>>,
    sql`
      select screen, act, count(*)::int as n, count(distinct word)::int as words, coalesce(sum(ms), 0)::double precision as ms
      from chongfuxi_activity
      where owner_email = ${owner} and at > now() - ${`${days} days`}::interval
        and (${screen}::text is null or screen = ${screen}) and (${word}::text is null or word = ${word})
      group by screen, act order by n desc
    ` as unknown as Promise<Array<{ screen: string; act: string; n: number; words: number; ms: number }>>,
    sql`
      select grammar, count(*)::int as n from chongfuxi_activity
      where owner_email = ${owner} and grammar is not null and at > now() - ${`${days} days`}::interval
      group by grammar order by n desc limit 50
    ` as unknown as Promise<Array<{ grammar: string; n: number }>>,
  ]);
  return {
    days,
    // Fields an event doesn't have are left out.
    events: events.map((e) => Object.fromEntries(Object.entries(e).filter(([k, v]) => v !== null && !(k === "detail" && !Object.keys(v as object).length)))) as unknown as Activity[],
    counts,
    grammar,
  };
}
