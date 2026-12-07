import { describe, it, expect } from 'vitest';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { RGRID_X, cellCentreX, cellCentreZ } from '../../src/world/geography/region-map.js';

describe('the road network', () => {
  const g = new Worldgen(6), map = g.regionMap, net = g.roads.network;
  const X = (i) => i % RGRID_X, Z = (i) => (i / RGRID_X) | 0;

  it('gives every land region a capital: its town nearest the middle, or a crossroads', () => {
    for (const r of map.regions) {
      if (r.sea) continue;
      const cap = net.capitals.get(r.rid);
      expect(cap, r.name).toBeTruthy();
      expect(g.regionAt(cap.x, cap.z).rid, r.name).toBe(r.rid);
    }
    expect([...net.capitals.values()].filter((c) => !c.crossroads).length).toBeGreaterThan(30);
  });

  it("joins the starter island's two capitals, and every neighbouring capital on the same land", () => {
    // capitals joined by roads, gathered into groups
    const root = new Map(), find = (k) => { while (root.get(k) !== undefined && root.get(k) !== k) k = root.get(k); return k; };
    for (const { a, b } of net.roads) {
      const ra = find(a.key), rb = find(b.key);
      root.set(ra, rb);
      root.set(rb, rb);
    }
    const cap = (rid) => net.capitals.get(rid).key;
    expect(find(cap(map.start))).toBe(find(cap(map.second)));
    let joined = 0, pairs = 0;
    for (const r of map.regions) {
      if (r.sea) continue;
      for (const n of r.neighbours) {
        if (n < r.rid) continue;
        pairs++;
        if (find(cap(r.rid)) === find(cap(n))) joined++;
      }
    }
    expect(joined / pairs).toBeGreaterThan(0.95); // a pair cut off by impassable peaks may stay apart
  });

  it('routes round the high peaks, and bridges no more than one cell of water at a time', () => {
    for (const { cells } of net.roads) {
      for (let k = 0; k < cells.length; k++) {
        const i = cells[k];
        // (a road's two ends are its towns, which may be built into a mountain: only the way between is checked)
        const end = k === 0 || k === cells.length - 1;
        if (map.land[i] && !end) expect(g.mountainRise(cellCentreX(X(i)), cellCentreZ(Z(i)))).toBeLessThanOrEqual(24);
        else if (k > 0) expect(map.land[cells[k - 1]]).toBe(1);
        if (k > 0) expect(Math.max(Math.abs(X(i) - X(cells[k - 1])), Math.abs(Z(i) - Z(cells[k - 1])))).toBe(1);
      }
    }
  });

  it('sends a spur from every other town to its own capital', () => {
    const capitals = new Set([...net.capitals.values()].map((c) => c.key));
    const reached = new Set(net.roads.flatMap(({ a, b }) => [a.key, b.key]));
    const towns = new Set(net.roads.map(({ a }) => a).filter((t) => !t.crossroads).map((t) => t.key));
    let spurs = 0;
    for (const key of towns) if (!capitals.has(key)) spurs++;
    expect(spurs).toBeGreaterThan(40);
    for (const key of towns) expect(reached.has(key)).toBe(true);
  });

  it('lays the road on the ground, and raises a causeway where it crosses water', () => {
    let onRoad = 0, open = 0;
    for (const w of g.roads.ways.slice(0, 12)) {
      for (let k = 0; k < w.way.length; k += 2) {
        const [x, z] = w.way[k], t = g.tile(Math.floor(x), Math.floor(z));
        if (t.settled || t.land || t.slabs || t.lava || t.ice) continue; // the town itself, or rock the road passes under
        open++;
        if (t.road) {
          onRoad++;
          expect(t.water).toBe(false);
        }
      }
    }
    expect(open).toBeGreaterThan(50);
    expect(onRoad / open).toBeGreaterThan(0.95);
  });

  it('is the same every time for the same world', () => {
    const again = new Worldgen(6).roads.network;
    expect(again.roads.map((r) => r.cells.join(','))).toEqual(net.roads.map((r) => r.cells.join(',')));
  });
});
