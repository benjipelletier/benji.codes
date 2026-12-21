#!/usr/bin/env bash
# Downloads the open data the generator reads into $1 (default ./raw).
# Everything here is free and needs no account or key.
set -euo pipefail
out="${1:-raw}"
mkdir -p "$out"
cd "$out"
gh="https://raw.githubusercontent.com"
curl -fsSL -o ci.json    "$gh/pwxcoo/chinese-xinhua/master/data/ci.json"
curl -fsSL -o idiom.json "$gh/pwxcoo/chinese-xinhua/master/data/idiom.json"
curl -fsSL -o word.json  "$gh/pwxcoo/chinese-xinhua/master/data/word.json"
curl -fsSL -o jieba.txt  "$gh/fxsjy/jieba/master/jieba/dict.txt"
curl -fsSL -o ids.txt    "$gh/cjkvi/cjkvi-ids/master/ids.txt"
curl -fsSL -o TSCharacters.txt "$gh/BYVoid/OpenCC/master/data/dictionary/TSCharacters.txt"
# CC-CEDICT, as packaged on PyPI (mdbg.net itself is often hard to reach from CI)
tmp="$(mktemp -d)"
python3 -m pip download -q --no-deps -d "$tmp" pycccedict==1.2.0
python3 - "$tmp" <<'PY'
import glob, gzip, sys, zipfile
whl = glob.glob(sys.argv[1] + '/pycccedict-*.whl')[0]
with zipfile.ZipFile(whl) as z:
    open('cedict.txt', 'wb').write(gzip.decompress(z.read('pycccedict/data/cedict_1_0_ts_utf-8_mdbg.txt.gz')))
PY
rm -rf "$tmp"
ls -la
