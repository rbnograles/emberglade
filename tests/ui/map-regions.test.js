import { describe, it, expect } from 'vitest';
import { buildRegionMap, RCELL, regionCells } from '../../src/world/geography/region-map.js';
import { regionGeometry } from '../../src/ui/maps/map-regions.js';

describe('the regions as the world map draws them', () => {
  const map = buildRegionMap(7, (x, z) => Math.hypot(x / 2, z) < 3600);
  const geo = regionGeometry(map);
  const cells = (rid) => regionCells(map, rid);
  const landCellsOf = (rid) => {
    const all = cells(rid), out = [];
    let k = 0;
    for (let i = 0; i < map.grid.length; i++) {
      if (map.grid[i] !== rid) continue;
      if (map.land[i]) out.push(all[k]);
      k++;
    }
    return out;
  };

  it('boxes every land region round its own land, and no sea region', () => {
    for (const r of map.regions) {
      const b = geo.box[r.rid];
      if (r.sea) { expect(b).toBeNull(); continue; }
      expect(b).not.toBeNull();
      // the middle of every land cell of the region lies inside its box (its coastal sea may not)
      for (const [x, z] of landCellsOf(r.rid)) {
        expect(x).toBeGreaterThan(b.x0);
        expect(x).toBeLessThan(b.x1);
        expect(z).toBeGreaterThan(b.z0);
        expect(z).toBeLessThan(b.z1);
      }
      expect(b.x1 - b.x0).toBeGreaterThanOrEqual(RCELL);
      expect(b.z1 - b.z0).toBeGreaterThanOrEqual(RCELL);
    }
  });

  it('fills each land region with runs that add up to its land cells', () => {
    const landCells = new Map();
    for (let i = 0; i < map.grid.length; i++) if (map.land[i]) landCells.set(map.grid[i], (landCells.get(map.grid[i]) ?? 0) + 1);
    for (const [rid, count] of landCells) {
      const width = geo.runs[rid].reduce((s, [, , w]) => s + w, 0);
      expect(width / RCELL).toBe(count);
    }
  });

  it('outlines every land region, and draws a border only where two regions meet on land', () => {
    for (const r of map.regions) if (!r.sea) expect(geo.outline[r.rid].length).toBeGreaterThan(3);
    expect(geo.inner.length).toBeGreaterThan(50);
    for (const [x1, z1, x2, z2] of geo.inner) expect(Math.abs(x2 - x1) + Math.abs(z2 - z1)).toBe(RCELL);
  });
});
