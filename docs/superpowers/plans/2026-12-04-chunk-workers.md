# Chunk Workers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Take the most expensive part of building a chunk, working out the natural land, off the main thread and onto Web Workers. Then use the time that frees up to keep more full-detail chunks around the player.

**Architecture:** A pool of Web Workers, each holding its own `Worldgen` built from the seed alone, works out the *natural* land (`Worldgen.natural`) of the chunks the player is heading toward. The main thread drops the results into a new take-once prefill store on `Worldgen`. Its `natural()` then returns prefilled tiles instead of computing them. Everything else stays where it is and synchronous: overlays (towns, arenas, the player's digging), terrain meshing and object meshing. The pool only *prefetches*, so a chunk built before its tiles arrive just computes them as today. No new loading states, and no holes in the world.

**Tech Stack:** plain ES modules, Web Workers via Vite (`new Worker(new URL(...), { type: 'module' })`, the same pattern as `src/ui/map-worker.js`), Vitest 5, Three.js 0.187.

## Measurements this plan is based on (2026-12-04, desktop Node, JIT warm, seed 7)

| Per 16×16 chunk | ms | share |
|---|---|---|
| Tile sampling (`gen.tile` for the chunk + a 1-tile rim) | 2.9–3.9 | ~45% |
| …of which `natural()` (pure, seed-only) | 1.8–2.6 | 67–79% of tile cost |
| Terrain mesh (`buildTerrain`) | 1.1–1.2 | ~15% |
| Objects (`buildObjects`: collect placements + `mergeModels` + `toGeometry`) | 2.8–3.8 | ~40% |
| **Total** | **p50 7.5, p95 11–12** | |

Findings that shaped the design:
- A bare `new Worldgen(seed, kind)` matches `game.gen.natural()` on 6,000 sampled tiles with 0 mismatches. Natural land depends on the seed and world type only, so it is safe to compute anywhere.
- The whole `Worldgen.build()` is **not** worker-safe. It calls game callbacks (`setArenaLookup`, `setSeaBasinLookup` → `game.territories`), and the game mutates its state (camp, cities, the Twelve, restored towers, ground edits).
- A terrain-mesh worker does not pay off. `buildTerrain` reads tiles up to 4 tiles outside the chunk (`cover()`), so a 24×24 tile window would have to be cloned. Cloning 324 tiles costs 0.9 ms, so 576 tiles cost more than the 1.2 ms the meshing takes.
- An object-merge worker would need the models: 772 models, 117 MB of typed arrays, and a 123 ms clone. That decision is **left to a follow-up plan** after Task 4's gate (see the end).
- Phones are roughly 3–5× slower than these numbers, so the gain matters most there.

## Global Constraints

- Other sessions edit this working tree at the same time. Make surgical edits to `src/render/chunks.js`, `src/render/quality.js` and `src/main.js`, which already carry other sessions' uncommitted changes. Never `git add -A` or `git add .`; stage only this plan's files, by path, and only at the commit steps.
- Files are CRLF. `Write` and `sed -i` turn them into LF, so edit existing files with the Edit tool only.
- Run vitest from PowerShell at `D:\Code\GameDev\survival-craft` (`npx vitest run <file>`), never from Git Bash `/d/` (every suite fails with "reading config").
- Behaviour must not change when no Worker exists (Node, vitest, old browsers). The pool falls back to doing nothing, and every existing test must still pass.
- No new dependencies.

---

### Task 1: Chunk build benchmark script

A repeatable A/B measure, so every later task proves its gain with numbers rather than by feel.

**Files:**
- Create: `scripts/bench-chunks.mjs`

**Interfaces:**
- Produces: `node scripts/bench-chunks.mjs [--prefill]` prints one line per area: `area: N chunks | tiles X natural Y terrain Z objects W | total p50 A p95 B` (ms per chunk).

- [ ] **Step 1: Write the script**

```js
// Times how long building a chunk takes, part by part, on the main thread. Run from the project
// root: node scripts/bench-chunks.mjs        (as the game builds chunks today)
//       node scripts/bench-chunks.mjs --prefill  (with natural land handed in first, as the workers will)
import * as THREE from 'three';
import { Game } from '../src/game/game.js';
import { Worldgen } from '../src/world/worldgen.js';
import { buildModels } from '../src/render/models.js';
import { Chunks, CHUNK } from '../src/render/chunks.js';
import { buildTerrain } from '../src/render/terrain.js';

const prefill = process.argv.includes('--prefill');
// loaded only for --prefill, so the plain run works before natural-chunk.js exists
const { naturalChunk } = prefill ? await import('../src/world/natural-chunk.js') : {};
const game = new Game({ seed: 7 });
const gen = game.gen;
const chunks = new Chunks(new THREE.Scene(), game, buildModels());
// stands in for a worker: its own generator from the seed alone
const helper = prefill ? new Worldgen(game.seed, gen.kind) : null;
const now = () => performance.now();
const { x: px, z: pz } = game.player;
const areas = { warmup: [px + 7000, pz + 7000], start: [px, pz], wild: [px + 2400, pz - 1800] };

for (const [name, [ax, az]] of Object.entries(areas)) {
  const ccx = Math.floor(ax / CHUNK), ccz = Math.floor(az / CHUNK);
  const sum = { tiles: 0, terrain: 0, objects: 0 }, totals = [];
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
    const cx = ccx + dx, cz = ccz + dz;
    if (helper) gen.prefillNatural(naturalChunk(helper, cx, cz)); // worker time: not counted
    const a = now();
    for (let z = cz * CHUNK - 1; z <= (cz + 1) * CHUNK; z++) for (let x = cx * CHUNK - 1; x <= (cx + 1) * CHUNK; x++) gen.tile(x, z);
    const b = now();
    buildTerrain(gen, cx, cz);
    const c = now();
    const g = () => ({ geometry: new THREE.BufferGeometry() });
    chunks.buildObjects({ cx, cz, objects: g(), roof: g(), glass: g(), upper: [null], upperRoof: [null], upperGlass: [null] });
    const d = now();
    sum.tiles += b - a; sum.terrain += c - b; sum.objects += d - c; totals.push(d - a);
  }
  totals.sort((p, q) => p - q);
  const n = totals.length, f = (v) => (v / n).toFixed(2);
  console.log(`${name}: ${n} chunks | tiles ${f(sum.tiles)} terrain ${f(sum.terrain)} objects ${f(sum.objects)} | total p50 ${totals[n >> 1].toFixed(1)} p95 ${totals[Math.floor(n * 0.95)].toFixed(1)}`);
}
```

- [ ] **Step 2: Note the baseline**

`--prefill` needs Task 2 and Task 3, so for now run only the plain mode:

Run: `node scripts/bench-chunks.mjs`
Expected: three lines. `start` and `wild` should be near `total p50 7.5 p95 11–12`. Save both lines; they go into Task 3's commit message as the baseline.

- [ ] **Step 3: Commit (after Task 3, when the script runs in both modes)**

Leave the script uncommitted until Task 3 makes `--prefill` work. It is committed with Task 3.

---

### Task 2: Take-once natural prefill on `Worldgen`

**Files:**
- Modify: `src/world/worldgen.js`: the constructor (around line 84) and `natural(x, z)` (line 952)
- Test: `tests/natural-prefill.test.js`

**Interfaces:**
- Produces:
  - `Worldgen#prefillNatural(entries: Array<[number, object]>)`: each entry is `[tileKey, naturalTile]`, where `tileKey = (x + 33554432) * 67108864 + (z + 33554432)`, the key `tile()` already uses.
  - `Worldgen#prefilled: Map<number, object>`, capped at `PREFILL_CAP = 65536` entries, oldest dropped first.
  - `tileKey(x, z)`, exported from `src/world/worldgen.js`.

- [ ] **Step 1: Write the failing test**

```js
import { describe, it, expect } from 'vitest';
import { Worldgen, tileKey } from '../src/world/worldgen.js';

describe('natural land handed in ahead of time', () => {
  const gen = new Worldgen(7);
  const other = new Worldgen(7);

  it('natural() returns a prefilled tile once, then works it out again', () => {
    const marked = { ...other.natural(10, 20), marked: true };
    gen.prefillNatural([[tileKey(10, 20), marked]]);
    expect(gen.natural(10, 20)).toBe(marked);
    expect(gen.natural(10, 20).marked).toBeUndefined();
  });

  it('a prefilled tile is the same land the generator would have made', () => {
    const fresh = new Worldgen(7);
    fresh.prefillNatural([[tileKey(-300, 512), other.natural(-300, 512)]]);
    expect(JSON.stringify(fresh.tile(-300, 512))).toBe(JSON.stringify(new Worldgen(7).tile(-300, 512)));
  });

  it('never holds more than its cap', () => {
    const g = new Worldgen(7);
    const many = Array.from({ length: 70000 }, (_, i) => [tileKey(i, 0), { h: 0 }]);
    g.prefillNatural(many);
    expect(g.prefilled.size).toBeLessThanOrEqual(65536);
    expect(g.prefilled.has(tileKey(69999, 0))).toBe(true); // newest kept
  });
});
```

- [ ] **Step 2: Run it and check that it fails**

Run: `npx vitest run tests/natural-prefill.test.js`
Expected: FAIL, because `tileKey` is not exported and `prefillNatural` is not a function.

- [ ] **Step 3: Implement**

In `src/world/worldgen.js`, near the other exported constants (around line 70), add:

```js
// one number per tile; good for about 33 million tiles in every direction (the key tile() caches under)
export const tileKey = (x, z) => (x + 33554432) * 67108864 + (z + 33554432);
const PREFILL_CAP = 65536; // natural tiles waiting to be used: four chunks' worth of a 32-chunk flight
```

In the constructor, after `this.cache = new Map();`:

```js
    // natural land worked out ahead of time by the chunk workers (see render/natural-pool.js), used once
    this.prefilled = new Map();
```

Add a method next to `tile()`:

```js
  // Natural land worked out elsewhere (a worker with its own generator from the same seed): [key, tile]
  // pairs, used by natural() once each instead of working the tile out again.
  prefillNatural(entries) {
    for (const [k, t] of entries) this.prefilled.set(k, t);
    for (const k of this.prefilled.keys()) {
      if (this.prefilled.size <= PREFILL_CAP) break;
      this.prefilled.delete(k);
    }
  }
```

At the top of `natural(x, z)` (line 952), before `if (isDungeonRealm(x, z))`:

```js
    if (this.prefilled.size) {
      const k = tileKey(x, z), pre = this.prefilled.get(k);
      if (pre) {
        this.prefilled.delete(k); // build() changes the tile it is given: never hand the same one out twice
        return pre;
      }
    }
```

In `tile(x, z)` (line 289), replace the inline key with `const k = tileKey(x, z);`. Leave `overview()` as it is.

- [ ] **Step 4: Run the test and check that it passes**

Run: `npx vitest run tests/natural-prefill.test.js`
Expected: PASS, 3 tests.

- [ ] **Step 5: Run the neighbouring suites**

Run: `npx vitest run tests/worldgen tests/chunk-prefetch.test.js tests/frame-budget.test.js tests/distant.test.js`
Expected: the same pass and fail counts as on clean `main`. If any test fails, check it against a clean-HEAD run (see memory "baseline test worktrees") before blaming this change.

- [ ] **Step 6: Commit**

```bash
git add src/world/worldgen.js tests/natural-prefill.test.js
git commit -m "feat(world): take-once natural tile prefill on Worldgen"
```

---

### Task 3: `naturalChunk` and the worker entry

**Files:**
- Create: `src/world/natural-chunk.js`, a pure function shared by the worker and the tests
- Create: `src/world/natural-worker.js`, the worker entry
- Test: `tests/natural-chunk.test.js`

**Interfaces:**
- Consumes: `tileKey` and `Worldgen#natural` (Task 2), and `isDungeonRealm` from `src/world/dungeons.js`.
- Produces:
  - `naturalChunk(gen: Worldgen, cx: number, cz: number): Array<[number, object]>`: the natural tiles of one chunk, leaving out dungeon-realm tiles, which depend on game state.
  - Worker messages:
    - in: `{ type: 'init', seed, kind, noChambers }` and `{ type: 'chunk', cx, cz }`
    - out: `{ cx, cz, entries }`

- [ ] **Step 1: Write the failing test**

```js
import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { Worldgen } from '../src/world/worldgen.js';
import { naturalChunk } from '../src/world/natural-chunk.js';
import { CHUNK } from '../src/render/terrain.js';

describe('natural land of a chunk, worked out by a bare generator', () => {
  const game = new Game({ seed: 7 });
  const bare = new Worldgen(game.seed, game.gen.kind);
  const { x, z } = game.player;

  it('covers every tile of the chunk', () => {
    const entries = naturalChunk(bare, Math.floor(x / CHUNK), Math.floor(z / CHUNK));
    expect(entries.length).toBe(CHUNK * CHUNK);
  });

  it("matches the game's own generator, in town and in the wild", () => {
    for (const [ox, oz] of [[0, 0], [2400, -1800], [-3000, 2500]]) {
      const cx = Math.floor((x + ox) / CHUNK), cz = Math.floor((z + oz) / CHUNK);
      const mine = naturalChunk(bare, cx, cz);
      const theirs = naturalChunk(game.gen, cx, cz);
      expect(JSON.stringify(mine)).toBe(JSON.stringify(theirs));
    }
  });

  it('a chunk built from prefilled land is the same chunk', () => {
    const cx = Math.floor((x + 700) / CHUNK), cz = Math.floor((z - 900) / CHUNK);
    const plain = new Game({ seed: 7 }).gen, pre = new Game({ seed: 7 }).gen;
    pre.prefillNatural(naturalChunk(new Worldgen(7, pre.kind), cx, cz));
    for (let tz = cz * CHUNK; tz < (cz + 1) * CHUNK; tz++) {
      for (let tx = cx * CHUNK; tx < (cx + 1) * CHUNK; tx++) {
        expect(JSON.stringify(pre.tile(tx, tz))).toBe(JSON.stringify(plain.tile(tx, tz)));
      }
    }
  });
});
```

- [ ] **Step 2: Run it and check that it fails**

Run: `npx vitest run tests/natural-chunk.test.js`
Expected: FAIL, because `src/world/natural-chunk.js` does not exist.

- [ ] **Step 3: Implement `src/world/natural-chunk.js`**

```js
// The natural land of one chunk, as [tileKey, tile] pairs: what a chunk worker hands back to the main
// thread (see render/natural-pool.js). Natural land depends on the seed and the world type alone, so a
// generator made from those gives the same tiles as the game's own. Dungeon-realm tiles are left out:
// their layout follows the game's dungeons, which only the main thread knows.
import { tileKey } from './worldgen.js';
import { isDungeonRealm } from './dungeons.js';

const CHUNK = 16; // as render/terrain.js; not imported from there, so the worker loads no rendering code

export function naturalChunk(gen, cx, cz) {
  const out = [];
  for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) {
    for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
      if (!isDungeonRealm(x, z)) out.push([tileKey(x, z), gen.natural(x, z)]);
    }
  }
  return out;
}
```

Add a one-line guard to the test file so the two CHUNK constants can't drift apart:

```js
  it('uses the same chunk size as the renderer', async () => {
    const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('../src/world/natural-chunk.js', import.meta.url), 'utf8'));
    expect(src).toContain(`const CHUNK = ${CHUNK};`);
  });
```

- [ ] **Step 4: Implement `src/world/natural-worker.js`**

```js
// Web Worker: works out the natural land of chunks off the main thread (see render/natural-pool.js).
import { Worldgen } from './worldgen.js';
import { naturalChunk } from './natural-chunk.js';

let gen = null;

self.onmessage = ({ data: m }) => {
  if (m.type === 'init') {
    gen = new Worldgen(m.seed, m.kind);
    gen.noChambers = !!m.noChambers;
  } else if (m.type === 'chunk' && gen) {
    const entries = naturalChunk(gen, m.cx, m.cz);
    self.postMessage({ cx: m.cx, cz: m.cz, entries });
  }
};
```

- [ ] **Step 5: Run the tests and check that they pass**

Run: `npx vitest run tests/natural-chunk.test.js tests/natural-prefill.test.js`
Expected: PASS, 7 tests.

- [ ] **Step 6: Run the benchmark in both modes**

Run: `node scripts/bench-chunks.mjs`, then `node scripts/bench-chunks.mjs --prefill`
Expected: with `--prefill`, `tiles` drops by roughly 1.8–2.6 ms per chunk (natural ≈ 70% of tile cost). Note both pairs of numbers.

- [ ] **Step 7: Commit**

```bash
git add src/world/natural-chunk.js src/world/natural-worker.js tests/natural-chunk.test.js scripts/bench-chunks.mjs
git commit -m "feat(world): natural-land chunk worker and benchmark"
```

Put the baseline and `--prefill` numbers in the commit body.

---

### Task 4: Worker pool, wired in where `chunks.warm` runs today

**Files:**
- Create: `src/render/natural-pool.js`
- Modify: `src/main.js`, near `const chunks = new Chunks(scene, game, models);` (line ~401) and the spare-time `chunks.warm(...)` call (line ~2820)
- Modify: `src/render/chunks.js`: add a `wanted(px, pz, heading, limit)` method next to `warm()` (line ~326)
- Test: `tests/natural-pool.test.js`

**Interfaces:**
- Consumes: `naturalChunk`, `prefillNatural`, the worker messages from Task 3, and `ahead` from `chunks.js`.
- Produces:
  - `class NaturalPool { constructor(gen, { workers, makeWorker }); request(list: Array<[cx, cz]>): void; drain(): number; stop(): void; get busy(): number }`
    - `drain()` moves the results that have arrived into `gen.prefillNatural` and returns how many chunks it moved.
    - With `workers: 0`, or when `Worker` is undefined, every method is a no-op.
  - `Chunks#wanted(px, pz, heading, limit): Array<[cx, cz]>`: the not-yet-built chunks within `FLY_RADIUS + 1`, ahead first, at most `limit`. This is the same order `warm()` uses.

- [ ] **Step 1: Write the failing test**

The pool is tested with a fake worker: a plain object that runs `naturalChunk` straight away. That keeps the test in Node, with no real threads.

```js
import { describe, it, expect } from 'vitest';
import { Worldgen } from '../src/world/worldgen.js';
import { naturalChunk } from '../src/world/natural-chunk.js';
import { NaturalPool } from '../src/render/natural-pool.js';

// stands in for a Worker: answers each 'chunk' message on the next drain
function fakeWorker() {
  const w = { posted: [], onmessage: null, gen: null, terminate() {} };
  w.postMessage = (m) => {
    if (m.type === 'init') w.gen = new Worldgen(m.seed, m.kind);
    else w.posted.push(m);
  };
  w.flush = () => { for (const m of w.posted.splice(0)) w.onmessage({ data: { cx: m.cx, cz: m.cz, entries: naturalChunk(w.gen, m.cx, m.cz) } }); };
  return w;
}

describe('the natural-land worker pool', () => {
  it('does nothing without workers', () => {
    const gen = new Worldgen(7);
    const pool = new NaturalPool(gen, { workers: 0 });
    pool.request([[0, 0]]);
    expect(pool.drain()).toBe(0);
    expect(gen.prefilled.size).toBe(0);
  });

  it('asks once per chunk, and pours what comes back into the generator', () => {
    const gen = new Worldgen(7), made = [];
    const pool = new NaturalPool(gen, { workers: 2, makeWorker: () => { const w = fakeWorker(); made.push(w); return w; } });
    pool.request([[1, 1], [1, 1], [2, 1], [3, 1]]);
    expect(made.flatMap((w) => w.posted).length).toBe(3); // the repeat is not asked twice
    made.forEach((w) => w.flush());
    expect(pool.drain()).toBe(3);
    expect(gen.prefilled.size).toBe(3 * 256);
  });

  it('keeps each worker to a few chunks at a time', () => {
    const gen = new Worldgen(7), made = [];
    const pool = new NaturalPool(gen, { workers: 1, makeWorker: () => { const w = fakeWorker(); made.push(w); return w; } });
    pool.request(Array.from({ length: 10 }, (_, i) => [i, 0]));
    expect(made[0].posted.length).toBe(2); // IN_FLIGHT per worker
    expect(pool.busy).toBe(2);
  });

  it('a chunk already asked for and answered is not asked for again', () => {
    const gen = new Worldgen(7), made = [];
    const pool = new NaturalPool(gen, { workers: 1, makeWorker: () => { const w = fakeWorker(); made.push(w); return w; } });
    pool.request([[5, 5]]);
    made[0].flush();
    pool.drain();
    pool.request([[5, 5]]);
    expect(made[0].posted.length).toBe(0);
  });
});
```

- [ ] **Step 2: Run it and check that it fails**

Run: `npx vitest run tests/natural-pool.test.js`
Expected: FAIL, because `src/render/natural-pool.js` does not exist.

- [ ] **Step 3: Implement `src/render/natural-pool.js`**

```js
// Workers that work out the natural land of the chunks the player is heading for, so that building
// those chunks later finds most of its tiles already made (see Worldgen.prefillNatural). It only ever
// runs ahead of the chunk builder: a chunk wanted before its land arrives is worked out on the main
// thread as before, so nothing waits on a worker and no hole can open in the world.
const IN_FLIGHT = 2; // chunks asked of one worker at a time: enough to keep it busy, few enough to steer
const DONE_CAP = 4096; // chunks remembered as asked for, so the same one is not worked out twice

export class NaturalPool {
  // workers: how many (0 for none). makeWorker: () => Worker, for tests; the real one by default.
  constructor(gen, { workers = defaultCount(), makeWorker = realWorker } = {}) {
    this.gen = gen;
    this.inbox = [];
    this.queue = []; // [cx, cz, key] still to send, most wanted first
    this.asked = new Set(); // "cx,cz" asked for, answered or not
    this.workers = [];
    if (!workers || (makeWorker === realWorker && typeof Worker === 'undefined')) return;
    // A world saved before rivers keeps its old dry tiles by asking the game (keepDry): not knowable here.
    if (gen.keepDry) return;
    try {
      for (let i = 0; i < workers; i++) {
        const w = makeWorker();
        w.jobs = 0;
        w.onmessage = ({ data }) => { w.jobs--; this.inbox.push(data); this.pump(); };
        w.onerror = (e) => { e?.preventDefault?.(); this.stop(); };
        w.postMessage({ type: 'init', seed: gen.seed, kind: gen.kind, noChambers: gen.noChambers });
        this.workers.push(w);
      }
    } catch {
      this.stop();
    }
  }

  get busy() { return this.workers.reduce((n, w) => n + w.jobs, 0); }

  // The chunks wanted next, most wanted first. Replaces whatever was still waiting to be asked for.
  request(list) {
    if (!this.workers.length) return;
    this.queue = [];
    for (const [cx, cz] of list) {
      const key = cx + ',' + cz;
      if (this.asked.has(key)) continue;
      this.asked.add(key); // also stops a repeat inside this same list
      this.queue.push([cx, cz, key]);
    }
    this.pump();
  }

  pump() {
    for (const w of this.workers) {
      while (w.jobs < IN_FLIGHT && this.queue.length) {
        const [cx, cz] = this.queue.shift();
        w.jobs++;
        w.postMessage({ type: 'chunk', cx, cz });
      }
    }
    // the ones never sent may be asked for again later
    for (const [, , key] of this.queue) this.asked.delete(key);
    if (this.asked.size > DONE_CAP) this.asked.clear();
  }

  // Hand what has come back to the generator. -> how many chunks' worth.
  drain() {
    const n = this.inbox.length;
    for (const { entries } of this.inbox) this.gen.prefillNatural(entries);
    this.inbox.length = 0;
    return n;
  }

  stop() {
    for (const w of this.workers) w.terminate?.();
    this.workers = [];
    this.queue = [];
  }
}

function realWorker() {
  return new Worker(new URL('../world/natural-worker.js', import.meta.url), { type: 'module' });
}

// Leave a core for the main thread and one for the browser; the map has its own workers when it is open.
function defaultCount() {
  if (typeof navigator === 'undefined') return 0;
  return Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
}
```

> **Note on `pump()` and `queue`:** `request()` clears `asked` for anything it doesn't send this time, so the next frame's request can pick those chunks up again in a better order. That is intended: the player's heading changes all the time.

- [ ] **Step 4: Run the tests and check that they pass**

Run: `npx vitest run tests/natural-pool.test.js`
Expected: PASS, 4 tests.

- [ ] **Step 5: Add `Chunks#wanted` with a test**

Append to `tests/chunk-prefetch.test.js`, inside its `describe`:

```js
  it('lists the chunks still to build, ahead first, up to a limit', () => {
    const chunks = new Chunks(new THREE.Scene(), game, models);
    chunks.update(x, z, 9, 1); // the 3x3 round the player is built
    const list = chunks.wanted(x, z, { x: 60, z: 0 }, 12);
    expect(list.length).toBe(12);
    for (const [cx, cz] of list) expect(chunks.map.has(cx + ',' + cz)).toBe(false);
    expect(list[0][0] - ccx).toBeGreaterThan(0); // the first is ahead, to the east
  });
```

In `src/render/chunks.js`, add this directly above `warm(px, pz, heading, ms) {`:

```js
  // The chunks not yet built round (px, pz), out to the flying radius, in the order they will be
  // wanted (ahead first when travelling): at most `limit`, as [cx, cz]. For the workers that work out
  // their land ahead of time (see natural-pool.js).
  wanted(px, pz, heading, limit) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK), r = FLY_RADIUS + 1;
    const len = heading ? Math.hypot(heading.x, heading.z) : 0;
    const hx = len ? heading.x / len : 0, hz = len ? heading.z / len : 0;
    const todo = [];
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dz * dz;
        if (d2 > r * r || this.map.has(ccx + dx + ',' + (ccz + dz))) continue;
        todo.push([ahead(d2, dx, dz, hx, hz), ccx + dx, ccz + dz]);
      }
    }
    todo.sort((a, b) => a[0] - b[0]);
    return todo.slice(0, limit).map(([, cx, cz]) => [cx, cz]);
  }
```

Run: `npx vitest run tests/chunk-prefetch.test.js`
Expected: PASS, including the new test.

- [ ] **Step 6: Wire it into `src/main.js`**

Next to the existing imports from `./render/chunks.js` (line ~55):

```js
import { NaturalPool } from './render/natural-pool.js';
```

Directly after `const chunks = new Chunks(scene, game, models);` (line ~401):

```js
// workers that work out the natural land of the chunks ahead (?noworkers to compare without them)
const naturalPool = new NaturalPool(game.gen, new URLSearchParams(location.search).has('noworkers') ? { workers: 0 } : {});
```

Find the per-frame `chunks.update(p.x, p.z, game.flying ? 8 : 2, fullRadius, buildMs, travelling);` (line ~3089). Directly **before** it:

```js
  naturalPool.drain(); // land that came back since the last frame, ready for the chunks built now
  if (naturalPool.workers.length && naturalPool.busy < naturalPool.workers.length * 2) {
    naturalPool.request(chunks.wanted(p.x, p.z, travelling, 8));
  }
```

Leave the spare-time `chunks.warm(...)` call (line ~2820) as it is. With the pool running, `warm()` mostly finds tiles that are already prefilled. It still covers the overlay part of each tile, and it stays the fallback when there are no workers.

> If the world is replaced (a new game, or loading a save), `game.gen` is a new object. Search `src/main.js` for where `chunks` is rebuilt, or `game` reassigned, after load. If you find one, call `naturalPool.stop()` there and make a new pool for the new `game.gen`. If `game` is never reassigned (the page reloads on load), do nothing.

- [ ] **Step 7: Run the whole suite**

Stop any dev server first (see memory "baseline test worktrees"), then run in PowerShell at the project root:

Run: `npx vitest run`
Expected: the same failures as clean `main`, and nothing new. In vitest `Worker` is undefined, so the pool is inert.

- [ ] **Step 8: Check in the browser**

1. Start the dev server: `preview_start` with the project's dev configuration. Use a never-used `*.localhost` name, because of the save clash (see memory "dev page save clash").
2. Load with `?play&perf`. In the console, check that `performance.getEntriesByType('resource')` lists `natural-worker.js`, and that there are no errors.
3. Fly, or travel fast, for 20 s twice: once with `?noworkers` and once without, alternating A/B runs. Use `window.__bench('flight')` from the `?perf` overlay.
4. Expected: lower p95 and worst frame times with the workers, and no visual difference in the world. Take a screenshot of the same spot in each mode to show the land is identical.

- [ ] **Step 9: Gate**

Write down both modes' `__bench('flight')` p50, p95 and worst frame times.
- Workers help (p95 better by ≥10%, or worst frame better by ≥20%) → commit and go on to Task 5.
- They don't → do not commit `main.js`. Report the numbers to the user and stop. The workers are not worth their threads.

- [ ] **Step 10: Commit**

```bash
git add src/render/natural-pool.js tests/natural-pool.test.js tests/chunk-prefetch.test.js
git add -p src/render/chunks.js src/main.js   # only this task's hunks: other sessions have edits in these files
git commit -m "feat(render): natural-land worker pool feeds chunks ahead of the player"
```

---

### Task 5: Spend the freed time on a wider full-detail radius

**Files:**
- Modify: `src/render/quality.js`, the `radius` values in the level table (lines 15–23)
- Test: `tests/quality-radius.test.js`

**Interfaces:**
- Consumes: `LEVELS`, the exported level table in `src/render/quality.js` (8 rows, lowest first).

- [ ] **Step 1: Measure the headroom in the browser before touching numbers**

With the workers on and `?perf`, run `__bench('town')` and `__bench('flight')` at the top quality level. Note frame time **and draw calls** (`__R.info.render.calls`; grab `__R` with `scene.onBeforeRender = (r) => (window.__R = r)`).

Each full chunk adds about 5 draws, plus its upper storeys. Going from radius 3 (49 chunks) to 4 (81 chunks) adds about 160 draws in a town. Shadows already stop at `shadowRing`, so they don't grow.

- [ ] **Step 2: Write the test that pins the new radii**

```js
import { describe, it, expect } from 'vitest';
import { LEVELS } from '../src/render/quality.js';

describe('full-detail radius by quality level', () => {
  it('the top three levels keep chunks built four out, the rest as before', () => {
    expect(LEVELS.slice(-3).map((l) => l.radius)).toEqual([4, 4, 4]);
    expect(LEVELS.slice(0, -3).map((l) => l.radius)).toEqual([2, 2, 3, 3, 3]);
  });
  it('on those levels the cheap distant ring still reaches past the full chunks', () => {
    for (const l of LEVELS.slice(-3)) expect(l.distantRadius).toBeGreaterThan(l.radius);
  });
});
```

Run: `npx vitest run tests/quality-radius.test.js`
Expected: FAIL (the top levels are at radius 3).

- [ ] **Step 3: Raise the top three levels to radius 4**

In `src/render/quality.js`, change `radius: 3` to `radius: 4` in the **last three** rows of the level table only (currently lines 21–23). Do not change `flyRadius`.

- [ ] **Step 4: Run the test, then re-measure**

Run: `npx vitest run tests/quality-radius.test.js`
Expected: PASS.

Repeat Step 1's browser benchmark. Keep the change only if:
- town p95 frame time stays within 10% of before, and
- the quality governor (`window.__quality`) does not drop a level within 30 s of standing in the City of Beginning.

Otherwise, revert to 3 and report the numbers.

- [ ] **Step 5: Commit**

```bash
git add tests/quality-radius.test.js
git add -p src/render/quality.js   # only the three radius lines: another session has edits in this file
git commit -m "feat(render): keep full-detail chunks four out on the top quality levels"
```

---

## After this plan: what to decide next (not part of this plan)

- **Object-merge worker** (~1.5–2 ms per chunk, about a quarter of the remaining cost). This plan doesn't cover it, because the worker would need the chunk models: 772 models, 117 MB in total. First measure how big the subset used by `buildObjects` is (static objects, no creature rigs). If it is under ~25 MB, write its own plan with *one* worker that builds those models itself at start-up. Newly built chunks would then appear when their objects arrive, while edits near the player stay synchronous.
- **Terrain meshing stays on the main thread.** Moving it costs more than it saves (see the measurements).
- **Bigger radius than 4** depends on draw calls, not chunk building. Merging a chunk's terrain, water and object meshes per material, or culling chunks behind the camera, would come before radius 5+.
