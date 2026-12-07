// Fixes for bugs an audit found on 2026-12-04: dodge past its cap, titles that left health above
// its maximum, gathering into a full pack that threw the drop away, and tool upgrades that lost
// their enchantment and wear.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS, ARMOR_SLOTS } from '../../src/game/equipment/items.js';
import { RECIPES } from '../../src/game/equipment/crafting.js';
import { fits } from '../../src/game/equipment/enhance.js';
import { MOD_LIMITS, EX_LIMITS } from '../../src/game/progression/skilltree.js';
import { rankPieceId, RANK_SET } from '../../src/game/equipment/armour.js';
import { TITLES } from '../../src/game/progression/titles.js';

// A game on flat hand-made ground at height 0 (as in seats.test.js).
function flatWorld() {
  const g = new Game({ seed: 1 });
  const made = new Map();
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) {
      const changed = g.gen.ground.get(key);
      made.set(key, (t = { h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null }));
      if (changed) Object.assign(t, { h0: t.h, slabs0: t.slabs, ...changed });
    }
    return t;
  };
  g.gen.setGround = (x, z, ground) => {
    if (ground) g.gen.ground.set(x + ',' + z, ground);
    else g.gen.ground.delete(x + ',' + z);
    made.delete(x + ',' + z);
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0 });
  return g;
}
const top = (x, z, h) => ({ x, z, y: h - 0.5, face: 'top', ox: x, oz: z, oy: h });
// every slot but the first (the hand) taken by something that does not stack
const fillPack = (g) => {
  for (let i = 1; i < g.inv.limit; i++) g.inv.slots[i] = { id: 'iron_sword', n: 1 };
};
const hold = (g, item) => {
  g.inv.slots[0] = item;
  g.selected = 0;
};

describe('dodge', () => {
  // Agility at its cap, every dodge node in the tree, the Nightbloom outfit and an Astral ward rune on
  // the outfit and on all six armour pieces: well over 100% before the cap took it all in.
  function everyDodge(limitless = false) {
    const g = new Game({ seed: 3 });
    g.progress.stats.agility = 60;
    for (const [id, r] of [['evasion', 5], ['untouchable', 5], ['horizon', 1], ['shadowstep', 1], ['skirmisher', 5]]) g.progress.ranks.set(id, r);
    if (limitless) g.progress.ranks.set('ex_limitless', 1);
    g.progress._mods = null;
    g.outfit = { id: 'nightbloom_ensemble', n: 1, e: 'starlight' };
    for (const end of ['helm', 'pauldrons', 'cuirass', 'vambraces', 'greaves', 'sabatons']) {
      const id = rankPieceId(RANK_SET.A, end);
      expect(fits('starlight', ITEMS[id])).toBe(true);
      g.armor.slots[ARMOR_SLOTS.indexOf(ITEMS[id].armor)] = { id, n: 1, e: 'starlight' };
    }
    return g;
  }

  it('stays within its limit with every rune, the outfit and the tree', () => {
    const g = everyDodge();
    expect(g.effectValue('dodge')).toBeGreaterThan(MOD_LIMITS.dodge); // the runes and outfit alone pass it
    expect(g.dodgeChance).toBeLessThanOrEqual(MOD_LIMITS.dodge);
    expect(g.dodgeChance).toBeCloseTo(MOD_LIMITS.dodge, 6);
  });

  it('stays within the higher limit Limitless gives', () => {
    const g = everyDodge(true);
    expect(g.progress.lifted).toBe(true);
    expect(g.dodgeChance).toBeLessThanOrEqual(EX_LIMITS.dodge);
    expect(g.dodgeChance).toBeCloseTo(EX_LIMITS.dodge, 6);
  });

  it('still counts an outfit or rune below the limit', () => {
    const g = new Game({ seed: 3 });
    g.outfit = { id: 'nightbloom_ensemble', n: 1 }; // +18% dodge, and Agility of its own
    expect(g.dodgeChance).toBeCloseTo(g.effectiveStats.agility * 0.0025 + g.mod('dodge') + 0.18, 6);
    expect(g.dodgeChance).toBeLessThan(MOD_LIMITS.dodge);
  });
});

describe('titles and vitals', () => {
  it('bring health, energy and mana down to the new maximum when a title comes off', () => {
    const g = new Game({ seed: 4 });
    expect(TITLES.guild_ex.stats.vitality).toBeGreaterThan(0);
    g.titles.unlock('guild_ex');
    g.titles.equip('guild_ex');
    const raised = g.maxHealth;
    g.player.health = raised;
    g.player.mana = g.maxMana;
    g.titles.unequip('guild_ex');
    expect(g.maxHealth).toBeLessThan(raised);
    expect(g.player.health).toBe(g.maxHealth);
    expect(g.player.mana).toBeLessThanOrEqual(g.maxMana);
  });

  it('clamp after unequipping them all and after Equip all drops one', () => {
    const g = new Game({ seed: 4 });
    g.titles.unlock('guild_ex');
    g.titles.equip('guild_ex');
    g.player.health = g.maxHealth;
    g.titles.unequipAll();
    expect(g.player.health).toBe(g.maxHealth);

    g.titles.equip('guild_ex');
    g.player.health = g.maxHealth;
    g.titles.equipAll(0); // no room for any title: the Vitality goes
    expect(g.titles.equipped.size).toBe(0);
    expect(g.player.health).toBe(g.maxHealth);
  });

  it('leave health alone when a title goes on', () => {
    const g = new Game({ seed: 4 });
    g.titles.unlock('guild_ex');
    const before = g.player.health;
    g.titles.equip('guild_ex');
    expect(g.player.health).toBe(before);
  });
});

describe('gathering into a full pack', () => {
  it('refuses to mine a block that would not fit, and leaves the ground as it was', () => {
    const g = flatWorld();
    hold(g, { id: 'stone_pickaxe', n: 1 });
    fillPack(g);
    const block = top(1, 0, 0);
    expect(g.mineProblem(block)).toBe('Make room in your pack first');
    for (let i = 0; i < 20; i++) expect(g.mineBlock(block)).toBe(false);
    expect(g.gen.tile(1, 0).h).toBe(0);

    g.inv.slots[5] = null;
    expect(g.mineProblem(block)).toBe(null);
    let dug = false;
    for (let i = 0; i < 20 && !dug; i++) dug = g.mineBlock(block);
    expect(dug).toBe(true);
    expect(g.inv.count('dirt')).toBeGreaterThan(0);
  });

  it('mines a block that tops up a stack already in the pack', () => {
    const g = flatWorld();
    hold(g, { id: 'stone_pickaxe', n: 1 });
    fillPack(g);
    g.inv.slots[5] = { id: 'dirt', n: 3 };
    expect(g.mineProblem(top(1, 0, 0))).toBe(null);
  });

  it('leaves a tree standing on its last blow until there is room for the wood', () => {
    const g = flatWorld();
    g.world.set(1, 0, { t: 'tree_red' });
    hold(g, { id: 'stone_axe', n: 1 });
    fillPack(g);
    const toasts = [];
    g.on((type, data) => type === 'toast' && toasts.push(data.text));
    for (let i = 0; i < 12; i++) g.primary(1, 0);
    expect(g.world.get(1, 0)?.t).toBe('tree_red');
    expect(g.inv.count('wood')).toBe(0);
    expect(toasts).toContain('Make room in your pack first');

    for (const i of [5, 6]) g.inv.slots[i] = null; // the wood, and a stick if one comes
    g.primary(1, 0);
    expect(g.world.get(1, 0)).toBe(null);
    expect(g.inv.count('wood')).toBeGreaterThanOrEqual(3);
  });

  it('does not wear the axe on a last blow the full pack refuses', () => {
    const g = flatWorld();
    g.world.set(1, 0, { t: 'tree_red' });
    hold(g, { id: 'stone_axe', n: 1 });
    fillPack(g);
    for (let i = 0; i < 12; i++) g.primary(1, 0); // down to the last blow, then refused
    const usesLeft = g.held.d;
    expect(usesLeft).toBeLessThan(ITEMS.stone_axe.uses); // the blows that landed did wear it
    for (let i = 0; i < 5; i++) g.primary(1, 0);
    expect(g.world.get(1, 0)?.t).toBe('tree_red');
    expect(g.held.d).toBe(usesLeft);
  });

  it('does not pick a berry bush bare when the berries have nowhere to go', () => {
    const g = flatWorld();
    g.world.set(1, 0, { t: 'bush' });
    hold(g, { id: 'iron_sword', n: 1 }); // berries are picked by hand whatever it holds, bar an axe
    fillPack(g);
    g.primary(1, 0);
    expect(g.world.get(1, 0)?.t).toBe('bush');
    g.inv.slots[5] = null;
    g.primary(1, 0);
    expect(g.world.get(1, 0)?.t).toBe('bush_bare');
    expect(g.inv.count('berries')).toBeGreaterThanOrEqual(2);
  });

  it('leaves a roof up until there is room for it', () => {
    const g = flatWorld();
    g.world.setRoof(1, 0, 'roof', 0);
    hold(g, { id: 'slate_roof', n: 1 }); // a roof in hand lifts a roof
    fillPack(g);
    g.primary(1, 0);
    expect(g.world.getRoof(1, 0, 0)).toBe('roof');
    g.inv.slots[5] = null;
    g.primary(1, 0);
    expect(g.world.getRoof(1, 0, 0)).toBe(null);
    expect(g.inv.count('roof')).toBe(1);
  });

  it('leaves a floor down until there is room for it', () => {
    const g = flatWorld();
    g.world.setFloor(1, 0, 'wood_floor', 0);
    hold(g, { id: 'iron_sword', n: 1 });
    fillPack(g);
    g.primary(1, 0);
    expect(g.world.getFloor(1, 0, 0)).toBe('wood_floor');
    g.inv.slots[5] = null;
    g.primary(1, 0);
    expect(g.world.getFloor(1, 0, 0)).toBe(null);
    expect(g.inv.count('plank_block')).toBe(1);
  });

  it('keeps upstairs floors, roofs and pieces in place while the pack is full', () => {
    const g = flatWorld();
    g.world.setFloor(1, 0, 'wood_floor', 1);
    g.world.setRoof(2, 0, 'roof', 1);
    g.world.setAt(3, 0, 1, { t: 'window', placed: true });
    hold(g, { id: 'iron_sword', n: 1 });
    fillPack(g);
    for (let i = 0; i < 4; i++) for (const x of [1, 2, 3]) g.primary(x, 0, null, 1);
    expect(g.world.getFloor(1, 0, 1)).toBe('wood_floor');
    expect(g.world.getRoof(2, 0, 1)).toBe('roof');
    expect(g.world.getAt(3, 0, 1)?.t).toBe('window');

    for (const i of [5, 6, 7]) g.inv.slots[i] = null;
    for (const x of [1, 2, 3]) g.primary(x, 0, null, 1);
    expect(g.world.getFloor(1, 0, 1)).toBe(null);
    expect(g.world.getRoof(2, 0, 1)).toBe(null);
    expect(g.world.getAt(3, 0, 1)).toBe(null);
    expect(['plank_block', 'roof', 'window'].map((id) => g.inv.count(id))).toEqual([1, 1, 1]);
  });

  it('leaves a ripe crop in the field until the harvest has room', () => {
    const g = flatWorld();
    g.world.set(1, 0, { t: 'soil', wet: true, crop: 3, species: 'wheat', placed: true });
    hold(g, { id: 'iron_sword', n: 1 });
    fillPack(g);
    const toasts = [];
    g.on((type, data) => type === 'toast' && toasts.push(data.text));
    g.primary(1, 0);
    expect(g.world.get(1, 0)).toMatchObject({ t: 'soil', crop: 3 });
    expect(toasts).toContain('Make room in your pack first');

    for (const i of [5, 6]) g.inv.slots[i] = null; // the wheat and the seeds
    g.primary(1, 0);
    expect(g.world.get(1, 0)).toMatchObject({ t: 'soil', crop: -1 });
    expect(g.inv.count('wheat')).toBeGreaterThanOrEqual(1);
    expect(g.inv.count('seeds')).toBeGreaterThanOrEqual(1);
  });
});

describe('weapon smashes and relic sweeps into a full pack', () => {
  afterEach(() => vi.restoreAllMocks());

  it('leaves a tree or a placed piece standing when a weapon smash would lose its drop', () => {
    const g = flatWorld();
    g.world.set(1, 0, { t: 'tree_red' });
    g.world.set(2, 0, { t: 'window', placed: true });
    hold(g, { id: 'iron_sword', n: 1 });
    fillPack(g);
    for (let i = 0; i < 12; i++) {
      g.primary(1, 0);
      g.primary(2, 0);
    }
    expect(g.world.get(1, 0)?.t).toBe('tree_red');
    expect(g.world.get(2, 0)?.t).toBe('window');

    for (const i of [5, 6, 7]) g.inv.slots[i] = null; // the window, the wood and a stick if one comes
    for (let i = 0; i < 12; i++) {
      g.primary(1, 0);
      g.primary(2, 0);
    }
    expect(g.world.get(1, 0)).toBe(null);
    expect(g.world.get(2, 0)).toBe(null);
    expect(g.inv.count('window')).toBe(1);
    expect(g.inv.count('wood')).toBeGreaterThanOrEqual(3);
  });

  it('fells only the trees round the World-Feller whose wood has room, and leaves the rest', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // every tree gives its most: 4 wood and a stick
    const g = flatWorld();
    for (const [x, z] of [[3, 0], [2, 0], [4, 0], [3, 1]]) g.world.set(x, z, { t: 'tree_red' });
    hold(g, { id: 'world_feller', n: 1 });
    fillPack(g);
    g.inv.slots[5] = { id: 'wood', n: 94 }; // room for the felled tree's wood, and no more
    g.inv.slots[6] = { id: 'stick', n: 98 };
    const toasts = [];
    g.on((type, data) => type === 'toast' && toasts.push(data.text));
    g.primary(3, 0);
    expect(g.world.get(3, 0)).toBe(null);
    for (const [x, z] of [[2, 0], [4, 0], [3, 1]]) expect(g.world.get(x, z)?.t).toBe('tree_red');
    expect(g.inv.count('wood')).toBe(98);
    expect(toasts).toContain('Your pack is full: 3 were left as they were');

    g.inv.slots[7] = g.inv.slots[8] = null; // room again: the trees left standing can still be felled
    g.primary(2, 0); // its sweep reaches the other two
    for (const [x, z] of [[2, 0], [4, 0], [3, 1]]) expect(g.world.get(x, z)).toBe(null);
    expect(g.inv.count('wood')).toBe(98 + 3 * 4);
  });

  it('harvests only the crops round the scythe that have room, and leaves the rest ripe', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // every crop gives 2 wheat and 2 seeds
    const g = flatWorld();
    for (const x of [1, 2, 3]) g.world.set(x, 0, { t: 'soil', wet: true, crop: 3, species: 'wheat', placed: true });
    hold(g, { id: 'harvest_scythe', n: 1 });
    fillPack(g);
    g.inv.slots[5] = { id: 'wheat', n: 97 };
    g.inv.slots[6] = { id: 'seeds', n: 97 };
    g.primary(2, 0);
    expect(g.world.get(2, 0)).toMatchObject({ crop: -1 });
    expect(g.world.get(1, 0)).toMatchObject({ crop: 3 });
    expect(g.world.get(3, 0)).toMatchObject({ crop: 3 });
    expect(g.inv.count('wheat')).toBe(99);
  });
});

describe('upgrading a tool', () => {
  const recipe = RECIPES.find((r) => r.out === 'rime_pickaxe');
  const upgradeWorld = () => {
    const g = new Game({ seed: 5 });
    g.stationsNear = () => new Set(['workbench']);
    return g;
  };

  it('keeps the enchantment and the share of wear of the tool it was made from', () => {
    expect(recipe.shapeless).toContain('iron_pickaxe');
    expect(fits('swift', ITEMS.rime_pickaxe)).toBe(true);
    const g = upgradeWorld();
    const half = ITEMS.iron_pickaxe.uses / 2;
    hold(g, { id: 'iron_pickaxe', n: 1, e: 'swift', d: half });
    g.inv.add('rimeglass', 3);
    expect(g.quickCraft(recipe)).toBe(1);
    const made = g.inv.slots.find((s) => s?.id === 'rime_pickaxe');
    expect(made).toMatchObject({ n: 1, e: 'swift', d: ITEMS.rime_pickaxe.uses / 2 });
    expect(g.inv.count('iron_pickaxe')).toBe(0);
    expect(g.inv.count('rimeglass')).toBe(0);
  });

  it('upgrades the one in hand when the pack holds another', () => {
    const g = upgradeWorld();
    g.inv.slots[4] = { id: 'iron_pickaxe', n: 1 };
    hold(g, { id: 'iron_pickaxe', n: 1, e: 'lasting', d: 100 });
    g.inv.add('rimeglass', 3);
    g.quickCraft(recipe);
    expect(g.inv.slots[4]).toEqual({ id: 'iron_pickaxe', n: 1 });
    expect(g.inv.slots.find((s) => s?.id === 'rime_pickaxe')).toMatchObject({ e: 'lasting', d: Math.round((100 / ITEMS.iron_pickaxe.uses) * ITEMS.rime_pickaxe.uses) });
  });

  it('gives a fresh, plain tool from a fresh, plain one', () => {
    const g = upgradeWorld();
    hold(g, { id: 'iron_pickaxe', n: 1 });
    g.inv.add('rimeglass', 3);
    g.quickCraft(recipe);
    expect(g.inv.slots.find((s) => s?.id === 'rime_pickaxe')).toEqual({ id: 'rime_pickaxe', n: 1 });
  });

  it('keeps them when the grid is laid by hand and the result taken onto the cursor', () => {
    const g = upgradeWorld();
    g.craftGrid.slots[0] = { id: 'iron_pickaxe', n: 1, e: 'swift', d: 50 };
    for (const i of [1, 2, 3]) g.craftGrid.slots[i] = { id: 'rimeglass', n: 1 };
    g.clickOutput();
    expect(g.cursor).toMatchObject({ id: 'rime_pickaxe', n: 1, e: 'swift', d: Math.round((50 / ITEMS.iron_pickaxe.uses) * ITEMS.rime_pickaxe.uses) });
    expect(g.craftGrid.slots.every((s) => !s)).toBe(true);
  });

  it('puts an enchanted tool back as it was when the grid is cleared', () => {
    const g = upgradeWorld();
    hold(g, { id: 'iron_pickaxe', n: 1, e: 'swift', d: 50 });
    g.fillRecipe(recipe); // no rimeglass: nothing is laid out
    g.inv.add('rimeglass', 3);
    g.fillRecipe(recipe);
    expect(g.craftGrid.slots.find((s) => s?.id === 'iron_pickaxe')).toMatchObject({ e: 'swift', d: 50 });
    g.clearGrid();
    expect(g.inv.slots.find((s) => s?.id === 'iron_pickaxe')).toMatchObject({ e: 'swift', d: 50 });
  });
});
