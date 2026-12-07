import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Game } from '../../src/game/simulation/game.js';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { naturalChunk } from '../../src/world/terrain/natural-chunk.js';
import { CHUNK } from '../../src/render/environment/terrain.js';

// A chunk worker's generator is made from the seed and world type alone. Natural land depends on
// nothing else, so it must match the game's own generator tile for tile.
describe('natural land of a chunk, worked out by a bare generator', () => {
  const game = new Game({ seed: 7 });
  const bare = new Worldgen(game.seed, game.gen.kind);
  const { x, z } = game.player;

  it('covers every tile of the chunk', () => {
    const entries = naturalChunk(bare, Math.floor(x / CHUNK), Math.floor(z / CHUNK));
    expect(entries.length).toBe(CHUNK * CHUNK);
  });

  it("matches the game's own generator, in town and in the wild", () => {
    for (const [ox, oz] of [[0, 0], [2400, -1800], [-3000, 2500]]) {
      const cx = Math.floor((x + ox) / CHUNK), cz = Math.floor((z + oz) / CHUNK);
      expect(JSON.stringify(naturalChunk(bare, cx, cz))).toBe(JSON.stringify(naturalChunk(game.gen, cx, cz)));
    }
  });

  it('a chunk built from prefilled land is the same chunk', () => {
    const cx = Math.floor((x + 700) / CHUNK), cz = Math.floor((z - 900) / CHUNK);
    const plain = new Game({ seed: 7 }).gen, pre = new Game({ seed: 7 }).gen;
    pre.prefillNatural(naturalChunk(new Worldgen(7, pre.kind), cx, cz));
    expect(pre.prefilled.size).toBe(CHUNK * CHUNK);
    for (let tz = cz * CHUNK; tz < (cz + 1) * CHUNK; tz++) {
      for (let tx = cx * CHUNK; tx < (cx + 1) * CHUNK; tx++) {
        expect(JSON.stringify(pre.tile(tx, tz))).toBe(JSON.stringify(plain.tile(tx, tz)));
      }
    }
    expect(pre.prefilled.size).toBe(0); // every prefilled tile was used
  });

  it('uses the same chunk size as the renderer', () => {
    const src = readFileSync(new URL('../../src/world/terrain/natural-chunk.js', import.meta.url), 'utf8');
    expect(src).toContain(`const CHUNK = ${CHUNK};`);
  });
});
