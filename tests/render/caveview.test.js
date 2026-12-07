import { describe, it, expect } from 'vitest';
import { ROOF_REACH, roofed, rockAt, gloomAt, cameraPivot, cameraSpot, sunk, walledIn } from '../../src/world/terrain/caveview.js';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { floorOf } from '../../src/world/terrain/columns.js';

const land = (h, more = {}) => ({ h, bed: null, water: false, ...more });
// flat ground at height 0 except where `tiles` says otherwise
const world = (tiles = {}) => ({ tile: (x, z) => tiles[x + ',' + z] ?? land(0) });
// a hill 6 high over x = 1..8 on the row z = 0, with a tunnel (2 high unless said) at ground level through it
const hill = (high = 2) => {
  const tiles = {};
  for (let x = 1; x <= 8; x++) {
    tiles[x + ',0'] = land(6, { hollows: [[0, high]] });
    tiles[x + ',1'] = land(6);
    tiles[x + ',-1'] = land(6);
  }
  tiles['9,0'] = land(6); // the far end is closed
  return world(tiles);
};

describe('being under a roof', () => {
  it('counts a close roof and not a high one', () => {
    expect(ROOF_REACH).toBe(6);
    expect(roofed(land(0), 0)).toBe(false);
    expect(roofed(land(6, { hollows: [[0, 2]] }), 0)).toBe(true);
    expect(roofed(land(0, { slabs: [[21.5, 25]] }), 0)).toBe(false);
    expect(roofed(land(0, { slabs: [[6.5, 9]] }), 0)).toBe(true);
    expect(roofed(land(0, { slabs: [[4, 6]] }), 6)).toBe(false); // standing on top of it
    expect(roofed(land(-8), -8)).toBe(false); // the bottom of an open shaft
  });

  it('knows rock from open space', () => {
    expect(rockAt(land(3), 2)).toBe(true);
    expect(rockAt(land(3), 3.5)).toBe(false);
    const t = land(6, { hollows: [[0, 2]], slabs: [[9, 10]] });
    expect(rockAt(t, -1)).toBe(true);
    expect(rockAt(t, 1)).toBe(false);
    expect(rockAt(t, 4)).toBe(true);
    expect(rockAt(t, 7)).toBe(false);
    expect(rockAt(t, 9.5)).toBe(true);
    expect(rockAt({ h: -0.3, water: true, bed: -4 }, -2)).toBe(false);
    expect(rockAt({ h: -0.3, water: true, bed: -4 }, -5)).toBe(true);
  });
});

describe('the gloom', () => {
  it('deepens a quarter a tile from daylight, up to four tiles', () => {
    const gen = hill();
    expect(gloomAt(gen, 0, 0, 0)).toBe(0);
    expect(gloomAt(gen, 1, 0, 0)).toBe(0.25);
    expect(gloomAt(gen, 2, 0, 0)).toBe(0.5);
    expect(gloomAt(gen, 3, 0, 0)).toBe(0.75);
    expect(gloomAt(gen, 4, 0, 0)).toBe(1);
    expect(gloomAt(gen, 7, 0, 0)).toBe(1);
  });

  it('is not lit through a wall', () => {
    // one tile of tunnel walled in on every side but a long way from its mouth
    const gen = world({ '5,0': land(6, { hollows: [[0, 2]] }), '4,0': land(6), '6,0': land(6), '5,1': land(6), '5,-1': land(6) });
    expect(gloomAt(gen, 5, 0, 0)).toBe(1);
  });
});

describe('the point the camera turns about', () => {
  const head = (x) => ({ x: x + 0.5, y: 1.3, z: 0.5 });

  it('is the head itself where there is room round it', () => {
    expect(cameraPivot(hill(), head(6))).toEqual(head(6));
  });

  it('comes off a wall the character is pressed against', () => {
    expect(cameraPivot(hill(), { x: 6.5, y: 1.3, z: 0.02 })).toEqual({ x: 6.5, y: 1.3, z: 0.25 });
    expect(cameraPivot(hill(), { x: 8.95, y: 1.3, z: 0.5 })).toEqual({ x: 8.75, y: 1.3, z: 0.5 });
  });

  it('comes down from a roof just over the head', () => {
    // a passage 1.5 high, only just tall enough to walk in: the roof is 0.2 over the head
    expect(cameraPivot(hill(1.5), head(6))).toEqual({ x: 6.5, y: 1.25, z: 0.5 });
  });

  it('comes off a corner of rock across the diagonal the shorter way', () => {
    // just outside the tunnel's mouth at x = 0.9, z = 0.95, the hill's corner tile (1, 1) is across
    // the diagonal: 0.15 back in x clears it, sooner than 0.2 back in z
    expect(cameraPivot(hill(), { x: 0.9, y: 1.3, z: 0.95 })).toEqual({ x: 0.75, y: 1.3, z: 0.95 });
  });
});

describe('where the camera sits', () => {
  const head = (x) => ({ x: x + 0.5, y: 1.3, z: 0.5 });
  const back = (pitch) => ({ x: -Math.cos(pitch), y: Math.sin(pitch), z: 0 });
  // clear of rock by a quarter tile on every side: touching a face of rock is clear, reaching into it is not
  const clearOf = (gen, s) => {
    for (let tx = Math.floor(s.x - 0.25); tx < s.x + 0.25; tx++) {
      for (let tz = Math.floor(s.z - 0.25); tz < s.z + 0.25; tz++) {
        for (const oy of [-0.25, 0, 0.25]) if (rockAt(gen.tile(tx, tz), s.y + oy)) return false;
      }
    }
    return true;
  };

  it('backs straight away along an open tunnel', () => {
    const spot = cameraSpot(hill(), head(6), { x: -1, y: 0, z: 0 }, 3.2);
    expect(spot.reach).toBe(3.2);
    expect(spot.x).toBeCloseTo(3.3);
    expect(spot.y).toBeCloseTo(1.3);
    expect(spot.z).toBeCloseTo(0.5);
  });

  it('stops short of a wall behind', () => {
    // from the middle of tile 7, the closed end begins at x = 9: 1.5 away
    const gen = hill(), spot = cameraSpot(gen, head(7), { x: 1, y: 0, z: 0 }, 3.2);
    expect(spot.x).toBeGreaterThan(8.5);
    expect(spot.x + 0.25).toBeLessThanOrEqual(9); // a quarter tile clear of it
    expect(spot.reach).toBeLessThan(3.2);
  });

  it('backs away along a passage only just tall enough to walk in', () => {
    // tilted a little, as it starts out underground: it meets the roof at once and keeps going under it
    const gen = hill(1.5), spot = cameraSpot(gen, cameraPivot(gen, head(8)), back(0.1), 3.2);
    expect(spot.x).toBeLessThan(8.5 - 3);
    expect(spot.y + 0.25).toBeLessThanOrEqual(1.5);
    expect(clearOf(gen, spot)).toBe(true);
  });

  it('slides along the roof when tilted to look down from above', () => {
    const gen = hill(), spot = cameraSpot(gen, head(6), back(Math.PI / 4), 3.2);
    expect(spot.y + 0.25).toBeLessThanOrEqual(2); // a quarter tile under the roof at height 2
    expect(spot.x).toBeLessThan(6.5 - 2);
    expect(clearOf(gen, spot)).toBe(true);
  });

  it('slides along the side wall of a narrow passage when turned across it', () => {
    // heading back and towards the side wall of a tunnel one tile wide: the wall is at z = 1
    const gen = hill(), spot = cameraSpot(gen, head(6), { x: -0.8, y: 0, z: 0.6 }, 3.2);
    expect(spot.z + 0.25).toBeLessThanOrEqual(1);
    expect(spot.x).toBeLessThan(6.5 - 2.5);
    expect(clearOf(gen, spot)).toBe(true);
  });

  it('backs away from a character pressed against either side wall', () => {
    for (const z of [0.02, 0.98]) {
      const gen = hill(), spot = cameraSpot(gen, cameraPivot(gen, { x: 6.5, y: 1.3, z }), { x: -1, y: 0, z: 0 }, 3.2);
      expect(spot.reach).toBe(3.2);
      expect(clearOf(gen, spot)).toBe(true);
    }
  });

  it('is never pushed into rock to keep a distance', () => {
    // hard up against the closed end: there is no room behind at all
    const gen = hill(), spot = cameraSpot(gen, cameraPivot(gen, { x: 8.95, y: 1.3, z: 0.5 }), { x: 1, y: 0, z: 0 }, 3.2);
    expect(spot.reach).toBe(0);
    expect(spot.x + 0.25).toBeLessThanOrEqual(9);
  });
});

describe('being down a pit', () => {
  const walled = (tiles, h) => Object.fromEntries(tiles.map((k) => [k, land(h)]));

  it('counts a shaft under open sky', () => {
    const gen = world({ '0,0': land(-4) });
    expect(roofed(gen.tile(0, 0), -4)).toBe(false);
    expect(sunk(gen, 0, 0, -4)).toBe(true);
  });

  it('counts a pit three tiles across', () => {
    const tiles = {};
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) tiles[x + ',' + z] = land(-4);
    expect(sunk(world(tiles), 0, 0, -4)).toBe(true);
  });

  it('does not count open ground, a shallow dip or a lane between two banks', () => {
    expect(sunk(world(), 0, 0, 0)).toBe(false);
    expect(sunk(world({ '0,0': land(-1) }), 0, 0, -1)).toBe(false);
    const banks = [];
    for (let x = -5; x <= 5; x++) banks.push(x + ',1', x + ',-1');
    expect(sunk(world(walled(banks, 3)), 0, 0, 0)).toBe(false);
  });
});

describe('being between canyon walls', () => {
  // a canyon running north to south: a floor at 0 out to `half` tiles either side, walls `h` high beyond
  const gorge = (half, h) => ({ tile: (x) => land(Math.abs(x) >= half ? h : 0) });

  it('counts the floor of a narrow canyon, in the middle or beside one wall', () => {
    expect(walledIn(gorge(4, 12), 0, 0, 0)).toBe(true);
    expect(walledIn(gorge(4, 12), 3, 0, 0)).toBe(true);
  });

  it('counts a broad canyon whose walls stand tall for how far off they are', () => {
    expect(walledIn(gorge(20, 12), 0, 0, 0)).toBe(true);
  });

  it('counts a canyon running across the diagonal', () => {
    expect(walledIn({ tile: (x, z) => land(Math.abs(x - z) >= 6 ? 20 : 0) }, 0, 0, 0)).toBe(true);
  });

  it('does not count open ground, a lane between low banks, a cliff on one side or a valley between low hills', () => {
    expect(walledIn(world(), 0, 0, 0)).toBe(false);
    const banks = [];
    for (let x = -5; x <= 5; x++) banks.push(x + ',1', x + ',-1');
    expect(walledIn(world(Object.fromEntries(banks.map((k) => [k, land(3)]))), 0, 0, 0)).toBe(false);
    expect(walledIn({ tile: (x) => land(x >= 4 ? 30 : 0) }, 0, 0, 0)).toBe(false);
    expect(walledIn(gorge(20, 6), 0, 0, 0)).toBe(false);
  });

  it('does not count the top of a wall', () => {
    expect(walledIn(gorge(4, 12), 6, 0, 12)).toBe(false);
  });

  it('counts most of the floor of a real canyon, and next to nothing outside canyon country', { timeout: 60000 }, () => {
    const gen = new Worldgen(1);
    // the broadest mesa that stands on the ground (one planned in the mountain or snow regions is not built)
    const mesa = gen.landformsNear(0, 0, 12500).filter((f) => f.layer.id === 'mesa' && gen.tile(f.x, f.z).land === 'canyon')
      .sort((p, q) => q.reach - p.reach)[0];
    const R = Math.ceil(mesa.reach * 0.6);
    let floors = 0, inside = 0;
    for (let x = mesa.x - R; x <= mesa.x + R; x += 4) for (let z = mesa.z - R; z <= mesa.z + R; z += 4) {
      const t = gen.tile(x, z);
      if (Math.hypot(x - mesa.x, z - mesa.z) > R || gen.forms.canyon(x, z) !== 0 || t.slabs || floorOf(t) > 3) continue;
      floors++;
      if (walledIn(gen, x, z, floorOf(t))) inside++;
    }
    let open = 0, fooled = 0;
    for (let x = -3000; x <= 3000; x += 61) for (let z = -3000; z <= 3000; z += 61) {
      const t = gen.tile(x, z);
      if (t.water || t.land === 'canyon') continue;
      open++;
      if (walledIn(gen, x, z, floorOf(t))) fooled++;
    }
    expect(floors).toBeGreaterThan(200);
    expect(inside / floors).toBeGreaterThan(0.8);
    expect(fooled / open).toBeLessThan(0.01);
  });
});
