import { describe, it, expect } from 'vitest';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { LCELL, PIER_LENGTH, landmarkCovers } from '../../src/world/geography/landmarks.js';

const all = (g, n = 6) => {
  const out = [];
  for (let cz = -n; cz < n; cz++) for (let cx = -n; cx < n; cx++) {
    const lm = g.landmarkFor(cx, cz);
    if (lm) out.push(lm);
  }
  return out;
};
// the first landmark of a kind over a few seeds
const find = (kind) => {
  for (let seed = 1; seed < 12; seed++) {
    const g = new Worldgen(seed, 'continents');
    const lm = all(g, 8).find((l) => l.kind === kind);
    if (lm) return { g, lm };
  }
  throw new Error('no ' + kind);
};

// every test plans many squares of the landmark grid: slow when the whole suite runs at once
describe('landmarks', { timeout: 30000 }, () => {
  it('are the same every time, and differ with the seed', () => {
    const key = (seed) => all(new Worldgen(seed, 'continents')).map((l) => [l.kind, l.x, l.z].join()).join('|');
    expect(key(1)).toBe(key(1));
    expect(key(1)).not.toBe(key(2));
  });

  it('keep the start wild, keep away from settlements and from each other', () => {
    for (const seed of [1, 2, 3]) {
      const g = new Worldgen(seed, 'continents'), lms = all(g, 8);
      expect(lms.length).toBeGreaterThan(5);
      for (const a of lms) {
        expect(Math.hypot(a.x, a.z)).toBeGreaterThanOrEqual(200);
        expect(g.settlementsNear(a.x, a.z, 50)).toEqual([]);
        for (const b of lms) if (a !== b) expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z))).toBeGreaterThanOrEqual(24);
      }
    }
  });

  it('have all five kinds', () => {
    for (const kind of ['ruin', 'cottage', 'lighthouse', 'pier', 'wreck']) expect(find(kind).lm.kind).toBe(kind);
  });

  it('put a wreck on the beach, with a chest in its hold, and name every landmark for the map', () => {
    const { g, lm } = find('wreck');
    expect(lm.name).toMatch(/^[A-Z][a-z-]+ Wreck$/);
    expect(g.plannedFloorAt(lm.x, lm.z)).toBe('wood_floor');
    expect(g.object(lm.x - 1, lm.z)?.t).toBe('treasure_chest');
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) expect(g.tile(lm.x + dx, lm.z + dz).water).toBe(false);
    const near = g.landmarksNear(lm.x, lm.z, 5);
    expect(near).toContain(lm);
    expect(near.every((l) => l.name)).toBe(true);
    g.noLandmarks = true;
    expect(g.landmarksNear(lm.x, lm.z, 500)).toEqual([]);
  });

  it('stand on level, dry ground, and are not on any settlement list', () => {
    for (const kind of ['ruin', 'cottage', 'lighthouse']) {
      const { g, lm } = find(kind);
      for (let dz = -lm.radius; dz <= lm.radius; dz++) for (let dx = -lm.radius; dx <= lm.radius; dx++) {
        const t = g.tile(lm.x + dx, lm.z + dz);
        expect(t.h).toBe(lm.h);
        expect(t.water).toBe(false);
        expect(t.settled).toBe(true);
        expect(g.settlementAt(lm.x + dx, lm.z + dz)).toBe(null);
      }
      expect(g.settlementsNear(lm.x, lm.z, 500).includes(lm)).toBe(false);
    }
  });

  it('give floors, walls, a door, a stair and something to find', () => {
    const { g, lm } = find('lighthouse');
    const cell = (dx, dz) => g.settledCell(lm.x + dx, lm.z + dz);
    // a round tower nine storeys high, banded, with a stair winding up and the lamp room on top
    expect(cell(0, 2).obj.t).toBe('door');
    expect(cell(-2, 0).obj.t).toBe('stone_wall');
    expect(cell(-2, -2)).toBe(null); // round, so its corners are open ground
    expect(g.plannedFloorAt(lm.x, lm.z)).toBe('stone_floor');
    expect(cell(-1, 0).obj.t).toBe('stone_stairs');
    expect(g.upperAt(lm.x, lm.z - 1, 1).obj.t).toBe('stone_stairs');
    expect(g.upperAt(lm.x + 1, lm.z - 1, 2)).toMatchObject({ floor: 'wood_floor', obj: null });
    expect(g.upperAt(lm.x, lm.z, 2).floor).toBe('wood_floor');
    expect(g.upperAt(lm.x - 2, lm.z, 2).obj.t).toBe('brick_wall');
    expect(g.upperAt(lm.x, lm.z, 16).obj.t).toBe('lantern');
    expect(g.upperAt(lm.x + 2, lm.z, 17).obj.t).toBe('window');
    expect(g.upperAt(lm.x, lm.z, 17).roof).toMatch(/^spire_red/);
    expect(g.object(lm.x, lm.z)?.t).toBe('table');
    // a cottage: a timber house with a chimney and a porch, in a fenced plot with a gate
    const home = find('cottage'), at = (dx, dz, l = 0) => (l ? home.g.upperAt(home.lm.x + dx, home.lm.z + dz, l) : home.g.settledCell(home.lm.x + dx, home.lm.z + dz));
    expect(at(0, 3).obj.t).toBe('door');
    expect(at(0, 6).obj.t).toBe('gate');
    expect(at(-6, 0).obj.t).toBe('fence');
    expect(at(-4, 0).obj.t).toBe('stone_wall'); // the foot of the chimney
    expect(at(-4, 0, 8).obj.t).toBe('stone_wall');
    expect(at(0, 4, 1).roof).toMatch(/_peak_0$/); // the porch
    const ruin = find('ruin');
    expect(ruin.g.upperAt(ruin.lm.x, ruin.lm.z, 2).obj.t).toBe('treasure_chest');
    expect(ruin.g.upperAt(ruin.lm.x, ruin.lm.z, 4)).toBe(null);
  });

  it('make a ruin a stone-brick house: piers, a doorway, a roof fallen in at one corner and a stair to the roof', () => {
    const { g, lm } = find('ruin');
    const cell = (dx, dz, l = 0) => (l ? lm.cells.get(dx + ',' + dz)?.up?.[l] : lm.cells.get(dx + ',' + dz)) ?? null;
    const brick = /stone_brick_wall|cracked_brick_wall|stone_wall|ruin_wall/;
    // the corner piers stand all three 2-block room storeys (layers 0..5)
    for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      for (let l = 0; l <= 5; l++) expect(cell(dx, dz, l)?.obj?.t, `${dx},${dz},${l}`).toMatch(brick);
    }
    // a doorway three wide and two blocks tall under a lintel, and a window hole in the back wall under its own
    for (const dx of [-1, 0, 1]) {
      expect(cell(dx, 3).obj).toBe(null);
      expect(cell(dx, 3, 1)?.obj ?? null).toBe(null);
    }
    expect(cell(0, 3, 2).obj.t).toMatch(brick);
    expect(cell(0, -3, 2)).toBe(null);
    expect(cell(0, -3, 4).obj.t).toMatch(brick);
    // the roof slab over the middle (layer 6), fallen in over the front right, where the ground shows as earth
    expect(cell(0, 0, 6).floor).toBeTruthy();
    expect(cell(1, 2, 6)).toBe(null);
    expect(g.tile(lm.x + 1, lm.z + 2).put?.[0]?.[2]).toBe('earth');
    expect(g.tile(lm.x - 2, lm.z).put?.[0]?.[2]).toBe('stone_bricks');
    // the 6-step 1x1x1 stair buttress on the west wall climbs onto the roof (layer 6), with headroom over its top
    expect([
      cell(-4, 3).obj.t, cell(-4, 2, 1).obj.t, cell(-4, 1, 2).obj.t, cell(-4, 0, 3).obj.t,
      cell(-3, -1, 4).obj.t, cell(-2, -1, 5).obj.t,
    ]).toEqual(Array(6).fill('stone_brick_stairs'));
    expect(cell(-4, -1, 4).floor).toBeTruthy();
    expect(cell(-3, -1, 6)?.floor ?? null).toBe(null);
    expect(cell(-2, -1, 6)?.floor ?? null).toBe(null);
    expect(cell(-1, -1, 6).floor).toBeTruthy();
    // its ground is dry and level out to the bricks lying round it
    for (const key of lm.tiles) {
      const [dx, dz] = key.split(',').map(Number), t = g.tile(lm.x + dx, lm.z + dz);
      expect(t.water, key).toBe(false);
      expect(t.h, key).toBe(lm.h);
    }
    expect(lm.tiles.size).toBeGreaterThan(81);
  });

  it('put a pier over the water, a deck three wide with a lantern at its end', () => {
    const { g, lm } = find('pier');
    const [dx, dz] = lm.dir, end = [lm.x + dx * PIER_LENGTH, lm.z + dz * PIER_LENGTH];
    for (let i = 0; i <= PIER_LENGTH; i++) {
      for (let w = -1; w <= 1; w++) {
        const x = lm.x + dx * i - dz * w, z = lm.z + dz * i + dx * w, t = g.tile(x, z);
        expect(t.water).toBe(false);
        expect(g.plannedFloorAt(x, z)).toBe('wood_floor');
        expect(landmarkCovers(lm, x, z)).toBe(true);
      }
    }
    expect(g.object(...end).t).toBe('lantern');
    // beyond the end it is the sea again
    expect(g.tile(end[0] + dx * 2, end[1] + dz * 2).water).toBe(true);
    // the sea round the deck is untouched
    expect(g.tile(lm.x + dx * 5 - dz * 3, lm.z + dz * 5 + dx * 3).water).toBe(true);
  });

  it('are left out of a world saved before them, but not of the settlements', () => {
    const { g, lm } = find('ruin');
    g.noLandmarks = true;
    g.cache.clear();
    expect(g.settledCell(lm.x - 2, lm.z)).toBe(null);
    expect(g.tile(lm.x, lm.z).settled).toBeFalsy();
    expect(LCELL).toBeGreaterThan(24);
  });
});
