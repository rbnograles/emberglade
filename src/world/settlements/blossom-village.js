// Plans a lantern-lit village between a blossom grove, a lake and a terraced hill.
import { hash2 } from '../../core/noise.js';
import { Plan } from './plan.js';
import { StructureGenerator } from './structure-generator.js';
import { StairLayout } from './stair-layout.js';
import { field, guildHall, inn, roofOver, timberHouse, well } from './building-kit.js';

const STYLE = { base: 'stone_wall', upper: 'timber_wall', roof: 'castle', floor: 'wood_floor' };
const PALACE_RISE = 9, PALACE_FRONT = -35, PALACE_BACK = -47, PALACE_HALF = 21;
const STAIR_HALF = 3, STAIR_FOOT = PALACE_FRONT + PALACE_RISE * 2;
const put = (plan, x, z, t) => plan.obj(x, z, { t, placed: true });
const lampPost = (plan, x, z, landmarkLight = false) =>
  plan.obj(x, z, { t: 'lantern', placed: true, post: true, landmarkLight });

// A bent basin with a sheltered inlet by the pier and a broader southern shore.
function lakeShape(x, z) {
  const centre = 36 + Math.sin((z + 7) * 0.11) * 2.9 + Math.sin(z * 0.24) * 1.1;
  const width = 14.5 + Math.sin((z - 3) * 0.13) * 2.4;
  return Math.hypot((x - centre) / width, (z - 5) / 31)
    + Math.sin(x * 0.51 + z * 0.26) * 0.04 + Math.sin(z * 0.61 - x * 0.19) * 0.025;
}

function pierAt(x, z) {
  return (x >= 18 && x <= 35 && z >= 5 && z <= 8)
    || (x >= 33 && x <= 38 && z >= 4 && z <= 9);
}

export function blossomLake(st, x, z) {
  const dx = x - st.x, dz = z - st.z;
  const edge = lakeShape(dx, dz);
  if (edge >= 1 || pierAt(dx, dz)) return null;
  const h = st.h - 0.5;
  const depth = Math.max(0.5, Math.round((1 - edge) * 9) / 2);
  return { h, bed: h - depth, shore: edge > 0.87 };
}

function palaceRise(x, z) {
  if (Math.abs(x) > PALACE_HALF || z < PALACE_BACK) return 0;
  if (z <= PALACE_FRONT) return PALACE_RISE;
  return Math.abs(x) <= STAIR_HALF ? Math.max(0, (STAIR_FOOT - z) * 0.5) : 0;
}

export function blossomRetainingBase(st, x, z) {
  const dx = x - st.x, dz = z - st.z;
  if (dz < PALACE_BACK || dz > PALACE_FRONT || Math.abs(dx) > PALACE_HALF) return null;
  return dz === PALACE_BACK || dz === PALACE_FRONT || Math.abs(dx) === PALACE_HALF ? st.h : null;
}

export function blossomGround(st, x, z, naturalHeight) {
  const dx = x - st.x, dz = z - st.z;
  const rim = Math.max(-dx - 37, dx - 49, dz - 43, -dz - 44);
  const rise = Math.min(6, Math.max(0, rim * 0.37)) * (0.83 + 0.17 * Math.cos(dx * 0.16 + dz * 0.1));
  const entrance = Math.min(1, Math.max(0, (Math.abs(dx) - 5) / 7))
    * Math.min(1, Math.max(0, (Math.abs(dz) - 3) / 7));
  const approach = Math.max(0, Math.min(1, (st.radius + 1 - Math.max(Math.abs(dx), Math.abs(dz))) / 8));
  const target = st.h + Math.max(palaceRise(dx, dz), rise * entrance);
  return Math.round((naturalHeight + (target - naturalHeight) * approach) * 2) / 2;
}

export function isBlossomVillageSite(st) {
  return st?.kind === 'village' && st.biome === 'blossom' && st.shape !== 'mountain_merge';
}

export function asBlossomVillage(st, seed) {
  const { kind, x, z, h, name, key, biome, radius, shapeSpec } = st;
  let draw;
  let roll = 0;
  const rand = () => hash2(x + roll, z - roll++, seed + 310);
  const plan = () => (draw ??= BlossomVillageGenerator.generate(rand, seed, radius));
  return {
    kind, x, z, h, name, key, biome, radius,
    layout: 'blossom_lake', shape: 'box', shapeSpec: { ...shapeSpec, shape: 'box' },
    shapeLabel: 'Lakeside Village', remade: [], houseTypes: [],
    get cells() { return plan().cells; },
    get spots() { return plan().spots; },
  };
}

export class BlossomVillageGenerator extends StructureGenerator {
  static storeyHeight = 2;

  static layout(plan, rand, seed, radius) {
    const pave = (x0, x1, z0, z1, material = 'stone_bricks') => {
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) plan.floor(x, z, material);
    };
    const room = (x0, x1, z0, z1, front, storeys, options = {}) => {
      const house = timberHouse(plan, { x0, x1, z0, z1, front, storeys, style: STYLE, ...options });
      roofOver(plan, x0 - 1, x1 + 1, z0 - 1, z1 + 1, storeys - 1, 'pagoda');
      return house;
    };
    const courtyard = (x0, x1, z0, z1, gate) => {
      pave(x0, x1, z0, z1);
      for (let x = x0; x <= x1; x++) for (const z of [z0, z1]) {
        if (Math.abs(x) > 2 || z !== gate) put(plan, x, z, 'stone_rail');
      }
      for (let z = z0 + 1; z < z1; z++) for (const x of [x0, x1]) put(plan, x, z, 'stone_rail');
    };

    // Mark the square, climb to the hill court, and link the farm lanes to the lake.
    pave(-5, 5, -5, 5);
    pave(-2, 2, -17, 21);
    pave(-STAIR_HALF, STAIR_HALF, PALACE_FRONT, PALACE_FRONT, 'cobblestone');
    StairLayout.outdoor(plan, { x: 0, z: STAIR_FOOT, length: PALACE_RISE * 2, halfWidth: STAIR_HALF,
      rotation: 3, type: 'stone_steps_half', floor: 'cobblestone' });
    pave(-2, 2, 39, radius);
    pave(-radius, 19, -1, 1);
    pave(-22, 20, 5, 7, 'cobblestone');
    pave(-22, 2, -15, -13, 'cobblestone');
    pave(-22, -20, -14, 38, 'cobblestone');
    for (const x of [-14, 14]) pave(x - 1, x + 1, 18, 41, 'cobblestone');
    pave(-14, 14, 17, 19);
    pave(-14, 14, 40, 42);
    courtyard(-12, 12, 21, 39, 39);
    // Open the hall court to the square, with a second entrance on the south approach.
    for (let x = -2; x <= 2; x++) plan.at(x, 21).obj = null;
    courtyard(-PALACE_HALF, PALACE_HALF, PALACE_BACK, PALACE_FRONT, PALACE_FRONT);
    for (let x = -STAIR_HALF; x <= STAIR_HALF; x++) plan.at(x, PALACE_FRONT).obj = null;
    for (let z = PALACE_FRONT + 1; z < STAIR_FOOT; z++) {
      for (const x of [-4, 4]) {
        for (let l = 0; l <= (STAIR_FOOT - z) / 4; l++) plan.level(x, z, l).obj = { t: 'stone_brick_wall', placed: true };
      }
    }

    const hall = room(-8, 8, 26, 34, 's', 2, { porch: true, furnish: false });
    roofOver(plan, -10, 10, 24, 36, 1, 'pagoda');
    roofOver(plan, -4, 4, 26, 34, 3, 'pagoda');
    for (let z = 27; z <= 33; z++) for (let x = -3; x <= 3; x++) {
      if (Math.abs(x) === 3 || z === 27 || z === 33) plan.level(x, z, 3).obj = {
        t: z === 33 && x % 2 === 0 ? 'window' : 'timber_wall', placed: true, rotation: 1,
      };
    }
    hall.cell(4, 3, 0).obj = { t: 'table', placed: true };
    hall.cell(12, 3, 0).obj = { t: 'table', placed: true };
    for (const x of [-5, 5]) pave(x - 1, x + 1, 22, 24, 'brick_block');
    for (const x of [-5, 5]) put(plan, x, 23, 'planter');
    for (const x of [-3, 3]) lampPost(plan, x, 39, true);

    buildPalace(plan);
    for (const x of [-15, 15]) {
      room(x - 3, x + 3, -43, -38, 's', 2, { interior: 'hall', porch: true });
      pave(x - 1, x + 1, -37, -36);
    }

    guildHall(plan, STYLE);
    inn(plan, { x0: -16, x1: -8, z0: -10, z1: -4, front: 's', style: STYLE });
    for (const [x, z, sz, storeys, gableFront] of [
      [-14, -27, 3, 2, true], [10, -23, 3, 2, false], [-10, 10, 3, 1, false],
      [10, 13, 3, 1, true], [-29, 10, 3, 2, false], [-31, -8, 3, 1, true],
      [-30, 28, 4, 1, false], [10, -14, 2, 1, true],
    ]) room(x - 3, x + 3, z - sz, z + sz, z > 0 ? 'n' : 's', storeys, { gableFront, chimney: true, porch: true });

    put(plan, -3, 0, 'campfire');
    put(plan, 4, 1, 'workbench');
    well(plan, -4, -4, STYLE.roof);
    for (const x of [4, 8, 12]) {
      pave(x - 1, x + 1, 3, 4, 'brick_block');
      put(plan, x, 4, 'table');
      plan.roof(x, 4, 'castle_peak_0');
    }
    for (const [x, z] of [[-10, 15], [-28, 17], [-32, 3], [-17, 30], [8, 22], [-26, -20], [-33, -25]]) {
      field(plan, x, z, rand, STYLE.roof);
      if (!plan.cells.has((x + 4) + ',' + z)) put(plan, x + 4, z, 'hay_bale');
    }
    pave(-27, -22, -16, -14, 'earth');
    pave(-27, -25, -18, -16, 'earth');
    put(plan, -25, -15, 'campfire');
    for (const x of [-22, -19, 19, 22]) for (const z of [-34, -32]) {
      if (!plan.cells.has(x + ',' + z)) put(plan, x, z, 'fieldstone_wall');
    }

    // A timber pier joins the east lane. Pale coping follows the irregular shore.
    for (let z = -30; z <= 40; z++) for (let x = 15; x <= 55; x++) {
      const edge = lakeShape(x, z);
      if (pierAt(x, z)) plan.floor(x, z, 'wood_floor');
      else if (edge >= 1 && edge < 1.15 && !plan.cells.has(x + ',' + z)) {
        plan.floor(x, z, hash2(x, z, seed) < 0.28 ? 'cobblestone' : 'sandstone');
      } else if (edge >= 0.65 && edge < 0.9 && !plan.cells.has(x + ',' + z) && hash2(x, z, seed + 7) < 0.13) {
        plan.obj(x, z, { t: 'kelp' });
      }
    }
    for (const x of [33, 38]) for (const z of [4, 9]) lampPost(plan, x, z, x === 38);

    for (let z = -47; z <= 51; z += 7) for (const x of [-5, 5]) {
      const cell = plan.cells.get(x + ',' + z);
      if (!cell?.obj && !cell?.up) lampPost(plan, x, z);
    }
    for (const x of [-20, -14, 14, 20]) for (const z of [-36, 19, 40]) {
      if (!plan.cells.get(x + ',' + z)?.obj) lampPost(plan, x, z);
    }
    for (let x = -radius + 4; x < 28; x += 6) {
      if (!plan.cells.has(x + ',2')) lampPost(plan, x, 2);
    }

    // Stagger rows of trees and scatter petals along unpaved ground.
    for (let z = -radius + 3; z <= radius - 3; z++) for (let x = -radius + 3; x <= radius - 3; x++) {
      if (plan.cells.has(x + ',' + z) || lakeShape(x, z) < 1.08) continue;
      const roll = hash2(x, z, seed);
      const grove = x < -34 || x > 46 || z > 43 || z < -45 || (x > 23 && z < -17);
      if (grove && Math.abs(x) > 5 && (z % 4 === 0) && (x + Math.floor(z / 4) * 2) % 4 === 0 && roll < 0.93) {
        plan.obj(x, z, { t: 'tree_pink', blossomGrove: true });
      } else if (roll > 0.74) plan.obj(x, z, { t: 'flower', blossomPetals: true, v: 0 });
    }

    for (const cell of plan.cells.values()) {
      for (const layer of [cell, ...Object.values(cell.up ?? {})]) {
        if (['window', 'window_red', 'lantern', 'wall_lantern', 'lamp'].includes(layer.obj?.t)) layer.obj.warm = true;
      }
    }
    const spots = [[-11, -2], [-7, 6], [-18, 9], [-14, 16], [-24, -3], [8, 8], [16, 6], [2, -14]];
    return { spots };
  }
}

function buildPalace(plan) {
  const tiers = [[7, -46, -38], [5, -45, -39], [3, -44, -40]];
  tiers.forEach(([w, z0, z1], tier) => {
    const shell = new Plan();
    const base = tier * 2;
    timberHouse(shell, {
      x0: -w, x1: w, z0, z1, front: 's', storeys: 2,
      style: tier ? { ...STYLE, base: 'timber_wall' } : STYLE, interior: 'hall', dormers: false,
    });
    for (const [key, cell] of shell.cells) {
      const [x, z] = key.split(',').map(Number);
      for (const [level, layer] of [[0, cell], [1, cell.up?.[1]]]) {
        if (!layer || (!layer.obj && !layer.floor)) continue;
        const obj = tier && layer.obj?.t === 'door' ? { t: 'window', placed: true, rotation: 1 } : layer.obj;
        plan.put(x, z, base + level, obj, layer.floor);
      }
    }
    roofOver(plan, -w - 2, w + 2, z0 - 2, z1 + 2, base + 1, 'pagoda');
    const upper = tiers[tier + 1];
    if (!upper) return;
    const [width, north, south] = upper;
    for (let z = north; z <= south; z++) for (let x = -width; x <= width; x++) plan.level(x, z, base + 1).roof = null;
    // A straight flight opens onto the next tier's floor.
    plan.level(0, -43, base + 1).obj = { t: 'stairs', rotation: 1, placed: true };
  });
  lampPost(plan, -8, -37, true);
  lampPost(plan, 8, -37, true);
}
