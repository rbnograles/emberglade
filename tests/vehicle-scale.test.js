import { describe, it, expect } from 'vitest';
import { Game, VEHICLES } from '../src/game/game.js';
import { normalizeVehicle, vehicleFits, footprintDistance } from '../src/game/vehicle-rules.js';
import { buildModels, buildItemModels } from '../src/render/models.js';
import { ITEMS } from '../src/game/items.js';
import { RECIPES, ingredients } from '../src/game/crafting.js';

// A game on hand-made ground: flat at height 0 except where `tiles` says otherwise.
function flatWorld(tiles = {}, options = undefined) {
  const g = new Game({ seed: 1 }, null, options);
  const made = new Map();
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) made.set(key, (t = { h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null, ...tiles[key] }));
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

describe('real scale and footprints', () => {
  // end to end, propellers and rotors included: a helicopter's rotor reaches well past its nose
  const LENGTHS = { motorbike: 2.2, jetski: 3.5, trail_cart: 3.2, tractor: 4.0, car: 4.5, boat: 5.0, tank: 6.5, submarine: 8.0, plane: 9.0, helicopter: 11.25 };
  let built = null;
  const models = () => (built ??= buildModels()); // every sculpture, made once for these
  // a moving part is built where it sits on the vehicle, so the whole thing is the body and its rig
  const span = (model, axis) => {
    let lo = Infinity, hi = -Infinity;
    for (const m of [model, ...(model.rig ?? []).map((p) => p.model)]) {
      for (let i = axis; i < m.pos.length; i += 3) { lo = Math.min(lo, m.pos[i]); hi = Math.max(hi, m.pos[i]); }
    }
    return hi - lo;
  };

  it('sculpts every finished vehicle at its real length, a metre to the tile', () => {
    const world = models();
    for (const [kind, metres] of Object.entries(LENGTHS)) {
      expect(Math.abs(span(world.get(kind), 0) - metres), `${kind} is ${span(world.get(kind), 0).toFixed(2)} m long`).toBeLessThanOrEqual(0.25);
      expect(VEHICLES[kind].modelSize, kind).toBeGreaterThan(0.16);
    }
    expect(Math.abs(span(world.get('plane'), 2) - 11)).toBeLessThanOrEqual(0.35);
    // in the hand they are all still pocket sized
    const items = buildItemModels(world);
    for (const kind of Object.keys(LENGTHS)) expect(span(items.get(kind), 0), kind).toBeLessThan(2);
  });

  it('gives every kind a footprint that matches its sculpture', () => {
    const pick = (key) => Object.fromEntries(Object.entries(VEHICLES).filter(([, s]) => s.parts).map(([k, s]) => [k, s[key]])); // the built ones; mounts have their own test
    expect(pick('halfLength')).toEqual({ motorbike: 1.1, trail_cart: 1.6, tractor: 2, car: 2.25, boat: 2.5, tank: 3.25, submarine: 4, plane: 4.5, jetski: 1.75, helicopter: 4.5 });
    expect(pick('halfWidth')).toEqual({ motorbike: 0.4, trail_cart: 0.9, tractor: 1.1, car: 1, boat: 1.1, tank: 1.6, submarine: 1.3, plane: 5.5, jetski: 0.5, helicopter: 1.25 });
    // the helicopter's footprint is its cabin, boom and skids: the rotor turns high over everything
    const body = (axis) => {
      const m = models().get('helicopter');
      let lo = Infinity, hi = -Infinity;
      for (let i = axis; i < m.pos.length; i += 3) { lo = Math.min(lo, m.pos[i]); hi = Math.max(hi, m.pos[i]); }
      return [lo, hi];
    };
    expect(body(0)[0]).toBeGreaterThanOrEqual(-4.5);
    expect(body(0)[1]).toBeLessThanOrEqual(4.5);
    expect(body(2)[0]).toBeGreaterThanOrEqual(-1.25);
    expect(body(2)[1]).toBeLessThanOrEqual(1.25);
  });

  it('shows the aircraft, the helicopter and the jet ski growing at every step of their builds', () => {
    const world = models();
    const size = (model) => model.pos.length + (model.rig ?? []).reduce((n, p) => n + p.model.pos.length, 0); // moving parts count
    for (const kind of ['plane', 'helicopter', 'jetski']) {
      let last = 0;
      for (let stage = 0; stage < VEHICLES[kind].parts.length; stage++) {
        const model = world.get(kind + '@' + stage);
        expect(model, kind + '@' + stage).toBeTruthy();
        expect(size(model), kind + '@' + stage).toBeGreaterThan(last);
        last = size(model);
      }
      expect(size(world.get(kind)), kind).toBeGreaterThan(last);
    }
  });

  it('needs the whole footprint clear, whichever way the vehicle points', () => {
    const fits = (tiles, kind, dir, put) => {
      const g = flatWorld(tiles);
      if (put) g.world.set(put[0], put[1], { t: put[2], placed: true });
      return vehicleFits(g, kind, 10.5, 10.5, dir);
    };
    expect(fits({}, 'car', 0)).toBe(true);
    expect(fits({}, 'tank', 0.7)).toBe(true);
    // two tiles ahead is under the bonnet of a car pointing along x, and beside one pointing along z
    expect(fits({ '12,10': { h: -0.3, water: true, bed: -4 } }, 'car', 0)).toBe(false);
    expect(fits({ '12,10': { h: -0.3, water: true, bed: -4 } }, 'car', Math.PI / 2)).toBe(true);
    expect(fits({ '12,10': { lava: true } }, 'car', 0)).toBe(false);
    expect(fits({ '12,10': { h: 4 } }, 'car', 0)).toBe(false); // a rock face
    expect(fits({ '12,10': { h: 0.5 } }, 'car', 0)).toBe(true); // a gentle rise
    expect(fits({}, 'car', 0, [12, 10, 'stone_wall'])).toBe(false);
    expect(fits({}, 'car', Math.PI / 2, [12, 10, 'stone_wall'])).toBe(true);
    expect(fits({}, 'car', Math.PI / 2, [10, 8, 'stone_wall'])).toBe(false); // a quarter turn points it along z
    expect(fits({}, 'car', 0, [10, 12, 'stone_wall'])).toBe(true);
    expect(fits({}, 'car', 0, [10, 11, 'tree_oak'])).toBe(false); // brushing a trunk at its side
    expect(fits({}, 'motorbike', 0, [10, 11, 'stone_wall'])).toBe(true); // a bike is narrow enough
    // corners count: a wall just inside the nose corner of a tank
    expect(fits({}, 'tank', 0, [13, 11, 'stone_wall'])).toBe(false);
    expect(fits({}, 'tank', 0, [14, 12, 'stone_wall'])).toBe(true);
    // boats want water under all of them, submarines deep water
    const sea = Object.fromEntries(Array.from({ length: 21 }, (_, i) => Array.from({ length: 21 }, (_, j) => [`${i},${j}`, { h: -0.3, water: true, salt: true, bed: -8 }])).flat());
    expect(fits(sea, 'boat', 0)).toBe(true);
    expect(fits({ ...sea, '12,10': {} }, 'boat', 0)).toBe(false);
    expect(fits({ ...sea, '13,10': { h: -0.3, water: true, bed: -0.8 } }, 'boat', 0)).toBe(true);
    expect(fits({ ...sea, '13,10': { h: -0.3, water: true, bed: -0.8 } }, 'submarine', 0)).toBe(false);
  });

  it('stops a wide vehicle at a one-tile gap that a motorbike rides through', () => {
    const drive = (kind) => {
      const g = flatWorld();
      for (let z = -8; z <= 8; z++) if (z !== 0) g.world.set(8, z, { t: 'stone_wall', placed: true });
      ride(g, kind);
      for (let i = 0; i < 200; i++) { g.move(0.1, 0); g.physics(1 / 60, false); }
      return g.player.x;
    };
    expect(drive('motorbike')).toBeGreaterThan(15);
    for (const kind of ['trail_cart', 'car', 'tractor', 'tank']) expect(drive(kind), kind).toBeLessThan(8);
  });

  it('will not turn its tail through a wall, but is never trapped where it already stands', () => {
    const g = flatWorld();
    g.world.set(0, 2, { t: 'stone_wall', placed: true });
    const v = ride(g, 'car'); // pointing along x, the wall beside it
    g.move(0, -0.1); // asks to swing round to face -z: the tail would go through the wall
    expect(v.dir).toBeCloseTo(0);
    // a vehicle left overlapping something (an older save, a wall built round it) can still drive out
    g.world.set(1, 0, { t: 'stone_wall', placed: true });
    const from = g.player.x;
    g.move(-0.5, 0);
    expect(g.player.x).toBeLessThan(from);
  });

  it('only sets a vehicle down where all of it fits', () => {
    const g = flatWorld();
    hold(g, 'car');
    expect(g.launchProblem('car', 2, 0)).toBe(null);
    g.world.set(4, 0, { t: 'stone_wall', placed: true });
    expect(g.launchProblem('car', 2, 0)).toMatch(/clear/i);
    expect(g.launch(2, 0)).toBe(false);
    expect(g.vehicles.length).toBe(0);
  });

  it('reaches a long vehicle from its nose or tail, and steps out beside it rather than inside it', () => {
    const g = flatWorld();
    const tank = park(g, 'tank', { x: 10.5, z: 0.5 });
    Object.assign(g.player, { x: 14.6, z: 0.5 }); // just past the nose, four tiles from its middle
    expect(g.vehicleNear()).toBe(tank);
    Object.assign(g.player, { x: 17.5, z: 0.5 });
    expect(g.vehicleNear()).toBe(null);
    Object.assign(g.player, { x: 14.6, z: 0.5 });
    expect(g.board()).toBe(true);
    expect(g.dismount()).toBe(true);
    expect(footprintDistance(tank, g.player.x, g.player.z)).toBeGreaterThan(0.2);
    expect(footprintDistance(tank, g.player.x, g.player.z)).toBeLessThan(2);
  });
});

describe('the craftable aircraft', () => {
  it('is built from an airframe and its parts, all of which can be made', () => {
    expect(VEHICLES.plane).toMatchObject({ land: true, fly: true, frame: 'airframe' });
    expect(VEHICLES.plane.parts).toEqual([['landing_gear', 1], ['wing', 2], ['engine', 1], ['propeller', 1], ['flight_controls', 1], ['fuel_tank', 1], ['seat', 1]]);
    expect(ITEMS.plane).toMatchObject({ vehicle: 'plane', stack: 1 });
    expect(ITEMS.airframe).toMatchObject({ vehicle: 'plane', frame: true });
    for (const id of ['airframe', 'landing_gear', 'wing', 'flight_controls', 'fuel_tank']) {
      expect(ITEMS[id], id).toBeTruthy();
      expect(recipeFor(id), id).toMatchObject({ station: 'workbench' });
      for (const need of Object.keys(ingredients(recipeFor(id)))) expect(ITEMS[need], need).toBeTruthy();
    }
    const items = buildItemModels(buildModels());
    for (const id of ['plane', 'airframe', 'landing_gear', 'wing', 'flight_controls', 'fuel_tank']) expect(items.get(id), id).toBeTruthy();
  });

  it('is set down, fitted out, flown, landed and picked up like any other vehicle', () => {
    const g = flatWorld({ '40,0': { h: 12 }, '60,0': { h: -0.3, water: true, salt: true, bed: -8 } });
    Object.assign(g.player, { x: 10.5, z: 10.5 });
    hold(g, 'airframe');
    expect(g.launch(11, 10)).toBe(true);
    const plane = g.vehicles[0];
    expect(plane).toMatchObject({ kind: 'plane', stage: 0 });
    for (const [id, n] of VEHICLES.plane.parts) {
      g.inv.add(id, n);
      expect(g.fitPart(plane), id).toBe(true);
    }
    expect(plane.stage).toBeUndefined();
    expect(plane).toMatchObject({ fuel: 100, hp: 80 });
    expect(plane.dev).toBeUndefined();

    // parked it sits on the ground; Space takes it up
    expect(g.board(plane)).toBe(true);
    expect(g.flying).toBe(true);
    expect(g.invulnerable).toBe(false);
    g.physics(1 / 60, false);
    expect(plane.y).toBe(0);
    for (let i = 0; i < 60; i++) g.physics(1 / 60, true);
    expect(plane.y).toBeGreaterThan(5);
    expect(plane.fuel).toBeLessThan(100);

    // it goes over a cliff and out over the sea, where it will not be set down
    Object.assign(g.player, { x: 40.5, z: 0.5 });
    g.physics(1 / 60, false);
    expect(plane.y).toBeGreaterThanOrEqual(14);
    Object.assign(g.player, { x: 60.5, z: 0.5 });
    g.physics(1 / 60, false);
    const said = toasts(g);
    expect(g.dismount()).toBe(false);
    expect(g.player.riding).toBe(plane.id);
    expect(said.some((t) => /land/i.test(t))).toBe(true);

    // back over the field, F lands it and the pilot steps out beside it
    Object.assign(g.player, { x: 20.5, z: 20.5 });
    g.physics(1 / 60, false);
    expect(g.dismount()).toBe(true);
    expect(g.player.riding).toBe(null);
    expect(g.vehicles.includes(plane)).toBe(true);
    expect(plane.y).toBe(0);
    expect(g.player.y).toBe(0);
    expect(g.vehicleNear()).toBe(plane);

    // it is hurt like anything else, saved like anything else, and carried off whole
    g.board(plane);
    g.player.health = 10;
    g.hurt(5);
    expect(g.player.health).toBeLessThan(10);
    expect(plane.hp).toBe(78);
    g.dismount();
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.vehicles.find((v) => v.kind === 'plane')).toMatchObject({ hp: 78, fuel: plane.fuel });
    expect(g.pickupVehicle(plane)).toBe(true);
    expect(g.inv.slots.find((s) => s?.id === 'plane')).toMatchObject({ hp: 78 });
  });

  it('starts moving from the ground by taking off, and settles when the tank runs dry', () => {
    const g = flatWorld();
    const plane = ride(g, 'plane');
    g.move(0.5, 0);
    for (let i = 0; i < 30; i++) g.physics(1 / 60, false);
    expect(plane.y).toBe(2); // clear of the ground once it rolls
    plane.fuel = 0;
    for (let i = 0; i < 120; i++) { g.move(0.5, 0); g.physics(1 / 60, true); }
    expect(plane.y).toBe(0);
    const x = g.player.x;
    g.move(0.5, 0);
    expect(g.player.x).toBe(x);
    expect(g.dismount()).toBe(true); // down and out, even with nothing in the tank
    expect(g.vehicles.includes(plane)).toBe(true);
  });

  it('keeps the developer shortcut: a plane out of nowhere that is gone again when it lands', () => {
    const g = flatWorld();
    expect(g.devPlane()).toBe(true);
    expect(g.vehicle).toMatchObject({ kind: 'plane', dev: true });
    expect(g.invulnerable).toBe(true);
    expect(g.serialize().vehicles.length).toBe(0);
    expect(g.devPlane()).toBe(true);
    expect(g.vehicles.length).toBe(0);
  });
});
