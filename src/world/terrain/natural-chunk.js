// The natural land of one chunk, as [tileKey, tile] pairs: what a chunk worker hands back to the main
// thread (see render/natural-pool.js). Natural land depends on the seed and the world type alone, so a
// generator made from those gives the same tiles as the game's own. Dungeon-realm tiles are left out:
// their layout follows the game's dungeons, which only the main thread knows.
import { tileKey } from '../generation/worldgen.js';
import { isDungeonRealm } from '../features/dungeons.js';

const CHUNK = 16; // as render/terrain.js; not imported from there, so the worker loads no rendering code

export function naturalChunk(gen, cx, cz) {
  const out = [];
  for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) {
    for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
      if (!isDungeonRealm(x, z)) out.push([tileKey(x, z), gen.natural(x, z)]);
    }
  }
  return out;
}
