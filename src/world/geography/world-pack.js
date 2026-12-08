// Loads what the build worked out ahead of time for the world (scripts/world/pregen-world.mjs) and hands
// it to the generator before the game is made: the region map (~1.4 s of work at every load) and the
// landmark spots (seconds at load, and a stall each time new land comes into view).
// Nothing here is needed: with no pack, a bad pack or a browser that cannot unzip one, the game works
// everything out as before.
import { GEN_VERSION, Worldgen } from '../generation/worldgen.js';
import { worldType } from './worldtypes.js';
import { unpackWorld } from './world-pack-bytes.js';

// "world-<seed>-<kind>.bin" -> its URL (hashed by Vite in a build). Empty when no pack was made.
const PACKS = import.meta.glob('../generated/world-*.bin', { query: '?url', import: 'default', eager: true });

// use: false skips the packs (the dev server, where the land may have changed since one was made).
// -> how long it took in ms, or null when there was no pack to use
export async function loadWorldPack(seed, kind, { use = true, fetchFn = globalThis.fetch } = {}) {
  const world = { version: GEN_VERSION, seed: seed | 0, kind: worldType(kind) };
  const url = PACKS[`../generated/world-${world.seed}-${world.kind}.bin`];
  if (!use || !url || !fetchFn || typeof DecompressionStream === 'undefined') return null;
  const start = performance.now();
  try {
    const response = await fetchFn(url);
    if (!response.ok) return null;
    const bytes = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const pack = unpackWorld(bytes, world);
    if (!pack) return null;
    Worldgen.offerRegionMap(world.seed, world.kind, pack.regionMap);
    Worldgen.offerLandmarkSpots(world.seed, world.kind, pack.spots, pack.regionMap);
    return Math.round(performance.now() - start);
  } catch (err) {
    console.warn('The world pack could not be read; the world is worked out instead', err);
    return null;
  }
}
