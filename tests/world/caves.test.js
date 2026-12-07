import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { Worldgen, KEEPER_WAKE, WORLD_HALF_X, WORLD_HALF_Z } from '../../src/world/generation/worldgen.js';
import { floorFor } from '../../src/world/terrain/floors.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { CHEST_TIERS } from '../../src/world/features/chests.js';

// every test samples a lot of the rugged country
describe('caves with chambers', { timeout: 120000 }, () => {
  // the plateaus and mesas of a world that stand on the ground (the big rock that caves run through;
  // one planned in the mountain or snow regions is not built), nearest the middle first, from a coarse
  // look over the whole of it
  const bigRock = (g) => {
    const forms = new Set();
    for (let x = -WORLD_HALF_X; x < WORLD_HALF_X; x += 200) for (let z = -WORLD_HALF_Z; z < WORLD_HALF_Z; z += 200) {
      for (const f of g.landformsNear(x, z, 150)) if ((f.layer.id === 'plateau' || f.layer.id === 'mesa') && g.tile(f.x, f.z).land) forms.add(f);
    }
    return [...forms].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  };
  // the tiles of every cave in the rugged country round the plateau or mesa nearest the middle of a
  // world: Map "x,z" -> tile
  const samples = new Map();
  const cavesOf = (seed) => {
    if (samples.has(seed)) return samples.get(seed);
    const g = new Worldgen(seed, 'continents'), caves = new Map(), forms = new Set(), [mid] = bigRock(g);
    for (let r = 0; r < 1200; r += 80) for (let a = 0; a < 24; a++) for (const f of g.landformsNear(mid.x + Math.cos((a / 24) * 6.283) * r, mid.z + Math.sin((a / 24) * 6.283) * r, 120)) forms.add(f);
    for (const f of forms) {
      const R = Math.ceil(f.reach ?? f.r ?? 40);
      for (let z = Math.floor(f.z - R); z <= f.z + R; z++) for (let x = Math.floor(f.x - R); x <= f.x + R; x++) {
        const t = g.tile(x, z);
        if (t.cave) caves.set(x + ',' + z, { x, z, t });
      }
    }
    const out = { g, caves };
    samples.set(seed, out);
    return out;
  };
  const roomOf = (t) => Math.max(...t.slabs.map(([lo]) => lo)) - t.h; // the headroom under the lowest... of the roof

  it('open the passages into chambers, roofed higher, in the same seed every time', () => {
    const { caves } = cavesOf(1);
    const rooms = [...caves.values()].filter((c) => c.t.cave === 'chamber'), passes = [...caves.values()].filter((c) => c.t.cave === 'passage');
    expect(rooms.length).toBeGreaterThan(100);
    expect(passes.length).toBeGreaterThan(100);
    const high = (list) => Math.max(...list.map((c) => Math.min(...c.t.slabs.map(([lo]) => lo)) - c.t.h));
    expect(high(passes)).toBeLessThanOrEqual(5.6); // a passage is at most 3 + 2 high (and a half step for the ground)
    expect(high(rooms)).toBeGreaterThan(6.5);
    expect(high(rooms)).toBeLessThanOrEqual(8.6);
    // the same again from a second generator of the same seed
    const again = new Worldgen(1, 'continents');
    for (const c of rooms.slice(0, 50)) expect(again.tile(c.x, c.z).cave).toBe('chamber');
  });

  it('keep a floor that can be walked: the way from one cave tile to the next is a step a person climbs', () => {
    const { caves } = cavesOf(2);
    let pairs = 0, walkable = 0;
    for (const { x, z, t } of caves.values()) {
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        const n = caves.get(x + dx + ',' + (z + dz));
        if (!n) continue;
        pairs++;
        if (floorFor(n.t, t.h, { up: 1, down: 3, height: 1.5 }) !== null && floorFor(t, n.t.h, { up: 1, down: 3, height: 1.5 }) !== null) walkable++;
      }
    }
    expect(pairs).toBeGreaterThan(500);
    expect(walkable / pairs).toBeGreaterThan(0.95);
  });

  it('grow spires, glowcaps, crystal and ore on a chamber floor, and spires only there', () => {
    const count = (kind) => {
      const seen = {};
      for (const seed of [1, 2, 3]) {
        const { g, caves } = cavesOf(seed);
        for (const { x, z, t } of caves.values()) if (t.cave === kind) {
          const o = g.object(x, z);
          if (o) seen[o.t] = (seen[o.t] ?? 0) + 1;
        }
      }
      return seen;
    };
    const room = count('chamber'), pass = count('passage');
    expect(room.cave_spire).toBeGreaterThan(5);
    expect(pass.cave_spire).toBeUndefined();
    for (const id of ['glowcap', 'rock_crystal', 'rock_coal']) expect(room[id], id).toBeGreaterThan(0);
    expect(OBJECTS.cave_spire.drops[0][0]).toBe('stone');
  });

  describe('the heart of a cave', () => {
    const find = () => {
      for (let seed = 1; seed < 20; seed++) {
        const g = new Worldgen(seed, 'continents');
        for (let cz = -12; cz < 12; cz++) for (let cx = -12; cx < 12; cx++) {
          const h = g.heartFor(cx, cz);
          if (h && Math.hypot(h.x, h.z) > 60) return { seed, h };
        }
      }
      throw new Error('no heart');
    };

    it('lies on a chamber floor, with a rich chest, the same every time, and not in a world saved before chambers', () => {
      const { seed, h } = find();
      const g = new Worldgen(seed, 'continents');
      expect(g.tile(h.x, h.z).cave).toBe('chamber');
      const chest = g.object(h.x, h.z);
      expect(chest.t).toBe('treasure_chest');
      expect(chest.tier).toBeGreaterThanOrEqual(3);
      expect(chest.tier).toBeLessThan(CHEST_TIERS.length);
      expect(new Worldgen(seed, 'continents').heartFor(Math.floor(h.x / 64), Math.floor(h.z / 64))).toEqual(h);
      expect(g.heartsNear(h.x, h.z, 5)).toContainEqual(h);
      g.noChambers = true;
      g.cache.clear();
      expect(g.heartsNear(h.x, h.z, 5)).toEqual([]);
      expect(g.tile(h.x, h.z).cave).toBeUndefined();
    });

    it('is kept by a golem of three times the strength, that wakes only when someone is near, once', () => {
      const { seed, h } = find();
      const g = new Game({ seed, landmarks: 1, caves: 1 });
      g.spawnTimer = g.golemTimer = Infinity;
      const here = (d) => Object.assign(g.player, { x: h.x + 0.5 + d, z: h.z + 0.5, y: g.gen.tile(h.x, h.z).h, vy: 0 });
      here(KEEPER_WAKE + 6);
      g.heartTimer = 0;
      g.updateHearts(0.1);
      expect(g.enemies.filter((e) => e.keeper)).toHaveLength(0); // too far
      here(6);
      g.heartTimer = 0;
      g.updateHearts(0.1);
      const keepers = g.enemies.filter((e) => e.keeper);
      expect(keepers).toHaveLength(1);
      expect(keepers[0]).toMatchObject({ kind: 'golem', keeper: h.x + ',' + h.z });
      expect(keepers[0].hp).toBeGreaterThanOrEqual(60);
      g.heartTimer = 0;
      g.updateHearts(0.1);
      expect(g.enemies.filter((e) => e.keeper)).toHaveLength(1); // not a second
    });

    it('stands on the cave floor at the heart, never up in the rock round it, at every heart', () => {
      let tried = 0;
      for (let seed = 1; seed < 6 && tried < 8; seed++) {
        // the hearts in the big rock of the world, where the caves are
        const probe = new Worldgen(seed, 'continents'), hearts = [];
        for (const f of bigRock(probe)) {
          if (hearts.length >= 3) break; // as many as are tried in one world
          for (const h of probe.heartsNear(f.x, f.z, f.reach)) {
            if (Math.hypot(h.x, h.z) > 60 && !hearts.some((o) => o.x === h.x && o.z === h.z)) hearts.push(h);
          }
        }
        for (const h of hearts.slice(0, 3)) {
          const g = new Game({ seed, landmarks: 1, caves: 1 }), y = g.gen.tile(h.x, h.z).h;
          g.spawnTimer = g.golemTimer = Infinity;
          Object.assign(g.player, { x: h.x + 0.5 + 6, z: h.z + 0.5, y, vy: 0 });
          g.heartTimer = 0;
          g.updateHearts(0.1);
          g.updateEnemies(0.05);
          const keeper = g.enemies.find((e) => e.keeper);
          expect(keeper, `keeper at ${h.x},${h.z} seed ${seed}`).toBeTruthy();
          expect(Math.abs(keeper.y - y), `height at ${h.x},${h.z} seed ${seed}`).toBeLessThanOrEqual(1.01);
          expect(g.gen.tile(Math.floor(keeper.x), Math.floor(keeper.z)).cave).toBeTruthy();
          tried++;
        }
      }
      expect(tried).toBeGreaterThan(5);
    });

    it('does not wake in a world with no hostile creatures', () => {
      const { seed, h } = find();
      const g = new Game({ seed, landmarks: 1, caves: 1 });
      g.rules.enemies = 0;
      Object.assign(g.player, { x: h.x + 0.5 + 6, z: h.z + 0.5, y: g.gen.tile(h.x, h.z).h, vy: 0 });
      g.heartTimer = 0;
      g.updateHearts(0.1);
      expect(g.enemies.some((e) => e.keeper)).toBe(false);
    });

    it('stays down once brought down, even in a saved world; and is not woken when the hoard is gone', () => {
      const { seed, h } = find();
      const g = new Game({ seed, landmarks: 1, caves: 1 });
      g.spawnTimer = g.golemTimer = Infinity;
      Object.assign(g.player, { x: h.x + 0.5 + 6, z: h.z + 0.5, y: g.gen.tile(h.x, h.z).h, vy: 0 });
      g.heartTimer = 0;
      g.updateHearts(0.1);
      const keeper = g.enemies.find((e) => e.keeper);
      keeper.hp = 0;
      g.removeEnemy(keeper);
      expect(g.hearts.get(h.x + ',' + h.z)).toBe('down');
      g.heartTimer = 0;
      g.updateHearts(0.1);
      expect(g.enemies.some((e) => e.keeper)).toBe(false);
      const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
      expect(copy.hearts.get(h.x + ',' + h.z)).toBe('down');
      Object.assign(copy.player, { x: h.x + 0.5 + 6, z: h.z + 0.5, y: copy.gen.tile(h.x, h.z).h, vy: 0 });
      copy.heartTimer = 0;
      copy.updateHearts(0.1);
      expect(copy.enemies.some((e) => e.keeper)).toBe(false);
      // and a keeper that was never met is not woken once the chest is open
      const fresh = new Game({ seed, landmarks: 1, caves: 1 });
      fresh.spawnTimer = fresh.golemTimer = Infinity;
      fresh.world.set(h.x, h.z, { t: 'treasure_open' });
      Object.assign(fresh.player, { x: h.x + 0.5 + 6, z: h.z + 0.5, y: fresh.gen.tile(h.x, h.z).h, vy: 0 });
      fresh.heartTimer = 0;
      fresh.updateHearts(0.1);
      expect(fresh.enemies.some((e) => e.keeper)).toBe(false);
    });
  });

  it('are left out of a world saved before them: no chambers, no hearts, and the marker saved on a new world', () => {
    const old = new Game({ seed: 1 }); // a save with no `caves`
    expect(old.gen.noChambers).toBe(true);
    expect(new Game(JSON.parse(JSON.stringify(old.serialize()))).gen.noChambers).toBe(true);
    expect(new Game(null).serialize().caves).toBe(1);
    expect(new Game({ seed: 1, caves: 1 }).gen.noChambers).toBe(false);
  });
});
