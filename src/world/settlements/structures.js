// Finds settlement sites and exposes their plans to the world, map and game.
import { hash2 } from '../../core/noise.js';
import { placeNameFor } from '../geography/placenames.js';
import { blossomGround } from './blossom-village.js';
import { castleCovers, castleDescriptor, castleGround, CASTLE_CLIFF_EDGE } from './castle-city.js';
import { VillageGenerator, VILLAGE_R } from './village.js';
import { pickSettlementShape, insideShape, shapeMetric, mountainTerraceHeight, SHAPE_LABELS } from './settlement-shapes.js';

export { Plan } from './plan.js';
export { roofOver, roundTower, timberHouse, field, guildHall, inn, well, GUILD_BOARD, VILLAGE_GUILD_MASTER } from './building-kit.js';
export { CASTLE_WALL, CASTLE_CLIFF_EDGE, CASTLE_LOOKOUT, castleLookout, canalAt, castleWater, castleRebuiltAt, wardTownsfolk, withinWalls, castleTowers, castleWallPosts, castleGround } from './castle-city.js';
export { VILLAGE_R, villageRebuiltAt } from './village.js';

export const CELL = 448; // expanded grid cell accommodating 3× bigger cities & castles without cell overlap
const MARGIN = 64; // anchors keep safely inside their grid square
const LOWLAND = new Set(['meadow', 'autumn', 'blossom', 'pine', 'sand']);
const HIGHLAND = new Set(['mountain', 'snow', 'canyon']);

// Bumped when the houses a village builds change, so a save made before can let go of the edits it
// kept on tiles the new houses now stand on (see Game).
// 2: village house types. 3: the castle's river town (canals, terraced rows, a taller citadel).
export const SETTLEMENT_LAYOUT_VERSION = 3;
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
  if (st.court) return castleCovers(st, x, z);
  const dx = x - st.x;
  const dz = z - st.z;
  const maxR = st.radius + 16;
  if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) return false;
  return insideShape(st.shape ?? 'box', dx, dz, st.radius + 1, st.shapeSpec);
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
  if (st.layout === 'blossom_lake') return blossomGround(st, x, z, naturalHeight);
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
  const fullR = kind === 'village' ? VILLAGE_R : CASTLE_CLIFF_EDGE + 8;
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
    const drawn = () => (plan ??= VillageGenerator.generate(rand, shapeSpec, here.biome));
    return { ...st, biome: here.biome, radius: VILLAGE_R, get cells() { return drawn().cells; }, get spots() { return drawn().spots; }, get remade() { return drawn().remade; }, get houseTypes() { return drawn().types; } };
  }

  return castleDescriptor(st, seed, cellX, cellZ, natural, rand, CELL);
}
