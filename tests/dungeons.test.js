import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { ITEMS } from '../src/game/items.js';
import { RECIPES } from '../src/game/crafting.js';
import { BIOMES, SHORE, SEABED } from '../src/world/biomes.js';
import { OBJECTS } from '../src/world/objects.js';
import { Worldgen } from '../src/world/worldgen.js';
import { DUNGEON_TIERS, pickDungeonFloors, pickDungeonTier, dungeonTierDef } from '../src/world/dungeons.js';
import { buildModels, buildItemModels } from '../src/render/models.js';

describe('cave- and dungeon-exclusive silver & gold ore + world resource balance', () => {
  it('never spawns rock_silver or rock_gold on any surface biome, shore, or seabed', () => {
    for (const [biomeId, def] of Object.entries(BIOMES)) {
      const ids = def.spawn.map(([id]) => id);
      expect(ids, `surface biome ${biomeId} should not have rock_silver`).not.toContain('rock_silver');
      expect(ids, `surface biome ${biomeId} should not have rock_gold`).not.toContain('rock_gold');
    }
    expect(SHORE.spawn.map(([id]) => id)).not.toContain('rock_silver');
    expect(SHORE.spawn.map(([id]) => id)).not.toContain('rock_gold');
    for (const band of Object.values(SEABED)) {
      const ids = band.map(([id]) => id);
      expect(ids).not.toContain('rock_silver');
      expect(ids).not.toContain('rock_gold');
    }
  });

  it('spawns rock_silver and rock_gold inside natural caves and chambers, dropping silver_ore and gold_ore', () => {
    expect(OBJECTS.rock_silver.drops[0][0]).toBe('silver_ore');
    expect(OBJECTS.rock_gold.drops[0][0]).toBe('gold_ore');
    expect(OBJECTS.rock_silver.minPower).toBe(2);
    expect(OBJECTS.rock_gold.minPower).toBe(3);

    const g = new Worldgen(1, 'continents');
    const seen = {};
    for (let x = 0; x < 40; x++) {
      for (let z = 0; z < 40; z++) {
        const pass = g.caveFind(x, z, false);
        if (pass) seen[pass.t] = (seen[pass.t] ?? 0) + 1;
        const room = g.caveFind(x, z, true);
        if (room) seen['ch:' + room.t] = (seen['ch:' + room.t] ?? 0) + 1;
      }
    }
    expect(seen.rock_silver).toBeGreaterThan(5);
    expect(seen.rock_gold).toBeGreaterThan(3);
    expect(seen['ch:rock_silver']).toBeGreaterThan(seen.rock_silver);
    expect(seen['ch:rock_gold']).toBeGreaterThan(seen.rock_gold);
  });

  it('reduces rocks, stones (pebbles), boulders, and sticks across surface biomes to balance resources', () => {
    const chanceOf = (list, id) => list.find(([k]) => k === id)?.[1] ?? 0;
    expect(chanceOf(BIOMES.meadow.spawn, 'stick')).toBeLessThanOrEqual(0.012);
    expect(chanceOf(BIOMES.meadow.spawn, 'pebble')).toBeLessThanOrEqual(0.01);
    expect(chanceOf(BIOMES.meadow.spawn, 'boulder')).toBeLessThanOrEqual(0.004);
    expect(chanceOf(BIOMES.mountain.spawn, 'boulder')).toBeLessThanOrEqual(0.025);
    expect(chanceOf(BIOMES.mountain.spawn, 'pebble')).toBeLessThanOrEqual(0.016);
    expect(chanceOf(SHORE.spawn, 'pebble')).toBeLessThanOrEqual(0.025);
    expect(chanceOf(SHORE.spawn, 'stick')).toBeLessThanOrEqual(0.012);
  });
});

describe('multi-floor dungeons (10–100 floors, multiple tiers, Guild management & exclusive weapons)', () => {
  const sampleDungeons = (seed = 7) => {
    const gen = new Worldgen(seed, 'continents');
    const found = [];
    for (let cz = -12; cz <= 12; cz++) {
      for (let cx = -12; cx <= 12; cx++) {
        const d = gen.dungeonFor(cx, cz);
        if (d) found.push(d);
      }
    }
    return { gen, found };
  };

  it('generates deterministic dungeons spanning tiers 1–6 and varied depths between 10 and 100 floors', () => {
    const { found } = sampleDungeons(7);
    expect(found.length).toBeGreaterThan(30);

    const tiers = new Set(found.map((d) => d.tier));
    const floors = new Set(found.map((d) => d.totalFloors));
    expect(tiers.size).toBeGreaterThanOrEqual(5);
    expect(floors.size).toBeGreaterThanOrEqual(8);

    for (const d of found) {
      expect(d.totalFloors).toBeGreaterThanOrEqual(10);
      expect(d.totalFloors).toBeLessThanOrEqual(100);
      expect(d.tier).toBeGreaterThanOrEqual(1);
      expect(d.tier).toBeLessThanOrEqual(6);
    }

    // Tier 6 top roll reaches exactly 100 floors; Tier 1 min roll starts at 10 floors
    expect(pickDungeonFloors(1, 0)).toBe(10);
    expect(pickDungeonFloors(6, 0.999)).toBe(100);
    expect(pickDungeonTier(100, 100, 0.1)).toBe(1);
    expect(pickDungeonTier(3000, 3000, 0.95)).toBe(6);

    // Deterministic across fresh Worldgen instances
    const again = new Worldgen(7, 'continents');
    const first = found[0];
    const [cx, cz] = first.key.split(',').map(Number);
    expect(again.dungeonFor(cx, cz)).toMatchObject({
      key: first.key,
      name: first.name,
      tier: first.tier,
      totalFloors: first.totalFloors,
      initialManaged: first.initialManaged,
    });
  });

  it('creates mostly Guild-managed dungeons alongside uncharted dungeons that pay a bonus when reported', () => {
    const { found } = sampleDungeons(7);
    const managedCount = found.filter((d) => d.initialManaged).length;
    const uncharted = found.filter((d) => !d.initialManaged);
    expect(managedCount).toBeGreaterThan(uncharted.length);
    expect(uncharted.length).toBeGreaterThan(5);

    const g = new Game({ seed: 7 });
    const wild = uncharted[0];
    expect(g.dungeons.isGuildManaged(wild)).toBe(false);
    expect(g.dungeons.canReport(wild)).toBe(false); // must discover first

    // Discovering the uncharted dungeon enables Guild reporting
    expect(g.dungeons.discover(wild)).toBe(true);
    expect(g.dungeons.canReport(wild)).toBe(true);
    expect(g.dungeons.unreportedDungeons().map((d) => d.key)).toContain(wild.key);

    const coinsBefore = g.inv.coins;
    const meritBefore = g.guild.merit;
    const res = g.dungeons.reportDungeon(wild.key);
    expect(res.ok).toBe(true);
    expect(g.inv.coins).toBe(coinsBefore + res.bonus.coins);
    expect(g.guild.merit).toBe(meritBefore + res.bonus.merit);
    expect(g.dungeons.isGuildManaged(wild)).toBe(true);
    expect(g.dungeons.canReport(wild)).toBe(false);

    // Cannot report a second time or report an already Guild-managed dungeon
    expect(g.dungeons.reportDungeon(wild.key).ok).toBe(false);
    const charted = found.find((d) => d.initialManaged);
    g.dungeons.discover(charted);
    expect(g.dungeons.reportDungeon(charted.key).ok).toBe(false);
  });

  it('lets players delve floor-by-floor, mine Silver/Gold ore inside floors, unlock 10-floor checkpoints, and earn Dungeon-Exclusive Weapons on clear', () => {
    const g = new Game({ seed: 7 });
    const { found } = sampleDungeons(7);
    const d = found.find((x) => x.totalFloors <= 20) ?? found[0];

    // Equip strong gear, armor, & pickaxe so we can clear every floor cleanly
    g.inv.slots[0] = { id: 'ex_blade', n: 1 };
    g.inv.add('iron_pickaxe', 1);
    g.armor.slots[0] = { id: 'diamond_helmet', n: 1 };
    g.armor.slots[1] = { id: 'diamond_chestplate', n: 1 };
    g.armor.slots[2] = { id: 'diamond_boots', n: 1 };
    g.selected = 0;
    g.progress.level = 500;
    g.player.health = g.maxHealth;

    const run = g.dungeons.enter(d.key, 1);
    expect(run).toBeTruthy();
    expect(run.floor).toBe(1);

    let minedAnyOre = false;
    let clearResult = null;

    for (let step = 0; step < d.totalFloors; step++) {
      if (g.dungeons.activeRun.oreVein && !g.dungeons.activeRun.oreMined) {
        const m = g.dungeons.mineFloorOre();
        if (m.ok && (m.ore === 'silver_ore' || m.ore === 'gold_ore')) minedAnyOre = true;
      }
      // Defeat the current floor's foe
      for (let swing = 0; swing < 20 && !g.dungeons.activeRun.clearedFloor; swing++) {
        g.player.health = g.maxHealth;
        const hit = g.dungeons.attack({ spell: false });
        if (hit.dungeonCleared) clearResult = hit.reward;
      }
      expect(g.dungeons.activeRun.clearedFloor).toBe(true);
      if (g.dungeons.activeRun.floor < d.totalFloors) {
        expect(g.dungeons.advanceFloor().ok).toBe(true);
      }
    }

    expect(minedAnyOre).toBe(true);
    expect(g.inv.count('silver_ore') + g.inv.count('gold_ore')).toBeGreaterThan(0);
    expect(clearResult).toBeTruthy();
    expect(ITEMS[clearResult.weaponId].dungeonExclusive).toBe(true);
    expect(dungeonTierDef(d.tier).weapons).toContain(clearResult.weaponId);
    expect(g.inv.has(clearResult.weaponId, 1)).toBe(true);
    expect(g.dungeons.clears[d.key]).toBe(1);
    expect(g.dungeons.bestFloor[d.key]).toBe(d.totalFloors);

    // 10-floor checkpoints unlocked after clearing
    const cps = g.dungeons.checkpointsFor(d);
    expect(cps).toContain(1);
    if (d.totalFloors >= 11) expect(cps).toContain(11);

    // Save/load round-trip preserves discovery, reporting, checkpoints, and clears
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.dungeons.discovered.has(d.key)).toBe(true);
    expect(copy.dungeons.clears[d.key]).toBe(1);
    expect(copy.dungeons.bestFloor[d.key]).toBe(d.totalFloors);
  });

  it('defines non-craftable Dungeon-Exclusive Weapons across all 6 tiers with valid 3D voxel models', () => {
    const crafted = new Set(RECIPES.map((r) => r.out));
    const worldModels = buildModels();
    const itemModels = buildItemModels(worldModels);

    expect(worldModels.get('rock_silver')?.nv).toBeGreaterThan(0);
    expect(worldModels.get('rock_gold')?.nv).toBeGreaterThan(0);
    expect(worldModels.get('dungeon_gate')?.nv).toBeGreaterThan(0);

    for (const tier of DUNGEON_TIERS) {
      expect(tier.weapons.length).toBeGreaterThanOrEqual(2);
      for (const id of tier.weapons) {
        expect(ITEMS[id], `item ${id}`).toBeTruthy();
        expect(ITEMS[id].dungeonExclusive, `dungeonExclusive ${id}`).toBe(true);
        expect(crafted.has(id), `${id} should not be craftable`).toBe(false);
        expect(itemModels.get(id)?.nv, `voxel model ${id}`).toBeGreaterThan(0);
      }
    }
  }, 30000);
});
