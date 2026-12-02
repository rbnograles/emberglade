import { describe, it, expect } from 'vitest';
import { Worldgen, WORLD_HALF } from '../src/world/worldgen.js';

const SEEDS = [11, 202, 3003, 40404, 77];

describe('worldgen regions', () => {
  it('is finite: deep sea past the edge, and 33 land regions', () => {
    for (const seed of SEEDS) {
      const g = new Worldgen(seed);
      for (const [x, z] of [[WORLD_HALF, 0], [0, -WORLD_HALF], [-WORLD_HALF - 400, WORLD_HALF + 400], [WORLD_HALF * 0.97, WORLD_HALF * 0.97]]) {
        expect(g.natural(Math.round(x), Math.round(z)).salt, `${seed} ${x},${z}`).toBe(true);
      }
      expect(g.regionMap.regions.filter((r) => !r.sea).length).toBe(33);
    }
  });

  it('builds the region map once per seed', () => {
    expect(new Worldgen(11).regionMap).toBe(new Worldgen(11).regionMap);
  });

  it('grows meadow across the start region', () => {
    const g = new Worldgen(202), start = g.startRegion;
    let n = 0;
    for (let dz = -200; dz <= 200; dz += 40) for (let dx = -200; dx <= 200; dx += 40) {
      const x = start.x + dx, z = start.z + dz, t = g.natural(x, z);
      if (t.water || t.biome === 'mountain' || t.biome === 'snow' || t.land) continue;
      if (g.regionAt(x, z).rid !== start.rid) continue;
      expect(t.biome).toBe('meadow');
      n++;
    }
    expect(n).toBeGreaterThan(5);
  });

  it('freezes the winter regions and burns the volcanic ones', () => {
    const g = new Worldgen(3003);
    const w = g.regionMap.regions.find((r) => r.tier === 'winter' && r.sub === 2);
    const v = g.regionMap.regions.find((r) => r.tier === 'volcano' && r.sub === 2);
    expect(g.climate(w.x, w.z).frost).toBeGreaterThan(0);
    expect(g.climate(v.x, v.z).heat).toBeGreaterThanOrEqual(0.5);
    expect(g.climate(g.startRegion.x, g.startRegion.z)).toEqual({ frost: 0, heat: 0 });
    expect(g.frostCentre).toEqual({ x: w.x, z: w.z });
    expect(g.heatCentre).toEqual({ x: v.x, z: v.z });
  });

  it('answers regionAt for any point, in or out of the world', () => {
    const g = new Worldgen(40404);
    expect(g.regionAt(0, 0).rid).toBeGreaterThanOrEqual(0);
    expect(g.regionAt(99999, -99999).sea).toBe(true);
  });
});

import { wildSpawnLevel } from '../src/game/fear.js';
import { Game, ENEMY_KINDS } from '../src/game/game.js';

describe('creature levels by region', () => {
  it('keeps a start-region creature inside 1–10 whatever the player level', () => {
    const g = new Worldgen(11), r = g.startRegion;
    expect(ENEMY_KINDS.gloomling).toBeTruthy();
    for (const pl of [1, 5, 60, 400]) {
      for (let i = 0; i < 20; i++) {
        const lv = wildSpawnLevel(g.regionAt(r.x, r.z), 'gloomling', pl);
        expect(lv).toBeGreaterThanOrEqual(1);
        expect(lv).toBeLessThanOrEqual(10);
      }
    }
  });

  it("keeps a far region's creatures inside its own sub-band", () => {
    const g = new Worldgen(11), r = g.regionMap.regions.find((q) => q.tier === 'pine' && q.sub === 1);
    for (let i = 0; i < 20; i++) {
      const lv = wildSpawnLevel(r, 'brute', 1);
      expect(lv).toBeGreaterThanOrEqual(r.min);
      expect(lv).toBeLessThanOrEqual(r.cap);
    }
  });
});
