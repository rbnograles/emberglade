# Story and Exploration Modes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a new world begin in Story mode (beside Hesper's camp, with a Day 1 task) or Exploration mode (somewhere random, 300 to 700 tiles from her camp), and give Hesper a three-day prologue that ends by telling of the seals and the Twelve.

**Architecture:** The camp is planned from the seed like a landmark (`src/world/camp.js`) and folded into `Worldgen.tile()`/`settledCell()`; the Game plans it in its constructor (so it can keep clear of great creatures' territories) and caches it per seed. A new `Story` class (`src/game/story.js`) holds the mode and the prologue's progress, and is fed by the same `game.record()` events the guided goals use, plus dawn, faints, talks and a once-a-second check. Hesper is a special entry in the villager list. UI pieces (her window, the HUD row, map marks, the smoke column, the new-game Mode step) only read from `game.story`.

**Tech Stack:** Plain ES modules, three.js 0.187 for rendering, Vite 8 dev server, Vitest 5 for game-rule tests.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-11-30-story-and-exploration-modes-design.md`. Read it before starting a task.
- This is the Emberglade game repo (a git worktree that happens to sit under the idealife-front folder). The idealife `CLAUDE.md` and `.claude/rules/*` loaded from the parent folder (GitNexus, "no new test files", `docs/CHANGELOG.md`, Material Tailwind, etc.) do **not** apply here. Follow this repo's own conventions.
- Code style as the rest of `src/`: 2-space indent, single quotes, semicolons, comments in plain British English that say why, not what.
- Tests: Vitest, in `tests/`. Run one file with `npx vitest run tests/story.test.js`; all with `npm test`. The worktree must have its own `node_modules` (`npm install`); never junction or symlink one in.
- Baseline before this work: 36 test files, 738 tests, all passing.
- Mode values are exactly `'story'` and `'exploration'`. A save or setup without one is an Exploration world, except that a **new** world made without a mode (tests, the title-screen backdrop) still starts by the old `wildSpawn()`.
- Story constants (exact): Story start 8 to 12 tiles from the fire (aimed at 10 south); Exploration start 300 to 700 tiles from the fire; camp seen within 200 tiles; a village found within 30 tiles; rumour distances rounded to 50; prologue end pays 30 coins and half a level of experience.
- Camp constants (exact): radius 3 (7 by 7 tiles); at least 60 tiles from any settlement, 30 from any landmark, 150 from any great creature's territory.
- Hesper: id `camp:hesper`, name `Hesper`, role `wanderer`, title `Seal-watcher`, place `camp`.
- Commit after every task, ending the message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never commit `.claude/`.
- No new dependencies.

## File map

| File | Status | Responsibility |
| --- | --- | --- |
| `src/world/camp.js` | create | Friendly-ground test, the camp's plan, the per-seed cache |
| `src/world/worldgen.js` | modify | `camp`, `setCamp()`, `campAt()`; fold the camp into `tile()` and `settledCell()` |
| `src/world/objects.js` | modify | `camp_tent` object |
| `src/render/homestead.js` | modify | The tent's voxel model |
| `src/game/story.js` | create | Modes, the prologue table, Hesper's words, the `Story` class |
| `src/game/game.js` | modify | Plan the camp, build the story, pick the start by mode, feed the story events, save it, protect the camp |
| `src/game/quests.js` | modify | Export `bearing` |
| `src/game/villagers.js` | modify | Hesper near the camp; never prey, never hurt, never runs |
| `src/render/characters.js` | modify | Hesper's `!` / `?` |
| `src/ui/guild.js` | modify | Export `windowed` |
| `src/ui/story.js` | create | Hesper's window |
| `src/ui/trade.js` | modify | The rumour line |
| `src/main.js` | modify | Talking (Use) and the smoke column |
| `src/ui/hud.js` | modify | The story row |
| `src/ui/minimap.js`, `src/ui/bigmap.js`, `src/ui/compass.js` | modify | Hesper's camp mark |
| `src/render/camp-smoke.js` | create | The smoke column |
| `src/ui/frontdoor.js` | modify | The Mode step, the summary card, the slot line |
| `src/game/save.js` | modify | `slotInfo().mode` |
| `README.md` | modify | Feature list |
| `tests/story.test.js` | create | All tests for this plan |

---

### Task 1: The camp in the world

**Files:**
- Create: `src/world/camp.js`
- Modify: `src/world/worldgen.js` (constructor near line 38; `tile()` near lines 144-162; `settledCell()` near lines 218-223)
- Modify: `src/world/objects.js` (beside `guild_board`, line 55)
- Modify: `src/render/homestead.js` (after the `guild_board` model, line 119)
- Test: `tests/story.test.js` (create)

**Interfaces:**
- Consumes: `Worldgen` (`tile`, `natural`, `object`, `settlementAt`, `settlementsNear`, `landmarkFor`, `frostCentre`, `heatCentre`, `type`, `seed`, `kind`); `hash2` from `src/core/noise.js`; `LCELL` from `src/world/landmarks.js`.
- Produces:
  - `src/world/camp.js`: `LOWLAND` (Set of biome ids), `CAMP_RADIUS = 3`, `CAMP_CLEAR_OF_SETTLEMENTS = 60`, `CAMP_CLEAR_OF_LANDMARKS = 30`, `CAMP_CLEAR_OF_TERRITORY = 150`, `HESPER_SPOT = [1, 1]`, `friendlyGround(gen, x, z, ease = 0, clear = () => true) -> boolean`, `planCamp(gen, clear = () => true) -> Camp` (uncached), `campFor(gen, clear) -> Camp` (cached per `seed:kind`).
  - `Camp`: `{ kind: 'camp', name: "Hesper's camp", x, z, h, radius, cells: Map<"dx,dz", { obj, floor, roof, up }>, hesper: { x, z } }`. `x, z` is the campfire's tile; `hesper` is a world position (tile centre).
  - `Worldgen`: `camp` (Camp or null), `setCamp(camp)`, `campAt(x, z) -> Camp | null`.
  - Object `camp_tent`. Camp objects carry `fixed: true`.

- [ ] **Step 1: Install dependencies and confirm the baseline**

Run: `npm install` then `npm test`
Expected: `Test Files  36 passed (36)` and `Tests  738 passed (738)`.

- [ ] **Step 2: Write the failing tests**

Create `tests/story.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { Worldgen } from '../src/world/worldgen.js';
import { planCamp, friendlyGround, CAMP_RADIUS, CAMP_CLEAR_OF_SETTLEMENTS, CAMP_CLEAR_OF_LANDMARKS } from '../src/world/camp.js';
import { LCELL } from '../src/world/landmarks.js';

const withCamp = (seed) => {
  const gen = new Worldgen(seed, 'continents');
  gen.setCamp(planCamp(gen));
  return gen;
};

describe("Hesper's camp", () => {
  it('is planned the same for the same seed, and elsewhere for another', () => {
    const a = planCamp(new Worldgen(1, 'continents')), b = planCamp(new Worldgen(1, 'continents'));
    const c = planCamp(new Worldgen(2, 'continents'));
    expect([a.x, a.z]).toEqual([b.x, b.z]);
    expect([a.x, a.z]).not.toEqual([c.x, c.z]);
  });

  it('stands on friendly lowland, clear of settlements and landmarks', { timeout: 30000 }, () => {
    for (const seed of [1, 2, 3]) {
      const gen = new Worldgen(seed, 'continents'), camp = planCamp(gen);
      expect(friendlyGround(gen, camp.x, camp.z)).toBe(true);
      expect(gen.settlementsNear(camp.x, camp.z, CAMP_CLEAR_OF_SETTLEMENTS)).toEqual([]);
      for (let cz = Math.floor((camp.z - 60) / LCELL); cz <= Math.floor((camp.z + 60) / LCELL); cz++) {
        for (let cx = Math.floor((camp.x - 60) / LCELL); cx <= Math.floor((camp.x + 60) / LCELL); cx++) {
          const lm = gen.landmarkFor(cx, cz);
          if (lm) expect(Math.max(Math.abs(lm.x - camp.x), Math.abs(lm.z - camp.z))).toBeGreaterThan(CAMP_CLEAR_OF_LANDMARKS + lm.radius);
        }
      }
    }
  });

  it('lays out a tent, a fire and two seats on level, settled ground', () => {
    const gen = withCamp(1), c = gen.camp;
    expect(gen.object(c.x, c.z)).toMatchObject({ t: 'campfire', placed: true, fixed: true });
    expect(gen.object(c.x, c.z - 3)).toMatchObject({ t: 'camp_tent', fixed: true });
    expect(gen.object(c.x - 2, c.z)).toMatchObject({ t: 'chair', fixed: true });
    expect(gen.object(c.x + 2, c.z)).toMatchObject({ t: 'chair', fixed: true });
    expect(gen.object(c.x + 1, c.z + 2)).toBe(null); // nothing wild grows inside it
    for (let dz = -CAMP_RADIUS; dz <= CAMP_RADIUS; dz++) {
      for (let dx = -CAMP_RADIUS; dx <= CAMP_RADIUS; dx++) {
        const t = gen.tile(c.x + dx, c.z + dz);
        expect(t.settled).toBe(true);
        expect(t.water).toBe(false);
        expect(t.h).toBe(c.h);
        expect(gen.campAt(c.x + dx, c.z + dz)).toBe(c);
      }
    }
    expect(gen.campAt(c.x + CAMP_RADIUS + 1, c.z)).toBe(null);
    expect(c.hesper).toEqual({ x: c.x + 1.5, z: c.z + 1.5 });
  });

  it('is only in the world once it has been set, and tiles seen before then are forgotten', () => {
    const gen = new Worldgen(1, 'continents'), camp = planCamp(gen);
    expect(gen.campAt(camp.x, camp.z)).toBe(null);
    expect(gen.tile(camp.x, camp.z).settled).toBeUndefined();
    gen.setCamp(camp);
    expect(gen.tile(camp.x, camp.z).settled).toBe(true);
  });
});
```

- [ ] **Step 3: Run the tests to see them fail**

Run: `npx vitest run tests/story.test.js`
Expected: FAIL, `Failed to load url ../src/world/camp.js` (or "Cannot find module").

- [ ] **Step 4: Write `src/world/camp.js`**

```js
import { hash2 } from '../core/noise.js';
import { LCELL } from './landmarks.js';

// Hesper's camp: one to a world, a lone tent and fire out in the wild where the story begins. Planned
// from the seed like a landmark (cells of { obj, floor, roof, up } keyed "dx,dz" from the campfire),
// never saved. The game plans it once, so that it can also keep clear of the great creatures.
export const LOWLAND = new Set(['meadow', 'autumn', 'blossom', 'pine']);
export const CAMP_RADIUS = 3; // its ground: seven by seven tiles around the fire
export const CAMP_CLEAR_OF_SETTLEMENTS = 60;
export const CAMP_CLEAR_OF_LANDMARKS = 30;
export const CAMP_CLEAR_OF_TERRITORY = 150;
export const HESPER_SPOT = [1, 1]; // where Hesper stands, from the fire
const SPREAD = 9000; // it lies anywhere in this square around the middle of the world, as a start does
const TRIES = 1500;

const fixed = (t, extra = {}) => ({ t, placed: true, fixed: true, ...extra });

// Friendly ground to wake on: gentle lowland with trees close by, fresh water not far off and the sea
// within a walk, well clear of the two harsh regions. ease lets the hardest asks go, in turn: 1 the
// sea, 2 the water too, 3 the trees too. clear(x, z): anything else the caller wants kept away.
export function friendlyGround(gen, x, z, ease = 0, clear = () => true) {
  const t = gen.tile(x, z);
  if (t.water || t.shore || t.land || t.settled || !LOWLAND.has(t.biome) || gen.object(x, z) || gen.settlementAt(x, z)) return false;
  // the harsh regions are places to travel to, not to wake up beside
  const far = (c, r) => Math.hypot(x - c.x, z - c.z) > r;
  if (!far(gen.frostCentre, gen.type.frost + 800) || !far(gen.heatCentre, gen.type.heat + 800)) return false;
  if (ease < 1) {
    let sea = false;
    for (let k = 0; k < 16 && !sea; k++) {
      const b = (k / 8) * Math.PI * 2, r = k < 8 ? 350 : 700;
      sea = gen.tile(Math.round(x + Math.cos(b) * r), Math.round(z + Math.sin(b) * r)).salt;
    }
    if (!sea) return false;
  }
  if (ease < 3) {
    let trees = 0, pond = false;
    for (let dz = -24; dz <= 24; dz += 2) {
      for (let dx = -24; dx <= 24; dx += 2) {
        const n = gen.tile(x + dx, z + dz);
        if (n.water && !n.salt) pond = true;
        if (Math.abs(dx) <= 10 && Math.abs(dz) <= 10 && gen.object(x + dx, z + dz)?.t.startsWith('tree_')) trees++;
      }
    }
    if (trees < 3 || (ease < 2 && !pond)) return false;
  }
  return clear(x, z);
}

// Dry ground level with the middle for `r` tiles around: its height to half a block, or null.
function level(gen, x, z, r = CAMP_RADIUS + 1) {
  const here = gen.natural(x, z);
  if (here.water || here.lava || here.ice || here.land || here.frost > 0 || here.heat > 0) return null;
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = gen.natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || t.land || Math.abs(t.h - here.h) > 1) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

// Is any landmark's ground within `r` tiles of (x, z)?
function landmarkNear(gen, x, z, r) {
  const span = r + 12; // a landmark's ground reaches at most a pier's length from its anchor
  for (let cz = Math.floor((z - span) / LCELL); cz <= Math.floor((z + span) / LCELL); cz++) {
    for (let cx = Math.floor((x - span) / LCELL); cx <= Math.floor((x + span) / LCELL); cx++) {
      const lm = gen.landmarkFor(cx, cz);
      if (lm && Math.max(Math.abs(lm.x - x), Math.abs(lm.z - z)) <= r + lm.radius) return true;
    }
  }
  return false;
}

// The camp around a campfire at (x, z): a tent three tiles north of the fire, open to the south with
// Hesper's bedroll inside, and a log seat either side of the fire.
function makeCamp(gen, x, z) {
  const h = level(gen, x, z) ?? Math.max(0, Math.round(gen.natural(x, z).h * 2) / 2);
  const cells = new Map();
  const put = (dx, dz, obj) => cells.set(dx + ',' + dz, { obj, floor: null, roof: null, up: null });
  put(0, 0, fixed('campfire'));
  put(0, -3, fixed('camp_tent'));
  put(-2, 0, fixed('chair', { rotation: 0 }));
  put(2, 0, fixed('chair', { rotation: 2 }));
  return {
    kind: 'camp', name: "Hesper's camp", x, z, h, radius: CAMP_RADIUS, cells,
    hesper: { x: x + HESPER_SPOT[0] + 0.5, z: z + HESPER_SPOT[1] + 0.5 },
  };
}

// Where the camp is, searched from the seed. Friendly ground first; then level, clear of landmarks
// and settlements, and whatever else `clear` asks. The asks are eased in turn if nothing passes.
export function planCamp(gen, clear = () => true) {
  const fits = (x, z) => level(gen, x, z) !== null && !landmarkNear(gen, x, z, CAMP_CLEAR_OF_LANDMARKS)
    && !gen.settlementsNear(x, z, CAMP_CLEAR_OF_SETTLEMENTS).length && clear(x, z);
  for (let ease = 0; ease <= 3; ease++) {
    for (let i = 0; i < TRIES; i++) {
      const x = Math.round((hash2(i, ease * 2 + 1, gen.seed + 950) - 0.5) * SPREAD);
      const z = Math.round((hash2(i, ease * 2 + 2, gen.seed + 950) - 0.5) * SPREAD);
      if (friendlyGround(gen, x, z, ease, fits)) return makeCamp(gen, x, z);
    }
  }
  return makeCamp(gen, 0, 0);
}

// The search takes a few tenths of a second, and every game of a world asks for the same answer.
const PLANNED = new Map(); // "seed:kind" -> camp
export function campFor(gen, clear) {
  const key = gen.seed + ':' + gen.kind;
  if (!PLANNED.has(key)) PLANNED.set(key, planCamp(gen, clear));
  return PLANNED.get(key);
}
```

- [ ] **Step 5: Fold the camp into `src/world/worldgen.js`**

In the constructor, after `this.noLandmarks = false; ...` (line 39), add:

```js
    this.camp = null; // Hesper's camp (see camp.js), once the game has planned it
```

In `tile()`, replace:

```js
    // a landmark: a lighthouse or ruin on level ground, or a pier whose deck stands over the water
    const lm = st || this.noLandmarks ? null : this.landmarkAt(x, z);
```

with:

```js
    // Hesper's camp: level, dry ground around her fire
    const camp = st ? null : this.campAt(x, z);
    if (camp) Object.assign(t, { h: camp.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    // a landmark: a lighthouse or ruin on level ground, or a pier whose deck stands over the water
    const lm = st || camp || this.noLandmarks ? null : this.landmarkAt(x, z);
```

After `setGround(...) { ... }`, add:

```js
  // Put Hesper's camp in the world. Tiles already worked out did not know it was there.
  setCamp(camp) {
    this.camp = camp;
    this.cache.clear();
  }

  // The camp, when this tile is part of its ground, or null.
  campAt(x, z) {
    const c = this.camp;
    return c && Math.abs(x - c.x) <= c.radius && Math.abs(z - c.z) <= c.radius ? c : null;
  }
```

In `settledCell()`, replace:

```js
    if (st) return st.cells.get((x - st.x) + ',' + (z - st.z)) ?? null;
    const lm = this.noLandmarks ? null : this.landmarkAt(x, z);
```

with:

```js
    if (st) return st.cells.get((x - st.x) + ',' + (z - st.z)) ?? null;
    const camp = this.campAt(x, z);
    if (camp) return camp.cells.get((x - camp.x) + ',' + (z - camp.z)) ?? null;
    const lm = this.noLandmarks ? null : this.landmarkAt(x, z);
```

- [ ] **Step 6: Add the tent object and its model**

In `src/world/objects.js`, after the `guild_board` line, add:

```js
  camp_tent: { name: "Hesper's tent", solid: 0.6, hp: Infinity, tool: null, pickR: 0.8 },
```

In `src/render/homestead.js`, after `add('guild_board', ...);`, add:

```js
  // Hesper's tent: a canvas A-frame, its ridge running front to back, open to the south (+z), with a
  // bedroll inside and the ridge pole showing at both ends
  const canvas = (x, y, z) => ((x + y + z) % 2 ? 0xd9c8a0 : 0xc9b68a);
  const tent = new Vox();
  for (let y = 0; y <= 6; y++) {
    tent.box(y, y, 0, y, y, 9, canvas).box(13 - y, y, 0, 13 - y, y, 9, canvas);
    if (y + 1 <= 12 - y) tent.box(y + 1, y, 0, 12 - y, y, 0, canvas); // the closed back
    for (let x = y + 1; x <= 12 - y; x++) if (y > 3 || x < 5 || x > 8) tent.set(x, y, 9, canvas); // the front, round its door
  }
  tent.box(6, 7, -1, 7, 7, 10, 0x6b4a2e).box(6, 0, 10, 6, 6, 10, 0x6b4a2e);
  add('camp_tent', tent.box(4, 0, 2, 9, 0, 7, 0x8a3a3a).box(4, 1, 2, 9, 1, 2, 0xe8e0d0));
```

- [ ] **Step 7: Run the tests to see them pass**

Run: `npx vitest run tests/story.test.js`
Expected: PASS, 4 tests.

Run: `npm test`
Expected: all 742 tests pass (the camp is not yet planned by the Game, so nothing else changes).

- [ ] **Step 8: Commit**

```bash
git add src/world/camp.js src/world/worldgen.js src/world/objects.js src/render/homestead.js tests/story.test.js
git commit -m "Hesper's camp: planned from the seed, a tent and fire on level ground" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Modes, where the player starts, and saving

**Files:**
- Create: `src/game/story.js` (a first version; Task 3 replaces it whole)
- Modify: `src/game/game.js` (imports near line 40; constructor lines 241 and 259; `pickSpawn`/`wildSpawn` lines 323-355; `serialize` line 462; `mineProblem` line 2208; `primary` line 2475)
- Test: `tests/story.test.js` (append)

**Interfaces:**
- Consumes: from Task 1, `campFor`, `friendlyGround`, `LOWLAND`, `CAMP_CLEAR_OF_TERRITORY` from `src/world/camp.js`; `gen.setCamp`, `gen.camp`, `gen.campAt`.
- Produces:
  - `src/game/story.js`: `MODES = ['story', 'exploration']`, `MODE_NAMES = { story: 'Story', exploration: 'Exploration' }`, `MODE_TEXT = { story, exploration }` (the card wording), `STORY_START = 10`, `EXPLORE_NEAR = 300`, `EXPLORE_FAR = 700`, class `Story` with `constructor(game, mode, saved)`, fields `mode, met, day, step, progress, opens, fainted, village, rumoured, seen, fresh, done`, getter `camp`, `toJSON()`.
  - `Game`: `story` (a `Story`), `pickSpawn(mode = null)`, `storySpawn()`, `exploreSpawn()`; `serialize()` includes `mode` and `story`; mining or striking the camp is refused with a toast containing "Hesper".

- [ ] **Step 1: Write the failing tests**

Append to `tests/story.test.js` (add the two imports to the top of the file with the others):

```js
import { Game } from '../src/game/game.js';
import { BLOCK } from '../src/world/columns.js';

describe('where a Story or Exploration world begins', () => {
  it('wakes a Story player 8 to 12 tiles from the fire', () => {
    const g = new Game(null, { seed: 1, mode: 'story' }), c = g.gen.camp, s = g.player.spawn;
    const d = Math.hypot(s.x - c.x, s.z - c.z);
    expect(d).toBeGreaterThanOrEqual(8);
    expect(d).toBeLessThanOrEqual(12);
    expect(g.gen.tile(s.x, s.z).water).toBe(false);
    expect(g.player.x).toBe(s.x + 0.5);
    expect(g.story.mode).toBe('story');
    expect(g.story.seen).toBe(true);
    expect(g.territories.near(c.x, c.z, 150)).toEqual([]); // the camp keeps clear of the great creatures
  });

  it('wakes an Exploration player 300 to 700 tiles from it', { timeout: 30000 }, () => {
    for (const seed of [1, 2]) {
      const g = new Game(null, { seed, mode: 'exploration' }), c = g.gen.camp, s = g.player.spawn;
      const d = Math.hypot(s.x - c.x, s.z - c.z);
      expect(d).toBeGreaterThanOrEqual(300);
      expect(d).toBeLessThanOrEqual(700);
      expect(g.gen.tile(s.x, s.z).water).toBe(false);
      expect(g.story.seen).toBe(false);
    }
  });

  it('gives a world saved before modes the same camp, as an Exploration world not yet begun', () => {
    const a = new Game(null, { seed: 1, mode: 'story' }), b = new Game({ seed: 1 });
    expect([b.gen.camp.x, b.gen.camp.z]).toEqual([a.gen.camp.x, a.gen.camp.z]);
    expect(b.story.mode).toBe('exploration');
    expect(b.story.met).toBe(false);
    expect(b.story.done).toBe(false);
  });

  it('keeps the mode and the story in the save', () => {
    const g = new Game(null, { seed: 1, mode: 'story' });
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(saved.mode).toBe('story');
    const copy = new Game(saved);
    expect(copy.story.mode).toBe('story');
    expect(copy.story.toJSON()).toEqual(g.story.toJSON());
  });

  it("will not let the camp's ground be dug or its pieces broken", () => {
    const g = new Game(null, { seed: 1, mode: 'story' }), c = g.gen.camp;
    const h = g.gen.tile(c.x + 1, c.z + 1).h;
    expect(g.mineProblem({ x: c.x + 1, z: c.z + 1, y: h - BLOCK, face: 'top' })).toMatch(/Hesper/);
    g.primary(c.x, c.z);
    g.primary(c.x, c.z);
    g.primary(c.x, c.z);
    expect(g.world.get(c.x, c.z)?.t).toBe('campfire');
  });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run tests/story.test.js`
Expected: the five new tests FAIL (`g.gen.camp` is null / `g.story` is undefined); Task 1's four still pass.

- [ ] **Step 3: Write the first `src/game/story.js`**

```js
// Story and Exploration: how a world begins, and Hesper's story. In Story the player wakes beside her
// camp; in Exploration somewhere a long walk from it, and the story starts when they find her.
export const MODES = ['story', 'exploration'];
export const MODE_NAMES = { story: 'Story', exploration: 'Exploration' };
export const MODE_TEXT = {
  story: "Wake beside Hesper's camp, with a task for your first day.",
  exploration: "Wake somewhere in the wild. Hesper's camp is out there; find it to begin the story.",
};
export const STORY_START = 10; // tiles south of the fire a Story player wakes, give or take two
export const EXPLORE_NEAR = 300; // and an Exploration player, between these two distances from it
export const EXPLORE_FAR = 700;

export class Story {
  constructor(game, mode, saved) {
    this.game = game;
    this.mode = MODES.includes(mode) ? mode : 'exploration';
    const s = saved && typeof saved === 'object' ? saved : {};
    this.met = !!s.met;
    this.day = Number.isInteger(s.day) && s.day >= 0 ? s.day : 0;
    this.step = Number.isInteger(s.step) && s.step >= 0 ? s.step : 0;
    this.progress = Object.fromEntries(Object.entries(s.progress && typeof s.progress === 'object' ? s.progress : {}).filter(([, n]) => Number.isFinite(n)));
    this.opens = Number.isFinite(s.opens) ? s.opens : null;
    this.fainted = !!s.fainted;
    const v = s.village;
    this.village = v && typeof v.key === 'string' && Number.isFinite(v.x) && Number.isFinite(v.z) ? { key: v.key, name: String(v.name ?? 'the village'), x: v.x, z: v.z } : null;
    this.rumoured = !!s.rumoured;
    this.seen = this.mode === 'story' || !!s.seen;
    this.fresh = !!s.fresh;
    this.done = !!s.done;
    this.wait = 0;
  }

  get camp() { return this.game.gen.camp; }

  toJSON() {
    const { met, day, step, progress, opens, fainted, village, rumoured, seen, fresh, done } = this;
    return { met, day, step, progress: { ...progress }, opens, fainted, village, rumoured, seen, fresh, done };
  }
}
```

- [ ] **Step 4: Wire the camp, the story and the starts into `src/game/game.js`**

Add to the imports (after `import { Goals } from './goals.js';`):

```js
import { Story, STORY_START, EXPLORE_NEAR, EXPLORE_FAR } from './story.js';
import { campFor, friendlyGround, LOWLAND, CAMP_CLEAR_OF_TERRITORY } from '../world/camp.js';
```

In the constructor, right after the line `this.territories = new Territories(this, save?.territories); ...`, add:

```js
    // Hesper's camp, kept clear of the great creatures, and the story that begins there
    this.gen.setCamp(campFor(this.gen, (x, z) => !this.territories.near(x, z, CAMP_CLEAR_OF_TERRITORY).length));
    this.story = new Story(this, made?.mode, save?.story);
```

Replace:

```js
    this.player.spawn ??= save ? { x: 0, z: 0 } : this.pickSpawn();
```

with:

```js
    this.player.spawn ??= save ? { x: 0, z: 0 } : this.pickSpawn(setup?.mode);
```

Replace the whole of `pickSpawn()` and `wildSpawn()` (from `// Where a new world begins: genuinely random safe wilderness...` down to the closing `}` of `wildSpawn`) with:

```js
  // Where a new world begins: beside Hesper's camp in Story, a long walk from it in Exploration, and
  // genuinely random safe wilderness for a world made without a mode.
  pickSpawn(mode = null) {
    if (mode === 'story') return this.storySpawn();
    if (mode === 'exploration') return this.exploreSpawn();
    return this.wildSpawn();
  }

  // A friendly place in the wild: gentle lowland with trees close by and fresh water not far off.
  wildSpawn() {
    const clear = (x, z) => !this.territories.near(x, z, CAMP_CLEAR_OF_TERRITORY).length; // never beside a great creature
    for (let attempt = 0; attempt < 1500; attempt++) {
      const x = Math.round((Math.random() - 0.5) * 9000), z = Math.round((Math.random() - 0.5) * 9000);
      if (friendlyGround(this.gen, x, z, 0, clear)) return { x, z };
    }
    return { x: 0, z: 0 };
  }

  // Story: open ground about STORY_START tiles south of Hesper's fire, on the first free tile of rings
  // around that point that is 8 to 12 tiles from the fire.
  storySpawn() {
    const camp = this.gen.camp;
    if (!camp) return this.wildSpawn();
    const fx = camp.x + 0.5, fz = camp.z + 0.5;
    for (let ring = 0; ring <= 6; ring++) {
      const n = Math.max(1, ring * 8);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const x = Math.floor(fx + Math.cos(a) * ring), z = Math.floor(fz + STORY_START + Math.sin(a) * ring);
        const d = Math.hypot(x + 0.5 - fx, z + 0.5 - fz), t = this.gen.tile(x, z);
        if (d < 8 || d > 12 || t.water || t.lava || t.ice || t.settled || this.gen.object(x, z)) continue;
        return { x, z };
      }
    }
    return { x: camp.x, z: camp.z + STORY_START };
  }

  // Exploration: a friendly start EXPLORE_NEAR to EXPLORE_FAR tiles from Hesper's fire. The asks are
  // eased in turn (sea, water, trees) when nothing passes; the last resort is any dry lowland there.
  exploreSpawn() {
    const camp = this.gen.camp;
    if (!camp) return this.wildSpawn();
    const clear = (x, z) => !this.territories.near(x, z, CAMP_CLEAR_OF_TERRITORY).length;
    const ring = () => {
      const a = Math.random() * Math.PI * 2, r = EXPLORE_NEAR + 1 + Math.random() * (EXPLORE_FAR - EXPLORE_NEAR - 2);
      return [Math.round(camp.x + Math.cos(a) * r), Math.round(camp.z + Math.sin(a) * r)];
    };
    for (let ease = 0; ease <= 3; ease++) {
      for (let attempt = 0; attempt < 400; attempt++) {
        const [x, z] = ring();
        if (friendlyGround(this.gen, x, z, ease, clear)) return { x, z };
      }
    }
    for (let attempt = 0; attempt < 2000; attempt++) {
      const [x, z] = ring(), t = this.gen.tile(x, z);
      if (!t.water && !t.lava && !t.ice && !t.settled && LOWLAND.has(t.biome)) return { x, z };
    }
    return this.wildSpawn();
  }
```

In `serialize()`, change the start of the returned object from:

```js
      seed: this.seed, worldType: this.gen.kind, difficulty: this.difficulty,
```

to:

```js
      seed: this.seed, worldType: this.gen.kind, mode: this.story.mode, story: this.story.toJSON(), difficulty: this.difficulty,
```

- [ ] **Step 5: Keep the camp whole**

In `mineProblem(block)`, make the first line of the body:

```js
    if (this.gen.campAt(block.x, block.z)) return "Leave Hesper's camp be: the ground is hers";
```

(it goes before `const { x, z } = block, ...`).

In `primary(...)`, right after `const obj = w.getAt(tx, tz, level);`, add:

```js
    if (obj?.fixed) return void this.toast("That is Hesper's. Leave it be");
```

- [ ] **Step 6: Run the tests to see them pass**

Run: `npx vitest run tests/story.test.js`
Expected: PASS, 9 tests.

Run: `npm test`
Expected: every test passes. Every Game now plans its camp (a few tenths of a second per new seed, cached after). If an existing test that builds several random-seed games (`new Game(null)`) now times out at the default 5 s, give that one test `{ timeout: 30000 }` as `game.test.js` already does for its random-start test; do not change any assertion.

- [ ] **Step 7: Commit**

```bash
git add src/game/story.js src/game/game.js tests/story.test.js
git commit -m "Story and Exploration starts: beside Hesper's camp, or a long walk from it" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Hesper's prologue

**Files:**
- Modify: `src/game/quests.js` (line 57: export `bearing`)
- Replace: `src/game/story.js` (whole file)
- Modify: `src/game/game.js` (`record` line 1707; `startDay` line 2958; `faint` line 4186; `tick` line 4118)
- Test: `tests/story.test.js` (append)

**Interfaces:**
- Consumes: Task 2's `Story` fields and constructor; `xpToNext` from `src/game/progress.js`; `bearing(fx, fz, x, z) -> 'north' | 'north-east' | ...` from `src/game/quests.js`; `game.give(id, n)`, `game.gainXp(n)`, `game.toast(text)`, `game.emit(type, data)`, `game.day`, `game.player`, `game.progress.level`, `game.gen.settlementsNear`.
- Produces (on `Story`, used by Tasks 4 to 6):
  - `PROLOGUE` (array of 3 days, each `{ steps: [{ text, need, say, night? }], close? }`), `MEET`, `ENDING`, `SEEN_RANGE = 200`, `REACH_VILLAGE = 30`, `RUMOUR_ROUND = 50`, `END_COINS = 30`, `END_SHARE = 0.5`.
  - `current` getter: the step in hand or null; `note(key, n = 1)`; `complete(byDawn = false)`; `openDay()`; `finish()`; `dawn()`; `faint()`; `tick(dt)`.
  - `talkedTo(v) -> string[] | null` (Hesper's words when `v.role === 'wanderer'`, else null).
  - `rumour(v) -> string | null`; `hudLine() -> { who, what, state } | null`; `mark() -> '!' | '?' | ''`; `campMark() -> { x, z } | null`; `words(first = false) -> string[]`; `fill(text)`.
  - Event keys the story listens for: `talk:hesper`, `talk:village`, `reach`, `dawn`, plus any `game.record()` key (`place:campfire`, `craft:stone_axe`, `craft:stone_pickaxe`, `place:wall`, `place:door`, `place:floor`, `sleep`).

- [ ] **Step 1: Write the failing tests**

Append to `tests/story.test.js`:

```js
const hesper = { role: 'wanderer' };
const storyGame = () => new Game(null, { seed: 1, mode: 'story' });

describe("Hesper's prologue", () => {
  it('starts on meeting her, and counts only what is done once a step is in hand', () => {
    const g = storyGame(), s = g.story;
    expect(s.current.need).toEqual({ 'talk:hesper': 1 });
    expect(s.mark()).toBe('!');
    g.record('place:campfire'); // before meeting her: it does not count
    const said = s.talkedTo(hesper);
    expect(s.met).toBe(true);
    expect(said[0]).toMatch(/slept by my fire/);
    expect(s.step).toBe(1);
    expect(s.progress).toEqual({});
    expect(s.hudLine()).toMatchObject({ who: 'Story · day 1 · 2/3' });
    g.record('place:campfire');
    expect(s.step).toBe(2);
    expect(s.current.night).toBe(true);
    expect(s.mark()).toBe('');
  });

  it('counts the night only when it is lived through without fainting, and opens day 2 at that dawn', () => {
    const g = storyGame(), s = g.story;
    s.talkedTo(hesper);
    g.record('place:campfire');
    g.faint();
    expect([s.day, s.step]).toEqual([0, 2]);
    g.startDay();
    expect([s.day, s.step]).toEqual([1, 0]);
    expect(s.opens).toBe(null);
    expect(s.current.need).toEqual({ 'craft:stone_axe': 1, 'craft:stone_pickaxe': 1 });
    expect(s.mark()).toBe('!');
  });

  it("opens a finished day's next day at the next dawn, not before", () => {
    const g = storyGame(), s = g.story;
    Object.assign(s, { met: true, day: 1, step: 2 });
    s.complete();
    expect(s.current).toBe(null);
    expect(s.opens).toBe(g.day + 1);
    expect(s.hudLine().state).toBe('rest');
    g.startDay();
    expect(s.current.need).toEqual({ reach: 1 });
    expect(s.fresh).toBe(true);
  });

  it('goes through day 2, and opens day 3 on waking from the bed', () => {
    const g = storyGame(), s = g.story;
    Object.assign(s, { met: true, day: 1, step: 0 });
    for (const key of ['craft:stone_axe', 'craft:stone_pickaxe', 'place:wall', 'place:wall', 'place:wall', 'place:wall', 'place:door', 'place:floor']) g.record(key);
    expect(s.step).toBe(2);
    g.time = 0.6;
    expect(g.sleep()).toBe(true);
    expect(s.day).toBe(2);
    expect(s.current.need).toEqual({ reach: 1 });
    expect(s.village).not.toBe(null);
  });

  it('sends the player to the nearest village and back, and pays once at the end', () => {
    const g = storyGame(), s = g.story, c = g.gen.camp;
    Object.assign(s, { met: true, day: 1, step: 2 });
    g.time = 0.6;
    g.sleep();
    const v = s.village;
    const villages = g.gen.settlementsNear(c.x, c.z, 3000).filter((st) => st.kind === 'village');
    expect(Math.hypot(v.x - c.x, v.z - c.z)).toBe(Math.min(...villages.map((st) => Math.hypot(st.x - c.x, st.z - c.z))));
    expect(s.hudLine().what).toContain(v.name);
    Object.assign(g.player, { x: v.x + 10, z: v.z });
    s.tick(1);
    expect(s.step).toBe(1);
    s.talkedTo({ role: 'farmer', place: 'somewhere else' });
    expect(s.step).toBe(1);
    s.talkedTo({ role: 'farmer', place: v.key });
    expect(s.step).toBe(2);
    expect(s.mark()).toBe('?');
    const coins = g.inv.count('coin'), before = g.progress.level * 1e6 + g.progress.xp;
    const said = s.talkedTo(hesper);
    expect(s.done).toBe(true);
    expect(said.join(' ')).toMatch(/twelve seals/);
    expect(g.inv.count('coin')).toBe(coins + 30);
    expect(g.progress.level * 1e6 + g.progress.xp).toBeGreaterThan(before);
    s.talkedTo(hesper);
    expect(g.inv.count('coin')).toBe(coins + 30);
    expect(s.hudLine()).toBe(null);
    expect(s.mark()).toBe('');
  });

  it('in Exploration, tells of the camp until Hesper is met, and begins on meeting her', () => {
    const g = new Game(null, { seed: 1, mode: 'exploration' }), s = g.story, c = g.gen.camp;
    expect(s.hudLine()).toBe(null);
    expect(s.campMark()).toBe(null);
    const smith = { role: 'smith', home: { x: c.x + 0.5 - 300, z: c.z + 0.5 } };
    expect(s.rumour(smith)).toBe("There's an old watcher, Hesper, who keeps a fire about 300 tiles to the east of here.");
    expect(s.rumoured).toBe(true);
    expect(s.hudLine().who).toBe('Rumour');
    Object.assign(g.player, { x: c.x + 0.5, z: c.z + 150.5 });
    s.tick(1);
    expect(s.seen).toBe(true);
    expect(s.campMark()).toEqual({ x: c.x + 0.5, z: c.z + 0.5 });
    expect(s.hudLine().what).toBe('Speak to Hesper at her camp');
    const said = s.talkedTo(hesper);
    expect(said[0]).toMatch(/found my smoke/);
    expect(s.current.need).toEqual({ 'place:campfire': 1 });
    expect(s.rumour(smith)).toBe(null);
  });

  it('loads a saved story back as it was', () => {
    const g = storyGame(), s = g.story;
    s.talkedTo(hesper);
    g.record('place:campfire');
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.story.toJSON()).toEqual(s.toJSON());
    expect(copy.story.current.night).toBe(true);
  });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run tests/story.test.js`
Expected: the seven new tests FAIL (`s.current` is undefined / `s.talkedTo is not a function`).

- [ ] **Step 3: Export `bearing` from `src/game/quests.js`**

Change line 57 from:

```js
const bearing = (fx, fz, x, z) => BEARINGS[Math.round(Math.atan2(x - fx, -(z - fz)) / (Math.PI / 4) + 8) % 8];
```

to:

```js
export const bearing = (fx, fz, x, z) => BEARINGS[Math.round(Math.atan2(x - fx, -(z - fz)) / (Math.PI / 4) + 8) % 8];
```

- [ ] **Step 4: Replace `src/game/story.js` with the full version**

```js
import { xpToNext } from './progress.js';
import { bearing } from './quests.js';

// Story and Exploration: how a world begins, and Hesper's story. In Story the player wakes beside her
// camp; in Exploration somewhere a long walk from it, and the story starts when they find her.
// Her prologue is three story days. Each day is a list of steps done one at a time; a step is done by
// events (as the guided goals are) noted after it became the step in hand. When a day is done the
// next opens at the next dawn, or at once if that day ended with a dawn or a night's sleep.
export const MODES = ['story', 'exploration'];
export const MODE_NAMES = { story: 'Story', exploration: 'Exploration' };
export const MODE_TEXT = {
  story: "Wake beside Hesper's camp, with a task for your first day.",
  exploration: "Wake somewhere in the wild. Hesper's camp is out there; find it to begin the story.",
};
export const STORY_START = 10; // tiles south of the fire a Story player wakes, give or take two
export const EXPLORE_NEAR = 300; // and an Exploration player, between these two distances from it
export const EXPLORE_FAR = 700;
export const SEEN_RANGE = 200; // tiles: the camp's smoke is seen from this far
export const REACH_VILLAGE = 30; // tiles: the village of day 3 is found on coming this close
export const RUMOUR_ROUND = 50; // a rumour's distance, to the nearest this many tiles
export const END_COINS = 30; // what the end of the prologue pays
export const END_SHARE = 0.5; // and this much of a level

// The first thing she says, by how the world began.
export const MEET = {
  story: "There you are. You slept by my fire half a day, and the gloomlings would have had you otherwise. I'm Hesper. I watch for things most people would rather not see coming.",
  exploration: "You found my smoke, then. Good. Not many walk this far without a reason. I'm Hesper, and I watch for things most people would rather not see coming.",
};

// {village}, {far} and {way} are filled in from the village chosen when day 3 opens.
export const PROLOGUE = [
  {
    steps: [
      { text: 'Speak to Hesper at her camp', need: { 'talk:hesper': 1 }, say: 'Sit, if you like. The fire is warm.' },
      { text: 'Make a campfire and place it before dark', need: { 'place:campfire': 1 }, say: 'The dusk comes earlier every year. Before it comes tonight, make a fire of your own: wood, stone and a little patience. Mine is for me.' },
      { text: 'Live through the night', need: { dawn: 1 }, night: true, say: 'Stay near your fire tonight. Light keeps the gloomlings back. Come dawn, we will see what you are made of.' },
    ],
    close: "You're still here. That's more than most manage on their first night. Rest. I'll have more for you at dawn.",
  },
  {
    steps: [
      { text: 'Craft a stone axe and a stone pickaxe', need: { 'craft:stone_axe': 1, 'craft:stone_pickaxe': 1 }, say: 'Hands are good. Tools are better. An axe and a pickaxe; stone will do for now.' },
      { text: 'Build a shelter: 4 walls, a door and a floor', need: { 'place:wall': 4, 'place:door': 1, 'place:floor': 1 }, say: 'A fire keeps the dark off your face. Walls keep it off your back. Four walls, a door and a floor, and you can call it home.' },
      { text: 'Sleep in a bed', need: { sleep: 1 }, say: 'Now a bed, inside those walls. Sleep. The night is long enough without standing through it.' },
    ],
    close: 'A fire, a roof and a bed. Tomorrow I want you to meet the people of this country.',
  },
  {
    steps: [
      { text: 'Find {village}, {far} tiles to the {way}', need: { reach: 1 }, say: "{village} lies {far} tiles to the {way}. Go and see it. They'll know my name, though they may not say it kindly." },
      { text: 'Speak to anyone in {village}', need: { 'talk:village': 1 }, say: 'Speak to someone there. Anyone. Ask how long the evenings have been drawing in.' },
      { text: 'Go back to Hesper', need: { 'talk:hesper': 1 }, say: 'Well? Come back and tell me what they said.' },
    ],
  },
];

// What she tells at the end of the prologue, and repeats after.
export const ENDING = [
  "They told you the evenings are longer. They don't know why. I do.",
  'Before the hearths, before the keepers, something was made and never finished: the Unmade Titan. Those who made it could not end it, so they bound it with twelve seals.',
  'Each seal was given to a great creature to guard, the greatest of their kind: the Twelve. As long as the seals hold, the Titan sleeps.',
  'The seals are failing. That is the dusk you feel. And there are people, a choir of fools who call themselves the Unbound, who would break the last of them to see what wakes.',
  "Someone has to reach the seals first. I'm too old to walk that far. You are not. When I know where the first of the Twelve keeps its seal, you'll hear it from me.",
];

export class Story {
  constructor(game, mode, saved) {
    this.game = game;
    this.mode = MODES.includes(mode) ? mode : 'exploration';
    const s = saved && typeof saved === 'object' ? saved : {};
    this.met = !!s.met;
    this.day = Number.isInteger(s.day) && s.day >= 0 && s.day < PROLOGUE.length ? s.day : 0;
    this.step = Number.isInteger(s.step) && s.step >= 0 && s.step < PROLOGUE[this.day].steps.length ? s.step : 0;
    this.progress = Object.fromEntries(Object.entries(s.progress && typeof s.progress === 'object' ? s.progress : {}).filter(([, n]) => Number.isFinite(n)));
    this.opens = Number.isFinite(s.opens) ? s.opens : null; // the game day the day in `day` opens on; null once open
    this.fainted = !!s.fainted; // fainted since the night step began
    const v = s.village;
    this.village = v && typeof v.key === 'string' && Number.isFinite(v.x) && Number.isFinite(v.z) ? { key: v.key, name: String(v.name ?? 'the village'), x: v.x, z: v.z } : null;
    this.rumoured = !!s.rumoured;
    this.seen = this.mode === 'story' || !!s.seen;
    this.fresh = !!s.fresh; // a day has opened that she has not been spoken to about
    this.done = !!s.done;
    this.wait = 0;
  }

  get camp() { return this.game.gen.camp; }

  // The step in hand, or null while waiting for a dawn or once the prologue is done.
  get current() {
    if (this.done || this.opens !== null) return null;
    return PROLOGUE[this.day]?.steps[this.step] ?? null;
  }

  // {village}, {far} and {way}, from the camp to the village of day 3.
  fill(text) {
    const v = this.village, c = this.camp;
    if (!text || !v || !c) return text;
    return text.replaceAll('{village}', v.name).replaceAll('{far}', String(Math.round(Math.hypot(v.x - c.x, v.z - c.z)))).replaceAll('{way}', bearing(c.x, c.z, v.x, v.z));
  }

  rounded(d) { return Math.max(RUMOUR_ROUND, Math.round(d / RUMOUR_ROUND) * RUMOUR_ROUND); }

  // Something happened that a step may ask for.
  note(key, n = 1) {
    const step = this.current;
    if (!step || !(key in step.need)) return;
    this.progress[key] = Math.min(step.need[key], (this.progress[key] ?? 0) + n);
    if (Object.entries(step.need).every(([k, want]) => (this.progress[k] ?? 0) >= want)) this.complete(key === 'dawn' || key === 'sleep');
    else this.game.emit('story', { state: 'progress' });
  }

  // The step in hand is done. byDawn: it was done by a dawn (a night lived through, or slept through),
  // so a day it finishes opens the next at once instead of at the next dawn.
  complete(byDawn = false) {
    const g = this.game, steps = PROLOGUE[this.day].steps;
    g.toast(`Story: ${this.fill(steps[this.step].text)}, done`);
    this.progress = {};
    this.step++;
    if (this.step < steps.length) {
      if (steps[this.step].night) this.fainted = false;
      g.emit('story', { state: 'step' });
      return;
    }
    if (this.day === PROLOGUE.length - 1) return void this.finish();
    this.day++;
    this.step = 0;
    this.opens = byDawn ? g.day : g.day + 1;
    if (byDawn) this.openDay();
    else g.emit('story', { state: 'rest' });
  }

  // A new day of the story opens. Day 3 picks its village: the nearest to the camp.
  openDay() {
    this.opens = null;
    this.fresh = true;
    this.progress = {};
    if (this.day === 2) {
      this.village = this.nearestVillage();
      if (!this.village) this.step = PROLOGUE[2].steps.length - 1; // none anywhere near: straight back to her
    }
    this.game.toast(`Story, day ${this.day + 1}: ${this.fill(this.current.text)}`);
    this.game.emit('story', { state: 'day' });
  }

  nearestVillage() {
    const c = this.camp;
    if (!c) return null;
    for (const r of [600, 1500, 3000]) {
      const near = this.game.gen.settlementsNear(c.x, c.z, r).filter((st) => st.kind === 'village');
      if (!near.length) continue;
      near.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
      return { key: near[0].key, name: near[0].name, x: near[0].x, z: near[0].z };
    }
    return null;
  }

  finish() {
    const g = this.game;
    this.done = true;
    this.progress = {};
    g.give('coin', END_COINS);
    g.gainXp(Math.round(xpToNext(g.progress.level) * END_SHARE));
    g.toast(`Hesper's prologue is done: ${END_COINS} coins`);
    g.emit('inv');
    g.emit('story', { state: 'done' });
  }

  // Dawn has come (naturally, by sleeping or by fainting). A night lived through without fainting
  // counts; and a day waiting on this dawn opens.
  dawn() {
    if (this.current?.night) {
      if (this.fainted) {
        this.fainted = false;
        this.game.toast('Story: you fainted in the night. Live through the next one');
      } else this.note('dawn');
    }
    if (this.opens !== null && this.game.day >= this.opens) this.openDay();
  }

  faint() { this.fainted = true; }

  // Once a second: the camp is seen from afar, and the village of day 3 is found.
  tick(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const p = this.game.player, c = this.camp;
    if (!this.seen && c && Math.hypot(c.x + 0.5 - p.x, c.z + 0.5 - p.z) <= SEEN_RANGE) {
      this.seen = true;
      this.game.toast(`A thin line of smoke rises to the ${bearing(p.x, p.z, c.x + 0.5, c.z + 0.5)}`);
      this.game.emit('story', { state: 'seen' });
    }
    const v = this.village;
    if (v && this.current?.need.reach && Math.hypot(v.x - p.x, v.z - p.z) <= REACH_VILLAGE) this.note('reach');
  }

  // Someone has been spoken to. Hesper answers with her words; anyone else, null.
  talkedTo(v) {
    if (v?.role !== 'wanderer') {
      if (this.village && v?.place === this.village.key) this.note('talk:village');
      return null;
    }
    const first = !this.met;
    this.met = true;
    this.seen = true;
    this.fresh = false;
    this.note('talk:hesper');
    return this.words(first);
  }

  // What she says now: the end once it is told; otherwise her first words if this is the first
  // meeting, then the words for the step in hand, or for the day just done.
  words(first = false) {
    if (this.done) return ENDING;
    const out = first ? [MEET[this.mode]] : [];
    if (this.opens !== null) out.push(PROLOGUE[this.day - 1].close);
    else if (this.current) out.push(this.fill(this.current.say));
    return out;
  }

  // What a villager says of her in Exploration, before she is met; null otherwise.
  rumour(v) {
    const c = this.camp;
    if (this.mode !== 'exploration' || this.met || !c || !v?.home) return null;
    this.rumoured = true;
    const far = this.rounded(Math.hypot(c.x + 0.5 - v.home.x, c.z + 0.5 - v.home.z));
    return `There's an old watcher, Hesper, who keeps a fire about ${far} tiles to the ${bearing(v.home.x, v.home.z, c.x + 0.5, c.z + 0.5)} of here.`;
  }

  // The row the HUD shows over the jobs: { who, what, state }, or null for none.
  hudLine() {
    if (this.done) return null;
    const p = this.game.player, c = this.camp;
    if (!this.met) {
      if (!c) return null;
      const d = Math.hypot(c.x + 0.5 - p.x, c.z + 0.5 - p.z);
      if (this.seen) return { who: 'Story', what: PROLOGUE[0].steps[0].text, state: `${Math.round(d)} m` };
      if (this.rumoured) return { who: 'Rumour', what: `Hesper keeps a camp about ${this.rounded(d)} tiles to the ${bearing(p.x, p.z, c.x + 0.5, c.z + 0.5)}`, state: '' };
      return null;
    }
    if (this.opens !== null) return { who: `Story · day ${this.day} done`, what: 'Rest now. Hesper has more for you at dawn', state: 'rest' };
    const step = this.current, steps = PROLOGUE[this.day].steps;
    const want = Object.values(step.need).reduce((a, b) => a + b, 0);
    const have = Object.entries(step.need).reduce((a, [k, n]) => a + Math.min(n, this.progress[k] ?? 0), 0);
    const state = step.need['talk:hesper'] ? 'see Hesper' : step.night ? 'until dawn' : want > 1 ? `${have}/${want}` : '';
    return { who: `Story · day ${this.day + 1} · ${this.step + 1}/${steps.length}`, what: this.fill(step.text), state };
  }

  // The mark over Hesper: '!' when she has something new to say, '?' when the step is to go back to her.
  mark() {
    if (this.done) return '';
    if (!this.met || this.fresh) return '!';
    return this.current?.need['talk:hesper'] ? '?' : '';
  }

  // Where the maps and the compass show her camp, once it has been seen.
  campMark() {
    const c = this.camp;
    return this.seen && c ? { x: c.x + 0.5, z: c.z + 0.5 } : null;
  }

  toJSON() {
    const { met, day, step, progress, opens, fainted, village, rumoured, seen, fresh, done } = this;
    return { met, day, step, progress: { ...progress }, opens, fainted, village, rumoured, seen, fresh, done };
  }
}
```

- [ ] **Step 5: Feed the story from `src/game/game.js`**

In `record(key, n = 1)`, make the first line:

```js
    this.story.note(key, n);
```

In `startDay(reason)`, add before `this.emit('newday', ...)`:

```js
    this.story.dawn();
```

In `faint()`, add right before `this.startDay('faint');`:

```js
    this.story.faint(); // before the dawn it wakes to, so that night does not count
```

In `tick(dt)`, after `this.quests.tick(dt);`, add:

```js
    this.story.tick(dt);
```

- [ ] **Step 6: Run the tests to see them pass**

Run: `npx vitest run tests/story.test.js`
Expected: PASS, 16 tests.

Run: `npm test`
Expected: every test passes.

- [ ] **Step 7: Commit**

```bash
git add src/game/story.js src/game/quests.js src/game/game.js tests/story.test.js
git commit -m "Hesper's prologue: three days of steps, opening at dawn, ending with the seals" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Hesper at her camp, and talking to her

**Files:**
- Modify: `src/game/villagers.js` (after `ROLES.elder` line 66; `preyNear` line 182; `hurt` line 195; `tick` lines 452-517)
- Modify: `src/render/characters.js` (`questMark` line 585; `VillagerFigures.update` line 664)
- Modify: `src/ui/guild.js` (line 45: export `windowed`)
- Create: `src/ui/story.js`
- Modify: `src/ui/trade.js` (`openTrade`, lines 70-121)
- Modify: `src/main.js` (imports line 46; Use handler lines 757-762; `useVerb` line 793)
- Test: `tests/story.test.js` (append)

**Interfaces:**
- Consumes: from Task 1, `gen.camp.hesper`; from Task 3, `game.story.talkedTo(v)`, `words()`, `hudLine()`, `mark()`, `rumour(v)`.
- Produces: `HESPER_ID = 'camp:hesper'`, `hesperOf(camp)` and `ROLES.wanderer` in `src/game/villagers.js`; villager field `calm: true`; `openHesper(game, hesper, said)` in `src/ui/story.js`; `windowed(cls, draw)` exported from `src/ui/guild.js`.

- [ ] **Step 1: Write the failing tests**

Append to `tests/story.test.js` (add the two imports at the top):

```js
import { HESPER_ID } from '../src/game/villagers.js';
import { questMark } from '../src/render/characters.js';

describe('Hesper at her camp', () => {
  it('stands by her fire while the player is near, and is gone when they are far', () => {
    const g = new Game(null, { seed: 1, mode: 'story' }), c = g.gen.camp;
    g.villagers.tick(0.1);
    const h = g.villagers.list.find((v) => v.id === HESPER_ID);
    expect(h).toMatchObject({ name: 'Hesper', role: 'wanderer', place: 'camp', still: true });
    expect(Math.hypot(h.x - c.x - 0.5, h.z - c.z - 0.5)).toBeLessThan(2);
    expect(questMark(g, h)).toBe('!');
    Object.assign(g.player, { x: c.x + 500, z: c.z });
    g.villagers.tick(1.1);
    expect(g.villagers.list.some((v) => v.id === HESPER_ID)).toBe(false);
  });

  it('is never prey and never hurt', () => {
    const g = new Game(null, { seed: 1, mode: 'story' });
    g.villagers.tick(0.1);
    const h = g.villagers.list.find((v) => v.id === HESPER_ID);
    expect(g.villagers.preyNear({ x: h.x + 1, z: h.z, y: h.y }, 20)).toBe(null);
    g.villagers.hurt(h, 999);
    expect(g.villagers.list).toContain(h);
  });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run tests/story.test.js`
Expected: the two new tests FAIL (`HESPER_ID` is undefined / Hesper not in the list).

- [ ] **Step 3: Add Hesper to `src/game/villagers.js`**

After `ROLES.elder = { title: 'Elder', buys: [], sells: [] };`, add:

```js
// Hesper, who keeps the lone camp where the story begins (see story.js). She trades nothing, keeps to
// her fire, and nothing out there troubles her.
ROLES.wanderer = { title: 'Seal-watcher', buys: [], sells: [] };
export const HESPER_ID = 'camp:hesper';
export function hesperOf(camp) {
  const home = { x: camp.hesper.x, z: camp.hesper.z };
  return {
    id: HESPER_ID, name: 'Hesper', role: 'wanderer', guard: false, still: true, calm: true, sight: 0, cool: 0, swing: 0, hp: VILLAGER_HP,
    village: "Hesper's camp", place: 'camp', home, x: home.x, z: home.z, dir: 0, moving: false, wait: 0,
    look: { skin: 0xd9a47a, hair: 0xf2efe6, shirt: 0x2f3d6a, pants: 0x3a3040, style: 'long', accent: 0xe0b04a, extra: ['hood', 'mantle'] },
  };
}
```

(`VILLAGER_HP` is declared further down the file with `export const`; it is only read when `hesperOf` runs, so the order is fine.)

In `preyNear(e, away)`, change:

```js
      const d = v.guard || Math.abs((v.y ?? e.y) - e.y) >= 3 ? Infinity : Math.hypot(v.x - e.x, v.z - e.z);
```

to:

```js
      const d = v.guard || v.calm || Math.abs((v.y ?? e.y) - e.y) >= 3 ? Infinity : Math.hypot(v.x - e.x, v.z - e.z);
```

In `hurt(v, amount)`, make the first line of the body:

```js
    if (v.calm) return;
```

In `tick(dt)`, inside the once-a-second scan, after the `for (const st of here) { ... }` loop that welcomes new villages, add:

```js
      // Hesper, while the player is within reach of her camp
      const camp = g.gen.camp, nearCamp = !!camp && Math.hypot(camp.x + 0.5 - p.x, camp.z + 0.5 - p.z) <= RANGE;
      if (nearCamp) {
        keys.add('camp');
        if (!this.known.has('camp')) {
          this.known.add('camp');
          if (!this.list.some((v) => v.id === HESPER_ID)) this.list.push(hesperOf(camp));
        }
      }
```

In the per-villager loop, change:

```js
      if (!v.guard && this.flee(v, dt)) continue;
```

to:

```js
      if (!v.guard && !v.calm && this.flee(v, dt)) continue;
```

- [ ] **Step 4: Her mark in `src/render/characters.js`**

In `questMark(game, v)`, make the first line of the body:

```js
  if (v.role === 'wanderer') return game.story.mark();
```

In `VillagerFigures.update`, change:

```js
      if (v.role === 'elder' || v.role === 'guildmaster') this.mark(model, questMark(g, v));
```

to:

```js
      if (v.role === 'elder' || v.role === 'guildmaster' || v.role === 'wanderer') this.mark(model, questMark(g, v));
```

- [ ] **Step 5: Run the tests to see them pass**

Run: `npx vitest run tests/story.test.js`
Expected: PASS, 18 tests.

- [ ] **Step 6: Hesper's window**

In `src/ui/guild.js`, change `function windowed(cls, draw) {` to `export function windowed(cls, draw) {`.

Create `src/ui/story.js`:

```js
// Hesper's window: what she says, and the step of her story in hand. The rules are in game/story.js;
// this only shows them.
import { windowed } from './guild.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

// said: her words for this talk, as game.story.talkedTo returned them.
export function openHesper(game, hesper, said) {
  return windowed('hesper', () => {
    const head = el('header');
    head.append(el('h1', '', `${hesper.name} the Seal-watcher`), el('span', 'where', hesper.village));
    const words = el('section', 'quest chain-story');
    for (const line of said ?? game.story.words()) words.append(el('p', 'rest', `"${line}"`));
    const now = game.story.hudLine();
    if (now) {
      const task = el('p', 'end');
      task.append(el('b', '', `${now.who}: `), now.what);
      words.append(task);
    }
    return [head, words];
  });
}
```

- [ ] **Step 7: Talking, in `src/main.js`**

Change the import line `import { openGuild, openElder } from './ui/guild.js';` to keep it, and add below it:

```js
import { openHesper } from './ui/story.js';
```

In the Use handler, replace:

```js
  if (villager && game.law.heat(villager.castle)) return void (game.law.surrender(villager) && hud.refresh());
  // the guild master keeps the Adventurers' Guild; an Elder has a story to tell; anyone else trades
```

with:

```js
  if (villager && game.law.heat(villager.castle)) return void (game.law.surrender(villager) && hud.refresh());
  // speaking to anyone counts toward Hesper's story; Hesper herself answers in her own window
  const said = villager ? game.story.talkedTo(villager) : null;
  if (villager?.role === 'wanderer') return void (openHesper(game, villager, said), hud.refresh());
  // the guild master keeps the Adventurers' Guild; an Elder has a story to tell; anyone else trades
```

In `useVerb()`, change:

```js
  if (someone) return game.law.heat(someone.castle) ? `Pay fine (${game.law.fine(someone.castle)})` : someone.role === 'elder' || someone.role === 'guildmaster' ? 'Talk' : 'Trade';
```

to:

```js
  if (someone) return game.law.heat(someone.castle) ? `Pay fine (${game.law.fine(someone.castle)})` : ['elder', 'guildmaster', 'wanderer'].includes(someone.role) ? 'Talk' : 'Trade';
```

- [ ] **Step 8: The rumour, in `src/ui/trade.js`**

In `openTrade`, after `const delivered = game.quests.deliver(villager);`, add:

```js
  // in Exploration, before Hesper is met, anyone who trades knows which way her camp lies
  const rumour = game.story.rumour(villager);
```

and change:

```js
    dialog.replaceChildren(head, purse, questBox(game, villager, delivered, draw), lists, foot);
```

to:

```js
    dialog.replaceChildren(head, ...(rumour ? [el('p', 'thanks', `"${rumour}"`)] : []), purse, questBox(game, villager, delivered, draw), lists, foot);
```

- [ ] **Step 9: Run all tests**

Run: `npm test`
Expected: every test passes.

- [ ] **Step 10: Commit**

```bash
git add src/game/villagers.js src/render/characters.js src/ui/guild.js src/ui/story.js src/ui/trade.js src/main.js tests/story.test.js
git commit -m "Hesper at her camp: her mark, her window, and villagers' rumours of her" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Showing the story: HUD row, maps, compass and the smoke column

**Files:**
- Modify: `src/ui/hud.js` (`refresh`, the `lines` built near line 318)
- Modify: `src/ui/minimap.js` (after the dropped-pack marker, line 102)
- Modify: `src/ui/bigmap.js` (`drawMarkers`, after the Start marker, line 732)
- Modify: `src/ui/compass.js` (after the dropped-pack pip, line 95)
- Create: `src/render/camp-smoke.js`
- Modify: `src/main.js` (render imports near line 41; after `const folk = ...` line 178; after `folk.update(dt);` line 1773)
- Modify: `.claude/launch.json` (local only, ignored by git)

**Interfaces:**
- Consumes: from Task 3, `game.story.hudLine()` and `game.story.campMark()`; `game.gen.camp`, `game.world.get(x, z)`.
- Produces: `CampSmoke` class (`constructor(scene, game)`, `update(dt)`) in `src/render/camp-smoke.js`.

There is no DOM or WebGL in the test runner, so this task is checked in the browser.

- [ ] **Step 1: The HUD row**

In `src/ui/hud.js` `refresh()`, change:

```js
    const lines = [...(dis ? [`Disaster|The ${dis.name} is attacking ${dis.placeName}. Defend it for a reward|defend`] : []), ...wanted, ...jobs.map((q) => {
```

to:

```js
    const tale = g.story.hudLine(); // Hesper's story, above everything else under the goal
    const lines = [...(tale ? [`${tale.who}|${tale.what}|${tale.state}`] : []), ...(dis ? [`Disaster|The ${dis.name} is attacking ${dis.placeName}. Defend it for a reward|defend`] : []), ...wanted, ...jobs.map((q) => {
```

- [ ] **Step 2: The camp's mark on the maps and the compass**

In `src/ui/minimap.js`, after `if (p.lost) this.marker(p.lost.x + 0.5, p.lost.z + 0.5, '#ff4a4a');`, add:

```js
    const camp = g.story.campMark();
    if (camp) this.marker(camp.x, camp.z, '#e8a24a', true); // shown at the rim when far off
```

In `src/ui/bigmap.js` `drawMarkers()`, after `this.marker(p.spawn.x + 0.5, p.spawn.z + 0.5, '#b9e89a', 'Start');`, add:

```js
    const camp = g.story.campMark();
    if (camp) this.marker(camp.x, camp.z, '#e8a24a', "Hesper's camp");
```

In `src/ui/compass.js`, after `if (p.lost) pip(p.lost.x + 0.5, p.lost.z + 0.5, '#ff4a4a', false);`, add:

```js
    const camp = g.story.campMark();
    if (camp && Math.hypot(camp.x - p.x, camp.z - p.z) > 3) pip(camp.x, camp.z, '#e8a24a', false);
```

- [ ] **Step 3: The smoke column**

Create `src/render/camp-smoke.js`:

```js
import * as THREE from 'three';

// The smoke over Hesper's campfire: a column of soft puffs, drawn apart from the chunks so it shows
// from far beyond them, hazed by the fog like everything else. Gone when the fire is.
const PUFFS = 30, RISE = 44, DRIFT = 7, CYCLE = 40; // tiles tall, tiles of lean at the top, seconds for a puff to climb

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'), glow = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  glow.addColorStop(0, 'rgba(255,255,255,0.9)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = glow;
  x.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export class CampSmoke {
  constructor(scene, game) {
    this.game = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    const map = puffTexture();
    this.puffs = Array.from({ length: PUFFS }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xcfcac2, transparent: true, depthWrite: false }));
      s.userData.offset = i / PUFFS;
      this.group.add(s);
      return s;
    });
    scene.add(this.group);
    this.clock = 0;
  }

  update(dt) {
    const g = this.game, camp = g.gen.camp;
    const lit = !!camp && g.world.get(camp.x, camp.z)?.t === 'campfire';
    this.group.visible = lit;
    if (!lit) return;
    this.clock += dt;
    this.group.position.set(camp.x + 0.5, camp.h, camp.z + 0.5);
    for (const s of this.puffs) {
      const o = s.userData.offset, k = (o + this.clock / CYCLE) % 1, size = 0.6 + k * 6;
      s.position.set(Math.sin(k * 5 + o * 9) * k * 1.5 + k * k * DRIFT, 0.8 + k * RISE, Math.cos(k * 4 + o * 7) * k * 1.2);
      s.scale.set(size, size, 1);
      s.material.opacity = 0.55 * Math.min(1, k * 8) * (1 - k);
    }
  }
}
```

In `src/main.js`, add after the `characters.js` import (line 41):

```js
import { CampSmoke } from './render/camp-smoke.js';
```

after `const folk = new VillagerFigures(scene, game, itemModels);`:

```js
const campSmoke = new CampSmoke(scene, game);
```

and after `folk.update(dt);`:

```js
  campSmoke.update(dt);
```

- [ ] **Step 4: Run all tests and the build**

Run: `npm test`
Expected: every test passes.

Run: `npm run build`
Expected: the build finishes with no errors.

- [ ] **Step 5: A dev server of this worktree's own**

Other checkouts' servers may hold ports 5173, 5183 and 5185. Add this entry to the `configurations` array in `.claude/launch.json` (the folder is ignored by git):

```json
    {
      "name": "story-dev",
      "runtimeExecutable": "npx",
      "runtimeArgs": ["vite", "--port", "5191", "--strictPort", "--bypass-lock"],
      "port": 5191
    }
```

Start it with the Browser pane's `preview_start` (`name: "story-dev"`). Use the host `story.localhost:5191` so its saved worlds stay apart from other builds' (a dev page crashes on another build's save; never wipe other slots).

- [ ] **Step 6: Check it in the browser**

Story mode cannot be chosen on the title screen until Task 6, so build the world from the console. Open `http://story.localhost:5191/` and run in the page:

```js
localStorage.setItem('emberglade-newgame', JSON.stringify({ slot: 3, seed: 1, worldType: 'continents', difficulty: 'standard', rules: null, character: null, mode: 'story' }));
localStorage.setItem('emberglade-slot', '3');
location.href = '/?play';
```

Expected, shown in a screenshot:
- the player stands south of a tent and a campfire with two seats, smoke rising from the fire;
- Hesper (white hair, blue hood) beside the fire with a gold `!` over her;
- the HUD row under the goal reads `Story` / `Speak to Hesper at her camp` with a distance;
- the minimap and compass show an amber mark for the camp.

Walk to her and press `F`: her window opens with her first words and `Story · day 1 · 2/3: Make a campfire and place it before dark`; her mark goes. Strike the campfire: it stays, with the toast "That is Hesper's. Leave it be". Check the console for errors (`read_console_messages`, errors only): none.

- [ ] **Step 7: Commit**

```bash
git add src/ui/hud.js src/ui/minimap.js src/ui/bigmap.js src/ui/compass.js src/render/camp-smoke.js src/main.js
git commit -m "Hesper's camp shown: story row on the HUD, marks on the maps and compass, and its smoke" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Choosing the mode in the new-game screens

**Files:**
- Modify: `src/ui/frontdoor.js` (imports; `STEPS` line 50; slot line line 290; `newGame` line 323; `goStep` line 360; new `modeStep`; `summaryStep` lines 521-552; `begin` line 581)
- Modify: `src/game/save.js` (`slotInfo` line 58; the `stashNewGame` comment line 76)
- Test: `tests/story.test.js` (append)

**Interfaces:**
- Consumes: `MODE_NAMES`, `MODE_TEXT` from `src/game/story.js`.
- Produces: `slotInfo(n).mode` (`'story'` or `'exploration'`); the new-game setup carries `mode`.

- [ ] **Step 1: Write the failing test**

Append to `tests/story.test.js` (add `vi` to the `vitest` import and `slotInfo` from `../src/game/save.js` at the top):

```js
describe('save slots', () => {
  it("name each world's mode, and call a world from before modes Exploration", () => {
    const store = new Map([['emberglade-save-v1', JSON.stringify({ day: 2, mode: 'story' })], ['emberglade-save-v1-slot2', JSON.stringify({ day: 5 })]]);
    vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
    try {
      expect(slotInfo(1).mode).toBe('story');
      expect(slotInfo(2).mode).toBe('exploration');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run tests/story.test.js`
Expected: the new test FAILs (`expected undefined to be 'story'`).

- [ ] **Step 3: `slotInfo` in `src/game/save.js`**

Change the comment and the returned object:

```js
// What the menus show about a slot: { day, level, name, cls, worldType, mode, difficulty }, or null when it is empty.
export function slotInfo(slot) {
  const save = loadSave(slot);
  if (!save) return null;
  return {
    day: save.day ?? 1, level: save.progress?.level ?? 1, name: save.character?.name ?? null, cls: save.character?.cls ?? null,
    worldType: save.worldType ?? 'continents', mode: save.mode === 'story' ? 'story' : 'exploration',
    difficulty: save.rules ? save.difficulty ?? 'custom' : save.difficulty ?? 'standard',
  };
}
```

Change the setup comment above `stashNewGame` to:

```js
// setup: { slot, seed, worldType, mode, difficulty, rules, character }
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run tests/story.test.js`
Expected: PASS, 19 tests.

- [ ] **Step 5: The Mode step in `src/ui/frontdoor.js`**

Add to the imports:

```js
import { MODE_NAMES, MODE_TEXT } from '../game/story.js';
```

Change:

```js
const STEPS = ['Character', 'Difficulty', 'World', 'Rules', 'Begin'];
```

to:

```js
const STEPS = ['Mode', 'Character', 'Difficulty', 'World', 'Rules', 'Begin'];
```

In the slot list, change:

```js
        text.append(el('span', '', describeSlot(info)), el('i', '', `${WORLD_TYPES[info.worldType]?.name ?? 'Classic Continents'} · ${difficultyName(info.difficulty)}`));
```

to:

```js
        text.append(el('span', '', describeSlot(info)), el('i', '', `${WORLD_TYPES[info.worldType]?.name ?? 'Classic Continents'} · ${MODE_NAMES[info.mode]} · ${difficultyName(info.difficulty)}`));
```

In `newGame()`, add to `this.draft` (after `slot: ...,`):

```js
      mode: 'story',
```

In `goStep(n)`, change:

```js
    this.stepBody.replaceChildren(...[() => this.characterStep(), () => this.difficultyStep(), () => this.worldStep(), () => this.rulesStep(), () => this.summaryStep()][n]());
```

to:

```js
    this.stepBody.replaceChildren(...[() => this.modeStep(), () => this.characterStep(), () => this.difficultyStep(), () => this.worldStep(), () => this.rulesStep(), () => this.summaryStep()][n]());
```

Add this method before `characterStep()`:

```js
  modeStep() {
    const d = this.draft, grid = el('div', 'fd-cards');
    for (const id of ['story', 'exploration']) {
      const card = button('fd-card' + (d.mode === id ? ' active' : ''), '', () => {
        d.mode = id;
        for (const other of grid.children) other.classList.toggle('active', other === card);
      });
      card.append(el('b', '', MODE_NAMES[id]), el('span', '', MODE_TEXT[id]));
      grid.append(card);
    }
    return [this.heading('How do you want to begin?', "Either way, Hesper's story is out there to find."), grid];
  }
```

In `summaryStep()`, the step numbers each card's Change button goes to move up by one, and a Start card comes first. Replace:

```js
    const who = card('Character', 0), face = el('canvas', 'fd-face');
```

with:

```js
    const start = card('Start', 0), startText = el('div'), startRow = el('div', 'fd-sum-row');
    startText.append(el('b', '', MODE_NAMES[d.mode]), el('span', '', MODE_TEXT[d.mode]));
    startRow.append(startText);
    start.append(startRow);

    const who = card('Character', 1), face = el('canvas', 'fd-face');
```

change `const world = card('World', 2), map = el('canvas', 'fd-map');` to `const world = card('World', 3), map = el('canvas', 'fd-map');`, and change:

```js
    const id = presetOf(d.rules), rules = card('Rules · ' + difficultyName(id), id === 'custom' ? 3 : 1), lines = el('ul');
```

to:

```js
    const id = presetOf(d.rules), rules = card('Rules · ' + difficultyName(id), id === 'custom' ? 4 : 2), lines = el('ul');
```

In `begin()`, change:

```js
    const setup = { slot: d.slot, seed: d.seed, worldType: d.worldType, difficulty: presetOf(d.rules), rules: d.rules, character: d.character };
```

to:

```js
    const setup = { slot: d.slot, seed: d.seed, worldType: d.worldType, mode: d.mode, difficulty: presetOf(d.rules), rules: d.rules, character: d.character };
```

- [ ] **Step 6: Run all tests and the build**

Run: `npm test`
Expected: every test passes.

Run: `npm run build`
Expected: no errors.

- [ ] **Step 7: Check it in the browser, in both modes**

With `story-dev` running, open `http://story.localhost:5191/`:
1. New world: the first step reads **How do you want to begin?** with Story (selected) and Exploration cards; the step bar shows six steps, Mode first. At phone width (`resize_window` preset `mobile`) the cards stack and nothing scrolls sideways; reset to `desktop` afterwards.
2. Go through to the summary: a **Start · Story** card comes first; each Change button opens its own step.
3. Begin, in an empty slot: the world opens beside Hesper's camp (as in Task 5, Step 6). Back on the title screen the slot reads `Classic Continents · Story · Standard`.
4. Make another world in Exploration in a third slot: the HUD has no story row; the camp's mark is not on the map; the slot reads `… · Exploration · …`.

Screenshot the Mode step and the Story world. Check the console for errors: none.

- [ ] **Step 8: Commit**

```bash
git add src/ui/frontdoor.js src/game/save.js tests/story.test.js
git commit -m "New-game Mode step: Story or Exploration, on the summary and in the save slots" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Play it through, and document it

**Files:**
- Modify: `README.md` (Features list: after the "A random start" bullet; Controls are unchanged)

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Play the prologue through in the browser**

In the Story world from Task 6 (dev server `story-dev`), play each day, using sleep to move the clock:
- Day 1: talk to Hesper; craft and place a campfire (the row moves to `Live through the night · until dawn`); sleep or wait for dawn: day 2 opens with a toast, and a `!` is back over Hesper.
- Day 2: craft a stone axe and pickaxe, place 4 walls, a door and a floor, then sleep in a bed: day 3 opens on waking, naming a village with its distance and bearing.
- Day 3: walk (or ride) to the village; speak to anyone there; go back to Hesper (`?` over her): her window shows the five paragraphs about the seals; the coins go up by 30; the story row leaves the HUD.

Also: faint during day 1's night (walk into the gloomlings) and see the night step wait for the next dawn with the toast "you fainted in the night".

In the Exploration world: trade with a villager and see the rumour line at the top of the trade window; the HUD gains a `Rumour` row. If the camp is within reach, walk toward it: within 200 tiles the "thin line of smoke" toast shows and the camp appears on the compass and maps.

Note anything that does not match the spec, fix it in the task it belongs to, re-run `npm test`, and commit the fix with a message that says what was wrong.

- [ ] **Step 2: The README**

In `README.md`, after the `- **A random start:** …` bullet, add:

```markdown
- **Story or Exploration:** a new world asks how to begin. In **Story** you wake beside Hesper's camp, a lone tent and fire in the wild, with a task for your first day. In **Exploration** you wake somewhere a long walk from it (300 to 700 tiles): its smoke shows from 200 tiles off, and villagers will tell you which way it lies. Either way, Hesper, the seal-watcher, has a three-day prologue: a fire before dark and a night lived through, then tools, a shelter and a bed, then the nearest village and back. It ends with the tale of the Unmade Titan, the twelve seals and the Twelve who guard them. Worlds made before this are Exploration worlds with the camp waiting somewhere.
```

- [ ] **Step 3: Final checks**

Run: `npm test`
Expected: every test passes (738 from before plus 19 in `tests/story.test.js`).

Run: `npm run build`
Expected: no errors.

Run: `git status`
Expected: only `README.md` changed (and nothing under `.claude/`).

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "README: Story and Exploration modes, and Hesper's prologue" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
