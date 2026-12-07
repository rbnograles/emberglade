import { describe, it, expect } from 'vitest';
import { HEADROOM, PLAYER_HEIGHT, CUBE, cubeLevel, floorOf, surfaces, slabTopBelow, ceilingAbove, solidAt, solids } from '../../src/world/terrain/columns.js';
import { Landforms, LAYERS, settle } from '../../src/world/terrain/landforms.js';
import { Worldgen, WATER_Y } from '../../src/world/generation/worldgen.js';
import { BIOMES, LAND_NAMES, ROCK_COLORS, placeName, roofColour } from '../../src/world/terrain/biomes.js';
import { WORLD_TYPES } from '../../src/world/geography/worldtypes.js';
import { Game, needsRelocation, VEHICLES, HOTBAR, CAN_CAPACITY } from '../../src/game/simulation/game.js';
import { FLASK_DRINKS } from '../../src/game/equipment/items.js';
import { canAim } from '../../src/ui/controls/touch-actions.js';
import { STOREY } from '../../src/world/generation/worldstate.js';
import { Encounters, suitsSite } from '../../src/game/creatures/encounters.js';
import { KEEPER_BY_ID } from '../../src/game/settlements/keepers.js';
import { buildTerrain, gaps, CHUNK } from '../../src/render/environment/terrain.js';

const land = (h, slabs) => ({ h, water: false, bed: null, slabs });
const sea = (bed, slabs) => ({ h: -0.3, water: true, bed, slabs });

describe('a tile read as a column of rock and air', () => {
  it('knows its floor and the heights that can be stood on', () => {
    expect(HEADROOM).toBe(2);
    expect(PLAYER_HEIGHT).toBe(1.5);
    expect(floorOf(land(3))).toBe(3);
    expect(floorOf(sea(-4))).toBe(-4);
    expect(surfaces(land(1))).toEqual([1]);
    expect(surfaces(land(1, [[4, 6], [9, 10]]))).toEqual([1, 6, 10]);
  });

  it('finds the rock under and over a height', () => {
    const t = land(0, [[4, 6], [9, 10]]);
    expect(slabTopBelow(t, 3)).toBe(-Infinity);
    expect(slabTopBelow(t, 6)).toBe(6);
    expect(slabTopBelow(t, 20)).toBe(10);
    expect(slabTopBelow(land(0), 20)).toBe(-Infinity);
    expect(ceilingAbove(t, 0)).toBe(4);
    expect(ceilingAbove(t, 6)).toBe(9);
    expect(ceilingAbove(t, 10)).toBe(Infinity);
    expect(ceilingAbove(land(0), 0)).toBe(Infinity);
  });

  it('tells whether rock lies between two heights', () => {
    const t = land(0, [[4, 6]]);
    expect(solidAt(t, 0, 4)).toBe(false); // touching the underside is not inside it
    expect(solidAt(t, 0, 4.5)).toBe(true);
    expect(solidAt(t, 6, 8)).toBe(false); // standing on top is not inside it
    expect(solidAt(t, 5, 5.5)).toBe(true);
    expect(solidAt(land(0), 0, 100)).toBe(false);
  });

  it('lists its solid ranges from the bottom up', () => {
    expect(solids(land(2))).toEqual([[-Infinity, 2]]);
    expect(solids(sea(-4, [[2, 5]]))).toEqual([[-Infinity, -4], [2, 5]]);
  });
});

// Worlds with nothing in them but what the landforms need: all land, or all shallow sea.
const allLand = (seed) => new Landforms({ seed, sea: 0, rugged: 1, continent: () => 1, plain: () => true });
const allSea = (seed) => new Landforms({ seed, sea: 0, rugged: 1, continent: () => -0.01, plain: () => true });
const GROUND = { h: 0, water: false, salt: false, bed: null };
const SEA = { h: -0.3, water: true, salt: true, bed: -4 };
const topOf = (form) => Math.max(form.h ?? -Infinity, ...(form.slabs ?? []).map((s) => s[1]));
const of = (list, id) => list.filter((f) => f.layer.id === id);

// Do the slabs of a reshaped tile obey the rules? floor: the ground they stand over.
function slabsAreSound(slabs, floor) {
  for (const [lo, hi] of slabs) {
    if ((lo * 2) % 1 || (hi * 2) % 1 || hi - lo < 0.5 || lo < floor + HEADROOM) return false;
    floor = hi;
  }
  return true;
}

// The ground of a world made of landforms over one kind of base tile, read tile by tile as the
// game reads it.
function reshaped(forms, base) {
  const tiles = new Map();
  return (x, z) => {
    const key = x + ',' + z;
    if (!tiles.has(key)) {
      const form = forms.at(x, z, base) ?? {};
      tiles.set(key, { ...base, water: base.water && !form.dry, ...form });
    }
    return tiles.get(key);
  };
}

// The game's own step rules: a swimmer floats this high (the surface less the float sink), and can
// haul themselves out only onto ground no higher than BANK (the bank lip above that). On land a
// step up is at most half a tile.
const SWIM = WATER_Y - 0.95, BANK = SWIM + 1.45;

// Can someone walk from outside a landform to its top, by those rules?
// Every surface counts: the ground, and the top of any slab (a cave's roof is walked on like a bench).
// They keep to the routes and to rock at least as high as the first tier, as a climber would.
// tile(x, z): the tile at a spot, with h, water and slabs as Worldgen.tile gives them
function climbs(tile, f, step = 0.5) {
  const first = f.tiers[0], out = first.r * (1 + f.layer.amp) + f.layer.lip;
  const sx = Math.round(f.x + Math.cos(first.a0) * out), sz = Math.round(f.z + Math.sin(first.a0) * out);
  const firstTop = step === CUBE ? cubeLevel(first.hi) : first.hi;
  const peak = step === CUBE ? cubeLevel(f.h) : f.h;
  // the highest surface of a tile that can be stepped onto from height `from` (SWIM: in the water)
  const stepTo = (t, from) => {
    const top = from === SWIM ? BANK : from + step;
    let best = t.water ? SWIM : t.h;
    for (const [, hi] of t.slabs ?? []) if (hi <= top) best = Math.max(best, hi);
    return best <= top ? best : null;
  };
  const seen = new Set([sx + ',' + sz]), queue = [[sx, sz, stepTo(tile(sx, sz), 99)]];
  while (queue.length) {
    const [x, z, y] = queue.shift();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz, key = nx + ',' + nz;
      if (seen.has(key) || Math.hypot(nx - f.x, nz - f.z) > f.reach) continue;
      const t = tile(nx, nz), ny = stepTo(t, y);
      if (ny === null || (!t.path && ny < firstTop)) continue;
      if (ny === peak && !t.path) return true;
      seen.add(key);
      queue.push([nx, nz, ny]);
    }
  }
  return false;
}

describe('settling the rock above a tile', () => {
  it('joins rock that is too close to the ground onto the ground', () => {
    expect(settle(0, [[1, 3]], false)).toEqual({ h: 3, slabs: undefined });
    expect(settle(4, [[3, 4]], false)).toEqual({ h: 4, slabs: undefined });
  });
  it('sorts slabs and merges those without headroom between them', () => {
    expect(settle(0, [[5, 6], [2, 3]], false)).toEqual({ h: 0, slabs: [[2, 3], [5, 6]] });
    expect(settle(0, [[2, 3], [4, 6]], false)).toEqual({ h: 0, slabs: [[2, 6]] });
  });
  it('never fills the sea in: rock over water is trimmed to leave headroom', () => {
    expect(settle(-0.3, [[1, 5]], true)).toEqual({ h: -0.3, slabs: [[2, 5]] });
    expect(settle(-0.3, [[1, 2]], true)).toEqual({ h: -0.3, slabs: undefined });
  });
});

describe('landforms planned from the seed', () => {
  it('gives the same answer for the same seed', () => {
    const a = allLand(5), b = allLand(5);
    const f = of(a.near(0, 0, 4000), 'plateau')[0];
    for (let x = f.x - 60; x <= f.x + 60; x += 7) {
      for (let z = f.z - 60; z <= f.z + 60; z += 7) expect(a.at(x, z, GROUND)).toEqual(b.at(x, z, GROUND));
    }
  });

  it('raises plateaus and mesas inland, stacks and islands at sea', () => {
    for (const seed of [5, 11]) {
      const inland = allLand(seed).near(0, 0, 4000), coast = allSea(seed).near(0, 0, 1500);
      expect(of(inland, 'plateau').length).toBeGreaterThan(5);
      expect(of(inland, 'mesa').length).toBeGreaterThan(5);
      expect(of(inland, 'stack').length + of(inland, 'island').length).toBe(0);
      expect(of(coast, 'stack').length).toBeGreaterThan(50);
      expect(of(coast, 'island').length).toBeGreaterThan(5);
    }
  });

  it('makes each as tall as it says, within the range of its kind', () => {
    const land = allLand(5), sea = allSea(5);
    for (const [forms, base, id] of [[land, GROUND, 'plateau'], [sea, SEA, 'stack'], [sea, SEA, 'island']]) {
      const layer = LAYERS.find((l) => l.id === id);
      for (const f of of(forms.near(0, 0, 3000), id).slice(0, 8)) {
        expect(f.h).toBeGreaterThanOrEqual(layer.h[0]);
        expect(f.h).toBeLessThanOrEqual(layer.h[1]);
        expect(topOf(forms.at(f.x, f.z, base))).toBe(f.h);
      }
    }
  });

  it('keeps clear of the heart of the world and of each other', () => {
    const all = [...allLand(5).near(0, 0, 4000)];
    for (const f of [...all, ...allSea(5).near(0, 0, 1500)]) expect(Math.hypot(f.x, f.z) - f.reach).toBeGreaterThanOrEqual(200);
    for (const a of all) {
      for (const b of all) if (a.layer !== b.layer) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(a.reach + b.reach);
    }
  });

  it('only makes slabs that obey the rules', () => {
    const sea = allSea(11), land = allLand(11);
    let slabTiles = 0;
    for (const [forms, base, id, step] of [[sea, SEA, 'stack', 1], [sea, SEA, 'island', 1], [land, GROUND, 'plateau', 2], [land, GROUND, 'mesa', 3]]) {
      for (const f of of(forms.near(0, 0, 4000), id).slice(0, 3)) {
        const reach = Math.ceil(f.reach);
        for (let x = f.x - reach; x <= f.x + reach; x += step) {
          for (let z = f.z - reach; z <= f.z + reach; z += step) {
            const form = forms.at(x, z, base);
            if (!form?.slabs) continue;
            slabTiles++;
            const dry = form.dry || !base.water;
            expect(slabsAreSound(form.slabs, dry ? form.h : 0), `${id} at ${x},${z}`).toBe(true);
          }
        }
      }
    }
    expect(slabTiles).toBeGreaterThan(500);
  });

  it('turns none of the ground under an arch or a lip into land', () => {
    const sea = allSea(5);
    const f = of(sea.near(0, 0, 1500), 'stack')[0];
    let over = 0;
    for (let x = f.x - 20; x <= f.x + 20; x++) {
      for (let z = f.z - 20; z <= f.z + 20; z++) {
        const form = sea.at(x, z, SEA);
        if (form?.slabs && !form.dry) {
          over++;
          expect(form.h).toBe(SEA.h);
        }
      }
    }
    expect(over).toBeGreaterThan(0);
  });
  it('has a walkable way up every plateau, tier by tier, and every mesa and island', () => {
    for (const seed of [1, 7]) {
      const land = allLand(seed), sea = allSea(seed);
      const inland = land.near(0, 0, 4000), coast = sea.near(0, 0, 1500);
      const tiered = of(inland, 'plateau').filter((f) => f.tiers.length > 1);
      expect(tiered.length).toBeGreaterThan(3);
      const onLand = reshaped(land, GROUND), atSea = reshaped(sea, SEA);
      for (const f of [...of(inland, 'plateau').slice(0, 6), ...tiered.slice(0, 4), ...of(inland, 'mesa').slice(0, 3)]) {
        expect(climbs(onLand, f), `${f.layer.id} at ${f.x},${f.z} in seed ${seed}`).toBe(true);
      }
      for (const f of of(coast, 'island').slice(0, 6)) expect(climbs(atSea, f), `island at ${f.x},${f.z} in seed ${seed}`).toBe(true);
    }
  }, 30000);
});

const SEEDS = [1, 7, 42];
const nearest = (gen, id, radius = 3000) => gen.landformsNear(0, 0, radius).find((f) => f.layer.id === id);

// Can the player get from (sx, sz) to the top of a landform? The real game judges every step:
// canEnter says whether they may move, and standY where they come to rest. They jump wherever they
// are not swimming, and nothing that grows or is built is in their way.
const JUMP = 1.05; // a little under the top of a jump
function gameClimbs(g, f, sx, sz) {
  const p = g.player, gen = g.gen;
  g.blocked = () => false;
  const put = (x, z, y) => Object.assign(p, { x: x + 0.5, z: z + 0.5, y, vy: 0 });
  const y0 = g.standY(sx + 0.5, sz + 0.5, floorOf(gen.tile(sx, sz)));
  const seen = new Set([sx + ',' + sz + ',' + y0]), queue = [[sx, sz, y0]];
  for (let i = 0; i < queue.length; i++) {
    const [x, z, y] = queue[i];
    put(x, z, y);
    const heights = g.swimming ? [y] : [y, Math.min(y + JUMP, ceilingAbove(gen.tile(x, z), y + 0.17) - PLAYER_HEIGHT)];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (Math.hypot(nx - f.x, nz - f.z) > f.reach + 10) continue;
      for (const from of heights) {
        put(x, z, from);
        if (!g.canEnter(nx + 0.5, nz + 0.5)) continue;
        const ny = g.standY(nx + 0.5, nz + 0.5, from), t = gen.tile(nx, nz);
        if (ny === cubeLevel(f.h) && !t.path && !t.slabs) return true;
        const key = nx + ',' + nz + ',' + ny;
        if (seen.has(key)) continue;
        seen.add(key);
        queue.push([nx, nz, ny]);
      }
    }
  }
  return false;
}
// Just outside a landform, in line with its way up: out at sea beside an island, on the plain
// beside a plateau or a mesa.
const besideRoute = (f) => {
  const a = f.tiers[0].a0, d = f.reach + 3;
  return [Math.round(f.x + Math.cos(a) * d), Math.round(f.z + Math.sin(a) * d)];
};

describe('the new country in a world', () => {
  it('names its places and colours its rock', () => {
    expect(BIOMES.canyon.name).toBe('Canyon Lands');
    expect(LAND_NAMES).toEqual({ stacks: 'Stack Coast', table: 'Tablelands', canyon: 'Canyon Lands' });
    for (const land of Object.keys(LAND_NAMES)) expect(ROCK_COLORS[land]).toHaveLength(4);
    expect(WORLD_TYPES.continents.rugged).toBe(1); // the only world type there is now
  });

  it('has every kind within 3000 tiles and none at the heart of the world', () => {
    for (const seed of SEEDS) {
      const gen = new Worldgen(seed);
      for (const id of ['stack', 'island', 'plateau', 'mesa']) expect(nearest(gen, id), `${id} in seed ${seed}`).toBeTruthy();
      for (let x = -200; x <= 200; x += 8) {
        for (let z = -200; z <= 200; z += 8) {
          if (Math.hypot(x, z) > 200) continue;
          const t = gen.tile(x, z);
          expect(t.land).toBeUndefined();
          expect(t.slabs).toBeUndefined();
        }
      }
    }
  });

  it('gives the same ground for the same seed, and sound slabs everywhere', { timeout: 30000 }, () => {
    const a = new Worldgen(7), b = new Worldgen(7);
    let slabTiles = 0;
    for (const id of ['stack', 'island', 'plateau', 'mesa']) {
      const f = nearest(a, id), reach = Math.ceil(f.reach), step = id === 'mesa' ? 3 : id === 'plateau' ? 2 : 1;
      for (let x = f.x - reach; x <= f.x + reach; x += step) {
        for (let z = f.z - reach; z <= f.z + reach; z += step) {
          const t = a.tile(x, z), u = b.tile(x, z);
          expect([u.h, u.slabs, u.land, u.path]).toEqual([t.h, t.slabs, t.land, t.path]);
          if (t.land) {
            expect(t.frost).toBe(0);
            expect(t.heat).toBe(0);
            expect(['mountain', 'snow', 'volcano']).not.toContain(t.biome);
          }
          if (!t.slabs) continue;
          slabTiles++;
          expect(slabsAreSound(t.slabs, t.water ? 0 : t.h), `${id} at ${x},${z}`).toBe(true);
        }
      }
    }
    expect(slabTiles).toBeGreaterThan(200);
  });

  it('has a walkable way up every island, plateau and mesa', () => {
    for (const seed of SEEDS) {
      const gen = new Worldgen(seed);
      for (const id of ['island', 'plateau', 'mesa']) expect(climbs((x, z) => gen.tile(x, z), nearest(gen, id), CUBE), `${id} in seed ${seed}`).toBe(true);
    }
  }, 60000);

  it('lets the player swim to an island, climb out onto its way up and walk to the top', () => {
    for (const seed of SEEDS) {
      const g = new Game({ seed }), f = nearest(g.gen, 'island'), [sx, sz] = besideRoute(f);
      Object.assign(g.player, { x: sx + 0.5, z: sz + 0.5, y: SWIM });
      expect(g.swimming, `the sea beside the island in seed ${seed}`).toBe(true);
      expect(gameClimbs(g, f, sx, sz), `island at ${f.x},${f.z} in seed ${seed}`).toBe(true);
    }
  }, 30000);

  it('lets the player walk from the plain to the top of a plateau and of a mesa', () => {
    const g = new Game({ seed: 1 });
    for (const id of ['plateau', 'mesa']) {
      const f = nearest(g.gen, id), [sx, sz] = besideRoute(f);
      expect(g.gen.tile(sx, sz).water).toBe(false);
      expect(gameClimbs(g, f, sx, sz), `${id} at ${f.x},${f.z}`).toBe(true);
    }
  }, 30000);

  it('spans the sea between stacks with arches a boat can pass under', () => {
    for (const seed of SEEDS) {
      const gen = new Worldgen(seed), stack = LAYERS.find((l) => l.id === 'stack');
      const mids = [];
      const n = Math.ceil(3000 / stack.cell);
      for (let cz = -n; cz < n; cz++) {
        for (let cx = -n; cx < n; cx++) {
          for (const axis of [0, 1]) {
            const arch = gen.forms.arch(cx, cz, axis);
            if (!arch) continue;
            const m = (arch.from + arch.to) / 2;
            mids.push(gen.tile(Math.round(arch.x + arch.dx * m), Math.round(arch.z + arch.dz * m)));
          }
        }
      }
      expect(mids.length).toBeGreaterThan(5);
      expect(mids.some((t) => t.water && t.slabs && t.slabs[0][0] - WATER_Y >= 4)).toBe(true);
    }
  });

  it('keeps settlements off it', () => {
    for (const seed of SEEDS) {
      const gen = new Worldgen(seed);
      for (const st of gen.settlementsNear(0, 0, 3000)) {
        expect(gen.natural(st.x, st.z).land).toBeUndefined();
        for (let dx = -st.radius; dx <= st.radius; dx += 3) {
          for (let dz = -st.radius; dz <= st.radius; dz += 3) {
            const t = gen.tile(st.x + dx, st.z + dz);
            if (t.settled) expect([t.land, t.slabs, t.path]).toEqual([undefined, undefined, undefined]);
          }
        }
      }
    }
  });

  it('grows nothing on a route and only stone, sticks and cave finds under rock', () => {
    const gen = new Worldgen(1);
    let routes = 0, under = 0;
    for (const id of ['island', 'plateau']) {
      const f = nearest(gen, id), reach = Math.ceil(f.reach);
      for (let x = f.x - reach; x <= f.x + reach; x++) {
        for (let z = f.z - reach; z <= f.z + reach; z++) {
          const t = gen.tile(x, z), obj = gen.object(x, z);
          if (t.path) {
            routes++;
            expect(obj).toBe(null);
          } else if (t.slabs && !t.water && obj) {
            under++;
            expect(['pebble', 'stick', 'boulder', 'glowcap', 'cave_spire', 'treasure_chest'].includes(obj.t) || obj.t.startsWith('rock_')).toBe(true);
          }
        }
      }
    }
    expect(routes).toBeGreaterThan(50);
    expect(under).toBeGreaterThan(0);
  });

  it('leaves the mountains where they were', () => {
    const gen = new Worldgen(42);
    let peaks = 0;
    for (let x = -3000; x <= 3000; x += 37) {
      for (let z = -3000; z <= 3000; z += 37) {
        const t = gen.natural(x, z);
        if (t.biome !== 'mountain' && t.biome !== 'snow') continue;
        expect(t.land).toBeUndefined();
        // the mountain and snow regions are that country all over, raised or not; elsewhere it is a peak
        const tier = gen.regionAt(x, z).tier;
        if (tier === 'mountain' || tier === 'snow') continue;
        peaks++;
        expect(gen.mountainRise(x, z)).toBeGreaterThanOrEqual(0.5);
        expect(gen.plain(x, z)).toBe(false);
        expect(t.land).toBeUndefined();
      }
    }
    expect(peaks).toBeGreaterThan(20);
  });
});

// A game on hand-made ground: flat at height 0 except where `tiles` says otherwise.
// tiles: { 'x,z': { h, slabs, water, bed, ... } }
function rockWorld(tiles = {}) {
  const g = new Game({ seed: 1 });
  const made = new Map();
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) made.set(key, (t = { h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null, ...tiles[key] }));
    return t;
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0 });
  return g;
}
const stand = (g, x, z, y) => Object.assign(g.player, { x: x + 0.5, z: z + 0.5, y, vy: 0 });
const settleDown = (g, jump = false) => { for (let i = 0; i < 240; i++) g.physics(1 / 60, jump); };
// F in the air starts an aircraft's way in to land; this flies it the rest of the way down
const landNow = (g) => { for (let i = 0; i < 600 && g.vehicle?.landing; i++) g.physics(1 / 60, false); };

describe('walking over and under rock', () => {
  const ARCH = { '1,0': { slabs: [[2, 4]] }, '2,0': { h: 4 } };

  it('walks under an arch and stays on the ground', () => {
    const g = rockWorld(ARCH);
    expect(g.canEnter(1.5, 0.5)).toBe(true);
    stand(g, 1, 0, 0);
    expect(g.standY(1.5, 0.5)).toBe(0);
    settleDown(g);
    expect(g.player.y).toBe(0);
    expect(g.aloft(g.gen.tile(1, 0))).toBe(false);
  });

  it('walks onto the top of an arch from ground of the same height, and stays up', () => {
    const g = rockWorld(ARCH);
    stand(g, 2, 0, 4);
    expect(g.canEnter(1.5, 0.5)).toBe(true);
    stand(g, 1, 0, 4);
    expect(g.standY(1.5, 0.5)).toBe(4);
    settleDown(g);
    expect(g.player.y).toBe(4);
    expect(g.aloft(g.gen.tile(1, 0))).toBe(true);
    expect(g.playerLevel).toBe('@4'); // the top of the arch is a floor of its own
  });

  it('is stopped by the side of a slab at body height', () => {
    const g = rockWorld({ ...ARCH, '0,0': { h: 2.5 } });
    stand(g, 0, 0, 2.5);
    expect(g.canEnter(1.5, 0.5)).toBe(false);
  });

  it('bumps its head on the rock when it jumps beneath it', () => {
    const g = rockWorld(ARCH);
    stand(g, 1, 0, 0);
    let highest = 0;
    for (let i = 0; i < 120; i++) {
      g.physics(1 / 60, true);
      highest = Math.max(highest, g.player.y);
    }
    expect(highest).toBeGreaterThan(0.2);
    expect(highest).toBeLessThanOrEqual(2 - 1.5 + 1e-6);
  });

  it('falls to the ground on stepping off the top', () => {
    const g = rockWorld(ARCH);
    stand(g, 1, 0, 4);
    g.player.x = 0.5; // off the arch, over open ground
    settleDown(g);
    expect(g.player.y).toBe(0);
  });

  it('stands on an arch over the sea without being in the water', () => {
    const g = rockWorld({ '1,0': { h: -0.3, water: true, salt: true, bed: -4, slabs: [[2, 6]] } });
    stand(g, 1, 0, 6);
    expect(g.swimming).toBe(false);
    expect(g.inWater).toBe(false);
    settleDown(g);
    expect(g.player.y).toBe(6);
    // and swims beneath it as in any deep water
    stand(g, 1, 0, -1.25);
    expect(g.swimming).toBe(true);
    expect(g.canEnter(1.5, 0.5)).toBe(true);
  });

  it('is not blocked from above by what stands under the rock', () => {
    const g = rockWorld(ARCH);
    g.world.set(1, 0, { t: 'wood_wall', placed: true });
    stand(g, 0, 0, 0);
    expect(g.blocked(1.5, 0.5)).toBe(true);
    stand(g, 2, 0, 4);
    expect(g.blocked(1.5, 0.5)).toBe(false);
  });

  it('lands on the top of an arch when it drops onto it from above', () => {
    const g = rockWorld(ARCH);
    stand(g, 1, 0, 12);
    settleDown(g);
    expect(g.player.y).toBe(4);
  });

  it('stands on the lower or the upper of two slabs, and fits between them', () => {
    const g = rockWorld({ '1,0': { slabs: [[2, 4], [7, 9]] } });
    // dropping from high above, it comes to rest on the upper slab
    stand(g, 1, 0, 30);
    settleDown(g);
    expect(g.player.y).toBe(9);
    // on the lower slab it stays there, and a jump stops short under the upper one
    stand(g, 1, 0, 4);
    settleDown(g);
    expect(g.player.y).toBe(4);
    let highest = 4;
    for (let i = 0; i < 120; i++) {
      g.physics(1 / 60, true);
      highest = Math.max(highest, g.player.y);
    }
    expect(highest).toBeGreaterThan(4.2);
    expect(highest).toBeLessThanOrEqual(7 - PLAYER_HEIGHT + 1e-6);
    // and beneath both it is on the ground
    stand(g, 1, 0, 0);
    settleDown(g);
    expect(g.player.y).toBe(0);
  });

  it('walks across a cave roof from one side to the other without dropping in', () => {
    const roof = { slabs: [[3, 6]] };
    const g = rockWorld({ '0,0': { h: 6 }, '1,0': roof, '2,0': roof, '3,0': roof, '4,0': { h: 6 } });
    stand(g, 0, 0, 6);
    let lowest = 6;
    for (let i = 0; i < 200 && g.player.x < 4.5; i++) {
      g.move(0.05, 0);
      g.physics(1 / 60, false);
      lowest = Math.min(lowest, g.player.y);
    }
    expect(Math.floor(g.player.x)).toBe(4);
    expect(lowest).toBe(6);
  });

  it('names the floor underfoot: the ground, or the rock it stands on', () => {
    const g = rockWorld({ ...ARCH, '3,0': { h: 1.5 } });
    stand(g, 1, 0, 0);
    expect(g.underfoot).toBe(0);
    expect(g.playerLevel).toBe(0);
    stand(g, 1, 0, 4);
    expect(g.underfoot).toBe(4);
    expect(g.playerLevel).toBe('@4');
    stand(g, 1, 0, 4 + STOREY); // a jump from it is still its floor: rock has no storeys
    expect(g.underfoot).toBe(4);
    expect(g.playerLevel).toBe('@4');
    // ordinary ground is underfoot as it always was
    stand(g, 3, 0, 1.5);
    expect(g.underfoot).toBe(g.ground(3.5, 0.5));
  });
});

// A game on hand-made sea: deep water all round the middle, with `tiles` laid in it.
const SEA_TILE = { h: WATER_Y, water: true, salt: true, bed: -4, biome: 'ocean' };
function seaWorld(tiles) {
  const all = {};
  for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) all[x + ',' + z] = SEA_TILE;
  return rockWorld({ ...all, ...tiles });
}

describe('leaving the water beside the rugged country', () => {
  const SUMMIT = { h: 20, land: 'stacks' }, BEACH = { h: 0, land: 'stacks', shore: true };
  // step out of a boat floating on tile (0, 0); -> the tile the player ends on, and their height
  const stepOut = (g) => {
    g.vehicles.push({ id: 1, kind: 'boat', x: 0.5, z: 0.5, y: WATER_Y + VEHICLES.boat.float, dir: 0 });
    Object.assign(g.player, { x: 0.5, z: 0.5, y: WATER_Y + VEHICLES.boat.float + VEHICLES.boat.seat, vy: 0, riding: 1 });
    expect(g.dismount()).toBe(true);
    expect(g.player.riding).toBe(null);
    return [Math.floor(g.player.x), Math.floor(g.player.z), g.player.y];
  };
  // a swimmer on tile (0, 0) faints with something in their pack; -> where the pack was left, or null
  const faintAt = (g) => {
    stand(g, 0, 0, SWIM);
    g.inv.slots[HOTBAR + 3] = { id: 'stick', n: 5 };
    const dropped = g.dropPack();
    expect(dropped).toBe(!!g.player.lost);
    return dropped ? [g.player.lost.x, g.player.lost.z, g.world.get(g.player.lost.x, g.player.lost.z).t] : null;
  };

  it('steps out of a boat onto the beach, not onto a summit that is nearer', () => {
    expect(stepOut(seaWorld({ '1,0': SUMMIT, '2,0': BEACH }))).toEqual([2, 0, 0]);
    // and onto a low bank at the foot of a plateau
    expect(stepOut(seaWorld({ '1,0': { h: 18, land: 'table' }, '0,2': { h: 0.5, land: 'table' } }))).toEqual([0, 2, 0.5]);
  });

  it('with only a summit in reach, steps out into the water as it does with no land near', () => {
    expect(stepOut(seaWorld({ '1,0': SUMMIT }))).toEqual([0, 0, WATER_Y - 0.95]);
    expect(stepOut(seaWorld({}))).toEqual([0, 0, WATER_Y - 0.95]);
  });

  it('steps out onto a high bank of ordinary ground, as it always has', () => {
    expect(stepOut(seaWorld({ '1,0': { h: 2.5 }, '2,0': { h: 0 } }))).toEqual([1, 0, 2.5]);
  });

  it('leaves a fainting swimmer\'s pack on the beach, not on a summit beside them', () => {
    expect(faintAt(seaWorld({ '1,0': SUMMIT, '2,0': BEACH }))).toEqual([2, 0, 'lostbag']);
  });

  it('with only a summit in reach, keeps the pack as it does with no land near', () => {
    const g = seaWorld({ '1,0': SUMMIT });
    expect(faintAt(g)).toBe(null);
    expect(g.inv.slots[HOTBAR + 3]).toEqual({ id: 'stick', n: 5 });
    expect(faintAt(seaWorld({}))).toBe(null);
  });

  it('leaves the pack on a high bank of ordinary ground, as it always has', () => {
    expect(faintAt(seaWorld({ '1,0': { h: 2.5 }, '2,0': { h: 0 } }))).toEqual([1, 0, 'lostbag']);
  });
});

const hold = (g, id, n = 1) => {
  g.inv.slots[0] = { id, n };
  g.selected = 0;
};

describe('rules beside and beneath rock', () => {
  const ARCH = { '1,0': { slabs: [[2, 4]] }, '2,0': { h: 4 } };

  it('builds under an arch only where the piece fits', () => {
    const g = rockWorld(ARCH);
    hold(g, 'wood_wall');
    expect(g.canPlace(1, 0)).toBe(true); // one storey is 1.5 tall and the rock is 2 up
    g.buildShift = 1;
    expect(g.buildLevel).toBe(1);
    expect(g.canPlace(1, 0)).toBe(false);
    expect(g.placeProblem(1, 0)).toBe('No room under the rock');
  });

  it('builds on the top of the rock it stands on, not on the ground beneath it', () => {
    const g = rockWorld(ARCH);
    stand(g, 2, 0, 4);
    hold(g, 'wood_wall');
    expect(g.overTile(1, 0)).toBe(true);
    expect(g.levelAt(1, 0)).toBe('@4'); // the arch top, not the ground under it
    expect(g.inReach(1, 0)).toBe(true);
    expect(g.canPlace(1, 0)).toBe(true);
    g.secondary(1, 0, true);
    expect(g.world.getAt(1, 0, '@4')?.t).toBe('wood_wall');
    expect(g.world.get(1, 0)).toBe(null); // the ground below is untouched
    // the ground at the foot of the drop is out of reach from up here
    expect(g.inReach(3, 0)).toBe(false);
    expect(g.reachProblem(3, 0)).toBe('Too far below you');
    hold(g, 'wood_wall');
    expect(g.placeProblem(3, 0)).toBe('Too far below you');
  });

  it('cannot use what stands under the rock it stands on', () => {
    const g = rockWorld(ARCH);
    g.world.set(1, 0, { t: 'chest', placed: true, items: Array(18).fill(null) });
    const opened = [];
    g.on((type, data) => type === 'open' && opened.push(data));
    stand(g, 2, 0, 4);
    expect(g.interact(1, 0)).toBe(false);
    expect(opened).toEqual([]);
    // from the ground beside it, under the arch, it opens as usual
    stand(g, 0, 0, 0);
    expect(g.interact(1, 0)).toBe(true);
    expect(opened).toEqual([{ what: 'chest', x: 1, z: 0, l: 0 }]);
  });

  it('moves every world saved under the old land to a fresh start', () => {
    expect(needsRelocation({ player: { x: 0, z: 0 }, gen: 5 })).toBe(true);
    expect(needsRelocation(new Game({ seed: 3 }).serialize())).toBe(false);
  });

  it('never begins a world on the rugged country', () => {
    for (let i = 0; i < 6; i++) {
      const g = new Game({ seed: 100 + i });
      const s = g.wildSpawn();
      expect(g.gen.tile(s.x, s.z).land).toBeUndefined();
    }
  });

  it('never gives a keeper its home on the rugged country', () => {
    const briarhart = KEEPER_BY_ID.briarhart, lampfin = KEEPER_BY_ID.lampfin;
    const meadow = { h: 15.5, water: false, salt: false, lava: false, ice: false, shore: false, frost: 0, heat: 0, biome: 'meadow' };
    const deep = { h: WATER_Y, water: true, salt: true, bed: -8, lava: false, ice: false, shore: false, boiling: false, frost: 0, heat: 0, biome: 'ocean' };
    expect(suitsSite(briarhart, meadow)).toBe(true);
    expect(suitsSite(briarhart, { ...meadow, land: 'stacks' })).toBe(false);
    expect(suitsSite(lampfin, deep)).toBe(true);
    expect(suitsSite(lampfin, { ...deep, land: 'stacks', slabs: [[2, 9]] })).toBe(false);
    // a world whose meadow keeper was once found on top of a sea stack
    const gen = new Worldgen(84), keepers = new Encounters();
    while (!keepers.sites.has('briarhart')) keepers.locate(gen, 40);
    const site = keepers.sites.get('briarhart');
    expect(gen.tile(Math.floor(site.x), Math.floor(site.z)).land).toBeUndefined();
  });
});

// A generator that knows only flat meadow at height 0, except where `tiles` says otherwise.
const flatGen = (tiles = {}) => ({
  tile: (x, z) => ({ h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, ...tiles[x + ',' + z] }),
});
const quads = (mesh) => mesh.idx.length / 6;
const rockCorners = (mesh) => mesh.rock.filter((r) => r > 0).length;

describe('drawing the ground', () => {
  it('finds the parts of a range that nothing covers', () => {
    expect(gaps(0, 10, [])).toEqual([[0, 10]]);
    expect(gaps(0, 10, [[-Infinity, 4]])).toEqual([[4, 10]]);
    expect(gaps(0, 10, [[-Infinity, 2], [5, 7]])).toEqual([[2, 5], [7, 10]]);
    expect(gaps(3, 5, [[-Infinity, 0], [3, 5]])).toEqual([]);
    expect(gaps(-Infinity, 4, [[-Infinity, 6]])).toEqual([]);
  });

  it('draws flat ground as one square per tile', () => {
    const { land, water, lava } = buildTerrain(flatGen(), 0, 0);
    expect(quads(land)).toBe(CHUNK * CHUNK);
    expect(quads(water)).toBe(0);
    expect(quads(lava)).toBe(0);
    expect(land.rock.length).toBe(land.pos.length / 3);
    expect(rockCorners(land)).toBe(0);
  });

  it('draws a lone slab with a top, an underside and four sides', () => {
    const { land } = buildTerrain(flatGen({ '5,5': { slabs: [[3, 5]] } }), 0, 0);
    expect(quads(land)).toBe(CHUNK * CHUNK + 6);
  });

  it('draws nothing between two slabs that touch', () => {
    const { land } = buildTerrain(flatGen({ '5,5': { slabs: [[3, 5]] }, '6,5': { slabs: [[3, 5]] } }), 0, 0);
    expect(quads(land)).toBe(CHUNK * CHUNK + 2 * 2 + 6);
  });

  it('draws a cliff beside a slab only where the rock next to it is open', () => {
    // a plateau tile 5 high beside a tile whose slab covers 3..5: the cliff shows from 0 to 3 only
    const { land } = buildTerrain(flatGen({ '5,5': { h: 5 }, '6,5': { slabs: [[3, 5]] } }), 0, 0);
    const xs = [];
    for (let i = 0; i < land.pos.length; i += 3) if (land.pos[i] === 6 && land.norm[i] === 1) xs.push(land.pos[i + 1]);
    expect(Math.max(...xs)).toBe(3);
    expect(Math.min(...xs)).toBe(0);
  });

  it('marks the cliffs of rugged country as layered rock, with a lip in the colour of the top', () => {
    const { land } = buildTerrain(flatGen({ '5,5': { slabs: [[3, 5]], land: 'stacks' } }), 0, 0);
    // each of the four sides is a half-tile lip plus the rock below it
    expect(quads(land)).toBe(CHUNK * CHUNK + 2 + 8);
    expect(rockCorners(land)).toBe(16);
    expect(new Set(land.rock)).toEqual(new Set([0, 1]));
  });

  it('darkens the ground under rock', () => {
    const open = buildTerrain(flatGen(), 0, 0).land, roofed = buildTerrain(flatGen({ '5,5': { slabs: [[3, 5]] } }), 0, 0).land;
    // the first square drawn for tile (5,5) is its ground: 4 corners, in the same place in both meshes
    const at = (5 * CHUNK + 5) * 4 * 3;
    expect(roofed.col[at + 1]).toBeLessThan(open.col[at + 1]);
  });

  it('keeps the dark stone walls of a castle cliff, and the earthy bank everywhere else', () => {
    // the +x face of a raised tile: the vertices at x = 6 that face along +x
    const wallColour = (tile) => {
      const { land } = buildTerrain(flatGen({ '5,5': tile }), 0, 0);
      const out = [];
      for (let i = 0; i < land.pos.length; i += 3) if (land.pos[i] === 6 && land.pos[i + 2] >= 5 && land.pos[i + 2] <= 6 && land.norm[i] === 1) out.push(Array.from(land.col.slice(i, i + 3)));
      return out;
    };
    const stone = wallColour({ h: 3, cliff: true }), earth = wallColour({ h: 3 });
    expect(stone.length).toBe(4);
    // lip vertices (the brighter pair) are the full colour; the foot is dimmer
    const lip = (w) => w.reduce((a, b) => (b[1] > a[1] ? b : a));
    const [r, g, b] = lip(stone);
    expect(r).toBeGreaterThan(0.14); expect(r).toBeLessThan(0.18);
    expect(Math.abs(r - g)).toBeLessThan(0.03); expect(Math.abs(g - b)).toBeLessThan(0.03);
    const e = lip(earth);
    expect(e[0]).toBeGreaterThan(r + 0.05); // the ordinary bank is lighter and warmer, not grey
    expect(e[0]).toBeGreaterThan(e[2] + 0.1);
  });
});

describe('naming and mapping the rugged country', () => {
  it('names a place by its country, or by its biome anywhere else', () => {
    expect(placeName({ biome: 'meadow', land: 'table' })).toBe('Tablelands');
    expect(placeName({ biome: 'ocean', land: 'stacks' })).toBe('Stack Coast');
    expect(placeName({ biome: 'canyon', land: 'canyon' })).toBe('Canyon Lands');
    expect(placeName({ biome: 'pine' })).toBe(BIOMES.pine.name);
  });

  it('maps a tile under rock by the top of the rock, whatever lies beneath', () => {
    // rock over the sea is grassed over like any rock risen from it
    expect(roofColour({ biome: 'ocean', water: true, land: 'stacks', slabs: [[2, 9]] })).toBe(BIOMES.meadow.ground[0]);
    expect(roofColour({ biome: 'canyon', land: 'canyon', slabs: [[4, 20]] })).toBe(BIOMES.canyon.ground[0]);
    expect(roofColour({ biome: 'pine', land: 'table', slabs: [[3, 12]] })).toBe(BIOMES.pine.ground[0]);
    expect(roofColour({ biome: 'meadow', land: 'table' })).toBe(null);
    expect(roofColour({ biome: 'meadow' })).toBe(null);
  });
});

describe("the developers' plane", () => {
  it('takes off on the spot, flies over a cliff and holds its height', () => {
    const g = rockWorld({ '3,0': { h: 20 } });
    expect(g.devPlane()).toBe(true);
    expect(g.flying).toBe(true);
    const start = g.vehicle.y;
    g.physics(1 / 60, false);
    expect(g.vehicle.y).toBe(start);
    for (let i = 0; i < 60; i++) {
      g.move(0.1, 0);
      g.physics(1 / 60, false);
    }
    expect(Math.floor(g.player.x)).toBeGreaterThan(3); // the cliff did not stop it
    g.player.x = g.vehicle.x = 3.5;
    g.physics(1 / 60, false);
    expect(g.vehicle.y).toBeGreaterThanOrEqual(22); // lifted clear of the top
  });

  it('climbs and sinks, but never into the ground', () => {
    const g = rockWorld();
    g.devPlane();
    const start = g.vehicle.y;
    for (let i = 0; i < 30; i++) g.physics(1 / 60, true);
    expect(g.vehicle.y).toBeGreaterThan(start);
    for (let i = 0; i < 600; i++) g.physics(1 / 60, false, true);
    expect(g.vehicle.y).toBe(2);
  });

  it('keeps its pilot from harm and hunger, lands on level ground beside a lone rock, and is never saved', () => {
    const g = rockWorld({ '0,0': { slabs: [[4, 9]] } });
    g.devPlane();
    const plane = g.vehicle;
    const health = g.player.health;
    g.hurt(5);
    expect(g.player.health).toBe(health);
    expect(g.serialize().vehicles.some((v) => v.kind === 'plane')).toBe(false);
    expect(g.dismount()).toBe(true); // F brings it in to land
    landNow(g);
    expect(g.flying).toBe(false);
    expect(g.vehicles).toEqual([plane]); // parked where it came down, not gone
    expect(plane.air).toBeUndefined();
    expect(plane.y).toBe(0); // a one-tile rock is no runway
    expect(g.player.y).toBe(0);
    expect(g.serialize().vehicles.some((v) => v.kind === 'plane')).toBe(false);
    g.hurt(1);
    expect(g.player.health).toBeLessThan(health);
  });

  it('comes down on a broad, flat rock top as readily as on the ground', () => {
    const top = {};
    for (let z = -12; z <= 12; z++) for (let x = -12; x <= 12; x++) top[x + ',' + z] = { slabs: [[4, 9]] };
    const g = rockWorld(top);
    g.devPlane();
    expect(g.vehicle.y).toBeGreaterThan(9);
    g.devPlane(); // P lands it as F does
    landNow(g);
    expect(g.vehicles[0].y).toBe(9);
    expect(g.player.y).toBe(9);
  });

  it('will not replace a vehicle already being ridden', () => {
    const g = rockWorld();
    g.vehicles.push({ id: 99, kind: 'trail_cart', x: 0.5, z: 0.5, y: 0, dir: 0 });
    g.player.riding = 99;
    expect(g.devPlane()).toBe(false);
    expect(g.vehicle.kind).toBe('trail_cart');
  });
});

describe('the watering can and the flask at the water', () => {
  // a pond to the east of flat ground at height 0, as deep as a real pool: its bed is out of reach
  const POND = { h: -0.2, water: true, salt: false, bed: -1.8 };
  const atPond = () => {
    const g = rockWorld({ '1,0': POND, '1,1': POND, '1,-1': POND });
    stand(g, 0, 0, 0);
    return g;
  };
  const events = (g, kind) => {
    const seen = [];
    g.on((type, data) => type === kind && seen.push(data));
    return seen;
  };

  it('fills the can from the bank of a pond whose bed is out of reach', () => {
    const g = atPond();
    hold(g, 'watering_can');
    g.player.water = 0;
    const fills = events(g, 'fill');
    expect(g.inReach(1, 0)).toBe(false);
    g.secondary(1, 0, g.inReach(1, 0));
    expect(g.player.water).toBe(CAN_CAPACITY);
    expect(fills).toEqual([{ item: 'watering_can', x: 1, z: 0 }]);
  });

  it('fills from water beside you with nothing aimed at, once, and not away from water', () => {
    const g = atPond();
    hold(g, 'watering_can');
    g.player.water = 3;
    const fills = events(g, 'fill');
    g.secondary(0, 0, false); // a touch screen with no soil in reach
    expect(g.player.water).toBe(CAN_CAPACITY);
    g.secondary(0, 0, false); // already full: nothing to show
    expect(fills.length).toBe(1);
    stand(g, -4, 0, 0);
    g.player.water = 0;
    g.secondary(-4, 0, false);
    expect(g.player.water).toBe(0);
  });

  it('pours on dry soil, and only there', () => {
    const g = atPond();
    hold(g, 'watering_can');
    g.world.setAt(-1, 0, 0, { t: 'soil', wet: false, crop: 0, species: 'wheat' });
    const pours = events(g, 'water');
    g.secondary(-1, 0, true);
    expect(g.world.getAt(-1, 0, 0).wet).toBe(true);
    expect(g.player.water).toBe(CAN_CAPACITY - 1);
    g.secondary(-1, 0, true); // already watered
    expect(pours).toEqual([{ x: -1, z: 0 }]);
  });

  it('says whether a drink at the pond filled the flask', () => {
    const g = atPond();
    g.inv.add('flask', 1);
    const drinks = events(g, 'drink');
    g.drinkWater();
    g.drinkWater();
    expect(drinks.map((d) => d.filled)).toEqual([true, false]);
    expect(g.player.flask).toBe(FLASK_DRINKS);
  });

  it('aims the can on a touch screen at dry crops first, and at the water when it wants filling', () => {
    const g = atPond();
    hold(g, 'watering_can');
    g.world.setAt(-1, 0, 0, { t: 'soil', wet: true, crop: 0, species: 'wheat' });
    g.world.setAt(-2, 0, 0, { t: 'soil', wet: false, crop: 0, species: 'wheat' });
    const west = -Math.PI / 2;
    g.player.water = 5;
    expect(canAim(g, west)).toEqual({ x: -2, z: 0 }); // the dry crop, past the wet one
    g.player.water = 0;
    expect(canAim(g, west)).toEqual({ x: 1, z: 0, water: true }); // empty: to the water behind
    g.world.setAt(-2, 0, 0, { t: 'soil', wet: true, crop: 0, species: 'wheat' });
    g.player.water = 5;
    expect(canAim(g, west)).toEqual({ x: 1, z: 0, water: true }); // nothing dry: top it up
    g.player.water = CAN_CAPACITY;
    expect(canAim(g, west)).toEqual({ x: -1, z: 0 }); // full: the soil, which says it is watered
    stand(g, -3, 0, 0);
    g.world.removeAt(-1, 0, 0);
    g.world.removeAt(-2, 0, 0);
    expect(canAim(g, west)).toBe(null);
  });
});
