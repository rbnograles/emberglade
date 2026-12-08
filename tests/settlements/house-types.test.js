import { describe, it, expect } from 'vitest';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { Plan } from '../../src/world/settlements/structures.js';
import { buildHouse, HOUSE_TYPES } from '../../src/world/settlements/houses.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES, layout, matchRecipe } from '../../src/game/equipment/crafting.js';
import { SETTLEMENT_FITTINGS } from '../../src/world/settlements/house-pieces.js';
import { SPIRES, roofItem } from '../../src/world/settlements/castle-roofs.js';

const STYLE = { base: 'stone_wall', upper: 'timber_wall', roof: 'clay', floor: 'wood_floor', spire: '' };
const levels = (c) => [[0, c], ...Object.entries(c.up ?? {}).map(([l, u]) => [Number(l), u])];
const built = (type, front = 's') => {
  const plan = new Plan();
  buildHouse(plan, type, 0, 0, front, STYLE);
  return plan;
};
const BLOCKS = (o) => o && o.t !== 'door' && o.t !== 'gate' && (OBJECTS[o.t]?.block || OBJECTS[o.t]?.solid > 0.3 || o.t === 'fence');

describe('house types', () => {
  const types = HOUSE_TYPES.filter((t) => t !== 'plain');

  it('builds every type alone, from real pieces only', () => {
    for (const type of types) for (const front of ['n', 's', 'e', 'w']) {
      const plan = built(type, front);
      expect(plan.cells.size, type).toBeGreaterThan(30);
      for (const c of plan.cells.values()) for (const [, s] of levels(c)) {
        if (s.obj) expect(OBJECTS[s.obj.t], `${type} ${s.obj.t}`).toBeTruthy();
        if (s.floor) expect(ITEMS[s.floor]?.floor, `${type} ${s.floor}`).toBeTruthy();
        if (s.roof) expect(ITEMS[roofItem(s.roof)]?.roof, `${type} ${s.roof}`).toBeTruthy();
      }
    }
  });

  it('lets a builder craft the fittings and spires used in settlements', () => {
    const workbench = new Set(['workbench']);
    for (const id of [...Object.keys(SETTLEMENT_FITTINGS), ...SPIRES.map(spire => spire.id)]) {
      const recipe = RECIPES.find(r => r.out === id);
      expect(matchRecipe(layout(recipe), workbench)?.out, id).toBe(id);
      expect(ITEMS[id].place === id || ITEMS[id].roof, id).toBeTruthy();
    }
  });

  it('opens a door onto the street', () => {
    for (const type of types) for (const front of ['n', 's', 'e', 'w']) {
      const plan = built(type, front), at = (x, z) => plan.cells.get(x + ',' + z);
      const doors = [...plan.cells.entries()].filter(([, c]) => c.obj?.t === 'door' || c.obj?.t === 'gate').map(([k]) => k.split(',').map(Number));
      expect(doors.length, type).toBeGreaterThan(0);
      // walk out from any door over open ground until clear of the house
      const seen = new Set(), queue = doors.map(([x, z]) => [x, z]);
      let out = false;
      while (queue.length && !out) {
        const [x, z] = queue.shift(), k = x + ',' + z;
        if (seen.has(k)) continue;
        seen.add(k);
        if (Math.max(Math.abs(x), Math.abs(z)) > 8) out = true;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = at(x + dx, z + dz);
          if (!BLOCKS(n?.obj)) queue.push([x + dx, z + dz]);
        }
      }
      expect(out, `${type} ${front}`).toBe(true);
    }
  });

  it('has stairs up to every storey with a floor', () => {
    for (const type of types) {
      const plan = built(type), stairsOn = new Set(), floorsOn = new Set();
      for (const c of plan.cells.values()) for (const [l, s] of levels(c)) {
        if (OBJECTS[s.obj?.t]?.stairs) stairsOn.add(l);
        if (s.floor && l) floorsOn.add(l);
      }
      // a storey reached only from a tower's own stair counts, and a crowned top needs none of its own
      if (type === 'manor') continue;
      for (const l of floorsOn) if (l > 0) expect(stairsOn.has(l - 1), `${type} storey ${l}`).toBe(true);
    }
  });

  it('keeps the grain silo stairs and their arrivals clear in every orientation', () => {
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (const front of ['n', 's', 'e', 'w']) {
      const plan = built('towerHouse', front);
      for (const l of [0, 1, 2]) {
        const stairs = [...plan.cells.entries()].filter(([, c]) => levels(c).some(([n, s]) => n === l && OBJECTS[s.obj?.t]?.stairs));
        expect(stairs, front).toHaveLength(1);
        const [[key, cell]] = stairs;
        const [x, z] = key.split(',').map(Number);
        const [dx, dz] = dirs[levels(cell).find(([n]) => n === l)[1].obj.rotation];
        expect(cell.up?.[l + 1]?.floor, front).toBeFalsy();
        const landing = plan.cells.get(`${x + dx},${z + dz}`).up?.[l + 1];
        expect(landing?.floor, front).toBeTruthy();
        expect(landing?.obj, front).toBeFalsy();
      }
    }
  });

  it('never puts the same type side by side, and gives each village one manor', () => {
    const vs = [7, 8].flatMap((seed) => new Worldgen(seed).settlementsNear(0, 0, 3000).filter((s) => s.kind === 'village')).slice(0, 10);
    expect(vs.length).toBe(10);
    for (const v of vs) {
      const types = v.houseTypes;
      for (const [key, t] of types) {
        const [px, pz] = key.split(',').map(Number);
        expect(types.get((px + 14) + ',' + pz), key).not.toBe(t);
        expect(types.get(px + ',' + (pz + 14)), key).not.toBe(t);
      }
      if (types.size) expect([...types.values()].filter((t) => t === 'manor').length).toBe(1);
      expect([...types.values()].filter((t) => t === 'windmill').length).toBeLessThanOrEqual(1);
    }
  });

  it('dresses a village by its land', () => {
    const vs = [7, 8, 9, 11].flatMap((seed) => new Worldgen(seed).settlementsNear(0, 0, 4000).filter((s) => s.kind === 'village'));
    const wallsOf = (v) => {
      const n = {};
      for (const c of v.cells.values()) if (c.obj?.t?.endsWith('_wall')) n[c.obj.t] = (n[c.obj.t] ?? 0) + 1;
      return n;
    };
    const pine = vs.find((v) => v.biome === 'pine'), sand = vs.find((v) => v.biome === 'sand');
    expect(wallsOf(pine).log_wall).toBeGreaterThan(20);
    expect(wallsOf(sand).stucco_wall).toBeGreaterThan(20);
  });
});
