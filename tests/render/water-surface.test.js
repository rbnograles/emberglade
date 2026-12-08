import { expect, it } from 'vitest';
import * as THREE from 'three';
import { Chunks } from '../../src/render/environment/chunks.js';
import { DistantChunks } from '../../src/render/environment/distant.js';
import { FarLand } from '../../src/render/environment/farland.js';

function compile(material) {
  const shader = { ...THREE.ShaderLib.lambert, uniforms: {} };
  material.onBeforeCompile(shader);
  return shader;
}

it('shares the wave clock across the near, distant and horizon meshes', () => {
  const scene = new THREE.Scene();
  const game = { world: { onChange() {} }, gen: {} };
  const chunks = new Chunks(scene, game, new Map());
  const distant = new DistantChunks(scene, game, new Map(), chunks);
  const far = new FarLand(scene, game.gen, () => false, { waterTime: chunks.time });
  const outer = FarLand.outer(scene, game.gen, far);

  for (const material of [chunks.waterMat, distant.waterMat, far.mesh.material, outer.mesh.material]) {
    const shader = compile(material);
    expect(shader.uniforms.uTime).toBe(chunks.time);
    expect(shader.fragmentShader).toContain('waterWaves(vPlace.xz, uTime');
  }
  expect(compile(distant.waterMat).vertexShader).toContain('batchingMatrix * waterPosition');
  expect(distant.waterMat.transparent).toBe(true);
  expect(distant.waterMat.opacity).toBe(chunks.waterMat.opacity);
  expect(compile(outer.mesh.material).uniforms.waterOpacity).toBe(far.waterOpacity);
});
