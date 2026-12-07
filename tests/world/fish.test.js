import { describe, it, expect } from 'vitest';
import { fishRange } from '../../src/world/features/fish.js';
import { WATER_Y, WORLD_HALF_X, WORLD_HALF_Z } from '../../src/world/generation/worldgen.js';
import { Game } from '../../src/game/simulation/game.js';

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
    // the mesas that stand on the ground (the canyon lands), from a coarse look over the whole world
    const mesas = new Set();
    for (let x = -WORLD_HALF_X; x < WORLD_HALF_X; x += 200) for (let z = -WORLD_HALF_Z; z < WORLD_HALF_Z; z += 200) {
      for (const f of g.gen.landformsNear(x, z, 150)) if (f.layer.id === 'mesa' && g.gen.tile(f.x, f.z).land === 'canyon') mesas.add(f);
    }
    let pool = null;
    for (const m of [...mesas].sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z))) {
      for (let r = 0; r < m.reach && !pool; r += 4) {
        for (let a = 0; a < 40 && !pool; a++) {
          const x = Math.round(m.x + Math.cos((a / 40) * 6.283) * r), z = Math.round(m.z + Math.sin((a / 40) * 6.283) * r), t = g.gen.tile(x, z);
          if (t.water && !t.salt && fishRange(t)) pool = t;
        }
      }
      if (pool) break;
    }
    expect(pool, 'a river pool deep enough for fish').toBeTruthy();
    const [lo, hi] = fishRange(pool);
    expect(lo).toBeGreaterThan(pool.bed);
    expect(hi).toBeLessThanOrEqual(pool.h);
  });
});
