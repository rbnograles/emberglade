import { hash2 } from '../core/noise.js';
import { turnedRoof } from './castle-roofs.js';

// Landmarks: a lighthouse on the coast, a ruined tower inland and a pier running out into the sea.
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

class Plan {
  constructor() { this.cells = new Map(); }
  at(x, z) {
    const k = x + ',' + z;
    let c = this.cells.get(k);
    if (!c) this.cells.set(k, (c = { obj: null, floor: null, roof: null, up: null }));
    return c;
  }
  up(x, z, level) {
    const c = this.at(x, z);
    c.up ??= {};
    return (c.up[level] ??= { obj: null, floor: null, roof: null });
  }
}

// the square roof of a tower of radius 2, laid from the same pieces the castle towers use
function roofOf(dx, dz) {
  const ring = Math.max(Math.abs(dx), Math.abs(dz));
  if (!ring) return 'castle_peak_2';
  const tier = 2 - ring;
  if (Math.abs(dx) === Math.abs(dz)) return turnedRoof('castle_corner_' + tier, dz < 0 ? (dx < 0 ? 0 : 3) : (dx < 0 ? 1 : 2));
  return turnedRoof('castle_slope_' + tier, Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 1 : 3) : (dz < 0 ? 0 : 2));
}

// A tower five by five, three storeys when whole: a stair up the west side of its hall, the door to the
// south. `ruin` takes bites out of the walls, leaves no roof and no top storey, and leaves a chest above.
function tower(rand, ruin) {
  const plan = new Plan(), storeys = ruin ? 2 : 3;
  for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) {
    const edge = Math.abs(x) === 2 || Math.abs(z) === 2, corner = Math.abs(x) === 2 && Math.abs(z) === 2;
    const bay = edge && !corner && (x + z) % 2 === 0, door = x === 0 && z === 2;
    plan.at(x, z).floor = 'stone_floor';
    if (edge && !(ruin && !door && rand() < 0.25)) plan.at(x, z).obj = door ? placed('door', { open: false, rotation: 0 }) : placed(bay ? 'window' : 'stone_wall');
    for (let l = 1; l < storeys; l++) {
      const c = plan.up(x, z, l);
      c.floor = edge ? null : 'wood_floor';
      if (edge && !(ruin && rand() < 0.45)) c.obj = placed(bay && l === 1 ? 'window' : 'stone_wall');
      if (ruin && !edge && rand() < 0.3) c.floor = null; // the floor has rotted through
    }
    if (!ruin) plan.up(x, z, storeys - 1).roof = roofOf(x, z);
  }
  // The stairs climb north (a stair arrives one level up, a tile north of itself) and their feet are
  // in the open hall. First flight on the west side, to a landing at the north; walk round the east
  // side to the foot of the second flight in the middle.
  plan.at(-1, 0).obj = placed('stone_stairs', { rotation: 3 });
  plan.up(-1, 0, 1).floor = null;
  plan.up(-1, -1, 1).floor = 'wood_floor'; // the landing
  if (!ruin) {
    plan.up(0, 0, 1).obj = placed('stone_stairs', { rotation: 3 });
    plan.up(0, 0, 2).floor = null;
    plan.up(0, -1, 2).floor = 'wood_floor';
    plan.up(1, 0, 2).obj = placed('lantern');
    plan.up(1, -1, 2).obj = placed('chart_table');
  } else {
    plan.up(0, 0, 1).obj = placed('chest');
    plan.up(0, 0, 1).floor = 'wood_floor'; // the chest never hangs over a hole
    plan.at(1, -1).obj = placed('planter');
  }
  if (ruin) plan.at(0, 0).obj = placed('campfire');
  else plan.at(1, 1).obj = placed('table');
  // the landing and the foot of the stairs are never lost to rot
  if (ruin) for (const [x, z] of [[-1, -1], [0, 0]]) plan.up(x, z, 1).floor = 'wood_floor';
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
  plan.at(-1, 0).obj = placed('chest');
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
  if (hash2(cellX, cellZ, seed + 601) >= CHANCE) return null;
  const roll = hash2(cellX, cellZ, seed + 602), kind = roll < 0.35 ? 'ruin' : roll < 0.6 ? 'lighthouse' : roll < 0.8 ? 'pier' : 'wreck';
  const x0 = cellX * LCELL + LMARGIN, span = LCELL - LMARGIN * 2;
  const pick = (n) => [x0 + Math.floor(hash2(cellX, cellZ, seed + 610 + n * 2) * span), cellZ * LCELL + LMARGIN + Math.floor(hash2(cellX, cellZ, seed + 611 + n * 2) * span)];
  const names = { ruin: 'Ruined Tower', lighthouse: 'Lighthouse', pier: 'Pier', wreck: 'Shipwreck' };
  let n = 0;
  const rand = () => hash2(cellX * 5 + n, cellZ * 11 - n++, seed + 620);
  const make = (x, z, h, extra) => ({ kind, name: names[kind], x, z, h, key: cellX + ',' + cellZ, ...extra });

  if (kind === 'ruin') {
    for (let k = 0; k < 8; k++) {
      const [x, z] = pick(k);
      if (Math.hypot(x, z) < NEAR_ORIGIN || !clear(x, z)) continue;
      const t = natural(x, z);
      if (!LOWLAND.has(t.biome) || t.shore) continue;
      const h = level(natural, x, z, 4);
      if (h !== null) return make(x, z, h, { radius: 3, cells: tower(rand, true) });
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
      for (let i = 1; i <= (kind === 'pier' ? PIER_LENGTH + 1 : 3) && sea; i++) {
        const t = natural(x + dx * i, z + dz * i);
        sea = t.water && t.salt;
      }
      if (!sea || !clear(x, z)) continue;
      if (kind === 'pier') {
        // the deck runs out from the beach, three wide: the beach beside it must not be a wall of rock
        const cells = pier(d), tiles = new Set(cells.keys());
        return make(x, z, 0, { radius: PIER_LENGTH + 1, tiles, cells, dir: d, deck: true });
      }
      if (kind === 'wreck') {
        // lying on the beach, three tiles in from the water's edge
        const cx = x - dx * 3, cz = z - dz * 3, h = level(natural, cx, cz, 3, 1.5);
        if (h !== null) return make(cx, cz, h, { radius: 3, cells: wreck(rand) });
        continue;
      }
      const cx = x - dx * 4, cz = z - dz * 4, h = level(natural, cx, cz, 3, 1.5);
      if (h !== null && LOWLAND.has(natural(cx, cz).biome)) return make(cx, cz, h, { radius: 3, cells: tower(rand, false), lit: true });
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
