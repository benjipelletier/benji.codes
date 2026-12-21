# Hanzillion (汉字llion)

A daily rare-answer Chinese word game at `benji.codes/hanzillion`. Seven
questions, one answer each; the rarer the answer, the deeper the dig, through
six writing-material layers: 纸 帛 竹简 石 青铜 甲骨 (one hand-picked 甲骨 per
question). Drawn on a 160x176 canvas with 4x4 Bayer dither, pseudo-3D shaft,
extruded rotating glyphs.

- `index.html` is the built page that `app/hanzillion/route.ts` serves.
- `src/page.html` is the template (`__DATA__` placeholder), `src/data.json` the
  answer banks. Rebuild `index.html` by replacing `__DATA__` in the template
  with the JSON.
- `scripts/build.py` regenerates `data.json` from open data (paths inside point
  at a local download folder).
- Sample day only: one fixed set of rounds, results kept in localStorage.
- The end-screen score chart is SIMULATED (seeded fake players) and the
  "played today / this month" counts are PLACEHOLDERS (`PLAYERS_PLACEHOLDER`).
  There is no backend yet. Both are labeled on the page.

## Third-party data

Word lists and rarity tiers are derived from
[chinese-xinhua](https://github.com/pwxcoo/chinese-xinhua) (words and idioms),
[jieba](https://github.com/fxsjy/jieba)'s `dict.txt` (word frequencies, MIT),
[cjkvi-ids](https://github.com/cjkvi/cjkvi-ids) (character components, used
only to pick the 木 characters), and pinyin from
[pypinyin](https://github.com/mozillazg/python-pinyin) (MIT). The page embeds
traditional-to-simplified pairs from [OpenCC](https://github.com/BYVoid/OpenCC)'s
`TSCharacters.txt` (Apache-2.0). Two answer lists (条, 火锅) are hand-made.
