import { describe, it, expect } from 'vitest';
import { Worldgen, WORLD_HALF_X, WORLD_HALF_Z } from '../../src/world/generation/worldgen.js';

const SEEDS = [11, 202, 3003, 40404, 77];

describe('worldgen regions', () => {
  it('is finite and wide: deep sea past the rim, and 66 land regions', () => {
    for (const seed of SEEDS) {
      const g = new Worldgen(seed);
      for (const [x, z] of [[WORLD_HALF_X, 0], [0, -WORLD_HALF_Z], [-WORLD_HALF_X - 400, WORLD_HALF_Z + 400], [WORLD_HALF_X * 0.97, WORLD_HALF_Z * 0.97]]) {
        expect(g.natural(Math.round(x), Math.round(z)).salt, `${seed} ${x},${z}`).toBe(true);
      }
      expect(g.regionMap.regions.filter((r) => !r.sea).length).toBe(66);
    }
  }, 60000);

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

import { wildSpawnLevel } from '../../src/game/combat/fear.js';
import { Game, ENEMY_KINDS } from '../../src/game/simulation/game.js';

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

import { MYTHICS, TWELVE_ORDER } from '../../src/game/creatures/mythics.js';

describe('the start of a world', () => {
  const seeds = [11, 202, 3003, 40404, 77, 9, 1234, 555];

  it('spawns every mode inside the Lv 1–10 region', () => {
    for (const seed of seeds) {
      for (const mode of ['story', 'exploration', null]) {
        const g = new Game(null, { seed, mode, difficulty: 'standard' });
        const r = g.gen.regionAt(Math.floor(g.player.x), Math.floor(g.player.z));
        expect([seed, mode, r.tier, r.min, r.cap]).toEqual([seed, mode, 'meadow', 1, 10]);
      }
    }
  }, 300000);

  it("puts Hesper's camp in the start region and the City of Beginning in the 10–20 one", () => {
    for (const seed of seeds.slice(0, 4)) {
      const g = new Game(null, { seed, mode: 'story', difficulty: 'standard' });
      expect(g.gen.regionAt(g.gen.camp.x, g.gen.camp.z).rid).toBe(g.gen.regionMap.start);
      expect(g.gen.regionAt(g.gen.beginningCity.x, g.gen.beginningCity.z).rid).toBe(g.gen.regionMap.second);
    }
  }, 300000);

  it('seats each guardian of the Twelve in a region of its own tier', () => {
    const g = new Game(null, { seed: 202, mode: 'story', difficulty: 'standard' });
    let home = 0;
    for (const id of TWELVE_ORDER) {
      const s = g.gen.twelve.get(id), r = g.gen.regionAt(s.x, s.z);
      if (r.tier === MYTHICS[id].biome) home++;
    }
    expect(home).toBeGreaterThanOrEqual(10);
  }, 300000);
});

import { regionCells } from '../../src/world/geography/region-map.js';

describe('a gentle start', () => {
  it('keeps the two Lv 1–20 regions mostly open meadow, not mountains', () => {
    for (const seed of [5, 11, 202, 3003]) {
      const g = new Worldgen(seed), m = g.regionMap;
      for (const rid of [m.start, m.second]) {
        let land = 0, meadow = 0;
        for (const [x, z] of regionCells(m, rid)) {
          const t = g.natural(x, z);
          if (t.salt) continue;
          land++;
          if (t.biome === 'meadow') meadow++;
        }
        expect(meadow / land, `${seed} ${m.regions[rid].name}`).toBeGreaterThan(0.75);
      }
    }
  }, 120000);
});

describe('the sea world', () => {
  it('starts on an island of its own, with the City of Beginning on it and Velaris in high country', () => {
    for (const seed of [11, 202]) {
      const g = new Game(null, { seed, mode: 'story', difficulty: 'standard' });
      const m = g.gen.regionMap, home = g.gen.lands.home;
      expect(g.gen.natural(home.x, home.z).salt).toBe(false);
      // the start, the 10–20 region, and the city all stand on the starter island: walk the land from home
      const onIsland = (x, z) => {
        const seen = new Set(), queue = [[Math.floor(home.x / 64), Math.floor(home.z / 64)]];
        const goal = `${Math.floor(x / 64)},${Math.floor(z / 64)}`;
        while (queue.length) {
          const [cx, cz] = queue.shift(), k = cx + ',' + cz;
          if (seen.has(k) || seen.size > 4000) continue;
          seen.add(k);
          if (k === goal) return true;
          if (g.gen.continent(cx * 64 + 32, cz * 64 + 32) <= g.gen.type.sea) continue;
          queue.push([cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]);
        }
        return false;
      };
      const s = m.regions[m.start], b = m.regions[m.second], city = g.gen.beginningCity;
      expect(onIsland(Math.floor(g.player.x), Math.floor(g.player.z))).toBe(true);
      expect(onIsland(city.x, city.z)).toBe(true);
      expect([s.min, b.min]).toEqual([1, 10]);
      const v = g.gen.exileCity, vr = g.gen.regionAt(v.x, v.z);
      expect(vr.min).toBeGreaterThanOrEqual(231);
    }
  }, 300000);
});

describe('the edge of the world', () => {
  it('stops the player short of the edge and says so', () => {
    const g = new Game(null, { seed: 11, mode: 'story', difficulty: 'standard' });
    const said = [];
    g.on((type, e) => { if (type === 'toast') said.push(e.text); });
    g.player.x = WORLD_HALF_X + 50;
    g.player.z = -WORLD_HALF_Z - 50;
    g.keepInWorld(0.1);
    expect(g.player.x).toBe(WORLD_HALF_X - 96);
    expect(g.player.z).toBe(-(WORLD_HALF_Z - 96));
    expect(said).toContain('The sea grows too wild to go on.');
  });
});

import { WORLD_SEED } from '../../src/world/geography/worldtypes.js';

describe('the one world', () => {
  it('makes every new game on the same map', () => {
    const a = new Game(null, { mode: 'story', difficulty: 'standard' });
    expect(a.seed).toBe(WORLD_SEED);
    const b = new Worldgen(WORLD_SEED);
    expect(a.gen.regionMap.regions.map((r) => r.name)).toEqual(b.regionMap.regions.map((r) => r.name));
  }, 120000);
});

describe('the landforms a world lists', () => {
  it('are only those that stand on the ground: none planned where the region forbids them', () => {
    for (const seed of [1, 6]) {
      const g = new Worldgen(seed);
      const home = g.startRegion, listed = [...g.landformsNear(0, 0, 2500), ...g.landformsNear(home.x, home.z, 2500)];
      expect(listed.length).toBeGreaterThan(0);
      for (const f of listed) expect(g.natural(f.x, f.z).land, `${seed} ${f.layer.id} at ${f.x},${f.z}`).toBe(f.layer.land);
    }
  }, 120000);
});
