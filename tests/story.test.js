import { describe, it, expect } from 'vitest';
import { Worldgen } from '../src/world/worldgen.js';
import { planCamp, friendlyGround, CAMP_RADIUS, CAMP_CLEAR_OF_SETTLEMENTS, CAMP_CLEAR_OF_LANDMARKS } from '../src/world/camp.js';
import { LCELL } from '../src/world/landmarks.js';
import { Game } from '../src/game/game.js';
import { BLOCK } from '../src/world/columns.js';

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

describe('where a Story or Exploration world begins', () => {
  it('wakes a Story player 8 to 12 tiles from the fire', () => {
    const g = new Game(null, { seed: 1, mode: 'story' }), c = g.gen.camp, s = g.player.spawn;
    const d = Math.hypot(s.x - c.x, s.z - c.z);
    expect(d).toBeGreaterThanOrEqual(8);
    expect(d).toBeLessThanOrEqual(12);
    expect(g.gen.tile(s.x, s.z).water).toBe(false);
    expect(g.player.x).toBe(s.x + 0.5);
    expect(g.story.mode).toBe('story');
    expect(g.story.seen).toBe(true);
    expect(g.territories.near(c.x, c.z, 150)).toEqual([]); // the camp keeps clear of the great creatures
  });

  it('wakes an Exploration player 300 to 700 tiles from it', { timeout: 30000 }, () => {
    for (const seed of [1, 2]) {
      const g = new Game(null, { seed, mode: 'exploration' }), c = g.gen.camp, s = g.player.spawn;
      const d = Math.hypot(s.x - c.x, s.z - c.z);
      expect(d).toBeGreaterThanOrEqual(300);
      expect(d).toBeLessThanOrEqual(700);
      expect(g.gen.tile(s.x, s.z).water).toBe(false);
      expect(g.story.seen).toBe(false);
    }
  });

  it('gives a world saved before modes the same camp, as an Exploration world not yet begun', () => {
    const a = new Game(null, { seed: 1, mode: 'story' }), b = new Game({ seed: 1 });
    expect([b.gen.camp.x, b.gen.camp.z]).toEqual([a.gen.camp.x, a.gen.camp.z]);
    expect(b.story.mode).toBe('exploration');
    expect(b.story.met).toBe(false);
    expect(b.story.done).toBe(false);
  });

  it('keeps the mode and the story in the save', () => {
    const g = new Game(null, { seed: 1, mode: 'story' });
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(saved.mode).toBe('story');
    const copy = new Game(saved);
    expect(copy.story.mode).toBe('story');
    expect(copy.story.toJSON()).toEqual(g.story.toJSON());
  });

  it("will not let the camp's ground be dug or its pieces broken", () => {
    const g = new Game(null, { seed: 1, mode: 'story' }), c = g.gen.camp;
    const h = g.gen.tile(c.x + 1, c.z + 1).h;
    expect(g.mineProblem({ x: c.x + 1, z: c.z + 1, y: h - BLOCK, face: 'top' })).toMatch(/Hesper/);
    g.primary(c.x, c.z);
    g.primary(c.x, c.z);
    g.primary(c.x, c.z);
    expect(g.world.get(c.x, c.z)?.t).toBe('campfire');
  });
});
