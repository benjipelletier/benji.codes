"""Hanzillion answer banks: dictionaries, format builders, tiers and the estimated score model.

Everything here works offline from open data. The only step that would need a
paid service is proposing answers for meaning-based questions (a hot pot list,
things counted with 只); those come from CURATED in curated.py, which an LLM
step can extend later. Every proposed answer is kept only if a dictionary or the
frequency list knows it.
"""
import json, re, math, hashlib, os
from pypinyin import pinyin, lazy_pinyin, Style

R = os.environ.get('HZ_RAW', '/home/user/dl/raw/')
HAN = re.compile(r'^[\u4e00-\u9fff]+$')
TIERS = [10, 25, 40, 60, 80, 100]


def _load():
    jf = {}
    for line in open(R + 'jieba.txt', encoding='utf-8'):
        p = line.split()
        if len(p) >= 2:
            jf[p[0]] = max(jf.get(p[0], 0), int(p[1]))
    ci = {d['ci'] for d in json.load(open(R + 'ci.json'))}
    idi = {d['word'] for d in json.load(open(R + 'idiom.json'))}
    ced, cls, proper = {}, {}, set()
    for l in open(R + 'cedict.txt', encoding='utf-8'):
        if l.startswith('#'):
            continue
        m = re.match(r'(\S+) (\S+) \[([^\]]*)\] /(.*)/', l)
        if not m:
            continue
        s, defs = m.group(2), m.group(4)
        if not HAN.match(s):
            continue
        if not s in ced and not defs.startswith('variant of') and not defs.startswith('old variant'):
            ced[s] = defs.split('/')[0][:80]
        if m.group(3)[:1].isupper() or 'Japanese' in defs or 'surname' in defs:
            proper.add(s)
        for c in re.findall(r'CL:([^/]*)', defs):
            for x in c.split(','):
                cls.setdefault(x.split('[')[0].split('|')[-1], set()).add(s)
    chars = {d['word'] for d in json.load(open(R + 'word.json')) if len(d['word']) == 1}
    ids = {}
    for line in open(R + 'ids.txt', encoding='utf-8'):
        if line[:1] in '#;':
            continue
        p = line.rstrip('\n').split('\t')
        if len(p) >= 3:
            ids[p[1]] = re.sub(r'\[[^\]]*\]', '', p[2])
    ts = {}
    for line in open(R + 'TSCharacters.txt', encoding='utf-8'):
        if line.startswith('#'):
            continue
        p = line.rstrip('\n').split('\t')
        if len(p) >= 2 and len(p[0]) == 1:
            s = p[1].split()[0]
            if s != p[0]:
                ts[p[0]] = s
    return jf, ci, idi, ced, cls, chars, ids, ts, proper


JF, CI, IDI, CED, CLS, CHARS, IDS, TS, PROPER = _load()
PROPER -= {w for w in CED if w not in PROPER}  # no-op guard
# every word any of our sources knows; jieba alone counts only when it is common
WORDS = {w for w in CI | IDI | set(CED) if HAN.match(w)} | {w for w, f in JF.items() if f >= 100 and HAN.match(w)}
CF = {}
for w, f in JF.items():
    for c in set(w):
        CF[c] = CF.get(c, 0) + f
CRANK = {c: i for i, c in enumerate(sorted(CF, key=lambda c: -CF[c]))}


def everyday(w):
    """every character among the 3,000 most used"""
    return all(CRANK.get(c, 99999) < 3000 for c in w)


def known(w):
    return w in WORDS or JF.get(w, 0) > 0


def comps(c, seen=None):
    seen = seen or set()
    if c in seen:
        return set()
    seen.add(c)
    out = set()
    for x in IDS.get(c, c):
        if x == c or x in '⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻':
            continue
        out.add(x)
        out |= comps(x, seen)
    return out


def freq(w, kind):
    return CF.get(w, 0) if kind == 'char' else JF.get(w, 0)


def abs_tier(f):
    """Absolute word-frequency bands from jieba's counts, so a literary idiom with a
    count of 7 can't land in a shallow layer just because its pool is full of rarer ones."""
    return 0 if f >= 1000 else 1 if f >= 200 else 2 if f >= 50 else 3 if f >= 10 else 4


def tierize(pool, kind, fixed=None):
    """Tiers 0..4 by share of frequency mass, then capped by rank, then pushed deeper by the
    absolute bands for words. `fixed` holds hand-set tiers that win."""
    s = sorted(pool, key=lambda w: -freq(w, kind))
    m = [math.sqrt(freq(w, kind)) for w in s]
    tot = sum(m) or 1
    cut = [.45, .70, .85, .94, 1.01]
    out, acc = {}, 0
    for w, x in zip(s, m):
        out[w] = next(i for i, c in enumerate(cut) if acc / tot < c) if x > 0 else 4
        acc += x
    caps = [.04, .12, .30, .55]
    n = len(s)
    for i, w in enumerate(s):
        for t, c in enumerate(caps):
            if out[w] <= t and i / n >= c:
                out[w] = t + 1
        if kind != 'char':
            out[w] = max(out[w], abs_tier(freq(w, kind)))
    for w, t in (fixed or {}).items():
        out[w] = t
    return out


def weight(w, kind):
    """How likely a player is to reach for this answer, for the estimated score chart:
    square root of its frequency, so common answers dominate but rare ones still get picked.
    Answers no corpus has seen get a small floor if the dictionary has a gloss for them."""
    f = freq(w, kind)
    if f > 0:
        return math.sqrt(f)
    return .3 if w in CED else .05


MISS = .10  # share of players who end a question with nothing, before real data exists


def estimate(tiers, kind):
    """Probability of each outcome for one question: [miss, 纸, 帛, 竹简, 石, 青铜, 甲骨]."""
    tw = [0.0] * 6
    for w, t in tiers.items():
        tw[t] += weight(w, kind)
    s = sum(tw) or 1
    return [MISS] + [round((1 - MISS) * x / s, 5) for x in tw]


def h(s):
    return int(hashlib.sha256(s.encode()).hexdigest(), 16)


def pick_gem(tiers, kind, salt, prefer=None):
    """The one 甲骨 answer. Krillion's rule: rare, but something at least a few players get.
    So: a dictionary word with a gloss, seen a few times in the corpus but not often."""
    if prefer and prefer in tiers:
        return prefer
    if kind == 'char':
        stages = [[w for w, t in tiers.items() if t >= 2 and 1200 <= CRANK.get(w, 99999) < 3500],
                  [w for w, t in tiers.items() if t >= 1 and CRANK.get(w, 99999) < 3500]]
    else:
        def plain(w):
            g = CED.get(w, '')
            return g and w not in PROPER and not re.search(r'\(Tw\)|slang|variant|abbr', g)
        stages = [[w for w, t in tiers.items() if t >= 3 and plain(w) and everyday(w) and 5 <= freq(w, kind) <= 60],
                  [w for w, t in tiers.items() if t >= 2 and plain(w) and everyday(w) and 3 <= freq(w, kind) <= 200],
                  [w for w, t in tiers.items() if plain(w) and everyday(w)]]
    c = next((x for x in stages if x), None)
    if not c:
        c = [w for w, t in tiers.items() if t >= 3] or list(tiers)
    c.sort()
    return c[h(salt) % len(c)]


def py(w):
    return ' '.join(x[0] for x in pinyin(w, style=Style.TONE))


def make_round(key, zh, pyh, en, kind, tiers, gem, source, glyph=None):
    tiers = dict(tiers)
    tiers[gem] = 5
    est = estimate(tiers, kind)
    groups = [[w for w, t in tiers.items() if t == i] for i in range(6)]
    for g in groups:
        g.sort(key=lambda w: (-freq(w, kind), w))
    return dict(key=key, glyph=glyph or key, zh=zh, py=pyh, en=en, kind=kind, bone=gem, note=source,
                tiers=[','.join(g) for g in groups], pinyin={w: py(w) for g in groups for w in g}, est=est)  # compacted per day by compact_pinyin


def ts_for(rounds):
    need = set(''.join(w for r in rounds for t in r['tiers'] for w in t.split(',')))
    return ''.join(k + v for k, v in TS.items() if v in need)


def compact_pinyin(rounds):
    """Pinyin is most of a day's size. Keep one reading per character for the
    whole day (its most common one in the day's words) and list only the words
    whose pinyin differs from reading their characters one by one."""
    from collections import Counter
    votes = {}
    for r in rounds:
        for w, p in r['pinyin'].items():
            syl = p.split(' ')
            if len(syl) == len(w):
                for c, x in zip(w, syl):
                    votes.setdefault(c, Counter())[x] += 1
    pyc = {c: v.most_common(1)[0][0] for c, v in votes.items()}
    for r in rounds:
        r['pyx'] = {w: p for w, p in r.pop('pinyin').items() if p != ' '.join(pyc.get(c, '') for c in w)}
    return pyc
