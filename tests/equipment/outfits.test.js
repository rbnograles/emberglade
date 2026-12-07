import { describe, it, expect } from 'vitest';
import { RARITIES, OUTFITS, OUTFIT_LIST, STARTER_CUTS, outfitOf, rarityOf, unlockedOutfits, outfitBonus, outfitEffects } from '../../src/game/equipment/outfits.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES, ingredients, GRID } from '../../src/game/equipment/crafting.js';
import { isQuestUnlocked, unlockRuleOf } from '../../src/game/progression/unlocks.js';

const EXPECTED_META = [
  ['foragers_wrap', "Forager's Wrap", 'normal', 'agility', null, null],
  ['hearthworker_apron', 'Hearthworker Apron', 'normal', 'vitality', 'workbench', null],
  ['reedwalker_set', 'Reedwalker Set', 'normal', 'endurance', 'workbench', null],
  ['trailhand_vest', 'Trailhand Vest', 'normal', 'strength', 'workbench', null],
  ['mossbound_tunic', 'Mossbound Tunic', 'uncommon', 'hardiness', 'workbench', 'hesper_story'],
  ['copperstitch_coat', 'Copperstitch Coat', 'uncommon', 'vitality', 'workbench', 'tailor_craft'],
  ['tidecaller_garb', 'Tidecaller Garb', 'uncommon', 'endurance', 'workbench', 'harbour_tide'],
  ['emberweave_robe', 'Emberweave Robe', 'uncommon', 'strength', 'workbench', 'keeper_hearth'],
  ['frostwarden_mantle', 'Frostwarden Mantle', 'rare', 'hardiness', 'workbench', 'frost_trial'],
  ['duneveil_wanderer', 'Duneveil Wanderer', 'rare', 'endurance', 'workbench', 'questline_hearths'],
  ['wildwood_ranger', 'Wildwood Ranger', 'rare', 'agility', 'workbench', 'questline_hunter'],
  ['ironroot_artisan', 'Ironroot Artisan', 'rare', 'strength', 'workbench', 'questline_forge'],
  ['stormglass_regalia', 'Stormglass Regalia', 'epic', 'endurance', 'workbench', 'dungeon_delver'],
  ['moonpetal_formal', 'Moonpetal Formal', 'epic', 'agility', 'workbench', 'guild_c'],
  ['ashen_vanguard', 'Ashen Vanguard', 'epic', 'vitality', 'workbench', 'keeper_3'],
  ['deepcurrent_suit', 'Deepcurrent Suit', 'epic', 'hardiness', 'workbench', 'harbour_tide'],
  ['sunkeeper_vestments', 'Sunkeeper Vestments', 'legendary', 'vitality', 'workbench', 'the_twelve'],
  ['nightbloom_ensemble', 'Nightbloom Ensemble', 'legendary', 'agility', 'workbench', 'guild_a'],
  ['worldheart_raiment', 'Worldheart Raiment', 'mythic', 'hardiness', 'workbench', 'titan_hunt'],
  ['skyfire_sovereign', 'Skyfire Sovereign', 'mythic', 'strength', 'workbench', 'sovereign_hero'],
];

describe('outfit catalogue', () => {
  it('defines the exact twenty designs with valid quest unlocks and 3x3 crafting limits', () => {
    expect(OUTFIT_LIST.map(({ id, name, rarity, stat, station, questUnlock }) => [id, name, rarity, stat, station, questUnlock])).toEqual(EXPECTED_META);
    expect(Object.keys(OUTFITS)).toHaveLength(20);
    expect(new Set(OUTFIT_LIST.map((o) => o.id)).size).toBe(20);
    for (const outfit of OUTFIT_LIST) {
      expect(outfit.ingredients.length, `${outfit.id} fits in 3x3 grid`).toBeGreaterThan(0);
      expect(outfit.ingredients.length, `${outfit.id} fits in 3x3 grid`).toBeLessThanOrEqual(GRID * GRID);
      for (const ing of outfit.ingredients) expect(ITEMS[ing], `${outfit.id} missing ingredient ${ing}`).toBeTruthy();
      expect(Object.keys(outfit.effects).length, `${outfit.id} has active effects`).toBeGreaterThan(0);
      expect(outfit.effectText.length, `${outfit.id} has effectText`).toBeGreaterThan(0);
      if (outfit.questUnlock) expect(unlockRuleOf(outfit.questUnlock), `${outfit.id} unlock rule`).toBeTruthy();
    }
    expect(typeof isQuestUnlocked).toBe('function');
  });

  it('covers every rarity with the intended value and distribution', () => {
    expect(RARITIES).toEqual({
      normal: { label: 'Normal', value: 1 }, uncommon: { label: 'Uncommon', value: 2 },
      rare: { label: 'Rare', value: 3 }, epic: { label: 'Epic', value: 4 },
      legendary: { label: 'Legendary', value: 5 }, mythic: { label: 'Mythic', value: 6 },
    });
    expect(Object.fromEntries(Object.keys(RARITIES).map((id) => [id, OUTFIT_LIST.filter((o) => o.rarity === id).length])))
      .toEqual({ normal: 4, uncommon: 4, rare: 4, epic: 4, legendary: 2, mythic: 2 });
  });

  it('gives every design a valid perk and visibly distinct signature', () => {
    const stats = new Set(['vitality', 'endurance', 'hardiness', 'strength', 'agility']);
    for (const outfit of OUTFIT_LIST) {
      expect(stats.has(outfit.stat), outfit.id).toBe(true);
      expect(outfit.value, outfit.id).toBe(RARITIES[outfit.rarity].value);
      expect(outfit.details.length, outfit.id).toBeGreaterThan(0);
      for (const colour of [outfit.primary, outfit.secondary, outfit.accent]) expect(colour, outfit.id).toBeGreaterThanOrEqual(0);
    }
    expect(new Set(OUTFIT_LIST.map((o) => JSON.stringify([o.details, o.primary, o.secondary, o.accent]))).size).toBe(20);
  });

  it('looks up rarities, validates unlocks and returns only physical outfit perks and effects', () => {
    expect(STARTER_CUTS).toEqual([
      ['trail', 'Trail Shirt'], ['layered', 'Layered Tunic'], ['apron', 'Work Apron'],
      ['coat', 'Long Coat'], ['wrapped', 'Wrapped Top'], ['vest', 'Field Vest'],
    ]);
    expect(outfitOf('foragers_wrap')?.name).toBe("Forager's Wrap");
    expect(outfitOf('not_real')).toBe(null);
    expect(rarityOf('worldheart_raiment')).toEqual({ label: 'Mythic', value: 6 });
    expect(rarityOf('not_real')).toBe(null);
    expect([...unlockedOutfits(['foragers_wrap', 'bad', 'foragers_wrap', null])]).toEqual(['foragers_wrap']);
    expect([...unlockedOutfits('foragers_wrap')]).toEqual([]);
    expect(outfitBonus({ id: 'worldheart_raiment', n: 1 })).toEqual({ stat: 'hardiness', value: 6 });
    expect(outfitBonus({ id: 'worldheart_raiment', n: 0 })).toBe(null);
    expect(outfitBonus({ id: 'bad', n: 1 })).toBe(null);
    expect(outfitBonus(null)).toBe(null);
    expect(outfitEffects({ id: 'reedwalker_set', n: 1 })).toMatchObject({ swimSpeed: 0.35, breath: 0.5 });
    expect(outfitEffects({ id: 'tidecaller_garb', n: 1 })).toMatchObject({ waterWalk: true, swimSpeed: 0.35 });
    expect(outfitEffects({ id: 'emberweave_robe', n: 1 })).toMatchObject({ fireWalk: true, heatShield: 1, fireResist: 1 });
    for (const normal of OUTFIT_LIST.filter((o) => o.rarity === 'normal')) {
      expect(normal.effects.waterWalk, `${normal.id}.waterWalk`).toBeUndefined();
      expect(normal.effects.fireWalk, `${normal.id}.fireWalk`).toBeUndefined();
      expect(normal.effects.soar, `${normal.id}.soar`).toBeUndefined();
    }
    expect(outfitEffects(null)).toEqual({});
  });

  it('exposes every design as one non-armor item and one exact recipe', () => {
    for (const outfit of OUTFIT_LIST) {
      const item = ITEMS[outfit.id];
      expect(item, outfit.id).toMatchObject({ name: outfit.name, outfit: outfit.id, stat: outfit.stat, outfitValue: outfit.value, rarity: outfit.rarity, stack: 1 });
      for (const forbidden of ['armor', 'def', 'warm', 'cool', 'bag', 'uses', 'tier']) expect(item[forbidden], `${outfit.id}.${forbidden}`).toBeUndefined();
      const recipes = RECIPES.filter((recipe) => recipe.out === outfit.id);
      expect(recipes, outfit.id).toHaveLength(1);
      expect(recipes[0]).toMatchObject({ n: 1, station: outfit.station, shapeless: outfit.ingredients });
      expect(recipes[0].questUnlock ?? null, outfit.id).toBe(outfit.questUnlock);
      const want = Object.fromEntries([...new Set(outfit.ingredients)].map((id) => [id, outfit.ingredients.filter((ingredient) => ingredient === id).length]));
      expect(ingredients(recipes[0]), outfit.id).toEqual(want);
    }
  });
});
