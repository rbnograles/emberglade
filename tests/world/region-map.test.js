import { describe, it, expect } from 'vitest';
import { REGIONS, REGION_ORDER, SUB_BANDS, subBand, regionOf, clampLevelToRegion } from '../../src/world/geography/regions.js';

describe('region sub-bands', () => {
  it('splits meadow into 1–10, 10–20, 20–35', () => {
    expect(SUB_BANDS.meadow).toEqual([[1, 10], [10, 20], [20, 35]]);
  });

  it('splits every tier into three touching bands that cover its whole range', () => {
    for (const tier of REGION_ORDER) {
      const [a, b, c] = SUB_BANDS[tier];
      expect(a[0]).toBe(REGIONS[tier].min);
      expect(c[1]).toBe(REGIONS[tier].cap);
      expect(a[1]).toBe(b[0]);
      expect(b[1]).toBe(c[0]);
      for (const [lo, hi] of [a, b, c]) expect(lo).toBeLessThan(hi);
    }
    expect(subBand('volcano', 2)[1]).toBe(940);
  });

  it('lets a region object stand in for a biome id', () => {
    const r = { ...REGIONS.meadow, min: 10, cap: 20 };
    expect(regionOf(r)).toBe(r);
    expect(clampLevelToRegion(r, 3)).toBe(10);
    expect(clampLevelToRegion(r, 99)).toBe(20);
    expect(regionOf('sand').min).toBe(231);
    expect(regionOf('nope')).toBe(REGIONS.meadow);
  });
});

import { REGION_NAMES, pickRegionNames } from '../../src/world/geography/region-names.js';

describe('region names', () => {
  it('has at least three short names for every tier', () => {
    for (const tier of REGION_ORDER) {
      expect(REGION_NAMES[tier].length).toBeGreaterThanOrEqual(3);
      for (const n of REGION_NAMES[tier]) expect(n.split(' ').length).toBeLessThanOrEqual(3);
    }
  });

  it('names every region, never twice in a world, the same for the same seed', () => {
    const make = () => REGION_ORDER.flatMap((tier) => [0, 1, 2].map((sub) => ({ tier, sub })));
    const a = make(), b = make(), c = make();
    pickRegionNames(1234, a); pickRegionNames(1234, b); pickRegionNames(99, c);
    expect(new Set(a.map((r) => r.name)).size).toBe(36);
    expect(a.map((r) => r.name)).toEqual(b.map((r) => r.name));
    expect(a.map((r) => r.name)).not.toEqual(c.map((r) => r.name));
    for (const r of a) expect(REGION_NAMES[r.tier]).toContain(r.name);
  });
});

import { buildRegionMap, regionCells, WORLD_HALF_X, WORLD_HALF_Z, RCELL, RGRID_X, RGRID_Z, LAND_REGIONS, SEA_REGIONS, cellX, cellZ, cellCentreX, cellCentreZ } from '../../src/world/geography/region-map.js';

const disk = (x, z) => Math.hypot(x, z) < 3600;
const blob = (seed) => (x, z) => Math.hypot(x * 1.2, z) < 3000 + 600 * Math.sin(Math.atan2(z, x) * 3 + seed);

describe('buildRegionMap', () => {
  const map = buildRegionMap(7, disk);

  it('makes exactly 66 land and 6 sea regions on a wide grid', () => {
    expect([RGRID_X, RGRID_Z]).toEqual([468, 220]);
    expect(map.regions.length).toBe(LAND_REGIONS + SEA_REGIONS);
    expect(map.regions.filter((r) => !r.sea).length).toBe(66);
    expect(map.regions.filter((r) => r.sea).length).toBe(6);
    expect(map.regions.filter((r) => r.sea).every((r) => r.tier === 'ocean')).toBe(true);
  });

  it('gives every cell a region and every region cells', () => {
    let bad = 0;
    for (let i = 0; i < map.grid.length; i++) if (map.grid[i] >= 72 || (map.land[i] && map.regions[map.grid[i]].sea)) bad++;
    expect(bad).toBe(0);
    for (const r of map.regions) expect(r.cells).toBeGreaterThan(0);
  });

  it('gives each tier six regions, two to each sub-band', () => {
    for (const tier of REGION_ORDER) {
      const bands = map.regions.filter((r) => r.tier === tier).map((r) => `${r.sub}.${r.part}`).sort();
      expect(bands, tier).toEqual(['0.0', '0.1', '1.0', '1.1', '2.0', '2.1']);
    }
  });

  it('starts in meadow 1–10 with meadow 10–20 next door', () => {
    const a = map.regions[map.start], b = map.regions[map.second];
    expect([a.tier, a.min, a.cap]).toEqual(['meadow', 1, 10]);
    expect([b.tier, b.min, b.cap]).toEqual(['meadow', 10, 20]);
    expect(a.neighbours).toContain(b.rid);
  });

  it('keeps the two starting regions within two tiers of every neighbour', () => {
    const ti = (r) => REGION_ORDER.indexOf(r.tier);
    for (const rid of [map.start, map.second]) {
      for (const n of map.regions[rid].neighbours) expect(ti(map.regions[n])).toBeLessThanOrEqual(2);
    }
  });

  it('climbs in level with distance from the start', () => {
    const land = map.regions.filter((r) => !r.sea && !['snow', 'winter', 'ash', 'volcano'].includes(r.tier));
    const byDist = [...land].sort((p, q) => p.dist - q.dist);
    const half = Math.floor(byDist.length / 2);
    const avg = (rs) => rs.reduce((s, r) => s + r.min, 0) / rs.length;
    expect(avg(byDist.slice(0, half))).toBeLessThan(avg(byDist.slice(half)));
  });

  it('puts the frozen north above the burning south', () => {
    const z = (tier) => { const rs = map.regions.filter((r) => r.tier === tier); return rs.reduce((s, r) => s + r.z, 0) / rs.length; };
    expect(z('winter')).toBeLessThan(z('volcano'));
  });

  it('names every region uniquely', () => {
    expect(new Set(map.regions.map((r) => r.name)).size).toBe(72);
  });

  it('is deterministic and differs by seed', () => {
    const again = buildRegionMap(7, disk);
    expect(Array.from(again.grid)).toEqual(Array.from(map.grid));
    const other = buildRegionMap(8, disk);
    expect(Array.from(other.grid)).not.toEqual(Array.from(map.grid));
  });

  it('still makes 66 land regions on small or odd land', () => {
    for (const s of [1, 2, 3]) {
      const m = buildRegionMap(s, blob(s));
      expect(m.regions.filter((r) => !r.sea).length).toBe(66);
    }
    const tiny = buildRegionMap(5, (x, z) => Math.hypot(x, z) < 900);
    expect(tiny.regions.filter((r) => !r.sea).length).toBe(66);
  });

  it('measures distance to the nearest border', () => {
    let zero = 0, deep = 0;
    for (const d of map.border) { if (d === 0) zero++; if (d > 3) deep++; }
    expect(zero).toBeGreaterThan(0);
    expect(deep).toBeGreaterThan(0);
  });

  it("lists a region's cells as tile centres inside the world", () => {
    const cells = regionCells(map, map.start);
    expect(cells.length).toBe(map.regions[map.start].cells);
    for (const [x, z] of cells.slice(0, 20)) {
      expect(Math.abs(x)).toBeLessThan(WORLD_HALF_X);
      expect(Math.abs(z)).toBeLessThan(WORLD_HALF_Z);
      expect(map.grid[cellZ(z) * RGRID_X + cellX(x)]).toBe(map.start);
    }
    expect(cellCentreX(0)).toBe(-WORLD_HALF_X + RCELL / 2);
    expect(cellCentreZ(0)).toBe(-WORLD_HALF_Z + RCELL / 2);
  });
});

describe('cellX and cellZ', () => {
  it('never give a cell outside the grid, even for a coordinate that is not a number', () => {
    expect([cellX(NaN), cellZ(NaN)]).toEqual([0, 0]);
    expect([cellX(-Infinity), cellZ(-Infinity)]).toEqual([0, 0]);
    expect([cellX(Infinity), cellZ(Infinity)]).toEqual([RGRID_X - 1, RGRID_Z - 1]);
    expect([cellX(-WORLD_HALF_X), cellZ(-WORLD_HALF_Z)]).toEqual([0, 0]);
    expect([cellX(WORLD_HALF_X - 1), cellZ(WORLD_HALF_Z - 1)]).toEqual([RGRID_X - 1, RGRID_Z - 1]);
  });
});
