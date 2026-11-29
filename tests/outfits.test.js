import { describe, it, expect } from 'vitest';
import { RARITIES, OUTFITS, OUTFIT_LIST, STARTER_CUTS, outfitOf, rarityOf, unlockedOutfits, outfitBonus } from '../src/game/outfits.js';
import { ITEMS } from '../src/game/items.js';
import { RECIPES, ingredients } from '../src/game/crafting.js';

const EXPECTED = [
  ['foragers_wrap', "Forager's Wrap", 'normal', 'agility', null, ['fiber', 'fiber', 'fiber', 'flower']],
  ['hearthworker_apron', 'Hearthworker Apron', 'normal', 'vitality', null, ['fiber', 'fiber', 'fiber', 'leather']],
  ['reedwalker_set', 'Reedwalker Set', 'normal', 'endurance', null, ['fiber', 'fiber', 'fiber', 'kelp']],
  ['trailhand_vest', 'Trailhand Vest', 'normal', 'strength', 'workbench', ['fiber', 'fiber', 'fiber', 'leather', 'wood']],
  ['mossbound_tunic', 'Mossbound Tunic', 'uncommon', 'hardiness', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'flower', 'flower', 'hide']],
  ['copperstitch_coat', 'Copperstitch Coat', 'uncommon', 'vitality', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'leather', 'leather', 'copper_bar']],
  ['tidecaller_garb', 'Tidecaller Garb', 'uncommon', 'endurance', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'kelp', 'kelp', 'pearl']],
  ['emberweave_robe', 'Emberweave Robe', 'uncommon', 'strength', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'coal', 'coal', 'emberglass']],
  ['frostwarden_mantle', 'Frostwarden Mantle', 'rare', 'hardiness', 'workbench', ['fleece', 'fleece', 'fleece', 'fleece', 'hide', 'hide', 'rimeglass', 'rimeglass']],
  ['duneveil_wanderer', 'Duneveil Wanderer', 'rare', 'endurance', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'fiber', 'leather', 'leather', 'crystal']],
  ['wildwood_ranger', 'Wildwood Ranger', 'rare', 'agility', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'leather', 'leather', 'gloom_shard', 'feather']],
  ['ironroot_artisan', 'Ironroot Artisan', 'rare', 'strength', 'workbench', ['leather', 'leather', 'leather', 'leather', 'fiber', 'fiber', 'iron_bar', 'iron_bar']],
  ['stormglass_regalia', 'Stormglass Regalia', 'epic', 'endurance', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'crystal', 'crystal', 'rimeglass', 'rimeglass', 'iron_bar']],
  ['moonpetal_formal', 'Moonpetal Formal', 'epic', 'agility', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'flower', 'flower', 'flower', 'pearl', 'silver_bar']],
  ['ashen_vanguard', 'Ashen Vanguard', 'epic', 'vitality', 'workbench', ['leather', 'leather', 'leather', 'leather', 'emberglass', 'emberglass', 'iron_bar', 'iron_bar', 'brute_tusk']],
  ['deepcurrent_suit', 'Deepcurrent Suit', 'epic', 'hardiness', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'coral', 'coral', 'pearl', 'pearl', 'snapper_fang']],
  ['sunkeeper_vestments', 'Sunkeeper Vestments', 'legendary', 'vitality', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'gold_bar', 'gold_bar', 'crystal', 'crystal', 'feather']],
  ['nightbloom_ensemble', 'Nightbloom Ensemble', 'legendary', 'agility', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'silver_bar', 'silver_bar', 'gloom_shard', 'gloom_shard', 'diamond']],
  ['worldheart_raiment', 'Worldheart Raiment', 'mythic', 'hardiness', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'starmetal_bar', 'diamond', 'rimeglass', 'golem_core', 'flower']],
  ['skyfire_sovereign', 'Skyfire Sovereign', 'mythic', 'strength', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'starmetal_bar', 'diamond', 'emberglass', 'golem_core', 'feather']],
];

describe('outfit catalogue', () => {
  it('defines the exact twenty designs and their deterministic recipes', () => {
    expect(OUTFIT_LIST.map(({ id, name, rarity, stat, station, ingredients }) => [id, name, rarity, stat, station, ingredients])).toEqual(EXPECTED);
    expect(Object.keys(OUTFITS)).toHaveLength(20);
    expect(new Set(OUTFIT_LIST.map((o) => o.id)).size).toBe(20);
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

  it('looks up rarities, validates unlocks and returns only physical outfit perks', () => {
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
  });

  it('exposes every design as one non-armor item and one exact recipe', () => {
    for (const outfit of OUTFIT_LIST) {
      const item = ITEMS[outfit.id];
      expect(item, outfit.id).toMatchObject({ name: outfit.name, outfit: outfit.id, stat: outfit.stat, outfitValue: outfit.value, rarity: outfit.rarity, stack: 1 });
      for (const forbidden of ['armor', 'def', 'warm', 'cool', 'bag', 'uses', 'tier']) expect(item[forbidden], `${outfit.id}.${forbidden}`).toBeUndefined();
      const recipes = RECIPES.filter((recipe) => recipe.out === outfit.id);
      expect(recipes, outfit.id).toHaveLength(1);
      expect(recipes[0]).toMatchObject({ n: 1, station: outfit.station, shapeless: outfit.ingredients });
      const want = Object.fromEntries([...new Set(outfit.ingredients)].map((id) => [id, outfit.ingredients.filter((ingredient) => ingredient === id).length]));
      expect(ingredients(recipes[0]), outfit.id).toEqual(want);
    }
  });
});
