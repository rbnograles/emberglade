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
