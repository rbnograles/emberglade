// tests/render/distant.test.js
import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { Game } from '../../src/game/simulation/game.js';
import { buildModels } from '../../src/render/engine/models.js';
import { Chunks, CHUNK } from '../../src/render/environment/chunks.js';
import { DistantChunks, distantList } from '../../src/render/environment/distant.js';

describe('distant chunks', () => {
  const game = new Game({ seed: 7 });
  const models = buildModels();
  const { x, z } = game.player;
  const ccx = Math.floor(x / CHUNK), ccz = Math.floor(z / CHUNK);
  const ring = (c) => Math.max(Math.abs(c.cx - ccx), Math.abs(c.cz - ccz));
  const setup = () => {
    const scene = new THREE.Scene();
    const chunks = new Chunks(scene, game, models);
    chunks.update(x, z, 999, 3);
    const distant = new DistantChunks(scene, game, models, chunks);
    const isFull = (cx, cz) => chunks.map.has(cx + ',' + cz);
    return { scene, chunks, distant, isFull };
  };

  it('fills the ring between the full chunks and the distant radius, and nothing else', () => {
    const { distant, isFull } = setup();
    distant.update(x, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    expect(distant.map.size).toBe(11 * 11 - 7 * 7);
    for (const c of distant.map.values()) {
      expect(ring(c)).toBeGreaterThan(3);
      expect(ring(c)).toBeLessThanOrEqual(5);
    }
    expect(distant.reach).toBeGreaterThanOrEqual(4.5 * CHUNK);
  });

  it('draws the whole ring in a few pages, without shadows, out of reach of the cursor', () => {
    const { scene, chunks, distant, isFull } = setup();
    const before = scene.children.length;
    distant.update(x, z, { radius: 4, fullRadius: 3, ms: Infinity, heading: null, isFull });
    expect(distant.map.size).toBe(9 * 9 - 7 * 7);
    const near = new Set(chunks.nearMeshes(x, z));
    for (const c of distant.map.values()) {
      expect(c.land).toBeTruthy();
      for (const h of [c.land, c.water, c.objects].filter(Boolean)) {
        const m = h.page ?? h.mesh;
        expect(m.castShadow).toBe(false);
        expect(m.receiveShadow).toBe(false);
        expect(near.has(m)).toBe(false);
      }
    }
    // 32 chunks of land, water and objects: a few draws, not one a mesh
    expect(scene.children.length - before).toBeLessThanOrEqual(6);
  });

  it('frees a page when every chunk in it is let go', () => {
    const { scene, distant, isFull } = setup();
    const before = scene.children.length;
    distant.update(x, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    distant.update(x, z, { radius: 0, fullRadius: 3, ms: Infinity, heading: null, isFull });
    expect(distant.map.size).toBe(0);
    for (const pages of Object.values(distant.pages)) {
      expect(pages.pages.length).toBeLessThanOrEqual(1); // one empty page is kept for what comes next
      for (const p of pages.pages) expect(p.live).toBe(0);
    }
    expect(scene.children.length - before).toBeLessThanOrEqual(3);
  });

  it('lets a distant chunk go only once its full chunk is there', () => {
    const { chunks, distant, isFull } = setup();
    distant.update(x, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    const step = x + CHUNK; // one chunk east: the ring moves
    distant.update(step, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    // ccx+4 is now inside the full radius, but no full chunk was built there yet: the distant one stays
    expect(distant.map.has(ccx + 4 + ',' + ccz)).toBe(true);
    chunks.update(step, z, 999, 3);
    distant.update(step, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    expect(distant.map.has(ccx + 4 + ',' + ccz)).toBe(false);
    for (const key of distant.map.keys()) expect(chunks.map.has(key)).toBe(false);
  });

  it('builds nothing with a radius no larger than the full one', () => {
    const { distant, isFull } = setup();
    distant.update(x, z, { radius: 3, fullRadius: 3, ms: Infinity, heading: null, isFull });
    expect(distant.map.size).toBe(0);
    distant.update(x, z, { radius: 0, fullRadius: 3, ms: Infinity, heading: null, isFull });
    expect(distant.map.size).toBe(0);
  });

  it('lists trees, buildings and roofs, and leaves out the small things', () => {
    let trees = 0, small = 0;
    for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) {
      for (const pl of distantList(game.world, game.gen, models, ccx + dx, ccz + dz)) {
        const id = [...models].find(([, m]) => m === pl.m)?.[0] ?? '';
        if (id.startsWith('tree_')) trees++;
        if (/^(flower|tallgrass|stick|pebble|clam|glowcap|vine)/.test(id)) small++;
      }
    }
    expect(trees).toBeGreaterThan(0);
    expect(small).toBe(0);
  });

  it('rebuilds a distant chunk when the world there changes', () => {
    const { distant, isFull } = setup();
    distant.update(x, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    const key = ccx + 5 + ',' + ccz, before = distant.map.get(key).objects;
    game.world.set((ccx + 5) * CHUNK + 3, ccz * CHUNK + 3, { t: 'stone_wall', placed: true });
    distant.update(x, z, { radius: 5, fullRadius: 3, ms: Infinity, heading: null, isFull });
    expect(distant.map.get(key).objects).not.toBe(before);
    expect(before.page).toBe(null); // the old one is out of its page
  });

  it('spreads a finite-budget cold build across updates before publishing the chunk', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    try {
      const { distant, isFull } = setup();
      const options = { radius: 4, fullRadius: 3, ms: 2, heading: null, isFull };
      distant.update(x, z, options);
      expect(distant.map.size).toBe(0);
      for (let i = 0; i < CHUNK + 2 && !distant.map.size; i++) distant.update(x, z, options);
      expect(distant.map.size).toBeGreaterThan(0);
    } finally {
      clock.mockRestore();
    }
  });
});
