# Hanzillion (汉字llion)

A daily rare-answer Chinese word game at `benji.codes/hanzillion`, inspired by
Krillion (krillion.io) and not affiliated with it; the page footer says so.
Seven questions a day; the rarer a valid answer, the deeper the dig through six
writing-material layers, 纸 帛 竹简 石 青铜 甲骨 (10/25/40/60/80/100 points).
Each question has exactly one 甲骨 answer. A wrong, empty or unlisted answer
doesn't end the question: the page says why and the player tries again until
the 35 s timer runs out. Drawn on a 160x176 canvas with 4x4 Bayer dither, a
pseudo-3D shaft and extruded rotating glyphs.

## How a day gets to players

1. `scripts/gen.py` builds day files, `days/YYYY-MM-DD.json` (New York date),
   from open data (`scripts/fetch_data.sh` downloads it; `HZ_RAW` points at the
   folder). It never overwrites a day that exists, unless `--force`.
   The workflow `.github/workflows/hanzillion-days.yml` runs it every Monday
   and on demand, keeping 21 days ahead, and commits what's new.
2. `app/hanzillion/route.ts` serves `src/page.html` with today's file (New York
   date) in its `__DATA__` slot; the CDN copy lasts at most until midnight in
   New York. If the generator falls behind, it serves the latest earlier day.
   Day files are outside `public/`, so the site never serves a future day
   (but the repo is public, so they can be read on GitHub).
3. When a player finishes, the page posts to `/api/hanzillion/submit` and
   reads `/api/hanzillion/stats`. Both stay off (they answer `ok: false` / `n: 0`) until
   `HANZILLION_DATABASE_URL` is set: a Neon database added from Vercel's Storage tab with
   the prefix HANZILLION. The tables create themselves on first use (`ensureSchema` in
   `app/api/hanzillion/db.ts`).
   Env vars only reach a deployment built after they were added, so connect the
   database, then redeploy. Check with `/api/hanzillion/stats?date=YYYY-MM-DD`: it
   answers `{"n":0}` alone while the database is off.
   Submit re-scores answers from the day file and stores the total, how many
   chose each listed answer, and unlisted tries (a review queue).

## The questions

Slots, in order: words containing a character; characters containing a
component (IDS); a two-syllable homophone; things counted with a measure word
(条 只 张 把); a category (火锅, fruit, instruments, kitchen); a themed 成语;
a wildcard that rotates AABB / ABB / AA / ABAB. Seed lists walk in a fixed
hashed order, so any day can be rebuilt exactly. Day 0 is 2026-12-21.

Answer lists: every word that fits from 新华 ci/idioms, CC-CEDICT and jieba's
word list. Measure-word and category lists are hand-written in
`scripts/curated.py` (merged with CC-CEDICT's CL: classifier tags); this is
the step an LLM could extend later, with every proposal still checked against
the dictionaries. Hand-written words no dictionary knows are kept and printed
as "unchecked" by gen.py.

## Rarity and scores

- Layers: jieba corpus frequency. Tiers split the pool by share of total
  frequency mass, with rank caps, and a word can't sit shallower than its
  absolute count allows (≥1000 纸, ≥200 帛, ≥50 竹简, ≥10 石, else 青铜).
  `hzlib.tierize`.
- 甲骨: Krillion's rule, rare but findable: a real dictionary word (no names,
  slang or variants) made of everyday characters, seen 5–60 times in the corpus.
  `hzlib.pick_gem`.
- Score chart: until 30 people have played a day, an ESTIMATE. Each question's
  chance per layer (`est`: [miss, 纸 … 甲骨], picks in proportion to sqrt of
  frequency, 10% miss) is convolved over the seven questions into the chance
  of every total. It is labeled as an estimate on the page. After that, the
  real distribution from `/api/hanzillion/stats`.
- Tiers are fixed for a day once published (as in Krillion), so scores don't
  shift while people play. `hanzillion_answers` counts are for re-weighting
  later days.

## Third-party data

[chinese-xinhua](https://github.com/pwxcoo/chinese-xinhua) (words, idioms,
characters), [jieba](https://github.com/fxsjy/jieba)'s `dict.txt` (word
frequencies, MIT), [CC-CEDICT](https://cc-cedict.org) via the
[pycccedict](https://pypi.org/project/pycccedict/) package (glosses and
classifiers, CC BY-SA 4.0), [cjkvi-ids](https://github.com/cjkvi/cjkvi-ids)
(components), [pypinyin](https://github.com/mozillazg/python-pinyin) (MIT),
and [OpenCC](https://github.com/BYVoid/OpenCC)'s `TSCharacters.txt`
(Apache-2.0) for traditional input.

## Playtesting upcoming days

`python3 hanzillion/scripts/preview.py [FROM-DATE]` writes `hanzillion/preview/` (git-ignored): an `index.html` listing every day file with its seven questions, and one page per day. Open it straight from disk. Pages built this way carry `test: true` in their data, so they show 试玩 by the date, never submit results, keep their own localStorage keys (the real streak is untouched) and link to the next day. The live route never sets `test`.
