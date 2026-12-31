// Hears "Takes, bookmark" while recording, on the device itself (public/takes/ear/).

export type Hearing = 'loading' | 'ready' | 'off';

/** Listens until told to stop. `tell` says whether it can hear yet. */
export function listenFor(ctx: AudioContext, from: AudioNode, tell: (h: Hearing) => void, heard: () => void): () => void {
  let stopped = false;
  let tap: AudioWorkletNode | null = null;
  const worker = new Worker('/takes/ear/worker.js');
  const off = () => {
    if (stopped) return;
    stop();
    tell('off'); // the button still works
  };
  const stop = () => {
    stopped = true;
    tap?.disconnect();
    worker.terminate();
  };
  tell('loading');
  worker.onerror = off;
  worker.postMessage({ rate: ctx.sampleRate });
  worker.onmessage = async ({ data }) => {
    if (data === 'heard') return heard();
    try {
      await ctx.audioWorklet.addModule('/takes/ear/tap.js');
      if (stopped) return;
      tap = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 0 });
      tap.port.onmessage = (e: MessageEvent<Float32Array>) => worker.postMessage(e.data, [e.data.buffer]);
      from.connect(tap);
      tell('ready');
    } catch {
      off();
    }
  };
  return stop;
}
