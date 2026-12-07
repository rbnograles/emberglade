import { describe, it, expect } from 'vitest';
import { Game, VEHICLES } from '../../src/game/simulation/game.js';
import { vehicleFits, vehicleCondition } from '../../src/game/simulation/vehicle-rules.js';
import { buildModels, buildItemModels } from '../../src/render/engine/models.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES, ingredients } from '../../src/game/equipment/crafting.js';
import { BUILDABLE } from '../../src/ui/story/chronicle-facts.js';
import { WATER_Y } from '../../src/world/generation/worldgen.js';

// A game on hand-made ground: flat at height 0 except where `tiles` says otherwise.
function flatWorld(tiles = () => ({})) {
  const g = new Game({ seed: 1 });
  const made = new Map();
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) made.set(key, (t = { h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null, ...tiles(x, z) }));
    return t;
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0, health: 10 });
  return g;
}
const SEA = { h: -0.3, water: true, salt: true, bed: -8 };
const hold = (g, id, n = 1) => {
  g.inv.slots[0] = { id, n };
  g.selected = 0;
};
const recipeFor = (id) => RECIPES.find((r) => r.out === id);
const WOODEN = ['rowboat', 'bicycle', 'wood_car'];
const WOODY = new Set(['wood', 'stick', 'fiber']);

// Everything that goes into a vehicle, down to the raw materials.
function rawNeeds(id, seen = new Set()) {
  const r = recipeFor(id);
  if (!r || WOODY.has(id) || seen.has(id)) return [id];
  seen.add(id);
  return Object.keys(ingredients(r)).flatMap((need) => rawNeeds(need, seen));
}

describe('the wooden vehicles', () => {
  it('are made of wood, sticks and fibre alone, need no fuel, and are listed with the others', () => {
    for (const kind of WOODEN) {
      const spec = VEHICLES[kind];
      expect(BUILDABLE, kind).toContain(kind);
      expect(spec.fuelCapacity, kind).toBeUndefined();
      expect(vehicleCondition({ kind, hp: spec.maxHp }).empty, kind).toBe(false);
      for (const id of [spec.frame, ...spec.parts.map(([id]) => id)]) {
        expect(ITEMS[id], id).toBeTruthy();
        expect(recipeFor(id), id).toBeTruthy();
        for (const raw of rawNeeds(id)) expect(WOODY.has(raw), `${id} needs ${raw}`).toBe(true);
      }
    }
    // the slowest of their kind
    expect(VEHICLES.rowboat.speed).toBeLessThan(VEHICLES.boat.speed);
    expect(VEHICLES.bicycle.speed).toBeLessThan(VEHICLES.motorbike.speed);
    expect(VEHICLES.wood_car.speed).toBeLessThan(VEHICLES.car.speed);
  });

  it('has a sculpture for every step, and small copies to carry', () => {
    const world = buildModels();
    for (const kind of WOODEN) {
      for (let stage = 0; stage < VEHICLES[kind].parts.length; stage++) expect(world.get(kind + '@' + stage), kind + '@' + stage).toBeTruthy();
      expect(world.get(kind).rig?.length, kind).toBeGreaterThan(0); // oars that row, wheels that roll
    }
    const items = buildItemModels(world);
    for (const id of [...WOODEN, 'rowboat_hull', 'bicycle_frame', 'wood_car_frame', 'wooden_wheel']) expect(items.get(id), id).toBeTruthy();
  });

  it('rows a rowboat over the water and never onto the beach', () => {
    const shore = 20;
    const g = flatWorld((x) => (x < shore ? SEA : {}));
    Object.assign(g.player, { x: 10.5, z: 10.5, y: WATER_Y });
    hold(g, 'rowboat_hull');
    expect(g.launch(11, 10)).toBe(true);
    const v = g.vehicles[0];
    expect(v).toMatchObject({ kind: 'rowboat', stage: 0 });
    g.inv.add('oar', 2);
    expect(g.fitPart(v)).toBe(true);
    expect(v.stage).toBeUndefined();
    expect(g.board(v)).toBe(true);
    for (let i = 0; i < 600; i++) {
      g.move(0.2, 0);
      g.physics(1 / 60, false);
    }
    expect(g.player.x).toBeLessThan(shore);
    expect(g.player.x).toBeGreaterThan(14);
    expect(vehicleFits(g, 'rowboat', 25.5, 10.5)).toBe(false);
  });

  for (const kind of ['bicycle', 'wood_car']) {
    it(`builds a ${kind} on land and rides it as far as you like, with no fuel`, () => {
      const g = flatWorld();
      Object.assign(g.player, { x: 0.5, z: 0.5, y: 0 });
      hold(g, VEHICLES[kind].frame);
      expect(g.launch(3, 0)).toBe(true);
      const v = g.vehicles[0];
      for (const [id, n] of VEHICLES[kind].parts) {
        g.inv.add(id, n);
        expect(g.fitPart(v), id).toBe(true);
      }
      expect(v.stage).toBeUndefined();
      expect(g.board(v)).toBe(true);
      const from = g.player.x;
      for (let i = 0; i < 600; i++) {
        g.move(0.2, 0);
        g.physics(1 / 60, false);
      }
      expect(g.player.x - from).toBeGreaterThan(20);
      expect(v.fuel).toBeUndefined();
    });
  }
});
