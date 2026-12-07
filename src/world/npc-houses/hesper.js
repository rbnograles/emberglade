/**
 * Hesper's Starter Cabin & Ward Camp Blueprint (`world/npc-houses/hesper.js`).
 *
 * How: Encapsulates Hesper's `1 × 1 × 1` autumn cabin specification (`HESPER_HOUSE_DESIGN`) and
 * full camp plaza, hearth, crop beds, and south approach stairs (`buildHesperCampPlan`).
 * Why: Keeps Hesper's NPC house separated in `world/npc-houses/` alongside all Path Teacher homes.
 * Benefits:
 * - Cleanly decoupled from world camp search (`world/camp.js`) and core terrain (`world/worldgen.js`).
 *
 * @module world/npc-houses/hesper
 */
import { StructureGenerator } from '../settlements/structure-generator.js';
import { buildHesperHouse } from '../settlements/hesper-house.js';
import { CROPS } from '../features/crops.js';

export const HESPER_CAMP_RADIUS = 16;
export const HESPER_SPOT = [1, 1];

export const HESPER_HOUSE_META = Object.freeze({
  npcId: 'hesper',
  npcName: 'Hesper',
  style: 'camp',
});

export const HESPER_HOUSE_DESIGN = Object.freeze({
  width: 3,
  depth: 2,
  rooms: 2,
  wall: 'stucco_wall',
  post: 'dark_oak_log',
  roof: 'deepslate_stairs',
  gable: 'dark_oak_log',
  trim: 'spruce_planks',
  station: 'workbench',
  mcAutumn: true,
});

const placed = (t, extra = {}) => ({ t, placed: true, ...extra });

/**
 * Builds Hesper's complete ward plaza, autumn cabin, hearth seating, crop beds, and south stairs.
 *
 * How: Places the `ward_totem` at `(0, 0)` (the exact center of the circular clearing and barrier
 * dome), surrounds it with a 5×5 dressed-stone plaza, shifts Hesper's cabin north (`z ∈ [-14..-3]`)
 * inside `HESPER_CAMP_RADIUS = 16`, and links the central plaza to the cabin front door (`x = 4, z = -7`)
 * and south hearth (`z = 8`).
 * Why: Aligns the physical ward totem directly beneath the apex of the glowing nighttime barrier so
 * the vertical totem light beam rises straight from the crystal to the dome crown.
 * Benefits:
 * - Exact visual and geometric symmetry between the totem, clearing perimeter, and dome barrier.
 * - Full cabin, workshop, and chimney fit cleanly inside the protective dome hemisphere.
 *
 * @param {Object} gen - Terrain generator exposing `natural(x, z)`.
 * @param {number} x - Camp center X.
 * @param {number} z - Camp center Z.
 * @param {number} h - Leveled camp elevation.
 * @param {number} [radius=HESPER_CAMP_RADIUS] - Ward plaza radius.
 * @returns {{ cells: Map<string, Object>, approach: Map<string, number>, houseColumns: Map<string, Object>, totem: { x: number, z: number }, fire: { x: number, z: number }, hesper: { x: number, z: number } }}
 */
export function buildHesperCampPlan(gen, x, z, h, radius = HESPER_CAMP_RADIUS) {
  return HesperCampGenerator.generate(gen, x, z, h, radius);
}

export class HesperCampGenerator extends StructureGenerator {
  static layout(plan, gen, x, z, h, radius = HESPER_CAMP_RADIUS) {
    const approach = new Map();
    const totemZ = 0, fireZ = 8;

    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const r = Math.hypot(dx, dz);
        if (r > radius) continue;
        const entry = Math.abs(dx) <= 1 && dz >= fireZ + 2;
        const plaza = Math.abs(dx) <= 2 && Math.abs(dz - totemZ) <= 2;
        const fireWalk = dx === 0 && dz >= 2 && dz <= fireZ;
        const cabinPath = (dz === 0 && dx >= 2 && dx <= 4) || (dx === 4 && dz >= -7 && dz <= 0);
        if (r >= radius - 1 || plaza || entry || fireWalk || cabinPath) plan.floor(dx, dz, 'dressed_stone');
      }
    }

    const houseColumns = buildHesperHouse(plan, h);

    for (let length = 3; length <= 6; length++) {
      const south = gen.natural(x, z + radius + length);
      if (south.water || south.ice || south.lava || south.h >= h - 0.65) break;
      if (h - south.h > length * 0.75) continue;
      let landing = h;
      for (let i = 0; i < length; i++) {
        const rise = Math.min(0.75, landing - south.h);
        landing -= rise;
        const dz = radius + i;
        const steps = { 0.25: 'stone_steps_quarter', 0.5: 'stone_steps_half', 0.75: 'stone_steps' }[rise];
        for (let dx = -1; dx <= 1; dx++) {
          approach.set(dx + ',' + dz, landing);
          plan.floor(dx, dz, 'dressed_stone');
          if (steps) plan.obj(dx, dz, placed(steps, { rotation: 3 }));
        }
      }
      break;
    }

    plan.obj(0, totemZ, placed('ward_totem', { fixed: true }));
    plan.obj(0, fireZ, placed('campfire', { fixed: true }));
    for (const side of [-1, 1]) {
      plan.obj(side * 2, fireZ, placed('chair', { rotation: side < 0 ? 0 : 2 }));
      plan.put(side * 4, 6, 0, placed('camp_flag', { fixed: true }), 'dressed_stone');
      plan.obj(side * 3, fireZ + 2, placed('lantern'));
      for (const dz of [-3, -1, 1]) plan.obj(side * 6, dz, placed('planter', { rotation: side < 0 ? 2 : 0 }));
    }

    for (const [side, north, south] of [[-1, 'wheat', 'carrot'], [1, 'turnip', 'pumpkin']]) {
      for (let dx = 5; dx <= 9; dx++) plan.floor(side * dx, 6, 'dressed_stone');
      for (const [dz, species] of [[5, north], [7, south]]) {
        for (let dx = 7; dx <= 9; dx++) {
          plan.obj(side * dx, dz, placed('soil', { species, crop: CROPS[species].days, wet: false }));
        }
      }
    }

    return {
      approach,
      houseColumns,
      totem: { x, z: z + totemZ },
      fire: { x, z: z + fireZ },
      hesper: { x: x + HESPER_SPOT[0] + 0.5, z: z + HESPER_SPOT[1] + 0.5 },
    };
  }
}
