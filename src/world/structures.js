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
const INNER_WALL = 7, INNER_TOWER = 11, KEEP = 8, KEEP_TURRET = 10, GREAT_TOWER = 16;

const placed = (t, extra = {}) => ({ t, placed: true, ...extra });

// A plan being drawn: cells are made on demand.
class Plan {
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

// Every cell of a round tower `r` tiles from its middle to its wall (1 is three across), and
// whether it is part of the wall.
function circle(cx, cz, r) {
  const out = [];
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const d = Math.hypot(dx, dz);
    if (d <= r + 0.5) out.push({ x: cx + dx, z: cz + dz, dx, dz, ring: d > r - 0.5 });
  }
  return out;
}

// A round tower from the ground to storey `top`, under a cone. Arrow loops look out every third
// storey and windows from the top one. Inside, a stair climbs each storey, zigzagging across the
// middle so the landing of one flight is where the walk to the next begins. `doors`: [x, z, level].
function roundTower(plan, cx, cz, r, top, { wall, spire, doors = [] }) {
  const cells = circle(cx, cz, r);
  for (let l = 0; l <= top; l++) {
    for (const c of cells) {
      if (!c.ring) {
        plan.put(c.x, c.z, l, null, l ? 'wood_floor' : 'stone_floor');
        continue;
      }
      const look = !c.dx || !c.dz ? (l === top ? 'window' : l % 3 === 2 ? 'slit_window' : null) : null;
      plan.put(c.x, c.z, l, look ? placed(look, { rotation: facing(c.dx, c.dz) }) : placed(wall), l ? null : 'stone_floor');
    }
  }
  plan.level(cx, cz, top).roof = spire;
  if (r >= 2) for (let l = 0; l < top; l++) {
    const sx = cx + (l % 2 ? -1 : 1);
    plan.level(sx, cz, l).obj = placed('stone_stairs', { rotation: 3 });
    plan.level(sx, cz, l + 1).floor = null;
  }
  for (const [x, z, l] of doors) towerDoor(plan, cx, cz, x, z, l);
  return cells;
}

const towerDoor = (plan, cx, cz, x, z, l) =>
  plan.put(x, z, l, placed('door', { open: false, rotation: Math.abs(x - cx) > Math.abs(z - cz) ? 1 : 0 }), 'stone_floor');

// Doors from a tower out onto a curtain's walk: wherever a cell of the tower's wall lies on the walk
// (`ring` tiles out from the curtain's middle at ccx, ccz) with the walk carrying on beyond it.
function walkDoors(plan, cx, cz, r, ccx, ccz, ring, level) {
  for (const c of circle(cx, cz, r)) {
    const ax = Math.abs(c.x - ccx), az = Math.abs(c.z - ccz);
    if (!c.ring || Math.max(ax, az) !== ring || ax === az) continue;
    const out = Math.abs(c.dx) > Math.abs(c.dz) ? [Math.sign(c.dx), 0] : [0, Math.sign(c.dz)];
    const beyond = plan.level(c.x + out[0], c.z + out[1], level);
    if (beyond.floor && !beyond.obj) towerDoor(plan, cx, cz, c.x, c.z, level);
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
function timberHouse(plan, { x0, x1, z0, z1, front, storeys, style, gableFront = false, furnish = true }) {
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
      plan.put(x, z, l, null, l ? 'wood_floor' : style.floor);
      continue;
    }
    const along = edgeV ? u : v, span = edgeV ? w : d;
    // windows in every other bay upstairs; at the street, either side of the door and near the front of each side
    const bay = !(edgeU && edgeV) && (l ? along % 2 === 1 && along < span - 1 : (v === d - 1 && Math.abs(u - mid) === 2) || (edgeU && v === d - 3));
    const out = edgeV ? (v ? dirV : back) : (u ? dirU : left);
    plan.put(x, z, l, placed(bay ? 'window' : l ? style.upper : style.base, bay ? { rotation: facing(...out) } : {}), l ? null : style.floor);
    // a flower box under each window of the first storey up on the front
    if (bay && l === 1 && v === d - 1) cell(u, d, 1).obj = placed('planter', { rotation: facing(...dirV) });
  }
  cell(mid, d - 1, 0).obj = placed('door', { open: false, rotation: dirU[0] ? 0 : 1 });
  // stairs up the back of the house, then along it
  if (storeys > 1) {
    cell(1, 2, 0).obj = placed('stairs', { rotation: facing(...back) });
    cell(1, 2, 1).floor = null;
  }
  if (storeys > 2) {
    cell(2, 1, 1).obj = placed('stairs', { rotation: facing(...dirU) });
    cell(2, 1, 2).floor = null;
  }
  if (furnish) {
    const put = (u, v, l, t) => { if (l <= top) cell(u, v, l).obj = placed(t, { rotation: facing(...left) }); };
    put(w - 2, 1, 0, 'cabinet');
    put(w - 2, 2, 0, 'shelf');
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
  return { door: at(mid, d - 1), cell };
}

// A fenced field of ripe crops with a gate toward the street.
function field(plan, cx, cz, rand) {
  const toStreet = cz > 0 ? -1 : 1, crop = rand() < 0.5 ? ['wheat', 3] : rand() < 0.5 ? ['turnip', 2] : ['pumpkin', 5];
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -3; dx <= 3; dx++) {
      const x = cx + dx, z = cz + dz, edge = Math.abs(dx) === 3 || Math.abs(dz) === 2;
      if (edge) plan.obj(x, z, placed(dx === 0 && dz === toStreet * 2 ? 'gate' : 'fence'));
      else plan.obj(x, z, { t: 'soil', placed: true, wet: false, crop: crop[1], species: crop[0] });
    }
  }
}

// A well under a little pointed roof on four stone posts.
function well(plan, cx, cz, roof) {
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    plan.floor(cx + dx, cz + dz, 'stone_floor');
    if (dx && dz) plan.obj(cx + dx, cz + dz, placed('stone_pier'));
  }
  plan.obj(cx, cz, placed('irrigator'));
  roofOver(plan, cx - 1, cx + 1, cz - 1, cz + 1, 0, roof);
}

// Where each kind of settlement keeps the Adventurers' Guild's board (see game/guild.js): in a castle,
// in the smithy east of the road, by the guild master; in a village, on the square.
export const GUILD_BOARD = { castle: [6, 7], village: [-3, -1] };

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
  plan.obj(...GUILD_BOARD.village, placed('guild_board')); // the Adventurers' Guild's notice board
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
  const behind = ['tower', 'field', 'orchard', 'field'];
  const first = (rand() * 4) | 0;
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], q) => {
    const box = (u0, u1, v0, v1) => ({ x0: Math.min(sx * u0, sx * u1), x1: Math.max(sx * u0, sx * u1), z0: Math.min(sz * v0, sz * v1), z1: Math.max(sz * v0, sz * v1) });
    const wide = rand() < 0.5, long = rand() < 0.5;
    timberHouse(plan, { ...box(7, wide ? 15 : 13, 3, 9), front: sz > 0 ? 'n' : 's', storeys: rand() < 0.4 ? 3 : 2, style, gableFront: rand() < 0.5 });
    timberHouse(plan, { ...box(3, 9, 11, long ? 19 : 17), front: sx > 0 ? 'w' : 'e', storeys: rand() < 0.4 ? 3 : 2, style, gableFront: rand() < 0.5 });
    // a garden between the houses and the square
    for (let v = 6; v <= 9; v++) for (let u = 3; u <= 5; u++) {
      const roll = hash2(sx * u, sz * v, 517);
      if (roll < 0.25) plan.obj(sx * u, sz * v, { t: TREES[(roll * 20) | 0] });
      else if (roll < 0.6) plan.obj(sx * u, sz * v, { t: 'bush' });
    }
    for (let v = 3; v <= 9; v += 2) for (let u = wide ? 17 : 15; u <= 19; u += 2) plan.obj(sx * u, sz * v, { t: TREES[(hash2(u, v, q) * TREES.length) | 0] });
    const what = behind[(q + first) % 4];
    if (what === 'tower') {
      const x = sx * 15, z = sz * 15;
      roundTower(plan, x, z, 2, 7, { wall: style.base, spire: spireId(style.spire, 2), doors: [[x, z - sz * 2, 0]] });
    } else if (what === 'field') field(plan, sx * 15, sz * 14, rand);
    else for (let v = 12; v <= 18; v += 3) for (let u = 12; u <= 18; u += 3) plan.obj(sx * u, sz * v, { t: rand() < 0.7 ? 'tree_oak' : 'tree_pink' });
    for (let u = 11; u <= 19; u += 2) if (!plan.at(sx * u, sz * 19).obj) plan.obj(sx * u, sz * 19, { t: 'bush' });
  });
  // where its people stand about: on the square. Three to six of them live here.
  const spots = [[-1, 1], [1, -1], [2, 1], [-2, -1], [1, 2], [-1, -2]];
  return { cells: plan.cells, radius: VILLAGE_R, spots: spots.slice(0, 3 + ((rand() * 4) | 0)) };
}

// A castle, after the great castles of old: on its raised court the citadel, a curtain wall seven
// storeys high with a round tower at each corner and a pair at the gate, and inside it the keep, a
// palace nine storeys high under a steep roof, with a turret at each corner and a great tower rising
// from its middle to storey sixteen. The outer ward and its gatehouse are drawn by outerWard.
function castle(rand, court) {
  const plan = new Plan(), style = CASTLE_STYLES[(rand() * CASTLE_STYLES.length) | 0];
  const { wall, roof } = style, spire = (r) => spireId(style.spire, r);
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
  for (const t of towers) roundTower(plan, t.x, t.z, 2, INNER_TOWER, { wall, spire: spire(2), doors: [t.door] });
  for (const t of towers) walkDoors(plan, t.x, t.z, 2, 0, 0, W - 1, INNER_WALL);

  // ---- the keep: thirteen by nine, nine storeys under a hip roof ----
  const K = { x0: -6, x1: 6, z0: -10, z1: -2 };
  for (let l = 0; l <= KEEP; l++) for (let z = K.z0; z <= K.z1; z++) for (let x = K.x0; x <= K.x1; x++) {
    const side = x === K.x0 || x === K.x1, edge = side || z === K.z0 || z === K.z1;
    if (!edge) {
      plan.put(x, z, l, null, l ? 'wood_floor' : 'brick_floor');
      continue;
    }
    const bay = l > 0 && (side ? z === -8 || z === -4 : !side && [-4, -2, 2, 4].includes(x));
    plan.put(x, z, l, placed(bay ? 'window' : wall, bay ? { rotation: side ? facing(x, 0) : facing(0, z - K.z0 - 4) } : {}), l ? null : 'brick_floor');
  }
  plan.obj(0, K.z1, placed('door', { open: false, rotation: 0 }));
  for (const x of [-3, 3]) plan.obj(x, K.z1, placed('window', { rotation: 1 }));
  roofOver(plan, K.x0, K.x1, K.z0, K.z1, KEEP, roof);
  for (const x of [K.x0, K.x1]) for (const z of [K.z0, K.z1]) roundTower(plan, x, z, 1, KEEP_TURRET, { wall, spire: spire(1) });
  // the great tower stands in the middle of the keep, a door onto each of its floors
  const doors = [];
  for (let l = 0; l <= KEEP; l++) doors.push([0, -5, l]);
  roundTower(plan, 0, -7, 2, GREAT_TOWER, { wall, spire: spire(2), doors });
  // the hoard is in the tower's foot; the lookout at its top
  plan.obj(0, -8, { t: 'royal_hoard' });
  plan.obj(-1, -8, placed('lantern'));
  plan.up(0, -7, GREAT_TOWER).obj = placed('chart_table');
  plan.up(1, -8, GREAT_TOWER).obj = placed('lamp');
  // the hall below, and chambers above
  for (const [x, z, t] of [[-4, -4, 'table'], [-4, -5, 'chair'], [-5, -9, 'shelf'], [5, -9, 'shelf'], [4, -4, 'table'], [4, -5, 'chair'], [-5, -3, 'lantern'], [5, -3, 'lantern'], [-5, -6, 'cabinet']]) plan.obj(x, z, placed(t));
  for (let l = 1; l <= KEEP; l++) {
    plan.up(-4, -9, l).obj = placed(l % 2 ? 'bed' : 'shelf');
    plan.up(4, -9, l).obj = placed(l % 2 ? 'bed' : 'cabinet');
    plan.up(-4, -3, l).obj = placed('lamp');
    plan.up(4, -4, l).obj = placed(l % 3 ? 'table' : 'chest');
  }
  for (const x of [-3, 3]) {
    plan.obj(x, -1, placed('planter'));
    plan.obj(x * 2 / 3, -1, placed('lantern'));
  }

  // ---- the barracks west of the road, the smithy east of it ----
  const town = { base: 'stone_wall', upper: 'timber_wall', roof, floor: 'wood_floor' };
  timberHouse(plan, { x0: -10, x1: -4, z0: 3, z1: 9, front: 'e', storeys: 2, style: town, furnish: false });
  for (const [x, z, t, l] of [[-9, 4, 'bed', 0], [-9, 8, 'bed', 0], [-7, 4, 'shelf', 0], [-9, 4, 'bed', 1], [-9, 8, 'bed', 1], [-6, 7, 'chest', 1]]) plan.level(x, z, l).obj = placed(t);
  timberHouse(plan, { x0: 4, x1: 10, z0: 3, z1: 9, front: 'w', storeys: 1, style: town, furnish: false });
  plan.obj(7, 5, placed('campfire'));
  plan.obj(8, 7, placed('workbench'));
  plan.obj(8, 5, placed('cabinet'));
  plan.obj(...GUILD_BOARD.castle, placed('guild_board')); // the Adventurers' Guild hall

  // ---- the paddock, the well and the green ----
  for (let z = -9; z <= -5; z++) for (let x = 8; x <= 11; x++) {
    if (x === 8 || x === 11 || z === -9 || z === -5) plan.obj(x, z, placed(x === 8 && z === -7 ? 'gate' : 'fence'));
  }
  well(plan, -9, -6, roof);
  for (const [x, z] of [[-2, 5], [2, 5], [-2, 10], [2, 10], [-11, 1], [11, 1]]) plan.obj(x, z, placed('lantern'));
  for (const [x, z] of [[-8, 0], [8, 0], [-11, -2], [11, -2]]) plan.obj(x, z, placed('planter'));
  outerWard(plan, court, style);
  return plan.cells;
}

// The approach climbs in broad, easy steps: half a storey to the tile, twenty tiles up the cliff.
const WALL = 45, CLIFF_EDGE = 50, FLIGHTS = 20;
const FLIGHT_HEIGHT = 0.75;
// Where the outer ward's towers stand, from its middle: the corners, the middle of three sides,
// and the pair at the gate.
const OUTER_TOWERS = [[-43, -43], [43, -43], [-43, 43], [43, 43], [-43, 0], [43, 0], [0, -43]];
const GATE_TOWERS = [[-5, 43], [5, 43]];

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

  // the gatehouse: a block five wide over an arch three wide, four storeys high and five in the
  // middle, with rooms on every storey above and teeth fifteen tiles up
  const gateZ = cz + WALL;
  for (let dz = -4; dz <= 0; dz++) for (let dx = -2; dx <= 2; dx++) for (let l = 0; l <= GATE; l++) {
    const x = cx + dx, z = gateZ + dz, rim = Math.abs(dx) === 2 || dz === -4 || dz === 0;
    const arch = Math.abs(dx) <= 1 && (l < 4 || (l === 4 && dx === 0));
    if (arch) plan.put(x, z, l, null, l ? null : 'stone_floor');
    else if (l === GATE) plan.put(x, z, l, rim ? placed('battlement') : null, rim ? null : 'stone_floor');
    else if (rim) {
      const glazed = dz === 0 && dx === 0 && l >= 6 && l <= 8;
      plan.put(x, z, l, placed(glazed ? 'window' : wall, glazed ? { rotation: 1 } : {}), l ? null : 'stone_floor');
    } else plan.put(x, z, l, l === 4 ? placed(wall) : null, l > 4 ? 'stone_floor' : null);
  }
  for (const [dx, dz] of GATE_TOWERS) {
    const x = cx + dx, z = cz + dz, doors = [[x, z - 3, 0]];
    for (let l = 5; l < GATE; l++) doors.push([x - Math.sign(dx) * 3, z, l]);
    roundTower(plan, x, z, 3, GATE_TOWER, { wall, spire: spireId(style.spire, 3), doors });
  }
  for (const [dx, dz] of OUTER_TOWERS) {
    const x = cx + dx, z = cz + dz;
    const inward = Math.abs(dx) >= Math.abs(dz) ? [x - Math.sign(dx) * 3, z, 0] : [x, z - Math.sign(dz) * 3, 0];
    roundTower(plan, x, z, 3, OUTER_TOWER, { wall, spire: spireId(style.spire, 3), doors: [inward] });
  }
  for (const [dx, dz] of [...OUTER_TOWERS, ...GATE_TOWERS]) walkDoors(plan, cx + dx, cz + dz, 3, cx, cz, WALL - 1, OUTER_WALL);
  plan = plan.lay();
  for (let dx = -1; dx <= 1; dx++) for (let dz = -6; dz <= 4; dz++) floor(cx + dx, gateZ + dz);
  for (const dx of [-2, 2]) plan.obj(cx + dx, gateZ + 1, placed('lantern'));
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

  // Workshops, granaries, dormitories and kitchen gardens fill the ward: a town inside the walls.
  // Reserve the citadel and the approach before laying out a plot.
  const town = { base: wall, upper: 'timber_wall', roof: style.roof, floor: 'wood_floor' };
  let plot = 0;
  for (const dz of [-30, -15, 0, 15, 30]) for (const dx of [-30, -15, 0, 15, 30]) {
    const x = cx + dx, z = cz + dz;
    if (Math.abs(x) < 25 && Math.abs(z) < 24) continue;
    if (dx === 0 && z >= streetZ - 4) continue;
    if (Math.abs(z - streetZ) <= 4 && x >= Math.min(0, cx) - 5 && x <= Math.max(0, cx) + 5) continue;
    const use = plot++ % 4;
    if (use === 3) {
      field(plan, x, z, () => 0.2);
      plan.obj(x, z, placed('irrigator'));
      continue;
    }
    timberHouse(plan, { x0: x - 4, x1: x + 4, z0: z - 3, z1: z + 3, front: 's', storeys: 2 + (use === 2), style: town, furnish: use === 2 });
    plan.obj(x - 2, z, placed(['workbench', 'cabinet', 'bed'][use]));
    plan.obj(x + 2, z, placed(['campfire', 'chest', 'bed'][use]));
    floor(x, z + 4);
    for (let path = -6; path <= 6; path++) floor(x + path, z + 5);
    plan.obj(x - 5, z + 5, placed('lantern'));
    plan.obj(x + 5, z + 5, placed('planter'));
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

// Where a castle's wall towers stand, the storey their lookout is on, the weapon each carries (kind)
// and the way it faces at rest (out from the middle of the castle): the corners and middles of three
// sides, and the pair at the gate.
export function castleTowers(st) {
  const cx = st.x + st.court.dx, cz = st.z + st.court.dz;
  const tower = (dx, dz, top, kind) => ({ x: cx + dx, z: cz + dz, top, kind, rest: Math.atan2(dx, dz) });
  return [...OUTER_TOWERS.map(([dx, dz]) => tower(dx, dz, OUTER_TOWER, 'ballista')),
    ...GATE_TOWERS.map(([dx, dz]) => tower(dx, dz, GATE_TOWER, 'cannon'))];
}

// The PR's round towers carry spires rather than wall-walks, so no archers are posted on them.
export function castleWallPosts() { return []; }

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
  if (kind === 'village') return { ...st, ...village(rand) };
  const court = { dx: courtOffset(x, cellX), dz: courtOffset(z, cellZ) };
  court.innerFlights = Math.min(6, Math.max(0, WALL - Math.max(Math.abs(court.dx), Math.abs(court.dz)) - 20));
  const foot = { x: x + court.dx + FLIGHTS + 1, z: z + court.dz + WALL + 4 };
  const base = Math.max(0, natural(foot.x, foot.z + 2).h);
  // Map searches need only the anchor. Draw the tile plan on first visit.
  let cells;
  return { ...st, court, foot, h: base + (FLIGHTS + court.innerFlights) * FLIGHT_HEIGHT, radius: CLIFF_EDGE,
    spots: [[-2, 9], [2, 9], [0, 0]], get cells() { return cells ??= castle(rand, court); } };
}
