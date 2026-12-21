// The owner's Mandarin level (chongfuxi/lib/level.ts has the tiers, the
// names and how a tier is placed): what is counted here, from the database,
// and the level's milestones, kept with the others (milestones.ts) as kinds
// "tier", "count" and "core".

import type { LevelReport, Milestone } from "@chongfuxi/lib/api";
import { displayPinyin } from "@chongfuxi/lib/hanzi";
import {
  BANDS,
  CORE_MILESTONES,
  CORE_SHARE,
  COUNT_MILESTONES,
  HSK3,
  TIERS,
  cefrOf,
  coreLabel,
  coreShare,
  place,
  reachedNow,
  type HskCount,
} from "@chongfuxi/lib/level";
import type { Sql } from "./db";
import { frequencyOf } from "./frequency";
import { dictEntry } from "./headwords";
import { ensureMilestones } from "./milestones";
import { SUSPENDED_WORD } from "./suspended";

/** Days a word's Read card must be stable to count as solid (as Stats calls a card mature). */
const SOLID_DAYS = 21;
/** Missing core words shown when the core holds the tier back, commonest first. */
const MISSING_SHOWN = 12;

/** A word's HSK 3.0 level from its lists: the lowest it is filed under (1–7, 7 being 7-9). */
const LEVEL_OF = `(select min(substring(l from '^HSK 3\\.0/[^0-9/]*([0-9])')::int) from unnest(w.lists) l where l like 'HSK 3.0/%')`;

export async function levelCounts(sql: Sql, owner: string): Promise<{ known: number; solid: number; hsk: HskCount[] }> {
  const [counts] = (await sql.query(
    `select count(*) filter (where w.status = 'deck' and not ${SUSPENDED_WORD("w")})::int as known,
            count(*) filter (where w.status = 'deck' and not ${SUSPENDED_WORD("w")} and exists (
              select 1 from chongfuxi_card c where c.owner_email = w.owner_email and c.word = w.word
                and c.kind = 'read' and c.meaning_id is null and c.stability >= $2))::int as solid
     from chongfuxi_word w where w.owner_email = $1`,
    [owner, SOLID_DAYS],
  )) as unknown as Array<{ known: number; solid: number }>;
  const rows = (await sql.query(
    `select lv, count(*)::int as total, count(*) filter (where known)::int as known from (
       select ${LEVEL_OF} as lv, (w.status = 'deck' and not ${SUSPENDED_WORD("w")}) as known
       from chongfuxi_word w where w.owner_email = $1 and w.status in ('deck', 'listed')
     ) x where lv is not null group by lv`,
    [owner],
  )) as unknown as Array<{ lv: number; total: number; known: number }>;
  const hsk = HSK3.map((level, i) => {
    const at = rows.filter((x) => Math.min(x.lv, 7) === i + 1);
    return { level, total: at.reduce((a, x) => a + x.total, 0), known: at.reduce((a, x) => a + x.known, 0) };
  });
  return { known: counts?.known ?? 0, solid: counts?.solid ?? 0, hsk: hsk.some((h) => h.total) ? hsk : [] };
}

/** The core words not known at HSK 3.0 levels 1 to `n`, the commonest first. */
async function missingCore(sql: Sql, owner: string, n: number) {
  const rows = (await sql.query(
    `select w.word from chongfuxi_word w
     where w.owner_email = $1 and w.status in ('deck', 'listed')
       and ${LEVEL_OF} <= $2 and not (w.status = 'deck' and not ${SUSPENDED_WORD("w")})`,
    [owner, n],
  )) as unknown as Array<{ word: string }>;
  return rows
    .map((r) => ({ word: r.word, f: frequencyOf(r.word) ?? 0 }))
    .sort((a, b) => b.f - a.f)
    .slice(0, MISSING_SHOWN)
    .map(({ word }) => {
      const d = dictEntry(word);
      return { word, pinyin: d?.p ? displayPinyin(d.p) : null, gloss: d?.gloss ?? null };
    });
}

/** The level now, for its page; with the milestones reached and when. */
export async function levelReport(sql: Sql, owner: string): Promise<LevelReport> {
  const { known, solid, hsk } = await levelCounts(sql, owner);
  const p = place(known, hsk);
  let held: LevelReport["held"] = null;
  if (p.heldAt !== null) {
    const share = coreShare(hsk, p.heldAt) ?? 0;
    const total = hsk.filter((h) => HSK3.indexOf(h.level) < p.heldAt!).reduce((a, h) => a + h.total, 0);
    held = {
      core: p.heldAt,
      label: coreLabel(p.heldAt),
      share,
      need: Math.max(1, Math.ceil(CORE_SHARE * total - share * total)),
      words: await missingCore(sql, owner, p.heldAt),
    };
  }
  await ensureMilestones(sql);
  const rows = (await sql`
    select kind, key, (extract(epoch from at) * 1000)::double precision as at, coalesce((detail->>'earlier')::boolean, false) as earlier
    from chongfuxi_milestone where owner_email = ${owner} and kind in ('tier', 'count', 'core')
  `) as unknown as Array<{ kind: string; key: string; at: number; earlier: boolean }>;
  const reached: LevelReport["reached"] = {};
  for (const r of rows) reached[`${r.kind}:${r.key}`] = { at: Math.round(r.at), earlier: r.earlier };
  return { known, solid, hsk, tier: p.tier, bySize: p.bySize, held, reached };
}

function describe(key: string, known: number): { title: string; detail: Milestone["detail"] } {
  const [kind, id] = key.split(":");
  if (kind === "tier") {
    const t = TIERS[Number(id)];
    const { cefr } = cefrOf(Number(id));
    return {
      title: `${cefr} · ${t.zh} ${t.en}`,
      detail: { tier: Number(id), zh: t.zh, pinyin: t.pinyin, en: t.en, line: t.line, cefr, band: BANDS[t.band].en, known },
    };
  }
  const m = (kind === "count" ? COUNT_MILESTONES : CORE_MILESTONES).find((x) => x.key === id)!;
  return {
    title: `${m.zh} ${m.en}`,
    detail: {
      zh: m.zh,
      pinyin: m.pinyin,
      en: m.en,
      line: m.line,
      known,
      ...(kind === "core" ? { core: coreLabel(m.at) } : { count: m.at }),
    },
  };
}

/**
 * Keep the level's milestones the words have just reached (after an
 * addition, `additionId` and its `words`; or on opening the page, with
 * neither). The first time (no tier:0 yet, the Raw Egg everyone starts
 * at, kept as the mark), everything reached so far is kept as reached
 * earlier and already seen, so Today doesn't open on a dozen at once.
 */
export async function levelMilestones(sql: Sql, owner: string, additionId: number | null, words: string[] = []): Promise<Milestone[]> {
  await ensureMilestones(sql);
  const { known, hsk } = await levelCounts(sql, owner);
  const now = reachedNow(known, hsk);
  const kept = (await sql`
    select kind || ':' || key as k from chongfuxi_milestone where owner_email = ${owner} and kind in ('tier', 'count', 'core')
  `) as unknown as Array<{ k: string }>;
  const have = new Set(kept.map((r) => r.k));
  const first = !have.has("tier:0");
  const fresh = (first ? ["tier:0", ...now] : now).filter((k) => !have.has(k));
  const made: Milestone[] = [];
  for (const key of fresh) {
    const { title, detail } = describe(key, known);
    const [kind, id] = key.split(":");
    const rows = (await sql.query(
      `insert into chongfuxi_milestone (owner_email, kind, key, title, detail, addition_id, seen_at)
       values ($1, $2, $3, $4, $5::jsonb, $6, ${first ? "now()" : "null"})
       on conflict (owner_email, kind, key) do nothing
       returning id::int as id, (extract(epoch from at) * 1000)::double precision as at`,
      [owner, kind, id, title, JSON.stringify(first ? { ...detail, earlier: true } : { ...detail, words: words.slice(0, 12) }), first ? null : additionId],
    )) as unknown as Array<{ id: number; at: number }>;
    if (rows[0] && !first) {
      made.push({ id: rows[0].id, kind: kind as Milestone["kind"], key: id, at: Math.round(rows[0].at), title, detail: { ...detail, words: words.slice(0, 12) }, seen: false });
    }
  }
  return made;
}
