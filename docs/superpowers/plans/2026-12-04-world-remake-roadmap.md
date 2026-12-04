# World Remake II: Houses, Placement, Interiors, Approach and Towers (Roadmap)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Load `emberglade-buildings`, `emberglade-villages` and `emberglade-castles` before any task.

**Goal:** Turn every Emberglade village and castle into a place that reads like the user's Minecraft references. That means:
- unique house designs, placed the way a real village grows;
- furnished rooms;
- a switchback castle approach and a lake tower;
- a castle skyline.

**Architecture:** This is a roadmap of ten phases, and each one ships on its own. Phase 1 is written out task by task below. Every later phase gets its own step-by-step plan when it starts, because each is a separate system:
- house kit;
- house types;
- interiors;
- placement;
- terrain;
- castle approach;
- castle walls;
- fortress stages;
- region towns;
- people.

Everything builds on `Plan`, `timberHouse`, `roofOver` and `roundTower` in `src/world/structures.js`. New house types and interiors move into new files, so `structures.js` (1255 lines) stops growing.

**Tech Stack:**
- Plain ES modules.
- three.js through `Vox` voxel models (`src/render/homestead.js`, `src/render/models.js`).
- Vitest tests in `tests/`.
- Vite dev server.

## Global Constraints

- **Determinism.** Every roll comes from the seed (`rand`, `hash2`), and never from `Math.random`.
  - Never add or remove a `rand()` call inside `village()` or `castle()`. Roll new choices with `hash2(x, z, salt)`, using a fresh salt (the last used was 655). Otherwise every later roll in the village shifts.
- **Fixed anchors don't move:**
  - `GUILD_BOARD`, `VILLAGE_GUILD_MASTER` and `CASTLE_LOOKOUT`;
  - the royal hoard;
  - the inner quarters' guild hall, inn and chapel boxes;
  - `castleTowers` and `castleWallPosts`;
  - the tower at castle (12, 12), which stays at `INNER_TOWER` with its spire;
  - the inner wall battlement at level 7;
  - the outer wall's `up[5]` wall and `up[6]` battlement.
- **Pieces.**
  - Never rename an existing piece or roof id. Add new ones.
  - Every `obj` must be in `OBJECTS`. Every floor must be an `ITEMS` floor, and every roof must resolve through `roofItem()` to an `ITEMS` roof.
  - A new piece touches up to six places: `OBJECTS`, its model, its item and recipe, `routines.js` `KINDS`, `render/distant.js` and `render/piece-outline.js`. Search `planter` across `src` and match every hit.
- **Size budget.**
  - Wall pieces are 4 × 6 × 4 voxels at 0.25 (`ysize` 0.25). Fittings are 8 voxels across at 0.125.
  - Planning 14 settlements (`settlementsNear(0, 0, 3000)` for seeds 7 to 9) must not get slower by more than 15%. Measure the fastest of three runs, before and after.
- **Night look.**
  - Any new glazed piece gets a pane model that `render/chunks.js` merges into the glass mesh (`window_glass` is the pattern).
  - Lights use `lantern` or `lamp` fire lights, which are pooled near the player. Never light windows with fire lights.
- **Tests run** from PowerShell at `D:\`, never Git Bash `/d/`.
  - Suites that read plans: `homestead`, `castle-gate`, `castle-defences`, `settled-memo`, `roads`, `guild`, `garrison`, `attack-villagers`, `npc-dialogue`, `raids` and `story`.
  - Nine tests already fail on clean HEAD 81bb978 (listed in memory `baseline-test-worktrees`), and settlement-planning tests time out under load. Rerun a failure alone before blaming a change.
- **The working tree is shared.** Make surgical edits, keep CRLF endings, stage nothing ahead of time, and commit with explicit paths right away.
- **Look at it in the game every phase:**
  - on `dev-second` (port 5183), on a never-used `*.localhost` name, with `?play`;
  - from the street at a 3/4 view, from the close follow camera, at night, and inside.

---

## What is missing (the inventory)

What the code has today was checked on 2026-12-04 against `main` at c9fe8e0.

### Houses: unique designs

| Missing | Reference | Today | Phase |
|---|---|---|---|
| Gable trim (bargeboards) that flick up at the tip | Cozy Winter House, every Castle Village house | Roofs end in a plain fill | 1 |
| Dormers and cross gables that break the roof | Cozy Winter House (two dormers with flower boxes) | One unbroken ridge per house | 1 (dormers), 2 (cross gables) |
| Chimney cap, and smoke when someone is home | Cozy Winter House | Bare `stone_wall` stack, no smoke | 1 (cap), 3 (smoke) |
| Brackets under jettied storeys | Castle Village timber houses | Jetty exists, with nothing under it | 1 |
| Bracketed wall lanterns between the upper windows | Winter house at night | Only door and street lanterns | 1 |
| **Cozy cottage**: gold planks, red window frames, snow trim, two dormers, cross gable over the door | Cozy Winter House | No archetype; every house is one `timberHouse` box | 2 |
| **Tower house / grain silo**: tall and narrow, stone base, timber-and-plaster body with braces, hoist beam with a hanging lantern | Grain Silo, Day 10 Village | None | 2 |
| **Windmill farmhouse**: timber mill tower with turning sails, plus a lower farmhouse wing | Day 9 Castle Village, Day 2 | None | 2 |
| **Fortified manor**: stone hall with a steep roof and dormers, four crenellated corner turrets, entrance tower, on its own terrace | top-left of the creator grid | None | 2 (also castle stage 1–2 in phase 8) |
| Log cottage with two chimneys, stucco house with an outside stair, shop with a striped awning, stable | the first creator grid | None | 2 |
| Wing masses: several blocks, each with its own roof | Day 9 farmhouse | One mass per house | 2 |
| Region palettes by biome (winter, pine, sand, blossom, autumn) | all of the above | `VILLAGE_STYLES` picked at random, not by biome | 2 |

### Interiors

| Missing | Reference | Today | Phase |
|---|---|---|---|
| Rooms with a job: hallway, kitchen, living, dining, bedrooms, bath, attic library or storage | interior collage | The same 12 pieces in every house: bed, cabinet, shelf, table, chair, lamp, chest | 3 |
| Furniture: rug, painting, counter, stove, sink, tub, sofa or bench, hanging lantern, barrel, crate, potted plant, candles, armour stand | interior collage | Only bed, chest, table, chair, shelf, cabinet, lamp and lantern exist | 3 |
| Floor by room: wood, chequered stone kitchen, rugs | interior collage | Ground floor uses the style's floor, upper floors `wood_floor` | 3 |
| Tavern ground floor, shop counters, barn hay and stalls | anime-world trailer, farm reel | Inn has one banner and lanterns; barn has chests and a workbench | 3 |
| Round library great hall in a keep | Black Clover mod | `KEEPS.hall` is tables and chairs | 3 |
| Chimney smoke and lived-in signs | winter house | None | 3 |

### Placement: how a village is laid out

| Missing | Reference | Today | Phase |
|---|---|---|---|
| Lanes that curve and branch off the boulevards; houses face their lane | Castle Village Day 2 and 8 | Outer plots on a 14-tile grid, all square to the axes | 4 |
| Plot sizes, setbacks and orientations that vary; front gardens | all village reels | Every outer house is 9 × 7 and centred on its grid point | 4 |
| Farm district: a row of fenced plots along a road, each with the farmer's bed and work block by its gate, rows facing across the road | kyunnn210 farm reel | Single fields scattered on the grid | 4 |
| Garden plots beside cottages: small fenced bed, barrel, composter | Day 9 | None | 4 |
| Landmarks closing each street: windmill on high open ground, silo by the fields, manor at the top | Day 9, Day 10 | Boulevards run straight to the wall gate | 4 |
| Tree species, rotation and size rolled per tile | viewer tip, Day 2 | Trees all face one way at one size | 4 |
| No two neighbouring houses alike | skill rule 10 | Rolls can repeat side by side | 4 |

### Ground: terraces, walls and water

| Missing | Reference | Today | Phase |
|---|---|---|---|
| Villages that keep the slope: platforms stepped in half tiles | Day 2, top-left manor on terraced hills | Every shape except `mountain_merge` is flat at `st.h` | 5 |
| Retaining walls: curved, buttress piers every 2–3 tiles, mixed mossy and cracked stone, parapet or hedge on top, stepping down | Day 2, Day 6 | None | 5 |
| Ponds: irregular, one tile deep, stone coping, dock, reeds, lily pads, a lantern at the dock | Day 6 starter pond | Settled tiles are forced dry (`worldgen.js:314` sets `water: false`) | 5 |
| Terraced crop bands along the contour, flowers on the edges, stairs between levels, lanterns on fence posts | Day 2, Day 10 | Flat 7 × 5 fields of one crop | 5 |
| Pergolas and trellis arches over field paths | Day 9 | None | 5 |
| Flower meadows in front of houses | Day 10 | Flowers only along boulevard edges | 5 |

### Castle approach and the lake tower (the Day 6 picture)

| Missing | Reference | Today | Phase |
|---|---|---|---|
| Switchback stair with landings at each turn | Day 6 | One straight flight of 20 steps along the outer wall (`structures.js:892`) | 6 |
| Retaining wall and battlemented parapet on the downhill side of every run | Day 6 | Bare ground beside the steps | 6 |
| Lanterns at every landing, mixed paving | Day 6 | A lantern every fifth step | 6 |
| Lake tower: square, corner buttresses that widen at the base, shuttered windows, corbelled gallery, glowing lantern room, steep slate pyramid roof with a finial, beside a pond | Day 6 | Only the coastal `lighthouse` and the `ruin` landmarks | 6 |

### Castle walls and skyline (Day 8 and Day 9)

| Missing | Reference | Today | Phase |
|---|---|---|---|
| Buttress ribs, sloped wall base, cross loops, blind arches | Day 9, Stark | Corbel band and arrow loops only | 7 |
| Tall flared spires in dark brown | Day 8, Day 9 | Cones of radius 1–3 in slate, red and teal | 7 |
| A ring of spired round towers around the inner court | Day 8 (top view) | Square inner curtain with six towers | 7 |
| Great-tower braziers, tall pointed keep windows that glow | Stark | One crowned tower with a campfire | 7 |

### Fortresses, region towns and people

| Missing | Reference | Today | Phase |
|---|---|---|---|
| Castle stage ladder (tower house → crowned citadel) mapped to the six fortress tiers | Bigger and Bigger Castle | Fortress tiers reuse one layout family | 8 |
| Snow towns, desert towns, harbour, blossom towns, market street | anime-world trailer, winter night | Villages settle only on lowland, never where `frost > 0` or `heat > 0` (`settleAt`) | 9 |
| More villagers with real work: farmers per plot, cook, shopkeeper, miller, stable hand | "add more NPCs" comment | Routines read the plan's objects, and only a few kinds exist | 10 |

---

## Cross-cutting: saves made before a layout change (decide before phase 2)

Player edits in a settlement are kept per tile as overlays (`over`, `floors`, `roofs`, `upper` in `src/world/worldstate.js`) and laid on top of whatever the generator builds. When a village's layout changes, an old save's overlays land on the new buildings. For example, a broken wall becomes a hole in a different house. Pick one before Phase 2 ships:

1. **Layout version.** Store `SETTLEMENT_LAYOUT_VERSION` in the save, as `DUNGEON_LAYOUT_VERSION` already does (`game.js:485`). When a save is older, drop the overlays that sit on tiles the new plan builds on, and keep player-built pieces on tiles the new plan leaves empty. Bump `SAVE_VERSION` with a migration (memory `save-versioning`).
2. **Accept the drift.** Note it in the release notes.

Recommended: option 1. Phase 1 changes only roof ids and adds pieces on existing cells, so it needs neither.

---

## Phase 1: the house kit (written out in full)

Every later house type is built from these pieces. Each task ships alone.

**Files:**
- Modify: `src/world/castle-roofs.js` (new roof shapes)
- Modify: `src/world/structures.js` (`roofOver` trim, `timberHouse` dormers, cap, brackets, wall lanterns)
- Modify: `src/render/homestead.js` (models)
- Modify: `src/render/chunks.js` (dormer panes, wall lantern light, `FILLS_TILE`)
- Modify: `src/world/objects.js` (new pieces)
- Modify: `src/game/crafting.js` (a distinct recipe for each new roof shape)
- Modify: `src/game/routines.js` (keep new decoration out of the furniture kinds)
- Create: `tests/house-kit.test.js`

Roof shapes flow into `ITEMS` (`items.js:19`) automatically through `ROOF_COURSES`. Their recipes (`crafting.js:42`) need the per-shape extras from Task 1, Step 3.

### Task 1: Trimmed gable ends

**Interfaces:**
- Produces:
  - roof shapes `gable_l`, `gable_r` (tiers 0–4) and `ridge_end` (tiers 0–5) for every material, with ids `<mat>_gable_l_<tier>`, `<mat>_gable_r_<tier>` and `<mat>_ridge_end_<tier>`;
  - `roofOver(plan, x0, x1, z0, z1, level, mat, ridge = null, trim = false)`.

- [ ] **Step 1: Write the failing test** in `tests/house-kit.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { Worldgen } from '../src/world/worldgen.js';
import { OBJECTS } from '../src/world/objects.js';
import { ITEMS } from '../src/game/items.js';
import { ROOF_COURSES, roofItem } from '../src/world/castle-roofs.js';

const villages = (seed = 7, n = 4) => new Worldgen(seed).settlementsNear(0, 0, 3000).filter((s) => s.kind === 'village').slice(0, n);
const everyCell = function* (st) {
  for (const [key, c] of st.cells) {
    yield [key, 0, c];
    for (const [l, u] of Object.entries(c.up ?? {})) if (u) yield [key, Number(l), u];
  }
};
const count = (st, test) => { let n = 0; for (const [, l, c] of everyCell(st)) if (test(c, l)) n++; return n; };

describe('house kit: trimmed gables', () => {
  it('offers a left and right gable end and a ridge end in every roof material', () => {
    for (const mat of ['castle', 'clay', 'shingle']) {
      expect(ROOF_COURSES.some((r) => r.id === mat + '_gable_l_1')).toBe(true);
      expect(ROOF_COURSES.some((r) => r.id === mat + '_gable_r_1')).toBe(true);
      expect(ROOF_COURSES.some((r) => r.id === mat + '_ridge_end_5')).toBe(true);
      expect(ITEMS[mat + '_gable_l_1']?.roof).toBeTruthy();
    }
  });

  it('trims both gable ends of house roofs, and every piece is real', () => {
    for (const st of villages()) {
      for (const [, , c] of everyCell(st)) {
        if (c.obj) expect(OBJECTS[c.obj.t], c.obj.t).toBeTruthy();
        if (c.roof) expect(ITEMS[roofItem(c.roof)]?.roof, c.roof).toBeTruthy();
      }
      const left = count(st, (c) => c.roof?.includes('_gable_l_'));
      const right = count(st, (c) => c.roof?.includes('_gable_r_'));
      expect(left).toBeGreaterThan(20);
      // a chimney or a neighbour can take a gable cell, so the two sides are close, not equal
      expect(Math.abs(left - right)).toBeLessThan(left * 0.2);
    }
  });
});
```

- [ ] **Step 2: Run it and see it fail.**
  Run: `npx vitest run tests/house-kit.test.js`
  Expected: FAIL. `ROOF_COURSES` has no `_gable_l_` ids.

- [ ] **Step 3: Add the shapes** in `src/world/castle-roofs.js`. Replace the `ROOF_COURSES` builder:

```js
const SHAPES_BELOW_TOP = ['slope', 'corner', 'ridge', 'peak', 'gable_l', 'gable_r', 'ridge_end'];
const SHAPES_AT_TOP = ['ridge', 'peak', 'ridge_end'];
const SHAPE_NAMES = { gable_l: 'gable end (left)', gable_r: 'gable end (right)', ridge_end: 'ridge end' };
export const ROOF_COURSES = ROOF_MATERIALS.flatMap(({ key, name: material }) => TIERS.flatMap((course, tier) =>
  (tier === ROOF_TOP ? SHAPES_AT_TOP : SHAPES_BELOW_TOP).map(shape => ({
    id: key + '_' + shape + '_' + tier, shape, tier, material: key,
    name: course + ' ' + material + ' ' + (SHAPE_NAMES[shape] ?? shape),
  }))
));
```

  Give every new shape its own recipe in `src/game/crafting.js:42`. Today the extra ingredient comes from `{ slope: 'stick', corner: 'wood', ridge: 'stone', peak: 'coal' }[shape]`, which gives `undefined` for a new shape.
  - `tests/homestead.test.js:1931` ("makes each slate shape from its own workbench recipe") needs every course's recipe to match only itself.
  - So the extras become lists, unique per shape. The largest recipe, a tier-5 ridge end, still fits the 9-slot grid (6 + 1 + 2).

```js
const ROOF_EXTRA = {
  slope: ['stick'], corner: ['wood'], ridge: ['stone'], peak: ['coal'],
  gable_l: ['stick', 'stick'], gable_r: ['stick', 'wood'], ridge_end: ['stone', 'stick'], dormer: ['stick', 'coal'],
};
  ...ROOF_COURSES.map(({ id, shape, tier, material }) => ({
    out: id, n: 4, station: 'workbench',
    shapeless: [...Array(tier + 1).fill(ROOF_MATERIALS.find((m) => m.key === material).floor), 'fiber', ...ROOF_EXTRA[shape]],
  })),
```

  Then run `npx vitest run tests/homestead.test.js -t "slate shape"` and expect a pass.

- [ ] **Step 4: Lay the trim** in `roofOver` (`src/world/structures.js:108`). Add a `trim = false` parameter. After a piece is chosen for a cell, and before `plan.level(x, z, level).roof = piece`, swap it when the cell is on a gable end.
  - Rotation is 0 for +x, 1 for +z, 2 for -x and 3 for -z.
  - A slope's local -x side is world -x at turn 0, -z at turn 1, +x at turn 2 and +z at turn 3.

```js
    if (trim && ridge) {
      const end = alongX ? (x === x0 ? -1 : x === x1 ? 1 : 0) : (z === z0 ? -1 : z === z1 ? 1 : 0);
      if (end) {
        const [base, turn = '0'] = piece.split('@');
        const t = Number(turn);
        const leftSide = (end < 0) === (t === (alongX ? 0 : 3)); // local -x is world -x at turn 0, -z at turn 3
        if (base.includes('_slope_')) piece = turnedRoof(base.replace('_slope_', leftSide ? '_gable_l_' : '_gable_r_'), t);
        else if (base.includes('_ridge_')) piece = turnedRoof(base.replace('_ridge_', '_ridge_end_'), end < 0 ? (alongX ? 0 : 1) : (alongX ? 2 : 3));
      }
    }
```

  In `timberHouse`, call `roofOver(..., style.roof, ridgeAxis, true)`. Leave `well`, the castles and every other caller untrimmed.

- [ ] **Step 5: Model the trim** in `src/render/homestead.js`, in the `ROOF_COURSES` loop (line 83).
  - Add a trim colour as a third entry of each `ROOF_LOOK` row: `castle` 0x2f3440, `clay` 0xe9dcc4, `shingle` 0x3b2a1e.
  - Build the new shapes as a slope (or ridge) plus a raised edge column that stands one voxel proud. The eave voxel flicks down by one.

```js
    const [tile, fill, trim] = ROOF_LOOK[material];
    const isGable = shape === 'gable_l' || shape === 'gable_r', isRidgeEnd = shape === 'ridge_end';
    const edgeX = shape === 'gable_r' ? 3 : 0;
    for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) {
      const ridge = Math.min(z, 3 - z);
      const rise = shape === 'slope' || isGable ? z : shape === 'corner' ? Math.min(x, z)
        : shape === 'ridge' || isRidgeEnd ? ridge : Math.min(x, 3 - x, ridge);
      const top = tier * 4 + rise;
      v.box(x, 0, z, x, top, z, fill).set(x, top, z, tile);
      if ((isGable && x === edgeX) || (isRidgeEnd && x === 0)) v.set(x, top + 1, z, trim);
    }
    if (isGable) v.set(edgeX, Math.max(0, tier * 4 - 1), 0, trim); // the flick at the eave
```

- [ ] **Step 6: Run the tests.**
  Run: `npx vitest run tests/house-kit.test.js tests/homestead.test.js`
  Expected: PASS. A `homestead` test that fails here must also fail on clean HEAD (memory `baseline-test-worktrees`).

- [ ] **Step 7: Look in the game.** Open an octagon village, for example near (522, -2601) on seed 7. Check that:
  - both gable ends of every house show a dark edge;
  - the edge is on the outside face;
  - each eave has its flick.
  If an edge shows on the inner face, swap the side rule to `(end < 0) !== (t < 2)` and look again.

- [ ] **Step 8: Commit.**

```bash
git add -- src/world/castle-roofs.js src/game/crafting.js src/world/structures.js src/render/homestead.js tests/house-kit.test.js
git commit -m "feat: trim the gable ends of every house roof" -- src/world/castle-roofs.js src/game/crafting.js src/world/structures.js src/render/homestead.js tests/house-kit.test.js
```

### Task 2: Dormers

**Interfaces:**
- Consumes: Task 1's `roofOver(..., trim)` and its turned-roof ids.
- Produces:
  - roof shape `dormer` (tiers 1–3), id `<mat>_dormer_<tier>`;
  - pane model `dormer_glass`;
  - `timberHouse({ dormers })`, which defaults to `w >= 7 && storeys >= 2 && !hollow`.

- [ ] **Step 1: Failing test** (append to `tests/house-kit.test.js`):

```js
describe('house kit: dormers', () => {
  it('breaks the street side of the roof with dormers on wide houses', () => {
    for (const st of villages()) expect(count(st, (c) => c.roof?.includes('_dormer_'))).toBeGreaterThan(6);
  });
});
```

- [ ] **Step 2: Run it.** Expected: FAIL, with 0 dormers.
- [ ] **Step 3: Add the shape.**
  - Add `'dormer'` to `SHAPES_BELOW_TOP`.
  - Filter it to tiers 1–3 with `.filter((shape) => shape !== 'dormer' || (tier >= 1 && tier <= 3))`.
  - In `SHAPE_NAMES`, map it to `'dormer'`.
- [ ] **Step 4: Place the dormers** in `timberHouse`, after `roofOver`. On a house whose ridge runs across the front, the first course above the front eave is the row `v = fvTop`, its slope turned toward the street.

```js
  const wantDormers = dormers ?? (w >= 7 && storeys >= 2 && !hollow);
  if (wantDormers && !gableFront) {
    for (const u of [mid - 2, mid + 2]) {
      const c = cell(u, fvTop, top);
      if (c.roof?.includes('_slope_1')) c.roof = c.roof.replace('_slope_1', '_dormer_1');
    }
  }
```

  Add `dormers = null` to `timberHouse`'s destructured options.
- [ ] **Step 5: Model it** in `homestead.js`.
  - Start from the slope course.
  - Add a box that stands out of the slope: 2 voxels wide by 3 high at the 0.25 grid, its face flush with the eave side, a frame in the trim colour, and a two-voxel gable cap.
  - Build `dormer_glass` the way `window_glass` is built (`center: false, jitter: 0`): one pane set into the dormer face.
- [ ] **Step 6: Make it glow.** In `render/chunks.js`, where roof pieces are merged, push `{ m: M.get('dormer_glass'), x, y, z, rot: roofTurn(roof) }` into `panes[level]` for every roof id containing `_dormer_`. Use the same storey index the roof uses.
- [ ] **Step 7: Check it.** Run `npx vitest run tests/house-kit.test.js` and expect PASS. In the game, check that the dormers show by day, and that their panes glow with the windows at night.
- [ ] **Step 8: Commit** `src/world/castle-roofs.js`, `src/game/crafting.js`, `src/world/structures.js`, `src/render/homestead.js`, `src/render/chunks.js` and `tests/house-kit.test.js`, with the message `feat: dormers on the street side of wide house roofs`.

### Task 3: Chimney caps

**Interfaces:**
- Produces: object `chimney_cap` (`item: 'stone_wall'`, a block, in `FILLS_TILE`), and its model.

- [ ] **Step 1: Failing test:**

```js
describe('house kit: chimney caps', () => {
  it('caps every chimney stack', () => {
    for (const st of villages()) expect(count(st, (c) => c.obj?.t === 'chimney_cap')).toBeGreaterThan(4);
  });
});
```

- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Add the piece.**
  - In `OBJECTS` (`src/world/objects.js`, beside `corbel_wall`): `chimney_cap: { name: 'Chimney cap', block: true, hp: 3, tool: null, pickR: 0.75, item: 'stone_wall' }`.
  - Add `'chimney_cap'` to `FILLS_TILE` in `render/chunks.js`.
- [ ] **Step 4: Place it.** In `timberHouse`'s chimney loop, the last level gets the cap:

```js
    const stackTop = top + Math.ceil((Math.floor((span - 1) / 2) + 1.5) / STOREY_TILES);
    for (let l = 0; l <= stackTop; l++) {
      const c = cell(cu, cv, l);
      c.obj = placed(l === stackTop ? 'chimney_cap' : 'stone_wall');
      if (!l) c.floor = 'stone_floor';
    }
```

- [ ] **Step 5: Model it** in `homestead.js`:
  - a 4 × 6 × 4 stone body in the mixed greys (`GRAYS` pattern);
  - a one-voxel corbelled ring at y 4;
  - a dark flue square at the top centre;
  - two brick-red voxels on the cap.
- [ ] **Step 6: Check it.** Run `tests/house-kit.test.js` and `tests/homestead.test.js`. In the game, check that each stack ends in a cap above the ridge.
- [ ] **Step 7: Commit**, with the message `feat: cap every chimney stack`.

### Task 4: Jetty brackets

**Interfaces:**
- Produces: object `timber_wall_jetty` (`item: 'timber_wall'`, in `FILLS_TILE`).

- [ ] **Step 1: Failing test:**

```js
describe('house kit: jetty brackets', () => {
  it('carries every jettied storey on brackets', () => {
    for (const st of villages()) expect(count(st, (c, l) => l === 1 && c.obj?.t === 'timber_wall_jetty')).toBeGreaterThan(10);
  });
});
```

- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Place the brackets.** In `timberHouse`'s wall loop, replace the wall id choice:

```js
      const wallId = l ? (jut && l === 1 && v === fv && style.upper === 'timber_wall' ? 'timber_wall_jetty' : style.upper) : style.base;
      plan.put(x, z, l, placed(bay ? 'window' : wallId, bay ? { rotation: facing(...out) } : {}), l ? null : style.floor);
```

  `timber_wall_jetty` must face the street, so give it `rotation: facing(...dirV)` in the same `placed` call.
- [ ] **Step 4: Model it.**
  - Use the `timber_wall` model, plus two curved beam brackets that hang 3 voxels below `y = 0` on the street face. A model may reach outside its tile, as the shutters do.
  - Add it to `OBJECTS` beside `timber_wall`, with the same fields and the name `'Jettied timber wall'`.
  - Add it to `FILLS_TILE`.
- [ ] **Step 5: Check the culling.** `mergeModels`' `hiddenQuads` must not hide the brackets. Look from street level under a jetty. If the brackets are culled, exempt `timber_wall_jetty` in `chunks.js`' cover test, the way `battlement` is special-cased in `coverOf`.
- [ ] **Step 6: Run the tests and commit**, with the message `feat: brackets under jettied storeys`.

### Task 5: Bracketed wall lanterns

**Interfaces:**
- Produces: object `wall_lantern` (`item: 'lantern'`). It counts as a fire light in `render/chunks.js` wherever `lantern` does.

- [ ] **Step 1: Failing test:**

```js
describe('house kit: wall lanterns', () => {
  it('hangs lanterns between the upper street windows', () => {
    for (const st of villages()) expect(count(st, (c, l) => l === 1 && c.obj?.t === 'wall_lantern')).toBeGreaterThan(6);
  });
});
```

- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Place the lanterns.** In `timberHouse`'s wall loop, after the planter block:

```js
      if (l === 1 && !bay && v === fv && !edgeU && along % 4 === 0 && !hollow) {
        const lamp = cell(u, fv + 1, l);
        if (!lamp.obj) lamp.obj = placed('wall_lantern', { rotation: facing(...dirV) });
      }
```

- [ ] **Step 4: Model it and light it.**
  - Model: an iron bracket out of the back of the tile, at fitting size 0.125, carrying a hanging lantern body with the `lantern` model's glass and flame colours.
  - Collect `wall_lantern` beside `lantern` for `c.fires` in `render/chunks.js`.
  - Add it to `OBJECTS` (`{ ...placed('Wall lantern', 0.3), item: 'lantern' }`).
  - Leave it out of every `KINDS` entry in `routines.js`, so villagers ignore it.
- [ ] **Step 5: Check it.** Run the tests. Look in the game at night: the upper fronts should carry warm points of light.
- [ ] **Step 6: Commit**, with the message `feat: bracketed lanterns between upper windows`.

### Task 6: Phase 1 check and skill update

- [ ] Run the plan suites: `homestead`, `castle-gate`, `castle-defences`, `settled-memo`, `roads`, `guild`, `garrison`, `attack-villagers` and `npc-dialogue`. Compare any failure against clean HEAD.
- [ ] Measure planning time, the fastest of three runs, before and after. It must stay under +15%.
- [ ] Count the house quads in one village before and after, using a probe over `mergeModels`. Report the increase.
- [ ] Update `emberglade-buildings` "Where it stands": gable trim, dormers, caps, brackets and wall lanterns now exist. Remove them from "Still missing".
- [ ] Commit the skill with `git add -f .claude/skills/emberglade-buildings/SKILL.md`.

---

## Phase 2: unique house designs (done 2026-12-04)

**Shipped:** all eight types in `src/world/houses.js`, region palettes through `styleFor`, the neighbour rule, one manor and at most one windmill per village, turning sails (`src/render/windmills.js`, a pool of 6 within 220 tiles), and `tests/house-types.test.js`. The save policy is the layout version: `SETTLEMENT_LAYOUT_VERSION = 2`, and an older save forgets its overlays on tiles a remade house now covers (`WorldState.forget`, `villageRebuiltAt`).

**Deviations:** the stucco house reaches its roof terrace by an inside stair, not an outside one; the `snow` roof material moves to Phase 9; the windmill's wing is a one-storey `timberHouse` beside the tower rather than across it; inner-quarter houses are unchanged.

**Goal:** a catalogue of house types, each recognisable at a glance, picked per plot so no two neighbours match.

- Create `src/world/houses.js`, which exports `HOUSE_TYPES` and `buildHouse(plan, type, box, style, roll)`. Every type is built on `timberHouse` plus extra masses.
- **Types:**
  - `cottage` (Cozy Winter House):
    - 9 × 7, two storeys plus an attic, symmetric front;
    - a cross gable over the door: a 3-wide front bay pushed out by one row, with its own `roofOver` and the ridge turned across the main one;
    - two dormers, red window frames (`window_red`, a new window variant with its own panes), red planters, and a brick chimney with a cap.
  - `towerHouse` (Grain Silo):
    - 5 × 5, four storeys;
    - a stone base, then `timber_wall_brace` (a timber variant with a diagonal brace) on the top storey;
    - a front gable with `hoist_beam`, a new fitting: a beam out of the gable apex with a chain and a hanging lantern or bucket. The lantern is a fire light.
    - Stands beside fields as the farm's granary, and at street ends as a landmark.
  - `windmill` (Day 9):
    - a 5 × 5 stone base storey and three timber storeys;
    - a cap roof, and `windmill_sails` on the front at the top storey;
    - the sails turn: draw them as a separate pooled mesh for the nearest four windmills, rotated each frame, the way fire lights are pooled. Every other windmill shows still sails in the chunk mesh.
    - A lower farmhouse wing (7 × 5) is attached, with its ridge across the tower's.
  - `manor` (top-left of the grid):
    - an 11 × 7 stone hall, two storeys, steep `castle` roof with dormers;
    - four square corner turrets (`roundTower(..., { square: true, crown: true })`, r 1, two storeys taller than the hall);
    - an entrance tower on the front;
    - its own terrace (Phase 5). One per village, at the top of the main axis, as the headman's house.
  - `logCottage` (pine): `log_wall` (new wall piece), two chimneys.
  - `stuccoHouse` (sand): `stucco_wall` (new), flat roof, outside stair to the roof.
  - `shop` (market): a striped awning (`awning_red` and `awning_green`) over a counter.
  - `stable` (blossom): open stalls, hay, a trough.
- **Region palettes.**
  - `styleFor(biome, pick)` replaces the plain `VILLAGE_STYLES` pick. `village()` keeps its first `rand()` call as `pick` and takes `biome` as a new argument from `settleAt` (`here.biome`).
  - Winter adds the `snow` roof material: a `ROOF_MATERIALS` entry whose top voxel row and trim are white. Its items and recipes follow automatically.
- **Neighbour rule.** `pickHouseType(px, pz, district, neighbours)` rerolls with `hash2(px, pz, 661 + k)` until the type or front differs from both neighbours.
- **New pieces:** `window_red`, `timber_wall_brace`, `hoist_beam`, `windmill_sails`, `log_wall`, `stucco_wall` and `awning_*`. Each one takes the six places listed under Global Constraints.
- **Tests (`tests/house-types.test.js`):**
  - every type builds alone on an empty `Plan`;
  - all its pieces are real;
  - the door leads to a floor tile outside;
  - stairs reach every storey;
  - no two adjacent outer plots share type and front in 10 villages.
- **Decide first:** the cross-cutting save policy above.

## Phase 3: interiors (outline)

- Create `src/world/interiors.js`, which exports `furnishRooms(h, plan, kind, roll)`, called by every house type instead of the fixed `furnish` block.
- **Room assignment by storey:**
  - ground: a hallway (stair and rug), then kitchen and living, or kitchen and dining;
  - upper: bedrooms and a bathroom;
  - top or attic: a library (shelves down both sides, round window, hanging lantern) or storage (barrels, crates).
- **Furniture pieces:**
  - `rug` (a floor item, not an obj, so that people walk on it), `painting`, `counter`, `stove`, `sink`, `tub`, `bench`;
  - `hanging_lantern` (a fire light), `barrel`, `crate`, `potted_plant`, `candles`, `armour_stand`, `nightstand`;
  - `checker_floor`, a new floor item.
- **Rules from the skill:**
  - group the sets;
  - keep a clear walking line from the door to the stairs;
  - one light and one wall piece per room;
  - floors change by room.
- **Routines (`game/routines.js` `KINDS`):**
  - `stove`, `counter` and `sink` → `kitchen`, a new kind;
  - `bench` → `seat`;
  - `barrel`, `crate` and `nightstand` → `furniture`.
  - Give the cook and the shopkeeper sites in `TRADE_SITES`.
- **Special interiors:**
  - inn: tavern tables, a counter and barrels below, rooms above;
  - barn: hay, stalls and a trough;
  - chapel: pews (already chairs);
  - keep `hall`: the round library hall from the Black Clover mod, with shelf tiers around a dais.
- **Smoke.** `render/camp-smoke.js` already draws the camp's smoke column. Reuse it for the six nearest chimneys whose house has a villager home at night.
- **Tests:**
  - a walking line (BFS over tiles without a solid obj) from every door to its stair;
  - every room has a light;
  - `routines` finds kitchen sites;
  - quads per furnished house are counted against Phase 1's baseline.

## Phase 4: placement (outline)

- Replace the 14-tile outer grid with **lanes**:
  - curving 2-wide footpaths from the boulevards and the ring, bent with `hash2` noise;
  - plots of 7 × 5 to 11 × 9 along both sides, facing their lane, set back 1 to 3 tiles, with front gardens behind a fence or hedge.
- **Farm district:** one per village, on the side with the most open ground. A road with fenced plots facing each other across it; each plot is a `field` plus a `bed` (a small open-fronted hut) and a `workbench` by its gate. One farmer per plot (Phase 10).
- **Garden plots** beside cottages: a 3 × 3 fenced bed, a barrel and a composter (a new `composter` piece).
- **Landmarks:**
  - each boulevard and the main lane end on something tall: windmill, silo, chapel or manor;
  - the windmill goes on the highest open ground inside the wall, using natural height until Phase 5.
- **Trees:** `{ t, rot, s }`, with the rotation (0–3) and the scale (0.85–1.15) rolled with `hash2`. `render/chunks.js` reads both, and falls back to 0 and 1 for old saves.
- **Keep:** the core square, the boulevards, the ring avenue, the inner quarters and every fixed anchor.
- **Tests:**
  - plots stay inside the shape and don't overlap;
  - every door connects to the street network (BFS over floors);
  - lanterns at every lane junction;
  - planning time within budget;
  - `settled-memo`, `roads` and `homestead` pass.

## Phase 5: ground, terraces, walls and water (outline)

- **Terraces.** `settlementGround` keeps the natural slope for every shape:
  - the core square stays flat;
  - each plot is a platform at its own mean height, quantised to 0.5;
  - the ground between platforms follows the land in 0.5 steps.
- **Retaining walls.**
  - New `retaining_wall` piece (mixed plain, mossy and cracked stone) on every platform edge that drops at least 1 tile, stepping down with the ground.
  - `wall_buttress` piers every 2–3 tiles, standing forward and varying in height.
  - A crown of `battlement`, a hedge (`bush`) or flowers.
- **Stairs with landings** wherever a lane crosses a terrace (`stone_steps`).
- **Ponds.**
  - Plan cells may carry `pond: true`. `worldgen.js` (line 314) keeps those tiles as fresh water one tile below the platform, not dry.
  - Around the pond: `stone_coping`, a `dock` of planks, `reeds`, a `lily_pad` and a lantern at the dock.
  - One pond per village at its lowest open spot.
- **Terraced crop bands:** a field variant that runs along the contour, each band one crop, with flowers on the edges, steps between levels and `fence_lantern` posts.
- **Pergolas:** a `pergola` (dark posts, leaves on top, hanging lanterns) and a `trellis_arch` over the field paths.
- **Flower meadows:** in front of the cottage rows, rolled per tile.
- **Tests:**
  - no step between neighbouring walkable tiles greater than a step without stairs or a wall;
  - every drop of 1 or more has a retaining wall;
  - pond tiles are water in `Worldgen`;
  - `settled-memo`, `roads` and `homestead` pass.

## Phase 6: the castle approach and the lake tower (outline)

- **Switchback stair.**
  - Replace the straight `FLIGHTS` run (`structures.js:892`) with N runs of 6–8 steps.
  - A 3 × 3 landing at every turn.
  - A retaining wall and a battlemented parapet on the downhill side.
  - Lanterns at each landing, and paving mixed from `stone_floor`, gravel and path.
- `castleGround` gives the height along the path's own distance. `st.foot` moves to the new bottom of the stair. Update `roads.js`, which joins the highway at `foot`.
- **The final run** is straight, between the outer walls, toward the twin gate towers, which already exist.
- **Lake tower** (`src/world/landmarks.js` or a castle ward feature):
  - 5 × 5, six to seven storeys;
  - `buttress_corner` pieces that widen at the base;
  - shuttered windows (the existing `window`);
  - a corbelled gallery under battlements (`corbel_wall` and `battlement`);
  - a lantern room (a glazed `lantern_room` piece with its own panes);
  - a steep slate pyramid roof (`roofOver` hip, `castle`) with a `finial`;
  - beside a pond (Phase 5) at the foot of the castle hill.
  - The same builder serves a village watchtower.
- **Tests:** `castle-gate` (a walkable path from foot to gate), `castle-defences`, `garrison`, `roads`, and `homestead` for the tower at (12, 12).

## Phase 7: castle walls and skyline (outline)

- **Wall pieces:**
  - `stone_wall_rib`: a wall variant with a rib proud of its face, every third tile of every curtain, full height;
  - `stone_wall_base`: a sloped plinth on the ground course;
  - `cross_loop`: a variant of `slit_window`;
  - `blind_arch`: on the keep's lower courses.
- **Spires:** new ids `spire_tall{colour}_{r}`, with a flare at the eave and a height of about 3 × r. Add the colour `_brown` (Castle Village). Use them on the inner towers, and keep every old spire id.
- **Ring inner curtain** for `circle` castles: 8–10 round towers on a circle, all spired (the Day 8 top view). Square castles keep today's curtain.
- **The great tower** burns braziers on its top (crowned, with campfires). Keeps get `lancet_window`, tall and pointed, with panes that glow.
- **Tests:** `castle-gate`, `castle-defences`, `garrison`, `guild`, `raids`, and `homestead` for the (12, 12) tower.

## Phase 8: castle stages and fortresses (outline)

- Create `src/world/castle-stages.js` with six stage builders, from a tower house to a crowned citadel (the castle skill's table).
- The manor from Phase 2 is stage 1–2.
- `fortresses.js` maps `FORTRESS_TIERS` to stages. Bump `FORTRESS_LAYOUT_VERSION`.
- **Tests:** the fortress suites and `world-story` ("48 continental fortresses"). Rerun alone under load.

## Phase 9: region towns (outline)

- **Snow towns:**
  - let villages settle where `frost > 0` (today `settleAt` refuses them);
  - `snow` roofs, a log palisade instead of the stone town wall, and a lit cathedral (a chapel at twice the scale);
  - check that the hearths keep players warm.
- **Desert towns:** where `heat > 0`. White `stucco_wall` cubes, flat roofs, outside stairs, cacti and shade awnings.
- **Harbour:** a coastal settlement kind with a stone quay and a moored ship, placed by a coast search like the lighthouse's in `landmarks.js`.
- **Blossom towns:** pink trees in front, and curved roof edges (a `curve` roof material).
- **Market street:** a lane of `shop`s with striped awnings and herringbone paving.

## Phase 10: people (outline)

- One villager per farm plot, plus a cook, a shopkeeper, a miller and a stable hand, each from the work sites Phases 3–5 add.
- `villagersOf` counts by district. Check `quests` ("has eight trades…", which already fails on HEAD; fix its expectation together with the roles).
- People at the right hours: the market by day, the tavern at night, the farms at dawn.

---

## Self-review

- **Coverage:**
  - Day 6: switchback, retaining walls, lake tower, pond → phases 5–6.
  - Cozy Winter House: trim, dormers, cap, red frames, snow → phases 1–2.
  - Grain Silo, Day 10: tower house, hoist, crop terraces, flower meadow → phases 2 and 5.
  - Day 9: windmill farmhouse, brown spires → phases 2 and 7.
  - Day 8: ring castle, winding paths → phases 4 and 7.
  - Manor → phases 2 and 8.
  - The earlier skill lists: gable trim, dormers, wing masses, caps, brackets, wall lanterns, interior pieces, terraces, ponds, crop bands, pergolas, buttress ribs, spires, stage ladder → all placed.
- **Placeholders:** the outline phases are deliberately outlines. Each gets its own task-by-task plan before work starts, per the writing-plans scope check.
- **Consistency:**
  - Task 1 defines `roofOver`'s `trim` parameter and the `gable_l`, `gable_r` and `ridge_end` ids, and Task 2 reuses them.
  - `timber_wall_jetty`, `chimney_cap` and `wall_lantern` are named the same in every step.
  - The tests share `villages()`, `everyCell()` and `count()`, which are defined once in Task 1.
