import { describe, expect, it } from 'vitest';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { WORLD_SEED } from '../../src/world/geography/worldtypes.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { CELL, GUILD_BOARD, settlementCovers } from '../../src/world/settlements/structures.js';
import { villagersOf } from '../../src/game/settlements/villagers.js';
import { soldierHealth, soldierHit } from '../../src/game/settlements/garrison.js';

describe('the lakeside village in Blossom Grove', () => {
  it('selects one site regardless of which village a map worker checks first', () => {
    const world = new Worldgen(WORLD_SEED);
    const villages = world.settlementsNear(0, 0, 6000).filter(st => st.kind === 'village' && st.biome === 'blossom');
    const lakeside = villages.filter(st => st.layout === 'blossom_lake');
    expect(lakeside).toHaveLength(1);

    const worker = new Worldgen(WORLD_SEED);
    const sites = villages.toReversed().map(st => worker.settlementFor(Math.floor(st.x / CELL), Math.floor(st.z / CELL)));
    expect(sites.filter(st => st.layout === 'blossom_lake').map(st => st.key)).toEqual([lakeside[0].key]);
  });

  it('gives the militia and civilians the levels of their home region', () => {
    const world = new Worldgen(WORLD_SEED);
    const st = world.settlementsNear(0, 0, 4000).find(site => site.layout === 'blossom_lake');
    const band = world.regionAt(st.x, st.z);
    const residents = villagersOf(st, WORLD_SEED, { x: 0, z: 0 }, band);
    const gate = residents.find(person => person.gate);
    expect(gate.maxHp).toBe(soldierHealth(gate.rank, gate.lv));
    expect(gate.hit).toBe(soldierHit(gate.rank, gate.lv));
    expect(residents.every(person => person.lv >= band.min && person.lv <= band.cap)).toBe(true);
    expect(villagersOf(st, WORLD_SEED, { x: st.x, z: st.z }, band).map(person => person.lv))
      .toEqual(residents.map(person => person.lv));
  });

  it('connects the south entrance, hilltop hall, guild and pier on foot', () => {
    const world = new Worldgen(WORLD_SEED);
    world.noRoads = true;
    const st = world.settlementsNear(0, 0, 4000).find(site => site.layout === 'blossom_lake');
    const tile = (x, z) => world.tile(st.x + x, st.z + z);
    expect(tile(38, 17)).toMatchObject({ water: true, salt: false });
    expect(tile(38, 17).h - tile(38, 17).bed).toBeGreaterThan(0.8);
    expect(tile(34, 6)).toMatchObject({ water: false, put: [[expect.any(Number), expect.any(Number), 'plank_block']] });
    expect(tile(0, -37).h - tile(0, 20).h).toBe(9);
    expect(tile(20, -35).put[0][0]).toBe(st.h);
    for (let x = -3; x <= 3; x++) {
      expect(st.cells.get(x + ',-25').obj).toMatchObject({ t: 'stone_steps_half', rotation: 3 });
    }
    expect(st.cells.get('38,9').obj).toMatchObject({ t: 'lantern', post: true, warm: true });
    expect(Object.values(st.cells.get('0,-42').up).some(layer => layer.roof?.startsWith('pagoda_'))).toBe(true);
    expect(st.cells.get(GUILD_BOARD.village.join(',')).obj.t).toBe('guild_board');

    const frontier = [[0, 42]];
    const reachable = new Set(['0,42']);
    for (const [x, z] of frontier) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz, key = nx + ',' + nz;
        if (reachable.has(key) || !settlementCovers(st, st.x + nx, st.z + nz)) continue;
        const obj = st.cells.get(key)?.obj?.t;
        if (OBJECTS[obj]?.block && obj !== 'door' && obj !== 'gate') continue;
        const next = tile(nx, nz);
        if (next.water || Math.abs(next.h - tile(x, z).h) > 0.55) continue;
        reachable.add(key);
        frontier.push([nx, nz]);
      }
    }
    for (const [x, z] of [[0, 32], [0, -40], [11, -5], [34, 6], ...st.spots]) {
      expect(reachable.has(x + ',' + z)).toBe(true);
    }
  });
});
