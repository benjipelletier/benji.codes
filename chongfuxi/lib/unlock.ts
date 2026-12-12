// Which words stand between the owner and a sentence.
//
// A word counts as readable if it is known, or if it splits entirely into
// words that are — 这个 is readable when 这 and 个 are, 孩子们 when 孩子 and 们
// are — with a trailing 儿 allowed (一点儿 reads as 一点 does). When a word
// isn't readable, the blame goes to the part that would actually be learnt:
// 孩子们 is blocked by 孩子. A word that doesn't break into words the app has
// heard of (约翰, most names) is blamed whole.
//
// A sentence is readable when nothing in it is blamed.
//
// Except a dictionary word that is vocabulary of its own: 黄金 is gold, not
// "yellow metal", and 大厦, 挣脱 the same, so knowing their characters isn't
// knowing them (the owner, bugs #14, #23, #24: sentences came up with words
// not in the deck). Such a word must be known itself, and is blamed whole. A
// word is see-through, and still reads by its parts, when its grammar sits
// where grammar goes (这个, 不是, 看完, 孩子们; see `seeThrough`), it is a
// number (二十), it repeats (看看, 高高兴兴), or it is a word already known
// with something added (准备好了).

/** Characters that make a word read by its parts: measure words, negation, aspect, pronoun-ish and function words, common complements. */
const SEE_THROUGH = new Set(
  "个一不是那这了们的得着过吗呢吧啊么点些种次位每几各很就真太也都还再只有没在到去来下上里好完对要想能会可儿起出回进开见住掉走给让被把从跟和与或而之其所以多少我你他她它您咱",
);
const NUMERAL = /^[零〇一二三四五六七八九十百千万亿两半第几]+$/u;

/**
 * A word of two characters, one a grammar word or numeral (成了, 吃的, 把手,
 * 下车): read from its parts, and too often two words side by side, so the
 * receipt never offers it (review.ts, `addable`).
 */
export function leansOnGrammar(word: string): boolean {
  const c = [...word];
  return c.length === 2 && c.some((x) => SEE_THROUGH.has(x) || NUMERAL.test(x));
}

/** Whether a word reads by its parts even though the dictionary lists it (see above). */
/**
 * The version of these rules. Raised whenever they change what is readable,
 * so every sentence is checked again once (`applyUnlockRules` in corpus.ts).
 * 2: grammar characters count only in their place (December 2026).
 */
export const UNLOCK_RULES = 2;

/** Measure words, and nouns of time counted like them (一个, 这种, 每天, 三次, 上周). */
const MEASURE = new Set("个次位种点些件本张只条天年月周块把双家句层场口岁分秒回遍趟样类部台辆套份片段节篇封首支杯瓶碗斤米声阵堆群批刻号人");
/** Before a measure word: numbers, which / every / each, last and next (上次, 下周). */
const COUNTS = new Set("一二三四五六七八九十百千万两几每各某半第上下");
/** Grammar after a word: aspect, plural, question and mood particles, 儿. */
const PARTICLE = new Set("了们着吗呢吧啊儿");
/** Results and directions after a verb (看完, 找到, 拿出, 记住, 走过, 听懂). */
const RESULT = new Set("完好到去来下上起出回进开见住掉走给懂错会过");
/** Everyday single-character verbs those results follow. */
const VERB = new Set(
  "看听找拿走跑买卖说讲问想做写读学吃喝带送回出进上下起过开关打放收搬拉推坐站住记认等抓接遇用穿脱洗换借还寄跳飞爬抬举扔摘挂贴挑选猜算数叫喊哭笑醒睡躺停留离传递交搞弄修改填装倒摆",
);
/** Places and things a word in 里 / 上 / 下 is simply in or on (手里, 街上, 楼下). */
const PLACE = new Set("手心家嘴眼头脸身屋房城村店街路车船楼山河海水天地桌床门");
/** Adverbs before 是 (也是, 都是, 却是). */
const BEFORE_SHI = new Set("也都还就只可却便正而真总倒才又");

/**
 * Whether a dictionary word still reads by its parts. Its grammar has to be
 * where grammar goes: 这 / 那 / 哪 or 不 / 没 in front, a number or 每 before
 * a measure word (一个, 三次), a particle at the end (看着, 孩子们), a result
 * after an everyday verb (看完, 拿出), an adverb before 是, 不 / 得 / 一 / 了
 * in the middle of three (看不懂, 看一看); or it is a number, a repeat, or a
 * known word with something added (准备好了). Idioms of four characters only
 * by those last three. It was any word holding any of a hundred common
 * characters anywhere, so 提要 (要), 一举一动 (一), 首都 (都), 厕所 (所),
 * 意见 (见) all read as known (the owner kept meeting sentences with words
 * they didn't know).
 */
export function seeThrough(word: string, known: ReadonlySet<string>): boolean {
  const c = [...word];
  const n = c.length;
  if (NUMERAL.test(word)) return true;
  if (new Set(c).size === 1 || (n === 4 && ((c[0] === c[1] && c[2] === c[3]) || (c[0] === c[2] && c[1] === c[3])))) return true;
  for (let k = 2; k < n; k++) if (known.has(c.slice(0, k).join("")) || known.has(c.slice(n - k).join(""))) return true;
  if (n > 3) return false;
  const [first, last] = [c[0], c[n - 1]];
  if ("这那哪不没".includes(first)) return true;
  if (COUNTS.has(first) && MEASURE.has(c[1])) return true;
  if (PARTICLE.has(last)) return true;
  if (RESULT.has(last) && VERB.has(first)) return true;
  if (last === "是" && BEFORE_SHI.has(first)) return true;
  if (n === 2 && "里上下".includes(last) && PLACE.has(first)) return true;
  return n === 3 && "不得一了".includes(c[1]);
}

/**
 * Whether a tapped word that isn't in the deck is vocabulary to learn whole
 * (支出, read from 支 + 出 only because 出 is in SEE_THROUGH) rather than a
 * known word with something added (孩子们: the tap is about 孩子). It must
 * be a dictionary word of two or more characters, hold no deck word of two
 * or more characters at either end, and not be made of SEE_THROUGH
 * characters and numerals alone (这个, 不是, 出来), which a tap mustn't lock
 * thousands of sentences over.
 */
export function learnWhole(word: string, deck: ReadonlySet<string>, headwords: ReadonlySet<string>, joinedByOwner = false): boolean {
  const c = [...word];
  if (c.length < 2 || deck.has(word) || !headwords.has(word)) return false;
  // A word the owner joined themselves is meant, however see-through (it only ever matches where it stands as one piece).
  if (!joinedByOwner && c.every((x) => SEE_THROUGH.has(x) || NUMERAL.test(x))) return false;
  for (let k = 2; k < c.length; k++) if (deck.has(c.slice(0, k).join("")) || deck.has(c.slice(c.length - k).join(""))) return false;
  return true;
}

export interface Unlock {
  /** The words to learn before this sentence can be read; empty when it can. */
  blockersOf(words: string[]): string[];
}

/**
 * @param known     words that count as known: the deck, and marked names
 * @param universe  every word the app has a row for, known or not — what a
 *                  word may be broken into when deciding whom to blame
 * @param headwords the dictionary's headwords: one of two or more characters
 *                  that isn't see-through must be known itself
 * @param whole     words the owner has shown aren't readable from their parts
 *                  (tapped in a forgotten sentence, 支出): see-through or not,
 *                  they must be known themselves
 */
export function makeUnlock(
  known: ReadonlySet<string>,
  universe: ReadonlySet<string>,
  headwords: ReadonlySet<string> = new Set(),
  whole: ReadonlySet<string> = new Set(),
): Unlock {
  /** Vocabulary of its own: not read by its parts, and blamed whole. */
  const opaque = (t: string) => [...t].length > 1 && (whole.has(t) || (headwords.has(t) && !seeThrough(t, known)));
  const readableMemo = new Map<string, boolean>();
  const readable = (t: string): boolean => {
    if (known.has(t)) return true;
    const hit = readableMemo.get(t);
    if (hit !== undefined) return hit;
    if (opaque(t)) {
      readableMemo.set(t, false);
      return false;
    }
    const chars = [...t];
    let ok = chars.length > 1 && chars[chars.length - 1] === "儿" && readable(chars.slice(0, -1).join(""));
    for (let k = 1; k < chars.length && !ok; k++) {
      ok = known.has(chars.slice(0, k).join("")) && readable(chars.slice(k).join(""));
    }
    readableMemo.set(t, ok);
    return ok;
  };

  const blameMemo = new Map<string, string[]>();
  const blame = (t: string): string[] => {
    if (universe.has(t) || opaque(t)) return [t];
    const hit = blameMemo.get(t);
    if (hit) return hit;
    // Fewest pieces drawn from the words there are rows for and the words
    // known; single characters always allowed, so there is always a split.
    const chars = [...t];
    const best: Array<string[] | null> = [[]];
    for (let i = 1; i <= chars.length; i++) {
      best[i] = null;
      for (let j = 0; j < i; j++) {
        const prev = best[j];
        if (!prev) continue;
        const piece = chars.slice(j, i).join("");
        if (i - j > 1 && !universe.has(piece) && !known.has(piece)) continue;
        if (!best[i] || prev.length + 1 < best[i]!.length) best[i] = [...prev, piece];
      }
    }
    const unknown = (best[chars.length] ?? [t]).filter((p) => !readable(p));
    const out = unknown.length && unknown.every((p) => universe.has(p)) ? unknown : [t];
    blameMemo.set(t, out);
    return out;
  };

  return {
    blockersOf(words) {
      const out = new Set<string>();
      for (const w of words) if (!readable(w)) for (const b of blame(w)) out.add(b);
      return [...out];
    },
  };
}
