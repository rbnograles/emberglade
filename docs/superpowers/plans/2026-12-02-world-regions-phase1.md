# World Regions (Phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every new world is one finite continent, cut into 36 named regions with one level band each. The player always starts in the Lv 1–10 region. The World and Rules new-game steps are gone, and old saves move their hero into a new world.

**Architecture:**
- A new pure module, `src/world/region-map.js`, builds a 320×320 cell grid. Each cell is 32 tiles, and each holds a region id. It is built once per seed from `Worldgen.continent()` and cached per seed.
- `Worldgen` reads that grid for:
  - every tile's base biome
  - the frost and heat depth, which replace the old radial climates
  - `regionAt(x, z)`
- Creature levels, the start area, Hesper's camp, the City of Beginning and the Twelve all read regions instead of biomes.
- The save migration reuses the existing `GEN_VERSION` mechanism in `src/game/game.js`.

**Tech Stack:** Plain ES modules, Vitest 5, Vite dev server. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-02-single-world-map-design.md`. This plan covers §1, §2, §3, §4, §5, §6 and §10. Roads (§7), the map HUD (§8) and smoothness (§9) are later phases. Until phase 3 lands, the big map still colours its "tiers" by biome. That's expected.

## Global Constraints

- World bounds: tiles `x, z ∈ [-5120, 5120)`. `WORLD_HALF = 5120`.
- Region cell: 32 tiles. The grid is 320 × 320.
- Region count: exactly **33 land + 3 open-sea = 36**. That is 12 tiers × 3 sub-bands, in `REGION_ORDER`, with `ocean` as the sea tier.
- Meadow sub-bands are exactly **1–10, 10–20, 20–35**. Other tiers split their existing `REGIONS` band into thirds.
- The start region is always meadow 1–10. The meadow 10–20 region always touches it.
- The full level ladder stays **1–940**. `REGIONS` mins and caps don't change.
- Region names come from curated pools, are original to Emberglade, and are never borrowed from another game.
- **Shared working tree:** other sessions edit this tree at the same time, and `src/ui/frontdoor.js` and `src/cloud.js` already have someone else's uncommitted changes. Make surgical `Edit`s only. Never rewrite a whole existing file with `Write`, never `git add -A`, and never `git stash` or `git checkout --` other people's files. Commit only the files your task names.
- **CRLF:** existing source files are CRLF. Edit them with the `Edit` tool. Don't use `sed -i`, and don't use `Write` to replace them. New files may be LF.
- **Running tests:** run Vitest from **PowerShell** at `D:\Code\GameDev\survival-craft`, never from Git Bash: `npx vitest run tests/<file>`. A passing test's `console.log` is hidden unless you add `--silent=false`. Stop any dev server before a full-suite run.

---

## File structure

| File | Status | Responsibility |
|---|---|---|
| `src/world/regions.js` | modify | Sub-band table, `subBand()`, and `regionOf()` accepting a region object |
| `src/world/region-names.js` | create | Name pools per tier, plus `pickRegionNames(seed, regions)` |
| `src/world/region-map.js` | create | `buildRegionMap(seed, isLand)`: the cell grid, regions, tiers, start, sea, and border distance |
| `src/world/worldgen.js` | modify | Finite falloff, lazy `regionMap`, `regionAt`, region-driven `climate()` and biome, frost/heat centres from regions |
| `src/world/worldtypes.js` | modify | Shrink to the one `continents` type |
| `src/world/camp.js` | modify | `friendlyGround` and `planCamp` stay inside the start region |
| `src/world/beginning-city.js` | modify | City planned inside the meadow 10–20 region |
| `src/world/twelve.js` | modify | Each guardian is searched for inside its tier's top region |
| `src/game/fear.js` | unchanged | `wildSpawnLevel` already goes through `regionOf()`, so it takes region objects |
| `src/game/game.js` | modify | Spawn in the start region, creature levels from regions, world edge, `GEN_VERSION` 7, migrated saves |
| `src/game/raids.js` | modify | Raid creature levels from regions |
| `src/game/world-migration.js` | create | `needsNewWorld(save)` and `migrateToNewWorld(save, rand)` |
| `src/ui/new-world.js` | create | One-time "The world has changed" dialog |
| `src/main.js` | modify | Run the migration before `new Game` |
| `src/game/cloud-sync.js` | modify | A newer world version wins over an older one |
| `src/ui/frontdoor.js` | modify | Remove the World and Rules steps, and put the seed under Advanced on Begin |
| `src/world/preview.js` | delete | Only the World step used it |
| `tests/region-map.test.js` | create | Partition, tiers, names, sea, determinism |
| `tests/world-regions.test.js` | create | Worldgen integration, levels, spawn, edge, Twelve, city |
| `tests/world-migration.test.js` | create | Migration and cloud-sync |
| `tests/setup.test.js` | modify | Replace the "world types" block |

---

### Task 0: Baseline test run

**Files:** none changed.

- [ ] **Step 1: Record what already fails before any change**

Run from PowerShell:
```powershell
npx vitest run 2>&1 | Tee-Object -FilePath "$env:TEMP\baseline-vitest.txt" | Select-String -Pattern "FAIL|Test Files|Tests "
```
Write down the names of every failing test file and test. These are **pre-existing**. Task 10 compares against this list. A few tests flake under load: re-run any failing file on its own once before counting it.

---

### Task 1: Sub-bands and region objects in `regions.js`

**Files:**
- Modify: `src/world/regions.js` (append after `regionOf`, and change `regionOf`)
- Test: `tests/region-map.test.js` (create)

**Interfaces:**
- Produces:
  - `SUB_BANDS: Readonly<Record<string, ReadonlyArray<[number, number]>>>`: tier id → three `[min, cap]` pairs
  - `subBand(tier: string, sub: 0|1|2): [number, number]`
  - `regionOf(x: string | {min:number, cap:number, ...}): object`. It now returns an object argument unchanged.

- [ ] **Step 1: Write the failing test**

Create `tests/region-map.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { REGIONS, REGION_ORDER, SUB_BANDS, subBand, regionOf, clampLevelToRegion } from '../src/world/regions.js';

describe('region sub-bands', () => {
  it('splits meadow into 1–10, 10–20, 20–35', () => {
    expect(SUB_BANDS.meadow).toEqual([[1, 10], [10, 20], [20, 35]]);
  });

  it('splits every tier into three touching bands that cover its whole range', () => {
    for (const tier of REGION_ORDER) {
      const [a, b, c] = SUB_BANDS[tier];
      expect(a[0]).toBe(REGIONS[tier].min);
      expect(c[1]).toBe(REGIONS[tier].cap);
      expect(a[1]).toBe(b[0]);
      expect(b[1]).toBe(c[0]);
      for (const [lo, hi] of [a, b, c]) expect(lo).toBeLessThan(hi);
    }
    expect(subBand('volcano', 2)[1]).toBe(940);
  });

  it('lets a region object stand in for a biome id', () => {
    const r = { ...REGIONS.meadow, min: 10, cap: 20 };
    expect(regionOf(r)).toBe(r);
    expect(clampLevelToRegion(r, 3)).toBe(10);
    expect(clampLevelToRegion(r, 99)).toBe(20);
    expect(regionOf('sand').min).toBe(231);
    expect(regionOf('nope')).toBe(REGIONS.meadow);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/region-map.test.js`
Expected: FAIL, because `SUB_BANDS` / `subBand` are not exported.

- [ ] **Step 3: Implement**

In `src/world/regions.js`, replace the line
```js
export const regionOf = (biome) => REGIONS[biome] ?? REGIONS.meadow;
```
with
```js
export const regionOf = (biome) => (biome && typeof biome === 'object' ? biome : REGIONS[biome] ?? REGIONS.meadow);
```
and append directly after it:
```js
/**
 * Each tier's band split into three touching sub-bands, one per region of that tier. The starting
 * meadow is fixed at 1–10, 10–20, 20–35; every other tier is cut into rounded thirds.
 */
export const SUB_BANDS = Object.freeze(Object.fromEntries(REGION_ORDER.map((tier) => {
  const { min, cap } = REGIONS[tier];
  if (tier === 'meadow') return [tier, Object.freeze([[1, 10], [10, 20], [20, 35]])];
  const b = min + Math.round((cap - min) / 3), c = min + Math.round(((cap - min) * 2) / 3);
  return [tier, Object.freeze([[min, b], [b, c], [c, cap]])];
})));

/** The [min, cap] of one region: `tier` a REGION_ORDER id, `sub` 0 (nearest the start) to 2. */
export const subBand = (tier, sub) => SUB_BANDS[tier][sub];
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/region-map.test.js tests/progression-regions.test.js tests/fear.test.js`
Expected: PASS for all three.

- [ ] **Step 5: Commit**

```powershell
git add src/world/regions.js tests/region-map.test.js
git commit -m "feat(regions): sub-bands per tier and region objects in regionOf"
```

---

### Task 2: Region names

**Files:**
- Create: `src/world/region-names.js`
- Test: `tests/region-map.test.js` (append)

**Interfaces:**
- Consumes: `REGION_ORDER`, and `hash2(x, z, seed)` from `src/core/noise.js`
- Produces:
  - `REGION_NAMES: Record<tier, string[]>`
  - `pickRegionNames(seed: number, regions: {tier:string, sub:number}[]): void`. It sets `.name` on each region in place. Within a world, names are unique.

- [ ] **Step 1: Write the failing test**

Append to `tests/region-map.test.js`:
```js
import { REGION_NAMES, pickRegionNames } from '../src/world/region-names.js';

describe('region names', () => {
  it('has at least three short names for every tier', () => {
    for (const tier of REGION_ORDER) {
      expect(REGION_NAMES[tier].length).toBeGreaterThanOrEqual(3);
      for (const n of REGION_NAMES[tier]) expect(n.split(' ').length).toBeLessThanOrEqual(3);
    }
  });

  it('names every region, never twice in a world, the same for the same seed', () => {
    const make = () => REGION_ORDER.flatMap((tier) => [0, 1, 2].map((sub) => ({ tier, sub })));
    const a = make(), b = make(), c = make();
    pickRegionNames(1234, a); pickRegionNames(1234, b); pickRegionNames(99, c);
    expect(new Set(a.map((r) => r.name)).size).toBe(36);
    expect(a.map((r) => r.name)).toEqual(b.map((r) => r.name));
    expect(a.map((r) => r.name)).not.toEqual(c.map((r) => r.name));
    for (const r of a) expect(REGION_NAMES[r.tier]).toContain(r.name);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/region-map.test.js`
Expected: FAIL, because the module `region-names.js` can't be found.

- [ ] **Step 3: Implement**

Create `src/world/region-names.js`:
```js
import { hash2 } from '../core/noise.js';

// Names for the regions of a world, a pool per tier. Short, easy to say, and Emberglade's own.
// Each world draws three from its tier's pool by seed, so worlds differ but a name always fits its land.
export const REGION_NAMES = Object.freeze({
  meadow: ['Greenhollow', 'Willowmere', 'Brightvale', 'Clovershire', 'Meadowmoot', 'Sunfold', 'Dewhaven', 'Larkfield'],
  blossom: ['Petalwick', 'Rosehearth', 'Bloomvale', 'Honeymere', 'Silkglade', 'Lilyreach', 'Fairbough', 'Soft Hills'],
  autumn: ['Amberwood', 'Foxglen', 'Emberleaf', 'Rustvale', 'Copperfall', 'Harvest Reach', 'Ochre Downs', 'Hearthwood'],
  pine: ['Duskpine', 'Thornreach', 'Needlemoor', 'Darkbough', 'Wolfwood', 'Mossmarch', 'Timberdeep', 'Grey Pines'],
  sand: ['Goldsands', 'Dunehold', 'Sunscar', 'The Dry Sea', 'Sandmere', 'Mirage Flats', 'Scorchway', 'Saltpan'],
  canyon: ['Redspire', 'The Sunken Steps', 'Clayfang', 'Gorgehold', 'Rustcliff', 'Broken Mesa', 'Hollowgate', 'Dustvein'],
  mountain: ['Stoneholm', 'Highcrag', 'Iron Peaks', 'Cloudhorn', 'Eaglerest', 'Granitefold', 'The Teeth', 'Skyreach'],
  ocean: ['The Shattered Sea', 'Stormdeep', 'The Drowned Reach', 'Whalesong', 'Grey Expanse', 'Tidewild'],
  snow: ['Frostmarch', 'Whitepeak', 'Rimeholt', 'Snowveil', 'Icefang', 'Coldharbour', 'Silent White', 'Hoarvale'],
  winter: ['Everfrost', 'The Pale Wastes', 'Glacierheart', 'Deepwinter', 'Frozen Crown', 'Shiverfen'],
  ash: ['Cinderfall', 'Ashveil', 'Smokemoor', 'The Grey Burn', 'Soot Hollows', 'Charwood', 'Embermarch'],
  volcano: ['Cindermaw', 'Firecrown', 'The Molten Heart', 'Dragonsrest', 'Blazepeak', 'Ashen Throne'],
});

// Gives each region a name from its tier's pool: the pool is shuffled by seed and dealt out by sub-band.
export function pickRegionNames(seed, regions) {
  const dealt = {};
  for (const [tier, pool] of Object.entries(REGION_NAMES)) {
    dealt[tier] = pool.map((name, i) => ({ name, k: hash2(i, tier.length * 31 + tier.charCodeAt(0), seed + 1700) }))
      .sort((a, b) => a.k - b.k).map((e) => e.name);
  }
  for (const r of regions) r.name = dealt[r.tier][r.sub] ?? `${r.tier} ${r.sub + 1}`;
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/region-map.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/world/region-names.js tests/region-map.test.js
git commit -m "feat(regions): curated region name pools"
```

---

### Task 3: The region map (pure partition)

**Files:**
- Create: `src/world/region-map.js`
- Test: `tests/region-map.test.js` (append)

**Interfaces:**
- Consumes:
  - `REGIONS`, `REGION_ORDER`, `subBand` (Task 1)
  - `pickRegionNames` (Task 2)
  - `fbm`, `hash2` from `src/core/noise.js`
- Produces:
  - Constants: `WORLD_HALF = 5120`, `RCELL = 32`, `RGRID = 320`, `LAND_REGIONS = 33`, `SEA_REGIONS = 3`
  - `cellOf(v: number): number`: a tile coordinate → cell index 0..319, clamped
  - `cellCentre(c: number): number`: a cell index → the tile coordinate of its centre
  - `buildRegionMap(seed: number, isLand: (x:number, z:number) => boolean): RegionMap`
  - `regionCells(map: RegionMap, rid: number): Array<[x:number, z:number]>`: tile centres of the region's cells, in grid order
- `RegionMap` is
  ```
  { grid: Uint8Array(RGRID*RGRID),    // region id per cell
    land: Uint8Array,                  // 1 = land cell
    border: Uint16Array,               // cells to the nearest cell of another region
    regions: Region[36],
    start: number,                     // rid of meadow 1–10
    second: number }                   // rid of meadow 10–20
  ```
- `Region` is `{ ...REGIONS[tier], rid, tier, sub, min, cap, name, sea, x, z, cells, neighbours: number[], dist }`:
  - `id === tier`, since `REGIONS[tier].id` is the biome id and other code relies on that.
  - `x`, `z` are the tile coordinates of the centroid.
  - `dist` is the weighted distance from the start region in tiles.

- [ ] **Step 1: Write the failing tests**

Append to `tests/region-map.test.js`:
```js
import { buildRegionMap, regionCells, WORLD_HALF, RCELL, RGRID, LAND_REGIONS, SEA_REGIONS, cellOf, cellCentre } from '../src/world/region-map.js';

const disk = (x, z) => Math.hypot(x, z) < 3600;
const blob = (seed) => (x, z) => Math.hypot(x * 1.2, z) < 3000 + 600 * Math.sin(Math.atan2(z, x) * 3 + seed);
const TIER_ORDER = REGION_ORDER;

describe('buildRegionMap', () => {
  const map = buildRegionMap(7, disk);

  it('makes exactly 33 land and 3 sea regions', () => {
    expect(RGRID).toBe(320);
    expect(map.regions.length).toBe(LAND_REGIONS + SEA_REGIONS);
    expect(map.regions.filter((r) => !r.sea).length).toBe(33);
    expect(map.regions.filter((r) => r.sea).length).toBe(3);
    expect(map.regions.filter((r) => r.sea).every((r) => r.tier === 'ocean')).toBe(true);
  });

  it('gives every cell a region and every region cells', () => {
    for (let i = 0; i < map.grid.length; i++) expect(map.grid[i]).toBeLessThan(36);
    for (const r of map.regions) expect(r.cells).toBeGreaterThan(0);
    for (let i = 0; i < map.grid.length; i++) if (map.land[i]) expect(map.regions[map.grid[i]].sea).toBe(false);
  });

  it('uses each tier exactly three times with sub-bands 0, 1, 2', () => {
    for (const tier of TIER_ORDER) {
      const subs = map.regions.filter((r) => r.tier === tier).map((r) => r.sub).sort();
      expect(subs, tier).toEqual([0, 1, 2]);
    }
  });

  it('starts in meadow 1–10 with meadow 10–20 next door', () => {
    const a = map.regions[map.start], b = map.regions[map.second];
    expect([a.tier, a.min, a.cap]).toEqual(['meadow', 1, 10]);
    expect([b.tier, b.min, b.cap]).toEqual(['meadow', 10, 20]);
    expect(a.neighbours).toContain(b.rid);
  });

  it('keeps the two starting regions within two tiers of every neighbour', () => {
    const ti = (r) => TIER_ORDER.indexOf(r.tier);
    for (const rid of [map.start, map.second]) {
      for (const n of map.regions[rid].neighbours) expect(ti(map.regions[n])).toBeLessThanOrEqual(2);
    }
  });

  it('climbs in level with distance from the start', () => {
    const land = map.regions.filter((r) => !r.sea && r.tier !== 'snow' && r.tier !== 'winter' && r.tier !== 'ash' && r.tier !== 'volcano');
    const byDist = [...land].sort((p, q) => p.dist - q.dist);
    // the nearer half of the mid world sits lower on the ladder than the farther half, on average
    const half = Math.floor(byDist.length / 2);
    const avg = (rs) => rs.reduce((s, r) => s + r.min, 0) / rs.length;
    expect(avg(byDist.slice(0, half))).toBeLessThan(avg(byDist.slice(half)));
  });

  it('puts the frozen north above the burning south', () => {
    const z = (tier) => map.regions.filter((r) => r.tier === tier).reduce((s, r) => s + r.z, 0) / 3;
    expect(z('winter')).toBeLessThan(z('volcano'));
  });

  it('names every region uniquely', () => {
    expect(new Set(map.regions.map((r) => r.name)).size).toBe(36);
  });

  it('is deterministic and differs by seed', () => {
    const again = buildRegionMap(7, disk);
    expect(Array.from(again.grid)).toEqual(Array.from(map.grid));
    const other = buildRegionMap(8, disk);
    expect(Array.from(other.grid)).not.toEqual(Array.from(map.grid));
  });

  it('still makes 33 land regions on small or odd land', () => {
    for (const s of [1, 2, 3]) {
      const m = buildRegionMap(s, blob(s));
      expect(m.regions.filter((r) => !r.sea).length).toBe(33);
    }
    const tiny = buildRegionMap(5, (x, z) => Math.hypot(x, z) < 900);
    expect(tiny.regions.filter((r) => !r.sea).length).toBe(33);
  });

  it('measures distance to the nearest border', () => {
    let zero = 0, deep = 0;
    for (const d of map.border) { if (d === 0) zero++; if (d > 3) deep++; }
    expect(zero).toBeGreaterThan(0);
    expect(deep).toBeGreaterThan(0);
  });

  it('lists a region\'s cells as tile centres inside the world', () => {
    const cells = regionCells(map, map.start);
    expect(cells.length).toBe(map.regions[map.start].cells);
    for (const [x, z] of cells.slice(0, 20)) {
      expect(Math.abs(x)).toBeLessThan(WORLD_HALF);
      expect(map.grid[cellOf(z) * RGRID + cellOf(x)]).toBe(map.start);
    }
    expect(cellCentre(0)).toBe(-WORLD_HALF + RCELL / 2);
  });
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run tests/region-map.test.js`
Expected: FAIL, because the module `region-map.js` can't be found.

- [ ] **Step 3: Implement**

Create `src/world/region-map.js`:
```js
import { fbm, hash2 } from '../core/noise.js';
import { REGIONS, REGION_ORDER, subBand } from './regions.js';
import { pickRegionNames } from './region-names.js';

// The world's regions: one finite square of land and sea, cut into 33 land regions and 3 of open sea,
// each with one level band. Built once per seed from where the land is, on a grid of RCELL-tile cells.
export const WORLD_HALF = 5120;
export const RCELL = 32;
export const RGRID = (WORLD_HALF * 2) / RCELL; // 320
export const LAND_REGIONS = 33;
export const SEA_REGIONS = 3;
const SEEDS = 45; // land seeds before merging down to LAND_REGIONS
const COAST_REACH = 19; // cells (~600 tiles) of sea that belong to the land region they wash
const NONE = 255;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const LAND_TIERS = REGION_ORDER.filter((t) => t !== 'ocean'); // 11 tiers x 3 = 33
const FAR_TIERS = ['snow', 'winter', 'ash', 'volcano'];

export const cellOf = (v) => Math.max(0, Math.min(RGRID - 1, Math.floor((v + WORLD_HALF) / RCELL)));
export const cellCentre = (c) => (c + 0.5) * RCELL - WORLD_HALF;

export function regionCells(map, rid) {
  const out = [];
  for (let i = 0; i < map.grid.length; i++) if (map.grid[i] === rid) out.push([cellCentre(i % RGRID), cellCentre((i / RGRID) | 0)]);
  return out;
}

export function buildRegionMap(seed, isLand) {
  const G = RGRID, N = G * G;
  const land = new Uint8Array(N);
  let landCount = 0;
  for (let cz = 0; cz < G; cz++) for (let cx = 0; cx < G; cx++) {
    if (isLand(cellCentre(cx), cellCentre(cz))) { land[cz * G + cx] = 1; landCount++; }
  }
  if (landCount < LAND_REGIONS * 4) throw new Error(`region map: only ${landCount} land cells`);
  const id = new Uint8Array(N).fill(NONE);
  const X = (i) => i % G, Z = (i) => (i / G) | 0;

  // 1. Seeds: Poisson-disc over land cells, in an order shuffled by the seed.
  const order = [];
  for (let i = 0; i < N; i++) if (land[i]) order.push(i);
  order.sort((a, b) => hash2(a, 1, seed + 700) - hash2(b, 1, seed + 700));
  const minD = Math.sqrt(landCount / SEEDS) * 0.85;
  let seeds = [];
  for (const i of order) {
    const x = X(i), z = Z(i);
    if (seeds.every((s) => Math.hypot(s.x - x, s.z - z) >= minD)) seeds.push({ x, z });
  }
  const nearest = (x, z) => {
    let best = 0, bd = Infinity;
    for (let k = 0; k < seeds.length; k++) {
      const d = (seeds[k].x - x) ** 2 + (seeds[k].z - z) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  };
  const snap = (fx, fz, fallback) => {
    const x0 = Math.round(fx), z0 = Math.round(fz);
    for (let r = 0; r < 12; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const x = x0 + dx, z = z0 + dz;
      if (x >= 0 && z >= 0 && x < G && z < G && land[z * G + x]) return { x, z };
    }
    return fallback;
  };

  // 2. Two Lloyd steps so the regions come out about the same size.
  for (let it = 0; it < 2; it++) {
    const sx = new Float64Array(seeds.length), sz = new Float64Array(seeds.length), n = new Uint32Array(seeds.length);
    for (let i = 0; i < N; i++) if (land[i]) { const k = nearest(X(i), Z(i)); sx[k] += X(i); sz[k] += Z(i); n[k]++; }
    seeds = seeds.map((s, k) => (n[k] ? snap(sx[k] / n[k], sz[k] / n[k], s) : s));
  }

  // 3. Every land cell to its nearest seed by a warped distance, so borders curve.
  for (let i = 0; i < N; i++) {
    if (!land[i]) continue;
    const x = X(i), z = Z(i);
    id[i] = nearest(x + fbm(x / 7, z / 7, seed + 701, 2) * 3, z + fbm(x / 7, z / 7, seed + 702, 2) * 3);
  }

  // 4. Stray fragments join the neighbour they touch most; a fragment that touches no one (an island) stays.
  const pieces = (rid) => {
    const seen = new Uint8Array(N), out = [];
    for (let i = 0; i < N; i++) {
      if (id[i] !== rid || seen[i]) continue;
      const piece = [i]; seen[i] = 1;
      for (let q = 0; q < piece.length; q++) {
        const c = piece[q];
        for (const [dx, dz] of N4) {
          const x = X(c) + dx, z = Z(c) + dz;
          if (x < 0 || z < 0 || x >= G || z >= G) continue;
          const j = z * G + x;
          if (!seen[j] && id[j] === rid) { seen[j] = 1; piece.push(j); }
        }
      }
      out.push(piece);
    }
    return out.sort((a, b) => b.length - a.length);
  };
  const touching = (cells, self) => {
    const count = new Map();
    for (const c of cells) for (const [dx, dz] of N4) {
      const x = X(c) + dx, z = Z(c) + dz;
      if (x < 0 || z < 0 || x >= G || z >= G) continue;
      const o = id[z * G + x];
      if (o !== NONE && o !== self) count.set(o, (count.get(o) ?? 0) + 1);
    }
    return count;
  };
  const live = () => { const s = new Set(); for (let i = 0; i < N; i++) if (id[i] !== NONE) s.add(id[i]); return s; };
  for (const rid of live()) {
    for (const piece of pieces(rid).slice(1)) {
      const t = touching(piece, rid);
      if (!t.size) continue;
      const to = [...t].sort((a, b) => b[1] - a[1])[0][0];
      for (const c of piece) id[c] = to;
    }
  }

  // 5. Exactly LAND_REGIONS: merge the smallest into its longest-border neighbour, or split the largest.
  const cellsOf = (rid) => { const out = []; for (let i = 0; i < N; i++) if (id[i] === rid) out.push(i); return out; };
  const centroid = (cells) => {
    let sx = 0, sz = 0;
    for (const c of cells) { sx += X(c); sz += Z(c); }
    return { x: sx / cells.length, z: sz / cells.length };
  };
  let ids = live();
  while (ids.size > LAND_REGIONS) {
    let small = -1, size = Infinity;
    const sizes = new Map();
    for (let i = 0; i < N; i++) if (id[i] !== NONE) sizes.set(id[i], (sizes.get(id[i]) ?? 0) + 1);
    for (const [rid, n] of sizes) if (n < size) { size = n; small = rid; }
    const cells = cellsOf(small), t = touching(cells, small);
    let to;
    if (t.size) to = [...t].sort((a, b) => b[1] - a[1])[0][0];
    else {
      const c = centroid(cells);
      to = [...ids].filter((r) => r !== small).map((r) => ({ r, d: Math.hypot(centroid(cellsOf(r)).x - c.x, centroid(cellsOf(r)).z - c.z) }))
        .sort((a, b) => a.d - b.d)[0].r;
    }
    for (const c of cells) id[c] = to;
    ids.delete(small);
  }
  while (ids.size < LAND_REGIONS) {
    const sizes = new Map();
    for (let i = 0; i < N; i++) if (id[i] !== NONE) sizes.set(id[i], (sizes.get(id[i]) ?? 0) + 1);
    const big = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
    const cells = cellsOf(big);
    const far = (from) => cells.reduce((best, c) => ((X(c) - X(from)) ** 2 + (Z(c) - Z(from)) ** 2 > (X(best) - X(from)) ** 2 + (Z(best) - Z(from)) ** 2 ? c : best), cells[0]);
    const a0 = far(cells[0]), b0 = far(a0);
    let A = { x: X(a0), z: Z(a0) }, B = { x: X(b0), z: Z(b0) };
    let fresh = 0;
    while (ids.has(fresh)) fresh++;
    for (let it = 0; it < 4; it++) {
      const inA = [], inB = [];
      for (const c of cells) ((X(c) - A.x) ** 2 + (Z(c) - A.z) ** 2 <= (X(c) - B.x) ** 2 + (Z(c) - B.z) ** 2 ? inA : inB).push(c);
      if (inA.length) A = centroid(inA);
      if (inB.length) B = centroid(inB);
      if (it === 3) for (const c of inB) id[c] = fresh;
    }
    ids.add(fresh);
  }

  // 6. Compact the ids to 0..32 and gather each region's facts.
  const remap = new Map();
  for (let i = 0; i < N; i++) if (id[i] !== NONE && !remap.has(id[i])) remap.set(id[i], remap.size);
  for (let i = 0; i < N; i++) if (id[i] !== NONE) id[i] = remap.get(id[i]);
  const L = LAND_REGIONS;
  const sum = Array.from({ length: L }, () => ({ x: 0, z: 0, n: 0, coastal: false, nb: new Set() }));
  for (let i = 0; i < N; i++) {
    if (!land[i]) continue;
    const r = sum[id[i]];
    r.x += X(i); r.z += Z(i); r.n++;
    for (const [dx, dz] of N4) {
      const x = X(i) + dx, z = Z(i) + dz;
      if (x < 0 || z < 0 || x >= G || z >= G) { r.coastal = true; continue; }
      const j = z * G + x;
      if (!land[j]) r.coastal = true;
      else if (id[j] !== id[i]) r.nb.add(id[j]);
    }
  }
  const cen = sum.map((r) => ({ x: r.x / r.n, z: r.z / r.n }));

  // 7. The start: the inland region nearest the middle of all the land (any region if none is inland).
  let lx = 0, lz = 0;
  for (let i = 0; i < N; i++) if (land[i]) { lx += X(i); lz += Z(i); }
  lx /= landCount; lz /= landCount;
  const median = [...sum.map((r) => r.n)].sort((a, b) => a - b)[L >> 1];
  const byMiddle = [...Array(L).keys()].sort((a, b) => Math.hypot(cen[a].x - lx, cen[a].z - lz) - Math.hypot(cen[b].x - lx, cen[b].z - lz));
  const start = byMiddle.find((r) => !sum[r].coastal && sum[r].n >= median * 0.6 && sum[r].nb.size >= 2)
    ?? byMiddle.find((r) => sum[r].nb.size >= 1) ?? byMiddle[0];

  // 8. Distance from the start over the neighbour graph; islands count straight-line distance x1.5.
  const dist = new Array(L).fill(Infinity);
  dist[start] = 0;
  const done = new Set();
  for (let step = 0; step < L; step++) {
    let u = -1;
    for (let r = 0; r < L; r++) if (!done.has(r) && (u < 0 || dist[r] < dist[u])) u = r;
    if (u < 0 || dist[u] === Infinity) break;
    done.add(u);
    for (const v of sum[u].nb) {
      const d = dist[u] + Math.hypot(cen[u].x - cen[v].x, cen[u].z - cen[v].z);
      if (d < dist[v]) dist[v] = d;
    }
  }
  for (let r = 0; r < L; r++) if (dist[r] === Infinity) dist[r] = Math.hypot(cen[r].x - cen[start].x, cen[r].z - cen[start].z) * 1.5;

  // 9. Tiers: the start and its nearest neighbour take meadow 1–10 and 10–20; the ranking hands out the
  // rest of the near tiers; the far twelve split north (snow, winter) and south (ash, volcano).
  const slot = new Array(L); // rid -> { tier, sub }
  const ranked = [...Array(L).keys()].filter((r) => r !== start).sort((a, b) => dist[a] - dist[b]);
  const second = [...sum[start].nb].sort((a, b) => dist[a] - dist[b])[0] ?? ranked[0];
  slot[start] = { tier: 'meadow', sub: 0 };
  slot[second] = { tier: 'meadow', sub: 1 };
  const near = LAND_TIERS.filter((t) => !FAR_TIERS.includes(t)).flatMap((tier) => [0, 1, 2].map((sub) => ({ tier, sub }))).slice(2);
  const rest = ranked.filter((r) => r !== second);
  near.forEach((s, k) => { slot[rest[k]] = s; });
  const far = rest.slice(near.length).sort((a, b) => cen[a].z - cen[b].z);
  const north = far.slice(0, 6).sort((a, b) => dist[a] - dist[b]), south = far.slice(6).sort((a, b) => dist[a] - dist[b]);
  north.forEach((r, k) => { slot[r] = { tier: k < 3 ? 'snow' : 'winter', sub: k % 3 }; });
  south.forEach((r, k) => { slot[r] = { tier: k < 3 ? 'ash' : 'volcano', sub: k % 3 }; });

  // 10. Best effort: no region beside one more than two tiers away. Swap assignments while that lowers
  // the count of such pairs; the two starting regions never move.
  const ti = (r) => REGION_ORDER.indexOf(slot[r].tier);
  const bad = () => {
    let n = 0;
    for (let a = 0; a < L; a++) for (const b of sum[a].nb) if (a < b && Math.abs(ti(a) - ti(b)) > 2) n++;
    return n;
  };
  for (let it = 0, now = bad(); it < 200 && now > 0; it++) {
    let best = null;
    for (let a = 0; a < L; a++) for (let b = a + 1; b < L; b++) {
      if ([a, b].some((r) => r === start || r === second) || slot[a].tier === slot[b].tier) continue;
      [slot[a], slot[b]] = [slot[b], slot[a]];
      const n = bad();
      [slot[a], slot[b]] = [slot[b], slot[a]];
      if (n < now && (!best || n < best.n)) best = { a, b, n };
    }
    if (!best) break;
    [slot[best.a], slot[best.b]] = [slot[best.b], slot[best.a]];
    now = best.n;
  }
  // inside each tier, the sub-band climbs with distance from the start
  for (const tier of LAND_TIERS) {
    const rs = [...Array(L).keys()].filter((r) => slot[r].tier === tier);
    if (tier === 'meadow') continue; // already fixed: start, second, then the other
    rs.sort((a, b) => dist[a] - dist[b]).forEach((r, k) => { slot[r] = { tier, sub: k }; });
  }
  const third = [...Array(L).keys()].find((r) => slot[r].tier === 'meadow' && r !== start && r !== second);
  slot[third] = { tier: 'meadow', sub: 2 };

  // 11. The sea: water within COAST_REACH of land belongs to that land's region; the open sea beyond
  // makes SEA_REGIONS regions of its own.
  let frontier = [];
  const steps = new Uint16Array(N).fill(65535);
  for (let i = 0; i < N; i++) if (land[i]) { frontier.push(i); steps[i] = 0; }
  while (frontier.length) {
    const next = [];
    for (const c of frontier) for (const [dx, dz] of N4) {
      const x = X(c) + dx, z = Z(c) + dz;
      if (x < 0 || z < 0 || x >= G || z >= G) continue;
      const j = z * G + x;
      if (steps[j] !== 65535 || steps[c] + 1 > COAST_REACH) continue;
      steps[j] = steps[c] + 1; id[j] = id[c]; next.push(j);
    }
    frontier = next;
  }
  const open = [];
  for (let i = 0; i < N; i++) if (id[i] === NONE) open.push(i);
  const sc = cen[start];
  const seaSeeds = [];
  if (open.length) {
    seaSeeds.push(open.reduce((b, c) => (Math.hypot(X(c) - sc.x, Z(c) - sc.z) < Math.hypot(X(b) - sc.x, Z(b) - sc.z) ? c : b), open[0]));
    while (seaSeeds.length < SEA_REGIONS) {
      seaSeeds.push(open.reduce((b, c) => {
        const dc = Math.min(...seaSeeds.map((s) => Math.hypot(X(c) - X(s), Z(c) - Z(s))));
        const db = Math.min(...seaSeeds.map((s) => Math.hypot(X(b) - X(s), Z(b) - Z(s))));
        return dc > db ? c : b;
      }, open[0]));
    }
  }
  const seaSum = Array.from({ length: SEA_REGIONS }, () => ({ x: 0, z: 0, n: 0 }));
  for (const c of open) {
    let k = 0, bd = Infinity;
    seaSeeds.forEach((s, j) => { const d = (X(c) - X(s)) ** 2 + (Z(c) - Z(s)) ** 2; if (d < bd) { bd = d; k = j; } });
    id[c] = L + k;
    seaSum[k].x += X(c); seaSum[k].z += Z(c); seaSum[k].n++;
  }
  const seaOrder = [0, 1, 2].sort((a, b) => {
    const da = seaSum[a].n ? Math.hypot(seaSum[a].x / seaSum[a].n - sc.x, seaSum[a].z / seaSum[a].n - sc.z) : Infinity;
    const db = seaSum[b].n ? Math.hypot(seaSum[b].x / seaSum[b].n - sc.x, seaSum[b].z / seaSum[b].n - sc.z) : Infinity;
    return da - db;
  });

  // 12. How far each cell lies from the nearest cell of another region (for climate depth and borders).
  const border = new Uint16Array(N).fill(65535);
  frontier = [];
  for (let i = 0; i < N; i++) {
    for (const [dx, dz] of N4) {
      const x = X(i) + dx, z = Z(i) + dz;
      if (x >= 0 && z >= 0 && x < G && z < G && id[z * G + x] !== id[i]) { border[i] = 0; frontier.push(i); break; }
    }
  }
  while (frontier.length) {
    const next = [];
    for (const c of frontier) for (const [dx, dz] of N4) {
      const x = X(c) + dx, z = Z(c) + dz;
      if (x < 0 || z < 0 || x >= G || z >= G) continue;
      const j = z * G + x;
      if (border[j] !== 65535) continue;
      border[j] = border[c] + 1; next.push(j);
    }
    frontier = next;
  }

  // 13. The regions themselves.
  const tile = (c) => Math.round((c + 0.5) * RCELL - WORLD_HALF);
  const cellCount = new Uint32Array(L + SEA_REGIONS);
  for (let i = 0; i < N; i++) cellCount[id[i]]++;
  const regions = [];
  for (let r = 0; r < L; r++) {
    const { tier, sub } = slot[r], [min, cap] = subBand(tier, sub);
    regions.push({ ...REGIONS[tier], rid: r, tier, sub, min, cap, name: '', sea: false, x: tile(cen[r].x), z: tile(cen[r].z), cells: cellCount[r], neighbours: [...sum[r].nb].sort((a, b) => a - b), dist: Math.round(dist[r] * RCELL) });
  }
  for (let k = 0; k < SEA_REGIONS; k++) {
    const s = seaSum[k], sub = seaOrder.indexOf(k), [min, cap] = subBand('ocean', sub);
    const x = s.n ? s.x / s.n : 0, z = s.n ? s.z / s.n : 0;
    regions.push({ ...REGIONS.ocean, rid: L + k, tier: 'ocean', sub, min, cap, name: '', sea: true, x: tile(x), z: tile(z), cells: cellCount[L + k], neighbours: [], dist: Math.round(Math.hypot(x - sc.x, z - sc.z) * RCELL) });
  }
  pickRegionNames(seed, regions);
  return { grid: id, land, border, regions, start, second };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/region-map.test.js`
Expected: all PASS.

If "starting regions within two tiers" fails, the start was put next to a far tier. The fix: in step 10, also count a pair as bad with weight 10 when one side is `start` or `second`. Don't loosen the test. If the whole file takes over 20 s, profile `nearest()`. A seed bucket grid is the usual cure.

- [ ] **Step 5: Commit**

```powershell
git add src/world/region-map.js tests/region-map.test.js
git commit -m "feat(regions): pure region partition with tiers, start, sea and borders"
```

---

### Task 4: Worldgen reads the regions

**Files:**
- Modify: `src/world/worldgen.js`:
  - imports (top)
  - constructor frost/heat block (lines ~94-115)
  - `continent()`
  - `climate()`
  - the biome block in `build()` (lines ~845-856)
- Modify: `src/world/worldtypes.js`
- Modify: `tests/setup.test.js` (the `describe('world types', …)` block)
- Test: `tests/world-regions.test.js` (create)

**Interfaces:**
- Consumes: everything Task 3 produces.
- Produces, on `Worldgen`:
  - `regionMap: RegionMap`: a lazy getter, cached per seed across instances
  - `regionAt(x, z): Region`: border-warped
  - `startRegion: Region`
  - `frostCentre` and `heatCentre` become getters: the centroid of the winter and volcano sub-2 regions
- Also produces `export { WORLD_HALF } from './region-map.js'` from `worldgen.js`.

- [ ] **Step 1: Write the failing test**

Create `tests/world-regions.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { Worldgen, WORLD_HALF } from '../src/world/worldgen.js';

const SEEDS = [11, 202, 3003, 40404, 77];

describe('worldgen regions', () => {
  it('is finite: deep sea past the edge, land well inside', () => {
    for (const seed of SEEDS) {
      const g = new Worldgen(seed);
      for (const [x, z] of [[WORLD_HALF, 0], [0, -WORLD_HALF], [-WORLD_HALF - 400, WORLD_HALF + 400], [WORLD_HALF * 0.97, WORLD_HALF * 0.97]]) {
        expect(g.natural(Math.round(x), Math.round(z)).salt, `${seed} ${x},${z}`).toBe(true);
      }
      expect(g.regionMap.regions.filter((r) => !r.sea).length).toBe(33);
    }
  });

  it('builds the region map once per seed', () => {
    expect(new Worldgen(11).regionMap).toBe(new Worldgen(11).regionMap);
  });

  it('gives tiles the biome of their region\'s tier, or the tier just below it', () => {
    const g = new Worldgen(202), order = ['meadow', 'blossom', 'autumn', 'pine', 'sand', 'canyon', 'mountain', 'ocean', 'snow', 'winter', 'ash', 'volcano'];
    const start = g.startRegion;
    let n = 0;
    for (let dz = -200; dz <= 200; dz += 40) for (let dx = -200; dx <= 200; dx += 40) {
      const x = start.x + dx, z = start.z + dz, t = g.natural(x, z);
      if (t.water || t.biome === 'mountain' || t.biome === 'snow' || t.land) continue;
      if (g.regionAt(x, z).rid !== start.rid) continue;
      expect(t.biome).toBe('meadow');
      n++;
    }
    expect(n).toBeGreaterThan(5);
    void order;
  });

  it('freezes the winter regions and burns the volcanic ones', () => {
    const g = new Worldgen(3003);
    const w = g.regionMap.regions.find((r) => r.tier === 'winter' && r.sub === 2);
    const v = g.regionMap.regions.find((r) => r.tier === 'volcano' && r.sub === 2);
    expect(g.climate(w.x, w.z).frost).toBeGreaterThan(0);
    expect(g.climate(v.x, v.z).heat).toBeGreaterThanOrEqual(0.5);
    expect(g.climate(g.startRegion.x, g.startRegion.z)).toEqual({ frost: 0, heat: 0 });
    expect(g.frostCentre).toEqual({ x: w.x, z: w.z });
    expect(g.heatCentre).toEqual({ x: v.x, z: v.z });
  });

  it('answers regionAt for any point, in or out of the world', () => {
    const g = new Worldgen(40404);
    expect(g.regionAt(0, 0).rid).toBeGreaterThanOrEqual(0);
    expect(g.regionAt(99999, -99999).sea).toBe(true);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/world-regions.test.js`
Expected: FAIL, because `WORLD_HALF` is not exported and `regionMap` is undefined.

- [ ] **Step 3: Implement in `worldgen.js`**

3a. Below the existing imports, add:
```js
import { buildRegionMap, cellOf, RCELL, RGRID, WORLD_HALF } from './region-map.js';
import { REGION_ORDER } from './regions.js';
export { WORLD_HALF };
const REGION_MAPS = new Map(); // "seed:kind" -> region map, shared by every Worldgen of that world
const NO_CLIMATE = Object.freeze({ frost: 0, heat: 0 });
const EDGE_START = 0.7; // past this share of WORLD_HALF the land sinks toward the edge of the world
// A region's tiles take its tier's biome, with patches of the tier below for variety (never the sea's).
function landBiome(tier, v) {
  if (v > 0.35) {
    const i = REGION_ORDER.indexOf(tier);
    let p = REGION_ORDER[i - 1];
    if (p === 'ocean') p = 'mountain';
    if (p) return p;
  }
  return tier === 'ocean' ? 'meadow' : tier;
}
```
Also delete the now-unused `const REGION_DISTANCE = 4300; …` line.

3b. In the constructor, delete the whole block from the comment `// Each world has exactly one frozen region and one volcanic region, …` down to and including `this.heatCentre = { x: apart.x, z: apart.z };`. Then add these members to the class, right after the constructor:
```js
  // The regions of this world (see region-map.js), built on first use and shared per seed.
  get regionMap() {
    if (!this._regionMap) {
      const key = this.seed + ':' + this.kind;
      let m = REGION_MAPS.get(key);
      if (!m) {
        m = buildRegionMap(this.seed, (x, z) => this.continent(x, z) > this.type.sea);
        if (REGION_MAPS.size >= 8) REGION_MAPS.clear();
        REGION_MAPS.set(key, m);
      }
      this._regionMap = m;
    }
    return this._regionMap;
  }

  // The region cell a tile falls in, nudged by noise so borders wander at tile scale.
  regionCell(x, z) {
    const s = this.seed;
    const wx = x + fbm(x / 40, z / 40, s + 703, 2) * 16, wz = z + fbm(x / 40, z / 40, s + 704, 2) * 16;
    return cellOf(wz) * RGRID + cellOf(wx);
  }

  regionAt(x, z) {
    const m = this.regionMap;
    return m.regions[m.grid[this.regionCell(x, z)]];
  }

  get startRegion() { return this.regionMap.regions[this.regionMap.start]; }

  // the hearts of the frozen and the volcanic lands: the farthest winter and volcano regions
  get frostCentre() {
    const r = this.regionMap.regions.find((q) => q.tier === 'winter' && q.sub === 2);
    return { x: r.x, z: r.z };
  }
  get heatCentre() {
    const r = this.regionMap.regions.find((q) => q.tier === 'volcano' && q.sub === 2);
    return { x: r.x, z: r.z };
  }
```

3c. In `continent(x, z)`, change the `return` so the edge sinks:
```js
    const ex = x / WORLD_HALF, ez = z / WORLD_HALF, e = Math.pow(ex ** 4 + ez ** 4, 0.25); // a rounded square
    const edge = e <= EDGE_START ? 0 : Math.min(3, ((e - EDGE_START) / 0.2) ** 2 * 0.6);
    return fbm(x / scale, z / scale, s + 20, 1) + fbm(x / 1400, z / 1400, s + 22, 2) * mid
      + fbm(x / 170, z / 170, s + 21, 3) * fine + Math.max(0, 1 - Math.hypot(x, z) / 60) * 0.5 - edge;
```

3d. Replace the body of `climate(x, z)` with:
```js
  climate(x, z) {
    const m = this.regionMap, c = this.regionCell(x, z), r = m.regions[m.grid[c]];
    if (r.tier !== 'winter' && r.tier !== 'ash' && r.tier !== 'volcano') return NO_CLIMATE;
    const wobble = fbm(x / 260, z / 260, this.seed + 60, 2) * 0.14;
    const depth = Math.max(0.02, Math.min(1, (m.border[c] * RCELL) / 500 + wobble));
    if (r.tier === 'winter') return { frost: depth, heat: 0 };
    return { frost: 0, heat: r.tier === 'volcano' ? Math.max(0.5, depth) : depth * 0.6 };
  }
```

3e. In `build()`, replace
```js
      if (frost > 0) biome = 'winter';
      else if (heat > 0) biome = 'ash';
      else if (d > 14) {
        const j = (hash2(x, z, s + 7) - 0.5) * 0.05;
        const temp = fbm(x / 64 + 300, z / 64, s + 1, 2) + j;
        const wet = fbm(x / 64, z / 64 + 300, s + 2, 2) + j + this.type.wet;
        if (temp > 0.2) biome = 'sand';
        else if (wet > 0.18) biome = 'pine';
        else if (wet < -0.18) biome = 'blossom';
        else if (temp < -0.12) biome = 'autumn';
      }
```
with
```js
      if (frost > 0) biome = 'winter';
      else if (heat > 0) biome = 'ash';
      else biome = landBiome(this.regionAt(x, z).tier, fbm(x / 90, z / 90, s + 705, 2));
```

- [ ] **Step 4: Shrink `worldtypes.js`**

In `src/world/worldtypes.js`, delete the seven entries `isles` … `wildwood` from `WORLD_TYPES`, leaving only `continents`. Keep `CLASSIC`, `DEFAULT_WORLD_TYPE`, `worldType` and `seedFrom` unchanged. Old saves carry `worldType: 'isles'` and similar values; `worldType()` already maps unknown ids to `continents`.

In `tests/setup.test.js`, replace the whole `describe('world types', () => { … });` block (it starts at line ~184) with:
```js
describe('world types', () => {
  it('has the one world shape, and maps any old type to it', () => {
    expect(Object.keys(WORLD_TYPES)).toEqual(['continents']);
    expect(worldType('isles')).toBe('continents');
    expect(worldType(undefined)).toBe('continents');
    const a = new Worldgen(42), b = new Worldgen(42, 'wildwood');
    for (const [x, z] of [[0, 0], [300, -120], [-2500, 900]]) expect(b.natural(x, z)).toEqual(a.natural(x, z));
  });
});
```
Keep any `seedFrom` tests that were inside the old block: move them into this one unchanged.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run tests/world-regions.test.js tests/region-map.test.js tests/setup.test.js`
Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add src/world/worldgen.js src/world/worldtypes.js tests/world-regions.test.js tests/setup.test.js
git commit -m "feat(world): finite world whose biomes and climates come from its regions"
```

---

### Task 5: Creature levels come from the region

**Files:**
- Modify: `src/game/game.js` (lines ~4798-4975: seven `wildSpawnLevel` call sites and one `regionCap` call)
- Modify: `src/game/raids.js:514`
- Test: `tests/world-regions.test.js` (append)

**Interfaces:**
- Consumes: `gen.regionAt(x, z)` (Task 4). `wildSpawnLevel(regionOrBiome, kind, playerLevel, roll)` works unchanged, because `regionOf` accepts objects (Task 1).

- [ ] **Step 1: Write the failing test**

Append to `tests/world-regions.test.js`:
```js
import { wildSpawnLevel } from '../src/game/fear.js';
import { ENEMY_KINDS } from '../src/game/creatures.js';

describe('creature levels by region', () => {
  it('keeps a start-region creature inside 1–10 whatever the player level', () => {
    const g = new Worldgen(11), r = g.startRegion;
    for (const pl of [1, 5, 60, 400]) {
      for (let i = 0; i < 20; i++) {
        const lv = wildSpawnLevel(g.regionAt(r.x, r.z), 'gloomling', pl);
        expect(lv).toBeGreaterThanOrEqual(1);
        expect(lv).toBeLessThanOrEqual(10);
      }
    }
    expect(ENEMY_KINDS.gloomling).toBeTruthy();
  });

  it('keeps a far region\'s creatures inside its own sub-band', () => {
    const g = new Worldgen(11), r = g.regionMap.regions.find((q) => q.tier === 'pine' && q.sub === 1);
    for (let i = 0; i < 20; i++) {
      const lv = wildSpawnLevel(r, 'brute', 1);
      expect(lv).toBeGreaterThanOrEqual(r.min);
      expect(lv).toBeLessThanOrEqual(r.cap);
    }
  });
});
```
Before running, check where `ENEMY_KINDS` is exported: `grep -rn "export const ENEMY_KINDS" src`. Fix the import path if it isn't `creatures.js`.

- [ ] **Step 2: Run it**

Run: `npx vitest run tests/world-regions.test.js`
Expected: PASS already, because `regionOf` takes objects. This pins the contract. Steps 3–4 wire the game to it.

- [ ] **Step 3: Wire the call sites**

In `src/game/game.js`, make these replacements (the `x`/`z` variables are already in scope at each one):

| Line (approx) | From | To |
|---|---|---|
| 4803 | `wildSpawnLevel(tile.biome, kind, this.progress.level)` | `wildSpawnLevel(this.gen.regionAt(x, z), kind, this.progress.level)` |
| 4822 | `regionCap(t.biome) < levelOf(kind, tier)` | `regionCap(this.gen.regionAt(x, z)) < levelOf(kind, tier)` |
| 4824 | `wildSpawnLevel(t.biome, kind, …)` | `wildSpawnLevel(this.gen.regionAt(x, z), kind, …)` |
| 4841 | same as 4824 | same |
| 4861 | same as 4824 | same |
| 4874 | `wildSpawnLevel('ocean', 'snapper', …)` | `wildSpawnLevel(this.gen.regionAt(x, z), 'snapper', …)` |
| 4901 | `wildSpawnLevel(t.biome, 'golem', …)` | `wildSpawnLevel(this.gen.regionAt(x, z), 'golem', …)` |
| 4974 | `wildSpawnLevel(tile.biome, kind, …)` | `wildSpawnLevel(this.gen.regionAt(x, z), kind, …)` |

Find them with `grep -n "wildSpawnLevel(\|regionCap(t.biome" src/game/game.js`. Make each change with `Edit`, including enough surrounding text that the match is unique.

In `src/game/raids.js:514`, change `wildSpawnLevel(tile.biome, kind, g.progress?.level ?? 1)` to `wildSpawnLevel(g.gen.regionAt(x, z), kind, g.progress?.level ?? 1)`.

- [ ] **Step 4: Run the related suites**

Run: `npx vitest run tests/world-regions.test.js tests/fear.test.js tests/raids.test.js tests/progression-regions.test.js`
Expected: PASS, apart from failures already in the Task 0 baseline. A new failure in `fear.test.js` or `raids.test.js` that puts a creature at fixed coordinates and expects a biome band is a geography test. Note it for Task 10; don't patch it here.

- [ ] **Step 5: Commit**

```powershell
git add src/game/game.js src/game/raids.js tests/world-regions.test.js
git commit -m "feat(levels): wild creature levels follow the region, not the biome"
```

---

### Task 6: Start area, City of Beginning, the Twelve

**Files:**
- Modify: `src/world/camp.js`: `friendlyGround`, `planCamp`
- Modify: `src/game/game.js`: `wildSpawn`, `storySpawn`, `exploreSpawn` (lines ~573-635)
- Modify: `src/world/beginning-city.js`: `planBeginningCity` (line ~311)
- Modify: `src/world/twelve.js`: `regionSpots`, and its use in `planSites`
- Test: `tests/world-regions.test.js` (append)

**Interfaces:**
- Consumes: `gen.regionAt`, `gen.startRegion`, `gen.regionMap.second`, `regionCells(map, rid)`, `RCELL`.
- Produces: the same function signatures as today, now restricted to regions.

- [ ] **Step 1: Write the failing tests**

Append to `tests/world-regions.test.js`:
```js
import { Game } from '../src/game/game.js';
import { MYTHICS, TWELVE_ORDER } from '../src/game/mythics.js';

describe('the start of a world', () => {
  const seeds = [11, 202, 3003, 40404, 77, 9, 1234, 555];

  it('spawns every mode inside the Lv 1–10 region', () => {
    for (const seed of seeds) {
      for (const mode of ['story', 'exploration', null]) {
        const g = new Game(null, { seed, mode, difficulty: 'normal' });
        const r = g.gen.regionAt(Math.floor(g.player.x), Math.floor(g.player.z));
        expect([seed, mode, r.tier, r.min, r.cap]).toEqual([seed, mode, 'meadow', 1, 10]);
      }
    }
  }, 120000);

  it('puts Hesper\'s camp in the start region and the City of Beginning in the 10–20 one', () => {
    for (const seed of seeds.slice(0, 4)) {
      const g = new Game(null, { seed, mode: 'story', difficulty: 'normal' });
      expect(g.gen.regionAt(g.gen.camp.x, g.gen.camp.z).rid).toBe(g.gen.regionMap.start);
      expect(g.gen.regionAt(g.gen.beginningCity.x, g.gen.beginningCity.z).rid).toBe(g.gen.regionMap.second);
    }
  }, 120000);

  it('seats each guardian of the Twelve in a region of its own tier', () => {
    const g = new Game(null, { seed: 202, mode: 'story', difficulty: 'normal' });
    let home = 0;
    for (const id of TWELVE_ORDER) {
      const s = g.gen.twelve.get(id), r = g.gen.regionAt(s.x, s.z);
      if (r.tier === MYTHICS[id].biome) home++;
    }
    expect(home).toBeGreaterThanOrEqual(10); // a guardian whose country is crowded may fall back to its ring search
  }, 120000);
});
```
Check that `difficulty: 'normal'` is a real `DIFFICULTIES` key: run `grep -n "^  [a-z]*: {" src/game/rules.js`. If it isn't, use the first key.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run tests/world-regions.test.js -t "start of a world"`
Expected: FAIL. Spawns land in the start region's biome but not always inside the region, and the city is not in `second`.

- [ ] **Step 3: `camp.js`**

At the top, add `import { RCELL } from './region-map.js';`.

In `friendlyGround`, replace these two lines:
```js
  const far = (c, r) => Math.hypot(x - c.x, z - c.z) > r;
  if (!far(gen.frostCentre, gen.type.frost + 800) || !far(gen.heatCentre, gen.type.heat + 800)) return false;
```
with
```js
  if (gen.regionAt(x, z).rid !== gen.regionMap.start) return false; // a new life always begins in the Lv 1–10 region
```

In `planCamp`, replace the `spot` function with one that samples the start region:
```js
  const home = gen.startRegion, reach = Math.sqrt(home.cells) * RCELL * 0.6;
  const spot = (i, ease) => {
    const a = hash2(i, ease * 2 + 1, gen.seed + 950) * Math.PI * 2, r = reach * Math.sqrt(hash2(i, ease * 2 + 2, gen.seed + 950));
    return [Math.round(home.x + Math.cos(a) * r), Math.round(home.z + Math.sin(a) * r)];
  };
  const inStart = (x, z) => gen.regionAt(x, z).rid === gen.regionMap.start;
```
In the two fallback loops after the `ease` loop, add `inStart(x, z) &&` at the front of each `if` condition. Change the last line `return makeCamp(gen, 0, 0);` to `return makeCamp(gen, home.x, home.z);`.

Delete the now-unused `const SPREAD = 9000; …` line, after checking with `grep -n SPREAD src/world/camp.js` that nothing else uses it.

- [ ] **Step 4: `game.js` spawns**

At the top of `src/game/game.js`, add `RCELL` to the imports: `import { RCELL } from '../world/region-map.js';`.

Replace the body of `wildSpawn()` with:
```js
  wildSpawn() {
    const clear = (x, z) => this.clearOfGreatCreatures(x, z);
    const home = this.gen.startRegion, reach = Math.sqrt(home.cells) * RCELL * 0.6;
    for (let attempt = 0; attempt < 1500; attempt++) {
      const a = Math.random() * Math.PI * 2, r = reach * Math.sqrt(Math.random());
      const x = Math.round(home.x + Math.cos(a) * r), z = Math.round(home.z + Math.sin(a) * r);
      if (friendlyGround(this.gen, x, z, attempt < 1000 ? 0 : 4, clear)) return { x, z };
    }
    return this.gen.camp ? this.storySpawn() : { x: home.x, z: home.z };
  }
```
In `storySpawn()`, change `if (requireStarter && !STARTER_BIOMES.has(t.biome)) continue;` to:
```js
          if (requireStarter && (!STARTER_BIOMES.has(t.biome) || this.gen.regionAt(x, z).rid !== this.gen.regionMap.start)) continue;
```
In `exploreSpawn()`:
- Add `const inStart = (x, z) => this.gen.regionAt(x, z).rid === this.gen.regionMap.start;` after `const clear = …`.
- In each of the three `for (let attempt = 0; attempt < 2000; …)` loops, add `inStart(x, z) &&` to the front of the `if` condition. (`friendlyGround` already checks the region, so the first loop needs no change.)

- [ ] **Step 5: `beginning-city.js`**

At the top, add `import { regionCells } from './region-map.js';` and make sure `hash2` is imported (`grep -n "import" src/world/beginning-city.js`).

Replace the `for (const [minR, maxR, biomeSet, strict] of [ … ]) { … }` block in `planBeginningCity` with:
```js
  // The city stands in the Lv 10–20 region, on its land nearest the camp.
  const map = gen.regionMap;
  const cells = regionCells(map, map.second)
    .map(([x, z]) => [x, z, Math.hypot(x - ax, z - az)])
    .sort((p, q) => p[2] - q[2]);
  for (const strict of [true, false]) {
    for (let i = 0; i < cells.length; i++) {
      const [cx, cz, d] = cells[i];
      if (d < 150) continue;
      const x = Math.round(cx + (hash2(i, 3, gen.seed + 919) - 0.5) * 24);
      const z = Math.round(cz + (hash2(i, 4, gen.seed + 919) - 0.5) * 24);
      if (gen.regionAt(x, z).rid !== map.second) continue;
      if (gen.natural(x, z).water) continue;
      if (flatGround(gen, x, z, strict ? 38 : 20, strict ? 4.5 : 8) === null) continue;
      if (!clearOfAll(x, z, strict)) continue;
      return makeBeginningCity(gen, x, z);
    }
  }
```
Leave the final fallback `return makeBeginningCity(gen, Math.round(ax + 200), Math.round(az - 160));` as it is. Remove `STARTER_BIOMES` and `LOWLAND` from this file's imports if they are now unused.

- [ ] **Step 6: `twelve.js`**

At the top, add `import { regionCells } from './region-map.js';`.

Replace the `regionSpots` generator with one that walks the guardian's top region:
```js
// The spots tried first: points over the farthest region of the guardian's own tier, shuffled by seed.
function* regionSpots(gen, tier) {
  const map = gen.regionMap, r = map.regions.find((q) => q.tier === tier && q.sub === 2);
  if (!r) return;
  const cells = regionCells(map, r.rid), seed = gen.seed + 961;
  const order = cells.map((c, i) => [c, hash2(i, 1, seed)]).sort((a, b) => a[1] - b[1]);
  for (let i = 0; i < Math.min(REGION_TRIES, order.length * 3); i++) {
    const [[x, z]] = order[i % order.length];
    yield [Math.round(x + (hash2(i, 2, seed) - 0.5) * 28), Math.round(z + (hash2(i, 3, seed) - 0.5) * 28)];
  }
}
```
In `planSites`, change
```js
      const tries = harsh && ease < 3 ? regionSpots(gen, harsh) : ringSpots(gen, from, ease >= 3 ? 0 : FIRST_FAR + STEP_FAR * place);
```
to
```js
      const tries = ease < 3 ? regionSpots(gen, biome) : ringSpots(gen, from, ease >= 3 ? 0 : FIRST_FAR + STEP_FAR * place);
```
`harsh` is still used for `landFits`; if it isn't, the linter-free build still runs, so leave it. `biome` here is `MYTHICS[id].biome`, and that equals the tier, because `REGIONS[tier].guardian === id`.

- [ ] **Step 7: Run the tests**

Run: `npx vitest run tests/world-regions.test.js tests/twelve.test.js tests/story.test.js tests/game.test.js`
Expected: `world-regions` PASS. For the others, a failure not in the Task 0 baseline is either:
- a real regression: fix it now; or
- a test that hard-codes geography (a coordinate, the old origin start, or a biome at a spot): list it for Task 10.

- [ ] **Step 8: Commit**

```powershell
git add src/world/camp.js src/game/game.js src/world/beginning-city.js src/world/twelve.js tests/world-regions.test.js
git commit -m "feat(start): spawn, camp, City of Beginning and the Twelve follow the regions"
```

---

### Task 7: The edge of the world

**Files:**
- Modify: `src/game/game.js`: a new method `keepInWorld(dt)`, called from `tick(dt, …)` (line ~7360)
- Test: `tests/world-regions.test.js` (append)

**Interfaces:**
- Consumes: `WORLD_HALF` (import it from `../world/worldgen.js`, which re-exports it).
- Produces: `Game.prototype.keepInWorld(dt)`, plus the module constant `WORLD_EDGE = WORLD_HALF - 96`.

- [ ] **Step 1: Write the failing test**

```js
describe('the edge of the world', () => {
  it('stops the player short of the edge and says so', () => {
    const g = new Game(null, { seed: 11, mode: 'story', difficulty: 'normal' });
    const said = [];
    g.on?.('toast', (e) => said.push(e.text));
    g.player.x = WORLD_HALF + 50; g.player.z = -WORLD_HALF - 50;
    g.keepInWorld(0.1);
    expect(g.player.x).toBeLessThanOrEqual(WORLD_HALF - 96);
    expect(g.player.z).toBeGreaterThanOrEqual(-(WORLD_HALF - 96));
  });
});
```
Check how `Game` emits toasts (`grep -n "  toast(\|  on(" src/game/game.js`). If there is no `on()`, drop that line; the position check is what counts.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/world-regions.test.js -t "edge"`
Expected: FAIL, because `keepInWorld` is not a function.

- [ ] **Step 3: Implement**

Near the other module constants in `game.js`, add `const WORLD_EDGE = WORLD_HALF - 96;`, and add `WORLD_HALF` to the existing import from `'../world/worldgen.js'`.

Add the method to `Game`, next to `move(dx, dz)`:
```js
  // The world ends at sea: past WORLD_EDGE the player (and whatever they ride) is held back.
  keepInWorld(dt) {
    const p = this.player, v = this.vehicle;
    const clamp = (o) => {
      if (!o) return false;
      const x = Math.max(-WORLD_EDGE, Math.min(WORLD_EDGE, o.x)), z = Math.max(-WORLD_EDGE, Math.min(WORLD_EDGE, o.z));
      const moved = x !== o.x || z !== o.z;
      o.x = x; o.z = z;
      return moved;
    };
    const held = clamp(p) | clamp(v);
    this.edgeWarn = Math.max(0, (this.edgeWarn ?? 0) - dt);
    if (held && !this.edgeWarn) {
      this.toast('The sea grows too wild to go on.');
      this.edgeWarn = 6;
    }
  }
```
At the end of `tick(dt, sprinting = false)`, before its final `}` or `return`, add `this.keepInWorld(dt);`. If `tick` returns early in places, put the call at the top of `tick` instead, so it always runs.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/world-regions.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/game/game.js tests/world-regions.test.js
git commit -m "feat(world): a soft edge at the rim of the world"
```

---

### Task 8: New-game flow without the World and Rules steps

**Files:**
- Modify: `src/ui/frontdoor.js`: `STEPS`, `goStep`, `difficultyStep` heading, `summaryStep`, `begin`, the slot line at ~464, imports. **This file has another session's uncommitted changes. Use surgical `Edit`s only.**
- Delete: `src/world/preview.js` (only if `grep -rn "world/preview.js" src` shows no other importer after the edit)
- Test: `tests/ui.test.js` or `tests/setup.test.js` (append)

**Interfaces:**
- Produces: `STEPS = ['Mode', 'Character', 'Difficulty', 'Begin']`. The setup passed to `stashNewGame` is `{ slot, seed, mode, difficulty, rules, character }`, with no `worldType`.

- [ ] **Step 1: Write the failing test**

First check whether `frontdoor.js` can be imported under Vitest (`grep -rn "frontdoor" tests`). If a test already builds the front door, append there:
```js
it('asks only Mode, Character, Difficulty and Begin', async () => {
  const { STEPS } = await import('../src/ui/frontdoor.js');
  expect(STEPS).toEqual(['Mode', 'Character', 'Difficulty', 'Begin']);
});
```
and change `const STEPS = …` to `export const STEPS = …` in step 3. If `frontdoor.js` can't be imported in Node (it touches `document` at import time), skip this test. Use the Task 11 browser check as the verification for this task instead.

- [ ] **Step 2: Run it to verify it fails** (if written)

Run: `npx vitest run tests/<that file> -t "Mode, Character"`
Expected: FAIL.

- [ ] **Step 3: Edit `frontdoor.js`**

1. `const STEPS = ['Mode', 'Character', 'Difficulty', 'World', 'Rules', 'Begin'];` → `export const STEPS = ['Mode', 'Character', 'Difficulty', 'Begin'];`
2. In `goStep`, change the step array to
   `[() => this.modeStep(), () => this.characterStep(), () => this.difficultyStep(), () => this.summaryStep()][n]()`.
3. In `difficultyStep`, change the heading text `'This sets the rules of the world. You can fine-tune every one of them two steps on.'` → `'This sets the rules of the world.'`.
4. Delete the methods `worldStep()`, `drawPreviews(…)` and `rulesStep()` entirely, from the doc comment above each through its closing brace.
5. In `summaryStep`, replace the block from `const world = card('World', 3), map = el('canvas', 'fd-map');` through `world.append(worldRow);` with:
   ```js
       const adv = el('details', 'fd-sum fd-advanced'), seedRow = el('div', 'fd-seed');
       const input = el('input'), label = el('span', '', 'Seed ' + d.seed);
       Object.assign(input, { type: 'text', maxLength: 32, placeholder: 'Type anything for a seed, or leave empty', value: d.seedText, autocomplete: 'off', spellcheck: false });
       input.oninput = () => {
         d.seedText = input.value;
         d.seed = seedFrom(d.seedText);
         label.textContent = 'Seed ' + d.seed;
       };
       seedRow.append(input, button('fd-btn small', 'Reroll', () => {
         d.seedText = input.value = '';
         d.seed = seedFrom('');
         label.textContent = 'Seed ' + d.seed;
       }), label);
       adv.append(el('summary', '', 'Advanced'), seedRow);
       grid.append(adv);
   ```
   (Look at the deleted `worldStep` seed-row code first. If its `oninput` handled an empty box differently, for example "an emptied box goes back to a random one", keep that behaviour.)
6. In `summaryStep`, change `card('Rules · ' + difficultyName(id), id === 'custom' ? 4 : 2)` → `card('Rules · ' + difficultyName(id), 2)`.
7. In `begin()`, remove `worldType: d.worldType, ` from `setup`.
8. In the draft defaults (~line 501), delete `worldType: 'continents',`.
9. In the slot line (~464), change
   `` `${WORLD_TYPES[info.worldType]?.name ?? 'Classic Continents'} · ${MODE_NAMES[info.mode]} · ${difficultyName(info.difficulty)}` ``
   → `` `${MODE_NAMES[info.mode]} · ${difficultyName(info.difficulty)}` ``
10. Imports: change `import { WORLD_TYPES, seedFrom } from '../world/worldtypes.js';` → `import { seedFrom } from '../world/worldtypes.js';`, and delete `import { previewPixels } from '../world/preview.js';`. Then delete `PREVIEW`, `this.previews` and `RULE_FIELDS` if `grep` shows they are now unused in this file.
11. Add a small style for the disclosure in `src/ui/frontdoor.css` (append only):
   ```css
   .fd-advanced summary { cursor: pointer; font-weight: 700; opacity: 0.8; }
   .fd-advanced[open] summary { margin-bottom: 8px; }
   ```

Then `grep -rn "world/preview.js\|previewPixels" src`. If nothing is left, `git rm src/world/preview.js`.

- [ ] **Step 4: Verify**

Run: `npx vitest run tests/ui.test.js tests/setup.test.js`
Expected: PASS, apart from failures in the Task 0 baseline. Also run `npx vite build`. Expected: it builds with no "is not exported" or missing-import errors.

- [ ] **Step 5: Commit**

Stage **only your hunks** of `frontdoor.js`. Another session has uncommitted work in it:
```powershell
git add -p src/ui/frontdoor.js
```
Answer `y` only for hunks that came from this task.
```powershell
git add src/ui/frontdoor.css tests/setup.test.js
git commit -m "feat(newgame): drop the World and Rules steps; seed moves under Advanced"
```
If `frontdoor.css` also has someone else's changes, stage it with `-p` too. If `preview.js` was removed, it's already staged by `git rm`.

---

### Task 9: Old saves travel to a new world

**Files:**
- Create: `src/game/world-migration.js`
- Create: `src/ui/new-world.js`
- Modify:
  - `src/game/game.js`: `GEN_VERSION`, `needsRelocation`, spawn lines ~474-479, mercenary re-placement
  - `src/main.js` lines ~92-95
  - `src/game/cloud-sync.js`: `planSlotSync`
- Test: `tests/world-migration.test.js` (create)

**Interfaces:**
- Produces:
  - `REGION_GEN = 7`
  - `needsNewWorld(save): boolean`: true for a save with a `player` whose `gen < 7`, or with `gen` missing
  - `migrateToNewWorld(save, rand = Math.random): object`: a new save object with `gen: 7`, `migrated: true`, a fresh `seed`, the world-bound fields removed, and the player's position, spawn, bed and checkpoints cleared
  - `confirmNewWorld(): Promise<void>`
  - `planSlotSync` returns `{ action: 'push'|'pull', reason: 'world-version' }` when local and cloud `gen` differ

- [ ] **Step 1: Write the failing tests**

Create `tests/world-migration.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { needsNewWorld, migrateToNewWorld, REGION_GEN } from '../src/game/world-migration.js';
import { planSlotSync } from '../src/game/cloud-sync.js';
import { Game } from '../src/game/game.js';

const oldSave = () => {
  const g = new Game(null, { seed: 4242, mode: 'story', difficulty: 'normal' });
  g.inv.add('stick', 7);
  const s = JSON.parse(JSON.stringify(g.serialize()));
  s.gen = 6; s.worldType = 'isles';
  s.world = { '1,1': 'x' }; s.ground = { '1,1': { h: 2 } }; s.markers = [{ x: 1, z: 1, color: '#fff' }];
  s.player.x = 99; s.player.z = 99; s.player.bed = { x: 1, z: 1 };
  return s;
};

describe('moving an old save to the new world', () => {
  it('knows an old save from a new one', () => {
    expect(REGION_GEN).toBe(7);
    expect(needsNewWorld(oldSave())).toBe(true);
    expect(needsNewWorld({ ...oldSave(), gen: 7 })).toBe(false);
    expect(needsNewWorld(null)).toBe(false);
  });

  it('keeps the hero and leaves the old land behind', () => {
    const before = oldSave(), after = migrateToNewWorld(before, () => 0.25);
    expect(after.gen).toBe(7);
    expect(after.migrated).toBe(true);
    expect(after.seed).not.toBe(before.seed);
    expect(after.inv).toEqual(before.inv);
    expect(after.progress).toEqual(before.progress);
    expect(after.armor).toEqual(before.armor);
    expect(after.coins).toEqual(before.coins);
    expect(after.character).toEqual(before.character);
    for (const k of ['world', 'ground', 'markers', 'camp', 'beginningCity', 'exileCity', 'explored', 'territories', 'raids', 'quests', 'worldType']) {
      expect(after[k], k).toBeUndefined();
    }
    expect(after.player.x).toBeUndefined();
    expect(after.player.spawn).toBeUndefined();
    expect(after.player.bed).toBeUndefined();
    expect(before.world).toBeDefined(); // the original is not changed
  });

  it('wakes the migrated hero in the Lv 1–10 region with their pack', () => {
    const g = new Game(migrateToNewWorld(oldSave(), () => 0.5));
    const r = g.gen.regionAt(Math.floor(g.player.x), Math.floor(g.player.z));
    expect([r.tier, r.min]).toEqual(['meadow', 1]);
    expect(g.inv.count?.('stick') ?? g.inv.slots.filter(Boolean).find((s) => s.id === 'stick')?.n).toBeGreaterThanOrEqual(7);
    expect(g.relocated).toBe(false);
  }, 60000);

  it('lets a newer world version win in cloud sync', () => {
    const local = { seed: 1, gen: 7, day: 1 }, cloud = { data: { seed: 2, gen: 6, day: 9 } };
    expect(planSlotSync({ localSave: local, cloudRow: cloud }).action).toBe('push');
    expect(planSlotSync({ localSave: { ...local, gen: 6 }, cloudRow: { data: { ...cloud.data, gen: 7 } } }).action).toBe('pull');
  });
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run tests/world-migration.test.js`
Expected: FAIL, because the module `world-migration.js` can't be found.

- [ ] **Step 3: Create `src/game/world-migration.js`**

```js
// Worlds made before regions (gen < REGION_GEN) cannot be loaded into the new world. Their hero travels:
// everything they are and carry comes along, and everything tied to the old land stays behind.
export const REGION_GEN = 7;

// save fields that belong to the old land
const LAND_FIELDS = [
  'worldType', 'camp', 'beginningCity', 'exileCity', 'hearts', 'restored', 'world', 'floors', 'roofs', 'upper',
  'torches', 'ground', 'dug', 'livestock', 'markers', 'fortresses', 'fortressLayoutVersion', 'encounters',
  'territories', 'raids', 'disasters', 'law', 'quests', 'worldStory', 'shatteredGround', 'playerFloors',
  'playerRoofs', 'explored', 'rivers', 'landmarks', 'caves', 'roads', 'cliffCastles',
];
// player fields that are places in the old land
const PLAYER_PLACES = ['x', 'y', 'z', 'vy', 'spawn', 'bed', 'lost', 'riding', 'checkpoints', 'checkpointOrder'];

export function needsNewWorld(save) {
  return !!save?.player && !(Number(save.gen) >= REGION_GEN);
}

export function migrateToNewWorld(save, rand = Math.random) {
  const out = JSON.parse(JSON.stringify(save));
  for (const k of LAND_FIELDS) delete out[k];
  for (const k of PLAYER_PLACES) delete out.player[k];
  if (out.twelve) delete out.twelve.sites;
  if (out.dungeons) delete out.dungeons.sites;
  let seed = (rand() * 2 ** 31) | 0;
  if (seed === save.seed) seed = (seed + 1) | 0;
  return { ...out, seed, gen: REGION_GEN, migrated: true };
}
```
Before relying on `twelve.sites` and `dungeons.sites`, check the key names: `grep -n "toJSON() {" -A8 src/game/twelve.js src/game/dungeons.js`. Fix the two `delete` lines to match.

- [ ] **Step 4: Wire `game.js`**

1. `const GEN_VERSION = 6;` → `const GEN_VERSION = 7;`. Also add `import { REGION_GEN } from './world-migration.js';` and, right after the constant: `if (GEN_VERSION !== REGION_GEN) throw new Error('GEN_VERSION and REGION_GEN must match');`.
2. In the constructor, change
   ```js
   this.player.spawn ??= save ? { x: 0, z: 0 } : this.pickSpawn(setup?.mode);
   if (!save) {
   ```
   to
   ```js
   const fresh = !save || save.migrated;
   this.player.spawn ??= fresh ? this.pickSpawn(fresh && save ? save.mode : setup?.mode) : { x: 0, z: 0 };
   if (fresh) {
   ```
3. Right after `this.mercenaries = new Mercenaries(this, save?.mercenaries);`, add:
   ```js
       // a hero come from an old world brings their company, who wake beside them
       if (save?.migrated) {
         this.mercenaries.roster?.forEach((h, i) => { h.x = this.player.spawn.x + 2 + (i % 4); h.z = this.player.spawn.z + 2 + ((i / 4) | 0); });
         this.vehicles.forEach((v, i) => { v.x = this.player.spawn.x - 4 - i * 4; v.z = this.player.spawn.z + 3; v.y = undefined; });
       }
   ```
   Known limitation: boats and submarines are put on land beside the spawn. Note this in the commit message. The phase 2 or 3 plan can move them to the nearest coast.
4. `serialize()` must not write `migrated` back. It doesn't today, because it lists its fields explicitly. Check that with `grep -n "migrated" src/game/game.js`.

- [ ] **Step 5: Create `src/ui/new-world.js`**

```js
import { navigatePanel } from './controllers.js';

// Shown once, before an old world loads: the land has changed for good, and the hero travels to a new one.
export function confirmNewWorld() {
  const dialog = document.createElement('dialog');
  dialog.className = 'relocation';
  dialog.innerHTML = `<h1>The world has changed</h1>
    <p>Your hero travels to a new land, keeping level, skills, gear and pack. Buildings, map progress and quests in progress stay behind.</p>
    <div class="row-buttons"><button data-travel>Travel</button></div>`;
  document.body.append(dialog);
  dialog.addEventListener('cancel', (e) => e.preventDefault());
  dialog.showModal();
  const go = dialog.querySelector('[data-travel]');
  go.focus();
  let frame, previous = [];
  const poll = () => {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard');
    const pressed = pad?.buttons.map((b) => b.pressed) ?? [];
    if (pressed[0] && !previous[0]) navigatePanel(dialog, 0, 0, true);
    previous = pressed;
    frame = requestAnimationFrame(poll);
  };
  frame = requestAnimationFrame(poll);
  return new Promise((resolve) => {
    go.onclick = () => {
      cancelAnimationFrame(frame);
      dialog.close();
      dialog.remove();
      resolve();
    };
  });
}
```

- [ ] **Step 6: Wire `main.js`**

Replace
```js
const save = loadSave();
if (needsRelocation(save)) await confirmRelocation(save);
```
with
```js
let save = loadSave();
if (needsNewWorld(save)) {
  await confirmNewWorld();
  save = migrateToNewWorld(save);
} else if (needsRelocation(save)) await confirmRelocation(save);
```
and add the imports:
```js
import { needsNewWorld, migrateToNewWorld } from './game/world-migration.js';
import { confirmNewWorld } from './ui/new-world.js';
```
Then find where the game is first written back to storage (`grep -n "writeSave(game" src/main.js`). Right after `const game = new Game(…)`, if there isn't already an immediate save, add `if (save?.migrated) writeSave(game);`, so the dialog never shows again.

- [ ] **Step 7: Wire `cloud-sync.js`**

In `planSlotSync`, directly before `if (localSave.seed !== cloudRow.data.seed) {`, add:
```js
  const lg = Number(localSave.gen) || 0, cg = Number(cloudRow.data.gen) || 0;
  if (lg !== cg) return { action: lg > cg ? 'push' : 'pull', reason: 'world-version', localMs, cloudMs };
```

- [ ] **Step 8: Run the tests**

Run: `npx vitest run tests/world-migration.test.js tests/save.test.js tests/game.test.js`
Expected: `world-migration` PASS. For `save.test.js` and `game.test.js`, a test that loads a hand-built save with `gen: 6` and expects relocation now gets the new-world path. Update its fixture to `gen: 7` when the test is about something else. If it is specifically about relocation, keep it by setting `gen: 7` and changing a field that triggers relocation; if none exists, note it for Task 10.

- [ ] **Step 9: Commit**

```powershell
git add src/game/world-migration.js src/ui/new-world.js src/game/game.js src/main.js src/game/cloud-sync.js tests/world-migration.test.js
git commit -m "feat(save): old worlds send their hero to a new region world" -m "Known limit: owned boats are placed on land beside the new spawn."
```

---

### Task 10: Triage the rest of the suite

**Files:** whichever tests fail and are not in the Task 0 baseline.

- [ ] **Step 1: Full run**

Stop any dev server first. Then:
```powershell
npx vitest run 2>&1 | Tee-Object -FilePath "$env:TEMP\phase1-vitest.txt" | Select-String -Pattern "FAIL|Test Files|Tests "
```

- [ ] **Step 2: Sort every new failure into one of three cases**

- **Geography fixture.** The test uses fixed coordinates, the old origin start, `frostCentre` at about 4300 tiles, or "meadow at (x, z)". Fix the *test*: find a spot that fits through the world itself, for example `gen.startRegion.x/z` or `gen.regionMap.regions.find(r => r.tier === 'sand')`. Keep what the test asserts about behaviour; change only where it looks.
- **Real regression.** Behaviour broke, for example a quest that assumed `heatCentre` was 4300 out. Fix the source and add a line to the commit message.
- **Flake.** It passes when re-run alone. Leave it, and list it in the final report.

- [ ] **Step 3: Re-run until no new failures remain, then commit**

```powershell
git add <each fixed test or source file by name>
git commit -m "test: move geography fixtures onto the region world"
```

---

### Task 11: See it in the game

**Files:** none (verification only).

- [ ] **Step 1: Start a preview on a fresh hostname**

Use the Browser pane: `preview_start` with the project's dev config. Then navigate to a never-used `*.localhost` name on that port, for example `http://regions1.localhost:<port>/`. Saves from other builds crash a reused host.

- [ ] **Step 2: Check the new game and the start**

1. Click New game. The steps read Mode, Character, Difficulty, Begin. Begin has an "Advanced" disclosure with the seed.
2. Begin a Story world. Run `window.game?.gen.regionAt(Math.floor(game.player.x), Math.floor(game.player.z))` in `javascript_tool`. Find the right global with `Object.keys(window)` if `game` isn't one. Expected: `tier: 'meadow', min: 1, cap: 10` and a pool name such as "Greenhollow".
3. Open the big map. The whole world fits, there is sea at the rim, and nothing errors in the console. Tier colours still follow biome: that's phase 3.
4. Take a screenshot of the start area and of the map to show the user.

- [ ] **Step 3: Check migration**

In a second never-used `*.localhost` name, use `javascript_tool` to write a fixture `gen: 6` save into the active slot's storage key (look at `save.js` `loadSave` for the key), then reload. Expected:
- The "The world has changed" dialog shows. Travel loads a new world in the Lv 1–10 region with the fixture's items.
- After a reload, there is no dialog.

- [ ] **Step 4: Report**

Tell the user:
- what was checked
- which tests fail and that they were already failing at baseline
- the boat limitation
- that region borders and names show on the map only in phase 3

Do not claim anything you didn't see.

---

## Changes made during execution (2026-12-02)

- **Sea-world layout** (user request mid-plan): `continent()` now reads `layLands(seed)` in
  `worldgen.js`. That gives a mainland with peninsulas, up to 11 big islands, a starter island kept
  apart by a channel of sea, and islets. `buildRegionMap(seed, isLand, rough, home)` gained `rough`
  (mountain country, which the start avoids) and `home`. With `home`, the starter island always holds
  at least two regions, and the start and the Lv 10–20 region are chosen on it. Region distance now
  crosses the sea at 1.35× cost. The far twelve split into two far-apart groups: the more northern is
  frozen.
- **Gentle start:** mountains sink to hills toward the heart of meadow and blossom regions
  (`TAME`, `tameAt`, `borderDepth` in `worldgen.js`).
- **City of Beginning:** placed on open meadow when it can be.
- **Velaris:** `planExileCity` searches mountain regions first, then canyon, then sand.
- **Migration:** mercenary roster positions and active hunters are dropped. Warband allies and
  vehicles are placed beside the new spawn.
