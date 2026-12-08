import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Game, VEHICLES } from '../../src/game/simulation/game.js';
import { normalizeVehicle, vehicleFits } from '../../src/game/simulation/vehicle-rules.js';
import { buildModels, buildItemModels } from '../../src/render/engine/models.js';
import { Vehicles } from '../../src/render/characters/characters.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES, ingredients } from '../../src/game/equipment/crafting.js';
import { BUILDABLE } from '../../src/ui/story/chronicle-facts.js';
import { WATER_Y } from '../../src/world/generation/worldgen.js';

// A game on hand-made ground: flat at height 0 except where `tiles` says otherwise.
function flatWorld(tiles = {}) {
  const g = new Game({ seed: 1 });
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
const SEA = { h: -0.3, water: true, salt: true, bed: -8 };
const park = (g, kind, extra = {}) => {
  const v = normalizeVehicle({ id: g.nextVehicleId++, kind, x: 0.5, z: 0.5, y: 0, dir: 0, ...extra });
  g.vehicles.push(v);
  return v;
};
const hold = (g, id, n = 1) => {
  g.inv.slots[0] = { id, n };
  g.selected = 0;
};
const recipeFor = (id) => RECIPES.find((r) => r.out === id);
let built = null;
const models = () => (built ??= buildModels()); // every sculpture in the game, made once

describe('moving parts', () => {
  const rig = (key) => models().get(key).rig ?? [];

  it('poses a saddled horse as it moves and rests its legs when it stops', () => {
    const g = flatWorld();
    const horse = park(g, 'war_horse', { coat: 'white', plate: 'horse_armor' });
    const view = new Vehicles(new THREE.Scene(), g, models());
    view.update(0);
    horse.x += 0.5;
    view.update(0.1);
    const mount = view.shown.get(horse.id);
    const legs = mount.parts.filter(({ spec }) => spec.kind === 'leg');
    expect(legs).toHaveLength(4);
    expect(legs[0].mesh.rotation.z).not.toBe(0);
    expect(legs[0].mesh.rotation.z).toBeCloseTo(-legs[1].mesh.rotation.z);
    expect(mount.group.position.y).toBeGreaterThan(horse.y);
    for (let frame = 2; frame <= 60; frame++) view.update(frame / 10);
    expect(legs[0].mesh.rotation.z).toBeCloseTo(0);
  });

  it('sprints in a boat or rowboat without changing other vehicle speeds', () => {
    const g = flatWorld(() => SEA);
    for (const kind of ['boat', 'rowboat']) {
      const boat = park(g, kind);
      expect(g.board(boat)).toBe(true);
      g.move(g.vehicleSpeed(boat, true) * 0.05, 0);
      expect(boat.x).toBeCloseTo(0.5 + g.vehicleSpeed(boat) * 1.6 * 0.05);
      g.player.riding = null;
    }
    expect(g.vehicleSpeed({ kind: 'submarine' }, true)).toBe(VEHICLES.submarine.speed);
  });

  it.each(['boat', 'rowboat'])('draws foam along both sides of a moving %s', (kind) => {
    const boat = { id: 1, kind, x: 0, z: 0, y: SEA.h + VEHICLES[kind].float, dir: 0 };
    const game = { vehicles: [boat], player: {}, gen: { tile: () => SEA } };
    const scene = new THREE.Scene();
    const view = new Vehicles(scene, game, models());
    const wake = () => scene.getObjectByName('boat foam');
    view.update(0);
    expect(wake()).toBeUndefined();

    for (let frame = 1; frame <= 6; frame++) {
      boat.x += 0.27;
      view.update(frame * 0.06);
    }
    const { geometry } = wake();
    const { position, color } = geometry.attributes;
    const activeVertices = () => Array.from({ length: geometry.drawRange.count / 6 * 4 }, (_, i) => i);
    const vertices = activeVertices();
    expect(vertices.some((i) => position.getZ(i) < -VEHICLES[kind].halfWidth)).toBe(true);
    expect(vertices.some((i) => position.getZ(i) > VEHICLES[kind].halfWidth)).toBe(true);
    expect(vertices.some((i) => position.getY(i) > SEA.h + 0.15)).toBe(true);
    const opacity = Math.max(...vertices.map((i) => color.getW(i)));

    view.update(0.8);
    expect(wake().visible).toBe(true);
    expect(Math.max(...activeVertices().map((i) => color.getW(i)))).toBeLessThan(opacity);
    view.update(2);
    expect(wake().visible).toBe(false);
    boat.x += 20;
    view.update(2.1);
    expect(wake().visible).toBe(false);
  });

  it('gives propellers and rotors their own spinning part, and wheels their own rolling one', () => {
    expect(rig('plane')).toEqual([expect.objectContaining({ kind: 'spin', axis: 'x' })]);
    expect(rig('submarine')).toEqual([expect.objectContaining({ kind: 'spin', axis: 'x' })]);
    // the helicopter's rotor turns flat over the cabin, its tail rotor upright beside the fin
    expect(rig('helicopter').map((p) => [p.kind, p.axis])).toEqual([['spin', 'y'], ['spin', 'z']]);
    const [rotor] = rig('helicopter');
    expect(rotor.pivot[1]).toBeGreaterThan(3); // up on its mast
    for (const [kind, wheels] of [['trail_cart', 4], ['car', 4], ['motorbike', 2], ['tractor', 4]]) {
      const rolling = rig(kind).filter((p) => p.kind === 'roll');
      expect(rolling.length, kind).toBe(wheels);
      for (const p of rolling) {
        expect(p.axis, kind).toBe('z');
        // the hub is a radius above the ground the tyre stands on
        expect(p.pivot[1], kind).toBeCloseTo(p.radius, 5);
      }
    }
    expect(rig('boat').filter((p) => p.kind === 'row').map((p) => p.side).sort()).toEqual([-1, 1]);
    // a tank's two tracks run round together as one tread, drawn once for each place its links
    // stand, and its turret and gun turn together about the middle of the turret
    expect(rig('tank').map((p) => p.kind)).toEqual(['tread', 'aim']);
    const [tread, turret] = rig('tank');
    expect(turret.axis).toBe('y');
    expect(rig('tank@3').map((p) => p.kind)).toEqual(['tread']); // no turret until it is fitted
    expect(tread).toMatchObject({ kind: 'tread' });
    expect(tread.frames.length).toBe(3);
    expect(tread.step).toBeCloseTo(VEHICLES.tank.modelSize, 5); // a link comes round for every cell of ground
    expect(tread.model).toBe(tread.frames[0]);
    // the frames are the same track, the links coloured in further round each time
    expect(Array.from(tread.frames[1].pos)).toEqual(Array.from(tread.frames[0].pos));
    expect(Array.from(tread.frames[1].col)).not.toEqual(Array.from(tread.frames[0].col));
    // and the tracks are gone from the body: nothing of it out past the hull below the skirts
    const body = models().get('tank'), size = VEHICLES.tank.modelSize;
    for (let i = 0; i < body.pos.length; i += 3) {
      if (body.pos[i + 1] < 4 * size - 1e-6) expect(Math.abs(body.pos[i + 2])).toBeLessThanOrEqual(4 * size + 1e-6);
    }
  });

  it('keeps the moving parts out of the body, and every turning thing round its hub', () => {
    // a part is built where it sits: its pivot lies inside its own extent
    for (const key of ['plane', 'submarine', 'helicopter', 'car', 'tractor', 'motorbike']) {
      for (const p of rig(key)) {
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < p.model.pos.length; i++) {
          lo[i % 3] = Math.min(lo[i % 3], p.model.pos[i]);
          hi[i % 3] = Math.max(hi[i % 3], p.model.pos[i]);
        }
        for (let a = 0; a < 3; a++) {
          if ('xyz'[a] === p.axis) continue; // along the axle it can sit anywhere
          expect(p.pivot[a], `${key} ${p.kind} axis ${a}`).toBeGreaterThanOrEqual(lo[a] - 1e-6);
          expect(p.pivot[a], `${key} ${p.kind} axis ${a}`).toBeLessThanOrEqual(hi[a] + 1e-6);
        }
        if (p.kind === 'roll') expect(hi[1] - lo[1], key).toBeCloseTo(p.radius * 2, 5); // a wheel is as tall as it is round
      }
    }
    // a turning wheel shows its tread all the way round, the face it stood on included
    const wheel = rig('car')[0].model;
    let under = 0;
    for (let i = 1; i < wheel.norm.length; i += 3) if (wheel.norm[i] === -1) under++;
    expect(under).toBeGreaterThan(0);
  });

  it('carries the small copies whole, with nothing loose', () => {
    const items = buildItemModels(models());
    for (const kind of BUILDABLE) {
      expect(items.get(kind)?.rig, kind).toBeUndefined();
      expect(items.get(VEHICLES[kind].frame), VEHICLES[kind].frame).toBeTruthy();
    }
  });
});

describe('the vehicle renderer', () => {
  const setUp = (kind, extra) => {
    const g = flatWorld(kind === 'boat' || kind === 'jetski' ? () => SEA : {});
    const v = park(g, kind, extra);
    return { g, v };
  };
  const figure = async (g) => {
    const { Vehicles } = await import('../../src/render/characters/characters.js');
    return new Vehicles(new THREE.Scene(), g, models());
  };
  const angle = (r, kind) => r.shown.get(1)?.parts.find((p) => p.spec.kind === kind)?.mesh.rotation;

  it('spins a propeller only while someone is aboard with fuel in the tank, and winds it down after', async () => {
    const { g, v } = setUp('plane');
    v.id = 1;
    const r = await figure(g);
    let clock = 0;
    const run = (seconds) => { for (let i = 0; i < seconds * 30; i++) r.update((clock += 1 / 30)); };
    run(1);
    expect(angle(r, 'spin').x).toBe(0); // parked and empty of crew
    g.player.riding = v.id;
    run(1);
    const idling = angle(r, 'spin').x;
    expect(idling).not.toBe(0);
    v.air = 2; // up and away: flat out
    run(2);
    expect(r.shown.get(1).power).toBeGreaterThan(0.9);
    // out of fuel the propeller runs down to a stop
    v.fuel = 0;
    run(20);
    expect(r.shown.get(1).power).toBeLessThan(0.01);
    const stopped = angle(r, 'spin').x;
    run(1);
    expect(angle(r, 'spin').x).toBeCloseTo(stopped, 2);
  });

  it('turns a helicopter\'s rotors, and dips its nose as it flies on', async () => {
    const { g, v } = setUp('helicopter', { y: 20, air: 2 });
    v.id = 1;
    g.player.riding = 1;
    const r = await figure(g);
    let clock = 0;
    for (let i = 0; i < 60; i++) {
      v.x += 0.6; // 18 tiles a second straight ahead
      r.update((clock += 1 / 30));
    }
    const [main, tail] = r.shown.get(1).parts;
    expect(main.mesh.rotation.y).not.toBe(0);
    expect(tail.mesh.rotation.z).not.toBe(0);
    expect(r.shown.get(1).group.rotation.z).toBeLessThan(-0.03);
  });

  it('rolls wheels forward with the ground covered, and back the other way', async () => {
    const { g, v } = setUp('car');
    v.id = 1;
    const r = await figure(g);
    let clock = 0;
    r.update((clock += 1 / 30));
    const radius = r.shown.get(1).parts[0].spec.radius;
    v.x += 0.5;
    r.update((clock += 1 / 30));
    const wheel = angle(r, 'roll');
    expect(wheel.z).toBeCloseTo(-0.5 / radius, 5); // rolling along +x turns the top of the wheel forward
    v.x -= 0.5;
    r.update((clock += 1 / 30));
    expect(wheel.z).toBeCloseTo(0, 5);
    // set down far away is not driving there
    v.x += 500;
    r.update((clock += 1 / 30));
    expect(wheel.z).toBeCloseTo(0, 5);
  });

  it('rows a boat\'s oars as it goes and rests them when it stops', async () => {
    const { g, v } = setUp('boat');
    v.id = 1;
    const r = await figure(g);
    let clock = 0;
    for (let i = 0; i < 40; i++) {
      v.x += 0.2;
      r.update((clock += 1 / 30));
    }
    const oars = r.shown.get(1).parts.filter((p) => p.spec.kind === 'row');
    expect(oars.length).toBe(2);
    expect(r.shown.get(1).row).toBeGreaterThan(0.5);
    expect(oars[0].mesh.rotation.y).toBeCloseTo(-oars[1].mesh.rotation.y, 5); // the two sweep together, mirrored
    for (let i = 0; i < 90; i++) r.update((clock += 1 / 30));
    expect(Math.abs(oars[0].mesh.rotation.y)).toBeLessThan(0.02);
  });

  it('runs a tank\'s tracks round with the ground covered, one frame of links at a time', async () => {
    const { g, v } = setUp('tank');
    v.id = 1;
    const r = await figure(g);
    let clock = 0;
    r.update((clock += 1 / 30));
    const { frames, spec } = r.shown.get(1).parts[0];
    const showing = () => {
      expect(frames.filter((m) => m.visible).length).toBe(1);
      return frames.findIndex((m) => m.visible);
    };
    expect(showing()).toBe(0);
    const drive = (links) => {
      v.x += spec.step * links;
      r.update((clock += 1 / 30));
      return showing();
    };
    expect(drive(1.01)).toBe(1);
    expect(drive(1)).toBe(2);
    expect(drive(1)).toBe(0); // round again
    expect(drive(0)).toBe(0); // standing still, the tracks stand still
    expect(drive(-2)).toBe(1); // and in reverse they run the other way
  });

  it('shows a fitted part at once, and drops a vehicle that is picked up', async () => {
    const { g, v } = setUp('helicopter', { stage: 2 });
    v.id = 1;
    const r = await figure(g);
    r.update(0.1);
    expect(r.shown.get(1).parts.length).toBe(0); // no rotor yet
    v.stage = 3;
    r.update(0.2);
    expect(r.shown.get(1).parts.length).toBe(1);
    expect(r.meshes.get(1)).toBe(r.shown.get(1).group);
    g.vehicles.length = 0;
    r.update(0.3);
    expect(r.shown.size).toBe(0);
    expect(r.meshes.size).toBe(0);
  });
});

describe('the jet ski', () => {
  it('is built from a hull and parts that can all be made, and listed with the others', () => {
    expect(VEHICLES.jetski).toMatchObject({ frame: 'jetski_hull', fuelCapacity: 100 });
    expect(VEHICLES.jetski.land).toBeFalsy();
    expect(VEHICLES.jetski.dive).toBeFalsy();
    expect(VEHICLES.jetski.speed).toBeGreaterThan(VEHICLES.boat.speed);
    expect(BUILDABLE).toContain('jetski');
    for (const id of ['jetski_hull', ...VEHICLES.jetski.parts.map(([id]) => id)]) {
      expect(recipeFor(id), id).toBeTruthy();
      for (const need of Object.keys(ingredients(recipeFor(id)))) expect(ITEMS[need], need).toBeTruthy();
    }
    const items = buildItemModels(models());
    for (const id of ['jetski', 'jetski_hull']) expect(items.get(id), id).toBeTruthy();
  });

  it('floats where a boat does, is fitted out on the water and ridden on it, never onto land', () => {
    const shore = 20; // sea to the west of x = 20, a beach beyond
    const g = flatWorld((x) => (x < shore ? SEA : {}));
    Object.assign(g.player, { x: 10.5, z: 10.5, y: WATER_Y });
    hold(g, 'jetski_hull');
    expect(g.launch(11, 10)).toBe(true);
    const v = g.vehicles[0];
    expect(v).toMatchObject({ kind: 'jetski', stage: 0 });
    expect(v.y).toBeCloseTo(WATER_Y + VEHICLES.jetski.float);
    for (const [id, n] of VEHICLES.jetski.parts) {
      g.inv.add(id, n);
      expect(g.fitPart(v), id).toBe(true);
    }
    expect(v.stage).toBeUndefined();
    expect(g.board(v)).toBe(true);
    for (let i = 0; i < 400; i++) {
      g.move(0.2, 0);
      g.physics(1 / 60, false);
    }
    expect(g.player.x).toBeLessThan(shore); // it runs up to the beach and no further
    expect(g.player.x).toBeGreaterThan(15);
    expect(v.fuel).toBeLessThan(100);
    expect(g.player.y).toBeCloseTo(WATER_Y + VEHICLES.jetski.float + VEHICLES.jetski.seat);
    expect(vehicleFits(g, 'jetski', 25.5, 10.5)).toBe(false);
  });
});

describe('the helicopter', () => {
  it('is built from a frame and parts that can all be made, and listed with the others', () => {
    expect(VEHICLES.helicopter).toMatchObject({ land: true, fly: true, frame: 'heli_frame', enclosed: true });
    expect(VEHICLES.helicopter.speed).toBeLessThan(VEHICLES.plane.speed);
    expect(BUILDABLE).toContain('helicopter');
    for (const id of ['heli_frame', ...VEHICLES.helicopter.parts.map(([id]) => id)]) {
      expect(recipeFor(id), id).toBeTruthy();
      for (const need of Object.keys(ingredients(recipeFor(id)))) expect(ITEMS[need], need).toBeTruthy();
    }
    const items = buildItemModels(models());
    for (const id of ['helicopter', 'heli_frame', 'rotor', 'landing_skids']) expect(items.get(id), id).toBeTruthy();
  });

  it('is set down in a clearing too narrow for an aircraft\'s wings', () => {
    // a lane four tiles wide between two hedges of trees
    const g = flatWorld();
    for (let x = -20; x <= 40; x++) for (const z of [8, 13]) g.world.set(x, z, { t: 'tree_oak' });
    expect(vehicleFits(g, 'helicopter', 10.5, 10.5, 0)).toBe(true);
    expect(vehicleFits(g, 'plane', 10.5, 10.5, 0)).toBe(false);
  });

  it('lifts off, flies, lands and is got out of like the aircraft', () => {
    const g = flatWorld();
    const v = park(g, 'helicopter');
    expect(g.board(v)).toBe(true);
    expect(g.flying).toBe(true);
    for (let i = 0; i < 60; i++) g.physics(1 / 60, true);
    expect(v.y).toBeGreaterThan(5);
    expect(v.air).toBeTruthy();
    for (let i = 0; i < 60; i++) g.move(0.4, 0);
    expect(g.player.x).toBeGreaterThan(20);
    expect(v.fuel).toBeLessThan(100);
    expect(g.dismount()).toBe(true);
    for (let i = 0; i < 600 && v.landing; i++) g.physics(1 / 60, false); // it flies itself down
    expect(v.y).toBe(0);
    expect(v.air).toBeUndefined();
    expect(g.player.riding).toBe(null);
  });
});
