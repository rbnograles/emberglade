// Plans a seeded village with shops, homes, farms and a shaped curtain wall.
import { hash2 } from '../../core/noise.js';
import { buildHouse, pickHouseType, styleFor } from './houses.js';
import { spireId } from './castle-roofs.js';
import { StructureGenerator } from './structure-generator.js';
import { placed, field, well, roundTower, timberHouse, inn, chapel, barn, guildHall, shapedCurtain, marketSquare } from './building-kit.js';
import { insideShape, shapeBastions, shapeAxisRadius } from './settlement-shapes.js';

/** 3× expanded village outer radius (was 19 -> now 57, 115×115 footprint). */
export const VILLAGE_R = 57;
const VILLAGE_STYLES = [
  { base: 'stone_wall', upper: 'timber_wall', roof: 'shingle', floor: 'wood_floor', spire: '' },
  { base: 'stone_wall', upper: 'wood_wall', roof: 'castle', floor: 'wood_floor', spire: '' },
  { base: 'brick_wall', upper: 'timber_wall', roof: 'clay', floor: 'brick_floor', spire: '_red' },
];
const TREES = ['tree_oak', 'tree_pink', 'tree_yellow', 'tree_oak', 'tree_red'];


// Does a village's new house stand on this world tile? Only the plots rebuilt by house type count.
export function villageRebuiltAt(st, x, z) {
  if (st?.kind !== 'village') return false;
  const lx = x - st.x, lz = z - st.z;
  if (!st.remade.some(([x0, z0, x1, z1]) => lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1)) return false;
  const c = st.cells.get(lx + ',' + lz);
  return !!(c && (c.obj || c.floor || c.roof || c.up));
}

export class VillageGenerator extends StructureGenerator {
  static storeyHeight = 2;

  static layout(plan, rand, shapeSpec, biome = 'meadow') {
    const style = styleFor(biome, rand(), VILLAGE_STYLES);
    const R = VILLAGE_R;
    const wallR = R - 2;
    const nAxis = shapeAxisRadius(shapeSpec.shape, wallR, 0, -1, shapeSpec);
    const sAxis = shapeAxisRadius(shapeSpec.shape, wallR, 0, 1, shapeSpec);
    const wAxis = shapeAxisRadius(shapeSpec.shape, wallR, -1, 0, shapeSpec);
    const eAxis = shapeAxisRadius(shapeSpec.shape, wallR, 1, 0, shapeSpec);

    // Core square + 4 cardinal boulevards extending to the shaped town gates
    for (let z = -5; z <= 5; z++) for (let x = -5; x <= 5; x++) plan.floor(x, z, 'stone_floor');
    for (let i = -wAxis - 2; i <= eAxis + 2; i++) for (let j = -1; j <= 1; j++) plan.floor(i, j, 'stone_floor');
    for (let i = -nAxis - 2; i <= sAxis + 2; i++) for (let j = -1; j <= 1; j++) plan.floor(j, i, 'stone_floor');

    // Ring avenue around radius 25..27 connecting outer 3× town districts
    for (let dz = -28; dz <= 28; dz++) {
      for (let dx = -28; dx <= 28; dx++) {
        const d = Math.hypot(dx, dz);
        if (d >= 25.2 && d <= 27.6 && insideShape(shapeSpec.shape, dx, dz, wallR - 3, shapeSpec)) {
          plan.floor(dx, dz, 'stone_floor');
        }
      }
    }

    plan.obj(0, 0, placed('campfire'));
    for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) plan.obj(x, z, placed('lamp'));
    plan.obj(3, 1, placed('workbench'));
    well(plan, -3, -3, style.roof);
    for (const x of [-2, 2]) {
      plan.obj(x, 5, placed('table'));
      plan.roof(x, 5, style.roof + '_peak_0');
    }

    // Classic 4 inner quarters (keeps Guild Hall, Inn, Chapel, and core houses intact)
    const first = (rand() * 4) | 0, chapelQ = first, innQ = (first + 2) % 4;
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], q) => {
      const box = (u0, u1, v0, v1) => ({ x0: Math.min(sx * u0, sx * u1), x1: Math.max(sx * u0, sx * u1), z0: Math.min(sz * v0, sz * v1), z1: Math.max(sz * v0, sz * v1) });
      const wide = rand() < 0.5, long = rand() < 0.5;
      const home = (extra) => ({
        style: { ...style, upper: rand() < 0.3 ? 'wood_wall' : style.upper },
        storeys: rand() < 0.4 ? 3 : 2,
        gableFront: rand() < 0.5, chimney: rand() < 0.65, porch: rand() < 0.5, ...extra,
      });
      const jetty = (salt) => hash2(sx * 5 + salt, sz * 3 - q, 641 + shapeSpec.seed) < 0.6;
      if (q === 3) guildHall(plan, style);
      else timberHouse(plan, { ...box(7, wide ? 15 : 13, 3, 9), front: sz > 0 ? 'n' : 's', ...home(), jetty: jetty(1) });
      if (q === innQ) inn(plan, { ...box(3, 9, 11, 19), front: sx > 0 ? 'w' : 'e', style });
      else timberHouse(plan, { ...box(3, 9, 11, long ? 19 : 17), front: sx > 0 ? 'w' : 'e', ...home(), jetty: jetty(2) });
      for (let v = 6; v <= 9; v++) for (let u = 3; u <= 5; u++) {
        if (plan.at(sx * u, sz * v).obj) continue;
        const roll = hash2(sx * u, sz * v, 517);
        if (q === innQ) plan.obj(sx * u, sz * v, placed(u === 4 && v % 2 === 1 ? 'table' : u !== 4 && v % 2 === 1 ? 'chair' : 'planter'));
        else if (roll < 0.25) plan.obj(sx * u, sz * v, { t: TREES[(roll * 20) | 0] });
        else if (roll < 0.6) plan.obj(sx * u, sz * v, { t: 'bush' });
      }
      const what = q === chapelQ ? 'chapel' : ['tower', 'field', 'orchard', 'barn'][(rand() * 4) | 0];
      if (what === 'chapel') chapel(plan, { ...box(13, 19, 11, 19), front: sz > 0 ? 'n' : 's', style, sx, sz });
      else if (what === 'tower') {
        const x = sx * 15, z = sz * 15;
        roundTower(plan, x, z, 2, 7, { wall: style.base, spire: spireId(style.spire, 2), doors: [[x, z - sz * 2, 0]] });
      } else if (what === 'field') field(plan, sx * 15, sz * 14, rand, style.roof);
      else if (what === 'barn') barn(plan, { ...box(11, 19, 12, 18), front: sz > 0 ? 'n' : 's', style });
      else for (let v = 12; v <= 18; v += 3) for (let u = 12; u <= 18; u += 3) plan.obj(sx * u, sz * v, { t: rand() < 0.7 ? 'tree_oak' : 'tree_pink' });
    });

    // Outer 3× town plots across the shaped village perimeter (radius 28..50)
    const plotOpen = (px, pz) => Math.hypot(px, pz) >= 25 && Math.abs(px) >= 7 && Math.abs(pz) >= 7
      && [[px - 5, pz - 5], [px + 5, pz - 5], [px - 5, pz + 5], [px + 5, pz + 5]].every(([cx, cz]) => insideShape(shapeSpec.shape, cx, cz, wallR - 5, shapeSpec));
    // the headman's manor takes the house plot furthest up the north road
    let manor = null;
    for (let pz = -44; pz <= 44; pz += 14) for (let px = -44; px <= 44; px += 14) {
      if (!plotOpen(px, pz) || hash2(px + 3, pz - 5, 619 + shapeSpec.seed) < 0.52) continue;
      if (!manor || pz * 100 + Math.abs(px) < manor[1] * 100 + Math.abs(manor[0])) manor = [px, pz];
    }
    const types = new Map(), remade = [];
    let windmill = false;
    for (let pz = -44; pz <= 44; pz += 14) {
      for (let px = -44; px <= 44; px += 14) {
        if (!plotOpen(px, pz)) continue; // keep the inner quarters, ring road and boulevards clear, and inside the wall
        const roll = hash2(px + 3, pz - 5, 619 + shapeSpec.seed);
        const front = Math.abs(px) > Math.abs(pz) ? (px > 0 ? 'w' : 'e') : (pz > 0 ? 'n' : 's');
        if (roll < 0.22) {
          field(plan, px, pz, () => hash2(px, pz, 623), style.roof);
        } else if (roll < 0.34) {
          barn(plan, { x0: px - 4, x1: px + 4, z0: pz - 3, z1: pz + 3, front, style });
        } else if (roll < 0.44) {
          marketSquare(plan, px, pz, style);
        } else if (roll < 0.52) {
          for (let dz = -3; dz <= 3; dz += 3) for (let dx = -3; dx <= 3; dx += 3) {
            plan.obj(px + dx, pz + dz, { t: TREES[(hash2(px + dx, pz + dz, 629) * TREES.length) | 0] });
          }
        } else {
          // a house of its land's types, never the same type as the house beside it
          const type = manor?.[0] === px && manor?.[1] === pz ? 'manor'
            : pickHouseType(px, pz, biome, [types.get((px - 14) + ',' + pz), types.get(px + ',' + (pz - 14))], windmill);
          types.set(px + ',' + pz, type);
          windmill ||= type === 'windmill';
          if (type !== 'plain') {
            buildHouse(plan, type, px, pz, front, style);
            remade.push([px - 7, pz - 7, px + 7, pz + 7]);
          } else timberHouse(plan, {
            x0: px - 4, x1: px + 4, z0: pz - 3, z1: pz + 3, front,
            storeys: roll > 0.78 ? 3 : 2,
            style: { ...style, upper: roll > 0.65 ? 'wood_wall' : style.upper },
            gableFront: roll > 0.6,
            chimney: roll > 0.55,
            porch: roll > 0.7,
            jetty: hash2(px, pz, 643 + shapeSpec.seed) < 0.55,
          });
        }
        // Connect plot to street with cobbles & lantern
        for (let k = -4; k <= 4; k++) if (!plan.at(px + k, pz + 5).obj) plan.floor(px + k, pz + 5, 'stone_floor');
        if (!plan.at(px - 5, pz + 5).obj) plan.obj(px - 5, pz + 5, placed('lantern'));
      }
    }

    // Street lanterns along the cardinal avenues, placed AFTER houses and strictly clear of any door/porch
    const safeLantern = (lx, lz) => {
      if (!insideShape(shapeSpec.shape, lx, lz, wallR - 3, shapeSpec)) return;
      if (plan.cells.get(lx + ',' + lz)?.obj) return;
      for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
        if (plan.cells.get((lx + ox) + ',' + (lz + oz))?.obj?.t === 'door') return;
      }
      plan.obj(lx, lz, placed('lantern'));
    };
    // A lantern every six tiles down each boulevard, on alternate sides, so the lit streets draw the
    // town's plan at night.
    for (let d = 8; d <= 50; d += 6) for (const s of [-1, 1]) {
      const side = ((d - 8) / 6) % 2 ? 2 : -2;
      safeLantern(side * s, d * s);
      safeLantern(-d * s, side * s);
    }
    // lanterns round the ring avenue, on its outer edge, wherever the ground beside it is open
    const wallLike = (o) => !!o && (o.t === 'door' || o.t === 'window' || o.t === 'gate' || o.t.endsWith('_wall'));
    const open = (x, z) => {
      const c = plan.cells.get(x + ',' + z);
      if (c && (c.obj || c.roof || c.up || (c.floor && c.floor !== 'stone_floor'))) return false;
      for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) if (wallLike(plan.cells.get((x + ox) + ',' + (z + oz))?.obj)) return false;
      return insideShape(shapeSpec.shape, x, z, wallR - 3, shapeSpec);
    };
    for (let k = 0; k < 16; k++) {
      const a = ((k + 0.5) / 16) * Math.PI * 2, lx = Math.round(Math.cos(a) * 28.2), lz = Math.round(Math.sin(a) * 28.2);
      if (open(lx, lz)) plan.obj(lx, lz, placed('lantern'));
    }
    // flowers and the odd hedge bush along both edges of every boulevard
    for (let i = 7; i <= 50; i++) for (const s of [-1, 1]) for (const e of [-2, 2]) {
      for (const [x, z] of [[e, i * s], [i * s, e]]) {
        if (!open(x, z) || plan.cells.get(x + ',' + z)?.floor) continue;
        const r = hash2(x, z, 655 + shapeSpec.seed);
        if (r < 0.5) plan.obj(x, z, { t: 'flower', v: (r * 8) | 0 });
        else if (r < 0.6) plan.obj(x, z, { t: 'bush' });
      }
    }

    // Shaped outer town wall (2 storeys + battlements + 4 wide open cardinal gates) + vertex watchtowers
    const isGate = (dx, dz) => (Math.abs(dx) <= 2 && (dz > 0 ? Math.abs(dz - sAxis) <= 2 : Math.abs(dz + nAxis) <= 2))
      || (Math.abs(dz) <= 2 && (dx > 0 ? Math.abs(dx - eAxis) <= 2 : Math.abs(dx + wAxis) <= 2));
    shapedCurtain(plan, 0, 0, wallR, 2, style.base, shapeSpec, isGate);
    for (const [bx, bz] of shapeBastions(shapeSpec.shape, wallR - 1, shapeSpec)) {
      roundTower(plan, bx, bz, 2, 5, { wall: style.base, spire: spireId(style.spire, 2) });
    }

    const spots = [[-1, 1], [1, -1], [2, 1], [-2, -1], [1, 2], [-1, -2]];
    return { radius: R, spots: spots.slice(0, 3 + ((rand() * 4) | 0)), remade, types };
   }
}
