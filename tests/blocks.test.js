import { describe, it, expect } from 'vitest';
import { solids, surfaces, surfaceBelow, ceilingAbove, solidAt, mine, place, rockBetween, columnOf, BLOCK, BEDROCK } from '../src/world/columns.js';
import { MATERIALS, PLACEABLE, materialAt, hitsFor, cutPut, addPut } from '../src/world/blocks.js';
import { ITEMS } from '../src/game/items.js';
import { Worldgen } from '../src/world/worldgen.js';
import { Game } from '../src/game/game.js';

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
