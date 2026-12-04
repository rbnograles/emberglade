import { Plan, roofOver } from './structures.js';
import { cellX, cellZ, regionCells, RGRID_X, RGRID_Z } from './region-map.js';
import { hash2 } from '../core/noise.js';

export const HERMITAGE_RADIUS = 14;

const placed = (t, extra = {}) => ({ t, placed: true, ...extra });

export function startLandMask(map) {
  const total = map.grid.length;
  const seen = new Uint8Array(total);
  const start = map.grid.findIndex((rid, i) => rid === map.start && map.land[i]);
  if (start < 0) return seen;
  const queue = [start];
  seen[start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head], x = i % RGRID_X, z = (i / RGRID_X) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= RGRID_X || nz >= RGRID_Z) continue;
      const next = nz * RGRID_X + nx;
      if (!seen[next] && map.land[next]) {
        seen[next] = 1;
        queue.push(next);
      }
    }
  }
  return seen;
}

function flatGround(gen, x, z, radius = 12) {
  const here = gen.natural(x, z);
  if (here.water || here.lava || here.ice) return null;
  for (const [dx, dz] of [[-radius, -radius], [radius, -radius], [-radius, radius], [radius, radius], [0, -radius], [0, radius], [-radius, 0], [radius, 0]]) {
    const tile = gen.natural(x + dx, z + dz);
    if (tile.water || tile.lava || tile.ice || Math.abs(tile.h - here.h) > 5) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

function clearOfSites(gen, x, z) {
  if (gen.settlementsNear?.(x, z, 80)?.length) return false;
  if (gen.camp && Math.hypot(x - gen.camp.x, z - gen.camp.z) < 80) return false;
  if (gen.beginningCity && Math.hypot(x - gen.beginningCity.x, z - gen.beginningCity.z) < 100) return false;
  if (gen.exileCity && Math.hypot(x - gen.exileCity.x, z - gen.exileCity.z) < 180) return false;
  if (gen.landmarksNear?.(x, z, 50)?.length) return false;
  if (gen.twelve) for (const site of gen.twelve.values()) if (Math.hypot(x - site.x, z - site.z) < 80) return false;
  if (gen.fixedDungeons) for (const site of gen.fixedDungeons.values()) if (Math.hypot(x - site.x, z - site.z) < 80) return false;
  if (gen.fortresses) for (const site of gen.fortresses.values()) if (Math.hypot(x - site.x, z - site.z) < 160) return false;
  for (const site of gen.hermitages ?? []) if (Math.hypot(x - site.x, z - site.z) < HERMITAGE_RADIUS * 3) return false;
  return true;
}

function makePlan() {
  const plan = new Plan();
  for (let z = -12; z <= 12; z++) for (let x = -12; x <= 12; x++) plan.floor(x, z, 'stone_floor');
  for (let i = -12; i <= 12; i++) {
    plan.obj(i, -12, placed('fence'));
    if (Math.abs(i) > 2) plan.obj(i, 12, placed('fence'));
    plan.obj(-12, i, placed('fence'));
    plan.obj(12, i, placed('fence'));
  }
  plan.obj(-3, 12, placed('standing_stone'));
  plan.obj(3, 12, placed('standing_stone'));

  for (let z = -10; z <= -3; z++) for (let x = -7; x <= 7; x++) {
    const edge = x === -7 || x === 7 || z === -10 || z === -3;
    const door = z === -3 && Math.abs(x) <= 1;
    plan.put(x, z, 0, edge && !door ? placed('timber_wall') : door && x === 0 ? placed('door', { open: true, rotation: 0 }) : null, 'wood_floor');
  }
  roofOver(plan, -7, 7, -10, -3, 1, 'shingle', 'x');
  plan.obj(-5, -8, placed('shelf'));
  plan.obj(5, -8, placed('standing_stone'));
  plan.obj(0, -7, placed('table'));

  for (let k = 0; k < 12; k++) {
    const angle = (k / 12) * Math.PI * 2;
    plan.obj(Math.round(Math.cos(angle) * 6), Math.round(Math.sin(angle) * 6 + 3), placed('standing_stone'));
  }
  for (const [x, z] of [[-9, 7], [-6, 8], [6, 8], [9, 7]]) plan.obj(x, z, placed('standing_stone'));
  return plan;
}

/**
 * Constructs Master Kaien's compact dojo, yard, and sparring ring at an exact saved spot.
 *
 * How: Builds one deterministic `Plan` around the supplied center and snaps its yard height.
 * Why: Save restoration must not re-run placement or move an established teacher.
 * Benefits:
 * - Stable NPC home and collision footprint across loads.
 *
 * @param {Object} gen - World generator.
 * @param {{x:number,z:number}} spot - Saved center coordinates.
 * @param {Object} teacher - Teacher definition.
 * @returns {Object} Hermitage descriptor.
 */
export function hermitageAtSpot(gen, spot, teacher) {
  const x = Math.round(spot.x), z = Math.round(spot.z);
  return {
    x,
    z,
    h: flatGround(gen, x, z) ?? Math.max(0, Math.round(gen.natural(x, z).h * 2) / 2),
    radius: HERMITAGE_RADIUS,
    pathId: teacher.pathId,
    teacherId: teacher.id,
    island: true,
    cells: makePlan().cells,
  };
}

/**
 * Plans one teacher hermitage on land disconnected from the starter landmass.
 *
 * How: Flood-fills the starter component on the region grid, then searches first-sub-band autumn,
 * later autumn, and pine region cells in deterministic distance/hash order for dry clear ground.
 * Why: The teacher fantasy promises a genuine island journey rather than another mainland marker.
 * Benefits:
 * - Continental-scale placement remains seed-stable and Phase 2 can reuse tier preferences.
 *
 * @param {Object} gen - World generator.
 * @param {Object} teacher - Teacher definition with ordered `tiers`.
 * @returns {Object|null} Planned descriptor or `null` when no valid island footprint exists.
 */
export function planHermitage(gen, teacher) {
  const map = gen.regionMap, startMask = startLandMask(map);
  const salt = [...String(teacher.id ?? teacher.pathId ?? '')].reduce((n, ch) => ((n * 33) ^ ch.charCodeAt(0)) | 0, 1703);
  const tiers = teacher.tiers ?? [];
  const regions = map.regions
    .filter((region) => !region.sea && tiers.includes(region.tier))
    .sort((a, b) => tiers.indexOf(a.tier) - tiers.indexOf(b.tier) || a.sub - b.sub || a.dist - b.dist || a.rid - b.rid);
  for (const region of regions) {
    const cells = regionCells(map, region.rid)
      .map(([x, z], index) => ({ x, z, index, order: Math.hypot(x - region.x, z - region.z) + hash2(index, region.rid, gen.seed + salt) * 12 }))
      .sort((a, b) => a.order - b.order);
    for (const cell of cells) {
      const index = cellZ(cell.z) * RGRID_X + cellX(cell.x);
      if (!map.land[index] || startMask[index]) continue;
      const x = Math.round(cell.x + (hash2(index, 1, gen.seed + salt) - 0.5) * 18);
      const z = Math.round(cell.z + (hash2(index, 2, gen.seed + salt) - 0.5) * 18);
      if (gen.regionAt(x, z).rid !== region.rid || gen.natural(x, z).water) continue;
      if (flatGround(gen, x, z) === null || !clearOfSites(gen, x, z)) continue;
      return hermitageAtSpot(gen, { x, z }, teacher);
    }
  }
  return null;
}

/**
 * Checks whether a tile lies inside a hermitage's compact square footprint.
 *
 * How: Uses the descriptor radius around its stable center.
 * Why: Worldgen, spawning, and arena cleanup need the same footprint.
 * Benefits:
 * - Structure terrain and gameplay boundaries cannot drift apart.
 *
 * @param {Object|null} site - Hermitage descriptor.
 * @param {number} x - World X tile.
 * @param {number} z - World Z tile.
 * @returns {boolean} Whether the tile is covered.
 */
export function hermitageCovers(site, x, z) {
  return !!site && Math.abs(x - site.x) <= site.radius && Math.abs(z - site.z) <= site.radius;
}
