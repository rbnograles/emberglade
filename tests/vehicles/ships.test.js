import { describe, it, expect } from 'vitest';
import { Game, VEHICLES, ENEMY_KINDS } from '../../src/game/simulation/game.js';
import { normalizeVehicle } from '../../src/game/simulation/vehicle-rules.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES } from '../../src/game/equipment/crafting.js';
import { ROLES, villagersOf } from '../../src/game/settlements/villagers.js';
import { SHIP_CANNON, CANNON } from '../../src/game/combat/tank.js';
import { WATER_Y } from '../../src/world/generation/worldgen.js';
import { buildModels } from '../../src/render/engine/models.js';
import { DOCK } from '../../src/game/story/quests.js';

// A game on a flat sea, deep enough for a ship: everything is salt water, with a bed at -5.
function sea() {
  const g = new Game({ seed: 1 });
  const made = new Map();
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) made.set(key, (t = { h: WATER_Y, bed: -5, water: true, salt: true, biome: 'ocean', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null }));
    return t;
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0, health: 10 });
  return g;
}
const ride = (g, kind, extra = {}) => {
  const v = normalizeVehicle({ id: g.nextVehicleId++, kind, x: 0.5, z: 0.5, y: WATER_Y + VEHICLES[kind].float, dir: 0, ...extra });
  g.vehicles.push(v);
  g.player.riding = v.id;
  return v;
};

describe('a cutter and a galleon', () => {
  it('are in the vehicle table with the holds, hulls and weapons planned for them', () => {
    expect(VEHICLES.cutter).toMatchObject({ hold: 12, frame: 'cutter_hull' });
    expect(VEHICLES.galleon).toMatchObject({ hold: 24, frame: 'galleon_hull', cannon: true, ship: true });
    expect(VEHICLES.cutter.speed).toBeGreaterThan(VEHICLES.boat.speed);
    expect(VEHICLES.galleon.speed).toBeLessThan(VEHICLES.boat.speed);
    expect(VEHICLES.cutter.maxHp).toBeGreaterThan(VEHICLES.boat.maxHp);
    expect(VEHICLES.galleon.maxHp).toBeGreaterThan(VEHICLES.cutter.maxHp);
    expect(VEHICLES.cutter.cannon).toBeFalsy();
    expect(VEHICLES.galleon.parts.find(([id]) => id === 'cannon')).toEqual(['cannon', 2]);
    expect(VEHICLES.cutter.fuelCapacity).toBeUndefined(); // sail only, like the boat
    expect(VEHICLES.galleon.fuelCapacity).toBeUndefined();
  });

  it('are made from a hull crafted at the bench, and the hulls and guns are sold at a port', () => {
    for (const hull of ['cutter_hull', 'galleon_hull']) {
      expect(ITEMS[hull].frame).toBe(true);
      expect(RECIPES.some((r) => r.out === hull && r.station === 'workbench')).toBe(true);
    }
    expect(ITEMS.cutter.vehicle).toBe('cutter');
    expect(ITEMS.galleon.vehicle).toBe('galleon');
    for (const id of ['cutter_hull', 'galleon_hull', 'cannon']) expect(ROLES.harbourmaster.sells.some(([sold]) => sold === id), id).toBe(true);
    for (const [id] of ROLES.harbourmaster.sells) expect(ITEMS[id], id).toBeTruthy();
  });

  it('have a sculpture for every step of their build, and a small one to hold', () => {
    const m = buildModels();
    for (const kind of ['cutter', 'galleon']) {
      const steps = VEHICLES[kind].parts.length;
      for (let done = 0; done < steps; done++) expect(m.get(kind + '@' + done)?.nv, `${kind}@${done}`).toBeGreaterThan(0);
      expect(m.get(kind).nv).toBeGreaterThan(m.get(kind + '@0').nv); // the parts add to the hull
      expect(m.get(kind + '#item')?.nv).toBeGreaterThan(0);
      expect(m.get(VEHICLES[kind].frame)?.nv).toBeGreaterThan(0);
    }
    expect(m.get('galleon').nv).toBeGreaterThan(m.get('cutter').nv);
  });
});

describe('the galleon\'s guns', () => {
  it('fire from a ship that needs no fuel, with their own reload, and burst under the water', () => {
    const g = sea();
    const v = ride(g, 'galleon');
    expect(SHIP_CANNON.reload).toBeGreaterThan(CANNON.reload - 1e-9);
    expect(SHIP_CANNON.range).toBeLessThan(CANNON.range);
    const burst = [];
    g.on((type, data) => type === 'shellburst' && burst.push(data));
    const shell = g.fireCannon({ x: 20.5, y: WATER_Y, z: 0.5 });
    expect(shell).toBeTruthy();
    expect(shell).toMatchObject({ ship: true, range: SHIP_CANNON.range, power: SHIP_CANNON.power });
    expect(v.fuel).toBeUndefined(); // no NaN from a ship with no tank
    expect(Number.isNaN(v.hp)).toBe(false);
    expect(g.fireCannon({ x: 20.5, y: WATER_Y, z: 0.5 })).toBe(null); // reloading
    for (let i = 0; i < 400 && g.shells.length; i++) g.updateShells(1 / 60);
    expect(g.shells.length).toBe(0);
    expect(burst.length).toBe(1);
    expect(Math.abs(burst[0].x - 20.5)).toBeLessThan(2); // where it was aimed
    expect(g.gen.tile(20, 0).bed).toBe(-5); // no crater in the sea bed
    expect(v.hp).toBe(VEHICLES.galleon.maxHp); // and none of it came back on the ship
  });

  it('hurt a creature of the sea where the shell goes under, but a tank\'s are not those', () => {
    const g = sea();
    ride(g, 'galleon');
    const foe = g.spawnEnemy(20.5, 0.5, 'snapper');
    foe.y = -4;
    const hp = foe.hp;
    g.fireCannon({ x: 20.5, y: WATER_Y, z: 0.5 });
    for (let i = 0; i < 400 && g.shells.length; i++) g.updateShells(1 / 60);
    expect(g.enemies.includes(foe) ? foe.hp : 0).toBeLessThan(hp);
    // the same shell from a tank (not a ship's) is swallowed by the water with no burst
    const t = sea();
    const tank = ride(t, 'tank', { y: 0 });
    tank.y = 0;
    const burst = [];
    t.on((type, data) => type === 'shellburst' && burst.push(data));
    t.fireCannon({ x: 20.5, y: WATER_Y, z: 0.5 });
    for (let i = 0; i < 400 && t.shells.length; i++) t.updateShells(1 / 60);
    expect(burst.length).toBe(0);
  });

  it('are the galleon\'s alone: a cutter and a boat have none', () => {
    for (const kind of ['cutter', 'boat']) {
      const g = sea();
      ride(g, kind);
      expect(g.fireCannon({ x: 20.5, y: WATER_Y, z: 0.5 })).toBe(null);
    }
  });
});

describe('big cargo runs', { timeout: 120000 }, () => {
  let found = null;
  const twoPorts = () => {
    if (found) return found;
    for (let seed = 1; seed < 40; seed++) {
      const g = new Game({ seed, landmarks: 1 });
      for (const a of g.gen.portsNear(0, 0, 1400)) {
        const b = g.gen.portsNear(a.x, a.z, 900).find((p) => p !== a && Math.hypot(p.x - a.x, p.z - a.z) >= 120);
        if (b) return (found = { seed, a: a.key });
      }
    }
    throw new Error('no two ports');
  };
  const world = () => {
    const { seed, a } = twoPorts(), g = new Game({ seed, landmarks: 1 });
    g.spawnTimer = g.golemTimer = Infinity;
    const port = g.gen.portsNear(0, 0, 1500).find((p) => p.key === a) ?? g.gen.portsNear(g.gen.portsNear(0, 0, 1400)[0].x, g.gen.portsNear(0, 0, 1400)[0].z, 1500).find((p) => p.key === a);
    return { g, keeper: villagersOf(port, g.seed)[0] };
  };
  const ship = (g, kind, x, z) => {
    const b = normalizeVehicle({ id: g.nextVehicleId++, kind, x, z, y: -0.6, dir: 0 });
    g.vehicles.push(b);
    return b;
  };
  // the first round at which the harbourmaster offers a big run
  const bigRound = (g, keeper) => {
    for (let round = 0; round < 60; round++) {
      g.quests.done[keeper.id] = round;
      if (g.quests.offer(keeper).n >= 8) return round;
    }
    throw new Error('no big run');
  };

  it('are never offered without a ship alongside, and are offered with one, needing a hold that fits', () => {
    const { g, keeper } = world();
    for (let round = 0; round < 40; round++) {
      g.quests.done[keeper.id] = round;
      expect(g.quests.offer(keeper).n, 'round ' + round).toBeLessThanOrEqual(6);
    }
    ship(g, 'boat', keeper.x + 2, keeper.z + 1); // a boat's hold is six: still no big run
    for (let round = 0; round < 40; round++) {
      g.quests.done[keeper.id] = round;
      expect(g.quests.offer(keeper).n).toBeLessThanOrEqual(6);
    }
    const galleon = ship(g, 'galleon', keeper.x + 3, keeper.z + 1);
    const round = bigRound(g, keeper), q = g.quests.offer(keeper);
    expect(q.n).toBeGreaterThanOrEqual(8);
    expect(q.n).toBeLessThanOrEqual(24);
    expect(q.text).toMatch(/by ship/);
    expect(q.coins).toBe(Math.round(12 + q.far / 6 + q.n * 5));
    // a cutter's hold of twelve gives runs no bigger than that
    g.vehicles.splice(g.vehicles.indexOf(galleon), 1);
    ship(g, 'cutter', keeper.x + 3, keeper.z + 1);
    for (let r = 0; r < 60; r++) {
      g.quests.done[keeper.id] = r;
      expect(g.quests.offer(keeper).n).toBeLessThanOrEqual(12);
    }
    expect(round).toBeGreaterThanOrEqual(0);
  });

  it('load into the nearest ship that has room, say which, and are lost with it', () => {
    const { g, keeper } = world();
    const far = ship(g, 'galleon', keeper.x + DOCK - 1, keeper.z);
    const near = ship(g, 'galleon', keeper.x + 2, keeper.z + 1);
    bigRound(g, keeper);
    const q = g.quests.offer(keeper), toasts = [];
    g.on((type, data) => type === 'toast' && toasts.push(data.text));
    expect(g.quests.accept(keeper)).toBe(true);
    expect(near.hold).toMatchObject({ n: q.n, job: q.id });
    expect(far.hold).toBeUndefined();
    expect(toasts.some((t) => new RegExp(`${q.n} crates loaded into the galleon`).test(t))).toBe(true);
    g.damageVehicle(VEHICLES.galleon.maxHp + 1, null, near);
    expect(near.hold).toBeUndefined();
    expect(g.quests.active.size).toBe(0);
  });

  it('are not offered for a ship that already carries a load, nor one that is wrecked', () => {
    const { g, keeper } = world();
    const galleon = ship(g, 'galleon', keeper.x + 3, keeper.z + 1);
    bigRound(g, keeper);
    galleon.hold = { n: 3, goods: 'ore', job: 'other' }; // loaded for some other job
    for (let r = 0; r < 60; r++) {
      g.quests.done[keeper.id] = r;
      expect(g.quests.offer(keeper).n).toBeLessThanOrEqual(6);
    }
    galleon.hold = undefined;
    bigRound(g, keeper); // empty again: offered again
    galleon.hp = 0;
    for (let r = 0; r < 60; r++) {
      g.quests.done[keeper.id] = r;
      expect(g.quests.offer(keeper).n).toBeLessThanOrEqual(6);
    }
  });
});

describe('what a ship\'s shell and a dismantled ship leave', () => {
  it('takes a slot for each part that does not stack, and loses none of them', () => {
    const g = sea();
    const v = normalizeVehicle({ id: g.nextVehicleId++, kind: 'cutter', x: 3.5, z: 0.5, y: -0.6, dir: 0, stage: 1 }); // the frame and both sails
    g.vehicles.push(v);
    for (let i = 0; i < g.capacity; i++) g.inv.slots[i] = { id: 'stone', n: 1 };
    g.inv.slots[0] = g.inv.slots[1] = null; // two free: the hull and two sails need three
    expect(g.pickupVehicle(v)).toBe(false);
    expect(g.vehicles).toContain(v);
    g.inv.slots[2] = null;
    expect(g.pickupVehicle(v)).toBe(true);
    expect(g.inv.count('sail')).toBe(2);
    expect(g.inv.count('cutter_hull')).toBe(1);
  });

  it('does not hurt the ship that fired it, nor its crew, nor the plants of the bed, when it bursts close by', () => {
    const g = sea();
    const v = ride(g, 'galleon');
    g.world.set(6, 0, { t: 'kelp' }); // growing on the bed, a few tiles abeam
    g.world.set(7, 1, { t: 'clam' });
    const kelp = g.world.get(6, 0), hp = g.player.health;
    expect(kelp?.t).toBe('kelp');
    g.fireCannon({ x: 6.5, y: WATER_Y, z: 0.5 }); // a click on the water close beside the hull
    for (let i = 0; i < 400 && g.shells.length; i++) g.updateShells(1 / 60);
    expect(v.hp).toBe(VEHICLES.galleon.maxHp);
    expect(g.player.health).toBe(hp);
    expect(g.world.get(6, 0)?.t).toBe('kelp');
    expect(g.world.get(7, 1)?.t).toBe('clam');
  });

  it('does not pay a harbourmaster\'s job with a free hull or gun', () => {
    const g = new Game({ seed: 1, landmarks: 1 });
    const port = g.gen.portsNear(0, 0, 1500)[0] ?? g.gen.portsNear(g.gen.portsNear(0, 0, 3000)[0].x, g.gen.portsNear(0, 0, 3000)[0].z, 900)[0];
    const keeper = villagersOf(port, g.seed)[0];
    for (let round = 0; round < 30; round++) {
      g.quests.done[keeper.id] = round;
      expect(g.quests.offer(keeper).bonus, 'round ' + round).toBeUndefined();
    }
  });
});
