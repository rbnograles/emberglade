import { describe, it, expect } from 'vitest';
import { fishRange } from '../src/world/fish.js';
import { WATER_Y } from '../src/world/worldgen.js';
import { Game } from '../src/game/game.js';

describe('where fish swim', () => {
  const sea = (bed, extra = {}) => ({ water: true, salt: true, h: WATER_Y, bed, ...extra });
  const river = (surface, bed, extra = {}) => ({ water: true, salt: false, h: surface, bed, ...extra });

  it('are in the open sea, but not the shallows', () => {
    const [lo, hi] = fishRange(sea(-3));
    expect(lo).toBeCloseTo(-2.6);
    expect(hi).toBeCloseTo(WATER_Y - 0.5);
    expect(fishRange(sea(-1))).toBe(null); // wading depth
  });

  it('are in rivers and lakes too, where the water is deep, at the river\'s own surface', () => {
    const [lo, hi] = fishRange(river(4, 2.5));
    expect(lo).toBeCloseTo(2.9);
    expect(hi).toBeCloseTo(3.5);
    expect(fishRange(river(4, 3.4))).toBe(null); // a ford
    expect(fishRange(river(4, 3))).not.toBe(null); // a pool
  });

  it('are not in the boiling sea, in lava, or on dry land', () => {
    expect(fishRange(sea(-4, { boiling: true }))).toBe(null);
    expect(fishRange(river(0, -3, { lava: true }))).toBe(null);
    expect(fishRange({ water: false, h: 2, bed: null })).toBe(null);
  });

  it('are found in a real river pool of the canyon lands', () => {
    const g = new Game({ seed: 1 });
    let pool = null;
    for (let r = 100; r < 1600 && !pool; r += 8) {
      for (let a = 0; a < 40 && !pool; a++) {
        const x = Math.round(Math.cos((a / 40) * 6.283) * r), z = Math.round(Math.sin((a / 40) * 6.283) * r), t = g.gen.tile(x, z);
        if (t.water && !t.salt && fishRange(t)) pool = t;
      }
    }
    expect(pool, 'a river pool deep enough for fish').toBeTruthy();
    const [lo, hi] = fishRange(pool);
    expect(lo).toBeGreaterThan(pool.bed);
    expect(hi).toBeLessThanOrEqual(pool.h);
  });
});
