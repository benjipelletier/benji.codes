"""Build Hanzillion days.

    python3 -I gen.py OUT_DIR FIRST_DATE DAYS [--force]
    python3 -I gen.py OUT_DIR --ahead N        # today (New York) through N days ahead

A day that already has a file is left alone unless --force is given, so a day
people may already have played never changes under them.

Each day has seven questions, one from each slot, and the seventh slot is a
wildcard that changes format. Slot parameters walk through fixed seed lists, so
a day can be rebuilt exactly. Day 0 (2026-12-21) keeps the sample day's questions.
"""
import sys, os, json, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hzlib import *
import curated as C

EPOCH = datetime.date(2026, 12, 21)
CN_NUM = '一二三四五六七八九十百千万'
# seed lists, each walked in a fixed shuffled order
CONTAINS = list('心人天大水火山风花月日手口头生气光金白春开不一中家国力明长老多高下上小心道情和')
CONTAINS = list(dict.fromkeys(CONTAINS))
COMPONENT = [('木', '木', 'tree'), ('氵', '水', 'water'), ('口', '口', 'mouth'), ('日', '日', 'sun'), ('女', '女', 'woman'), ('火', '火', 'fire'),
             ('土', '土', 'earth'), ('忄', '心', 'heart'), ('讠', '言', 'speech'), ('钅', '金', 'metal'), ('目', '目', 'eye'), ('石', '石', 'stone'),
             ('虫', '虫', 'insect'), ('鱼', '鱼', 'fish'), ('鸟', '鸟', 'bird'), ('马', '马', 'horse'), ('艹', '草', 'grass'), ('月', '月', 'moon or flesh'),
             ('扌', '手', 'hand'), ('王', '王', 'king or jade'), ('禾', '禾', 'grain'), ('竹', '竹', 'bamboo'), ('米', '米', 'rice'), ('纟', '丝', 'silk')]
ANIMALS = set('马牛羊虎龙蛇鸡狗犬猪豕鼠兔猴猿鱼鸟鹤鹰燕雀鸦鸭鹅鹿狼狐熊豹狮蛙蝉蚁蜂蝶虫蚕鳖龟凤麟驴骡鹊鸿雁鹏鹦鹉蚌鹬蛟螳螂蜻蝗鸳鸯貂獐麋豺貉骥驹蛛蚓蝇鸠鸥鲸')
IDIOM_THEMES = [
    ('动物', 'dòngwù', 'an animal', ANIMALS),
    ('数字', 'shùzì', 'a number', set(CN_NUM + '两半')),
    ('身体部位', 'shēntǐ bùwèi', 'a body part', set('手脚足头首目眼耳口鼻舌牙齿心肝胆肠肺骨血面脸眉发背腰腹肩臂指掌')),
    ('颜色', 'yánsè', 'a colour', set('红赤朱丹白黑乌青绿碧黄金紫蓝苍素')),
    ('自然', 'zìrán', 'something from nature: wind, rain, mountains, water and the like', set('风雨雪霜云雷电山水河江海湖天地日月星花草木石')),
]
MEASURES = ['条', '只', '张', '把']
WILD = ['AABB', 'ABB', 'AA', 'ABAB']


def order(seq, salt):
    return sorted(seq, key=lambda x: h(salt + str(x)))


def pool_contains(c):
    return [w for w in WORDS if c in w and 2 <= len(w) <= 4]


def pool_component(comp):
    return [c for c in CHARS if c != comp and comp in comps(c) and (c in CF or c in CED)]


SYL = {}
for w in WORDS:
    if len(w) == 2:
        SYL.setdefault(tuple(lazy_pinyin(w)), []).append(w)
HOMOS = sorted([k for k, v in SYL.items() if 15 <= len(v) <= 250 and sum(JF.get(w, 0) > 50 for w in v) >= 4])


def slot_contains(n):
    c = '心' if n == 0 else order([x for x in CONTAINS if x != '心'], 'contains')[(n - 1) % (len(CONTAINS) - 1)]
    p = pool_contains(c)
    t = tierize(p, 'word')
    gem = pick_gem(t, 'word', 'c%d' % n, )
    g = {'心': 'heart'}.get(c)
    return make_round(c, '带「%s」的词' % c, 'dài %s de cí' % py(c), 'Any word with %s in it' % c, 'word', t, gem, 'dictionary', c)


def slot_component(n):
    comp, glyph, en = order(COMPONENT, 'component')[n % len(COMPONENT)] if n else COMPONENT[0]
    p = pool_component(comp)
    t = tierize(p, 'char')
    gem = pick_gem(t, 'char', 'k%d' % n, )
    return make_round(glyph, '含「%s」的字' % comp, 'hán %s de zì' % py(glyph), 'One character with %s (%s) inside it' % (comp, en), 'char', t, gem, 'components', glyph)


def slot_homophone(n):
    a, b = ('shi', 'shi') if n == 0 else order([x for x in HOMOS if x != ('shi', 'shi')], 'homo')[(n - 1) % (len(HOMOS) - 1)]
    p = SYL[(a, b)]
    t = tierize(p, 'word')
    gem = pick_gem(t, 'word', 'h%d' % n)
    return make_round(a + b, '读作 %s %s 的词' % (a, b), 'dú zuò %s %s de cí' % (a, b), 'A two-character word read %s %s, in any tones' % (a, b), 'word', t, gem, 'pinyin', p[0][0] if n else '是')


def from_spec(spec):
    """hand-set nested tiers, or a flat list tiered by frequency; drop words no source knows"""
    if 'tiers' in spec:
        fixed = {}
        for i, g in enumerate(spec['tiers']):
            for w in g:
                fixed.setdefault(w, i)  # hand-checked, so kept; unknown ones are listed for review
        return fixed, [w for g in spec['tiers'] for w in g if not known(w)]
    ok = [w for w in dict.fromkeys(spec['flat']) if known(w) or everyday(w)]
    return tierize(ok, 'word'), [w for w in spec['flat'] if not (known(w) or everyday(w))]


def slot_measure(n):
    cl = MEASURES[n % len(MEASURES)]
    spec = C.MEASURE[cl]
    t, dropped = from_spec(spec)
    for w in CLS.get(cl, ()):
        if w not in t:
            t[w] = abs_tier(JF.get(w, 0))
    gem = pick_gem(t, 'word', 'm%d' % n, )
    return make_round(cl, '能用「%s」来数的东西' % cl, 'néng yòng %s lái shǔ de dōngxi' % py(cl), 'Something you count with the measure word %s' % cl, 'word', t, gem, 'CC-CEDICT measure words plus an LLM-proposed list'), dropped


def slot_category(n):
    spec = C.CATEGORIES[n % len(C.CATEGORIES)]
    t, dropped = from_spec(spec)
    gem = pick_gem(t, 'word', 'g%d' % n, prefer=spec.get('gem'))
    return make_round(spec['key'], spec['zh'], spec['py'], spec['en'], 'word', t, gem, 'LLM-proposed, dictionary-checked', spec['glyph']), dropped


def slot_idiom(n):
    zh, pyh, en, chars = IDIOM_THEMES[n % len(IDIOM_THEMES)]
    p = [w for w in IDI if len(w) == 4 and HAN.match(w) and any(c in chars for c in w)]
    t = tierize(p, 'word')
    gem = pick_gem(t, 'word', 'i%d' % n, )
    return make_round('成', '带%s的成语' % zh, 'dài %s de chéngyǔ' % pyh, 'A four-character idiom with %s in it' % en, 'word', t, gem, 'idioms', '成')


def slot_wild(n):
    k = WILD[n % len(WILD)]
    if k == 'AABB':
        p = [w for w in WORDS if len(w) == 4 and w[0] == w[1] and w[2] == w[3] and w[0] != w[2]]
        zh, en, ex = 'AABB 叠词', 'an AABB word like 高高兴兴', '叠'
    elif k == 'ABB':
        p = [w for w in WORDS if len(w) == 3 and w[1] == w[2] and w[0] != w[1]]
        zh, en, ex = 'ABB 叠词', 'an ABB word like 红彤彤', '叠'
    elif k == 'AA':
        p = [w for w in WORDS if len(w) == 2 and w[0] == w[1]]
        zh, en, ex = 'AA 叠字词', 'a doubled word like 妈妈 or 天天', '叠'
    else:
        p = [w for w in WORDS if len(w) == 4 and w[0] == w[2] and w[1] == w[3] and w[0] != w[1]]
        zh, en, ex = 'ABAB 叠词', 'an ABAB word like 研究研究', '叠'
    t = tierize(p, 'word')
    gem = pick_gem(t, 'word', 'w%d' % n, )
    return make_round(k, '今日百变：' + zh, 'jīnrì bǎibiàn: ' + zh.split()[0] + ' ' + py(zh.split()[1]).replace(' ', ''), 'Wildcard: ' + en, 'word', t, gem, 'dictionary', ex)


def build_day(d):
    n = (d - EPOCH).days
    dropped = []
    m, dm = slot_measure(n)
    c, dc = slot_category(n)
    dropped += dm + dc
    rounds = [slot_contains(n), slot_component(n), slot_homophone(n), m, c, slot_idiom(n), slot_wild(n)]
    # simple rules the page can check, to tell a player why an answer can't count
    rounds[0]['must'] = rounds[0]['key']
    rounds[5]['len'] = 4
    rounds[5]['anyof'] = ''.join(sorted(IDIOM_THEMES[n % len(IDIOM_THEMES)][3]))
    rounds[6]['pat'] = rounds[6]['key']
    ts = ts_for(rounds)
    return dict(date=d.isoformat(), n=n, rounds=rounds, ts=ts, pyc=compact_pinyin(rounds)), dropped


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != '--force']
    force = '--force' in sys.argv
    out = args[0]
    if args[1] == '--ahead':
        from zoneinfo import ZoneInfo
        first = datetime.datetime.now(ZoneInfo('America/New_York')).date()
        days = int(args[2]) + 1
    else:
        first, days = datetime.date.fromisoformat(args[1]), int(args[2])
    os.makedirs(out, exist_ok=True)
    for i in range(days):
        d = first + datetime.timedelta(days=i)
        path = os.path.join(out, d.isoformat() + '.json')
        if os.path.exists(path) and not force:
            print(d, 'kept', file=sys.stderr)
            continue
        day, dropped = build_day(d)
        s = json.dumps(day, ensure_ascii=False, separators=(',', ':'))
        open(path, 'w').write(s)
        sizes = [sum(1 for t in r['tiers'] for w in t.split(',') if w) for r in day['rounds']]
        print(d, len(s.encode()) // 1024, 'KB', [r['zh'] for r in day['rounds']], sizes, 'gems', [r['bone'] for r in day['rounds']], 'unchecked', dropped[:6], file=sys.stderr)
