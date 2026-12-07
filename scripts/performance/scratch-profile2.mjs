import * as THREE from 'three';
import { Game } from '../../src/game/simulation/game.js';
import { buildModels } from '../../src/render/engine/models.js';
import { Chunks, CHUNK, toGeometry } from '../../src/render/environment/chunks.js';
import { buildTerrain } from '../../src/render/environment/terrain.js';
import { distantList } from '../../src/render/environment/distant.js';
import { mergeModels } from '../../src/render/engine/voxel.js';

const game = new Game({ seed: 7 });
const models = buildModels();
const { x, z } = game.player;
const ccx = Math.floor(x / CHUNK), ccz = Math.floor(z / CHUNK);

let tLand = 0, tList = 0, tMerge = 0, tGeo = 0, n = 0;
const reps = 25;
for (let r = 0; r < reps; r++) {
  const cx = ccx - 10 + (r % 5), cz = ccz - 10 + Math.floor(r / 5) % 5;
  const t0 = performance.now();
  const t = buildTerrain(game.gen, cx, cz);
  tLand += performance.now() - t0;
  const t1 = performance.now();
  const list = distantList(game.world, game.gen, models, cx, cz);
  tList += performance.now() - t1;
  const t2 = performance.now();
  const geo = toGeometry(mergeModels(list));
  tMerge += performance.now() - t2;
  n += list.length;
}
console.log('per chunk: land', (tLand / reps).toFixed(2), 'list', (tList / reps).toFixed(2), 'merge+geo', (tMerge / reps).toFixed(2), 'objects', n / reps);
