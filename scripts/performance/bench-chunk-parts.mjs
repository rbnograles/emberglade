// Times how long building a chunk takes, part by part, on the main thread. Run from the project
// root: node scripts/performance/bench-chunk-parts.mjs        (as the game builds chunks today)
//       node scripts/performance/bench-chunk-parts.mjs --prefill  (with natural land handed in first, as the workers will)
import * as THREE from 'three';
import { Game } from '../../src/game/simulation/game.js';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { buildModels } from '../../src/render/engine/models.js';
import { Chunks, CHUNK } from '../../src/render/environment/chunks.js';
import { buildTerrain } from '../../src/render/environment/terrain.js';

const prefill = process.argv.includes('--prefill');
// loaded only for --prefill, so the plain run works before natural-chunk.js exists
const { naturalChunk } = prefill ? await import('../../src/world/terrain/natural-chunk.js') : {};
const game = new Game({ seed: 7 });
const gen = game.gen;
const chunks = new Chunks(new THREE.Scene(), game, buildModels());
// stands in for a worker: its own generator from the seed alone
const helper = prefill ? new Worldgen(game.seed, gen.kind) : null;
const now = () => performance.now();
const { x: px, z: pz } = game.player;
const areas = { warmup: [px + 7000, pz + 7000], start: [px, pz], wild: [px + 2400, pz - 1800] };

for (const [name, [ax, az]] of Object.entries(areas)) {
  const ccx = Math.floor(ax / CHUNK), ccz = Math.floor(az / CHUNK);
  const sum = { tiles: 0, terrain: 0, objects: 0 }, totals = [];
  // as the workers would have done before these chunks are wanted: all handed in before any is timed
  if (helper) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) gen.prefillNatural(naturalChunk(helper, ccx + dx, ccz + dz));
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
    const cx = ccx + dx, cz = ccz + dz;
    const a = now();
    for (let z = cz * CHUNK - 1; z <= (cz + 1) * CHUNK; z++) for (let x = cx * CHUNK - 1; x <= (cx + 1) * CHUNK; x++) gen.tile(x, z);
    const b = now();
    buildTerrain(gen, cx, cz);
    const c = now();
    const g = () => ({ geometry: new THREE.BufferGeometry() });
    chunks.buildObjects({ cx, cz, objects: g(), roof: g(), glass: g(), upper: [null], upperRoof: [null], upperGlass: [null] });
    const d = now();
    sum.tiles += b - a; sum.terrain += c - b; sum.objects += d - c; totals.push(d - a);
  }
  totals.sort((p, q) => p - q);
  const n = totals.length, f = (v) => (v / n).toFixed(2);
  console.log(`${name}: ${n} chunks | tiles ${f(sum.tiles)} terrain ${f(sum.terrain)} objects ${f(sum.objects)} | total p50 ${totals[n >> 1].toFixed(1)} p95 ${totals[Math.floor(n * 0.95)].toFixed(1)}`);
}
