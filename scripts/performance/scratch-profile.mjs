import * as THREE from 'three';
import { Game } from '../../src/game/simulation/game.js';
import { buildModels } from '../../src/render/engine/models.js';
import { Chunks, CHUNK } from '../../src/render/environment/chunks.js';
import { DistantChunks } from '../../src/render/environment/distant.js';

const game = new Game({ seed: 7 });
const models = buildModels();
const { x, z } = game.player;
const ccx = Math.floor(x / CHUNK), ccz = Math.floor(z / CHUNK);
const scene = new THREE.Scene();
const chunks = new Chunks(scene, game, models);
chunks.update(x, z, 999, 3);
const distant = new DistantChunks(scene, game, models, chunks);
const isFull = (cx, cz) => chunks.map.has(cx + ',' + cz);

distant.update(x, z, { radius: 7, fullRadius: 3, ms: Infinity, heading: null, isFull });
const chunksList = [...distant.map.values()];
console.log('distant chunks:', chunksList.length);

const times = [];
for (const c of chunksList) {
  distant.drop(c.cx + ',' + c.cz, c);
}
for (let i = 0; i < 40; i++) {
  const c = chunksList[i % chunksList.length];
  const t0 = performance.now();
  distant.build(c.cx, c.cz);
  times.push(performance.now() - t0);
  distant.drop(c.cx + ',' + c.cz, c);
}
times.sort((a, b) => a - b);
const p = (q) => times[Math.min(times.length - 1, Math.ceil(q * times.length) - 1)];
console.log('build ms: avg', (times.reduce((a, b) => a + b, 0) / times.length).toFixed(2),
  'p50', p(0.5).toFixed(2), 'p95', p(0.95).toFixed(2), 'worst', times.at(-1).toFixed(2));
