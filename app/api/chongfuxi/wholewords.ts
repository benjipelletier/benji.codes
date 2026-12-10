// Words to be read whole: dictionary words the unlock rules took as readable
// from their characters (支出 from 支 + 出, since 出 is a complement in
// SEE_THROUGH) until the owner tapped one in a forgotten sentence. The tap says
// it isn't known, so from then on it must be learnt itself: it locks the
// sentences that have it, as any unknown word does, and its characters'
// cards are left alone (the owner: "I don't know that so the sentence
// shouldn't show up … look at the characters that got affected").
//
// Kept per word with the answer that marked it, so Undo takes the mark back.

import type { Sql } from "./db";
import { recomputeUnlocks } from "./corpus";

let made = false;

export async function ensureWholeWords(sql: Sql) {
  if (made) return;
  await sql`
    create table if not exists chongfuxi_whole_word (
      owner_email text not null,
      word text not null,
      review_id text not null,
      sentence_id bigint,
      at timestamptz not null default now(),
      primary key (owner_email, word)
    )
  `;
  made = true;
}

/** The words the owner has shown aren't readable from their parts. */
export async function loadWholeWords(sql: Sql, owner: string): Promise<Set<string>> {
  await ensureWholeWords(sql);
  const rows = (await sql`
    select word from chongfuxi_whole_word where owner_email = ${owner}
  `) as unknown as Array<{ word: string }>;
  return new Set(rows.map((r) => r.word));
}

/** The sentences holding any of these words, as a word or inside one. */
async function sentencesWith(sql: Sql, owner: string, words: string[]): Promise<number[]> {
  const rows = (await sql`
    select distinct t.sentence_id::int as id from chongfuxi_token t
    where t.owner_email = ${owner}
      and exists (select 1 from unnest(${words}::text[]) w where strpos(t.word, w) > 0)
  `) as unknown as Array<{ id: number }>;
  return rows.map((r) => r.id);
}

/** Lock the sentences these newly marked words hold back; how many each locked. */
export async function lockFor(sql: Sql, owner: string, words: string[], at: number): Promise<Array<{ word: string; sentences: number }>> {
  if (!words.length) return [];
  const ids = await sentencesWith(sql, owner, words);
  if (ids.length) await recomputeUnlocks(sql, owner, [], at, ids);
  const rows = (await sql`
    select w as word, count(distinct s.id)::int as n
    from unnest(${words}::text[]) w
    left join chongfuxi_sentence s on s.owner_email = ${owner} and s.id = any(${ids}::bigint[]) and w = any(s.blockers)
    group by w
  `) as unknown as Array<{ word: string; n: number }>;
  const count = new Map(rows.map((r) => [r.word, r.n]));
  return words.map((word) => ({ word, sentences: count.get(word) ?? 0 }));
}

/** Undo: drop the marks an answer made and open the sentences again. */
export async function unmarkFor(sql: Sql, owner: string, reviewId: string, at = Date.now()): Promise<void> {
  await ensureWholeWords(sql);
  const gone = (await sql`
    delete from chongfuxi_whole_word where owner_email = ${owner} and review_id = ${reviewId}
    returning word
  `) as unknown as Array<{ word: string }>;
  if (!gone.length) return;
  const ids = await sentencesWith(sql, owner, gone.map((g) => g.word));
  if (ids.length) await recomputeUnlocks(sql, owner, [], at, ids);
}
