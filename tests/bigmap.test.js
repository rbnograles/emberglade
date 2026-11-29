import { describe, it, expect } from 'vitest';
import { Worldgen } from '../src/world/worldgen.js';
import {
  CHUNK_PX, MIN_LEVEL, MAX_LEVEL, MIN_SCALE, MAX_SCALE, DETAIL_LEVEL,
  chunkTiles, chunkSamples, levelFor, clampScale, zoomAbout, visibleChunks, sampleChunk, tileColour,
} from '../src/ui/map-tiles.js';

describe('world map chunk grid', () => {
  it('spans the same screen size at every level, sampling each tile once from 2 px per tile up', () => {
    for (let level = MIN_LEVEL; level <= MAX_LEVEL; level++) {
      expect(chunkTiles(level) * 2 ** level).toBe(CHUNK_PX);
      expect(chunkTiles(level) % chunkSamples(level)).toBe(0);
    }
    expect(chunkSamples(MIN_LEVEL)).toBe(CHUNK_PX / 2);
    expect(chunkTiles(MIN_LEVEL) / chunkSamples(MIN_LEVEL)).toBe(64);
    for (let level = 1; level <= MAX_LEVEL; level++) expect(chunkSamples(level)).toBe(chunkTiles(level));
  });

  it('picks the nearest cached level for a zoom, held to the range there is', () => {
    expect(levelFor(1)).toBe(0);
    expect(levelFor(0.5)).toBe(-1);
    expect(levelFor(24)).toBe(5);
    expect(levelFor(1e-4)).toBe(MIN_LEVEL);
    expect(levelFor(1e4)).toBe(MAX_LEVEL);
    expect(clampScale(1e9)).toBe(MAX_SCALE);
    expect(clampScale(0)).toBe(MIN_SCALE);
    expect(MAX_SCALE).toBeGreaterThanOrEqual(64); // close enough to see each tile's tree, ore and floor
  });

  it('zooms about the cursor: the world point under it stays put', () => {
    const view = { cx: 120, cz: -340, scale: 0.5, width: 1280, height: 720 };
    const sx = 900, sy = 150;
    const before = [view.cx + (sx - 640) / view.scale, view.cz + (sy - 360) / view.scale];
    for (const scale of [0.125, 3, 64]) {
      const { cx, cz } = zoomAbout(view, scale, sx, sy);
      expect(cx + (sx - 640) / scale).toBeCloseTo(before[0], 9);
      expect(cz + (sy - 360) / scale).toBeCloseTo(before[1], 9);
    }
    // about the middle of the screen the centre does not move at all
    expect(zoomAbout(view, 8, 640, 360)).toEqual({ cx: 120, cz: -340 });
  });

  it('lists every chunk on screen, nearest the middle first', () => {
    const view = { cx: 1000, cz: 1000, scale: 4, width: 1024, height: 768 };
    const level = levelFor(view.scale), span = chunkTiles(level);
    const list = visibleChunks(view, level);
    const keys = new Set(list.map((c) => c.cx + ',' + c.cz));
    // each corner of the screen and its middle fall in a listed chunk
    for (const [x, z] of [[872, 904], [1127, 904], [872, 1095], [1127, 1095], [1000, 1000]]) {
      expect(keys.has(Math.floor(x / span) + ',' + Math.floor(z / span))).toBe(true);
    }
    expect(list[0]).toMatchObject({ cx: Math.floor(1000 / span), cz: Math.floor(1000 / span) });
    for (let i = 1; i < list.length; i++) expect(list[i].d).toBeGreaterThanOrEqual(list[i - 1].d);
    expect(visibleChunks(view, level, 1).length).toBeGreaterThan(list.length);
  });
});

describe('world map terrain sampling', () => {
  it('draws an opaque square of samples and is the same for the same seed', () => {
    const a = sampleChunk(new Worldgen(7), -2, 0, 0);
    const b = sampleChunk(new Worldgen(7), -2, 0, 0);
    expect(a.n).toBe(chunkSamples(-2));
    expect(a.pixels.length).toBe(a.n * a.n * 4);
    expect(a.objs).toBeNull();
    for (let i = 3; i < a.pixels.length; i += 4) expect(a.pixels[i]).toBe(255);
    expect(Array.from(a.pixels)).toEqual(Array.from(b.pixels));
    // the map shows more than one kind of ground over a stretch this size
    const colours = new Set();
    for (let i = 0; i < a.pixels.length; i += 4) colours.add((a.pixels[i] << 16) | (a.pixels[i + 1] << 8) | a.pixels[i + 2]);
    expect(colours.size).toBeGreaterThan(4);
  });

  it('up close, records the natural object on every tile so the page can draw it', () => {
    const gen = new Worldgen(7), level = DETAIL_LEVEL + 2, cx = 3, cz = -2;
    const { n, objs, names } = sampleChunk(gen, level, cx, cz);
    expect(n).toBe(chunkTiles(level));
    const fresh = new Worldgen(7);
    let objects = 0;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const want = fresh.object(cx * n + i, cz * n + j)?.t ?? null, k = objs[j * n + i];
        expect(k ? names[k - 1] : null).toBe(want);
        if (want) objects++;
      }
    }
    expect(objects).toBeGreaterThan(0);
  });

  it('colours water, land and mountain ground the way the overview always has', () => {
    const gen = new Worldgen(7);
    let water = null, land = null;
    for (let x = -400; x < 400 && !(water && land); x += 3) {
      const t = gen.tile(x, 0);
      if (t.water && !t.salt && !water) water = t;
      if (!t.water && !t.shore && !t.slabs && t.biome !== 'mountain' && !t.path && !land) land = t;
    }
    if (water) expect(tileColour(water)).toBe(0x82cbec);
    expect(land).not.toBeNull();
    // the checker of two ground shades only shows up close
    expect(tileColour(land, 0, 0, false)).toBe(tileColour(land, 1, 0, false));
  });
});
