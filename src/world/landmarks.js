import { hash2 } from '../core/noise.js';
import { Plan, roundTower, timberHouse } from './structures.js';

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
  return plan.cells;
}

// A ruined tower: what is left of a round tower four storeys high. Its walls crumble away the higher
// they go, its floors have fallen in but for a beam where a chest still sits, and stones from it lie
// in the grass round about. Someone camps at its foot.
function ruin(rand) {
  const plan = new Plan();
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
    const d = ROUND(dx, dz), ring = d > 1.5 && d <= 2.5, door = dx === 0 && dz === 2;
    if (d <= 2.5) plan.at(dx, dz).floor = 'stone_floor';
    if (ring && !door && rand() > 0.15) plan.at(dx, dz).obj = placed('stone_wall');
    if (door) plan.at(dx, dz).obj = placed('door', { open: true, rotation: 0 });
    for (let l = 1; l <= 3 && ring; l++) if (rand() > 0.25 + l * 0.2) plan.up(dx, dz, l).obj = placed(rand() < 0.2 ? 'slit_window' : 'stone_wall', { rotation: Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 0 : 2) : dz > 0 ? 1 : 3 });
    if (d > 2.5 && rand() < 0.22) plan.at(dx, dz).obj = { t: rand() < 0.5 ? 'boulder' : 'pebble' };
  }
  // a stair to the one beam left, and the chest on it
  plan.at(1, 0).obj = placed('stone_stairs', { rotation: 3 });
  for (const [x, z] of [[1, -1], [0, -1], [0, 0], [-1, 0]]) plan.up(x, z, 1).floor = 'wood_floor';
  plan.up(0, 0, 1).obj = placed('treasure_chest', { tier: 1 });
  plan.at(0, 1).obj = placed('ruin_hearth'); // a cold hearth: lit again with stone and wood, it restores the tower
  plan.at(-1, 1).obj = placed('planter');
  return plan.cells;
}

// The ruined tower as it was before it fell, with a hearth lit, a bed, a chest and lanterns: what the
// player lays down in its place when they restore it (see Game.restoreRuin). Cells keyed "dx,dz" as in a plan.
export function ruinWhole() {
  const plan = new Plan(), TOP = 3;
  roundTower(plan, 0, 0, 2, TOP, { wall: 'stone_wall', spire: 'spire_2', doors: [[0, 2, 0]] });
  plan.at(-1, 1).obj = placed('campfire'); // beside the door's way in, not in it, and off the stairs and their feet
  plan.up(0, 1, 1).obj = placed('bed'); // and the bed off the way from the first stair to the second
  plan.up(1, 1, 1).obj = placed('chest');
  plan.up(-1, 1, 1).obj = placed('lantern');
  plan.up(1, 1, 2).obj = placed('lantern');
  plan.up(-1, -1, TOP).obj = placed('lantern');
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
  return plan.cells;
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
export const PORT_NAMES = ['Saltmere Quay', 'Gullhaven', 'Tidewick', 'Lanternport', 'Brinewharf', 'Driftmouth', 'Kelpmoor Landing', 'Anchorage Reach', 'Skerrymouth', 'Cormorant Quay'];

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
  return { cells: plan.cells, spot: [dx * 3 + px, dz * 3 + pz] };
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
  const names = { ruin: 'Ruined Tower', cottage: 'Cottage', lighthouse: 'Lighthouse', pier: 'Pier', port: 'Port', wreck: 'Shipwreck' };
  let n = 0;
  const rand = () => hash2(cellX * 5 + n, cellZ * 11 - n++, seed + 620);
  const make = (x, z, h, extra) => ({ kind, name: names[kind], x, z, h, key: cellX + ',' + cellZ, ...extra });

  if (kind === 'ruin' || kind === 'cottage') {
    const r = kind === 'ruin' ? 3 : 6;
    for (let k = 0; k < 8; k++) {
      const [x, z] = pick(k);
      if (Math.hypot(x, z) < NEAR_ORIGIN || !clear(x, z)) continue;
      const t = natural(x, z);
      if (!LOWLAND.has(t.biome) || t.shore) continue;
      const h = level(natural, x, z, r + 1);
      if (h !== null) return make(x, z, h, { radius: r, cells: kind === 'ruin' ? ruin(rand) : cottage(rand) });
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
        return make(x, z, 0, { radius: PORT_LENGTH + 1, tiles, cells, dir: d, deck: true, spot, name: PORT_NAMES[(hash2(x, z, seed + 605) * PORT_NAMES.length) | 0] });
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

// Does the landmark's ground include the tile (x, z)? A pier is a strip; the others a square.
export function landmarkCovers(lm, x, z) {
  const dx = x - lm.x, dz = z - lm.z;
  if (lm.tiles) return lm.tiles.has(dx + ',' + dz);
  return Math.abs(dx) <= lm.radius && Math.abs(dz) <= lm.radius;
}
