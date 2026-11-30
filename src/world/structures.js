import { turnedRoof, spireId, ROOF_TOP } from './castle-roofs.js';
import { hash2 } from '../core/noise.js';

// Settlements that the world generator scatters over the land: villages and castles.
// Each is planned on a flat square around its anchor tile and described as cells of
// { obj, floor, roof } keyed "dx,dz" from that anchor. Everything is decided from the world seed,
// so the same world always has the same places, and nothing here is saved.
export const CELL = 192; // one possible settlement per square of this many tiles
const MARGIN = 20; // anchors keep this far inside their square, so a settlement never crosses into the next
const LOWLAND = new Set(['meadow', 'autumn', 'blossom', 'pine', 'sand']);
const VILLAGE_NAMES = ['Alderwick', 'Bramblecote', 'Cinderford', 'Dapplemere', 'Elmhollow', 'Fernbridge', 'Gorsefield', 'Hazelbank', 'Ivystead', 'Juniper Rest', 'Kestrel Green', 'Larkmoor'];
const CASTLE_NAMES = ['Ashen Keep', 'Brackenhold', 'Coldwatch', 'Dunmere Keep', 'Emberwatch', 'Fallowgard', 'Greyharrow', 'Hollowmere'];

// A village fills the square this many tiles out from its middle: no further, or it would cross
// into the next square of the grid (see MARGIN).
const VILLAGE_R = 19;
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
// How high a castle stands, in storeys (each as tall as a person). The outer gatehouse sets the
// scale: its teeth stand on storey GATE, fifteen tiles up.
const OUTER_WALL = 6, OUTER_TOWER = 10, GATE = 10, GATE_TOWER = 12;
const GATE_ROOMS = 4; // the first storey of the gatehouse's rooms, over its arch
const INNER_WALL = 7, INNER_TOWER = 11, KEEP = 8, KEEP_TURRET = 10, GREAT_TOWER = 16;

const placed = (t, extra = {}) => ({ t, placed: true, ...extra });

// A plan being drawn: cells are made on demand.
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
  // the cell of a storey above the ground, made on demand
  up(x, z, level) {
    const c = this.at(x, z);
    c.up ??= {};
    return (c.up[level] ??= { obj: null, floor: null, roof: null });
  }
  // one storey of a cell: the ground (level 0) or one above it
  level(x, z, l) { return l ? this.up(x, z, l) : this.at(x, z); }
  // one storey of a cell drawn afresh: whatever an earlier part of the plan put there goes
  put(x, z, l, obj = null, floor = null, roof = null) {
    const c = this.level(x, z, l);
    c.obj = obj;
    c.floor = floor;
    c.roof = roof;
  }
}

// The rotation a placed piece keeps for the way it faces: 0 +x, 1 +z, 2 -x, 3 -z.
const facing = (dx, dz) => (Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 0 : 2) : (dz > 0 ? 1 : 3));

// A roof over the rectangle x0..x1, z0..z1 on storey `level`, from one material's courses. With a
// ridge ('x' or 'z') it is a gable roof sloping up from the two sides along that ridge, so its ends
// stand as gables; without one it is a hip roof sloping in from all four sides.
function roofOver(plan, x0, x1, z0, z1, level, mat, ridge = null) {
  const alongX = ridge ? ridge === 'x' : x1 - x0 >= z1 - z0;
  const maxX = Math.floor((x1 - x0) / 2), maxZ = Math.floor((z1 - z0) / 2);
  const oddX = (x1 - x0) % 2 === 0, oddZ = (z1 - z0) % 2 === 0; // a middle column, a middle row
  const id = (shape, tier, turn) => turnedRoof(mat + '_' + shape + '_' + Math.min(tier, shape === 'slope' || shape === 'corner' ? ROOF_TOP - 1 : ROOF_TOP), turn);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ex = Math.min(x - x0, x1 - x), ez = Math.min(z - z0, z1 - z);
    const west = x - x0 < x1 - x, north = z - z0 < z1 - z;
    // climbing toward the middle across z (a ridge along x), or across x
    const acrossZ = (t) => (oddZ && t === maxZ ? id('ridge', t, 0) : id('slope', t, north ? 0 : 2));
    const acrossX = (t) => (oddX && t === maxX ? id('ridge', t, 1) : id('slope', t, west ? 1 : 3));
    let piece;
    if (ridge) piece = alongX ? acrossZ(ez) : acrossX(ex);
    else if (ez < ex) piece = acrossZ(ez);
    else if (ex < ez) piece = acrossX(ex);
    else if (oddX && oddZ && ex === maxX && ez === maxZ) piece = id('peak', ex, 0);
    else if (alongX && oddZ && ez === maxZ) piece = id('ridge', ez, 0); // where the ridge ends
    else if (!alongX && oddX && ex === maxX) piece = id('ridge', ex, 1);
    else piece = id('corner', ex, north ? (west ? 0 : 3) : (west ? 1 : 2));
    plan.level(x, z, level).roof = piece;
  }
}

// Every cell of a tower `r` tiles from its middle to its wall (1 is three across), and whether it is
// part of the wall. A round tower's cells lie within a circle; a square one fills the square.
function circle(cx, cz, r, square = false) {
  const out = [];
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const d = square ? Math.max(Math.abs(dx), Math.abs(dz)) : Math.hypot(dx, dz);
    if (d <= r + 0.5) out.push({ x: cx + dx, z: cz + dz, dx, dz, ring: d > r - 0.5 });
  }
  return out;
}

// A tower from the ground to storey `top`: round under a cone, or (`square`, with the courses of
// `roof`) square under a pyramid. Arrow loops look out every third storey and windows from the top
// one. Inside, a stair climbs each storey, zigzagging across the middle so the landing of one flight
// is where the walk to the next begins. `doors`: [x, z, level, open]. A tower that fights (`fight`:
// 'ballista' or 'cannon') has no roof: its top storey is open behind battlements, with the weapon's
// mount in the middle.
export function roundTower(plan, cx, cz, r, top, { wall, spire, doors = [], fight = null, square = false, roof = 'castle' }) {
  const cells = circle(cx, cz, r, square);
  for (let l = 0; l <= top; l++) {
    for (const c of cells) {
      if (!c.ring) {
        plan.put(c.x, c.z, l, null, l ? 'wood_floor' : 'stone_floor');
        continue;
      }
      const look = !c.dx || !c.dz ? (l === top ? 'window' : l % 3 === 2 ? 'slit_window' : null) : null;
      const piece = fight && l === top ? placed('battlement') : look ? placed(look, { rotation: facing(c.dx, c.dz) }) : placed(wall);
      plan.put(c.x, c.z, l, piece, l ? null : 'stone_floor');
    }
  }
  if (fight) {
    plan.level(cx, cz, top).obj = placed(fight + '_mount');
    plan.level(cx + 1, cz + 1, top).obj = placed('lamp');
  } else if (square) roofOver(plan, cx - r, cx + r, cz - r, cz + r, top, roof);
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

// Doors from a tower out onto a curtain's walk, standing open so the walk runs on through: wherever a
// cell of the tower's wall lies on the walk (`ring` tiles out from the curtain's middle at ccx, ccz)
// with the walk carrying on beyond it.
function walkDoors(plan, cx, cz, r, ccx, ccz, ring, level, square = false) {
  for (const c of circle(cx, cz, r, square)) {
    const ax = Math.abs(c.x - ccx), az = Math.abs(c.z - ccz);
    if (!c.ring || Math.max(ax, az) !== ring || ax === az) continue;
    const out = Math.abs(c.dx) > Math.abs(c.dz) ? [Math.sign(c.dx), 0] : [0, Math.sign(c.dz)];
    const beyond = plan.level(c.x + out[0], c.z + out[1], level);
    if (beyond.floor && !beyond.obj) towerDoor(plan, cx, cz, c.x, c.z, level, true);
  }
}

// A curtain wall round the square `ring` tiles out from (cx, cz): `height` storeys of wall with
// teeth on top, arrow loops in the storey under them, and a walk behind on the storey of the teeth.
function curtain(plan, cx, cz, ring, height, wall) {
  for (let i = -ring; i <= ring; i++) {
    for (const [dx, dz] of [[i, -ring], [i, ring], [-ring, i], [ring, i]]) {
      const x = cx + dx, z = cz + dz;
      for (let l = 0; l < height; l++) {
        const loop = l === height - 1 && Math.abs(i) % 6 === 3 && Math.abs(i) < ring;
        plan.put(x, z, l, loop ? placed('slit_window', { rotation: facing(dx === i ? 0 : dx, dz === i ? 0 : dz) }) : placed(wall), l ? null : 'stone_floor');
      }
      plan.put(x, z, height, placed('battlement'));
    }
    if (Math.abs(i) < ring) for (const [dx, dz] of [[i, 1 - ring], [i, ring - 1], [1 - ring, i], [ring - 1, i]]) plan.level(cx + dx, cz + dz, height).floor = 'stone_floor';
  }
}

// A timber-framed house: a stone storey at the street, timber storeys over it, and a steep roof
// whose eaves overhang its long sides. `front` is the side its door is on: 'n' (-z), 's' (+z),
// 'e' (+x) or 'w' (-x). It is drawn in its own frame: u along the front, v from the back (0) to
// the front (d - 1). The roof's ridge runs along the front, or with `gableFront` from front to back.
// chimney: a stone stack up the outside of one gable end, above the ridge. porch: a little roof over
// the door. hollow: one tall room inside, with no upper floors, stairs or flower boxes.
export function timberHouse(plan, { x0, x1, z0, z1, front, storeys, style, gableFront = false, furnish = true, chimney = false, porch = false, hollow = false }) {
  const across = front === 'n' || front === 's';
  const w = (across ? x1 - x0 : z1 - z0) + 1, d = (across ? z1 - z0 : x1 - x0) + 1;
  const at = { s: (u, v) => [x0 + u, z0 + v], n: (u, v) => [x1 - u, z1 - v], e: (u, v) => [x0 + v, z1 - u], w: (u, v) => [x1 - v, z0 + u] }[front];
  const dirU = { s: [1, 0], n: [-1, 0], e: [0, -1], w: [0, 1] }[front], dirV = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0] }[front];
  const back = [-dirV[0], -dirV[1]], left = [-dirU[0], -dirU[1]];
  const cell = (u, v, l) => plan.level(...at(u, v), l);
  const top = storeys - 1, mid = (w - 1) >> 1;
  for (let l = 0; l <= top; l++) for (let v = 0; v < d; v++) for (let u = 0; u < w; u++) {
    const [x, z] = at(u, v), edgeU = u === 0 || u === w - 1, edgeV = v === 0 || v === d - 1;
    if (!edgeU && !edgeV) {
      plan.put(x, z, l, null, !l ? style.floor : hollow ? null : 'wood_floor');
      continue;
    }
    const along = edgeV ? u : v, span = edgeV ? w : d;
    // windows in every other bay upstairs; at the street, either side of the door and near the front of each side
    const bay = !(edgeU && edgeV) && (l ? along % 2 === 1 && along < span - 1 : (v === d - 1 && Math.abs(u - mid) === 2) || (edgeU && v === d - 3));
    const out = edgeV ? (v ? dirV : back) : (u ? dirU : left);
    plan.put(x, z, l, placed(bay ? 'window' : l ? style.upper : style.base, bay ? { rotation: facing(...out) } : {}), l ? null : style.floor);
    // a flower box under each window of the first storey up on the front
    if (bay && l === 1 && v === d - 1 && !hollow && !(porch && u === mid)) cell(u, d, 1).obj = placed('planter', { rotation: facing(...dirV) });
  }
  cell(mid, d - 1, 0).obj = placed('door', { open: false, rotation: dirU[0] ? 0 : 1 });
  // stairs up the back of the house, then along it
  if (storeys > 1 && !hollow) {
    cell(1, 2, 0).obj = placed('stairs', { rotation: facing(...back) });
    cell(1, 2, 1).floor = null;
  }
  if (storeys > 2 && !hollow) {
    cell(2, 1, 1).obj = placed('stairs', { rotation: facing(...dirU) });
    cell(2, 1, 2).floor = null;
  }
  if (furnish) {
    const put = (u, v, l, t) => { if (l <= top) cell(u, v, l).obj = placed(t, { rotation: facing(...left) }); };
    put(w - 2, 1, 0, 'bed'); // a bed downstairs too: villagers going home at night keep to the ground floor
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
  const [ax, az] = gableFront ? at(-1, 0) : at(0, -1), [bx, bz] = gableFront ? at(w, d - 1) : at(w - 1, d);
  const ridgeAxis = (gableFront ? dirV : dirU)[0] ? 'x' : 'z';
  roofOver(plan, Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz), top, style.roof, ridgeAxis);
  if (porch) cell(mid, d, 0).roof = style.roof + '_peak_0';
  if (chimney) {
    // up the gable end, outside the house, to stand a storey clear of the ridge
    const [cu, cv] = gableFront ? [mid, -1] : [-1, d >> 1], span = (gableFront ? w : d) + 2;
    for (let l = 0; l <= top + Math.ceil((Math.floor((span - 1) / 2) + 1.5) / STOREY_TILES); l++) {
      const c = cell(cu, cv, l);
      c.obj = placed('stone_wall');
      if (!l) c.floor = 'stone_floor';
    }
  }
  return { door: at(mid, d - 1), cell, at, dirV, w, d };
}
const STOREY_TILES = 1.5; // how tall a storey is, for counting a chimney's height

// A chapel: a stone nave three storeys tall inside, under a steep roof, with a rose window over its
// door and tall windows down its sides, a round bell tower under a spire at its front corner, and
// pews before an altar.
function chapel(plan, { x0, x1, z0, z1, front, style }) {
  const stone = { ...style, upper: style.base, floor: 'stone_floor' };
  const h = timberHouse(plan, { x0, x1, z0, z1, front, storeys: 3, style: stone, gableFront: true, furnish: false, hollow: true });
  const mid = (h.w - 1) >> 1, put = (u, v, l, t, extra) => { h.cell(u, v, l).obj = placed(t, extra); };
  put(mid, h.d - 1, 2, 'rose_window', { rotation: facing(...h.dirV) });
  put(mid, 1, 0, 'table');
  for (const u of [mid - 1, mid + 1]) put(u, 1, 0, 'lantern');
  for (let v = 3; v <= h.d - 3; v += 2) for (const u of [1, 2, h.w - 3, h.w - 2]) put(u, v, 0, 'chair', { rotation: facing(...h.dirV.map((n) => -n)) });
  const [tx, tz] = h.at(0, h.d - 1);
  roundTower(plan, tx, tz, 1, 6, { wall: style.base, spire: spireId(style.spire, 1) });
}

// The Adventurers' Guild's hall: a broad three-storey house on the north-east corner of the square,
// its banners either side of the door, the board out front, and the guild master at a desk inside
// facing the door, the guild's records on the shelves behind. A meeting room above, beds over that.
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

// The village inn: a three-storey house with its sign hung beside the door and lanterns either side.
function inn(plan, { x0, x1, z0, z1, front, style }) {
  const h = timberHouse(plan, { x0, x1, z0, z1, front, storeys: 3, style, gableFront: true, chimney: true, porch: true });
  const mid = (h.w - 1) >> 1;
  h.cell(mid - 2, h.d - 1, 0).obj = placed('banner_wall', { rotation: facing(...h.dirV) });
  for (const u of [mid - 1, mid + 1]) {
    const c = h.cell(u, h.d, 0);
    if (!c.obj) c.obj = placed('lantern');
  }
}

// A barn: plank walls two storeys tall around one room, under a great roof, its wide gate to the lane.
function barn(plan, { x0, x1, z0, z1, front, style }) {
  const plank = { ...style, base: 'wood_wall', upper: 'wood_wall', floor: 'wood_floor' };
  const h = timberHouse(plan, { x0, x1, z0, z1, front, storeys: 2, style: plank, gableFront: true, furnish: false, hollow: true });
  const mid = (h.w - 1) >> 1;
  h.cell(mid, h.d - 1, 0).obj = placed('gate');
  for (const [u, v, t] of [[1, 1, 'chest'], [h.w - 2, 1, 'workbench'], [1, h.d - 2, 'cabinet'], [h.w - 2, 2, 'chest']]) h.cell(u, v, 0).obj = placed(t);
}

// A fenced field of ripe crops with a gate toward the street.
export function field(plan, cx, cz, rand) {
  const toStreet = cz > 0 ? -1 : 1, crop = rand() < 0.5 ? ['wheat', 3] : rand() < 0.5 ? ['turnip', 2] : ['pumpkin', 5];
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -3; dx <= 3; dx++) {
      const x = cx + dx, z = cz + dz, edge = Math.abs(dx) === 3 || Math.abs(dz) === 2;
      if (edge) plan.obj(x, z, placed(dx === 0 && dz === toStreet * 2 ? 'gate' : 'fence'));
      else plan.obj(x, z, { t: 'soil', placed: true, wet: false, crop: crop[1], species: crop[0] });
    }
  }
}

// Where each kind of settlement keeps the Adventurers' Guild's board (see game/guild.js): in a castle,
// in its smithy by the guild master; in a village, at the door of its guild hall on the square.
export const GUILD_BOARD = { castle: [6, 7], village: [9, -2] };
// Where a village's guild master keeps the desk, inside the hall facing its door.
export const VILLAGE_GUILD_MASTER = [11, -5];

// A well under a little pointed roof on four stone posts.
function well(plan, cx, cz, roof) {
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    plan.floor(cx + dx, cz + dz, 'stone_floor');
    if (dx && dz) plan.obj(cx + dx, cz + dz, placed('stone_pier'));
  }
  plan.obj(cx, cz, placed('irrigator'));
  roofOver(plan, cx - 1, cx + 1, cz - 1, cz + 1, 0, roof);
}

const TREES = ['tree_oak', 'tree_pink', 'tree_yellow', 'tree_oak', 'tree_red'];

// A village: a paved square with its hearth, a well and market stalls, two streets crossing there,
// and in each quarter between them two timber houses, a garden, and one of a round tower, a field
// or an orchard behind.
function village(rand) {
  const plan = new Plan(), style = VILLAGE_STYLES[(rand() * VILLAGE_STYLES.length) | 0];
  for (let z = -5; z <= 5; z++) for (let x = -5; x <= 5; x++) plan.floor(x, z, 'stone_floor');
  for (let i = -VILLAGE_R; i <= VILLAGE_R; i++) for (let j = -1; j <= 1; j++) {
    plan.floor(i, j, 'stone_floor');
    plan.floor(j, i, 'stone_floor');
  }
  plan.obj(0, 0, placed('campfire')); // the village hearth: warmth and cooking (it does not keep creatures off: see Game.nearCampfire)
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) plan.obj(x, z, placed('lamp'));
  plan.obj(3, 1, placed('workbench'));
  well(plan, -3, -3, style.roof);
  // market stalls either side of the south street, out of the way of anyone crossing the square
  for (const x of [-2, 2]) {
    plan.obj(x, 5, placed('table'));
    plan.roof(x, 5, style.roof + '_peak_0');
  }
  for (const d of [8, 15]) for (const s of [-1, 1]) {
    plan.obj(2 * s, d * s, placed('lantern'));
    plan.obj(-d * s, 2 * s, placed('lantern'));
  }
  // one quarter keeps the chapel, the one across from it the inn; behind the others a round tower, a
  // field, an orchard or a barn
  const first = (rand() * 4) | 0, chapelQ = first, innQ = (first + 2) % 4;
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], q) => {
    const box = (u0, u1, v0, v1) => ({ x0: Math.min(sx * u0, sx * u1), x1: Math.max(sx * u0, sx * u1), z0: Math.min(sz * v0, sz * v1), z1: Math.max(sz * v0, sz * v1) });
    const wide = rand() < 0.5, long = rand() < 0.5;
    // each house in the village's own manner, but no two quite alike
    const home = (extra) => ({ style: { ...style, upper: rand() < 0.3 ? 'wood_wall' : style.upper }, storeys: rand() < 0.4 ? 3 : 2,
      gableFront: rand() < 0.5, chimney: rand() < 0.65, porch: rand() < 0.5, ...extra });
    if (q === 3) guildHall(plan, style); // the north-east corner of the square
    else timberHouse(plan, { ...box(7, wide ? 15 : 13, 3, 9), front: sz > 0 ? 'n' : 's', ...home() });
    if (q === innQ) inn(plan, { ...box(3, 9, 11, 19), front: sx > 0 ? 'w' : 'e', style });
    else timberHouse(plan, { ...box(3, 9, 11, long ? 19 : 17), front: sx > 0 ? 'w' : 'e', ...home() });
    // a garden between the houses and the square; by the inn, tables to sit out at
    for (let v = 6; v <= 9; v++) for (let u = 3; u <= 5; u++) {
      if (plan.at(sx * u, sz * v).obj) continue;
      const roll = hash2(sx * u, sz * v, 517);
      if (q === innQ) plan.obj(sx * u, sz * v, placed(u === 4 && v % 2 === 1 ? 'table' : u !== 4 && v % 2 === 1 ? 'chair' : 'planter'));
      else if (roll < 0.25) plan.obj(sx * u, sz * v, { t: TREES[(roll * 20) | 0] });
      else if (roll < 0.6) plan.obj(sx * u, sz * v, { t: 'bush' });
    }
    for (let v = 3; v <= 9; v += 2) for (let u = wide ? 17 : 15; u <= 19; u += 2) if (!plan.at(sx * u, sz * v).obj) plan.obj(sx * u, sz * v, { t: TREES[(hash2(u, v, q) * TREES.length) | 0] });
    const what = q === chapelQ ? 'chapel' : ['tower', 'field', 'orchard', 'barn'][(rand() * 4) | 0];
    if (what === 'chapel') chapel(plan, { ...box(13, 19, 11, 19), front: sz > 0 ? 'n' : 's', style, sx, sz });
    else if (what === 'tower') {
      const x = sx * 15, z = sz * 15;
      roundTower(plan, x, z, 2, 7, { wall: style.base, spire: spireId(style.spire, 2), doors: [[x, z - sz * 2, 0]] });
    } else if (what === 'field') field(plan, sx * 15, sz * 14, rand);
    else if (what === 'barn') barn(plan, { ...box(11, 19, 12, 18), front: sz > 0 ? 'n' : 's', style });
    else for (let v = 12; v <= 18; v += 3) for (let u = 12; u <= 18; u += 3) plan.obj(sx * u, sz * v, { t: rand() < 0.7 ? 'tree_oak' : 'tree_pink' });
    for (let u = 11; u <= 19; u += 2) if (!plan.at(sx * u, sz * 19).obj && !plan.at(sx * u, sz * 19).up) plan.obj(sx * u, sz * 19, { t: 'bush' });
  });
  // where its people stand about: on the square. Three to six of them live here.
  const spots = [[-1, 1], [1, -1], [2, 1], [-2, -1], [1, 2], [-1, -2]];
  return { cells: plan.cells, radius: VILLAGE_R, spots: spots.slice(0, 3 + ((rand() * 4) | 0)) };
}

// ---- keeps: the heart of the citadel, in three designs ----
// Each stands on the north side of the yard (x -7..7, z -11..-1), keeps the hoard at (0, -8) on the
// ground, leaves the hall before (0, -4) and the ground at (2, -3) and (-2, -3) open for the king and
// his guard, and puts its chart table at the lookout (CASTLE_LOOKOUT: x, z, storey).
export const CASTLE_LOOKOUT = { palace: [0, -7, GREAT_TOWER], donjon: [0, -7, 15], hall: [5, -3, 14] };
const KEEP_DESIGNS = ['palace', 'donjon', 'hall'];

// A keep's walls and floors over x0..x1, z0..z1 from the ground to storey `top`. look(x, z, l, side)
// says what stands in an edge cell above the ground (a window, an arrow loop), or null for plain wall.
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
  // A palace: thirteen by nine, nine storeys under a hip roof, a turret at each corner, and a great
  // tower rising from its middle to storey 16.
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

  // A donjon: a great square keep twelve storeys high with a fighting roof behind battlements, arrow
  // loops low down and windows higher up, a turret at each corner, and a square watch tower rising from
  // its middle.
  donjon(plan, { wall, roof, spire, square }) {
    const K = { x0: -6, x1: 6, z0: -10, z1: -2 }, TOP = 11, TURRET = 14, WATCH = CASTLE_LOOKOUT.donjon[2];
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

  // A hall: a nave eleven by nine and seven storeys high under a steep gable roof, its front a gable
  // with a rose window between two towers that rise to storey 14, and a turret at each back corner.
  hall(plan, { wall, roof, spire, square }) {
    const K = { x0: -5, x1: 5, z0: -10, z1: -2 }, TOP = 6, TOWER = CASTLE_LOOKOUT.hall[2];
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

// How a castle is built, from the seed: its keep, and whether its towers are round or square.
const castleDesign = (seed, cellX, cellZ) => ({
  keep: KEEP_DESIGNS[(hash2(cellX, cellZ, seed + 305) * KEEP_DESIGNS.length) | 0],
  square: hash2(cellX, cellZ, seed + 306) < 0.35,
});
// Where a castle's chart table stands: [x, z, storey] from its middle.
export const castleLookout = (st) => CASTLE_LOOKOUT[st.design.keep];

// A castle, after the great castles of old: on its raised court the citadel, a curtain wall seven
// storeys high with a round tower at each corner and a pair at the gate, and inside it the keep, a
// palace nine storeys high under a steep roof, with a turret at each corner and a great tower rising
// from its middle to storey sixteen. The outer ward and its gatehouse are drawn by outerWard.
function castle(rand, court, design) {
  const plan = new Plan(), style = CASTLE_STYLES[(rand() * CASTLE_STYLES.length) | 0];
  const { wall, roof } = style, spire = (r) => spireId(style.spire, r), { square } = design;
  const W = 13; // the citadel wall runs along |x| = W and |z| = W, at the edge of the raised court

  // the yard: a cobbled road from the gate to the keep, and a path across in front of the halls
  for (let z = -1; z <= W; z++) for (let x = -1; x <= 1; x++) plan.floor(x, z, 'stone_floor');
  for (let x = -11; x <= 11; x++) plan.floor(x, 2, 'stone_floor');
  curtain(plan, 0, 0, W, INNER_WALL, wall);

  // the gate: an arch three tiles wide and three storeys high (four in the middle), two deep, with
  // solid wall over it to the teeth
  const CG = INNER_WALL + 2;
  for (let x = -1; x <= 1; x++) for (const z of [W - 1, W]) for (let l = 0; l <= CG; l++) {
    if (l < 3 || (l === 3 && x === 0)) plan.put(x, z, l, null, l ? null : 'stone_floor');
    else if (l < CG) plan.put(x, z, l, placed(z === W && x === 0 && l === 6 ? 'window' : wall, z === W && x === 0 && l === 6 ? { rotation: 1 } : {}));
    else plan.put(x, z, l, z === W ? placed('battlement') : null, z === W ? null : 'stone_floor');
  }
  for (const x of [-2, 2]) plan.obj(x, W + 1, placed('lantern'));

  // its towers: one at each corner and a pair at the gate
  const towers = [[-12, -12], [12, -12], [-12, 12], [12, 12]].map(([x, z]) => ({ x, z, door: [x - Math.sign(x) * 2, z, 0] }));
  towers.push({ x: -4, z: 12, door: [-4, 10, 0] }, { x: 4, z: 12, door: [4, 10, 0] });
  for (const t of towers) roundTower(plan, t.x, t.z, 2, INNER_TOWER, { wall, spire: spire(2), doors: [t.door], square, roof });
  for (const t of towers) walkDoors(plan, t.x, t.z, 2, 0, 0, W - 1, INNER_WALL, square);

  KEEPS[design.keep](plan, { ...style, spire, square: design.square });

  // ---- the barracks west of the road, the smithy east of it ----
  const town = { base: 'stone_wall', upper: 'timber_wall', roof, floor: 'wood_floor' };
  timberHouse(plan, { x0: -10, x1: -4, z0: 3, z1: 9, front: 'e', storeys: 2, style: town, furnish: false });
  for (const [x, z, t, l] of [[-9, 4, 'bed', 0], [-9, 8, 'bed', 0], [-7, 4, 'shelf', 0], [-9, 4, 'bed', 1], [-9, 8, 'bed', 1], [-6, 7, 'chest', 1]]) plan.level(x, z, l).obj = placed(t);
  timberHouse(plan, { x0: 4, x1: 10, z0: 3, z1: 9, front: 'w', storeys: 1, style: town, furnish: false });
  plan.obj(7, 5, placed('campfire'));
  plan.obj(8, 7, placed('workbench'));
  plan.obj(8, 5, placed('cabinet'));
  plan.obj(...GUILD_BOARD.castle, placed('guild_board')); // the smithy is the Adventurers' Guild hall too

  // ---- the paddock, the well and the green ----
  for (let z = -9; z <= -5; z++) for (let x = 8; x <= 11; x++) {
    if (x === 8 || x === 11 || z === -9 || z === -5) plan.obj(x, z, placed(x === 8 && z === -7 ? 'gate' : 'fence'));
  }
  well(plan, -9, -6, roof);
  for (const [x, z] of [[-2, 5], [2, 5], [-2, 10], [2, 10], [-11, 1], [11, 1]]) plan.obj(x, z, placed('lantern'));
  for (const [x, z] of [[-8, 0], [8, 0], [-11, -2], [11, -2]]) plan.obj(x, z, placed('planter'));
  outerWard(plan, court, { ...style, square });
  return plan.cells;
}

// The approach climbs in broad, easy steps: half a storey to the tile, twenty tiles up the cliff.
const WALL = 45, CLIFF_EDGE = 50, FLIGHTS = 20;
const FLIGHT_HEIGHT = 0.75;
// Where the outer ward's towers stand, from its middle: the corners and the middle of the east and
// west walls (ballistas), and the pair at the gate (cannons).
const OUTER_TOWERS = [[-43, -43], [43, -43], [-43, 43], [43, 43], [-43, 0], [43, 0]];
// A square gate tower stands a tile further out, clear of the gatehouse's columns.
const gateTowers = (square) => (square ? [[-6, 43], [6, 43]] : [[-5, 43], [5, 43]]);

// The plots of a castle's outer ward, from the middle of the castle: every crossing of a grid fifteen
// tiles apart that is clear of the citadel and of the street to the gate. The plot nearest where that
// street turns is the market square, the next the inn, the next the chapel; of the rest, every fourth
// is a field and the others houses.
function wardPlots(court) {
  const { dx: cx, dz: cz } = court, gateZ = cz + WALL, streetZ = Math.min(22, gateZ - 6), out = [];
  for (const dz of [-30, -15, 0, 15, 30]) for (const dx of [-30, -15, 0, 15, 30]) {
    const x = cx + dx, z = cz + dz;
    if (Math.abs(x) < 25 && Math.abs(z) < 24) continue;
    if (dx === 0 && z >= streetZ - 4) continue;
    if (Math.abs(z - streetZ) <= 4 && x >= Math.min(0, cx) - 5 && x <= Math.max(0, cx) + 5) continue;
    out.push({ x, z, use: 'house' });
  }
  const byStreet = [...out].sort((a, b) => Math.hypot(a.x - cx, a.z - streetZ) - Math.hypot(b.x - cx, b.z - streetZ) || a.x - b.x);
  ['square', 'inn', 'chapel'].forEach((use, i) => { if (byStreet[i]) byStreet[i].use = use; });
  out.filter((p) => p.use === 'house').forEach((p, i) => { if (i % 4 === 3) p.use = 'field'; });
  return out;
}

// Where a castle's townsfolk stand, from its middle: about the market square, and at the doors of the
// inn and the chapel.
export function wardTownsfolk(court) {
  const plots = wardPlots(court), at = (use) => plots.find((p) => p.use === use);
  const out = [], sq = at('square');
  if (sq) for (const [dx, dz] of [[-2, -2], [2, -2], [-3, 1], [3, 1], [0, 3]]) out.push([sq.x + dx, sq.z + dz]);
  for (const use of ['inn', 'chapel']) {
    const p = at(use);
    if (p) out.push([p.x + 2, p.z + 5]);
  }
  return out;
}

// The ward's market square: cobbles round a covered well, stalls at its corners under little roofs,
// lamps, and flower boxes along its edges.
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

// A sheet to draw on whose cells are laid over `under` by lay(), all but those of the citadel's
// raised court, which the citadel has already drawn.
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

// The old keep stays at its seed coordinates. Offset the larger bailey just
// enough to keep its cliff, steps and buildings inside their generation cell.
function courtOffset(anchor, grid) {
  const local = anchor - grid * CELL;
  return Math.max(CLIFF_EDGE, Math.min(CELL - 1 - CLIFF_EDGE, local)) - local;
}

// The great gate between the two gate towers (x = cx-2 .. cx+2, z = gateZ-4 .. gateZ). The passage is
// three tiles wide and three storeys high to the spring of a dressed stone arch on banded columns,
// with lanterns on the jambs, a ribbed vault, and a portcullis raised into it just behind the front.
// Rooms fill every storey above. Under the teeth, fifteen tiles up, the castle's crest hangs between
// two banners; on the roof a turret with a rose window rises under a spire.
function grandGate(plan, cx, gateZ, style) {
  const { wall } = style, z0 = gateZ - 4, z1 = gateZ, SPRING = GATE_ROOMS - 1;
  const put = (x, z, l, t, extra, floor = null) => plan.put(cx + x, z, l, t ? placed(t, extra) : null, floor);
  for (let z = z0; z <= z1; z++) {
    // the inner face looks into the ward, so it is turned round and its left and right swap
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
  // windows over the arch, front and back, and under the teeth the crest between its banners
  for (let l = SPRING + 2; l <= SPRING + 4; l++) {
    put(0, z1, l, 'window', { rotation: 1 });
    put(0, z0, l, 'window', { rotation: 3 });
  }
  ['corbel_wall', 'banner_wall', 'crest_wall', 'banner_wall_blue', 'corbel_wall'].forEach((t, i) => put(i - 2, z1, GATE - 1, t));
  ['corbel_wall', 'window', 'crest_wall', 'window', 'corbel_wall'].forEach((t, i) => put(i - 2, z0, GATE - 1, t, { rotation: 3 }));
  // the turret on the roof: an arrow loop in the middle of each side, and a window above (the rose in front)
  const tz = gateZ - 2;
  for (let z = tz - 1; z <= tz + 1; z++) for (let x = -1; x <= 1; x++) {
    if (!x && z === tz) continue; // inside
    const mid = !x || z === tz, rotation = z === tz + 1 ? 1 : z === tz - 1 ? 3 : x < 0 ? 2 : 0;
    put(x, z, GATE, mid ? 'slit_window' : wall, mid ? { rotation } : undefined, 'stone_floor');
    put(x, z, GATE + 1, mid ? (z === tz + 1 ? 'rose_window' : 'slit_window') : wall, mid ? { rotation } : undefined, 'stone_floor');
  }
  plan.level(cx, tz, GATE + 1).floor = 'stone_floor';
  plan.level(cx, tz, GATE + 1).roof = spireId(style.spire, 1);
}

function outerWard(plan, court, style) {
  const { dx: cx, dz: cz } = court, { wall } = style;
  const floor = (x, z) => plan.floor(x, z, 'stone_floor');
  // The wall, its towers and its gatehouse are drawn on a sheet of their own, then laid over the
  // plan clear of the citadel: a ward pushed hard against it would otherwise cut through it.
  plan = wardSheet(plan);
  curtain(plan, cx, cz, WALL, OUTER_WALL, wall);
  // buttresses step up the outside of the wall between the towers
  for (let i = -36; i <= 36; i += 6) {
    if (Math.abs(i) < 6) continue;
    for (const [dx, dz] of [[i, -WALL - 1], [-WALL - 1, i], [WALL + 1, i], [i, WALL + 1]]) {
      if (dz === WALL + 1 && i > -10 && i < FLIGHTS + 6) continue; // the gate and the steps
      for (let l = 0; l < OUTER_WALL - 2; l++) plan.put(cx + dx, cz + dz, l, placed(wall), l ? null : 'stone_floor');
    }
  }
  const gateZ = cz + WALL;
  grandGate(plan, cx, gateZ, style);
  // The towers stand astride the walk, their tops open to fight from: ballistas on the corners and
  // the middle of the east and west walls, cannons on the pair at the gate, with doors from the
  // gatehouse's rooms into them.
  const { square } = style, gate = gateTowers(square);
  for (const [dx, dz] of gate) {
    const x = cx + dx, z = cz + dz, doors = [[x, z - 3, 0]];
    for (let l = GATE_ROOMS; l < GATE; l++) doors.push([x - Math.sign(dx) * 3, z, l, true]);
    roundTower(plan, x, z, 3, GATE_TOWER, { wall, doors, fight: 'cannon', square });
    // a square tower stands clear of the gatehouse: a door in the gatehouse's own wall meets its door
    if (square) for (let l = GATE_ROOMS; l < GATE; l++) towerDoor(plan, x, z, cx + Math.sign(dx) * 2, z, l, true);
  }
  for (const [dx, dz] of OUTER_TOWERS) {
    const x = cx + dx, z = cz + dz;
    const inward = Math.abs(dx) >= Math.abs(dz) ? [x - Math.sign(dx) * 3, z, 0] : [x, z - Math.sign(dz) * 3, 0];
    roundTower(plan, x, z, 3, OUTER_TOWER, { wall, doors: [inward], fight: 'ballista', square });
  }
  for (const [dx, dz] of [...OUTER_TOWERS, ...gate]) walkDoors(plan, cx + dx, cz + dz, 3, cx, cz, WALL - 1, OUTER_WALL, square);
  plan = plan.lay();
  for (let dx = -1; dx <= 1; dx++) for (let dz = -6; dz <= 4; dz++) floor(cx + dx, gateZ + dz);
  for (const dx of [-2, 2]) {
    plan.obj(cx + dx, gateZ + 1, placed('lantern'));
    plan.obj(cx + dx, gateZ - 5, placed('lantern'));
  }
  // A broad stone stair runs sideways along the cliff face to the gate.
  for (let dx = 1; dx <= FLIGHTS; dx++) for (let dz = 2; dz <= 4; dz++)
    plan.obj(cx + dx, gateZ + dz, placed('stone_steps', { rotation: 2 }));

  // A paved street skirts the old citadel and joins its southern gate.
  const streetZ = Math.min(22, gateZ - 6);
  for (let z = streetZ; z < gateZ - 4; z++) floor(cx, z);
  for (let x = Math.min(0, cx); x <= Math.max(0, cx); x++) floor(x, streetZ);
  for (let z = 14; z <= streetZ; z++) floor(0, z);

  for (let i = 1; i <= court.innerFlights; i++) for (let x = -1; x <= 1; x++)
    plan.obj(x, 14 + i, placed('stone_steps', { rotation: 3 }));

  // A town fills the ward: a market square by the main street, an inn and a chapel, and houses in
  // the manner of a village's, with kitchen gardens between them.
  const town = { base: wall, upper: 'timber_wall', roof: style.roof, floor: 'wood_floor', spire: style.spire };
  for (const { x, z, use } of wardPlots(court)) {
    const roll = (n) => hash2(x * 3 + n, z * 7 - n, 451);
    if (use === 'square') {
      marketSquare(plan, x, z, town);
      continue;
    }
    if (use === 'field') {
      field(plan, x, z, () => 0.2);
      plan.obj(x, z, placed('irrigator'));
      continue;
    }
    if (use === 'chapel') chapel(plan, { x0: x - 3, x1: x + 3, z0: z - 4, z1: z + 4, front: 's', style: town });
    else if (use === 'inn') inn(plan, { x0: x - 4, x1: x + 4, z0: z - 3, z1: z + 3, front: 's', style: town });
    else {
      const narrow = roll(1) < 0.4;
      timberHouse(plan, { x0: x - (narrow ? 3 : 4), x1: x + (narrow ? 3 : 4), z0: z - 3, z1: z + 3, front: 's', storeys: roll(2) < 0.35 ? 3 : 2,
        style: { ...town, upper: roll(3) < 0.3 ? 'wood_wall' : town.upper }, gableFront: roll(4) < 0.5, chimney: roll(5) < 0.65, porch: roll(6) < 0.5 });
    }
    for (let path = -6; path <= 6; path++) if (!plan.at(x + path, z + 5).obj) floor(x + path, z + 5);
    if (!plan.at(x, z + 4).obj) floor(x, z + 4);
    plan.obj(x - 5, z + 5, placed('lantern'));
    for (const dx of [-6, 6]) if (!plan.at(x + dx, z).obj && !plan.at(x + dx, z).up) plan.obj(x + dx, z, { t: roll(7 + dx) < 0.5 ? 'tree_oak' : 'bush' });
  }
  // Pines on the broken rock faces soften the boundary between hill and forest.
  for (let i = -WALL; i <= WALL; i += 2) {
    for (const [dx, dz] of [[i, -48], [i, 48], [-48, i], [48, i]]) {
      if (dz === 48 && dx >= -4 && dx <= FLIGHTS + 5) continue;
      const roll = hash2(cx + dx, cz + dz, 433);
      if (roll < 0.45) plan.obj(cx + dx, cz + dz, { t: 'tree_pine' });
      else if (roll < 0.7) plan.obj(cx + dx, cz + dz, { t: 'bush' });
    }
  }
}

// Is this tile inside a castle's curtain wall (the wall itself included)? Creatures never are.
export const withinWalls = (st, x, z) => Math.max(Math.abs(x - st.x - st.court.dx), Math.abs(z - st.z - st.court.dz)) <= WALL + 1;

// Where a castle's wall towers stand: the corners, the middle of the east and west sides, and the pair
// at the gate. kind: the weapon on top. rest: the way it faces when there is nothing to shoot, out
// from the middle of the castle (an angle as atan2(x, z)). top: the storey its weapon stands on.
export function castleTowers(st) {
  const cx = st.x + st.court.dx, cz = st.z + st.court.dz;
  const at = (dx, dz, kind, top) => ({ x: cx + dx, z: cz + dz, kind, rest: Math.atan2(dx, dz), top });
  return [...OUTER_TOWERS.map(([dx, dz]) => at(dx, dz, 'ballista', OUTER_TOWER)), ...gateTowers(st.design.square).map(([dx, dz]) => at(dx, dz, 'cannon', GATE_TOWER))];
}

// Where a castle's archers keep watch: 28 posts along the outer wall-walk (storey OUTER_WALL) and one on
// each side of the citadel's (storey INNER_WALL). Each is { x, z (a tile's middle), ax, az (the way along
// the wall), reach (how far it paces either way), ox, oz (the way it looks out), level }. A post whose
// stretch has no bare walk under it (a citadel built into the outer wall) is left out.
export function castleWallPosts(st) {
  const cells = st.cells, out = [];
  const walk = (x, z, level) => {
    const c = cells.get(Math.floor(x) + ',' + Math.floor(z))?.up?.[level];
    return !!c?.floor && !c.obj;
  };
  const post = (x, z, ox, oz, reach, level) => {
    const ax = oz ? 1 : 0, az = ox ? 1 : 0;
    if (![-reach, 0, reach].every((t) => walk(x + ax * t, z + az * t, level))) return;
    out.push({ x: st.x + x, z: st.z + z, ax, az, reach, ox, oz, level });
  };
  // n posts spread evenly along the stretch of one wall from a to b (tiles, along the wall)
  const { dx: cx, dz: cz } = st.court, R = WALL - 1;
  const stretch = (ox, oz, a, b, n) => {
    const gap = (b - a + 1) / n, reach = Math.max(0.25, Math.min(3, gap / 2 - 1));
    for (let k = 0; k < n; k++) {
      const u = a + Math.floor(gap * (k + 0.5)) + 0.5;
      if (oz) post(cx + u, cz + oz * R + 0.5, ox, oz, reach, OUTER_WALL);
      else post(cx + ox * R + 0.5, cz + u, ox, oz, reach, OUTER_WALL);
    }
  };
  stretch(0, -1, -39, 39, 8); // the north wall, from corner tower to corner tower
  // the south: either side of the gatehouse and its towers
  for (const [a, b] of [[-39, -10], [10, 39]]) stretch(0, 1, a, b, 4);
  for (const ox of [-1, 1]) for (const [a, b] of [[-39, -4], [4, 39]]) stretch(ox, 0, a, b, 3); // east and west, either side of the middle tower
  // the citadel's own wall-walk, clear of its towers
  for (const [x, z, ox, oz, reach] of [[-6, -12, 0, -1, 2], [8, 12, 0, 1, 1], [12, 6, 1, 0, 2], [-12, -6, -1, 0, 2]]) post(x + 0.5, z + 0.5, ox, oz, reach, INNER_WALL);
  return out;
}

export function castleGround(st, x, z, naturalHeight) {
  const localX = x - st.x, localZ = z - st.z;
  const dx = localX - st.court.dx, dz = localZ - st.court.dz;
  const outer = st.h - st.court.innerFlights * FLIGHT_HEIGHT;
  if (dz >= WALL + 2 && dz <= CLIFF_EDGE && dx >= -1 && dx <= FLIGHTS + 3) {
    return outer - Math.min(FLIGHTS, Math.max(0, dx)) * FLIGHT_HEIGHT;
  }
  const ring = Math.max(Math.abs(dx), Math.abs(dz));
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
// The settlement planned for one square of the grid, or null. `natural(x, z)` gives the untouched
// terrain, so the choice of site never depends on settlements themselves.
export function planSettlement(seed, cellX, cellZ, natural) {
  const roll = hash2(cellX, cellZ, seed + 301);
  const kind = roll < 0.3 ? 'village' : roll < 0.4 ? 'castle' : null;
  if (!kind) return null;
  const span = CELL - MARGIN * 2;
  const x = cellX * CELL + MARGIN + Math.floor(hash2(cellX, cellZ, seed + 302) * span);
  const z = cellZ * CELL + MARGIN + Math.floor(hash2(cellX, cellZ, seed + 303) * span);
  if (Math.hypot(x, z) < 90) return null; // the start stays wild
  const here = natural(x, z);
  if (here.water || here.shore || here.lava || here.frost > 0 || here.heat > 0 || here.land) return null;
  if (kind === 'village' ? !LOWLAND.has(here.biome) : !(LOWLAND.has(here.biome) || (here.biome === 'mountain' && here.h < 9))) return null;
  // the ground around must be land and close to level, or the place would sit on a cliff or in a lake
  const reach = kind === 'village' ? VILLAGE_R : 14;
  for (const [dx, dz] of [[-reach, -reach], [reach, -reach], [-reach, reach], [reach, reach], [0, -reach], [0, reach], [-reach, 0], [reach, 0]]) {
    const t = natural(x + dx, z + dz);
    if (t.water || t.lava || t.land || Math.abs(t.h - here.h) > 1.5) return null;
  }
  let n = 0;
  const rand = () => hash2(cellX * 7 + n, cellZ * 13 - n++, seed + 310);
  const names = kind === 'village' ? VILLAGE_NAMES : CASTLE_NAMES;
  const st = { kind, x, z, h: here.h, name: names[(hash2(cellX, cellZ, seed + 304) * names.length) | 0], key: cellX + ',' + cellZ };
  // A village's plan is drawn on first visit too: the map and the highways need only where it is.
  if (kind === 'village') {
    let plan;
    const drawn = () => (plan ??= village(rand));
    return { ...st, radius: VILLAGE_R, get cells() { return drawn().cells; }, get spots() { return drawn().spots; } };
  }
  const court = { dx: courtOffset(x, cellX), dz: courtOffset(z, cellZ) };
  court.innerFlights = Math.min(6, Math.max(0, WALL - Math.max(Math.abs(court.dx), Math.abs(court.dz)) - 20));
  const foot = { x: x + court.dx + FLIGHTS + 1, z: z + court.dz + WALL + 4 };
  const base = Math.max(0, natural(foot.x, foot.z + 2).h);
  // Map searches need only the anchor. Draw the tile plan on first visit.
  let cells;
  const design = castleDesign(seed, cellX, cellZ);
  return { ...st, court, foot, design, town: wardTownsfolk(court), h: base + (FLIGHTS + court.innerFlights) * FLIGHT_HEIGHT, radius: CLIFF_EDGE,
    spots: [[-2, 9], [2, 9], [0, 0]], get cells() { return cells ??= castle(rand, court, design); } };
}
