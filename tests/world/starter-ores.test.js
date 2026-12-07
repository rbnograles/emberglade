/**
 * Verification tests for surface coal and copper ore availability during the opening goals.
 *
 * How: Checks Green Meadow surface biome spawn tables, scans fresh worlds across Story,
 * Exploration, and Wild modes for reachable `rock_coal` and `rock_copper` nodes near spawn,
 * mines them with a `stone_pickaxe` to complete the opening coal/copper goal, and verifies
 * save/load round-trip persistence and backward compatibility for older saves.
 * Why: Guarantees new players can easily gather coal and copper on the surface without needing
 * to dig underground or travel into high-level Sand/Mountain regions, while preserving the
 * cave/dungeon-only invariant for silver and gold.
 * Benefits:
 * - Prevents regressions in opening tutorial pacing across all seeds and game modes.
 * - Verifies clean save persistence without disrupting older player bases.
 */
import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { GOALS } from '../../src/game/progression/goals.js';
import { BIOMES } from '../../src/world/terrain/biomes.js';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { STARTER_ORE_MIN, STARTER_ORE_NEAR, STARTER_ORE_FAR, planCamp, planStarterOres } from '../../src/world/features/camp.js';

/**
 * Counts reachable surface `rock_coal` and `rock_copper` nodes within `radius` tiles of `center`.
 *
 * How: Walks every integer tile inside the circular disk around `center` and collects non-water,
 * non-cave, non-settled tiles whose world object is `rock_coal` or `rock_copper`.
 * Why: Shared helper across mode, seed, mining, and persistence assertions.
 * Benefits:
 * - Verifies actual gameplay accessibility through `game.world.get(x, z)`.
 *
 * @param {Game} game - Active game instance.
 * @param {{ x: number, z: number }} center - Spawn tile center.
 * @param {number} [radius=STARTER_ORE_FAR] - Search radius in tiles.
 * @returns {{ rock_coal: Array<{ x: number, z: number }>, rock_copper: Array<{ x: number, z: number }> }}
 */
function surfaceOresNear(game, center, radius = STARTER_ORE_FAR) {
  const found = { rock_coal: [], rock_copper: [] };
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (Math.hypot(dx, dz) > radius) continue;
      const x = center.x + dx, z = center.z + dz;
      const t = game.gen.tile(x, z);
      if (t.water || t.lava || t.ice || t.settled || t.slabs) continue;
      const obj = game.world.get(x, z);
      if (obj?.t === 'rock_coal' || obj?.t === 'rock_copper') found[obj.t].push({ x, z });
    }
  }
  return found;
}

describe('surface coal and copper for opening goals', () => {
  it('adds light surface rock_coal and rock_copper spawns to Green Meadow without leaking precious ores', () => {
    const chanceOf = (id) => BIOMES.meadow.spawn.find(([k]) => k === id)?.[1] ?? 0;
    expect(chanceOf('rock_coal')).toBeGreaterThan(0);
    expect(chanceOf('rock_copper')).toBeGreaterThan(0);
    // Keep meadow cleaner and sparser than mid-game mining biomes (sand / mountain)
    expect(chanceOf('rock_coal')).toBeLessThan(BIOMES.sand.spawn.find(([k]) => k === 'rock_coal')[1]);
    expect(chanceOf('rock_copper')).toBeLessThan(BIOMES.sand.spawn.find(([k]) => k === 'rock_copper')[1]);
    expect(chanceOf('rock_silver')).toBe(0);
    expect(chanceOf('rock_gold')).toBe(0);
  });

  it('guarantees at least 3 surface coal and 3 surface copper rocks near spawn in Story, Exploration, and Wild modes', { timeout: 60000 }, () => {
    for (const [seed, mode] of [[1, 'story'], [2, 'exploration'], [5, null]]) {
      const g = new Game(null, mode ? { seed, mode } : { seed });
      const ores = surfaceOresNear(g, g.player.spawn, STARTER_ORE_FAR);
      expect(ores.rock_coal.length, `coal seed=${seed} mode=${mode}`).toBeGreaterThanOrEqual(STARTER_ORE_MIN);
      expect(ores.rock_copper.length, `copper seed=${seed} mode=${mode}`).toBeGreaterThanOrEqual(STARTER_ORE_MIN);

      // Guaranteed top-up outcrops stay outside the immediate spawn clearing and outside Hesper's camp
      for (const o of g.starterOres) {
        const d = Math.hypot(o.x - g.player.spawn.x, o.z - g.player.spawn.z);
        expect(d).toBeGreaterThanOrEqual(STARTER_ORE_NEAR);
        expect(d).toBeLessThanOrEqual(STARTER_ORE_FAR);
        expect(g.gen.campAt(o.x, o.z)).toBe(null);
        expect(g.gen.tile(o.x, o.z).water).toBe(false);
      }
    }
  });

  it('deterministically tops up surface coal and copper across many seeds via Worldgen', { timeout: 30000 }, () => {
    for (const seed of [1, 2, 3, 4, 7, 11, 19]) {
      const gen = new Worldgen(seed, 'continents');
      const camp = planCamp(gen);
      gen.setCamp(camp);
      const spawn = { x: camp.x, z: camp.z + 10 };
      const extra = planStarterOres(gen, spawn);
      expect(planStarterOres(gen, spawn)).toEqual(extra); // deterministic
      gen.setStarterOres(extra);
      let coal = 0, copper = 0;
      for (let dz = -STARTER_ORE_FAR; dz <= STARTER_ORE_FAR; dz++) {
        for (let dx = -STARTER_ORE_FAR; dx <= STARTER_ORE_FAR; dx++) {
          if (Math.hypot(dx, dz) > STARTER_ORE_FAR) continue;
          const x = spawn.x + dx, z = spawn.z + dz;
          const t = gen.tile(x, z);
          if (t.water || t.lava || t.ice || t.settled || t.slabs) continue;
          const o = gen.object(x, z);
          if (o?.t === 'rock_coal') coal++;
          if (o?.t === 'rock_copper') copper++;
        }
      }
      expect(coal, `seed=${seed} coal`).toBeGreaterThanOrEqual(STARTER_ORE_MIN);
      expect(copper, `seed=${seed} copper`).toBeGreaterThanOrEqual(STARTER_ORE_MIN);
    }
  });

  it('lets a new player mine nearby surface coal and copper with a stone pickaxe to complete Goal #6', () => {
    const g = new Game(null, { seed: 1, mode: 'story' });
    const goalIdx = GOALS.findIndex((x) => x.need['collect:coal'] && x.need['collect:copper_ore']);
    expect(goalIdx).toBeGreaterThanOrEqual(0);
    g.goals.index = goalIdx;
    g.goals.progress = {};

    const ores = surfaceOresNear(g, g.player.spawn, STARTER_ORE_FAR);
    const coalSpot = ores.rock_coal[0];
    const copperSpot = ores.rock_copper[0];
    expect(coalSpot).toBeTruthy();
    expect(copperSpot).toBeTruthy();

    // Equip a stone pickaxe and strike each surface outcrop until it breaks
    g.inv.slots.fill(null);
    g.inv.slots[0] = { id: 'stone_pickaxe', n: 1 };
    g.selected = 0;

    const mine = ({ x, z }) => {
      Object.assign(g.player, { x: x + 0.5, z: z + 1.5, y: g.ground(x + 0.5, z + 1.5), vy: 0 });
      for (let i = 0; i < 6 && g.world.get(x, z); i++) g.primary(x, z, null);
    };
    mine(coalSpot);
    mine(copperSpot);

    expect(g.inv.count('coal')).toBeGreaterThanOrEqual(2);
    expect(g.inv.count('copper_ore')).toBeGreaterThanOrEqual(2);
    expect(g.goals.index).toBe(goalIdx + 1);
  });

  it('persists starterOres across save/load and leaves older saves without starterOres untouched', () => {
    const g = new Game(null, { seed: 4, mode: 'story' });
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    const reloaded = new Game(saved);
    expect(reloaded.starterOres).toEqual(g.starterOres);
    for (const o of g.starterOres) {
      expect(reloaded.world.get(o.x, o.z)?.t).toBe(o.t);
    }

    // Legacy save without starterOres does not inject extra rocks into an existing player base
    const { starterOres: _omit, ...legacy } = saved;
    const fromLegacy = new Game(legacy);
    expect(fromLegacy.starterOres).toEqual([]);
    expect(planStarterOres(null, { x: 0, z: 0 })).toEqual([]);
  });
});
