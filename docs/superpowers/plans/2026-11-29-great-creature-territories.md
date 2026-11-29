# Great Creatures: Tiers, Territories and Disasters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Group the journal's creatures by tier. Give every Legendary, Mythical and Absolute creature a fixed territory instead of random spawns. Point great hunts at those territories. Add disasters, in which a great creature smashes a castle or village and the damage rebuilds itself three days later.

**Architecture:** Two new game modules sit beside `quests.js` and `encounters.js`.
- `src/game/territories.js` places territories on a seeded 256-tile grid, wakes their creatures and keeps their saved state (seen, slain, wounds).
- `src/game/disasters.js` schedules disasters, drives the attacking creature, breaks and records wall columns, and repairs them at dawn.

`game.js` calls both from `tick`, `startDay`, `removeEnemy` and `updateEnemies`. The journal's grouping and "where" lines move into pure functions in `journal-facts.js` so they can be tested without a DOM.

**Tech Stack:** Plain ES modules, three.js for the view (untouched here), vitest (`npm test`, or `npx vitest run tests/<file>`).

**Spec:** `docs/superpowers/specs/2026-11-29-great-creature-territories-design.md`

## Global Constraints

- Great tiers are exactly `legendary`, `mythical` and `absolute`.
- `TERRITORY_CELL = 256`, `TERRITORY_RADIUS = 24`, `TERRITORY_WAKE = 32`, territory chance 0.6, 12 tries per square, at least 24 tiles inside the square's edges, at least 60 tiles from a settlement anchor and 150 from the origin, sea sites need `salt && water && bed <= -4`.
- Creature roll on land: < 0.01 Titan, < 0.05 Behemoth, < 0.15 Hydra, else that country's creature. Sea sites always get an ocean creature.
- `RETURN_DAYS = { legendary: 5, mythical: 10, absolute: 20 }`.
- Disasters: first on day 7, then 5–7 days after each ends, at dusk (`time >= 0.56`). Place reach 250, attacker reach 600, present within 60. `SMASH_HITS = 3`, one blow every 1.3 s after 0.4 s stuck. `OFFSCREEN_BREAKS = 20`, `REBUILD_DAYS = 3`. Towers and guards do a fifth of their damage to great creatures.
- New worlds pick a start at least 150 tiles from every territory.
- Copy style: plain sentences, the game's voice, no exclamation marks except the disaster warning.
- Do not commit; the user decides when. Work in an isolated worktree (superpowers:using-git-worktrees) and run `npm test` at the end of every task.

## File map

- Create `src/game/territories.js`: territory placement, `Territories` class (state, `near`, `byKey`, `alive`, `tick`, `gone`, `newDay`, `marked`), helper `roomNear`.
- Create `src/game/disasters.js`: `Disasters` class (`tick`, `start`, `arrive`, `move`, `smash`, `breakColumn`, `breakAway`, `gone`, `newDay`, `ruinedNear`, `toJSON`).
- Create `tests/territories.test.js`: territories and disasters.
- Modify `src/game/mythics.js`: `GREAT_TIERS`, `isGreat`, lesser-only `WANDER_ODDS`, territory "where" for great wanderers.
- Modify `src/game/game.js`: wiring, spawn rules, leash, defenders' share, save.
- Modify `src/game/quests.js`: export `BOUNTY`, territory hunts.
- Modify `src/game/villagers.js`: guards' share against great creatures.
- Modify `src/ui/journal-facts.js`, `src/ui/journal.js`: sections by tier, where lines, notes.
- Modify `src/ui/hud.js`, `src/ui/style.css`, `src/ui/bigmap.js`, `src/ui/minimap.js`: disaster line, markers.
- Modify `tests/ui.test.js`, `tests/quests.test.js`, `tests/homestead.test.js`.

---

### Task 1: The journal, one section per tier

**Files:**
- Modify: `src/game/mythics.js` (tiers block near line 97, `LORE` near line 146)
- Modify: `src/ui/journal-facts.js` (imports, new exports at the end)
- Modify: `src/ui/journal.js` (imports, `NOTES`, `creatures()`)
- Test: `tests/ui.test.js` (new `describe` at the end)

**Interfaces:**
- Produces: `GREAT_TIERS: string[]` and `isGreat(tier: string): boolean` from `mythics.js`. `creatureSections(kinds: ENEMY_KINDS) -> [{ tier, title, kinds: string[] }]` and `creatureWhere(spec, lore, known: boolean) -> string` from `journal-facts.js`.

- [ ] **Step 1: Write the failing test** at the end of `tests/ui.test.js`:

```js
describe('the journal sorts creatures by tier', () => {
  it('has one section to each tier, Common to Absolute, with every creature in its own', async () => {
    const { creatureSections, creatureWhere } = await import('../src/ui/journal-facts.js');
    const { ENEMY_KINDS } = await import('../src/game/game.js');
    const { TIERS, MYTHICS_OF, LORE } = await import('../src/game/mythics.js');
    const { BIOMES } = await import('../src/world/biomes.js');
    const sections = creatureSections(ENEMY_KINDS);
    expect(sections.map((s) => s.tier)).toEqual(TIERS);
    for (const s of sections) {
      for (const k of s.kinds) expect(ENEMY_KINDS[k].tier, k).toBe(s.tier);
      expect(s.title).toContain(String(s.kinds.length));
    }
    expect(sections.flatMap((s) => s.kinds).sort()).toEqual(Object.keys(ENEMY_KINDS).sort());
    const mythical = sections.find((s) => s.tier === 'mythical').kinds;
    expect(mythical.slice(0, 36)).toEqual(Object.values(MYTHICS_OF).flat());
    expect(mythical.at(-1)).toBe('behemoth');
    expect(sections.find((s) => s.tier === 'legendary').kinds).toEqual(['hydra']);
    expect(sections.find((s) => s.tier === 'absolute').kinds).toEqual(['titan']);
    expect(sections.find((s) => s.tier === 'common').kinds).toContain('mosshound');
    // where each is to be found
    expect(creatureWhere(ENEMY_KINDS.griffin, LORE.griffin, true)).toBe(`Keeps a territory in the ${BIOMES.meadow.name}`);
    expect(creatureWhere(ENEMY_KINDS.titan, LORE.titan, true)).toBe('Keeps a territory in any country');
    expect(creatureWhere(ENEMY_KINDS.kraken, LORE.kraken, false)).toBe(`Something great keeps a territory in the ${BIOMES.ocean.name}.`);
    expect(creatureWhere(ENEMY_KINDS.hydra, LORE.hydra, false)).toBe('Something great keeps a territory in some country.');
    expect(creatureWhere(ENEMY_KINDS.gloomling, LORE.gloomling, true)).toBe(LORE.gloomling.where);
    expect(creatureWhere(ENEMY_KINDS.mosshound, LORE.mosshound, false)).toBe('It keeps to no country. Not yet met.');
  });
});
```

- [ ] **Step 2: Run it and see it fail.** Run `npx vitest run tests/ui.test.js -t "sorts creatures by tier"`. Expected: FAIL, `creatureSections is not a function`.

- [ ] **Step 3: Add the great tiers and the wanderers' "where" in `src/game/mythics.js`.**

After the line `export const tierHealth = ...` add:

```js
// The great tiers: creatures that keep territories of their own and come out only for hunts and disasters.
export const GREAT_TIERS = ['legendary', 'mythical', 'absolute'];
export const isGreat = (tier) => GREAT_TIERS.includes(tier);
```

In `LORE`, replace the wanderers' line:

```js
  ...Object.fromEntries(WANDER_ROWS.map(([id, name, , , , , , , , , , strong, text]) => [id, { name, where: 'Any country, by day and by night', strong, text }])),
```

with:

```js
  ...Object.fromEntries(WANDER_ROWS.map((r) => [r[0], { name: r[1], where: isGreat(r[2]) ? 'Keeps a territory in any country' : 'Any country, by day and by night', strong: r[11], text: r[12] }])),
```

- [ ] **Step 4: Add the sections and the where line to `src/ui/journal-facts.js`.**

Add to the imports:

```js
import { TIERS, TIER_NAMES, MYTHICS_OF, isGreat } from '../game/mythics.js';
```

Add at the end of the file:

```js
// The creature logbook's sections after the animals: one to each tier, Common to Absolute. Within
// a tier creatures keep the order of the game's table, except the Mythical: the country creatures in
// country order, then the Behemoth. kinds: ENEMY_KINDS (passed in, so this file need not import the game).
export function creatureSections(kinds) {
  const country = Object.values(MYTHICS_OF).flat();
  return TIERS.map((tier) => {
    let list = Object.keys(kinds).filter((k) => kinds[k].tier === tier);
    if (tier === 'mythical') list = [...country.filter((k) => list.includes(k)), ...list.filter((k) => !country.includes(k))];
    return { tier, title: `${TIER_NAMES[tier]} · ${list.length}`, kinds: list };
  }).filter((s) => s.kinds.length);
}

// The line under a creature's name: where it is to be met. A great creature keeps a territory.
export function creatureWhere(spec, lore, known) {
  const great = isGreat(spec.tier), land = spec.biome ? `the ${BIOMES[spec.biome].name}` : null;
  if (!known) return great ? `Something great keeps a territory in ${land ?? 'some country'}.` : spec.wanderer ? 'It keeps to no country. Not yet met.' : 'Not yet met.';
  if (great) return `Keeps a territory in ${land ?? 'any country'}`;
  return lore.where ?? `${BIOMES[spec.biome].name}, day and night`;
}
```

- [ ] **Step 5: Use them in `src/ui/journal.js`.**

Change the imports:

```js
import { LORE, MYTHICS_OF, isGreat } from '../game/mythics.js';
import { BUILDABLE, VEHICLE_PIECES, vehicleFacts, madeFrom, placeFacts, mountFacts, creatureSections, creatureWhere } from './journal-facts.js';
```

(`TIERS` and `TIER_NAMES` stay imported only if still used; `TIER_NAMES` is used for the tier tag, so keep `TIER_NAMES` in the mythics import: `import { LORE, MYTHICS_OF, TIER_NAMES, isGreat } from '../game/mythics.js';`.)

In `creatures(body, j)` inside `page(kind)`, replace:

```js
      const where = lore.where ?? `${BIOMES[spec.biome].name}, day and night`;
      const p = el('article', 'creature' + (known ? '' : ' blank') + (spec.mythic || spec.wanderer ? ' mythic' : ''));
```

with:

```js
      const where = creatureWhere(spec, lore, known);
      const p = el('article', 'creature' + (known ? '' : ' blank') + (isGreat(spec.tier) ? ' mythic' : ''));
```

and replace:

```js
        text.append(el('p', 'where', spec.mythic ? `Something rare lives in the ${BIOMES[spec.biome].name}.` : spec.wanderer ? 'It keeps to no country. Not yet met.' : 'Not yet met.'));
```

with:

```js
        text.append(el('p', 'where', where));
```

Replace the three section calls at the end of `creatures()`:

```js
    this.animals(body);
    section('Common creatures', ...);
    section('Wanderers · one to each tier', ...);
    for (const [biome, kinds] of Object.entries(MYTHICS_OF)) section(`Mythical · ${BIOMES[biome].name}`, kinds);
```

with:

```js
    this.animals(body);
    for (const s of creatureSections(ENEMY_KINDS)) section(s.title, s.kinds);
```

- [ ] **Step 6: Rewrite the notes in `NOTES` in `src/ui/journal.js`.** Replace the `Mythical creatures`, `Wanderers` and `Great hunts` entries, and add two entries after `Wanderers`:

```js
  ['Mythical creatures', 'Each kind of country has three of them, three times the size of anything else there and with ten times the health. They do not roam: each keeps a territory of its own.'],
  ['Wanderers', 'Three creatures keep to no country: the Mosshound, the Stormcrow and the Glasswalker cross your path anywhere. The greater three, the Hydra, the Behemoth and the Unmade Titan, keep territories like the mythical creatures.'],
  ['Territories', 'A Legendary, Mythical or Absolute creature keeps to its own ground and fights only those who come into it. Once you have seen a territory it is marked on your maps. One that is slain comes back after 5, 10 or 20 days, by its tier.'],
  ['Disasters', 'Every few days a great creature leaves its territory and attacks the castle or village nearest you. It smashes walls, towers and houses. Kill it for a bounty. What it broke is rebuilt three days later.'],
```

and

```js
  ['Great hunts', 'A hunt for a creature of the Mythical tier or above is a chain of jobs: follow its trail, bring what its weakness is made from, then face it in its territory. The Absolute has a herald to be killed first.'],
```

- [ ] **Step 7: Run the tests.** Run `npx vitest run tests/ui.test.js`. Expected: PASS. Then run `npm test`. Expected: PASS. The tier test in `quests.test.js` checks `LORE[kind].where` for every wanderer, and it still holds.

---

### Task 2: Territories on the map

**Files:**
- Create: `src/game/territories.js`
- Modify: `src/game/game.js` (imports; constructor near line 187; `wildSpawn`; `serialize`)
- Test: `tests/territories.test.js` (new)

**Interfaces:**
- Consumes: `isGreat`, `MYTHICS`, `MYTHICS_OF`, `WANDERERS`, `WANDERER_OF`, `LORE` from `mythics.js`; `hash2` from `core/noise.js`.
- Produces (from `territories.js`): `TERRITORY_CELL`, `TERRITORY_RADIUS`, `TERRITORY_WAKE`, `RETURN_DAYS`, `territoryIn(gen, cx, cz)`, `roomNear(game, x, z, kind, from)`. Also `class Territories` with:
  - `seen: Set<string>`, `slain: {key: day}`, `wounds: {key: hp}`
  - `at(cx, cz)`, `byKey(key)`, `near(x, z, radius) -> record[]`, `alive(t) -> boolean`, `out(t) -> enemy|null`
  - `tick(dt)`, `gone(e)`, `newDay()`, `marked() -> [{...record, name, back}]`, `toJSON()`

  A record is `{ key, x, z, kind, tier, sea }`. `game.territories` is set in the `Game` constructor.

- [ ] **Step 1: Write the failing test** `tests/territories.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS } from '../src/game/game.js';
import { MYTHICS_OF, isGreat } from '../src/game/mythics.js';

const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = Infinity;
  return g;
};
const goTo = (g, x, z) => Object.assign(g.player, { x, z, y: g.ground(x, z), vy: 0 });

describe('great creatures keep territories', () => {
  it('places them from the seed, clear of settlements and the start, each where it can live', () => {
    const a = newGame(), b = newGame();
    const list = a.territories.near(0, 0, 3000);
    expect(list.length).toBeGreaterThan(40);
    expect(b.territories.near(0, 0, 3000)).toEqual(list);
    for (const t of list) {
      expect(isGreat(t.tier), t.kind).toBe(true);
      expect(a.gen.settlementsNear(t.x, t.z, 60)).toEqual([]);
      expect(Math.hypot(t.x, t.z)).toBeGreaterThanOrEqual(150);
      const tile = a.gen.tile(Math.floor(t.x), Math.floor(t.z));
      expect(!!ENEMY_KINDS[t.kind].sea, t.kind).toBe(t.sea);
      if (t.sea) expect(tile.salt && tile.water && tile.bed <= -4).toBe(true);
      else {
        expect(tile.water || tile.lava || tile.settled || tile.land, t.key).toBeFalsy();
        if (ENEMY_KINDS[t.kind].mythic) expect(MYTHICS_OF[tile.biome]).toContain(t.kind);
      }
    }
    expect(list.some((t) => t.sea)).toBe(true);
    expect(list.some((t) => !t.sea && ENEMY_KINDS[t.kind].mythic)).toBe(true);
    // a new world starts well away from all of them
    expect(a.territories.near(a.player.spawn.x, a.player.spawn.z, 150)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it and see it fail.** Run `npx vitest run tests/territories.test.js`. Expected: FAIL, `Cannot read properties of undefined (reading 'near')`.

- [ ] **Step 3: Create `src/game/territories.js`:**

```js
import { hash2 } from '../core/noise.js';
import { MYTHICS, MYTHICS_OF, WANDERERS, WANDERER_OF, LORE } from './mythics.js';
import { bodyOf } from './game.js';

// The great creatures (Legendary, Mythical and Absolute) do not roam: each keeps a territory, a
// circle of ground where it waits and fights whoever comes into it. Where they lie is worked out from
// the world seed on a grid, the way villages and castles are, so it is never saved; only what has
// happened to them is (seen, slain, wounded).
export const TERRITORY_CELL = 256; // one possible territory to each square of this many tiles
export const TERRITORY_RADIUS = 24; // tiles: the ground it keeps to
export const TERRITORY_WAKE = 32; // tiles: it is there once the player is this close
export const RETURN_DAYS = { legendary: 5, mythical: 10, absolute: 20 }; // a slain one comes back after this long
const CHANCE = 0.6, EDGE = 24, TRIES = 12, CLEAR_OF_SETTLEMENTS = 60, CLEAR_OF_ORIGIN = 150;
const GREAT = { ...MYTHICS, ...WANDERERS };

// Which creature lives at a site: an ocean one at sea; on land now and then a great wanderer, and
// otherwise one of the three of that country. roll and which: two hashed numbers for the site.
function resident(sea, biome, roll, which) {
  const from = (list) => (list.length ? list[(which * list.length) | 0] : null);
  if (sea) return from(MYTHICS_OF.ocean);
  if (roll < 0.01) return WANDERER_OF.absolute;
  if (roll < 0.05) return WANDERER_OF.mythical;
  if (roll < 0.15) return WANDERER_OF.legendary;
  return from((MYTHICS_OF[biome] ?? []).filter((k) => !GREAT[k].sea));
}

// The territory of one square of the grid ({ key, x, z, kind, tier, sea }), or null.
export function territoryIn(gen, cx, cz) {
  const seed = gen.seed;
  if (hash2(cx, cz, seed + 501) >= CHANCE) return null;
  for (let i = 0; i < TRIES; i++) {
    const x = cx * TERRITORY_CELL + EDGE + Math.floor(hash2(cx * 3 + i, cz, seed + 502) * (TERRITORY_CELL - EDGE * 2));
    const z = cz * TERRITORY_CELL + EDGE + Math.floor(hash2(cx, cz * 3 + i, seed + 503) * (TERRITORY_CELL - EDGE * 2));
    const t = gen.tile(x, z);
    if (t.settled || t.lava || t.ice || t.land || t.boiling) continue;
    const sea = !!(t.water && t.salt && t.bed <= -4);
    if (t.water && !sea) continue;
    if (Math.hypot(x, z) < CLEAR_OF_ORIGIN || gen.settlementsNear(x, z, CLEAR_OF_SETTLEMENTS).length) continue;
    const kind = resident(sea, t.biome, hash2(x, z, seed + 504), hash2(z, x, seed + 505));
    if (!kind) continue;
    return { key: cx + ',' + cz, x: x + 0.5, z: z + 0.5, kind, tier: GREAT[kind].tier, sea };
  }
  return null;
}

// The nearest spot to (x, z) with room for this creature to stand, at least `from` tiles from the
// player, or null. Searched ring by ring outward.
export function roomNear(game, x, z, kind, from = 6) {
  const r = bodyOf(kind), p = game.player;
  for (let ring = 0; ring <= 8; ring++) {
    const n = Math.max(1, ring * 6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, sx = x + Math.cos(a) * ring, sz = z + Math.sin(a) * ring;
      if (game.enemyCanStand(sx, sz, r) && Math.hypot(sx - p.x, sz - p.z) > from) return [sx, sz];
    }
  }
  return null;
}

export class Territories {
  constructor(game, saved) {
    this.game = game;
    const keys = (o) => Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => typeof k === 'string' && Number.isFinite(v));
    this.seen = new Set(Array.isArray(saved?.seen) ? saved.seen.filter((k) => typeof k === 'string') : []);
    this.slain = Object.fromEntries(keys(saved?.slain)); // key -> the day it comes back
    this.wounds = Object.fromEntries(keys(saved?.wounds)); // key -> its health, until dawn heals it
    this.cells = new Map();
    this.wait = 0;
  }

  toJSON() { return { seen: [...this.seen], slain: { ...this.slain }, wounds: { ...this.wounds } }; }

  at(cx, cz) {
    const key = cx + ',' + cz;
    if (!this.cells.has(key)) this.cells.set(key, territoryIn(this.game.gen, cx, cz));
    return this.cells.get(key);
  }

  byKey(key) {
    const [cx, cz] = key.split(',').map(Number);
    return this.at(cx, cz);
  }

  // Every territory whose middle is within `radius` tiles of (x, z).
  near(x, z, radius) {
    const out = [], C = TERRITORY_CELL;
    for (let cz = Math.floor((z - radius) / C); cz <= Math.floor((z + radius) / C); cz++) {
      for (let cx = Math.floor((x - radius) / C); cx <= Math.floor((x + radius) / C); cx++) {
        const t = this.at(cx, cz);
        if (t && Math.hypot(t.x - x, t.z - z) <= radius) out.push(t);
      }
    }
    return out;
  }

  alive(t) { return !(t.key in this.slain) || this.game.day >= this.slain[t.key]; }

  // Its creature, if it is out (at home, or at a disaster).
  out(t) { return this.game.enemies.find((e) => e.home === t.key) ?? null; }

  // The territories the player has seen, for the maps: back is the day a slain one returns, or null.
  marked() {
    return [...this.seen].map((key) => this.byKey(key)).filter(Boolean)
      .map((t) => ({ ...t, name: LORE[t.kind].name, back: this.alive(t) ? null : this.slain[t.key] }));
  }

  // Once a second: note the territories walked into, and wake the creature of any the player has come near.
  tick(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const g = this.game, p = g.player;
    if (!g.rules.enemies) return; // a world with no hostile creatures
    const here = g.gen.tile(Math.floor(p.x), Math.floor(p.z)), afloat = here.water && here.salt && (g.swimming || !!g.vehicle);
    for (const t of this.near(p.x, p.z, TERRITORY_WAKE)) {
      if (Math.hypot(t.x - p.x, t.z - p.z) <= TERRITORY_RADIUS && !this.seen.has(t.key)) {
        this.seen.add(t.key);
        g.toast(`${LORE[t.kind].name}'s territory. Marked on your map`);
      }
      if (!this.alive(t) || this.out(t) || g.disasters?.current?.territory === t.key) continue;
      if (t.sea && !afloat) continue; // the sea ones rise only for someone out on the deep water
      const spot = t.sea ? [t.x, t.z] : roomNear(g, t.x, t.z, t.kind);
      if (!spot) continue;
      const e = g.spawnEnemy(spot[0], spot[1], t.kind);
      e.home = t.key;
      if (t.sea) e.y = g.gen.tile(Math.floor(t.x), Math.floor(t.z)).bed + 1;
      if (this.wounds[t.key]) e.hp = Math.min(e.hp, this.wounds[t.key]);
      // the one a hunt was taken for
      const hunt = g.quests.list.find((q) => q.type === 'hunt' && q.territory === t.key && q.count < q.n);
      if (hunt) e.quest = hunt.id;
    }
  }

  // Its creature has gone: slain (back after its days), or left alive (its wounds kept until dawn).
  gone(e) {
    const t = this.byKey(e.home);
    if (!t) return;
    if (e.hp <= 0) {
      this.slain[t.key] = this.game.day + RETURN_DAYS[t.tier];
      delete this.wounds[t.key];
    } else if (e.hp < GREAT[t.kind].hp) this.wounds[t.key] = e.hp;
  }

  // Dawn: wounds heal, and those whose days are up come back.
  newDay() {
    this.wounds = {};
    for (const [key, day] of Object.entries(this.slain)) if (this.game.day >= day) delete this.slain[key];
  }
}
```

- [ ] **Step 4: Wire it into `src/game/game.js`.**

Add to the imports:

```js
import { Territories, TERRITORY_RADIUS } from './territories.js';
```

In the constructor, right after `this.encounters = new Encounters(save?.encounters);`:

```js
    this.territories = new Territories(this, save?.territories); // where the great creatures keep, and what has befallen them
```

In `wildSpawn()`, just before `if (trees >= 3 && pond) return { x, z };`, add:

```js
      if (this.territories.near(x, z, 150).length) continue; // never beside a great creature
```

and change `if (trees >= 3 && pond) return { x, z };` to stay as it is after that line.

In `serialize()`, add `territories: this.territories.toJSON(),` next to `encounters: this.encounters.toJSON(),`.

- [ ] **Step 5: Run the test.** Run `npx vitest run tests/territories.test.js`. Expected: PASS. If `list.length` is below 40, print `list.length` and lower the bound to what seed 1 actually gives. The point is "many", not an exact number.

- [ ] **Step 6: Run everything.** Run `npm test`. Expected: PASS.

---

### Task 3: Great creatures stay at home

**Files:**
- Modify: `src/game/mythics.js` (`WANDER_ODDS`)
- Modify: `src/game/game.js`:
  - imports and constants
  - constructor (`mythicTimer`)
  - `trySpawnMythic` (delete) and `trySpawnWanderer`
  - `updateEnemies`, `removeEnemy`, `killEnemy`
  - `startDay` and `tick`
- Modify: `src/ui/bigmap.js`, `src/ui/minimap.js` (territory markers)
- Test: `tests/territories.test.js`, `tests/quests.test.js` (wanderer odds test), `tests/homestead.test.js` (random mythic test)

**Interfaces:**
- Consumes: `Territories` (Task 2), `isGreat` (Task 1).
- Produces: enemies with `home: key` follow the leash. `game.removeEnemy(e)` calls `territories.gone(e)` for any `e.home`. `game.killEnemy(e)` leaves `e.hp <= 0` and `e.byPlayer = true` before removing. `startDay` calls `territories.newDay()`. `tick` calls `territories.tick(dt)`.

- [ ] **Step 1: Write the failing tests.** Append to `tests/territories.test.js` inside the `describe`:

```js
  const landTerritory = (g) => g.territories.near(0, 0, 3000).find((t) => !t.sea);

  it('never brings a great creature out at random', () => {
    const g = newGame();
    for (let i = 0; i < 3000; i++) {
      const e = g.trySpawnWanderer();
      if (!e) continue;
      expect(isGreat(ENEMY_KINDS[e.kind].tier), e.kind).toBe(false);
      g.removeEnemy(e);
    }
    for (const [day, time] of [[3, 0.2], [6, 0.7], [12, 0.2]]) {
      g.day = day;
      g.time = time;
      for (let i = 0; i < 900; i++) {
        g.wanderTimer = 0;
        g.updateEnemies(1 / 30);
      }
      expect(g.enemies.filter((e) => isGreat(ENEMY_KINDS[e.kind].tier))).toEqual([]);
      for (const e of [...g.enemies]) g.removeEnemy(e);
    }
  });

  it('wakes one when the player comes near, keeps it in its territory, and remembers its wounds until dawn', () => {
    const g = newGame(), t = landTerritory(g);
    g.time = 0.2;
    goTo(g, t.x + 45, t.z);
    g.territories.tick(1);
    expect(g.enemies.filter((e) => e.home)).toEqual([]);
    goTo(g, t.x + 20, t.z);
    g.territories.wait = 0;
    g.territories.tick(1);
    const e = g.enemies.find((x) => x.home === t.key);
    expect(e.kind).toBe(t.kind);
    expect(g.territories.seen.has(t.key)).toBe(true);
    g.territories.wait = 0;
    g.territories.tick(1);
    expect(g.enemies.filter((x) => x.home === t.key).length).toBe(1); // only the one
    // the player just outside its ground: it stays at home and does not come for them
    goTo(g, t.x + TERRITORY_RADIUS + 6, t.z);
    g.invulnerable = false;
    const health = g.player.health;
    for (let i = 0; i < 30 * 10; i++) g.updateEnemies(1 / 30);
    expect(g.player.health).toBe(health);
    expect(Math.hypot(e.x - t.x, e.z - t.z)).toBeLessThan(TERRITORY_RADIUS);
    // wounded and left behind: it keeps its wounds until dawn
    e.hp -= 50;
    const left = e.hp;
    goTo(g, t.x + 120, t.z);
    g.updateEnemies(1 / 30);
    expect(g.enemies.includes(e)).toBe(false);
    expect(g.territories.wounds[t.key]).toBe(left);
    goTo(g, t.x + 20, t.z);
    g.territories.wait = 0;
    g.territories.tick(1);
    const again = g.enemies.find((x) => x.home === t.key);
    expect(again.hp).toBe(left);
    g.removeEnemy(again);
    g.startDay();
    expect(g.territories.wounds).toEqual({});
  });

  it('comes back after its days once slain, and the save remembers', () => {
    const g = newGame(), t = landTerritory(g);
    goTo(g, t.x + 20, t.z);
    g.territories.tick(1);
    const e = g.enemies.find((x) => x.home === t.key);
    g.killEnemy(e);
    expect(g.territories.slain[t.key]).toBe(g.day + RETURN_DAYS[t.tier]);
    g.territories.wait = 0;
    g.territories.tick(1);
    expect(g.enemies.some((x) => x.home === t.key)).toBe(false);
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.territories.toJSON()).toEqual(g.territories.toJSON());
    expect(new Game({ seed: 1 }).territories.toJSON()).toEqual({ seen: [], slain: {}, wounds: {} }); // an older save
    g.day += RETURN_DAYS[t.tier] - 1;
    g.startDay(); // the morning of its return
    expect(t.key in g.territories.slain).toBe(false);
    g.territories.wait = 0;
    g.territories.tick(1);
    expect(g.enemies.some((x) => x.home === t.key)).toBe(true);
  });
```

Add to the imports at the top of the file:

```js
import { TERRITORY_RADIUS, RETURN_DAYS } from '../src/game/territories.js';
```

- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run tests/territories.test.js`. Expected: FAIL. `never brings ...` gets a hydra, behemoth or titan from the dice; the others fail because nothing calls `gone` or `newDay`.

- [ ] **Step 3: Only lesser wanderers on the dice.** In `src/game/mythics.js` replace the `WANDER_ODDS` line and its comment with:

```js
// how often each of the lesser wanderers is the one that turns up, against the others. The greater
// three keep territories and never come by chance.
export const WANDER_ODDS = { common: 42, rare: 26, unique: 15 };
```

In `src/game/game.js` `trySpawnWanderer`, replace:

```js
    if (!tier) {
      let roll = Math.random() * 100;
      tier = TIERS.find((id) => (roll -= WANDER_ODDS[id]) < 0) ?? 'common';
    }
```

with:

```js
    if (!tier) {
      const odds = Object.entries(WANDER_ODDS);
      let roll = Math.random() * odds.reduce((n, [, w]) => n + w, 0);
      tier = odds.find(([, w]) => (roll -= w) < 0)?.[0] ?? 'common';
    }
```

- [ ] **Step 4: No more random mythical creatures.** In `src/game/game.js`:
  - delete the constant `MYTHIC_EVERY` and the constructor line `this.mythicTimer = 60;`;
  - delete the whole `trySpawnMythic()` method and its comment;
  - remove `MYTHICS_OF` from the `./mythics.js` import, and add `isGreat`.

In `updateEnemies`, replace:

```js
    const mythics = this.enemies.filter((e) => ENEMY_KINDS[e.kind].mythic).length;
    // the wanderers: one abroad at a time as well, not counting any that a hunt has called out
    const wanderers = this.enemies.filter((e) => ENEMY_KINDS[e.kind].wanderer && !e.quest).length;
```

with:

```js
    // the great creatures (at home, at a disaster or called out by a hunt) do not count against the night's spawns
    const great = this.enemies.filter((e) => isGreat(ENEMY_KINDS[e.kind].tier) && !ENEMY_KINDS[e.kind].sea).length;
    // the wanderers: one abroad at a time as well, not counting any that a hunt has called out
    const wanderers = this.enemies.filter((e) => ENEMY_KINDS[e.kind].wanderer && !e.quest && !e.home).length;
```

Delete the block:

```js
    // mythical creatures: rare, one abroad at a time, each in its own country by day or night
    if (crowd > 0 && this.day >= 3 && !mythics && (this.mythicTimer -= dt) <= 0) {
      this.mythicTimer = MYTHIC_EVERY;
      if (Math.random() < 0.35 * Math.min(1.5, crowd)) this.trySpawnMythic();
    }
```

and in the night-spawn condition change `- golems - mythics <` to `- golems - great <`.

- [ ] **Step 5: The leash.** In the per-creature loop of `updateEnemies`, replace:

```js
      const spec = ENEMY_KINDS[e.kind];
      const roams = spec.mountain || spec.mythic || spec.wanderer; // abroad at any hour
      const hunting = sea ? this.swimming : roams ? true : night;
      if (away < NOTICE) this.noteCreature(e.kind);
      // what it is after: you, or a villager who is nearer to it than you are
      const prey = hunting && !sea ? this.villagers.preyNear(e, away) : null, quarry = prey ?? p;
```

with:

```js
      const spec = ENEMY_KINDS[e.kind];
      // a great creature at home keeps to its territory: it hunts only someone inside it
      const home = e.home && !e.disaster ? this.territories.byKey(e.home) : null;
      const inside = !home || Math.hypot(p.x - home.x, p.z - home.z) <= TERRITORY_RADIUS + 2;
      const roams = spec.mountain || spec.mythic || spec.wanderer; // abroad at any hour
      const hunting = (sea ? this.swimming : roams ? true : night) && inside;
      if (away < NOTICE) this.noteCreature(e.kind);
      // what it is after: you, or a villager who is nearer to it than you are (never, for one at home)
      const prey = hunting && !sea && !home && !e.disaster ? this.villagers.preyNear(e, away) : null, quarry = prey ?? p;
```

Replace the idle-wander branch:

```js
      } else if (d >= 16) {
        // idle wander
        if ((e.wait -= dt) <= 0) {
          e.wait = 2 + Math.random() * 3;
          e.tx = e.x + (Math.random() - 0.5) * 8;
          e.tz = e.z + (Math.random() - 0.5) * 8;
        }
```

with:

```js
      } else if (home && !inside && Math.hypot(home.x - e.x, home.z - e.z) > 3) {
        // the player has left its territory: back to the middle of it
        const hx = home.x - e.x, hz = home.z - e.z, hd = Math.hypot(hx, hz);
        const [ux, uz] = sea ? [hx / hd, hz / hd] : this.chase(e, home.x, home.z, dt);
        mx = ux * spec.speed * pace * dt;
        mz = uz * spec.speed * pace * dt;
      } else if (d >= 16 || (home && !inside)) {
        // idle wander, and never far from home for one that keeps a territory
        if ((e.wait -= dt) <= 0) {
          const base = home ?? e;
          e.wait = 2 + Math.random() * 3;
          e.tx = base.x + (Math.random() - 0.5) * 8;
          e.tz = base.z + (Math.random() - 0.5) * 8;
        }
```

- [ ] **Step 6: Slain or gone home.** Replace `removeEnemy` with:

```js
  removeEnemy(e) {
    const i = this.enemies.indexOf(e);
    if (i < 0) return;
    this.enemies.splice(i, 1);
    // a great creature gone: slain (back after its days), or gone home with its wounds
    if (e.home) this.territories.gone(e);
    if (e.disaster) this.disasters.gone(e);
    this.emit('enemygone', { x: e.x, z: e.z, kind: e.kind });
  }
```

(`this.disasters` arrives in Task 5. Until then, write the disaster line as `if (e.disaster) this.disasters?.gone(e);`, and Task 5 drops the `?.`.)

At the top of `killEnemy(e)`, before `this.removeEnemy(e);`, add:

```js
    e.hp = Math.min(e.hp, 0); // dead, however it came to fall
    e.byPlayer = true;
```

In `startDay`, after `this.world.newDay(this.day);`, add:

```js
    this.territories.newDay();
```

In `tick`, after `this.quests.tick(dt);`, add:

```js
    this.territories.tick(dt);
```

- [ ] **Step 7: Territories on the maps.** In `src/ui/bigmap.js` `drawMarkers()`, after the keepers loop, add:

```js
    // the territories of the great creatures you have seen: dark red, or grey while the one there is dead
    for (const t of g.territories.marked()) this.marker(t.x, t.z, t.back ? '#8a8a8a' : '#c0392b', t.back ? `${t.name} (returns day ${t.back})` : t.name);
```

In `src/ui/minimap.js`, after the quests marker line, add:

```js
    for (const t of g.territories.marked()) this.marker(t.x, t.z, t.back ? '#8a8a8a' : '#c0392b');
```

- [ ] **Step 8: Update the old tests that expect random great creatures.**

In `tests/quests.test.js`, in `sends the wanderers out, ...`, replace:

```js
    expect(seen.common).toBeGreaterThan(seen.legendary ?? 0);
    expect(seen.common).toBeGreaterThan((seen.absolute ?? 0) * 5);
```

with:

```js
    expect(seen.common).toBeGreaterThan(seen.unique ?? 0);
    expect(seen.legendary ?? 0).toBe(0); // the greater three keep territories and never come by chance
    expect(seen.mythical ?? 0).toBe(0);
    expect(seen.absolute ?? 0).toBe(0);
```

In `tests/homestead.test.js`, replace the whole test `brings one out in its own country, and never a second while it lives` with:

```js
  it('keeps them to their territories: none comes out at random, by day or by night', () => {
    const g = newGame();
    g.spawnTimer = g.golemTimer = Infinity;
    for (const [day, time] of [[3, 0.2], [5, 0.7], [9, 0.3]]) {
      g.day = day;
      g.time = time;
      for (let i = 0; i < 600; i++) g.updateEnemies(1 / 30);
    }
    expect(g.enemies.filter((x) => ENEMY_KINDS[x.kind].mythic)).toEqual([]);
    expect(g.trySpawnMythic).toBeUndefined();
  });
```

- [ ] **Step 9: Run the tests.** Run `npx vitest run tests/territories.test.js tests/quests.test.js tests/homestead.test.js`. Expected: PASS, except the hunt tests that Task 4 changes. If `wakes one when the player comes near` fails on the health check because a ranged creature still shoots, check that `hunting` is false outside the territory: the ranged branch needs `hunting`. Then run `npm test`.

---

### Task 4: Great hunts point at territories

**Files:**
- Modify: `src/game/quests.js` (`BOUNTY` export; `lair`; new `territoryHunt`; `chain` last step; `advance`; `tick`)
- Test: `tests/quests.test.js`

**Interfaces:**
- Consumes: `game.territories.near/alive/byKey` (Task 2), `isGreat` (Task 1). Task 2's `Territories.tick` tags the woken creature with `e.quest` when a hunt has `territory === key`.
- Produces: `export const BOUNTY` (used by Task 5). Hunt objects for great creatures carry `territory: key`, with `x, z` at the territory's middle.

- [ ] **Step 1: Write the failing test.** Add to `describe('great hunts', ...)` in `tests/quests.test.js`:

```js
  it('sends the hunter to a real territory for any creature of the Legendary tier and above', async () => {
    const { ENEMY_KINDS } = await import('../src/game/game.js');
    const { isGreat } = await import('../src/game/mythics.js');
    const g = newGame();
    let great = 0;
    for (const who of everyone(g).slice(0, 400)) {
      for (let round = 0; round < 12; round++) {
        g.quests.done[who.id] = round;
        const q = g.quests.make(who);
        if (q.type !== 'hunt' && !q.chain) continue;
        const last = q.chain ? q.chain.steps.at(-1) : q;
        if (!isGreat(ENEMY_KINDS[last.kind].tier)) {
          expect(last.territory).toBeUndefined();
          continue;
        }
        great++;
        const t = g.territories.byKey(last.territory);
        expect(t.kind).toBe(last.kind);
        expect([last.x, last.z]).toEqual([t.x, t.z]);
        const far = Math.hypot(t.x - who.home.x, t.z - who.home.z);
        expect(far).toBeGreaterThanOrEqual(70);
        expect(far).toBeLessThanOrEqual(400);
        expect(t.sea).toBe(false);
      }
      delete g.quests.done[who.id];
    }
    expect(great).toBeGreaterThan(5);
  });
```

- [ ] **Step 2: Run it and see it fail.** Run `npx vitest run tests/quests.test.js -t "real territory"`. Expected: FAIL, `last.territory` is undefined.

- [ ] **Step 3: Implement in `src/game/quests.js`.**

Change the imports to add `isGreat`:

```js
import { LORE, MYTHICS_OF, WANDERER_OF, TIERS, TIER_NAMES, isGreat } from './mythics.js';
```

Export the bounty: change `const BOUNTY = {` to `export const BOUNTY = {`. Add below `LAIR_FAR`:

```js
const TERRITORY_FAR = 400; // tiles: a great hunt may send you to a territory this far from the village
```

Replace `lair(v, round, roll)` with:

```js
  // A creature to hunt and where to find it. The first hunts a villager knows of are for the lesser
  // wanderers, at a lair somewhere on dry, open land a good walk from the village; the more jobs done
  // for them, the greater the creature they will trust you with. A great creature (Legendary and up)
  // is hunted in its own territory: one of the right tier near the village, or failing that a lesser
  // one; or, half the time, any Mythical creature keeping a territory near by.
  lair(v, round, roll) {
    const trust = TIERS[Math.min(TIERS.length - 1, (round >> 1) + (roll(9) < 0.3 ? 1 : 0))];
    const wanderer = roll(8) < 0.5;
    if (!wanderer || isGreat(trust)) {
      const great = wanderer ? this.territoryHunt(v, roll, trust, false) : this.territoryHunt(v, roll, 'mythical', true);
      if (great) return great;
    }
    const kind = WANDERER_OF[isGreat(trust) || !wanderer ? 'unique' : trust];
    const g = this.game;
    for (let k = 0; k < 8; k++) {
      const a = roll(6) * Math.PI * 2 + k * 0.8, far = LAIR_NEAR + roll(7) * (LAIR_FAR - LAIR_NEAR);
      const x = Math.floor(v.home.x + Math.cos(a) * far), z = Math.floor(v.home.z + Math.sin(a) * far), t = g.gen.tile(x, z);
      if (t.water || t.lava || t.ice || t.settled || t.slabs) continue;
      const tier = ENEMY_KINDS[kind].tier, [coins, xp] = BOUNTY[tier], name = LORE[kind].name;
      return {
        type: 'hunt', kind, name, tier, n: 1, count: 0, x: x + 0.5, z: z + 0.5, coins, xp,
        text: `Hunt the ${name} (${TIER_NAMES[tier]}). It lairs ${Math.round(far)} tiles to the ${bearing(v.home.x, v.home.z, x, z)}, and is marked on your map`,
      };
    }
    return null;
  }

  // A hunt for the creature of a territory near the village, alive and on land. want: the tier asked
  // for; exact: only that tier, or else (when none of it is near) any lesser great tier. Null if none.
  territoryHunt(v, roll, want, exact) {
    const ter = this.game.territories;
    const near = ter.near(v.home.x, v.home.z, TERRITORY_FAR)
      .filter((t) => !t.sea && ter.alive(t) && Math.hypot(t.x - v.home.x, t.z - v.home.z) >= LAIR_NEAR);
    const same = near.filter((t) => t.tier === want);
    const list = same.length || exact ? same : near.filter((t) => TIERS.indexOf(t.tier) <= TIERS.indexOf(want));
    if (!list.length) return null;
    const t = list[(roll(12) * list.length) | 0], far = Math.hypot(t.x - v.home.x, t.z - v.home.z);
    const [coins, xp] = BOUNTY[t.tier], name = LORE[t.kind].name;
    const hunt = {
      type: 'hunt', kind: t.kind, name, tier: t.tier, n: 1, count: 0, x: t.x, z: t.z, territory: t.key, coins, xp,
      text: `Hunt the ${name} (${TIER_NAMES[t.tier]}). It keeps a territory ${Math.round(far)} tiles to the ${bearing(v.home.x, v.home.z, t.x, t.z)}, marked on your map`,
    };
    return TIERS.indexOf(t.tier) >= CHAIN_FROM ? this.chain(v, hunt, roll) : hunt;
  }
```

(`MYTHICS_OF` is no longer used in `quests.js`; remove it from the import if nothing else uses it.)

In `chain()`, give the last step its territory. Replace:

```js
    steps.push({ type: 'hunt', kind: hunt.kind, name: hunt.name, n: 1, count: 0, x: hunt.x, z: hunt.z, text: `Now face the ${hunt.name} (${TIER_NAMES[hunt.tier]}) at its lair, marked on your map` });
```

with:

```js
    steps.push({ type: 'hunt', kind: hunt.kind, name: hunt.name, n: 1, count: 0, x: hunt.x, z: hunt.z, territory: hunt.territory, text: `Now face the ${hunt.name} (${TIER_NAMES[hunt.tier]}) in its territory, marked on your map` });
```

The chain's first step is spread from `steps[0]`, so it carries no `territory`. In `advance(q)`, add `'territory'` to the keys cleared:

```js
    for (const key of ['item', 'kind', 'name', 'x', 'z', 'count', 'territory']) delete q[key];
```

In `tick(dt)`, the territory wakes its own creature, so the quest does not call out a second. Change:

```js
      if (q.type !== 'hunt' || q.count >= q.n || Math.hypot(q.x - p.x, q.z - p.z) > LAIR_WAKE) continue;
```

to:

```js
      if (q.type !== 'hunt' || q.territory || q.count >= q.n || Math.hypot(q.x - p.x, q.z - p.z) > LAIR_WAKE) continue;
```

- [ ] **Step 4: Update the hunt tests that call creatures out.** In `tests/quests.test.js`:
  - In `sends the hunter to a lair ...`, change every `for (let i = 0; i < 5; i++) g.quests.tick(1);` to `for (let i = 0; i < 5; i++) { g.quests.tick(1); g.territories.wait = 0; g.territories.tick(1); }`, and change `expect(far).toBeLessThan(180);` to `expect(far).toBeLessThan(q.territory ? 410 : 180);`.
  - In `makes every hunt of the Mythical tier ...` step 3, change `for (let i = 0; i < 4; i++) g.quests.tick(1);` to `for (let i = 0; i < 4; i++) { g.quests.tick(1); g.territories.wait = 0; g.territories.tick(1); }`.
  - In the same test, after `const prey = g.enemies.find((e) => e.quest === q.id);`, add `expect(g.enemies.filter((e) => e.kind === q.target).length).toBe(1); // the territory's own, and no second`.
  - In `puts a herald ...`, nothing changes. The herald is still called out by the quest at its own spot.

- [ ] **Step 5: Run the tests.** Run `npx vitest run tests/quests.test.js`. Expected: PASS. If `greatHunt(g, 'absolute')` throws, no Titan territory lies within 400 tiles of any village in range for seed 1. In that case, widen `everyone(g)` for that helper to `settlementsNear(0, 0, 9000)`. Do not loosen the game rule. Then run `npm test`.

---

### Task 5: Disasters

**Files:**
- Create: `src/game/disasters.js`
- Modify: `src/game/game.js`:
  - imports and constructor (after `this.time`)
  - `serialize`, `startDay`, `tick`
  - `updateEnemies` (disaster branch), `removeEnemy` (drop `?.`)
  - `updateDefences` (broken towers, share)
- Modify: `src/game/villagers.js` (`defend`: share)
- Modify: `src/ui/hud.js`, `src/ui/style.css`, `src/ui/bigmap.js`, `src/ui/minimap.js`
- Test: `tests/territories.test.js`

**Interfaces:**
- Consumes: `territories.near/alive/byKey/wounds` (Task 2), `roomNear` (Task 2), `BOUNTY` (Task 4), `isGreat` (Task 1), `ENEMY_KINDS`, `bodyOf`, `reachOf` from `game.js`, `OBJECTS` from `world/objects.js`, `TOP_LEVEL` from `world/worldstate.js`.
- Produces (from `disasters.js`):
  - `class Disasters` with fields `next: number`, `current: {place, placeName, name, kind, territory, x, z, from: {x, z}, hp, broken} | null` and `ruins: [{x, z, day}]`
  - methods `tick(dt)`, `start() -> current|null`, `move(e, dt)`, `gone(e)`, `newDay()`, `ruinedNear(x, z) -> boolean`, `toJSON()`
  - constants `DEFENDER_SHARE`, `FIRST_DISASTER`, `OFFSCREEN_BREAKS`, `REBUILD_DAYS`

  `game.disasters` is set in the constructor after `this.day`.

- [ ] **Step 1: Write the failing tests.** Append a new `describe` to `tests/territories.test.js`:

```js
describe('disasters', () => {
  const castleOf = (g) => g.gen.settlementsNear(0, 0, 4000).find((s) => s.kind === 'castle' && g.territories.near(s.x, s.z, 600).some((t) => !t.sea));
  // stand in the castle yard: the castle is then the nearest place to the player
  const inYard = (g, st) => goTo(g, st.x - 2 + 0.5, st.z + 11 + 0.5);

  it('comes on its day at dusk, at the castle nearest the player, and not before', () => {
    const g = newGame(), st = castleOf(g);
    expect(g.disasters.next).toBe(FIRST_DISASTER);
    inYard(g, st);
    g.day = FIRST_DISASTER - 1;
    g.time = 0.6;
    g.disasters.tick(0.1);
    expect(g.disasters.current).toBe(null);
    g.day = FIRST_DISASTER;
    g.time = 0.5;
    g.disasters.tick(0.1);
    expect(g.disasters.current).toBe(null);
    g.time = 0.57;
    g.disasters.tick(0.1);
    const d = g.disasters.current;
    expect(d.place).toBe(st.key);
    const t = g.territories.byKey(d.territory);
    expect(t.kind).toBe(d.kind);
    expect(t.sea).toBe(false);
    // the player is there, so it comes
    g.disasters.tick(0.1);
    const e = g.enemies.find((x) => x.disaster);
    expect(e.kind).toBe(d.kind);
    // with no hostile creatures in the world, none ever comes
    const calm = newGame();
    calm.rules = { ...calm.rules, enemies: 0 }; // a copy: the rules object may be shared with other games
    inYard(calm, st);
    calm.day = 9;
    calm.time = 0.6;
    calm.disasters.tick(0.1);
    expect(calm.disasters.current).toBe(null);
  });

  it('smashes through the walls, pays a bounty when slain, and the walls are rebuilt three days on', () => {
    const g = newGame(), st = castleOf(g);
    inYard(g, st);
    g.invulnerable = true;
    g.day = FIRST_DISASTER;
    g.time = 0.6;
    const d = g.disasters.start();
    g.disasters.tick(0.1);
    const e = g.enemies.find((x) => x.disaster);
    for (let i = 0; i < 10 * 180 && !g.disasters.ruins.length; i++) {
      g.updateEnemies(1 / 10);
      g.disasters.tick(1 / 10);
    }
    expect(d.broken).toBeGreaterThan(0);
    expect(g.disasters.ruins.length).toBe(d.broken);
    const ruin = g.disasters.ruins[0];
    expect(g.gen.settledCell(ruin.x, ruin.z).obj).toBeTruthy(); // a piece of the castle
    expect(g.world.get(ruin.x, ruin.z)).toBe(null); // and it is down
    // slain by the player: the place is saved, the bounty paid, the territory empty for its days
    const coins = g.inv.count('coin');
    g.killEnemy(e);
    expect(g.disasters.current).toBe(null);
    expect(g.inv.count('coin') - coins).toBeGreaterThanOrEqual(BOUNTY[ENEMY_KINDS[e.kind].tier][0]);
    expect(g.territories.slain[d.territory]).toBe(g.day + RETURN_DAYS[ENEMY_KINDS[e.kind].tier]);
    expect(g.disasters.next).toBeGreaterThanOrEqual(g.day + 5);
    expect(g.disasters.next).toBeLessThanOrEqual(g.day + 7);
    // three mornings later the castle stands again
    for (let i = 0; i < REBUILD_DAYS; i++) g.startDay('sleep');
    expect(g.world.get(ruin.x, ruin.z)?.t).toBe(g.gen.settledCell(ruin.x, ruin.z).obj.t);
    expect(g.disasters.ruins).toEqual([]);
  });

  it('wrecks the place by dawn if nobody comes, and rebuilds all but what the player has built over', () => {
    const g = newGame(), st = castleOf(g);
    inYard(g, st);
    g.day = FIRST_DISASTER;
    g.time = 0.6;
    const d = g.disasters.start();
    goTo(g, st.x + 200, st.z); // and away
    g.disasters.tick(0.1);
    expect(g.enemies.some((x) => x.disaster)).toBe(false);
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.disasters.current).toEqual(d);
    g.startDay('sleep');
    expect(g.disasters.current).toBe(null);
    expect(g.disasters.ruins.length).toBe(OFFSCREEN_BREAKS);
    const [mine, ...rest] = g.disasters.ruins;
    g.world.set(mine.x, mine.z, { t: 'wood_wall', placed: true });
    for (let i = 0; i < REBUILD_DAYS; i++) g.startDay('sleep');
    expect(g.world.get(mine.x, mine.z).t).toBe('wood_wall');
    for (const r of rest) expect(g.world.get(r.x, r.z)?.t).toBe(g.gen.settledCell(r.x, r.z).obj.t);
  });
});
```

Add to the imports:

```js
import { FIRST_DISASTER, OFFSCREEN_BREAKS, REBUILD_DAYS } from '../src/game/disasters.js';
import { BOUNTY } from '../src/game/quests.js';
```

- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run tests/territories.test.js -t disasters`. Expected: FAIL, the module `disasters.js` cannot be found.

- [ ] **Step 3: Create `src/game/disasters.js`:**

```js
import { hash2 } from '../core/noise.js';
import { LORE } from './mythics.js';
import { ENEMY_KINDS, bodyOf, reachOf } from './game.js';
import { BOUNTY } from './quests.js';
import { roomNear } from './territories.js';
import { OBJECTS } from '../world/objects.js';
import { TOP_LEVEL } from '../world/worldstate.js';

// Disasters: every few days a great creature leaves its territory at dusk and attacks the castle or
// village nearest the player. It smashes what stands in its way and strikes whoever is near; towers
// and guards do little to it. Killed, it pays a bounty; at dawn it goes home either way. Whatever of
// the place it broke is rebuilt three days later.
export const FIRST_DISASTER = 7; // the day of the first
export const DISASTER_REACH = 250; // tiles: the place is the nearest castle or village this close to the player
const DISASTER_FROM = 600; // tiles: the attacker keeps a territory this close to the place
export const DISASTER_NEAR = 60; // tiles: the creature is at the place while the player is this close to it
export const SMASH_HITS = 3; // blows to bring down one piece
const SMASH_EVERY = 1.3, STUCK = 0.4; // seconds between blows, and held up this long before it starts
export const OFFSCREEN_BREAKS = 20; // pieces down by dawn when nobody came
export const REBUILD_DAYS = 3;
export const DEFENDER_SHARE = 0.2; // towers and guards do a fifth of their damage to a great creature
const DUSK = 0.56;

// What a great creature can bring down: anything solid on the ground, but never a chest with things in it.
const smashable = (o) => !!o && !o.items?.some(Boolean) && o.t !== 'lostbag' &&
  !!(OBJECTS[o.t]?.block || OBJECTS[o.t]?.door || OBJECTS[o.t]?.solid || o.t === 'gate');

export class Disasters {
  constructor(game, saved) {
    this.game = game;
    this.next = Number.isFinite(saved?.next) ? saved.next : Math.max(FIRST_DISASTER, game.day + 1);
    const c = saved?.current;
    this.current = c && typeof c.kind === 'string' && ENEMY_KINDS[c.kind] && typeof c.place === 'string' && typeof c.territory === 'string' &&
      [c.x, c.z, c.hp, c.broken, c.from?.x, c.from?.z].every(Number.isFinite) ? { ...c, from: { ...c.from } } : null;
    this.ruins = (Array.isArray(saved?.ruins) ? saved.ruins : [])
      .filter((r) => Number.isInteger(r?.x) && Number.isInteger(r?.z) && Number.isFinite(r?.day)).map((r) => ({ x: r.x, z: r.z, day: r.day }));
    this.hits = new Map(); // "x,z" -> blows a piece can still take
  }

  toJSON() { return { next: this.next, current: this.current, ruins: this.ruins }; }

  // The settlement the current disaster is at.
  place() {
    const [cx, cz] = this.current.place.split(',').map(Number);
    return this.game.gen.settlementFor(cx, cz);
  }

  creature() { return this.game.enemies.find((e) => e.disaster) ?? null; }

  // Has a disaster broken the piece at, or next to, this tile? A tower that has does not shoot.
  ruinedNear(x, z) { return this.ruins.some((r) => Math.abs(r.x - x) <= 1 && Math.abs(r.z - z) <= 1); }

  tick() {
    const g = this.game;
    if (!this.current && g.day >= this.next && g.time >= DUSK && g.rules.enemies > 0) this.start();
    const d = this.current;
    if (!d) return;
    const p = g.player, e = this.creature(), near = Math.hypot(p.x - d.x, p.z - d.z) <= DISASTER_NEAR;
    if (near && !e) this.arrive();
    else if (!near && e) g.removeEnemy(e); // its health is kept in `current` by gone()
  }

  // Begin one now: the nearest place to the player, and the nearest great creature on land to it.
  start() {
    const g = this.game, p = g.player;
    this.next = g.day + 1; // if nothing comes of it, try again tomorrow
    const dist = (a, x, z) => Math.hypot(a.x - x, a.z - z);
    const place = g.gen.settlementsNear(p.x, p.z, DISASTER_REACH).sort((a, b) => dist(a, p.x, p.z) - dist(b, p.x, p.z))[0];
    if (!place) return null;
    const out = new Set(g.enemies.filter((e) => e.home).map((e) => e.home));
    const t = g.territories.near(place.x, place.z, DISASTER_FROM).filter((x) => !x.sea && g.territories.alive(x) && !out.has(x.key))
      .sort((a, b) => dist(a, place.x, place.z) - dist(b, place.x, place.z))[0];
    if (!t) return null;
    const max = ENEMY_KINDS[t.kind].hp, name = LORE[t.kind].name;
    this.current = {
      place: place.key, placeName: place.name, name, kind: t.kind, territory: t.key, x: place.x + 0.5, z: place.z + 0.5,
      from: { x: t.x, z: t.z }, hp: Math.min(max, g.territories.wounds[t.key] ?? max), broken: 0,
    };
    g.toast(`The ${name} has left its territory and is marching on ${place.name}! Defend it before dawn`);
    g.emit('disaster', { state: 'start', disaster: this.current });
    return this.current;
  }

  // The player is near: it comes up out of the country on the side its home lies.
  arrive() {
    const g = this.game, d = this.current, st = this.place();
    const len = Math.hypot(d.from.x - d.x, d.from.z - d.z) || 1, out = (st?.radius ?? 20) + 8;
    const spot = roomNear(g, d.x + ((d.from.x - d.x) / len) * out, d.z + ((d.from.z - d.z) / len) * out, d.kind, 0);
    if (!spot) return null;
    const e = g.spawnEnemy(spot[0], spot[1], d.kind);
    Object.assign(e, { home: d.territory, disaster: true, hp: d.hp });
    return e;
  }

  // Can it stand here? Only water and lava stop it; ledges and cliffs do not.
  clear(x, z, body) { return !this.game.blocked(x, z, body, true) && !this.game.gen.tile(Math.floor(x), Math.floor(z)).lava; }

  // The piece nearest in front of it, within its reach, that it can bring down; or null.
  inTheWay(e, ux, uz, body) {
    const g = this.game, r = Math.ceil(body + 1.6);
    let best = null, score = 0.2;
    for (let tz = Math.floor(e.z) - r; tz <= Math.floor(e.z) + r; tz++) {
      for (let tx = Math.floor(e.x) - r; tx <= Math.floor(e.x) + r; tx++) {
        if (!smashable(g.world.get(tx, tz))) continue;
        const ox = tx + 0.5 - e.x, oz = tz + 0.5 - e.z, od = Math.hypot(ox, oz) || 0.01;
        if (od > body + 1.6) continue;
        const s = (ox * ux + oz * uz) / od - od * 0.05;
        if (s > score) {
          best = { x: tx, z: tz };
          score = s;
        }
      }
    }
    return best;
  }

  // Each frame, for the creature of the disaster: strike whoever is in reach, and make for the
  // middle of the place (or for whoever is close), smashing through what is in the way.
  move(e, dt) {
    const g = this.game, d = this.current, spec = ENEMY_KINDS[e.kind], body = bodyOf(e.kind), reach = reachOf(e.kind), p = g.player;
    if (!d) return;
    e.cool -= dt;
    e.strike = Math.max(0, (e.strike ?? 0) - dt);
    if (e.slow > 0) e.slow -= dt;
    if (e.stun > 0) {
      e.stun -= dt;
      return;
    }
    let foe = p, best = Math.hypot(p.x - e.x, p.z - e.z);
    for (const v of g.villagers.list) {
      const dv = Math.hypot(v.x - e.x, v.z - e.z);
      if (dv < best) {
        foe = v;
        best = dv;
      }
    }
    if (best < reach + 0.3 && e.cool <= 0) {
      e.cool = 1.3;
      e.strike = 0.35;
      if (foe === p) g.hurt(spec.damage * g.rules.enemyDamage, e);
      else g.villagers.hurt(foe, spec.damage);
    }
    const goal = best < 10 ? foe : d, dx = goal.x - e.x, dz = goal.z - e.z, dist = Math.hypot(dx, dz);
    e.moving = false;
    if (dist < reach * 0.7) return;
    const ux = dx / dist, uz = dz / dist, step = spec.speed * (e.slow > 0 ? 0.5 : 1) * dt;
    e.dir = Math.atan2(-uz, ux);
    if (this.clear(e.x + ux * step, e.z + uz * step, body)) {
      e.x += ux * step;
      e.z += uz * step;
      e.moving = true;
      e.held = 0;
    } else {
      const target = this.inTheWay(e, ux, uz, body);
      if (target) {
        e.held = (e.held ?? 0) + dt;
        if (e.held >= STUCK && (e.smash = (e.smash ?? 0) - dt) <= 0) {
          e.smash = SMASH_EVERY;
          e.strike = 0.35;
          this.smash(target.x, target.z);
        }
      } else {
        // nothing to break: step round whatever it is (water, a cliff of the sea)
        for (const turn of [0.8, -0.8, 1.6, -1.6]) {
          const a = Math.atan2(uz, ux) + turn, sx = e.x + Math.cos(a) * step, sz = e.z + Math.sin(a) * step;
          if (!this.clear(sx, sz, body)) continue;
          e.x = sx;
          e.z = sz;
          e.moving = true;
          break;
        }
      }
    }
    e.y = g.ground(e.x, e.z);
  }

  // One blow on the piece at (x, z); the last brings it down.
  smash(x, z) {
    const g = this.game, key = x + ',' + z, o = g.world.get(x, z);
    if (!o) return;
    const left = (this.hits.get(key) ?? SMASH_HITS) - 1;
    g.emit('hit', { x, z, object: o.t, destroyed: left <= 0 });
    if (left > 0) return void this.hits.set(key, left);
    this.hits.delete(key);
    this.breakColumn(x, z);
  }

  // Bring down the piece on the ground here and everything built above it: walls, windows and roofs
  // on every storey (floors stay). A piece of the settlement's own is remembered, to be rebuilt.
  breakColumn(x, z) {
    const g = this.game, w = g.world, o = w.get(x, z), planned = !!g.gen.settledCell(x, z)?.obj;
    w.remove(x, z, g.day, planned ? 0 : OBJECTS[o?.t]?.regrow ?? 0);
    if (planned) {
      for (let l = 1; l <= TOP_LEVEL; l++) {
        if (w.getAt(x, z, l)) w.put(x, z, l, 'obj', null);
        if (w.getRoof(x, z, l)) w.put(x, z, l, 'roof', null);
      }
      if (w.getRoof(x, z)) w.setRoof(x, z, null);
      this.ruins.push({ x, z, day: g.day });
      if (this.current) this.current.broken++; // trees and the like knocked aside on the way do not count
    }
  }

  // Nobody came: by dawn this many of the place's pieces are down, the same ones for the same night.
  breakAway(n) {
    const g = this.game, st = this.place();
    if (!st || n <= 0) return;
    const pieces = [];
    for (const [k, cell] of st.cells) {
      if (!smashable(cell.obj)) continue;
      const [dx, dz] = k.split(',').map(Number), x = st.x + dx, z = st.z + dz;
      if (smashable(g.world.get(x, z))) pieces.push([x, z]);
    }
    const order = (a) => hash2(a[0], a[1], g.seed + g.day);
    pieces.sort((a, b) => order(a) - order(b));
    for (const [x, z] of pieces.slice(0, n)) this.breakColumn(x, z);
  }

  // Its creature has gone: walked off with the player away (its health kept), or brought down.
  gone(e) {
    const g = this.game, d = this.current;
    if (!d) return;
    if (e.hp > 0) {
      d.hp = e.hp;
      return;
    }
    if (e.byPlayer) {
      const [coins, xp] = BOUNTY[ENEMY_KINDS[e.kind].tier];
      g.give('coin', coins);
      g.gainXp(xp);
      g.toast(`You have saved ${d.placeName} from the ${d.name}. ${coins} coins from its people`);
    } else g.toast(`The defenders of ${d.placeName} have brought down the ${d.name}`);
    this.finish();
  }

  finish() {
    const g = this.game;
    g.emit('disaster', { state: 'end', disaster: this.current });
    this.current = null;
    this.hits.clear();
    this.next = g.day + 5 + ((hash2(g.day, 17, g.seed) * 3) | 0);
  }

  // Dawn: a disaster still going ends (what nobody stopped is done by now), and what fell three or
  // more days ago is rebuilt, unless the player has built something of their own there since.
  newDay() {
    const g = this.game, w = g.world, d = this.current;
    if (d) {
      this.breakAway(OFFSCREEN_BREAKS - d.broken);
      const e = this.creature();
      if (e) g.removeEnemy(e); // home, with its wounds (see Territories.gone)
      else if (d.hp < ENEMY_KINDS[d.kind].hp) g.territories.wounds[d.territory] = d.hp;
      g.toast(`The ${d.name} has gone back to its territory. ${d.placeName} will rebuild`);
      this.finish();
    }
    this.ruins = this.ruins.filter((r) => {
      if (g.day - r.day < REBUILD_DAYS) return true;
      const key = r.x + ',' + r.z;
      if (w.over.get(key)?.t === 'empty') {
        w.over.delete(key);
        for (let l = 1; l <= TOP_LEVEL; l++) w.upper.delete(key + ',' + l);
        w.roofs.delete(key);
        w.changed(r.x, r.z);
      }
      return false;
    });
  }
}
```

- [ ] **Step 4: Wire it into `src/game/game.js`.**

Imports:

```js
import { Disasters, DEFENDER_SHARE } from './disasters.js';
```

Constructor: right after `this.time = save?.time ?? 0.08; ...`, add:

```js
    this.disasters = new Disasters(this, save?.disasters); // a great creature attacking a castle or village
```

In `serialize()`, next to `territories`: `disasters: this.disasters.toJSON(),`.

In `startDay`, after `this.territories.newDay();`: `this.disasters.newDay();`.

In `tick`, after `this.territories.tick(dt);`: `this.disasters.tick(dt);`.

In `removeEnemy`, change `this.disasters?.gone(e)` to `this.disasters.gone(e)`.

In `updateEnemies`, right after the poison block (the one that ends `continue; } }` after `this.killEnemy(e);`) and before `if (e.hp <= 0 || away > 48) {`, add:

```js
      // the creature of a disaster goes its own way: into the place it has come to wreck
      if (e.disaster) {
        if (e.hp <= 0) this.removeEnemy(e);
        else this.disasters.move(e, dt);
        continue;
      }
```

In `updateDefences`, change:

```js
        if (this.towerCool.has(key)) continue;
```

to:

```js
        if (this.towerCool.has(key) || this.disasters.ruinedNear(tower.x, tower.z)) continue; // a broken tower looses nothing
```

and change `e.hp -= TOWER_HIT;` to:

```js
        e.hp -= TOWER_HIT * (isGreat(ENEMY_KINDS[e.kind].tier) ? DEFENDER_SHARE : 1);
```

- [ ] **Step 5: Guards do a fifth too.** In `src/game/villagers.js`, change the mythics import to:

```js
import { MYTHICS, WANDERERS, isGreat } from './mythics.js';
```

and in `defend(v, dt)` change `foe.hp -= GUARD_HIT;` to:

```js
      const great = isGreat((MYTHICS[foe.kind] ?? WANDERERS[foe.kind])?.tier);
      foe.hp -= GUARD_HIT * (great ? 0.2 : 1); // a great creature shrugs off most of it (DEFENDER_SHARE)
```

(The `0.2` is literal here because `villagers.js` must not import `disasters.js`, which imports `game.js`. The comment names the constant it mirrors.)

- [ ] **Step 6: The warning on the HUD and the maps.** In `src/ui/hud.js`, replace:

```js
    const jobs = g.quests.list, quests = $('quests');
    const lines = jobs.map((q) => {
```

with:

```js
    const jobs = g.quests.list, quests = $('quests'), dis = g.disasters.current;
    const lines = [...(dis ? [`Disaster|The ${dis.name} is attacking ${dis.placeName}|defend`] : []), ...jobs.map((q) => {
```

close the `map` with `})].join('\n');` instead of `}).join('\n');`. Change `quests.hidden = !jobs.length;` to `quests.hidden = !lines;`, and `row.className = state.startsWith('done') ? 'ready' : '';` to:

```js
        row.className = state === 'defend' ? 'danger' : state.startsWith('done') ? 'ready' : '';
```

In `src/ui/style.css`, after `#quests .ready b { ... }`, add:

```css
#quests .danger small, #quests .danger b { color: #ff7a6a; }
```

In `src/ui/bigmap.js` `drawMarkers()`, after the territories line:

```js
    const dis = g.disasters.current;
    if (dis) this.marker(dis.x, dis.z, '#ff2a2a', `Disaster: ${dis.name}`, true);
```

In `src/ui/minimap.js`, after the territories line:

```js
    if (g.disasters.current) this.marker(g.disasters.current.x, g.disasters.current.z, '#ff2a2a', true);
```

- [ ] **Step 7: Run the tests.** Run `npx vitest run tests/territories.test.js`. Expected: PASS.
  - If `smashes through the walls` never breaks anything, print `e.x, e.z`, the distance to `d` and `e.held` every 100 steps. Check whether it is stuck on something `smashable` rejects, or whether `blocked(..., true)` refuses its body on open ground. Fix the cause in `disasters.js`; do not raise the step count past 180 s.
  - If `castleOf` returns undefined, widen its search to 8000.

  Then run `npm test`. Any other test that ticks a game to day 7 at dusk near a settlement can now get a disaster. If one fails for that reason, set `g.disasters.next = Infinity` in that test and add a comment.

---

### Task 6: Check it in the running game

**Files:** none (dev server only, unless a bug turns up)

- [ ] **Step 1:** Start the dev server with the Browser pane: `preview_start` with the project's launch configuration (create `.claude/launch.json` with `npm run dev`, port 5173, if missing). Open a new world.
- [ ] **Step 2:** Open the journal (J). Confirm the sections read Animals, Common · 4, Rare · 5, Unique · 1, Legendary · 1, Mythical · 37, Absolute · 1. Confirm a great creature's page says "Keeps a territory in …". Take a screenshot.
- [ ] **Step 3:** With `javascript_tool`, find the nearest land territory (`game.territories.near(game.player.x, game.player.z, 2000).find(t => !t.sea)`). Teleport 20 tiles from it and confirm three things: the creature appears, the toast reads "<Name>'s territory. Marked on your map", and the big map (M) shows the dark red marker. Take a screenshot.
- [ ] **Step 4:** Teleport into a castle yard. Set `game.day = game.disasters.next; game.time = 0.57`. Confirm the warning toast and the HUD line, and the marker on both maps. Watch the creature come and break the wall, with the hits shown and the wall gone. Take a screenshot.
- [ ] **Step 5:** Kill it with dev invulnerability and a strong weapon (or set its `hp` to 1 and strike). Confirm the bounty toast. Call `game.startDay('sleep')` three times and confirm the walls are back. Take a screenshot.
- [ ] **Step 6:** `read_console_messages` with `onlyErrors`. Expected: none.
- [ ] **Step 7:** Run `npm test` once more. Report to the user what was checked and anything that could not be.
