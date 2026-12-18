// Soft string chord, synthesized in the browser (no audio files).
// Browsers only allow sound after a tap, so call unlockAudio() from a click handler.
const CHORDS = [[48,55,64,71,76],[53,60,64,69,76],[50,57,65,72,76],[45,52,60,67,71],[43,55,62,66,71],[52,59,62,67,74]];
let ctx: AudioContext | null = null;
let n = 0;

export function unlockAudio(): AudioContext | null {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!ctx && AC) { try { ctx = new AC(); } catch {} }
  if (ctx?.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

export function playChord() {
  const c = unlockAudio();
  if (!c) return;
  const play = () => {
    const t = c.currentTime + 0.02, end = t + 3.4;
    const out = c.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.055, t + 0.4);
    out.gain.setTargetAtTime(0, t + 1, 0.5);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 1300; lp.Q.value = 0.4;
    out.connect(lp).connect(c.destination);
    const lfo = c.createOscillator(), depth = c.createGain();
    lfo.frequency.value = 5.2; depth.gain.value = 7; lfo.connect(depth);
    const notes = CHORDS[n++ % CHORDS.length];
    notes.forEach((m, i) => [-6, 6].forEach((d) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "sawtooth"; o.frequency.value = 440 * 2 ** ((m - 69) / 12); o.detune.value = d;
      depth.connect(o.detune);
      g.gain.value = 0.35;
      o.connect(g).connect(out);
      o.start(t + i * 0.05); o.stop(end);
    }));
    lfo.start(t); lfo.stop(end);
  };
  if (c.state === "running") play(); else c.resume().then(play).catch(() => {});
}
