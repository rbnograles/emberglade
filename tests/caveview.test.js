import { describe, it, expect } from 'vitest';
import { ROOF_REACH, roofed, rockAt, gloomAt, cameraReach } from '../src/world/caveview.js';

const land = (h, more = {}) => ({ h, bed: null, water: false, ...more });
// flat ground at height 0 except where `tiles` says otherwise
const world = (tiles = {}) => ({ tile: (x, z) => tiles[x + ',' + z] ?? land(0) });
// a hill 6 high over x = 1..8 on the row z = 0, with a tunnel 2 high at ground level through it
const hill = () => {
  const tiles = {};
  for (let x = 1; x <= 8; x++) {
    tiles[x + ',0'] = land(6, { hollows: [[0, 2]] });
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

describe('how far back the camera may sit', () => {
  const head = (x) => ({ x: x + 0.5, y: 1.3, z: 0.5 });

  it('has its full reach along an open tunnel', () => {
    expect(cameraReach(hill(), head(6), { x: -1, y: 0, z: 0 }, 3.2)).toBe(3.2);
  });

  it('stops short of a wall behind', () => {
    // from the middle of tile 7, the closed end begins at x = 9: 1.5 away
    expect(cameraReach(hill(), head(7), { x: 1, y: 0, z: 0 }, 3.2)).toBe(1.25);
  });

  it('stops short of the roof when it would look down from above', () => {
    const up = { x: -Math.SQRT1_2, y: Math.SQRT1_2, z: 0 };
    const reach = cameraReach(hill(), head(6), up, 3.2);
    expect(reach).toBeLessThan(1);
    expect(1.3 + up.y * reach).toBeLessThan(2); // still under the roof at height 2
  });

  it('is never nearer than its least distance', () => {
    expect(cameraReach(hill(), { x: 8.95, y: 1.3, z: 0.5 }, { x: 1, y: 0, z: 0 }, 3.2)).toBe(0.4);
  });
});
