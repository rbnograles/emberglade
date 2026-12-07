import { describe, it, expect } from 'vitest';
import { MATERIALS, materialAt, hitsFor } from '../../src/world/terrain/blocks.js';
import { ITEMS, ARMOR_SLOTS, armourBlock, ARMOUR_HALF, ARMOUR_MOST } from '../../src/game/equipment/items.js';
import { RECIPES } from '../../src/game/equipment/crafting.js';
import { Game, VEHICLES, UPGRADES } from '../../src/game/simulation/game.js';
import { ENHANCEMENTS, fits } from '../../src/game/equipment/enhance.js';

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

  it('keep coal and copper as common near the top as the ores that are not yet deep enough would leave room for', () => {
    // between 4 and 8 down only coal and copper can turn up: every block of ore there is one of them,
    // and ore is as common there as anywhere at that depth
    const shallow = found(4, 8), ores = (shallow.coal ?? 0) + (shallow.copper ?? 0);
    const blocks = Object.values(shallow).reduce((a, b) => a + b, 0);
    expect(Object.keys(shallow).sort()).toEqual(['coal', 'copper', 'earth', 'stone'].filter((m) => shallow[m]).sort());
    expect(ores / blocks).toBeGreaterThan(0.04); // the chance of any ore here is about 0.025 + depth * 0.004
    expect(shallow.coal).toBeGreaterThan(shallow.copper);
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
  it('stops a share that grows with every point, and never all of a blow', () => {
    expect(armourBlock(0)).toBe(0);
    expect(armourBlock(ARMOUR_HALF)).toBeCloseTo(0.5); // this many points stop half
    expect(armourBlock(6)).toBeCloseTo(1 / 3); // a copper helmet, chestplate and boots
    expect(armourBlock(16)).toBeCloseTo(16 / 28); // a full iron suit
    for (let d = 0; d < 80; d++) expect(armourBlock(d + 1)).toBeGreaterThan(armourBlock(d));
    // every point adds the same toughness: what a blow takes of you shrinks as 1 / (1 + points / ARMOUR_HALF)
    expect(1 / (1 - armourBlock(24))).toBeCloseTo(1 + 24 / ARMOUR_HALF);
    expect(armourBlock(1000)).toBe(ARMOUR_MOST);
  });

  it('makes a blow land softer in a diamond suit than in a copper one', () => {
    // head, body and feet; with `whole`, the gauntlets, greaves and shoulder plates as well (slots 4, 5, 6)
    const hitIn = (tier, whole = true) => {
      const g = new Game({ seed: 1 });
      ['helmet', 'chestplate', 'boots', null, 'gauntlets', 'greaves', 'shoulders'].forEach((piece, i) => {
        if (piece && (whole || i < 3)) g.armor.slots[i] = { id: tier + '_' + piece, n: 1 };
      });
      const before = g.player.health;
      g.hurt(4);
      return before - g.player.health;
    };
    expect(hitIn('copper', false)).toBeCloseTo(4 * (1 - armourBlock(6)));
    expect(hitIn('copper')).toBeLessThan(4 * (1 - armourBlock(6)));
    // a full iron, diamond or starmetal suit also brings its set's armor: +1, +2 and +1; and any
    // piece with Fortitude (its tier in points, 0.2% each) turns a little more aside
    const fortitude = (tier) => 1 - ['helmet', 'chestplate', 'boots', 'gauntlets', 'greaves', 'shoulders']
      .reduce((sum, p) => sum + (ITEMS[tier + '_' + p].stat === 'fortitude' ? ITEMS[tier + '_' + p].tier : 0), 0) * 0.002;
    expect(hitIn('iron')).toBeCloseTo(4 * (1 - armourBlock(16 + 1)) * fortitude('iron'));
    expect(hitIn('diamond')).toBeLessThan(hitIn('gold'));
    expect(hitIn('starmetal')).toBeCloseTo(4 * (1 - armourBlock(34 + 1)) * fortitude('starmetal'));
  });
});

describe('enhancing armour and clothing', () => {
  const holding = (id, stock) => {
    const g = new Game({ seed: 1 });
    g.inv.slots.fill(null);
    g.inv.slots[0] = { id, n: 1 };
    g.selected = 0;
    for (const [item, n] of Object.entries(stock)) g.inv.add(item, n);
    return g;
  };

  it('fits pieces worn on head, body and feet, and nothing else', () => {
    for (const id of ['plated', 'studded', 'furred', 'cooled', 'fleet']) {
      expect(fits(id, ITEMS.iron_helmet), id).toBe(true);
      expect(fits(id, ITEMS.diamond_boots), id).toBe(true);
      expect(fits(id, ITEMS.iron_sword), id).toBe(false);
      expect(fits(id, ITEMS.iron_pickaxe), id).toBe(false);
      for (const item of Object.keys(ENHANCEMENTS[id].cost)) expect(ITEMS[item], item).toBeTruthy();
    }
    const bag = Object.values(ITEMS).find((d) => d.armor === 'back');
    if (bag) expect(fits('plated', bag)).toBe(false);
    // what goes on tools still does not go on armour, except Golem core (lasting) which slows wear on both
    expect(fits('swift', ITEMS.iron_helmet)).toBe(false);
    expect(fits('swift', ITEMS.iron_pickaxe)).toBe(true);
    expect(fits('lasting', ITEMS.iron_helmet)).toBe(true);
    expect(fits('lasting', ITEMS.woven_bag)).toBe(false);
  });

  it('works into the piece in hand for its cost, and counts once it is worn', () => {
    const g = holding('iron_chestplate', { diamond: 2, leather: 1 });
    expect(g.enhance('studded')).toBe(true);
    expect(g.inv.count('diamond')).toBe(0);
    expect(g.inv.slots[0].e).toBe('studded');
    expect(g.enhance('studded')).toBe(false); // it already has that
    const bare = g.defense;
    g.armor.slots[ARMOR_SLOTS.indexOf('body')] = g.inv.slots[0];
    g.inv.slots[0] = null;
    expect(g.defense).toBe(bare + ITEMS.iron_chestplate.def + 2);
  });

  it('will not go on a tool, and costs nothing when it does not take', () => {
    const g = holding('iron_pickaxe', { golem_core: 1, iron_bar: 1 });
    expect(g.enhance('plated')).toBe(false);
    expect(g.inv.count('golem_core')).toBe(1);
  });

  it('adds warmth, coolness and speed piece by piece', () => {
    const g = new Game({ seed: 1 });
    g.armor.slots.fill(null);
    expect(g.gearSpeed).toBe(1);
    g.armor.slots[0] = { id: 'iron_helmet', n: 1, e: 'fleet' };
    g.armor.slots[1] = { id: 'iron_chestplate', n: 1, e: 'fleet' };
    expect(g.gearSpeed).toBeCloseTo(1.1);
    expect(g.gear('warm')).toBe(0);
    g.armor.slots[2] = { id: 'iron_boots', n: 1, e: 'furred' };
    expect(g.gear('warm')).toBe(1);
    g.armor.slots[2].e = 'cooled';
    expect(g.gear('warm')).toBe(0);
    expect(g.gear('cool')).toBe(1);
  });
});

describe('better vehicle parts', () => {
  const beside = (kind, extra = {}) => {
    const g = new Game({ seed: 1 });
    const p = g.player;
    const v = { id: 50, kind, x: p.x + 1, z: p.z, y: p.y, dir: 0, ...extra };
    g.vehicles.length = 0;
    g.vehicles.push(v);
    g.inv.slots.fill(null);
    g.selected = 0;
    return [g, v];
  };
  const hold = (g, id) => { g.inv.slots[0] = { id, n: 1 }; };

  it('are real things with recipes', () => {
    const made = new Set(RECIPES.map((r) => r.out));
    for (const id of Object.keys(UPGRADES)) {
      expect(ITEMS[id], id).toBeTruthy();
      expect(made.has(id), 'recipe for ' + id).toBe(true);
    }
  });

  it('running gear makes a finished vehicle faster, and a better set gives the old one back', () => {
    const [g, v] = beside('trail_cart');
    expect(g.vehicleSpeed(v)).toBe(VEHICLES.trail_cart.speed);
    hold(g, 'silver_drive');
    expect(g.upgradeVehicle()).toBe(true);
    expect(g.inv.slots[0]).toBe(null);
    expect(g.vehicleSpeed(v)).toBeCloseTo(VEHICLES.trail_cart.speed * 1.15);
    hold(g, 'silver_drive');
    expect(g.upgradeVehicle()).toBe(false); // it already has that
    expect(g.inv.count('silver_drive')).toBe(1);
    g.inv.slots.fill(null);
    hold(g, 'starmetal_drive');
    expect(g.upgradeVehicle()).toBe(true);
    expect(g.vehicleSpeed(v)).toBeCloseTo(VEHICLES.trail_cart.speed * 1.5);
    expect(g.inv.count('silver_drive')).toBe(1);
    expect(g.inv.count('starmetal_drive')).toBe(0);
  });

  it('plating takes some of every blow for the rider, on top of what the vehicle does', () => {
    const [g, v] = beside('trail_cart');
    expect(g.vehicleArmor).toBe(0); // not riding
    hold(g, 'diamond_plating');
    expect(g.upgradeVehicle()).toBe(true);
    g.player.riding = v.id;
    expect(g.vehicleArmor).toBeCloseTo(VEHICLES.trail_cart.protect + 0.3);
    g.armor.slots.fill(null);
    const before = g.player.health;
    g.hurt(4);
    expect(before - g.player.health).toBeCloseTo(4 * (1 - g.vehicleArmor) * (1 - armourBlock(g.defense)));
    const [g2, tank] = beside('tank', { plate: 'diamond_plating' });
    g2.player.riding = tank.id;
    expect(g2.vehicleArmor).toBeLessThanOrEqual(0.9);
    expect(g2.vehicleArmor).toBeGreaterThan(VEHICLES.tank.protect);
  });

  it('will not go on a half-built vehicle, and nothing but an upgrade fits', () => {
    const [g, v] = beside('trail_cart', { stage: 1 });
    hold(g, 'gold_drive');
    expect(g.upgradeVehicle()).toBe(false);
    expect(g.inv.count('gold_drive')).toBe(1);
    delete v.stage;
    hold(g, 'iron_bar');
    expect(g.upgradeVehicle()).toBe(false);
    expect(v.drive).toBeUndefined();
  });

  it('stay with the vehicle when it is picked up and set down again, and last through a save', () => {
    const [g, v] = beside('trail_cart', { drive: 'gold_drive', plate: 'diamond_plating' });
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.vehicles[0].drive).toBe('gold_drive');
    expect(again.vehicles[0].plate).toBe('diamond_plating');
    expect(g.pickupVehicle(v)).toBe(true);
    expect(g.inv.count('trail_cart')).toBe(1);
    const carried = g.inv.slots.find((s) => s?.id === 'trail_cart');
    expect(carried.drive).toBe('gold_drive');
    expect(carried.plate).toBe('diamond_plating');
  });
});
