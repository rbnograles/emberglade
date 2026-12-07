import { describe, expect, it } from 'vitest';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { Game } from '../../src/game/simulation/game.js';
import { TEACHERS } from '../../src/game/story/teachers.js';
import { hermitageAtSpot, hermitageCovers, planHermitage } from '../../src/world/settlements/hermitage.js';

const teacher = TEACHERS[0];

describe('Master Kaien hermitage placement', () => {
  it('places a deterministic compact structure on a dry disconnected autumn or pine island over eight seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const gen = new Worldgen(seed, 'continents');
      const site = planHermitage(gen, teacher);
      const again = planHermitage(new Worldgen(seed, 'continents'), teacher);

      expect(site, `seed ${seed}`).toBeTruthy();
      expect([site.x, site.z], `seed ${seed}`).toEqual([again.x, again.z]);
      expect(site.teacherId).toBe('teacher_unbound');
      expect(site.pathId).toBe('invocations');
      expect(site.island).toBe(true);
      expect(['autumn', 'pine']).toContain(gen.regionAt(site.x, site.z).tier);
      expect(gen.natural(site.x, site.z).water).toBe(false);
      expect(gen.settlementsNear(site.x, site.z, 80)).toHaveLength(0);
      expect(site.cells.size).toBeGreaterThan(100);
      expect(hermitageCovers(site, site.x, site.z)).toBe(true);
      expect(hermitageCovers(site, site.x + site.radius + 2, site.z)).toBe(false);
    }
  }, 30000);

  it('restores the saved coordinate without replanning', () => {
    const gen = new Worldgen(19, 'continents');
    const planned = planHermitage(gen, teacher);
    const restored = hermitageAtSpot(gen, { x: planned.x, z: planned.z }, teacher);
    expect([restored.x, restored.z, restored.teacherId, restored.pathId]).toEqual([
      planned.x,
      planned.z,
      'teacher_unbound',
      'invocations',
    ]);
    expect(restored.cells.size).toBe(planned.cells.size);
  });

  it('registers the hermitage in Worldgen and preserves it in a real Game save', () => {
    const game = new Game({ seed: 23, worldType: 'continents' });
    const site = game.gen.hermitages?.[0];
    expect(site).toBeTruthy();
    expect(game.gen.hermitageAt(site.x, site.z)).toBe(site);
    expect(game.gen.settledCell(site.x, site.z)).toEqual(site.cells.get('0,0'));
    const centers = game.gen.hermitages.map((entry) => `${entry.x},${entry.z}`);
    expect(new Set(centers).size).toBe(centers.length);
    for (let i = 0; i < game.gen.hermitages.length; i++) for (let j = i + 1; j < game.gen.hermitages.length; j++) {
      expect(Math.hypot(game.gen.hermitages[i].x - game.gen.hermitages[j].x, game.gen.hermitages[i].z - game.gen.hermitages[j].z)).toBeGreaterThanOrEqual(42);
    }

    const restored = new Game(JSON.parse(JSON.stringify(game.serialize())));
    expect([restored.gen.hermitages[0].x, restored.gen.hermitages[0].z]).toEqual([site.x, site.z]);
  }, 30000);
});
