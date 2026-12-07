import { describe, it, expect } from 'vitest';
import { needsNewWorld, migrateToNewWorld, REGION_GEN } from '../../src/game/persistence/world-migration.js';
import { planSlotSync } from '../../src/game/persistence/cloud-sync.js';
import { Game } from '../../src/game/simulation/game.js';
import { WORLD_SEED } from '../../src/world/geography/worldtypes.js';

const oldSave = () => {
  const g = new Game(null, { seed: 4242, mode: 'story', difficulty: 'standard' });
  g.inv.add('stick', 7);
  const s = JSON.parse(JSON.stringify(g.serialize()));
  s.gen = 6;
  s.worldType = 'isles';
  s.world = { '1,1': 'x' };
  s.ground = { '1,1': { h: 2 } };
  s.markers = [{ x: 1, z: 1, color: '#fff' }];
  s.player.x = 99;
  s.player.z = 99;
  s.player.bed = { x: 1, z: 1 };
  return s;
};

describe('moving an old save to the new world', () => {
  it('knows an old save from a new one', () => {
    expect(REGION_GEN).toBe(8);
    expect(needsNewWorld(oldSave())).toBe(true);
    expect(needsNewWorld({ ...oldSave(), gen: 8 })).toBe(false);
    expect(needsNewWorld({ ...oldSave(), gen: 7 })).toBe(true); // the square region world of before
    expect(needsNewWorld(null)).toBe(false);
  }, 60000);

  it('keeps the hero and leaves the old land behind', () => {
    const before = oldSave(), after = migrateToNewWorld(before);
    expect(after.gen).toBe(8);
    expect(after.migrated).toBe(true);
    expect(after.seed).toBe(WORLD_SEED); // the one world
    expect(after.inv).toEqual(before.inv);
    expect(after.progress).toEqual(before.progress);
    expect(after.armor).toEqual(before.armor);
    expect(after.coins).toEqual(before.coins);
    expect(after.character).toEqual(before.character);
    for (const k of ['world', 'ground', 'markers', 'camp', 'beginningCity', 'exileCity', 'explored', 'territories', 'raids', 'quests', 'worldType']) {
      expect(after[k], k).toBeUndefined();
    }
    expect(after.twelve?.sites).toBeUndefined();
    expect(after.player.x).toBeUndefined();
    expect(after.player.spawn).toBeUndefined();
    expect(after.player.bed).toBeUndefined();
    expect(before.world).toBeDefined(); // the original is not changed
  }, 60000);

  it('wakes the migrated hero in the Lv 1–10 region with their pack, and saves as a new world', () => {
    const g = new Game(migrateToNewWorld(oldSave()));
    const r = g.gen.regionAt(Math.floor(g.player.x), Math.floor(g.player.z));
    expect([r.tier, r.min]).toEqual(['meadow', 1]);
    const sticks = g.inv.slots.filter((s) => s?.id === 'stick').reduce((n, s) => n + s.n, 0);
    expect(sticks).toBeGreaterThanOrEqual(7);
    expect(g.relocated).toBe(false);
    const saved = g.serialize();
    expect(saved.gen).toBe(14);
    expect(saved.migrated).toBeUndefined();
    expect(needsNewWorld(saved)).toBe(false);
  }, 120000);

  it('lets a newer world version win in cloud sync', () => {
    const local = { seed: 1, gen: 8, day: 1 }, cloud = { data: { seed: 2, gen: 7, day: 9 } };
    expect(planSlotSync({ localSave: local, cloudRow: cloud }).action).toBe('push');
    expect(planSlotSync({ localSave: { ...local, gen: 7 }, cloudRow: { data: { ...cloud.data, gen: 8 } } }).action).toBe('pull');
  });
});
