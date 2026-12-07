import { describe, it, expect } from 'vitest';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import {
  CHUNK_PX, MIN_LEVEL, MAX_LEVEL, MIN_SCALE, MAX_SCALE, DETAIL_LEVEL,
  chunkTiles, chunkSamples, levelFor, clampScale, zoomAbout, visibleChunks, sampleChunk, tileColour, fitScale, glide,
} from '../../src/ui/maps/map-tiles.js';
import {
  TIER_BORDER_ALPHA, TIER_FILL_ALPHA, TIER_PALETTE,
  buildRegionHighlightPixels, regionLoreOf, regionPlaceName, tierHexColor, tierLegendEntries, tileRegionId, tileRegionIndex,
} from '../../src/ui/maps/map-tiers.js';
import { REGION_ORDER } from '../../src/world/geography/regions.js';
import { BIOMES } from '../../src/world/terrain/biomes.js';
import { EXPLORE_CELL, Game } from '../../src/game/simulation/game.js';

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

  it('below a pixel a tile, plans no landmark squares: a landmark there would be a speck', () => {
    // planning a landmark square walks it for a beach, and a coarse chunk spans thousands of them
    const far = new Worldgen(7);
    sampleChunk(far, -2, 0, 0);
    expect(far.landmarks.size).toBe(0);
    // from a pixel a tile up, landmarks (a pier's deck over the water, a tower's level ground) are drawn
    const near = new Worldgen(7);
    sampleChunk(near, 0, 0, 0);
    expect(near.landmarks.size).toBeGreaterThan(0);
  });

  it('sees the same land from far out as up close, but for landmarks, and keeps none of it', () => {
    const gen = new Worldgen(7), ref = new Worldgen(7);
    let compared = 0;
    for (let x = -300; x < 300; x += 7) {
      for (let z = -300; z < 300; z += 11) {
        const seen = gen.overview(x, z);
        if (ref.landmarkAt(x, z)) continue;
        expect(seen, `${x},${z}`).toEqual(ref.tile(x, z));
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(1000);
    expect(gen.cache.size).toBe(0);
    expect(gen.landmarks.size).toBe(0);
    // a tile already worked out in full is used as it is
    const t = gen.tile(5, 5);
    expect(gen.overview(5, 5)).toBe(t);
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

describe('world map place names', () => {
  // landmarks on screen, by key, from a box of tiles
  const keys = (list) => list.map((lm) => lm.key).sort();

  it('names every landmark in a box of tiles when given the time', () => {
    const gen = new Worldgen(7), ref = new Worldgen(7);
    const box = [-700, -400, 900, 500];
    const got = gen.landmarksIn(...box);
    const want = ref.landmarksNear(100, 50, 1200).filter((lm) => lm.x >= box[0] && lm.x <= box[2] && lm.z >= box[1] && lm.z <= box[3]);
    expect(want.length).toBeGreaterThan(2);
    expect(keys(got)).toEqual(keys(want));
    expect(got.more).toBeFalsy();
  });

  it('out of time, plans one more square, nearest the middle, and says there are more', () => {
    const gen = new Worldgen(7), box = [-700, -400, 900, 500];
    const first = gen.landmarksIn(...box, 0);
    expect(first.more).toBe(true);
    expect(gen.landmarks.size).toBe(1);
    // the square planned is the one the middle of the box lies in
    const [key] = gen.landmarks.keys();
    const planned = gen.landmarkFor(...key.split(',').map(Number));
    expect(key).toBe([Math.floor(100 / 96), Math.floor(50 / 96)].join(','));
    expect(planned === null || keys(first).includes(planned.key)).toBe(true);
    // asked again and again, it gets through them all, and then has no more
    let list = first, calls = 1;
    while (list.more && calls < 1000) {
      list = gen.landmarksIn(...box, 0);
      calls++;
    }
    expect(list.more).toBeFalsy();
    expect(keys(list)).toEqual(keys(new Worldgen(7).landmarksIn(...box)));
  });

  it('has none to name in a world saved before landmarks', () => {
    const gen = new Worldgen(7);
    gen.noLandmarks = true;
    const list = gen.landmarksIn(-700, -400, 900, 500, 0);
    expect(list).toEqual([]);
    expect(list.more).toBeFalsy();
  });
});

describe('world map glide to a place', () => {
  it('frames a place with a second point still on screen, between the closest and farthest it goes', () => {
    // 300 tiles east and 200 south of the place, on a 1280 × 720 map: the height is what limits it
    expect(fitScale(300, 200, 1280, 720, 0.5, 4)).toBeCloseTo((360 - 56) / 200, 9);
    expect(fitScale(-300, -200, 1280, 720, 0.5, 4)).toBeCloseTo((360 - 56) / 200, 9);
    expect(fitScale(0, 0, 1280, 720, 0.5, 4)).toBe(4); // right there: as close as it goes
    expect(fitScale(5000, 0, 1280, 720, 0.5, 4)).toBe(0.5); // too far to keep in sight
  });

  it('eases from one view to the other, the scale changing evenly in steps of zoom', () => {
    const from = { cx: 10, cz: -20, scale: 0.5 }, to = { cx: 310, cz: 180, scale: 2 };
    expect(glide(from, to, 0)).toEqual(from);
    expect(glide(from, to, 1)).toEqual(to);
    const mid = glide(from, to, 0.5);
    expect(mid.cx).toBeCloseTo(160, 9);
    expect(mid.cz).toBeCloseTo(80, 9);
    expect(mid.scale).toBeCloseTo(1, 9); // halfway between ×0.5 and ×2 in zoom steps
    // slow at either end, and never back on itself
    expect(glide(from, to, 0.1).cx - from.cx).toBeLessThan((to.cx - from.cx) * 0.1);
    let last = -Infinity;
    for (let k = 0; k <= 1; k += 0.05) {
      const v = glide(from, to, k);
      expect(v.cx).toBeGreaterThanOrEqual(last);
      last = v.cx;
    }
  });
});

describe('world map level-tier overlay', () => {
  it('maps every progression region to a distinct palette color and legend entry', () => {
    const entries = tierLegendEntries();
    expect(entries.length).toBe(REGION_ORDER.length);
    const colors = new Set();
    for (let i = 0; i < REGION_ORDER.length; i++) {
      const id = REGION_ORDER[i];
      expect(TIER_PALETTE[id]).toBeDefined();
      expect(entries[i].id).toBe(id);
      expect(entries[i].color).toBe(tierHexColor(id));
      expect(entries[i].band).toMatch(/^Lv \d+–\d+$/);
      colors.add(entries[i].color);
    }
    expect(colors.size).toBe(REGION_ORDER.length);
  });

  it('classifies saltwater sea tiles as ocean and freshwater/land tiles by their biome', () => {
    expect(tileRegionId({ biome: 'meadow', water: true, salt: true })).toBe('ocean');
    expect(tileRegionId({ biome: 'pine', water: true, salt: false })).toBe('pine');
    expect(tileRegionId({ biome: 'volcano', water: false, salt: false })).toBe('volcano');
    expect(tileRegionId({ biome: 'unknown_biome' })).toBe('meadow');
    expect(tileRegionIndex({ biome: 'meadow' })).toBe(0);
    expect(tileRegionIndex({ biome: 'volcano' })).toBe(REGION_ORDER.length - 1);
  });

  it('samples tier overlay pixels with translucent interiors and high-contrast dividing borders', () => {
    const a = sampleChunk(new Worldgen(7), -3, 0, 0);
    const b = sampleChunk(new Worldgen(7), -3, 0, 0);
    expect(a.tierPixels).toBeInstanceOf(Uint8ClampedArray);
    expect(a.tierPixels.length).toBe(a.n * a.n * 4);
    expect(Array.from(a.tierPixels)).toEqual(Array.from(b.tierPixels));

    let fills = 0;
    let borders = 0;
    for (let i = 3; i < a.tierPixels.length; i += 4) {
      const alpha = a.tierPixels[i];
      if (alpha === TIER_FILL_ALPHA) fills++;
      else if (alpha === TIER_BORDER_ALPHA) borders++;
    }
    expect(fills).toBeGreaterThan(0);
    expect(borders).toBeGreaterThan(0);
    expect(fills + borders).toBe(a.n * a.n);
    expect(a.regGrid).toBeInstanceOf(Uint8Array);
    expect(a.regGrid.length).toBe(a.n * a.n);
  });

  it('builds per-country border highlights and optional dimming for unselected regions', () => {
    const regGrid = new Uint8Array([
      0, 0, 0, 1,
      0, 0, 0, 1,
      0, 0, 0, 1,
      1, 1, 1, 1,
    ]);
    const hl = buildRegionHighlightPixels(regGrid, 4, 0, true);
    expect(hl.length).toBe(4 * 4 * 4);
    // (0, 0) is deep interior to region 0 -> fill alpha 76
    expect(hl[3]).toBe(76);
    // (1, 0) is 2 steps from region 1 at (3, 0) -> thick border alpha 200
    expect(hl[(0 * 4 + 1) * 4 + 3]).toBe(200);
    // (2, 0) borders region 1 at (3, 0) -> glowing gold border alpha 250
    const edgeP = (0 * 4 + 2) * 4;
    expect(hl[edgeP]).toBe(255);
    expect(hl[edgeP + 1]).toBe(224);
    expect(hl[edgeP + 3]).toBe(250);
    // (3, 3) belongs to region 1 -> dimmed with alpha 85 when dimOthers is true
    const dimP = (3 * 4 + 3) * 4;
    expect(hl[dimP + 3]).toBe(85);
  });

  it('tracks explored fog-of-war cells around spawn, reveals on travel, and persists in saves', () => {
    const g = new Game(null, { seed: 9, mode: 'story' });
    expect(g.isExploredAt(g.player.x, g.player.z)).toBe(true);
    const farX = g.player.x + EXPLORE_CELL * 12;
    const farZ = g.player.z + EXPLORE_CELL * 12;
    expect(g.isExploredAt(farX, farZ)).toBe(false);
    expect(g.revealAround(farX, farZ, 1)).toBeGreaterThan(0);
    expect(g.isExploredAt(farX, farZ)).toBe(true);

    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(Array.isArray(saved.explored)).toBe(true);
    const loaded = new Game(saved);
    expect(loaded.isExploredAt(farX, farZ)).toBe(true);
  });

  it('reveals fog immediately during vehicle and aircraft travel without waiting for journal scan', () => {
    const g = new Game(null, { seed: 11, mode: 'story' });
    const startX = g.player.x, startZ = g.player.z;
    const v = { id: 99, kind: 'plane', x: startX, z: startZ, y: 20, dir: 0, hp: 100, fuel: 100 };
    g.vehicles.push(v);
    g.player.riding = v.id;
    // Fly across several EXPLORE_CELL sectors using move() directly
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      g.move(EXPLORE_CELL, 0);
    }
    // Both intermediate and destination sectors along the flight path should be revealed immediately
    expect(g.isExploredAt(startX + EXPLORE_CELL * 4, startZ)).toBe(true);
    expect(g.isExploredAt(v.x, v.z)).toBe(true);
    // Flying sight radius (4 cells) should reveal wider than on-foot radius (2 cells)
    expect(g.isExploredAt(v.x, v.z + EXPLORE_CELL * 3)).toBe(true);
  });

  it('assigns lore-tied province names and main-quest ties to all 12 progression regions', () => {
    for (const id of REGION_ORDER) {
      const lore = regionLoreOf(id);
      // one name per country (docs/world-lore.md Q8): no map title of its own, the biome name instead
      expect(lore.title).toBeUndefined();
      expect(lore.questTie).toContain('Seal');
      expect(regionPlaceName(id, 7, 0, 0)).toBe(BIOMES[id].name);
      const outer = regionPlaceName(id, 7, 3, -2);
      expect(outer.length).toBeGreaterThan(4);
      expect(outer).toBe(regionPlaceName(id, 7, 3, -2));
    }
  });
});
