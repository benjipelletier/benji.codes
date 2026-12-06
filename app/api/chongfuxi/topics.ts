// Topics: fluency by subject (chongfuxi/lib/topics.ts has the rules). A topic
// is a tree of nodes, each with its words in four tiers; the app's model
// (Look up's model and effort, never lower) proposes the tree and its words,
// and the app keeps only dictionary words, sets each one's tier between the
// model's sense and how common it is (wordfreq), and works out fluency from
// the owner's cards. Stage 1 of three: stage 2 measures on real texts, stage
// 3 adds checks. Readable like the lists; building and growing cost money and
// are the owner's.

import Anthropic from "@anthropic-ai/sdk";
import type { Dict } from "@chongfuxi/lib/dict";
import type { TopicFigures, TopicListed, TopicNode, TopicTree, TopicWord } from "@chongfuxi/lib/api";
import { contextOf, fluency, standingOf, tierOf, TIERS, topicGloss, type TierIndex } from "@chongfuxi/lib/topics";
import type { Sql } from "./db";
import { frequencyOf } from "./frequency";
import { EFFORT, MODEL } from "./lookup";
import { shownPinyin } from "./review";

export class TopicError extends Error {}

/** Subtopics a build or a grow makes; words a node may hold; levels below the topic. */
const KIDS_MAX = 8;
const NODE_WORDS_MAX = 60;
const DEPTH_MAX = 4;
/** Missing words shown as costing the most, per node. */
const COSTLY_SHOWN = 8;
const HAN = /^[㐀-鿿]{1,8}$/;

let ready = false;
async function ensureTables(sql: Sql) {
  if (ready) return;
  await sql`
    create table if not exists chongfuxi_topic (
      id bigserial primary key,
      owner_email text not null,
      parent_id bigint,
      root_id bigint,
      title_zh text not null,
      title_en text not null,
      depth int not null default 0,
      ord int not null default 0,
      at timestamptz not null default now()
    )
  `;
  await sql`create index if not exists chongfuxi_topic_owner on chongfuxi_topic (owner_email, root_id)`;
  await sql`
    create table if not exists chongfuxi_topic_word (
      topic_id bigint not null,
      word text not null,
      tier smallint not null,
      model_tier smallint not null,
      per_billion integer,
      primary key (topic_id, word)
    )
  `;
  ready = true;
}

// ------------------------------------------------------------------ the model

const WORD_ITEM = {
  type: "object",
  properties: { word: { type: "string" }, tier: { type: "integer" } },
  required: ["word", "tier"],
  additionalProperties: false,
} as const;
const NODE = {
  type: "object",
  properties: { zh: { type: "string" }, en: { type: "string" }, words: { type: "array", items: WORD_ITEM } },
  required: ["zh", "en", "words"],
  additionalProperties: false,
} as const;
const SCHEMA = {
  type: "object",
  properties: { zh: { type: "string" }, en: { type: "string" }, words: { type: "array", items: WORD_ITEM }, children: { type: "array", items: NODE } },
  required: ["zh", "en", "words", "children"],
  additionalProperties: false,
} as const;

const RULES = `Each word is one dictionary word in simplified Chinese (a word or a set phrase as a dictionary lists it), never a sentence, a made-up phrase or a name. Only words that belong to this subject: not general words any subject uses (的 是 好 人 说 做 时间).
Tier each word by how much someone needs it to talk about the subject:
0 core: you can't talk about it at all without it (the first 10 to 20 words a learner needs)
1 everyday: what a normal conversation about it uses
2 deep: talking about it precisely, the way an informed person does
3 specialist: a professional's vocabulary
Be exhaustive for each node: think through what people actually say, read and hear about it (conversations, news, forums, shows), not a textbook list. Spread the words over all four tiers.
Name every subtopic in Chinese with one short name of 2 to 4 characters (节奏, 和弦, 音阶), never two joined with 与, 和, 及 or 、: it is drawn on a small map. The English name can be longer.`;

const BUILD_SYSTEM = `You map the vocabulary of a subject for a learner of Mandarin, as a tree they can grow deeper later.
Give the subject's name in Chinese (zh, short) and English (en), its own core and everyday words (words), and ${KIDS_MAX - 3} to ${KIDS_MAX} subtopics (children) that together cover the whole subject without overlapping, each with its name in Chinese and English and 15 to 35 words.
${RULES}`;

const GROW_SYSTEM = `You grow one node of a learner's vocabulary tree a level deeper.
You get the node's path in the tree, the words it has and the subtopics it already has. Give 3 to 6 new subtopics (children) of it, narrower than it, not overlapping each other or the ones it has, each with its name in Chinese and English and 12 to 30 words; and up to 15 more words for the node itself (words), deeper ones it is missing. Leave zh and en as the node's own names.
${RULES}`;

type Given = { zh?: unknown; en?: unknown; words?: unknown; children?: unknown };
type Ask = (system: string, content: string) => Promise<Given>;

async function askModel(system: string, content: string): Promise<Given> {
  const key = process.env.CHONGFUXI_ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY;
  if (!key) throw new TopicError("No Anthropic API key is set (CHONGFUXI_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY).");
  const message = await new Anthropic({ apiKey: key }).messages.create({
    model: MODEL,
    max_tokens: 16000,
    system,
    output_config: { effort: EFFORT, format: { type: "json_schema", schema: SCHEMA as unknown as Record<string, unknown> } },
    messages: [{ role: "user", content }],
  });
  console.log("topics usage", JSON.stringify(message.usage));
  const text = message.content.flatMap((c) => (c.type === "text" ? [c.text] : [])).join("");
  try {
    return JSON.parse(text) as Given;
  } catch {
    throw new TopicError(message.stop_reason === "refusal" ? "The model declined." : "The topic came back malformed.");
  }
}

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");

/** A node's words as given, kept to dictionary words, once each, each tiered between the model and frequency. */
export function checkWords(given: unknown, dict: Dict, skip: Set<string> = new Set()): { kept: Array<{ word: string; tier: TierIndex; modelTier: number; perBillion: number | null }>; dropped: string[] } {
  const kept: Array<{ word: string; tier: TierIndex; modelTier: number; perBillion: number | null }> = [];
  const dropped: string[] = [];
  const seen = new Set(skip);
  for (const w of Array.isArray(given) ? given : []) {
    const r = (w ?? {}) as Record<string, unknown>;
    const word = str(r.word, 12);
    if (!word || seen.has(word)) continue;
    seen.add(word);
    if (!HAN.test(word) || !dict.lookup(word).length) {
      dropped.push(word);
      continue;
    }
    const modelTier = typeof r.tier === "number" ? Math.max(0, Math.min(3, Math.round(r.tier))) : 1;
    const perBillion = frequencyOf(word);
    kept.push({ word, tier: tierOf(modelTier, perBillion), modelTier, perBillion });
    if (kept.length >= NODE_WORDS_MAX) break;
  }
  return { kept, dropped };
}

async function insertNode(
  sql: Sql,
  owner: string,
  n: { parent: number | null; root: number | null; zh: string; en: string; depth: number; ord: number },
): Promise<number> {
  const [row] = (await sql`
    insert into chongfuxi_topic (owner_email, parent_id, root_id, title_zh, title_en, depth, ord)
    values (${owner}, ${n.parent}, ${n.root}, ${n.zh}, ${n.en}, ${n.depth}, ${n.ord})
    returning id::int as id
  `) as unknown as Array<{ id: number }>;
  if (n.root === null) await sql`update chongfuxi_topic set root_id = id where id = ${row.id}`;
  return row.id;
}

async function insertWords(sql: Sql, id: number, words: ReturnType<typeof checkWords>["kept"]) {
  if (!words.length) return;
  await sql`
    insert into chongfuxi_topic_word (topic_id, word, tier, model_tier, per_billion)
    select ${id}, e->>'word', (e->>'tier')::smallint, (e->>'modelTier')::smallint, (e->>'perBillion')::integer
    from jsonb_array_elements(${JSON.stringify(words)}::jsonb) e
    on conflict do nothing
  `;
}

/** A new topic from what the owner typed ("basketball", "租房"): the model's tree, kept to dictionary words. */
export async function buildTopic(sql: Sql, owner: string, dict: Dict, query: string, ask: Ask = askModel): Promise<{ id: number; dropped: string[] }> {
  await ensureTables(sql);
  const q = query.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!q) throw new TopicError("Which topic?");
  const given = await ask(BUILD_SYSTEM, `The subject: ${q}`);
  const zh = str(given.zh, 20);
  const en = str(given.en, 40) || q;
  if (!zh) throw new TopicError("The model gave the topic no Chinese name.");
  const root = checkWords(given.words, dict);
  const kids = (Array.isArray(given.children) ? given.children : []).slice(0, KIDS_MAX).map((c) => (c ?? {}) as Given);
  const id = await insertNode(sql, owner, { parent: null, root: null, zh, en, depth: 0, ord: 0 });
  await insertWords(sql, id, root.kept);
  const dropped = [...root.dropped];
  let ord = 0;
  for (const k of kids) {
    const kzh = str(k.zh, 20);
    if (!kzh) continue;
    const words = checkWords(k.words, dict);
    dropped.push(...words.dropped);
    if (!words.kept.length) continue;
    const kid = await insertNode(sql, owner, { parent: id, root: id, zh: kzh, en: str(k.en, 40), depth: 1, ord: ord++ });
    await insertWords(sql, kid, words.kept);
  }
  console.log("topic built", JSON.stringify({ q, id, kids: ord, dropped: dropped.length }));
  return { id, dropped };
}

type NodeRow = { id: number; parent_id: number | null; root_id: number; title_zh: string; title_en: string; depth: number; ord: number; at: number };

async function nodeRow(sql: Sql, owner: string, id: number): Promise<NodeRow> {
  const [row] = (await sql`
    select id::int as id, parent_id::int as parent_id, root_id::int as root_id, title_zh, title_en, depth, ord, (extract(epoch from at) * 1000)::double precision as at
    from chongfuxi_topic where owner_email = ${owner} and id = ${id}
  `) as unknown as NodeRow[];
  if (!row) throw new TopicError("No such topic.");
  return row;
}

/** A node grown a level: new subtopics, and deeper words for itself. */
export async function growNode(sql: Sql, owner: string, dict: Dict, id: number, ask: Ask = askModel): Promise<{ id: number; added: number; dropped: string[] }> {
  await ensureTables(sql);
  const node = await nodeRow(sql, owner, id);
  if (node.depth >= DEPTH_MAX) throw new TopicError("That is as deep as a topic goes.");
  const path = (await sql`
    with recursive up as (
      select id, parent_id, title_zh, title_en, depth from chongfuxi_topic where owner_email = ${owner} and id = ${id}
      union all
      select t.id, t.parent_id, t.title_zh, t.title_en, t.depth from chongfuxi_topic t join up on t.id = up.parent_id
    ) select title_zh, title_en from up order by depth
  `) as unknown as Array<{ title_zh: string; title_en: string }>;
  const words = (await sql`select word from chongfuxi_topic_word where topic_id = ${id}`) as unknown as Array<{ word: string }>;
  const kids = (await sql`select title_zh, title_en from chongfuxi_topic where owner_email = ${owner} and parent_id = ${id} order by ord`) as unknown as Array<{ title_zh: string; title_en: string }>;
  const given = await ask(
    GROW_SYSTEM,
    [
      `The node: ${path.map((p) => `${p.title_zh} (${p.title_en})`).join(" › ")}`,
      `Its words: ${words.map((w) => w.word).join(" ") || "(none)"}`,
      `Its subtopics already: ${kids.map((k) => `${k.title_zh} (${k.title_en})`).join(", ") || "(none)"}`,
    ].join("\n"),
  );
  const own = checkWords(given.words, dict, new Set(words.map((w) => w.word)));
  await insertWords(sql, id, own.kept);
  const dropped = [...own.dropped];
  const taken = new Set(kids.map((k) => k.title_zh));
  let ord = kids.length;
  let added = 0;
  for (const k of (Array.isArray(given.children) ? given.children : []).slice(0, KIDS_MAX).map((c) => (c ?? {}) as Given)) {
    const kzh = str(k.zh, 20);
    if (!kzh || taken.has(kzh)) continue;
    taken.add(kzh);
    const kw = checkWords(k.words, dict);
    dropped.push(...kw.dropped);
    if (!kw.kept.length) continue;
    const kid = await insertNode(sql, owner, { parent: id, root: node.root_id, zh: kzh, en: str(k.en, 40), depth: node.depth + 1, ord: ord++ });
    await insertWords(sql, kid, kw.kept);
    added++;
  }
  return { id, added, dropped };
}

/** A topic taken away, with everything under it. */
export async function removeTopic(sql: Sql, owner: string, id: number) {
  await ensureTables(sql);
  const node = await nodeRow(sql, owner, id);
  const ids = (
    (await sql`
      with recursive down as (
        select id from chongfuxi_topic where owner_email = ${owner} and id = ${node.id}
        union all
        select t.id from chongfuxi_topic t join down on t.parent_id = down.id where t.owner_email = ${owner}
      ) select id::int as id from down
    `) as unknown as Array<{ id: number }>
  ).map((r) => r.id);
  await sql.transaction([
    sql`delete from chongfuxi_topic_word where topic_id = any(${ids}::bigint[])`,
    sql`delete from chongfuxi_topic where owner_email = ${owner} and id = any(${ids}::bigint[])`,
  ]);
  return { removed: ids.length };
}

// ------------------------------------------------------------------ fluency

/** A word's standing and reading, with every dictionary sense it has, for the topic to pick its meaning from (`topicGloss`). */
type WordInfo = Omit<TopicWord, "tier"> & { senses: string[] };

/** Where each word stands with the owner: in the deck, its Read and Recall strength, its reading and meaning. */
async function standings(sql: Sql, owner: string, dict: Dict, words: string[]): Promise<Map<string, WordInfo>> {
  if (!words.length) return new Map();
  const rows = (await sql`
    select w.word, w.status, w.pinyin, w.defs, w.glosses,
           (select c.stability from chongfuxi_card c where c.owner_email = w.owner_email and c.word = w.word and c.kind = 'read' and c.meaning_id is null limit 1) as read,
           (select c.stability from chongfuxi_card c where c.owner_email = w.owner_email and c.word = w.word and c.kind = 'produce' and c.meaning_id is null limit 1) as recall
    from chongfuxi_word w where w.owner_email = ${owner} and w.word = any(${words}::text[])
  `) as unknown as Array<{ word: string; status: string; pinyin: string | null; defs: Parameters<typeof shownPinyin>[1]; glosses: string[] | null; read: number | null; recall: number | null }>;
  const by = new Map(rows.map((r) => [r.word, r]));
  return new Map(
    words.map((word) => {
      const r = by.get(word);
      const entries = dict.lookup(word);
      const entry = entries[0];
      return [
        word,
        {
          word,
          pinyin: r ? shownPinyin(r.pinyin, r.defs) || null : entry?.p ?? null,
          // A word row with no meaning of its own (a list word, 节奏) takes the dictionary's too.
          gloss: r?.glosses?.[0] || entry?.senses.slice(0, 2).join("; ") || null,
          senses: entries.flatMap((e) => e.senses),
          standing: standingOf({ inDeck: r?.status === "deck", read: r?.read ?? null, recall: r?.recall ?? null }),
          perBillion: frequencyOf(word),
        },
      ];
    }),
  );
}

function figuresOf(words: TopicWord[]): TopicFigures {
  const all = fluency(words);
  return {
    understand: all.understand,
    say: all.say,
    words: all.words,
    // A tier with no words is null, not 0%: nothing to know isn't knowing nothing.
    tiers: TIERS.map((_, t) => {
      const these = words.filter((w) => w.tier === t);
      return these.length ? fluency(these).understand : null;
    }),
  };
}

type WordRow = { topic_id: number; word: string; tier: number };

/** Every node of the owner's trees (or one), with its own words. */
async function treeRows(sql: Sql, owner: string, rootId: number | null) {
  await ensureTables(sql);
  const nodes = (await (rootId === null
    ? sql`
        select id::int as id, parent_id::int as parent_id, root_id::int as root_id, title_zh, title_en, depth, ord, (extract(epoch from at) * 1000)::double precision as at
        from chongfuxi_topic where owner_email = ${owner} order by depth, ord, id`
    : sql`
        select id::int as id, parent_id::int as parent_id, root_id::int as root_id, title_zh, title_en, depth, ord, (extract(epoch from at) * 1000)::double precision as at
        from chongfuxi_topic where owner_email = ${owner} and root_id = ${rootId} order by depth, ord, id`)) as unknown as NodeRow[];
  const ids = nodes.map((n) => n.id);
  const words = ids.length
    ? ((await sql`select topic_id::int as topic_id, word, tier from chongfuxi_topic_word where topic_id = any(${ids}::bigint[])`) as unknown as WordRow[])
    : [];
  return { nodes, words };
}

/** Each node's words and its subtree's (each word once), as TopicWords. */
async function dress(sql: Sql, owner: string, dict: Dict, nodes: NodeRow[], words: WordRow[]) {
  const info = await standings(sql, owner, dict, [...new Set(words.map((w) => w.word))]);
  // Each tree's English names, for the meaning a word shows in it.
  const rootOf = new Map(nodes.map((n) => [n.id, n.root_id]));
  const contexts = new Map<number, Set<string>>();
  for (const root of new Set(nodes.map((n) => n.root_id))) contexts.set(root, contextOf(nodes.filter((n) => n.root_id === root).map((n) => n.title_en)));
  const own = new Map<number, TopicWord[]>();
  for (const w of words) {
    const { senses, ...i } = info.get(w.word)!;
    const context = contexts.get(rootOf.get(w.topic_id) ?? -1);
    const list = own.get(w.topic_id) ?? [];
    list.push({ ...i, gloss: (context && topicGloss(senses, context)) || i.gloss, tier: w.tier as TierIndex });
    own.set(w.topic_id, list);
  }
  const kids = new Map<number, number[]>();
  for (const n of nodes) if (n.parent_id !== null) kids.set(n.parent_id, [...(kids.get(n.parent_id) ?? []), n.id]);
  const subtree = new Map<number, TopicWord[]>();
  const collect = (id: number): TopicWord[] => {
    if (subtree.has(id)) return subtree.get(id)!;
    const seen = new Map<string, TopicWord>();
    // A word in two places counts once, at its commonest tier.
    for (const w of [...(own.get(id) ?? []), ...(kids.get(id) ?? []).flatMap(collect)]) {
      const had = seen.get(w.word);
      if (!had || w.tier < had.tier) seen.set(w.word, w);
    }
    const list = [...seen.values()];
    subtree.set(id, list);
    return list;
  };
  for (const n of nodes) collect(n.id);
  return { own, subtree, kids };
}

/** The owner's topics, each with its fluency and how many subtopics it has. */
export async function listTopics(sql: Sql, owner: string, dict: Dict): Promise<TopicListed[]> {
  const { nodes, words } = await treeRows(sql, owner, null);
  const { subtree } = await dress(sql, owner, dict, nodes, words);
  return nodes
    .filter((n) => n.parent_id === null)
    .sort((a, b) => b.at - a.at)
    .map((r) => ({
      id: r.id,
      zh: r.title_zh,
      en: r.title_en,
      at: Math.round(r.at),
      nodes: nodes.filter((n) => n.root_id === r.id).length - 1,
      figures: figuresOf(subtree.get(r.id) ?? []),
    }));
}

/** One topic whole: every node with its fluency (its subtree's), its own words by tier, and the missing words costing it most. */
export async function topicTree(sql: Sql, owner: string, dict: Dict, rootId: number): Promise<TopicTree> {
  const { nodes, words } = await treeRows(sql, owner, rootId);
  const root = nodes.find((n) => n.id === rootId);
  if (!root) throw new TopicError("No such topic.");
  const { own, subtree } = await dress(sql, owner, dict, nodes, words);
  const order = (a: TopicWord, b: TopicWord) => a.tier - b.tier || (b.perBillion ?? 0) - (a.perBillion ?? 0) || a.word.localeCompare(b.word);
  const out: TopicNode[] = nodes.map((n) => {
    const all = subtree.get(n.id) ?? [];
    return {
      id: n.id,
      parent: n.parent_id,
      zh: n.title_zh,
      en: n.title_en,
      depth: n.depth,
      figures: figuresOf(all),
      words: [...(own.get(n.id) ?? [])].sort(order),
      costly: all
        .filter((w) => w.standing === "missing")
        .sort((a, b) => (b.perBillion ?? 0) - (a.perBillion ?? 0) || a.tier - b.tier)
        .slice(0, COSTLY_SHOWN),
    };
  });
  return { id: root.id, zh: root.title_zh, en: root.title_en, at: Math.round(root.at), nodes: out };
}
