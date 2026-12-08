import { describe, it, expect } from 'vitest';
import { isDeepStrictEqual } from 'node:util';
import { GEN_VERSION, Worldgen, LANDMARK_GRID, landmarkSpotIndex, NO_SPOT } from '../../src/world/generation/worldgen.js';
import { buildRegionMap } from '../../src/world/geography/region-map.js';
import { planLandmark } from '../../src/world/geography/landmarks.js';
import { packWorld, unpackWorld } from '../../src/world/geography/world-pack-bytes.js';
import { naturalChunk } from '../../src/world/terrain/natural-chunk.js';
import { packNatural, unpackNatural } from '../../src/world/terrain/natural-pack.js';

// A region map worked out as Worldgen.regionMap does, but not kept in its shared cache.
function freshRegionMap(gen) {
  let cont = 0;
  return buildRegionMap(gen.seed, (x, z) => (cont = gen.continent(x, z)) > gen.type.sea, (x, z) => gen.wildRange(x, z, cont), gen.lands.home);
}

describe('natural land packed for the chunk workers', () => {
  const gen = new Worldgen(7);

  it('comes back exactly: the same fields, in the same order, with the same values', () => {
    // chunks over the whole world: sea, shore, mountains, snow, ash, caves and landforms
    for (let i = 0; i < 40; i++) {
      const cx = ((i * 7919) % 1400) - 700, cz = ((i * 104729) % 660) - 330;
      const entries = naturalChunk(gen, cx, cz);
      const back = unpackNatural(structuredClone(packNatural(entries))); // as IndexedDB keeps it
      expect(back.length).toBe(entries.length);
      for (let k = 0; k < entries.length; k++) {
        expect(back[k][0]).toBe(entries[k][0]);
        expect(Object.keys(back[k][1])).toEqual(Object.keys(entries[k][1]));
        expect(isDeepStrictEqual(back[k][1], entries[k][1])).toBe(true);
      }
    }
  });

  it('keeps fields of any kind, and never shares one between two tiles', () => {
    const odd = [[1, { a: 0.1, b: 2, c: 'x', d: null, e: undefined, f: true, g: [[1, 2]], h: NaN }], [2, { g: [[3, 4]], a: 0.1 }]];
    const back = unpackNatural(packNatural(odd));
    expect(back).toEqual(odd);
    expect(Object.keys(back[0][1])).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
    const packed = packNatural([[1, { s: [[0, 1]] }], [2, { s: [[0, 1]] }]]);
    const first = unpackNatural(packed);
    first[0][1].s.push(9);
    expect(first[1][1].s).toEqual([[0, 1]]);
    expect(unpackNatural(packed)[0][1].s).toEqual([[0, 1]]);
  });

  it('is about a fifth of the size', () => {
    const entries = naturalChunk(gen, 20, -30), packed = packNatural(entries);
    const bytes = (p) => Object.values(p).reduce((n, v) => n + (ArrayBuffer.isView(v) ? v.byteLength : JSON.stringify(v).length), 0);
    expect(bytes(packed)).toBeLessThan(JSON.stringify(entries).length / 4);
  });

  it('a generator handed a packed chunk gives the same tiles, unpacking it on first use', () => {
    const plain = new Worldgen(7), pre = new Worldgen(7);
    pre.prefillPacked(3, -5, packNatural(naturalChunk(new Worldgen(7), 3, -5)));
    expect(pre.packedChunks.size).toBe(1);
    for (let z = -5 * 16; z < -4 * 16; z++) for (let x = 48; x < 64; x++) {
      expect(JSON.stringify(pre.tile(x, z))).toBe(JSON.stringify(plain.tile(x, z)));
    }
    expect(pre.packedChunks.size).toBe(0);
    expect(pre.prefilled.size).toBe(0); // every tile used
  });
});

describe('the world pack a build makes ahead of time', () => {
  const world = { version: GEN_VERSION, seed: 21, kind: 'continents' };
  const map = freshRegionMap(new Worldgen(21));
  const spots = new Int32Array(LANDMARK_GRID.nx * LANDMARK_GRID.nz).fill(-2);
  spots[5] = 3;

  it('reads back what it packed', () => {
    const back = unpackWorld(packWorld({ regionMap: map, spots }, world), world);
    expect(back.regionMap.grid).toEqual(map.grid);
    expect(back.regionMap.land).toEqual(map.land);
    expect(back.regionMap.border).toEqual(map.border);
    expect(back.regionMap.regions).toEqual(map.regions);
    expect([back.regionMap.start, back.regionMap.second]).toEqual([map.start, map.second]);
    expect(back.spots).toEqual(spots);
  });

  it('refuses a pack of another world or another version of the land, and bytes that are no pack', () => {
    const bytes = packWorld({ regionMap: map, spots }, world);
    expect(unpackWorld(bytes, { ...world, seed: 22 })).toBe(null);
    expect(unpackWorld(bytes, { ...world, version: GEN_VERSION + 1 })).toBe(null);
    expect(unpackWorld(new Uint8Array(64), world)).toBe(null);
    expect(unpackWorld(bytes.subarray(0, 200), world)).toBe(null);
  });

  it('a generator uses an offered region map that fits its land, and refuses one that does not', () => {
    Worldgen.offerRegionMap(21, 'continents', map);
    expect(new Worldgen(21).regionMap).toBe(map);
    const g = new Worldgen(23), wrong = { ...freshRegionMap(g), land: freshRegionMap(g).land.map((v) => 1 - v) };
    Worldgen.offerRegionMap(23, 'continents', wrong);
    const used = new Worldgen(23).regionMap;
    expect(used).not.toBe(wrong);
    expect(used.land).toEqual(freshRegionMap(g).land);
  });
});

describe('landmark spots worked out ahead of time', () => {
  const gen = new Worldgen(6);
  const natural = (x, z) => gen.natural(x, z), clear = (x, z) => !gen.settlementsNear(x, z, 50).length;
  // a block of squares round the start: coast and inland, some with landmarks and most without
  const squares = [];
  for (let j = -6; j < 6; j++) for (let i = -8; i < 8; i++) squares.push([i - 2, j - 9]);

  it('give the same landmark as a full search, and find none where a search finds none', () => {
    let some = 0;
    for (const [cx, cz] of squares) {
      const found = {};
      const searched = planLandmark(gen.seed, cx, cz, natural, clear, undefined, found);
      const hinted = planLandmark(gen.seed, cx, cz, natural, clear, found.at);
      expect(isDeepStrictEqual(hinted, searched)).toBe(true);
      if (searched) some++;
      else expect(found.at).toBe(NO_SPOT);
    }
    expect(some).toBeGreaterThan(3);
  });

  it('a hinted spot that does not hold the landmark falls back to a full search', () => {
    for (const [cx, cz] of squares) {
      const found = {};
      const searched = planLandmark(gen.seed, cx, cz, natural, clear, undefined, found);
      if (!searched) continue;
      // the search takes the first spot that holds one, so every spot before it does not
      if (found.at > 0) expect(isDeepStrictEqual(planLandmark(gen.seed, cx, cz, natural, clear, found.at - 1), searched)).toBe(true);
      expect(isDeepStrictEqual(planLandmark(gen.seed, cx, cz, natural, clear, 99999), searched)).toBe(true);
    }
  });

  it('cover the whole world on a grid of their own', () => {
    expect(landmarkSpotIndex(LANDMARK_GRID.x0, LANDMARK_GRID.z0)).toBe(0);
    expect(landmarkSpotIndex(LANDMARK_GRID.x0 - 1, 0)).toBe(-1);
    expect(landmarkSpotIndex(LANDMARK_GRID.x0 + LANDMARK_GRID.nx - 1, LANDMARK_GRID.z0 + LANDMARK_GRID.nz - 1)).toBe(LANDMARK_GRID.nx * LANDMARK_GRID.nz - 1);
  });

  it('are used only with the region map of their own pack, and not in a world from before cave chambers', () => {
    const g = new Worldgen(6);
    const hint = new Int32Array(LANDMARK_GRID.nx * LANDMARK_GRID.nz).fill(NO_SPOT);
    Worldgen.offerLandmarkSpots(6, 'continents', hint, { not: 'the map in use' });
    expect(g.landmarkHint(0, 0)).toBe(undefined);
    const h = new Worldgen(6);
    Worldgen.offerLandmarkSpots(6, 'continents', hint, h.regionMap);
    expect(h.landmarkHint(0, 0)).toBe(NO_SPOT);
    const old = new Worldgen(6);
    old.noChambers = true;
    expect(old.landmarkHint(0, 0)).toBe(undefined);
    Worldgen.offerLandmarkSpots(6, 'continents', null, null);
  });
});
