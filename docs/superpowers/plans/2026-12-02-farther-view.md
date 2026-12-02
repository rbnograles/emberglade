# Farther View Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In flight, detail keeps up at 30 and 60 fps (110+ tiles ahead). On foot, detail reaches about 120 tiles through a ring of cheap distant chunks. Nothing inside the fog is ever left undrawn.

**Architecture:** In flight, `Chunks.update` reports how far detail reaches ahead (`reachAhead`). A pure `flightBudget()` turns the shortfall into a per-frame build budget. A new `DistantChunks` (`src/render/distant.js`) keeps a ring of 3-mesh stand-in chunks past the full radius. Its size comes from the quality level, and it hands each chunk over to a full one when that full chunk exists. `FarLand` cuts holes for both kinds of chunk, and grows to 384 tiles, with the camera and fog to match.

**Tech Stack:** three.js, Vite, Vitest. Plain ES modules.

**Spec:** `docs/superpowers/specs/2026-12-02-farther-view-design.md`

## Global Constraints

- Flight acceptance: **median ahead reach ≥ 110 tiles at 30 and 60 fps**. Chunk work p95 ≤ 10 ms at 60 fps and ≤ 16 ms at 30 fps.
- On foot at the top level: detail (full or distant) reaches **≥ 112 tiles** once settled.
- The ring adds **≤ 400 draw calls** in open country at radius 7. City of Beginning total calls with the ring **≤ 1.5 ×** project 1's figure (649 at the top level, so ≤ 973).
- Distant chunk: **at most 3 meshes** (land, water, objects), no shadows cast or received, never returned by `Chunks.nearMeshes`.
- `distantRadius: 0` reproduces today's view exactly. The governor shrinks the ring before cutting resolution.
- `FAR_RADIUS` 256 → 384, `FAR_STEP` stays 8. Camera far plane 300 → 420. In flight, fog far ≤ `FAR_RADIUS - 24`.
- **Shared working tree:** other sessions commit on main at the same time. Never stage ahead of time. Use `git add -- <paths> && git commit -- <paths>` in one command, naming only this task's files.
- **Files are CRLF.** Edit existing files with the Edit tool, never with `sed -i` or a whole-file Write.
- Vitest from PowerShell at `D:\`: `cd D:\Code\GameDev\survival-craft; npx vitest run <files>`.
- Dev server: the `dev-still` launch config. Restart it after edits (it caches transforms). Open a never-used `*.localhost` name with `?play&perf`, hide `#front`, and run `__emberglade.setPaused(false)`. For draw-call readings, hold the level: `__quality.frame = () => false; __quality.index = 7`.
- A change that misses its numbers is reverted or reworked, and the Results table says which.

## File Structure

| File | Responsibility |
|---|---|
| `scripts/bench-chunks.mjs` (new) | Headless benchmark: flight at a given fps (reach ahead, chunk ms) and a walking route (full + distant reach, distant ms). Kept in the repo so the numbers can be repeated. |
| `src/render/build-budget.js` (new) | Pure `flightBudget(aheadReach, target, touch)`. |
| `src/render/chunks.js` (modify) | `reachAhead` in `update()`. Export `ahead` and `turnOf` for distant.js (`turnOf` is already exported). |
| `src/render/distant.js` (new) | `distantList()` (what a distant chunk draws), and `DistantChunks` (map, update, build, rebuild on edits, dispose, `reach`). |
| `src/render/quality.js` (modify) | Levels gain `aheadTiles`, `distantRadius` and `distantMs`. |
| `src/render/farland.js` (modify) | `FAR_RADIUS` 384. |
| `src/render/sky.js` (modify) | Fog far capped by a passed limit. |
| `src/main.js` (modify) | Wire the flight budget, the distant ring, FarLand's `built()` and version, camera far, fog cap and `builtOut`. |
| Tests: `tests/build-budget.test.js`, `tests/distant.test.js` (new); `tests/chunk-prefetch.test.js`, `tests/quality.test.js`, `tests/dressing.test.js` (append) | |

## Results table (filled in as tasks land)

| Step | flight 60 fps: ahead median / min, chunk p95 | flight 30 fps: ahead median / min, chunk p95 | walk: reach, distant ms p95 | pane: calls open / city | Kept? |
|---|---|---|---|---|---|
| Baseline (Task 1) | 117.5 / 109.8, p95 10.4–13.1 | **62.4 / 31.4**, p95 7.1–7.2 | 48.0 (min 31.4), no ring | | — |
| Task 2: flight budget, 1 ms per 8 tiles short, phone cap 10 | 123.9 / 109.8, p95 9.9–10.1 | 88.1 / 82–88, p95 8.5–9.1 | | | no, ramp too gentle |
| Task 2: 1 ms per 3 tiles short, cap 10 | 123.9 / 109.8, p95 9.8–10.1 | 102.7 / 88–103, p95 8.6–10.5 | | | no |
| Task 2: 1 ms per 3 tiles short, **phone cap 14** | 123.9 / 109.8, p95 9.8–10.1 | **102.7–109.8** / 88–103, p95 8.1–9.5 | | | **yes**: 30 fps is just short of 110 (detail grows a chunk at a time: 102.7, then 109.8), still +40 to +47 on the baseline |
| Task 3: distant chunks, cold work staged across frames | | | ring 7: **112.0**, p95 **2.2–2.4**; ring 5: 80.0, p95 2.0 | | **yes** |
| Task 4: ring integrated at quality level 7 | | | | **270 total open / 213 near city marker**; peak 314 during travel | **yes**: forest detail visible; fast 65+ tile traversal and landing showed no holes |
| Task 5: far land 384, 6 rows/frame, fog cap 360 | flight FarLand lag **40.1 tiles max**; moved rebuild avg 0.94 ms, max **3.56 ms** | | | plane view 170 calls (peak 220) | **yes**: no empty band between terrain and fog |
| Final (Task 6, two runs each) | **123.9 / 109.8**, p95 7.5–7.7 | **109.8 / 102.7**, p95 7.8–7.9 | **112.0** (min 60.8), distant p95 2.1–2.2 | open 270 / city marker 213 | **yes, with 30 fps flight criterion 0.2 tiles short** |

---

### Task 1: The benchmark in the repo, and the baseline

**Files:**
- Create: `scripts/bench-chunks.mjs`
- Modify: this plan (Results table)

**Interfaces:**
- Produces: `node scripts/bench-chunks.mjs flight --fps 30|60 [--adapt]` and `node scripts/bench-chunks.mjs walk [--distant 7]`. Each prints one line: `flight60: ahead median X min Y | chunk ms avg/p95/p99 ...`.

- [ ] **Step 1: Write the script**

```js
// Headless chunk benchmarks: the work the main thread does to keep the world built round a moving
// player, frame by frame, and how far the built world reaches. Run from the project root:
//   node scripts/bench-chunks.mjs flight --fps 60          (the dev plane at 72 tiles a second)
//   node scripts/bench-chunks.mjs flight --fps 30 --adapt   (the flight budget of build-budget.js)
//   node scripts/bench-chunks.mjs walk --distant 7          (on foot, 6 tiles a second, with the distant ring)
// Other sessions' tests often run at the same time: compare alternating runs, trust avg and p95.
import * as THREE from 'three';
import { Game } from '../src/game/game.js';
import { buildModels } from '../src/render/models.js';
import { Chunks, CHUNK, FLY_RADIUS } from '../src/render/chunks.js';

const args = process.argv.slice(2), mode = args[0] ?? 'flight';
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i < 0 ? dflt : args[i + 1] === undefined || args[i + 1].startsWith('--') ? true : args[i + 1]; };
const fps = Number(opt('fps', 60)), dt = 1 / fps;
const speed = mode === 'flight' ? 72 : 6; // tiles a second
const seconds = Number(opt('seconds', mode === 'flight' ? 15 : 20));
const frames = Math.round(seconds * fps), step = speed * dt;

const game = new Game({ seed: 7 });
const models = buildModels();
const chunks = new Chunks(new THREE.Scene(), game, models);
let distant = null;
const distantRadius = Number(opt('distant', 0));
if (distantRadius) {
  const { DistantChunks } = await import('../src/render/distant.js');
  distant = new DistantChunks(new THREE.Scene(), game, models, chunks);
}
let budget = null;
if (opt('adapt', false)) budget = (await import('../src/render/build-budget.js')).flightBudget;

const p = game.player;
let x = p.x, z = p.z;
const heading = { x: speed, z: 0 };
const radius = mode === 'flight' ? FLY_RADIUS : 3;
chunks.update(x, z, 999, radius); // built at the start, as after loading
const times = [], dtimes = [], aheads = [], reaches = [];
for (let i = 0; i < frames; i++) {
  x += step;
  const ms = mode === 'flight' ? (budget ? budget(chunks.reachAhead ?? 0, 112, fps < 45) : Number(opt('ms', 1))) : 4;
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
  const s = [...a].sort((p, q) => p - q), at = (q) => s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] ?? 0;
  return { avg: s.reduce((t, v) => t + v, 0) / (s.length || 1), p95: at(0.95), p99: at(0.99), worst: s.at(-1) ?? 0, median: at(0.5), min: s[0] ?? 0 };
};
const f = (v) => v.toFixed(1), c = stats(times), a = stats(aheads.slice(frames >> 2)), r = stats(reaches.slice(frames >> 2)), d = stats(dtimes);
console.log(`${mode}${fps}${budget ? '-adapt' : ''}${distant ? '-ring' + distantRadius : ''}: ahead median ${f(a.median)} min ${f(a.min)} | reach median ${f(r.median)} min ${f(r.min)} | chunk ms avg ${f(c.avg)} p95 ${f(c.p95)} p99 ${f(c.p99)} worst ${f(c.worst)}` +
  (distant ? ` | distant ms avg ${f(d.avg)} p95 ${f(d.p95)} | distant chunks ${distant.map.size}` : ''));
```

The first quarter of the frames is left out of the reach figures (the world is still filling in). `chunks.reachAhead` does not exist until Task 2, so before then the script falls back to `chunks.reach`.

- [ ] **Step 2: Record the baseline**

Run each command twice, from Git Bash at the project root (`cd /d/Code/GameDev/survival-craft`):

```bash
node scripts/bench-chunks.mjs flight --fps 60
node scripts/bench-chunks.mjs flight --fps 30
node scripts/bench-chunks.mjs walk
```

Put the medians of the two runs in the Results table as **Baseline**. Expected, from the spec: reach of about 124 at 60 fps and about 62 at 30 fps, and on foot about 48–56.

- [ ] **Step 3: Commit**

```bash
git add -- scripts/bench-chunks.mjs docs/superpowers/plans/2026-12-02-farther-view.md && git commit -m "perf(bench): headless chunk benchmarks for flight and walking; baseline" -- scripts/bench-chunks.mjs docs/superpowers/plans/2026-12-02-farther-view.md
```

(Every commit message ends with the `Co-Authored-By` line.)

---

### Task 2: Flight budget follows the need

**Files:**
- Create: `src/render/build-budget.js`
- Modify: `src/render/chunks.js` (`update()`: compute `reachAhead`)
- Modify: `src/render/quality.js` (levels gain `aheadTiles`)
- Modify: `src/main.js` (the chunk call in `step()`)
- Test: `tests/build-budget.test.js`; append to `tests/chunk-prefetch.test.js` and `tests/quality.test.js`

**Interfaces:**
- Produces: `flightBudget(aheadReach: number, target: number, touch: boolean) -> number` (ms), and `Chunks.reachAhead: number` (tiles; equals `reach` when there is no heading).
- Produces: `LEVELS[i].aheadTiles: number` (112 at flyRadius 8).

- [ ] **Step 1: Write the failing tests**

`tests/build-budget.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { flightBudget } from '../src/render/build-budget.js';

describe('flight build budget', () => {
  it('builds one chunk a frame while the world is built far enough ahead', () => {
    expect(flightBudget(120, 112, false)).toBe(1);
    expect(flightBudget(112, 112, true)).toBe(1);
  });
  it('gives more time the further behind it is, up to a cap', () => {
    expect(flightBudget(96, 112, false)).toBe(3);
    expect(flightBudget(0, 112, false)).toBe(6);
  });
  it('lets a touch device, whose frames are twice as long, spend more of each', () => {
    expect(flightBudget(0, 112, true)).toBe(10);
    expect(flightBudget(40, 112, true)).toBe(10);
  });
  it('treats an unknown reach as far behind', () => {
    expect(flightBudget(undefined, 112, false)).toBe(6);
  });
});
```

Append to `tests/chunk-prefetch.test.js`, inside `describe('chunks ahead of a moving player', ...)`:

```js
  it('measures how far the world is built ahead, apart from beside and behind', () => {
    const chunks = new Chunks(new THREE.Scene(), game, models);
    // everything built except a column of chunks two to the west
    chunks.update(x, z, 999, 3);
    for (let dz = -3; dz <= 3; dz++) {
      const c = chunks.map.get(ccx - 2 + ',' + (ccz + dz));
      chunks.scene.remove(c.terrain, c.water, c.lava, c.objects);
      chunks.map.delete(ccx - 2 + ',' + (ccz + dz));
    }
    chunks.update(x, z, 0, 3, 0, { x: 60, z: 0 }); // no time to build: only measure
    expect(chunks.reach).toBeLessThan(2 * CHUNK); // something is missing close by...
    expect(chunks.reachAhead).toBe(3 * CHUNK); // ...but not ahead
    chunks.update(x, z, 0, 3, 0, { x: -60, z: 0 });
    expect(chunks.reachAhead).toBeLessThan(2 * CHUNK);
    chunks.update(x, z, 0, 3, 0, null);
    expect(chunks.reachAhead).toBe(chunks.reach);
  });
```

With a budget of 0, `update` builds nothing: its loop runs while `built < Math.min(budget, missing.length)`, which is false from the start. So these calls only measure.

Append to `tests/quality.test.js`, in the last `it` block:

```js
    for (const l of LEVELS) expect(l.aheadTiles).toBe(l.flyRadius * CHUNK_TILES - 16);
    expect(LEVELS[CEILING.high].aheadTiles).toBe(112);
```

with `const CHUNK_TILES = 16;` at the top of the file.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run tests/build-budget.test.js tests/chunk-prefetch.test.js tests/quality.test.js`
Expected: build-budget cannot be found; `reachAhead` is undefined; `aheadTiles` is undefined.

- [ ] **Step 3: Implement**

`src/render/build-budget.js`:

```js
// How long, in ms, a frame may spend building chunks while flying. The world should be built at
// least `target` tiles ahead of the plane. While it is, one chunk a frame is enough (one is always
// built). Behind, the frame may spend a little more for every chunk-width short, up to a cap. A touch
// device's frames are twice as long (30 a second), so it may spend more of each and still build
// about as many chunks a second as a desktop at 60.
const CAP = 6, TOUCH_CAP = 10, PER_TILES = 8;

export function flightBudget(aheadReach, target, touch) {
  if (aheadReach >= target) return 1;
  const short = Number.isFinite(aheadReach) ? target - aheadReach : Infinity;
  return Math.min(touch ? TOUCH_CAP : CAP, 1 + short / PER_TILES);
}
```

In `chunks.js` `update()`, replace the line that sets `this.reach` with:

```js
    // the nearest chunk still to build, less the way across the player's own chunk
    this.reach = (built < missing.length ? Math.max(0, Math.sqrt(missing[built][0]) - 1.2) : radius) * CHUNK;
    // the same, counting only what lies ahead (within 30° of the way the player is going)
    this.reachAhead = this.reach;
    if (heading && (heading.x || heading.z)) {
      const len = Math.hypot(heading.x, heading.z), hx = heading.x / len, hz = heading.z / len;
      let near = radius + 1.2;
      for (let i = built; i < missing.length; i++) {
        const [d2, mx, mz] = missing[i], dx = mx - ccx, dz = mz - ccz, d = Math.sqrt(d2);
        if (d > 0 && (dx * hx + dz * hz) / d >= 0.866 && d < near) near = d;
      }
      this.reachAhead = Math.min(radius, Math.max(0, near - 1.2)) * CHUNK;
    }
```

In `quality.js`, add `aheadTiles` to every level, equal to `flyRadius * 16 - 16`: 64, 80, 96, 112, 112, 112, 112, 112 for flyRadius 5, 6, 7, 8, 8, 8, 8, 8. Add one line to the comment above `LEVELS`: `aheadTiles: how far ahead of a plane the world should be built before more time goes to building it.`

In `main.js`, change the chunk call in `step()` to:

```js
  const flyMs = game.flying ? flightBudget(chunks.reachAhead, lv.aheadTiles, touchDevice) : 4;
  chunks.update(p.x, p.z, game.flying ? 8 : 2, aloft || airView > 0.05 ? lv.flyRadius : lv.radius, flyMs, travelling);
```

and import `flightBudget` from `./render/build-budget.js`. Update the comment above the call: "in the air, enough time to keep the world built `aheadTiles` ahead of the plane (see build-budget.js)".

- [ ] **Step 4: Run the tests**

Run: `npx vitest run tests/build-budget.test.js tests/chunk-prefetch.test.js tests/quality.test.js tests/frame-budget.test.js`
Expected: all pass.

- [ ] **Step 5: Measure**

```bash
node scripts/bench-chunks.mjs flight --fps 60 --adapt
node scripts/bench-chunks.mjs flight --fps 30 --adapt
```

Twice each. Pass: median ahead ≥ 110 at both, chunk p95 ≤ 10 ms (60) and ≤ 16 ms (30). If 30 fps misses the reach target, raise `TOUCH_CAP` in steps of 2 and re-measure. The bench passes `touch = fps < 45`. If 60 fps misses its p95 limit, lower `CAP`. Record each try in the Results table.

- [ ] **Step 6: Commit**

```bash
git add -- src/render/build-budget.js src/render/chunks.js src/render/quality.js src/main.js tests/build-budget.test.js tests/chunk-prefetch.test.js tests/quality.test.js docs/superpowers/plans/2026-12-02-farther-view.md && git commit -m "fix(flight): build chunks as fast as the plane needs, at 30 fps too" -- src/render/build-budget.js src/render/chunks.js src/render/quality.js src/main.js tests/build-budget.test.js tests/chunk-prefetch.test.js tests/quality.test.js docs/superpowers/plans/2026-12-02-farther-view.md
```

---

### Task 3: Distant chunks

**Files:**
- Create: `src/render/distant.js`
- Modify: `src/render/chunks.js` (export `ahead`)
- Test: `tests/distant.test.js`

**Interfaces:**
- Consumes: `buildTerrain`, `CHUNK` (terrain.js); `toGeometry`, `turnOf`, `ahead` (chunks.js); `mergeModels` (voxel.js); `roofItem`, `roofTurn` (world/castle-roofs.js); `STOREY` (world/worldstate.js).
- Produces:
  - `distantList(world, gen, models, cx, cz) -> placement[]`
  - `class DistantChunks { constructor(scene, game, models, chunks); map: Map<string, {cx, cz, land, water, objects}>; version: number; reach: number; update(px, pz, { radius, fullRadius, ms, heading, isFull }); dispose() }`
  - `chunks` gives the shared materials `chunks.terrainMat` and `chunks.objectMat`.

- [ ] **Step 1: Write the failing tests**

```js
// tests/distant.test.js
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Game } from '../src/game/game.js';
import { buildModels } from '../src/render/models.js';
import { Chunks, CHUNK } from '../src/render/chunks.js';
import { DistantChunks, distantList } from '../src/render/distant.js';

describe('distant chunks', () => {
  const game = new Game({ seed: 7 });
  const models = buildModels();
  const { x, z } = game.player;
  const ccx = Math.floor(x / CHUNK), ccz = Math.floor(z / CHUNK);
  const ring = (c) => Math.max(Math.abs(c.cx - ccx), Math.abs(c.cz - ccz));
  const setup = () => {
    const scene = new THREE.Scene();
    const chunks = new Chunks(scene, game, models);
    chunks.update(x, z, 999, 3);
    const distant = new DistantChunks(scene, game, models, chunks);
    const isFull = (cx, cz) => chunks.map.has(cx + ',' + cz);
    return { scene, chunks, distant, isFull };
  };

  it('fills the ring between the full chunks and the distant radius, and nothing else', () => {
    const { distant, isFull } = setup();
    distant.update(x, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    expect(distant.map.size).toBe(11 * 11 - 7 * 7);
    for (const c of distant.map.values()) {
      expect(ring(c)).toBeGreaterThan(3);
      expect(ring(c)).toBeLessThanOrEqual(5);
    }
    expect(distant.reach).toBeGreaterThanOrEqual(4.5 * CHUNK);
  });

  it('draws each chunk with at most three meshes, without shadows, out of reach of the cursor', () => {
    const { chunks, distant, isFull } = setup();
    distant.update(x, z, { radius: 4, fullRadius: 3, ms: Infinity, heading: null, isFull });
    for (const c of distant.map.values()) {
      const meshes = [c.land, c.water, c.objects].filter(Boolean);
      expect(meshes.length).toBeLessThanOrEqual(3);
      for (const m of meshes) {
        expect(m.castShadow).toBe(false);
        expect(m.receiveShadow).toBe(false);
      }
    }
    const near = new Set(chunks.nearMeshes(x, z));
    for (const c of distant.map.values()) for (const m of [c.land, c.water, c.objects]) expect(near.has(m)).toBe(false);
  });

  it('lets a distant chunk go only once its full chunk is there', () => {
    const { chunks, distant, isFull } = setup();
    distant.update(x, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    const step = x + CHUNK; // one chunk east: the ring moves
    distant.update(step, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    // ccx+4 is now inside the full radius, but no full chunk was built there yet: the distant one stays
    expect(distant.map.has(ccx + 4 + ',' + ccz)).toBe(true);
    chunks.update(step, z, 999, 3);
    distant.update(step, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    expect(distant.map.has(ccx + 4 + ',' + ccz)).toBe(false);
    for (const key of distant.map.keys()) expect(chunks.map.has(key)).toBe(false);
  });

  it('builds nothing with a radius no larger than the full one', () => {
    const { distant, isFull } = setup();
    distant.update(x, z, { radius: 3, fullRadius: 3, ms: Infinity, heading: null, isFull });
    expect(distant.map.size).toBe(0);
    distant.update(x, z, { radius: 0, fullRadius: 3, ms: Infinity, heading: null, isFull });
    expect(distant.map.size).toBe(0);
  });

  it('lists trees, buildings and roofs, and leaves out the small things', () => {
    let trees = 0, small = 0;
    for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) {
      for (const pl of distantList(game.world, game.gen, models, ccx + dx, ccz + dz)) {
        const id = [...models].find(([, m]) => m === pl.m)?.[0] ?? '';
        if (id.startsWith('tree_')) trees++;
        if (/^(flower|tallgrass|stick|pebble|clam|glowcap|vine)/.test(id)) small++;
      }
    }
    expect(trees).toBeGreaterThan(0);
    expect(small).toBe(0);
  });

  it('rebuilds a distant chunk when the world there changes', () => {
    const { distant, isFull } = setup();
    distant.update(x, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    const key = ccx + 5 + ',' + ccz, before = distant.map.get(key).objects.geometry;
    game.world.set((ccx + 5) * CHUNK + 3, ccz * CHUNK + 3, { t: 'stone_wall', placed: true });
    distant.update(x, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    expect(distant.map.get(key).objects.geometry).not.toBe(before);
  });
});
```

`world.set(x, z, obj)` (`src/world/worldstate.js`) places an object at ground level and fires `onChange`.

- [ ] **Step 2: Run it and see it fail**

Run: `npx vitest run tests/distant.test.js`
Expected: cannot find `../src/render/distant.js`.

- [ ] **Step 3: Export `ahead` from chunks.js**

Change `const ahead = (d2, dx, dz, hx, hz) =>` to `export const ahead = (d2, dx, dz, hx, hz) =>`.

- [ ] **Step 4: Write `distant.js`**

```js
// The distant ring: past the chunks drawn in full, a ring of cheap stand-ins out to about 120 tiles,
// so forests, towns and castles are seen from far off instead of bare coloured hills. Each is the
// ground, the water surface and the larger things standing on it (trees, rocks, walls, houses and
// their roofs, the first storey of a tower) merged into three meshes, with no shadows, no small
// plants, no storeys above the first and nothing the cursor can point at. When the player comes
// near, the full chunk is built first and the stand-in goes after, so there is never a hole.
import * as THREE from 'three';
import { hash2 } from '../core/noise.js';
import { buildTerrain, CHUNK } from './terrain.js';
import { toGeometry, turnOf, ahead } from './chunks.js';
import { mergeModels } from './voxel.js';
import { roofItem, roofTurn } from '../world/castle-roofs.js';
import { STOREY } from '../world/worldstate.js';

// too small to see from a hundred tiles, and many: left out
const SMALL = /^(flower|tallgrass|stick|pebble|clam|glowcap|vine|crop|soil|torch)/;

// What a distant chunk draws: [{ m, x, y, z, rot, scale }], ready for mergeModels.
export function distantList(world, gen, models, cx, cz) {
  const out = [];
  const model = (id) => (models.has(id) ? models.get(id) : null);
  const add = (id, x, y, z, rot = 0, scale = 1) => {
    const m = model(id);
    if (m) out.push({ m, x, y, z, rot, scale });
  };
  for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) {
    for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
      const tile = gen.tile(x, z), px = x + 0.5, pz = z + 0.5;
      const roof = world.getRoof(x, z);
      if (roof) add(roofItem(roof), px, tile.h + 1.55, pz, roofTurn(roof));
      const first = world.cell(x, z, 1);
      if (first?.obj && !SMALL.test(first.obj.t)) add(first.obj.t, px, tile.h + STOREY, pz, turnOf(first.obj));
      const obj = world.get(x, z);
      if (!obj || obj.t === 'empty' || SMALL.test(obj.t)) continue;
      const y = tile.water ? tile.bed : tile.h;
      if (obj.placed) {
        const id = obj.t === 'door' ? 'door_closed' : obj.t === 'gate' ? 'gate' : obj.t === 'fence' ? 'fence_post' : obj.t;
        add(id, px, y, pz, turnOf(obj));
        continue;
      }
      // grown things look as they do close up: the same variant, turn and size (see Chunks.buildObjects)
      const alt = obj.tier ? obj.t + '@' + obj.tier : obj.t + '#' + ((hash2(x, z, 95) * 3) | 0);
      const tall = obj.t.startsWith('tree_');
      add(models.has(alt) ? alt : obj.t, px, y, pz, (hash2(x, z, 91) * 4) | 0, tall ? 0.8 + hash2(x, z, 92) * 0.5 : 0.85 + hash2(x, z, 92) * 0.3);
    }
  }
  return out;
}

export class DistantChunks {
  // chunks: the full chunks, for their materials (the same shaders, so nothing new to compile)
  constructor(scene, game, models, chunks) {
    this.scene = scene;
    this.world = game.world;
    this.gen = game.gen;
    this.models = models;
    this.landMat = chunks.terrainMat;
    this.objectMat = chunks.objectMat;
    this.waterMat = new THREE.MeshLambertMaterial({ vertexColors: true }); // still and solid from afar
    this.map = new Map();
    this.version = 0; // counts the chunks built and let go, for what is cut out round them
    this.reach = 0; // how far out, in tiles, everything is built (full or distant)
    this.dirty = new Set();
    this.failed = new Set(); // chunks that threw while building: left as far land until changed
    this.world.onChange((x, z) => {
      const key = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
      if (this.map.has(key)) this.dirty.add(key);
      this.failed.delete(key);
    });
  }

  // radius / fullRadius: chunks out from the player's own. isFull(cx, cz): is a full chunk built there?
  // ms: time this frame may spend building. heading: { x, z } while travelling fast, or null.
  update(px, pz, { radius, fullRadius, ms, heading, isFull }) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    // let go of those with a full chunk in their place, and those left behind
    for (const [key, c] of this.map) {
      const ring = Math.max(Math.abs(c.cx - ccx), Math.abs(c.cz - ccz));
      if (isFull(c.cx, c.cz) || ring > radius + 1 || radius <= fullRadius) this.drop(key, c);
    }
    if (radius <= fullRadius) {
      this.reach = 0;
      return;
    }
    const missing = [];
    const len = heading ? Math.hypot(heading.x, heading.z) : 0, hx = len ? heading.x / len : 0, hz = len ? heading.z / len : 0;
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) <= fullRadius) continue;
        const cx = ccx + dx, cz = ccz + dz, key = cx + ',' + cz;
        if (this.map.has(key) || isFull(cx, cz) || this.failed.has(key)) continue;
        const d2 = dx * dx + dz * dz;
        missing.push([len ? ahead(d2, dx, dz, hx, hz) : d2, cx, cz, d2]);
      }
    }
    missing.sort((a, b) => a[0] - b[0]);
    const start = performance.now();
    let built = 0;
    while (built < missing.length && performance.now() - start < ms) {
      const [, cx, cz] = missing[built++];
      this.build(cx, cz);
    }
    const left = missing.slice(built).reduce((m, e) => Math.min(m, e[3]), Infinity);
    this.reach = (left === Infinity ? radius : Math.max(0, Math.sqrt(left) - 1.2)) * CHUNK;
    // changed chunks, nearest first, with what time is left
    if (this.dirty.size) {
      const todo = [...this.dirty].map((key) => this.map.get(key)).filter(Boolean)
        .sort((a, b) => Math.hypot(a.cx - ccx, a.cz - ccz) - Math.hypot(b.cx - ccx, b.cz - ccz));
      for (const c of todo) {
        if (performance.now() - start >= ms) break;
        this.dirty.delete(c.cx + ',' + c.cz);
        this.drop(c.cx + ',' + c.cz, c);
        this.build(c.cx, c.cz);
      }
      for (const key of this.dirty) if (!this.map.has(key)) this.dirty.delete(key);
    }
  }

  build(cx, cz) {
    const key = cx + ',' + cz;
    try {
      const t = buildTerrain(this.gen, cx, cz);
      const mesh = (geo, mat) => {
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = m.receiveShadow = false;
        m.matrixAutoUpdate = false; // they never move
        return m;
      };
      const land = mesh(toGeometry(t.land), this.landMat);
      const water = t.water.pos.length ? mesh(toGeometry(t.water), this.waterMat) : null;
      const list = distantList(this.world, this.gen, this.models, cx, cz);
      const objects = list.length ? mesh(toGeometry(mergeModels(list)), this.objectMat) : null;
      this.scene.add(...[land, water, objects].filter(Boolean));
      this.map.set(key, { cx, cz, land, water, objects });
      this.version++;
    } catch (err) {
      this.failed.add(key);
      if (!this.warned) console.warn('A distant chunk could not be built and is left as far land', key, err);
      this.warned = true;
    }
  }

  drop(key, c) {
    for (const m of [c.land, c.water, c.objects]) {
      if (!m) continue;
      this.scene.remove(m);
      m.geometry.dispose();
    }
    this.map.delete(key);
    this.dirty.delete(key);
    this.version++;
  }

  dispose() {
    for (const [key, c] of this.map) this.drop(key, c);
    this.waterMat.dispose();
  }
}
```

Lava is left out. It is rare, and from afar the far mesh's lava colour shows through the cut, because FarLand only cuts where a mesh covers the ground. If a lava field looks wrong in Task 5's screenshots, add `t.lava` as a fourth mesh using `chunks.lavaMat`.

`buildTerrain`'s parts come from `maker().done()`: `{ pos, norm, col, idx }` (plus `rock` and `lip` for the land), so `t.water.pos.length` is 0 for a chunk with no water. `roofItem(roof)` gives the model id `Chunks.buildObjects` passes to `M.get`. `add()` skips any id `models` lacks.

- [ ] **Step 5: Run the tests**

Run: `npx vitest run tests/distant.test.js tests/chunk-prefetch.test.js tests/frame-budget.test.js`
Expected: all pass.

- [ ] **Step 6: Measure the cost of one distant chunk**

```bash
node scripts/bench-chunks.mjs walk --distant 7
node scripts/bench-chunks.mjs walk --distant 5
```

Record the reach median and the distant ms p95. Pass: reach median ≥ 112 at ring 7, and distant ms p95 ≤ 3 (the budget is 2 ms; one chunk always overshoots a little).

- [ ] **Step 7: Commit**

```bash
git add -- src/render/distant.js src/render/chunks.js tests/distant.test.js docs/superpowers/plans/2026-12-02-farther-view.md && git commit -m "feat(view): distant chunks, cheap stand-ins out to about 120 tiles" -- src/render/distant.js src/render/chunks.js tests/distant.test.js docs/superpowers/plans/2026-12-02-farther-view.md
```

---

### Task 4: The ring in the game, sized by the quality level

**Files:**
- Modify: `src/render/quality.js` (levels gain `distantRadius` and `distantMs`)
- Modify: `src/main.js` (create `DistantChunks`, update it after the chunks, include it in `builtOut`)
- Test: append to `tests/quality.test.js`

**Interfaces:**
- Consumes: `DistantChunks` (Task 3); `LEVELS[i].radius`.
- Produces: `LEVELS[i].distantRadius: number` (chunks; 0 = no ring) and `LEVELS[i].distantMs: number`.

- [ ] **Step 1: Write the failing test**

Append to the last `it` of `tests/quality.test.js`:

```js
    // the distant ring: as far as 7 chunks at the top, none at the bottom, and shrunk before the resolution is cut
    expect(LEVELS[CEILING.high].distantRadius).toBe(7);
    expect(LEVELS[CEILING.balanced].distantRadius).toBe(7);
    expect(LEVELS[0].distantRadius).toBe(0);
    const firstScaleCut = LEVELS.findIndex((l) => l.scale === 1); // levels below this draw at less than full resolution
    expect(LEVELS[firstScaleCut].distantRadius).toBeLessThan(7);
    for (let i = 1; i < LEVELS.length; i++) expect(LEVELS[i].distantRadius).toBeGreaterThanOrEqual(LEVELS[i - 1].distantRadius);
    for (const l of LEVELS) if (l.distantRadius) expect(l.distantRadius).toBeGreaterThan(l.radius);
```

- [ ] **Step 2: Run it and see it fail**

Run: `npx vitest run tests/quality.test.js`
Expected: `distantRadius` is undefined.

- [ ] **Step 3: Add the fields**

`distantRadius` by level index 0..7: **`0, 0, 0, 0, 5, 7, 7, 7`**. A ring of 3 would add nothing, since every level with a ring has a full radius of 3. Level 4 (the first at full resolution) has 5. Levels 0–3, where the resolution is cut, have none. So the ring is cut before the resolution.

`distantMs` by level: `0, 0, 0, 0, 1.5, 2, 2, 2`.

Add to the comment above `LEVELS`: `distantRadius: chunks out to which the cheap distant ring reaches (0 none); distantMs: its time each frame.`

- [ ] **Step 4: Wire it into `main.js`**

After `const chunks = new Chunks(scene, game, models);`:

```js
// the cheap ring past the full chunks, out to about 120 tiles (see render/distant.js)
const distant = new DistantChunks(scene, game, models, chunks);
```

In `step()`, right after `chunks.update(...)` (and before `farLand.update`):

```js
  // the distant ring, on foot only (in the air the full chunks already reach as far), after the full
  // chunks so a stand-in is let go the frame its full chunk is built
  distant.update(p.x, p.z, {
    radius: aloft || airView > 0.05 ? 0 : lv.distantRadius, fullRadius: lv.radius, ms: lv.distantMs, heading: travelling,
    isFull: (cx, cz) => chunks.map.has(cx + ',' + cz),
  });
```

Also count it in the probe, next to the chunk counters: `probe.count('distant', distant.map.size);`.

Where the haze is worked out (`const builtOut = Math.hypot(chunks.reach ?? 0, aboveGround) - 34;`), use whichever reaches further:

```js
  const builtOut = Math.hypot(Math.max(chunks.reach ?? 0, distant.reach), aboveGround) - 34;
```

Import `DistantChunks` from `./render/distant.js`.

- [ ] **Step 5: Run the tests and check in the pane**

Run: `npx vitest run tests/quality.test.js tests/distant.test.js`

In the Browser pane (restart `dev-still`, new `*.localhost` name, `?play&perf`), with the level held at 7:
1. In open country, record calls and triangles with `__emberglade` and the ring at 7. Then set the ring to 0 by holding `__quality.index = 3`, which has the same full radius. The difference is the ring's cost. Pass: ≤ 400 calls.
2. In the City of Beginning, at level 7: total calls ≤ 973.
3. Take a screenshot on foot, looking across open land toward a forest or town 60–120 tiles away. Trees and buildings should stand where the far mesh used to be bare.
4. Walk about 80 tiles in one direction (move `game.player.x` 2 tiles every 100 ms) and watch for holes at the edge of the full chunks. There must be none.

Add `distant` to the `window.__emberglade = { game, chunks, ... }` object in the dev block of `main.js` (it then reads `{ game, chunks, distant, ... }`), so step 1 can read `__emberglade.distant.map.size`.

- [ ] **Step 6: Commit**

```bash
git add -- src/render/quality.js src/main.js tests/quality.test.js docs/superpowers/plans/2026-12-02-farther-view.md && git commit -m "feat(view): the distant ring in the game, as far as the quality level allows" -- src/render/quality.js src/main.js tests/quality.test.js docs/superpowers/plans/2026-12-02-farther-view.md
```

---

### Task 5: No gaps: the far land cut by both, reaching 384 tiles, inside the fog

**Files:**
- Modify: `src/render/farland.js` (`FAR_RADIUS`)
- Modify: `src/render/sky.js` (`update` takes a fog limit)
- Modify: `src/main.js` (FarLand `built` and version, camera far, fog limit)
- Test: append to `tests/dressing.test.js`

**Interfaces:**
- Consumes: `distant.map`, `distant.version` (Task 3/4).
- Produces: `Sky.update(..., far = 0, fogLimit = Infinity)`, a new last parameter.

- [ ] **Step 1: Write the failing tests**

Append to `tests/dressing.test.js`, beside the existing FarLand tests:

```js
  it('reaches far enough for the view from a plane, inside the camera and the fog', () => {
    expect(FAR_RADIUS).toBe(384);
    expect(FAR_RADIUS % FAR_STEP).toBe(0);
  });

  it('is cut away under distant chunks as well as full ones, and nowhere else', () => {
    const n = 9;
    const full = new Set(['1,1']), distantSet = new Set(['2,2']);
    const idx = farIndex(n, 0, 0, FAR_STEP, (cx, cz) => full.has(cx + ',' + cz) || distantSet.has(cx + ',' + cz));
    const all = farIndex(n, 0, 0, FAR_STEP, () => false);
    // a chunk is two far cells across (16 / 8), so each covered chunk takes away 2 x 2 cells of 6 indices
    expect(all.length - idx.length).toBe(2 * 4 * 6);
  });
```

Also add a Sky fog test, in a new `describe` in the same file or in `tests/quality.test.js`, whichever already imports `Sky`. Grep `import { Sky` in `tests/`. If none does, put it in `tests/dressing.test.js` and import `Sky` from `../src/render/sky.js`:

```js
  it('never lets the fog clear past the end of the far land', () => {
    const scene = new THREE.Scene();
    const sky = new Sky(scene);
    sky.update(0.3, 0, 90, 0, 64, new THREE.Vector3(0, 120, 60), 0, false, null, 0, 400, 360);
    expect(scene.fog.far).toBeLessThanOrEqual(360);
    expect(scene.fog.near).toBeLessThan(scene.fog.far);
  });
```

If `Sky`'s constructor needs `document` (its star or cloud textures), add the same `globalThis.document ??=` stub used in `tests/fx-programs.test.js`.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run tests/dressing.test.js`
Expected: `FAR_RADIUS` is 256; the fog far exceeds 360.

- [ ] **Step 3: Implement**

`farland.js`: `export const FAR_RADIUS = 384; // tiles out from the player: past what the fog shows from a plane`.

`sky.js` `update(...)`: add `fogLimit = Infinity` as the last parameter, and after the two lines that set `fog.near` and `fog.far`:

```js
    // never clear past the end of the far land: its edge stays inside thick fog
    this.scene.fog.far = Math.min(this.scene.fog.far, fogLimit);
    this.scene.fog.near = Math.min(this.scene.fog.near, this.scene.fog.far - 20);
```

`main.js`:
- `new THREE.PerspectiveCamera(35, 1, 0.5, 300)` → `new THREE.PerspectiveCamera(35, 1, 0.5, 420)`, with a comment: `// far: past the far land's edge (FAR_RADIUS) as seen from a plane, so nothing is cut off before the fog`.
- The FarLand construction:

```js
const farLand = new FarLand(scene, game.gen, (cx, cz) => chunks.map.has(cx + ',' + cz) || distant.map.has(cx + ',' + cz)); // the land beyond the chunks, cut away under both kinds
```

  This must come after `const distant = ...`. Move the `distant` line above `farLand` if needed.
- `farLand.update(p.x, p.z, chunks.version);` → `farLand.update(p.x, p.z, chunks.version + distant.version);`
- The `sky.update(...)` call: add a last argument, `FAR_RADIUS - 24`. Import `FAR_RADIUS` from `./render/farland.js`.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run tests/dressing.test.js tests/distant.test.js tests/quality.test.js`
Expected: all pass.

- [ ] **Step 5: Check the far land keeps up in flight, and measure its rebuild**

In the pane, fly the dev plane east at 72 tiles a second at 70 above the ground for 20 s (the Task 2 loop). Each second, read the FarLand's state. It is not exposed, so add `farLand` to the `window.__emberglade` dev handle: `__emberglade.farLand.work` (null when idle) and `cx`. Pass: `cx` moves along with the plane, never more than 64 tiles behind.

Time one rebuild headless (97 × 97 = 9409 samples). In a scratch script, construct `FarLand` with `game.gen` and call `update()` until `work` is null, timing each call. If a call takes more than 4 ms, lower `ROWS` from 9 to 6. A rebuild then takes 17 frames (0.28 s at 60 fps), still inside the 0.44 s the plane takes to cross a 32-tile snap. Record the per-call ms in the Results table.

Take screenshots from the plane at 70 up, looking ahead and to the side. Pass: no band of empty sky between the land and the fog.

- [ ] **Step 6: Commit**

```bash
git add -- src/render/farland.js src/render/sky.js src/main.js tests/dressing.test.js docs/superpowers/plans/2026-12-02-farther-view.md && git commit -m "fix(view): far land under the distant ring too, out to 384 tiles, always inside the fog" -- src/render/farland.js src/render/sky.js src/main.js tests/dressing.test.js docs/superpowers/plans/2026-12-02-farther-view.md
```

---

### Task 6: Final check against the success criteria

- [ ] **Step 1: Tests**

Stop the dev server. Run `npx vitest run tests/build-budget.test.js tests/distant.test.js tests/chunk-prefetch.test.js tests/quality.test.js tests/dressing.test.js tests/frame-budget.test.js tests/fx-programs.test.js tests/settled-memo.test.js tests/perf-probe.test.js`. All must pass. Then run the full suite. Compare its failures with project 1's list (the same 14 files fail on main without this work). Any new failing file has to be checked in a clean `.claude/worktrees` copy, using `--config` with a local config that drops the `.claude/**` exclude, before blaming or clearing this work.

- [ ] **Step 2: Benchmarks**

```bash
node scripts/bench-chunks.mjs flight --fps 60 --adapt
node scripts/bench-chunks.mjs flight --fps 30 --adapt
node scripts/bench-chunks.mjs walk --distant 7
```

Run each twice, and record the final row in the Results table.

- [ ] **Step 3: Verdict**

Add a `## Verdict` section to this plan, one line per success criterion from the spec, each PASS or FAIL with its numbers. Commit it:

```bash
git add -- docs/superpowers/plans/2026-12-02-farther-view.md && git commit -m "docs(view): project 2 results against its success criteria" -- docs/superpowers/plans/2026-12-02-farther-view.md
```

## Verdict (Task 6, 2026-12-03)

- **FAIL — Flight detail at least 110 tiles ahead at 30 and 60 fps.** 60 fps passes at 123.9 median (109.8 minimum), with chunk work p95 7.5–7.7 ms. 30 fps reaches 109.8 median (102.7 minimum), with p95 7.8–7.9 ms: 0.2 tile below the strict reach threshold, though 47.4 tiles better than the 62.4 baseline.
- **PASS — On-foot detail reaches at least 112 tiles at the top level.** Both final ring-7 runs reach 112.0 median; distant work p95 is 2.1–2.2 ms.
- **PASS — Ring draw-call cost stays within limits.** Open country is 270 total calls, so the ring's increment is necessarily below the 400-call cap; the city marker measurement is 213 total calls, below the 973 cap.
- **PASS — Nothing visible inside the fog is left undrawn.** FarLand is unit-tested to cut beneath both full and distant chunks; its 384-tile edge is capped behind fog at 360, headless flight keeps its center within 40.1 tiles of the plane, and live flight showed no empty band or traversal hole.
- **PASS — Required test and build gates.** The focused gate passes 57/57 tests; the full suite passes 1313/1316 tests. The two tier-ladder failures reproduce at the pre-work commit, and the load-only hermitage failure passes alone. The production build succeeds. A real phone was not tested.
