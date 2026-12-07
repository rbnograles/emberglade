import { describe, it, expect } from 'vitest';
import { Game, VEHICLES } from '../../src/game/simulation/game.js';
import { normalizeVehicle, falls, fallHarm, SAFE_DROP, FALL_WEAR, FALL_JOLT } from '../../src/game/simulation/vehicle-rules.js';

// A game on hand-made ground, its height a function of x (and z).
function world(height = () => 0) {
  const g = new Game({ seed: 1 });
  const made = new Map();
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) made.set(key, (t = { h: height(x, z), bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null }));
    return t;
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: height(0, 0), vy: 0, health: 10 });
  return g;
}
const ride = (g, kind, extra = {}) => {
  const v = normalizeVehicle({ id: g.nextVehicleId++, kind, x: 0.5, z: 0.5, y: g.gen.tile(0, 0).h, dir: 0, ...extra });
  g.vehicles.push(v);
  g.player.riding = v.id;
  return v;
};
const events = (g, name) => {
  const seen = [];
  g.on((type, data) => { if (type === name) seen.push(data); });
  return seen;
};
// Drive along +x at full speed for a while, sixty frames a second; `each` is told every frame.
const drive = (g, seconds, each = () => {}) => {
  const step = VEHICLES[g.vehicle.kind].speed / 60;
  for (let i = 0; i < seconds * 60 && g.vehicle; i++) {
    g.move(step, 0);
    g.physics(1 / 60, false);
    each();
  }
};
const cliff = (high, edge = 10) => (x) => (x < edge ? high : 0);

describe('vehicles driven off an edge', () => {
  it('says which vehicles fall, and what a drop costs', () => {
    for (const kind of ['tank', 'car', 'trail_cart', 'motorbike', 'tractor']) expect(falls(kind), kind).toBe(true);
    for (const kind of ['plane', 'helicopter', 'boat', 'jetski', 'submarine', 'horse', 'pegasus']) expect(falls(kind), kind).toBe(false);
    expect(fallHarm(SAFE_DROP)).toEqual({ wear: 0, jolt: 0 });
    expect(fallHarm(1)).toEqual({ wear: 0, jolt: 0 });
    expect(fallHarm(SAFE_DROP + 10).wear).toBeCloseTo(10 * FALL_WEAR);
    expect(fallHarm(SAFE_DROP + 10).jolt).toBeCloseTo(10 * FALL_JOLT);
    expect(fallHarm(NaN)).toEqual({ wear: 0, jolt: 0 });
  });

  it('drops a tank off a cliff under gravity, rolling on, and lands it hard', () => {
    const g = world(cliff(20));
    const v = ride(g, 'tank');
    const crashes = events(g, 'crash'), hurts = events(g, 'hurt');
    const heights = [];
    drive(g, 5, () => heights.push(v.y));
    // it came down over several frames, not all at once
    expect(heights.filter((y) => y > 0.5 && y < 19.5).length).toBeGreaterThan(5);
    expect(v.y).toBe(0);
    expect(g.player.x).toBeGreaterThan(14); // still going forward
    expect(crashes).toEqual([expect.objectContaining({ drop: 20, hard: true })]);
    // seventeen tiles past the safe drop: the hull takes most of it, the crew a little
    expect(v.hp).toBeCloseTo(VEHICLES.tank.maxHp - 17 * FALL_WEAR);
    expect(g.player.health).toBeCloseTo(10 - 17 * FALL_JOLT * (1 - VEHICLES.tank.protect));
    expect(hurts.length).toBe(1);
    expect(g.player.riding).toBe(v.id);
    expect(g.fall).toBe(null);
  });

  it('takes a short drop in its stride, and drives down steps it could climb without falling at all', () => {
    const g = world(cliff(2));
    const v = ride(g, 'tank');
    const crashes = events(g, 'crash');
    drive(g, 4);
    expect(v.y).toBe(0);
    expect(crashes).toEqual([expect.objectContaining({ drop: 2, hard: false })]);
    expect(v.hp).toBe(VEHICLES.tank.maxHp);
    expect(g.player.health).toBe(10);

    // a staircase of one-tile steps down is driven, not fallen
    const stairs = world((x) => Math.max(0, 20 - Math.max(0, x - 5)));
    const t = ride(stairs, 'tank');
    const none = events(stairs, 'crash');
    drive(stairs, 8);
    expect(t.y).toBe(stairs.gen.tile(Math.floor(stairs.player.x), 0).h);
    expect(none.length).toBe(0);
  });

  it('wrecks a lighter vehicle on a long drop and throws its driver out, hurt', () => {
    const g = world(cliff(30));
    const v = ride(g, 'car');
    drive(g, 6);
    expect(v.hp).toBe(0);
    expect(g.player.riding).toBe(null);
    expect(g.player.health).toBeLessThan(10);
    expect(g.vehicles).toContain(v); // left where it landed, to be repaired
    expect(v.y).toBe(0);
  });

  it('will not let the driver out until it has landed', () => {
    const g = world(cliff(20));
    const v = ride(g, 'tank');
    let tried = false;
    drive(g, 5, () => {
      if (!tried && g.fall) {
        tried = true;
        expect(g.dismount()).toBe(false);
      }
    });
    expect(tried).toBe(true);
    expect(g.dismount()).toBe(true);
    expect(v.y).toBe(0);
  });

  it('leaves a mount to pick its own way: it will not step off a cliff, though a machine drives off', () => {
    const g = world(cliff(20));
    const v = ride(g, 'horse');
    const crashes = events(g, 'crash');
    drive(g, 4);
    expect(v.y).toBe(20); // it stops at the edge
    expect(g.player.x).toBeLessThan(10);
    expect(v.hp).toBe(VEHICLES.horse.maxHp);
    expect(crashes.length).toBe(0);
  });

  it('comes down onto a shelf of rock below the edge, not the ground under it', () => {
    // past the edge, a shelf of rock from 7 to 8 over open ground: the tank lands on the shelf
    const g = world(cliff(20));
    for (let x = 10; x < 60; x++) for (let z = -6; z <= 6; z++) Object.assign(g.gen.tile(x, z), { slabs: [[7, 8]] });
    const v = ride(g, 'tank');
    const crashes = events(g, 'crash');
    drive(g, 4);
    expect(v.y).toBe(8);
    expect(crashes).toEqual([expect.objectContaining({ drop: 12 })]);
  });

  it('drives into no rock face, whatever lies below: a mountain with a cave inside is a wall', () => {
    const g = world((x) => (x < 10 ? 20 : 30));
    for (let x = 10; x < 60; x++) for (let z = -6; z <= 6; z++) Object.assign(g.gen.tile(x, z), { hollows: [[8, 12]] });
    ride(g, 'car');
    drive(g, 4);
    expect(g.player.x).toBeLessThan(10);
    expect(g.vehicle.y).toBe(20);
  });
});
