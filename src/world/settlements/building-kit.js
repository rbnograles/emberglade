// Shared shells, roofs, curtain walls and grounds for generated buildings.
import { hash2 } from '../../core/noise.js';
import { turnedRoof, roofItem, roofTurn, spireId, ROOF_TOP } from './castle-roofs.js';
import { shapePerimeter } from './settlement-shapes.js';
import { InteriorDesigner } from './interior-designer.js';
import { StairLayout } from './stair-layout.js';

export const placed = (t, extra = {}) => ({ t, placed: true, ...extra });

// The rotation a placed piece keeps for the way it faces: 0 +x, 1 +z, 2 -x, 3 -z.
export const facing = (dx, dz) => (Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 0 : 2) : (dz > 0 ? 1 : 3));

/**
 * Draws a pitched gable or hip roof over `(x0..x1, z0..z1)` on storey `level`.
 *
 * @param {Plan} plan - Mutable structure plan.
 * @param {number} x0 - West X bound.
 * @param {number} x1 - East X bound.
 * @param {number} z0 - North Z bound.
 * @param {number} z1 - South Z bound.
 * @param {number} level - Storey index.
 * @param {string} mat - Roof material prefix (`'clay'`, `'castle'`, `'shingle'`).
 * @param {'x'|'z'|null} [ridge=null] - Optional gable ridge axis.
 */
export function roofOver(plan, x0, x1, z0, z1, level, mat, ridge = null, trim = false) {
  const alongX = ridge ? ridge === 'x' : x1 - x0 >= z1 - z0;
  const maxX = Math.floor((x1 - x0) / 2), maxZ = Math.floor((z1 - z0) / 2);
  const oddX = (x1 - x0) % 2 === 0, oddZ = (z1 - z0) % 2 === 0;
  const id = (shape, tier, turn) => turnedRoof(mat + '_' + shape + '_' + Math.min(tier, shape === 'slope' || shape === 'corner' ? ROOF_TOP - 1 : ROOF_TOP), turn);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ex = Math.min(x - x0, x1 - x), ez = Math.min(z - z0, z1 - z);
    const west = x - x0 < x1 - x, north = z - z0 < z1 - z;
    const acrossZ = (t) => (oddZ && t === maxZ ? id('ridge', t, 0) : id('slope', t, north ? 0 : 2));
    const acrossX = (t) => (oddX && t === maxX ? id('ridge', t, 1) : id('slope', t, west ? 1 : 3));
    let piece;
    if (ridge) piece = alongX ? acrossZ(ez) : acrossX(ex);
    else if (ez < ex) piece = acrossZ(ez);
    else if (ex < ez) piece = acrossX(ex);
    else if (oddX && oddZ && ex === maxX && ez === maxZ) piece = id('peak', ex, 0);
    else if (alongX && oddZ && ez === maxZ) piece = id('ridge', ez, 0);
    else if (!alongX && oddX && ex === maxX) piece = id('ridge', ex, 1);
    else piece = id('corner', ex, north ? (west ? 0 : 3) : (west ? 1 : 2));
    // A trimmed roof ends in bargeboards: the slopes and the ridge at each gable carry a trim on the
    // outside edge. A course's trim side is its local -x, which turns to world -x, +z, +x and -z.
    if (trim && ridge) {
      const end = alongX ? (x === x0 ? -1 : x === x1 ? 1 : 0) : (z === z0 ? -1 : z === z1 ? 1 : 0);
      if (end) {
        const base = roofItem(piece), t = roofTurn(piece);
        const leftSide = (end < 0) === (t === (alongX ? 0 : 3));
        if (base.includes('_slope_')) piece = turnedRoof(base.replace('_slope_', leftSide ? '_gable_l_' : '_gable_r_'), t);
        else if (base.includes('_ridge_')) piece = turnedRoof(base.replace('_ridge_', '_ridge_end_'), end < 0 ? (alongX ? 0 : 3) : (alongX ? 2 : 1));
      }
    }
    plan.level(x, z, level).roof = piece;
  }
}

function circle(cx, cz, r, square = false) {
  const out = [];
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const d = square ? Math.max(Math.abs(dx), Math.abs(dz)) : Math.hypot(dx, dz);
    if (d <= r + 0.5) out.push({ x: cx + dx, z: cz + dz, dx, dz, ring: d > r - 0.5 });
  }
  return out;
}

/**
 * Draws a multi-storey round or square tower with stairs, arrow loops, doors, and optional spire or weapon mount.
 *
 * @param {Plan} plan - Mutable blueprint.
 * @param {number} cx - Center X.
 * @param {number} cz - Center Z.
 * @param {number} r - Outer radius.
 * @param {number} top - Top storey index.
 * @param {Object} opts - Tower material, spire, doors, fight mount, and roof options.
 * @returns {Array<Object>} List of tower cells.
 */
// crown: an open battlemented top with a brazier burning in the middle, in place of a spire
export function roundTower(plan, cx, cz, r, top, { wall, spire, doors = [], fight = null, square = false, roof = 'castle', crown = false }) {
  const cells = circle(cx, cz, r, square);
  for (let l = 0; l <= top; l++) {
    for (const c of cells) {
      if (!c.ring) {
        plan.put(c.x, c.z, l, null, l ? 'wood_floor' : 'stone_floor');
        continue;
      }
      const look = !c.dx || !c.dz ? (l === top ? 'window' : l % 3 === 2 ? 'slit_window' : null) : null;
      const piece = (fight || crown) && l === top ? placed('battlement') : look ? placed(look, { rotation: facing(c.dx, c.dz) }) : placed(wall);
      plan.put(c.x, c.z, l, piece, l ? null : 'stone_floor');
    }
  }
  if (fight) {
    plan.level(cx, cz, top).obj = placed(fight + '_mount');
    plan.level(cx + 1, cz + 1, top).obj = placed('lamp');
  } else if (crown) plan.put(cx, cz, top, placed('campfire'), 'stone_floor');
  else if (square) roofOver(plan, cx - r, cx + r, cz - r, cz + r, top, roof);
  else plan.level(cx, cz, top).roof = spire;
  if (r >= 2) StairLayout.room((u, v, l) => plan.level(cx + u - 2, cz + v - 2, l),
    [1, 0], [0, 1], top, 5, 5, 'stone_stairs');
  for (const [x, z, l, open = false] of doors) towerDoor(plan, cx, cz, x, z, l, open);
  return cells;
}

export const towerDoor = (plan, cx, cz, x, z, l, open = false) =>
  plan.put(x, z, l, placed('door', { open, rotation: Math.abs(x - cx) > Math.abs(z - cz) ? 1 : 0 }), 'stone_floor');

/**
 * Opens tower doorways onto any adjacent curtain wall-walk at storey `level` for any settlement shape.
 *
 * How: Inspects every perimeter wall cell of tower `(cx, cz, r)` and checks its immediate outward
 * cardinal neighbor on storey `level`; whenever a bare `stone_floor` walk sits adjacent, installs an
 * open `door` so players and archers can step freely from the tower stairwell onto the curtain walk.
 * Why: Generalized from the old box-only `Math.max(ax, az) === ring` check so circular, octagonal,
 * hexagonal, star, and mountain-merged wall-walks all connect seamlessly to their bastion towers!
 * Benefits:
 * - Works uniformly across all 6 settlement shapes without missing diagonal or curved wall-walks.
 *
 * @param {Plan} plan - Mutable structure plan.
 * @param {number} cx - Tower center X.
 * @param {number} cz - Tower center Z.
 * @param {number} r - Tower radius.
 * @param {number} level - Wall-walk storey index.
 * @param {boolean} [square=false] - Whether the tower is square.
 */
export function walkDoorsShaped(plan, cx, cz, r, level, square = false) {
  for (const c of circle(cx, cz, r, square)) {
    if (!c.ring || (c.dx && c.dz && Math.abs(c.dx) === Math.abs(c.dz))) continue;
    const out = Math.abs(c.dx) > Math.abs(c.dz) ? [Math.sign(c.dx), 0] : [0, Math.sign(c.dz)];
    const beyond = plan.level(c.x + out[0], c.z + out[1], level);
    if (beyond.floor && !beyond.obj) towerDoor(plan, cx, cz, c.x, c.z, level, true);
  }
}

// Legacy rectangular curtain wall for the compact inner citadel (W = 13).
export function curtain(plan, cx, cz, ring, height, wall) {
  for (let i = -ring; i <= ring; i++) {
    for (const [dx, dz] of [[i, -ring], [i, ring], [-ring, i], [ring, i]]) {
      const x = cx + dx, z = cz + dz;
      // the top course is a corbelled band under the battlements, pierced by an arrow loop now and then
      for (let l = 0; l < height; l++) {
        const loop = Math.abs(i) % 6 === 3 && Math.abs(i) < ring, out = { rotation: facing(dx === i ? 0 : dx, dz === i ? 0 : dz) };
        plan.put(x, z, l, l === height - 1 ? placed(loop ? 'slit_window' : 'corbel_wall', out) : placed(wall), l ? null : 'stone_floor');
      }
      plan.put(x, z, height, placed('battlement'));
    }
    if (Math.abs(i) < ring) for (const [dx, dz] of [[i, 1 - ring], [i, ring - 1], [1 - ring, i], [ring - 1, i]]) plan.level(cx + dx, cz + dz, height).floor = 'paving';
  }
}

/**
 * Draws a multi-storey curtain wall + battlements + arrow loops + inner stone wall-walk following
 * ANY architectural shape (`box`, `circle`, `octagon`, `hexagon`, `star`, `mountain_merge`).
 *
 * How: Queries `shapePerimeter(shapeSpec.shape, ring, shapeSpec)` to obtain exact watertight wall
 * cells and inner walk cells, builds `height` storeys of masonry with periodic `slit_window` arrow
 * loops, tops every wall cell with `battlement`, and lays `stone_floor` along the inner walk on
 * storey `height`.
 * Why: Powers 3× shaped castles, walled cities, and fortified villages with zero diagonal wall gaps.
 * Benefits:
 * - Single shared curtain builder for all 6 world settlement shapes.
 *
 * @param {Plan} plan - Mutable structure plan.
 * @param {number} cx - Center X.
 * @param {number} cz - Center Z.
 * @param {number} ring - Wall radius.
 * @param {number} height - Wall height in storeys.
 * @param {string} wall - Masonry block id.
 * @param {Object} shapeSpec - Shape descriptor from `pickSettlementShape`.
 * @param {((dx: number, dz: number) => boolean)|null} [skipGate=null] - Optional predicate skipping gate tiles.
 */
export function shapedCurtain(plan, cx, cz, ring, height, wall, shapeSpec, skipGate = null) {
  const { wall: wallCells, walk: walkCells } = shapePerimeter(shapeSpec.shape, ring, shapeSpec);
  for (const { dx, dz, rot } of wallCells) {
    if (skipGate?.(dx, dz)) continue;
    const x = cx + dx, z = cz + dz;
    for (let l = 0; l < height; l++) {
      const loop = Math.abs(dx + dz) % 6 === 3;
      plan.put(x, z, l, l === height - 1 ? placed(loop ? 'slit_window' : 'corbel_wall', { rotation: rot }) : placed(wall), l ? null : 'stone_floor');
    }
    plan.put(x, z, height, placed('battlement'));
  }
  for (const { dx, dz } of walkCells) {
    plan.level(cx + dx, cz + dz, height).floor = 'paving';
  }
  return { wallCells, walkCells };
}

/**
 * How: Builds the shell, reserves the stair approaches and arrivals, then adds furnishings and roofing.
 * Why: Each flight needs clear access on both storeys regardless of the house orientation.
 * Benefits: The shared house blueprint can be used for cottages, town houses and tall halls.
 * @param {Plan} plan - Settlement plan.
 * @param {Object} options - Footprint, facing, style and house features.
 * @returns {Object} Door location and local coordinates for house variants.
 */
export function timberHouse(plan, { x0, x1, z0, z1, front, storeys, style, gableFront = false, furnish = true, interior = 'home', chimney = false, porch = false, hollow = false, jetty = false, dormers = null, stack = 'stone_wall', flat = false }) {
  const across = front === 'n' || front === 's';
  const w = (across ? x1 - x0 : z1 - z0) + 1, d = (across ? z1 - z0 : x1 - x0) + 1;
  const at = { s: (u, v) => [x0 + u, z0 + v], n: (u, v) => [x1 - u, z1 - v], e: (u, v) => [x0 + v, z1 - u], w: (u, v) => [x1 - v, z0 + u] }[front];
  const dirU = { s: [1, 0], n: [-1, 0], e: [0, -1], w: [0, 1] }[front], dirV = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0] }[front];
  const back = [-dirV[0], -dirV[1]], left = [-dirU[0], -dirU[1]];
  const cell = (u, v, l) => plan.level(...at(u, v), l);
  const top = storeys - 1, mid = (w - 1) >> 1;
  // A jetty: every storey above the ground stands a tile further out over the street, and throws
  // its shadow across the front. frontRow is the row the front wall stands on, storey by storey.
  const jut = jetty && storeys > 1 && !hollow;
  const frontRow = (l) => (jut && l ? d : d - 1);
  for (let l = 0; l <= top; l++) {
    const fv = frontRow(l);
    for (let v = 0; v <= fv; v++) for (let u = 0; u < w; u++) {
      const [x, z] = at(u, v), edgeU = u === 0 || u === w - 1, edgeV = v === 0 || v === fv;
      if (!edgeU && !edgeV) {
        plan.put(x, z, l, null, !l ? style.floor : hollow ? null : 'wood_floor');
        continue;
      }
      const along = edgeV ? u : v, span = edgeV ? w : fv + 1;
      const bay = !(edgeU && edgeV) && (l ? along % 2 === 1 && along < span - 1 : (v === fv && Math.abs(u - mid) === 2) || (edgeU && v === fv - 2));
      const out = edgeV ? (v ? dirV : back) : (u ? dirU : left);
      // the first storey of a jetty stands on brackets along its street front
      const jettied = jut && l === 1 && v === fv && style.upper === 'timber_wall';
      plan.put(x, z, l, placed(bay ? 'window' : jettied ? 'timber_wall_jetty' : l ? style.upper : style.base,
        bay ? { rotation: facing(...out) } : jettied ? { rotation: facing(...dirV) } : {}), l ? null : style.floor);
      // a flower box under every window that looks onto the street
      if (bay && v === fv && !hollow && !(porch && !jut && l === 1 && u === mid)) {
        const box = cell(u, fv + 1, l);
        if (!box.obj) box.obj = placed('planter', { rotation: facing(...dirV) });
      }
      // and a lantern on a bracket between the upper windows, every fourth tile along the front
      if (l === 1 && !bay && v === fv && !edgeU && along % 4 === 0 && !hollow) {
        const lamp = cell(u, fv + 1, l);
        if (!lamp.obj) lamp.obj = placed('wall_lantern', { rotation: facing(...dirV) });
      }
    }
  }
  cell(mid, d - 1, 0).obj = placed('door', { open: false, rotation: dirU[0] ? 0 : 1 });
  const flights = hollow ? 0 : top + Number(flat);
  const reserved = flights ? StairLayout.room(cell, dirU, dirV, flights, w, d) : new Set();
  if (furnish) InteriorDesigner.furnish({ cell, w, d, mid, storeys, reserved, rotation: facing(...left) }, interior);
  // The roof runs a tile past the walls on every side: over the eaves and past the gable ends.
  const fvTop = frontRow(top);
  const [ax, az] = at(-1, -1), [bx, bz] = at(w, fvTop + 1);
  const ridgeAxis = (gableFront ? dirV : dirU)[0] ? 'x' : 'z';
  // a flat roof is a terrace behind a low parapet, reached by one more flight from the top storey
  if (flat) {
    for (let v = 0; v <= fvTop; v++) for (let u = 0; u < w; u++) {
      const edge = u === 0 || u === w - 1 || v === 0 || v === fvTop;
      plan.put(...at(u, v), top + 1, edge ? placed('battlement') : null, edge ? null : 'stone_floor');
    }
  } else roofOver(plan, Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz), top, style.roof, ridgeAxis, true);
  // dormers break the street side of a wide roof: the first course above the eave, either side of the door
  if (!flat && (dormers ?? (w >= 7 && storeys >= 2 && !hollow)) && !gableFront) {
    for (const u of [mid - 2, mid + 2]) {
      const c = cell(u, fvTop, top);
      if (c.roof?.includes('_slope_1')) c.roof = c.roof.replace('_slope_1', '_dormer_1');
    }
  }
  if (porch && !jut) cell(mid, d, 0).roof = style.roof + '_peak_0';
  // a chimney stands at a gable end; chimney 2 gives a stack at both ends
  if (chimney) {
    const ends = gableFront ? [[mid, -1]] : [[-1, d >> 1], ...(chimney === 2 ? [[w, d >> 1]] : [])];
    const span = (gableFront ? w : fvTop + 1) + 2;
    const stackTop = flat ? top + 1 : top + Math.ceil((Math.floor((span - 1) / 2) + 1.5) / STOREY_TILES);
    for (const [cu, cv] of ends) {
      for (let l = 0; l <= stackTop; l++) {
        const c = cell(cu, cv, l);
        c.obj = placed(l === stackTop ? 'chimney_cap' : stack);
        if (!l) c.floor = 'stone_floor';
      }
      cell(cu, cv, top).roof = null; // the stack comes up through the overhang
    }
  }
  if (!hollow) {
    // the door is an event: a lantern either side of it and a short paved path out to the street
    for (const u of [mid - 1, mid + 1]) {
      const c = cell(u, d, 0);
      if (!c.obj) c.obj = placed('lantern');
    }
    for (let v = d; v < d + 3; v++) {
      const [x, z] = at(mid, v), c = plan.cells.get(x + ',' + z);
      if (c?.obj || (c?.floor && v > d)) break;
      plan.floor(x, z, 'stone_floor');
    }
  }
  return { door: at(mid, d - 1), cell, at, dirV, w, d };
}
const STOREY_TILES = 2;

export function chapel(plan, { x0, x1, z0, z1, front, style }) {
  const stone = { ...style, upper: style.base, floor: 'stone_floor' };
  const h = timberHouse(plan, { x0, x1, z0, z1, front, storeys: 3, style: stone, gableFront: true, furnish: false, hollow: true });
  const mid = (h.w - 1) >> 1, put = (u, v, l, t, extra) => { h.cell(u, v, l).obj = placed(t, extra); };
  put(mid, h.d - 1, 2, 'rose_window', { rotation: facing(...h.dirV) });
  put(mid, 1, 0, 'table');
  for (const u of [mid - 1, mid + 1]) put(u, 1, 0, 'lantern');
  for (let v = 3; v <= h.d - 3; v += 2) for (const u of [1, 2, h.w - 3, h.w - 2]) put(u, v, 0, 'chair', { rotation: facing(...h.dirV.map((n) => -n)) });
  for (const u of [mid - 1, mid + 1]) if (!h.cell(u, h.d, 0).obj) put(u, h.d, 0, 'lantern');
  const [tx, tz] = h.at(0, h.d - 1);
  roundTower(plan, tx, tz, 1, 6, { wall: style.base, spire: spireId(style.spire, 1) });
}

export function guildHall(plan, style) {
  const h = timberHouse(plan, { x0: 7, x1: 15, z0: -9, z1: -3, front: 's', storeys: 3, style, furnish: false, chimney: true, porch: true });
  const out = facing(...h.dirV);
  h.cell(2, h.d - 1, 0).obj = placed('banner_wall', { rotation: out });
  h.cell(6, h.d - 1, 0).obj = placed('banner_wall_blue', { rotation: out });
  plan.obj(...GUILD_BOARD.village, placed('guild_board'));
  for (const [x, z, t, l = 0] of [[11, -6, 'table'], [10, -6, 'lantern'], [12, -6, 'lantern'], [12, -8, 'shelf'], [13, -8, 'shelf'], [14, -8, 'shelf'],
    [14, -6, 'cabinet'], [14, -4, 'chest'], [9, -4, 'chair'], [13, -4, 'chair'],
    [11, -6, 'table', 1], [10, -6, 'chair', 1], [12, -6, 'chair', 1], [14, -8, 'shelf', 1], [13, -4, 'lamp', 1],
    [14, -8, 'bed', 2], [14, -6, 'bed', 2], [12, -4, 'chest', 2]]) plan.level(x, z, l).obj = placed(t);
}

export function inn(plan, { x0, x1, z0, z1, front, style }) {
  const h = timberHouse(plan, { x0, x1, z0, z1, front, storeys: 3, style, gableFront: true, chimney: true, porch: true });
  const mid = (h.w - 1) >> 1;
  h.cell(mid - 2, h.d - 1, 0).obj = placed('banner_wall', { rotation: facing(...h.dirV) });
  for (const u of [mid - 1, mid + 1]) {
    const c = h.cell(u, h.d, 0);
    if (!c.obj) c.obj = placed('lantern');
  }
}

export function barn(plan, { x0, x1, z0, z1, front, style }) {
  const plank = { ...style, base: 'wood_wall', upper: 'wood_wall', floor: 'wood_floor' };
  const h = timberHouse(plan, { x0, x1, z0, z1, front, storeys: 2, style: plank, gableFront: true, furnish: false, hollow: true });
  const mid = (h.w - 1) >> 1;
  h.cell(mid, h.d - 1, 0).obj = placed('gate');
  for (const [u, v, t] of [[1, 1, 'chest'], [h.w - 2, 1, 'workbench'], [1, h.d - 2, 'cabinet'], [h.w - 2, 2, 'chest']]) h.cell(u, v, 0).obj = placed(t);
}

// A fenced field of one crop, its gate toward the street. With a roof material, the gate stands under
// a little roof of its own and a lantern lights the way in.
export function field(plan, cx, cz, rand, roof = null) {
  const toStreet = cz > 0 ? -1 : 1, pick = hash2(cx, cz, 627);
  // the same rolls as ever pick the family; the spot picks which of its crops, so the fields vary
  const crop = rand() < 0.5 ? (pick < 0.55 ? ['wheat', 3] : ['corn', 4]) : rand() < 0.5 ? (pick < 0.5 ? ['turnip', 2] : ['carrot', 3]) : (pick < 0.5 ? ['pumpkin', 5] : ['potato', 3]);
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -3; dx <= 3; dx++) {
      const x = cx + dx, z = cz + dz, edge = Math.abs(dx) === 3 || Math.abs(dz) === 2;
      if (edge) plan.obj(x, z, placed(dx === 0 && dz === toStreet * 2 ? 'gate' : 'fence'));
      else plan.obj(x, z, { t: 'soil', placed: true, wet: false, crop: crop[1], species: crop[0] });
    }
  }
  if (!roof) return;
  const gz = cz + toStreet * 2;
  plan.roof(cx, gz, roof + '_peak_0');
  const lamp = plan.cells.get((cx + 1) + ',' + (gz + toStreet));
  if (!lamp?.obj && !lamp?.up) plan.obj(cx + 1, gz + toStreet, placed('lantern'));
}

export const GUILD_BOARD = { castle: [6, 7], village: [9, -2] };
export const VILLAGE_GUILD_MASTER = [11, -5];

export function well(plan, cx, cz, roof) {
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    plan.floor(cx + dx, cz + dz, 'stone_floor');
    if (dx && dz) plan.obj(cx + dx, cz + dz, placed('stone_pier'));
  }
  plan.obj(cx, cz, placed('irrigator'));
  roofOver(plan, cx - 1, cx + 1, cz - 1, cz + 1, 0, roof);
}

export function marketSquare(plan, x, z, style) {
  for (let dz = -4; dz <= 5; dz++) for (let dx = -6; dx <= 6; dx++) plan.floor(x + dx, z + dz, 'stone_floor');
  well(plan, x, z - 1, style.roof);
  for (const [dx, dz] of [[-5, -3], [5, -3], [-5, 3], [5, 3]]) {
    plan.obj(x + dx, z + dz, placed('table'));
    plan.roof(x + dx, z + dz, style.roof + '_peak_0');
  }
  for (const [dx, dz] of [[-6, -4], [6, -4], [-6, 5], [6, 5]]) plan.obj(x + dx, z + dz, placed('lamp'));
  for (const [dx, dz] of [[-3, -4], [3, -4], [-1, -4], [1, -4]]) plan.obj(x + dx, z + dz, placed('planter'));
}
