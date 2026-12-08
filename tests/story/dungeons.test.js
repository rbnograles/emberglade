import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES } from '../../src/game/equipment/crafting.js';
import { BIOMES, SHORE, SEABED } from '../../src/world/terrain/biomes.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import {
  DUNGEON_TIERS,
  KNOWN_DUNGEONS,
  CALAMITY_DUNGEONS,
  CALAMITY_MIN_LEVEL,
  isDungeonRealm,
  pickDungeonFloors,
  pickDungeonTier,
  dungeonTierDef,
} from '../../src/world/features/dungeons.js';
import { buildModels, buildItemModels } from '../../src/render/engine/models.js';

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

describe('real 3D walkable dungeon structures, 4 Known + 12 Calamity dungeons, cave floors & map visibility', () => {
  it('places 4 Known Dungeons and 12 Calamity Dungeons (Lv 100+ minimum) visible on the map with walkable 3D structures', () => {
    const g = new Game({ seed: 7 });
    const known = g.dungeons.knownDungeons();
    const calamities = g.dungeons.calamityDungeons();

    expect(known).toHaveLength(4);
    expect(calamities).toHaveLength(12);
    expect(KNOWN_DUNGEONS).toHaveLength(4);
    expect(CALAMITY_DUNGEONS).toHaveLength(12);

    // Every Calamity Dungeon requires Level 100 minimum and starts at Lv 100+ on Floor 1
    for (const cd of calamities) {
      expect(cd.minLevel).toBe(CALAMITY_MIN_LEVEL);
      expect(g.dungeons.floorLevel(cd, 1)).toBeGreaterThanOrEqual(100);
      expect(g.dungeons.floorLevel(cd, 10)).toBeGreaterThan(g.dungeons.floorLevel(cd, 1));
      expect(g.dungeons.floorLevel(cd, cd.totalFloors)).toBeGreaterThan(g.dungeons.floorLevel(cd, 10));
    }

    // All 4 Known + 12 Calamity dungeons are visible on the map right away
    const marks = g.dungeons.marks();
    const knownMarks = marks.filter((m) => m.kind === 'known');
    const calamityMarks = marks.filter((m) => m.kind === 'calamity');
    expect(knownMarks).toHaveLength(4);
    expect(calamityMarks).toHaveLength(12);

    // World-scale spread check: each dungeon lies in a region of its own tier, together they span
    // thousands of tiles of the finite world each way, and none stands within 700 tiles of another
    const fixed = [...known, ...calamities];
    for (const d of fixed) expect(g.gen.regionAt(d.x, d.z).tier, d.key).toBe(d.biome);
    const xs = fixed.map((d) => d.x);
    const zs = fixed.map((d) => d.z);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(5000);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(5000);
    for (let i = 0; i < fixed.length; i++) {
      for (let j = i + 1; j < fixed.length; j++) {
        const dist = Math.hypot(fixed[i].x - fixed[j].x, fixed[i].z - fixed[j].z);
        expect(dist, `${fixed[i].key} & ${fixed[j].key} too close`).toBeGreaterThanOrEqual(700);
      }
    }

    // Each overworld dungeon is a real walkable 3D building with open south archway, roof, stairwell & waystone
    const d0 = known[0];
    expect(g.gen.dungeonAt(d0.x, d0.z)?.key).toBe(d0.key);
    expect(g.gen.object(d0.x, d0.z - 1)?.t).toBe('dungeon_gate');
    expect(g.gen.object(d0.x + 2, d0.z - 1)?.t).toBe('dungeon_waystone');
    expect(g.gen.upperAt(d0.x, d0.z + 4, 1)?.obj?.t).toBe('great_arch');
    expect(g.gen.upperAt(d0.x, d0.z, 1)?.roof).toBeTruthy();
    expect(g.gen.plannedFloorAt(d0.x, d0.z)).toBeTruthy();
  });

  it('keeps the drowned court underwater and opens its stairwell at diving depth', () => {
    const g = new Game();
    const gen = g.gen;
    const d = gen.dungeonsNear(860, -236, 1).find((site) => site.sunken);
    expect(d).toMatchObject({ name: 'Owlmaw Drowned Court', x: 860, z: -236 });
    const gateZ = d.z - 1;
    expect(gen.tile(d.x, gateZ)).toMatchObject({ water: true, salt: true, bed: d.h });
    expect(gen.object(d.x, gateZ)).toMatchObject({ t: 'dungeon_gate', dungeonKey: d.key });
    expect(gen.object(d.x - 2, d.z - 5)?.t).toBe('tube_sponge');
    Object.assign(g.player, { x: d.x + 0.5, z: gateZ + 0.5, y: 0 });
    g.dungeons.tick(2);
    expect(g.dungeons.inside).toBeNull();
    g.player.y = d.h;
    g.dungeons.tick(2);
    expect(g.dungeons.inside).toMatchObject({ key: d.key, floor: 1 });
    expect(g.dungeons.exitDungeon()).toBe(true);
    expect(g.player.y).toBe(d.h);
  });

  it('enforces Level 100 minimum on the 12 Calamity Dungeons and increases difficulty every floor going down', () => {
    const g = new Game({ seed: 7 });
    const cal = g.dungeons.calamityDungeons()[0];

    g.progress.level = 99;
    const blocked = g.dungeons.enterFloor(cal.key, 1);
    expect(blocked.ok).toBe(false);
    expect(g.dungeons.inside).toBeNull();

    g.progress.level = 100;
    const entered = g.dungeons.enterFloor(cal.key, 1);
    expect(entered.ok).toBe(true);
    expect(entered.floor).toBe(1);
    expect(g.dungeons.inside?.key).toBe(cal.key);
    expect(isDungeonRealm(Math.floor(g.player.x), Math.floor(g.player.z))).toBe(true);

    // Player stands inside a real 3D roofed underground cave floor with real 3D enemies
    const floorTile = g.gen.tile(Math.floor(g.player.x), Math.floor(g.player.z));
    expect(floorTile.cave).toBe('chamber');
    expect(floorTile.slabs).toBeTruthy();
    expect(floorTile.dungeonRealm).toBe(true);

    const floor1Enemies = g.enemies.filter((e) => e.dungeon?.key === cal.key && e.dungeon?.floor === 1);
    expect(floor1Enemies.length).toBeGreaterThan(0);
    const f1Hp = Math.max(...floor1Enemies.map((e) => e.maxHp));
    const f1Lv = floor1Enemies[0].dungeon.level;
    expect(f1Lv).toBeGreaterThanOrEqual(100);

    // Descending to Floor 10 increases monster level and HP substantially
    const f10 = g.dungeons.enterFloor(cal.key, 10);
    expect(f10.ok).toBe(true);
    const floor10Enemies = g.enemies.filter((e) => e.dungeon?.key === cal.key && e.dungeon?.floor === 10);
    expect(floor10Enemies.some((e) => e.dungeon.isBoss)).toBe(true);
    expect(Math.max(...floor10Enemies.map((e) => e.maxHp))).toBeGreaterThan(f1Hp);
    expect(floor10Enemies[0].dungeon.level).toBeGreaterThan(f1Lv);
  });

  it('physically descends floor-by-floor through cave chambers with silver/gold ore, unseals stairs on clear, and awards Dungeon-Exclusive Weapons on final floor', () => {
    const g = new Game({ seed: 7 });
    const d = g.dungeons.knownDungeons()[0]; // Ironhollow Bastion (15F, Entry Lv 1+)

    // Enter Floor 1 physically
    expect(g.dungeons.enterFloor(d.key, 1).ok).toBe(true);
    expect(g.dungeons.inside).toMatchObject({ key: d.key, floor: 1 });

    // Cave floor contains real mineable rock_silver / rock_gold veins + physical stairs up/down/exit
    const layout = g.gen.caveFloorLayout(d.slot, 1);
    const floorObjTypes = [...layout.objs.values()].map((o) => o.t);
    expect(floorObjTypes).toContain('dungeon_stairs_up');
    expect(floorObjTypes).toContain('dungeon_exit');
    expect(floorObjTypes).toContain('dungeon_stairs_down');
    expect(floorObjTypes.some((t) => t === 'rock_silver' || t === 'rock_gold')).toBe(true);

    // Stairs down are sealed until floor guardians are defeated
    expect(g.dungeons.remainingFoes()).toBeGreaterThan(0);
    expect(g.dungeons.descendNextFloor().ok).toBe(false);

    // Slay all guardians on Floor 1 in real 3D -> stairs down unseal -> descend to Floor 2!
    for (const e of [...g.enemies]) g.killEnemy(e);
    expect(g.dungeons.remainingFoes()).toBe(0);
    expect(g.dungeons.bestFloor[d.key]).toBe(1);
    expect(g.dungeons.descendNextFloor().ok).toBe(true);
    expect(g.dungeons.inside.floor).toBe(2);

    // Ascending returns to Floor 1, and ascending again returns to the overworld 3D structure
    expect(g.dungeons.ascendFloor()).toBe(true);
    expect(g.dungeons.inside.floor).toBe(1);
    expect(g.dungeons.ascendFloor()).toBe(true);
    expect(g.dungeons.inside).toBeNull();
    expect(Math.hypot(g.player.x - (d.x + 0.5), g.player.z - (d.z + 2.5))).toBeLessThan(1);

    // Clearing the Final Floor spawns a Boss + grants a Dungeon-Exclusive Weapon + physical treasure chest
    expect(g.dungeons.enterFloor(d.key, d.totalFloors).ok).toBe(true);
    expect(g.enemies.some((e) => e.dungeon?.isFinal)).toBe(true);
    for (const e of [...g.enemies]) g.killEnemy(e);

    const tierWeapons = dungeonTierDef(d.tier).weapons;
    expect(tierWeapons.some((w) => g.inv.has(w, 1))).toBe(true);
    expect(g.dungeons.clears[d.key]).toBe(1);
    expect(g.dungeons.bestFloor[d.key]).toBe(d.totalFloors);
    const finalLayout = g.gen.caveFloorLayout(d.slot, d.totalFloors);
    expect(g.world.get(finalLayout.hoardSpot.x, finalLayout.hoardSpot.z)?.t).toBe('treasure_chest');

    // Save/load round-trip preserves fixed sites, checkpoints, clears, and active floor
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.dungeons.knownDungeons().map((x) => `${x.x},${x.z}`)).toEqual(g.dungeons.knownDungeons().map((x) => `${x.x},${x.z}`));
    expect(copy.dungeons.calamityDungeons()).toHaveLength(12);
    expect(copy.dungeons.clears[d.key]).toBe(1);
    expect(copy.dungeons.inside?.floor).toBe(d.totalFloors);
  });

  it('generates deterministic regional dungeons spanning 10–100 floors & tiers 1–6, with Guild reporting bonuses for uncharted dungeons', () => {
    // a finite world holds only a few, so they are taken from as many seeds as it needs
    const found = [], seedOf = new Map();
    for (let seed = 7; seed < 20 && found.length <= 20; seed++) {
      const gen = new Worldgen(seed, 'continents');
      for (let cz = -10; cz <= 10; cz++) {
        for (let cx = -10; cx <= 10; cx++) {
          const d = gen.dungeonFor(cx, cz);
          if (d) {
            found.push(d);
            seedOf.set(d, seed);
          }
        }
      }
    }
    expect(found.length).toBeGreaterThan(20);
    expect(pickDungeonFloors(1, 0)).toBe(10);
    expect(pickDungeonFloors(6, 0.999)).toBe(100);
    expect(pickDungeonTier(100, 100, 0.1)).toBe(1);
    expect(pickDungeonTier(3000, 3000, 0.95)).toBe(6);

    const managed = found.filter((d) => d.initialManaged);
    const uncharted = found.filter((d) => !d.initialManaged);
    expect(managed.length).toBeGreaterThan(uncharted.length);
    expect(uncharted.length).toBeGreaterThan(3);

    const wild = uncharted[0];
    const g = new Game({ seed: seedOf.get(wild) });
    expect(g.dungeons.isGuildManaged(wild)).toBe(false);
    expect(g.dungeons.discover(wild)).toBe(true);
    expect(g.dungeons.canReport(wild)).toBe(true);

    const coinsBefore = g.inv.coins;
    const meritBefore = g.guild.merit;
    const res = g.dungeons.reportDungeon(wild.key);
    expect(res.ok).toBe(true);
    expect(g.inv.coins).toBe(coinsBefore + res.bonus.coins);
    expect(g.guild.merit).toBe(meritBefore + res.bonus.merit);
    expect(g.dungeons.isGuildManaged(wild)).toBe(true);
    expect(g.dungeons.reportDungeon(wild.key).ok).toBe(false);
  });

  it('defines non-craftable Dungeon-Exclusive Weapons across all 6 tiers and 3D voxel models for all dungeon architecture & ores', () => {
    const crafted = new Set(RECIPES.map((r) => r.out));
    const worldModels = buildModels();
    const itemModels = buildItemModels(worldModels);

    for (const id of ['rock_silver', 'rock_gold', 'dungeon_gate', 'dungeon_stairs_down', 'dungeon_stairs_up', 'dungeon_exit', 'dungeon_waystone']) {
      expect(worldModels.get(id)?.nv, `world model ${id}`).toBeGreaterThan(0);
    }
    for (const tier of DUNGEON_TIERS) {
      expect(tier.weapons.length).toBeGreaterThanOrEqual(2);
      for (const id of tier.weapons) {
        expect(ITEMS[id]?.dungeonExclusive, `dungeonExclusive ${id}`).toBe(true);
        expect(crafted.has(id), `${id} should not be craftable`).toBe(false);
        expect(itemModels.get(id)?.nv, `voxel model ${id}`).toBeGreaterThan(0);
      }
    }
  }, 30000);
});
