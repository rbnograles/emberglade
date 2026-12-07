import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Game, VEHICLES, ENEMY_KINDS, heightOfKind, hitBodyOf, wardBodyOf } from '../../src/game/simulation/game.js';
import { floorFor, floorBelow, lineOpen } from '../../src/world/terrain/floors.js';
import { canFlyKind } from '../../src/game/creatures/mythics.js';
import { CAMP_WARD_HEIGHT } from '../../src/world/features/camp.js';
import { ENEMY_RIGS } from '../../src/render/creature-rigs/creatures.js';
import { CampSmoke } from '../../src/render/effects/camp-smoke.js';

// A game on hand-made ground: flat at height 0 except where `tiles` says otherwise.
function madeWorld(tiles = {}) {
  const g = new Game({ seed: 1 });
  const made = new Map();
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) {
      const changed = g.gen.ground.get(key);
      made.set(key, (t = { h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null, ...tiles[key] }));
      if (changed) Object.assign(t, t.water ? { slabs0: t.slabs, slabs: changed.slabs, put: changed.put } : { h0: t.h, slabs0: t.slabs, ...changed });
    }
    return t;
  };
  g.gen.setGround = (x, z, ground) => {
    if (ground) g.gen.ground.set(x + ',' + z, ground);
    else g.gen.ground.delete(x + ',' + z);
    made.delete(x + ',' + z);
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.settlementsNear = () => [];
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.rules.enemies = 1;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0, health: 10 });
  return g;
}
const stand = (g, x, z, y) => Object.assign(g.player, { x: x + 0.5, z: z + 0.5, y, vy: 0 });
const run = (g, seconds) => { for (let i = 0; i < seconds * 30; i++) g.updateEnemies(1 / 30); };

describe('Hesper’s ward', () => {
  function wardWorld(time = 0.7) {
    const g = madeWorld();
    g.gen.camp = { x: 0, z: 0, h: 0, radius: 13 };
    g.time = time;
    return g;
  }

  it('stops a hostile projectile that crosses the dome between updates', () => {
    const g = wardWorld();
    g.projectiles.push({ x: -14, z: 0.5, y: 1, vx: 30, vz: 0, life: 2, damage: 1 });
    g.updateProjectiles(1);
    expect(g.projectiles).toHaveLength(0);
  });

  it.each([[0.7, CAMP_WARD_HEIGHT + 1], [0.25, 1]])('lets shots pass at time %s and height %s', (time, y) => {
    const g = wardWorld(time);
    g.projectiles.push({ x: -14, z: 0.5, y, vx: 30, vz: 0, life: 2, damage: 1 });
    g.updateProjectiles(1);
    expect(g.projectiles).toHaveLength(1);
  });

  it('stops a giant before its body enters the dome', () => {
    const g = wardWorld();
    const radius = wardBodyOf('golem').r;
    const e = g.spawnEnemy(13.5 + radius + 0.1, 0.5, 'golem', 0);
    Object.assign(e, { unleashed: true, cool: Infinity, slamIn: Infinity });
    run(g, 1);
    expect(Math.hypot(e.x - 0.5, e.z - 0.5) - radius).toBeGreaterThanOrEqual(13);
  });

  it('keeps long-headed creatures like thornback boars and mosshounds fully outside the dome', () => {
    const g = wardWorld();
    for (const [kind, drawnReach] of [['thornback', 3.06], ['mosshound', 1.96], ['brute', 2.15]]) {
      const e = g.spawnEnemy(13.5 + 1.0, 0.5, kind, 0);
      Object.assign(e, { unleashed: true, cool: Infinity, slamIn: Infinity });
      run(g, 1);
      expect(Math.hypot(e.x - 0.5, e.z - 0.5) - drawnReach, kind).toBeGreaterThanOrEqual(13);
    }
  });

  it('covers the full rendered mesh radius and height of every creature rig in wardBodyOf', () => {
    for (const [kind, rig] of Object.entries(ENEMY_RIGS)) {
      const spec = ENEMY_KINDS[kind];
      if (!spec) continue;
      let maxR = 0, maxY = 0;
      const scan = (mesh) => {
        if (!mesh?.pos) return;
        for (let i = 0; i < mesh.pos.length; i += 3) {
          maxR = Math.max(maxR, Math.hypot(mesh.pos[i], mesh.pos[i + 2]));
          maxY = Math.max(maxY, mesh.pos[i + 1]);
        }
      };
      scan(rig.body);
      for (const part of rig.parts) scan(part.model);
      const ward = wardBodyOf(kind);
      expect(ward.r, `${kind} ward radius`).toBeGreaterThanOrEqual(maxR * spec.size + 0.3);
      expect(ward.h, `${kind} ward height`).toBeGreaterThanOrEqual(maxY * spec.size - 0.02);
    }
  });

  it('keeps untamed wildlife outside the nighttime ward while letting tame animals stay inside', () => {
    const g = wardWorld();
    const wildDeer = g.wildlife.spawn('deer', 13.5, 0.5);
    const tameHen = g.wildlife.spawn('hen', 2.5, 0.5, { tame: true });
    g.wildlife.tick(0.1);
    expect(Math.hypot(wildDeer.x - 0.5, wildDeer.z - 0.5) - 0.91).toBeGreaterThanOrEqual(13);
    expect(Math.hypot(tameHen.x - 0.5, tameHen.z - 0.5)).toBeLessThan(13);
  });

  it('blocks boss strikes and charges into the dome', () => {
    const g = wardWorld();
    const e = g.spawnEnemy(18.5, 0.5, 'golem', 0);
    expect(g.windUp(e, 0.5, 0.5, 4, 1, 1, 'barrage')).toBeNull();
    g.windUp(e, 15.5, 0.5, 18, 1, 1, 'slam', {
      rushTo: { x: 0.5, z: 0.5 }, status: 'shove',
    });
    g.updateQuakes(1);
    expect(e.x).toBe(18.5);
    expect(g.player.x).toBe(0.5);
    expect(g.player.health).toBe(10);
  });

  it('uses the totem as the source of a fresh beam on each interaction', () => {
    const g = wardWorld(0.25);
    g.gen.object = (x, z) => x === 0 && z === 1 ? { t: 'ward_totem' } : null;
    const beams = [];
    g.on((type, data) => { if (type === 'wardbeam') beams.push(data); });
    expect(g.interact(0, 1)).toBe(true);
    expect(g.interact(0, 1)).toBe(true);
    expect(beams).toEqual(Array(2).fill({ x: 0.5, y: 0, z: 1.5 }));
  });

  it('renders a continuous centered light pillar from the totem top to the barrier apex at night', () => {
    const origDocument = globalThis.document;
    globalThis.document = {
      createElement: () => ({
        width: 64, height: 64,
        getContext: () => ({
          createRadialGradient: () => ({ addColorStop() {} }),
          fillRect() {},
        }),
      }),
    };
    try {
      const g = wardWorld(0.7);
      g.gen.camp = { x: 10, z: 20, h: 4, radius: 16, totem: { x: 10, z: 20 }, fire: null };
      Object.assign(g.player, { x: 12.5, z: 22.5, y: 4 });
      const scene = new THREE.Scene();
      const smoke = new CampSmoke(scene, g);
      smoke.update(0.1);
      expect(smoke.ward.visible).toBe(true);
      expect(smoke.ward.scale.x).toBe(1);
      expect(smoke.ward.position.x).toBe(10.5);
      expect(smoke.ward.position.y).toBe(4);
      expect(smoke.ward.position.z).toBe(20.5);
      expect(smoke.shell.scale.x).toBe(16);
      expect(smoke.shell.scale.y).toBe(CAMP_WARD_HEIGHT);
      smoke.wardBeamCore.geometry.computeBoundingBox();
      const box = smoke.wardBeamCore.geometry.boundingBox;
      expect(box.min.y).toBeLessThanOrEqual(3);
      expect(box.max.y).toBeCloseTo(CAMP_WARD_HEIGHT, 1);
      expect(smoke.wardApex.position.y).toBeCloseTo(CAMP_WARD_HEIGHT - 0.08, 2);
    } finally {
      globalThis.document = origDocument;
    }
  });
});

// a tunnel 2 high through a hill `cover` thick, from tile 1 along the x axis for `len` tiles, open at tile 0
const tunnel = (len = 8, cover = 4, width = 1) => {
  const tiles = {}, top = 2 + cover;
  // the hill: solid on either side of the hollow
  for (let x = 1; x <= len + 1; x++) for (let z = -1; z <= width; z++) tiles[x + ',' + z] = z >= 0 && z < width && x <= len ? { h: top, hollows: [[0, 2]] } : { h: top };
  return tiles; // shut at the far end
};

describe('floorFor', () => {
  const plain = { h: 1 };
  const hill = { h: 6, hollows: [[0, 2]] };
  const arch = { h: 0, slabs: [[2, 4]] };

  it('is the surface of an ordinary tile, within the step', () => {
    expect(floorFor(plain, 1)).toBe(1);
    expect(floorFor(plain, 0.5)).toBe(1); // up to 0.55
    expect(floorFor(plain, 0.4)).toBe(null);
    expect(floorFor(plain, 1.5)).toBe(1);
    expect(floorFor(plain, 1.6)).toBe(null);
    expect(floorFor(plain, 4, { up: 1, down: 3.05 })).toBe(1);
    expect(floorFor(plain, 4.2, { up: 1, down: 3.05 })).toBe(null);
  });

  it('finds the floor of a hollow, and the surface above it, by which is nearest', () => {
    expect(floorFor(hill, 0)).toBe(0);
    expect(floorFor(hill, 6)).toBe(6);
    expect(floorFor(hill, 3)).toBe(null);
    expect(floorFor(hill, 4, { up: 3.5, down: 3.5 })).toBe(6);
    expect(floorFor(hill, 2.5, { up: 3.5, down: 3.5 })).toBe(0);
  });

  it('finds the ground under an arch and the top of the arch', () => {
    expect(floorFor(arch, 0)).toBe(0);
    expect(floorFor(arch, 4)).toBe(4);
    expect(floorFor(arch, 0, { up: 5, down: 5, height: 1.5 })).toBe(0);
  });

  it('needs room overhead: a tall body does not go under low rock', () => {
    expect(floorFor(arch, 0, { height: 2 })).toBe(0);
    expect(floorFor(arch, 0, { height: 2.1 })).toBe(null);
    expect(floorFor(hill, 0, { height: 2.5 })).toBe(null);
    expect(floorFor(hill, 0, { height: 2.5, up: 6.5, down: 6.5 })).toBe(6);
  });

  it('gives the highest floor at or under a body that has no step to judge by', () => {
    expect(floorBelow(hill, 7)).toBe(6);
    expect(floorBelow(hill, 1)).toBe(0);
    expect(floorBelow(plain, 0)).toBe(1);
  });

  it('sees along a line through open air, and not through rock', () => {
    const gen = { tile: (x) => (x >= 3 ? { h: 6 } : { h: 0 }) };
    expect(lineOpen(gen, 0.5, 1, 0.5, 2.5, 1, 0.5)).toBe(true);
    expect(lineOpen(gen, 0.5, 1, 0.5, 5.5, 8, 0.5)).toBe(false);
    expect(lineOpen(gen, 3.5, 7, 0.5, 8.5, 7, 0.5)).toBe(true);
  });

  it('knows how tall a creature stands: a dragon does not go into a tunnel', () => {
    expect(heightOfKind('gloomling')).toBeCloseTo(1.2);
    expect(heightOfKind('brute')).toBeCloseTo(1.875);
    expect(heightOfKind('dragon')).toBeGreaterThan(2);
  });
});

describe('creatures and the floors of the ground', () => {
  it('does not hunt, or bite, someone in a tunnel from the surface above it', () => {
    const g = madeWorld(tunnel(8, 4));
    g.time = 0.7;
    stand(g, 3, 0, 0);
    const e = g.spawnEnemy(3.5, 0.5, 'gloomling', 6);
    run(g, 6);
    expect(g.player.health).toBe(10);
    expect(e.y).toBe(6); // it stays on the surface
  });

  it('keeps off the surface over a shallow tunnel as well', () => {
    const g = madeWorld(tunnel(8, 1.5)); // a 3.5 high hill: its top is only 3.5 over the floor
    g.time = 0.7;
    stand(g, 3, 0, 0);
    const e = g.spawnEnemy(3.5, 0.5, 'gloomling', 3.5);
    run(g, 6);
    expect(g.player.health).toBe(10);
    expect(e.y).toBe(3.5);
  });

  it('comes into a tunnel from its mouth and fights there', () => {
    const g = madeWorld(tunnel(8, 4));
    g.time = 0.7;
    stand(g, 5, 0, 0);
    const e = g.spawnEnemy(-3.5, 0.5);
    run(g, 12);
    expect(e.y).toBe(0);
    expect(e.x).toBeGreaterThan(3);
    expect(g.player.health).toBeLessThan(10);
  });

  it('is stopped by a wall built across the tunnel', () => {
    const g = madeWorld(tunnel(8, 4));
    g.time = 0.7;
    stand(g, 5, 0, 0);
    g.world.setAt(2, 0, '@0', { t: 'wood_wall', placed: true });
    const e = g.spawnEnemy(-3.5, 0.5);
    run(g, 12);
    // it may go round the hill outside, but it does not get into the tunnel past the wall
    expect(e.x > 2 && e.x < 9 && Math.abs(e.z - 0.5) < 1).toBe(false);
    expect(g.player.health).toBe(10);
  });

  it('cannot climb a cliff, but climbs a ledge', () => {
    const cliff = madeWorld({ '2,0': { h: 4 }, '3,0': { h: 4 }, '4,0': { h: 4 } });
    cliff.time = 0.7;
    stand(cliff, 3, 0, 4);
    const e = cliff.spawnEnemy(-1.5, 0.5);
    run(cliff, 8);
    expect(e.y).toBe(0); // it goes round, but never up
    expect(cliff.player.health).toBe(10);
    const ledge = madeWorld({ '2,0': { h: 1 }, '3,0': { h: 1 }, '4,0': { h: 1 } });
    ledge.time = 0.7;
    stand(ledge, 3, 0, 1);
    const f = ledge.spawnEnemy(-1.5, 0.5);
    run(ledge, 8);
    expect(f.y).toBe(1);
    expect(ledge.player.health).toBeLessThan(10);
  });

  it('stands on a ledge of rock over open space, and not under it', () => {
    const g = madeWorld({ '1,0': { slabs: [[2, 4]] }, '2,0': { h: 4 }, '3,0': { h: 4 } });
    const top = g.enemyFloor(4, 1.5, 0.5, 'gloomling');
    expect(top).toBe(4);
    expect(g.enemyFloor(0, 1.5, 0.5, 'gloomling')).toBe(0); // under it, 2 high, room for a gloomling
    expect(g.enemyFloor(0, 1.5, 0.5, 'dragon')).toBe(null); // too tall for it
  });

  it('is not burned by daylight under rock, but is in the open', () => {
    const g = madeWorld(tunnel(8, 4));
    g.time = 0.2;
    stand(g, 5, 0, 0);
    const cave = g.spawnEnemy(3.5, 0.5, 'gloomling', 0);
    cave.cave = true;
    const sheltered = g.spawnEnemy(2.5, 0.5, 'gloomling', 0);
    const open = g.spawnEnemy(-6.5, 0.5);
    const hp = sheltered.hp;
    run(g, 3);
    expect(sheltered.hp).toBe(hp);
    expect(cave.hp).toBeGreaterThan(0);
    expect(g.enemies).not.toContain(open);
  });
});

describe('dark caves', () => {
  const hall = () => {
    const tiles = {};
    for (let x = 1; x <= 32; x++) for (let z = -6; z <= 6; z++) tiles[x + ',' + z] = { h: 6, hollows: [[0, 2]] };
    return tiles;
  };
  const spawned = (g, tries) => {
    const out = [];
    for (let i = 0; i < tries; i++) {
      const e = g.trySpawnCaveEnemy();
      if (e) {
        out.push(e);
        g.removeEnemy(e);
      }
    }
    return out;
  };

  it('breed their own monsters on dark floors, 10 to 20 tiles from the player', () => {
    const g = madeWorld(hall());
    g.time = 0.2; // by day
    stand(g, 1, 0, 0);
    const made = spawned(g, 400);
    expect(made.length).toBeGreaterThan(5);
    for (const e of made) {
      expect(e.cave).toBe(true);
      expect(e.y).toBe(0);
      expect(Math.hypot(e.x - g.player.x, e.z - g.player.z)).toBeGreaterThanOrEqual(8.5);
      expect(Math.hypot(e.x - g.player.x, e.z - g.player.z)).toBeLessThanOrEqual(21.5);
    }
  });

  it('do not, in a pocket of rock sealed off from the player', () => {
    const tiles = {};
    for (let x = 1; x <= 12; x++) for (let z = -6; z <= 6; z++) tiles[x + ',' + z] = { h: 6, hollows: [[0, 2]] }; // the hall
    for (let x = 13; x <= 14; x++) for (let z = -40; z <= 40; z++) tiles[x + ',' + z] = { h: 6 }; // solid rock right across, further than a creature looks for a way round
    for (let x = 15; x <= 30; x++) for (let z = -6; z <= 6; z++) tiles[x + ',' + z] = { h: 6, hollows: [[0, 2]] }; // a hollow behind
    const g = madeWorld(tiles);
    g.time = 0.2;
    stand(g, 1, 0, 0);
    const made = spawned(g, 600);
    expect(made.length).toBeGreaterThan(0); // the hall still breeds them
    for (const e of made) expect(e.x, 'in the hall').toBeLessThan(13);
  });

  it('do not, where a light is within six tiles', () => {
    const g = madeWorld(hall());
    stand(g, 1, 0, 0);
    for (let x = 0; x <= 34; x += 5) for (let z = -6; z <= 6; z += 5) g.world.setTorch(x, z, 0, { wall: null });
    expect(spawned(g, 400).length).toBe(0);
  });

  it('do not, in the open', () => {
    const g = madeWorld({});
    stand(g, 1, 0, 0);
    expect(spawned(g, 200).length).toBe(0);
  });

  it('keep to three at a time, and hunt at any hour', () => {
    const g = madeWorld(hall());
    g.time = 0.2;
    stand(g, 1, 0, 0);
    g.caveTimer = 0;
    for (let i = 0; i < 40; i++) {
      g.caveTimer = 0;
      g.updateEnemies(1 / 30);
    }
    const caves = g.enemies.filter((e) => e.cave);
    expect(caves.length).toBeLessThanOrEqual(3);
    expect(caves.length).toBeGreaterThan(0);
    const near = g.spawnEnemy(4.5, 0.5, 'gloomling', 0);
    near.cave = true;
    run(g, 6);
    expect(g.player.health).toBeLessThan(10);
  });

  it('are never made in a world with no hostile creatures', () => {
    const g = madeWorld(hall());
    g.rules.enemies = 0;
    stand(g, 1, 0, 0);
    g.caveTimer = 0;
    for (let i = 0; i < 40; i++) {
      g.caveTimer = 0;
      g.updateEnemies(1 / 30);
    }
    expect(g.enemies.length).toBe(0);
  });
});

describe('shots and strikes meet rock', () => {
  const cliff = () => madeWorld({ '3,0': { h: 4 }, '4,0': { h: 4 }, '5,0': { h: 4 }, '6,0': { h: 4 } });
  const fire = (g, from, to, y = 1) => {
    g.projectiles.length = 0;
    g.projectiles.push({ x: from, z: 0.5, y, vx: 6, vz: 0, vy: 0, life: 3, damage: 1.5, shot: 'spit', big: 1 });
    for (let i = 0; i < 90; i++) g.updateProjectiles(1 / 30);
    return g.projectiles.length;
  };

  it('stops spit at a cliff, and at the roof of a cave', () => {
    const g = cliff();
    stand(g, 5, 0, 4);
    expect(fire(g, 0.5, 5.5)).toBe(0);
    expect(g.player.health).toBe(10);
    const c = madeWorld(tunnel(8, 4));
    stand(c, 5, 0, 0);
    c.projectiles.push({ x: 0.5, z: 0.5, y: 5, vx: 6, vz: 0, vy: 0, life: 3, damage: 1.5, shot: 'spit', big: 1 }); // over the roof
    for (let i = 0; i < 90; i++) c.updateProjectiles(1 / 30);
    expect(c.player.health).toBe(10);
  });

  it('still hits in the open, and still stops at a wall', () => {
    const g = madeWorld({});
    stand(g, 5, 0, 0);
    g.projectiles.push({ x: 0.5, z: 0.5, y: 0.7, vx: 6, vz: 0, vy: 0, life: 3, damage: 1.5, shot: 'spit', big: 1 });
    for (let i = 0; i < 90; i++) g.updateProjectiles(1 / 30);
    expect(g.player.health).toBeLessThan(10);
    const w = madeWorld({});
    stand(w, 5, 0, 0);
    w.world.set(3, 0, { t: 'stone_wall', placed: true });
    w.projectiles.push({ x: 0.5, z: 0.5, y: 0.7, vx: 6, vz: 0, vy: 0, life: 3, damage: 1.5, shot: 'spit', big: 1 });
    for (let i = 0; i < 90; i++) w.updateProjectiles(1 / 30);
    expect(w.player.health).toBe(10);
  });

  it('stops spit at a wall built on a floor of rock', () => {
    const g = madeWorld(tunnel(8, 4));
    stand(g, 5, 0, 0);
    g.world.setAt(3, 0, '@0', { t: 'wood_wall', placed: true });
    g.projectiles.push({ x: 1.5, z: 0.5, y: 0.7, vx: 6, vz: 0, vy: 0, life: 3, damage: 1.5, shot: 'spit', big: 1 });
    for (let i = 0; i < 90; i++) g.updateProjectiles(1 / 30);
    expect(g.player.health).toBe(10);
  });

  it('keeps a spitter from shooting what it cannot see', () => {
    const g = madeWorld({ '3,0': { h: 4 }, '4,0': { h: 4 }, '5,0': { h: 4 } });
    g.time = 0.7;
    stand(g, 4, 0, 4);
    const e = g.spawnEnemy(1.5, 0.5, 'spitter');
    e.cool = 0;
    run(g, 3);
    expect(g.projectiles.length).toBe(0);
    expect(e.x).toBeLessThan(3);
  });

  it('sees through open air and not through a hill', () => {
    const g = cliff();
    expect(g.canSee(0.5, 1, 0.5, 2.5, 1, 0.5)).toBe(true);
    expect(g.canSee(0.5, 1, 0.5, 5.5, 5, 0.5)).toBe(false);
  });
});

describe('animals and villagers have floors', () => {
  it('keeps an animal off a cliff but lets it up a step', () => {
    const g = madeWorld({ '1,0': { h: 0.5 }, '2,0': { h: 0.5 }, '4,0': { h: 3 } });
    stand(g, 0, 30, 0); // well away, so it is not frightened off
    const a = g.wildlife.spawn('deer', 0.5, 0.5);
    a.y = 0;
    a.dir = 0;
    a.roam = 100;
    a.rest = 0;
    for (let i = 0; i < 200 && a.x < 2.9; i++) { a.roam = 100; a.rest = 0; g.wildlife.tick(1 / 30); }
    expect(a.y).toBe(0.5);
    expect(a.x).toBeGreaterThan(1);
    // the next is a cliff of 2.5: it never gets up it
    a.x = 3.4;
    a.y = 0.5;
    const before = a.x;
    for (let i = 0; i < 100; i++) { a.dir = 0; a.roam = 100; a.rest = 0; g.wildlife.tick(1 / 30); }
    expect(a.y).toBeLessThan(1);
    expect(a.x).toBeLessThan(4);
    expect(a.x).toBeGreaterThanOrEqual(before - 0.01);
  });

  it('gives a villager a height, and keeps it off a cliff', () => {
    const g = madeWorld({ '1,0': { h: 2 }, '2,0': { h: 1.5 } });
    const v = { id: 'v', name: 'A', role: 'farmer', guard: false, home: { x: 0.5, z: 0.5 }, x: 0.5, z: 0.5, y: 0, cool: 0, swing: 0, hp: 6, wait: 0 };
    expect(g.villagers.floorAt(v, 1.5, 0.5)).toBe(null); // a cliff of 2
    expect(g.villagers.floorAt(v, 0.5, 1.5)).toBe(0);
    v.x = 1.5;
    v.y = 2;
    expect(g.villagers.floorAt(v, 2.5, 0.5)).toBe(1.5); // down a step
  });

  it('does not let a guard strike through rock', () => {
    const g = madeWorld({ '3,0': { h: 4 } });
    g.time = 0.7;
    const v = { id: 'g', name: 'G', role: 'guard', guard: true, sight: 12, home: { x: 0.5, z: 0.5 }, x: 0.5, z: 0.5, y: 0, cool: 0, swing: 0, hp: 6, wait: 0 };
    g.villagers.list.push(v);
    const e = g.spawnEnemy(4.5, 0.5, 'gloomling', 4);
    const hp = e.hp;
    for (let i = 0; i < 150; i++) g.villagers.tick(1 / 30);
    expect(e.hp).toBe(hp); // on a floor 4 up: out of its sight
  });
});

describe('mounts and floors', () => {
  const ride = (g, kind = 'horse') => {
    const v = { id: 77, kind, x: 0.5, z: 0.5, y: 0, dir: 0 };
    g.vehicles.push(v);
    Object.assign(g.player, { x: 0.5, z: 0.5, y: v.y + VEHICLES[kind].seat, riding: v.id });
    return v;
  };
  const drive = (g, v, dx, n = 60) => {
    for (let i = 0; i < n; i++) {
      g.move(dx, 0);
      g.physics(1 / 30, false);
    }
  };

  it('carries a rider up a ledge within its step, and not up a cliff', () => {
    const g = madeWorld({ '3,0': { h: 0.5 }, '4,0': { h: 0.5 }, '5,0': { h: 0.5 }, '6,0': { h: 3 }, '7,0': { h: 3 } });
    const v = ride(g);
    drive(g, v, 0.1, 120);
    expect(v.y).toBe(0.5);
    expect(v.x).toBeGreaterThan(4);
    expect(v.x).toBeLessThan(6); // the cliff of 2.5 stops it
    expect(g.player.y).toBeCloseTo(0.5 + VEHICLES.horse.seat);
  });

  it('goes into a tunnel two high, and rides on its floor', () => {
    const g = madeWorld(tunnel(10, 4, 3));
    const v = ride(g);
    drive(g, v, 0.1, 90);
    expect(v.x).toBeGreaterThan(3);
    expect(v.y).toBe(0);
  });

  it('is kept out of a crawlspace and off the hill above the tunnel by rock', () => {
    const tiles = {};
    for (let x = 1; x <= 6; x++) for (let z = 0; z < 3; z++) tiles[x + ',' + z] = { h: 6, hollows: [[0, 1]] };
    const g = madeWorld(tiles);
    const v = ride(g);
    drive(g, v, 0.1, 90);
    expect(v.x).toBeLessThan(1.5); // a gap one high is no room for a horse
  });

  it('steps off onto the floor beside it, not the ground above', () => {
    const g = madeWorld(tunnel(10, 4, 3));
    const v = ride(g);
    drive(g, v, 0.1, 90);
    expect(g.dismount()).toBe(true);
    expect(g.player.y).toBe(0);
    expect(g.player.riding).toBe(null);
  });
});

describe('rain meets rock and roofs', () => {
  it('stops at the highest thing at each spot', () => {
    const g = madeWorld({ ...tunnel(4, 4), '8,0': { slabs: [[2, 4]] }, '9,0': { h: 1 } });
    expect(g.rainTop(0.5, 0.5)).toBe(0); // open ground
    expect(g.rainTop(2.5, 0.5)).toBe(6); // over the tunnel: the hill's top
    expect(g.rainTop(8.5, 0.5)).toBe(4); // an arch: its top
    expect(g.rainTop(9.5, 0.5)).toBe(1);
    g.world.setRoof(0, 0, 'roof');
    expect(g.rainTop(0.5, 0.5)).toBeCloseTo(1.5);
  });

  it('is kept off the player under rock or a roof', () => {
    const g = madeWorld(tunnel(6, 4));
    stand(g, 0, 0, 0);
    expect(g.rainCovered).toBe(false);
    stand(g, 3, 0, 0);
    expect(g.rainCovered).toBe(true);
    stand(g, 0, 3, 0);
    g.world.setRoof(0, 3, 'roof');
    expect(g.rainCovered).toBe(true);
  });

  it('stays the weather of the day', () => {
    const g = madeWorld(tunnel(6, 4));
    stand(g, 3, 0, 0);
    const day = g.day;
    expect(typeof g.raining).toBe('boolean');
    expect(g.day).toBe(day);
  });
});

describe('review fixes', () => {
  it('puts an animal or a villager back on the ground when it is dug away or built up under them', () => {
    const g = madeWorld({ '0,0': { h: 2 } });
    stand(g, 0, 30, 0);
    const a = g.wildlife.spawn('deer', 0.5, 0.5);
    a.y = 2;
    a.rest = 5;
    g.wildlife.tick(1 / 30);
    expect(a.y).toBe(2);
    g.gen.setGround(0, 0, { h: 0.5 }); // dug down
    g.wildlife.tick(1 / 30);
    expect(a.y).toBe(0.5);
    g.gen.setGround(0, 0, { h: 1 }); // laid up
    g.wildlife.tick(1 / 30);
    expect(a.y).toBe(1);
    const v = { id: 'v', name: 'A', role: 'farmer', guard: false, home: { x: 0.5, z: 0.5 }, x: 0.5, z: 0.5, y: 2.5, cool: 0, swing: 0, hp: 6, wait: 5 };
    g.villagers.list.push(v);
    g.villagers.tick(1 / 30);
    expect(v.y).toBe(1);
  });

  it('does not freeze a monster whose target is on a floor far above it', () => {
    const g = madeWorld({ '3,0': { h: 8 }, '4,0': { h: 8 }, '5,0': { h: 8 } });
    g.time = 0.7;
    stand(g, 4, 0, 8);
    const e = g.spawnEnemy(0.5, 0.5);
    const start = e.x + ',' + e.z;
    run(g, 10);
    expect(e.x + ',' + e.z).not.toBe(start);
    expect(g.player.health).toBe(10);
  });
});

describe('domain attacks across air, land, and sea', () => {
  const stepAll = (g, seconds) => {
    for (let i = 0; i < seconds * 30; i++) {
      g.updateEnemies(1 / 30);
      g.updateProjectiles(1 / 30);
    }
  };

  it('lets golems throw boulders at airborne or across-water intruders while staying melee up close', () => {
    const g = madeWorld({});
    g.time = 0.25; // daytime
    // Airborne player 10 tiles above the golem's position
    stand(g, 4, 0, 10);
    g.soaring = true;
    const golem = g.spawnEnemy(0.5, 0.5, 'golem', 0);
    golem.cool = 0;

    stepAll(g, 2.5);
    expect(g.player.health).toBeLessThan(10);
  });

  it('keeps pure ground melee beasts from flying or shooting high airborne players', () => {
    const g = madeWorld({});
    g.time = 0.7; // night
    stand(g, 2, 0, 10);
    g.soaring = true;
    g.spawnEnemy(0.5, 0.5, 'brute', 0);
    g.spawnEnemy(1.5, 0.5, 'gloomling', 0);

    stepAll(g, 3);
    expect(g.projectiles.length).toBe(0);
    expect(g.player.health).toBe(10);
  });

  it('lets dragons fly up to engage airborne intruders in their domain', () => {
    const g = madeWorld({});
    g.time = 0.25;
    stand(g, 4, 0, 12);
    g.player.health = 1000;
    g.soaring = true;
    const dragon = g.spawnEnemy(0.5, 0.5, 'firedragon', 0);
    dragon.cool = 0;

    stepAll(g, 3);
    expect(dragon.flying).toBe(true);
    expect(dragon.y).toBeGreaterThan(1);
    expect(g.player.health).toBeLessThan(1000);
  });

  it('keeps a winged boss on the ground while it guards its pit', () => {
    const g = madeWorld({});
    g.time = 0.25;
    stand(g, 4, 0, 12);
    g.soaring = true;
    const roc = g.spawnEnemy(0.5, 0.5, 'roc', 0);
    roc.cool = 0;

    stepAll(g, 3);
    expect(roc.flying).toBeUndefined();
    expect(roc.y).toBeLessThan(1);
    expect(canFlyKind('roc')).toBe(true); // it can fly, but only once it is loose
    expect(canFlyKind('dragon')).toBe(true);
    expect(canFlyKind('stormcrow')).toBe(true); // a common winged creature still flies
  });

  it('lets ranged creatures shoot 3D projectiles up at airborne players when line of sight is clear', () => {
    const g = madeWorld({});
    g.time = 0.25;
    stand(g, 6, 0, 12);
    g.soaring = true;
    const wyvern = g.spawnEnemy(0.5, 0.5, 'wyvern', 0);
    wyvern.cool = 0;

    stepAll(g, 3);
    expect(g.player.health).toBeLessThan(10);
  });

  it('lets sea bosses attack players in boats and fire brine at flyers while snappers stay swimmer-only', () => {
    const seaTiles = {};
    for (let x = -15; x <= 15; x++) {
      for (let z = -15; z <= 15; z++) {
        seaTiles[x + ',' + z] = { h: 0, bed: -10, water: true, salt: true, biome: 'ocean' };
      }
    }
    // Great sea boss (megalodon) attacks a player sailing a boat on salt water
    const gBoat = madeWorld(seaTiles);
    gBoat.time = 0.25;
    const boat = { id: 55, kind: 'boat', x: 0.5, z: 0.5, y: -0.27, dir: 0, hp: 40 };
    gBoat.vehicles.push(boat);
    Object.assign(gBoat.player, { x: 0.5, z: 0.5, y: -0.27 + VEHICLES.boat.seat, riding: boat.id, health: 10 });
    const mega = gBoat.spawnEnemy(2.5, 0.5, 'megalodon', -3);
    mega.cool = 0;
    stepAll(gBoat, 2.5);
    expect(gBoat.player.health).toBeLessThan(10);

    // Kraken attacks an airborne player flying over its ocean domain with brine jets
    const gAir = madeWorld(seaTiles);
    gAir.time = 0.25;
    stand(gAir, 6, 0, 10);
    gAir.soaring = true;
    const kraken = gAir.spawnEnemy(0.5, 0.5, 'kraken', -6);
    kraken.cool = 0;
    stepAll(gAir, 3);
    expect(gAir.player.health).toBeLessThan(10);

    // Snapper has no ranged/air ability so it cannot hit a player flying high above the water
    const gSnapAir = madeWorld(seaTiles);
    gSnapAir.time = 0.25;
    stand(gSnapAir, 2, 0, 10);
    gSnapAir.soaring = true;
    const snapAir = gSnapAir.spawnEnemy(0.5, 0.5, 'snapper', -1);
    snapAir.cool = 0;
    stepAll(gSnapAir, 2);
    expect(gSnapAir.player.health).toBe(10);
  });
});
