import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Game, VEHICLES } from '../../src/game/simulation/game.js';
import { normalizeVehicle } from '../../src/game/simulation/vehicle-rules.js';
import { CANNON, crushable, bladeHeight, craterReach, blastPower, aimAt } from '../../src/game/combat/tank.js';
import { buildModels } from '../../src/render/engine/models.js';

// A game on hand-made ground: flat at height 0 except where `tiles` says otherwise (a function of
// x and z, or a table of 'x,z' keys). `wild` lists what grows there of itself, as the world
// generator would place it. Ground that is dug or cut is written back into the same tiles.
function flatWorld(tiles = {}, wild = {}) {
  const g = new Game({ seed: 1 });
  const made = new Map();
  const tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) made.set(key, (t = { h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null, ...(typeof tiles === 'function' ? tiles(x, z) : tiles[key]) }));
    return t;
  };
  g.gen.tile = tile;
  g.gen.setGround = (x, z, ground) => Object.assign(tile(x, z), { hollows: undefined, slabs: undefined, put: undefined }, ground);
  g.gen.object = (x, z) => (wild[x + ',' + z] ? { t: wild[x + ',' + z] } : null);
  g.gen.settlementAt = () => null;
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0, health: 10 });
  return g;
}
const ride = (g, kind, extra = {}) => {
  const v = normalizeVehicle({ id: g.nextVehicleId++, kind, x: 0.5, z: 0.5, y: 0, dir: 0, ...extra });
  g.vehicles.push(v);
  g.player.riding = v.id;
  return v;
};
// Drive along +x for a while, as the frame loop would at sixty frames a second.
const drive = (g, seconds) => {
  const step = VEHICLES[g.vehicle.kind].speed / 60;
  for (let i = 0; i < seconds * 60; i++) {
    g.move(step, 0);
    g.physics(1 / 60, false);
  }
};
const events = (g, name) => {
  const seen = [];
  g.on((type, data) => { if (type === name) seen.push(data); });
  return seen;
};

describe('the tank\'s rules', () => {
  it('crushes only what grows wild', () => {
    expect(crushable({ t: 'tree_oak' })).toBe(true);
    expect(crushable({ t: 'bush' })).toBe(true);
    expect(crushable({ t: 'flower' })).toBe(true);
    expect(crushable({ t: 'tree_oak', placed: true })).toBe(false);
    expect(crushable({ t: 'stone_wall' })).toBe(false);
    expect(crushable({ t: 'chest' })).toBe(false);
    expect(crushable(null)).toBe(false);
  });

  it('cuts ground to the step it climbs near its middle and lets it rise further out, on the block grid', () => {
    expect(bladeHeight(0, 0.5, 1.05, 0.6)).toBe(1);
    expect(bladeHeight(0, 0.7, 1.05, 0.6)).toBe(1); // the farthest the middle of the next tile can be
    expect(bladeHeight(0, 1.5, 1.05, 0.6)).toBe(1);
    expect(bladeHeight(0, 3.5, 1.05, 0.6)).toBe(3); // 1.05 + 2.1, down to the block below
    expect(bladeHeight(2.5, 0, 1.05, 0.6)).toBe(3);
  });

  it('blasts a round crater, hurting the nearest worst', () => {
    expect(craterReach(0)).toBeCloseTo(CANNON.radius);
    expect(craterReach(CANNON.radius)).toBe(0);
    expect(craterReach(1)).toBeLessThan(craterReach(0.5));
    expect(blastPower(0)).toBe(CANNON.damage);
    expect(blastPower(2)).toBeLessThan(blastPower(1));
    expect(blastPower(CANNON.radius + 1)).toBe(0);
  });

  it('aims as a vehicle points: along +x at 0, toward -z as it grows', () => {
    expect(aimAt(0, 0, 5, 0)).toBeCloseTo(0);
    expect(aimAt(0, 0, 0, -5)).toBeCloseTo(Math.PI / 2);
    expect(VEHICLES.tank).toMatchObject({ bulldoze: true, cannon: true });
  });
});

describe('the tank on the move', () => {
  it('crushes the trees in its way, which grow back, and still stops at a wall', () => {
    const g = flatWorld({}, { '6,0': 'tree_oak', '9,1': 'tree_pine', '11,0': 'bush', '7,8': 'tree_oak' });
    g.world.set(24, 0, { t: 'stone_wall', placed: true });
    for (let z = -2; z <= 2; z++) g.world.set(24, z, { t: 'stone_wall', placed: true });
    const hits = events(g, 'hit');
    ride(g, 'tank');
    drive(g, 8);
    for (const at of ['6,0', '9,1', '11,0']) {
      const [x, z] = at.split(',').map(Number);
      expect(g.world.get(x, z), at).toBe(null);
      expect(g.world.over.get(at), at).toMatchObject({ t: 'empty', regrow: expect.any(Number) }); // it grows back
    }
    expect(g.world.get(7, 8)).toMatchObject({ t: 'tree_oak' }); // well off to the side, untouched
    expect(hits.filter((h) => h.destroyed).length).toBe(3);
    // the wall is built, and is not ground down or driven through
    expect(g.player.x).toBeGreaterThan(14);
    expect(g.player.x).toBeLessThan(24 - VEHICLES.tank.halfLength);
    expect(g.world.get(24, 0)).toMatchObject({ t: 'stone_wall' });
  });

  it('grinds a ramp up a mountain too steep to drive, where a car is stopped', () => {
    const mountain = (x) => (x >= 10 ? { h: Math.min(14, (x - 9) * 2.5) } : {});
    const car = flatWorld(mountain);
    ride(car, 'car');
    drive(car, 6);
    expect(car.player.x).toBeLessThan(10);

    const g = flatWorld(mountain);
    const v = ride(g, 'tank');
    drive(g, 30);
    expect(g.player.x).toBeGreaterThan(18);
    expect(v.y).toBeGreaterThan(7); // it has climbed
    expect(g.gen.tile(16, 0).h).toBeLessThan(14); // the ground it went over has been cut down
    expect(g.gen.tile(16, 6).h).toBe(14); // and the mountain beside its path left as it was
    expect(v.fuel).toBeLessThan(100);
    // The ramp still climbs to the top at an average of at least one full cube per two tiles.
    const end = Math.floor(g.player.x) - 3;
    for (let x = 10; x < end; x++) {
      expect(g.gen.tile(x, 0).h - g.gen.tile(x - 1, 0).h, 'at ' + x).toBeLessThanOrEqual(VEHICLES.tank.climb);
    }
    let top = 10;
    while (g.gen.tile(top, 0).h < 14) top++;
    expect(14 / (top - 9)).toBeGreaterThanOrEqual(0.5);
  });

  it('drives into a tunnel it fits rather than cutting the mountain over it', () => {
    // a mountain from x = 10, with a tunnel through it three high and five wide
    const tunnel = (x, z) => (x < 10 ? {} : Math.abs(z) <= 2 ? { h: 10, hollows: [[0, 3]] } : { h: 10 });
    const g = flatWorld(tunnel);
    const v = ride(g, 'tank');
    drive(g, 6);
    expect(g.player.x).toBeGreaterThan(18);
    expect(v.y).toBe(0);
    for (let x = 10; x < 18; x++) expect(g.gen.tile(x, 0).h, 'roof at ' + x).toBe(10);
  });

  it('leaves settlements, building plots and water alone, and does no work without fuel', () => {
    const mountain = (x) => (x >= 10 ? { h: 10 } : {});
    const settled = flatWorld(mountain);
    settled.gen.settlementAt = (x) => (x >= 10 ? { kind: 'village' } : null);
    ride(settled, 'tank');
    drive(settled, 10);
    expect(settled.player.x).toBeLessThan(10);
    expect(settled.gen.tile(10, 0).h).toBe(10);

    const built = flatWorld(mountain);
    for (let z = -3; z <= 3; z++) built.world.setFloor(10, z, 'wood_floor');
    ride(built, 'tank');
    drive(built, 10);
    expect(built.player.x).toBeLessThan(10);
    expect(built.gen.tile(10, 0).h).toBe(10);

    const dry = flatWorld(mountain);
    ride(dry, 'tank', { fuel: 0 });
    drive(dry, 5);
    expect(dry.gen.tile(10, 0).h).toBe(10);
  });
});

describe('the tank\'s cannon', () => {
  it('fires where it is aimed, blasts a crater, flattens what grows there and kills what is near', () => {
    const g = flatWorld({}, { '20,0': 'tree_oak' });
    g.world.set(19, 2, { t: 'stone_wall', placed: true });
    const v = ride(g, 'tank');
    const foe = g.spawnEnemy(21.5, 0.5, 'gloomling');
    const fired = events(g, 'tankfire'), blasts = events(g, 'shellburst');
    const shell = g.fireCannon({ x: 20.5, y: 0, z: 0.5 });
    expect(shell).toBeTruthy();
    expect(v.aim).toBeCloseTo(0, 5);
    expect(fired.length).toBe(1);
    expect(g.fireCannon({ x: 20.5, y: 0, z: 0.5 })).toBe(null); // reloading
    for (let i = 0; i < 300 && g.shells.length; i++) g.updateShells(1 / 60);
    expect(g.shells.length).toBe(0);
    expect(blasts.length).toBe(1);
    expect(Math.hypot(blasts[0].x - 20.5, blasts[0].z - 0.5)).toBeLessThan(1); // it landed where aimed
    expect(g.gen.tile(20, 0).h).toBeLessThanOrEqual(-2); // a crater
    expect(g.gen.tile(21, 1).h).toBeLessThan(0);
    expect(g.gen.tile(25, 0).h).toBe(0); // and none past its edge
    expect(g.world.get(20, 0)).toBe(null); // the tree is flattened, to grow back
    expect(g.enemies).not.toContain(foe);
    // what was built is spared, and so is the ground under it
    expect(g.world.get(19, 2)).toMatchObject({ t: 'stone_wall' });
    expect(g.gen.tile(19, 2).h).toBe(0);
    // a burst this far off does the tank and its crew no harm
    expect(v.hp).toBe(VEHICLES.tank.maxHp);
    expect(g.player.health).toBe(10);
    // reloaded, it fires again, and burns a little fuel each time
    const fuel = v.fuel;
    g.updateShells(CANNON.reload);
    expect(g.fireCannon({ x: 0.5, y: 0, z: 20.5 })).toBeTruthy();
    expect(v.aim).toBeCloseTo(-Math.PI / 2, 5);
    expect(v.fuel).toBeLessThan(fuel);
  });

  it('hurts its own tank, and the crew inside, when a shell bursts beside it', () => {
    const g = flatWorld();
    const v = ride(g, 'tank');
    const hits = events(g, 'vehiclehit');
    // aimed at the ground just past the end of the gun: the shell bursts a tile and a half from the hull
    g.fireCannon({ x: 5.5, y: 0, z: 0.5 });
    for (let i = 0; i < 120 && g.shells.length; i++) g.updateShells(1 / 60);
    expect(g.shells.length).toBe(0);
    const tankLost = VEHICLES.tank.maxHp - v.hp, crewLost = 10 - g.player.health;
    expect(tankLost).toBeGreaterThan(3);
    expect(crewLost).toBeGreaterThan(0);
    expect(crewLost).toBeLessThan(tankLost); // the hull takes most of it
    expect(hits.length).toBe(1);
    expect(g.knock?.x).toBeLessThan(0); // and it is rocked back, away from the burst

    // nearer still, the blow is harder; the tank can be wrecked by its own gun
    const close = flatWorld();
    const w = ride(close, 'tank', { hp: 1 });
    close.blast(w.x + VEHICLES.tank.halfLength + 0.2, 0, w.z);
    expect(w.hp).toBe(0);
    expect(close.player.riding).toBe(null); // thrown out of the wreck
    // the same burst from further off hurts less
    const a = flatWorld(), b = flatWorld();
    ride(a, 'tank');
    ride(b, 'tank');
    a.blast(0.5 + VEHICLES.tank.halfLength + 0.3, 0, 0.5);
    b.blast(0.5 + VEHICLES.tank.halfLength + 2.3, 0, 0.5);
    expect(a.vehicle.hp).toBeLessThan(b.vehicle.hp);
  });

  it('damages the vehicles standing nearby, which take the whole blow with nobody inside', () => {
    const g = flatWorld();
    const tank = ride(g, 'tank'); // the one firing, well away from the burst
    const park = (kind, x, z, extra = {}) => {
      const v = normalizeVehicle({ id: g.nextVehicleId++, kind, x, z, y: 0, dir: 0, ...extra });
      g.vehicles.push(v);
      return v;
    };
    const at = { x: 30.5, y: 0, z: 0.5 };
    const car = park('car', 30.5, 4.5); // its side about two tiles from the burst
    const parkedTank = park('tank', 30.5, -3.5); // its side about a tile and a half off
    const bike = park('motorbike', 30.5, 2.6, { hp: 2 }); // close, and nearly done for
    const far = park('car', 30.5, 12.5);
    const frame = park('car', 27.5, 0.5, { stage: 2 }); // still being built
    const said = events(g, 'toast');
    g.blast(at.x, at.y, at.z);
    const lost = (v) => VEHICLES[v.kind].maxHp - v.hp;
    expect(lost(car)).toBeGreaterThan(0);
    expect(lost(car)).toBeCloseTo(blastPower(4.5 - 0.5 - VEHICLES.car.halfWidth), 5); // the whole blow, nothing shared
    expect(lost(parkedTank)).toBeGreaterThan(lost(car)); // nearer, so harder hit
    expect(far.hp).toBe(VEHICLES.car.maxHp);
    expect(frame.hp).toBe(VEHICLES.car.maxHp);
    expect(bike.hp).toBe(0); // wrecked where it stands, to be repaired
    expect(g.vehicles).toContain(bike);
    expect(said.some((t) => /motorbike is wrecked/.test(t.text))).toBe(true);
    // and the tank that fired, far off, is untouched, its crew still aboard
    expect(tank.hp).toBe(VEHICLES.tank.maxHp);
    expect(g.player.riding).toBe(tank.id);

    // an empty tank takes the whole of a blow its crew would otherwise share some of
    const crewed = flatWorld(), empty = flatWorld();
    const inside = ride(crewed, 'tank');
    const parkedEmpty = normalizeVehicle({ id: empty.nextVehicleId++, kind: 'tank', x: 0.5, z: 0.5, y: 0, dir: 0 });
    empty.vehicles.push(parkedEmpty);
    Object.assign(empty.player, { x: -40.5, z: 0.5 });
    crewed.blast(5.5, 0, 0.5);
    empty.blast(5.5, 0, 0.5);
    expect(lost(parkedEmpty)).toBeGreaterThan(lost(inside));
  });

  it('only fires from a tank that is sound and fuelled', () => {
    const g = flatWorld();
    expect(g.fireCannon({ x: 10, y: 0, z: 0 })).toBe(null); // on foot
    ride(g, 'car');
    expect(g.fireCannon({ x: 10, y: 0, z: 0 })).toBe(null);
    const dry = flatWorld();
    ride(dry, 'tank', { fuel: 0 });
    expect(dry.fireCannon({ x: 10, y: 0, z: 0 })).toBe(null);
    const wrecked = flatWorld();
    ride(wrecked, 'tank', { hp: 0 });
    expect(wrecked.fireCannon({ x: 10, y: 0, z: 0 })).toBe(null);
  });

  it('is only swallowed by water, leaving no crater', () => {
    const g = flatWorld((x) => (x >= 12 ? { h: -0.3, water: true, bed: -6 } : {}));
    ride(g, 'tank');
    const splashes = events(g, 'shellsplash'), blasts = events(g, 'shellburst');
    g.fireCannon({ x: 20.5, y: -0.3, z: 0.5 });
    for (let i = 0; i < 300 && g.shells.length; i++) g.updateShells(1 / 60);
    expect(splashes.length).toBe(1);
    expect(blasts.length).toBe(0);
    expect(g.gen.tile(20, 0).bed).toBe(-6);
  });

  it('turns the turret on the tank to face where the gun is aimed', async () => {
    const g = flatWorld();
    const v = ride(g, 'tank');
    const { Vehicles } = await import('../../src/render/characters/characters.js');
    const r = new Vehicles(new THREE.Scene(), g, buildModels());
    g.aimCannon({ x: 0.5, z: -20 }); // a quarter turn to the left of the way it points
    let clock = 0;
    for (let i = 0; i < 60; i++) r.update((clock += 1 / 30));
    const turret = r.shown.get(v.id).parts.find((p) => p.spec.kind === 'aim');
    expect(turret.mesh.rotation.y).toBeCloseTo(Math.PI / 2, 2);
  });
});
