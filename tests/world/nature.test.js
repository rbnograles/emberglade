import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { WorldState, seatLevel } from '../../src/world/generation/worldstate.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES } from '../../src/game/equipment/crafting.js';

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
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0 });
  return g;
}
const stand = (g, x, z, y) => Object.assign(g.player, { x: x + 0.5, z: z + 0.5, y, vy: 0 });
const count = (g, id) => g.inv.slots.reduce((sum, s) => sum + (s?.id === id ? s.n : 0), 0);

// Worldgen's own seatNatural over hand-made tiles
const ledge = (tiles, seed = 1) => ({ seed, tile: (x, z) => ({ h: 0, biome: 'meadow', water: false, ...tiles(x, z) }), seatNatural: Worldgen.prototype.seatNatural });
// a broad slab top at 4, 40 by 40 tiles, over open ground
const BROAD = (x, z) => (x >= 0 && x < 40 && z >= 0 && z < 40 ? { h: 0, slabs: [[2, 4]] } : { h: 0 });

describe('plants on ledges', () => {
  const scan = (gen, x0 = 0, x1 = 40) => {
    const found = [];
    for (let x = x0; x < x1; x++) for (let z = x0; z < x1; z++) {
      const o = gen.seatNatural(x, z);
      if (o) found.push([x, z, o]);
    }
    return found;
  };

  it('grow on a broad top with open sky, from the biome table, with trees only where all four sides are level', () => {
    const gen = ledge(BROAD);
    const found = scan(gen);
    expect(found.length).toBeGreaterThan(30);
    const kinds = new Set();
    for (const [x, z, o] of found) {
      expect(Object.keys(o)).toEqual(['@4']);
      kinds.add(o['@4'].t);
      if (o['@4'].t.startsWith('tree_')) {
        // the neighbours of a tree are all part of the top
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(BROAD(x + dx, z + dz).slabs).toBeTruthy();
      }
    }
    expect(kinds.has('tallgrass') || kinds.has('flower')).toBe(true);
    // the edge tiles have fewer than three level neighbours at the corners
    expect(gen.seatNatural(0, 0)).toBe(null);
    expect(gen.seatNatural(39, 39)).toBe(null);
  });

  it('are the same every time, and a thinner crop than the ground gets', () => {
    const a = scan(ledge(BROAD)), b = scan(ledge(BROAD));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(scan(ledge(BROAD, 2)).length).not.toBe(0);
    const gen = new Worldgen(1);
    let ground = 0, tiles = 0;
    for (let x = 0; x < 40; x++) for (let z = 0; z < 40; z++) {
      const t = gen.tile(x + 300, z + 300);
      if (t.water || t.slabs) continue;
      tiles++;
      if (gen.object(x + 300, z + 300)) ground++;
    }
    expect(ground / tiles).toBeGreaterThan(0);
    expect(a.length / 1600).toBeLessThan(ground / tiles + 0.05);
  });

  it('do not grow on a thin crest, under other rock, over water or on a route', () => {
    // a one-tile-wide wall of rock: only two level neighbours
    const thin = ledge((x, z) => (z === 5 && x >= 0 && x < 40 ? { h: 0, slabs: [[2, 4]] } : { h: 0 }));
    expect(scan(thin).length).toBe(0);
    // two slabs: the lower one has rock over it
    const stacked = ledge((x, z) => (x >= 0 && x < 40 && z >= 0 && z < 40 ? { h: 0, slabs: [[2, 4], [6, 8]] } : { h: 0 }));
    for (const [, , o] of scan(stacked)) expect(Object.keys(o)).not.toContain('@4');
    const wet = ledge((x, z) => (x >= 0 && x < 40 && z >= 0 && z < 40 ? { h: 0, slabs: [[2, 4]], water: true } : { h: 0 }));
    expect(scan(wet).length).toBe(0);
    const route = ledge((x, z) => (x >= 0 && x < 40 && z >= 0 && z < 40 ? { h: 0, slabs: [[2, 4]], path: true } : { h: 0 }));
    expect(scan(route).length).toBe(0);
  });

  it('are gone from a top that has been dug away', () => {
    // as the tile is after the player mined the slab: no top at 4 any more
    const gen = ledge((x, z) => (x >= 0 && x < 40 && z >= 0 && z < 40 ? { h: 0, slabs: [[2, 3]], h0: 0, slabs0: [[2, 4]] } : { h: 0 }));
    for (const [, , o] of scan(gen)) expect(Object.keys(o)).not.toContain('@4');
  });
});

describe('natural things on a seat', () => {
  const world = (grown) => {
    const gen = { tile: () => ({ h: 0 }), object: () => null, seatNatural: (x, z) => (x === 1 && z === 1 ? grown : null) };
    return new WorldState(gen, {}, {}, {}, {});
  };
  const bush = () => ({ '@4': { t: 'bush', v: 1 } });

  it('are read from the world, with no cell stored', () => {
    const w = world(bush());
    expect(w.getAt(1, 1, '@4').t).toBe('bush');
    expect(w.seatsAt(1, 1)).toEqual(['@4']);
    expect(w.upper.size).toBe(0);
    expect(w.seatsAt(2, 2)).toEqual([]);
  });

  it('are taken away, and come back after their days; a built thing does not', () => {
    const w = world(bush());
    w.removeAt(1, 1, '@4', 3, 2);
    expect(w.getAt(1, 1, '@4')).toBe(null);
    w.newDay(4);
    expect(w.getAt(1, 1, '@4')).toBe(null);
    w.newDay(5);
    expect(w.getAt(1, 1, '@4').t).toBe('bush');
    expect(w.upper.size).toBe(0);
    // something laid there stays until it is taken
    const v = world(null);
    v.setAt(1, 1, '@4', { t: 'chest', placed: true });
    v.removeAt(1, 1, '@4', 3, 2);
    v.newDay(99);
    expect(v.getAt(1, 1, '@4')).toBe(null);
    expect(v.seatsAt(1, 1)).toEqual([]);
  });

  it('are picked by hand in the game, and grow back', () => {
    const g = madeWorld({ '1,0': { slabs: [[2, 4]] }, '2,0': { h: 4 } });
    g.gen.seatNatural = (x, z) => (x === 1 && z === 0 ? { '@4': { t: 'flower', v: 0 } } : null);
    stand(g, 2, 0, 4);
    expect(g.levelAt(1, 0)).toBe('@4');
    expect(g.world.getAt(1, 0, '@4').t).toBe('flower');
    g.primary(1, 0, null);
    expect(count(g, 'flower')).toBe(1);
    expect(g.world.getAt(1, 0, '@4')).toBe(null);
    for (let d = 0; d < 4; d++) g.world.newDay(g.day + d + 1);
    expect(g.world.getAt(1, 0, '@4')?.t).toBe('flower');
  });

  it('stop a body by their size, like any natural thing', () => {
    const g = madeWorld({ '1,0': { slabs: [[2, 4]] }, '2,0': { h: 4 } });
    g.gen.seatNatural = (x, z) => (x === 1 && z === 0 ? { '@4': { t: 'tree_oak', v: 0 } } : null);
    stand(g, 2, 0, 4);
    expect(g.blocked(1.5, 0.5)).toBe(true);
  });
});

describe('the dark of a cave', () => {
  it('has a glowcap, picked for food and roasted at a fire', () => {
    expect(OBJECTS.glowcap.pick).toBe(true);
    expect(OBJECTS.glowcap.regrow).toBe(6);
    expect(ITEMS.glowcap.food).toBeGreaterThan(0);
    expect(ITEMS.roasted_glowcap.food).toBeGreaterThan(ITEMS.glowcap.food);
    const r = RECIPES.find((x) => x.out === 'roasted_glowcap');
    expect(r).toMatchObject({ shapeless: ['glowcap'], station: 'campfire' });
  });

  it('puts glowcaps and crystal on the floors of natural caves, and nothing a tree could be', { timeout: 30000 }, () => {
    const gen = new Worldgen(1);
    let caves = 0, glow = 0, crystal = 0;
    for (const id of ['island', 'plateau', 'mesa', 'canyon', 'stack']) {
      const f = gen.landformsNear(0, 0, 3000).find((x) => x.layer.id === id);
      if (!f) continue;
      const reach = Math.ceil(f.reach);
      for (let x = f.x - reach; x <= f.x + reach; x++) {
        for (let z = f.z - reach; z <= f.z + reach; z++) {
          const t = gen.tile(x, z), o = gen.object(x, z);
          if (!t.slabs || t.water || t.path || !o) continue;
          caves++;
          if (o.t === 'glowcap') glow++;
          if (o.t === 'rock_crystal') crystal++;
          expect(o.t.startsWith('tree_') || o.t === 'bush' || o.t === 'tallgrass' || o.t === 'flower').toBe(false);
        }
      }
    }
    expect(caves).toBeGreaterThan(0);
    expect(glow + crystal).toBeGreaterThan(0);
  });

  it('is the same cave every time', () => {
    const a = new Worldgen(7), b = new Worldgen(7);
    for (let x = 0; x < 60; x++) for (let z = 0; z < 60; z++) expect(JSON.stringify(a.object(x, z))).toBe(JSON.stringify(b.object(x, z)));
  });
});

describe('light from glowcaps', () => {
  // a cave floor under rock: tiles 1..6 on the x axis have roof 2 over a floor at 0
  const cave = () => {
    const tiles = {};
    for (let x = 0; x <= 12; x++) for (let z = -6; z <= 6; z++) tiles[x + ',' + z] = { h: 0, slabs: [[2, 6]] };
    const g = madeWorld(tiles);
    return g;
  };

  it('lights crops within three tiles, as a torch does', () => {
    const g = cave();
    g.world.set(2, 0, { t: 'soil', wet: true, crop: 0, species: 'turnip', placed: true });
    g.world.set(3, 1, { t: 'glowcap', v: 0 });
    g.world.newDay(2);
    expect(g.world.get(2, 0).crop).toBe(1);
    const far = cave();
    far.world.set(2, 0, { t: 'soil', wet: true, crop: 0, species: 'turnip', placed: true });
    far.world.set(8, 0, { t: 'glowcap', v: 0 });
    far.world.newDay(2);
    expect(far.world.get(2, 0).crop).toBe(0);
  });

  it('keeps cave monsters from being born within six tiles', () => {
    const g = cave();
    stand(g, 0, 0, 0);
    g.world.glowNear(1, 1, 0, 6);
    g.world.set(10, 0, { t: 'glowcap', v: 0 });
    expect(g.world.glowNear(10, 0, 0, 6)).toBe(true);
    expect(g.world.glowNear(10, 0, 20, 6)).toBe(false); // another floor
    expect(g.world.glowNear(10, 6, 0, 3)).toBe(false);
    g.world.remove(10, 0);
    expect(g.world.glowNear(10, 0, 0, 6)).toBe(false);
  });
});

describe('glowcaps spreading', () => {
  const cave = (tilesExtra = {}) => {
    const tiles = {};
    for (let x = 0; x <= 30; x++) for (let z = -10; z <= 10; z++) tiles[x + ',' + z] = { h: 0, slabs: [[2, 6]], ...tilesExtra[x + ',' + z] };
    return madeWorld(tiles);
  };

  it('spread to bare floors under rock beside one, at most four in a morning', () => {
    const g = cave();
    g.world.set(10, 0, { t: 'glowcap', v: 0 });
    const made = g.world.spreadGlow(10, 0, () => 0.01); // the dice always say yes
    expect(made).toBeLessThanOrEqual(4);
    expect(made).toBeGreaterThan(0);
    let caps = 0;
    for (let x = 6; x <= 14; x++) for (let z = -4; z <= 4; z++) if (g.world.get(x, z)?.t === 'glowcap') caps++;
    expect(caps).toBe(1 + made);
    // only ever within two tiles of one
    for (let x = 0; x <= 30; x++) for (let z = -10; z <= 10; z++) if (g.world.get(x, z)?.t === 'glowcap') expect(Math.hypot(x - 10, z)).toBeLessThanOrEqual(2.9);
  });

  it('keep to the dark: not near a torch or a fire, nor onto a floor or a crop', () => {
    const g = cave();
    g.world.set(10, 0, { t: 'glowcap', v: 0 });
    g.world.setTorch(11, 1, 0, { wall: null });
    for (let x = 8; x <= 12; x++) for (let z = -2; z <= 2; z++) if (x !== 10 || z !== 0) g.world.setFloor(x, z, 'wood_floor');
    expect(g.world.spreadGlow(10, 0, () => 0.01)).toBe(0);
    const h = cave();
    h.world.set(10, 0, { t: 'glowcap', v: 0 });
    for (let x = 8; x <= 12; x++) for (let z = -2; z <= 2; z++) if (x !== 10 || z !== 0) h.world.set(x, z, { t: 'soil', wet: false, crop: -1, placed: true });
    expect(h.world.spreadGlow(10, 0, () => 0.01)).toBe(0);
  });

  it('do not spread in the open, nor far from the player, nor with the dice against them', () => {
    const open = madeWorld({});
    open.world.set(10, 0, { t: 'glowcap', v: 0 });
    expect(open.world.spreadGlow(10, 0, () => 0.01)).toBe(0);
    const g = cave();
    g.world.set(10, 0, { t: 'glowcap', v: 0 });
    expect(g.world.spreadGlow(10, 0, () => 0.9)).toBe(0);
    expect(g.world.spreadGlow(200, 200, () => 0.01)).toBe(0);
  });

  it('spread onto the floor of a cave the player dug, and are kept in the save', () => {
    const tiles = {};
    for (let x = 1; x <= 12; x++) for (let z = -2; z <= 2; z++) tiles[x + ',' + z] = { h: 6, hollows: [[0, 2]] };
    const g = madeWorld(tiles);
    g.world.setAt(5, 0, '@0', { t: 'glowcap', v: 0 });
    expect(g.world.spreadGlow(5, 0, () => 0.01)).toBeGreaterThan(0);
    const grown = [];
    for (let x = 1; x <= 12; x++) for (let z = -2; z <= 2; z++) if (g.world.getAt(x, z, '@0')?.t === 'glowcap') grown.push([x, z]);
    expect(grown.length).toBeGreaterThan(1);
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    for (const [x, z] of grown) expect(again.world.getAt(x, z, '@0')?.t).toBe('glowcap');
  });

  it('happen every morning of the game', () => {
    const g = cave();
    g.world.set(10, 0, { t: 'glowcap', v: 0 });
    stand(g, 10, 0, 0);
    const orig = Math.random;
    Math.random = () => 0.01;
    try {
      g.startDay('sleep');
    } finally {
      Math.random = orig;
    }
    let caps = 0;
    for (let x = 6; x <= 14; x++) for (let z = -4; z <= 4; z++) if (g.world.get(x, z)?.t === 'glowcap') caps++;
    expect(caps).toBeGreaterThan(1);
  });
});

describe('review fixes', () => {
  it('grows a picked berry bush back on a ledge', () => {
    const gen = { tile: () => ({ h: 0 }), object: () => null, seatNatural: (x, z) => (x === 1 && z === 1 ? { '@4': { t: 'bush', v: 0 } } : null) };
    const w = new WorldState(gen, {}, {}, {}, {});
    w.setAt(1, 1, '@4', { t: 'bush_bare', since: 3, regrow: 2 }); // as a picked bush is left
    w.newDay(4);
    expect(w.getAt(1, 1, '@4').t).toBe('bush_bare');
    w.newDay(5);
    expect(w.getAt(1, 1, '@4').t).toBe('bush'); // the world's bush is back
  });

  it('lets blocks be laid on a ledge whose plant was picked, but not through one that stands', () => {
    const g = madeWorld({ '1,0': { slabs: [[2, 4]] }, '2,0': { h: 4 } });
    g.gen.seatNatural = (x, z) => (x === 1 && z === 0 ? { '@4': { t: 'flower', v: 0 } } : null);
    stand(g, 2, 0, 4);
    g.inv.slots[0] = { id: 'dirt', n: 3 };
    g.selected = 0;
    const aim = { x: 2, z: 0, y: 3.5, face: 'side', ox: 1, oz: 0, oy: 4 };
    expect(g.placeBlockProblem(aim)).toBe('Clear the tile first'); // the flower stands there
    g.primary(1, 0, null); // pick it
    expect(g.world.getAt(1, 0, '@4')).toBe(null);
    expect(g.placeBlockProblem(aim)).toBe(null);
  });

  it('keeps a cave find where the world put it when the player digs the floor beside it', () => {
    const gen = new Worldgen(1);
    let spot = null;
    for (const f of gen.landformsNear(0, 0, 4000).slice(0, 80)) {
      const reach = Math.ceil(f.reach);
      for (let x = f.x - reach; x <= f.x + reach && !spot; x++) for (let z = f.z - reach; z <= f.z + reach && !spot; z++) {
        const t = gen.tile(x, z);
        if (t.slabs && !t.water && gen.object(x, z)?.t === 'glowcap') spot = [x, z, t.h];
      }
      if (spot) break;
    }
    expect(spot).not.toBe(null);
    const [x, z, h] = spot;
    // dig the floor under it a block deeper: the glowcap is where the world put it, still
    gen.setGround(x, z, { h: h - 0.5, slabs: gen.tile(x, z).slabs });
    expect(gen.object(x, z)?.t).toBe('glowcap');
  });

  it('does not spread onto a route, or onto the player\'s own tile', () => {
    const tiles = {};
    for (let x = 0; x <= 12; x++) for (let z = -4; z <= 4; z++) tiles[x + ',' + z] = { h: 0, slabs: [[2, 6]], path: x === 6 };
    const g = madeWorld(tiles);
    g.world.set(5, 0, { t: 'glowcap', v: 0 });
    g.world.spreadGlow(5, 0, () => 0.01);
    for (let z = -4; z <= 4; z++) expect(g.world.get(6, z)).toBe(null);
    expect(g.world.get(5, 0).t).toBe('glowcap');
  });
});
