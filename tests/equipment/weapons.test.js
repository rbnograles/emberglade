import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES } from '../../src/game/equipment/crafting.js';
import {
  WEAPON_ITEMS,
  WEAPON_RECIPES,
  CREATURE_WEAPON_DROPS,
  NPC_WEAPON_DROPS,
  isWeaponItem,
  rollCreatureWeaponDrop,
  rollNpcWeaponDrop,
  weaponSources,
  tierSetHuntTargets,
} from '../../src/game/equipment/weapons.js';
import { HUNTER_WEAPON_OWNERS, GUILD_ENFORCERS_BY_RANK } from '../../src/game/settlements/mercenaries-data.js';
import { buildHunterRoster, rollHunterLoot } from '../../src/game/settlements/mercenaries.js';
import { weaponCatalogueGroups, weaponSourceBadges, armorSetSourceLine, tierPieceHuntInfo } from '../../src/ui/equipment/weapon-view.js';
import { rollTierArmorDrop, SPECIES_TIER_ARMOR_PART } from '../../src/game/equipment/armour.js';
import { armorSetGroups } from '../../src/ui/equipment/gear-view.js';
import { categoryOf } from '../../src/ui/menus/panels.js';
import { SET_LIST } from '../../src/game/equipment/sets.js';
import { tipFor } from '../../src/ui/hud/hud.js';
import { buildModels, buildItemModels } from '../../src/render/engine/models.js';

describe('expanded weapon choices, drops, quest gating, and craft menu registration', () => {
  it('counts weapon roll misses only for creatures with a weapon drop table', () => {
    const g = new Game({ seed: 1 });
    expect(g.awardCreatureWeaponDrop({ kind: 'petalseraph' }, () => 0.99)).toBeNull();
    expect(g.progress.pity.weapon).toBe(0);
    expect(g.awardCreatureWeaponDrop({ kind: 'gloomling' }, () => 0.99)).toBeNull();
    expect(g.progress.pity.weapon).toBe(1);
  });

  it('registers all 30 new weapons in ITEMS, RECIPES, and 3D voxel item models', () => {
    const newIds = Object.keys(WEAPON_ITEMS);
    expect(newIds.length).toBe(30);
    const recipeByOut = new Map(RECIPES.map((r) => [r.out, r]));
    const itemModels = buildItemModels(buildModels());

    for (const id of newIds) {
      expect(ITEMS[id], `ITEMS[${id}]`).toBeTruthy();
      expect(isWeaponItem(ITEMS[id]), `isWeaponItem(${id})`).toBe(true);
      expect(recipeByOut.has(id), `recipe for ${id}`).toBe(true);
      expect(itemModels.get(id)?.nv, `voxel model for ${id}`).toBeGreaterThan(0);
    }
    expect(WEAPON_RECIPES.length).toBe(30);
  }, 30000);

  it('hides story and quest weapons in the craft menu until their quest/story is obtained', () => {
    const g = new Game({ seed: 7, mode: 'exploration' });
    const stations = new Set(['workbench', 'campfire']);

    // Fresh exploration start: Hesper not yet met, no quests taken -> all 9 story/quest weapons hidden
    const before = weaponCatalogueGroups(g, stations);
    expect(before.quest.length).toBe(0);
    expect(g.knowsWeapon('hesper_emberblade')).toBe(false);
    expect(g.knowsWeapon('sealbreaker_lance')).toBe(false);
    expect(g.knowsWeapon('beastbane_cleaver')).toBe(false);
    expect(g.knowsRecipe(RECIPES.find((r) => r.out === 'hesper_emberblade'))).toBe(false);

    // Meet Hesper -> hesper_emberblade unlocks immediately, while later story weapons stay hidden
    g.story.met = true;
    expect(g.knowsWeapon('hesper_emberblade')).toBe(true);
    expect(g.knowsWeapon('watcher_longbow')).toBe(false);
    expect(g.knowsWeapon('sealbreaker_lance')).toBe(false);

    // Advance Hesper to Day 2 -> watcher_longbow unlocks
    g.story.day = 1;
    expect(g.knowsWeapon('watcher_longbow')).toBe(true);

    // Finish Prologue (Hunt of the Twelve begins) -> sealbreaker_lance unlocks
    g.story.done = true;
    expect(g.knowsWeapon('sealbreaker_lance')).toBe(true);

    // Taking a hunt quest unlocks beastbane_cleaver
    g.quests.active.set('test_hunt', { id: 'test_hunt', type: 'hunt', kind: 'direbear', tier: 'legendary' });
    expect(g.knowsWeapon('beastbane_cleaver')).toBe(true);

    const after = weaponCatalogueGroups(g, stations);
    const questIds = after.quest.map((e) => e.id);
    expect(questIds).toEqual(expect.arrayContaining(['hesper_emberblade', 'watcher_longbow', 'sealbreaker_lance', 'beastbane_cleaver']));
  });

  it('registers EVERY weapon in ITEMS inside the Crafting -> Weapons catalogue once unlocked', () => {
    const g = new Game({ seed: 7, mode: 'story' });
    // Unlock all story/quest gates
    g.story.met = true;
    g.story.done = true;
    g.twelve.taken = ['griffin', 'kitsune', 'leshy', 'troll'];
    for (const pathId of ['forge', 'hunter', 'hearths', 'arcanist', 'vanguard']) {
      g.questlines.stage[pathId] = 1;
    }

    const groups = weaponCatalogueGroups(g, new Set(['workbench', 'campfire']));
    const registeredIds = new Set([
      ...groups.quest.map((e) => e.id),
      ...groups.craftable.map((e) => e.id),
      ...groups.exclusive.map((e) => e.id),
    ]);

    const allWeaponIds = Object.keys(ITEMS).filter((id) => isWeaponItem(ITEMS[id]));
    for (const id of allWeaponIds) {
      expect(registeredIds.has(id), `weapon ${id} must be registered in Crafting -> Weapons`).toBe(true);
    }
    // Dungeon-exclusive and Guild-exclusive weapons are registered under exclusive (non-craftable)
    expect(groups.exclusive.some((e) => e.id === 'delver_fang')).toBe(true);
    expect(groups.exclusive.some((e) => e.id === 'ex_blade')).toBe(true);
  });

  it('drops weapons from creatures, NPCs/garrison, and mercenaries reliably', () => {
    // 1. Creature weapon drops
    for (const [kind, table] of Object.entries(CREATURE_WEAPON_DROPS)) {
      expect(table.length, `creature ${kind} drop table`).toBeGreaterThan(0);
      for (const [weaponId] of table) {
        expect(ITEMS[weaponId], `creature ${kind} weapon ${weaponId}`).toBeTruthy();
        expect(isWeaponItem(ITEMS[weaponId])).toBe(true);
      }
    }
    expect(rollCreatureWeaponDrop('dragon', new Set(), () => 0.01)).toBe('cinder_grimoire');
    // Unowned prioritization: if cinder_grimoire is already owned, rolls dawnbreaker_blade next
    expect(rollCreatureWeaponDrop('dragon', new Set(['cinder_grimoire']), () => 0.01)).toBe('dawnbreaker_blade');

    const g = new Game({ seed: 7 });
    const dropped = g.awardCreatureWeaponDrop({ kind: 'titan' }, () => 0.01);
    expect(dropped).toBe('titan_eclipse_edge');
    expect(g.inv.count('titan_eclipse_edge')).toBe(1);

    // 2. NPC / Garrison weapon drops
    for (const [rank, profile] of Object.entries(NPC_WEAPON_DROPS)) {
      for (const id of profile.weapons) expect(ITEMS[id], `npc ${rank} weapon ${id}`).toBeTruthy();
    }
    expect(rollNpcWeaponDrop({ rank: 'knight' }, new Set(), () => 0.05)).toBe('diamond_sword');
    const npcDrop = g.awardNpcWeaponDrop({ name: 'Sir Roland', rank: 'king' }, () => 0.05);
    expect(NPC_WEAPON_DROPS.king.weapons).toContain(npcDrop);
    expect(g.inv.count(npcDrop)).toBeGreaterThanOrEqual(1);

    // 3. Mercenary & Guild Enforcer weapon drops (always includes a weapon on first and repeat kills)
    const roster = buildHunterRoster(7);
    expect(roster.length).toBe(100);
    for (const h of roster) {
      expect(ITEMS[h.weapon], `hunter ${h.shortName} weapon ${h.weapon}`).toBeTruthy();
    }
    const tier9 = roster.find((h) => h.tier === 9);
    const repeatDrops = rollHunterLoot(tier9, 2, false);
    expect(repeatDrops.some((d) => isWeaponItem(ITEMS[d.id]))).toBe(true);
  });

  it('shows which creatures to hunt, which mercenary has a weapon, and armor set hunt targets', () => {
    const frostSrc = weaponSources('frostbite_halberd', { def: ITEMS.frostbite_halberd, hunterOwners: HUNTER_WEAPON_OWNERS });
    expect(frostSrc.creatures).toEqual(expect.arrayContaining(['Yeti', 'Jotun', 'Amarok']));
    expect(frostSrc.mercenaries.length).toBeGreaterThan(0);
    expect(frostSrc.npcs).toContain('Castle Knight');

    const badges = weaponSourceBadges('frostbite_halberd');
    expect(badges.some((b) => b.tone === 'hunt' && b.text.includes('Yeti'))).toBe(true);
    expect(badges.some((b) => b.tone === 'merc')).toBe(true);
    expect(badges.some((b) => b.tone === 'npc' && b.text.includes('Castle Knight'))).toBe(true);

    // Hover tooltips on weapons include hunt/mercenary traits
    const tip = tipFor({ id: 'frostbite_halberd', n: 1 });
    expect(tip.traits?.some((t) => t.label === 'Hunt')).toBe(true);
    expect(tip.traits?.some((t) => t.label === 'Mercenary')).toBe(true);

    // Creature Drop Armor sets and Guild Rank Armor sets expose clear hunt / enforcer targets
    const mythicalHunt = tierSetHuntTargets('mythical');
    expect(mythicalHunt.creatures).toEqual(expect.arrayContaining(['Griffin', 'Dragon Lord', 'Kraken']));
    const dropSetLine = armorSetSourceLine({ creatureTier: 'rare' });
    expect(dropSetLine.label).toBe('Hunt');
    expect(dropSetLine.text).toContain('Brute');

    expect(GUILD_ENFORCERS_BY_RANK.get('EX')?.length).toBeGreaterThan(0);
    const rankSetLine = armorSetSourceLine({ rank: 'S' });
    expect(rankSetLine.label).toBe('Guild Enforcers');
    expect(rankSetLine.text.length).toBeGreaterThan(0);
  });

  it('shows ALL armors (craftable, Guild Rank, Creature Drop) and ALL weapons (including story/quest) in the crafting menu on dev mode', () => {
    const g = new Game(null, { seed: 7, mode: 'exploration' }, { dev: true });
    const stations = new Set(['workbench', 'campfire']);

    // Every weapon in ITEMS is immediately registered & unlocked in Crafting -> Weapons
    const weapons = weaponCatalogueGroups(g, stations);
    const shownWeapons = new Set([
      ...weapons.quest.map((e) => e.id),
      ...weapons.craftable.map((e) => e.id),
      ...weapons.exclusive.map((e) => e.id),
    ]);
    const allWeaponIds = Object.keys(ITEMS).filter((id) => isWeaponItem(ITEMS[id]));
    for (const id of allWeaponIds) {
      expect(shownWeapons.has(id), `dev mode weapon ${id}`).toBe(true);
    }
    expect(weapons.quest.length).toBe(9);

    // Every armor set in SET_LIST (Craftable + Guild Rank E–EX + Creature Drop Common–Absolute) is present in Crafting -> Armor
    const knownArmor = RECIPES.filter((r) => categoryOf(r) === 'armor' && g.knowsRecipe(r));
    const ready = new Map(knownArmor.map((r) => [r, g.canMake(r, stations)]));
    const { sets } = armorSetGroups(knownArmor, ready, { onlyReady: false, ownedIds: new Set(), showAllDropSets: !!g.dev });
    const shownSetIds = new Set(sets.map((s) => s.id));
    for (const set of SET_LIST) {
      expect(shownSetIds.has(set.id), `dev mode armor set ${set.id}`).toBe(true);
    }

    // On dev mode, every recipe is craftable for free without stations/materials, and devGive grants any exclusive item
    const eclipseRecipe = RECIPES.find((r) => r.out === 'titan_eclipse_edge');
    expect(g.canMake(eclipseRecipe, new Set())).toBe(true);
    expect(g.quickCraft(eclipseRecipe)).toBe(1);
    expect(g.inv.count('titan_eclipse_edge')).toBe(1);
    expect(g.devGive('ex_blade', 1)).toBe(true);
    expect(g.inv.count('ex_blade')).toBe(1);
    expect(g.devGive('tier_mythical_helm', 1)).toBe(true);
    expect(g.inv.count('tier_mythical_helm')).toBe(1);

    // Production mode strictly blocks devGive
    const prod = new Game(null, { seed: 7 }, { dev: false });
    expect(prod.devGive('ex_blade', 1)).toBe(false);
    expect(prod.inv.count('ex_blade')).toBe(0);
  });

  it('restricts each creature species to dropping only 1 specific part of its exclusive armor set', () => {
    // Killing the same species repeatedly only ever drops its 1 assigned armor part
    const griffinDrops = new Set();
    for (let i = 0; i < 6; i++) {
      const drop = rollTierArmorDrop('mythical', griffinDrops, () => 0.01, 'griffin');
      expect(drop).toEqual(['tier_mythical_helm']);
      drop.forEach((id) => griffinDrops.add(id));
    }
    expect(griffinDrops.size).toBe(1);

    expect(rollTierArmorDrop('common', [], () => 0.01, 'gloomling')).toEqual(['tier_common_helm']);
    expect(rollTierArmorDrop('common', [], () => 0.01, 'spitter')).toEqual(['tier_common_pauldrons']);
    expect(rollTierArmorDrop('rare', [], () => 0.01, 'golem')).toEqual(['tier_rare_cuirass']);
    expect(rollTierArmorDrop('mythical', [], () => 0.01, 'dragon')).toEqual(['tier_mythical_sabatons']);

    // Per-piece Hunt info matches the exact species mapped to that part
    expect(SPECIES_TIER_ARMOR_PART.griffin).toBe('helm');
    const helmHunt = tierPieceHuntInfo('tier_mythical_helm');
    expect(helmHunt.creatures).toEqual(expect.arrayContaining(['Griffin', 'Cyclops']));
    expect(helmHunt.creatures).not.toContain('Dragon Lord');
    const helmTip = tipFor({ id: 'tier_mythical_helm', n: 1 });
    expect(helmTip.traits?.some((t) => t.label === 'Hunt' && t.text.includes('Griffin'))).toBe(true);
  });
});
