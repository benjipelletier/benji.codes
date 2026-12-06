#!/usr/bin/env python3
"""Generate chongfuxi/data/frequency.txt: how common each word is.

For Topics (chongfuxi/lib/topics.ts): a topic's words are put in tiers by how
often they are used, so its top level is the really common words, and
fluency counts a word by how much of real talk it accounts for.

Source: wordfreq (MIT; https://github.com/rspeer/wordfreq), which blends
subtitles, web text, books, news and social media, the same source 龙库's
chengyu tiers use (longku/scripts/build-frequency.py). Its Chinese list is
read whole (get_frequency_dict), never through word_frequency(), whose own
splitter breaks longer words apart and estimates them from the pieces.

Kept: entries that are CC-CEDICT simplified headwords (chongfuxi/data/
cedict.txt), all Han, one to eight characters, at 1 per billion or more.
Each line: word, a tab, uses per billion words (an integer), commonest first.

    python3 -m venv /tmp/wf && /tmp/wf/bin/pip install wordfreq
    /tmp/wf/bin/python chongfuxi/scripts/build-frequency.py
"""

import os
import re
import sys

import wordfreq

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CEDICT = os.path.join(ROOT, "data", "cedict.txt")
OUT = os.path.join(ROOT, "data", "frequency.txt")
HAN = re.compile(r"^[㐀-鿿]{1,8}$")


def headwords():
    words = set()
    with open(CEDICT, encoding="utf-8") as f:
        for line in f:
            if line.startswith("#"):
                continue
            # chongfuxi's copy: simplified, a tab, traditional, a tab, pinyin, a tab, senses.
            simplified = line.split("\t", 1)[0]
            if HAN.match(simplified):
                words.add(simplified)
    return words


def main():
    heads = headwords()
    freq = wordfreq.get_frequency_dict("zh")
    rows = []
    for word, f in freq.items():
        if word in heads:
            per_billion = round(f * 1e9)
            if per_billion >= 1:
                rows.append((word, per_billion))
    rows.sort(key=lambda r: (-r[1], r[0]))
    with open(OUT, "w", encoding="utf-8") as out:
        for word, n in rows:
            out.write(f"{word}\t{n}\n")
    print(f"{len(rows)} words written to {OUT}", file=sys.stderr)


if __name__ == "__main__":
    main()
