// Plans the dungeon entrance, hall and checkpoint.
import { StructureGenerator } from '../settlements/structure-generator.js';

export const DUNGEON_RADIUS = 5;

export class DungeonEntranceGenerator extends StructureGenerator {
  static storeyHeight = 2;

  static layout(plan, key, tier, calamity = false) {
    const R = DUNGEON_RADIUS; // 5 -> 11x11 footprint (-5..5)
    const W = 4; // walled hall from -4..4 (9x9 interior/walls)
    const wallType = calamity ? 'brick_wall' : 'stone_wall';

    for (let dz = -R; dz <= R; dz++) {
      for (let dx = -R; dx <= R; dx++) {
        const c = plan.at(dx, dz);
        c.floor = calamity && (Math.abs(dx) + Math.abs(dz)) % 2 === 0 ? 'brick_floor' : 'stone_floor';
        const inHall = Math.abs(dx) <= W && Math.abs(dz) <= W;
        if (!inHall) continue;

        const onRim = Math.abs(dx) === W || Math.abs(dz) === W;
        if (!onRim) c.roof = calamity ? 'tile_roof' : 'slate_roof'; // the rim carries battlements, which a roof there would cut through
        const isDoorway = dz === W && Math.abs(dx) <= 1;

        if (isDoorway) {
          const archId = dx < 0 ? 'great_arch_l' : dx > 0 ? 'great_arch_r' : 'great_arch';
          c.obj = { t: archId, placed: true, fixed: true };
        } else if (onRim) {
          const corner = Math.abs(dx) === W && Math.abs(dz) === W;
          c.obj = { t: corner ? 'arch_pilaster' : wallType, placed: true, fixed: true };
          plan.up(dx, dz, 1).obj = { t: 'battlement', placed: true, fixed: true };
        }
      }
    }

    // Interior fixtures: sunken stairwell down to Floor 1, Checkpoint Waystone, lanterns, pillars
    plan.at(0, -1).obj = { t: 'dungeon_gate', placed: true, fixed: true, dungeonKey: key, tier };
    plan.at(2, -1).obj = { t: 'dungeon_waystone', placed: true, fixed: true, dungeonKey: key, tier };
    plan.at(-2, -2).obj = { t: 'lantern', placed: true, fixed: true };
    plan.at(2, -2).obj = { t: 'lantern', placed: true, fixed: true };
    plan.at(-2, 2).obj = { t: 'lantern', placed: true, fixed: true };
    plan.at(2, 2).obj = { t: 'lantern', placed: true, fixed: true };

    // Forecourt standing stones & beacons flanking the grand south entrance
    plan.at(-2, R).obj = { t: 'standing_stone', placed: true, fixed: true };
    plan.at(2, R).obj = { t: 'standing_stone', placed: true, fixed: true };
    plan.at(-3, R).obj = { t: 'lantern', placed: true, fixed: true };
    plan.at(3, R).obj = { t: 'lantern', placed: true, fixed: true };
  }
}
