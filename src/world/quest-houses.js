import { Plan } from './structures.js';

const placed = (t, extra = {}) => ({ t, placed: true, ...extra });

export const QUEST_HOUSE_STYLE = {
  invocations: 'autumn', forge: 'winter', artisan: 'blossom', hunter: 'treehouse',
  arcanist: 'tower', vanguard: 'winter', sovereign: 'autumn', hearths: 'sod',
};

const DESIGNS = {
  autumn: {
    width: 4, depth: 3, rooms: 2,
    wall: 'stucco_wall', post: 'dark_oak_log', roof: 'deepslate_stairs',
    gable: 'dark_oak_log', trim: 'spruce_planks', station: 'workbench', mcAutumn: true,
  },
  winter: { width: 3, depth: 3, rooms: 2, wall: 'log_wall', post: 'stone_wall', roof: 'stone_stairs', gable: 'wood_wall', trim: 'stone', station: 'workbench', snow: true },
  blossom: { width: 3, depth: 3, rooms: 2, wall: 'stucco_wall', post: 'log_wall', roof: 'blossom_stairs', gable: 'brick_wall', trim: 'brick_block', station: 'workbench' },
  treehouse: { width: 2, depth: 2, rooms: 2, wall: 'wood_wall', post: 'log_wall', roof: 'stairs', gable: 'wood_wall', trim: 'plank_block', station: 'workbench', raised: 2 },
  tower: { width: 2, depth: 2, rooms: 3, wall: 'timber_wall', post: 'log_wall', roof: 'verdigris_stairs', gable: 'verdigris_block', trim: 'stone', station: 'shelf', spire: true },
  sod: { width: 4, depth: 2, rooms: 2, wall: 'fieldstone_wall', post: 'log_wall', roof: 'stairs', gable: 'wood_wall', trim: 'plank_block', station: 'workbench', sod: true },
  camp: {
    width: 3, depth: 2, rooms: 2,
    wall: 'stucco_wall', post: 'dark_oak_log', roof: 'deepslate_stairs',
    gable: 'dark_oak_log', trim: 'spruce_planks', station: 'workbench', mcAutumn: true,
  },
};

/**
 * Builds a furnished quest home from the same Minecraft-sized pieces and storeys used by the player,
 * featuring the two-tiered **MC Autumn House** design (`autumn` and `camp`) built from Dark Oak Logs,
 * Spruce Planks, Cream Stucco over Stone Plinth, Deepslate Stairs, Paper Lanterns, Oak Trapdoors,
 * Hay Bales, Carved Pumpkins, Spruce Door, and Orange/Red Autumn Maple Trees.
 *
 * How: Places structural walls, Dark Oak corner posts, and Spruce/Plank floors first, then installs
 * interior stairs and furniture, the lower wraparound Deepslate Stairs skirt eave with hanging
 * Paper Lanterns and Oak Trapdoor wainscoting, and the steep upper Deepslate roof crowned with a
 * Spruce Planks ridge beam and stone chimney.
 * Why: Aligns quest and starter homes 1:1 with the Minecraft Autumn House reference materials while
 * keeping facades, roofs, and interiors on the exact player placement and collision grid.
 * Benefits:
 * - Every block in the house is a real craftable and placeable `ITEMS` / `OBJECTS` piece.
 * - Preserves unobstructed entrance paths and two-storey hermitage loft stairwells.
 *
 * @param {Plan} plan - Site blueprint.
 * @param {string} design - House style key in `DESIGNS`.
 * @param {number} cz - House center along Z.
 * @param {boolean} [eastFacing=false] - Turns the front toward `+x` (used by Hesper's camp).
 * @returns {void}
 */
export function buildQuestHouse(plan, design, cz, eastFacing = false) {
  const { width: w, depth: d, rooms, wall, post, roof, gable, trim, station, raised = 0, spire, sod, snow, mcAutumn } = DESIGNS[design];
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
  const floorMat = mcAutumn ? 'spruce_planks' : 'plank_block';
  const roofBase = design === 'camp' && !mcAutumn ? rooms : rooms + 1;

  for (let l = 0; l < roofBase; l++) for (let z = -d; z <= d; z++) for (let x = -w; x <= w; x++) {
    const side = Math.abs(x) === w, end = Math.abs(z) === d;
    const window = (l === 1 || (mcAutumn && l === 2)) && ((end && Math.abs(x) === w - 1) || (side && z === 0));
    const t = side && end ? post : window ? 'glass_pane' : (side || end) ? (spire && l === 0 ? 'fieldstone_wall' : wall) : null;
    put(x, z, l, t, l === 0 ? floorMat : null, window ? { rotation: side ? (x > 0 ? 0 : 2) : (z > 0 ? 1 : 3) } : {});
  }
  // Recessed Spruce/Oak door with Dark Oak posts, arch brackets, and lanterns flanking the porch.
  put(0, d - 1, 0, 'door', floorMat, { open: false, rotation: 0 });
  put(0, d, 0, null, trim);
  put(0, d, 1, null);
  for (const x of [-1, 1]) {
    put(x, d, 0, post, trim);
    put(x, d, 1, 'arch_bracket', null, { rotation: x < 0 ? 0 : 2 });
    put(x, d, 2, mcAutumn ? post : 'stone_wall');
    put(x, d + 1, 0, mcAutumn ? 'paper_lantern' : 'lantern', trim);
  }
  put(0, d, 2, post, trim);
  put(0, d + 1, 0, null, trim);

  // Two-storey rooms have a loft above the ground floor. Leave an open stairwell and landing.
  if (roofBase > 2) {
    for (let x = 0; x < w; x++) for (let z = -d + 1; z < 1; z++) f(x, z, 2).floor = floorMat;
    put(-1, 0, 0, 'stairs', floorMat, { rotation: 3 });
    f(-1, -1, 1).floor = floorMat;
    put(0, -1, 1, 'stairs', floorMat, { rotation: 0 });
    f(0, -1, 2).floor = null;
    put(0, 0, 2, 'chest', floorMat);
    if (d > 2) put(1, -2, 2, 'lamp', floorMat);
  }
  put(w - 1, -d + 1, 0, 'bed', floorMat, { rotation: 1 });
  if (w > 2) put(-w + 1, -d + 1, 0, station, floorMat);
  if (w > 2) put(-w + 1, 0, 0, 'shelf', floorMat);
  put(w - 1, 0, 0, 'table', floorMat);
  put(w - 1, 1, 0, w > 2 ? 'chair' : station, floorMat, { rotation: 3 });
  put(0, -d + 1, 0, 'lamp', floorMat);

  // MC Autumn House lower wraparound Deepslate Stairs skirt eave, Dark Oak purlins, Paper Lanterns & Oak Trapdoors
  if (mcAutumn) {
    const skipCampTotem = (x, z) => design === 'camp' && x === -w - 1 && Math.abs(z) <= 1;
    // Lower Deepslate Stairs skirt along left & right eaves (l = 1, leaving l = 2 empty above stairs)
    for (const side of [-1, 1]) {
      const ex = side * (w + 1);
      for (let z = -d + 1; z <= d - 1; z++) {
        if (skipCampTotem(ex, z)) continue;
        put(ex, z, 1, roof, trim, { rotation: side < 0 ? 0 : 2 });
      }
      // Protruding Dark Oak Log corner eave beams (l = 1) with glowing Paper Lanterns hanging below (l = 0)
      for (const ez of [-d, d]) {
        if (skipCampTotem(ex, ez)) continue;
        put(ex, ez, 1, post, trim);
        put(ex, ez, 0, 'paper_lantern');
      }
    }
    // Back lower Deepslate Stairs skirt eave
    for (let x = -w + 1; x <= w - 1; x++) {
      put(x, -d - 1, 1, roof, trim, { rotation: 1 });
    }
    // Oak Trapdoor wainscot shutters below front ground windows & upper window balcony railings
    for (const side of [-1, 1]) {
      const wx = side * (w - 1);
      put(wx, d + 1, 0, 'oak_trapdoor', null, { rotation: 3 });
      put(wx, d + 1, 2, 'oak_trapdoor', trim, { rotation: 3 });
    }
  }

  // The ceiling plate carries the solid courses under each rotated slope block.
  for (let z = -d - 1; z <= d + 1; z++) for (let x = -w - 1; x <= w + 1; x++) {
    const rise = sod ? Math.min(2, Math.floor((w + 1 - Math.abs(x)) / 2)) : w + 1 - Math.abs(x);
    const l = roofBase + rise;
    f(x, z, roofBase).floor = trim;
    for (let y = roofBase; y < l; y++) {
      f(x, z, y).obj ??= placed(gable);
    }
    const ridge = sod || x === 0;
    const cornerBeam = mcAutumn && Math.abs(x) === w + 1 && Math.abs(z) === d + 1;
    const slope = snow && (Math.abs(x) <= 2 || z < 0) ? 'frost_stairs' : roof;
    f(x, z, l).obj = object(
      sod ? 'sod_block' : cornerBeam ? post : ridge ? gable : slope,
      (sod || cornerBeam || ridge) ? {} : { rotation: x < 0 ? 0 : 2 },
    );
    if (snow && x === 0) f(x, z, l + 1).floor = 'rime_slab';
    if (mcAutumn && x === 0) f(x, z, l + 1).floor = 'spruce_planks'; // Spruce Planks ridge cap
  }
  // Upper-tier hanging Paper Lanterns beneath the 4 corner Dark Oak roof purlin beams
  if (mcAutumn) {
    for (const sx of [-w - 1, w + 1]) for (const sz of [-d - 1, d + 1]) {
      put(sx, sz, roofBase - 1, 'paper_lantern', trim);
    }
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
    const stackBlock = mcAutumn ? 'stone_wall' : 'brick_wall';
    for (let l = 0; l <= roofBase + 2; l++) {
      f(w - 1, -d, l).obj = placed(stackBlock);
    }
    f(w - 1, -d, roofBase + 3).floor = 'stone';
  }
  if (mcAutumn) {
    // Yard props from MC Autumn House: Hay Bale stack, Carved Pumpkins, and Orange/Red Autumn Trees
    if (design === 'autumn') {
      put(-w - 2, d - 1, 0, 'hay_bale');
      put(-w - 2, d - 1, 1, 'hay_bale');
      put(-w - 2, d, 0, 'hay_bale');
      put(-w - 3, d, 0, 'pumpkin_block', null, { rotation: 1 });
      put(-w - 2, d - 2, 0, 'pumpkin_block', null, { rotation: 0 });
      put(w, d + 1, 0, 'pumpkin_block', null, { rotation: 1 });
      // Tall left Orange/Red Autumn Maple Tree
      const lx = -w - 3;
      for (let l = 0; l <= 2; l++) put(lx, -1, l, 'dark_oak_log');
      for (let l = 2; l <= 3; l++) for (let dx = -1; dx <= 1; dx++) for (let z = -2; z <= 0; z++) {
        if (l === 2 && !dx && z === -1) continue;
        put(lx + dx, z, l, 'amber_leaf_block', l === 2 ? trim : null);
      }
      put(lx, -1, 4, 'amber_leaf_block');
      // Companion front-right Orange/Red Autumn Tree
      const rx = w + 3;
      for (let l = 0; l <= 1; l++) put(rx, 1, l, 'dark_oak_log');
      for (let dx = -1; dx <= 1; dx++) for (let z = 0; z <= 2; z++) {
        if (!dx && z === 1) continue;
        put(rx + dx, z, 1, 'amber_leaf_block', trim);
      }
      for (const [dx, dz] of [[0, 1], [1, 1], [-1, 1], [0, 0], [0, 2]]) put(rx + dx, dz, 2, 'amber_leaf_block');
    } else {
      // Compact starter camp MC Autumn yard accents inside CAMP_RADIUS (clear of eaves, totem & path)
      put(w + 2, 0, 0, 'hay_bale');
      put(w + 2, 0, 1, 'hay_bale');
      put(w + 2, 1, 0, 'pumpkin_block', null, { rotation: 1 });
      const tz = -d - 3;
      for (let l = 0; l <= 2; l++) put(0, tz, l, 'dark_oak_log');
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        put(dx, tz + dz, 2, 'amber_leaf_block', trim);
      }
      put(0, tz, 3, 'amber_leaf_block');
    }
  } else if (design === 'blossom' || design === 'winter') {
    const leaves = { blossom: 'blossom_leaf_block', winter: 'pine_leaf_block' }[design];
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
