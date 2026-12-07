import { OBJECTS } from '../../src/world/features/objects.js';
import { describe, it, expect } from 'vitest';
import { solids, surfaces, surfaceBelow, ceilingAbove, solidAt, mine, place, rockBetween, columnOf, BLOCK, BEDROCK } from '../../src/world/terrain/columns.js';
import { MATERIALS, PLACEABLE, materialAt, hitsFor, cutPut, addPut } from '../../src/world/terrain/blocks.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { matchRecipe } from '../../src/game/equipment/crafting.js';
import { Worldgen, WATER_Y } from '../../src/world/generation/worldgen.js';
import { Game } from '../../src/game/simulation/game.js';
import { buildTerrain, CHUNK } from '../../src/render/environment/terrain.js';
import { hash2 } from '../../src/core/noise.js';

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

  it('generates terrain surfaces and overhangs on the full cube grid', () => {
    const gen = new Worldgen(3);
    for (let z = -25; z <= 25; z += 5) {
      for (let x = -25; x <= 25; x += 5) {
        const t = gen.tile(x, z);
        expect(surfaces(t).every(Number.isInteger)).toBe(true);
        expect((t.slabs ?? []).flat().every(Number.isInteger)).toBe(true);
      }
    }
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

  it('measures rock overhead from the top nature gave it, however much has been dug off', () => {
    const dug = { h: 0, h0: 0, slabs: [[2, 10]], slabs0: [[2, 12]], biome: 'meadow', frost: 0, heat: 0 };
    // every block left is at least two tiles below the slab's natural top: stone or ore, never turf or earth
    for (let y = 2; y < 10; y += 0.5) expect(['turf', 'earth']).not.toContain(materialAt(1, dug, 0, y, 0));
    // rock above the natural surface that is in no natural slab is measured from the slab it is in now
    expect(materialAt(1, { ...dug, slabs: [[2, 10], [14, 15]] }, 0, 14.5, 0)).toBe('turf');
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
    expect(PLACEABLE).toMatchObject({ dirt: 'earth', stone: 'stone', stone_slab: 'stone_slab', plank_block: 'plank_block', brick_block: 'brick_block' });
    for (const material of Object.values(PLACEABLE)) expect(MATERIALS[material]).toBeTruthy();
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

  // A world whose every tile is the one given, so that changed ground can be laid over it.
  const oneTile = (made) => {
    const gen = new Worldgen(3);
    gen.settlementAt = () => null;
    gen.natural = () => ({ bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: undefined, ...made });
    return gen;
  };

  it('keeps the rock overhead as nature made it once it has been dug into', () => {
    const gen = oneTile({ h: 0, slabs: [[2, 12]] });
    gen.setGround(4, 4, { h: 0, slabs: [[2, 10]] });
    const t = gen.tile(4, 4);
    expect(t.slabs).toEqual([[2, 10]]);
    expect(t.slabs0).toEqual([[2, 12]]);
    expect(t.h0).toBe(0);
  });

  it('keeps the water surface on a water tile whose rock overhead is mined', () => {
    const gen = oneTile({ h: WATER_Y, bed: -4, water: true, salt: true, biome: 'ocean', slabs: [[1, 2]] });
    // what mining and laying over water leave: the column's floor is the bed
    gen.setGround(4, 4, { h: -4, slabs: [[1, 1.5], [3, 3.5]], put: [[3, 3.5, 'stone']] });
    const t = gen.tile(4, 4);
    expect(t.h).toBe(WATER_Y);
    expect(t.bed).toBe(-4);
    expect(t.h0).toBeUndefined();
    expect(t.slabs).toEqual([[1, 1.5], [3, 3.5]]);
    expect(t.slabs0).toEqual([[1, 2]]);
    expect(t.put).toEqual([[3, 3.5, 'stone']]);
  });

  it('keeps existing excavations and half-height edits when upgrading a save', () => {
    const g = new Game({ seed: 3 }), [x, z] = plainTile(g.gen), was = g.gen.tile(x, z).h;
    g.gen.setGround(x, z, { h: was, hollows: [[was - 3, was - 1]], put: [[was + 2, was + 2.5, 'earth']], slabs: [[was + 2, was + 2.5]] });
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(saved.dug).toBeUndefined();
    expect(Object.keys(saved.ground)).toEqual([x + ',' + z]);
    const again = new Game({ ...saved, gen: 8 }), t = again.gen.tile(x, z);
    expect(again.relocated).toBe(false);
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

  it('lets changed ground go when the land has changed shape and the player is moved to a new start', () => {
    const fresh = new Game({ seed: 3 }), [x, z] = plainTile(fresh.gen);
    const old = { ...JSON.parse(JSON.stringify(fresh.serialize())), ground: { [x + ',' + z]: { h: 77 } }, dug: { [(x + 1) + ',' + z]: -2 } };
    old.gen = 7; // saved before the current continent
    const g = new Game(old);
    expect(g.relocated).toBe(true);
    expect(g.gen.ground.size).toBe(0);
  });
});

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
      // as Worldgen.tile does it: on water only the rock over it and what was laid change
      if (changed) Object.assign(t, t.water ? { slabs0: t.slabs, slabs: changed.slabs, put: changed.put } : { h0: t.h, slabs0: t.slabs, ...changed });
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

it('stops the player footprint before a rock face or diagonal corner', () => {
  const g = madeWorld({ '1,0': { h: 2 }, '2,2': { h: 2 } });
  expect(g.canEnter(0.8, 0.5)).toBe(false);
  put(g, 1, 1, 0);
  expect(g.canEnter(1.8, 1.8)).toBe(false);
  expect(g.canEnter(1.5, 1.5)).toBe(true);
  put(g, 0, 0, 0);
  g.move(2, 0);
  expect(g.player.x).toBeLessThan(0.54);
});

it('can jump onto a full cube with the widened collider', () => {
  const g = madeWorld({ '1,0': { h: 1 } });
  for (let i = 0; i < 35; i++) {
    if (g.player.x < 1.5) g.move(0.07, 0);
    g.physics(1 / 60, i === 0);
  }
  expect(g.player.x).toBeGreaterThanOrEqual(1.5);
  expect(g.player.y).toBe(1);
});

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

  it('keeps the body above the shaft lip until the footprint clears it', () => {
    const g = madeWorld({ '1,0': { h: -3 } });
    Object.assign(g.player, { x: 1.1, z: 0.5, y: 0, vy: 0 });
    g.physics(1 / 60, false);
    expect(g.player.y).toBe(0);
    g.move(0.4, 0);
    rest(g);
    expect(g.player.y).toBe(-3);
  });

  it('is not blocked by, and cannot reach, what stands on the ground above a tunnel', () => {
    const g = madeWorld(HILL);
    g.world.set(1, 0, { t: 'wood_wall', placed: true });
    put(g, 2, 0, 0);
    expect(g.blocked(1.5, 0.5)).toBe(false);
    expect(g.overTile(1, 0)).toBe(true);
    // what is within reach of the tunnel floor is the tunnel floor, not the wall on the ground above
    expect(g.playerLevel).toBe('@0');
    expect(g.levelAt(1, 0)).toBe('@0');
    expect(g.world.getAt(1, 0, g.levelAt(1, 0))).toBe(null);
    expect(g.interact(1, 0)).toBe(false);
  });

  it('leaves a tree on a ledge in reach and in the way of someone beside it, whatever is dug far beneath', () => {
    const g = madeWorld({ '1,0': { h: 1, hollows: [[-6, -4]] } });
    g.world.set(1, 0, { t: 'tree_oak' });
    put(g, 0, 0, 0);
    expect(g.under(g.gen.tile(1, 0))).toBe(false);
    expect(g.overTile(1, 0)).toBe(false);
    expect(g.inReach(1, 0)).toBe(true);
    expect(g.blocked(0.95, 0.5)).toBe(true);
    // down in that hollow, the ledge is overhead
    expect(g.under(g.gen.tile(1, 0), -6)).toBe(true);
  });
});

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
    // One full cube of dirt takes two blows by hand.
    expect(swing(g, top(1, 0, 2), 1)).toBe(false);
    expect(g.gen.tile(1, 0).h).toBe(2);
    expect(swing(g, top(1, 0, 2), 1)).toBe(true);
    expect(g.gen.tile(1, 0).h).toBe(1);
    expect(g.gen.tile(1, 0).h0).toBe(2);
    expect(count(g, 'dirt')).toBe(1);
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
    // The second cube opens the rest of the tunnel.
    expect(g.pieceAt(side(1, 0, 1, 0))).toEqual([1, 2]);
    swing(g, side(1, 0, 1, 0), 9);
    expect(g.gen.tile(1, 0).hollows).toEqual([[0, 2]]);
    expect(g.canEnter(1.5, 0.5)).toBe(true);
    expect(count(g, 'stone') + count(g, 'coal') + count(g, 'copper_ore') + count(g, 'iron_ore') + count(g, 'crystal')).toBe(2);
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
    expect(g.mineProblem(top(0, 1, 2))).toBe(null); // a settlement's ground is mined like any other
    expect(g.mineProblem({ x: 0, z: -1, y: 2, face: 'side', ox: 0, oz: 0, oy: 2 })).toBe('Nothing to mine there');
    expect(g.mineProblem(top(-1, 0, -0.9))).toBe(null); // the bed of a pond can be dug deeper
    // below the waterline, beside the sea: it can be dug, and the sea comes in (see below)
    put(g, 1, 1, -1);
    expect(g.mineProblem(top(1, 1, -1))).toBe(null);
    // far above
    const cliff = madeWorld({ '1,0': { h: 30 } });
    expect(cliff.mineProblem(side(1, 0, 20, 0))).toBe('Too far away: step closer');
    expect(cliff.mineProblem(side(1, 0, 0, 0))).toBe(null);
  });

  it('lets the water beside it pour into ground dug below its surface', () => {
    const g = madeWorld({ '1,0': { h: 0 }, '2,0': { h: -0.3, water: true, salt: true, bed: -4 }, '1,1': { h: 3 } });
    holdItem(g, 'stone_pickaxe');
    put(g, 0, 0, 0);
    let n = 0;
    while (!g.mineBlock(top(1, 0, 0)) && n < 20) n++;
    // it comes in low, then rises
    expect(g.gen.ground.get('1,0').flood).toBeCloseTo(-0.75);
    g.tickFlows(0.2);
    expect(g.gen.ground.get('1,0').flood).toBeCloseTo(-0.5);
    g.settleFlows();
    const edit = g.gen.ground.get('1,0');
    expect(edit.wet).toBe(true);
    expect(edit.flood).toBe(-0.3); // up to the sea's surface beside it
    expect(edit.salt).toBe(true);
    // a hollow dug under the ground stays dry: the ground over it holds the water back
    expect(g.floodLevel(1, 1, g.gen.tile(1, 1), { h: 3, hollows: [[-1, 0]] })).toBe(null);
    // the real world reads the edit as water, its bed where the digging stopped
    const real = new Game({ seed: 1 });
    let dry = null;
    for (let x = 0; x < 200 && !dry; x++) if (!real.gen.tile(x, 40).water && !real.gen.tile(x, 40).slabs) dry = x;
    const was = real.gen.tile(dry, 40).h;
    real.gen.setGround(dry, 40, { h: was - 2, wet: true, flood: was - 0.5 });
    const t = real.gen.tile(dry, 40);
    expect(t.water).toBe(true);
    expect(t.flooded).toBe(true);
    expect(t.h).toBe(was - 0.5);
    expect(t.bed).toBe(was - 2);
  });

  it('runs on into a dug-out pit beside the ground it pours into, and fills it', () => {
    // the sea at 2,0; the bank at 1,0 between it and a dry pit dug at 1,1 and 1,2
    const g = madeWorld({ '1,0': { h: -0.1 }, '2,0': { h: -0.3, water: true, salt: true, bed: -4 }, '1,1': { h: -1 }, '1,2': { h: -1.5 }, '1,3': { h: 0.5 } });
    holdItem(g, 'stone_pickaxe');
    put(g, 0, 0, 0);
    let n = 0;
    while (!g.mineBlock(top(1, 0, -0.1)) && n < 20) n++;
    // it runs on a tile at a time: the far end of the pit is still dry while the near end fills
    expect(g.gen.ground.has('1,1')).toBe(false);
    for (let i = 0; i < 4; i++) g.tickFlows(0.1);
    expect(g.gen.ground.get('1,1').flood).toBe(-0.75); // reached, and a step of water in it
    expect(g.gen.ground.has('1,2')).toBe(false);
    // saved mid-flow, the water is kept as already arrived, and the world itself is not hurried
    expect(g.groundToSave()['1,2']).toMatchObject({ wet: true, flood: -0.3, h: -1.5 });
    expect(g.gen.ground.has('1,2')).toBe(false);
    for (let i = 0; i < 100; i++) g.tickFlows(0.1);
    expect(g.flows).toEqual([]);
    for (const key of ['1,1', '1,2']) {
      const edit = g.gen.ground.get(key);
      expect(edit.wet).toBe(true);
      expect(edit.flood).toBe(-0.3);
      expect(edit.salt).toBe(true);
    }
    expect(g.gen.ground.get('1,1').h).toBe(-1); // the pit's floor is left as it was dug
    // ground above the water stays dry
    expect(g.gen.ground.has('0,0')).toBe(false);
    expect(g.gen.ground.has('1,3')).toBe(false);
  });

  it('fills a bucket at the water and pours it into a hole, up to its lowest rim', () => {
    const g = madeWorld({ '-1,0': { h: 0, water: true, bed: -2 }, '1,0': { h: -1 }, '1,1': { h: -1 }, '2,0': { h: 0.5 } });
    put(g, 0, 0, 0);
    holdItem(g, 'bucket');
    g.secondary(-1, 0, true, 0, null);
    expect(g.held.id).toBe('water_bucket');
    g.secondary(1, 0, true, 0, top(1, 0, -1));
    expect(g.held.id).toBe('bucket');
    g.tickFlows(0.01);
    expect(g.gen.ground.get('1,0').flood).toBe(-0.75); // it starts as a splash on the floor
    expect(g.gen.ground.has('1,1')).toBe(false);
    for (let i = 0; i < 100; i++) g.tickFlows(0.1);
    expect(g.gen.ground.get('1,0')).toMatchObject({ wet: true, flood: 0 });
    expect(g.gen.ground.get('1,1')).toMatchObject({ wet: true, flood: 0 });
    // on flat ground it would only run away
    holdItem(g, 'water_bucket');
    g.secondary(0, 1, true, 0, top(0, 1, 0));
    expect(g.held.id).toBe('water_bucket');
    expect(g.gen.ground.has('0,1')).toBe(false);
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
    expect(count(g, 'plank_block')).toBe(1);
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
    expect(count(g, 'stone')).toBe(1);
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

  it('gives stone, not endless earth, when dug down through rock overhead', () => {
    const g = madeWorld({ '1,0': { h: 0, slabs: [[2, 12]] } });
    holdItem(g, 'rime_pickaxe');
    for (const h of [12, 11, 10, 9]) {
      put(g, 1, 0, h);
      swing(g, top(1, 0, h), 9);
    }
    expect(g.gen.tile(1, 0).slabs).toEqual([[2, 8]]);
    // The top cube yields dirt. Deeper cubes yield stone or ore.
    expect(count(g, 'dirt')).toBe(1);
  });

  it('lets a click on the sea bed reach what grows there', () => {
    const sea = { h: WATER_Y, water: true, salt: true, bed: -4 };
    const g = madeWorld({ '0,0': sea, '1,0': { ...sea, slabs: [[1, 2]] } });
    g.world.set(1, 0, { t: 'clam' });
    put(g, 0, 0, -4);
    holdItem(g, null);
    expect(g.minesGround(top(1, 0, -4))).toBe(false);
    expect(g.minesGround(top(1, 0, 2))).toBe(true); // the rock over the water is still ground to mine
    const said = [];
    g.on((type, data) => type === 'toast' && said.push(data.text));
    g.primary(1, 0, top(1, 0, -4));
    expect(said).not.toContain('Water would pour in');
    expect(g.world.get(1, 0)).toBe(null);
    expect(count(g, 'clam')).toBe(1);
  });

  it('leaves a storey built over bare ground alone when the ground under it is clicked', () => {
    const g = madeWorld();
    g.world.setFloor(1, 0, 'wood_floor', 1);
    holdItem(g, 'iron_sword');
    expect(g.minesGround(top(1, 0, 0))).toBe(false);
    g.primary(1, 0, top(1, 0, 0));
    g.primary(1, 0, top(1, 0, 0));
    expect(g.world.getFloor(1, 0, 1)).toBe('wood_floor');
    expect(g.gen.tile(1, 0).h).toBe(0);
    // below the surface block it is ground as ever
    expect(g.minesGround(side(1, 0, -2, 0))).toBe(true);
  });

  it('hits what stands under rock when the ground beneath it, not the rock, is aimed at', () => {
    const g = madeWorld({ '1,0': { slabs: [[2, 3]] } });
    g.world.set(1, 0, { t: 'pebble' });
    holdItem(g, null);
    g.primary(1, 0, top(1, 0, 0));
    expect(g.world.get(1, 0)).toBe(null);
    expect(count(g, 'stone')).toBe(1);
    expect(g.gen.tile(1, 0).h).toBe(0);
    expect(g.gen.tile(1, 0).slabs).toEqual([[2, 3]]);
  });

  it('starts the count again when the tool in hand changes', () => {
    const g = madeWorld({ '1,0': { h: 3 } });
    // with the top tile already gone, the piece from 1 to 2 is a block of earth over one of stone
    g.gen.setGround(1, 0, { h: 2 });
    holdItem(g, null);
    g.mineBlock(top(1, 0, 2)); // one of six blows by hand
    holdItem(g, 'rime_pickaxe');
    expect(g.mineBlock(top(1, 0, 2))).toBe(false);
    expect(g.mineBlock(top(1, 0, 2))).toBe(true); // the pickaxe's two blows, counted from the start
  });
});

describe('placing blocks', () => {
  it('places crafted slabs at half height and mined earth at full height', () => {
    const g = madeWorld();
    const grid = ['stone', ...Array(8).fill(null)];
    expect(matchRecipe(grid, new Set())).toMatchObject({ out: 'stone_slab', n: 2 });
    holdItem(g, 'stone_slab');
    expect(g.placeBlock(top(1, 0, 0))).toBe(true);
    expect(g.gen.tile(1, 0).h).toBe(0.5);
    expect(g.pieceAt(top(1, 0, 0.5))).toEqual([0, 0.5]);
    holdItem(g, 'dirt');
    expect(g.placeBlock(top(0, 1, 0))).toBe(true);
    expect(g.gen.tile(0, 1).h).toBe(1);
    holdItem(g, 'stone_slab');
    g.player.x = 0.8;
    expect(g.placeBlockProblem(top(1, 0, 0.5))).toBe('You are standing there');
  });
  it('lays earth on the ground and stone against a wall', () => {
    const g = madeWorld({ '2,0': { h: 4 } });
    holdItem(g, 'dirt', 3);
    expect(g.placeBlock(top(1, 0, 0))).toBe(true);
    expect(g.gen.tile(1, 0).h).toBe(1);
    expect(g.gen.tile(1, 0).put).toEqual([[0, 1, 'earth']]);
    expect(count(g, 'dirt')).toBe(2);
    holdItem(g, 'stone', 1);
    // against the side of the hill at 2,0, in the air over tile 1,0, two tiles up
    expect(g.placeBlock({ x: 2, z: 0, y: 2, face: 'side', ox: 1, oz: 0, oy: 2 })).toBe(true);
    expect(g.gen.tile(1, 0).slabs).toEqual([[2, 3]]);
    expect(g.gen.tile(1, 0).put).toEqual([[0, 1, 'earth'], [2, 3, 'stone']]);
    expect(count(g, 'stone')).toBe(0);
  });

  it('fills a tunnel back in', () => {
    const g = madeWorld({ '1,0': { h: 6, hollows: [[0, 1]] } });
    holdItem(g, 'stone');
    g.placeBlock({ x: 1, z: 0, y: -0.5, face: 'top', ox: 1, oz: 0, oy: 0 });
    expect(g.gen.tile(1, 0).hollows).toBeUndefined();
    expect(g.gen.tile(1, 0).h).toBe(6);
  });

  it('refuses where something is in the way', () => {
    const g = madeWorld({ '0,1': { h: 2, settled: true }, '-1,0': { h: -0.3, water: true, salt: true, bed: -4 }, '2,0': { h: 4 } });
    expect(g.placeBlockProblem(top(1, 0, 0))).toBe(null); // nothing in hand that can be laid: main.js does not call it
    holdItem(g, 'dirt', 9);
    expect(g.placeBlockProblem(top(0, 0, 0))).toBe('You are standing there');
    expect(g.placeBlockProblem(top(0, 1, 2))).toBe(null); // and built on
    expect(g.placeBlockProblem(top(-1, 0, 0))).toBe('It cannot stand on water');
    expect(g.placeBlockProblem({ x: 2, z: 0, y: 2, face: 'top', ox: 2, oz: 0, oy: 2 })).toBe('Something is already there');
    g.world.set(1, 0, { t: 'boulder' });
    expect(g.placeBlockProblem(top(1, 0, 0))).toBe('Clear the tile first');
    expect(g.placeBlockProblem(top(9, 0, 0))).toBe('Too far away: step closer');
    expect(g.placeBlock(top(1, 0, 0))).toBe(false);
    expect(count(g, 'dirt')).toBe(9);
  });

  it('will not lay a block through what stands on the tile, onto a creature, or too high', () => {
    const g = madeWorld({ '2,0': { h: 4 } });
    holdItem(g, 'stone', 9);
    const at = (x, z, y) => ({ x: x + 1, z, y, face: 'side', ox: x, oz: z, oy: y });
    // through the trunk of a tree, above its foot
    g.world.set(1, 0, { t: 'tree_oak' });
    expect(g.placeBlockProblem(at(1, 0, 0.5))).toBe('Clear the tile first');
    // into a floor built on the storey above; the empty space under it is free (STOREY = 1)
    g.world.setFloor(1, 1, 'wood_floor', 2);
    expect(g.placeBlockProblem(at(1, 1, 1.5))).toBe('Clear the tile first');
    expect(g.placeBlockProblem(at(1, 1, 0.5))).toBe(null);
    // where a creature or an animal stands, but not over its head
    g.spawnEnemy(1.5, -0.5);
    expect(g.placeBlockProblem(at(1, -1, 0))).toBe('Something is in the way');
    expect(g.placeBlockProblem(at(1, -1, 2))).toBe(null);
    g.wildlife.spawn('deer', -0.5, 1.5);
    expect(g.placeBlockProblem(at(-1, 1, 0.5))).toBe('Something is in the way');
    // nothing laid with its top above 64
    const high = madeWorld({ '1,0': { h: 63 }, '0,1': { h: 64 } });
    holdItem(high, 'stone', 9);
    put(high, 0, 0, 63);
    expect(high.placeBlockProblem(top(1, 0, 63))).toBe(null);
    expect(high.placeBlockProblem(top(0, 1, 64))).toBe('That is as high as the ground can be built');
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
    const g = madeWorld({ '1,0': { slabs: [[3, 5]] } });
    holdItem(g, 'dirt', 2);
    g.placeBlock(top(1, 0, 0));
    expect(g.gen.tile(1, 0).h).toBe(1);
    expect(g.gen.tile(1, 0).slabs).toEqual([[3, 5]]);
    g.placeBlock({ x: 1, z: 0, y: 3, face: 'bottom', ox: 1, oz: 0, oy: 2 });
    expect(g.gen.tile(1, 0).h).toBe(1);
    expect(g.gen.tile(1, 0).slabs).toEqual([[2, 5]]);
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
    // Per side: one cube below the hollow and three above, plus the hollow's floor and roof.
    expect(quads(land)).toBe(CHUNK * CHUNK + 4 * 4 + 2);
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

  // The upright faces at x = 6 that face +x (the east side of tile 5,5): [{ y, rock, col }], one per square.
  const eastWall = (land) => {
    const out = [];
    for (let v = 0; v < land.pos.length / 3; v += 4) {
      const ys = [0, 1, 2, 3].map((i) => land.pos[(v + i) * 3 + 1]);
      if (land.pos[v * 3] !== 6 || land.pos[(v + 2) * 3] !== 6 || land.norm[v * 3] !== 1) continue;
      out.push({ y: Math.min(...ys), rock: land.rock[v], col: [0, 1, 2].map((i) => land.col[v * 3 + i]) });
    }
    return out;
  };

  it('keeps the layered rock of the rugged country, and the dark stone under a castle, beside a tunnel', () => {
    const shade = 0.95 + hash2(5, 5, 32) * 0.1;
    for (const look of [{ land: 'canyon' }, { cliff: true }]) {
      const tiles = { '5,5': { h: 5, ...look }, '6,5': { h: 5, hollows: [[0, 2]] } };
      const faces = eastWall(buildTerrain(flat(tiles), 0, 0).land);
      expect(faces.map((f) => f.y)).toEqual([0, 1]); // the wall of the tunnel, cube by cube
      let stone = 0;
      for (const f of faces) {
        if (materialAt(1, flat(tiles).tile(5, 5), 5, f.y, 5) !== 'stone') continue;
        stone++;
        // a face looking into the tunnel is dimmed to 0.6
        if (look.land) {
          expect(f.rock).toBe(3);
          f.col.forEach((v) => expect(v).toBeCloseTo(0.6, 5));
        } else {
          expect(f.rock).toBe(0);
          f.col.forEach((v, i) => expect(v).toBeCloseTo([0.16, 0.17, 0.18][i] * shade * 0.6, 5));
        }
      }
      expect(stone).toBeGreaterThan(0);
    }
  });

  it('dims only the faces that look into a hollow', () => {
    const above = (tile) => eastWall(buildTerrain(flat({ '5,5': tile }), 0, 0).land).filter((f) => f.y >= 2);
    // the outside of a pillar with a hollow through it is as bright as the outside of one without
    const hollowed = above({ h: 5, hollows: [[1, 2]] }), solid = above({ h: 5, h0: 5 });
    expect(hollowed.length).toBe(3);
    expect(hollowed).toEqual(solid);
  });

  it('shows what rock overhead is made of on its top once it has been dug into or laid', () => {
    const lid = (tile, y) => {
      const { land } = buildTerrain(flat({ '5,5': tile }), 0, 0);
      for (let i = 0; i < land.pos.length; i += 3) {
        if (land.norm[i + 1] === 1 && land.pos[i + 1] === y && land.pos[i] >= 5 && land.pos[i] <= 6) return [land.col[i], land.col[i + 1], land.col[i + 2]];
      }
      throw new Error('no top at ' + y);
    };
    const grass = lid({ slabs: [[2, 8]] }, 8);
    const dug = lid({ h0: 0, slabs: [[2, 6]], slabs0: [[2, 8]] }, 6);
    const laid = lid({ h0: 0, slabs: [[2, 2.5]], put: [[2, 2.5, 'stone']] }, 2.5);
    expect(grass[1]).toBeGreaterThan(grass[0]); // grass is green
    expect(dug[1] - dug[0]).toBeLessThan(grass[1] - grass[0]); // two tiles down into it is stone or ore
    expect(laid[1] - laid[0]).toBeLessThan(grass[1] - grass[0]); // laid stone
  });
});

describe('torches set down', () => {
  // a hill 6 high on tiles 1..3 of row 0, with a tunnel 2 high at ground level through 1 and 2
  const HILL = { '1,0': { h: 6, hollows: [[0, 2]] }, '2,0': { h: 6, hollows: [[0, 2]] }, '3,0': { h: 6 }, '1,1': { h: 6 }, '1,-1': { h: 6 }, '2,1': { h: 6 }, '2,-1': { h: 6 } };
  // the wall of tile (wx, wz) seen from the open tile (ox, oz), aimed at height y
  const wallOf = (wx, wz, ox, oz, y) => ({ x: wx, z: wz, y, face: 'side', ox, oz, oy: y });

  it('stands on open ground and on a tunnel floor', () => {
    const g = madeWorld(HILL);
    holdItem(g, 'torch', 3);
    expect(g.placeTorch(top(0, 1, 0))).toBe(true);
    expect(g.world.torchAt(0, 1, 0)).toEqual({ wall: null });
    expect(count(g, 'torch')).toBe(2);
    put(g, 1, 0, 0);
    // the tunnel floor: the block under it is at -0.5, its top face at 0
    expect(g.placeTorch(top(2, 0, 0))).toBe(true);
    expect(g.world.torchAt(2, 0, 0)).toEqual({ wall: null });
  });

  it('hangs on whichever wall it is aimed at, over the floor beside that wall', () => {
    const g = madeWorld(HILL);
    put(g, 1, 0, 0);
    holdItem(g, 'torch', 4);
    expect(g.torchSpot(wallOf(1, 1, 1, 0, 1))).toEqual({ x: 1, z: 0, y: 0, wall: 1 });
    expect(g.torchSpot(wallOf(1, -1, 1, 0, 1.5))).toEqual({ x: 1, z: 0, y: 0, wall: 3 });
    expect(g.torchSpot(wallOf(3, 0, 2, 0, 1))).toEqual({ x: 2, z: 0, y: 0, wall: 0 });
    expect(g.torchSpot(wallOf(0, 0, 1, 0, 1))).toEqual({ x: 1, z: 0, y: 0, wall: 2 });
    expect(g.placeTorch(wallOf(1, 1, 1, 0, 1))).toBe(true);
    expect(g.world.torchAt(1, 0, 0)).toEqual({ wall: 1 });
    expect(g.world.torchesIn(0, 0)).toEqual([{ x: 1, z: 0, y: 0, wall: 1 }]);
  });

  it('refuses a roof, water, rock, a second torch, and what is out of reach', () => {
    const g = madeWorld({ ...HILL, '-1,0': { h: -0.3, water: true, salt: true, bed: -4 }, '0,1': { h: 1 } });
    holdItem(g, 'torch', 9);
    expect(g.torchProblem({ x: 1, z: 0, y: 2, face: 'bottom', ox: 1, oz: 0, oy: 1.5 })).toBe('A torch needs a floor or a wall');
    expect(g.torchProblem(top(9, 0, 0))).toBe('Too far away: step closer');
    expect(g.torchProblem(wallOf(0, 1, -1, 1, -0.5))).toBe(null); // beside the bank, on dry ground at 0
    expect(g.torchProblem(top(-1, 0, -0.3))).toBe('It cannot stand on water');
    g.placeTorch(top(0, -1, 0));
    expect(g.torchProblem(top(0, -1, 0))).toBe('A torch is already there');
    expect(g.placeTorch(top(0, -1, 0))).toBe(false);
    expect(count(g, 'torch')).toBe(8);
  });

  it('is taken back with a click, and nothing is mined', () => {
    const g = madeWorld(HILL);
    holdItem(g, 'torch', 1);
    g.placeTorch(top(0, 1, 0));
    expect(count(g, 'torch')).toBe(0);
    expect(g.torchUnder(top(0, 1, 0))).toEqual({ x: 0, z: 1, y: 0 });
    g.primary(0, 1, top(0, 1, 0));
    expect(g.world.torchAt(0, 1, 0)).toBe(null);
    expect(count(g, 'torch')).toBe(1);
    expect(g.gen.tile(0, 1).h).toBe(0);
  });

  it('falls when its floor or its wall is mined, or a block is laid where it stands', () => {
    const g = madeWorld(HILL);
    put(g, 1, 0, 0);
    holdItem(g, 'torch', 3);
    g.placeTorch(top(2, 0, 0)); // standing in the tunnel
    g.placeTorch(wallOf(1, 1, 1, 0, 1)); // hanging on the wall of tile 1,1
    put(g, 0, 0, 0);
    g.placeTorch(top(0, 1, 0)); // standing outside
    expect(count(g, 'torch')).toBe(0);
    holdItem(g, 'rime_pickaxe');
    put(g, 1, 0, 0);
    swing(g, top(2, 0, 0), 9); // the floor under the first
    expect(g.world.torchAt(2, 0, 0)).toBe(null);
    swing(g, wallOf(1, 1, 1, 0, 1), 9); // the wall behind the second, at head height
    expect(g.world.torchAt(1, 0, 0)).toBe(null);
    expect(count(g, 'torch')).toBe(2);
    put(g, 0, 0, 0);
    g.inv.slots[1] = { id: 'dirt', n: 1 };
    g.selected = 1;
    g.placeBlock({ x: 0, z: 1, y: -0.5, face: 'top', ox: 0, oz: 1, oy: 0 });
    expect(g.world.torchAt(0, 1, 0)).toBe(null);
    expect(count(g, 'torch')).toBe(3);
  });

  it('is saved, loaded, and left behind when a world is moved to a fresh start', () => {
    const g = new Game({ seed: 3 }), [x, z] = plainTile(g.gen), h = g.gen.tile(x, z).h;
    g.world.setTorch(x, z, h, { wall: null });
    g.world.setTorch(x + 1, z, h, { wall: 2 });
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    const again = new Game(saved);
    expect(again.world.torchAt(x, z, h)).toEqual({ wall: null });
    expect(again.world.torchAt(x + 1, z, h)).toEqual({ wall: 2 });
    expect(again.world.torchesIn(Math.floor(x / 16), Math.floor(z / 16)).length).toBeGreaterThan(0);
    const moved = new Game({ ...saved, gen: 7 });
    expect(moved.world.torches.size).toBe(0);
  });
});

describe('settlement ground', () => {
  it('is mined and built on like any other', () => {
    const g = madeWorld({ '1,0': { h: 2, settled: true } });
    holdItem(g, 'rime_pickaxe');
    swing(g, top(1, 0, 2), 9);
    expect(g.gen.tile(1, 0).h).toBe(1);
    holdItem(g, 'dirt', 1);
    expect(g.placeBlock(top(1, 0, 1))).toBe(true);
    expect(g.gen.tile(1, 0).h).toBe(2);
  });

  it('gives up what a real settlement built when the ground under it goes, for good', () => {
    const g = new Game({ seed: 3 });
    let found = null;
    for (const st of g.gen.settlementsNear(0, 0, 4000)) {
      for (let dx = -st.radius; dx <= st.radius && !found; dx++) for (let dz = -st.radius; dz <= st.radius && !found; dz++) {
        const x = st.x + dx, z = st.z + dz, t = g.gen.tile(x, z), obj = g.world.get(x, z);
        // nothing built over it on any storey (a stairwell's whole column comes down with its ground)
        const over = [1, 2, 3, 4, 5, 6, 7, 8].some((l) => g.world.getAt(x, z, l) || g.world.getFloor(x, z, l));
        if (t.settled && obj && OBJECTS[obj.t].item && !obj.items && !over) found = { x, z, t: obj.t, h: t.h, kind: st.kind };
      }
      if (found) break;
    }
    expect(found).toBeTruthy();
    const { x, z, h } = found;
    Object.assign(g.player, { x: x + 1.5, z: z + 0.5, y: g.gen.tile(x + 1, z).h, vy: 0 });
    g.player.y = Math.min(g.player.y, h); // close enough in height whatever stands beside it
    holdItem(g, 'rime_pickaxe');
    const before = count(g, OBJECTS[found.t].item);
    swing(g, { x, z, y: Math.floor((h - 0.01) * 2) / 2, face: 'side', ox: x + 1, oz: z, oy: h - 0.5 }, 12);
    expect(g.gen.tile(x, z).h).toBeLessThan(h);
    expect(g.world.get(x, z)).toBe(null);
    expect(count(g, OBJECTS[found.t].item)).toBe(before + 1);
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.world.get(x, z)).toBe(null);
    expect(again.gen.tile(x, z).h).toBeLessThan(h);
  });
});
