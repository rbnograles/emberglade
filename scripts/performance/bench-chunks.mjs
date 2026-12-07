// Headless chunk benchmarks: the work the main thread does to keep the world built round a moving
// player, frame by frame, and how far the built world reaches. Run from the project root:
//   node scripts/performance/bench-chunks.mjs flight --fps 60          (the dev plane at 72 tiles a second)
//   node scripts/performance/bench-chunks.mjs flight --fps 30 --adapt   (the flight budget of build-budget.js)
//   node scripts/performance/bench-chunks.mjs walk --distant 7          (on foot, 6 tiles a second, with the distant ring)
//   node scripts/performance/bench-chunks.mjs flight --workers 3        (with the land workers of natural-pool.js, each
//                                                            given one frame of its own time a frame)
// Other sessions' tests often run at the same time: compare alternating runs, trust avg and p95.
import * as THREE from 'three';
import { Game } from '../../src/game/simulation/game.js';
import { buildModels } from '../../src/render/engine/models.js';
import { Chunks, FLY_RADIUS } from '../../src/render/environment/chunks.js';

const args = process.argv.slice(2), mode = args[0] ?? 'flight';
const opt = (name, dflt) => {
  const i = args.indexOf('--' + name);
  if (i < 0) return dflt;
  return args[i + 1] === undefined || args[i + 1].startsWith('--') ? true : args[i + 1];
};
const fps = Number(opt('fps', 60)), dt = 1 / fps;
const speed = mode === 'flight' ? 72 : 6; // tiles a second
const seconds = Number(opt('seconds', mode === 'flight' ? 15 : 20));
const frames = Math.round(seconds * fps), step = speed * dt;

const game = new Game({ seed: 7, rivers: 1 }); // a world with rivers, as every new one is (the land workers stay out of older ones)
const models = buildModels();
const chunks = new Chunks(new THREE.Scene(), game, models);
let distant = null;
const distantRadius = Number(opt('distant', 0));
if (distantRadius) {
  const { DistantChunks } = await import('../../src/render/environment/distant.js');
  distant = new DistantChunks(new THREE.Scene(), game, models, chunks);
}
let pool = null;
const workerCount = Number(opt('workers', 0));
if (workerCount) {
  // stand-in workers: what each is asked is worked out between frames (untimed), up to a frame's worth
  // of its own time a frame, as a real worker on its own core would
  const { NaturalPool } = await import('../../src/render/environment/natural-pool.js');
  const { naturalChunk } = await import('../../src/world/terrain/natural-chunk.js');
  const { Worldgen } = await import('../../src/world/generation/worldgen.js');
  const fakes = [];
  pool = new NaturalPool(game.gen, { workers: workerCount, makeWorker: () => {
    const w = { todo: [], terminate() {}, postMessage(m) { if (m.type === 'init') w.gen = new Worldgen(m.seed, m.kind); else w.todo.push(m); } };
    fakes.push(w);
    return w;
  } });
  pool.run = (ms) => {
    for (const w of fakes) {
      const t0 = performance.now();
      while (w.todo.length && performance.now() - t0 < ms) {
        const m = w.todo.shift();
        w.onmessage({ data: { cx: m.cx, cz: m.cz, entries: naturalChunk(w.gen, m.cx, m.cz) } });
      }
    }
  };
}
let budget = null;
if (opt('adapt', false)) budget = (await import('../../src/render/engine/build-budget.js')).flightBudget;

const p = game.player;
let x = p.x;
const z = p.z;
const heading = { x: speed, z: 0 };
const radius = mode === 'flight' ? FLY_RADIUS : 3;
chunks.update(x, z, 999, radius); // built at the start, as after loading
const times = [], dtimes = [], aheads = [], reaches = [];
for (let i = 0; i < frames; i++) {
  x += step;
  const ms = mode === 'flight' ? (budget ? budget(chunks.reachAhead ?? 0, 112, fps < 45) : Number(opt('ms', 1))) : 4;
  if (pool) {
    pool.run(1000 / fps);
    pool.drain();
    if (pool.busy < pool.workers.length * 2) pool.request(chunks.wanted(x, z, heading, 8, radius + 2));
  }
  let t0 = performance.now();
  chunks.update(x, z, mode === 'flight' ? 8 : 2, radius, ms, heading);
  times.push(performance.now() - t0);
  if (distant) {
    t0 = performance.now();
    distant.update(x, z, { radius: distantRadius, fullRadius: radius, ms: 2, heading, isFull: (cx, cz) => chunks.map.has(cx + ',' + cz) });
    dtimes.push(performance.now() - t0);
  }
  const spare = 1000 / fps - 6 - times.at(-1) - (dtimes.at(-1) ?? 0) - 2;
  if (spare > 1) chunks.warm(x, z, heading, Math.min(6, spare));
  aheads.push(chunks.reachAhead ?? chunks.reach ?? 0);
  reaches.push(Math.max(chunks.reach ?? 0, distant?.reach ?? 0));
}
const stats = (a) => {
  const s = [...a].sort((u, v) => u - v), at = (q) => s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] ?? 0;
  return { avg: s.reduce((t, v) => t + v, 0) / (s.length || 1), p95: at(0.95), p99: at(0.99), worst: s.at(-1) ?? 0, median: at(0.5), min: s[0] ?? 0 };
};
const f = (v) => v.toFixed(1), c = stats(times), a = stats(aheads.slice(frames >> 2)), r = stats(reaches.slice(frames >> 2)), d = stats(dtimes);
console.log(`${mode}${fps}${budget ? '-adapt' : ''}${pool ? '-w' + workerCount : ''}${distant ? '-ring' + distantRadius : ''}: ahead median ${f(a.median)} min ${f(a.min)} | reach median ${f(r.median)} min ${f(r.min)} | chunk ms avg ${f(c.avg)} p95 ${f(c.p95)} p99 ${f(c.p99)} worst ${f(c.worst)}` +
  (distant ? ` | distant ms avg ${f(d.avg)} p95 ${f(d.p95)} | distant chunks ${distant.map.size}` : ''));
