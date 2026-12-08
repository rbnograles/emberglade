/**
 * World Site Ground Flattening, Cell Lookup, and Landmark Cache Helpers (`world/world-sites.js`).
 *
 * How: Extracts NPC/world site ground rules (Caldera, Settlements, Hesper's camp, City of Beginning,
 * Velaris Exile City, Path Teacher hermitages, Sunken Colosseum, the Twelve, Landmarks, Dungeons,
 * Fortresses), `groundBlock()`, `settledCellAt()`, and landmark treasure/lighting helpers out of
 * `world/worldgen.js`.
 * Why: `worldgen.js` had grown past 1,350 lines by mixing core terrain/biome noise generation with
 * every NPC settlement, quest house, city, fortress, and landmark overlay.
 * Benefits:
 * - Keeps `worldgen.js` lean and focused on terrain, climate, and biome generation.
 * - Centralizes all site priority ordering in one easy-to-audit module with zero circular imports.
 *
 * @module world/world-sites
 */
import { hash2 } from '../../core/noise.js';
import { settlementGround, castleWater } from '../settlements/structures.js';
import { blossomLake, blossomRetainingBase } from '../settlements/blossom-village.js';
import { fortressGround } from '../settlements/fortresses.js';
import { colosseumTile } from '../features/colosseum.js';
import { calderaGround } from '../features/caldera.js';
import { MATERIALS, LEGACY_FLOOR_BLOCKS } from '../terrain/blocks.js';
import { chestTier, CHEST_TIERS } from '../features/chests.js';

export const LIGHT_RADIUS = 28; // how far a lighthouse's light keeps the night's creatures off
export const RUIN_RADIUS = 12; // and a restored tower's

/**
 * Resolves the top terrain block for a planned ground floor cell: its own building block indoors
 * (under a roof or upper layer) and brown earth outdoors (matching earth roads).
 *
 * @param {Object|null} cell - Planned site cell `{ obj, floor, roof, up }`.
 * @returns {string|null} Terrain material id for `tile.put`, or `null` when unfloored.
 */
export function groundBlock(cell, pavedOutdoors = false) {
  const id = cell?.floor;
  if (!id) return null;
  const covered = !!cell.roof || Object.values(cell.up ?? {}).some((u) => u && (u.obj || u.floor || u.roof));
  if (!covered && !pavedOutdoors) return 'earth';
  if (id === 'stone_floor' || id === 'paving') return 'stone_bricks';
  const block = LEGACY_FLOOR_BLOCKS[id] ?? id;
  return MATERIALS[block] && !MATERIALS[block].slab ? block : 'stone_bricks';
}

/**
 * Applies terrain leveling, water carving, and settlement flags for whichever world site covers `(x, z)`.
 *
 * How: Evaluates sites in strict priority order (Caldera → Settlements → Hesper's camp → City of
 * Beginning → Velaris → Hermitages → Sunken Colosseum → Twelve → Landmarks → Dungeons → Fortresses)
 * and mutates `t` in place with the matching leveled elevation and `settled: true`.
 * Why: Removes 65+ lines of site-specific terrain branches from `Worldgen.build()`.
 * Benefits: Identical site precedence in one reusable helper.
 *
 * @param {import('../generation/worldgen.js').Worldgen} gen - Worldgen instance providing `*At(x, z)` queries.
 * @param {Object} t - Mutable natural tile object being built.
 * @param {number} x - Tile X coordinate.
 * @param {number} z - Tile Z coordinate.
 * @param {boolean} landmarks - Whether landmarks are included in this lookup.
 * @returns {{ st: Object|null, camp: Object|null, cal: Object|null, anySite: boolean }} Matched site flags.
 */
export function applySiteGround(gen, t, x, z, landmarks) {
  const cal = gen.calderaAt(x, z);
  if (cal) {
    Object.assign(t, { h: calderaGround(cal, x, z, t.h), bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    return { st: null, camp: null, cal, anySite: true };
  }
  const st = gen.settlementAt(x, z);
  if (st) {
    const h = settlementGround(st, x, z, t.h);
    if (st.court || st.shape === 'mountain_merge') {
      t.cliff = true;
      if (t.water || t.lava || t.ice) t.biome = 'meadow';
    }
    Object.assign(t, { h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    if (st.layout === 'blossom_lake') {
      t.settlementLayout = st.layout;
      const base = blossomRetainingBase(st, x, z);
      if (base !== null) t.retainingBase = base;
    }
    const water = st.court ? castleWater(st, x, z, h)
      : st.layout === 'blossom_lake' ? blossomLake(st, x, z) : null;
    if (water) Object.assign(t, { ...water, water: true });
    return { st, camp: null, cal: null, anySite: true };
  }
  const camp = gen.campAt(x, z);
  if (camp) {
    Object.assign(t, { h: camp.approach?.get(`${x - camp.x},${z - camp.z}`) ?? camp.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    return { st: null, camp, cal: null, anySite: true };
  }
  const begin = gen.beginningCityAt(x, z);
  if (begin) {
    Object.assign(t, { h: begin.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    return { st: null, camp: null, cal: null, anySite: true };
  }
  const exile = gen.exileCityAt(x, z);
  if (exile) {
    Object.assign(t, { h: exile.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    return { st: null, camp: null, cal: null, anySite: true };
  }
  const hermitage = gen.hermitageAt(x, z);
  if (hermitage) {
    Object.assign(t, { h: hermitage.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    return { st: null, camp: null, cal: null, anySite: true };
  }
  const col = gen.colosseumAt(x, z);
  if (col) {
    const c = colosseumTile(col, x - col.x, z - col.z);
    Object.assign(t, { h: c.h, bed: c.bed ?? null, water: !!c.water, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, paved: true, cliff: c.cliff, slabs: c.slabs, land: undefined, path: undefined, biome: t.biome === 'sand' || t.biome === 'winter' ? t.biome : 'meadow' });
    return { st: null, camp: null, cal: null, anySite: true };
  }
  const seal = gen.twelveAt(x, z);
  if (seal) {
    if (seal.sea) {
      if (t.water) Object.assign(t, { h: 0, bed: null, water: false, salt: false, shore: true, boiling: false });
      t.settled = true;
    } else Object.assign(t, { h: seal.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    return { st: null, camp: null, cal: null, anySite: true };
  }
  const lm = gen.noLandmarks || !landmarks ? null : gen.landmarkAt(x, z);
  if (lm) {
    if (lm.deck) {
      if (t.water) Object.assign(t, { h: 0, bed: null, water: false, salt: false, shore: true, boiling: false });
    } else Object.assign(t, { h: lm.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, slabs: undefined, land: undefined, path: undefined });
    t.settled = true;
    return { st: null, camp: null, cal: null, anySite: true };
  }
  const dg = gen.dungeonAt(x, z);
  if (dg) {
    if (dg.sunken) Object.assign(t, { bed: dg.h, settled: true });
    else Object.assign(t, { h: dg.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, slabs: undefined, land: undefined, path: undefined, settled: true });
    return { st: null, camp: null, cal: null, anySite: true };
  }
  const ft = gen.fortressAt(x, z);
  if (ft) {
    const fh = fortressGround(ft, x, z, t.h);
    Object.assign(t, { h: fh, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, slabs: undefined, land: undefined, path: undefined, settled: true });
    return { st: null, camp: null, cal: null, anySite: true };
  }
  return { st: null, camp: null, cal: null, anySite: false };
}

/**
 * Returns the planned blueprint cell (`{ obj, floor, roof, up }`) for whichever site covers `(x, z)`, or `null`.
 *
 * @param {import('../generation/worldgen.js').Worldgen} gen - Worldgen instance.
 * @param {number} x - Tile X coordinate.
 * @param {number} z - Tile Z coordinate.
 * @returns {Object|null} Planned cell or `null`.
 */
export function settledCellAt(gen, x, z) {
  const cal = gen.calderaAt(x, z);
  if (cal) return cal.cells.get((x - cal.x) + ',' + (z - cal.z)) ?? null;
  const st = gen.settlementAt(x, z);
  if (st) return st.cells.get((x - st.x) + ',' + (z - st.z)) ?? null;
  const camp = gen.campAt(x, z);
  if (camp) return camp.cells.get((x - camp.x) + ',' + (z - camp.z)) ?? null;
  const begin = gen.beginningCityAt(x, z);
  if (begin) return begin.cells.get((x - begin.x) + ',' + (z - begin.z)) ?? null;
  const exile = gen.exileCityAt(x, z);
  if (exile) return exile.cells.get((x - exile.x) + ',' + (z - exile.z)) ?? null;
  const hermitage = gen.hermitageAt(x, z);
  if (hermitage) return hermitage.cells.get((x - hermitage.x) + ',' + (z - hermitage.z)) ?? null;
  const col = gen.colosseumAt(x, z);
  if (col) return col.cells.get((x - col.x) + ',' + (z - col.z)) ?? null;
  const seal = gen.twelveAt(x, z);
  if (seal) return seal.cells.get((x - seal.x) + ',' + (z - seal.z)) ?? null;
  const lm = gen.noLandmarks ? null : gen.landmarkAt(x, z);
  if (lm) return lm.cells.get((x - lm.x) + ',' + (z - lm.z)) ?? null;
  const dg = gen.dungeonAt(x, z);
  if (dg) return dg.cells.get((x - dg.x) + ',' + (z - dg.z)) ?? null;
  const ft = gen.fortressAt(x, z);
  return ft ? ft.cells.get((x - ft.x) + ',' + (z - ft.z)) ?? null : null;
}

/**
 * Computes and caches the deterministic buried treasure chest coordinates for a landmark.
 *
 * @param {import('../generation/worldgen.js').Worldgen} gen - Worldgen instance.
 * @param {Object} lm - Landmark descriptor.
 * @returns {{ x: number, z: number }|null} Treasure coordinates or `null`.
 */
export function cacheForLandmark(gen, lm) {
  if (lm.cache !== undefined) return lm.cache;
  lm.cache = null;
  for (let k = 0; k < 8 && !lm.cache; k++) {
    const a = (hash2(lm.x, lm.z, gen.seed + 640) + k / 8) * Math.PI * 2;
    const r = 10 + hash2(lm.x, lm.z, gen.seed + 641 + k) * 14;
    const x = Math.round(lm.x + Math.cos(a) * r), z = Math.round(lm.z + Math.sin(a) * r);
    const t = gen.tile(x, z);
    if (t.water || t.lava || t.ice || t.boiling || t.shore || t.land || t.settled || t.path || t.road || t.slabs) continue;
    lm.cache = { x, z };
  }
  return lm.cache;
}

/**
 * Returns the buried treasure chest object if `(x, z)` matches a nearby landmark's cache.
 *
 * @param {import('../generation/worldgen.js').Worldgen} gen - Worldgen instance.
 * @param {number} x - Tile X coordinate.
 * @param {number} z - Tile Z coordinate.
 * @returns {Object|null} Treasure chest object or `null`.
 */
export function cacheAtPoint(gen, x, z) {
  for (const lm of gen.landmarksNear(x, z, 26)) {
    const c = cacheForLandmark(gen, lm);
    if (c && c.x === x && c.z === z) {
      return { t: 'treasure_chest', v: 0, tier: Math.min(CHEST_TIERS.length - 1, chestTier(gen.seed, x, z) + 1) };
    }
  }
  return null;
}

/**
 * Checks whether `(x, z)` falls within a lighthouse's beam or a restored ruined tower's safe light.
 *
 * @param {import('../generation/worldgen.js').Worldgen} gen - Worldgen instance.
 * @param {number} x - Tile X coordinate.
 * @param {number} z - Tile Z coordinate.
 * @returns {boolean} True when protected by landmark light.
 */
export function isLitNear(gen, x, z) {
  for (const lm of gen.landmarksNear(x, z, LIGHT_RADIUS)) {
    const reach = lm.lit ? LIGHT_RADIUS : gen.restored.has(lm.key) ? RUIN_RADIUS : 0;
    if (reach && Math.hypot(lm.x - x, lm.z - z) <= reach) return true;
  }
  return false;
}
