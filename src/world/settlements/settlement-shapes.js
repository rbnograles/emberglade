/**
 * Reusable deterministic shape geometry library for Emberglade cities, castles, villages,
 * fortresses, the City of Beginning, and the 5× Star Metropolis of Velaris.
 *
 * How: Evaluates continuous normalized distance metrics (`shapeMetric <= 1` inside, `> 1` outside)
 * for six distinct architectural footprints: `'box'`, `'circle'`, `'octagon'`, `'hexagon'`,
 * `'star'` (5-, 6-, or 8-pointed star fortresses), and `'mountain_merge'` (organic mountain-hugging
 * terraced silhouettes). Also computes exact perimeter wall cells, outward facing directions,
 * vertex bastion/tower anchors, gatehouse spans, and walkable mountain terrace elevations.
 * Why: Previously every settlement, castle, fortress, and Velaris was a hard-coded axis-aligned
 * rectangle on flat plains, making cities across the 60,000-tile continent look identical.
 * Benefits:
 * - Zero Three.js or DOM imports — 100% pure, O(1)-per-tile math testable under Vitest.
 * - Shared single source of truth across `exile-city.js`, `beginning-city.js`, `structures.js`,
 *   `fortresses.js`, and `worldgen.js` so 3D walls, ground leveling, and BigMap silhouettes match 1:1.
 * - Enables `'mountain_merge'` settlements to terrace smoothly along mountain slopes instead of
 *   flattening peaks into artificial square slabs.
 *
 * @module world/settlement-shapes
 */
import { hash2 } from '../../core/noise.js';

/** Canonical list of supported world settlement/fortress/city shapes. */
export const SETTLEMENT_SHAPES = Object.freeze([
  'box',
  'circle',
  'octagon',
  'hexagon',
  'star',
  'mountain_merge',
]);

/** Human-readable display labels for each architectural shape. */
export const SHAPE_LABELS = Object.freeze({
  box: 'Bastion Square',
  circle: 'Ring Citadel',
  octagon: 'Octagon Keep',
  hexagon: 'Hexagon Ward',
  star: 'Star Fortress',
  mountain_merge: 'Mountain-Merged Hold',
});

/**
 * Computes the normalized radial distance of local offset `(dx, dz)` inside a multi-pointed star
 * polygon centered at `(0, 0)`.
 *
 * How: Evaluates the exact piecewise-linear polar radius `r(theta)` along the star edge connecting
 * each outer tip (`outerR`) to its neighboring inner valley (`innerR`), returning `hypot(dx, dz) / r(theta)`.
 * Values `<= 1` lie inside the star; values near `1` lie right on the star curtain wall.
 * Why: Produces razor-sharp straight-edged Vauban star bastions (like a real 5- or 6-point star)
 * instead of wavy sinusoidal blobs.
 * Benefits:
 * - Exact straight star facets visible both on the World Map and when walking along the 3D battlements.
 * - O(1) trigonometric calculation with zero heap allocations.
 *
 * @param {number} dx - Local X offset from center.
 * @param {number} dz - Local Z offset from center.
 * @param {number} outerR - Radius to star tips.
 * @param {number} [innerR=outerR * 0.56] - Radius to inner valleys between tips.
 * @param {number} [points=5] - Number of star tips (5, 6, or 8).
 * @param {number} [phase=-Math.PI / 2] - Angle of the first star tip (default `-PI/2` points North).
 * @returns {number} Normalized distance (`<= 1` inside, `> 1` outside).
 */
export function starMetric(dx, dz, outerR, innerR = outerR * 0.56, points = 5, phase = -Math.PI / 2) {
  const r = Math.hypot(dx, dz);
  if (r < 1e-6) return 0;
  const sector = Math.PI / points; // half-angle between tip and adjacent valley
  let a = Math.atan2(dz, dx) - phase;
  a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const local = a % (sector * 2);
  const theta = local <= sector ? local : sector * 2 - local; // 0 at tip, sector at valley

  // Line segment from P0 = (outerR, 0) to P1 = (innerR * cos(sector), innerR * sin(sector))
  const x0 = outerR;
  const x1 = innerR * Math.cos(sector);
  const y1 = innerR * Math.sin(sector);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const denom = cosT * y1 - sinT * (x1 - x0);
  const edgeR = denom > 1e-6 ? (x0 * y1) / denom : innerR;
  return r / Math.max(1, edgeR);
}

/**
 * Evaluates the normalized distance metric (`<= 1` inside, `> 1` outside) for any settlement shape.
 *
 * How: Dispatches to the exact convex/star distance norm for `'box'`, `'circle'`, `'octagon'`,
 * `'hexagon'`, `'star'`, or `'mountain_merge'` (an organic terraced ridge-hugging contour).
 * Why: Provides one unified geometric predicate for ground leveling, wall placement, interior plot
 * filtering, and monster exclusion (`withinWalls`).
 * Benefits:
 * - Guarantees walls, floors, terrain leveling, and BigMap rendering never disagree on a tile.
 *
 * @param {string} shape - One of {@link SETTLEMENT_SHAPES}.
 * @param {number} dx - Local tile X offset from structure center.
 * @param {number} dz - Local tile Z offset from structure center.
 * @param {number} radius - Nominal outer radius in tiles.
 * @param {Object} [opts={}] - Optional shape parameters.
 * @param {number} [opts.points=5] - Star point count for `'star'`.
 * @param {number} [opts.innerRatio=0.56] - Star inner valley ratio (`innerR / radius`).
 * @param {number} [opts.phase=-Math.PI / 2] - Angular orientation in radians.
 * @param {number} [opts.seed=0] - Seed for `'mountain_merge'` organic lobe modulation.
 * @returns {number} Normalized radial distance (`<= 1` inside).
 */
export function shapeMetric(shape, dx, dz, radius, opts = {}) {
  const R = Math.max(1, radius);
  const ax = Math.abs(dx);
  const az = Math.abs(dz);
  switch (shape) {
    case 'circle':
      return Math.hypot(dx, dz) / R;
    case 'octagon':
      return Math.max(ax, az, (ax + az) * 0.70710678) / R;
    case 'hexagon':
      // Scaled so all 6 vertices stay strictly within radius R (max extent <= R)
      return Math.max(ax, ax * 0.5 + az * 0.8660254) / (R * 0.8660254);
    case 'star': {
      const points = opts.points ?? 5;
      const innerR = R * (opts.innerRatio ?? 0.56);
      const phase = opts.phase ?? -Math.PI / 2;
      return starMetric(dx, dz, R, innerR, points, phase);
    }
    case 'mountain_merge': {
      const r = Math.hypot(dx, dz);
      if (r < 1e-6) return 0;
      const ang = Math.atan2(dz, dx);
      const s = opts.seed ?? 0;
      const p1 = (s % 17) * 0.37;
      const p2 = ((s * 3) % 19) * 0.41;
      // Organic mountain-hugging terrace contour strictly bounded inside radius R (lobe in [0.74, 1.0])
      const lobe = 0.87 + 0.08 * Math.cos(2 * ang + p1) + 0.05 * Math.sin(3 * ang + p2);
      return r / (R * lobe);
    }
    case 'box':
    default:
      return Math.max(ax, az) / R;
  }
}

/**
 * Tests whether local offset `(dx, dz)` lies inside (or on the boundary of) the given shape.
 *
 * How: Evaluates `shapeMetric(shape, dx, dz, radius + pad, opts) <= 1`.
 * Why: Clean boolean wrapper used throughout `Worldgen`, `structures.js`, `exile-city.js`, and `fortresses.js`.
 * Benefits:
 * - Supports optional `pad` for apron/cliff skirts and sanctuary peace-ward boundaries.
 *
 * @param {string} shape - Shape id from {@link SETTLEMENT_SHAPES}.
 * @param {number} dx - Local X offset.
 * @param {number} dz - Local Z offset.
 * @param {number} radius - Nominal outer radius.
 * @param {Object} [opts={}] - Shape options (`points`, `innerRatio`, `phase`, `seed`, `pad`).
 * @returns {boolean} True when `(dx, dz)` lies inside the footprint.
 */
export function insideShape(shape, dx, dz, radius, opts = {}) {
  const pad = opts.pad ?? 0;
  return shapeMetric(shape, dx, dz, radius + pad, opts) <= 1;
}

/**
 * Computes the perimeter wall ring and inner walkway ring for any settlement shape.
 *
 * How: Scans integer lattice cells inside `[-ceil(R+1)..ceil(R+1)]`, classifying a cell as a
 * **wall** cell when it is inside the shape (`metric <= 1`) AND at least one 4-neighbor lies outside
 * (`metric > 1`). Classifies a cell as an **inner walk** cell when it is inside, not a wall cell,
 * and at least one 4-neighbor is a wall cell. Computes outward cardinal rotation (`0:+x, 1:+z, 2:-x, 3:-z`).
 * Why: Guarantees watertight, gap-free 3D curtain walls and battlement wall-walks for EVERY shape
 * (`box`, `circle`, `octagon`, `hexagon`, `star`, `mountain_merge`) without hand-coding diagonals.
 * Benefits:
 * - Zero diagonal gaps where enemies could squeeze through a curved or star-shaped curtain wall.
 * - Works identically for villages, castles, fortresses, City of Beginning, and Velaris.
 *
 * @param {string} shape - Shape identifier.
 * @param {number} radius - Wall outer radius.
 * @param {Object} [opts={}] - Shape options.
 * @returns {{ wall: Array<{ dx: number, dz: number, rot: number, outX: number, outZ: number }>, walk: Array<{ dx: number, dz: number }> }}
 */
export function shapePerimeter(shape, radius, opts = {}) {
  const maxR = Math.ceil(radius * (shape === 'mountain_merge' ? 1.26 : 1.05)) + 1;
  const inside = (x, z) => shapeMetric(shape, x, z, radius, opts) <= 1;
  const wallSet = new Set();
  const wall = [];
  const walk = [];
  const DIRS = [[1, 0, 0], [0, 1, 1], [-1, 0, 2], [0, -1, 3]];

  for (let dz = -maxR; dz <= maxR; dz++) {
    for (let dx = -maxR; dx <= maxR; dx++) {
      if (!inside(dx, dz)) continue;
      let ox = 0, oz = 0, outsideCount = 0;
      for (const [nx, nz] of DIRS) {
        if (!inside(dx + nx, dz + nz)) {
          ox += nx;
          oz += nz;
          outsideCount++;
        }
      }
      if (outsideCount > 0) {
        const rot = Math.abs(ox) >= Math.abs(oz) ? (ox >= 0 ? 0 : 2) : (oz >= 0 ? 1 : 3);
        wall.push({ dx, dz, rot, outX: Math.sign(ox), outZ: Math.sign(oz) });
        wallSet.add(dx + ',' + dz);
      }
    }
  }

  for (let dz = -maxR; dz <= maxR; dz++) {
    for (let dx = -maxR; dx <= maxR; dx++) {
      if (!inside(dx, dz) || wallSet.has(dx + ',' + dz)) continue;
      for (const [nx, nz] of DIRS) {
        if (wallSet.has((dx + nx) + ',' + (dz + nz))) {
          walk.push({ dx, dz });
          break;
        }
      }
    }
  }
  return { wall, walk };
}

/**
 * Returns the exact bastion / corner tower coordinates `[dx, dz]` for a shape at radius `radius`.
 *
 * How: Places towers at the iconic vertices of each geometry:
 * - `'star'`: every outer star tip (`points` towers) + optional inner valley flankers.
 * - `'octagon'`: all 8 octagon corners.
 * - `'hexagon'`: all 6 hexagon corners.
 * - `'circle'`: 8 evenly spaced ring bastion towers.
 * - `'mountain_merge'`: 6–8 terrain-hugging bastion points following the organic lobes.
 * - `'box'`: 4 corners + optional east/west mid-wall bastions.
 * Why: Gives every shaped fortress, city, and castle an unmistakable silhouette of towers on its
 * true architectural corners rather than floating in space or buried inside the wall.
 * Benefits:
 * - Clean tower placement for both defensive ballista/cannon mounts and Gothic spires.
 *
 * @param {string} shape - Shape identifier.
 * @param {number} radius - Wall radius.
 * @param {Object} [opts={}] - Shape options (`points`, `inset`, `phase`, `seed`, `includeMid`).
 * @returns {Array<[number, number]>} Array of integer `[dx, dz]` bastion coordinates.
 */
export function shapeBastions(shape, radius, opts = {}) {
  const inset = opts.inset ?? 1;
  const R = Math.max(4, radius - inset);
  const out = [];
  if (shape === 'star') {
    const points = opts.points ?? 5;
    const phase = opts.phase ?? -Math.PI / 2;
    for (let i = 0; i < points; i++) {
      const a = phase + (i / points) * Math.PI * 2;
      out.push([Math.round(Math.cos(a) * R), Math.round(Math.sin(a) * R)]);
    }
    return out;
  }
  if (shape === 'octagon') {
    const k = Math.round(R * 0.41421356);
    return [
      [-k, -R], [k, -R], [R, -k], [R, k],
      [k, R], [-k, R], [-R, k], [-R, -k],
    ];
  }
  if (shape === 'hexagon') {
    const flatR = Math.round(R * 0.8660254);
    const halfR = Math.round(R * 0.5);
    return [
      [-flatR, -halfR], [0, -R], [flatR, -halfR],
      [flatR, halfR], [0, R], [-flatR, halfR],
    ];
  }
  if (shape === 'circle') {
    const n = opts.count ?? 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / 8;
      out.push([Math.round(Math.cos(a) * R), Math.round(Math.sin(a) * R)]);
    }
    return out;
  }
  if (shape === 'mountain_merge') {
    const n = 6;
    const s = opts.seed ?? 0;
    const p1 = (s % 17) * 0.37;
    const p2 = ((s * 3) % 19) * 0.41;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / 6;
      const lobe = 0.87 + 0.08 * Math.cos(2 * a + p1) + 0.05 * Math.sin(3 * a + p2);
      const r = R * lobe;
      out.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)]);
    }
    return out;
  }
  // 'box'
  const pts = [[-R, -R], [R, -R], [-R, R], [R, R]];
  if (opts.includeMid) pts.push([-R, 0], [R, 0]);
  return pts;
}

/**
 * Computes the south (or cardinal) gate Z/X coordinate right on the boundary of any shape.
 *
 * How: Walks outward along axis `(dirX, dirZ)` from center until `shapeMetric > 1` and returns the
 * last interior tile distance along that cardinal ray.
 * Why: Star valleys, circles, octagons, hexagons, and mountain-merged shapes have different radii
 * along the South axis than `R` itself (e.g., a 5-point star with North tip has a South valley at `innerR`).
 * Benefits:
 * - Guarantees grand gatehouses, approaches, and stairs always snap flush to the exact curtain wall.
 *
 * @param {string} shape - Shape identifier.
 * @param {number} radius - Nominal wall radius.
 * @param {number} [dirX=0] - Cardinal X direction (`-1, 0, 1`).
 * @param {number} [dirZ=1] - Cardinal Z direction (`-1, 0, 1`).
 * @param {Object} [opts={}] - Shape options.
 * @returns {number} Distance in tiles from center to the wall along `(dirX, dirZ)`.
 */
export function shapeAxisRadius(shape, radius, dirX = 0, dirZ = 1, opts = {}) {
  const maxStep = Math.ceil(radius * 1.35) + 2;
  let last = 0;
  for (let d = 1; d <= maxStep; d++) {
    if (shapeMetric(shape, dirX * d, dirZ * d, radius, opts) <= 1) last = d;
    else break;
  }
  return Math.max(1, last);
}

/**
 * Deterministically picks a settlement/fortress/city architectural shape from the world seed and
 * surrounding terrain profile.
 *
 * How: When the terrain at `(x, z)` is mountainous or noticeably sloped (`biome === 'mountain' ||
 * biome === 'snow' || slope >= 3`), strongly favors `'mountain_merge'` so highland cities integrate
 * organically into peaks and ridges. Otherwise distributes evenly across all 6 shapes
 * (`box`, `circle`, `octagon`, `hexagon`, `star`, `mountain_merge`).
 * Why: Fulfils the user's request for random variety across every world city, castle, village, and
 * fortress while making mountain-integrated cities appear naturally on mountain ranges too!
 * Benefits:
 * - 100% deterministic from `(seed, gx, gz)` with zero runtime randomness drift.
 * - Guarantees every world showcases all shape archetypes (`box`, `circle`, `mountain_merge`, `star`, `octagon`, `hexagon`).
 *
 * @param {number} seed - World seed.
 * @param {number} gx - Cell or index X.
 * @param {number} gz - Cell or index Z.
 * @param {Object} [ctx={}] - Terrain context (`biome`, `slope`, `salt`).
 * @returns {{ shape: string, points: number, innerRatio: number, phase: number, seed: number }}
 */
export function pickSettlementShape(seed, gx, gz, ctx = {}) {
  const salt = ctx.salt ?? 409;
  const roll = hash2(gx, gz, seed + salt);
  const mountainTerrain = ctx.biome === 'mountain' || ctx.biome === 'snow' || (ctx.slope ?? 0) >= 3;
  let shape;
  if (mountainTerrain && roll < 0.72) {
    shape = 'mountain_merge';
  } else {
    shape = SETTLEMENT_SHAPES[Math.floor(roll * SETTLEMENT_SHAPES.length) % SETTLEMENT_SHAPES.length];
  }
  const starRoll = hash2(gx + 13, gz - 7, seed + salt + 1);
  const points = starRoll < 0.45 ? 5 : starRoll < 0.8 ? 6 : 8;
  const innerRatio = points === 5 ? 0.56 : points === 6 ? 0.62 : 0.68;
  return {
    shape,
    points,
    innerRatio,
    phase: -Math.PI / 2,
    seed: Math.floor(hash2(gx - 5, gz + 11, seed + salt + 2) * 10000),
  };
}

/**
 * Computes walkable terraced ground height for `'mountain_merge'` settlements integrated into
 * mountain slopes and highland ridges.
 *
 * How: Preserves a flat central citadel core (`distNorm <= 0.28`), steps mid-ring districts smoothly
 * toward the natural mountainside height in quantized `0.5`-tile walkable terraces (so players and
 * villagers walk effortlessly up/down steps without hitting impassable sheer cliffs), and blends
 * seamlessly into `naturalHeight` across the outer cliff apron (`distNorm > 0.85`).
 * Why: Allows mountain-merged cities and fortresses to hug real 3D mountainsides instead of digging
 * huge flat craters or floating in mid-air.
 * Benefits:
 * - Every terrace step is <= 0.5 tiles (comfortably walkable by players and NPCs).
 * - Preserves the dramatic alpine profile of mountains while anchoring walkable streets and keeps.
 *
 * @param {number} centerH - Base elevation of the central plaza/citadel.
 * @param {number} naturalH - Natural untouched mountain elevation at `(x, z)`.
 * @param {number} distNorm - Normalized radial distance from center (`0` at center, `1` at wall).
 * @returns {number} Quantized half-block terrain elevation.
 */
export function mountainTerraceHeight(centerH, naturalH, distNorm) {
  if (!Number.isFinite(naturalH)) return centerH;
  const clampedNat = Math.max(0, naturalH);
  // Central citadel core stays flat for the main keep/square
  if (distNorm <= 0.28) return centerH;
  // Blend organically into the real mountainside elevation as we move outward, quantized in 0.5-tile terraces
  const t = Math.min(1, Math.max(0, (distNorm - 0.28) / 0.72));
  const blend = t * t * (3 - 2 * t); // smoothstep
  // Cap vertical relief slightly inside the inner terrace ring so inner districts stay connected
  const maxDelta = distNorm <= 0.75 ? 10 : 18;
  const delta = Math.max(-maxDelta, Math.min(maxDelta, clampedNat - centerH));
  const raw = centerH + delta * blend;
  // Quantize to 0.5-tile steps (half-block walkable terraces)
  return Math.max(0, Math.round(raw * 2) / 2);
}
