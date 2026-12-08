import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Game } from '../../src/game/simulation/game.js';
import { buildModels } from '../../src/render/engine/models.js';
import { Chunks, CHUNK } from '../../src/render/environment/chunks.js';

describe('chunks ahead of a moving player', () => {
  const game = new Game({ seed: 7 });
  const models = buildModels();
  const { x, z } = game.player;
  const ccx = Math.floor(x / CHUNK), ccz = Math.floor(z / CHUNK);

  it('turns the four-to-one pre-generation rectangle with the view and skips queued terrain', () => {
    const chunks = new Chunks(new THREE.Scene(), game, models);
    for (const sign of [-1, 1]) {
      const view = { x: sign, z: 0 };
      const asked = new Set([ccx + ',' + ccz]);
      const list = chunks.wanted(x, z, view, Infinity, 5, view, asked);
      const forward = list.map(([cx]) => (cx - ccx) * sign);
      expect(Math.max(...forward)).toBe(8);
      expect(Math.min(...forward)).toBe(-2);
      expect(list).not.toContainEqual([ccx, ccz]);
      expect(list.every(([, cz]) => Math.abs(cz - ccz) <= 4)).toBe(true);
    }
  });

  it('builds the chunks ahead before those behind when heading east', () => {
    const chunks = new Chunks(new THREE.Scene(), game, models);
    chunks.update(x, z, 1, 3); // only the player's own chunk
    const order = [];
    const create = chunks.create.bind(chunks);
    chunks.create = (cx, cz) => { order.push([cx - ccx, cz - ccz]); create(cx, cz); };
    chunks.update(x, z, 6, 3, Infinity, { x: 60, z: 0 });
    expect(order.length).toBe(6);
    for (const [dx] of order) expect(dx).toBeGreaterThanOrEqual(0);
  });

  it("with no heading, keeps today's nearest-first order", () => {
    const chunks = new Chunks(new THREE.Scene(), game, models);
    const order = [];
    const create = chunks.create.bind(chunks);
    chunks.create = (cx, cz) => { order.push((cx - ccx) ** 2 + (cz - ccz) ** 2); create(cx, cz); };
    chunks.update(x, z, 9, 3);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('lists the chunks still to build, ahead first, up to a limit (for the land workers)', () => {
    const chunks = new Chunks(new THREE.Scene(), game, models);
    chunks.update(x, z, 9, 1); // the 3x3 round the player is built
    const list = chunks.wanted(x, z, { x: 60, z: 0 }, 12);
    expect(list.length).toBe(12);
    for (const [cx, cz] of list) expect(chunks.map.has(cx + ',' + cz)).toBe(false);
    expect(list[0][0] - ccx).toBeGreaterThan(0); // the first is ahead, to the east
    const still = chunks.wanted(x, z, null, 5);
    const d2 = still.map(([cx, cz]) => (cx - ccx) ** 2 + (cz - ccz) ** 2);
    expect(d2).toEqual([...d2].sort((a, b) => a - b)); // standing still: nearest first
  });

  it('works out the ground of the next chunks ahead without building them', () => {
    const chunks = new Chunks(new THREE.Scene(), game, models);
    chunks.update(x, z, 99, 1);
    const ahead = (ccx + 2) * CHUNK + 3, row = ccz * CHUNK + 3;
    const key = (tx, tz) => (tx + 33554432) * 67108864 + (tz + 33554432);
    game.gen.cache.delete(key(ahead, row));
    chunks.warm(x, z, { x: 60, z: 0 }, 50);
    expect(game.gen.cache.has(key(ahead, row))).toBe(true);
    expect(chunks.map.size).toBe(9); // nothing new was built
  });

  it('measures how far the world is built ahead, apart from beside and behind', () => {
    const chunks = new Chunks(new THREE.Scene(), game, models);
    chunks.update(x, z, 999, 3);
    // everything built except a column of chunks two to the west
    for (let dz = -3; dz <= 3; dz++) {
      const key = ccx - 2 + ',' + (ccz + dz), c = chunks.map.get(key);
      chunks.scene.remove(c.terrain, c.water, c.lava, c.objects);
      chunks.map.delete(key);
    }
    chunks.update(x, z, 0, 3, 0, { x: 60, z: 0 }); // a budget of 0 builds nothing: this only measures
    expect(chunks.reach).toBeLessThan(2 * CHUNK); // something is missing close by...
    expect(chunks.reachAhead).toBe(3 * CHUNK); // ...but not ahead
    chunks.update(x, z, 0, 3, 0, { x: -60, z: 0 });
    expect(chunks.reachAhead).toBeLessThan(2 * CHUNK);
    chunks.update(x, z, 0, 3, 0, null);
    expect(chunks.reachAhead).toBe(chunks.reach);
  });

  it('casts shadows only from chunks within shadowRing of the player', () => {
    const chunks = new Chunks(new THREE.Scene(), game, models);
    chunks.shadowRing = 1;
    chunks.update(x, z, 99, 3);
    let near = 0, far = 0;
    for (const c of chunks.map.values()) {
      const ring = Math.max(Math.abs(c.cx - ccx), Math.abs(c.cz - ccz));
      expect(c.objects.castShadow).toBe(ring <= 1);
      expect(c.roof.castShadow).toBe(ring <= 1);
      for (const m of [...c.upper, ...c.upperRoof]) if (m) expect(m.castShadow).toBe(ring <= 1);
      if (ring <= 1) near++; else far++;
    }
    expect(near).toBe(9);
    expect(far).toBeGreaterThan(0);
  });

  it('warms nothing with no time to spare', () => {
    const chunks = new Chunks(new THREE.Scene(), game, models);
    chunks.update(x, z, 99, 1);
    const before = game.gen.cache.size;
    chunks.warm(x, z, { x: 60, z: 0 }, 0);
    expect(game.gen.cache.size).toBe(before);
  });
});
