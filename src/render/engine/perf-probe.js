// How smoothly the game is running, for the developer's eyes only: the time between the last few
// hundred frames, and the highest value seen of any counter (draw calls, triangles, ms spent building).
// The slow frames are what the player feels, so it reports the 95th and 99th percentile and the worst.
const STALL_MS = 250; // a hidden tab or a load: not a frame of play

export class PerfProbe {
  constructor(size = 600) {
    this.size = size;
    this.reset();
  }

  reset() {
    this.times = [];
    this.next = 0;
    this.peak = {};
  }

  frame(ms) {
    if (!(ms > 0) || ms > STALL_MS) return;
    if (this.times.length < this.size) this.times.push(ms);
    else this.times[this.next] = ms;
    this.next = (this.next + 1) % this.size;
  }

  count(name, value) {
    if (!(value <= this.peak[name])) this.peak[name] = value;
  }

  summary() {
    const sorted = [...this.times].sort((a, b) => a - b), n = sorted.length;
    const at = (q) => (n ? sorted[Math.min(n - 1, Math.ceil(q * n) - 1)] : 0);
    const avg = n ? sorted.reduce((s, v) => s + v, 0) / n : 0;
    return { frames: n, avg, p95: at(0.95), p99: at(0.99), worst: n ? sorted[n - 1] : 0, peak: { ...this.peak } };
  }
}
