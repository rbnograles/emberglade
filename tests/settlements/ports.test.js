import { describe, it, expect } from 'vitest';
import { hash2 } from '../../src/core/noise.js';
import { Game } from '../../src/game/simulation/game.js';
import { villagersOf, ROLES } from '../../src/game/settlements/villagers.js';
import { normalizeVehicle, VEHICLES } from '../../src/game/simulation/vehicle-rules.js';
import { PORT_LENGTH } from '../../src/world/geography/landmarks.js';
import { DOCK } from '../../src/game/story/quests.js';

// every test plans many squares of the landmark grid, and builds whole games
describe('ports and cargo runs', { timeout: 120000 }, () => {
  // the first seed with a port that has another port 120 to 900 tiles off: { seed, a, b } (the places)
  let found = null;
  const twoPorts = () => {
    if (found) return found;
    for (let seed = 1; seed < 40 && !found; seed++) {
      const g = new Game({ seed, landmarks: 1 });
      const ports = g.gen.portsNear(0, 0, 1400);
      for (const a of ports) {
        const b = g.gen.portsNear(a.x, a.z, 900).find((p) => p !== a && Math.hypot(p.x - a.x, p.z - a.z) >= 120);
        if (b) return (found = { seed, a: a.key, b: b.key });
      }
    }
    throw new Error('no two ports');
  };
  const world = () => {
    const { seed, a, b } = twoPorts(), g = new Game({ seed, landmarks: 1 });
    g.spawnTimer = g.golemTimer = Infinity;
    const place = (key) => g.gen.portsNear(0, 0, 1500).find((p) => p.key === key) ?? g.gen.portsNear(g.gen.portsNear(0, 0, 1400)[0].x, g.gen.portsNear(0, 0, 1400)[0].z, 1500).find((p) => p.key === key);
    const from = place(a);
    // the other port: the one the harbourmaster's run is bound for (with several ports near, the run
    // picks among them, so it may not be the first one found)
    const run = g.quests.offer(keeperOf(g, from));
    const to = run?.type === 'cargo' ? g.gen.portsNear(from.x, from.z, 1500).find((p) => p.key === run.to) : place(b);
    return { g, a: from, b: to };
  };
  const keeperOf = (g, st) => villagersOf(st, g.seed)[0];
  const boatAt = (g, x, z, extra = {}) => {
    const b = normalizeVehicle({ id: 900 + g.vehicles.length, kind: 'boat', x, z, y: -0.6, dir: 0, ...extra });
    g.vehicles.push(b);
    return b;
  };

  it('stand on the coast: a deck over the sea five wide, a shed, lanterns and a harbourmaster', () => {
    const { g, a } = world();
    const lm = a.landmark, [dx, dz] = lm.dir, px = -dz, pz = dx;
    expect(lm.kind).toBe('port');
    expect(a.name).toMatch(/\w/);
    for (let i = 0; i <= PORT_LENGTH; i++) for (let w = -2; w <= 2; w++) {
      const x = lm.x + dx * i + px * w, z = lm.z + dz * i + pz * w;
      expect(g.gen.tile(x, z).water, `${i},${w}`).toBe(false);
      expect(g.gen.plannedFloorAt(x, z), `${i},${w}`).toBe('wood_floor');
    }
    expect(g.gen.object(lm.x + dx * PORT_LENGTH, lm.z + dz * PORT_LENGTH).t).toBe('lantern');
    expect(g.gen.tile(lm.x + dx * (PORT_LENGTH + 3), lm.z + dz * (PORT_LENGTH + 3)).water).toBe(true);
    // the way from the beach to the harbourmaster is clear of objects
    expect(g.gen.object(lm.x + a.spots[0][0], lm.z + a.spots[0][1])).toBe(null);
  });

  it('is a place of its own: not a settlement, but it has its people and a name on the map', () => {
    const { g, a } = world();
    expect(g.gen.settlementAt(a.x, a.z)).toBe(null);
    expect(g.gen.settlementsNear(a.x, a.z, 40).includes(a)).toBe(false);
    expect(g.gen.portsNear(a.x, a.z, 20)).toContain(a);
    const people = villagersOf(a, g.seed);
    expect(people).toHaveLength(1);
    expect(people[0]).toMatchObject({ role: 'harbourmaster', guard: false, place: a.key });
    expect(people[0].still).toBeFalsy();
    expect(ROLES.harbourmaster.title).toBe('Harbourmaster');
    // he comes into the world when the player is near, and not before
    Object.assign(g.player, { x: a.x + 0.5, z: a.z + 0.5, y: 0 });
    g.villagers.scan = 0;
    g.villagers.tick(0.1);
    expect(g.villagers.list.some((v) => v.role === 'harbourmaster' && v.place === a.key)).toBe(true);
  });

  it('are put only in squares that held no landmark before, so a saved world is not moved about', () => {
    const { g } = world();
    let ports = 0;
    for (let cz = -10; cz < 10; cz++) for (let cx = -10; cx < 10; cx++) {
      const lm = g.gen.landmarkFor(cx, cz);
      if (lm?.kind === 'port') {
        ports++;
        expect(hash2(cx, cz, g.seed + 601)).toBeGreaterThanOrEqual(0.4); // not a square that had one
      } else if (lm) expect(hash2(cx, cz, g.seed + 601)).toBeLessThan(0.4);
    }
    expect(ports).toBeGreaterThan(0);
  });

  it('are left out of a world saved before landmarks', () => {
    const { g, a } = world();
    g.gen.noLandmarks = true;
    expect(g.gen.portsNear(a.x, a.z, 100)).toEqual([]);
  });

  describe('a cargo run', () => {
    it('is the harbourmaster\'s job: crates to another port, paid by the distance and the crates', () => {
      const { g, a, b } = world();
      const q = g.quests.offer(keeperOf(g, a));
      expect(q.type).toBe('cargo');
      expect(q.to).toBe(b.key);
      expect(b.key).not.toBe(a.key);
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThanOrEqual(120);
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThanOrEqual(900);
      expect(q.n).toBeGreaterThanOrEqual(2);
      expect(q.n).toBeLessThanOrEqual(6);
      expect(q.far).toBeGreaterThanOrEqual(120);
      expect(q.far).toBeLessThanOrEqual(900);
      expect(q.coins).toBe(Math.round(12 + q.far / 6 + q.n * 5));
      expect(q.text).toMatch(new RegExp(`${q.n} crates of ${q.goods} by boat to ${b.name}`));
      expect(g.quests.offer(keeperOf(g, a))).toEqual(q); // the same until it is taken
    });

    it('is loaded into the hold of an empty boat alongside, and not otherwise', () => {
      const { g, a } = world();
      const keeper = keeperOf(g, a);
      expect(VEHICLES.boat.hold).toBeGreaterThanOrEqual(6);
      const toasts = [];
      g.on((type, data) => type === 'toast' && toasts.push(data.text));
      // no boat at all
      expect(g.quests.accept(keeper)).toBe(false);
      expect(toasts.some((t) => /Bring an empty boat alongside/.test(t))).toBe(true);
      // one too far off
      boatAt(g, keeper.x + DOCK + 5, keeper.z);
      expect(g.quests.accept(keeper)).toBe(false);
      // one alongside
      const boat = boatAt(g, keeper.x + 2, keeper.z + 1);
      expect(g.quests.accept(keeper)).toBe(true);
      const q = g.quests.active.get(keeper.id);
      expect(boat.hold).toEqual({ n: q.n, goods: q.goods, job: q.id });
      expect(g.vehicles.find((v) => v !== boat && v.hold)).toBeUndefined();
    });

    it('is carried in the saved boat, and delivered to the other harbourmaster with the boat alongside', () => {
      const { g, a, b } = world();
      const from = keeperOf(g, a), to = keeperOf(g, b);
      const boat = boatAt(g, from.x + 2, from.z + 1);
      expect(g.quests.accept(from)).toBe(true);
      const q = g.quests.active.get(from.id);
      // the hold, and the job, survive a save
      const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
      expect(copy.vehicles.find((v) => v.id === boat.id).hold.job).toBe(q.id);
      expect(copy.quests.active.get(q.id).type).toBe('cargo');
      // no boat by the other quay: nothing is taken, nothing is paid
      const toasts = [];
      g.on((type, data) => type === 'toast' && toasts.push(data.text));
      boat.x = to.x + DOCK + 6;
      boat.z = to.z;
      const coins = g.inv.count('coin'), xp = g.progress.xp;
      expect(g.quests.deliver(to)).toBe(null);
      expect(toasts.some((t) => /bring the boat that carries them alongside/.test(t))).toBe(true);
      expect(g.inv.count('coin')).toBe(coins);
      expect(boat.hold).toBeTruthy();
      // with it alongside, it is unloaded and paid
      boat.x = to.x + 1;
      boat.z = to.z + 1;
      expect(g.quests.deliver(to)).toBeTruthy();
      expect(boat.hold).toBeUndefined();
      expect(g.inv.count('coin')).toBe(coins + q.coins);
      expect(g.progress.xp).toBeGreaterThan(xp);
      expect(g.quests.active.has(q.id)).toBe(false);
    });

    it('is not delivered to a port it is not bound for', () => {
      const { g, a } = world();
      const from = keeperOf(g, a);
      boatAt(g, from.x + 2, from.z + 1);
      g.quests.accept(from);
      expect(g.quests.deliver(from)).toBe(null); // the same quay: not the one it is bound for
      expect(g.quests.active.size).toBe(1);
    });

    it('is lost with a wrecked boat, with the job', () => {
      const { g, a } = world();
      const from = keeperOf(g, a);
      const boat = boatAt(g, from.x + 2, from.z + 1);
      g.quests.accept(from);
      const toasts = [];
      g.on((type, data) => type === 'toast' && toasts.push(data.text));
      g.damageVehicle(VEHICLES.boat.maxHp + 5, null, boat);
      expect(boat.hp).toBe(0);
      expect(boat.hold).toBeUndefined();
      expect(g.quests.active.size).toBe(0);
      expect(toasts.some((t) => /cargo for .* is lost with the boat/.test(t))).toBe(true);
    });

    it('is put ashore when the job is given up, and a loaded boat cannot be picked up', () => {
      const { g, a } = world();
      const from = keeperOf(g, a);
      const boat = boatAt(g, from.x + 2, from.z + 1);
      g.quests.accept(from);
      const toasts = [];
      g.on((type, data) => type === 'toast' && toasts.push(data.text));
      Object.assign(g.player, { x: boat.x, z: boat.z + 1 });
      expect(g.pickupVehicle(boat)).toBe(false);
      expect(g.vehicles).toContain(boat);
      expect(g.quests.abandon(from.id)).toBe(true);
      expect(boat.hold).toBeUndefined();
    });

    it('takes only one run at a time per boat, and an empty hold is needed', () => {
      const { g, a } = world();
      const from = keeperOf(g, a);
      const boat = boatAt(g, from.x + 2, from.z + 1);
      g.quests.accept(from);
      g.quests.active.delete(from.id); // as if it were another job's load
      expect(g.quests.accept(from)).toBe(false); // the only boat is already loaded
      expect(boat.hold.n).toBeGreaterThan(0);
    });
  });
});
