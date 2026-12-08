import { CUBE, place } from '../terrain/columns.js';

/**
 * Northward Z offset applied to Hesper's cabin relative to the ward center `(0, 0)`.
 * Keeps the south roof eaves (`z = -3`) and south wall (`z = -4`) three full tiles clear of the
 * centered ward totem and its vertical light beam while keeping the entire house under the dome.
 */
export const HESPER_HOUSE_OFFSET_Z = -3;

/**
 * Builds Hesper's two-storey autumn cabin and north workshop in coordinates relative to the camp
 * ward center `(0, 0)`.
 *
 * How: Shifts every cabin block, prop, and loft landing north by `HESPER_HOUSE_OFFSET_Z` (`-3`),
 * placing the main walls across `x ∈ [-3..2], z ∈ [-10..-4]`, roof eaves across `z ∈ [-11..-3]`,
 * front door at `(1, -7)` facing east, and north workshop across `z ∈ [-14..-11]`.
 * Why: Leaves the central `(0, 0)` ward plaza completely open to the sky so Hesper's ward totem
 * sits at the exact horizontal center of the barrier dome and beams straight to its apex.
 * Benefits:
 * - Zero overlap between the roof eaves and the central totem or its vertical light beam.
 * - Preserves every interior block, stair chain, window, door, and workshop prop intact.
 *
 * @param {import('./plan.js').Plan} plan - Camp structure plan receiving interior props and floors.
 * @param {number} ground - Leveled camp ground elevation.
 * @returns {Map<string, Object>} Solid block column map keyed by `"dx,dz"` relative to camp center.
 */
export function buildHesperHouse(plan, ground) {
  const blocks = new Map();
  const slopes = [];
  const dz = HESPER_HOUSE_OFFSET_Z;
  const cube = (x, z, y, id) => {
    const key = `${x},${z + dz}`;
    if (!blocks.has(key)) blocks.set(key, new Map());
    blocks.get(key).set(y, id);
  };
  const prop = (x, z, t, extra = {}, level = 0) => {
    plan.level(x, z + dz, level).obj = { t, placed: true, ...extra };
  };

  for (let x = -3; x <= 2; x++) for (let z = -7; z <= -1; z++) {
    const end = x === -3 || x === 2;
    const side = z === -7 || z === -1;
    const wall = end || side;
    cube(x, z, -1, wall ? 'stone_bricks' : 'spruce_planks');
    if (!wall) continue;
    for (let y = 0; y <= 2; y++) {
      if (x === 2 && z === -4 && y < 2) continue;
      if (side && x === 0 && y < 2) continue;
      cube(x, z, y, (end && side) || y === 2 ? 'stone_bricks' : 'cobblestone');
    }
    if (side && x === 0) {
      prop(x, z, 'iron_bars', { rotation: 1 }, 0);
      prop(x, z, 'iron_bars', { rotation: 1 }, 1);
    }
  }

  // The front beam projects one block beyond the stone wall. Leave a stairwell in the loft.
  for (let x = -3; x <= 3; x++) for (let z = -7; z <= -1; z++) {
    const end = x === -3 || x === 3;
    const side = z === -7 || z === -1;
    const stairwell = (z === -5 && (x === -2 || x === -1 || x === 0)) || (x === -2 && (z === -4 || z === -3));
    const stairTop = x === -2 && z === -2;
    if (!stairwell && !stairTop) {
      cube(x, z, 3, end || side ? 'dark_oak_planks' : 'spruce_planks');
    }
    if (!end && !side) continue;
    const post = end ? side || z === -4 : x === 0;
    const window = end ? z === -6 || z === -2 : x === -1 || x === 1;
    for (let y = 4; y <= 6; y++) {
      if (window && y < 6) continue;
      cube(x, z, y, post || y === 6 ? 'dark_oak_planks' : 'birch_planks');
    }
    // The overhanging window sits on a floating beam at layer 4 (STOREY = 1).
    if (window) {
      const base = x === 3 ? 4 : 0;
      prop(x, z, 'glass_pane', { rotation: end ? 0 : 1 }, base);
      prop(x, z, 'glass_pane', { rotation: end ? 0 : 1 }, base + 1);
    }
  }

  for (let z = -8; z <= 0; z++) {
    const roofY = 7 + 4 - Math.abs(z + 4);
    for (let x = -4; x <= 4; x++) {
      const edge = Math.abs(x) === 4;
      if (z === -4 || (x === -2 && z === -7)) cube(x, z, roofY, edge ? 'cobblestone' : 'deepslate');
      else slopes.push({ x, z: z + dz, y: roofY, t: edge ? 'cobblestone_stairs' : 'deepslate_stairs', rotation: z < -4 ? 1 : 3 });
      if (roofY > 7) cube(x, z, roofY - 1, edge ? 'stone_bricks' : 'deepslate');
    }
    for (const x of [-3, 3]) for (let y = 7; y < roofY - 1; y++) {
      cube(x, z, y, z === -4 ? 'dark_oak_planks' : 'birch_planks');
    }
  }

  prop(1, -4, 'door', { open: false, rotation: 1 });
  prop(-1, -6, 'bed', { rotation: 1 });
  prop(-2, -3, 'workbench');
  prop(0, -2, 'table');
  prop(1, -2, 'chair', { rotation: 2 });
  prop(-2, -2, 'lamp');
  prop(3, -5, 'lantern');
  prop(3, -3, 'lantern');
  // Chained 1x1x1 loft staircase: (1,-5) floor -> (0,-5) 0..1 -> (-1,-5) 1..2 -> (-2,-5) landing -> (-2,-4) 2..3 -> (-2,-3) 3..4 -> (-2,-2) thin floor.
  prop(0, -5, 'stairs', { rotation: 2 }, 0);
  prop(-1, -5, 'stairs', { rotation: 2 }, 1);
  plan.level(-2, -5 + dz, 2).floor = 'spruce_planks';
  prop(-2, -4, 'stairs', { rotation: 1 }, 2);
  prop(-2, -3, 'stairs', { rotation: 1 }, 3);
  plan.level(-2, -2 + dz, 4).floor = 'spruce_planks';
  prop(1, -6, 'chest', {}, 4);
  prop(1, -3, 'lamp', {}, 4);

  // The lower roof shelters the workshop along the north wall.
  for (let x = -3; x <= 3; x++) for (let z = -11; z <= -8; z++) {
    const y = 3 + Math.floor((z + 11) / 2);
    cube(x, z, y, Math.abs(x) === 3 ? 'cobblestone' : 'deepslate');
    cube(x, z, -1, (x + z) % 3 === 0 ? 'stone_bricks' : 'cobblestone');
  }
  for (const x of [-2, 2]) {
    cube(x, -11, 0, 'stone_bricks');
    for (let y = 1; y <= 2; y++) cube(x, -11, y, 'dark_oak_planks');
  }
  prop(-2, -10, 'workbench');
  prop(-2, -8, 'campfire');
  prop(1, -8, 'chest');
  prop(3, -9, 'lantern');
  for (let y = 4; y <= 11; y++) cube(-2, -7, y, y === 11 ? 'stone_bricks' : 'cobblestone');
  for (let x = 2; x <= 4; x++) cube(x, -4, -1, 'stone_bricks');

  const columns = new Map([...blocks].map(([key, stack]) => {
    const put = [...stack].sort(([a], [b]) => a - b)
      .map(([y, id]) => [ground + y * CUBE, ground + (y + 1) * CUBE, id]);
    let column = { h: ground };
    for (const [lo, hi] of put) column = place(column, lo, hi);
    return [key, { ...column, put }];
  }));
  for (const { x, z, y, t, rotation } of slopes) {
    const base = columns.get(x + ',' + z)?.h ?? ground;
    const level = Math.round((ground + y * CUBE - base) / CUBE);
    plan.level(x, z, level).obj = { t, placed: true, rotation };
  }
  return columns;
}
