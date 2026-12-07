import { hash2 } from '../../core/noise.js';
import { regionCells } from '../geography/region-map.js';
import { landmarkNear } from './camp.js';
import { THRONE } from '../../game/story/throne.js';

// The Caldera of the Unmade (docs/world-lore.md): a sunken hall in the Volcano where the true Titan sits
// on its throne. Hesper names it once all twelve seals are in the player's keeping (game/finale.js). It
// is planned from the seed the first time a world needs it, then kept in the save so it never moves.
//
// Its ground, in tiles from its centre (dx, dz), the throne at the north (-z) end facing the stair at
// the south (+z):
//   the floor    dressed stone sunk DEPTH below the rim, out to FLOOR_R
//   the rim      a ledge at the rim's height out to RIM_R; beyond it the ground eases back to the land's
//                own height by EDGE_R, the site's reach
//   the stair    STEPS flights of stone steps cut down through the south rim, STAIR_HALF tiles either side
//                of the middle, between walls of rock. The Warden keeps its head (game/finale.js).
//   the throne   carved from the rock at the north end to THRONE (game/throne.js): a seat, an armrest
//                either side and a backrest that towers over the rim, a fire on each arm
//   twelve pillars round the floor, a fire on each: one to each seal
export const DEPTH = 6, STEPS = 8, FLOOR_R = 26, RIM_R = 30, EDGE_R = 36, STAIR_HALF = 2;
const STEP_RISE = DEPTH / STEPS; // 0.75: a stone step's rise (world/objects.js)
const STAIR_Z0 = FLOOR_R - STEPS + 1; // the bottom step; the top step rises to the rim at FLOOR_R + 1
const WARDEN_DZ = FLOOR_R + 3; // the Warden's post, on the rim at the stair's head
const PILLAR_R = 23, PILLAR_H = 4;
const PILLARS = [-60, -35, -10, 15, 40, 65].flatMap((deg) => [deg, 180 - deg]).map((deg) => {
  const a = (deg * Math.PI) / 180;
  return [Math.round(Math.cos(a) * PILLAR_R), Math.round(Math.sin(a) * PILLAR_R)];
});
const PILLAR_AT = new Set(PILLARS.map(([dx, dz]) => dx + ',' + dz));

// The Titan sits with its feet planted TITAN_DZ from the centre, facing the stair (+z). The seat's front
// edge stands THRONE.frontGap behind its feet; a tile dz covers dz - 0.5 to dz + 0.5.
export const TITAN_DZ = -12;
const SEAT_Z1 = Math.round(TITAN_DZ - THRONE.frontGap - 0.5); // the seat's front row
const SEAT_Z0 = SEAT_Z1 - THRONE.seatDepth + 1; // its back row
const BACK_Z1 = SEAT_Z0 - 1, BACK_Z0 = SEAT_Z0 - 3; // the backrest, three tiles thick
const HALF = Math.round(THRONE.seatWidth / 2); // the seat runs |dx| <= HALF
const ARM = HALF + 2; // an armrest each side, two tiles wide...
// ...reaching past the seat to a tile in front of the Titan's feet, where its hands hang over the ends
// (render/creature-rigs/special/titan-rig.js TITAN_SEAT.armRest.wrist, about 1.1 tiles ahead of the feet)
const ARM_Z1 = TITAN_DZ + 1;
// enemies face (cos dir, -sin dir) (game/game.js): -PI/2 looks toward +z, down the hall to the stair
export const TITAN_DIR = -Math.PI / 2;

// The throne's height over the floor at (dx, dz), or null off it.
function throneHeight(dx, dz) {
  const ax = Math.abs(dx);
  if (dz >= SEAT_Z0 && dz <= SEAT_Z1 && ax <= HALF) return THRONE.seatHeight;
  if (dz >= SEAT_Z0 && dz <= ARM_Z1 && ax > HALF && ax <= ARM) return THRONE.seatHeight + THRONE.armHeight;
  if (dz >= BACK_Z0 && dz <= BACK_Z1 && ax <= ARM) {
    // the backrest: a point over the middle, stepped down to its shoulders
    const top = THRONE.seatHeight + THRONE.backHeight;
    return ax <= 1 ? top + 4 : ax <= 3 ? top + 2 : ax <= HALF - 1 ? top : top - 3;
  }
  return null;
}
const onStair = (dx, dz) => Math.abs(dx) <= STAIR_HALF && dz >= STAIR_Z0 && dz <= FLOOR_R;
const stairWall = (dx, dz) => Math.abs(dx) > STAIR_HALF && Math.abs(dx) <= STAIR_HALF + 2 && dz >= STAIR_Z0 && dz <= FLOOR_R;

/**
 * The ground height of a caldera tile.
 *
 * @param {Object} site - The caldera (calderaAtSpot).
 * @param {number} x - Tile x.
 * @param {number} z - Tile z.
 * @param {number} h - The land's own height there.
 * @returns {number}
 */
export function calderaGround(site, x, z, h) {
  const dx = x - site.x, dz = z - site.z, d = Math.hypot(dx, dz), rim = site.h, floor = site.floor;
  const throne = throneHeight(dx, dz);
  if (throne !== null) return floor + throne;
  if (onStair(dx, dz)) return floor + (dz - STAIR_Z0) * STEP_RISE;
  if (stairWall(dx, dz)) return rim;
  if (PILLAR_AT.has(dx + ',' + dz)) return floor + PILLAR_H;
  if (d <= FLOOR_R) return floor;
  if (d <= RIM_R) return rim;
  const k = Math.min(1, (d - RIM_R) / (EDGE_R - RIM_R));
  return Math.max(0, Math.round((rim + (h - rim) * k) * 2) / 2);
}

const fixed = (t, extra = {}) => ({ t, placed: true, fixed: true, ...extra });

// What stands in the caldera: cells of { obj, floor, roof, up } keyed "dx,dz" from its centre.
function makeCells() {
  const cells = new Map();
  const put = (dx, dz, obj, floor = null) => cells.set(dx + ',' + dz, { obj, floor, roof: null, up: null });
  for (let dz = -FLOOR_R; dz <= FLOOR_R; dz++) {
    for (let dx = -FLOOR_R; dx <= FLOOR_R; dx++) {
      if (Math.hypot(dx, dz) > FLOOR_R || throneHeight(dx, dz) !== null || onStair(dx, dz) || stairWall(dx, dz) || PILLAR_AT.has(dx + ',' + dz)) continue;
      put(dx, dz, null, 'stone_floor');
    }
  }
  for (let dz = STAIR_Z0; dz <= FLOOR_R; dz++) for (let dx = -STAIR_HALF; dx <= STAIR_HALF; dx++) put(dx, dz, fixed('stone_steps', { rotation: 1 })); // rising toward +z
  for (const s of [-1, 1]) {
    for (const dz of [STAIR_Z0 + 1, STAIR_Z0 + 5, FLOOR_R + 2]) put(s * (STAIR_HALF + 1), dz, fixed('lantern')); // lanterns down the stair
    put(s * (HALF + 1), SEAT_Z0, fixed('campfire')); // a fire on the back of each arm of the throne, by the backrest
  }
  for (const [dx, dz] of PILLARS) put(dx, dz, fixed('campfire')); // the twelve fires
  return cells;
}

/**
 * The caldera at a kept spot: its ground, what stands in it, and where the Titan and the Warden are.
 *
 * @param {Object} gen - World generator.
 * @param {{x:number, z:number}} spot - Its centre.
 * @returns {Object} The site: { kind, name, x, z, h (the rim), floor, radius, cells, titan, warden, hall }.
 */
export function calderaAtSpot(gen, spot) {
  const x = Math.round(spot.x), z = Math.round(spot.z);
  const rim = Math.max(DEPTH + 1, Math.round(gen.natural(x, z).h * 2) / 2), floor = rim - DEPTH;
  const mid = (dx, dz) => ({ x: x + dx + 0.5, z: z + dz + 0.5 });
  return {
    kind: 'caldera', name: 'Caldera of the Unmade', x, z, h: rim, floor, radius: EDGE_R, cells: makeCells(),
    titan: { ...mid(0, TITAN_DZ), y: floor, dir: TITAN_DIR }, // its feet, before the throne
    warden: { ...mid(0, WARDEN_DZ), y: rim }, // the head of the stair
    // the Titan's arena: the whole bowl to just past the rim, throne end included, so a fight that moves
    // about the hall never steps out of it (stepping out heals a great creature to full, game.js)
    hall: { ...mid(0, 0), r: RIM_R + 2 },
  };
}

/**
 * Whether (x, z) lies in the caldera's square of ground.
 *
 * @param {Object|null} site
 * @param {number} x
 * @param {number} z
 * @returns {boolean}
 */
export const calderaCovers = (site, x, z) => !!site && Math.abs(x - site.x) <= site.radius && Math.abs(z - site.z) <= site.radius;

// Everything the caldera keeps its distance from: [x, z, how far].
function keepFrom(gen) {
  const out = [];
  const add = (s, r) => { if (s && Number.isFinite(s.x) && Number.isFinite(s.z)) out.push([s.x, s.z, r]); };
  add(gen.camp, 300);
  add(gen.beginningCity, 200);
  add(gen.exileCity, 220);
  for (const s of gen.twelve?.values() ?? []) add(s, 140);
  for (const s of gen.fortresses?.values() ?? []) add(s, 160);
  for (const s of gen.fixedDungeons?.values() ?? []) add(s, 90);
  for (const s of gen.hermitages ?? []) add(s, 90);
  return out;
}

// Volcano ground for the caldera at (x, z): dry, no sea or lake within its reach, the land round it no
// steeper than `rough`, and clear of every other place.
function fits(gen, x, z, keep, rough) {
  const here = gen.natural(x, z);
  if (here.water || here.lava || here.biome !== 'volcano') return false;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (const r of [RIM_R, EDGE_R]) {
      const t = gen.natural(x + Math.round(Math.cos(a) * r), z + Math.round(Math.sin(a) * r));
      if (t.water || Math.abs(t.h - here.h) > rough) return false;
    }
  }
  if (keep.some(([kx, kz, r]) => Math.hypot(x - kx, z - kz) < r)) return false;
  if (gen.settlementAt(x, z) || gen.settlementsNear(x, z, 100).length) return false;
  if (landmarkNear(gen, x, z, EDGE_R + 10)) return false;
  return !gen.dungeonsNear?.(x, z, EDGE_R + 20)?.length;
}

/**
 * Plans the caldera from the seed: in the Volcano, farthest region first, on ground that is not too steep
 * (eased once if none is), clear of the seals, cities, camps, fortresses, hermitages and landmarks.
 *
 * @param {Object} gen - World generator, with its other places already set.
 * @returns {Object|null} The site, or null in a world with no Volcano.
 */
export function planCaldera(gen) {
  const map = gen.regionMap, seed = gen.seed + 1277, keep = keepFrom(gen);
  const regions = (map?.regions ?? []).filter((r) => r.tier === 'volcano').sort((a, b) => (b.sub ?? 0) - (a.sub ?? 0) || a.rid - b.rid);
  for (const rough of [8, 16, Infinity]) {
    for (const r of regions) {
      const cells = regionCells(map, r.rid);
      const order = cells.map((c, i) => [c, hash2(i, 5, seed + r.rid)]).sort((a, b) => a[1] - b[1]);
      for (let i = 0; i < Math.min(400, order.length * 2); i++) {
        const [[cx, cz]] = order[i % order.length];
        const x = Math.round(cx + (hash2(i, 6, seed) - 0.5) * 28), z = Math.round(cz + (hash2(i, 7, seed) - 0.5) * 28);
        if (fits(gen, x, z, keep, rough)) return calderaAtSpot(gen, { x, z });
      }
    }
  }
  return null;
}

/**
 * The caldera for a world: where the save kept it, else planned once.
 *
 * @param {Object} gen - World generator.
 * @param {{x:number, z:number}|null} saved - Its kept centre.
 * @returns {Object|null}
 */
export function calderaFor(gen, saved) {
  if (Number.isInteger(saved?.x) && Number.isInteger(saved?.z)) return calderaAtSpot(gen, saved);
  return planCaldera(gen);
}
