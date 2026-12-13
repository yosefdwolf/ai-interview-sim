// Turns microphone audio into 16 kHz 16-bit PCM for live captions.
class Pcm extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    this.sum = 0;
    this.n = 0;
    this.at = 0;
    this.out = [];
  }
  process(inputs) {
    const ch = inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.sum += ch[i];
      this.n++;
      this.at++;
      if (this.at >= this.step) {
        this.at -= this.step;
        const v = Math.max(-1, Math.min(1, this.sum / this.n));
        this.out.push(v * 32767);
        this.sum = this.n = 0;
      }
    }
    if (this.out.length >= 1600) {
      const b = Int16Array.from(this.out).buffer;
      this.port.postMessage(b, [b]);
      this.out = [];
    }
    return true;
  }
}
registerProcessor("pcm", Pcm);
