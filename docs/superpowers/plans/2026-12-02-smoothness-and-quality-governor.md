# Smoothness and Quality Governor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make flying, fights and towns measurably smoother, and add one automatic quality governor that holds 60 fps on desktop and 30 on touch, inside the player's preset.

**Architecture:** A dev-only perf probe and three benchmark scenarios come first and gate every later change. `Quality` (`src/render/quality.js`) replaces `Resolution` and owns resolution scale, chunk radius, shadows and effect density. Chunk building gets a flight-aware prefetch that warms the generator's tile cache in spare frame time. Skill effects keep their shader programs alive and cap live effects. Moving terrain to a Web Worker is a gated spike: it ships only if the worker's output is provably identical to the main thread's.

**Tech Stack:** three.js (WebGL), Vite, Vitest. Plain ES modules, no TypeScript.

**Spec:** `docs/superpowers/specs/2026-12-02-smoothness-and-quality-governor-design.md`

## Global Constraints

- Targets: **16.7 ms frame on desktop, 33.3 ms on touch** (`matchMedia('(pointer: coarse)')`).
- The player's preset (`settings.graphics`: `low | balanced | high`) is a **ceiling**. The governor never goes above it, and starts at it.
- On foot, the chunk radius never goes above `3` (today's `RADIUS`). In the air it never goes above `8` (`FLY_RADIUS`). A farther view is project 2.
- Every new path falls back to today's behaviour. Nothing new is saved, and no save format changes.
- **Shared working tree:** other sessions edit `src/main.js`, `src/render/chunks.js` and others at the same time. Make surgical edits only. Commit only the files your task names (`git commit -- <paths>`), never `git add -A`.
- **Files are CRLF.** `sed -i` and whole-file writes turn them LF. Edit existing files with the Edit tool, or with a CRLF-aware script.
- **Run Vitest from PowerShell at `D:\`:** `cd D:\Code\GameDev\survival-craft; npx vitest run <file>`. Git Bash `/d/` paths break the config. Use `--silent=false` to see `console.log` from passing tests.
- Dev server for checks in the Browser pane: use a fresh `*.localhost` host name (see memory: a dev page crashes on another build's save), e.g. `http://perf1.localhost:5183/?perf`.
- Prose in comments follows the codebase voice: plain sentences, no jargon headers.
- A change that does not improve its scenario's p95 or p99 against the baseline is reverted, and noted in the Results table.

## File Structure

| File | Responsibility |
|---|---|
| `src/render/perf-probe.js` (new) | Frame-time ring buffer and stats (avg, p95, p99, worst), plus per-frame counters. Pure, testable. |
| `src/dev/perf-overlay.js` (new) | DOM overlay for `?perf`, and `window.__bench(name)` scenarios. Dev only. |
| `src/render/quality.js` (new) | The `Quality` governor: levels, ceilings, stepping, cooldown. Pure, testable. Replaces `resolution.js`. |
| `src/render/resolution.js` (delete) | Superseded by `quality.js`. |
| `src/render/fx-programs.js` (new) | Keeps one live material per skill-effect shader variant, so programs are never released mid-fight, and compiles them at load. |
| `src/render/skillfx.js` (modify) | Effect cap (`maxFx`), and uses the factories exported for `fx-programs.js`. |
| `src/render/chunks.js` (modify) | `update()` takes a heading for prefetch ordering; `warm()` pre-samples tiles; shadow casting limited to near chunks. |
| `src/main.js` (modify) | Wires probe, `Quality` and prefetch. Small edits at ~259–267, ~998, ~2536, ~2749, ~3059. |
| `tests/perf-probe.test.js`, `tests/quality.test.js`, `tests/fx-programs.test.js`, `tests/chunk-prefetch.test.js` (new) | Unit tests. |
| `tests/frame-budget.test.js` (modify) | Drop the `Resolution` block (moved into `quality.test.js`); keep the chunk redraw block. |

## Results table (filled in as tasks land)

| Step | flight avg/p95/p99/worst | fight avg/p95/p99/worst, programs | town avg/p95/p99/worst, calls | Kept? |
|---|---|---|---|---|
| Baseline (Task 2) | chunk ms/frame 19.3 / 25.5 / 33.9 / 34–72 | 16.7 / 16.8 / 16.8 / 16.9 (vsync-bound on this desktop); programs 12 at load → 14 at the first effect → 15 mid-fight → back to 14 as effects end | | — |
| Settled-cell memo (found in Task 2) | chunk ms/frame 7.3 / 11.7 / 17.4 / 37–50 | | | yes |
| Gradual tile-cache eviction | chunk ms/frame 7.9 / 12.3 / 22.8 / 266–383 | | | **no**, reverted |
| Task 4: ahead-first order + tile warm-up, 5 ms flying budget | 7.7 / 12.4 / 18.9 / 51–60; built reach 132–141 tiles (was 83–88) | | | yes (reach) |
| Task 4: same, flying budget 1 ms (one chunk a frame) | **5.1 / 8.6 / 14.7 / 21–23**; reach 124 tiles | | | **yes** |
| Task 5, first try: `renderer.compile` at load | | programs still flicker 24 ↔ 26 on every cast: compiled before the torch light was added (3 point lights, the game draws with 4) | | no, replaced |
| Task 5: kept materials drawn once in the first real frame, effects capped by level | | **programs flat at 17** through 14 s of casting (one-time +1 when a new creature first shows) | | **yes** |
| Town baseline (City of Beginning, top level, shadows on) | | | calls 718, tris 1.61M; shadows off: calls 201–208, tris 0.45–0.49M (shadow pass is 72% of draws) | — |
| Task 6: chunk shadows within shadowRing 2 (top levels) | | | calls 649, tris 1.34M | yes |
| Task 6: shadowRing 1 (levels below Balanced's top) | | | calls 534, tris 0.81M | yes |

Task 6 Step 4 (fire lights) is not needed: `Fires` already keeps only 3 lights (`LIGHTS = 3` in effects.js).
Most of the town's remaining shadow casters are villager and creature rigs (17 to 25 meshes each). Merging
those into fewer meshes would be the next step for towns. It is left for later, because it is a change to
how characters are built.

### How flight is measured (changed in Task 2)

The Browser pane runs at about 3 frames a second while the app window is not in front, so its frame times
mean nothing. Flight is measured headless in Node instead: `scratchpad/bench/flight.mjs <repo root> <label>`
builds `Game({ seed: 7 })` and `Chunks`, then moves the player 1.2 tiles east for each of 900 frames, calling
`chunks.update(x, z, 8, FLY_RADIUS, 5)` as `main.js` does in flight, and reports the chunk work per frame.
Three runs each; the machine runs other sessions' tests at the same time, so the worst frame is noisy and
avg / p95 / p99 are what count. Fight (shader `programs`) and town (`calls`) are counts, not timings, so
they are still read from the `?perf` overlay in the pane.

### Findings that change the plan

- **A chunk took about 16 ms to build, and 76% of it was `world.cell` → `gen.upperAt` → `settledCell`**:
  the camps, cities, landmarks, dungeons and all 48 fortresses were searched again for every storey
  (19 levels) of every tile. `Worldgen.settledAt` now keeps the answer per cached tile (a `WeakMap` keyed by
  the tile object, so it is forgotten exactly when the tile cache forgets the tile). One chunk now
  takes about 4 ms. Ground tiles take about 2.4 ms of that and ground meshing about 1 ms.
- So **Task 7 (terrain worker) can save at most about 1 ms a chunk** of meshing (plus about 2.4 ms of tile sampling,
  if the worker could own the generator, which needs functions copied across). It is not worth its risk. Task 7
  is **dropped**. Task 4's warm-up covers the tile-sampling share on the main thread, with no copying.
- Dropping the tile cache an eighth at a time instead of all at once made flight worse (repeated three
  times, alternating A/B), so the all-at-once clear stays.

---

### Task 1: Perf probe and `?perf` overlay

**Files:**
- Create: `src/render/perf-probe.js`
- Create: `src/dev/perf-overlay.js`
- Modify: `src/main.js` (frame loop ~line 2533, after the renderer is created ~line 257)
- Test: `tests/perf-probe.test.js`

**Interfaces:**
- Produces: `class PerfProbe { constructor(size = 600); frame(ms); count(name, value); summary() -> { frames, avg, p95, p99, worst, peak: { [name]: number } }; reset() }`
- Produces: `installPerfOverlay({ probe, renderer, game, chunks }) -> { tick() }` (dev only)

- [ ] **Step 1: Write the failing test**

```js
// tests/perf-probe.test.js
import { describe, it, expect } from 'vitest';
import { PerfProbe } from '../src/render/perf-probe.js';

describe('perf probe', () => {
  it('reports average, percentiles and the worst frame', () => {
    const p = new PerfProbe(100);
    for (let i = 1; i <= 100; i++) p.frame(i); // 1..100 ms
    const s = p.summary();
    expect(s.frames).toBe(100);
    expect(s.avg).toBeCloseTo(50.5);
    expect(s.p95).toBe(95);
    expect(s.p99).toBe(99);
    expect(s.worst).toBe(100);
  });

  it('keeps only the last `size` frames and ignores stalls', () => {
    const p = new PerfProbe(10);
    for (let i = 0; i < 50; i++) p.frame(16);
    p.frame(5000); // a hidden tab: says nothing about the game
    p.frame(0);
    expect(p.summary().frames).toBe(10);
    expect(p.summary().worst).toBe(16);
  });

  it('keeps the peak of each counter until reset', () => {
    const p = new PerfProbe();
    p.count('calls', 300);
    p.count('calls', 120);
    expect(p.summary().peak.calls).toBe(300);
    p.reset();
    expect(p.summary().peak.calls).toBeUndefined();
    expect(p.summary().frames).toBe(0);
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run (PowerShell): `cd D:\Code\GameDev\survival-craft; npx vitest run tests/perf-probe.test.js`
Expected: FAIL, cannot find `../src/render/perf-probe.js`.

- [ ] **Step 3: Write the probe**

```js
// src/render/perf-probe.js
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
```

- [ ] **Step 4: Run it and see it pass**

Run: `npx vitest run tests/perf-probe.test.js`
Expected: 3 passed.

- [ ] **Step 5: Write the overlay (dev only)**

```js
// src/dev/perf-overlay.js
// The ?perf readout on the dev server: frame times and the busiest counters, refreshed twice a second.
export function installPerfOverlay({ probe, renderer }) {
  const box = Object.assign(document.createElement('pre'), { id: 'perf-overlay' });
  Object.assign(box.style, { position: 'fixed', left: '8px', bottom: '8px', margin: 0, padding: '6px 9px', background: 'rgba(20,18,14,0.82)', color: '#f2e6c9', font: '12px/1.35 monospace', zIndex: 50, pointerEvents: 'none' });
  document.body.append(box);
  let shown = 0;
  return {
    tick(now) {
      const info = renderer.info;
      probe.count('calls', info.render.calls);
      probe.count('triangles', info.render.triangles);
      probe.count('programs', info.programs?.length ?? 0);
      if (now - shown < 500) return;
      shown = now;
      const s = probe.summary(), f = (v) => v.toFixed(1);
      box.textContent = `avg ${f(s.avg)}  p95 ${f(s.p95)}  p99 ${f(s.p99)}  worst ${f(s.worst)} ms\n` +
        `calls ${info.render.calls} (peak ${s.peak.calls ?? 0})  tris ${info.render.triangles}  programs ${info.programs?.length ?? 0}\n` +
        `chunk build ${f(s.peak.chunkMs ?? 0)} ms peak  uploads ${s.peak.chunkBuilt ?? 0} peak`;
    },
  };
}
```

- [ ] **Step 6: Wire it into `main.js`**

Below `const resolution = new Resolution();` (~line 259) add:

```js
// ?perf on the dev server: frame times and draw calls in a corner (see dev/perf-overlay.js)
const probe = new PerfProbe();
const perfOverlay = import.meta.env.DEV && params.get('perf') !== null ? installPerfOverlay({ probe, renderer }) : null;
```

Add the imports beside the `Resolution` import (~line 73):

```js
import { PerfProbe } from './render/perf-probe.js';
import { installPerfOverlay } from './dev/perf-overlay.js';
```

Check that `params` (the URL search params used for `?boss`) is defined before line 259. If it is defined later, move these two lines to just after its definition.

In `frame(now)` (~line 2536), before `last = now;`, add `probe.frame(now - last);`.

Around the `chunks.update(...)` call (~line 2749), measure it:

```js
  const chunkStart = performance.now(), chunkCount = chunks.map.size;
  chunks.update(p.x, p.z, game.flying ? 8 : 2, aloft || airView > 0.05 ? FLY_RADIUS : undefined, game.flying ? 5 : 4);
  probe.count('chunkMs', performance.now() - chunkStart);
  probe.count('chunkBuilt', Math.max(0, chunks.map.size - chunkCount));
```

After the frame's `renderer.render(scene, camera)` call, add `perfOverlay?.tick(now);`. To find the right line, grep for `renderer.render(scene, camera)` in the frame path.

- [ ] **Step 7: Check it in the Browser pane**

Start the dev server (`preview_start` with the project's launch config) and open `http://perf1.localhost:<port>/?perf`. Confirm the overlay shows numbers that change, and that the console has no errors. Open the page without `?perf` and confirm there is no overlay.

- [ ] **Step 8: Commit**

```bash
git commit -m "feat(perf): a dev-only frame-time probe and ?perf overlay" -- src/render/perf-probe.js src/dev/perf-overlay.js src/main.js tests/perf-probe.test.js
```

(Add the files first with `git add -- <same paths>`. The commit message ends with the `Co-Authored-By` line.)

---

### Task 2: Benchmark scenarios and the baseline

**Files:**
- Modify: `src/dev/perf-overlay.js` (add `window.__bench`)
- Modify: `docs/superpowers/plans/2026-12-02-smoothness-and-quality-governor.md` (Results table)

**Interfaces:**
- Consumes: `PerfProbe` and `installPerfOverlay` from Task 1, and `window.__game` (dev handle, `main.js:254`).
- Produces: `window.__bench(name: 'flight' | 'fight' | 'town') -> Promise<string>`, which resolves to a summary line.

- [ ] **Step 1: Find the hooks the scenarios need**

Read these and note the exact calls:
- Spawning the dev plane: `main.js` ~3173 (the `DEV: plane` block, pressing P). Find the function it calls, so the bench can board without a key press.
- Spawning enemies: grep `tests/` for `spawnEnemy|addEnemy|enemies.push` to find the call tests use. The memory note "spawned creatures vanish" says to spawn and act in the same call, and to keep them near the player.
- Casting a skill: grep `game.js` for `cast(` or `useSkill(`.
- The Beginning City centre: `game.gen.beginningCity` `{ x, z }`.

- [ ] **Step 2: Add the scenarios to `installPerfOverlay`**

Add parameters to `installPerfOverlay({ probe, renderer, game, board, spawnFight, castLoop })`. `main.js` passes small closures built from Step 1's findings, so `perf-overlay.js` holds no game knowledge. Then:

```js
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const line = (name) => {
    const s = probe.summary(), f = (v) => v.toFixed(1);
    return `${name}: avg ${f(s.avg)} p95 ${f(s.p95)} p99 ${f(s.p99)} worst ${f(s.worst)} | calls ${s.peak.calls} tris ${s.peak.triangles} programs ${s.peak.programs} chunkMs ${f(s.peak.chunkMs ?? 0)}`;
  };
  window.__bench = async (name) => {
    const p = game.player;
    if (name === 'flight') {
      board(); // the dev plane, where the player stands
      probe.reset();
      const start = performance.now();
      while (performance.now() - start < 30000) { // straight east at full speed, 30 s
        p.x += 1.4; // fixed step per tick so every run covers the same ground
        await wait(16);
      }
    } else if (name === 'fight') {
      spawnFight(12); // twelve foes round the player, spawned and engaged in one call
      probe.reset();
      await castLoop(30000); // cast the loadout's skills in turn for 30 s
    } else if (name === 'town') {
      const city = game.gen.beginningCity;
      p.x = city.x; p.z = city.z;
      await wait(3000); // let the town build
      probe.reset();
      await wait(20000); // the camera turn is done by the closure below in main.js
    }
    const out = line(name);
    console.log(out);
    return out;
  };
```

If Step 1 shows the plane is moved by input, not by `p.x`, replace the `p.x += 1.4` loop with holding the forward key through the same input path the dev plane uses. Keep the route and duration fixed.

- [ ] **Step 3: Record the baseline**

Run each scenario three times on a fresh `*.localhost` page, keeping the Browser pane visible (a hidden pane runs at about 30 fps and skews the numbers). Use the median run. Paste the lines into the Results table as **Baseline**. Run phone emulation (`resize_window` preset mobile) once for each scenario and add a "Baseline (touch)" row.

- [ ] **Step 4: Commit**

```bash
git commit -m "feat(perf): flight, fight and town benchmarks; baseline recorded" -- src/dev/perf-overlay.js src/main.js docs/superpowers/plans/2026-12-02-smoothness-and-quality-governor.md
```

---

### Task 3: `Quality` governor (replaces `Resolution`)

**Files:**
- Create: `src/render/quality.js`
- Delete: `src/render/resolution.js`
- Modify: `src/main.js` (~73, ~259–267, ~998, ~2536, ~2749)
- Modify: `tests/frame-budget.test.js` (remove the `Resolution` import and its `describe` block)
- Test: `tests/quality.test.js`

**Interfaces:**
- Produces:
  - `LEVELS`: an array, lowest first, of `{ scale, radius, flyRadius, shadows, shadowSize, effects }`.
  - `CEILING`: `{ low: number, balanced: number, high: number }`, index into `LEVELS`.
  - `class Quality { constructor({ preset, touch }); setPreset(preset); restart(); frame(ms, { fighting = false } = {}) -> boolean; get level(); index; target }`.
- Consumed later: `level.effects` (Task 5), `level.radius` and `level.flyRadius` (Task 4).

- [ ] **Step 1: Write the failing test**

```js
// tests/quality.test.js
import { describe, it, expect } from 'vitest';
import { Quality, LEVELS, CEILING } from '../src/render/quality.js';

// Feed `seconds` of frames `ms` apart; -> how many times the level changed.
const run = (q, ms, seconds, opts) => {
  let changes = 0;
  for (let t = 0; t < seconds * 1000; t += ms) if (q.frame(ms, opts)) changes++;
  return changes;
};

describe('quality governor', () => {
  it('starts at the preset ceiling and never climbs above it', () => {
    for (const preset of ['low', 'balanced', 'high']) {
      const q = new Quality({ preset, touch: false });
      expect(q.index).toBe(CEILING[preset]);
      run(q, 5, 60);
      expect(q.index).toBe(CEILING[preset]);
    }
  });

  it('leaves a desktop at 60 fps alone, and a phone at 30 fps alone', () => {
    const desk = new Quality({ preset: 'high', touch: false });
    expect(run(desk, 16.7, 30)).toBe(0);
    const phone = new Quality({ preset: 'high', touch: true });
    expect(run(phone, 33.3, 30)).toBe(0);
  });

  it('steps down one level at a time while frames are slow, with a cooldown between steps', () => {
    const q = new Quality({ preset: 'high', touch: false });
    const top = q.index;
    run(q, 30, 2.1);
    expect(q.index).toBe(top - 1);
    run(q, 30, 3); // still inside the 4 s cooldown
    expect(q.index).toBe(top - 1);
    run(q, 30, 60);
    expect(q.index).toBe(0);
  });

  it('cuts effects first and the view radius last', () => {
    const top = LEVELS[CEILING.high];
    const next = LEVELS[CEILING.high - 1];
    expect(next.effects).toBeLessThan(top.effects);
    expect(next.radius).toBe(top.radius);
    expect(LEVELS[0].radius).toBeLessThan(top.radius);
    expect(LEVELS[0].shadows).toBe(false);
  });

  it('steps back up after time to spare, but not during a fight', () => {
    const q = new Quality({ preset: 'high', touch: false });
    run(q, 30, 20);
    const low = q.index;
    run(q, 8, 30, { fighting: true });
    expect(q.index).toBe(low);
    run(q, 8, 60); // each step up takes about 6 s: cooldown, then two quick judgements
    run(q, 8, 60);
    expect(q.index).toBe(CEILING.high);
  });

  it('ignores a hidden tab or a stall, and a new preset starts afresh at its ceiling', () => {
    const q = new Quality({ preset: 'high', touch: false });
    expect(q.frame(1000)).toBe(false);
    run(q, 40, 20);
    q.setPreset('balanced');
    expect(q.index).toBe(CEILING.balanced);
  });

  it('keeps the old limits: on foot 3 chunks at most, in the air 8, never below half resolution', () => {
    for (const l of LEVELS) {
      expect(l.radius).toBeLessThanOrEqual(3);
      expect(l.flyRadius).toBeLessThanOrEqual(8);
      expect(l.scale).toBeGreaterThanOrEqual(0.5);
    }
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `npx vitest run tests/quality.test.js`
Expected: FAIL, cannot find `../src/render/quality.js`.

- [ ] **Step 3: Write the governor**

```js
// src/render/quality.js
// Keeps the frame rate up on whatever the game runs on, by choosing how much to draw. The player's
// chosen quality is the most it will ever draw. When frames come slowly for a couple of seconds it
// draws less, one level at a time: fewer effects first, then softer shadows, then a lower resolution,
// then fewer chunks, and shadows off last. Once frames come quickly for a while it draws more again,
// but never in the middle of a fight, so a battle is not drawn at three qualities in a minute.
// A desktop aims at 60 frames a second; a touch device at a steady 30.

// Lowest first. scale: share of the preset's resolution. radius / flyRadius: chunks kept built round
// the player on foot and in the air. shadowSize: shadow map size. effects: share of skill effects kept.
export const LEVELS = [
  { scale: 0.5, radius: 2, flyRadius: 5, shadows: false, shadowSize: 1024, effects: 0.35 },
  { scale: 0.6, radius: 2, flyRadius: 6, shadows: true, shadowSize: 1024, effects: 0.35 },
  { scale: 0.7, radius: 3, flyRadius: 7, shadows: true, shadowSize: 1024, effects: 0.35 },
  { scale: 0.85, radius: 3, flyRadius: 8, shadows: true, shadowSize: 1024, effects: 0.5 },
  { scale: 1, radius: 3, flyRadius: 8, shadows: true, shadowSize: 1024, effects: 0.5 },
  { scale: 1, radius: 3, flyRadius: 8, shadows: true, shadowSize: 2048, effects: 0.75 },
  { scale: 1, radius: 3, flyRadius: 8, shadows: true, shadowSize: 2048, effects: 1 },
];
// The most each preset may draw. Low has no shadows, as before.
export const CEILING = { low: 0, balanced: 4, high: LEVELS.length - 1 };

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
```

The `balanced` ceiling (index 4) matches today's balanced (full resolution at density 1, shadows on). `high` adds the 2048 shadow map, which today's code does not set explicitly. Step 5 sets it, and Task 8 measures whether 2048 is worth it.

- [ ] **Step 4: Run it and see it pass**

Run: `npx vitest run tests/quality.test.js`
Expected: 7 passed. If "steps down one level at a time" fails on the cooldown arithmetic, fix `quality.js`, not the test. The test states the spec's 4 s rule.

- [ ] **Step 5: Wire it into `main.js`**

Replace the import at ~line 73:

```js
import { Quality } from './render/quality.js';
```

Replace `const resolution = new Resolution(); ...` and `applyGraphics()` (~259–265) with:

```js
// how much is drawn, chosen afresh as the frame rate rises and falls (see render/quality.js)
const touchDevice = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const quality = new Quality({ preset: settings.graphics, touch: touchDevice });
function applyGraphics() {
  const low = settings.graphics === 'low';
  const density = settings.graphics === 'high' ? 2 : 1;
  const level = quality.level;
  renderer.setPixelRatio(Math.min(devicePixelRatio, density) * (low ? 0.75 : 1) * level.scale);
  renderer.shadowMap.enabled = level.shadows;
  skillFx?.setEffects?.(level.effects); // Task 5 adds this. Optional chaining keeps load order safe.
  sunShadowSize?.(level.shadowSize);
}
```

`sunShadowSize` is a small function defined next to where the sun's shadow camera is configured. Grep `shadow.mapSize` in `src/render/sky.js` and `src/main.js`. If the sun light lives in `sky.js`, add a method there:

```js
  // the shadow map's size: sharper shadows cost more to draw
  setShadowSize(size) {
    const s = this.sun.shadow;
    if (s.mapSize.x === size) return;
    s.mapSize.set(size, size);
    s.map?.dispose();
    s.map = null; // three.js makes it again at the new size
  }
```

Then define `const sunShadowSize = (size) => sky?.setShadowSize(size);` with `let`/hoisting arranged so it is safe before `sky` exists. The simplest safe form is a function declaration that checks `typeof sky !== 'undefined'`. Call `applyGraphics()` once more right after `const sky = new Sky(scene);` (~line 341).

The menu callback (~998):

```js
  onGraphics: () => {
    quality.setPreset(settings.graphics); // a quality just chosen is tried at its full level first
    applyGraphics();
  },
```

The frame loop (~2536):

```js
  if (quality.frame(now - last, { fighting: game.inCombat })) applyGraphics();
```

The chunk call (~2749) now takes its radius from the level:

```js
  const lv = quality.level;
  chunks.update(p.x, p.z, game.flying ? 8 : 2, aloft || airView > 0.05 ? lv.flyRadius : lv.radius, game.flying ? 5 : 4);
```

Leave `FLY_RADIUS` imported: other code (lines 3262, 3341) uses fixed radii for showcases, which stays as it is.

- [ ] **Step 6: Delete `resolution.js` and move its tests**

Delete `src/render/resolution.js`. In `tests/frame-budget.test.js`, delete the `Resolution, FLOOR` import line, the `run` helper and the `describe('drawing resolution follows the frame rate', ...)` block. Keep the `chunks drawn again after a change` block unchanged. Grep for any other `resolution.js` import: `rg "render/resolution" src tests`. Expected: none.

- [ ] **Step 7: Run the affected tests**

Run: `npx vitest run tests/quality.test.js tests/frame-budget.test.js`
Expected: all pass.

- [ ] **Step 8: Check it in the Browser pane, and measure**

Open `?perf`. Confirm the game loads and the console has no errors. Change Scene quality in the menu between Low, Balanced and High, and confirm shadows switch off on Low. With phone emulation, run `__bench('fight')` and watch the level settle (log `quality.index` from the console through a dev handle: add `if (import.meta.env.DEV) window.__quality = quality;`). Add the numbers for all three scenarios to the Results table.

- [ ] **Step 9: Commit**

```bash
git rm --cached src/render/resolution.js  # only if git still tracks it after the delete
git commit -m "feat(quality): one governor for resolution, chunk radius, shadows and effects" -- src/render/quality.js src/render/resolution.js src/main.js src/render/sky.js tests/quality.test.js tests/frame-budget.test.js docs/superpowers/plans/2026-12-02-smoothness-and-quality-governor.md
```

---

### Task 4: Flight prefetch: build ahead of the plane, warm tiles in spare time

**Files:**
- Modify: `src/render/chunks.js` (`update()` ~223–247; new `warm()`)
- Modify: `src/main.js` (the chunk call ~2749)
- Test: `tests/chunk-prefetch.test.js`

**Interfaces:**
- Consumes: `Quality.level.flyRadius` (Task 3).
- Produces: `Chunks.update(px, pz, budget, radius, ms, heading = null)`, where `heading` is `{ x, z }`, the travel direction per second (or null). And `Chunks.warm(px, pz, heading, ms)`, which samples tiles of the next missing chunks ahead until `ms` runs out.

Why: today the missing list is sorted by distance alone, so a plane spends its budget on chunks beside and behind it. And each `create()` pays for every `gen.tile` of the chunk in that frame. Warming the tile cache (`Worldgen.cache`, up to 200 000 tiles) in the frame's leftover time moves that cost to frames that have time to spare.

- [ ] **Step 1: Write the failing test**

```js
// tests/chunk-prefetch.test.js
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Game } from '../src/game/game.js';
import { buildModels } from '../src/render/models.js';
import { Chunks, CHUNK } from '../src/render/chunks.js';

describe('chunks ahead of a moving player', () => {
  const game = new Game({ seed: 7 });
  const { x, z } = game.player;
  const ccx = Math.floor(x / CHUNK), ccz = Math.floor(z / CHUNK);

  it('builds the chunks ahead before those behind when heading east', () => {
    const chunks = new Chunks(new THREE.Scene(), game, buildModels());
    chunks.update(x, z, 1, 3); // only the player's own chunk
    const order = [];
    const create = chunks.create.bind(chunks);
    chunks.create = (cx, cz) => { order.push([cx - ccx, cz - ccz]); create(cx, cz); };
    chunks.update(x, z, 6, 3, Infinity, { x: 60, z: 0 });
    // every chunk built this frame lies on the east side or in the player's own column
    for (const [dx] of order) expect(dx).toBeGreaterThanOrEqual(0);
  });

  it('with no heading, keeps today\'s nearest-first order', () => {
    const chunks = new Chunks(new THREE.Scene(), game, buildModels());
    const order = [];
    const create = chunks.create.bind(chunks);
    chunks.create = (cx, cz) => { order.push((cx - ccx) ** 2 + (cz - ccz) ** 2); create(cx, cz); };
    chunks.update(x, z, 9, 3);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('warms tiles of the next chunk ahead without building it', () => {
    const chunks = new Chunks(new THREE.Scene(), game, buildModels());
    chunks.update(x, z, 99, 1);
    const before = game.gen.cache.size;
    chunks.warm(x, z, { x: 60, z: 0 }, 50);
    expect(game.gen.cache.size).toBeGreaterThan(before);
    expect(chunks.map.size).toBe(9); // nothing new was built
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `npx vitest run tests/chunk-prefetch.test.js`
Expected: the first test fails (west chunks are built), and the third fails (`chunks.warm is not a function`).

- [ ] **Step 3: Implement the ordering and `warm()`**

In `chunks.js`, change the `update` signature and the sort:

```js
  update(px, pz, budget = 2, radius = RADIUS, ms = Infinity, heading = null) {
```

Replace `missing.sort((a, b) => a[0] - b[0]);` with:

```js
    // Moving fast, the chunks ahead come first: a chunk counts as nearer by how far it lies along the
    // way the player is going, so a plane flies into built ground and not past the edge of it.
    if (heading && (heading.x || heading.z)) {
      const len = Math.hypot(heading.x, heading.z);
      const hx = heading.x / len, hz = heading.z / len;
      for (const m of missing) {
        const dx = m[1] - ccx, dz = m[2] - ccz;
        m[3] = m[0] - 4 * (dx * hx + dz * hz) * Math.sqrt(m[0]);
      }
      missing.sort((a, b) => a[3] - b[3]);
    } else missing.sort((a, b) => a[0] - b[0]);
```

The `this.reach` line reads `missing[built][0]` (true squared distance) and stays correct, because index 0 still holds the distance.

Add a method after `update`:

```js
  // Sample the ground of the next chunks still to build, ahead first, until `ms` has passed, so that
  // building them later finds every tile already worked out. Nothing is drawn here.
  warm(px, pz, heading, ms) {
    if (!(ms > 0)) return;
    const start = performance.now();
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    const len = heading ? Math.hypot(heading.x, heading.z) : 0;
    const hx = len ? heading.x / len : 0, hz = len ? heading.z / len : 0;
    const ahead = [];
    for (let dz = -FLY_RADIUS - 1; dz <= FLY_RADIUS + 1; dz++) {
      for (let dx = -FLY_RADIUS - 1; dx <= FLY_RADIUS + 1; dx++) {
        if (this.map.has(ccx + dx + ',' + (ccz + dz))) continue;
        const d2 = dx * dx + dz * dz;
        if (d2 > (FLY_RADIUS + 1) ** 2) continue;
        ahead.push([d2 - 4 * (dx * hx + dz * hz) * Math.sqrt(d2), ccx + dx, ccz + dz]);
      }
    }
    ahead.sort((a, b) => a[0] - b[0]);
    for (const [, cx, cz] of ahead) {
      for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) {
        for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) this.gen.tile(x, z);
        if (performance.now() - start >= ms) return;
      }
    }
  }
```

Check that `this.gen` is the field name used in `Chunks` (grep `this.gen =` in `chunks.js`). The tests above use `game.gen`.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run tests/chunk-prefetch.test.js tests/frame-budget.test.js`
Expected: all pass. If the first test fails because the player's own column has a chunk at dx = -1 built first (radius rounding), check what was built. The rule is that nothing with dx < 0 is built while east chunks are missing within budget 6. Adjust the weight `4` only if the spec's intent ("ahead first") still holds.

- [ ] **Step 5: Wire it into `main.js`**

Keep a heading from the player's motion, and give `warm()` the frame's spare time. Near the chunk call (~2749):

```js
  // which way, and how fast, the player is travelling, from the last frame's move
  heading.x = dt > 0 ? (p.x - lastPos.x) / dt : 0;
  heading.z = dt > 0 ? (p.z - lastPos.z) / dt : 0;
  lastPos.x = p.x; lastPos.z = p.z;
  const moving = Math.hypot(heading.x, heading.z) > 8 ? heading : null; // only fast travel steers the order
  const lv = quality.level;
  chunks.update(p.x, p.z, game.flying ? 8 : 2, aloft || airView > 0.05 ? lv.flyRadius : lv.radius, game.flying ? 5 : 4, moving);
```

with `const heading = { x: 0, z: 0 }, lastPos = { x: p.x, z: p.z };` declared once, beside `let airView`. A teleport makes one huge heading for one frame, which is harmless (it only reorders).

At the end of `frame(now)`, after rendering, warm with what is left of the frame:

```js
  // what is left of this frame's time goes to working out the ground of the chunks to come
  const spare = quality.target - (performance.now() - now) - 2;
  if (moving && spare > 1) chunks.warm(p.x, p.z, moving, Math.min(spare, 6));
```

`moving` must be in scope there. Hoist it to a `let` beside `heading` if `step()` and `frame()` are separate functions.

- [ ] **Step 6: Measure**

Run `__bench('flight')` three times and record the median in the Results table. Pass mark: flight p99 lower than baseline, and peak `chunkMs` under 6 ms. If `chunkMs` is still over 6, lower the flying build budget from 8 to 4 chunks per frame and measure again. With warm tiles, fewer chunks per frame may keep up. Record which budget was kept.

- [ ] **Step 7: Commit**

```bash
git commit -m "perf(chunks): build ahead of fast travel and warm its tiles in spare frame time" -- src/render/chunks.js src/main.js tests/chunk-prefetch.test.js docs/superpowers/plans/2026-12-02-smoothness-and-quality-governor.md
```

---

### Task 5: Fights: keep effect shaders alive, and cap live effects

**Files:**
- Create: `src/render/fx-programs.js`
- Modify: `src/render/skillfx.js` (export the three factories; `setEffects()`; cap in `play()`)
- Modify: `src/main.js` (warm-up after the scene is built, ~line 353)
- Test: `tests/fx-programs.test.js`

**Interfaces:**
- Consumes: `Quality.level.effects` (Task 3) via `skillFx.setEffects(share)`.
- Produces: `export const FX_VARIANTS: THREE.Material[]`, `export function warmFxPrograms(renderer, camera)`, `SkillFx.setEffects(share: number)`, `SkillFx.maxFx: number`.

Why: three.js shares one shader program between materials with the same settings, and frees the program when the last material using it is disposed. Skill effects dispose their materials when they end, so a quiet moment between casts frees the program, and the next cast compiles it again mid-fight. Keeping one material of each kind alive for the whole session stops that, without changing how effects make their materials.

- [ ] **Step 1: List the variants**

The material settings `skillfx.js` uses today (counted from the source):
- `glow(hex, opacity)`: `MeshBasicMaterial` transparent, `depthWrite: false`, `DoubleSide`, `fog: false`
- `stoneOf(hex, ember)`: `MeshLambertMaterial` `flatShading`, transparent, emissive
- `markOf(hex, opacity)`: `MeshBasicMaterial` transparent, `depthWrite: false`, `polygonOffset`, `fog: false`
- `MeshBasicMaterial({ color, fog: false })`, opaque (black-hole core, crystal)
- `LineBasicMaterial({ color, transparent: true, fog: false })` (lightning)

Grep `new THREE\.[A-Za-z]*Material` across `skillfx.js` and `effects.js` again before writing code, and add any variant not listed.

- [ ] **Step 2: Write the failing test**

```js
// tests/fx-programs.test.js
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { FX_VARIANTS, programKey } from '../src/render/fx-programs.js';
import { SkillFx } from '../src/render/skillfx.js';

// What decides a three.js program, as far as these materials differ.
describe('skill effect shader programs', () => {
  it('has one live material for every kind of material the effects make', () => {
    const keys = new Set(FX_VARIANTS.map(programKey));
    const made = [];
    const scene = new THREE.Scene();
    const add = scene.add.bind(scene);
    scene.add = (...objs) => {
      for (const o of objs) o.traverse?.((m) => m.material && made.push(...[].concat(m.material)));
      return add(...objs);
    };
    const handlers = [];
    const game = { on: (fn) => handlers.push(fn), topAt: () => 0, ground: () => 0, actives: [], player: { x: 0, z: 0 } };
    const fx = new SkillFx(scene, game);
    fx.ring(0, 0, 2, 0xff0000);
    for (const m of made) expect(keys.has(programKey(m))).toBe(true);
  });

  it('caps live effects by the chosen share, ending the oldest first', () => {
    const game = { on: () => {}, topAt: () => 0, ground: () => 0, actives: [], player: { x: 0, z: 0 } };
    const fx = new SkillFx(new THREE.Scene(), game);
    fx.setEffects(0.35);
    const ended = [];
    for (let i = 0; i < fx.maxFx + 5; i++) fx.play(10, () => {}, () => ended.push(i));
    expect(fx.fx.length).toBe(fx.maxFx);
    expect(ended).toEqual([0, 1, 2, 3, 4]);
  });
});
```

If `SkillFx`'s constructor needs more of `game` than this stub has, extend the stub with the missing fields the error names. Do not change `SkillFx` for the test's sake.

- [ ] **Step 3: Run it and see it fail**

Run: `npx vitest run tests/fx-programs.test.js`
Expected: FAIL, cannot find `../src/render/fx-programs.js`.

- [ ] **Step 4: Write `fx-programs.js`**

```js
// src/render/fx-programs.js
// One material of every kind the skill effects use, kept for the whole session. three.js lets go of
// a shader program once the last material using it is gone, and effects throw their materials away
// as they end, so without these a quiet moment between casts meant the next cast built its shader
// again, a stall in the middle of a fight. Built and compiled at load instead.
import * as THREE from 'three';

export const FX_VARIANTS = [
  new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), // glow
  new THREE.MeshLambertMaterial({ flatShading: true, transparent: true }), // stone
  new THREE.MeshLambertMaterial({ flatShading: true, transparent: true, emissive: 0x330000 }), // glowing stone
  new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false }), // mark
  new THREE.MeshBasicMaterial({ fog: false }), // solid dark core
  new THREE.LineBasicMaterial({ transparent: true, fog: false }), // lightning
];

// The settings that make two of these materials need different programs.
export const programKey = (m) =>
  [m.type, m.transparent, m.depthWrite, m.side, m.fog, m.flatShading, !!m.polygonOffset].join('|');

// Draw each one once, out of sight, so every program exists before the first fight.
export function warmFxPrograms(renderer, camera) {
  const scene = new THREE.Scene();
  const box = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  for (const m of FX_VARIANTS) {
    if (m.isLineBasicMaterial) scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0.01, 0)]), m));
    else scene.add(new THREE.Mesh(box, m));
  }
  scene.add(new THREE.AmbientLight(), new THREE.DirectionalLight());
  renderer.compile(scene, camera);
}
```

`programKey` leaves out `emissive`: in three.js, emissive is a uniform, not a program switch. The test only checks that every made material shares a key with a live one. If Step 1 found a variant whose key is missing, add a material for it here.

Note that the lights in the warm-up scene must match the main scene's light count and kinds for Lambert programs to be reused (the light count is part of the program). Before writing `warmFxPrograms`, grep for the lights `main.js` and `sky.js` add to the scene (`DirectionalLight`, `HemisphereLight`, `AmbientLight`, `PointLight`). Simpler and exact: compile against the **real** scene. Add the variant meshes to the real scene, invisible-but-rendered (`mesh.frustumCulled = false; mesh.scale.setScalar(1e-4)`), call `renderer.compile(scene, camera)`, and leave them there. Prefer that version. Its signature becomes `warmFxPrograms(renderer, scene, camera)`.

- [ ] **Step 5: Add the cap to `SkillFx`**

In the constructor, after `this.fx = [];`:

```js
    this.maxFx = 48; // passing effects alive at once: the oldest end early past this (see setEffects)
```

Add the method and change `play()`:

```js
  // share: how much of the full show of effects is drawn, from the quality level (1 all of it)
  setEffects(share) {
    this.maxFx = Math.max(8, Math.round(48 * share));
    this.sparks.limit = Math.max(120, Math.round(520 * share));
  }

  play(life, update, dispose = () => {}) {
    while (this.fx.length >= this.maxFx) this.fx.shift().dispose(); // the oldest ends early
    this.fx.push({ age: 0, life, update, dispose });
  }
```

`this.sparks.limit` assumes `Sparks` (in `effects.js`) has an emit loop that can honour a limit. Read `Sparks` first. If it has a fixed `count` and wraps round, add a `limit` field that the emitter wraps at (`this.next = (this.next + 1) % Math.min(this.limit ?? this.count, this.count)`). If that is not a one-line change, leave sparks alone and drop that line. The cap on `fx` is the part the spec requires.

- [ ] **Step 6: Run the tests**

Run: `npx vitest run tests/fx-programs.test.js tests/magic-and-skills.test.js tests/weapon-effects-aerial-velaris.test.js`
Expected: all pass.

- [ ] **Step 7: Warm up at load in `main.js`**

After `const skillFx = new SkillFx(scene, game);` (~353), and after the sky and lights exist:

```js
warmFxPrograms(renderer, scene, camera); // every effect's shader is ready before the first fight
```

Import `warmFxPrograms` from `./render/fx-programs.js`. `applyGraphics()` from Task 3 already calls `skillFx?.setEffects?.(level.effects)`. Call `applyGraphics()` once after `skillFx` exists, so the cap starts at the level.

- [ ] **Step 8: Measure**

Run `__bench('fight')` three times. Pass mark: `programs` peak equals its value at the start of the run (no new programs mid-fight), and p99 is lower than baseline. Record in the Results table.

- [ ] **Step 9: Commit**

```bash
git commit -m "perf(fights): effect shaders kept ready all session, live effects capped by quality" -- src/render/fx-programs.js src/render/skillfx.js src/render/effects.js src/main.js tests/fx-programs.test.js docs/superpowers/plans/2026-12-02-smoothness-and-quality-governor.md
```

---

### Task 6: Towns: measurement-led fixes

**Files:**
- Modify: `src/render/chunks.js` (shadow casting by distance, in `update()`)
- Modify: other files only if the measurements in Step 1 point to them
- Test: `tests/chunk-prefetch.test.js` (append)

**Interfaces:**
- Produces: `Chunks.shadowRing: number`. Chunks farther than this (Chebyshev distance in chunks) do not cast shadows.

- [ ] **Step 1: Find where the town frame goes**

In the Browser pane, at the Beginning City with `?perf`, take these readings and write them in the Results table:
1. `calls` and `triangles` from the overlay.
2. The same, with shadows off (`renderer.shadowMap.enabled = false` in the console via `__quality` / a temporary handle). The difference is the shadow pass.
3. The number of `PointLight`s in the scene: `__scene` handle → `scene.getObjectsByProperty('isPointLight', true).length`, and how many are on (`intensity > 0`).

Decide by these rules:
- If the shadow pass costs more than 25% of calls or frame time → do Step 2.
- If more than 4 point lights are on at once → do Step 4.
- If neither → write "town within target: <numbers>" in the Results table and skip to Step 5.

- [ ] **Step 2: Write the failing test for distance-limited shadows**

Append to `tests/chunk-prefetch.test.js`:

```js
describe('shadows near the player only', () => {
  it('casts shadows from chunks within shadowRing and not beyond', () => {
    const game = new Game({ seed: 7 });
    const { x, z } = game.player;
    const chunks = new Chunks(new THREE.Scene(), game, buildModels());
    chunks.shadowRing = 1;
    chunks.update(x, z, 99, 3);
    const ccx = Math.floor(x / CHUNK), ccz = Math.floor(z / CHUNK);
    for (const c of chunks.map.values()) {
      const ring = Math.max(Math.abs(c.cx - ccx), Math.abs(c.cz - ccz));
      expect(c.objects.castShadow).toBe(ring <= 1);
      expect(c.roof.castShadow).toBe(ring <= 1);
    }
  });
});
```

Run: `npx vitest run tests/chunk-prefetch.test.js`
Expected: FAIL (every chunk casts).

- [ ] **Step 3: Implement it**

In the `Chunks` constructor: `this.shadowRing = 2; // chunks further than this from the player cast no shadow`.

At the end of `update()`, after the removal loop and before the `redraw` calls:

```js
    // only the land near the player throws shadows: the far chunks are hazy and small, and drawing
    // every town's walls twice (once for the shadow) was most of the cost of standing in a city
    for (const c of this.map.values()) {
      const near = Math.max(Math.abs(c.cx - ccx), Math.abs(c.cz - ccz)) <= this.shadowRing;
      c.objects.castShadow = c.roof.castShadow = near;
      for (let l = 1; l <= TOP_LEVEL; l++) if (c.upper[l]) c.upper[l].castShadow = c.upperRoof[l].castShadow = near;
    }
```

Run the test again. Expected: PASS. Measure the town scenario. Keep the change only if p95 or calls dropped.

- [ ] **Step 4: (Only if Step 1 found more than 4 lights on) Limit point lights**

Read `effects.js` `Fires` (~line 60–80). Keep at most 4 fire lights on: the nearest 4 to the player keep their intensity, and the rest are set to 0 (their flame meshes still show). Write the test first, in the same style as Step 2: N fires at increasing distance → only the 4 nearest have `light.intensity > 0` after `update`. Measure, and keep it only if it helps.

- [ ] **Step 5: Run the chunk and render tests, and commit**

Run: `npx vitest run tests/chunk-prefetch.test.js tests/frame-budget.test.js tests/homestead.test.js tests/castle-gate.test.js`

Note from memory: some castle tests already fail at an older commit. Compare any failure against a clean-HEAD run before blaming this change (see "Baseline test worktrees" in memory).

```bash
git commit -m "perf(towns): only chunks near the player cast shadows" -- src/render/chunks.js src/render/effects.js tests/chunk-prefetch.test.js docs/superpowers/plans/2026-12-02-smoothness-and-quality-governor.md
```

---

### Task 7: Terrain Web Worker: gated spike

The spec asks for terrain built on a background thread. The reading done for this plan found one risk the spec did not name. `Worldgen.tile()` depends on state the game sets after construction, and some of it is **functions**, which cannot be sent to a worker:
- `setArenaLookup(fn)` and `setSeaBasinLookup(fn)`, wired from `game/territories.js`
- `keepDry`, which calls `world.touched` (old saves only)

The plain data can be copied: `ground`, `camp`, `beginningCity`, `exileCity`, `twelve`, `restored`, the `no*` flags, `fixedDungeons` and `fortresses`.

This task is therefore a spike with a hard gate. It ships only if Step 2's equality test passes over a wide sample. Otherwise it stops, nothing of it is merged, and Task 4's prefetch is the delivered answer for flight.

**Files:**
- Create: `src/render/terrain-worker.js`, `src/render/gen-snapshot.js`
- Modify: `src/render/chunks.js` (an optional worker path in `create()`)
- Test: `tests/gen-snapshot.test.js`

**Interfaces:**
- Produces: `snapshotGen(gen) -> plain object` and `restoreGen(snapshot) -> Worldgen`.
- Produces: `Chunks.useWorker(worker)`, after which `create()` requests terrain from the worker and builds objects when it arrives. If it is never called, behaviour is unchanged.

- [ ] **Step 1: Find out whether the lookups can be rebuilt from plain data**

Read `game/territories.js` and grep `game.js` for where `setArenaLookup` and `setSeaBasinLookup` are called. For each one, answer: is the lookup computed from data that is itself plain, such as the territories list (positions and radii)? If yes, the worker can rebuild the lookup from that data. Write the answer into this task as a note before going on.

If either lookup needs live game objects that cannot be copied, **stop here**: mark Task 7 "not feasible: <reason>", commit the note, and go to Task 8.

- [ ] **Step 2: Write the gate test**

```js
// tests/gen-snapshot.test.js
import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { buildTerrain, CHUNK } from '../src/render/terrain.js';
import { snapshotGen, restoreGen } from '../src/render/gen-snapshot.js';

const same = (a, b) => {
  for (const part of ['land', 'water', 'lava']) {
    for (const k of Object.keys(a[part])) {
      const x = a[part][k], y = b[part][k];
      if (!x && !y) continue;
      expect(y?.length, `${part}.${k} length`).toBe(x?.length);
      expect(Array.from(y), `${part}.${k}`).toEqual(Array.from(x));
    }
  }
};

describe('terrain built from a copied generator', () => {
  it('matches the live generator round the start, the Beginning City, an arena and the open sea, with mined ground', () => {
    const game = new Game({ seed: 7 });
    const { x, z } = game.player;
    // dig a column near the player, as mining does
    game.gen.setGround(Math.floor(x) + 2, Math.floor(z), { h: game.gen.tile(Math.floor(x) + 2, Math.floor(z)).h - 1 });
    const copy = restoreGen(JSON.parse(JSON.stringify(snapshotGen(game.gen))));
    const spots = [[x, z], [game.gen.beginningCity.x, game.gen.beginningCity.z], [x + 900, z + 400], [x - 1500, z]];
    // add a land arena and a sea basin centre here from Step 1's findings, e.g. the first territory's x, z
    for (const [sx, sz] of spots) {
      const cx0 = Math.floor(sx / CHUNK), cz0 = Math.floor(sz / CHUNK);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        same(buildTerrain(game.gen, cx0 + dx, cz0 + dz), buildTerrain(copy, cx0 + dx, cz0 + dz));
      }
    }
  });
});
```

Add at least one land-arena centre and one sea-basin centre to `spots`, from Step 1's findings. The test is meaningless without them.

- [ ] **Step 3: Run it and see it fail**

Run: `npx vitest run tests/gen-snapshot.test.js`
Expected: FAIL, cannot find `gen-snapshot.js`.

- [ ] **Step 4: Write `gen-snapshot.js`**

```js
// src/render/gen-snapshot.js
// The generator as plain data, so a worker can make its own copy that answers tile() the same way.
import { Worldgen } from '../world/worldgen.js';

export function snapshotGen(gen) {
  return {
    seed: gen.seed, kind: gen.kind,
    ground: [...gen.ground], restored: [...gen.restored],
    noLandmarks: gen.noLandmarks, noChambers: gen.noChambers, noRoads: gen.noRoads,
    camp: gen.camp, beginningCity: gen.beginningCity, exileCity: gen.exileCity,
    twelve: gen.twelve ? [...gen.twelve] : null,
    fixedDungeons: gen.fixedDungeons ? [...gen.fixedDungeons] : null,
    fortresses: gen.fortresses ? [...gen.fortresses] : null,
    // + the plain data the arena and sea-basin lookups are built from (Step 1)
  };
}

export function restoreGen(s) {
  const gen = new Worldgen(s.seed, s.kind);
  for (const [k, v] of s.ground) gen.ground.set(k, v);
  for (const k of s.restored) gen.restored.add(k);
  Object.assign(gen, { noLandmarks: s.noLandmarks, noChambers: s.noChambers, noRoads: s.noRoads });
  gen.setCamp(s.camp);
  gen.setBeginningCity(s.beginningCity);
  gen.setExileCity(s.exileCity);
  if (s.twelve) gen.setTwelve(new Map(s.twelve));
  if (s.fixedDungeons) gen.setFixedDungeons(new Map(s.fixedDungeons));
  if (s.fortresses) gen.setFortresses(new Map(s.fortresses));
  // + rebuild setArenaLookup / setSeaBasinLookup from the copied data (Step 1)
  return gen;
}
```

Check each setter's expected argument type in `worldgen.js` (`setTwelve`, `setFixedDungeons`, `setFortresses`: Map or object?) and match it. Read how `game.js` calls them.

- [ ] **Step 5: Run the gate**

Run: `npx vitest run tests/gen-snapshot.test.js`

- **PASS:** go on to Step 6.
- **FAIL after honest fixes** (an hour's work at most): stop. Revert this task's files, mark Task 7 "not feasible: <what differed>" in this plan, commit the note, and go to Task 8.

- [ ] **Step 6: The worker and its fallback**

```js
// src/render/terrain-worker.js
// Builds the ground of chunks away from the main thread, from its own copy of the generator.
import { restoreGen } from './gen-snapshot.js';
import { buildTerrain } from './terrain.js';

let gen = null;
self.onmessage = ({ data }) => {
  if (data.type === 'init') gen = restoreGen(data.snapshot);
  else if (data.type === 'ground') gen.setGround(data.x, data.z, data.ground); // mining, as it happens
  else if (data.type === 'build') {
    const built = buildTerrain(gen, data.cx, data.cz);
    const buffers = [];
    for (const part of [built.land, built.water, built.lava]) for (const v of Object.values(part)) if (v?.buffer) buffers.push(v.buffer);
    self.postMessage({ type: 'built', cx: data.cx, cz: data.cz, version: data.version, built }, buffers);
  }
};
```

In `chunks.js`, add the worker path:
- `useWorker(worker)` stores it, sends `init` with `snapshotGen(this.gen)`, and sets `this.pending = new Map()` (key → version).
- Wrap `gen.setGround` (in `Chunks`' constructor when the worker is set) so every ground change is also posted as `ground`, and `this.groundVersion` increases.
- In `update()`, instead of `this.create(cx, cz)`, when a worker is set: post `build` for up to `budget` missing chunks not already pending.
- `onmessage` `built`: if `data.version !== this.groundVersion`, or the chunk is no longer within `radius + 1`, drop it (re-requested next frame). Otherwise queue it. In `update()`, take at most `uploads` (2 on foot, 4 flying) from the queue and run the rest of today's `create()` with the arrays (`toGeometry` on each part, then `buildObjects`, then add to the scene).
- `worker.onerror`, or no `built` within 3 s of a request: `this.worker = null`, clear `pending`, and log once. From then on `create()` runs on the main thread as today.

Split today's `create(cx, cz)` into `create(cx, cz)` → `place(cx, cz, built)`, so both paths share `place`. `buildTerrain(cx, cz)` (the method) stays for redraws.

In `main.js`, only when `typeof Worker === 'function'`:

```js
// the ground of new chunks is built on a background thread when the browser allows it (see render/terrain-worker.js)
try { chunks.useWorker(new Worker(new URL('./render/terrain-worker.js', import.meta.url), { type: 'module' })); } catch { /* built here, as before */ }
```

Tests do not call `useWorker`, so every existing test runs the main-thread path unchanged.

- [ ] **Step 7: Check and measure**

Run `npx vitest run tests/gen-snapshot.test.js tests/frame-budget.test.js tests/chunk-prefetch.test.js tests/ground.test.js tests/caves.test.js`. Expected: all pass.

In the Browser pane, `?perf`: mine a block next to a chunk edge and confirm the hole shows. Fly with `__bench('flight')` ×3. Force the fallback (`chunks.worker.terminate()` then `chunks.worker.onerror()` in the console) and confirm chunks keep coming. Record flight numbers. Keep the worker only if flight p99 beats Task 4's numbers.

- [ ] **Step 8: Commit (only if kept)**

```bash
git commit -m "perf(chunks): ground of new chunks built on a background thread, with a main-thread fallback" -- src/render/terrain-worker.js src/render/gen-snapshot.js src/render/chunks.js src/main.js tests/gen-snapshot.test.js docs/superpowers/plans/2026-12-02-smoothness-and-quality-governor.md
```

---

### Task 8: Final check against the success criteria

**Files:**
- Modify: `docs/superpowers/plans/2026-12-02-smoothness-and-quality-governor.md` (Results table, verdict)

- [ ] **Step 1: Full test run**

Stop the dev server first (memory: it slows the full run). Then from PowerShell: `cd D:\Code\GameDev\survival-craft; npx vitest run`. Compare any failure with a clean-HEAD run in a `.claude/worktrees` checkout before calling it this work's fault (memory: "Baseline test worktrees").

- [ ] **Step 2: Benchmarks, desktop and touch**

Run the three scenarios three times each on desktop, and once each under phone emulation. Fill in the final rows.

- [ ] **Step 3: Verdict against the spec**

Write one line per criterion in the plan, each PASS or FAIL with its numbers:
- **Flight:** p99 down by at least a third from baseline, and peak `chunkMs` ≤ 6 ms.
- **Fight:** `programs` flat after load, and p99 down from baseline.
- **Town:** calls or p95 down from baseline, or the "within target" note.
- **Touch:** the governor settles (no more than one level change in the last 20 s of a 60 s run) at about 30 fps.

- [ ] **Step 4: Commit**

```bash
git commit -m "docs(perf): project 1 results against its success criteria" -- docs/superpowers/plans/2026-12-02-smoothness-and-quality-governor.md
```

## Verdict (Task 8, 2026-12-02)

- **Flight: p99 down by at least a third. PASS.** Chunk work per frame went from 19.3 / 25.5 / 33.9 ms
  (avg / p95 / p99) to 5.1 / 8.6 / 14.7 ms, and the built world reaches 124 tiles ahead of the plane
  instead of 83. **Peak chunk ms ≤ 6: FAIL.** One chunk still costs about 4 ms, so p95 is 8.6 and the worst
  frames are 21–23 ms. The next step would be to make `buildObjects` itself cheaper (`mergeModels` is now
  the largest share).
- **Fight: programs flat. PASS.** Before, the count flickered 24 ↔ 26 on every cast; now it holds at 17.
  **p99 down: not measurable here.** This desktop already holds vsync (16.7 ms) in the fight scenario. The gain
  is the shader rebuild avoided on each cast, which a slower GPU or phone feels as a hitch.
- **Town: calls down. PASS.** 718 → 649 calls at the top levels (1.61M → 1.34M triangles), and 534 calls
  (0.81M triangles) below them.
- **Touch: not verified.** The Browser pane is throttled while the app window is not in front, so its frame
  times cannot show the governor settling at 30 fps. The stepping rules are covered by `tests/quality.test.js`
  only. Check this on a real phone.
- **Task 7 (terrain worker): dropped.** Measured at most about 1 ms a chunk to gain (see Findings).
- **Tests:** a full run had 19 failures across 14 files. The same files run in clean copies of HEAD with and
  without this work's commits fail alike (23 vs 24, mostly world-generation tests timing out or expecting
  the old world). The five that failed only with these commits were timeouts and pass alone. None is caused
  by this work.
