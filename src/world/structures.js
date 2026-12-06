/**
 * Procedural 3× World Settlements (Villages & Walled Castle-Cities) with Multi-Shape Architecture.
 *
 * How: Scatters deterministic villages (`VILLAGE_R = 57`, 3× original 19) and grand walled castle-cities
 * (`CASTLE_WALL = 132`, `CLIFF_EDGE = 138`, 3× original 45/50) on a `CELL = 448` continental grid.
 * Each settlement picks a deterministic architectural shape via `pickSettlementShape` from
 * `world/settlement-shapes.js` (`'box'`, `'circle'`, `'octagon'`, `'hexagon'`, `'star'`, or
 * `'mountain_merge'`). Curtain walls, corner/bastion watchtowers, gatehouses, outer ward districts,
 * and terrain leveling/terracing all follow the settlement's exact shape geometry.
 * Why: Upgrades Emberglade's world settlements from small uniform squares into sweeping, 3× grander
 * cities and villages with rich architectural variety — including mountain-merged cities terraced
 * directly into highland slopes.
 * Benefits:
 * - Zero Three.js or DOM imports — 100% pure deterministic worldgen testable under Vitest.
 * - Preserves inner citadel, keep, guild hall, royal hoard, and chart table anchors so existing
 *   garrison, guild, quest, and villager routines keep working seamlessly.
 * - `settlementCovers()` and `settlementGround()` align 3D walls, mountain terraces, and BigMap silhouettes 1:1.
 *
 * @module world/structures
 */
import { turnedRoof, roofItem, roofTurn, spireId, ROOF_TOP } from './castle-roofs.js';
import { hash2 } from '../core/noise.js';
import { placeNameFor } from './placenames.js';
import { buildHouse, pickHouseType, styleFor } from './houses.js';
import {
  pickSettlementShape,
  insideShape,
  shapeMetric,
  shapePerimeter,
  shapeBastions,
  shapeAxisRadius,
  mountainTerraceHeight,
  SHAPE_LABELS,
} from './settlement-shapes.js';

export const CELL = 448; // expanded grid cell accommodating 3× bigger cities & castles without cell overlap
const MARGIN = 64; // anchors keep safely inside their grid square
const LOWLAND = new Set(['meadow', 'autumn', 'blossom', 'pine', 'sand']);
const HIGHLAND = new Set(['mountain', 'snow', 'canyon']);

/** 3× expanded village outer radius (was 19 -> now 57, 115×115 footprint). */
export const VILLAGE_R = 57;
/** 3× expanded castle outer curtain wall radius (was 45 -> now 132, 265×265 walled city). */
export const CASTLE_WALL = 132;
/** 3× expanded castle cliff apron radius (was 50 -> now 138). */
export const CASTLE_CLIFF_EDGE = 138;

const VILLAGE_STYLES = [
  { base: 'stone_wall', upper: 'timber_wall', roof: 'shingle', floor: 'wood_floor', spire: '' },
  { base: 'stone_wall', upper: 'wood_wall', roof: 'castle', floor: 'wood_floor', spire: '' },
  { base: 'brick_wall', upper: 'timber_wall', roof: 'clay', floor: 'brick_floor', spire: '_red' },
];
const CASTLE_STYLES = [
  { wall: 'stone_wall', spire: '_red', roof: 'clay' },
  { wall: 'stone_wall', spire: '', roof: 'castle' },
  { wall: 'stone_wall', spire: '_teal', roof: 'castle' },
  { wall: 'brick_wall', spire: '', roof: 'castle' },
];
// How high a castle stands, in storeys (each as tall as a person).
const OUTER_WALL = 6, OUTER_TOWER = 10, GATE = 10, GATE_TOWER = 12;
const GATE_ROOMS = 4;
// The citadel stands well over the town below it: a person on the town's streets looks up at it.
// The great tower reaches TOP_LEVEL (worldstate.js), the highest storey the world keeps.
const INNER_WALL = 9, INNER_TOWER = 14, KEEP = 10, KEEP_TURRET = 13, GREAT_TOWER = 18;

const placed = (t, extra = {}) => ({ t, placed: true, ...extra });

/**
 * Mutable multi-storey cell blueprint (`Map<"dx,dz", { obj, floor, roof, up }>`).
 */
export class Plan {
  constructor() { this.cells = new Map(); }
  at(x, z) {
    const k = x + ',' + z;
    let c = this.cells.get(k);
    if (!c) this.cells.set(k, (c = { obj: null, floor: null, roof: null, up: null }));
    return c;
  }
  floor(x, z, id) { this.at(x, z).floor = id; }
  obj(x, z, o) { this.at(x, z).obj = o; }
  roof(x, z, id) { this.at(x, z).roof = id; }
  up(x, z, level) {
    const c = this.at(x, z);
    c.up ??= {};
    return (c.up[level] ??= { obj: null, floor: null, roof: null });
  }
  level(x, z, l) { return l ? this.up(x, z, l) : this.at(x, z); }
  put(x, z, l, obj = null, floor = null, roof = null) {
    const c = this.level(x, z, l);
    c.obj = obj;
    c.floor = floor;
    c.roof = roof;
  }
}

// The rotation a placed piece keeps for the way it faces: 0 +x, 1 +z, 2 -x, 3 -z.
const facing = (dx, dz) => (Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 0 : 2) : (dz > 0 ? 1 : 3));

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
  if (r >= 2) for (let l = 0; l < top; l++) {
    const sx = cx + (l % 2 ? -1 : 1);
    plan.level(sx, cz, l).obj = placed('stone_stairs', { rotation: 3 });
    plan.level(sx, cz, l + 1).floor = null;
  }
  for (const [x, z, l, open = false] of doors) towerDoor(plan, cx, cz, x, z, l, open);
  return cells;
}

const towerDoor = (plan, cx, cz, x, z, l, open = false) =>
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
function walkDoorsShaped(plan, cx, cz, r, level, square = false) {
  for (const c of circle(cx, cz, r, square)) {
    if (!c.ring || (c.dx && c.dz && Math.abs(c.dx) === Math.abs(c.dz))) continue;
    const out = Math.abs(c.dx) > Math.abs(c.dz) ? [Math.sign(c.dx), 0] : [0, Math.sign(c.dz)];
    const beyond = plan.level(c.x + out[0], c.z + out[1], level);
    if (beyond.floor && !beyond.obj) towerDoor(plan, cx, cz, c.x, c.z, level, true);
  }
}

// Legacy rectangular curtain wall for the compact inner citadel (W = 13).
function curtain(plan, cx, cz, ring, height, wall) {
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
function shapedCurtain(plan, cx, cz, ring, height, wall, shapeSpec, skipGate = null) {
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
export function timberHouse(plan, { x0, x1, z0, z1, front, storeys, style, gableFront = false, furnish = true, chimney = false, porch = false, hollow = false, jetty = false, dormers = null, stack = 'stone_wall', flat = false }) {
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
  const stairRoute = new Set();
  if (!hollow) for (let l = 0; l < top + Number(flat); l++) {
    const across = l % 2 === 1;
    const [u, v] = across ? [2, 1] : [1, 2];
    const flight = cell(u, v, l), well = cell(u, v, l + 1);
    flight.obj = placed('stairs', { rotation: facing(...(across ? dirU : back)) });
    well.floor = null;
    stairRoute.add(flight).add(well);
    stairRoute.add(across ? cell(u - 1, v, l) : cell(u, v + 1, l));
    stairRoute.add(across ? cell(u + 1, v, l + 1) : cell(u, v - 1, l + 1));
  }
  if (furnish) {
    const put = (u, v, l, t) => {
      if (l > top) return;
      const c = cell(u, v, l);
      if (!stairRoute.has(c)) c.obj = placed(t, { rotation: facing(...left) });
    };
    put(w - 2, 1, 0, 'bed');
    put(w - 2, 2, 0, 'cabinet');
    put(1, d - 3, 0, 'shelf');
    put(w - 3, d - 4, 0, 'table');
    put(w - 2, d - 4, 0, 'chair');
    put(1, d - 2, 0, 'lamp');
    put(w - 2, 1, 1, 'bed');
    put(w - 2, 2, 1, 'bed');
    put(w - 2, d - 2, 1, 'chest');
    put(mid, d - 2, 1, 'lamp');
    put(w - 2, d - 2, 2, 'bed');
    put(w - 2, 3, 2, 'shelf');
  }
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
    const [su, sv] = top % 2 ? [2, 1] : [1, 2];
    if (!hollow) cell(su, sv, top + 1).floor = null;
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
const STOREY_TILES = 1.5;

function chapel(plan, { x0, x1, z0, z1, front, style }) {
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

function guildHall(plan, style) {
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

function inn(plan, { x0, x1, z0, z1, front, style }) {
  const h = timberHouse(plan, { x0, x1, z0, z1, front, storeys: 3, style, gableFront: true, chimney: true, porch: true });
  const mid = (h.w - 1) >> 1;
  h.cell(mid - 2, h.d - 1, 0).obj = placed('banner_wall', { rotation: facing(...h.dirV) });
  for (const u of [mid - 1, mid + 1]) {
    const c = h.cell(u, h.d, 0);
    if (!c.obj) c.obj = placed('lantern');
  }
}

function barn(plan, { x0, x1, z0, z1, front, style }) {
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

function well(plan, cx, cz, roof) {
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    plan.floor(cx + dx, cz + dz, 'stone_floor');
    if (dx && dz) plan.obj(cx + dx, cz + dz, placed('stone_pier'));
  }
  plan.obj(cx, cz, placed('irrigator'));
  roofOver(plan, cx - 1, cx + 1, cz - 1, cz + 1, 0, roof);
}

const TREES = ['tree_oak', 'tree_pink', 'tree_yellow', 'tree_oak', 'tree_red'];

/**
 * Generates a **3× larger** shaped Village (`VILLAGE_R = 57`, 115×115 footprint) in any of the
 * 6 architectural shapes (`box`, `circle`, `octagon`, `hexagon`, `star`, `mountain_merge`).
 *
 * How:
 * 1. Builds the classic core town square, hearth, well, Guild Hall, Chapel, Inn, and inner houses
 *    so existing villager routines and guild board spots remain 100% compatible.
 * 2. Extends cardinal stone boulevards out to the shaped perimeter (`shapeAxisRadius`), plus a
 *    concentric outer ring lane around `r ~ 27..29`.
 * 3. Populates 3× outer residential, artisan, market, barn, and farm plots across the expanded
 *    footprint, strictly clipped inside `insideShape(shape, x, z, VILLAGE_R - 8, shapeSpec)`.
 * 4. Frames the exact village silhouette with a low 2-storey shaped town wall / palisade with open
 *    cardinal arches and corner/bastion watchtowers (`shapeBastions`), making the village's shape
 *    (`star`, `circle`, `octagon`, `hexagon`, `box`, `mountain_merge`) clearly readable in 3D & BigMap.
 * Why: Transforms villages into grand 3× towns with distinct silhouettes instead of tiny 39×39 squares.
 * Benefits:
 * - Every building is walkable, furnished, and connected by wide lantern-lit avenues.
 *
 * @param {() => number} rand - Seeded RNG function.
 * @param {Object} shapeSpec - Shape descriptor from `pickSettlementShape`.
 * @returns {{ cells: Map<string, Object>, radius: number, spots: Array<[number, number]> }}
 */
// Bumped when the houses a village builds change, so a save made before can let go of the edits it
// kept on tiles the new houses now stand on (see Game).
// 2: village house types. 3: the castle's river town (canals, terraced rows, a taller citadel).
export const SETTLEMENT_LAYOUT_VERSION = 3;
// Does a village's new house stand on this world tile? Only the plots rebuilt by house type count.
export function villageRebuiltAt(st, x, z) {
  if (st?.kind !== 'village') return false;
  const lx = x - st.x, lz = z - st.z;
  if (!st.remade.some(([x0, z0, x1, z1]) => lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1)) return false;
  const c = st.cells.get(lx + ',' + lz);
  return !!(c && (c.obj || c.floor || c.roof || c.up));
}

function village(rand, shapeSpec, biome = 'meadow') {
  const plan = new Plan(), style = styleFor(biome, rand(), VILLAGE_STYLES);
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
  return { cells: plan.cells, radius: R, spots: spots.slice(0, 3 + ((rand() * 4) | 0)), remade, types };
}

// ---- keeps: the heart of the citadel, in three designs ----
export const CASTLE_LOOKOUT = { palace: [0, -7, GREAT_TOWER], donjon: [0, -7, 18], hall: [5, -3, 17] };
const KEEP_DESIGNS = ['palace', 'donjon', 'hall'];

function keepBody(plan, K, top, wall, look) {
  for (let l = 0; l <= top; l++) for (let z = K.z0; z <= K.z1; z++) for (let x = K.x0; x <= K.x1; x++) {
    const side = x === K.x0 || x === K.x1, edge = side || z === K.z0 || z === K.z1;
    if (!edge) {
      plan.put(x, z, l, null, l ? 'wood_floor' : 'brick_floor');
      continue;
    }
    const out = side ? facing(x - (K.x0 + K.x1) / 2, 0) : facing(0, z - (K.z0 + K.z1) / 2), t = l ? look(x, z, l, side) : null;
    plan.put(x, z, l, placed(t ?? wall, t ? { rotation: out } : {}), l ? null : 'brick_floor');
  }
}

const furnish = (plan, list) => { for (const [x, z, t, l = 0] of list) plan.level(x, z, l).obj = placed(t); };
const lookout = (plan, design) => {
  const [x, z, l] = CASTLE_LOOKOUT[design];
  plan.up(x, z, l).obj = placed('chart_table');
};

const KEEPS = {
  palace(plan, { wall, roof, spire, square }) {
    const K = { x0: -6, x1: 6, z0: -10, z1: -2 };
    keepBody(plan, K, KEEP, wall, (x, z, l, side) => ((side ? z === -8 || z === -4 : [-4, -2, 2, 4].includes(x)) ? 'window' : null));
    plan.obj(0, K.z1, placed('door', { open: false, rotation: 0 }));
    for (const x of [-3, 3]) plan.obj(x, K.z1, placed('window', { rotation: 1 }));
    roofOver(plan, K.x0, K.x1, K.z0, K.z1, KEEP, roof);
    for (const x of [K.x0, K.x1]) for (const z of [K.z0, K.z1]) roundTower(plan, x, z, 1, KEEP_TURRET, { wall, spire: spire(1), square, roof });
    const doors = [];
    for (let l = 0; l <= KEEP; l++) doors.push([0, -5, l]);
    roundTower(plan, 0, -7, 2, GREAT_TOWER, { wall, spire: spire(2), doors, square, roof });
    plan.obj(0, -8, { t: 'royal_hoard' });
    lookout(plan, 'palace');
    furnish(plan, [[-1, -8, 'lantern'], [1, -8, 'lamp', GREAT_TOWER], [-4, -4, 'table'], [-4, -5, 'chair'], [-5, -8, 'shelf'], [5, -8, 'shelf'], [4, -4, 'table'],
      [4, -5, 'chair'], [-4, -3, 'lantern'], [4, -3, 'lantern'], [-5, -6, 'cabinet'], [-3, -1, 'planter'], [3, -1, 'planter'], [-2, -1, 'lantern'], [2, -1, 'lantern']]);
    for (let l = 1; l <= KEEP; l++) furnish(plan, [[-4, -9, l % 2 ? 'bed' : 'shelf', l], [4, -9, l % 2 ? 'bed' : 'cabinet', l], [-4, -3, 'lamp', l], [4, -4, l % 3 ? 'table' : 'chest', l]]);
  },
  donjon(plan, { wall, roof, spire, square }) {
    const K = { x0: -6, x1: 6, z0: -10, z1: -2 }, TOP = 13, TURRET = 16, WATCH = CASTLE_LOOKOUT.donjon[2];
    keepBody(plan, K, TOP, wall, (x, z, l, side) => {
      const bay = side ? z === -8 || z === -6 || z === -4 : [-4, -2, 2, 4].includes(x);
      return !bay ? null : l <= 5 ? (l % 2 ? 'slit_window' : null) : 'window';
    });
    for (let z = K.z0; z <= K.z1; z++) for (let x = K.x0; x <= K.x1; x++) {
      const edge = x === K.x0 || x === K.x1 || z === K.z0 || z === K.z1;
      plan.put(x, z, TOP + 1, edge ? placed('battlement') : null, edge ? null : 'stone_floor');
    }
    plan.obj(0, K.z1, placed('door', { open: false, rotation: 0 }));
    for (const x of [K.x0, K.x1]) for (const z of [K.z0, K.z1]) roundTower(plan, x, z, 1, TURRET, { wall, spire: spire(1), square, roof });
    const doors = [];
    for (let l = 0; l <= TOP + 1; l++) doors.push([0, -5, l]);
    roundTower(plan, 0, -7, 2, WATCH, { wall, spire: spire(2), doors, square: true, roof });
    plan.obj(0, -8, { t: 'royal_hoard' });
    lookout(plan, 'donjon');
    furnish(plan, [[-1, -8, 'lantern'], [1, -8, 'lamp', WATCH], [-4, -4, 'table'], [-4, -5, 'chair'], [4, -4, 'table'], [4, -5, 'chair'], [-4, -3, 'lantern'],
      [4, -3, 'lantern'], [-5, -8, 'cabinet'], [5, -8, 'chest'], [-2, -1, 'lantern'], [2, -1, 'lantern']]);
    for (let l = 1; l <= TOP; l++) furnish(plan, [[-4, -9, l % 2 ? 'bed' : 'shelf', l], [4, -9, l % 2 ? 'chest' : 'cabinet', l], [-4, -3, 'lamp', l]]);
  },
  hall(plan, { wall, roof, spire, square }) {
    const K = { x0: -5, x1: 5, z0: -10, z1: -2 }, TOP = 8, TOWER = CASTLE_LOOKOUT.hall[2];
    keepBody(plan, K, TOP, wall, (x, z, l, side) => ((side && z % 2 === 0 && z < -5) || (!side && z === K.z0 && Math.abs(x) === 2) ? 'window' : null));
    plan.obj(0, K.z1, placed('door', { open: false, rotation: 0 }));
    plan.up(0, K.z1, TOP - 1).obj = placed('rose_window', { rotation: 1 });
    plan.up(0, K.z0, TOP - 1).obj = placed('rose_window', { rotation: 3 });
    roofOver(plan, K.x0, K.x1, K.z0, K.z1, TOP, roof, 'z');
    for (const x of [K.x0, K.x1]) roundTower(plan, x, K.z0, 1, TOP + 4, { wall, spire: spire(1), square, roof });
    for (const sx of [-1, 1]) {
      const x = sx * 5, z = -3, doors = [[x, z + 2, 0]];
      for (let l = 0; l <= TOP; l++) doors.push([x - sx * 2, z, l]);
      roundTower(plan, x, z, 2, TOWER, { wall, spire: spire(2), doors, square, roof });
    }
    plan.obj(0, -8, { t: 'royal_hoard' });
    lookout(plan, 'hall');
    furnish(plan, [[-1, -9, 'lantern'], [1, -9, 'lantern'], [-2, -8, 'planter'], [2, -8, 'planter'], [6, -4, 'lamp', TOWER], [-4, -6, 'shelf'], [4, -6, 'shelf'],
      [-4, -8, 'cabinet'], [4, -8, 'chest'], [-2, -6, 'chair'], [-1, -6, 'chair'], [1, -6, 'chair'], [2, -6, 'chair']]);
    for (let l = 1; l <= TOP; l++) furnish(plan, [[-4, -9, l % 2 ? 'bed' : 'shelf', l], [4, -9, l % 2 ? 'bed' : 'cabinet', l], [0, -6, 'lamp', l]]);
  },
};

const castleDesign = (seed, cellX, cellZ) => ({
  keep: KEEP_DESIGNS[(hash2(cellX, cellZ, seed + 305) * KEEP_DESIGNS.length) | 0],
  square: hash2(cellX, cellZ, seed + 306) < 0.35,
});
export const castleLookout = (st) => CASTLE_LOOKOUT[st.design.keep];

function castle(rand, court, design, shapeSpec) {
  const plan = new Plan(), style = CASTLE_STYLES[(rand() * CASTLE_STYLES.length) | 0];
  const { wall, roof } = style, spire = (r) => spireId(style.spire, r), { square } = design;
  const W = 13;

  // Inner raised citadel yard & curtain wall
  for (let z = -1; z <= W; z++) for (let x = -1; x <= 1; x++) plan.floor(x, z, 'stone_floor');
  for (let x = -11; x <= 11; x++) plan.floor(x, 2, 'stone_floor');
  curtain(plan, 0, 0, W, INNER_WALL, wall);

  const CG = INNER_WALL + 2;
  for (let x = -1; x <= 1; x++) for (const z of [W - 1, W]) for (let l = 0; l <= CG; l++) {
    if (l < 3 || (l === 3 && x === 0)) plan.put(x, z, l, null, l ? null : 'stone_floor');
    else if (l < CG) plan.put(x, z, l, placed(z === W && x === 0 && l === 6 ? 'window' : wall, z === W && x === 0 && l === 6 ? { rotation: 1 } : {}));
    else plan.put(x, z, l, z === W ? placed('battlement') : null, z === W ? null : 'stone_floor');
  }
  for (const x of [-2, 2]) plan.obj(x, W + 1, placed('lantern'));

  // A skyline, not a row of copies: the twin towers at the inner gate stand tallest, the corners
  // differ, and one is left open on top with a brazier burning in it.
  const towers = [[-12, -12, INNER_TOWER + 2], [12, -12, INNER_TOWER - 1, true], [-12, 12, INNER_TOWER], [12, 12, INNER_TOWER]]
    .map(([x, z, top, crown = false]) => ({ x, z, top, crown, door: [x - Math.sign(x) * 2, z, 0] }));
  towers.push({ x: -4, z: 12, top: INNER_TOWER + 1, door: [-4, 10, 0] }, { x: 4, z: 12, top: INNER_TOWER + 1, door: [4, 10, 0] });
  for (const t of towers) roundTower(plan, t.x, t.z, 2, t.top, { wall, spire: spire(2), doors: [t.door], square, roof, crown: t.crown });
  for (const t of towers) walkDoorsShaped(plan, t.x, t.z, 2, INNER_WALL, square);

  KEEPS[design.keep](plan, { ...style, spire, square: design.square });

  const town = { base: 'stone_wall', upper: 'timber_wall', roof, floor: 'wood_floor' };
  timberHouse(plan, { x0: -10, x1: -4, z0: 3, z1: 9, front: 'e', storeys: 2, style: town, furnish: false });
  for (const [x, z, t, l] of [[-9, 4, 'bed', 0], [-9, 8, 'bed', 0], [-7, 4, 'shelf', 0], [-9, 4, 'bed', 1], [-9, 8, 'bed', 1], [-6, 7, 'chest', 1]]) plan.level(x, z, l).obj = placed(t);
  timberHouse(plan, { x0: 4, x1: 10, z0: 3, z1: 9, front: 'w', storeys: 1, style: town, furnish: false });
  plan.obj(7, 5, placed('campfire'));
  plan.obj(8, 7, placed('workbench'));
  plan.obj(8, 5, placed('cabinet'));
  plan.obj(...GUILD_BOARD.castle, placed('guild_board'));

  for (let z = -9; z <= -5; z++) for (let x = 8; x <= 11; x++) {
    if (x === 8 || x === 11 || z === -9 || z === -5) plan.obj(x, z, placed(x === 8 && z === -7 ? 'gate' : 'fence'));
  }
  well(plan, -9, -6, roof);
  for (const [x, z] of [[-2, 5], [2, 5], [-2, 10], [2, 10], [-11, 1], [11, 1]]) plan.obj(x, z, placed('lantern'));
  for (const [x, z] of [[-8, 0], [8, 0], [-11, -2], [11, -2]]) plan.obj(x, z, placed('planter'));

  outerWard(plan, court, { ...style, square }, shapeSpec);
  return plan.cells;
}

const WALL = CASTLE_WALL, CLIFF_EDGE = CASTLE_CLIFF_EDGE, FLIGHTS = 20;
const FLIGHT_HEIGHT = 0.75;

const gateTowersAt = (square, gateOffsetZ) => (square ? [[-6, gateOffsetZ - 2], [6, gateOffsetZ - 2]] : [[-5, gateOffsetZ - 2], [5, gateOffsetZ - 2]]);

/**
 * Computes the outer-ward ballista bastion towers (`[dx, dz]` relative to `court`) for a castle's shape.
 *
 * @param {Object} shapeSpec - Shape specification.
 * @returns {Array<[number, number]>} Bastion tower offsets from court center.
 */
function outerBastionsFor(shapeSpec, gateOffsetZ = WALL) {
  const raw = shapeBastions(shapeSpec.shape, WALL - 2, { ...shapeSpec, inset: 4, includeMid: true, count: 6 });
  // Keep outer ballista towers strictly inside the shaped perimeter and clear of the south gatehouse
  return raw.filter(([dx, dz]) => !(Math.abs(dx) <= 12 && Math.abs(dz - gateOffsetZ) <= 10));
}

/**
 * Computes the town plots filling a 3× shaped castle's outer ward (`[-100..100]` grid).
 *
 * How: Walks a 20-tile urban block grid inside the outer curtain wall (`shapeMetric <= 0.84`),
 * keeping clear of the inner citadel (`|x| < 26 && |z| < 26`) and the grand boulevard from the
 * South Gatehouse to the Citadel. Assigns a grand Market Square, Inn, Chapel, and alternating
 * fields & timber townhouses.
 * Why: Populates the 3× larger circular/star/octagon/hexagon/mountain-merged walled city with
 * a rich, navigable medieval town while staying fast to construct.
 * Benefits:
 * - Zero buildings ever clip through diagonal, curved, or star-shaped outer curtain walls.
 *
 * @param {Object} court - Castle court descriptor.
 * @param {Object} shapeSpec - Shape descriptor.
 * @returns {Array<{ x: number, z: number, use: string }>} Ward plot records.
 */
function wardPlots(court, shapeSpec) {
  const { dx: cx, dz: cz, gateOffsetZ = WALL } = court;
  const gateZ = cz + gateOffsetZ;
  const streetZ = Math.min(26, gateZ - 8);
  const out = [];
  for (let dz = -100; dz <= 100; dz += 20) {
    for (let dx = -100; dx <= 100; dx += 20) {
      if (!insideShape(shapeSpec.shape, dx, dz, WALL - 16, shapeSpec)) continue;
      const x = cx + dx, z = cz + dz;
      if (Math.abs(x) < 26 && Math.abs(z) < 26) continue;
      if (Math.abs(dx) <= 8 && z >= streetZ - 6) continue;
      if (Math.abs(z - streetZ) <= 6 && x >= Math.min(0, cx) - 6 && x <= Math.max(0, cx) + 6) continue;
      // Keep clear of the south gatehouse & cannon towers
      if (Math.abs(dx) <= 12 && dz >= gateOffsetZ - 14) continue;
      out.push({ x, z, use: 'house' });
    }
  }
  const byStreet = [...out].sort((a, b) => Math.hypot(a.x - cx, a.z - streetZ) - Math.hypot(b.x - cx, b.z - streetZ) || a.x - b.x);
  ['square', 'inn', 'chapel'].forEach((use, i) => { if (byStreet[i]) byStreet[i].use = use; });
  out.filter((p) => p.use === 'house').forEach((p, i) => { if (i % 4 === 3) p.use = 'field'; });
  return out;
}

// ---- the river town: canals across the outer ward, crossed by paved bridges ----
const CANALS = [68, -72]; // where each canal crosses the court's north-south axis, clear of the market square
const CANAL_HALF = 2; // water each side of a canal's centre line; a quay two tiles wide runs beyond it
const canalLine = (k, dx) => CANALS[k] + Math.round(6 * Math.sin(dx / 22 + k * 2));
const keptDry = new WeakMap(); // court -> the rectangles of its square, inn and chapel, which no canal cuts
function dryPlots(court, shapeSpec) {
  let rects = keptDry.get(court);
  if (!rects) {
    rects = wardPlots(court, shapeSpec).filter((p) => p.use !== 'house' && p.use !== 'field').map((p) => [p.x - 8, p.z - 6, p.x + 8, p.z + 7]);
    keptDry.set(court, rects);
  }
  return rects;
}
// What a canal makes of a tile of a castle (settlement-local x, z): 'water', 'quay', 'bridge' or null.
// A bridge is wherever a street crosses: the boulevard, the way up to the citadel, and the ring road.
export function canalAt(court, shapeSpec, x, z) {
  const { dx: cx, dz: cz, gateOffsetZ = WALL } = court, dx = x - cx, dz = z - cz;
  // the citadel's hill; and a mountain castle's terraces would step its water like stairs
  if (shapeSpec.shape === 'mountain_merge' || Math.max(Math.abs(x), Math.abs(z)) <= 30) return null;
  if (dx >= -12 && dx <= FLIGHTS + 4 && dz >= gateOffsetZ - 14) return null; // the gatehouse and its steps
  let off = Infinity;
  for (let i = 0; i < CANALS.length; i++) off = Math.min(off, Math.abs(dz - canalLine(i, dx)));
  if (off > CANAL_HALF + 2 || !insideShape(shapeSpec.shape, dx, dz, WALL - 10, shapeSpec)) return null;
  for (const [bx, bz] of court.outerTowers ?? []) if (Math.max(Math.abs(dx - bx), Math.abs(dz - bz)) <= 6) return null;
  for (const [x0, z0, x1, z1] of dryPlots(court, shapeSpec)) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return null;
  const streetZ = Math.min(26, cz + gateOffsetZ - 8), ring = Math.hypot(dx, dz);
  const street = Math.abs(dx) <= 2 || (Math.abs(x) <= 2 && z >= 14 && z <= streetZ)
    || (Math.abs(z - streetZ) <= 2 && x >= Math.min(0, cx) - 2 && x <= Math.max(0, cx) + 2) || (ring >= 55 && ring <= 59);
  if (street) return 'bridge';
  return off <= CANAL_HALF ? 'water' : 'quay';
}
// The water of a castle's canal on a world tile, sunk below the ground of the ward, or null.
export function castleWater(st, x, z, ground) {
  if (!st?.court || canalAt(st.court, st.shapeSpec ?? { shape: st.shape ?? 'box' }, x - st.x, z - st.z) !== 'water') return null;
  return { h: ground - 0.75, bed: ground - 2.5 };
}
// Is this castle tile one the river-town plan rebuilt? Old saves let go of their edits there.
export function castleRebuiltAt(st, x, z) {
  if (!st?.court || !withinWalls(st, x, z)) return false;
  const c = st.cells.get((x - st.x) + ',' + (z - st.z));
  return !!(c && (c.obj || c.floor || c.roof || c.up)) || canalAt(st.court, st.shapeSpec ?? { shape: st.shape ?? 'box' }, x - st.x, z - st.z) !== null;
}

function canals(plan, court, shapeSpec) {
  const { dx: cx, dz: cz } = court;
  const kind = (x, z) => canalAt(court, shapeSpec, x, z);
  for (let dz = -WALL; dz <= WALL; dz++) for (let dx = -WALL; dx <= WALL; dx++) {
    const x = cx + dx, z = cz + dz, c = kind(x, z);
    if (!c || c === 'water') continue;
    plan.floor(x, z, 'paving');
    if (c === 'bridge') {
      for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (kind(x + ox, z + oz) === 'water') plan.obj(x, z, placed('stone_rail', { rotation: facing(ox, oz) }));
      }
      continue;
    }
    // the quay's outer row carries a lantern every ten tiles; the row by the water stays clear to walk
    const inner = kind(x, z + 1) === 'water' || kind(x, z - 1) === 'water';
    if (!inner && dx % 10 === 0) plan.obj(x, z, placed('lantern'));
  }
}
const canalCuts = (court, shapeSpec, x0, z0, x1, z1) => {
  // a canal wanders six tiles either side of its line and is four wide each side of the centre
  const near = CANALS.some((line) => z1 >= court.dz + line - 6 - CANAL_HALF - 2 && z0 <= court.dz + line + 6 + CANAL_HALF + 2);
  if (!near) return false;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (canalAt(court, shapeSpec, x, z)) return true;
  return false;
};

// Townhouses packed shoulder to shoulder, three to a row, each its own height, wall and roof, gable
// to the street: the river town of the reference, not a scatter of cottages.
const TOWN_ROOFS = ['castle', 'clay', 'shingle', 'copper', 'terracotta'];
const TOWN_UPPERS = ['timber_wall', 'stucco_wall', 'brick_wall', 'timber_wall', 'wood_wall'];
function townRow(plan, x, z, front, town) {
  const z0 = front === 's' ? z - 3 : z - 10;
  [-7, -2, 3].forEach((ox) => {
    const r = (n) => hash2(x + ox * 3 + n, z * 7 + (front === 's' ? 0 : 91) - n, 452);
    timberHouse(plan, {
      x0: x + ox, x1: x + ox + 4, z0, z1: z0 + 6, front, storeys: r(1) < 0.45 ? 4 : 3,
      style: { ...town, roof: TOWN_ROOFS[(r(2) * TOWN_ROOFS.length) | 0], upper: TOWN_UPPERS[(r(3) * TOWN_UPPERS.length) | 0] },
      gableFront: true, chimney: r(4) < 0.6, jetty: r(5) < 0.5, dormers: false,
    });
  });
}

export function wardTownsfolk(court, shapeSpec) {
  const plots = wardPlots(court, shapeSpec), at = (use) => plots.find((p) => p.use === use);
  const out = [], sq = at('square');
  if (sq) for (const [dx, dz] of [[-2, -2], [2, -2], [-3, 1], [3, 1], [0, 3]]) out.push([sq.x + dx, sq.z + dz]);
  for (const use of ['inn', 'chapel']) {
    const p = at(use);
    if (p) out.push([p.x + 2, p.z + 5]);
  }
  return out;
}

function marketSquare(plan, x, z, style) {
  for (let dz = -4; dz <= 5; dz++) for (let dx = -6; dx <= 6; dx++) plan.floor(x + dx, z + dz, 'stone_floor');
  well(plan, x, z - 1, style.roof);
  for (const [dx, dz] of [[-5, -3], [5, -3], [-5, 3], [5, 3]]) {
    plan.obj(x + dx, z + dz, placed('table'));
    plan.roof(x + dx, z + dz, style.roof + '_peak_0');
  }
  for (const [dx, dz] of [[-6, -4], [6, -4], [-6, 5], [6, 5]]) plan.obj(x + dx, z + dz, placed('lamp'));
  for (const [dx, dz] of [[-3, -4], [3, -4], [-1, -4], [1, -4]]) plan.obj(x + dx, z + dz, placed('planter'));
}

function wardSheet(under) {
  const sheet = new Plan();
  sheet.lay = () => {
    for (const [key, cell] of sheet.cells) {
      const [x, z] = key.split(',').map(Number);
      if (Math.max(Math.abs(x), Math.abs(z)) > 15) under.cells.set(key, cell);
    }
    return under;
  };
  return sheet;
}

function courtOffset(anchor, grid) {
  const local = anchor - grid * CELL;
  return Math.max(CLIFF_EDGE, Math.min(CELL - 1 - CLIFF_EDGE, local)) - local;
}

function grandGate(plan, cx, gateZ, style) {
  const { wall } = style, z0 = gateZ - 4, z1 = gateZ, SPRING = GATE_ROOMS - 1;
  const put = (x, z, l, t, extra, floor = null) => plan.put(cx + x, z, l, t ? placed(t, extra) : null, floor);
  for (let z = z0; z <= z1; z++) {
    const inner = z === z0, face = inner || z === z1, turn = inner ? { rotation: 3 } : undefined;
    const sides = (left, right) => (inner ? [right, left] : [left, right]);
    const [archL, archR] = sides(...(z === z1 - 1 ? ['portcullis_l', 'portcullis_r'] : ['great_arch_l', 'great_arch_r']));
    for (let x = -2; x <= 2; x++) for (let l = 0; l <= GATE; l++) {
      const jamb = Math.abs(x) === 2, rim = jamb || face;
      if (l === GATE) put(x, z, l, rim ? 'battlement' : null, undefined, rim ? null : 'stone_floor');
      else if (l < SPRING) put(x, z, l, jamb ? (face ? 'arch_pilaster' : wall) : null, turn, l ? null : 'stone_floor');
      else if (l === SPRING) put(x, z, l, jamb ? (face ? 'arch_pilaster_top' : wall) : x < 0 ? archL : x > 0 ? archR : z === z1 - 1 ? 'portcullis' : 'great_arch', turn);
      else if (rim) put(x, z, l, wall);
      else put(x, z, l, null, undefined, 'stone_floor');
    }
  }
  for (let l = SPRING + 2; l <= SPRING + 4; l++) {
    put(0, z1, l, 'window', { rotation: 1 });
    put(0, z0, l, 'window', { rotation: 3 });
  }
  ['corbel_wall', 'banner_wall', 'crest_wall', 'banner_wall_blue', 'corbel_wall'].forEach((t, i) => put(i - 2, z1, GATE - 1, t));
  ['corbel_wall', 'window', 'crest_wall', 'window', 'corbel_wall'].forEach((t, i) => put(i - 2, z0, GATE - 1, t, { rotation: 3 }));
  const tz = gateZ - 2;
  for (let z = tz - 1; z <= tz + 1; z++) for (let x = -1; x <= 1; x++) {
    if (!x && z === tz) continue;
    const mid = !x || z === tz, rotation = z === tz + 1 ? 1 : z === tz - 1 ? 3 : x < 0 ? 2 : 0;
    put(x, z, GATE, mid ? 'slit_window' : wall, mid ? { rotation } : undefined, 'stone_floor');
    put(x, z, GATE + 1, mid ? (z === tz + 1 ? 'rose_window' : 'slit_window') : wall, mid ? { rotation } : undefined, 'stone_floor');
  }
  plan.level(cx, tz, GATE + 1).floor = 'stone_floor';
  plan.level(cx, tz, GATE + 1).roof = spireId(style.spire, 1);
}

function outerWard(plan, court, style, shapeSpec) {
  const { dx: cx, dz: cz, gateOffsetZ } = court, { wall } = style;
  const floor = (x, z) => plan.floor(x, z, 'stone_floor');
  plan = wardSheet(plan);

  // Shaped outer curtain wall (`WALL = 132`) with opening left clean for the South Grand Gatehouse
  const skipSouthGate = (dx, dz) => Math.abs(dx) <= 2 && dz >= gateOffsetZ - 4 && dz <= gateOffsetZ + 2;
  shapedCurtain(plan, cx, cz, WALL, OUTER_WALL, wall, shapeSpec, skipSouthGate);

  const gateZ = cz + gateOffsetZ;
  grandGate(plan, cx, gateZ, style);

  const { square } = style;
  const gate = gateTowersAt(square, gateOffsetZ);
  for (const [dx, dz] of gate) {
    const x = cx + dx, z = cz + dz, doors = [[x, z - 3, 0]];
    for (let l = GATE_ROOMS; l < GATE; l++) doors.push([x - Math.sign(dx) * 3, z, l, true]);
    roundTower(plan, x, z, 3, GATE_TOWER, { wall, doors, fight: 'cannon', square });
    if (square) for (let l = GATE_ROOMS; l < GATE; l++) towerDoor(plan, x, z, cx + Math.sign(dx) * 2, z, l, true);
  }
  const bastions = court.outerTowers ?? outerBastionsFor(shapeSpec);
  for (const [dx, dz] of bastions) {
    const x = cx + dx, z = cz + dz;
    const inward = Math.abs(dx) >= Math.abs(dz) ? [x - Math.sign(dx) * 3, z, 0] : [x, z - Math.sign(dz) * 3, 0];
    roundTower(plan, x, z, 3, OUTER_TOWER, { wall, doors: [inward], fight: 'ballista', square });
  }
  for (const [dx, dz] of [...bastions, ...gate]) walkDoorsShaped(plan, cx + dx, cz + dz, 3, OUTER_WALL, square);
  plan = plan.lay();

  // Gate road, lanterns & broad approach steps
  for (let dx = -1; dx <= 1; dx++) for (let dz = -6; dz <= 4; dz++) floor(cx + dx, gateZ + dz);
  for (const dx of [-2, 2]) {
    plan.obj(cx + dx, gateZ + 1, placed('lantern'));
    plan.obj(cx + dx, gateZ - 5, placed('lantern'));
  }
  for (let dx = 1; dx <= FLIGHTS; dx++) for (let dz = 2; dz <= 4; dz++)
    plan.obj(cx + dx, gateZ + dz, placed('stone_steps', { rotation: 2 }));
  // a lantern every fifth step on the downhill side lights the climb to the gate
  for (let dx = 5; dx <= FLIGHTS; dx += 5) plan.obj(cx + dx, gateZ + 5, placed('lantern'));

  // Paved main boulevard connecting South Gate to the Inner Citadel + concentric ring avenue
  const streetZ = Math.min(26, gateZ - 8);
  for (let z = streetZ; z < gateZ - 4; z++) for (let w = -1; w <= 1; w++) floor(cx + w, z);
  for (let x = Math.min(0, cx); x <= Math.max(0, cx); x++) floor(x, streetZ);
  for (let z = 14; z <= streetZ; z++) for (let w = -1; w <= 1; w++) floor(w, z);
  // Concentric mid-city ring road around radius 56..58
  for (let dz = -60; dz <= 60; dz++) {
    for (let dx = -60; dx <= 60; dx++) {
      const dist = Math.hypot(dx, dz);
      if (dist >= 55.5 && dist <= 58.2 && insideShape(shapeSpec.shape, dx, dz, WALL - 8, shapeSpec)) {
        floor(cx + dx, cz + dz);
      }
    }
  }

  for (let i = 1; i <= court.innerFlights; i++) for (let x = -1; x <= 1; x++)
    plan.obj(x, 14 + i, placed('stone_steps', { rotation: 3 }));
  canals(plan, court, shapeSpec);

  const town = { base: wall, upper: 'timber_wall', roof: style.roof, floor: 'wood_floor', spire: style.spire };
  for (const { x, z, use } of wardPlots(court, shapeSpec)) {
    const roll = (n) => hash2(x * 3 + n, z * 7 - n, 451);
    if (use === 'square') {
      marketSquare(plan, x, z, town);
      continue;
    }
    // a canal through a plot takes the row it cuts; the other row still stands, its back to the water
    const frontCut = use === 'house' && canalCuts(court, shapeSpec, x - 8, z - 4, x + 8, z + 6);
    const backCut = use === 'house' && canalCuts(court, shapeSpec, x - 8, z - 11, x + 8, z - 4);
    if ((frontCut && backCut) || (use === 'field' && canalCuts(court, shapeSpec, x - 8, z - 11, x + 8, z + 6))) continue;
    if (use === 'field') {
      field(plan, x, z, () => 0.2, style.roof);
      plan.obj(x, z, placed('irrigator'));
      continue;
    }
    if (use === 'chapel') chapel(plan, { x0: x - 3, x1: x + 3, z0: z - 4, z1: z + 4, front: 's', style: town });
    else if (use === 'inn') inn(plan, { x0: x - 4, x1: x + 4, z0: z - 3, z1: z + 3, front: 's', style: town });
    else {
      if (!frontCut) townRow(plan, x, z, 's', town);
      if (!backCut) {
        townRow(plan, x, z, 'n', town);
        for (let path = -8; path <= 8; path++) if (!plan.at(x + path, z - 11).obj) floor(x + path, z - 11);
        plan.obj(x + 8, z - 11, placed('lantern'));
      }
      if (frontCut) continue;
    }
    for (let path = -8; path <= 8; path++) if (!plan.at(x + path, z + 5).obj) floor(x + path, z + 5);
    if (!plan.at(x, z + 4).obj) floor(x, z + 4);
    plan.obj(x - 8, z + 5, placed('lantern'));
    if (use !== 'house') for (const dx of [-6, 6]) if (!plan.at(x + dx, z).obj && !plan.at(x + dx, z).up) plan.obj(x + dx, z, { t: roll(7 + dx) < 0.5 ? 'tree_oak' : 'bush' });
  }
}

/**
 * Tests whether tile `(x, z)` lies inside a castle's shaped curtain wall (wall included).
 *
 * @param {Object} st - Castle settlement descriptor.
 * @param {number} x - World X.
 * @param {number} z - World Z.
 * @returns {boolean} True when `(x, z)` is inside the castle walls.
 */
export const withinWalls = (st, x, z) => {
  const dx = x - st.x - st.court.dx;
  const dz = z - st.z - st.court.dz;
  return insideShape(st.shape ?? 'box', dx, dz, WALL + 1, st.shapeSpec);
};

/**
 * Tests whether world tile `(x, z)` lies inside a settlement's (village or castle) exact shaped footprint.
 *
 * How: Checks bounding box first for O(1) rejection, then evaluates `insideShape()` against the
 * settlement's `shape` (`box`, `circle`, `octagon`, `hexagon`, `star`, `mountain_merge`), plus the
 * castle's south approach stairs corridor.
 * Why: Used by `Worldgen.settlementAt()` so every village and castle displays its true non-square
 * architectural silhouette in both 3D terrain and `BigMap`.
 * Benefits:
 * - Fast bounding-box early exit + exact shape boundary matching.
 *
 * @param {Object|null} st - Settlement descriptor.
 * @param {number} x - World tile X.
 * @param {number} z - World tile Z.
 * @returns {boolean} True when `(x, z)` belongs to settlement `st`.
 */
export function settlementCovers(st, x, z) {
  if (!st) return false;
  if (st.court) {
    const dx = x - st.x - st.court.dx;
    const dz = z - st.z - st.court.dz;
    const maxR = st.radius + 22;
    if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) return false;
    const gateZ = st.court.gateOffsetZ ?? WALL;
    // South Grand Gatehouse + Twin Cannon Bastion Pad + Cliffside Approach Stairs
    if (Math.abs(dx) <= 10 && dz >= gateZ - 8 && dz <= gateZ + 2) return true;
    if (dz >= gateZ && dz <= gateZ + 8 && dx >= -3 && dx <= FLIGHTS + 4) return true;
    return insideShape(st.shape ?? 'box', dx, dz, st.radius, st.shapeSpec);
  }
  const dx = x - st.x;
  const dz = z - st.z;
  const maxR = st.radius + 16;
  if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) return false;
  return insideShape(st.shape ?? 'box', dx, dz, st.radius + 1, st.shapeSpec);
}

/**
 * Lists every defensive weapon tower (`ballista` on outer bastions, `cannon` on the twin gate towers)
 * of a shaped 3× castle.
 *
 * @param {Object} st - Castle settlement descriptor.
 * @returns {Array<{ x: number, z: number, kind: string, rest: number, top: number }>}
 */
export function castleTowers(st) {
  const cx = st.x + st.court.dx, cz = st.z + st.court.dz;
  const at = (dx, dz, kind, top) => ({ x: cx + dx, z: cz + dz, kind, rest: Math.atan2(dx, dz), top });
  const bastions = st.court.outerTowers ?? outerBastionsFor(st.shapeSpec ?? { shape: 'box' });
  const gate = gateTowersAt(st.design.square, st.court.gateOffsetZ ?? WALL);
  return [
    ...bastions.map(([dx, dz]) => at(dx, dz, 'ballista', OUTER_TOWER)),
    ...gate.map(([dx, dz]) => at(dx, dz, 'cannon', GATE_TOWER)),
  ];
}

/**
 * Places archer watch posts along the shaped outer wall-walk and inner citadel wall-walk of a castle.
 *
 * How: Samples evenly distributed bare `stone_floor` walk cells from the castle's outer perimeter
 * (up to 28 posts) plus the 4 inner citadel walk posts, verifying clear 3-tile patrol footing.
 * Why: Supports every shape (`box`, `circle`, `octagon`, `hexagon`, `star`, `mountain_merge`)
 * instead of assuming straight wall edges at `±44`.
 * Benefits:
 * - Every shaped castle is manned by wall-walk archers around its entire perimeter.
 *
 * @param {Object} st - Castle settlement descriptor.
 * @returns {Array<{ x: number, z: number, ax: number, az: number, reach: number, ox: number, oz: number, level: number }>}
 */
export function castleWallPosts(st) {
  const cells = st.cells, out = [];
  const walk = (x, z, level) => {
    const c = cells.get(Math.floor(x) + ',' + Math.floor(z))?.up?.[level];
    return (c?.floor === 'stone_floor' || c?.floor === 'paving') && !c.obj;
  };
  const post = (x, z, ox, oz, reach, level) => {
    const ax = oz ? 1 : 0, az = ox ? 1 : 0;
    let r = reach;
    while (r > 0 && ![-r, 0, r].every((t) => walk(x + ax * t, z + az * t, level))) r = r > 1 ? 1 : 0;
    if (!walk(x, z, level)) return false;
    out.push({ x: st.x + x, z: st.z + z, ax, az, reach: r, ox, oz, level });
    return true;
  };
  const { dx: cx, dz: cz } = st.court;
  const { walk: walkCells } = shapePerimeter(st.shape ?? 'box', WALL, st.shapeSpec ?? { shape: 'box' });
  const clearWalk = walkCells.filter((w) => walk(cx + w.dx + 0.5, cz + w.dz + 0.5, OUTER_WALL));
  const wantOuter = Math.min(28, clearWalk.length);
  for (let k = 0; k < wantOuter; k++) {
    const w = clearWalk[Math.floor((k * clearWalk.length) / wantOuter)];
    const x = cx + w.dx + 0.5, z = cz + w.dz + 0.5;
    const ox = Math.abs(w.dx) >= Math.abs(w.dz) ? (w.dx >= 0 ? 1 : -1) : 0;
    const oz = ox === 0 ? (w.dz >= 0 ? 1 : -1) : 0;
    post(x, z, ox, oz, 2, OUTER_WALL);
  }
  for (const [x, z, ox, oz, reach] of [[-6, -12, 0, -1, 2], [8, 12, 0, 1, 1], [12, 6, 1, 0, 2], [-12, -6, -1, 0, 2]]) {
    post(x + 0.5, z + 0.5, ox, oz, reach, INNER_WALL);
  }
  return out;
}

/**
 * Computes ground elevation for any tile inside a castle (including cliff plateaus and
 * `'mountain_merge'` terraced mountainside integration).
 *
 * @param {Object} st - Castle settlement descriptor.
 * @param {number} x - World tile X.
 * @param {number} z - World tile Z.
 * @param {number} naturalHeight - Natural terrain elevation.
 * @returns {number} Ground elevation in tiles.
 */
export function castleGround(st, x, z, naturalHeight) {
  const localX = x - st.x, localZ = z - st.z;
  const dx = localX - st.court.dx, dz = localZ - st.court.dz;
  const shape = st.shape ?? 'box';
  const shapeSpec = st.shapeSpec ?? { shape };
  const gateOffsetZ = st.court.gateOffsetZ ?? WALL;
  const outer = st.h - st.court.innerFlights * FLIGHT_HEIGHT;

  if (dz >= gateOffsetZ + 2 && dz <= gateOffsetZ + 7 && dx >= -1 && dx <= FLIGHTS + 3) {
    return outer - Math.min(FLIGHTS, Math.max(0, dx)) * FLIGHT_HEIGHT;
  }
  // Keep the South Grand Gatehouse & Twin Cannon Bastion Pad level at `outer` on EVERY shape (including narrow star tips!)
  if (Math.abs(dx) <= 10 && dz >= gateOffsetZ - 8 && dz <= gateOffsetZ + 2) {
    return outer;
  }

  // Mountain-Merged Castle: organically integrates terraced city tiers into the real mountainside,
  // while keeping the central citadel core and south grand gatehouse + cannon towers flat and walkable!
  if (shape === 'mountain_merge') {
    const innerDist = Math.max(Math.abs(localX), Math.abs(localZ)) - 14;
    if (innerDist <= 0) return st.h;
    const distNorm = shapeMetric('mountain_merge', dx, dz, WALL, shapeSpec);
    return mountainTerraceHeight(outer, naturalHeight, distNorm);
  }

  const metric = shapeMetric(shape, dx, dz, WALL, shapeSpec);
  const ring = metric * WALL;
  const grain = hash2(x >> 1, z >> 1, 912);
  if (ring <= WALL + 1) {
    const distance = Math.max(Math.abs(localX), Math.abs(localZ)) - 14;
    if (distance <= 0) return st.h;
    if (distance > st.court.innerFlights) return outer;
    if (Math.abs(localX) <= 1 && localZ > 14) return st.h - distance * FLIGHT_HEIGHT;
    return Math.max(outer, st.h - Math.round((distance + grain) * FLIGHT_HEIGHT * 2) / 2);
  }
  const fraction = Math.max(0, (CLIFF_EDGE - ring + grain - 0.5) / (CLIFF_EDGE - WALL));
  return Math.round((naturalHeight + (outer - naturalHeight) * fraction) * 2) / 2;
}

/**
 * Computes ground elevation for any settlement tile (village or castle), seamlessly terracing
 * `'mountain_merge'` villages into mountain slopes while keeping standard villages level.
 *
 * @param {Object} st - Settlement descriptor.
 * @param {number} x - World tile X.
 * @param {number} z - World tile Z.
 * @param {number} naturalHeight - Natural terrain elevation.
 * @returns {number} Ground elevation in tiles.
 */
export function settlementGround(st, x, z, naturalHeight) {
  if (st.court) return castleGround(st, x, z, naturalHeight);
  if (st.shape === 'mountain_merge') {
    const distNorm = shapeMetric('mountain_merge', x - st.x, z - st.z, st.radius, st.shapeSpec);
    return mountainTerraceHeight(st.h, naturalHeight, distNorm);
  }
  return st.h;
}

/**
 * Deterministically plans a 3× shaped Village or Castle-City for grid square `(cellX, cellZ)`.
 *
 * How: Uses seeded rolls on the `CELL = 448` grid to pick `'village'` (45%) or `'castle'` (20%),
 * selects a random architectural shape (`box`, `circle`, `octagon`, `hexagon`, `star`, `mountain_merge`)
 * via `pickSettlementShape`, and allows `'mountain_merge'` settlements to build directly into
 * highland/mountain terrain (`slope <= 14`) while non-mountain shapes favor flatter ground.
 * Why: Populates every continent with varied 3× grand settlements, including authentic mountain-merged
 * highland citadels and towns.
 * Benefits:
 * - Pure deterministic generation from `(seed, cellX, cellZ)`.
 * - Lazy blueprint materialization keeps map panning and world startup ultra-fast.
 *
 * @param {number} seed - World seed.
 * @param {number} cellX - Grid cell X.
 * @param {number} cellZ - Grid cell Z.
 * @param {(x: number, z: number) => Object} natural - Untouched terrain sampler.
 * @returns {Object|null} Settlement descriptor or `null`.
 */
export function planSettlement(seed, cellX, cellZ, natural) {
  const roll = hash2(cellX, cellZ, seed + 301);
  const kind = roll < 0.45 ? 'village' : roll < 0.65 ? 'castle' : null;
  if (!kind) return null;
  // A square of coast and islands often has no room at its first spot: a few more are tried in turn.
  for (let k = 0; k < SPOT_TRIES; k++) {
    const st = settleAt(seed, cellX, cellZ, natural, kind, k);
    if (st) return st;
  }
  return null;
}

const SPOT_TRIES = 4; // spots a settlement square tries before it is left empty

// The settlement of one square at its k-th spot, or null where the ground there will not take it.
function settleAt(seed, cellX, cellZ, natural, kind, k) {
  const span = CELL - MARGIN * 2;
  const x = cellX * CELL + MARGIN + Math.floor(hash2(cellX, cellZ, seed + 302 + k * 11) * span);
  const z = cellZ * CELL + MARGIN + Math.floor(hash2(cellX, cellZ, seed + 303 + k * 11) * span);
  if (Math.hypot(x, z) < 120) return null;
  const here = natural(x, z);
  if (here.water || here.shore || here.lava || here.frost > 0 || here.heat > 0 || here.land) return null;

  // Measure local relief to detect mountain slopes for mountain_merge cities, and verify the
  // full 3× settlement footprint clears water, lava, and rugged landforms (plateaus, mesas, islands)
  const sampleR = kind === 'village' ? 28 : 36;
  const fullR = kind === 'village' ? VILLAGE_R : CLIFF_EDGE + 8;
  let maxSlope = 0;
  let anyHazard = false;
  for (const [dx, dz] of [[-sampleR, -sampleR], [sampleR, -sampleR], [-sampleR, sampleR], [sampleR, sampleR], [0, -sampleR], [0, sampleR], [-sampleR, 0], [sampleR, 0]]) {
    const t = natural(x + dx, z + dz);
    if (t.water || t.lava || t.land) { anyHazard = true; break; }
    maxSlope = Math.max(maxSlope, Math.abs(t.h - here.h));
  }
  if (!anyHazard) {
    for (const r of [Math.round(fullR * 0.55), fullR]) {
      for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
        const t = natural(x + dx, z + dz);
        if (t.land || t.lava) { anyHazard = true; break; }
      }
      if (anyHazard) break;
    }
  }
  if (anyHazard) return null;

  const shapeSpec = pickSettlementShape(seed, cellX, cellZ, {
    biome: here.biome,
    slope: maxSlope,
    salt: kind === 'castle' ? 307 : 309,
  });
  const isMountainMerge = shapeSpec.shape === 'mountain_merge';
  const okBiome = isMountainMerge
    ? (LOWLAND.has(here.biome) || HIGHLAND.has(here.biome))
    : kind === 'village'
      ? LOWLAND.has(here.biome)
      : (LOWLAND.has(here.biome) || (here.biome === 'mountain' && here.h < 12));
  if (!okBiome) return null;

  const maxAllowedSlope = isMountainMerge ? 18 : 4.5;
  if (maxSlope > maxAllowedSlope) return null;

  let n = 0;
  const rand = () => hash2(cellX * 7 + n, cellZ * 13 - n++, seed + 310);
  const st = {
    kind,
    x,
    z,
    h: Math.max(0, Math.round(here.h * 2) / 2),
    name: placeNameFor(kind, seed, cellX, cellZ),
    key: cellX + ',' + cellZ,
    shape: shapeSpec.shape,
    shapeLabel: SHAPE_LABELS[shapeSpec.shape],
    shapeSpec,
  };

  if (kind === 'village') {
    let plan;
    const drawn = () => (plan ??= village(rand, shapeSpec, here.biome));
    return { ...st, biome: here.biome, radius: VILLAGE_R, get cells() { return drawn().cells; }, get spots() { return drawn().spots; }, get remade() { return drawn().remade; }, get houseTypes() { return drawn().types; } };
  }

  const gateOffsetZ = shapeAxisRadius(shapeSpec.shape, WALL, 0, 1, shapeSpec);
  const outerTowers = outerBastionsFor(shapeSpec, gateOffsetZ);
  const court = {
    dx: courtOffset(x, cellX),
    dz: courtOffset(z, cellZ),
    gateOffsetZ,
    outerTowers,
  };
  court.innerFlights = Math.min(6, Math.max(0, gateOffsetZ - Math.max(Math.abs(court.dx), Math.abs(court.dz)) - 22));
  const foot = { x: x + court.dx + FLIGHTS + 1, z: z + court.dz + gateOffsetZ + 4 };
  const base = Math.max(0, natural(foot.x, foot.z + 2).h);
  let cells;
  const design = castleDesign(seed, cellX, cellZ);
  return {
    ...st,
    court,
    foot,
    design,
    wallRadius: WALL,
    town: wardTownsfolk(court, shapeSpec),
    h: isMountainMerge ? st.h : base + (FLIGHTS + court.innerFlights) * FLIGHT_HEIGHT,
    radius: CLIFF_EDGE,
    spots: [[-2, 9], [2, 9], [0, 0]],
    get cells() { return cells ??= castle(rand, court, design, shapeSpec); },
  };
}
