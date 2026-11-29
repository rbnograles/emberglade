import { describe, it, expect } from 'vitest';
import { Worldgen } from '../src/world/worldgen.js';
import { planCamp, friendlyGround, CAMP_RADIUS, CAMP_CLEAR_OF_SETTLEMENTS, CAMP_CLEAR_OF_LANDMARKS } from '../src/world/camp.js';
import { LCELL } from '../src/world/landmarks.js';

const withCamp = (seed) => {
  const gen = new Worldgen(seed, 'continents');
  gen.setCamp(planCamp(gen));
  return gen;
};

describe("Hesper's camp", () => {
  it('is planned the same for the same seed, and elsewhere for another', () => {
    const a = planCamp(new Worldgen(1, 'continents')), b = planCamp(new Worldgen(1, 'continents'));
    const c = planCamp(new Worldgen(2, 'continents'));
    expect([a.x, a.z]).toEqual([b.x, b.z]);
    expect([a.x, a.z]).not.toEqual([c.x, c.z]);
  });

  it('stands on friendly lowland, clear of settlements and landmarks', { timeout: 30000 }, () => {
    for (const seed of [1, 2, 3]) {
      const gen = new Worldgen(seed, 'continents'), camp = planCamp(gen);
      expect(friendlyGround(gen, camp.x, camp.z)).toBe(true);
      expect(gen.settlementsNear(camp.x, camp.z, CAMP_CLEAR_OF_SETTLEMENTS)).toEqual([]);
      for (let cz = Math.floor((camp.z - 60) / LCELL); cz <= Math.floor((camp.z + 60) / LCELL); cz++) {
        for (let cx = Math.floor((camp.x - 60) / LCELL); cx <= Math.floor((camp.x + 60) / LCELL); cx++) {
          const lm = gen.landmarkFor(cx, cz);
          if (lm) expect(Math.max(Math.abs(lm.x - camp.x), Math.abs(lm.z - camp.z))).toBeGreaterThan(CAMP_CLEAR_OF_LANDMARKS + lm.radius);
        }
      }
    }
  });

  it('lays out a tent, a fire and two seats on level, settled ground', () => {
    const gen = withCamp(1), c = gen.camp;
    expect(gen.object(c.x, c.z)).toMatchObject({ t: 'campfire', placed: true, fixed: true });
    expect(gen.object(c.x, c.z - 3)).toMatchObject({ t: 'camp_tent', fixed: true });
    expect(gen.object(c.x - 2, c.z)).toMatchObject({ t: 'chair', fixed: true });
    expect(gen.object(c.x + 2, c.z)).toMatchObject({ t: 'chair', fixed: true });
    expect(gen.object(c.x + 1, c.z + 2)).toBe(null); // nothing wild grows inside it
    for (let dz = -CAMP_RADIUS; dz <= CAMP_RADIUS; dz++) {
      for (let dx = -CAMP_RADIUS; dx <= CAMP_RADIUS; dx++) {
        const t = gen.tile(c.x + dx, c.z + dz);
        expect(t.settled).toBe(true);
        expect(t.water).toBe(false);
        expect(t.h).toBe(c.h);
        expect(gen.campAt(c.x + dx, c.z + dz)).toBe(c);
      }
    }
    expect(gen.campAt(c.x + CAMP_RADIUS + 1, c.z)).toBe(null);
    expect(c.hesper).toEqual({ x: c.x + 1.5, z: c.z + 1.5 });
  });

  it('is only in the world once it has been set, and tiles seen before then are forgotten', () => {
    const gen = new Worldgen(1, 'continents'), camp = planCamp(gen);
    expect(gen.campAt(camp.x, camp.z)).toBe(null);
    expect(gen.tile(camp.x, camp.z).settled).toBeUndefined();
    gen.setCamp(camp);
    expect(gen.tile(camp.x, camp.z).settled).toBe(true);
  });
});
