import { describe, it, expect } from 'vitest';
import { Game, VEHICLES } from '../../src/game/simulation/game.js';
import { VEHICLES as RULES, FUEL_PER_CANISTER, normalizeVehicle, fuelCost, vehicleCondition, footprintDistance } from '../../src/game/simulation/vehicle-rules.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES, ingredients } from '../../src/game/equipment/crafting.js';
import { WATER_Y } from '../../src/world/generation/worldgen.js';

// A game on hand-made ground: flat at height 0 except where `tiles` (a map, or a function of x and z) says otherwise.
function flatWorld(tiles = {}, options = undefined) {
  const g = new Game({ seed: 1 }, null, options);
  const made = new Map();
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) made.set(key, (t = { h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null, ...(typeof tiles === 'function' ? tiles(x, z) : tiles[key]) }));
    return t;
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0, health: 10 });
  return g;
}
const park = (g, kind, extra = {}) => {
  const v = normalizeVehicle({ id: g.nextVehicleId++, kind, x: 0.5, z: 0.5, y: 0, dir: 0, ...extra });
  g.vehicles.push(v);
  return v;
};
const ride = (g, kind, extra) => {
  const v = park(g, kind, extra);
  g.player.riding = v.id;
  return v;
};
const hold = (g, id, n = 1) => {
  g.inv.slots[0] = { id, n };
  g.selected = 0;
};
const toasts = (g) => {
  const seen = [];
  g.on((type, data) => { if (type === 'toast') seen.push(data.text); });
  return seen;
};
const recipeFor = (id) => RECIPES.find((r) => r.out === id);
const AROUND = Array.from({ length: 17 }, (_, i) => i - 8);
const SEA = Object.fromEntries(AROUND.flatMap((x) => AROUND.map((z) => [x + ',' + z, { h: -0.3, water: true, salt: true, bed: -8 }])));

describe('vehicle rules', () => {
  it('keeps one table of vehicles for the game and the rules', () => {
    expect(VEHICLES).toBe(RULES);
  });

  it('pins condition, protection, tank size and burn for every kind', () => {
    const pick = (key) => Object.fromEntries(Object.entries(RULES).filter(([, s]) => s[key] !== undefined && !s.mount).map(([k, s]) => [k, s[key]])); // the machines; mounts are pinned in mounts.test.js
    expect(pick('maxHp')).toEqual({ cutter: 80, galleon: 240, motorbike: 30, jetski: 30, boat: 40, trail_cart: 45, car: 60, tractor: 70, helicopter: 70, plane: 80, submarine: 100, tank: 160, rowboat: 25, bicycle: 20, wood_car: 35 });
    expect(pick('protect')).toEqual({ cutter: 0.3, galleon: 0.55, jetski: 0.15, motorbike: 0.25, boat: 0.25, trail_cart: 0.25, tractor: 0.25, car: 0.4, plane: 0.4, helicopter: 0.4, submarine: 0.5, tank: 0.75, rowboat: 0.1, bicycle: 0.1, wood_car: 0.2 });
    expect(pick('fuelCapacity')).toEqual({ motorbike: 100, trail_cart: 100, car: 100, tractor: 100, plane: 100, submarine: 100, tank: 100, jetski: 100, helicopter: 100 });
    expect(pick('fuelPerMetre')).toEqual({ motorbike: 0.017, car: 0.02, trail_cart: 0.022, tractor: 0.03, submarine: 0.035, tank: 0.04, plane: 0.0045, jetski: 0.016, helicopter: 0.0075 });
    expect(RULES.boat.fuelCapacity).toBeUndefined(); // a sail needs no fuel
    expect(FUEL_PER_CANISTER).toBe(25);
    // a full tank is eight to twelve minutes at full speed
    for (const [kind, spec] of Object.entries(RULES)) {
      if (!spec.fuelCapacity) continue;
      const minutes = spec.fuelCapacity / (spec.fuelPerMetre * spec.speed) / 60;
      expect(minutes, kind).toBeGreaterThanOrEqual(8);
      expect(minutes, kind).toBeLessThanOrEqual(12.5);
    }
  });

  it('charges fuel by the metre, and a plane a little more for climbing', () => {
    expect(fuelCost('car', 10)).toBeCloseTo(0.2);
    expect(fuelCost('car', 0)).toBe(0);
    expect(fuelCost('boat', 50)).toBe(0);
    expect(fuelCost('car', 10, 5)).toBeCloseTo(0.2); // only aircraft pay to climb
    expect(fuelCost('plane', 100, 0)).toBeCloseTo(0.45);
    expect(fuelCost('plane', 0, 10)).toBeGreaterThan(0);
    expect(fuelCost('plane', 0, -10)).toBe(0);
    expect(fuelCost('car', NaN)).toBe(0);
    expect(fuelCost('car', -3)).toBe(0);
  });

  it('fills a legacy vehicle once and clamps nonsense', () => {
    expect(normalizeVehicle({ id: 1, kind: 'car', x: 0, z: 0, y: 0, dir: 0 })).toMatchObject({ fuel: 100, hp: 60 });
    expect(normalizeVehicle({ kind: 'car', fuel: 37.5, hp: 12 })).toMatchObject({ fuel: 37.5, hp: 12 });
    expect(normalizeVehicle({ kind: 'car', fuel: 0, hp: 0 })).toMatchObject({ fuel: 0, hp: 0 }); // empty stays empty
    expect(normalizeVehicle({ kind: 'car', fuel: NaN, hp: 'x' })).toMatchObject({ fuel: 100, hp: 60 });
    expect(normalizeVehicle({ kind: 'car', fuel: 9999, hp: -5 })).toMatchObject({ fuel: 100, hp: 0 });
    expect(normalizeVehicle({ kind: 'car', fuel: -1, hp: 9999 })).toMatchObject({ fuel: 0, hp: 60 });
    const boat = normalizeVehicle({ kind: 'boat' });
    expect(boat.hp).toBe(40);
    expect(boat.fuel).toBeUndefined();
    // position is never touched
    expect(normalizeVehicle({ kind: 'tank', x: 12.5, z: -3.5, y: 4, dir: 1 })).toMatchObject({ x: 12.5, z: -3.5, y: 4, dir: 1 });
  });

  it('describes condition for the HUD', () => {
    expect(vehicleCondition({ kind: 'car', fuel: 50, hp: 30 })).toEqual({ powered: true, fuel: 50, fuelCapacity: 100, fuelShare: 0.5, hp: 30, maxHp: 60, hpShare: 0.5, disabled: false, empty: false, infinite: false });
    expect(vehicleCondition({ kind: 'car', fuel: 0, hp: 0 })).toMatchObject({ disabled: true, empty: true });
    expect(vehicleCondition({ kind: 'boat', hp: 40 })).toMatchObject({ powered: false, empty: false, hpShare: 1 });
    expect(vehicleCondition({ kind: 'car', fuel: 0, hp: 60 }, true)).toMatchObject({ infinite: true, empty: false });
    expect(vehicleCondition({ kind: 'car', fuel: 0, hp: 60, dev: true })).toMatchObject({ infinite: true, empty: false });
  });

  it('has the consumables and their recipes', () => {
    for (const id of ['empty_canister', 'fuel_canister', 'repair_kit']) expect(ITEMS[id], id).toBeTruthy();
    expect(recipeFor('empty_canister')).toMatchObject({ station: 'workbench', n: 1 });
    expect(ingredients(recipeFor('empty_canister'))).toEqual({ iron_bar: 2 });
    expect(recipeFor('fuel_canister')).toMatchObject({ station: 'campfire', n: 1 });
    expect(ingredients(recipeFor('fuel_canister'))).toEqual({ empty_canister: 1, coal: 3 });
    expect(recipeFor('repair_kit')).toMatchObject({ station: 'workbench', n: 1 });
    expect(ingredients(recipeFor('repair_kit'))).toEqual({ iron_bar: 1, wood: 1, fiber: 2 });
  });
});

describe('fuel', () => {
  it('loads an old save with full tanks and full condition, and keeps what is saved after', () => {
    const g = flatWorld();
    const save = JSON.parse(JSON.stringify(g.serialize()));
    save.vehicles = [{ id: 3, kind: 'car', x: 4.5, z: 2.5, y: 0, dir: 0 }, { id: 4, kind: 'tank', x: 9.5, z: 2.5, y: 0, dir: 0, fuel: NaN, hp: -40 }, { id: 5, kind: 'boat', x: 1.5, z: 1.5, y: -0.5, dir: 0 }];
    const old = new Game(save);
    expect(old.vehicles[0]).toMatchObject({ x: 4.5, z: 2.5, fuel: 100, hp: 60 });
    expect(old.vehicles[1]).toMatchObject({ fuel: 100, hp: 0 });
    expect(old.vehicles[2].hp).toBe(40);
    old.vehicles[0].fuel = 12;
    old.vehicles[0].hp = 7;
    const again = new Game(JSON.parse(JSON.stringify(old.serialize())));
    expect(again.vehicles[0]).toMatchObject({ fuel: 12, hp: 7 });
    expect(again.player.x).toBe(old.player.x);
    expect(again.player.z).toBe(old.player.z);
  });

  it('burns nothing while parked or idling, and only for ground actually covered', () => {
    const g = flatWorld(Object.fromEntries([-2, -1, 0, 1, 2].map((z) => ['6,' + z, { h: 9 }])));
    const v = ride(g, 'car');
    for (let i = 0; i < 200; i++) { g.move(0, 0); g.physics(1 / 60, false); g.tick(1 / 60); }
    expect(v.fuel).toBe(100);
    g.move(1, 0);
    expect(v.fuel).toBeCloseTo(100 - 0.02);
    // straight into a cliff, its nose a step short of it: nothing moves, nothing burns
    Object.assign(g.player, { x: 3.5, z: 0.5 });
    const before = v.fuel;
    g.move(1, 0);
    expect(g.player.x).toBe(3.5);
    expect(v.fuel).toBe(before);
    // sliding along it: only the distance that was let through is charged
    g.move(1, 1);
    expect(g.player.x).toBe(3.5);
    expect(g.player.z).toBe(1.5);
    expect(v.fuel).toBeCloseTo(before - 0.02);
    // parked and walked away from: never
    g.dismount();
    for (let i = 0; i < 100; i++) g.tick(1 / 30);
    expect(v.fuel).toBeCloseTo(before - 0.02);
  });

  it('stops moving on an empty tank, says why without nagging, and still lets you out', () => {
    const g = flatWorld();
    const v = ride(g, 'motorbike', { fuel: 0.005 });
    const said = toasts(g);
    g.move(1, 0);
    expect(g.player.x).toBe(1.5);
    expect(v.fuel).toBe(0);
    for (let i = 0; i < 30; i++) g.move(1, 0);
    expect(g.player.x).toBe(1.5);
    expect(v.dir).toBeCloseTo(0); // still steers
    g.move(0, 1);
    expect(v.dir).toBeCloseTo(Math.atan2(-1, 0));
    expect(said.filter((t) => /fuel/i.test(t)).length).toBe(1);
    expect(g.dismount()).toBe(true);
    expect(g.player.riding).toBe(null);
  });

  it('never burns fuel in development, or in a sailboat', () => {
    const dev = flatWorld({}, { dev: true });
    const v = ride(dev, 'tank', { fuel: 0 });
    dev.move(1, 0);
    expect(dev.player.x).toBe(1.5); // an empty tank still drives
    expect(v.fuel).toBe(0);
    expect(dev.vehicleStatus(v)).toMatchObject({ infinite: true });

    const sea = flatWorld(SEA);
    const boat = ride(sea, 'boat', { y: WATER_Y + VEHICLES.boat.float });
    sea.move(1, 0);
    expect(sea.player.x).toBe(1.5);
    expect(boat.fuel).toBeUndefined();
  });

  it("gives the developers' plane endless fuel in any build, and charges a climb otherwise", () => {
    const g = flatWorld();
    g.devPlane();
    const plane = g.vehicle;
    expect(plane.dev).toBe(true);
    for (let i = 0; i < 60; i++) { g.move(1, 0); g.physics(1 / 60, true); }
    expect(plane.fuel).toBe(100);
    expect(g.serialize().vehicles.some((v) => v.kind === 'plane')).toBe(false);
    // the same aircraft without the shortcut pays for distance and for height
    plane.dev = false;
    g.move(10, 0);
    expect(plane.fuel).toBeCloseTo(100 - 0.045);
    const level = plane.fuel;
    g.physics(0.5, true);
    expect(plane.fuel).toBeLessThan(level);
    const high = plane.fuel;
    g.physics(0.5, false, true); // sinking is free
    g.physics(0.5, false);
    expect(plane.fuel).toBe(high);
    plane.fuel = 0;
    const y = plane.y;
    g.physics(0.5, true);
    expect(plane.y).toBeLessThanOrEqual(y); // no climbing on fumes
  });

  it('refuels from a held canister, one canister at a time, and hands the empty back', () => {
    const g = flatWorld();
    const v = park(g, 'car', { x: 1.5, fuel: 40 });
    hold(g, 'fuel_canister', 3);
    expect(g.refuel(v)).toBe(true);
    expect(v.fuel).toBe(65);
    expect(g.inv.count('fuel_canister')).toBe(2);
    expect(g.inv.count('empty_canister')).toBe(1);
    expect(g.refuel(v)).toBe(true);
    expect(g.refuel(v)).toBe(true);
    expect(v.fuel).toBe(100); // topped off, not past the brim
    expect(g.inv.count('fuel_canister')).toBe(0);
    expect(g.inv.count('empty_canister')).toBe(3);
    hold(g, 'fuel_canister', 1);
    expect(g.refuel(v)).toBe(false); // already full: nothing wasted
    expect(g.inv.count('fuel_canister')).toBe(1);
    v.fuel = 10;
    hold(g, 'coal', 5);
    expect(g.refuel(v)).toBe(false); // needs the canister in hand
    hold(g, 'fuel_canister', 1);
    const boat = park(g, 'boat', { x: 1.5 });
    expect(g.refuel(boat)).toBe(false);
    const frame = park(g, 'car', { x: 1.5, stage: 1 });
    expect(g.refuel(frame)).toBe(false);
    expect(g.inv.count('fuel_canister')).toBe(1);
  });

  it('carries the tank and condition with a vehicle that is picked up and set down again', () => {
    const g = flatWorld();
    const v = park(g, 'car', { x: 1.5, fuel: 33, hp: 21 });
    expect(g.pickupVehicle(v)).toBe(true);
    const slot = g.inv.slots.findIndex((s) => s?.id === 'car');
    expect(g.inv.slots[slot]).toMatchObject({ id: 'car', n: 1, fuel: 33, hp: 21 });
    g.selected = slot;
    expect(g.launch(1, 0)).toBe(true);
    expect(g.vehicles.at(-1)).toMatchObject({ kind: 'car', fuel: 33, hp: 21 });
  });
});

describe('condition', () => {
  it('splits a blow between vehicle and rider by how much cover the vehicle gives', () => {
    const onFoot = flatWorld();
    onFoot.hurt(4);
    const whole = 10 - onFoot.player.health;
    for (const [kind, share] of [['motorbike', 0.25], ['car', 0.4], ['submarine', 0.5], ['tank', 0.75]]) {
      const g = flatWorld();
      const v = ride(g, kind);
      g.hurt(4);
      expect(10 - g.player.health, kind).toBeCloseTo(whole * (1 - share));
      expect(v.hp, kind).toBeCloseTo(VEHICLES[kind].maxHp - 4 * share);
    }
  });

  it('reports a hit, leaves an unfinished frame alone, and cannot be hurt when nobody is in it', () => {
    const g = flatWorld();
    const frame = park(g, 'car', { stage: 2 });
    const v = park(g, 'car', { x: 3.5 });
    g.hurt(4);
    expect(frame.hp ?? 60).toBe(60);
    expect(v.hp ?? 60).toBe(60);
    const hits = [];
    g.on((type, data) => { if (type === 'vehiclehit') hits.push(data); });
    g.player.riding = v.id;
    g.hurt(5);
    expect(hits.length).toBe(1);
    expect(hits[0]).toMatchObject({ kind: 'car', hp: 58 });
    g.player.riding = frame.id;
    expect(g.damageVehicle(10)).toBe(0);
  });

  it('disables a wrecked vehicle where it stands, puts the rider out safely, and leaves it to be mended', () => {
    const g = flatWorld();
    const v = ride(g, 'motorbike', { hp: 1 });
    const said = toasts(g);
    g.hurt(8);
    expect(v.hp).toBe(0);
    expect(g.vehicles.includes(v)).toBe(true);
    expect(g.player.riding).toBe(null);
    expect(g.gen.tile(Math.floor(g.player.x), Math.floor(g.player.z)).water).toBe(false);
    expect(g.player.health).toBeGreaterThan(0);
    expect(said.some((t) => /repair/i.test(t))).toBe(true);
    expect(g.board(v)).toBe(false); // not until it is repaired
    expect(g.vehicleAction(v)).toMatchObject({ action: 'disabled' });
    hold(g, 'repair_kit', 2);
    expect(g.repairVehicle(v)).toBe(true);
    expect(v.hp).toBeCloseTo(7.5);
    expect(g.board(v)).toBe(true);
    g.move(1, 0);
    expect(g.player.x).toBeGreaterThan(v.x - 1.01);
  });

  it('floats a disabled boat or submarine and leaves its rider at the surface, within reach of it', () => {
    for (const kind of ['boat', 'submarine']) {
      const g = flatWorld(SEA);
      const v = ride(g, kind, { hp: 0.5, y: kind === 'submarine' ? -6 : WATER_Y + VEHICLES.boat.float });
      g.player.y = v.y;
      g.hurt(2);
      expect(v.hp, kind).toBe(0);
      expect(g.player.riding, kind).toBe(null);
      expect(v.y, kind).toBeCloseTo(WATER_Y + VEHICLES[kind].float);
      expect(g.player.y, kind).toBeGreaterThan(WATER_Y - 1.5); // head above water
      expect(g.vehicleNear(), kind).toBe(v);
      hold(g, 'repair_kit', 1);
      expect(g.repairVehicle(v), kind).toBe(true);
    }
  });

  it('brings a disabled aircraft down to what is under it and sets the pilot on it', () => {
    const g = flatWorld({ '0,0': { h: 3 } });
    g.devPlane();
    const plane = g.vehicle;
    plane.dev = false;
    plane.hp = 1;
    plane.y = 40;
    g.hurt(4);
    expect(plane.hp).toBe(0);
    expect(g.player.riding).toBe(null);
    expect(plane.y).toBe(3);
    expect(g.player.y).toBe(3);
    expect(g.player.health).toBeGreaterThan(0);
    expect(g.vehicleNear()).toBe(plane);
  });

  it('mends a quarter at a time and never wastes a kit on a sound vehicle', () => {
    const g = flatWorld();
    const v = park(g, 'tank', { x: 1.5, hp: 100 });
    hold(g, 'repair_kit', 3);
    expect(g.repairVehicle(v)).toBe(true);
    expect(v.hp).toBe(140);
    expect(g.repairVehicle(v)).toBe(true);
    expect(v.hp).toBe(160);
    expect(g.inv.count('repair_kit')).toBe(1);
    expect(g.repairVehicle(v)).toBe(false);
    expect(g.inv.count('repair_kit')).toBe(1);
    v.hp = 10;
    hold(g, 'wood', 1);
    expect(g.repairVehicle(v)).toBe(false); // needs the kit in hand
    hold(g, 'repair_kit', 1);
    expect(g.repairVehicle(park(g, 'tank', { x: 1.5, stage: 0 }))).toBe(false);
    expect(g.inv.count('repair_kit')).toBe(1);
  });

  it('chooses what F does beside a vehicle: mend, then fuel, then board', () => {
    const g = flatWorld();
    const v = park(g, 'car', { x: 1.5, fuel: 50, hp: 30 });
    hold(g, 'repair_kit');
    expect(g.vehicleAction(v)).toEqual({ action: 'repair', label: 'Repair' });
    hold(g, 'fuel_canister');
    expect(g.vehicleAction(v)).toEqual({ action: 'refuel', label: 'Refuel' });
    hold(g, 'wood');
    expect(g.vehicleAction(v)).toEqual({ action: 'board', label: 'Board' });
    v.hp = 60;
    hold(g, 'repair_kit');
    expect(g.vehicleAction(v)).toEqual({ action: 'board', label: 'Board' }); // nothing to mend
    v.fuel = 100;
    hold(g, 'fuel_canister');
    expect(g.vehicleAction(v)).toEqual({ action: 'board', label: 'Board' }); // nothing to fill
    v.hp = 0;
    hold(g, 'wood');
    expect(g.vehicleAction(v)).toEqual({ action: 'disabled', label: 'Needs repair' });
    hold(g, 'repair_kit');
    expect(g.vehicleAction(v)).toEqual({ action: 'repair', label: 'Repair' });
    expect(g.vehicleAction(park(g, 'car', { x: 1.5, stage: 0 }))).toEqual({ action: 'fit', label: 'Fit part' });
    expect(g.vehicleAction(null)).toBe(null);
  });
});

describe('an aircraft that was built', () => {
  it("is left alone by the developers' key, and takes running gear like any vehicle", () => {
    const g = flatWorld();
    const v = ride(g, 'plane');
    expect(g.devPlane()).toBe(false);
    expect(g.vehicles).toContain(v);
    g.player.riding = null;
    hold(g, 'gold_drive');
    expect(g.upgradeVehicle(v)).toBe(true);
    expect(g.vehicleSpeed(v)).toBeCloseTo(VEHICLES.plane.speed * 1.3);
  });

  it('takes fuel in the air from a canister in hand', () => {
    const g = flatWorld();
    const v = ride(g, 'plane', { y: 30, air: 2, fuel: 0 });
    hold(g, 'fuel_canister');
    expect(g.vehicleAction(v).action).toBe('refuel');
    expect(g.refuel(v)).toBe(true);
    expect(v.fuel).toBeGreaterThan(0);
    expect(g.player.riding).toBe(v.id);
  });

  it('comes down where it was when its pilot faints, so it can be found again', () => {
    const g = flatWorld();
    const v = ride(g, 'plane', { y: 30, air: 2 });
    g.faint();
    expect(g.player.riding).toBe(null);
    expect(v.y).toBe(0);
    expect(v.air).toBeUndefined();
    expect(g.vehicles).toContain(v);
  });

  it('lands clear of lava, and comes down onto it only when the tank is dry', () => {
    const near = flatWorld({ '0,0': { lava: true } });
    const glide = ride(near, 'plane', { y: 30, air: 2 });
    expect(near.dismount()).toBe(true);
    for (let i = 0; i < 600 && glide.landing; i++) near.physics(1 / 60, false);
    expect(near.player.riding).toBe(null);
    expect(footprintDistance(glide, 0.5, 0.5)).toBeGreaterThan(0); // no part of it over the lava

    const g = flatWorld(() => ({ lava: true }));
    const v = ride(g, 'plane', { y: 30, air: 2 });
    expect(g.dismount()).toBe(false);
    expect(g.player.riding).toBe(v.id);
    v.fuel = 0;
    expect(g.dismount()).toBe(true);
  });
});

describe('putting a vehicle together', () => {
  it('assembles a whole vehicle from its frame and parts in the pack', () => {
    const g = flatWorld();
    const kit = g.vehicleKit('motorbike');
    expect(kit[0]).toEqual([VEHICLES.motorbike.frame, 1]);
    expect(g.canAssemble('motorbike')).toBe(false);
    expect(g.assembleVehicle('motorbike')).toBe(false); // says what is still needed instead
    for (const [id, n] of kit) g.give(id, n);
    expect(g.canAssemble('motorbike')).toBe(true);
    expect(g.assembleVehicle('motorbike')).toBe(true);
    expect(g.inv.count('motorbike')).toBe(1);
    for (const [id] of kit) expect(g.inv.count(id)).toBe(0);
    expect(g.vehicleKit('horse')).toBe(null); // nothing to put together
  });
});
