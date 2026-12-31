// Listens for "Takes, bookmark". Everything stays on the device. Sent { rate } once, then sound
// as Float32Arrays; answers 'ready', then 'heard' each time.
const flat = (...parts) => parts.join('/').split('/').reduce((out, p) => (p === '..' ? out.slice(0, -1) : p && p !== '.' ? [...out, p] : out), []).join('/');
const path = {
  isAbsolute: (p) => p[0] === '/',
  normalize: (p) => (p[0] === '/' ? '/' : '') + flat(p),
  dirname: (p) => p.slice(0, Math.max(1, p.lastIndexOf('/'))),
  basename: (p) => p.slice(p.lastIndexOf('/') + 1),
  join: (...p) => (p[0][0] === '/' ? '/' : '') + flat(...p),
  resolve: (...p) => `/${flat(...p)}`,
  relative: (_, to) => to,
};
path.posix = path;
self.require = () => path; // the only part of Node the program still wants
importScripts('sherpa-onnx-wasm-nodejs.js', 'sherpa-onnx-kws.js');

const MODEL = ['encoder.onnx', 'decoder.onnx', 'joiner.onnx', 'tokens.txt'];
let rate = 48000;
let ears = null;
let stream = null;

self.onmessage = ({ data }) => {
  if (data.rate) rate = data.rate;
  else if (ears) {
    stream.acceptWaveform(rate, data);
    while (ears.isReady(stream)) {
      ears.decode(stream);
      if (!ears.getResult(stream).keyword) continue;
      ears.reset(stream);
      postMessage('heard');
    }
  }
};

(async () => {
  const files = await Promise.all(MODEL.map(async (name) => {
    const r = await fetch(name);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  }));
  const program = await Module({ print: () => {}, printErr: () => {} });
  MODEL.forEach((name, i) => program.FS_createDataFile('/', name, files[i], true, true, true));
  const made = createKws(program, {
    featConfig: { samplingRate: 16000, featureDim: 80 },
    modelConfig: { transducer: { encoder: '/encoder.onnx', decoder: '/decoder.onnx', joiner: '/joiner.onnx' }, tokens: '/tokens.txt', provider: 'cpu', numThreads: 1, debug: 0, modelType: '', modelingUnit: 'cjkchar', bpeVocab: '' },
    maxActivePaths: 4,
    numTrailingBlanks: 1,
    // Tried on the phrase mixed into real practice: more eager than this gains nothing.
    keywordsScore: 2,
    keywordsThreshold: 0.1,
    // Its sounds, as in the CMU dictionary, with and without weight on "mark".
    keywords: 'T EY1 K S B UH1 K M AA0 R K @bookmark\nT EY1 K S B UH1 K M AA2 R K @bookmark',
  });
  stream = made.createStream();
  ears = made;
  postMessage('ready');
})().catch((e) => {
  setTimeout(() => {
    throw e; // reaches onerror on the page
  });
});
