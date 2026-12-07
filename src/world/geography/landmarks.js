import { hash2 } from '../../core/noise.js';
import { placeNameFor } from './placenames.js';
import { Plan, expandPlanStoreys } from '../settlements/plan.js';
import { roundTower, timberHouse } from '../settlements/structures.js';

// Landmarks: a lighthouse on the coast, a ruined tower or a lone cottage inland, and a pier running out
// into the sea.
// Planned like a settlement (cells of { obj, floor, roof, up } keyed "dx,dz" from an anchor, all from the
// seed, nothing saved) but on a grid of their own, so that nothing that asks about settlements (quests,
// villagers, disasters, the chart table, maps) ever sees them.
export const LCELL = 96; // one possible landmark per square of this many tiles
const LMARGIN = 12; // anchors keep this far inside their square: two landmarks are always 24 tiles apart
const CHANCE = 0.4;
const NEAR_ORIGIN = 200; // the start stays wild
const LOWLAND = new Set(['meadow', 'autumn', 'blossom', 'pine', 'sand']);
export const PIER_LENGTH = 9;

const placed = (t, extra = {}) => ({ t, placed: true, ...extra });

const ROUND = (dx, dz) => Math.hypot(dx, dz);

// A lighthouse: a round tower nine storeys high in bands of white stone and red brick, a stair winding
// up inside, and at the top a lamp room glazed all round with its lamps lit, under a red cone.
function lighthouse() {
  const plan = new Plan(), TOP = 8;
  roundTower(plan, 0, 0, 2, TOP, { wall: 'stone_wall', spire: 'spire_red_2', doors: [[0, 2, 0]] });
  for (const [key, c] of plan.cells) {
    const [dx, dz] = key.split(',').map(Number);
    if (ROUND(dx, dz) <= 1.5) continue; // inside
    for (let l = 1; l <= TOP; l++) {
      const u = c.up?.[l];
      if (!u?.obj) continue;
      if (l === TOP) u.obj = placed('window', { rotation: Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 0 : 2) : dz > 0 ? 1 : 3 });
      else if (u.obj.t === 'stone_wall' && l % 3 === 1) u.obj = placed('brick_wall');
    }
  }
  plan.at(0, 0).obj = placed('table');
  plan.up(0, 0, TOP).obj = placed('lantern');
  for (const [x, z] of [[1, 1], [-1, -1]]) plan.up(x, z, TOP).obj = placed('lamp');
  plan.up(-1, -1, TOP - 1).obj = placed('treasure_chest', { tier: 2 }); // off the tile where the stair below comes out
  plan.up(-1, 1, TOP - 1).obj = placed('bed'); // the keeper's bed: sleeping here is safe
  return expandPlanStoreys(plan).cells;
}

// A ruined house: a stone-brick shelter seven tiles square and three storeys high, after the user's
// Minecraft reference. Thick corner piers stand on stair footings. A wide doorway faces the front (+z),
// window holes pierce the back and both sides, and a flat roof covers it, fallen in over the front
// right corner. A buttress of stairs climbs the west wall onto the roof. The loft has fallen in but
// for a beam where a chest still sits, and broken bricks lie in the grass round about. Someone camps
// inside, at a cold hearth under the open sky.
//
// The maps below are the house storey by storey, as seen from above: one row a tile from the back
// (z = -5) to the front (z = 5), one column a tile from x = -5 to x = 5. A storey is two blocks high.
//   B  stone bricks: plain, mossy or cracked     R  broken bricks, the top course partly gone
//   s  broken bricks one block high               > < ^ v  stone-brick stairs, climbing to +x, -x, -z, +z
//   F  (roof map) the stone roof slab
const RUIN_SPAN = 5; // the maps reach this far from the anchor every way
const RUIN_STOREYS = [
  [ // ground storey
    '...........',
    '..v....vv..',
    '..BBBBBBB<.',
    '..B.....B..',
    '>BB.....B..',
    '..B.....B<.',
    '..B.....B..',
    '..B.....B..',
    '.>BB...BB..',
    '..^^...^...',
    '...........',
  ],
  [ // first storey: the lintel over the doorway, and the window holes at the back and the sides
    '...........',
    '...........',
    '..BBB.BBB..',
    '..B.....B..',
    '.>B.....B..',
    '...........',
    '..B.....R..',
    '..B.....B..',
    '..BBBBBBB..',
    '...........',
    '...........',
  ],
  [ // second storey: the window lintels, the stair onto the roof and the corbels under the east eave
    '...........',
    '...........',
    '..BBBBBBB..',
    '..B.....B<.',
    '..>.....B<.',
    '..B.....B..',
    '..B........',
    '..B.....R..',
    '..BBR..BB..',
    '...........',
    '...........',
  ],
  [ // on the roof: a corner still standing a storey higher, and broken bricks along the edges
    '...........',
    '...........',
    '..Bs....s..',
    '..s........',
    '...........',
    '........s..',
    '...........',
    '..s........',
    '..s........',
    '...........',
    '...........',
  ],
];
const RUIN_ROOF = [ // the roof slab, on top of the second storey
  '...........',
  '...........',
  '..FFFFFFF..',
  '..FFFFFFFF.',
  '...FFFFFFF.', // open over the stair at (-3, -1), for the head of whoever climbs it
  '..FFFFF.F..',
  '..FFF......',
  '..FFF......',
  '..FF.......',
  '...........',
  '...........',
];
const RUIN_ROOF_LEVEL = 6; // 3 two-block room storeys on STOREY = 1
const RUIN_LOFT_LEVEL = 2; // 1 two-block room storey up
const STAIR_TURN = { '>': 0, v: 1, '<': 2, '^': 3 }; // the way each stair climbs (rotation)
const RUIN_LOFT = [[1, -2], [1, -1], [0, -1], [-1, -1], [-2, -1], [-1, -2], [-2, -2], [0, 0], [-1, 0]]; // the beams left
const RUIN_DEBRIS = [[2, 2], [2, 1], [-5, 2], [5, -2], [4, 2], [3, 5]]; // broken bricks fallen from the roof
const RUIN_WEST_STAIRS = [
  [-4, 3, 0, 3], [-4, 2, 1, 3], [-4, 1, 2, 3], [-4, 0, 3, 3],
  [-3, -1, 4, 0], [-2, -1, 5, 0],
]; // walkable 6-step 1x1x1 west buttress climbing 0..6 onto the roof (with landing at (-4, -1, 4))

// Every non-empty mark of one map: [dx, dz, mark].
function* marks(map) {
  for (let r = 0; r < map.length; r++) {
    for (let c = 0; c < map[r].length; c++) if (map[r][c] !== '.') yield [c - RUIN_SPAN, r - RUIN_SPAN, map[r][c]];
  }
}

function ruin(rand) {
  const plan = new Plan();
  const turn = () => Math.floor(rand() * 4); // broken pieces lie any way round, so no two look the same
  const bricks = () => {
    const roll = rand();
    return roll < 0.5 ? 'stone_brick_wall' : roll < 0.75 ? 'cracked_brick_wall' : 'stone_wall';
  };
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) plan.at(dx, dz).floor = 'stone_floor';
  RUIN_STOREYS.forEach((map, s) => {
    const lo = s * 2, hi = lo + 1;
    for (const [dx, dz, mark] of marks(map)) {
      if (mark === 'B') {
        plan.level(dx, dz, lo).obj = placed(bricks());
        plan.level(dx, dz, hi).obj = placed(bricks());
      } else if (mark === 'R') {
        plan.level(dx, dz, lo).obj = placed(bricks());
        plan.level(dx, dz, hi).obj = placed('ruin_wall', { rotation: turn() });
      } else if (mark === 's') {
        plan.level(dx, dz, lo).obj = placed('ruin_stub', { rotation: turn() });
      } else {
        // Skip the old 3-step west buttress so the 6-step 1x1x1 buttress replaces it cleanly
        if ((dx === -5 && dz === -1 && s === 0) || (dx === -4 && dz === -1 && s === 1) || (dx === -3 && dz === -1 && s === 2)) continue;
        plan.level(dx, dz, s === 0 ? lo : hi).obj = placed('stone_brick_stairs', { rotation: STAIR_TURN[mark] });
      }
    }
  });
  for (const [dx, dz] of marks(RUIN_ROOF)) {
    if ((dx === -3 || dx === -2) && dz === -1) continue; // headroom above the west stair top
    plan.up(dx, dz, RUIN_ROOF_LEVEL).floor = 'stone_floor';
  }
  plan.up(-4, -1, 4).floor = 'stone_floor';
  for (const [dx, dz, l, rot] of RUIN_WEST_STAIRS) plan.level(dx, dz, l).obj = placed('stone_brick_stairs', { rotation: rot });
  for (const [x, z] of RUIN_DEBRIS) plan.at(x, z).obj = placed('ruin_stub', { rotation: turn() });
  // a 2-step 1x1x1 stair to the beams left of the loft (layer 2), and the chest on them
  plan.at(1, 0).obj = placed('stone_stairs', { rotation: 3 });
  plan.up(1, -1, 1).obj = placed('stone_stairs', { rotation: 3 });
  for (const [x, z] of RUIN_LOFT) if (!(x === 1 && z === -1)) plan.up(x, z, RUIN_LOFT_LEVEL).floor = 'wood_floor';
  plan.up(0, 0, RUIN_LOFT_LEVEL).obj = placed('treasure_chest', { tier: 1 });
  plan.at(0, 1).obj = placed('ruin_hearth'); // a cold hearth: lit again with stone and wood, it restores the house
  // stones in the grass, off the footings and the way in at the door
  for (let dz = -RUIN_SPAN; dz <= RUIN_SPAN; dz++) for (let dx = -RUIN_SPAN; dx <= RUIN_SPAN; dx++) {
    const out = Math.max(Math.abs(dx), Math.abs(dz)) >= 4, door = Math.abs(dx) <= 1 && dz > 0;
    if (out && !door && !plan.cells.get(dx + ',' + dz)?.obj && rand() < 0.12) plan.at(dx, dz).obj = { t: rand() < 0.5 ? 'boulder' : 'pebble' };
  }
  return plan.cells;
}

// The ruined house as it was before it fell: whole walls of stone brick, glazed windows, a door, a
// loft with a bed, a chest and lanterns, and a flat roof behind a parapet, reached by the stair on the
// west wall. What the player lays down in its place when they restore it (see Game.restoreRuin).
// Cells keyed "dx,dz" as in a plan. A piece of { t: 'empty' } clears what the ruin had there.
export function ruinWhole() {
  const plan = new Plan(), wall = () => placed('stone_brick_wall');
  const ring = (dx, dz) => Math.max(Math.abs(dx), Math.abs(dz)) === 3;
  const windows = { '0,-3': 3, '-3,0': 2, '3,0': 0 }; // on the first storey (layers 2..3), facing out
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
    const key = dx + ',' + dz;
    plan.at(dx, dz).floor = 'stone_floor';
    if (key !== '-3,-1' && key !== '-2,-1') plan.up(dx, dz, RUIN_ROOF_LEVEL).floor = 'stone_floor';
    if (!ring(dx, dz)) continue;
    // Ground storey (layers 0..1): 2-block-tall door at (0, 3) with layer 1 open
    plan.at(dx, dz).obj = key === '0,3' ? placed('door', { rotation: 0 }) : wall();
    plan.up(dx, dz, 1).obj = key === '0,3' ? { t: 'empty' } : wall();
    // Loft storey (layers 2..3): wainscoting at layer 2, glazed window at layer 3
    plan.up(dx, dz, 2).obj = wall();
    plan.up(dx, dz, 3).obj = key in windows ? placed('window', { rotation: windows[key] }) : wall();
    // Upper storey (layers 4..5): west stair climbs through (-3, -1) at layer 4
    plan.up(dx, dz, 4).obj = key === '-3,-1' ? placed('stone_brick_stairs', { rotation: 0 }) : wall();
    plan.up(dx, dz, 5).obj = key === '-3,-1' ? { t: 'empty' } : wall();
    if (key !== '-3,-1') plan.up(dx, dz, RUIN_ROOF_LEVEL).obj = placed('battlement'); // open where the stair comes up
  }
  // the loft (layer 2) over all the house except the 2-tile stairwell (1, 0) -> (1, -1)
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    if (dx === 1 && (dz === 0 || dz === -1)) plan.up(dx, dz, RUIN_LOFT_LEVEL); // listed with no floor: its headroom is cleared
    else plan.up(dx, dz, RUIN_LOFT_LEVEL).floor = 'wood_floor';
  }
  for (const [x, z] of RUIN_DEBRIS) if (!ring(x, z) && Math.max(Math.abs(x), Math.abs(z)) < 3) plan.at(x, z).obj = { t: 'empty' };
  plan.at(1, 0).obj = placed('stone_stairs', { rotation: 3 });
  plan.up(1, -1, 1).obj = placed('stone_stairs', { rotation: 3 });
  plan.up(-2, -1, 5).obj = placed('stone_brick_stairs', { rotation: 0 });
  plan.at(-1, 1).obj = placed('campfire'); // beside the way in from the door, not in it, and off the stair and its foot
  plan.at(-2, -2).obj = placed('table');
  plan.at(2, -2).obj = placed('lantern');
  plan.up(0, 1, RUIN_LOFT_LEVEL).obj = placed('bed'); // off the way from the stair to the beams at the back
  plan.up(1, 1, RUIN_LOFT_LEVEL).obj = placed('chest');
  plan.up(-1, 1, RUIN_LOFT_LEVEL).obj = placed('lantern');
  plan.up(2, -2, RUIN_ROOF_LEVEL).obj = placed('lantern');
  return plan.cells;
}

// A cottage: a two-storey timber house with a stone chimney and a porch, in a fenced plot with a
// vegetable patch, a cistern and an apple tree, its gate on the path to the door.
function cottage(rand) {
  const plan = new Plan(), R = 6;
  const style = { base: 'stone_wall', upper: rand() < 0.5 ? 'timber_wall' : 'wood_wall', roof: rand() < 0.5 ? 'shingle' : 'clay', floor: 'wood_floor' };
  timberHouse(plan, { x0: -3, x1: 3, z0: -3, z1: 3, front: 's', storeys: 2, style, chimney: true, porch: true });
  for (let i = -R; i <= R; i++) for (const [x, z] of [[i, -R], [i, R], [-R, i], [R, i]]) plan.at(x, z).obj = placed(x === 0 && z === R ? 'gate' : 'fence');
  for (let z = 4; z < R; z++) plan.at(0, z).floor = 'stone_floor';
  const crop = rand() < 0.5 ? ['carrot', 3] : ['potato', 3];
  for (let z = -3; z <= 3; z++) for (const x of [4, 5]) plan.at(x, z).obj = { t: 'soil', placed: true, wet: false, crop: crop[1], species: crop[0] };
  plan.at(-5, 4).obj = placed('irrigator');
  plan.at(-5, -5).obj = { t: 'tree_oak' };
  plan.at(2, 5).obj = placed('lantern');
  return expandPlanStoreys(plan).cells;
}

// A wreck: the hull of a ship run aground on the beach, seven long and three wide, its
// planks gapped where the sea has had them, a chest in the hold and the stump of a mast.
function wreck(rand) {
  const plan = new Plan();
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (dx === 3 && dz !== 0) continue; // the bow narrows
      const edge = Math.abs(dz) === 1 || dx === -3 || dx === 3, c = plan.at(dx, dz);
      c.floor = 'wood_floor';
      if (edge && rand() > 0.3) c.obj = placed('wood_wall');
    }
  }
  plan.at(-1, 0).obj = placed('treasure_chest', { tier: 2 });
  plan.at(1, 0).obj = placed('fence');
  return plan.cells;
}

// A pier: a wooden deck three wide, fenced along both sides, with a lantern at its end. `d` points to sea.
function pier(d) {
  const plan = new Plan(), [dx, dz] = d, px = -dz, pz = dx;
  for (let i = 0; i <= PIER_LENGTH; i++) {
    for (let w = -1; w <= 1; w++) {
      const c = plan.at(dx * i + px * w, dz * i + pz * w);
      c.floor = 'wood_floor';
      if (w && i > 0 && i < PIER_LENGTH && i % 2 === 0) c.obj = placed('fence');
    }
  }
  const end = PIER_LENGTH;
  plan.at(dx * end, dz * end).obj = placed('lantern');
  plan.at(dx * 4 - px, dz * 4 - pz).obj = placed('lantern');
  return plan.cells;
}

export const PORT_LENGTH = 12;
const PORT_CHANCE = 0.16; // of the squares that hold no other landmark

// A port: a broad deck five wide out over the water, lanterns along its edge, a lantern at its end, a
// boarded shed with crates in it, and a harbourmaster standing by the way down to the boats. `d` points
// to sea. Returns the cells and where the harbourmaster stands ([dx, dz] from the anchor).
function port(d) {
  const plan = new Plan(), [dx, dz] = d, px = -dz, pz = dx;
  const at = (i, w) => plan.at(dx * i + px * w, dz * i + pz * w);
  for (let i = 0; i <= PORT_LENGTH; i++) for (let w = -2; w <= 2; w++) {
    at(i, w).floor = 'wood_floor';
    if (Math.abs(w) === 2 && i > 0 && i < PORT_LENGTH && i % 2 === 0) at(i, w).obj = placed('fence');
  }
  for (const [i, w] of [[2, 2], [2, -2], [PORT_LENGTH - 1, 2], [PORT_LENGTH - 1, -2]]) at(i, w).obj = placed('lantern');
  at(PORT_LENGTH, 0).obj = placed('lantern');
  // the shed, on the left of the deck: walls round three tiles, a gate onto the deck, crates inside
  for (let i = 5; i <= 9; i++) for (let w = -2; w <= 0; w++) {
    if (i > 5 && i < 9 && w === -1) continue; // inside
    at(i, w).obj = placed(i === 7 && w === 0 ? 'gate' : 'wood_wall');
  }
  at(6, -1).obj = placed('chest');
  at(8, -1).obj = placed('chest');
  return { cells: expandPlanStoreys(plan).cells, spot: [dx * 3 + px, dz * 3 + pz] };
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Is the ground within `r` of (x, z) land that is dry and close to level with the middle? -> its height or null
function level(natural, x, z, r, tolerance = 1) {
  const here = natural(x, z);
  if (here.water || here.lava || here.ice || here.land || here.frost > 0 || here.heat > 0) return null;
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || t.land || Math.abs(t.h - here.h) > tolerance) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

// The landmark planned for one square of the landmark grid, or null.
// `natural(x, z)`: the untouched terrain. `clear(x, z)`: no settlement near enough to crowd it.
export function planLandmark(seed, cellX, cellZ, natural, clear = () => true) {
  // The squares that have always held a landmark keep their kind and place. A port is only ever put in
  // a square that had none, so that a world saved before ports is not moved about.
  let kind;
  if (hash2(cellX, cellZ, seed + 601) < CHANCE) {
    const roll = hash2(cellX, cellZ, seed + 602);
    kind = roll < 0.22 ? 'ruin' : roll < 0.4 ? 'cottage' : roll < 0.65 ? 'lighthouse' : roll < 0.83 ? 'pier' : 'wreck';
  } else if (hash2(cellX, cellZ, seed + 607) < PORT_CHANCE) kind = 'port';
  else return null;
  const x0 = cellX * LCELL + LMARGIN, span = LCELL - LMARGIN * 2;
  const pick = (n) => [x0 + Math.floor(hash2(cellX, cellZ, seed + 610 + n * 2) * span), cellZ * LCELL + LMARGIN + Math.floor(hash2(cellX, cellZ, seed + 611 + n * 2) * span)];
  const names = { ruin: 'Ruin', cottage: 'Cottage', lighthouse: 'Lighthouse', pier: 'Pier', port: 'Port', wreck: 'Wreck' };
  const place = placeNameFor('landmark', seed, cellX, cellZ);
  let n = 0;
  const rand = () => hash2(cellX * 5 + n, cellZ * 11 - n++, seed + 620);
  const make = (x, z, h, extra) => ({ kind, name: `${place} ${names[kind]}`, x, z, h, key: cellX + ',' + cellZ, ...extra });

  if (kind === 'ruin' || kind === 'cottage') {
    const r = kind === 'ruin' ? 3 : 6;
    for (let k = 0; k < 8; k++) {
      const [x, z] = pick(k);
      if (Math.hypot(x, z) < NEAR_ORIGIN || !clear(x, z)) continue;
      const t = natural(x, z);
      if (!LOWLAND.has(t.biome) || t.shore) continue;
      const h = level(natural, x, z, r + 1);
      if (h === null) continue;
      if (kind === 'cottage') return make(x, z, h, { radius: r, cells: cottage(rand) });
      // A ruin's footings and fallen bricks reach past the ground it is placed by, so that where ruins
      // stand, and the land kept clear of them, stay as in worlds saved before. That outer ring is its
      // ground only where it is dry and near the ruin's height: elsewhere its bricks are left out.
      const tiles = new Set();
      for (let dz = -RUIN_SPAN; dz <= RUIN_SPAN; dz++) for (let dx = -RUIN_SPAN; dx <= RUIN_SPAN; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) > r + 1) {
          const t = natural(x + dx, z + dz);
          if (t.water || t.lava || t.ice || t.land || Math.abs(t.h - h) > 1) continue;
        }
        tiles.add(dx + ',' + dz);
      }
      return make(x, z, h, { radius: r, tiles, cells: ruin(rand) });
    }
    return null;
  }
  // the coast: walk the square for a beach with the sea in front of it, starting from a hashed point
  const step = 3, side = Math.floor(span / step), start = Math.floor(hash2(cellX, cellZ, seed + 603) * side * side);
  for (let k = 0; k < side * side; k++) {
    const m = (start + k) % (side * side), x = x0 + (m % side) * step, z = cellZ * LCELL + LMARGIN + Math.floor(m / side) * step;
    if (Math.hypot(x, z) < NEAR_ORIGIN) continue;
    const beach = natural(x, z);
    if (beach.water || beach.lava || beach.ice || beach.land || !beach.shore || beach.h > 1.5) continue;
    for (let q = 0; q < 4; q++) {
      const d = DIRS[(q + ((hash2(x, z, seed + 604) * 4) | 0)) % 4], [dx, dz] = d;
      let sea = true;
      for (let i = 1; i <= (kind === 'pier' ? PIER_LENGTH + 1 : kind === 'port' ? PORT_LENGTH + 1 : 3) && sea; i++) {
        const t = natural(x + dx * i, z + dz * i);
        sea = t.water && t.salt;
      }
      if (!sea || !clear(x, z)) continue;
      if (kind === 'pier') {
        // the deck runs out from the beach, three wide: the beach beside it must not be a wall of rock
        const cells = pier(d), tiles = new Set(cells.keys());
        return make(x, z, 0, { radius: PIER_LENGTH + 1, tiles, cells, dir: d, deck: true });
      }
      if (kind === 'port') {
        const { cells, spot } = port(d), tiles = new Set(cells.keys());
        return make(x, z, 0, { radius: PORT_LENGTH + 1, tiles, cells, dir: d, deck: true, spot });
      }
      if (kind === 'wreck') {
        // lying on the beach, three tiles in from the water's edge
        const cx = x - dx * 3, cz = z - dz * 3, h = level(natural, cx, cz, 3, 1.5);
        if (h !== null) return make(cx, cz, h, { radius: 3, cells: wreck(rand) });
        continue;
      }
      const cx = x - dx * 4, cz = z - dz * 4, h = level(natural, cx, cz, 3, 1.5);
      if (h !== null && LOWLAND.has(natural(cx, cz).biome)) return make(cx, cz, h, { radius: 3, cells: lighthouse(), lit: true });
    }
  }
  return null;
}

// Does the landmark's ground include the tile (x, z)? A pier is a strip, a ruin a square with the
// wet or steep tiles of its outer ring left out, and the others a square.
export function landmarkCovers(lm, x, z) {
  const dx = x - lm.x, dz = z - lm.z;
  if (lm.tiles) return lm.tiles.has(dx + ',' + dz);
  return Math.abs(dx) <= lm.radius && Math.abs(dz) <= lm.radius;
}
