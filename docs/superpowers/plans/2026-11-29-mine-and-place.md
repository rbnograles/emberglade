# Mine and Place Blocks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the player mine any block of ground and place earth and stone back, with the changes saved per world.

**Architecture:** A tile keeps `h` (now meaning its surface), its phase 1 `slabs`, and gains `hollows` (gaps dug below the surface) and `put` (what the player laid). `columns.js` is the one place that reads and changes that column; `blocks.js` says what each block is made of by depth. `Worldgen` holds the changed tiles in a `ground` map that `Game` saves. Mining and placing are rules in `game.js`; the mesher draws hollows and colours faces by material; `main.js` aims at a block instead of a tile.

**Tech Stack:** JavaScript (ES modules), three.js 0.187, Vite, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-28-mine-and-place-design.md`

## Global Constraints

- A block is one tile wide and `BLOCK = 0.5` tall. Every height is a multiple of `0.5`.
- `BEDROCK = -30`: nothing at or below this height can be mined.
- `h` is a tile's surface: where objects, buildings, creatures and vehicles stand. Tunnelling under a tile never changes its `h`.
- Ground never moves by itself. The world generator's shapes do not change and `GEN_VERSION` is not raised.
- Only tiles the player has changed are saved (save field `ground`). Saves with the old `dug` field load with that ground intact; `dug` is no longer written.
- Any tool mines anything, bare hands included; the right tool is only faster.
- Settlement ground cannot be mined or built on.
- Player-facing messages, verbatim: `This rock will not break`, `Water would pour in`, `Nothing to mine there`, `This ground belongs to the settlement`, `Too far away: step closer`, `You are standing there`, `Something is already there`, `Clear the tile first`, `Empty it first`.
- Ground with no `hollows`, no `put` and an unchanged `h` must behave and draw exactly as before.
- Comments say what the code does in plain words, in the style of the files around them. No new dependencies.
- Run one file with `npx vitest run tests/blocks.test.js`; everything with `npm test`. The suite has 177 tests before this plan.

## Before starting

Run `git status --short`. If any file this plan touches shows as modified, stop and ask. Work on a branch or worktree, not on `main`. Line numbers have drifted; find each spot by the quoted code.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/world/columns.js` | Reads a tile as rock and open space, now with hollows; `mine` and `place` change a column. |
| `src/world/blocks.js` (new) | What each block is made of, what it yields, how many blows it takes; bookkeeping of laid blocks. |
| `src/world/worldgen.js` | Holds changed ground (`ground` map) and applies it in `tile`. The old `dug` steps go. |
| `src/game/game.js` | Mining and placing rules, movement in hollows, saving and loading ground. |
| `src/game/items.js` | Hints for the shovel, dirt and stone. |
| `src/render/terrain.js` | Draws hollows; colours faces of changed ground by material. |
| `src/main.js` | Aims at a block, shows the piece that will go, calls the rules. |
| `tests/blocks.test.js` (new) | Everything below. |

---

### Task 1: Columns with hollows, and changing them

**Files:**
- Modify: `src/world/columns.js` (replace the whole file)
- Test: `tests/blocks.test.js` (create)

**Interfaces:**
- Produces (all exported from `columns.js`): `HEADROOM`, `PLAYER_HEIGHT`, `BLOCK`, `BEDROCK`, `floorOf(t)`, `solids(t)`, `surfaces(t)`, `surfaceBelow(t, y)`, `slabTopBelow(t, y)`, `ceilingAbove(t, y)`, `solidAt(t, y0, y1)`, `columnOf(t) -> { h, hollows, slabs }`, `mine(col, y0, y1) -> col`, `place(col, y0, y1) -> col`, `rockBetween(col, y0, y1) -> number`.
- The existing exports keep their names and, for tiles without `hollows`, their behaviour.

This file was run before the plan was written; copy it exactly.

- [ ] **Step 1: Write the failing tests**

Create `tests/blocks.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { solids, surfaces, surfaceBelow, ceilingAbove, solidAt, mine, place, rockBetween, columnOf, BLOCK, BEDROCK } from '../src/world/columns.js';

describe('a column with hollows dug in it', () => {
  const t = { h: 10, hollows: [[2, 4]], slabs: [[14, 16]] };

  it('reads as rock and open space', () => {
    expect(BLOCK).toBe(0.5);
    expect(BEDROCK).toBe(-30);
    expect(solids(t)).toEqual([[-Infinity, 2], [4, 10], [14, 16]]);
    expect(surfaces(t)).toEqual([2, 10, 16]);
    expect(surfaces({ h: 3 })).toEqual([3]);
    expect(surfaceBelow(t, 3)).toBe(2);
    expect(surfaceBelow(t, 10.1)).toBe(10);
    expect(surfaceBelow(t, 1)).toBe(-Infinity);
    expect(surfaceBelow(t, 99)).toBe(16);
  });

  it('finds the roof over a hollow and under a slab', () => {
    expect(ceilingAbove(t, 2)).toBe(4);
    expect(ceilingAbove(t, 10)).toBe(14);
    expect(ceilingAbove(t, 16)).toBe(Infinity);
    expect(ceilingAbove({ h: 0 }, 0)).toBe(Infinity);
  });

  it('is open inside a hollow up to its roof, and solid in the ground around it', () => {
    expect(solidAt(t, 2.2, 3.7)).toBe(false);
    expect(solidAt(t, 2.2, 4.2)).toBe(true);
    expect(solidAt(t, 5, 6)).toBe(true);
    expect(solidAt(t, 10.2, 11.7)).toBe(false);
    expect(solidAt(t, 13, 14.5)).toBe(true);
    expect(solidAt({ h: 5 }, 0.2, 1.7)).toBe(false); // an ordinary ledge is judged elsewhere, as before
  });
});

describe('mining a column', () => {
  it('lowers the surface when dug from above', () => {
    expect(mine({ h: 5 }, 4, 5)).toEqual({ h: 4, hollows: undefined, slabs: undefined });
    expect(mine({ h: 5 }, 4.5, 5)).toEqual({ h: 4.5, hollows: undefined, slabs: undefined });
  });
  it('leaves a hollow when dug from the side, and grows and joins hollows', () => {
    expect(mine({ h: 5 }, 1, 2)).toEqual({ h: 5, hollows: [[1, 2]], slabs: undefined });
    expect(mine({ h: 5, hollows: [[1, 2]] }, 2, 3)).toEqual({ h: 5, hollows: [[1, 3]], slabs: undefined });
    expect(mine({ h: 5, hollows: [[1, 2]] }, 3, 4)).toEqual({ h: 5, hollows: [[1, 2], [3, 4]], slabs: undefined });
    expect(mine({ h: 5, hollows: [[1, 2], [3, 4]] }, 2, 3)).toEqual({ h: 5, hollows: [[1, 4]], slabs: undefined });
  });
  it('drops the surface to the hollow floor when the roof is broken through', () => {
    expect(mine({ h: 5, hollows: [[1, 4]] }, 4, 5)).toEqual({ h: 1, hollows: undefined, slabs: undefined });
    expect(mine({ h: 5, hollows: [[1, 4.5]] }, 4.5, 5)).toEqual({ h: 1, hollows: undefined, slabs: undefined });
  });
  it('shortens, splits and removes slabs', () => {
    expect(mine({ h: 0, slabs: [[4, 8]] }, 5, 6)).toEqual({ h: 0, hollows: undefined, slabs: [[4, 5], [6, 8]] });
    expect(mine({ h: 0, slabs: [[4, 8]] }, 7.5, 9)).toEqual({ h: 0, hollows: undefined, slabs: [[4, 7.5]] });
    expect(mine({ h: 0, slabs: [[4, 8]] }, 4, 8)).toEqual({ h: 0, hollows: undefined, slabs: undefined });
  });
  it('never goes through bedrock, and mining air changes nothing', () => {
    expect(mine({ h: BEDROCK + 1 }, BEDROCK - 3, BEDROCK + 1).h).toBe(BEDROCK);
    expect(mine({ h: 5 }, 7, 8)).toEqual({ h: 5, hollows: undefined, slabs: undefined });
  });
});

describe('placing in a column', () => {
  it('raises the surface, fills hollows and makes rock overhead', () => {
    expect(place({ h: 5 }, 5, 5.5)).toEqual({ h: 5.5, hollows: undefined, slabs: undefined });
    expect(place({ h: 5 }, 8, 8.5)).toEqual({ h: 5, hollows: undefined, slabs: [[8, 8.5]] });
    expect(place({ h: 5, hollows: [[1, 3]] }, 1, 1.5)).toEqual({ h: 5, hollows: [[1.5, 3]], slabs: undefined });
    expect(place({ h: 5, hollows: [[1, 3]] }, 2.5, 3)).toEqual({ h: 5, hollows: [[1, 2.5]], slabs: undefined });
    expect(place({ h: 5, hollows: [[1, 3]] }, 1, 3)).toEqual({ h: 5, hollows: undefined, slabs: undefined });
    expect(place({ h: 5, slabs: [[8, 9]] }, 7.5, 8)).toEqual({ h: 5, hollows: undefined, slabs: [[7.5, 9]] });
  });
  it('joins the surface to rock it is built up to', () => {
    expect(place({ h: 5, slabs: [[5.5, 9]] }, 5, 5.5)).toEqual({ h: 9, hollows: undefined, slabs: undefined });
  });
  it('undoes a tunnel exactly', () => {
    let c = { h: 20 };
    c = mine(c, 3, 4);
    c = mine(c, 4, 4.5);
    expect(c.hollows).toEqual([[3, 4.5]]);
    expect(place(c, 3, 4.5)).toEqual({ h: 20, hollows: undefined, slabs: undefined });
  });
  it('measures rock and reads a column off a tile', () => {
    expect(rockBetween({ h: 5, hollows: [[1, 2]] }, 0, 3)).toBe(2);
    expect(columnOf({ h: 3, slabs: [[6, 7]] })).toEqual({ h: 3, hollows: undefined, slabs: [[6, 7]] });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/blocks.test.js`
Expected: FAIL, `surfaceBelow`, `mine` and the others are not exported from `columns.js`.

- [ ] **Step 3: Replace `src/world/columns.js` with exactly this**

```js
// One tile read as a column of rock and open space. A tile has:
//   h        its surface: the top of the ground, where things stand
//   hollows  gaps dug in the ground below the surface, [[lo, hi], ...], lowest first
//   slabs    rock above the surface with open space under it, [[lo, hi], ...], lowest first
// Under water the floor is the bed, and `h` is the water's surface.
export const HEADROOM = 2; // clear height the world generator keeps under every slab, in tiles
export const PLAYER_HEIGHT = 1.5; // how tall the player's body is
export const BLOCK = 0.5; // how tall one block of ground is
export const BEDROCK = -30; // nothing at or below this height can be mined

// The solid floor of a tile: the bed under water, the ground elsewhere.
export const floorOf = (t) => (t.water ? t.bed : t.h);

// Every solid range of the tile, lowest first. The ground reaches down for ever.
export function solids(t) {
  const out = [];
  let lo = -Infinity;
  if (t.hollows) {
    for (const [a, b] of t.hollows) {
      out.push([lo, a]);
      lo = b;
    }
  }
  out.push([lo, floorOf(t)]);
  if (t.slabs) for (const s of t.slabs) out.push(s);
  return out;
}

// Heights that can be stood on, lowest first.
export function surfaces(t) {
  if (!t.hollows && !t.slabs) return [floorOf(t)];
  return solids(t).map((r) => r[1]);
}

// The highest surface at or below `y`, or -Infinity when there is none.
export function surfaceBelow(t, y) {
  let top = -Infinity;
  if (t.hollows) for (const h of t.hollows) if (h[0] <= y) top = h[0];
  const floor = floorOf(t);
  if (floor <= y) top = floor;
  if (t.slabs) for (const s of t.slabs) if (s[1] <= y) top = s[1];
  return top;
}

// The top of the highest slab at or below `y`, or -Infinity when there is none.
export function slabTopBelow(t, y) {
  let top = -Infinity;
  if (t.slabs) for (const s of t.slabs) if (s[1] <= y) top = s[1];
  return top;
}

// The underside of the rock overhead for something whose feet are at `y`: the roof of the hollow
// it is in, or the first slab that reaches above it. Infinity under open sky.
export function ceilingAbove(t, y) {
  if (t.hollows) for (const h of t.hollows) if (h[0] <= y && y < h[1]) return h[1];
  if (t.slabs) for (const s of t.slabs) if (s[1] > y) return s[0];
  return Infinity;
}

// Does rock stand in the space between two heights, for something trying to move into it?
// Slabs always count. The ground counts only on a tile with hollows and only below its surface:
// there the space is open inside a hollow, up to that hollow's roof, and solid everywhere else.
// An ordinary bank or ledge is judged by how high it is to step onto, as it always was.
export function solidAt(t, y0, y1) {
  if (t.slabs) for (const s of t.slabs) if (s[0] < y1 && s[1] > y0) return true;
  if (!t.hollows || y0 >= floorOf(t)) return false;
  for (const h of t.hollows) if (h[0] <= y0 && y0 < h[1]) return h[1] < y1;
  return true;
}

// ---- changing a column ----
// A column is the part of a tile that mining and placing change: { h, hollows, slabs }.
export const columnOf = (t) => ({ h: floorOf(t), hollows: t.hollows, slabs: t.slabs });

const ranges = (col) => solids({ h: col.h, hollows: col.hollows, slabs: col.slabs });

// Put solid ranges back into a column. The surface stays the top of the ground it was, unless that
// block is gone (then it is the next ground down) or more was laid on it (then it is the new top).
function rebuild(list, was) {
  const tidy = [];
  for (const [lo, hi] of list) {
    if (hi - lo < BLOCK - 1e-9) continue;
    const last = tidy[tidy.length - 1];
    if (last && lo <= last[1] + 1e-9) last[1] = Math.max(last[1], hi);
    else tidy.push([lo, hi]);
  }
  // the range the old surface block belongs to, else the highest ground below it
  let at = tidy.findIndex((r) => r[0] < was - 1e-9 && r[1] >= was - 1e-9);
  if (at < 0) for (let i = 0; i < tidy.length; i++) if (tidy[i][1] <= was) at = i;
  if (at < 0) at = 0;
  const hollows = [], slabs = [];
  for (let i = 1; i <= at; i++) hollows.push([tidy[i - 1][1], tidy[i][0]]);
  for (let i = at + 1; i < tidy.length; i++) slabs.push(tidy[i]);
  return { h: tidy[at][1], hollows: hollows.length ? hollows : undefined, slabs: slabs.length ? slabs : undefined };
}

// The column with everything between two heights dug out. Bedrock stays.
export function mine(col, y0, y1) {
  y0 = Math.max(y0, BEDROCK);
  if (y1 <= y0) return col;
  const out = [];
  for (const [lo, hi] of ranges(col)) {
    if (hi <= y0 || lo >= y1) out.push([lo, hi]);
    else {
      if (lo < y0) out.push([lo, y0]);
      if (hi > y1) out.push([y1, hi]);
    }
  }
  return rebuild(out, col.h);
}

// The column with everything between two heights filled in.
export function place(col, y0, y1) {
  const out = [...ranges(col), [y0, y1]].sort((a, b) => a[0] - b[0]);
  return rebuild(out, col.h);
}

// How much of the range between two heights is rock, in tiles.
export function rockBetween(col, y0, y1) {
  let sum = 0;
  for (const [lo, hi] of ranges(col)) sum += Math.max(0, Math.min(hi, y1) - Math.max(lo, y0));
  return sum;
}
```

- [ ] **Step 4: Run the tests**

Run: `npx vitest run tests/blocks.test.js`
Expected: PASS, 12 tests.

Run: `npm test`
Expected: PASS, 189 tests (177 + 12). The phase 1 tests of `columns.js` in `tests/ground.test.js` must still pass unchanged.

- [ ] **Step 5: Commit**

```bash
git add src/world/columns.js tests/blocks.test.js
git commit -m "Ground columns: hollows dug below the surface, and mining and placing a column"
```

---

### Task 2: What the ground is made of

**Files:**
- Create: `src/world/blocks.js`
- Test: `tests/blocks.test.js` (append)

**Interfaces:**
- Consumes: `BLOCK`, `BEDROCK` (Task 1); `hash2` from `src/core/noise.js`.
- Produces:
  - `MATERIALS`: `{ [id]: { name, item, hits, tool, minDepth?, color? } }` for `turf`, `earth`, `stone`, `coal`, `copper`, `iron`, `crystal`, `rime`, `ember`, `bedrock`.
  - `PLACEABLE`: `{ dirt: 'earth', stone: 'stone' }`.
  - `materialAt(seed, tile, x, y, z) -> id`: the block whose bottom is at height `y`. Reads `tile.put`, `tile.h0`, `tile.h`, `tile.bed`, `tile.water`, `tile.slabs`, `tile.biome`, `tile.frost`, `tile.heat`.
  - `hitsFor(material, heldItemDef | null) -> number`.
  - `cutPut(put, y0, y1) -> put | undefined` and `addPut(put, y0, y1, material) -> put`: the record of laid blocks, `[[lo, hi, material], ...]`, lowest first.

- [ ] **Step 1: Write the failing tests**

Append to `tests/blocks.test.js` (imports at the top of the file):

```js
import { MATERIALS, PLACEABLE, materialAt, hitsFor, cutPut, addPut } from '../src/world/blocks.js';
import { ITEMS } from '../src/game/items.js';

describe('what the ground is made of', () => {
  const tile = { h: 20, biome: 'meadow', frost: 0, heat: 0 };

  it('is turf on top, two blocks of earth, then stone', () => {
    expect(materialAt(1, tile, 0, 19.5, 0)).toBe('turf');
    expect(materialAt(1, tile, 0, 19, 0)).toBe('earth');
    expect(materialAt(1, tile, 0, 18.5, 0)).toBe('earth');
    for (let y = 18; y > 17; y -= 0.5) expect(['stone', 'coal']).toContain(materialAt(1, tile, 0, y, 0));
    expect(materialAt(1, tile, 0, BEDROCK - 0.5, 0)).toBe('bedrock');
  });

  it('is the same every time, and does not change when the surface is dug away', () => {
    expect(materialAt(7, tile, 3, 5, 9)).toBe(materialAt(7, tile, 3, 5, 9));
    expect(materialAt(1, { ...tile, h: 18, h0: 20 }, 3, 17.5, 9)).toBe(materialAt(1, tile, 3, 17.5, 9));
  });

  it('remembers what was laid, and gives rock overhead its own turf', () => {
    expect(materialAt(1, { ...tile, put: [[5, 5.5, 'earth']] }, 0, 5, 0)).toBe('earth');
    expect(materialAt(1, { h: 0, slabs: [[4, 8]], biome: 'meadow', frost: 0, heat: 0 }, 0, 7.5, 0)).toBe('turf');
  });

  it('holds more ore the deeper it goes, most of all under mountains', () => {
    const share = (tl, y0, y1) => {
      let ore = 0, all = 0;
      const seen = new Set();
      for (let x = 0; x < 40; x++) for (let z = 0; z < 40; z++) for (let y = y0; y < y1; y += 0.5) {
        const m = materialAt(7, tl, x, y, z);
        seen.add(m);
        all++;
        if (m !== 'stone') ore++;
      }
      return { ore: ore / all, seen };
    };
    const shallow = share(tile, 14, 18), deep = share(tile, -20, 0), mountain = share({ ...tile, biome: 'mountain' }, -20, 0);
    expect(shallow.ore).toBeGreaterThan(0.01);
    expect(deep.ore).toBeGreaterThan(shallow.ore * 2);
    expect(mountain.ore).toBeGreaterThan(deep.ore * 1.4);
    expect([...shallow.seen].sort()).toEqual(['coal', 'copper', 'stone']);
    for (const m of ['coal', 'copper', 'iron', 'crystal']) expect(deep.seen.has(m)).toBe(true);
    expect(share({ ...tile, frost: 0.5 }, -20, 0).seen.has('rime')).toBe(true);
    expect(share({ ...tile, heat: 0.5 }, -20, 0).seen.has('ember')).toBe(true);
    expect(deep.seen.has('rime') || deep.seen.has('ember')).toBe(false);
  });

  it('yields real items, and lets earth and stone be laid', () => {
    for (const m of Object.values(MATERIALS)) if (m.item) expect(ITEMS[m.item], m.name).toBeTruthy();
    expect(PLACEABLE).toEqual({ dirt: 'earth', stone: 'stone' });
  });

  it('breaks faster with the right tool, and no tool is ever useless', () => {
    expect(hitsFor('stone', null)).toBe(6);
    expect(hitsFor('stone', ITEMS.stone_pickaxe)).toBe(3);
    expect(hitsFor('stone', ITEMS.rime_pickaxe)).toBe(2);
    expect(hitsFor('stone', ITEMS.iron_axe)).toBe(6);
    expect(hitsFor('earth', ITEMS.shovel)).toBe(1);
    expect(hitsFor('earth', null)).toBe(2);
    expect(hitsFor('bedrock', ITEMS.rime_pickaxe)).toBe(Infinity);
  });

  it('keeps the record of laid blocks in step with mining and placing', () => {
    expect(addPut(undefined, 5, 5.5, 'earth')).toEqual([[5, 5.5, 'earth']]);
    expect(addPut([[5, 5.5, 'earth']], 2, 2.5, 'stone')).toEqual([[2, 2.5, 'stone'], [5, 5.5, 'earth']]);
    expect(cutPut([[2, 4, 'stone']], 2.5, 3)).toEqual([[2, 2.5, 'stone'], [3, 4, 'stone']]);
    expect(cutPut([[2, 4, 'stone']], 0, 9)).toBeUndefined();
    expect(cutPut(undefined, 0, 9)).toBeUndefined();
    expect(cutPut([[2, 4, 'stone']], 6, 7)).toEqual([[2, 4, 'stone']]);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/blocks.test.js`
Expected: FAIL, cannot resolve `../src/world/blocks.js`.

- [ ] **Step 3: Create `src/world/blocks.js` with exactly this**

The first part (through `hitsFor`) was run before the plan was written. On seed 7 it gives about 2% ore at 2 to 6 deep, 14% at 20 to 40 deep and 25% under mountains.

```js
import { hash2 } from '../core/noise.js';
import { BLOCK, BEDROCK } from './columns.js';

// What the ground is made of. item: what one mined block gives. hits: blows with bare hands.
// tool: the tool that makes short work of it. minDepth: an ore is first met this far down.
// color: the flecks an ore shows in the stone.
export const MATERIALS = {
  turf: { name: 'Turf', item: 'dirt', hits: 2, tool: 'shovel' },
  earth: { name: 'Earth', item: 'dirt', hits: 2, tool: 'shovel' },
  stone: { name: 'Stone', item: 'stone', hits: 6, tool: 'pickaxe' },
  coal: { name: 'Coal', item: 'coal', hits: 6, tool: 'pickaxe', minDepth: 2, color: 0x2b2b33 },
  copper: { name: 'Copper ore', item: 'copper_ore', hits: 7, tool: 'pickaxe', minDepth: 4, color: 0xd9824a },
  iron: { name: 'Iron ore', item: 'iron_ore', hits: 8, tool: 'pickaxe', minDepth: 8, color: 0x8a3f2c },
  crystal: { name: 'Crystal', item: 'crystal', hits: 9, tool: 'pickaxe', minDepth: 14, color: 0x9fe0ff },
  rime: { name: 'Rimeglass', item: 'rimeglass', hits: 9, tool: 'pickaxe', minDepth: 6, color: 0xbfe6f5 },
  ember: { name: 'Emberglass', item: 'emberglass', hits: 9, tool: 'pickaxe', minDepth: 6, color: 0xff7a1a },
  bedrock: { name: 'Bedrock', item: null, hits: Infinity, tool: null },
};
// the items that can be laid as blocks, and what they become
export const PLACEABLE = { dirt: 'earth', stone: 'stone' };
// how the ore found in a block is shared out, rarest first; an ore not yet deep enough is passed over
const ORE_SHARE = [['crystal', 0.08], ['iron', 0.22], ['copper', 0.3], ['coal', 0.4]];

// What the block whose bottom is at height `y` on a tile is made of. The tile is the one the world
// gives (gen.tile): it knows what the player has laid there (put) and where nature left the
// surface (h0, kept once the ground has been changed).
export function materialAt(seed, tile, x, y, z) {
  if (y < BEDROCK) return 'bedrock';
  if (tile.put) for (const [lo, hi, m] of tile.put) if (lo <= y && y < hi) return m;
  // depth below the top of the rock this block is part of: a slab's own top, or the natural surface
  let top = tile.h0 ?? (tile.water ? tile.bed : tile.h);
  if (tile.slabs) for (const s of tile.slabs) if (s[0] <= y && y < s[1]) top = s[1];
  const depth = top - (y + BLOCK);
  if (depth < BLOCK - 1e-9) return 'turf';
  if (depth < 3 * BLOCK - 1e-9) return 'earth';
  const rich = tile.biome === 'mountain' || tile.biome === 'snow' || tile.biome === 'canyon' || tile.biome === 'volcano';
  const chance = Math.min(0.16, 0.025 + depth * 0.004) * (rich ? 1.8 : 1);
  const step = Math.round(y * 2);
  const roll = hash2(x + step * 7919, z - step * 104729, seed + 700);
  if (roll >= chance) return 'stone';
  // the harsh regions keep their own ore, deep down
  if (tile.frost > 0 && depth >= MATERIALS.rime.minDepth && roll < chance * 0.35) return 'rime';
  if (tile.heat > 0 && depth >= MATERIALS.ember.minDepth && roll < chance * 0.35) return 'ember';
  let pick = hash2(x - step * 31, z + step * 17, seed + 701);
  for (const [ore, share] of ORE_SHARE) {
    if (depth < MATERIALS[ore].minDepth) continue;
    if (pick < share) return ore;
    pick -= share;
  }
  return 'stone';
}

// Blows needed to break a block of this material with what is in the hand (an entry of ITEMS, or
// null for bare hands). The right tool shortens the work; anything else is as good as hands.
export function hitsFor(material, held) {
  const m = MATERIALS[material];
  if (!Number.isFinite(m.hits)) return Infinity;
  if (!held || held.tool !== m.tool) return m.hits;
  return Math.max(1, Math.ceil(m.hits / (1 + (held.power ?? 2))));
}

// The record of what the player has laid on a tile: [[lo, hi, material], ...], lowest first.
// With everything between two heights taken out of it (mined, or about to be laid afresh).
export function cutPut(put, y0, y1) {
  if (!put) return undefined;
  const out = [];
  for (const [lo, hi, m] of put) {
    if (hi <= y0 || lo >= y1) out.push([lo, hi, m]);
    else {
      if (lo < y0) out.push([lo, y0, m]);
      if (hi > y1) out.push([y1, hi, m]);
    }
  }
  return out.length ? out : undefined;
}

// With a newly laid stretch added.
export function addPut(put, y0, y1, material) {
  return [...(cutPut(put, y0, y1) ?? []), [y0, y1, material]].sort((a, b) => a[0] - b[0]);
}
```

- [ ] **Step 4: Run the tests**

Run: `npx vitest run tests/blocks.test.js`
Expected: PASS, 19 tests in total.

- [ ] **Step 5: Commit**

```bash
git add src/world/blocks.js tests/blocks.test.js
git commit -m "Blocks: what the ground is made of by depth, and what it takes to break it"
```

---

### Task 3: The world remembers changed ground

**Files:**
- Modify: `src/world/worldgen.js` (constants, constructor, `tile`, `setDug` replaced)
- Modify: `src/game/game.js` (imports, constructor, `serialize`, the castle `lift` code)
- Modify: `src/render/terrain.js` (one line that read `t.dug`)
- Test: `tests/blocks.test.js` (append)

**Interfaces:**
- Consumes: `columnOf`, `mine`, `place`, `BLOCK` (Task 1).
- Produces:
  - `Worldgen.ground`: `Map<"x,z", { h, hollows?, slabs?, put? }>`.
  - `Worldgen.setGround(x, z, ground | null)`: stores or forgets a tile's changed ground and drops its cached tile.
  - Tiles with changed ground carry `h0` (the surface nature gave), and `h`, `hollows`, `slabs`, `put` from the stored ground.
  - Save field `ground`. `Worldgen.dug`, `Worldgen.setDug`, `tile.dug`, `DIG_STEP` and `DIG_LIMIT` no longer exist after Task 5 removes their last users; this task keeps `dig`/`fill` compiling by pointing them at the new store (see Step 3).

- [ ] **Step 1: Write the failing tests**

Append to `tests/blocks.test.js` (imports at the top):

```js
import { Worldgen } from '../src/world/worldgen.js';
import { Game } from '../src/game/game.js';

// First dry, unsettled, plain tile near the start.
function plainTile(gen) {
  for (let r = 3; r < 80; r++) for (let x = -r; x <= r; x++) for (const z of [-r, r]) {
    const t = gen.tile(x, z);
    if (!t.water && !t.settled && !t.slabs && !t.lava && !t.ice && t.h >= 0.5) return [x, z];
  }
  throw new Error('no plain tile');
}

describe('the world remembers changed ground', () => {
  it('gives a changed tile its new shape and keeps the surface nature gave', () => {
    const gen = new Worldgen(3), [x, z] = plainTile(gen), was = gen.tile(x, z).h;
    gen.setGround(x, z, { h: was, hollows: [[was - 3, was - 1]] });
    const t = gen.tile(x, z);
    expect(t.h).toBe(was);
    expect(t.h0).toBe(was);
    expect(t.hollows).toEqual([[was - 3, was - 1]]);
    gen.setGround(x, z, { h: was - 1, put: [[was - 1.5, was - 1, 'stone']] });
    expect(gen.tile(x, z).h).toBe(was - 1);
    expect(gen.tile(x, z).h0).toBe(was);
    expect(gen.tile(x, z).put).toEqual([[was - 1.5, was - 1, 'stone']]);
    gen.setGround(x, z, null);
    expect(gen.tile(x, z).h).toBe(was);
    expect(gen.tile(x, z).h0).toBeUndefined();
    expect(gen.tile(x, z).hollows).toBeUndefined();
  });

  it('saves changed ground and loads it back', () => {
    const g = new Game({ seed: 3 }), [x, z] = plainTile(g.gen), was = g.gen.tile(x, z).h;
    g.gen.setGround(x, z, { h: was, hollows: [[was - 3, was - 1]], put: [[was + 2, was + 2.5, 'earth']], slabs: [[was + 2, was + 2.5]] });
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(saved.dug).toBeUndefined();
    expect(Object.keys(saved.ground)).toEqual([x + ',' + z]);
    const again = new Game(saved), t = again.gen.tile(x, z);
    expect(t.hollows).toEqual([[was - 3, was - 1]]);
    expect(t.slabs).toEqual([[was + 2, was + 2.5]]);
    expect(t.put).toEqual([[was + 2, was + 2.5, 'earth']]);
  });

  it('keeps ground that an older save dug or built up with the shovel', () => {
    const fresh = new Game({ seed: 3 }), [x, z] = plainTile(fresh.gen), was = fresh.gen.tile(x, z).h;
    const [x2, z2] = [x, z].map((v, i) => (i ? v : v + 1));
    const was2 = fresh.gen.tile(x2, z2).h;
    const old = { ...JSON.parse(JSON.stringify(fresh.serialize())), dug: { [x + ',' + z]: -1, [x2 + ',' + z2]: 2 } };
    delete old.ground;
    const g = new Game(old);
    expect(g.gen.tile(x, z).h).toBe(was - 0.5);
    expect(g.gen.tile(x2, z2).h).toBe(was2 + 1);
    expect(g.gen.tile(x2, z2).put).toEqual([[was2, was2 + 1, 'earth']]);
    expect(JSON.parse(JSON.stringify(g.serialize())).dug).toBeUndefined();
  });
});
```

If the neighbour `x + 1` of the plain tile happens to be water or settled on seed 3, pick `x2, z2` with a second `plainTile`-style search instead; do not weaken the assertions.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/blocks.test.js`
Expected: FAIL, `gen.setGround is not a function`.

- [ ] **Step 3: Worldgen**

In `src/world/worldgen.js`:

In the constructor, replace

```js
    this.dug = new Map(); // "x,z" -> steps the player has dug down (negative) or built up
```

with

```js
    // ground the player has changed: "x,z" -> { h, hollows, slabs, put }, the tile's column as it
    // now stands, with what was laid on it. Tiles never touched are not in here.
    this.ground = new Map();
```

In `tile`, replace

```js
    // ground the player has dug out or built up, in half-tile steps
    const steps = this.dug.size ? this.dug.get(x + ',' + z) : 0;
    if (steps) {
      t.h += steps * DIG_STEP;
      t.dug = steps;
    }
```

with

```js
    // ground the player has mined or laid: h0 keeps the surface as nature left it
    const changed = this.ground.size ? this.ground.get(x + ',' + z) : null;
    if (changed) {
      t.h0 = t.h;
      t.h = changed.h;
      t.hollows = changed.hollows;
      t.slabs = changed.slabs;
      t.put = changed.put;
    }
```

Replace the whole `setDug` method and its comment with

```js
  // Remember how the player has left the ground of one tile (null: as nature made it).
  setGround(x, z, ground) {
    if (ground) this.ground.set(x + ',' + z, ground);
    else this.ground.delete(x + ',' + z);
    this.cache.delete((x + 33554432) * 67108864 + (z + 33554432));
  }
```

Leave the `DIG_STEP` and `DIG_LIMIT` exports for now (Task 5 removes them with `dig` and `fill`).

- [ ] **Step 4: Game: save, load, and the old shovel steps**

In `src/game/game.js`, extend the import from `'../world/columns.js'` with `columnOf, mine, place` (Task 4 and 5 add more).

In the constructor, replace

```js
    for (const [key, steps] of Object.entries(save?.dug ?? {})) if (Number.isInteger(steps)) this.gen.dug.set(key, steps);
```

with

```js
    for (const [key, g] of Object.entries(save?.ground ?? {})) {
      if (g && Number.isFinite(g.h)) this.gen.ground.set(key, { h: g.h, hollows: g.hollows ?? undefined, slabs: g.slabs ?? undefined, put: g.put ?? undefined });
    }
    // Worlds saved before blocks could be mined kept only how many half steps a shovel had taken
    // off a tile or dirt had added to it. Carry each over as ground mined or earth laid.
    for (const [key, steps] of Object.entries(save?.dug ?? {})) {
      if (!Number.isInteger(steps) || !steps || this.gen.ground.has(key)) continue;
      const [x, z] = key.split(',').map(Number), t = this.gen.tile(x, z);
      if (t.water) continue;
      const col = columnOf(t), by = Math.abs(steps) * 0.5;
      if (steps < 0) this.gen.setGround(x, z, mine(col, col.h - by, col.h));
      else this.gen.setGround(x, z, { ...place(col, col.h, col.h + by), put: [[col.h, col.h + by, 'earth']] });
    }
```

In `serialize`, replace `dug: Object.fromEntries(this.gen.dug),` with `ground: Object.fromEntries(this.gen.ground),`.

The castle code a few lines below reads the old field. Replace

```js
        entity.y += tile.h - (tile.dug ?? 0) * DIG_STEP - oldH;
```

with

```js
        entity.y += (tile.h0 ?? tile.h) - oldH;
```

`dig` and `fill` still exist until Task 5. Keep them working on the new store so the suite stays green. In `dig`, replace `const t = this.gen.tile(tx, tz), steps = t.dug ?? 0, p = this.player;` with `const t = this.gen.tile(tx, tz), steps = Math.round((t.h - (t.h0 ?? t.h)) / DIG_STEP), p = this.player;` and replace `this.gen.setDug(tx, tz, steps - 1);` with `this.gen.setGround(tx, tz, { ...mine(columnOf(t), t.h - DIG_STEP, t.h), put: t.put });`. In `fill`, make the same change to the `steps` line and replace `this.gen.setDug(tx, tz, steps + 1);` with `this.gen.setGround(tx, tz, { ...place(columnOf(t), t.h, t.h + DIG_STEP), put: [...(t.put ?? []), [t.h, t.h + DIG_STEP, 'earth']] });`.

In `src/render/terrain.js`, replace `t.dug < 0 ? DIRT` with `t.h0 !== undefined && t.h < t.h0 ? DIRT` (Task 7 replaces this with colour by material).

- [ ] **Step 5: Run the tests**

Run: `npx vitest run tests/blocks.test.js`
Expected: PASS, 22 tests in total.

Run: `npm test`
Expected: PASS. Existing tests that dig and fill (in `tests/homestead.test.js`) must pass unchanged; if one reads `gen.dug` or `tile.dug` directly, change that read to `gen.ground` / `tile.h0` and say so in the commit body.

- [ ] **Step 6: Commit**

```bash
git add src/world/worldgen.js src/game/game.js src/render/terrain.js tests/blocks.test.js
git commit -m "Worldgen and saves: changed ground kept per tile; old shovel steps carried over"
```

---

### Task 4: Moving through hollows

**Files:**
- Modify: `src/game/game.js` (`standY`, `canEnter`, `blocked`, `overTile`, `underfoot`, one new method)
- Test: `tests/blocks.test.js` (append)

**Interfaces:**
- Consumes: `surfaceBelow`, `solidAt`, `ceilingAbove` (Task 1).
- Produces: `Game.under(tile, y = player.y) -> boolean`: are those feet below the tile's surface, in a hollow? `overTile(tx, tz)` is now true for a tile the player is over (on rock) or under (in a hollow), so everything that used it for "out of reach" covers both.

- [ ] **Step 1: Write the failing tests**

Append to `tests/blocks.test.js`. The helper mirrors `rockWorld` in `tests/ground.test.js`:

```js
// A game on hand-made ground: flat at height 0 except where `tiles` says otherwise.
function madeWorld(tiles = {}) {
  const g = new Game({ seed: 1 });
  const made = new Map();
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) {
      const changed = g.gen.ground.get(key);
      made.set(key, (t = { h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null, ...tiles[key] }));
      if (changed) Object.assign(t, { h0: t.h, ...changed });
    }
    return t;
  };
  g.gen.setGround = (x, z, ground) => {
    if (ground) g.gen.ground.set(x + ',' + z, ground);
    else g.gen.ground.delete(x + ',' + z);
    made.delete(x + ',' + z);
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0 });
  return g;
}
const put = (g, x, z, y) => Object.assign(g.player, { x: x + 0.5, z: z + 0.5, y, vy: 0 });
const rest = (g, jump = false) => { for (let i = 0; i < 240; i++) g.physics(1 / 60, jump); };

describe('moving through hollows', () => {
  // a hill 6 high on tiles 1..3, with a tunnel 2 high at ground level through tiles 1 and 2
  const HILL = { '1,0': { h: 6, hollows: [[0, 2]] }, '2,0': { h: 6, hollows: [[0, 2]] }, '3,0': { h: 6 } };

  it('walks into a tunnel and stands on its floor', () => {
    const g = madeWorld(HILL);
    expect(g.canEnter(1.5, 0.5)).toBe(true);
    put(g, 1, 0, 0);
    expect(g.standY(1.5, 0.5)).toBe(0);
    rest(g);
    expect(g.player.y).toBe(0);
    expect(g.under(g.gen.tile(1, 0))).toBe(true);
    expect(g.canEnter(2.5, 0.5)).toBe(true);
  });

  it('is stopped by the end of the tunnel and by a tunnel too low', () => {
    const g = madeWorld(HILL);
    put(g, 2, 0, 0);
    expect(g.canEnter(3.5, 0.5)).toBe(false);
    const low = madeWorld({ '1,0': { h: 6, hollows: [[0, 1]] } });
    expect(low.canEnter(1.5, 0.5)).toBe(false);
  });

  it('bumps its head on the tunnel roof', () => {
    const g = madeWorld(HILL);
    put(g, 1, 0, 0);
    let highest = 0;
    for (let i = 0; i < 120; i++) {
      g.physics(1 / 60, true);
      highest = Math.max(highest, g.player.y);
    }
    expect(highest).toBeLessThanOrEqual(0.5 + 1e-6);
  });

  it('walks over the hill as if the tunnel were not there', () => {
    const g = madeWorld(HILL);
    put(g, 3, 0, 6);
    expect(g.canEnter(2.5, 0.5)).toBe(true);
    put(g, 2, 0, 6);
    rest(g);
    expect(g.player.y).toBe(6);
    expect(g.under(g.gen.tile(2, 0))).toBe(false);
  });

  it('falls down a shaft', () => {
    const g = madeWorld({ '1,0': { h: -8 } });
    put(g, 1, 0, 0);
    rest(g);
    expect(g.player.y).toBe(-8);
  });

  it('is not blocked by, and cannot reach, what stands on the ground above a tunnel', () => {
    const g = madeWorld(HILL);
    g.world.set(1, 0, { t: 'wood_wall', placed: true });
    put(g, 2, 0, 0);
    expect(g.blocked(1.5, 0.5)).toBe(false);
    expect(g.overTile(1, 0)).toBe(true);
    expect(g.inReach(1, 0)).toBe(false);
    expect(g.playerLevel).toBe(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/blocks.test.js`
Expected: FAIL, `g.under is not a function`; `standY` in the tunnel reports 6.

- [ ] **Step 3: Write the implementation**

In `src/game/game.js`, add `surfaceBelow` to the import from `'../world/columns.js'`.

Add directly above `aloft`:

```js
  // Are these feet below the tile's surface, in a hollow dug under it? Then what stands on the
  // ground above is another place, just as the ground under an arch is to someone on top of it.
  under(t, y = this.player.y) { return !!t.hollows && y + STEP_LIP + 0.02 < t.h; }
```

In `standY`, replace

```js
    let best = Math.max(t.h, rock);
```

with

```js
    // in a hollow dug under the surface, the hollow's floor is the ground
    let best = Math.max(t.h, rock);
    if (t.hollows && lip < t.h) {
      const floor = surfaceBelow(t, lip);
      if (floor > -Infinity) return floor;
    }
```

In `canEnter`, replace `if (rockAt.slabs && solidAt(` with `if ((rockAt.slabs || rockAt.hollows) && solidAt(`.

In `blocked`, replace

```js
        if (!animal && here.slabs && this.aloft(here)) continue;
```

with

```js
        if (!animal && ((here.slabs && this.aloft(here)) || this.under(here))) continue;
```

Replace the body of `overTile`:

```js
  overTile(tx, tz) {
    const t = this.gen.tile(tx, tz);
    return (!!t.slabs && this.aloft(t)) || this.under(t);
  }
```

and add to its comment the sentence: `The same goes for a tile whose ground the player is under, in a hollow.`

In the `underfoot` getter, replace the returned expression so that feet in a hollow count from the hollow's floor:

```js
  get underfoot() {
    const p = this.player, t = this.gen.tile(Math.floor(p.x), Math.floor(p.z));
    if (this.under(t)) return surfaceBelow(t, p.y + STEP_LIP + 0.02);
    return Math.max(t.h, slabTopBelow(t, p.y + STEP_LIP + 0.02));
  }
```

(Keep the getter's existing comment and add: `In a hollow, it is the hollow's floor.`)

`physics` needs no change: `ceilingAbove` already answers for hollows.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run tests/blocks.test.js`
Expected: PASS, 28 tests in total.

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/game.js tests/blocks.test.js
git commit -m "Movement: walk the hollows dug under the ground, and over them"
```

---

### Task 5: Mining

**Files:**
- Modify: `src/game/game.js` (new methods; `primary`; remove `dig`)
- Modify: `src/game/items.js` (shovel hint)
- Test: `tests/blocks.test.js` (append)

**Interfaces:**
- Consumes: `mine`, `columnOf`, `rockBetween`, `BLOCK`, `BEDROCK` (Task 1); `MATERIALS`, `materialAt`, `hitsFor`, `cutPut` (Task 2); `Worldgen.setGround` (Task 3); `madeWorld`, `put`, `rest` test helpers (Task 4).
- Produces:
  - A **block target**, made by `main.js` in Task 8 and by tests by hand: `{ x, z, y, face, ox, oz, oy }` where `x, z, y` name the aimed block (its tile and the height of its bottom), `face` is `'top' | 'bottom' | 'side'`, and `ox, oz, oy` name the empty block just outside that face.
  - `Game.pieceAt(block) -> [y0, y1]`: the piece one swing works on.
  - `Game.blockInReach(x, z, y0, y1) -> boolean`.
  - `Game.mineProblem(block) -> string | null`.
  - `Game.mineBlock(block) -> boolean` (true when the piece broke on this blow).
  - `Game.minesGround(block) -> boolean`: does a left click on this target mine ground rather than act on the tile's object?
  - `Game.primary(tx, tz, block = null)`.
  - `Game.mining`: `{ key, left } | null`, progress on the current piece.

- [ ] **Step 1: Write the failing tests**

Append to `tests/blocks.test.js` (add `MATERIALS` users as needed; `ITEMS` is already imported):

```js
const holdItem = (g, id, n = 1) => {
  g.inv.slots[0] = id ? { id, n } : null;
  g.selected = 0;
};
const count = (g, id) => g.inv.slots.reduce((sum, s) => sum + (s?.id === id ? s.n : 0), 0);
const top = (x, z, h) => ({ x, z, y: h - 0.5, face: 'top', ox: x, oz: z, oy: h });
const side = (x, z, y, ox) => ({ x, z, y, face: 'side', ox, oz: z, oy: y });
const swing = (g, block, times) => { let broke = false; for (let i = 0; i < times; i++) broke = g.mineBlock(block); return broke; };

describe('mining the ground', () => {
  it('takes a piece one tile tall off the top with a few blows, and gives what it was', () => {
    const g = madeWorld({ '1,0': { h: 2 } });
    holdItem(g, null);
    expect(g.pieceAt(top(1, 0, 2))).toEqual([1, 2]);
    // turf and earth: two blows by hand each kind, the harder of the two decides
    expect(swing(g, top(1, 0, 2), 1)).toBe(false);
    expect(g.gen.tile(1, 0).h).toBe(2);
    expect(swing(g, top(1, 0, 2), 1)).toBe(true);
    expect(g.gen.tile(1, 0).h).toBe(1);
    expect(g.gen.tile(1, 0).h0).toBe(2);
    expect(count(g, 'dirt')).toBe(2);
  });

  it('is quicker with the right tool and no slower with the wrong one', () => {
    const blows = (id) => {
      const g = madeWorld({ '1,0': { h: 3 } });
      holdItem(g, id);
      // with the top tile already gone, the piece from 1 to 2 is a block of earth over one of stone
      g.gen.setGround(1, 0, { h: 2 });
      let n = 0;
      while (!g.mineBlock(top(1, 0, 2)) && n < 50) n++;
      return n + 1;
    };
    expect(blows(null)).toBe(6);
    expect(blows('iron_axe')).toBe(6);
    expect(blows('stone_pickaxe')).toBe(3);
    expect(blows('rime_pickaxe')).toBe(2);
  });

  it('cuts a tunnel into a hillside in two bites a tile', () => {
    const g = madeWorld({ '1,0': { h: 6 }, '2,0': { h: 6 } });
    holdItem(g, 'rime_pickaxe');
    expect(g.pieceAt(side(1, 0, 0, 0))).toEqual([0, 1]);
    swing(g, side(1, 0, 0, 0), 9);
    expect(g.gen.tile(1, 0).hollows).toEqual([[0, 1]]);
    expect(g.gen.tile(1, 0).h).toBe(6);
    // the block at head height: the piece is centred on it, so only the half still solid goes
    expect(g.pieceAt(side(1, 0, 1, 0))).toEqual([0.5, 1.5]);
    swing(g, side(1, 0, 1, 0), 9);
    expect(g.gen.tile(1, 0).hollows).toEqual([[0, 1.5]]);
    expect(g.canEnter(1.5, 0.5)).toBe(true);
    expect(count(g, 'stone') + count(g, 'coal') + count(g, 'copper_ore') + count(g, 'iron_ore') + count(g, 'crystal')).toBe(3);
  });

  it('digs upward from inside and through a roof', () => {
    const g = madeWorld({ '1,0': { h: 6, hollows: [[0, 2]] } });
    put(g, 1, 0, 0);
    holdItem(g, 'rime_pickaxe');
    const up = { x: 1, z: 0, y: 2, face: 'bottom', ox: 1, oz: 0, oy: 1.5 };
    expect(g.pieceAt(up)).toEqual([2, 3]);
    swing(g, up, 9);
    expect(g.gen.tile(1, 0).hollows).toEqual([[0, 3]]);
  });

  it('loses its progress when the aim moves to another piece', () => {
    const g = madeWorld({ '1,0': { h: 2 }, '0,1': { h: 2 } });
    holdItem(g, null);
    g.mineBlock(top(1, 0, 2));
    g.mineBlock(top(0, 1, 2));
    expect(g.mineBlock(top(1, 0, 2))).toBe(false);
    expect(g.gen.tile(1, 0).h).toBe(2);
  });

  it('refuses bedrock, settlements, air, water and what is out of reach', () => {
    const g = madeWorld({ '1,0': { h: -29.5 }, '0,1': { h: 2, settled: true }, '-1,0': { h: -0.3, water: true, salt: false, bed: -0.9 }, '1,1': { h: -1 }, '2,1': { h: -0.3, water: true, salt: true, bed: -4 } });
    expect(g.mineProblem(top(1, 0, -29.5))).toBe('Too far away: step closer');
    put(g, 1, 0, -29.5);
    expect(g.mineProblem({ x: 0, z: 0, y: -31, face: 'side', ox: 1, oz: 0, oy: -31 })).toBe('This rock will not break');
    put(g, 0, 0, 0);
    expect(g.mineProblem(top(0, 1, 2))).toBe('This ground belongs to the settlement');
    expect(g.mineProblem({ x: 0, z: -1, y: 3, face: 'side', ox: 0, oz: 0, oy: 3 })).toBe('Nothing to mine there');
    expect(g.mineProblem(top(-1, 0, -0.9))).toBe('Water would pour in'); // the bed of a pond
    // below the waterline, beside the sea
    put(g, 1, 1, -1);
    expect(g.mineProblem(top(1, 1, -1))).toBe('Water would pour in');
    // far above
    const cliff = madeWorld({ '1,0': { h: 30 } });
    expect(cliff.mineProblem(side(1, 0, 20, 0))).toBe('Too far away: step closer');
    expect(cliff.mineProblem(side(1, 0, 0, 0))).toBe(null);
  });

  it('brings down what stood on a block that is mined away', () => {
    const g = madeWorld({ '1,0': { h: 3 } });
    g.world.set(1, 0, { t: 'wood_wall', placed: true });
    g.world.setFloor(1, 0, 'wood_floor', 1);
    holdItem(g, 'rime_pickaxe');
    // from the side, under the wall: the surface block stays, so the wall stays
    swing(g, side(1, 0, 0, 0), 9);
    expect(g.world.get(1, 0)?.t).toBe('wood_wall');
    // from the side, taking the surface block: wall and the floor above come down as items
    swing(g, side(1, 0, 2.5, 0), 9);
    expect(g.gen.tile(1, 0).h).toBeLessThan(3);
    expect(g.world.get(1, 0)).toBe(null);
    expect(g.world.getFloor(1, 0, 1)).toBe(null);
    expect(count(g, 'wood_wall')).toBe(1);
    expect(count(g, 'wood_floor')).toBe(1);
  });

  it('will not drop a full chest', () => {
    const g = madeWorld({ '1,0': { h: 2 } });
    g.world.set(1, 0, { t: 'chest', placed: true, items: [{ id: 'stone', n: 1 }] });
    expect(g.mineProblem(top(1, 0, 2))).toBe('Empty it first');
  });

  it('gives back what the player laid there', () => {
    const g = madeWorld({ '1,0': { h: 1 } });
    g.gen.setGround(1, 0, { h: 2, put: [[1, 2, 'stone']] });
    holdItem(g, 'rime_pickaxe');
    swing(g, top(1, 0, 2), 9);
    expect(count(g, 'stone')).toBe(2);
    expect(g.gen.tile(1, 0).put).toBeUndefined();
  });

  it('mines ground on a left click unless something on the tile is the target', () => {
    const g = madeWorld({ '1,0': { h: 4 }, '0,1': { h: 0 } });
    expect(g.minesGround(top(0, 1, 0))).toBe(true);
    g.world.set(0, 1, { t: 'boulder' });
    expect(g.minesGround(top(0, 1, 0))).toBe(false); // the boulder is what gets hit
    g.world.set(1, 0, { t: 'boulder' });
    expect(g.minesGround(side(1, 0, 1, 0))).toBe(true); // the cliff under it is ground
    expect(g.minesGround(null)).toBe(false);
    holdItem(g, 'hoe');
    g.world.remove(0, 1);
    expect(g.minesGround(top(0, 1, 0))).toBe(false); // a hoe tills
  });
});
```

Before going on, check three names against the codebase and correct the test if they differ: the id of a plain floor item (`'floor'` here; look at `ITEMS` for one with `floor: true`), the hoe's item id (`'hoe'`), and that `OBJECTS.wood_wall.item` is `'wood_wall'`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/blocks.test.js`
Expected: FAIL, `g.pieceAt is not a function`.

- [ ] **Step 3: Write the implementation**

In `src/game/game.js`:

Extend the columns import with `rockBetween, BLOCK, BEDROCK`, and add:

```js
import { MATERIALS, materialAt, hitsFor, cutPut } from '../world/blocks.js';
```

In the constructor, next to `this.damage = new Map();`, add:

```js
    this.mining = null; // the piece of ground being worked on: { key, left: blows still needed }
```

Add these methods directly above `groundProblem`:

```js
  // ---- mining the ground ----
  // A block target (from the cursor): { x, z, y, face, ox, oz, oy }. x, z, y: the aimed block, by
  // its tile and the height of its bottom. face: 'top' | 'bottom' | 'side', the side of it the
  // cursor is on. ox, oz, oy: the empty block just outside that face.

  // The piece one swing works on: one tile wide and one tall. From above it is the aimed block and
  // the one under it; from below, the aimed block and the one over it. From the side it starts at
  // the aimed block, unless that is at head height: then it is centred, so a tunnel comes out
  // level with the floor the miner stands on.
  pieceAt(block) {
    if (block.face === 'top') return [block.y - BLOCK, block.y + BLOCK];
    if (block.face === 'bottom') return [block.y, block.y + 2 * BLOCK];
    return block.y >= this.player.y + 2 * BLOCK ? [block.y - BLOCK, block.y + BLOCK] : [block.y, block.y + 2 * BLOCK];
  }

  // Can the player's arm get to rock between two heights on this tile? As far sideways as
  // anything else, and no more than a storey above their head or below their feet.
  blockInReach(x, z, y0, y1) {
    const p = this.player;
    return Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z) <= REACH && y1 > p.y - STOREY && y0 < p.y + PLAYER_HEIGHT + STOREY;
  }

  // The solid blocks of a piece, bottom first: [[y, material], ...].
  blocksIn(x, z, y0, y1) {
    const t = this.gen.tile(x, z), col = columnOf(t), out = [];
    for (let y = y0; y < y1; y += BLOCK) if (rockBetween(col, y, y + BLOCK) > 0) out.push([y, materialAt(this.seed, t, x, y, z)]);
    return out;
  }

  // Why the aimed piece cannot be mined, in words for the player; null when it can.
  mineProblem(block) {
    const { x, z } = block, [y0, y1] = this.pieceAt(block), t = this.gen.tile(x, z);
    if (!this.blockInReach(x, z, y0, y1)) return 'Too far away: step closer';
    if (y1 <= BEDROCK) return 'This rock will not break';
    if (t.settled) return 'This ground belongs to the settlement';
    if (t.lava || t.ice) return 'The ground here cannot be worked';
    const blocks = this.blocksIn(x, z, Math.max(y0, BEDROCK), y1);
    if (!blocks.length) return 'Nothing to mine there';
    // the bed of the sea or a pond, or ground below the waterline right beside one
    if (t.water && y0 < t.h) return 'Water would pour in';
    if (y0 < WATER_Y && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => this.gen.tile(x + dx, z + dz).water)) return 'Water would pour in';
    // taking the block things stand on: a chest or cabinet with things in it is not tipped out
    if (!t.water && y1 >= t.h && y0 < t.h) {
      const holds = (o) => !!o?.items?.some(Boolean);
      if (holds(this.world.get(x, z))) return 'Empty it first';
      for (let l = 1; l <= TOP_LEVEL; l++) if (holds(this.world.getAt(x, z, l))) return 'Empty it first';
    }
    return null;
  }

  // One blow at the aimed piece. Returns true when it breaks. Whatever is in the hand will do;
  // the right tool takes fewer blows.
  mineBlock(block) {
    const problem = this.mineProblem(block);
    if (problem) return this.toast(problem), false;
    const { x, z } = block, [y0, y1] = this.pieceAt(block), lo = Math.max(y0, BEDROCK);
    const def = this.held ? ITEMS[this.held.id] : null, blocks = this.blocksIn(x, z, lo, y1);
    const key = x + ',' + z + ',' + lo;
    if (this.mining?.key !== key) this.mining = { key, left: Math.max(...blocks.map(([, m]) => hitsFor(m, def))) };
    this.mining.left--;
    const done = this.mining.left <= 0, hardest = blocks[blocks.length - 1][1];
    this.emit('swing', { x, z });
    this.emit('hit', { x, z, object: MATERIALS[hardest].tool === 'shovel' ? 'dirt' : 'boulder', destroyed: done });
    if (def?.tool && blocks.some(([, m]) => MATERIALS[m].tool === def.tool)) this.wearTool();
    if (!done) return false;
    this.mining = null;
    const t = this.gen.tile(x, z), col = columnOf(t), next = mine(col, lo, y1);
    for (const [, m] of blocks) this.give(MATERIALS[m].item, 1);
    this.gen.setGround(x, z, { ...next, put: cutPut(t.put, lo, y1) });
    if (next.h !== col.h) this.unseat(x, z);
    this.world.changed(x, z, true);
    this.record('dig');
    return true;
  }

  // The ground a tile's things stood on has gone: they come down as what they were made from.
  unseat(x, z) {
    const w = this.world, bed = this.player.bed;
    if (bed && bed.x === x && bed.z === z) this.player.bed = null;
    for (let l = TOP_LEVEL; l >= 0; l--) {
      const roof = w.getRoof(x, z, l), obj = w.getAt(x, z, l), floor = w.getFloor(x, z, l);
      if (roof) {
        w.setRoof(x, z, null, l);
        this.give(roofItem(roof), 1);
      }
      if (obj) {
        const od = OBJECTS[obj.t];
        w.removeAt(x, z, l, this.day, obj.regrow ?? od.regrow);
        if (obj.t === 'lostbag') this.player.lost = null;
        if (od.item) this.give(od.item, 1);
        else if (od.drops) this.giveDrops(od.drops);
      }
      if (floor) {
        w.setFloor(x, z, null, l);
        this.give(floor, 1);
      }
    }
  }

  // Does a left click on this target work the ground, rather than what stands on the tile? Yes
  // for any block that is not the one the tile's things stand on; for that one, only when the
  // tile is bare and no hoe is in hand.
  minesGround(block) {
    if (!block || this.buildLevel > 0) return false;
    const t = this.gen.tile(block.x, block.z);
    if (t.water || block.y + BLOCK < t.h - 1e-6 || block.y >= t.h - 1e-6) return true;
    if (ITEMS[this.held?.id]?.tool === 'hoe') return false;
    return !this.world.get(block.x, block.z) && !this.world.getFloor(block.x, block.z) && !this.world.getRoof(block.x, block.z);
  }
```

Change `primary` to take the block target and mine when it applies. Replace its first line

```js
  primary(tx, tz) {
```

with

```js
  primary(tx, tz, block = null) {
    if (this.minesGround(block)) return void this.mineBlock(block);
```

and delete, inside `primary`, the line

```js
      if (def?.tool === 'shovel') return void this.dig(tx, tz);
```

Delete the whole `dig` method and its comment. `fill` and `groundProblem` stay until Task 6.

In `src/game/items.js`, change the shovel's hint to `'LMB: dig earth and turf in a single blow'`.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run tests/blocks.test.js`
Expected: PASS, 38 tests in total.

Run: `npm test`
Expected: existing tests that call `game.dig(...)` now fail to find it. Rewrite each to mine the same ground through `mineBlock` with a top-face target (`{ x, z, y: h - 0.5, face: 'top', ox: x, oz: z, oy: h }`), keeping what the test was checking (a tile's ground goes down, dirt is gained, the change is saved). A shovel takes turf and earth in one blow; one piece is two half steps, so heights and dirt counts in those tests double. List every test you changed in the commit body. All tests pass before committing.

- [ ] **Step 5: Commit**

```bash
git add src/game/game.js src/game/items.js tests/blocks.test.js tests/homestead.test.js tests/game.test.js
git commit -m "Mining: any block of ground, with any tool, from above, below or the side"
```

(Stage only the test files you actually changed.)

---

### Task 6: Placing earth and stone

**Files:**
- Modify: `src/game/game.js` (new methods; `secondary`; remove `fill`, `groundProblem`, the `DIG_STEP`/`DIG_LIMIT` import)
- Modify: `src/world/worldgen.js` (remove `DIG_STEP`, `DIG_LIMIT`)
- Modify: `src/game/items.js` (dirt and stone)
- Test: `tests/blocks.test.js` (append)

**Interfaces:**
- Consumes: `place`, `rockBetween`, `columnOf`, `BLOCK` (Task 1); `PLACEABLE`, `addPut` (Task 2); block targets (Task 5).
- Produces: `Game.placeBlockProblem(block) -> string | null`, `Game.placeBlock(block) -> boolean`, `Game.secondary(tx, tz, hasTarget, facing = 0, block = null)`.

- [ ] **Step 1: Write the failing tests**

Append to `tests/blocks.test.js`:

```js
describe('placing blocks', () => {
  it('lays earth on the ground and stone against a wall', () => {
    const g = madeWorld({ '2,0': { h: 4 } });
    holdItem(g, 'dirt', 3);
    expect(g.placeBlock(top(1, 0, 0))).toBe(true);
    expect(g.gen.tile(1, 0).h).toBe(0.5);
    expect(g.gen.tile(1, 0).put).toEqual([[0, 0.5, 'earth']]);
    expect(count(g, 'dirt')).toBe(2);
    holdItem(g, 'stone', 1);
    // against the side of the hill at 2,0, in the air over tile 1,0, two tiles up
    expect(g.placeBlock({ x: 2, z: 0, y: 2, face: 'side', ox: 1, oz: 0, oy: 2 })).toBe(true);
    expect(g.gen.tile(1, 0).slabs).toEqual([[2, 2.5]]);
    expect(g.gen.tile(1, 0).put).toEqual([[0, 0.5, 'earth'], [2, 2.5, 'stone']]);
    expect(count(g, 'stone')).toBe(0);
  });

  it('fills a tunnel back in', () => {
    const g = madeWorld({ '1,0': { h: 6, hollows: [[0, 1]] } });
    holdItem(g, 'stone', 2);
    g.placeBlock({ x: 1, z: 0, y: -0.5, face: 'top', ox: 1, oz: 0, oy: 0 });
    g.placeBlock({ x: 1, z: 0, y: 0, face: 'top', ox: 1, oz: 0, oy: 0.5 });
    expect(g.gen.tile(1, 0).hollows).toBeUndefined();
    expect(g.gen.tile(1, 0).h).toBe(6);
  });

  it('refuses where something is in the way', () => {
    const g = madeWorld({ '0,1': { h: 2, settled: true }, '-1,0': { h: -0.3, water: true, salt: true, bed: -4 }, '2,0': { h: 4 } });
    expect(g.placeBlockProblem(top(1, 0, 0))).toBe(null); // nothing in hand that can be laid: main.js does not call it
    holdItem(g, 'dirt', 9);
    expect(g.placeBlockProblem(top(0, 0, 0))).toBe('You are standing there');
    expect(g.placeBlockProblem(top(0, 1, 2))).toBe('This ground belongs to the settlement');
    expect(g.placeBlockProblem(top(-1, 0, 0))).toBe('It cannot stand on water');
    expect(g.placeBlockProblem({ x: 2, z: 0, y: 2, face: 'top', ox: 2, oz: 0, oy: 2 })).toBe('Something is already there');
    g.world.set(1, 0, { t: 'boulder' });
    expect(g.placeBlockProblem(top(1, 0, 0))).toBe('Clear the tile first');
    expect(g.placeBlockProblem(top(9, 0, 0))).toBe('Too far away: step closer');
    expect(g.placeBlock(top(1, 0, 0))).toBe(false);
    expect(count(g, 'dirt')).toBe(9);
  });

  it('lays a block overhead without disturbing what stands on the ground below', () => {
    const g = madeWorld({ '2,0': { h: 4 } });
    g.world.set(1, 0, { t: 'boulder' });
    holdItem(g, 'stone', 1);
    expect(g.placeBlock({ x: 2, z: 0, y: 2.5, face: 'side', ox: 1, oz: 0, oy: 2.5 })).toBe(true);
    expect(g.world.get(1, 0)?.t).toBe('boulder');
    expect(g.gen.tile(1, 0).h).toBe(0);
  });

  it('lays blocks under rock: on the ground, and against the underside', () => {
    const g = madeWorld({ '1,0': { slabs: [[2, 4]] } });
    holdItem(g, 'dirt', 2);
    g.placeBlock(top(1, 0, 0));
    expect(g.gen.tile(1, 0).h).toBe(0.5);
    expect(g.gen.tile(1, 0).slabs).toEqual([[2, 4]]);
    g.placeBlock({ x: 1, z: 0, y: 2, face: 'bottom', ox: 1, oz: 0, oy: 1.5 });
    expect(g.gen.tile(1, 0).h).toBe(0.5);
    expect(g.gen.tile(1, 0).slabs).toEqual([[1.5, 4]]);
  });

  it('builds steps up a cliff that can then be climbed', () => {
    const g = madeWorld({ '3,0': { h: 1.5 } });
    holdItem(g, 'dirt', 9);
    g.placeBlock(top(1, 0, 0));
    g.placeBlock(top(2, 0, 0));
    put(g, 1, 0, 0.5);
    g.placeBlock(top(2, 0, 0.5));
    expect(g.gen.tile(2, 0).h).toBe(1);
    expect(g.standY(2.5, 0.5, 1)).toBe(1);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/blocks.test.js`
Expected: FAIL, `g.placeBlock is not a function`.

- [ ] **Step 3: Write the implementation**

In `src/game/game.js`, extend the blocks import with `PLACEABLE, addPut`.

Replace the whole of `groundProblem` and `fill` (and their comments) with:

```js
  // ---- laying blocks ----
  // Why the held earth or stone cannot be laid against the aimed face; null when it can (and
  // when nothing that can be laid is in the hand).
  placeBlockProblem(block) {
    if (!PLACEABLE[this.held?.id]) return null;
    const { ox: x, oz: z, oy: y } = block, t = this.gen.tile(x, z), p = this.player;
    if (!this.blockInReach(x, z, y, y + BLOCK)) return 'Too far away: step closer';
    if (t.settled) return 'This ground belongs to the settlement';
    if (t.water || t.lava || t.ice) return 'It cannot stand on water';
    if (y < BEDROCK || rockBetween(columnOf(t), y, y + BLOCK) > 0) return 'Something is already there';
    if (Math.floor(p.x) === x && Math.floor(p.z) === z && y < p.y + PLAYER_HEIGHT && y + BLOCK > p.y) return 'You are standing there';
    // on the surface itself, where the tile's things stand
    if (y === t.h) {
      if (this.world.get(x, z) || this.world.getFloor(x, z) || this.world.getRoof(x, z)) return 'Clear the tile first';
      for (let l = 1; l <= TOP_LEVEL; l++) if (this.world.cell(x, z, l)) return 'Clear the tile first';
    }
    return null;
  }

  // Lay one block of the held earth or stone against the aimed face.
  placeBlock(block) {
    const material = PLACEABLE[this.held?.id];
    if (!material) return false;
    const problem = this.placeBlockProblem(block);
    if (problem) return this.toast(problem), false;
    const { ox: x, oz: z, oy: y } = block, t = this.gen.tile(x, z);
    this.inv.removeAt(this.selected, 1);
    this.gen.setGround(x, z, { ...place(columnOf(t), y, y + BLOCK), put: addPut(t.put, y, y + BLOCK, material) });
    this.world.changed(x, z, true);
    this.emit('hit', { x, z, object: material === 'earth' ? 'dirt' : 'boulder', destroyed: false });
    this.emit('inv');
    return true;
  }
```

`'It cannot stand on water'` is the message building pieces already use.

Change `secondary` to take the block target. Replace

```js
  secondary(tx, tz, hasTarget, facing = 0) {
```

with

```js
  secondary(tx, tz, hasTarget, facing = 0, block = null) {
```

and replace, inside it,

```js
    if (def?.fill) return void this.fill(tx, tz);
```

with

```js
    if (PLACEABLE[held?.id]) return void (block && this.placeBlock(block));
```

Move that line up so it comes directly before `if (!hasTarget) return;`: a block overhead or in a cliff face is not the tile `hasTarget` speaks for, and `placeBlockProblem` does its own reach check.

Remove `DIG_STEP, DIG_LIMIT` from the import of `'../world/worldgen.js'` in `game.js`, and delete their two `export const` lines in `src/world/worldgen.js`. Search `src` and `tests` for `DIG_STEP`, `DIG_LIMIT`, `groundProblem`, `.fill(` and `setDug`: nothing may remain (the tests in `tests/ground.test.js` that used `groundProblem` and `fill` are rewritten in Step 4).

In `src/game/items.js`, replace the dirt line with

```js
  dirt: { name: 'Dirt', hint: 'RMB: lay a block of earth' },
```

and the stone line with

```js
  stone: { name: 'Stone', hint: 'RMB: lay a block of stone' },
```

Search `src` for `.fill` used as an item flag (`def.fill`, `ITEMS[...].fill`, `?.fill`) and replace each with a `PLACEABLE[...]` check on the item id; `main.js` has at least one (the `overNote` hint).

- [ ] **Step 4: Run the tests**

Run: `npx vitest run tests/blocks.test.js`
Expected: PASS, 43 tests in total.

Run: `npm test`
Expected: tests that called `fill` or `groundProblem` fail. Rewrite them:
- "will not pile the ground up into the rock" (`tests/ground.test.js`): laying a block under a slab is now allowed. Replace the test with one that lays dirt under a slab `[[2, 4]]` on a tile at height 0: a block laid on the ground (`oy: 0`) raises `h` to `0.5` and leaves the slab; a block laid at `oy: 1.5`, against the underside, leaves `h` at `0.5` and makes the slab `[[1.5, 4]]`.
- "refuses to build, dig or reach down through the rock it stands on": drop the `groundProblem` assertion; keep the rest.
- Any `fill` test in `tests/homestead.test.js`: use `placeBlock` with a top-face target; one block is one half step, as before.
List every changed test in the commit body. All tests pass before committing.

- [ ] **Step 5: Commit**

```bash
git add src/game/game.js src/world/worldgen.js src/game/items.js src/main.js tests/blocks.test.js tests/ground.test.js tests/homestead.test.js
git commit -m "Placing: earth and stone laid as blocks against any face; the shovel's old limits go"
```

(Stage only the files you actually changed.)

---

### Task 7: Drawing hollows and materials

**Files:**
- Modify: `src/render/terrain.js`
- Test: `tests/blocks.test.js` (append)

**Interfaces:**
- Consumes: `solids`, `floorOf`, `BLOCK` (Task 1); `MATERIALS`, `materialAt` (Task 2); tiles with `hollows`, `put`, `h0` (Task 3).
- Produces: `buildTerrain(gen, cx, cz)` unchanged in shape. It reads `gen.seed` (0 when absent).

- [ ] **Step 1: Write the failing tests**

Append to `tests/blocks.test.js`:

```js
import { buildTerrain, CHUNK } from '../src/render/terrain.js';

const flat = (tiles = {}) => ({
  seed: 1,
  tile: (x, z) => ({ h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, ...tiles[x + ',' + z] }),
});
const quads = (mesh) => mesh.idx.length / 6;

describe('drawing changed ground', () => {
  it('draws untouched ground exactly as before', () => {
    expect(quads(buildTerrain(flat(), 0, 0).land)).toBe(CHUNK * CHUNK);
    // a plain 3-high block: one wall per side, as it always was
    expect(quads(buildTerrain(flat({ '5,5': { h: 3 } }), 0, 0).land)).toBe(CHUNK * CHUNK + 4);
  });

  it('draws a hollow with a floor, a roof, and its mouth open on every side', () => {
    // a 5-high pillar with a hollow from 1 to 2 through it: walls below (0..1) and above (2..5) the hollow
    const { land } = buildTerrain(flat({ '5,5': { h: 5, hollows: [[1, 2]] } }), 0, 0);
    // per side: 2 blocks below the hollow + 6 above, drawn block by block; plus the hollow's floor and roof
    expect(quads(land)).toBe(CHUNK * CHUNK + 4 * 8 + 2);
    const ys = [];
    for (let i = 0; i < land.pos.length; i += 3) if (land.pos[i] === 6 && land.norm[i] === 1) ys.push(land.pos[i + 1]);
    expect(ys.some((y) => y > 1 && y < 2)).toBe(false); // nothing drawn across the mouth
  });

  it('draws the wall of a tunnel on the solid tile beside it', () => {
    const { land } = buildTerrain(flat({ '5,5': { h: 5, hollows: [[0, 2]] }, '6,5': { h: 5 } }), 0, 0);
    const ys = [];
    for (let i = 0; i < land.pos.length; i += 3) if (land.pos[i] === 6 && land.norm[i] === -1) ys.push(land.pos[i + 1]);
    expect(Math.min(...ys)).toBe(0);
    expect(Math.max(...ys)).toBe(2);
  });

  it('colours dug-out ground by what it is made of', () => {
    const grass = buildTerrain(flat({ '5,5': { h: 6 } }), 0, 0).land, dug = buildTerrain(flat({ '5,5': { h: 3, h0: 6 } }), 0, 0).land;
    const at = (5 * CHUNK + 5) * 4 * 3; // the first square of tile (5,5) is its top
    const g = [grass.col[at], grass.col[at + 1], grass.col[at + 2]], d = [dug.col[at], dug.col[at + 1], dug.col[at + 2]];
    expect(g[1]).toBeGreaterThan(g[0]); // grass is green
    expect(d[1] - d[0]).toBeLessThan(g[1] - g[0]); // three tiles down is stone or ore, never grass
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/blocks.test.js`
Expected: FAIL: the hollow tile draws 4 walls instead of 32 + 2, and the dug top is the old dirt colour.

- [ ] **Step 3: Write the implementation**

In `src/render/terrain.js`:

Add to the imports:

```js
import { floorOf, solids, BLOCK } from '../world/columns.js';
import { MATERIALS, materialAt } from '../world/blocks.js';
```

(replacing the existing import of `floorOf, solids`).

Add below the other colour constants:

```js
const EARTH = rgb(0x8f633f), ROCKFACE = rgb(0x8d8f93); // the colours of bare earth and bare stone
// The colour of a block of the ground, by what it is made of. Turf is the caller's business: it
// takes the colour of the tile's own ground.
function blockColour(material) {
  if (material === 'earth' || material === 'turf') return EARTH;
  const ore = MATERIALS[material].color;
  if (ore === undefined) return ROCKFACE;
  // ore: the stone it sits in, flecked half and half with its own colour
  const c = rgb(ore);
  return [0, 1, 2].map((i) => (ROCKFACE[i] + c[i]) / 2);
}
// Has the player changed this tile's ground, so that its faces are drawn block by block?
const changed = (t) => t.h0 !== undefined || !!t.hollows || !!t.put;
```

In `buildTerrain`, at its top, add `const seed = gen.seed ?? 0;`.

Ground colour. Replace the line that begins `const pair = t.h0 !== undefined && t.h < t.h0 ? DIRT :` (Task 3 left it so) with the pair chosen as before but without that first case:

```js
        const pair = t.ice ? ICE : t.shore ? SHORE_GROUND : t.slabs ? GROUND[t.biome] : sky;
```

and directly after the line that computes `c` from `pair`, add:

```js
        // ground that has been dug down or built up shows what its top block is made of
        if (changed(t)) {
          const m = materialAt(seed, t, x, t.h - BLOCK, z);
          if (m !== 'turf') c = blockColour(m).map((v) => v * shade);
        }
```

Delete the `DIRT` constant if nothing else uses it.

Hollows. Directly after the block that draws slab tops and undersides (`if (t.slabs) { ... }`), add:

```js
      // hollows dug under the surface: a dim floor in the colour of what it is cut into, and a dark roof
      if (t.hollows) {
        for (const [lo, hi] of t.hollows) {
          const floor = blockColour(materialAt(seed, t, x, lo - BLOCK, z)).map((v) => v * shade * 0.6);
          land.quad([[x, lo, z], [x, lo, z + 1], [x + 1, lo, z + 1], [x + 1, lo, z]], [0, 1, 0], floor);
          land.quad([[x, hi, z], [x + 1, hi, z], [x + 1, hi, z + 1], [x, hi, z + 1]], [0, -1, 0], UNDERSIDE);
        }
      }
```

Walls. The wall loop currently treats a tile as special only when it has slabs. Change its three conditions to include hollows, and draw the faces of changed ground block by block:

- Replace `const mine = t.slabs ? solids(t) : null;` with `const mine = t.slabs || t.hollows ? solids(t) : null;`.
- Replace `if (!mine && !nt.slabs && nh >= h) return; // the usual case: nothing to draw` with `if (!mine && !nt.slabs && !nt.hollows && nh >= h) return; // the usual case: nothing to draw`.
- Inside `for (const [y0, y1] of gaps(a, b, theirs)) {`, add as the first statements:

```js
            // changed ground, or the wall of a hollow in the tile beside it: each block in its own colour
            if (changed(t) || nt.hollows) {
              const inside = nt.hollows || t.hollows ? 0.6 : 1; // the walls of a hollow are dim
              for (let y = y0; y < y1; y += BLOCK) {
                const m = materialAt(seed, t, x, y, z), top = Math.min(y1, y + BLOCK);
                const colour = m === 'turf' ? bank : blockColour(m).map((v) => v * shade * 0.8);
                const dim = nt.hollows && nt.hollows.some((hh) => hh[0] <= y && y < hh[1]) ? inside : 1;
                wall(land, dir, x, z, y, top, colour, dim, dim, 0);
              }
              continue;
            }
```

A wall that reaches down without end cannot happen here: `gaps` only returns ranges the neighbour does not cover, and every neighbour's ground reaches down for ever.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run tests/blocks.test.js`
Expected: PASS, 47 tests in total.

Run: `npm test` and `npm run build`
Expected: PASS; the build completes. The phase 1 mesher tests in `tests/ground.test.js` (face counts for slabs, castle cliff colour, darkened ground) pass unchanged.

- [ ] **Step 5: Commit**

```bash
git add src/render/terrain.js tests/blocks.test.js
git commit -m "Terrain mesher: hollows drawn with floor, roof and walls; changed ground coloured by material"
```

---

### Task 8: Aiming at a block, and the walk through

**Files:**
- Modify: `src/main.js` (`pickTarget`, the click handlers, the aim highlight, the action hints)
- Modify: `README.md`

**Interfaces:**
- Consumes: block targets and `Game.pieceAt`, `mineProblem`, `minesGround`, `placeBlockProblem`, `primary(tx, tz, block)`, `secondary(tx, tz, hasTarget, facing, block)` (Tasks 5 and 6); `PLACEABLE` (Task 2); `BLOCK` (Task 1).

This task is input and drawing in `main.js`, which cannot be loaded in Vitest; it is verified in the running game. Read the functions named below in full before editing them.

- [ ] **Step 1: The block under the cursor**

In `src/main.js`, add to the imports:

```js
import { BLOCK } from './world/columns.js';
import { PLACEABLE } from './world/blocks.js';
```

In `pickTarget`, the last lines compute `best` and return the target. Replace the final `return { x: best[0], ... };` with:

```js
  // On the ground itself, which block the cursor is on: the one just inside the face it touches,
  // and the empty one just outside it (where a block would be laid).
  let block = null;
  if (hit.object.material === chunks.terrainMat) {
    const n = hit.face.normal, e = 0.01;
    block = {
      x: Math.floor(pt.x - n.x * e), z: Math.floor(pt.z - n.z * e), y: Math.floor((pt.y - n.y * e) / BLOCK) * BLOCK,
      face: n.y > 0.5 ? 'top' : n.y < -0.5 ? 'bottom' : 'side',
      ox: Math.floor(pt.x + n.x * e), oz: Math.floor(pt.z + n.z * e), oy: Math.floor((pt.y + n.y * e) / BLOCK) * BLOCK,
    };
  }
  return { x: best[0], z: best[1], reach: game.inReach(best[0], best[1]), px: pt.x, pz: pt.z, block };
```

The water surface is a different mesh (`chunks.waterMat`), so aiming at water gives no block; that is intended.

- [ ] **Step 2: Clicks**

Find the left-click call `game.primary(target.x, target.z);` and the condition that guards it (it requires `target.reach`). Mining has its own reach rule, so let a block through:

```js
    const mines = target && game.minesGround(target.block);
```

and call `game.primary(target.x, target.z, target.block)` when `target.reach || mines`. Keep every other condition of the existing guard as it is.

Find the right-click call `game.secondary(target?.x ?? 0, target?.z ?? 0, !!target?.reach, playerModel.facing);` and pass the block as a fifth argument: `, target?.block ?? null`.

The touch Tool and Place buttons call the same two functions (`touch-actions.js` hands back actions that `main.js` runs); find every other call of `game.primary(` and `game.secondary(` in `src` and pass the block the same way. `autoTarget()` (touch, no cursor) returns targets without a block: leave it, so touch mining needs a tap on the ground first, like placing does today.

- [ ] **Step 3: Show the piece that will go**

Near where `marker` (the tile outline) is created, add an outline box:

```js
// The piece of ground a swing would take, or the block that would be laid: an outline box.
const blockMarker = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
blockMarker.visible = false;
scene.add(blockMarker);
```

In the frame loop, where `marker.position.set(...)` places the tile outline, add after that block:

```js
  // the block outline: where a laid block would go, or the piece a swing would take
  const aimed = target?.block, laying = aimed && PLACEABLE[game.held?.id];
  const digging = aimed && !laying && game.minesGround(aimed);
  blockMarker.visible = !!(laying || digging) && !panels.open;
  if (blockMarker.visible) {
    const [y0, y1] = laying ? [aimed.oy, aimed.oy + BLOCK] : game.pieceAt(aimed);
    const ok = laying ? !game.placeBlockProblem(aimed) : !game.mineProblem(aimed);
    blockMarker.position.set((laying ? aimed.ox : aimed.x) + 0.5, (y0 + y1) / 2, (laying ? aimed.oz : aimed.z) + 0.5);
    blockMarker.scale.set(1.02, y1 - y0 + 0.02, 1.02);
    blockMarker.material.color.setHex(ok ? 0xffffff : 0xff6a5a);
    marker.visible = false; // the box says it all
  }
```

If `marker.visible` is set later in the same frame, move the `marker.visible = false` so that it wins.

- [ ] **Step 4: Hints**

`toolVerb()` returns the word shown for the left click. Add at its top, after the creature check:

```js
  if (target?.block && game.minesGround(target.block) && !game.mineProblem(target.block)) return 'Mine';
```

Find the function that gives the word for the right click (it sits beside `toolVerb`; it returns words such as `Place`) and make it return `'Lay'` when `PLACEABLE[game.held?.id]` and `target?.block` and `!game.placeBlockProblem(target.block)`.

The placement hint that already shows `placeProblem`'s words when a piece cannot go somewhere (`placeNote`): when `PLACEABLE[game.held?.id]` and there is a block target, show `game.placeBlockProblem(target.block)` through the same note, with the same rate limit. Do the same for `game.mineProblem(target.block)` when a left click is refused, except for `'Nothing to mine there'` and `'Too far away: step closer'`, which are not worth a note every time the cursor crosses open air.

- [ ] **Step 5: README**

In `README.md`, replace the sentence in the Features list about the shovel digging (search for `Digging` or `dig`) or, if there is none, add after the `**Rugged country:**` bullet:

```markdown
- **Mine anything:** every block of ground can be broken, from above, below or the side, with whatever is in your hand; a shovel makes short work of earth and a pickaxe of stone. Under the turf is earth, then stone, with coal, copper, iron and crystal the deeper you go, down to bedrock. Lay earth and stone back as blocks to fill a hole, raise a step or wall off a tunnel. Your tunnels stay yours: nothing follows you into them.
```

In the Controls table, change the left-click row to include `mine` and the right-click row to include `lay earth and stone`.

- [ ] **Step 6: Run everything**

Run: `npm test` and `npm run build`
Expected: PASS; the build completes.

- [ ] **Step 7: Walk through it in the running game**

Start the dev server and open the game with `?play`. Check each of these, with a screenshot of each:

1. Bare hands on flat grass: the white box shows a piece one tile tall; two blows and it breaks; dirt is gained; the hole's walls are brown, then grey.
2. A shovel breaks turf and earth in one blow. A pickaxe on stone takes fewer blows than hands.
3. Dig a shaft straight down ten tiles: the character drops with each piece; ore flecks appear in the walls; the minimap and the game keep running smoothly.
4. At the foot of a cliff or hill, tunnel in at ground level: two bites a tile (low, then head height), walk in, keep going, come out the other side or stop inside. The see-through circle shows the character in the tunnel.
5. Tunnel under a tree and under a wall you have placed: both stay standing. Mine the block they stand on from the side: they fall as items.
6. With dirt in hand, the box shows where the block will go; lay steps up a two-tile bank and walk up them. With stone, wall off the tunnel mouth from inside.
7. Aim at the bed of a pond and at ground below the waterline beside the sea: the box turns red and the note reads `Water would pour in`.
8. In a village: the note reads `This ground belongs to the settlement`.
9. Press Esc, save, reload the page: every hole, tunnel and laid block is still there.
10. Load a world saved before this build in which a shovel had been used (if one is at hand): the dug ground is as it was.
11. At 812×375 (phone size): tap the ground, then the Tool button: it mines.
12. The browser console shows no errors.

If something is wrong, fix it in the task that owns it and rerun that task's tests.

- [ ] **Step 8: Commit**

```bash
git add src/main.js README.md
git commit -m "Aim at a block: an outline of the piece to mine or the block to lay, and the words for both"
```

---

## Spec coverage

| Spec section | Task |
| --- | --- |
| Blocks: size, bedrock, material by depth, ore | 1 (sizes), 2 |
| Mining: aim, piece, hits, yield, reach, refusals | 5 (rules), 8 (aim) |
| Placing | 6 (rules), 8 (aim) |
| What happens around a changed block | 4 (falling), 5 (`unseat`) |
| How the ground remembers it: `h` as surface, hollows, `columns.js` | 1, 3, 4 |
| Saving, old `dug` saves, generator untouched | 3 |
| Drawing | 7, 8 (outline) |
| Controls and messages | 5, 6, 8 |
| Testing | every task; the walk is Task 8 step 7 |

One difference from the spec's wording, on purpose: the spec says that from below a swing takes "the aimed block and the one below it". From below, the block behind the face is above the miner, so the piece is the aimed block and the one above it (`pieceAt`, Task 5). The spec is corrected alongside this plan.
