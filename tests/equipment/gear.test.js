import { describe, it, expect } from 'vitest';
import { VITALITY_HEALTH } from '../../src/game/progression/progress.js';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS, ARMOR_SLOTS } from '../../src/game/equipment/items.js';
import { GEAR_UPGRADE_COSTS, gearBonus, sumGearStats, nextGearUpgrade, repairCost } from '../../src/game/equipment/gear.js';

const newGame = () => new Game({ seed: 1 });
const HEAD = ARMOR_SLOTS.indexOf('head'), BODY = ARMOR_SLOTS.indexOf('body'), FEET = ARMOR_SLOTS.indexOf('feet'), BACK = ARMOR_SLOTS.indexOf('back');
const wearOn = (g, slot, id, u) => {
  g.cursor = u === undefined ? { id, n: 1 } : { id, n: 1, u };
  g.clickArmor(slot);
  g.cursor = null;
};

describe('gear rules', () => {
  it('gives every wearable family its fixed stat at its tier', () => {
    const bonus = (id, u) => gearBonus(u === undefined ? { id, n: 1 } : { id, n: 1, u });
    expect(bonus('woven_hat')).toEqual({ stat: 'agility', value: 1 });
    expect(bonus('woven_tunic')).toEqual({ stat: 'agility', value: 1 });
    expect(bonus('woven_boots')).toEqual({ stat: 'agility', value: 1 });
    expect(bonus('leather_cap')).toEqual({ stat: 'agility', value: 2 });
    expect(bonus('leather_tunic')).toEqual({ stat: 'vitality', value: 2 });
    expect(bonus('leather_boots')).toEqual({ stat: 'agility', value: 2 });
    for (const id of ['fur_hat', 'fur_coat', 'fur_boots']) expect(bonus(id)).toEqual({ stat: 'hardiness', value: 2 });
    expect(bonus('diving_mask')).toEqual({ stat: 'endurance', value: 2 });
    for (const id of ['heat_hood', 'heat_suit', 'heat_boots']) expect(bonus(id)).toEqual({ stat: 'endurance', value: 3 });
    expect(bonus('copper_helmet')).toEqual({ stat: 'strength', value: 3 });
    expect(bonus('copper_chestplate')).toEqual({ stat: 'vitality', value: 3 });
    expect(bonus('copper_boots')).toEqual({ stat: 'strength', value: 3 });
    // bags carry things; they do not fight
    for (const [id, def] of Object.entries(ITEMS)) if (def.bag) expect(bonus(id)).toBe(null);
    expect(bonus('iron_sword')).toBe(null);
    expect(gearBonus(null)).toBe(null);
  });

  it('adds exactly the rank to the fixed stat and ignores nonsense ranks', () => {
    expect(gearBonus({ id: 'copper_helmet', n: 1, u: 2 })).toEqual({ stat: 'strength', value: 5 });
    expect(gearBonus({ id: 'woven_hat', n: 1, u: 3 })).toEqual({ stat: 'agility', value: 4 });
    expect(gearBonus({ id: 'woven_hat', n: 1, u: 99 })).toEqual({ stat: 'agility', value: 4 });
    expect(gearBonus({ id: 'woven_hat', n: 1, u: -4 })).toEqual({ stat: 'agility', value: 1 });
    expect(gearBonus({ id: 'woven_hat', n: 1, u: NaN })).toEqual({ stat: 'agility', value: 1 });
    expect(gearBonus({ id: 'woven_hat', n: 1, u: 'x' })).toEqual({ stat: 'agility', value: 1 });
  });

  it('sums worn pieces by stat', () => {
    expect(sumGearStats([{ id: 'copper_helmet', n: 1, u: 2 }, { id: 'copper_chestplate', n: 1 }, { id: 'copper_boots', n: 1 }, { id: 'woven_bag', n: 1 }]))
      .toEqual({ vitality: 3, endurance: 0, hardiness: 0, strength: 8, agility: 0, fortitude: 0, spirit: 0, precision: 0 });
    expect(sumGearStats([null, null, null, null])).toEqual({ vitality: 0, endurance: 0, hardiness: 0, strength: 0, agility: 0, fortitude: 0, spirit: 0, precision: 0 });
  });

  it('prices the three ranks in order and stops at rank 3', () => {
    expect(GEAR_UPGRADE_COSTS).toEqual({
      1: { copper_bar: 1, crystal: 1 },
      2: { iron_bar: 2, golem_core: 1 },
      3: { rimeglass: 1, emberglass: 1, golem_core: 1 },
    });
    expect(nextGearUpgrade({ id: 'woven_hat', n: 1 })).toEqual({ rank: 1, cost: GEAR_UPGRADE_COSTS[1] });
    expect(nextGearUpgrade({ id: 'woven_hat', n: 1, u: 1 })).toEqual({ rank: 2, cost: GEAR_UPGRADE_COSTS[2] });
    expect(nextGearUpgrade({ id: 'woven_hat', n: 1, u: 2 })).toEqual({ rank: 3, cost: GEAR_UPGRADE_COSTS[3] });
    expect(nextGearUpgrade({ id: 'woven_hat', n: 1, u: 3 })).toBe(null);
    expect(nextGearUpgrade({ id: 'woven_bag', n: 1 })).toBe(null);
    expect(nextGearUpgrade(null)).toBe(null);
  });
});

describe('worn gear on the character', () => {
  it('adds gear to base stats without touching the permanent points', () => {
    const g = newGame();
    const base = { ...g.progress.stats }, points = g.progress.statPoints;
    hold(g, 'iron_sword');
    const swing = g.attackPower;
    wearOn(g, HEAD, 'copper_helmet', 2); // +5 strength
    wearOn(g, BODY, 'copper_chestplate'); // +3 vitality
    wearOn(g, FEET, 'leather_boots'); // +2 agility
    wearOn(g, ARMOR_SLOTS.indexOf('arms'), 'copper_gauntlets'); // +3 precision
    expect(g.gearStats).toEqual({ vitality: 3, endurance: 0, hardiness: 0, strength: 5, agility: 2, fortitude: 0, spirit: 0, precision: 3 });
    // the three copper pieces also make the first part of a copper set: +1 strength, kept apart from gear
    expect(g.setStats.strength).toBe(1);
    expect(g.effectiveStats.strength).toBe(base.strength + 5 + 1);
    expect(g.progress.stats).toEqual(base);
    expect(g.progress.statPoints).toBe(points);
    expect(g.maxHealth).toBe(10 + g.progress.pointHealth + (3 + (g.titles.titleStats().vitality ?? 0)) * VITALITY_HEALTH);
    expect(g.attackPower).toBeCloseTo(swing * (1 + (base.strength + 6) * 0.04) / (1 + base.strength * 0.04));
    expect(g.damageScale).toBeCloseTo(1 + (base.strength + 6) * 0.04);
    expect(g.speedScale).toBeCloseTo(1 + (base.agility + 2) * 0.01);
    wearOn(g, HEAD, 'heat_hood'); // +3 endurance instead of strength
    expect(g.maxStamina).toBe(10 + base.endurance + 3);
    wearOn(g, BODY, 'fur_coat'); // +2 hardiness
    expect(g.needsScale).toBeCloseTo(1 - (base.hardiness + 2) * 0.02);
  });

  it('never refills on equip and clamps on removal', () => {
    const g = newGame(), p = g.player;
    p.health = g.maxHealth;
    p.stamina = g.maxStamina;
    const health = p.health, stamina = p.stamina;
    wearOn(g, BODY, 'copper_chestplate', 3); // +6 vitality: 6 more health
    wearOn(g, HEAD, 'heat_hood', 1); // +4 endurance: 4 more energy
    expect(g.maxHealth).toBe(health + 6 * VITALITY_HEALTH);
    expect(g.maxStamina).toBe(stamina + 4);
    expect(p.health).toBe(health);
    expect(p.stamina).toBe(stamina);
    p.health = g.maxHealth;
    p.stamina = g.maxStamina;
    g.clickArmor(BODY); // take the chestplate off
    g.cursor = null;
    g.clickArmor(HEAD);
    expect(p.health).toBe(health);
    expect(p.stamina).toBe(stamina);

    // swapping from the pack clamps too
    g.cursor = null;
    wearOn(g, BODY, 'copper_chestplate', 3);
    p.health = g.maxHealth;
    g.inv.slots[5] = { id: 'woven_tunic', n: 1 };
    expect(g.wear(5)).toBe(true);
    expect(g.inv.slots[5]).toEqual({ id: 'copper_chestplate', n: 1, u: 3 });
    expect(p.health).toBe(health);
  });

  it('upgrades a worn piece one rank at a time for the exact cost', () => {
    const g = newGame();
    wearOn(g, HEAD, 'copper_helmet');
    expect(g.upgradeGear(HEAD)).toBe(false); // nothing to pay with
    expect(g.armor.slots[HEAD].u ?? 0).toBe(0);
    g.inv.add('copper_bar', 1);
    g.inv.add('crystal', 1);
    expect(g.upgradeGear(HEAD)).toBe(true);
    expect(g.armor.slots[HEAD].u).toBe(1);
    expect(g.inv.count('copper_bar') + g.inv.count('crystal')).toBe(0);
    expect(g.upgradeGear(HEAD)).toBe(false); // rank 2 wants iron and a core
    g.inv.add('iron_bar', 2);
    g.inv.add('golem_core', 2);
    expect(g.upgradeGear(HEAD)).toBe(true);
    g.inv.add('rimeglass', 1);
    g.inv.add('emberglass', 1);
    expect(g.upgradeGear(HEAD)).toBe(true);
    expect(g.armor.slots[HEAD].u).toBe(3);
    expect(g.gearStats.strength).toBe(6);
    for (const [id, n] of [['copper_bar', 1], ['crystal', 1], ['iron_bar', 2], ['golem_core', 1], ['rimeglass', 1], ['emberglass', 1]]) g.inv.add(id, n);
    const before = JSON.stringify(g.inv.slots);
    expect(g.upgradeGear(HEAD)).toBe(false); // already at the top
    expect(JSON.stringify(g.inv.slots)).toBe(before);
    expect(g.upgradeGear(FEET)).toBe(false); // nothing worn there
    wearOn(g, BACK, 'woven_bag');
    expect(g.upgradeGear(BACK)).toBe(false); // bags take no upgrade
    expect(g.upgradeGear(99)).toBe(false);
  });

  it('keeps the rank through saving, storage and a dropped pack', () => {
    const g = newGame();
    wearOn(g, HEAD, 'copper_helmet', 2);
    g.inv.slots[12] = { id: 'leather_tunic', n: 1, u: 1 };
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.armor.slots[HEAD]).toEqual({ id: 'copper_helmet', n: 1, u: 2 });
    expect(again.inv.slots[12]).toEqual({ id: 'leather_tunic', n: 1, u: 1 });
    expect(again.gearStats.strength).toBe(5);

    // off the head and into a chest and back
    again.clickArmor(HEAD);
    const piece = again.cursor;
    again.cursor = null;
    again.inv.slots[13] = piece;
    const chest = new (again.inv.constructor)(9);
    again.inv.moveTo(13, chest);
    expect(chest.slots[0]).toEqual({ id: 'copper_helmet', n: 1, u: 2 });
    chest.moveTo(0, again.inv);
    const back = again.inv.slots.findIndex((s) => s?.id === 'copper_helmet');
    expect(again.inv.slots[back].u).toBe(2);
    again.inv.swap(back, 14); // out of the hotbar, which stays with you when you fall

    // a pack left where you fell still holds it
    expect(again.dropPack()).toBe(true);
    const lost = again.world.get(again.player.lost.x, again.player.lost.z);
    expect(lost.items.find((s) => s?.id === 'leather_tunic').u).toBe(1);
    expect(lost.items.find((s) => s?.id === 'copper_helmet').u).toBe(2);
  });
});

describe('physical outfit perks', () => {
  it('adds only the equipped outfit perk beside armor without changing permanent stats', () => {
    const g = newGame();
    const base = { ...g.progress.stats };
    wearOn(g, HEAD, 'copper_helmet', 2); // +5 strength from armor
    g.outfit = { id: 'worldheart_raiment', n: 1 }; // +6 hardiness from outfit

    expect(g.gearStats).toMatchObject({ strength: 5, hardiness: 0 });
    expect(g.outfitStats).toEqual({ vitality: 0, endurance: 0, hardiness: 6, strength: 0, agility: 0, fortitude: 0, spirit: 0, precision: 0 });
    expect(g.effectiveStats.strength).toBe(base.strength + 5);
    expect(g.effectiveStats.hardiness).toBe(base.hardiness + 6);
    expect(g.progress.stats).toEqual(base);
  });

  it('never grants a perk for cosmetic selection alone', () => {
    const g = newGame();
    g.wardrobe.add('skyfire_sovereign');
    expect(g.applyOutfit('skyfire_sovereign')).toBe(false); // characterless legacy worlds cannot apply cosmetics
    expect(g.outfitStats).toEqual({ vitality: 0, endurance: 0, hardiness: 0, strength: 0, agility: 0, fortitude: 0, spirit: 0, precision: 0 });
  });

  it('clamps lowered vitality and endurance without refilling either vital', () => {
    const g = newGame();
    g.inv.slots[0] = { id: 'sunkeeper_vestments', n: 1 }; // +5 vitality
    expect(g.wearOutfit(0)).toBe(true);
    g.player.health = g.maxHealth - 1;
    g.player.stamina = g.maxStamina - 2;
    const health = g.player.health, stamina = g.player.stamina;
    g.inv.slots[1] = { id: 'moonpetal_formal', n: 1 }; // agility replaces vitality
    expect(g.wearOutfit(1)).toBe(true);
    expect(g.player.health).toBe(Math.min(health, g.maxHealth));
    expect(g.player.stamina).toBe(stamina);
  });
});

function hold(g, id) {
  g.inv.slots[0] = { id, n: 1 };
  g.selected = 0;
}

describe('character sheet stat parts', () => {
  it('adds up to Game.effectiveStats with outfit kept apart from armor gear', async () => {
    const { statParts } = await import('../../src/ui/menus/sheet.js');
    const g = newGame();
    wearOn(g, HEAD, 'copper_helmet'); // +3 strength
    g.outfit = { id: 'skyfire_sovereign', n: 1 }; // +6 strength
    const eff = g.effectiveStats, title = g.titles.titleStats();
    for (const id of Object.keys(g.progress.stats)) {
      const parts = statParts(g.progress.stats[id], g.gearStats[id], g.outfitStats[id], g.setStats[id]);
      expect(parts.total + (title[id] ?? 0), id).toBe(eff[id]);
    }
    expect(statParts(g.progress.stats.strength, g.gearStats.strength, g.outfitStats.strength)).toMatchObject({ gear: 3, outfit: 6 });
  });
});

describe('crafting an outfit with a full inventory', () => {
  it('consumes no materials and unlocks no design when the result has no room', async () => {
    const { RECIPES } = await import('../../src/game/equipment/crafting.js');
    const g = newGame();
    for (let i = 0; i < g.inv.slots.length; i++) g.inv.slots[i] = null;
    const fillers = Object.keys(ITEMS).filter((id) => !ITEMS[id].outfit && id !== 'fiber' && id !== 'flower');
    // the materials stay partly in their slots, so crafting frees none
    g.inv.slots[0] = { id: 'fiber', n: 4 };
    g.inv.slots[1] = { id: 'flower', n: 2 };
    for (let i = 2; i < g.capacity; i++) g.inv.slots[i] = { id: fillers[i], n: 1 };
    const before = JSON.stringify(g.inv.slots);
    expect(g.quickCraft(RECIPES.find((r) => r.out === 'foragers_wrap'))).toBe(0);
    expect(JSON.stringify(g.inv.slots)).toBe(before);
    expect(g.wardrobe.has('foragers_wrap')).toBe(false);
    expect(g.craftGrid.slots.some(Boolean)).toBe(false);
  });
});

describe('armor durability and repair', () => {
  it('gives every piece in all 19 gear sets health durability, and leaves bags without uses', async () => {
    const { SET_LIST } = await import('../../src/game/equipment/sets.js');
    for (const set of SET_LIST) {
      for (const id of set.pieces) {
        expect(ITEMS[id].uses, id).toBeGreaterThan(0);
      }
    }
    for (const [id, def] of Object.entries(ITEMS)) {
      if (def.bag) expect(def.uses, id).toBeUndefined();
    }
  });

  it('wears down worn armor on hits, breaks pieces at zero durability, and spares bags', () => {
    const g = newGame();
    let breaks = 0;
    g.on((type) => { if (type === 'break') breaks++; });
    const SHOULDERS = ARMOR_SLOTS.indexOf('shoulders');
    wearOn(g, HEAD, 'copper_helmet');
    wearOn(g, SHOULDERS, 'copper_shoulders');
    wearOn(g, BACK, 'woven_bag');
    g.armor.slots[HEAD].d = 2;
    g.hurt(2);
    expect(g.armor.slots[HEAD].d).toBe(1);
    expect(g.armor.slots[SHOULDERS].d).toBe(ITEMS.copper_shoulders.uses - 1);
    expect(g.armor.slots[BACK].d).toBeUndefined();

    // next hit breaks the helmet while keeping the shoulders and bag intact
    g.hurt(2);
    expect(g.armor.slots[HEAD]).toBe(null);
    expect(g.armor.slots[SHOULDERS].d).toBe(ITEMS.copper_shoulders.uses - 2);
    expect(g.armor.slots[BACK]).toEqual({ id: 'woven_bag', n: 1 });
    expect(breaks).toBe(1);
  });

  it('repairs damaged armor for fiber on low tiers and a repair kit on higher tiers', () => {
    const g = newGame();
    wearOn(g, HEAD, 'woven_hat');
    wearOn(g, BODY, 'copper_chestplate');
    expect(repairCost(g.armor.slots[HEAD])).toBe(null);
    expect(g.repairGear(HEAD)).toBe(false);

    g.armor.slots[HEAD].d = 40;
    g.armor.slots[BODY].d = 100;
    expect(repairCost(g.armor.slots[HEAD])).toEqual({ fiber: 2 });
    expect(repairCost(g.armor.slots[BODY])).toEqual({ repair_kit: 1 });

    expect(g.repairGear(HEAD)).toBe(false); // missing fiber
    g.inv.add('fiber', 2);
    expect(g.repairGear(HEAD)).toBe(true);
    expect(g.armor.slots[HEAD].d).toBe(ITEMS.woven_hat.uses);
    expect(g.inv.count('fiber')).toBe(0);

    expect(g.repairGear(BODY)).toBe(false); // missing repair_kit
    g.inv.add('repair_kit', 1);
    expect(g.repairGear(BODY)).toBe(true);
    expect(g.armor.slots[BODY].d).toBe(ITEMS.copper_chestplate.uses);
    expect(g.inv.count('repair_kit')).toBe(0);
  });

  it('quick-equips an armor set from the pack, swapping worn pieces and preferring higher rank', async () => {
    const { SETS } = await import('../../src/game/equipment/sets.js');
    const g = newGame();
    const SHOULDERS = ARMOR_SLOTS.indexOf('shoulders');
    wearOn(g, HEAD, 'woven_hat', 1);
    wearOn(g, BODY, 'copper_chestplate', 2);
    wearOn(g, BACK, 'woven_bag');

    g.inv.slots.fill(null);
    // Put all 6 copper pieces in the pack (plus an un-upgraded copper_chestplate duplicate that shouldn't downgrade +2)
    SETS.copper.pieces.forEach((id, idx) => { g.inv.slots[idx] = { id, n: 1 }; });
    g.inv.slots[6] = { id: 'copper_helmet', n: 1, u: 1 }; // higher rank than plain copper_helmet at slot 0

    expect(g.equipSet('copper')).toBe(true);
    expect(g.armor.slots[HEAD]).toEqual({ id: 'copper_helmet', n: 1, u: 1 });
    expect(g.armor.slots[BODY]).toEqual({ id: 'copper_chestplate', n: 1, u: 2 }); // kept the +2 worn chestplate
    expect(g.armor.slots[SHOULDERS].id).toBe('copper_shoulders');
    expect(g.armor.slots[BACK]).toEqual({ id: 'woven_bag', n: 1 });
    expect(g.inv.slots[6]).toEqual({ id: 'woven_hat', n: 1, u: 1 });
    expect(g.setProgress.find((s) => s.id === 'copper')).toMatchObject({ count: 6, complete: true });
    expect(g.equipSet('copper')).toBe(false); // nothing better left in the pack
  });

  it('registers Guild rank armor for recrafting and quick-equip once received, and persists across saves', async () => {
    const { RECIPES, ingredients } = await import('../../src/game/equipment/crafting.js');
    const { rankSetPieces } = await import('../../src/game/equipment/armour.js');
    const g = newGame();
    const toasts = [];
    g.on((type, d) => { if (type === 'toast') toasts.push(d.text); });

    // Place a workbench next to the player so station checks succeed
    const wx = Math.floor(g.player.x) + 1, wz = Math.floor(g.player.z);
    g.world.setAt(wx, wz, 0, { t: 'workbench', placed: true });

    const helmRecipe = RECIPES.find((r) => r.out === 'rank_e_helm');
    expect(helmRecipe).toBeTruthy();
    for (const [id, n] of Object.entries(ingredients(helmRecipe))) g.inv.add(id, n * 2);

    // Locked before receiving any Rank E piece
    expect(g.knowsRecipe(helmRecipe)).toBe(false);
    expect(g.canMake(helmRecipe)).toBe(false);
    expect(g.quickCraft(helmRecipe)).toBe(0);

    // Receiving Rank E armor registers the entire Fledgling set once
    for (const id of rankSetPieces('E')) g.give(id, 1);
    expect(g.unlockedRankArmor.has('E')).toBe(true);
    expect(toasts.filter((t) => t === 'Armor recipe registered: Fledgling set (Rank E)')).toHaveLength(1);
    expect(g.knowsRecipe(helmRecipe)).toBe(true);
    expect(g.canMake(helmRecipe)).toBe(true);

    // Quick-equip equips all 6 Fledgling pieces directly from the pack
    expect(g.equipSet('fledgling')).toBe(true);
    expect(g.setProgress.find((s) => s.id === 'fledgling')).toMatchObject({ count: 6, complete: true });

    // Simulate losing/breaking the helm and recrafting it at the workbench
    g.armor.slots[HEAD] = null;
    expect(g.quickCraft(helmRecipe)).toBe(1);
    expect(g.inv.count('rank_e_helm')).toBe(1);
    expect(g.equipSet('fledgling')).toBe(true);
    expect(g.armor.slots[HEAD].id).toBe('rank_e_helm');

    // Save/load round-trip preserves unlockedRankArmor even if the armor is later lost
    g.armor.slots.fill(null);
    g.inv.slots.fill(null);
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(saved.unlockedRankArmor).toEqual(['E']);
    const reloaded = new Game(saved);
    expect(reloaded.unlockedRankArmor.has('E')).toBe(true);
    expect(reloaded.knowsRecipe(helmRecipe)).toBe(true);

    // Legacy saves without unlockedRankArmor retroactively unlock earned guild rank sets
    const legacy = JSON.parse(JSON.stringify(g.serialize()));
    delete legacy.unlockedRankArmor;
    legacy.journal.items = [];
    legacy.guild.rank = 'C';
    const migrated = new Game(legacy);
    expect([...migrated.unlockedRankArmor]).toEqual(['E', 'D', 'C']);
    expect(migrated.knowsRecipe(RECIPES.find((r) => r.out === 'rank_c_cuirass'))).toBe(true);
    expect(migrated.knowsRecipe(RECIPES.find((r) => r.out === 'rank_b_cuirass'))).toBe(false);
  });
});
