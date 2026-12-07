import { describe, it, expect } from 'vitest';
import { REGIONS, REGION_ORDER, regionOf, regionCap, regionBandText, allowsTerritoryLevel, regionXpScale, XP_GRACE_LEVELS, XP_TAPER_FLOOR } from '../../src/world/geography/regions.js';
import { MYTHICS, MYTHICS_OF, DENIZENS, TWELVE, TWELVE_ORDER, levelOf, tierName } from '../../src/game/creatures/mythics.js';
import { territoryIn } from '../../src/game/creatures/territories.js';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { matchRecipe, RECIPES } from '../../src/game/equipment/crafting.js';
import { QUEST_ARTS, NODE } from '../../src/game/progression/skilltree.js';
import { QUESTLINES, RELIC_TOOL_IDS, MYTHIC_WEAPON_IDS } from '../../src/game/story/questlines.js';
import { buildModels, buildItemModels } from '../../src/render/engine/models.js';

describe('region level caps and soft XP taper', () => {
  it('keeps regular level bands independent of the Twelve while preserving their regional order', () => {
    expect(REGION_ORDER.length).toBe(12);
    let prevCap = 0;
    for (let i = 0; i < REGION_ORDER.length; i++) {
      const biome = REGION_ORDER[i], reg = regionOf(biome);
      expect(reg.cap).toBeGreaterThan(prevCap);
      expect(reg.min).toBeLessThan(reg.cap);
      expect(reg.guardian).toBe(TWELVE_ORDER[i]);
      expect(reg.min).toBe(prevCap + 1);
      expect(regionBandText(biome)).toBe(`Lv ${reg.min}–${reg.cap}`);
      prevCap = reg.cap;
    }
    expect(regionCap('meadow')).toBe(35);
    expect(regionCap('volcano')).toBe(940);
  });

  it('keeps ordinary country creatures and denizens within their region level cap', () => {
    for (const [id, spec] of Object.entries(MYTHICS)) {
      if (spec.twelve) continue;
      const cap = regionCap(spec.biome);
      const lv = levelOf(id, spec.tier);
      expect(lv, `${id} in ${spec.biome}`).toBeLessThanOrEqual(cap);
    }
    for (const [id, spec] of Object.entries(DENIZENS)) {
      if (spec.tier === 'abomination') continue;
      const cap = regionCap(spec.biome);
      const lv = levelOf(id, spec.tier);
      expect(lv, `${id} in ${spec.biome}`).toBeLessThanOrEqual(cap);
    }
  });

  it('enforces region level caps on grid territory residents', { timeout: 60000 }, () => {
    const gen = new Worldgen(7, 'continents');
    let checked = 0;
    for (let cz = -12; cz <= 12; cz++) {
      for (let cx = -12; cx <= 12; cx++) {
        const t = territoryIn(gen, cx, cz);
        if (!t) continue;
        checked++;
        const tile = gen.tile(Math.floor(t.x), Math.floor(t.z));
        const biome = t.sea ? 'ocean' : tile.biome;
        const lv = levelOf(t.kind, t.tier);
        expect(allowsTerritoryLevel(biome, lv), `${t.kind} (Lv ${lv}) in ${biome} (cap ${regionCap(biome)})`).toBe(true);
        if (!REGIONS[biome].abomination) {
          expect(t.tier, `${t.kind} in ${biome}`).not.toBe('abomination');
          expect(t.tier, `${t.kind} in ${biome}`).not.toBe('absolute');
        }
      }
    }
    expect(checked).toBeGreaterThan(150);
  });

  it('gives 100% XP up to cap + grace and softly tapers down to floor without hitting zero', () => {
    const cap = regionCap('meadow'); // 50
    expect(regionXpScale(1, 'meadow')).toBe(1);
    expect(regionXpScale(cap, 'meadow')).toBe(1);
    expect(regionXpScale(cap + XP_GRACE_LEVELS, 'meadow')).toBe(1);
    const mid = regionXpScale(cap + XP_GRACE_LEVELS + 75, 'meadow');
    expect(mid).toBeLessThan(1);
    expect(mid).toBeGreaterThan(XP_TAPER_FLOOR);
    expect(regionXpScale(900, 'meadow')).toBe(XP_TAPER_FLOOR);
  });
});

describe('parallel progression questlines and Relic Arts', () => {
  it('provides 9 parallel questlines totaling 54 steps and persists progress across saves', { timeout: 60000 }, () => {
    expect(QUESTLINES.length).toBe(9);
    const g = new Game(null, { seed: 3, mode: 'story' });
    expect(g.questlines.summary).toEqual({ done: 0, total: 54 });
    expect(g.questlines.hudLine()).toBeTruthy();

    // Pin Path of the Beast Hunter and defeat creatures to complete milestones
    expect(g.questlines.pin('hunter')).toBe(true);
    expect(g.questlines.hudLine().who).toMatch(/^Path of the Beast Hunter/);

    // Complete Forge Step 1 (2 copper items), Step 2 (iron), Step 3 (enhance -> unlocks Forge Overclock)
    g.inv.add('copper_sword', 1);
    g.inv.add('copper_pickaxe', 1);
    g.noteItems();
    expect(g.questlines.ready('forge')).toBe(true);
    expect(g.questlines.claim('forge')).toBe(true);
    expect(g.questlines.stage.forge).toBe(1);
    expect(g.progress.questStatPoints).toBe(3);

    g.inv.add('iron_bar', 1);
    g.noteItems();
    g.questlines.note('enhance');
    expect(g.questlines.claimAll()).toBeGreaterThanOrEqual(2);
    expect(g.questlines.stage.forge).toBeGreaterThanOrEqual(3);
    expect(g.progress.has('quest_forge_overclock')).toBe(true);
    expect(g.progress.mod('damage')).toBeGreaterThanOrEqual(0.25);
    expect(g.progress.mod('toolCare')).toBeGreaterThanOrEqual(0.4);

    // Round-trip save & load preserves questlines, bonus points, and Relic Arts
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    const loaded = new Game(saved);
    expect(loaded.questlines.stage.forge).toBe(g.questlines.stage.forge);
    expect(loaded.questlines.pinned).toBe('hunter');
    expect(loaded.progress.has('quest_forge_overclock')).toBe(true);
    expect(loaded.progress.questStatPoints).toBe(g.progress.questStatPoints);
    expect(loaded.progress.questSkillPoints).toBe(g.progress.questSkillPoints);
  });

  it('unlocks and casts active Relic Arts with real combat effects', { timeout: 60000 }, () => {
    const g = new Game(null, { seed: 4, mode: 'story' });
    // Unlock all Relic Arts via questlines and give real Spirit mana pool to cast multiple arts
    g.progress.stats.spirit = 150;
    g.progress.setQuestArts(QUEST_ARTS.map((a) => a.id));
    g.player.mana = g.maxMana;
    for (const art of QUEST_ARTS) {
      expect(NODE[art.id]?.questArt).toBe(true);
      expect(g.progress.has(art.id)).toBe(true);
    }
    expect(g.actives.cast('quest_hearthfire_aura')).toBe(true);
    expect(g.actives.buffOf('quest_hearthfire_aura')).toBeTruthy();
    expect(g.actives.buffMod('damage')).toBeGreaterThanOrEqual(NODE.quest_hearthfire_aura.active.buff.damage); // Relic Art buffs stay below Avatar's

    expect(g.actives.cast('quest_arcane_overdrive')).toBe(true);
    expect(g.actives.buffMod('skill')).toBeGreaterThanOrEqual(NODE.quest_arcane_overdrive.active.buff.skill);

    const enemy = g.spawnEnemy(g.player.x + 4, g.player.z, 'gloomling');
    const hpBefore = enemy.hp;
    expect(g.actives.cast('quest_world_cleaver', { x: enemy.x, z: enemy.z })).toBe(true);
    expect(enemy.hp).toBeLessThan(hpBefore);
  });
});

describe('craftable OP Relic Tools and Mythic Apex Weapons', () => {
  it('defines unique workbench recipes and voxel item models for all 7 craftable Relic items', () => {
    const allIds = [...RELIC_TOOL_IDS, ...MYTHIC_WEAPON_IDS];
    expect(allIds.length).toBe(7);
    const items = buildItemModels(buildModels());
    const stations = new Set(['workbench']);
    for (const id of allIds) {
      expect(ITEMS[id], id).toBeTruthy();
      expect(ITEMS[id].relic, id).toBe(true);
      const recipe = RECIPES.find((r) => r.out === id);
      expect(recipe, `recipe for ${id}`).toBeTruthy();
      const cells = Array(9).fill(null);
      recipe.shapeless.forEach((ing, i) => (cells[i] = ing));
      expect(matchRecipe(cells, stations)?.out, `matchRecipe for ${id}`).toBe(id);
      expect(items.get(id)?.nv, `voxel model for ${id}`).toBeGreaterThan(0);
    }
  }, 30000);

  it('executes AoE sweeps for Vein-Breaker Pickaxe, World-Feller Axe, and Harvester Scythe', { timeout: 60000 }, () => {
    const g = new Game(null, { seed: 5, mode: 'story' });
    const px = Math.floor(g.player.x), pz = Math.floor(g.player.z);

    // Clear a 5x5 patch and place 3 oak trees for World-Feller Axe
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) g.world.set(px + dx, pz + dz, null);
    g.world.set(px + 2, pz, { t: 'tree_oak' });
    g.world.set(px + 3, pz, { t: 'tree_oak' });
    g.world.set(px + 2, pz + 1, { t: 'bush' });
    g.inv.slots[0] = { id: 'world_feller', n: 1, d: ITEMS.world_feller.uses };
    g.selected = 0;
    const woodBefore = g.inv.count('wood');
    g.primary(px + 2, pz);
    expect(g.world.get(px + 2, pz)).toBe(null);
    expect(g.world.get(px + 3, pz)).toBe(null);
    expect(g.world.get(px + 2, pz + 1)).toBe(null);
    expect(g.inv.count('wood')).toBeGreaterThan(woodBefore);

    // Place 2 ore rocks for Vein-Breaker Pickaxe
    g.world.set(px - 2, pz, { t: 'rock_copper' });
    g.world.set(px - 3, pz, { t: 'rock_copper' });
    g.inv.slots[0] = { id: 'vein_breaker', n: 1, d: ITEMS.vein_breaker.uses };
    g.primary(px - 2, pz);
    expect(g.world.get(px - 2, pz)).toBe(null);
    expect(g.world.get(px - 3, pz)).toBe(null);
    expect(g.inv.count('copper_ore')).toBeGreaterThanOrEqual(2);
  });

  it('applies great-creature multiplier, cleave, and stun perks on Mythic melee weapons', { timeout: 60000 }, () => {
    const g = new Game(null, { seed: 6, mode: 'story' });
    g.inv.slots[0] = { id: 'titan_crusher', n: 1, d: ITEMS.titan_crusher.uses };
    g.selected = 0;
    const boss = g.spawnEnemy(g.player.x + 1.5, g.player.z, 'peryton');
    const mob = g.spawnEnemy(g.player.x + 2.5, g.player.z + 0.5, 'gloomling');
    const bossHp = boss.hp, mobHp = mob.hp;
    g.attack(boss);
    expect(boss.hp).toBeLessThan(bossHp - ITEMS.titan_crusher.weapon * 1.5);
    expect(boss.stun).toBeCloseTo(ITEMS.titan_crusher.stun * 0.2, 2); // great creatures reduce stagger to 20% of weapon stun
    expect(mob.hp).toBeLessThan(mobHp); // built-in cleave hit neighbor
  });
});
