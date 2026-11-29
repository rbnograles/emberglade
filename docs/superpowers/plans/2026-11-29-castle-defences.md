# Castle Defences Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Raise the castle's outer wall into a walkable rampart, put turning ballistas and cannons on the outer towers, and post archers along the wall-walks.

**Architecture:** The castle plan (`src/world/structures.js`) gains the taller wall, the storey-2 walk, tower doors, open tower tops with weapon mounts, and a list of archer posts. `Game` keeps one weapon record per nearby tower, turns it, fires it and flies every defender shot (`bolts`). Villagers post archers who shoot through the same `bolts`. A new renderer (`src/render/defences.js`) draws the weapons, arrows and cannon balls.

**Tech Stack:** plain ES modules, three.js voxel models (`Vox`), vitest.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-11-29-castle-defences-design.md`.
- Other sessions edit the same working tree on `main`: re-read before each edit, edit surgically, never revert files you did not change, and leave committing to the user (so the commit steps are skipped).
- Comments in the project's plain-English voice, no jargon.
- Ballista: range 20, reload 1.5 s, hit 5. Cannon: range 26, reload 4 s, hit 7, splash 3 within 2.5 tiles. Archer: sight 18, reload 1.8 s, hit 2. Great creatures take a fifth (`DEFENDER_SHARE`).
- 28 archers on the outer walk, 4 on the inner walk.

## Files

- Modify `src/world/structures.js`: outer wall, walk, tower tops and doors; `castleTowers` reports `kind` and `rest`; new `castleWallPosts`.
- Modify `src/world/objects.js`: `ballista_mount`, `cannon_mount`.
- Modify `src/render/homestead.js`: the mount sculptures.
- Modify `src/game/game.js`: `WEAPONS`, `defences`, `updateDefences`, `refreshDefences`, `fire`, `looseArrow`, `defenderHit`.
- Modify `src/game/villagers.js`: archers in `villagersOf`, `keepWatch`, `heightOf`, longer name list.
- Create `src/render/defences.js`: weapons, arrows and balls drawn.
- Modify `src/render/characters.js`: villagers drawn at their storey, archers with bows, far figures hidden; tower bolt drawing only draws `bolt` shots.
- Modify `src/main.js`: create and update `Defences`; smoke, flash and sound for `cannon`, `blast`, `arrow`.
- Modify `src/ui/journal.js`: the Castles entry.
- Create `tests/castle-defences.test.js`; modify `tests/homestead.test.js` (guard count).

---

### Task 1: The raised wall, the walk and the tower tops

**Files:** `src/world/structures.js`, `src/world/objects.js`, `src/render/homestead.js`, `tests/castle-defences.test.js`

**Produces:** `castleTowers(st) -> [{ x, z, kind: 'ballista'|'cannon', rest }]` (rest: the yaw that faces out, `atan2(dx, dz)` from the court's middle); objects `ballista_mount`, `cannon_mount`.

- [ ] **Step 1: Write the failing test** (`tests/castle-defences.test.js`)

```js
import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { castleTowers } from '../src/world/structures.js';
import { STOREY } from '../src/world/worldstate.js';

const castleOf = (g) => g.gen.settlementsNear(g.player.spawn.x, g.player.spawn.z, 2400).find((st) => st.kind === 'castle');
const courtOf = (c) => ({ cx: c.x + c.court.dx, cz: c.z + c.court.dz });

describe('the raised outer wall', () => {
  it('stands two storeys with teeth on top and a walk behind them', () => {
    const g = new Game(null), c = castleOf(g), w = g.world, { cx, cz } = courtOf(c);
    for (const [x, z] of [[cx + 20, cz - 45], [cx - 45, cz + 20], [cx + 30, cz + 45]]) {
      expect(w.getAt(x, z, 0).t).toMatch(/wall/);
      expect(w.getAt(x, z, 1).t).toMatch(/wall/);
      expect(w.getAt(x, z, 2).t).toBe('battlement');
    }
    expect(w.getFloor(cx + 20, cz - 44, 2)).toBe('stone_floor');
    expect(w.getFloor(cx + 20, cz - 43, 2)).toBe('stone_floor');
    expect(w.getAt(cx + 20, cz - 44, 0)).toBeNull(); // open beneath
    expect(w.getFloor(cx, cz + 44, 2)).toBe('stone_floor'); // over the gate
    expect(w.getAt(cx, cz + 45, 0).t).toBe('stone_arch');
  });

  it('opens each tower onto the walk, and arms its open top', () => {
    const g = new Game(null), c = castleOf(g), w = g.world, { cx, cz } = courtOf(c);
    const towers = castleTowers(c);
    expect(towers.filter((t) => t.kind === 'ballista').length).toBe(6);
    expect(towers.filter((t) => t.kind === 'cannon').length).toBe(2);
    for (const t of towers) {
      expect(w.getAt(t.x, t.z, 3).t).toBe(t.kind + '_mount');
      expect(w.getRoof(t.x, t.z, 3)).toBeNull();
      expect(w.getAt(t.x + 2, t.z + 2, 3).t).toBe('battlement');
    }
    expect(w.getAt(cx + 44, cz + 42, 2)).toMatchObject({ t: 'door', open: true });
    expect(w.getAt(cx + 42, cz + 43, 2)).toMatchObject({ t: 'door', open: true, rotation: 1 });
    expect(w.getAt(cx + 3, cz + 43, 2)).toMatchObject({ t: 'door', open: true, rotation: 1 });
  });

  it('can be climbed: up a tower and out along the walk', () => {
    const g = new Game(null), c = castleOf(g), p = g.player, { cx, cz } = courtOf(c);
    const walk = (x1, z1) => {
      for (let i = 0; i < 600 && Math.hypot(x1 - p.x, z1 - p.z) > 0.08; i++) {
        const d = Math.hypot(x1 - p.x, z1 - p.z), s = Math.min(0.05, d);
        g.move(((x1 - p.x) / d) * s, ((z1 - p.z) / d) * s);
        g.physics(0.016, false);
      }
    };
    // the east side tower: in at its south door, up two flights, out of its north door onto the walk
    const tx = cx + 44, tz = cz;
    Object.assign(p, { x: tx + 0.5, z: tz + 3.5, y: g.ground(tx + 0.5, tz + 3.5), vy: 0 });
    walk(tx + 0.5, tz + 1.5);
    walk(tx + 1.5, tz + 1.5);
    walk(tx + 1.5, tz - 0.6);  // first flight, rising toward -z
    expect(g.playerLevel).toBe(1);
    walk(tx - 0.5, tz - 1.5);
    walk(tx - 0.5, tz + 1.5);
    walk(tx - 0.5, tz - 0.6);  // second flight
    expect(g.playerLevel).toBe(2);
    walk(tx + 0.5, tz - 1.5);
    walk(tx + 0.5, tz - 8.5);  // out through the door and along the walk
    expect(g.playerLevel).toBe(2);
    expect(p.y).toBeCloseTo(g.ground(p.x, p.z) + 2 * STOREY);
  });
});
```

- [ ] **Step 2: Run it** — `npx vitest run tests/castle-defences.test.js` — expect FAIL (battlement on storey 1, no walk, no mounts).

- [ ] **Step 3: Implement**

In `outerWard`: the ring loop puts wall on storeys 0 and 1 and a battlement on 2. Then the walk:

```js
  // The walk: two tiles wide on storey 2, hung from the wall and open beneath. It goes round the
  // whole wall, over the gate too. A citadel pushed close to the wall keeps its own pieces.
  // (No piers under it: they broke the flat 9 by 9 clearing tests/mounts.test.js looks for.)
  const free = (x, z) => {
    const c = plan.cells.get(x + ',' + z);
    return !c?.obj && !c?.up?.[1]?.obj && !c?.up?.[2]?.obj;
  };
  for (let ring = WALL - 2; ring < WALL; ring++) for (let i = -ring; i <= ring; i++) {
    for (const [dx, dz] of [[i, -ring], [i, ring], [-ring, i], [ring, i]]) {
      const x = cx + dx, z = cz + dz;
      if (!free(x, z)) continue;
      floor(x, z);
      plan.up(x, z, 2).floor = 'stone_floor';
    }
  }
```

`tower(x, z, doors, kind)`: storeys 0 to 2 as before; storey 3 is battlements round the edge with a floor and no roof; the mount in the middle; the lamp to the corner; open doors on storey 2.

```js
      for (let l = 0; l <= 3; l++) {
        const c = l ? plan.up(x + dx, z + dz, l) : plan.at(x + dx, z + dz);
        c.floor = 'stone_floor';
        c.obj = !edge ? null : l === 3 ? placed('battlement') : placed(l && (dx === 0 || dz === 0) ? 'slit_window' : wall);
        c.roof = null;
      }
    ...
    plan.up(x, z, 3).obj = placed(kind + '_mount');
    plan.up(x - 1, z + 1, 3).obj = placed('lamp');
    for (const [ddx, ddz, rotation] of doors) plan.up(x + ddx, z + ddz, 2).obj = placed('door', { open: true, rotation });
```

The callers:

```js
  const S = WALL - 1; // the towers stand astride the walk
  for (const dx of [-S, S]) for (const dz of [-S, 0, S]) {
    const doors = [];
    if (dz <= 0) doors.push([0, 2, 0]);   // the walk along the east or west wall, to the south
    if (dz >= 0) doors.push([0, -2, 0]);  // and to the north
    if (dz) doors.push([-Math.sign(dx) * 2, -Math.sign(dz), 1]); // a corner: the walk along the north or south wall
    tower(cx + dx, cz + dz, doors, 'ballista');
  }
  for (const dx of [-5, 5]) tower(cx + dx, gateZ - 1, [[-2, -1, 1], [2, -1, 1]], 'cannon');
```

`castleTowers` adds `kind` and `rest: Math.atan2(dx, dz)`.

`objects.js`, after `royal_hoard`:

```js
  // the turning mounts on a castle tower's open top; the weapon on each is drawn on its own (render/defences.js)
  ballista_mount: { name: 'Tower ballista', solid: 0.45, pickR: 0.7 },
  cannon_mount: { name: 'Tower cannon', solid: 0.45, pickR: 0.7 },
```

`homestead.js`, with the castle pieces:

```js
  // the mount a tower weapon turns on: a squat stone drum with an iron ring
  const mount = new Vox().box(0, 0, 0, 7, 1, 7, stone).box(1, 2, 1, 6, 2, 6, 0x5a626c);
  add('ballista_mount', mount);
  add('cannon_mount', mount);
```

- [ ] **Step 4: Run** `npx vitest run tests/castle-defences.test.js tests/homestead.test.js` — expect PASS.

### Task 2: Tower weapons that turn and fire

**Files:** `src/game/game.js`, `tests/castle-defences.test.js`

**Consumes:** `castleTowers(st)` from Task 1. **Produces:** `game.defences: Map<key, { key, kind, tx, tz, x, y, z, rest, yaw, pitch, cool, shot, target, ruined }>`; `game.bolts` entries `{ kind: 'bolt'|'ball'|'arrow', x, y, z, vx, vy, vz, target, life, hit, speed, splash?, blast?, arc, span, lift }`; `game.looseArrow(from, target, hit)`; events `bolt`, `cannon` `{x, y, z, yaw}`, `blast` `{x, y, z}`, `arrow` `{x, z}`.

- [ ] **Step 1: Failing tests**

```js
describe('tower weapons', () => {
  const setup = () => {
    const g = new Game(null), c = castleOf(g), { cx, cz } = courtOf(c);
    g.player.x = cx + 58.5;
    g.player.z = cz + 58.5;
    g.updateDefences(0.3); // the scan finds the castle's towers
    return { g, c, cx, cz };
  };

  it('keeps a weapon on every tower, facing out over the wall', () => {
    const { g, c } = setup();
    expect(g.defences.size).toBe(8);
    for (const w of g.defences.values()) expect(w.yaw).toBe(w.rest);
    expect([...g.defences.values()].filter((w) => w.kind === 'cannon').length).toBe(2);
  });

  it('turns a ballista onto a creature before it looses', () => {
    const { g, cx, cz } = setup();
    const foe = g.spawnEnemy(cx + 44.5, cz + 58.5, 'brute'); // due south of the south-east corner tower
    const w = g.defences.get((cx + 44) + ',' + (cz + 44));
    w.yaw = w.rest + Math.PI / 2;
    let loosed = 0;
    g.on((type) => { if (type === 'bolt') loosed++; });
    g.updateDefences(0.3);
    expect(loosed).toBe(0); // still turning
    for (let i = 0; i < 40; i++) g.updateDefences(0.05);
    expect(Math.abs(Math.atan2(Math.sin(w.yaw), Math.cos(w.yaw)))).toBeLessThan(0.25); // aimed south
    expect(loosed).toBeGreaterThan(0);
    expect(foe.hp).toBeLessThan(14);
  });

  it('lobs a cannon ball that hurts every creature near where it lands', () => {
    const { g, cx, cz } = setup();
    g.player.x = cx + 0.5;
    g.player.z = cz + 66.5;
    const a = g.spawnEnemy(cx + 5.5, cz + 62.5, 'brute'), b = g.spawnEnemy(cx + 6.5, cz + 62.5, 'brute');
    let blasts = 0;
    g.on((type) => { if (type === 'blast') blasts++; });
    for (let i = 0; i < 200 && !blasts; i++) g.updateDefences(0.05);
    expect(blasts).toBeGreaterThan(0);
    expect(a.hp).toBeLessThan(14);
    expect(b.hp).toBeLessThan(14);
  });

  it('stays silent on a tower a disaster has broken', () => {
    const { g, cx, cz } = setup();
    g.disasters.ruins.push({ x: cx + 44, z: cz + 44, day: g.day });
    const foe = g.spawnEnemy(cx + 50.5, cz + 50.5, 'brute');
    for (let i = 0; i < 100; i++) g.updateDefences(0.05);
    expect(g.defences.get((cx + 44) + ',' + (cz + 44)).ruined).toBe(true);
    expect(foe.hp).toBe(14);
  });
});
```

(The cannon test stands the player near the gate so the gate towers are the nearest in range; the brute at `cz + 62.5` is about 18.5 tiles from the gate towers and beyond every ballista's 20 tiles, so only cannon balls reach it.)

- [ ] **Step 2: Run** — expect FAIL (`defences` undefined).

- [ ] **Step 3: Implement** in `game.js`: replace `TOWER_RANGE`, `TOWER_HIT`, `TOWER_RELOAD` with

```js
// The weapons on a castle's tower tops. range in tiles, reload in seconds, hit: damage of one shot,
// speed: how fast the shot flies, turn: radians a second the weapon swings round. A cannon ball also
// hurts every other creature within `blast` tiles of where it lands, for `splash`.
const WEAPONS = {
  ballista: { range: 20, reload: 1.5, hit: 5, speed: 24, turn: 2.6, shot: 'bolt' },
  cannon: { range: 26, reload: 4, hit: 7, splash: 3, blast: 2.5, speed: 16, turn: 1.4, shot: 'ball' },
};
const ON_AIM = 0.2; // radians: a weapon fires once it is this near on target
const WEAPON_RISE = 0.375; // the height of a mount: where a weapon turns, above the tower top
const ARROW_SPEED = 26;
const turnToward = (a, b, max) => a + Math.max(-max, Math.min(max, Math.atan2(Math.sin(b - a), Math.cos(b - a))));
```

`this.towerCool` becomes `this.defences = new Map()`. `updateDefences(dt)` flies every shot (speed and damage per shot, an arc for a ball, the blast on landing), turns each weapon and fires it when on aim, and on the quarter-second scan refreshes the weapons and picks targets. `refreshDefences()`, `fire(w)`, `looseArrow(from, target, hit)` and `defenderHit(e, amount, ux, uz)` as described in the spec.

- [ ] **Step 4: Run** `npx vitest run tests/castle-defences.test.js tests/homestead.test.js tests/territories.test.js` — expect PASS, including the old "towers shoot down those that come near" test.

### Task 3: Archers on the walls

**Files:** `src/world/structures.js` (`castleWallPosts`), `src/game/villagers.js`, `tests/homestead.test.js`, `tests/castle-defences.test.js`

**Consumes:** `game.looseArrow`. **Produces:** `castleWallPosts(st) -> [{ x, z, ax, az, reach, ox, oz, level: 2 }]`; villagers with `archer: true, post, level, draw`; `Villagers.heightOf(v)`.

- [ ] **Step 1: Failing tests**

```js
describe('archers on the walls', () => {
  it('posts archers along both wall-walks, on storey 2', () => {
    const g = new Game(null), c = castleOf(g);
    const people = villagersOf(c, g.seed), archers = people.filter((v) => v.archer);
    expect(archers.length).toBe(32);
    expect(people.filter((v) => !v.archer).length).toBe(3);
    expect(new Set(people.map((v) => v.name)).size).toBe(people.length);
    for (const v of archers) {
      expect(v.level).toBe(2);
      expect(g.world.getFloor(Math.floor(v.x), Math.floor(v.z), 2)).toBe('stone_floor');
    }
  });

  it('shoots down a creature outside the wall, and the kill is not the player\'s', () => {
    const g = new Game(null), c = castleOf(g), { cx, cz } = courtOf(c);
    Object.assign(g.player, { x: cx + 0.5, z: cz - 30.5 });
    g.villagers.tick(0.1);
    const foe = g.spawnEnemy(cx + 0.5, cz - 56.5, 'brute'), xp = g.progress.xp;
    let arrows = 0;
    g.on((type) => { if (type === 'arrow') arrows++; });
    for (let i = 0; i < 600 && g.enemies.includes(foe); i++) {
      g.villagers.tick(0.05);
      g.updateDefences(0.05);
    }
    expect(arrows).toBeGreaterThan(0);
    expect(g.enemies.includes(foe)).toBe(false);
    expect(g.progress.xp).toBe(xp);
  });

  it('paces its stretch of the walk and never leaves it', () => {
    const g = new Game(null), c = castleOf(g), { cx, cz } = courtOf(c);
    Object.assign(g.player, { x: cx + 0.5, z: cz + 0.5 });
    g.villagers.tick(0.1);
    for (let i = 0; i < 2000; i++) g.villagers.tick(0.05);
    for (const v of g.villagers.list.filter((x) => x.archer)) {
      expect(Math.hypot(v.x - v.post.x, v.z - v.post.z)).toBeLessThanOrEqual(v.post.reach + 1e-6);
      expect(g.world.getFloor(Math.floor(v.x), Math.floor(v.z), 2)).toBe('stone_floor');
    }
  });
});
```

The existing test "posts guards in a castle" counts the non-archer guards: `filter((v) => v.guard && !v.archer)` stays 3.

- [ ] **Step 2: Run** — expect FAIL.

- [ ] **Step 3: Implement** `castleWallPosts` (eight stretches on the outer walk, `n` posts spread evenly along each, the four inner posts, each dropped unless its tile and both ends of its pacing have a bare walk floor), the archers in `villagersOf` with names drawn from `NAMES` and `MORE_NAMES`, `keepWatch(v, dt)` and `heightOf(v)` in `Villagers`, `near()` at the villager's own height.

- [ ] **Step 4: Run** `npx vitest run` — expect the whole suite PASS (or only failures that were already there before this work).

### Task 4: Drawing it, sound and smoke

**Files:** create `src/render/defences.js`; modify `src/render/characters.js`, `src/main.js`, `src/ui/journal.js`.

- [ ] **Step 1:** `Defences` class: per weapon record a group at `(x, y, z)` turned to `yaw`, a head pitched by `pitch`. Ballista: stock, two arms that sweep back as it winds and snap forward as it looses, the string drawn from tip to nock, a loaded bolt that shows once wound. Cannon: carriage with wheels, barrel that kicks back and runs out again. Hidden when `ruined`. Pools of arrows (the archery arrow shape) and balls (a dark blob, drawn at `y + lift`).
- [ ] **Step 2:** `VillagerFigures`: y = ground + `level * STOREY`; archers hold the longbow (`setHeld('longbow', 'bow')`) and `setDraw(v.draw)`; figures over 110 tiles from the player are hidden and not updated. `Enemies.update` draws only shots whose `kind` is `bolt` (or none).
- [ ] **Step 3:** `main.js`: `const defences = new Defences(scene, game)`, `defences.update(dt, clock)` beside `enemies.update`; on `cannon`: boom within 70 tiles, a grey smoke swirl and an orange flash at the muzzle; on `blast`: earth and sparks, a crack within 50 tiles; on `arrow`: a soft pluck within 14 tiles.
- [ ] **Step 4:** journal Castles entry mentions ballistas, cannons and archers.
- [ ] **Step 5:** Start the `dev-second` preview, find a castle, check the weapons turn and fire, the archers stand on the walk and shoot, the walk is walkable; screenshot. Check the console for errors.
