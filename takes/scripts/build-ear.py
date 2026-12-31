"""Rebuilds public/takes/ear/, which hears "Takes, bookmark" while recording.

    python3 takes/scripts/build-ear.py

Everything comes from npm: the program from sherpa-onnx (Apache 2.0), and the listening model
sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20 (Apache 2.0) as repackaged by dsh-orb-kws.
worker.js and tap.js there are ours. Three things are changed, so it runs in a browser and
fits on a phone: two checks that only allow Node, and the memory it asks for at the start.
"""
import io
import json
import tarfile
import urllib.request
from pathlib import Path

OUT = Path(__file__).parents[2] / 'public/takes/ear'
MEGABYTES = 64  # rather than 512; it grows if it needs more


def package(name, version):
    about = json.load(urllib.request.urlopen(f'https://registry.npmjs.org/{name}/{version}'))
    tar = tarfile.open(fileobj=io.BytesIO(urllib.request.urlopen(about['dist']['tarball']).read()))
    return lambda path: tar.extractfile(f'package/{path}').read()


def number(b, i):
    value = shift = 0
    while True:
        value |= (b[i] & 127) << shift
        shift += 7
        i += 1
        if b[i - 1] < 128:
            return value, i


def shrink(wasm):
    """Lowers the memory section's starting size, in pages of 64 KB."""
    b, i = bytearray(wasm), 8
    while i < len(b):
        size, body = number(b, i + 1)
        if b[i] == 5:
            start = body + 2  # after the count and the flags
            _, end = number(b, start)
            pages = MEGABYTES * 16
            for k in range(start, end):
                b[k] = pages & 127 | (128 if k < end - 1 else 0)
                pages >>= 7
            assert not pages
            return bytes(b)
        i = body + size
    raise ValueError('no memory section')


def swap(text, old, new):
    assert text.count(old) == 1, old
    return text.replace(old, new)


sherpa = package('sherpa-onnx', '2.0.4')
model = package('dsh-orb-kws', '2026.10.0')
js = sherpa('sherpa-onnx-wasm-nodejs.js').decode()
js = swap(js, 'if(!ENVIRONMENT_IS_NODE){throw new Error("NODERAWFS is currently only supported on Node.js environment.")}', '')
js = swap(js, 'for(var _key in NODERAWFS)', 'for(var _key in ENVIRONMENT_IS_NODE?NODERAWFS:{})')
OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'sherpa-onnx-wasm-nodejs.js').write_text('// Changed from the sherpa-onnx npm package: see takes/scripts/build-ear.py\n' + js)
(OUT / 'sherpa-onnx-wasm-nodejs.wasm').write_bytes(shrink(sherpa('sherpa-onnx-wasm-nodejs.wasm')))
(OUT / 'sherpa-onnx-kws.js').write_bytes(sherpa('sherpa-onnx-kws.js'))
for part, end in ('encoder', '.int8.onnx'), ('decoder', '.onnx'), ('joiner', '.int8.onnx'):
    (OUT / f'{part}.onnx').write_bytes(model(f'kws/{part}-epoch-13-avg-2-chunk-16-left-64{end}'))
(OUT / 'tokens.txt').write_bytes(model('kws/tokens.txt'))
(OUT / 'LICENSE').write_bytes(model('LICENSE'))
