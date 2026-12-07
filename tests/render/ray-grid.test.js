import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Game } from '../../src/game/simulation/game.js';
import { buildModels } from '../../src/render/engine/models.js';
import { Chunks, CHUNK } from '../../src/render/environment/chunks.js';
import { gridRaycast } from '../../src/render/engine/ray-grid.js';

// the nearest hit as Three finds it, testing every triangle
function brute(raycaster, meshes) {
  const hits = [];
  for (const m of meshes) THREE.Mesh.prototype.raycast.call(m, raycaster, hits);
  return hits.sort((a, b) => a.distance - b.distance)[0];
}

describe('the first hit of a ray on chunk meshes, through the tile grid', () => {
  const game = new Game({ seed: 7, rivers: 1 });
  const city = game.gen.beginningCity;
  const chunks = new Chunks(new THREE.Scene(), game, buildModels());
  chunks.update(city.x, city.z, 99, 1);
  chunks.scene.updateMatrixWorld(true);

  it('is the hit Three finds, for rays from the cursor, the camera arm and sideways', () => {
    const meshes = chunks.nearMeshes(city.x, city.z, true, true);
    expect(meshes.every((m) => m.raycast === gridRaycast)).toBe(true);
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const raycaster = new THREE.Raycaster();
    let hits = 0;
    for (let i = 0; i < 300; i++) {
      const ground = game.ground(city.x, city.z);
      const from = new THREE.Vector3(city.x + (rand() - 0.5) * 2 * CHUNK, ground + 1 + rand() * 20, city.z + (rand() - 0.5) * 2 * CHUNK);
      const dir = new THREE.Vector3(rand() - 0.5, -rand() * (i % 3 === 0 ? 0.05 : 1), rand() - 0.5).normalize();
      raycaster.set(from, dir);
      raycaster.far = i % 4 === 0 ? 6 : Infinity;
      const want = brute(raycaster, meshes);
      const [got] = raycaster.intersectObjects(meshes, false);
      if (!want) { expect(got).toBeUndefined(); continue; }
      hits++;
      expect(got.object).toBe(want.object);
      expect(got.distance).toBeCloseTo(want.distance, 5);
      expect(got.point.distanceTo(want.point)).toBeLessThan(1e-5);
      expect(got.face.normal.angleTo(want.face.normal)).toBeLessThan(1e-4);
    }
    expect(hits).toBeGreaterThan(150);
  });

  it('sees a rebuilt chunk as it is now', () => {
    const tx = Math.floor(city.x) + 3, tz = Math.floor(city.z) + 3;
    const raycaster = new THREE.Raycaster(new THREE.Vector3(tx + 0.5, 200, tz + 0.5), new THREE.Vector3(0, -1, 0));
    const meshes = () => chunks.nearMeshes(city.x, city.z, false);
    raycaster.intersectObjects(meshes(), false); // the grids of the chunk as it was are made
    const old = chunks.map.get(Math.floor(tx / CHUNK) + ',' + Math.floor(tz / CHUNK)).objects.geometry;
    game.world.remove(tx, tz);
    game.world.set(tx, tz, { t: 'campfire', placed: true });
    chunks.update(city.x, city.z, 99, 1);
    chunks.scene.updateMatrixWorld(true);
    expect(chunks.map.get(Math.floor(tx / CHUNK) + ',' + Math.floor(tz / CHUNK)).objects.geometry).not.toBe(old);
    const want = brute(raycaster, meshes()), [got] = raycaster.intersectObjects(meshes(), false);
    expect(got.object).toBe(want.object);
    expect(got.point.y).toBeCloseTo(want.point.y, 5);
  });
});
