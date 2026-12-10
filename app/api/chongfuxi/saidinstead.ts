// Telling a Recall card apart from its near-synonyms (the owner, on 面对's
// card, "to face; to confront": "I said 面临 which isn't wrong but that's not
// what this card is"). Two parts:
//
// - `notThese`: on the card's front, up to NOT_THESE deck words the English
//   could also mean, so the answer is narrowed without being given away.
//   First the words the owner has said instead of this one (or this one
//   instead of them), newest first; then deck words sharing one of the
//   prompt's English keys near the top of their entries (Synonyms'
//   chongfuxi_gloss_key), a verb only with a verb ("to face" isn't 脸).
// - "I said another word" on the back records the pair (`recordSaid`), both
//   ways: from then on each card names the other. Any number of pairs.

import type { Sql } from "./db";
import { keyOf, senseKeys } from "@chongfuxi/lib/synonyms";
import { isHan } from "@chongfuxi/lib/hanzi";
import { NEAR_TOP } from "./synonyms";

/** Words named on a Recall card's front. */
export const NOT_THESE = 4;
/** Candidates offered under "I said another word", beyond those named. */
const MIGHT_SAY = 8;
/** A key shared by more words than this says nothing about them (as Mix-ups' synonyms). */
const KEY_MAX = 12;

export class SaidError extends Error {}

let made = false;
async function ensureSaid(sql: Sql) {
  if (made) return;
  await sql`
    create table if not exists chongfuxi_said_instead (
      owner_email text not null,
      word text not null,
      said text not null,
      card_id bigint,
      at timestamptz not null default now(),
      primary key (owner_email, word, said)
    )
  `;
  made = true;
}

let keysThere: boolean | null = null;
async function haveKeys(sql: Sql): Promise<boolean> {
  if (keysThere) return true;
  const [r] = (await sql`select to_regclass('chongfuxi_gloss_key') is not null as ok`) as unknown as Array<{ ok: boolean }>;
  keysThere = r.ok;
  return r.ok;
}

/** Whether the piece of a sense giving this key reads as a verb ("to face"). */
function verbish(sense: string, key: string): boolean {
  return sense.split(/[;,/]/).some((p) => keyOf(p) === key && /^\s*to\s/i.test(p));
}

/**
 * The words to name on a Recall card's front, and more the owner might
 * have said, for the picker on its back.
 */
export async function notTheseFor(
  sql: Sql,
  owner: string,
  word: string,
  senses: string[],
): Promise<{ notThese: string[]; mightSay: string[] }> {
  await ensureSaid(sql);
  const said = (await sql`
    select case when word = ${word} then said else word end as other, max(at) as at
    from chongfuxi_said_instead
    where owner_email = ${owner} and (word = ${word} or said = ${word})
    group by 1 order by 2 desc
  `) as unknown as Array<{ other: string }>;
  const out: string[] = said.map((s) => s.other);

  const keys = senseKeys(senses);
  const synonyms: string[] = [];
  if (keys.length && (await haveKeys(sql))) {
    const verb = new Map(keys.map((k) => [k.key, verbish(k.sense, k.key)]));
    const rows = (await sql`
      with small as (
        select key from chongfuxi_gloss_key
        where owner_email = ${owner} and key = any(${keys.map((k) => k.key)}::text[])
        group by key having count(*) <= ${KEY_MAX}
      )
      select k.word, k.key, k.sense
      from chongfuxi_gloss_key k
      join small using (key)
      join chongfuxi_word w on w.owner_email = k.owner_email and w.word = k.word and w.status = 'deck'
      where k.owner_email = ${owner} and k.word <> ${word} and k.rank <= ${NEAR_TOP}
      order by k.rank, char_length(k.word), k.word
    `) as unknown as Array<{ word: string; key: string; sense: string }>;
    for (const r of rows) {
      if (r.word.includes(word) || word.includes(r.word)) continue;
      if (verbish(r.sense, r.key) !== verb.get(r.key)) continue;
      if (!synonyms.includes(r.word)) synonyms.push(r.word);
    }
  }
  for (const w of synonyms) if (!out.includes(w)) out.push(w);
  const notThese = out.slice(0, NOT_THESE);
  return { notThese, mightSay: synonyms.filter((w) => !notThese.includes(w)).slice(0, MIGHT_SAY) };
}

/** "I said 面临": keep the pair (or take it back), and give the card's words to name now. */
export async function recordSaid(
  sql: Sql,
  owner: string,
  cardId: number,
  saidRaw: string,
  remove = false,
): Promise<{ word: string; said: string }> {
  await ensureSaid(sql);
  const said = saidRaw.replace(/\s+/g, "");
  const [card] = (await sql`
    select kind, word from chongfuxi_card where owner_email = ${owner} and id = ${cardId}
  `) as unknown as Array<{ kind: string; word: string | null }>;
  if (!card || card.kind !== "produce" || !card.word) throw new SaidError("That isn't a Recall card.");
  if (!said || [...said].length > 12 || ![...said].every(isHan)) throw new SaidError("Give the word in Chinese characters.");
  if (said === card.word) throw new SaidError("That's this card's own word.");
  if (remove) {
    await sql`
      delete from chongfuxi_said_instead
      where owner_email = ${owner} and ((word = ${card.word} and said = ${said}) or (word = ${said} and said = ${card.word}))
    `;
  } else {
    await sql`
      insert into chongfuxi_said_instead (owner_email, word, said, card_id) values (${owner}, ${card.word}, ${said}, ${cardId})
      on conflict (owner_email, word, said) do update set at = now(), card_id = excluded.card_id
    `;
  }
  return { word: card.word, said };
}
