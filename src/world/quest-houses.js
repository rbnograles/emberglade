import { Plan } from './structures.js';

const placed = (t, extra = {}) => ({ t, placed: true, ...extra });

export const QUEST_HOUSE_STYLE = {
  invocations: 'autumn', forge: 'winter', artisan: 'blossom', hunter: 'treehouse',
  arcanist: 'tower', vanguard: 'winter', sovereign: 'autumn', hearths: 'sod',
};

const DESIGNS = {
  autumn: { width: 4, depth: 3, rooms: 2, wall: 'stucco_wall', post: 'log_wall', roof: 'stone_stairs', gable: 'wood_wall', trim: 'plank_block', station: 'workbench' },
  winter: { width: 3, depth: 3, rooms: 2, wall: 'log_wall', post: 'stone_wall', roof: 'stone_stairs', gable: 'wood_wall', trim: 'stone', station: 'workbench', snow: true },
  blossom: { width: 3, depth: 3, rooms: 2, wall: 'stucco_wall', post: 'log_wall', roof: 'blossom_stairs', gable: 'brick_wall', trim: 'brick_block', station: 'workbench' },
  treehouse: { width: 2, depth: 2, rooms: 2, wall: 'wood_wall', post: 'log_wall', roof: 'stairs', gable: 'wood_wall', trim: 'plank_block', station: 'workbench', raised: 2 },
  tower: { width: 2, depth: 2, rooms: 3, wall: 'timber_wall', post: 'log_wall', roof: 'verdigris_stairs', gable: 'verdigris_block', trim: 'stone', station: 'shelf', spire: true },
  sod: { width: 4, depth: 2, rooms: 2, wall: 'fieldstone_wall', post: 'log_wall', roof: 'stairs', gable: 'wood_wall', trim: 'plank_block', station: 'workbench', sod: true },
  camp: { width: 3, depth: 2, rooms: 2, wall: 'timber_wall', post: 'log_wall', roof: 'stairs', gable: 'wood_wall', trim: 'plank_block', station: 'workbench' },
};

/**
 * Builds a furnished quest home from the same pieces and storeys used by the player.
 * How: Places walls and floor plates first, then stairs, furnishings, and individual roof courses.
 * Why: The facade, roof, and interior share the same collision and placement grid.
 * Benefits: Every variant has an entrance and usable furniture, and the plan can be rebuilt at saved coordinates.
 * @param {Plan} plan - Site blueprint.
 * @param {string} design - House style.
 * @param {number} cz - House center along Z.
 * @param {boolean} [eastFacing=false] - Turns the front toward the east.
 * @returns {void}
 */
export function buildQuestHouse(plan, design, cz, eastFacing = false) {
  const { width: w, depth: d, rooms, wall, post, roof, gable, trim, station, raised = 0, spire, sod, snow } = DESIGNS[design];
  const f = (x, z, l) => plan.level(eastFacing ? z : x, cz + (eastFacing ? -x : z), l + raised);
  const object = (t, extra = {}) => {
    if (!eastFacing || extra.rotation === undefined) return placed(t, extra);
    const rotation = t === 'door' ? (extra.rotation + 1) % 2 : (extra.rotation + 3) % 4;
    return placed(t, { ...extra, rotation });
  };
  const put = (x, z, l, t, floor = null, extra) => {
    const cell = f(x, z, l);
    cell.obj = t ? object(t, extra) : null;
    cell.floor = floor;
  };
  const roofBase = design === 'camp' ? rooms : rooms + 1;

  for (let l = 0; l < roofBase; l++) for (let z = -d; z <= d; z++) for (let x = -w; x <= w; x++) {
    const side = Math.abs(x) === w, end = Math.abs(z) === d;
    const window = l === 1 && ((end && Math.abs(x) === w - 1) || (side && z === 0));
    const t = side && end ? post : window ? 'glass_pane' : (side || end) ? (spire && l === 0 ? 'fieldstone_wall' : wall) : null;
    put(x, z, l, t, l === 0 ? 'plank_block' : null, window ? { rotation: side ? (x > 0 ? 0 : 2) : (z > 0 ? 1 : 3) } : {});
  }
  // Recessed door with a corbelled arch assembled from individual timber blocks.
  put(0, d - 1, 0, 'door', 'plank_block', { open: false, rotation: 0 });
  put(0, d, 0, null, trim);
  put(0, d, 1, null);
  for (const x of [-1, 1]) {
    put(x, d, 0, post, trim);
    put(x, d, 1, 'arch_bracket', null, { rotation: x < 0 ? 0 : 2 });
    put(x, d, 2, 'stone_wall');
    put(x, d + 1, 0, 'lantern', trim);
  }
  put(0, d, 2, post, trim);
  put(0, d + 1, 0, null, trim);

  // Two-storey rooms have a loft above the ground floor. Leave an open stairwell and landing.
  if (roofBase > 2) {
    for (let x = 0; x < w; x++) for (let z = -d + 1; z < 1; z++) f(x, z, 2).floor = 'plank_block';
    put(-1, 0, 0, 'stairs', 'plank_block', { rotation: 3 });
    f(-1, -1, 1).floor = 'plank_block';
    put(0, -1, 1, 'stairs', 'plank_block', { rotation: 0 });
    f(0, -1, 2).floor = null;
    put(0, 0, 2, 'chest', 'plank_block');
    if (d > 2) put(1, -2, 2, 'lamp', 'plank_block');
  }
  put(w - 1, -d + 1, 0, 'bed', 'plank_block', { rotation: 1 });
  if (w > 2) put(-w + 1, -d + 1, 0, station, 'plank_block');
  if (w > 2) put(-w + 1, 0, 0, 'shelf', 'plank_block');
  put(w - 1, 0, 0, 'table', 'plank_block');
  put(w - 1, 1, 0, w > 2 ? 'chair' : station, 'plank_block', { rotation: 3 });
  put(0, -d + 1, 0, 'lamp', 'plank_block');

  // The ceiling plate carries the solid courses under each rotated slope block.
  for (let z = -d - 1; z <= d + 1; z++) for (let x = -w - 1; x <= w + 1; x++) {
    const rise = sod ? Math.min(2, Math.floor((w + 1 - Math.abs(x)) / 2)) : w + 1 - Math.abs(x);
    const l = roofBase + rise;
    f(x, z, roofBase).floor = trim;
    for (let y = roofBase; y < l; y++) {
      f(x, z, y).obj ??= placed(gable);
    }
    const ridge = sod || x === 0;
    const slope = snow && (Math.abs(x) <= 2 || z < 0) ? 'frost_stairs' : roof;
    f(x, z, l).obj = object(sod ? 'sod_block' : ridge ? gable : slope, { rotation: x < 0 ? 0 : 2 });
    if (snow && x === 0) f(x, z, l + 1).floor = 'rime_slab';
  }
  if (spire) {
    for (let l = roofBase + w + 2; l <= roofBase + w + 3; l++) put(0, 0, l, 'verdigris_block');
    put(0, 0, roofBase + w + 4, 'lantern');
    for (const side of [-1, 1]) put(side * 4, d - 1, 0, 'planter');
  }
  if (sod) {
    for (const side of [-1, 1]) for (let z = -d; z <= d - 1; z++) {
      put(side * (w + 1), z, 0, 'sod_block');
      put(side * (w + 1), z, 1, 'sod_block');
      if (z <= 0) put(side * (w + 1), z, 2, 'sod_block');
    }
    for (const side of [-1, 1]) put(side * 3, d + 1, 0, 'planter');
  }
  if (!raised) {
    for (let l = 0; l <= roofBase + 2; l++) {
      f(w - 1, -d, l).obj = placed('brick_wall');
    }
    f(w - 1, -d, roofBase + 3).floor = 'stone';
  }
  if (design === 'autumn' || design === 'blossom' || design === 'winter') {
    const leaves = { autumn: 'amber_leaf_block', blossom: 'blossom_leaf_block', winter: 'pine_leaf_block' }[design];
    const x = w + 3;
    for (let l = 0; l <= 2; l++) put(x, -1, l, 'log_wall');
    for (let l = 2; l <= 3; l++) for (let dx = -1; dx <= 1; dx++) for (let z = -2; z <= 0; z++) {
      if (l === 2 && !dx && z === -1) continue;
      put(x + dx, z, l, leaves, l === 2 ? 'plank_block' : null);
    }
    put(x, -1, 4, leaves);
    put(-w, d + 1, 0, 'planter');
  }
  if (raised) {
    for (let l = 0; l < raised; l++) for (const x of [-1, 0, 1]) plan.level(x, cz, l).obj = placed('log_wall');
    for (const x of [-2, 2]) {
      for (let l = 0; l < raised; l++) plan.level(x, cz + d, l).obj = placed('log_wall');
      put(x, d + 1, 0, 'fence', 'plank_block');
    }
    plan.put(0, cz + d + 4, 0, placed('stairs', { rotation: 3 }), 'plank_block');
    // Side posts support the landing without blocking the player's shoulders as they climb.
    for (const z of [d + 2, d + 3]) for (const x of [-1, 1]) {
      plan.put(x, cz + z, 0, placed('log_wall'), 'plank_block');
      plan.put(x, cz + z, 1, null, 'plank_block');
    }
    plan.put(0, cz + d + 3, 1, null, 'plank_block');
    plan.put(0, cz + d + 2, 1, placed('stairs', { rotation: 3 }), 'plank_block');
    for (const x of [-4, 4]) for (let z = -d; z <= d - 1; z++) {
      for (let l = 2; l <= roofBase; l++) put(x, z, l, 'leaf_block', l === 2 ? 'plank_block' : null);
      put(x, -1, 1, 'lantern', 'plank_block');
    }
    for (const x of [-4, 4]) for (let l = 0; l < raised + 2; l++) plan.level(x, cz - 1, l).obj = placed('log_wall');
  }
}
