import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Game } from '../../src/game/simulation/game.js';
import { vineAt, VINE_MIN, VINE_MAX, VINE_CHANCE, SIDES } from '../../src/world/terrain/vines.js';
import { buildTerrain, NO_LIP } from '../../src/render/environment/terrain.js';
import { farSample, farIndex, farNormals, FAR_STEP, FAR_RADIUS } from '../../src/render/environment/farland.js';
import { WATER_Y } from '../../src/world/generation/worldgen.js';
import { Sky } from '../../src/render/environment/sky.js';

globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }) };

// A game on hand-made ground: flat at height 0 except where `spec` says otherwise.
function madeWorld(spec = () => ({}), seed = 1) {
  const g = new Game({ seed: 1 });
  g.gen.seed = seed;
  const made = new Map();
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) made.set(key, (t = { h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null, ...spec(x, z) }));
    return t;
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.settlementsNear = () => [];
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0 });
  return g;
}
// a tall cliff: the ground is 0 for x < 0, and a stack of the given height from x = 0
const CLIFF = (h = 10) => (x) => (x >= 0 ? { h, land: 'stacks' } : {});
const gen = (spec, seed = 1) => ({ seed, tile: (x, z) => ({ h: 0, ...spec(x, z) }) });
// a seed that gives a vine on the face of tile (0, 0) toward -x, and one that does not
const seedWith = (want) => {
  for (let s = 1; s < 500; s++) if (!!vineAt(gen(CLIFF(), s), 0, 0, 1) === want) return s;
  throw new Error('no seed');
};

describe('vines', () => {
  it('hang from the cliffs of the rugged country, one face in six, the whole height of the face', () => {
    const g = gen((x, z) => (x === 0 ? { h: 10, land: 'stacks' } : {}));
    let vines = 0;
    for (let z = 0; z < 600; z++) {
      const v = vineAt(g, 0, z, 1); // the face toward -x
      if (!v) continue;
      vines++;
      expect(v).toEqual({ top: 10, foot: 0, len: 10, dir: 1 });
    }
    expect(vines / 600).toBeGreaterThan(VINE_CHANCE * 0.6);
    expect(vines / 600).toBeLessThan(VINE_CHANCE * 1.5);
    // a face toward a level neighbour has none
    const wide = gen(CLIFF(10));
    for (let z = 0; z < 100; z++) expect(vineAt(wide, 5, z, 0)).toBe(null);
  });

  it('are the same every time, and different for another seed', () => {
    const a = (seed) => Array.from({ length: 200 }, (_, z) => !!vineAt(gen(CLIFF(), seed), 0, z, 1)).join();
    expect(a(1)).toBe(a(1));
    expect(a(1)).not.toBe(a(2));
  });

  it('are only on faces that are high enough and not too high', () => {
    const faces = (h) => Array.from({ length: 400 }, (_, z) => vineAt(gen(CLIFF(h)), 0, z, 1)).filter(Boolean).length;
    expect(faces(VINE_MIN - 0.5)).toBe(0);
    expect(faces(VINE_MIN)).toBeGreaterThan(0);
    expect(faces(VINE_MAX)).toBeGreaterThan(0);
    expect(faces(VINE_MAX + 0.5)).toBe(0);
  });

  it('are only on rock country, never on a tile the player has changed, nor beside one, nor on a route', () => {
    const count = (spec) => Array.from({ length: 400 }, (_, z) => vineAt(gen(spec), 0, z, 1)).filter(Boolean).length;
    const rock = (extra = {}, other = {}) => (x) => (x === 0 ? { h: 10, land: 'stacks', ...extra } : x === -1 ? { ...other } : {});
    expect(count(rock())).toBeGreaterThan(0);
    expect(count((x) => (x === 0 ? { h: 10 } : {}))).toBe(0); // a mountain or a bank: not rock country
    for (const extra of [{ put: [[0, 1, 'earth']] }, { h0: 10 }, { hollows: [[0, 2]] }, { slabs: [[12, 14]] }, { path: true }, { settled: true }, { water: true }]) {
      expect(count(rock(extra)), JSON.stringify(extra)).toBe(0);
    }
    for (const other of [{ put: [[0, 1, 'earth']] }, { h0: 0 }, { hollows: [[-5, -3]] }, { slabs: [[2, 4]] }, { path: true }]) {
      expect(count(rock({}, other)), JSON.stringify(other)).toBe(0);
    }
  });

  it('do not hang over water, where they could not be reached', () => {
    const count = (n) => Array.from({ length: 400 }, (_, z) => vineAt(gen((x) => (x === 0 ? { h: 10, land: 'stacks' } : x === -1 ? n : {})), 0, z, 1)).filter(Boolean).length;
    expect(count({})).toBeGreaterThan(0);
    expect(count({ water: true })).toBe(0);
  });

  it('turn to every side', () => {
    const g = gen((x, z) => (x === 5 && z === 5 ? { h: 8, land: 'canyon' } : {}));
    let found = 0;
    for (let seed = 1; seed < 60; seed++) {
      for (let d = 0; d < 4; d++) {
        const v = vineAt({ ...g, seed }, 5, 5, d);
        if (v) {
          expect(v.dir).toBe(d);
          found |= 1 << d;
        }
      }
    }
    expect(found).toBe(15);
    expect(SIDES.length).toBe(4);
  });
});

describe('moss', () => {
  const sea = { h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0 };
  const cliffGen = { seed: 1, tile: (x) => (x >= 8 ? { ...sea, h: 10, land: 'stacks' } : { ...sea }) };

  it('knows the height of every cliff face lip, and nothing else', () => {
    const { land } = buildTerrain(cliffGen, 0, 0);
    expect(land.lip.length).toBe(land.rock.length);
    let faces = 0, lips = new Set();
    for (let i = 0; i < land.lip.length; i++) {
      if (land.rock[i] > 0) {
        faces++;
        expect(land.lip[i]).toBeGreaterThan(NO_LIP);
        lips.add(land.lip[i]);
      } else if (land.lip[i] !== NO_LIP) lips.add('other');
    }
    expect(faces).toBeGreaterThan(0);
    // the layered part of the cliff reaches up to the lip band, which is half a tile
    for (const l of lips) expect(typeof l === 'number' && l >= 9 && l <= 10).toBe(true);
  });

  it('is not on mountains or banks, which are not layered rock', () => {
    const bank = { seed: 1, tile: (x) => (x >= 8 ? { ...sea, h: 6 } : { ...sea }) };
    const { land } = buildTerrain(bank, 0, 0);
    expect(new Set(land.rock)).toEqual(new Set([0, 1].slice(0, 1)));
    for (let i = 0; i < land.lip.length; i++) expect(land.lip[i]).toBe(NO_LIP);
  });
});

describe('climbing a vine', () => {
  const vined = () => madeWorld(CLIFF(10), seedWith(true));
  const bare = () => madeWorld(CLIFF(10), seedWith(false));
  const press = (g, frames, jump = false) => {
    for (let i = 0; i < frames; i++) {
      g.move(0.06, 0);
      g.physics(1 / 30, jump);
      g.tick(1 / 30);
    }
  };

  it('takes hold when pressing into a vine, and rises without gravity', () => {
    const g = vined();
    Object.assign(g.player, { x: -0.1, z: 0.5, y: 0, vy: 0 });
    press(g, 60);
    expect(g.player.y).toBeGreaterThan(2.5);
    expect(g.player.y).toBeLessThan(3.5); // 1.6 a second for two seconds
    expect(g.player.x).toBeLessThan(0);
    expect(g.player.vy).toBe(0);
  });

  it('steps onto the top at the lip', () => {
    const g = vined();
    Object.assign(g.player, { x: -0.1, z: 0.5, y: 0, vy: 0 });
    press(g, 300);
    expect(g.player.y).toBe(10);
    expect(g.player.x).toBeGreaterThan(0);
  });

  it('wears out the climber, and lets go when the stamina is gone', () => {
    const g = vined();
    Object.assign(g.player, { x: -0.1, z: 0.5, y: 0, vy: 0, stamina: 10 });
    press(g, 90);
    expect(g.player.stamina).toBeLessThan(10);
    expect(g.player.stamina).toBeGreaterThan(0);
    g.player.stamina = 0;
    const was = g.player.y;
    press(g, 30);
    expect(g.player.y).toBeLessThan(was); // falls
  });

  it('is let go of by jumping, and not begun without a vine', () => {
    const g = vined();
    Object.assign(g.player, { x: -0.1, z: 0.5, y: 0, vy: 0 });
    press(g, 45);
    const up = g.player.y;
    expect(up).toBeGreaterThan(1.5);
    press(g, 30, true);
    expect(g.player.y).toBeLessThan(up + 1);
    const b = bare();
    Object.assign(b.player, { x: -0.1, z: 0.5, y: 0, vy: 0 });
    press(b, 60);
    expect(b.player.y).toBe(0);
  });

  it('is not begun from the water, on a mount, or from above the lip, and says how once', () => {
    const g = vined();
    const toasts = [];
    g.on((type, data) => type === 'toast' && toasts.push(data.text));
    Object.assign(g.player, { x: -0.1, z: 0.5, y: 0, vy: 0, riding: 99 });
    press(g, 20);
    expect(g.player.y).toBe(0);
    g.player.riding = null;
    Object.assign(g.player, { x: -0.1, z: 0.5, y: 9.9 });
    press(g, 1);
    expect(g.climbing).toBe(null);
    Object.assign(g.player, { x: -0.1, z: 0.5, y: 0 });
    press(g, 20);
    press(g, 20);
    expect(toasts.filter((t) => /Climbing/.test(t)).length).toBe(1);
  });
});

describe('the far view', () => {
  it('shows the height and the colour of the land from far off', () => {
    const w = (spec) => ({ tile: () => ({ h: 2, biome: 'meadow', ...spec }) });
    const meadow = farSample(w({}), 0, 0), sand = farSample(w({ shore: true }), 0, 0), stack = farSample(w({ land: 'stacks', h: 20 }), 0, 0);
    const sea = (bed) => farSample(w({ water: true, salt: true, h: WATER_Y, bed }), 0, 0);
    expect(meadow.y).toBeLessThan(2); // a little under the real ground
    expect(meadow.y).toBeGreaterThan(1.5);
    expect(new Set([meadow.c, sand.c, stack.c].map((c) => c.join())).size).toBe(3);
    expect(stack.y).toBeGreaterThan(19);
    // the sea in its five bands, and fresh water apart from it
    const bands = [-0.7, -1.2, -1.7, -2.7, -6].map((b) => sea(b).c.join());
    expect(new Set(bands).size).toBe(5);
    expect(farSample(w({ water: true, salt: false, h: 0.2, bed: -0.4 }), 0, 0).c.join()).not.toBe(bands[0]);
    expect(farSample(w({ settled: true }), 0, 0).c.join()).not.toBe(meadow.c.join());
  });

  it('is drawn only where no built chunk stands', () => {
    const n = 9;
    const all = farIndex(n, 0, 0, FAR_STEP, () => false);
    expect(all.length).toBe((n - 1) * (n - 1) * 6);
    expect(farIndex(n, 0, 0, FAR_STEP, () => true).length).toBe(0);
    // a chunk is 16 tiles: two cells across, and two down
    const holed = farIndex(n, 0, 0, FAR_STEP, (cx, cz) => cx === 1 && cz === 1);
    expect(holed.length).toBe(all.length - 4 * 6);
    for (const i of holed) expect(i).toBeLessThan(n * n);
  });

  it('has the slope of the land for its normals', () => {
    const n = 5, pos = new Float32Array(n * n * 3);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos.set([i * FAR_STEP, 3, j * FAR_STEP], (j * n + i) * 3);
    const flat = farNormals(pos, n);
    expect([flat[0], flat[1], flat[2]]).toEqual([0, 1, 0]);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos[(j * n + i) * 3 + 1] = i * 2; // rising toward +x
    const slope = farNormals(pos, n), k = (2 * n + 2) * 3;
    expect(slope[k]).toBeLessThan(0); // leans toward -x
    expect(slope[k + 1]).toBeGreaterThan(0);
    expect(Math.hypot(slope[k], slope[k + 1], slope[k + 2])).toBeCloseTo(1);
  });

  it('reaches well past the built chunks, in cells that tile the area', () => {
    expect(FAR_RADIUS).toBeGreaterThan(200);
    expect(FAR_RADIUS % FAR_STEP).toBe(0);
    expect(FAR_STEP).toBeLessThanOrEqual(16);
  });

  it('reaches far enough for the view from a plane, inside the camera and the fog', () => {
    expect(FAR_RADIUS).toBe(384);
    expect(FAR_RADIUS % FAR_STEP).toBe(0);
  });

  it('is cut away under distant chunks as well as full ones, and nowhere else', () => {
    const n = 9;
    const full = new Set(['1,1']), distantSet = new Set(['2,2']);
    const idx = farIndex(n, 0, 0, FAR_STEP, (cx, cz) => full.has(cx + ',' + cz) || distantSet.has(cx + ',' + cz));
    const all = farIndex(n, 0, 0, FAR_STEP, () => false);
    // a chunk is two far cells across (16 / 8), so each covered chunk takes away 2 x 2 cells of 6 indices
    expect(all.length - idx.length).toBe(2 * 4 * 6);
  });

  it('never lets the fog clear past the end of the far land', () => {
    const scene = new THREE.Scene();
    const sky = new Sky(scene);
    sky.update(0.3, 0, 90, 0, 64, new THREE.Vector3(0, 120, 60), 0, false, null, 0, 400, 360);
    expect(scene.fog.far).toBeLessThanOrEqual(360);
    expect(scene.fog.near).toBeLessThan(scene.fog.far);
  });

  it('blends the skybox by time and fades it out in severe weather', () => {
    const sky = new Sky(new THREE.Scene()), cam = new THREE.Vector3();
    const uniforms = sky.dome.material.uniforms;
    sky.update(0, 0, 0, 0, 8, cam, 0);
    expect(uniforms.twilight.value).toBeGreaterThan(0.9);
    sky.update(0.25, 0, 0, 0, 8, cam, 0);
    expect(uniforms.twilight.value).toBe(0);
    expect(uniforms.stars.value).toBe(0);
    expect(uniforms.panoramaVisibility.value).toBeGreaterThan(0.5);
    sky.update(0.75, 0, 0, 0, 8, cam, 0, false, { level: 1, color: 0xaaaaaa });
    expect(uniforms.stars.value).toBe(1);
    expect(uniforms.panoramaVisibility.value).toBe(0);
  });
});
