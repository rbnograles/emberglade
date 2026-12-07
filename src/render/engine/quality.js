// Keeps the frame rate up on whatever the game runs on, by choosing how much to draw. The player's
// chosen quality is the most it will ever draw. When frames come slowly for a couple of seconds it
// draws less, one level at a time: fewer effects first, then softer shadows, then a lower resolution,
// then fewer chunks, and shadows off last. Once frames come quickly for a while it draws more again,
// but never in the middle of a fight, so a battle is not drawn at three qualities in a minute.
// A desktop aims at 60 frames a second; a touch device at a steady 30.

// Lowest first. scale: share of the preset's resolution. radius / flyRadius: chunks kept built round
// the player on foot and in the air. shadowRing: chunks out from the player's own that cast shadows
// (2 is about all the sun's shadow reaches; 1 halves the shadow's triangles in a town).
// shadowSize: shadow map size. effects: share of skill effects kept. aheadTiles: how far ahead of a
// plane the world should be built before more time goes to building it (see build-budget.js).
// distantRadius: chunks out to which the cheap distant ring reaches (0 none); distantMs: its time each frame.
export const LEVELS = [
  { scale: 0.5, radius: 2, flyRadius: 5, shadows: false, shadowRing: 1, shadowSize: 1024, aheadTiles: 128, distantRadius: 0, distantMs: 0, effects: 0.35 },
  { scale: 0.7, radius: 2, flyRadius: 6, shadows: true, shadowRing: 1, shadowSize: 1024, aheadTiles: 192, distantRadius: 2, distantMs: 1, effects: 0.35 },
  { scale: 0.85, radius: 3, flyRadius: 7, shadows: true, shadowRing: 1, shadowSize: 1024, aheadTiles: 256, distantRadius: 4, distantMs: 1, effects: 0.35 },
  // the sharpness of the picture is the most noticed of all: it goes only after the far ring has shrunk
  { scale: 1, radius: 3, flyRadius: 7, shadows: true, shadowRing: 1, shadowSize: 1024, aheadTiles: 320, distantRadius: 4, distantMs: 1, effects: 0.35 },
  { scale: 1, radius: 3, flyRadius: 8, shadows: true, shadowRing: 1, shadowSize: 1024, aheadTiles: 384, distantRadius: 6, distantMs: 1.5, effects: 0.5 },
  { scale: 1, radius: 3, flyRadius: 8, shadows: true, shadowRing: 2, shadowSize: 2048, aheadTiles: 448, distantRadius: 10, distantMs: 2, effects: 0.5 },
  { scale: 1, radius: 3, flyRadius: 8, shadows: true, shadowRing: 2, shadowSize: 2048, aheadTiles: 448, distantRadius: 10, distantMs: 2, effects: 0.75 },
  { scale: 1, radius: 3, flyRadius: 8, shadows: true, shadowRing: 2, shadowSize: 2048, aheadTiles: 500, distantRadius: 12, distantMs: 2, effects: 1 },
];
// The most each preset may draw: Balanced and High at the top look just as they did before the
// governor (full resolution, 2048 shadows), and Low has no shadows, as before.
export const CEILING = { low: 0, balanced: 5, high: LEVELS.length - 1 };

const WINDOW_MS = 2000; // frames are judged two seconds at a time
const COOLDOWN_MS = 4000; // after a change, none for this long
const STALL_MS = 250; // a hidden tab or a load says nothing about how the game runs
const SLOW = 1.15, SLOW_P95 = 1.6, QUICK = 0.75; // multiples of the target frame time
const QUICK_IN_A_ROW = 2;

export class Quality {
  constructor({ preset = 'high', touch = false } = {}) {
    this.target = touch ? 1000 / 30 : 1000 / 60;
    this.setPreset(preset);
  }

  get level() { return LEVELS[this.index]; }

  setPreset(preset) {
    this.ceiling = CEILING[preset] ?? CEILING.high;
    this.index = this.ceiling;
    this.restart();
  }

  // judged afresh, from where it is now
  restart() {
    this.times = [];
    this.windowMs = 0;
    this.quick = 0;
    this.cool = 0;
  }

  // ms: the time since the last frame. fighting: enemies are engaged. -> true when the level changed.
  frame(ms, { fighting = false } = {}) {
    if (!(ms > 0) || ms > STALL_MS) return false;
    this.cool = Math.max(0, this.cool - ms);
    this.times.push(ms);
    this.windowMs += ms;
    if (this.windowMs < WINDOW_MS) return false;
    const times = this.times.sort((a, b) => a - b);
    const avg = this.windowMs / times.length;
    const p95 = times[Math.min(times.length - 1, Math.ceil(times.length * 0.95) - 1)];
    this.times = [];
    this.windowMs = 0;
    if (this.cool > 0) return false;
    if ((avg > this.target * SLOW || p95 > this.target * SLOW_P95) && this.index > 0) {
      this.index--;
      this.quick = 0;
      this.cool = COOLDOWN_MS;
      return true;
    }
    if (avg < this.target * QUICK && this.index < this.ceiling && !fighting) {
      if (++this.quick < QUICK_IN_A_ROW) return false;
      this.index++;
      this.quick = 0;
      this.cool = COOLDOWN_MS;
      return true;
    }
    this.quick = 0;
    return false;
  }
}
