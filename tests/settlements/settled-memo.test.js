import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { CHUNK } from '../../src/render/environment/chunks.js';

// What a settlement, camp, city, landmark, dungeon or fortress planned on a tile is looked up once
// per tile and kept with the tile, instead of once for every storey of it.
describe('the plan of a tile is worked out once', () => {
  const game = new Game({ seed: 7 });
  const gen = game.gen;

  it('answers the same with the memo as without it, across a town and open country', () => {
    const spots = [[game.player.x, game.player.z]];
    if (gen.beginningCity) spots.push([gen.beginningCity.x, gen.beginningCity.z]);
    for (const [sx, sz] of spots) {
      for (let z = Math.floor(sz) - CHUNK; z < sz + CHUNK; z++) {
        for (let x = Math.floor(sx) - CHUNK; x < sx + CHUNK; x++) {
          gen.tile(x, z);
          const plain = gen.settledCell(x, z);
          expect(gen.settledAt(x, z)).toBe(plain);
          for (let level = 1; level < 6; level++) expect(gen.upperAt(x, z, level)).toBe(plain?.up?.[level] ?? null);
          expect(gen.roofAt(x, z)).toBe(plain?.roof ?? null);
        }
      }
    }
  });

  it('works it out once per tile however many storeys are asked about', () => {
    const x = Math.floor(game.player.x) + 3, z = Math.floor(game.player.z) + 3;
    gen.tile(x, z);
    let calls = 0;
    const real = gen.settledCell.bind(gen);
    gen.settledCell = (a, b) => { calls++; return real(a, b); };
    gen.setGround(x, z, null); // a fresh tile
    gen.tile(x, z);
    for (let level = 1; level <= 18; level++) gen.upperAt(x, z, level);
    gen.roofAt(x, z);
    gen.floorAt(x, z);
    expect(calls).toBe(1);
    delete gen.settledCell;
  });

  it('forgets it when the plans change, as the tiles themselves are forgotten', () => {
    const camp = gen.camp;
    const x = camp ? camp.x : Math.floor(game.player.x), z = camp ? camp.z : Math.floor(game.player.z);
    gen.tile(x, z);
    gen.settledAt(x, z);
    gen.setCamp(null);
    gen.tile(x, z);
    expect(gen.settledAt(x, z)).toBe(gen.settledCell(x, z));
    gen.setCamp(camp);
  });
});
