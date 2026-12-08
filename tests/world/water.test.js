import { describe, it, expect } from 'vitest';
import { Game, VEHICLES } from '../../src/game/simulation/game.js';
import { Worldgen, WATER_Y, SWIM_DEPTH } from '../../src/world/generation/worldgen.js';
import { LAYERS, RIVER_LEVELS, STREAM_DEPTH, POOL_DEPTH } from '../../src/world/terrain/landforms.js';
import { bandOf, BAND_EDGES, WATER_BAND_COLORS, BED_BAND_COLORS } from '../../src/world/terrain/biomes.js';
import { buildTerrain } from '../../src/render/environment/terrain.js';
import { FALL_MIN } from '../../src/world/terrain/landforms.js';

// A game on hand-made ground: flat at height 0 except where `tiles` (a function or a map) says otherwise.
function madeWorld(tiles = {}) {
  const g = new Game({ seed: 1 });
  const made = new Map();
  const spec = typeof tiles === 'function' ? tiles : (x, z) => tiles[x + ',' + z];
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) {
      const changed = g.gen.ground.get(key);
      made.set(key, (t = { h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null, ...spec(x, z) }));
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
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0 });
  return g;
}
const stand = (g, x, z, y) => Object.assign(g.player, { x, z, y, vy: 0 });
const STREAM = (h) => ({ h, water: true, salt: false, bed: h - STREAM_DEPTH });
const POOL = (h) => ({ h, water: true, salt: false, bed: h - POOL_DEPTH });
// a stream at 2.2 for x < 1, falling to a pool at 1.2 for x >= 1, in a strip 7 tiles wide
const FALLS = (x, z) => (Math.abs(z) > 3 ? { h: 4 } : x < 1 ? STREAM(2.2) : POOL(1.2));

describe('water at its own height', () => {
  it('is the tile\'s own surface, and sea level elsewhere', () => {
    const g = madeWorld((x) => (x === 1 ? STREAM(1.2) : x === 2 ? { water: true, salt: true, h: WATER_Y, bed: -2 } : {}));
    expect(g.waterAt(1.5, 0.5)).toBe(1.2);
    expect(g.waterAt(2.5, 0.5)).toBe(WATER_Y);
    expect(g.waterAt(0.5, 0.5)).toBe(WATER_Y); // dry land
    expect(g.topAt(1.5, 0.5)).toBe(1.2);
  });

  it('is waded in a stream, swum in a pool, from the depth under its own surface', () => {
    const g = madeWorld((x) => (x === 1 ? STREAM(2.2) : x === 2 ? POOL(2.2) : {}));
    expect(g.deepAt(1.5, 0.5)).toBe(false);
    expect(g.deepAt(2.5, 0.5)).toBe(true);
    stand(g, 1.5, 0.5, 2.2 - STREAM_DEPTH);
    expect(g.inWater).toBe(true);
    expect(g.swimming).toBe(false);
    expect(g.standY(1.5, 0.5)).toBe(2.2 - STREAM_DEPTH);
    stand(g, 2.5, 0.5, 2.2 - 0.95);
    expect(g.swimming).toBe(true);
    expect(g.standY(2.5, 0.5)).toBeCloseTo(2.2 - 0.95); // afloat at its own surface
    g.player.y = 2.2 - 0.95 - 0.5;
    expect(g.submerged).toBe(true);
    g.player.y = 2.2 - 0.95;
    expect(g.submerged).toBe(false);
  });

  it('leaves the sea as it was', () => {
    const g = madeWorld({ '1,0': { water: true, salt: true, h: WATER_Y, bed: -1.7 }, '2,0': { water: true, salt: true, h: WATER_Y, bed: -0.7 } });
    expect(g.deepAt(1.5, 0.5)).toBe(true);
    expect(g.deepAt(2.5, 0.5)).toBe(false);
    stand(g, 1.5, 0.5, WATER_Y - 0.95);
    expect(g.swimming).toBe(true);
    expect(g.standY(1.5, 0.5)).toBeCloseTo(WATER_Y - 0.95);
  });

  it('floats a boat at the surface of the water it is on', () => {
    const g = madeWorld((x, z) => (Math.abs(z) <= 4 && x >= -4 && x <= 8 ? POOL(1.2) : {}));
    g.inv.slots[0] = { id: 'boat', n: 1 };
    g.selected = 0;
    stand(g, 0.5, 0.5, 0);
    expect(g.launch(2, 0)).toBe(true);
    const v = g.vehicles[0];
    expect(v.y).toBeCloseTo(1.2 + VEHICLES.boat.float);
  });

  it('mines beside water at any height: below its surface the water pours in', () => {
    const g = madeWorld((x) => (x === 3 ? STREAM(2.2) : x === 2 ? { h: 4 } : {}));
    stand(g, 2.5, 1.5, 2.6);
    const block = (y) => ({ x: 2, z: 0, y, face: 'side', ox: 2, oz: 1, oy: y });
    expect(g.mineProblem(block(1.5))).toBe(null); // under the stream's 2.2
    expect(g.mineProblem(block(3))).toBe(null);
    // ground dug down below the stream fills from it; a hole dug no lower stays dry
    expect(g.floodLevel(2, 0, g.gen.tile(2, 0), { h: 1.5 })).toEqual({ h: 2.2, salt: false });
    expect(g.floodLevel(2, 0, g.gen.tile(2, 0), { h: 2.5 })).toBe(null);
  });

  it('extends a block from the bank over river water', () => {
    const g = madeWorld((x) => (x === 1 ? STREAM(1.2) : {}));
    g.inv.slots[0] = { id: 'dirt', n: 2 };
    g.selected = 0;
    expect(g.placeBlock({ x: 0, z: 0, y: 0, face: 'side', ox: 1, oz: 0, oy: 1.2 })).toBe(true);
    expect(g.gen.tile(1, 0).slabs).toContainEqual([1.2, 2.2]);
  });
});

describe('the sea in bands', () => {
  it('reads depth as five bands, the wading shallows first', () => {
    expect(BAND_EDGES.length).toBe(4);
    expect(bandOf(0.4)).toBe(0); // the sea's first bed, -0.7
    expect(bandOf(0.6)).toBe(0); // the aprons of the islands, -0.9
    expect(bandOf(0.9)).toBe(1); // the first swum band, -1.2
    expect(bandOf(1.4)).toBe(2);
    expect(bandOf(1.9)).toBe(2);
    expect(bandOf(2.4)).toBe(3);
    expect(bandOf(3.9)).toBe(3);
    expect(bandOf(4.4)).toBe(4);
    expect(bandOf(22)).toBe(4);
    // wading ends where band 0 does
    expect(SWIM_DEPTH).toBeGreaterThanOrEqual(BAND_EDGES[0] - 0.2);
    expect(SWIM_DEPTH).toBeLessThan(BAND_EDGES[1]);
    expect(new Set(WATER_BAND_COLORS).size).toBe(5);
    expect(new Set(BED_BAND_COLORS).size).toBe(5);
  });

  it('draws each band of the sea in its own colour, with a lighter line where one meets the next', () => {
    const sea = (bed) => ({ h: WATER_Y, bed, water: true, salt: true, biome: 'ocean', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0 });
    const mean = (water) => {
      const out = [0, 0, 0];
      for (let i = 0; i < water.col.length; i++) out[i % 3] += water.col[i];
      return out.map((v) => v / (water.col.length / 3));
    };
    // a field of sea at each of five depths: one band each
    const tones = [-0.7, -1.2, -1.7, -2.7, -6].map((bed) => mean(buildTerrain({ seed: 1, tile: () => sea(bed) }, 0, 0).water));
    expect(new Set(tones.map((c) => c.map((v) => v.toFixed(4)).join())).size).toBe(5);
    // the sea deepens, so it darkens, band by band
    for (let i = 1; i < tones.length; i++) expect(tones[i][0]).toBeLessThan(tones[i - 1][0]);
    // where the shallows meet the first swum band there is a lighter line than either side
    const split = { seed: 1, tile: (x) => sea(x < 8 ? -0.7 : -1.2) };
    const water = buildTerrain(split, 0, 0).water;
    let edge = 0, plain = 0;
    for (let i = 0; i < water.pos.length / 3; i++) {
      const x = water.pos[i * 3], g = water.col[i * 3 + 1];
      if (Math.abs(x - 8) < 1e-4) edge = Math.max(edge, g);
      if (Math.abs(x - 3) < 1e-4) plain = Math.max(plain, g);
    }
    expect(edge).toBeGreaterThan(plain);
  });
});

describe('canyon rivers', () => {
  const gen = new Worldgen(1);
  const mesa = gen.landformsNear(0, 0, 4000).find((f) => f.layer.id === 'mesa');
  const scan = (visit) => {
    const R = Math.ceil(mesa.reach);
    for (let x = mesa.x - R; x <= mesa.x + R; x++) for (let z = mesa.z - R; z <= mesa.z + R; z++) visit(gen.tile(x, z), x, z);
  };
  const rivers = [];
  const dry = [];
  scan((t, x, z) => {
    if (t.land === 'canyon' && t.water && !t.salt && !t.slabs && RIVER_LEVELS.includes(t.h)) rivers.push([x, z, t]);
  });

  it('run on the floor of a canyon, as fresh water at one of three levels', { timeout: 60000 }, () => {
    expect(rivers.length).toBeGreaterThan(300);
    for (const [, , t] of rivers) {
      expect(t.salt).toBe(false);
      expect(RIVER_LEVELS).toContain(t.h);
      const depth = t.h - t.bed;
      expect([STREAM_DEPTH, POOL_DEPTH].some((d) => Math.abs(d - depth) < 1e-9)).toBe(true);
      expect(t.path).toBeFalsy();
      expect(gen.object(0, 0)).not.toBeUndefined();
    }
    // streams and pools both
    expect(rivers.some(([, , t]) => t.h - t.bed < SWIM_DEPTH)).toBe(true);
    expect(rivers.some(([, , t]) => t.h - t.bed > SWIM_DEPTH)).toBe(true);
    // fresh water holds no life of the sea
    for (const [x, z] of rivers.slice(0, 200)) expect(gen.object(x, z)).toBe(null);
  });

  it('never stand higher than the dry ground beside them', { timeout: 60000 }, () => {
    let edges = 0;
    for (const [x, z, t] of rivers) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = gen.tile(x + dx, z + dz);
        edges++;
        if (!n.water && !n.slabs) expect(n.h, `bank at ${x + dx},${z + dz} by water at ${t.h}`).toBeGreaterThanOrEqual(t.h - 1e-9);
      }
    }
    expect(edges).toBeGreaterThan(1000);
  });

  it('step down in waterfalls, with a deep pool beneath', { timeout: 60000 }, () => {
    let falls = 0, deepBelow = 0;
    for (const [x, z, t] of rivers) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = gen.tile(x + dx, z + dz);
        if (!n.water || n.salt || t.h - n.h < FALL_MIN) continue;
        falls++;
        expect(t.h - n.h).toBeGreaterThanOrEqual(FALL_MIN);
        if (n.h - n.bed > SWIM_DEPTH) deepBelow++;
      }
    }
    expect(falls).toBeGreaterThan(5);
    expect(deepBelow).toBeGreaterThan(0);
  });

  it('leave the dry floor of the canyon walkable: no ledge between neighbours that a jump will not clear', { timeout: 60000 }, () => {
    let pairs = 0;
    scan((t, x, z) => {
      if (t.land !== 'canyon' || t.water || t.slabs || t.h > 3) return;
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        const n = gen.tile(x + dx, z + dz);
        if (n.land !== 'canyon' || n.water || n.slabs || n.h > 3) continue;
        pairs++;
        expect(Math.abs(t.h - n.h), `${x},${z} to ${x + dx},${z + dz}`).toBeLessThanOrEqual(1.0);
      }
    });
    expect(pairs).toBeGreaterThan(1000);
  });

  it('are the same every time, and leave a tile the player has changed dry', { timeout: 60000 }, () => {
    const again = new Worldgen(1);
    for (const [x, z, t] of rivers.slice(0, 100)) {
      const u = again.tile(x, z);
      expect(u.water).toBe(true);
      expect(u.h).toBe(t.h);
      expect(u.bed).toBe(t.bed);
    }
    const [x, z, t] = rivers[0];
    const keep = new Worldgen(1);
    keep.keepDry = (kx, kz) => kx === x && kz === z;
    const kept = keep.tile(x, z);
    expect(kept.water).toBe(false);
    expect(kept.h).toBeGreaterThanOrEqual(t.h); // the floor is raised: no water over it
  });

  it('are fresh water to drink, and the sea\'s own tiles stay salt', () => {
    const [x, z] = rivers[0];
    const g = new Game({ seed: 1 });
    stand(g, x + 0.5, z + 0.5, 0);
    expect(g.gen.tile(x, z).salt).toBe(false);
    expect(g.waterNear(true)).toBe(true);
  });

  it('are asked of the same noise as the canyon, and are never in the harsh regions', () => {
    expect(LAYERS.find((l) => l.id === 'mesa')).toBeTruthy();
    for (const [, , t] of rivers.slice(0, 200)) {
      expect(t.frost).toBeLessThanOrEqual(0);
      expect(t.heat).toBeLessThanOrEqual(0);
      expect(t.lava).toBe(false);
    }
  });
});

describe('waterfalls', () => {
  it('can be swum up from the pool, and swum down into it', () => {
    const g = madeWorld(FALLS);
    stand(g, 1.5, 0.5, 1.2 - 0.95); // afloat in the pool
    expect(g.canEnter(0.5, 0.5)).toBe(true); // up into the stream above
    stand(g, 0.5, 0.5, 2.2 - STREAM_DEPTH); // wading in the stream
    expect(g.canEnter(1.5, 0.5)).toBe(true); // down into the pool
    // a fall higher than a leap out of the water reaches is still a wall
    const high = madeWorld((x, z) => (Math.abs(z) > 3 ? { h: 6 } : x < 1 ? STREAM(4.2) : POOL(1.2)));
    stand(high, 1.5, 0.5, 1.2 - 0.95);
    expect(high.canEnter(0.5, 0.5)).toBe(false);
  });

  it('pulls toward the drop more slowly than a swimmer goes against it', () => {
    const g = madeWorld(FALLS);
    stand(g, 0.8, 0.5, 2.2 - STREAM_DEPTH);
    for (let i = 0; i < 30; i++) {
      g.move(-3.2 / 30, 0); // wading upstream at full pace
      g.carryOverFalls(1 / 30);
      g.physics(1 / 30, false);
    }
    expect(g.player.x).toBeLessThan(0.6); // made headway against the pull
  });

  it('carries someone at the lip over into the pool, unhurt', () => {
    const g = madeWorld(FALLS);
    stand(g, 0.8, 0.5, 2.2 - STREAM_DEPTH);
    const health = g.player.health;
    for (let i = 0; i < 60; i++) {
      g.carryOverFalls(1 / 30);
      g.physics(1 / 30, false);
    }
    expect(g.player.x).toBeGreaterThanOrEqual(1); // over the lip, into the pool's tile
    expect(g.gen.tile(Math.floor(g.player.x + 1e-6), 0).h).toBe(1.2);
    expect(g.player.health).toBe(health);
    expect(g.player.y).toBeLessThan(2.2 - STREAM_DEPTH);
  });

  it('does not carry anyone from the lower water, or from the far side of the stream', () => {
    const g = madeWorld(FALLS);
    stand(g, 0.1, 0.5, 2.2 - STREAM_DEPTH); // the far side of the tile from the drop
    g.carryOverFalls(0.5);
    expect(g.player.x).toBe(0.1);
    stand(g, 1.8, 0.5, 1.2 - 0.95);
    g.carryOverFalls(0.5);
    expect(g.player.x).toBe(1.8);
  });

  it('keeps a boat to one level, either side of the fall', () => {
    const g = madeWorld((x, z) => (Math.abs(z) <= 3 ? (x < 1 ? POOL(2.2) : POOL(1.2)) : { h: 5 }));
    const ride = (x, y) => {
      g.vehicles.length = 0;
      const v = { id: 5, kind: 'boat', x, z: 0.5, y: y + VEHICLES.boat.float, dir: 0 };
      g.vehicles.push(v);
      Object.assign(g.player, { x, z: 0.5, y: v.y + VEHICLES.boat.seat, riding: 5 });
      return v;
    };
    const a = ride(-6.5, 2.2);
    for (let i = 0; i < 90; i++) { g.move(0.1, 0); g.physics(1 / 30, false); }
    expect(a.x).toBeGreaterThan(-5);
    expect(a.x).toBeLessThan(1);
    expect(g.waterAt(a.x, a.z)).toBe(2.2);
    const b = ride(8.5, 1.2);
    for (let i = 0; i < 90; i++) { g.move(-0.1, 0); g.physics(1 / 30, false); }
    expect(b.x).toBeGreaterThan(1);
    expect(g.waterAt(b.x, b.z)).toBe(1.2);
  });

  it('are drawn as a sheet of water down the edge, and only where water steps down', () => {
    const gen = { seed: 1, tile: (x, z) => ({ biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, ...(Math.abs(z) > 3 ? { h: 4, water: false } : x < 1 ? STREAM(2.2) : POOL(1.2)) }) };
    const { water } = buildTerrain(gen, 0, 0);
    // find the vertical quads of the water mesh: normals with no up
    let sheets = 0;
    for (let i = 0; i < water.norm.length / 3; i += 4) if (Math.abs(water.norm[i * 3 + 1]) < 0.5) sheets++;
    // one sheet for each of the tiles on the edge x = 0 that are within the strip (z from -3 to 3 in chunk 0 is 0..3)
    expect(sheets).toBeGreaterThan(0);
    for (let i = 0; i < water.norm.length / 3; i++) {
      if (Math.abs(water.norm[i * 3 + 1]) < 0.5) {
        const y = water.pos[i * 3 + 1];
        expect(y).toBeGreaterThanOrEqual(1.2 - 1e-6);
        expect(y).toBeLessThanOrEqual(2.2 + 1e-6);
      }
    }
    // a level river has none
    const flat = { seed: 1, tile: () => ({ biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, ...STREAM(2.2) }) };
    const flatWater = buildTerrain(flat, 0, 0).water;
    for (let i = 0; i < flatWater.norm.length / 3; i++) expect(Math.abs(flatWater.norm[i * 3 + 1])).toBeGreaterThan(0.5);
  });
});

describe('worlds saved before rivers', () => {
  it('know which tiles the player has changed', () => {
    const g = new Game({ seed: 1 });
    expect(g.gen.keepDry(5, 5)).toBe(false);
    g.world.set(5, 5, { t: 'chest', placed: true, items: [] });
    g.world.setFloor(6, 5, 'wood_floor');
    g.world.setAt(7, 5, 1, { t: 'wood_wall', placed: true });
    expect(g.gen.keepDry(5, 5)).toBe(true);
    expect(g.gen.keepDry(6, 5)).toBe(true);
    expect(g.gen.keepDry(7, 5)).toBe(true);
    expect(g.gen.keepDry(8, 5)).toBe(false);
  });
});

describe('review fixes', () => {
  it('lets someone on a bridge above two levels of water walk on', () => {
    const g = madeWorld((x) => ({ ...(x < 1 ? STREAM(2.2) : POOL(1.2)), slabs: [[4, 6]] }));
    stand(g, 0.5, 0.5, 6);
    expect(g.inWater).toBe(false);
    expect(g.canEnter(1.5, 0.5)).toBe(true);
  });

  it('keeps tiles dry only in worlds saved before rivers, and marks the saves it makes', () => {
    const old = new Game({ seed: 1 });
    expect(typeof old.gen.keepDry).toBe('function');
    const save = JSON.parse(JSON.stringify(old.serialize()));
    expect(save.rivers).toBe(1);
    const again = new Game(save);
    expect(again.gen.keepDry).toBe(null);
  });
});

describe("Poseidon's set in the sea", () => {
  const SEA = { water: true, salt: true, h: WATER_Y, bed: WATER_Y - 12 };
  const diver = (poseidon) => {
    const g = madeWorld(() => SEA);
    if (poseidon) {
      g.dev = true;
      g.equipSet('poseidon');
    }
    stand(g, 0.5, 0.5, WATER_Y - 4);
    g.seaTimer = Infinity;
    return g;
  };

  it('swims without tiring, breathes and holds its depth', () => {
    const g = diver(true);
    expect(g.setPassive.mermaid).toBe(1);
    expect(g.submerged).toBe(true);
    g.player.stamina = 5;
    for (let i = 0; i < 100; i++) { g.physics(0.05, false, false); g.tick(0.05); }
    expect(g.player.stamina).toBeGreaterThanOrEqual(5); // a plain diver would have used some up
    expect(g.player.breath).toBe(10);
    expect(g.player.y).toBe(WATER_Y - 4);
    const plain = diver(false);
    plain.player.stamina = 5;
    for (let i = 0; i < 100; i++) { plain.physics(0.05, false, false); plain.tick(0.05); }
    expect(plain.player.stamina).toBeLessThan(5);
  });

  it('surfs only in the sea, only in the full set, and dives fast while surfing', () => {
    const g = diver(true);
    expect(g.setSurf(true)).toBe(true);
    const y0 = g.player.y;
    g.physics(0.1, false, true);
    expect(y0 - g.player.y).toBeCloseTo(0.1 * 2.6 * 3); // three times the plain dive
    expect(g.setSurf(false)).toBe(false);
    expect(diver(false).setSurf(true)).toBe(false);
    const dry = madeWorld();
    dry.dev = true;
    dry.equipSet('poseidon');
    expect(dry.setSurf(true)).toBe(false);
  });

  it('fights under the sea: a bow can be drawn, and its arrow flies on through the water', () => {
    const g = diver(false);
    expect(g.canShoot).toBe(true);
    const deep = { x: 3.5, y: WATER_Y - 4, z: 0.5 };
    expect(g.arrowStop(deep)).toBe('lost'); // shot in from above, an arrow sinks
    expect(g.arrowStop(deep, true)).toBe(null); // loosed by a diver it flies on
    expect(g.arrowStop({ ...deep, y: SEA.bed - 0.1 }, true)).toBe('stuck'); // to the seabed
  });
});
