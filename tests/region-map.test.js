import { describe, it, expect } from 'vitest';
import { REGIONS, REGION_ORDER, SUB_BANDS, subBand, regionOf, clampLevelToRegion } from '../src/world/regions.js';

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

import { REGION_NAMES, pickRegionNames } from '../src/world/region-names.js';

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
