// Plans the dungeon entrance, hall and checkpoint.
import { StructureGenerator } from '../settlements/structure-generator.js';

export const DUNGEON_RADIUS = 5;

// Rows run north to south. The gap in the south wall leads straight to the stairwell.
const SUNKEN_COURT = [
  'k..s..c..k.',
  '.rww..wrr..',
  '.w.c...s.k.',
  '..s.....r..',
  '.r...G.Ww..',
  '.w.......c.',
  '.r..c...r..',
  '..k.....w..',
  '.cs.r...r.k',
  '.rw.LAR..c.',
  'k..s...c..s',
];
const COURT_PIECES = {
  k: 'kelp', s: 'tube_sponge', c: 'coral', r: 'ruin_stub', w: 'ruin_wall',
  G: 'dungeon_gate', W: 'dungeon_waystone', L: 'great_arch_l', A: 'great_arch', R: 'great_arch_r',
};

export class DungeonEntranceGenerator extends StructureGenerator {
  static storeyHeight = 2;

  static layout(plan, key, tier, calamity = false, sunken = false) {
    if (sunken) {
      SUNKEN_COURT.forEach((row, z) => [...row].forEach((mark, x) => {
        const c = plan.at(x - DUNGEON_RADIUS, z - DUNGEON_RADIUS);
        if (Math.abs(x - DUNGEON_RADIUS) <= 1 && z >= 3 && z <= 9) c.floor = 'stone_floor';
        const t = COURT_PIECES[mark];
        if (!t) return;
        c.obj = { t };
        if ('rwGLARW'.includes(mark)) Object.assign(c.obj, { fixed: true, placed: true });
        if (mark === 'G' || mark === 'W') Object.assign(c.obj, { dungeonKey: key, tier });
      }));
      return;
    }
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
