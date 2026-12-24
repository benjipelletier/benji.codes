// Hold books to account, end to end, against a database.
//
//   NODE_PATH=node_modules/next/dist/compiled npx tsx --conditions=react-server --env-file=.env.local chongfuxi/scripts/check-books.ts
//
// (Next supplies the server-only package the gates import; the path lends it.)
//
// Brings in a made-up chapter under an owner invented for the run, preps and
// annotates it as the agent would, writes its easy version both ways (posted,
// and by the app with the model's answers made up here, so nothing is spent),
// reads it, and acts on words. The invented owner's rows are deleted when it
// finishes, pass or fail. The chapter is written for this check: a published
// book's text never goes in the repo.

import { neon } from "@neondatabase/serverless";
import { activityOf, recordActivity } from "../../app/api/chongfuxi/activity";
import { AgentError } from "../../app/api/chongfuxi/agent";
import { rewriteStep } from "../../app/api/chongfuxi/bookrewrite";
import {
  actOnWord,
  chapterMaterial,
  deleteChapter,
  listBooks,
  openChapter,
  savePrefs,
  saveProgress,
  writeAnnotations,
  writeChapter,
  writeLevels,
  writePrep,
} from "../../app/api/chongfuxi/books";
import { ingest } from "../../app/api/chongfuxi/corpus";
import type { Sql } from "../../app/api/chongfuxi/db";
import { loadDict } from "../../app/api/chongfuxi/dictfile";
import { pageText } from "../../app/api/chongfuxi/fetchtext";
import type { BookChapterView } from "../lib/api";
import { chunkText, cutSentences, hanCount, levelsFor, outgrown, withoutFurniture } from "../lib/books";
import { readPlecoXml } from "../lib/pleco-xml";

const url = process.env.CHONGFUXI_DATABASE_URL || process.env.CHONGFUXI_POSTGRES_URL;
if (!url) throw new Error("No chongfuxi database URL in the environment.");
const sql = neon(url) as Sql;
const owner = `check-${Date.now()}@chongfuxi.test`;
const dict = loadDict();

let failed = 0;
function check(what: string, ok: boolean, detail = "") {
  console.log(`${ok ? "✓" : "✗"} ${what}${detail ? `  (${detail})` : ""}`);
  if (!ok) failed++;
}
const refuses = async (what: string, p: Promise<unknown>) => {
  try {
    await p;
    check(what, false, "it didn't");
  } catch (e) {
    check(what, e instanceof Error, (e as Error).message);
  }
};

// The deck: the words of the easy version, more or less.
const DECK = `我 你 他 她 们 我们 他们 的 了 是 在 不 有 没有 人 大 小 说 看 听 走 来 去 到 上 下 里 里面 外面 很 都 也 就 和 跟 这 那 什么 怎么 时候 天 晚上 早上 山 路 水 手 眼睛 声音 东西 爷爷 孩子 朋友 知道 觉得 想 要 会 能 可以 开始 突然 然后 可是 因为 所以 一 二 三 四 个 只 把 从 对 给 又 再 还 已经 害怕 拿 拿出来 放 打开 门 灯 火 黑 红 白 冷 高 快 慢 跑 站 坐 笑 哭 问 回答 告诉 叫 名字 家 村子 老 年轻 十 年 前 后 地方 地下 深 洞 土 石头 绳子 等 出来 进去 回来 发现 见 完 好 吧 吗 呢 啊 没 用 最 更 真 事 事情 一样 一起 一点 动 停 死 血 树 风 雨 月亮`.split(/\s+/);
const XML =
  `<?xml version="1.0" encoding="UTF-8"?><plecoflash formatversion="2" generator="check-books"><cards>` +
  DECK.map((w) => `<card language="chinese"><entry><headword>${w}</headword><pron type="hypy" tones="numbers">a1</pron><defn></defn></entry><catassign category="ACTIVE"/><scoreinfo scorefile="Default" score="51200" difficulty="100" history="666" correct="3" incorrect="0" reviewed="3" firstreviewedtime="1500000000" lastreviewedtime="1700000000"/></card>`).join("") +
  `</cards></plecoflash>`;

const PARAS = [
  "顾三平蹲在土坡上，嘴里叼着旱烟，眯着眼睛看山下的老树。月亮很白，照得坡上的石头一块一块的，像一排蹲着的人。",
  "“莫出声。”老贺头压低了嗓门，把洛阳铲往土里一插，手腕一拧，带上来一截红土。他抓了一点放在鼻子底下闻了闻，脸色一下子就变了。",
  "“啥子？”顾三平问。",
  "“土里渗血。”老贺头说，“这个盗洞打不得，下头怕是有血尸。”",
  "几个伢子面面相觑，谁也不敢再说话。风从山口灌进来，吹得火把呼呼地响，顾三平只觉得毛骨悚然，后背的汗一下子就凉了。",
  "顾三平的爷爷也是土夫子，年轻的时候在镖子岭下过一个洞，出来以后右眼就瞎了，一辈子没有再提过那天晚上的事情。家里人问起来，他就把匣子炮往桌上一撂，说一句：“再问就滚出去。”",
  "老贺头把绳子系在腰上，让顾三平殿后。两个人一前一后往下爬，洞壁又湿又滑，越往下土越红，用手指一蘸，黏糊糊的，像是刚流出来的血。",
  "爬到节骨眼上，上面的火把突然灭了。黑暗里有什么东西吆喝了一声，声音又尖又细，不像是人。老贺头的瞳孔一下子缩成了一个点。",
  "“跑！”他喊。顾三平扔了绳子就往上爬，听见身后的土哗啦哗啦地往下掉，那个声音越来越近，越来越近。",
];
const TEXT = PARAS.join("\n");
const PREP = {
  words: [
    ...["土夫子", "洛阳铲", "血尸", "盗洞", "匣子炮"].map((word) => ({ word, tier: "must", note: "a term of the trade", keep: false })),
    ...["渗", "蘸", "撂", "殿后", "吆喝", "毛骨悚然", "节骨眼", "瞳孔"].map((word) => ({ word, tier: "must", note: `${word} here`, keep: true })),
    ...["伢子", "莫", "啥子"].map((word) => ({ word, tier: "nice", note: "dialect: recognise it", keep: false })),
    { word: "哗啦", tier: "skip", note: "", keep: false },
  ],
  names: ["顾三平", "老贺头", "镖子岭"],
  questions: [{ zh: "老贺头闻了土以后，为什么不想打这个洞？", en: "Why doesn't Old He want to dig after smelling the soil?" }],
};
/** An easy version of a chunk: known words, with the must-words it has. */
const easy = (chunk: string) =>
  `顾三平和老贺头在山上。晚上很黑，风很冷。他们看见一个洞，洞里有血。${PREP.words.filter((w) => w.tier === "must" && chunk.includes(w.word)).map((w) => `他说：“这是${w.word}。”`).join("")}他们很害怕，想回家。爷爷说过这里的事情，可是没有人听。他们把绳子放下去，然后等了很长时间。`;

const flat = (v: BookChapterView, level: 1 | 3) => v.text.flatMap((c) => c[level] ?? []).flat();
const marked = (v: BookChapterView, level: 1 | 3) => flat(v, level).flatMap((s) => s.segs).filter((s) => s.m !== undefined);

async function main() {
  console.log(`owner for this run: ${owner}\n`);

  // ------------------------------------------------------------ the pure part
  const chunks = chunkText(TEXT);
  check("chunks lose nothing", chunks.join("\n") === TEXT, `${chunks.length} chunks of ${chunks.map(hanCount).join(", ")}`);
  check("sentences lose nothing, quotes included", PARAS.every((p) => cutSentences(p).join("") === p), JSON.stringify(cutSentences(PARAS[1])));
  const page = pageText(`<html><head><title>第一章 土坡_某某小说网</title></head><body><nav>首页 | 小说目录</nav><div><h1>第一章 土坡</h1><p>上一章 目录 下一章</p>${PARAS.map((p) => `<p>${p}</p>`).join("")}<p>“嗯。”</p><p>${PARAS[0]}</p><p>本站所有小说为转载作品</p><p>上一章 目录 下一章</p></div></body></html>`, { prose: true });
  const clean = withoutFurniture(page.text, "第一章 土坡");
  check("a page's menus go and its short lines stay", clean.split("\n")[0] === PARAS[0] && clean.includes("“嗯。”") && !clean.includes("下一章"), clean.split("\n").slice(-2).join(" / "));
  check("over 98% known there is only the original, unless the easy one is part read", levelsFor(0.981, () => false).join() === "3" && levelsFor(0.98, () => false).join() === "1,3" && levelsFor(0.99, (l) => l === 1).join() === "1,3");
  check("a little over its band isn't outgrown", !outgrown(0.974, 0.974, 0.96, { min: 0.93, max: 0.97 }) && outgrown(0.985, 0.985, 0.96, { min: 0.93, max: 0.97 }));

  // ------------------------------------------------------------ bringing it in
  await ingest(sql, owner, readPlecoXml(XML), { importId: "check", fileName: "check.xml" }, dict, { at: Date.now() });
  const made = await writeChapter(sql, owner, dict, { title: "土坡笔记", chapterTitle: "第一章 土坡", text: TEXT });
  check("a chapter comes in, measured", made.chunks === chunks.length && made.known > made.rawKnown, `known ${made.known}, by the shared measure ${made.rawKnown}`);
  const id = made.id;
  check("the same chapter again is the same chapter", (await writeChapter(sql, owner, dict, { title: "土坡笔记", chapterTitle: "第一章 土坡", text: TEXT })).id === id);
  await refuses("another text under its name needs replace", writeChapter(sql, owner, dict, { title: "土坡笔记", chapterTitle: "第一章 土坡", text: TEXT + PARAS[0] }));
  const two = await writeChapter(sql, owner, dict, { title: "土坡笔记", chapterTitle: "第二章 山口", text: PARAS.slice(4).join("\n") });
  await refuses("no Chinese is refused", writeChapter(sql, owner, dict, { title: "x", chapterTitle: "y", text: "hello" }));

  // ------------------------------------------------------------ the agent's part
  const bare = await openChapter(sql, owner, dict, id);
  check("it can be read before anyone preps it", marked(bare, 3).length > 5 && !bare.state[1].has && bare.offered.join() === "1,3", `${bare.marks.length} words marked from the dictionary`);
  const brief = await chapterMaterial(sql, owner, dict, id);
  check("the brief has chunks, unknown words with counts, and likely names", brief.chunks.length === chunks.length && brief.unknown.length > 5 && brief.unknown.every((u) => u.count > 0) && brief.names.candidates.length > 0, brief.names.candidates.join("、"));
  const prep = await writePrep(sql, owner, dict, { id, model: "check", ...PREP });
  check("prep is kept and the must-words filed as a list", prep.must === 13 && !!prep.list && prep.list.list.includes("预习"), `${prep.list?.list}, left out: ${JSON.stringify(prep.list?.skipped)}`);
  const inDeck = async (w: string) => ((await sql`select 1 as x from chongfuxi_word where owner_email = ${owner} and word = ${w} and status = 'deck'`) as unknown[]).length > 0;
  check("the list puts nothing in the deck", !(await inDeck("瞳孔")));
  await writePrep(sql, owner, dict, { id, names: PREP.names });
  check("a part left out of prep stays", (await chapterMaterial(sql, owner, dict, id)).prep?.words.length === PREP.words.length);

  const c0 = chunks[0];
  const notes = await writeAnnotations(sql, owner, {
    id,
    annotations: [
      { chunkIndex: 0, quote: "莫出声", word: "莫", tier: "nice", kind: "dialect", gloss: "don't make a sound", note: "Southern 莫 for 别. Recognise it, don't deck it.", keep: false },
      { chunkIndex: 0, quote: "洛阳铲", tier: "must", kind: "plot", pinyin: "Luòyáng chǎn", gloss: "a tomb robber's probe", note: "Brings up a plug of soil.", keep: false },
      { chunkIndex: 0, quote: "不在这里的话", tier: "must", kind: "meaning", gloss: "?", keep: false },
      { chunkIndex: 99, quote: "莫", tier: "nice", kind: "dialect", gloss: "don't", keep: false },
    ],
  });
  check("annotations are taken, and those that don't fit reported", notes.written === 2 && notes.failed.length === 2, notes.failed.map((f) => f.why).join("; "));
  const v = await openChapter(sql, owner, dict, id);
  check("the text is whole under its highlights", chunks.every((c, i) => c === v.text[i][3]!.map((p) => p.map((s) => s.segs.map((x) => x.t).join("")).join("")).join("\n")));
  const word = (w: string) => v.marks.find((m) => m.word === w);
  check("the agent's note is the card", word("洛阳铲")?.gloss === "a tomb robber's probe" && word("洛阳铲")?.tier === "must" && word("莫")?.kind === "dialect");
  check("must-words the dictionary lacks are highlighted whole, and can't be decked", !!word("土夫子") && word("土夫子")!.addable === false && marked(v, 3).some((s) => s.t === "土夫子"));
  check("dialect is nice-tier and not to keep", word("伢子")?.tier === "nice" && word("伢子")?.keep === false && word("瞳孔")?.keep === true);
  check("names count as known and aren't highlighted", !v.marks.some((m) => m.word && PREP.names.includes(m.word)) && v.names.includes("顾三平"));
  check("a skipped word isn't highlighted", !word("哗啦"));
  const times = marked(v, 3).filter((s) => v.marks[s.m!].word === "吆喝" && !s.again).length;
  check("a word is highlighted where it first comes", times === 1);
  check("very common words count as known, and it says which", v.common.length > 0 && !v.common.includes("渗"), v.common.slice(0, 8).join("、"));
  check("the share rises for names and common words", v.known! > v.rawKnown, `${v.rawKnown} → ${v.known}`);
  if (!c0.includes("洛阳铲")) check("the first chunk has the words annotated", false);

  // ------------------------------------------------------------ the easy version, posted
  const hard = await writeLevels(sql, owner, dict, { id, chunks: chunks.map((text, index) => ({ index, level1: text })) });
  check("a rewrite as hard as the original is told so", hard.levels[0].kept && !hard.levels[0].fits && hard.levels[0].retry && hard.levels[0].tooHard.length > 0, `${hard.levels[0].known}: ${hard.levels[0].advice}`);
  const good = await writeLevels(sql, owner, dict, { id, chunks: chunks.map((text, index) => ({ index, level1: easy(text) })) });
  check("a nearer one takes its place", good.levels[0].kept && good.levels[0].known > hard.levels[0].known && good.levels[0].mustMissing.length === 0, `${good.levels[0].known}, band ${good.levels[0].band.min} to ${good.levels[0].band.max}`);
  const worse = await writeLevels(sql, owner, dict, { id, chunks: chunks.map((text, index) => ({ index, level1: text })) });
  check("a worse one doesn't, and three tries are the most", !worse.levels[0].kept && worse.levels[0].tries === 3 && !worse.levels[0].retry);
  const off = await writeLevels(sql, owner, dict, { id, chunks: [{ index: 42, level1: "你好" }, { index: 0, level1: "hello" }] });
  check("chunks that aren't there are reported", off.failed.length === 2 && off.levels.length === 0);
  const w = await openChapter(sql, owner, dict, id);
  check("the easy version lines up chunk for chunk, must-words highlighted", w.state[1].has && w.text.every((t) => t[1]) && marked(w, 1).some((s) => w.marks[s.m!].tier === "must"), `${w.state[1].known} known`);

  check("a name isn't cut across its end (顾三平和 as 顾三 and 平和)", !w.marks.some((m) => m.word === "平和"));

  // ------------------------------------------------------------ reading it
  await saveProgress(sql, owner, { id, level: 1, chunk: 1, read: [0, 1] });
  await saveProgress(sql, owner, { id, level: 3, chunk: 0, read: [0] });
  let p = (await openChapter(sql, owner, dict, id)).progress;
  check("each level keeps its own place", p[1]?.read.join() === "0,1" && p[1]?.chunk === 1 && p[3]?.read.join() === "0");
  await saveProgress(sql, owner, { id, level: 1, chunk: chunks.length - 1, read: chunks.map((_, i) => i), done: true });
  await saveProgress(sql, owner, { id, level: 1, chunk: chunks.length - 1, read: [], done: true });
  p = (await openChapter(sql, owner, dict, id)).progress;
  check("a level finished is finished once", !!p[1]?.doneAt && p[1]?.times === 1 && !p[3]?.doneAt);
  await saveProgress(sql, owner, { id, level: 1, chunk: 0, read: [0], again: true });
  p = (await openChapter(sql, owner, dict, id)).progress;
  check("read again, it counts from the top and keeps that it was finished once", p[1]?.read.join() === "0" && p[1]?.times === 1 && !p[1]?.doneAt);
  await savePrefs(sql, owner, { id, level: 3, mode: "pleasure" });
  const other = await openChapter(sql, owner, dict, two.id);
  check("level and mode are the book's", other.prefs.level === 3 && other.prefs.mode === "pleasure");
  check("the next chapter is named", (await openChapter(sql, owner, dict, id)).next?.id === two.id);

  // ------------------------------------------------------------ words
  await refuses("a word with no card can't go to the deck", actOnWord(sql, owner, dict, { id, word: "土夫子", action: "deck" }));
  await actOnWord(sql, owner, dict, { id, word: "瞳孔", action: "deck" });
  check("to the deck puts it in the deck", await inDeck("瞳孔"));
  const before = (await listBooks(sql, owner)).find((c) => c.id === two.id)!.known;
  await actOnWord(sql, owner, dict, { id, word: "节骨眼", action: "known" });
  await actOnWord(sql, owner, dict, { id, word: "吆喝", action: "bookOnly" });
  const later = await openChapter(sql, owner, dict, two.id);
  check("words settled in one chapter aren't highlighted in the next", !["瞳孔", "节骨眼", "吆喝"].some((x) => later.marks.some((m) => m.word === x)));
  check("and it counts them", later.known! > before!, `${before} → ${later.known}`);
  check("known in books stays out of the deck", !(await inDeck("节骨眼")));
  const here = await openChapter(sql, owner, dict, id);
  check("here they keep their highlight, as chosen", here.marks.find((m) => m.word === "吆喝")?.action === "bookOnly");
  await actOnWord(sql, owner, dict, { id, word: "节骨眼", action: null });
  check("a choice can be taken back", (await openChapter(sql, owner, dict, id)).marks.some((m) => m.word === "节骨眼"));

  // ------------------------------------------------------------ the easy version, by the app
  const real = globalThis.fetch;
  let calls = 0;
  let asked = "";
  process.env.CHONGFUXI_ANTHROPIC_API_KEY ||= "check";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const to = String(input instanceof Request ? input.url : input);
    if (!to.includes("api.anthropic.com")) return real(input, init);
    calls++;
    const sent = JSON.parse(String(init?.body ?? (input instanceof Request ? await input.text() : "{}"))) as { messages: Array<{ content: string }> };
    asked = sent.messages[0].content;
    const given = JSON.parse(asked.slice(asked.indexOf("<chunks>") + 8, asked.indexOf("</chunks>"))) as Array<{ index: number; text: string }>;
    // The first answer copies the original; the next is easy.
    const text = JSON.stringify({ chunks: given.map((c) => ({ index: c.index, text: calls === 1 ? c.text : easy(c.text) })) });
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "x", stop_reason: "end_turn", content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 } }), { headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  let step = await rewriteStep(sql, owner, dict, { id: two.id, write: 1 });
  check("the first try is asked again when it's too hard", !!step.next && step.next.tries === 1, step.advice ?? "");
  const t1 = step.known;
  let stood = false;
  while (step.next && calls < 9) {
    step = await rewriteStep(sql, owner, dict, { id: two.id, write: 1, step: step.next });
    stood ||= step.kept;
  }
  check("the next is told what was too hard, and stands", asked.includes("LAST TRY") && stood && step.known > t1 && step.missing.length === 0 && calls <= 3, `${calls} calls, ${t1} → ${step.known}`);
  globalThis.fetch = real;

  // ------------------------------------------------------------ the log, and clearing up
  const n = await recordActivity(sql, owner, [
    { at: Date.now(), screen: "books", act: "card", item: `chapter:${id}`, word: "渗" },
    { at: Date.now(), screen: "books", act: "", item: "x" },
  ] as Parameters<typeof recordActivity>[2]);
  check("what is done is recorded, and an empty one isn't", JSON.stringify(n).includes("1"), JSON.stringify(n));
  check("a word tapped shows at the chapter's end", (await openChapter(sql, owner, dict, id)).tapped.join() === "渗");
  check("and can be asked for", JSON.stringify(await activityOf(sql, owner, { word: "渗" })).includes("渗"));
  await deleteChapter(sql, owner, id);
  await refuses("a deleted chapter is gone", openChapter(sql, owner, dict, id));
  check("a word sent to the deck outlives it", await inDeck("瞳孔"));
  await deleteChapter(sql, owner, two.id);
  check("a book goes with its last chapter", (await listBooks(sql, owner)).length === 0);
}

async function clearUp() {
  const tables = (await sql`
    select table_name as name from information_schema.columns where table_schema = 'public' and column_name = 'owner_email' and table_name like 'chongfuxi%'
  `) as unknown as Array<{ name: string }>;
  // Tables that point at others go on a later pass.
  let left = tables.map((t) => t.name);
  for (let pass = 0; pass < 6 && left.length; pass++) {
    const again: string[] = [];
    for (const t of left)
      try {
        await sql.query(`delete from ${t} where owner_email = $1`, [owner]);
      } catch {
        again.push(t);
      }
    left = again;
  }
  if (left.length) console.log(`left behind in ${left.join(", ")}`);
}

main()
  .catch((e) => {
    failed++;
    console.error(e instanceof AgentError ? e.message : e);
  })
  .finally(async () => {
    await clearUp();
    console.log(failed ? `\n${failed} failed` : "\nall good");
    process.exit(failed ? 1 : 0);
  });
