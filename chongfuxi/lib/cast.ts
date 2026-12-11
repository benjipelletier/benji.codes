// Guessing the characters' names in a stretch of fiction, so a level doesn't
// count them as words to learn. 晋江 names only the leads (主角, 配角); the
// rest of the cast came out as single characters the deck lacks (裴, 涵, 顾 out
// of 裴涵 and 顾阳), about half of what chapter 1 seemed to hold unknown.
//
// A name here is a run of two or three characters, said three times or more
// (two for three characters), that starts with a surname, isn't a dictionary
// word and doesn't end on a grammar word (王说, 林的). A three-character run
// wins over its first two when it makes up most of their uses (裴子涵, not
// 裴子); the given name of a three-character one (子涵) and a doubled last
// character (涵涵) count too when said twice. Not perfect; good enough to stop
// casts reading as vocabulary.

/** Single-character surnames, the commonest few hundred. */
const SURNAMES = new Set(
  [..."王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔汤温康施文牛樊葛邢安齐易乔伍庞颜倪庄聂章鲁岳翟殷詹申欧耿关兰焦俞左柳甘祝包宁尚符舒阮柯纪梅童凌毕单季裴霍涂苗谷盛曲翁冉骆蓝路游辛靳管柴蒙鲍华喻祁蒲房滕屈饶解牟艾尤阳穆农司卓古吉缪简项连芦麦褚娄窦戚岑景党宫费卜冷晏席卫米柏宗瞿桂佟臧闵苟邬边卞姬师仇栾隋商刁沙荣巫寇桑郎甄丛仲虞敖巩佘池查麻苑迟邝官封谈匡鞠惠荆乐冀郁胥南班储栗燕楚鄢劳谌奚皮粟冼蔺楼盘满闻厉伊仝郜阚权帅屠豆朴盖练廉禹井祖漆巴丰支卿狄宣晋云扈晁芮阙浦戈伏鹿薄邸雍辜羊阿乌裘亓修邰赫杭况宿鲜逯隆茹诸慕玉银亢嵇哈湛宾戎勾茅於呼尉冶檀昝衡尧"],
);
const COMPOUND = ["欧阳", "司马", "上官", "诸葛", "东方", "皇甫", "尉迟", "公孙", "慕容", "令狐", "长孙", "宇文", "独孤", "南宫", "西门", "夏侯", "端木", "轩辕", "百里", "呼延"];
/** Characters a name doesn't end on: what follows a name in a sentence. */
const NOT_LAST = new Set([..."的了着过是在说道和与跟也就都又还把被给对向从不没很太更最一这那有为让叫看想要会能去来到上下里中个们吗呢吧啊呀哦哈么地得之而以及或后前外内边时"]);
const HAN = /^[㐀-鿿]+$/;

/** The text's likely names, most said first. `isWord` says whether a run is a dictionary word. */
export function guessNames(text: string, isWord: (w: string) => boolean, max = 40): string[] {
  const runs = text.match(/[㐀-鿿]+/g) ?? [];
  const count = new Map<string, number>();
  for (const r of runs) {
    const cs = [...r];
    for (let n = 2; n <= 4; n++)
      for (let i = 0; i + n <= cs.length; i++) {
        // Not where a word runs across its edge: 李箱 in 行李箱, 纪人 in 经纪人.
        if (i > 0 && isWord(cs[i - 1] + cs[i])) continue;
        if (i + n < cs.length && isWord(cs[i + n - 1] + cs[i + n])) continue;
        const s = cs.slice(i, i + n).join("");
        count.set(s, (count.get(s) ?? 0) + 1);
      }
  }
  const ok = (s: string) => {
    const cs = [...s];
    if (!HAN.test(s) || isWord(s) || NOT_LAST.has(cs.at(-1)!) || cs.slice(1).some((c) => "的了着是在说".includes(c))) return false;
    if (cs.every((c) => c === cs[0])) return false; // 哈哈哈
    // A character before a word, or a word and a character: 张照片, 车窗外, 龙大人.
    if (cs.length === 3 && (isWord(cs[1] + cs[2]) || isWord(cs[0] + cs[1]))) return false;
    return true;
  };
  const startsWithSurname = (s: string) => COMPOUND.some((c) => s.startsWith(c)) || SURNAMES.has([...s][0]);
  const names = new Map<string, number>();
  for (const [s, n] of count) {
    const len = [...s].length;
    if (len === 4 && !COMPOUND.some((c) => s.startsWith(c))) continue;
    if (!startsWithSurname(s) || !ok(s)) continue;
    if (len === 2 && n < 3) continue;
    if (len >= 3 && n < 2) continue;
    if (len === 2) {
      // 裴子 is the start of 裴子涵 when most of its uses are.
      const longer = [...count].filter(([t, m]) => [...t].length === 3 && t.startsWith(s) && m >= 2 && ok(t)).reduce((a, [, m]) => a + m, 0);
      if (longer >= n * 0.6) continue;
    }
    if (len === 3) {
      // 王小明 must be said about as often as its start, or it is 王小 + a word.
      const head = count.get([...s].slice(0, 2).join("")) ?? 0;
      if (n < head * 0.6 && !isWord([...s].slice(1).join(""))) {
        // The start is said far more on its own: it is the name.
        continue;
      }
    }
    names.set(s, n);
  }
  // Given names of three-character names (子涵), and a doubled last character (涵涵).
  for (const name of [...names.keys()]) {
    const cs = [...name];
    const given = cs.length === 3 && !COMPOUND.some((c) => name.startsWith(c)) ? cs.slice(1).join("") : null;
    if (given && (count.get(given) ?? 0) > names.get(name)! && ok(given)) names.set(given, count.get(given)! - names.get(name)!);
    const twice = cs.at(-1)! + cs.at(-1)!;
    if ((count.get(twice) ?? 0) >= 2 && ok(twice)) names.set(twice, count.get(twice)!);
  }
  return [...names].sort((a, b) => b[1] - a[1]).slice(0, max).map(([s]) => s);
}
