// Browser microphone -> the device's I2S RX format (8 kHz, 32-bit LE words, signal in the high 16 bits).
export class Mic {
  constructor() { this.ready = false; this.ring = new Uint8Array(32768); this.len = 0; }
  async enable() {
    if (this.ready) return true;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    await ctx.resume();
    const src = ctx.createMediaStreamSource(stream);
    const node = ctx.createScriptProcessor(2048, 1, 1);
    const step = Math.max(1, Math.round(ctx.sampleRate / 8000));
    node.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0); const out = [];
      for (let i = 0; i + step <= d.length; i += step) {
        let a = 0; for (let k = 0; k < step; k++) a += d[i + k];
        const v = Math.max(-32768, Math.min(32767, Math.round((a / step) * 32767)));
        out.push(0, 0, v & 255, (v >> 8) & 255);
      }
      this.push(out);
    };
    src.connect(node); node.connect(ctx.destination);       // must be connected to run; output is silent
    this.stream = stream; this.ready = true; return true;
  }
  push(bytes) {
    if (this.len + bytes.length > this.ring.length) { const drop = this.len + bytes.length - this.ring.length; this.ring.copyWithin(0, drop, this.len); this.len -= drop; }
    this.ring.set(bytes, this.len); this.len += bytes.length;
  }
  read(n) {
    const k = Math.min(n, this.len) & ~3;                    // whole 32-bit words only
    const out = this.ring.slice(0, k); this.ring.copyWithin(0, k, this.len); this.len -= k; return out;
  }
  disable() { this.stream?.getTracks().forEach(t => t.stop()); this.ctx?.close(); this.ready = false; this.len = 0; }
}
