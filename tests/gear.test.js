import { describe, it, expect } from 'vitest';
import { MATERIALS, materialAt, hitsFor } from '../src/world/blocks.js';
import { ITEMS, armourBlock } from '../src/game/items.js';
import { RECIPES } from '../src/game/crafting.js';
import { Game } from '../src/game/game.js';

const TIERS = ['silver', 'gold', 'diamond', 'starmetal'];
const tile = { h: 60, biome: 'meadow', frost: 0, heat: 0 };
// which materials turn up between two depths below the surface, over a wide sample
function found(lo, hi) {
  const seen = {};
  for (let x = 0; x < 70; x++) for (let z = 0; z < 70; z++) for (let d = lo; d < hi; d += 0.5) {
    const m = materialAt(7, tile, x, tile.h - d - 0.5, z);
    seen[m] = (seen[m] ?? 0) + 1;
  }
  return seen;
}

describe('the deep ores', () => {
  it('lie at their own depths: silver, then gold, then diamond, then starmetal', () => {
    const at10 = found(9, 11.5), at14 = found(12, 15.5), at20 = found(16, 21.5), at25 = found(22, 26.5), at30 = found(27, 31);
    for (const ore of TIERS) expect(at10[ore], ore + ' at 10').toBeUndefined();
    expect(at14.silver).toBeGreaterThan(0);
    expect(at14.gold).toBeUndefined();
    expect(at20.gold).toBeGreaterThan(0);
    expect(at20.diamond).toBeUndefined();
    expect(at25.diamond).toBeGreaterThan(0);
    expect(at25.starmetal).toBeUndefined();
    expect(at30.starmetal).toBeGreaterThan(0);
    // rarer the deeper it starts
    expect(at30.silver).toBeGreaterThan(at30.gold);
    expect(at30.gold).toBeGreaterThan(at30.diamond);
    expect(at30.diamond).toBeGreaterThan(at30.starmetal);
    // the old ores are still there
    for (const ore of ['coal', 'copper', 'iron', 'crystal']) expect(at30[ore], ore).toBeGreaterThan(0);
  });

  it('give real items and take more blows the deeper they lie', () => {
    for (const ore of TIERS) expect(ITEMS[MATERIALS[ore].item], ore).toBeTruthy();
    expect(MATERIALS.silver.hits).toBeLessThan(MATERIALS.gold.hits);
    expect(MATERIALS.gold.hits).toBeLessThan(MATERIALS.diamond.hits);
    expect(MATERIALS.diamond.hits).toBeLessThan(MATERIALS.starmetal.hits);
  });
});

describe('gear from the deep ores', () => {
  it('has a pickaxe, an axe, a sword and a suit in every tier, each with a recipe from things that exist', () => {
    const made = new Map(RECIPES.map((r) => [r.out, r]));
    const kinds = ['pickaxe', 'axe', 'sword', 'helmet', 'chestplate', 'boots'];
    for (const tier of TIERS) for (const kind of kinds) expect(ITEMS[tier + '_' + kind], tier + ' ' + kind).toBeTruthy();
    for (const piece of ['helmet', 'chestplate', 'boots']) expect(ITEMS['iron_' + piece]).toBeTruthy();
    for (const id of [...TIERS.flatMap((t) => kinds.map((k) => t + '_' + k)), 'iron_helmet', 'iron_chestplate', 'iron_boots', 'silver_bar', 'gold_bar', 'starmetal_bar']) {
      expect(made.has(id), 'recipe for ' + id).toBe(true);
    }
    expect(made.get('starmetal_bar').shapeless).toEqual(['starmetal_ore', 'coal', 'coal']);
  });

  it('gets stronger and longer-lasting tier by tier, with diamond above rimeglass and emberglass', () => {
    const p = (id) => ITEMS[id];
    expect(p('silver_pickaxe').power).toBe(p('iron_pickaxe').power);
    expect(p('silver_pickaxe').uses).toBeGreaterThan(p('iron_pickaxe').uses);
    expect(p('gold_pickaxe').power).toBe(p('rime_pickaxe').power);
    expect(p('diamond_pickaxe').power).toBeGreaterThan(p('rime_pickaxe').power);
    expect(p('diamond_axe').power).toBeGreaterThan(p('ember_axe').power);
    expect(p('diamond_sword').weapon).toBeGreaterThan(p('ember_pike').weapon);
    expect(p('starmetal_pickaxe').power).toBeGreaterThan(p('diamond_pickaxe').power);
    expect(p('starmetal_sword').weapon).toBeGreaterThan(p('diamond_sword').weapon);
    expect(p('starmetal_pickaxe').uses).toBeGreaterThan(p('diamond_pickaxe').uses);
  });

  it('breaks stone in one blow with a diamond or starmetal pick', () => {
    expect(hitsFor('stone', ITEMS.iron_pickaxe)).toBe(2);
    expect(hitsFor('stone', ITEMS.diamond_pickaxe)).toBe(1);
    expect(hitsFor('stone', ITEMS.starmetal_pickaxe)).toBe(1);
    expect(hitsFor('starmetal', null)).toBe(16);
    expect(hitsFor('starmetal', ITEMS.starmetal_pickaxe)).toBe(3);
  });
});

describe('armour', () => {
  it('stops what it always did up to a full copper suit, and more beyond', () => {
    expect(armourBlock(0)).toBe(0);
    expect(armourBlock(3)).toBeCloseTo(0.3);
    expect(armourBlock(6)).toBeCloseTo(0.6);
    expect(armourBlock(9)).toBeCloseTo(0.66);
    expect(armourBlock(12)).toBeCloseTo(0.7);
    expect(armourBlock(15)).toBeCloseTo(0.729, 2);
    expect(armourBlock(18)).toBeCloseTo(0.75);
    for (let d = 0; d < 30; d++) expect(armourBlock(d + 1)).toBeGreaterThan(armourBlock(d));
    expect(armourBlock(1000)).toBeLessThan(0.9);
  });

  it('makes a blow land softer in a diamond suit than in a copper one', () => {
    const hitIn = (tier) => {
      const g = new Game({ seed: 1 });
      ['helmet', 'chestplate', 'boots'].forEach((piece, i) => { g.armor.slots[i] = { id: tier + '_' + piece, n: 1 }; });
      const before = g.player.health;
      g.hurt(4);
      return before - g.player.health;
    };
    expect(hitIn('copper')).toBeCloseTo(1.6);
    expect(hitIn('iron')).toBeCloseTo(4 * 0.34);
    expect(hitIn('diamond')).toBeLessThan(hitIn('gold'));
    expect(hitIn('starmetal')).toBeCloseTo(1);
  });
});
