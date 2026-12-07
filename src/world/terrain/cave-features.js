/**
 * Underground Cave Features, Chamber Hearts, and Rock-Seat Natural Spawns (`world/cave-features.js`).
 *
 * How: Extracts cave/chamber ore spawn tables (`CAVE`, `CHAMBER`), cave heart discovery (`heartForCell`,
 * `heartAtTile`, `heartsNearPoint`), cave floor rolls (`caveRoll`), and rock-overhang seat flora
 * (`seatNaturalForTile`) out of `world/worldgen.js`.
 * Why: Keeps `world/worldgen.js` focused on top-level terrain orchestration rather than underground
 * encounter tables and overhang flora rules.
 * Benefits:
 * - Cleaner, smaller `worldgen.js` with zero behavior change or circular imports.
 * - Independent unit-testable cave & rock-seat generation helpers.
 *
 * @module world/cave-features
 */
import { hash2 } from '../../core/noise.js';
import { BIOMES } from './biomes.js';
import { surfaces } from './columns.js';
import { seatLevel } from '../generation/worldstate.js';

export const UNDER_ROCK = new Set(['pebble', 'stick', 'boulder']);
export const CAVE_ROOF = 4;
export const HEART_CELL = 64;
export const HEART_CHANCE = 0.5;
export const HEART_REACH = 14;
export const KEEPER_WAKE = 12;

const SIDES4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Cave passage natural floor spawn table (includes cave-exclusive silver and gold veins). */
export const CAVE = [
  ['glowcap', 0.07], ['rock_crystal', 0.025], ['rock_silver', 0.022], ['rock_gold', 0.011],
  ['rock_coal', 0.015], ['rock_iron', 0.01], ['pebble', 0.015], ['stick', 0.005], ['boulder', 0.01],
];

/** Cave chamber natural floor spawn table (richer mineral veins and stalagmite spires). */
export const CHAMBER = [
  ['cave_spire', 0.07], ['glowcap', 0.11], ['rock_crystal', 0.05], ['rock_silver', 0.04], ['rock_gold', 0.022],
  ['rock_iron', 0.02], ['rock_copper', 0.02], ['rock_coal', 0.025], ['boulder', 0.01], ['pebble', 0.015],
];

const naturalSlabs = (t) => (t.h0 !== undefined ? t.slabs0 : t.slabs);

/**
 * Rolls a deterministic cave passage or chamber floor object for tile `(x, z)`.
 *
 * @param {number} seed - World seed.
 * @param {number} x - Tile X coordinate.
 * @param {number} z - Tile Z coordinate.
 * @param {boolean} [chamber=false] - True inside a wide chamber, false in a narrow passage.
 * @returns {{ t: string, v: number }|null} Spawned cave object or `null`.
 */
export function caveRoll(seed, x, z, chamber = false) {
  let r = hash2(x, z, seed + 31);
  for (const [id, chance] of chamber ? CHAMBER : CAVE) {
    if (r < chance) return { t: id, v: (hash2(x, z, seed + 32) * 4) | 0 };
    r -= chance;
  }
  return null;
}

/**
 * Finds and caches the chamber heart coordinates `{ x, z }` inside heart-grid cell `(cellX, cellZ)`.
 *
 * @param {import('../generation/worldgen.js').Worldgen} gen - Worldgen instance holding `this.hearts`.
 * @param {number} cellX - Heart grid X index.
 * @param {number} cellZ - Heart grid Z index.
 * @returns {{ x: number, z: number }|null} Chamber heart tile or `null`.
 */
export function heartForCell(gen, cellX, cellZ) {
  const key = cellX + ',' + cellZ;
  if (!gen.hearts.has(key)) {
    let heart = null;
    if (hash2(cellX, cellZ, gen.seed + 660) < HEART_CHANCE) {
      const mx = cellX * HEART_CELL + 16 + Math.floor(hash2(cellX, cellZ, gen.seed + 661) * (HEART_CELL - 32));
      const mz = cellZ * HEART_CELL + 16 + Math.floor(hash2(cellX, cellZ, gen.seed + 662) * (HEART_CELL - 32));
      let best = Infinity;
      for (let dz = -HEART_REACH; dz <= HEART_REACH; dz++) {
        for (let dx = -HEART_REACH; dx <= HEART_REACH; dx++) {
          const d = Math.hypot(dx, dz);
          if (d >= best || d > HEART_REACH) continue;
          const t = gen.tile(mx + dx, mz + dz);
          if (t.cave === 'chamber' && !t.water && !t.lava && !t.settled) {
            let room = 0;
            for (let oz = -2; oz <= 2; oz++) {
              for (let ox = -2; ox <= 2; ox++) {
                const n = gen.tile(mx + dx + ox, mz + dz + oz);
                if (n.cave === 'chamber' && !n.water && Math.abs(n.h - t.h) <= 1) room++;
              }
            }
            if (room < 15) continue;
            best = d;
            heart = { x: mx + dx, z: mz + dz };
          }
        }
      }
    }
    gen.hearts.set(key, heart);
  }
  return gen.hearts.get(key);
}

/**
 * Returns the chamber hoard chest if `(x, z)` is a cave heart, or `null`.
 *
 * @param {import('../generation/worldgen.js').Worldgen} gen - Worldgen instance.
 * @param {number} x - Tile X coordinate.
 * @param {number} z - Tile Z coordinate.
 * @returns {Object|null} Treasure chest descriptor or `null`.
 */
export function heartAtTile(gen, x, z) {
  const h = heartForCell(gen, Math.floor(x / HEART_CELL), Math.floor(z / HEART_CELL));
  return h && h.x === x && h.z === z
    ? { t: 'treasure_chest', v: 0, tier: 3 + (hash2(x, z, gen.seed + 663) < 0.3 ? 1 : 0) }
    : null;
}

/**
 * Collects every chamber heart within `radius` tiles of `(x, z)`.
 *
 * @param {import('../generation/worldgen.js').Worldgen} gen - Worldgen instance.
 * @param {number} x - Center X.
 * @param {number} z - Center Z.
 * @param {number} radius - Search radius in tiles.
 * @returns {Array<{ x: number, z: number }>} Matching hearts.
 */
export function heartsNearPoint(gen, x, z, radius) {
  const out = [];
  for (let cz = Math.floor((z - radius) / HEART_CELL); cz <= Math.floor((z + radius) / HEART_CELL); cz++) {
    for (let cx = Math.floor((x - radius) / HEART_CELL); cx <= Math.floor((x + radius) / HEART_CELL); cx++) {
      const h = gen.noChambers ? null : heartForCell(gen, cx, cz);
      if (h && Math.hypot(h.x - x, h.z - z) <= radius) out.push(h);
    }
  }
  return out;
}

/**
 * Computes natural objects growing on rock overhangs/ledges (seats) for tile `(x, z)`.
 *
 * @param {import('../generation/worldgen.js').Worldgen} gen - Worldgen instance.
 * @param {number} x - Tile X coordinate.
 * @param {number} z - Tile Z coordinate.
 * @returns {Object|null} Map `{ '@y': object }` or `null`.
 */
export function seatNaturalForTile(gen, x, z) {
  const t = gen.tile(x, z);
  if (t.seatObjs !== undefined) return t.seatObjs;
  if (t.stair || gen.arenaAt?.(x, z)) {
    t.seatObjs = null;
    return null;
  }
  let out = null;
  const nat = naturalSlabs(t);
  if (nat && !t.settled && !t.path && !t.water && !t.lava && !t.ice && !t.boiling && BIOMES[t.biome]) {
    const floors = surfaces(t);
    nat.forEach(([, top], k) => {
      if (nat.some(([lo]) => lo >= top - 1e-6)) return;
      if (!floors.some((f) => Math.abs(f - top) < 0.05)) return;
      let level = 0;
      for (const [dx, dz] of SIDES4) {
        if (surfaces(gen.tile(x + dx, z + dz)).some((f) => Math.abs(f - top) < 0.05)) level++;
      }
      if (level < 3) return;
      let r = hash2(x, z, gen.seed + 21 + k);
      for (const [id, chance] of BIOMES[t.biome].spawn) {
        const tree = id.startsWith('tree_');
        if (tree && level < 4) continue;
        const p = chance * (tree ? 0.4 : 0.7);
        if (r < p) {
          (out ??= {})[seatLevel(top)] = { t: id, v: (hash2(x, z, gen.seed + 22 + k) * 4) | 0 };
          return;
        }
        r -= p;
      }
    });
  }
  t.seatObjs = out;
  return out;
}
