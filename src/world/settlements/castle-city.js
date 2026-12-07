// Plans castle cities, their keeps, wards, canals and defenses.
import { hash2 } from '../../core/noise.js';
import { Plan } from './plan.js';
import { StructureGenerator } from './structure-generator.js';
import { StairLayout } from './stair-layout.js';
import { spireId } from './castle-roofs.js';
import { placed, facing, roofOver, roundTower, towerDoor, walkDoorsShaped, curtain, shapedCurtain, timberHouse, field, well, inn, chapel, marketSquare, GUILD_BOARD } from './building-kit.js';
import { insideShape, shapeMetric, shapePerimeter, shapeBastions, shapeAxisRadius, mountainTerraceHeight } from './settlement-shapes.js';

/** 3× expanded castle outer curtain wall radius (was 45 -> now 132, 265×265 walled city). */
export const CASTLE_WALL = 132;
/** 3× expanded castle cliff apron radius (was 50 -> now 138). */
export const CASTLE_CLIFF_EDGE = 138;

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

// ---- keeps: the heart of the citadel, in three designs ----
export const CASTLE_LOOKOUT = { palace: [0, -7, GREAT_TOWER * 2], donjon: [0, -7, 18 * 2], hall: [5, -3, 17 * 2] };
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
  plan.up(x, z, l / 2).obj = placed('chart_table');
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
    const K = { x0: -6, x1: 6, z0: -10, z1: -2 }, TOP = 13, TURRET = 16, WATCH = CASTLE_LOOKOUT.donjon[2] / 2;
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
    const K = { x0: -5, x1: 5, z0: -10, z1: -2 }, TOP = 8, TOWER = CASTLE_LOOKOUT.hall[2] / 2;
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

export class CastleCityGenerator extends StructureGenerator {
  static storeyHeight = 2;

  static layout(plan, rand, court, design, shapeSpec) {
    const style = CASTLE_STYLES[(rand() * CASTLE_STYLES.length) | 0];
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
   }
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

function courtOffset(anchor, grid, cellSize) {
  const local = anchor - grid * cellSize;
  return Math.max(CLIFF_EDGE, Math.min(cellSize - 1 - CLIFF_EDGE, local)) - local;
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
  StairLayout.outdoor(plan, { x: cx + FLIGHTS, z: gateZ + 3, length: FLIGHTS, halfWidth: 1, rotation: 2, type: 'stone_steps' });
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

  StairLayout.outdoor(plan, { x: 0, z: 14 + court.innerFlights, length: court.innerFlights, halfWidth: 1, rotation: 3, type: 'stone_steps' });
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
    ...bastions.map(([dx, dz]) => at(dx, dz, 'ballista', OUTER_TOWER * 2)),
    ...gate.map(([dx, dz]) => at(dx, dz, 'cannon', GATE_TOWER * 2)),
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
  const outerLevel = OUTER_WALL * 2, innerLevel = INNER_WALL * 2;
  const { walk: walkCells } = shapePerimeter(st.shape ?? 'box', WALL, st.shapeSpec ?? { shape: 'box' });
  const clearWalk = walkCells.filter((w) => walk(cx + w.dx + 0.5, cz + w.dz + 0.5, outerLevel));
  const wantOuter = Math.min(28, clearWalk.length);
  for (let k = 0; k < wantOuter; k++) {
    const w = clearWalk[Math.floor((k * clearWalk.length) / wantOuter)];
    const x = cx + w.dx + 0.5, z = cz + w.dz + 0.5;
    const ox = Math.abs(w.dx) >= Math.abs(w.dz) ? (w.dx >= 0 ? 1 : -1) : 0;
    const oz = ox === 0 ? (w.dz >= 0 ? 1 : -1) : 0;
    post(x, z, ox, oz, 2, outerLevel);
  }
  for (const [x, z, ox, oz, reach] of [[-6, -12, 0, -1, 2], [8, 12, 0, 1, 1], [12, 6, 1, 0, 2], [-12, -6, -1, 0, 2]]) {
    post(x + 0.5, z + 0.5, ox, oz, reach, innerLevel);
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

export function castleCovers(st, x, z) {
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

export function castleDescriptor(st, seed, cellX, cellZ, natural, rand, cellSize) {
  const { x, z, shapeSpec } = st;
  const isMountainMerge = shapeSpec.shape === 'mountain_merge';
  const gateOffsetZ = shapeAxisRadius(shapeSpec.shape, WALL, 0, 1, shapeSpec);
  const outerTowers = outerBastionsFor(shapeSpec, gateOffsetZ);
  const court = {
    dx: courtOffset(x, cellX, cellSize),
    dz: courtOffset(z, cellZ, cellSize),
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
    get cells() { return cells ??= CastleCityGenerator.generate(rand, court, design, shapeSpec).cells; },
  };
}
