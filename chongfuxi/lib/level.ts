// The owner's Mandarin level, from the words they know (the owner: "a
// tiering system that shows my general Mandarin level with milestones. It
// should estimate a CEFR level (A1 to C2) and also give each tier and
// milestone our own quirky names, all based on the vocab I know in the app").
//
// Known means a deck word not suspended, as everywhere else. The yardstick is
// the HSK 3.0 standard (GF0025-2021), whose word lists Pleco files every word
// under: each level's vocabulary, cumulative, 500 / 1,272 / 2,245 / 3,245 /
// 4,316 / 5,456 / 11,092. CEFR has no official Chinese alignment; these are
// the ones commonly given (HSK 3.0 1 ≈ A1, 2 ≈ A2, 3–4 ≈ B1, 5 ≈ B2, 6 ≈ C1,
// 7–9 ≈ C2). Two things place a tier, and the lower wins:
//   size   how many words are known, against the tier's word count
//   core   the share of HSK 3.0's words up to the tier's level that are known
//          (CORE_SHARE): 3,000 words from dramas without the everyday core
//          isn't B1
// Words only: listening, speaking and grammar aren't measured, and the page
// says so. The names follow a chicken from egg to phoenix, for 笨鸡 (Benji),
// the owner's name in the app; 山鸡变凤凰 is the pheasant that becomes one.

/** The share of HSK 3.0's words, up to a tier's level, that must be known to hold it. */
export const CORE_SHARE = 0.85;

/** HSK 3.0's levels, as Pleco's lists name them ("HSK 3.0/Level 7-9"). */
export const HSK3 = ["1", "2", "3", "4", "5", "6", "7-9"] as const;
/** Each HSK 3.0 level's new words in the standard; the lists may differ by a few. */
export const HSK3_WORDS = [500, 772, 973, 1000, 1071, 1140, 5636];

export type Cefr = "Pre-A1" | "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export interface Band {
  cefr: Cefr;
  zh: string;
  pinyin: string;
  en: string;
  /** What the level means in plain words. */
  can: string;
}

export interface Tier {
  /** Index into BANDS. */
  band: number;
  zh: string;
  pinyin: string;
  en: string;
  /** One line of flavour. */
  line: string;
  /** Words known to reach it. */
  words: number;
  /** HSK 3.0 levels 1 to this (1–7, 7 being 7–9) whose words must be CORE_SHARE known; null for none. */
  core: number | null;
}

export const BANDS: Band[] = [
  { cefr: "Pre-A1", zh: "蛋", pinyin: "dàn", en: "Egg", can: "First words: greetings, numbers, yes and no." },
  { cefr: "A1", zh: "小鸡", pinyin: "xiǎojī", en: "Chick", can: "Simple phrases about yourself, family, shopping and time." },
  { cefr: "A2", zh: "半大鸡", pinyin: "bàndàjī", en: "Pullet", can: "Everyday exchanges: plans, likes, what happened." },
  { cefr: "B1", zh: "大公鸡", pinyin: "dà gōngjī", en: "Rooster", can: "Work, travel and simple stories; your opinion, plainly." },
  { cefr: "B2", zh: "斗鸡", pinyin: "dòujī", en: "Fighting Rooster", can: "News, arguments and longer reads; dramas with effort." },
  { cefr: "C1", zh: "金鸡", pinyin: "jīnjī", en: "Golden Rooster", can: "Novels, nuance and idioms; almost any topic." },
  { cefr: "C2", zh: "凤凰", pinyin: "fènghuáng", en: "Phoenix", can: "Near-native reading: literature, wordplay, the lot." },
];

export const TIERS: Tier[] = [
  { band: 0, zh: "生鸡蛋", pinyin: "shēng jīdàn", en: "Raw Egg", line: "Something's stirring in there.", words: 0, core: null },
  { band: 0, zh: "茶叶蛋", pinyin: "cháyèdàn", en: "Tea Egg", line: "Steeping in the basics: 你好, 谢谢, 多少钱.", words: 150, core: null },
  { band: 0, zh: "破壳", pinyin: "pò ké", en: "Cracking Out", line: "The first words are pecking through the shell.", words: 300, core: null },
  { band: 1, zh: "毛茸茸", pinyin: "máoróngróng", en: "Fluffball", line: "Greetings, numbers, family: the basics, fluffed.", words: 500, core: 1 },
  { band: 1, zh: "叽叽喳喳", pinyin: "jījizhāzhā", en: "Chatterbox", line: "Short sentences, and lots of them.", words: 750, core: 1 },
  { band: 1, zh: "摇摇摆摆", pinyin: "yáoyáobǎibǎi", en: "Wobbly Walker", line: "Getting around: shops, directions, the time.", words: 1000, core: 1 },
  { band: 2, zh: "啄米", pinyin: "zhuó mǐ", en: "Rice Pecker", line: "Picking up everyday Chinese grain by grain.", words: 1272, core: 2 },
  { band: 2, zh: "扑腾", pinyin: "pūteng", en: "Wing Flapper", line: "Plans, likes, and what happened yesterday.", words: 1600, core: 2 },
  { band: 2, zh: "鸡飞狗跳", pinyin: "jīfēigǒutiào", en: "Barnyard Chaos", line: "A lot going on, most of it understood.", words: 1900, core: 2 },
  { band: 3, zh: "走地鸡", pinyin: "zǒudìjī", en: "Free-Ranger", line: "Out and about: travel, work, simple stories.", words: 2245, core: 3 },
  { band: 3, zh: "鸡毛蒜皮", pinyin: "jīmáosuànpí", en: "Small-Talk Specialist", line: "The little things people actually talk about.", words: 2745, core: 3 },
  { band: 3, zh: "打鸣", pinyin: "dǎmíng", en: "First Crow", line: "Opinions, out loud. HSK 4 in hand.", words: 3245, core: 4 },
  { band: 4, zh: "上场", pinyin: "shàngchǎng", en: "Into the Ring", line: "News, arguments, longer reads.", words: 4316, core: 5 },
  { band: 4, zh: "闻鸡起舞", pinyin: "wénjīqǐwǔ", en: "Dawn Drillmaster", line: "Up at cockcrow to practise, as the idiom has it.", words: 4700, core: 5 },
  { band: 4, zh: "一鸣惊人", pinyin: "yīmíngjīngrén", en: "Showstopper", line: "One crow and the room turns round.", words: 5100, core: 5 },
  { band: 5, zh: "鹤立鸡群", pinyin: "hèlìjīqún", en: "Crane Among Chickens", line: "Standing out: novels, nuance, idioms.", words: 5456, core: 6 },
  { band: 5, zh: "金鸡独立", pinyin: "jīnjī dúlì", en: "One-Legged Master", line: "Balanced on any topic, kung fu style.", words: 7000, core: 6 },
  { band: 5, zh: "金鸡报晓", pinyin: "jīnjī bàoxiǎo", en: "Golden Herald", line: "Specialist talk, announced with ease.", words: 9000, core: 6 },
  { band: 6, zh: "山鸡变凤凰", pinyin: "shānjī biàn fènghuáng", en: "Pheasant to Phoenix", line: "The pheasant becomes a phoenix.", words: 11092, core: 7 },
  { band: 6, zh: "浴火重生", pinyin: "yùhuǒ chóngshēng", en: "Reborn in Flame", line: "Literature, wordplay, the lot.", words: 14000, core: 7 },
  { band: 6, zh: "凤毛麟角", pinyin: "fèngmáolínjiǎo", en: "Rare as Phoenix Feathers", line: "Few learners ever get here.", words: 18000, core: 7 },
];

/** A named milestone: a count of words, or HSK 3.0's core up to a level. */
export interface Named {
  kind: "count" | "core";
  key: string;
  zh: string;
  pinyin: string;
  en: string;
  line: string;
  /** Words known (count), or the HSK 3.0 level whose core it is (core, 1–7). */
  at: number;
}

export const COUNT_MILESTONES: Named[] = [
  { kind: "count", key: "100", at: 100, zh: "一百分", pinyin: "yìbǎi fēn", en: "Full Marks", line: "A hundred words, a perfect score." },
  { kind: "count", key: "250", at: 250, zh: "二百五", pinyin: "èrbǎiwǔ", en: "The Two-Fifty", line: "Slang for a fool. Not you, though." },
  { kind: "count", key: "520", at: 520, zh: "我爱你", pinyin: "wǒ ài nǐ", en: "Five-Two-Oh", line: "五二零 sounds like 我爱你." },
  { kind: "count", key: "666", at: 666, zh: "六六六", pinyin: "liùliùliù", en: "Six-Six-Six", line: "Online slang for “nailed it”." },
  { kind: "count", key: "1000", at: 1000, zh: "千里之行", pinyin: "qiānlǐ zhī xíng", en: "Thousand-Li Journey", line: "千里之行，始于足下: it starts with one step." },
  { kind: "count", key: "1314", at: 1314, zh: "一生一世", pinyin: "yīshēng yīshì", en: "For Life", line: "一三一四 sounds like 一生一世." },
  { kind: "count", key: "2000", at: 2000, zh: "千锤百炼", pinyin: "qiānchuíbǎiliàn", en: "Tempered Steel", line: "Hammered a thousand times. Twice." },
  { kind: "count", key: "3000", at: 3000, zh: "弱水三千", pinyin: "ruòshuǐ sānqiān", en: "Three Thousand Waters", line: "弱水三千，只取一瓢饮: you took them all." },
  { kind: "count", key: "5000", at: 5000, zh: "上下五千年", pinyin: "shàngxià wǔqiān nián", en: "Five Thousand Years", line: "A word for every year of history." },
  { kind: "count", key: "8888", at: 8888, zh: "发发发发", pinyin: "fāfāfāfā", en: "Fortune ×4", line: "八 sounds like 发: four times the luck." },
  { kind: "count", key: "10000", at: 10000, zh: "万事如意", pinyin: "wànshì rúyì", en: "Ten Thousand Wishes", line: "Ten thousand words, and may all go as you wish." },
];

export const CORE_MILESTONES: Named[] = [
  { kind: "core", key: "1", at: 1, zh: "一级棒", pinyin: "yī jí bàng", en: "Top Notch", line: "HSK 1's core in hand. 一级 is level one, too." },
  { kind: "core", key: "2", at: 2, zh: "二话不说", pinyin: "èrhuà bù shuō", en: "No Second Word", line: "HSK 1–2's core in hand, no questions asked." },
  { kind: "core", key: "3", at: 3, zh: "三生有幸", pinyin: "sānshēng yǒuxìng", en: "Thrice Blessed", line: "HSK 1–3's core in hand." },
  { kind: "core", key: "4", at: 4, zh: "四平八稳", pinyin: "sìpíng bāwěn", en: "Steady as Four", line: "HSK 1–4's core in hand, steady on every side." },
  { kind: "core", key: "5", at: 5, zh: "五体投地", pinyin: "wǔtǐ tóudì", en: "Five-Point Bow", line: "HSK 1–5's core in hand. We bow." },
  { kind: "core", key: "6", at: 6, zh: "六六大顺", pinyin: "liùliù dàshùn", en: "Lucky Sixes", line: "HSK 1–6's core in hand: all smooth from here." },
  { kind: "core", key: "7", at: 7, zh: "九九归一", pinyin: "jiǔjiǔ guīyī", en: "Nine Nines", line: "All of HSK 3.0's core, 7–9 included." },
];

/** HSK 3.0's words at one level: how many, and how many known. */
export interface HskCount {
  level: (typeof HSK3)[number];
  total: number;
  known: number;
}

/** The share of HSK 3.0's words at levels 1 to `n` that are known; null with no lists to measure by. */
export function coreShare(hsk: HskCount[], n: number): number | null {
  let total = 0;
  let known = 0;
  for (const h of hsk) {
    if (HSK3.indexOf(h.level) < n) {
      total += h.total;
      known += h.known;
    }
  }
  return total ? known / total : null;
}

const holds = (hsk: HskCount[], core: number | null) => {
  if (core === null) return true;
  const share = coreShare(hsk, core);
  return share === null || share >= CORE_SHARE;
};

export interface Placement {
  /** The tier held: the highest whose words are known and whose core, and every lower tier's, holds. */
  tier: number;
  /** The tier the count of words alone would give. */
  bySize: number;
  /** When the core holds the tier back: the HSK 3.0 level (1–7) whose core falls short. */
  heldAt: number | null;
}

export function place(known: number, hsk: HskCount[]): Placement {
  let bySize = 0;
  TIERS.forEach((t, i) => {
    if (known >= t.words) bySize = i;
  });
  let tier = 0;
  for (let i = 1; i <= bySize && holds(hsk, TIERS[i].core); i++) tier = i;
  return { tier, bySize, heldAt: tier < bySize ? TIERS[tier + 1].core : null };
}

/** The named milestones reached now, by key ("tier:9", "count:1000", "core:3"). */
export function reachedNow(known: number, hsk: HskCount[]): string[] {
  const { tier } = place(known, hsk);
  const out: string[] = [];
  for (let i = 1; i <= tier; i++) out.push(`tier:${i}`);
  for (const m of COUNT_MILESTONES) if (known >= m.at) out.push(`count:${m.key}`);
  for (const m of CORE_MILESTONES) if (coreHeld(hsk, m.at)) out.push(`core:${m.key}`);
  return out;
}

/** HSK 3.0's core up to level `n` held: the level has words on the lists, and CORE_SHARE of 1 to `n` are known. */
export function coreHeld(hsk: HskCount[], n: number): boolean {
  const share = coreShare(hsk, n);
  return Boolean(hsk[n - 1]?.total) && share !== null && share >= CORE_SHARE;
}

/** "B1" and its third: 1, 2 or 3 (Pre-A1 counts its thirds too). */
export function cefrOf(tier: number): { cefr: Cefr; step: number } {
  const band = TIERS[tier].band;
  return { cefr: BANDS[band].cefr, step: tier - TIERS.findIndex((t) => t.band === band) + 1 };
}

/** "HSK 1–3", "HSK 1", "HSK 1–7-9" read as "all of HSK 3.0". */
export function coreLabel(n: number): string {
  if (n >= 7) return "HSK 3.0 1–9";
  return n === 1 ? "HSK 1" : `HSK 1–${n}`;
}
