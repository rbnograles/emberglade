import { describe, it, expect } from 'vitest';
import { solids, surfaces, surfaceBelow, ceilingAbove, solidAt, mine, place, rockBetween, columnOf, BLOCK, BEDROCK } from '../src/world/columns.js';
import { MATERIALS, PLACEABLE, materialAt, hitsFor, cutPut, addPut } from '../src/world/blocks.js';
import { ITEMS } from '../src/game/items.js';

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
