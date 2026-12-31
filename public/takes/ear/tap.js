// Hands the microphone's sound on, a tenth of a second at a time.
registerProcessor('tap', class extends AudioWorkletProcessor {
  sound = new Float32Array(Math.round(sampleRate / 10));
  n = 0;
  process([[channel]]) {
    for (const v of channel ?? []) {
      this.sound[this.n++] = v;
      if (this.n === this.sound.length) {
        this.port.postMessage(this.sound);
        this.n = 0;
      }
    }
    return true;
  }
});
