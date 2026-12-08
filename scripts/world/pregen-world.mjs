// Works out the parts of the world that depend on the seed alone and ships them with the build, so a
// player's browser does not work them out again at every load or on first sight of new land. Run
// before `vite build` (npm's prebuild):
//
//   node scripts/world/pregen-world.mjs
//
// It packs the region map (~1.4 s in the browser at every load) and the spot of the landmark in every
// square of the landmark grid (a square far from the sea is walked tile by tile for a beach: seconds
// at load and a stall when new land comes into view). The squares are shared out to worker threads.
// The pack goes to src/world/generated/, which git ignores; src/world/geography/world-pack.js picks it
// up there and Vite gives it a hashed file name. If this script fails, the build goes on without it.
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const { GEN_VERSION, Worldgen, LANDMARK_GRID, SPOT_UNKNOWN } = await import('../../src/world/generation/worldgen.js');
const { WORLD_SEED, DEFAULT_WORLD_TYPE } = await import('../../src/world/geography/worldtypes.js');
const { planLandmark } = await import('../../src/world/geography/landmarks.js');

// The spots of the landmark grid rows from..to (one row a time, for this thread): Int32Array of the
// whole grid, with only those rows filled.
function spotsOf(from, to) {
  const gen = new Worldgen(WORLD_SEED, DEFAULT_WORLD_TYPE);
  const { x0, z0, nx, nz } = LANDMARK_GRID;
  const spots = new Int32Array(nx * nz).fill(SPOT_UNKNOWN);
  const found = {};
  for (let j = from; j < to; j++) {
    for (let i = 0; i < nx; i++) {
      // exactly as Worldgen.landmarkFor asks, with no hint
      planLandmark(gen.seed, x0 + i, z0 + j, (x, z) => gen.natural(x, z), (x, z) => !gen.settlementsNear(x, z, 50).length, undefined, found);
      spots[j * nx + i] = found.at;
    }
    if (gen.cache.size > 50000) gen.cache.clear();
  }
  return spots;
}

if (!isMainThread) {
  parentPort.postMessage(spotsOf(workerData.from, workerData.to));
} else {
  const out = fileURLToPath(new URL('../../src/world/generated/', import.meta.url));
  try {
    const start = performance.now();
    const { packWorld } = await import('../../src/world/geography/world-pack-bytes.js');
    const gen = new Worldgen(WORLD_SEED, DEFAULT_WORLD_TYPE);
    const regionMap = gen.regionMap;
    const { nx, nz } = LANDMARK_GRID;
    const threads = Math.max(1, Math.min(8, availableParallelism()));
    const rows = Math.ceil(nz / threads);
    const parts = await Promise.all(Array.from({ length: threads }, (_, t) => new Promise((resolve, reject) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { from: t * rows, to: Math.min(nz, (t + 1) * rows) } });
      w.once('message', resolve);
      w.once('error', reject);
    })));
    const spots = new Int32Array(nx * nz).fill(SPOT_UNKNOWN);
    for (const part of parts) for (let i = 0; i < spots.length; i++) if (part[i] !== SPOT_UNKNOWN) spots[i] = part[i];
    const bytes = packWorld({ regionMap, spots }, { version: GEN_VERSION, seed: gen.seed, kind: gen.kind });
    const packed = gzipSync(bytes, { level: 9 });
    mkdirSync(out, { recursive: true });
    for (const name of readdirSync(out)) if (name.startsWith('world-')) rmSync(out + name);
    const name = `world-${gen.seed}-${gen.kind}.bin`;
    writeFileSync(out + name, packed);
    const landmarks = spots.reduce((n, s) => n + (s >= 0 ? 1 : 0), 0);
    console.log(`World pack: ${name}, ${(packed.length / 1024).toFixed(0)} KB (${(bytes.length / 1024).toFixed(0)} KB unpacked), ${landmarks} landmarks, ${threads} threads, ${((performance.now() - start) / 1000).toFixed(1)} s`);
  } catch (err) {
    console.warn('World pack not made; the game will work the world out at load as before.', err);
  }
}
