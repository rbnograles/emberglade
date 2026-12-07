import { BIOMES, SHORE, WATER_COLORS, roofColour, bandOf, WATER_BAND_COLORS } from '../../world/terrain/biomes.js';
import { TIER_BORDER_ALPHA, TIER_COLORS_BY_INDEX, TIER_FILL_ALPHA, tileRegionIndex } from './map-tiers.js';

// The world map is drawn as square chunks, cached per zoom level, the way a web map is. Level L draws
// 2^L screen pixels per world tile: level -5 takes in a whole continent, level 6 shows each tile as a
// 64-pixel square with the trees, ores, floors and roofs on it. This module holds the pure parts: the
// chunk grid, the view maths and the terrain sampling. It runs both on the page and in map-worker.js.

export const CHUNK_PX = 256; // screen pixels across a chunk when drawn at its own level's scale
export const MIN_LEVEL = -5;
export const MAX_LEVEL = 6;
export const MIN_SCALE = 2 ** MIN_LEVEL; // 1 pixel for 32 tiles
export const MAX_SCALE = 2 ** MAX_LEVEL; // 64 pixels for 1 tile
export const DETAIL_LEVEL = 2; // from 4 px per tile up, each tile's object, floor and roof is drawn too

/** World tiles across one chunk at this level. */
export const chunkTiles = (level) => CHUNK_PX / 2 ** level;
/** Terrain samples across one chunk: one per 2×2 pixels when zoomed out, one per tile when zoomed in. */
export const chunkSamples = (level) => Math.min(CHUNK_PX / 2, chunkTiles(level));
export const chunkKey = (level, cx, cz) => level + ':' + cx + ':' + cz;

/** The cached level that draws best at this many pixels per tile. */
export function levelFor(scale) {
  return Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.round(Math.log2(scale))));
}

export const clampScale = (scale) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));

/**
 * The centre that keeps the world point under screen point (sx, sy) in place when the scale changes.
 * view: { cx, cz, scale, width, height } with the centre in world tiles and the size in screen pixels.
 */
export function zoomAbout(view, scale, sx, sy) {
  const ox = sx - view.width / 2, oy = sy - view.height / 2;
  const wx = view.cx + ox / view.scale, wz = view.cz + oy / view.scale;
  return { cx: wx - ox / scale, cz: wz - oy / scale };
}

/**
 * The scale at which a place in the middle of the screen keeps a second point, (dx, dz) tiles from it,
 * in sight `pad` pixels in from the edge, held between `lo` and `hi` pixels per tile.
 */
export function fitScale(dx, dz, width, height, lo, hi, pad = 56) {
  const fit = Math.min((width / 2 - pad) / Math.abs(dx), (height / 2 - pad) / Math.abs(dz));
  return Math.max(lo, Math.min(hi, fit));
}

/**
 * The view part way (k from 0 to 1) through a glide from one { cx, cz, scale } to another: eased in and
 * out, with the scale changing evenly in steps of zoom so going in or out feels steady.
 */
export function glide(from, to, k) {
  if (k <= 0) return { ...from };
  if (k >= 1) return { ...to };
  const e = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
  return {
    cx: from.cx + (to.cx - from.cx) * e,
    cz: from.cz + (to.cz - from.cz) * e,
    scale: Math.exp(Math.log(from.scale) + (Math.log(to.scale) - Math.log(from.scale)) * e),
  };
}

/** The chunks of `level` that cover the view (plus `margin` chunks around it), nearest the middle first. */
export function visibleChunks(view, level, margin = 0) {
  const span = chunkTiles(level);
  const hw = view.width / 2 / view.scale, hh = view.height / 2 / view.scale;
  const x0 = Math.floor((view.cx - hw) / span) - margin, x1 = Math.floor((view.cx + hw) / span) + margin;
  const z0 = Math.floor((view.cz - hh) / span) - margin, z1 = Math.floor((view.cz + hh) / span) + margin;
  const mx = view.cx / span - 0.5, mz = view.cz / span - 0.5;
  const out = [];
  for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) out.push({ cx, cz, d: (cx - mx) ** 2 + (cz - mz) ** 2 });
  return out.sort((a, b) => a.d - b.d);
}

/** Brightens (factor > 1) or darkens a 0xRRGGBB colour. */
export function shade(color, factor) {
  const r = Math.max(0, Math.min(255, Math.round(((color >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((color >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((color & 255) * factor)));
  return (r << 16) | (g << 8) | b;
}

/**
 * The map colour of one tile. `detailed` (one sample per tile) alternates the two shades of each
 * ground in a checker and shows walkable routes, so single tiles can be told apart up close.
 */
export function tileColour(t, tx = 0, tz = 0, detailed = false) {
  if (t.slabs) return roofColour(t); // seen from above, an arch or an overhang shows the top of its rock
  if (t.boiling) return t.bed < -5 ? 0x8a3524 : 0xb0502e;
  if (t.salt) return WATER_BAND_COLORS[bandOf(t.h - t.bed)]; // the same bands of depth as the sea itself
  if (t.lava) return 0xff7a1a;
  if (t.ice) return 0xbfe6f5;
  const alt = detailed ? (tx + tz) & 1 : 0;
  if (t.water && t.settlementLayout === 'blossom_lake') {
    return shade(WATER_COLORS[alt], Math.max(0.65, 1.32 - (t.h - t.bed) * 0.16));
  }
  if (t.water) return WATER_COLORS[alt];
  if (t.shore) return SHORE.ground[alt];
  if (detailed && t.path) return 0xc7b188;
  const c = BIOMES[t.biome].ground[alt];
  return t.biome === 'mountain' ? shade(c, Math.max(0.45, 1 - t.h / 40)) : c;
}

export const roofTint = (id) => (/slate|stone/.test(id) ? 0x565c6b : 0x9c4c38);
export const floorTint = (id) => (/stone|cobble|brick/.test(id) ? 0x8d8f94 : 0xb5895a);

/**
 * Samples the terrain and level-tier overlay of one chunk from a Worldgen.
 *
 * How: Samples an `n x n` grid (plus a 1-sample top/left border) using `gen.overview()` at zoom `< 0`
 * or `gen.tile()` at zoom `>= 0`. Computes hillshaded terrain `pixels`, `tierPixels` (translucent
 * tier fill with high-contrast boundary pixels where adjacent samples cross region tiers), and
 * `objs`/`names` when `level >= DETAIL_LEVEL`.
 * Why: Generating both terrain and tier-boundary pixels in a single pass reuses the exact same
 * tile lookups and neighbor samples with zero extra worldgen overhead, off the main thread.
 * Benefits:
 * - Toggling the level-tier overlay on the world map is instantaneous at all zoom levels.
 * - Region boundary lines stay crisp across chunk borders because top/left neighbors are sampled.
 *
 * @param {import('../../world/generation/worldgen.js').Worldgen} gen - World generator instance.
 * @param {number} level - Chunk zoom level in `[MIN_LEVEL, MAX_LEVEL]`.
 * @param {number} cx - Chunk X coordinate.
 * @param {number} cz - Chunk Z coordinate.
 * @returns {{ n: number, pixels: Uint8ClampedArray, tierPixels: Uint8ClampedArray, objs: Uint16Array | null, names: string[] }} Sampled chunk buffers.
 */
export function sampleChunk(gen, level, cx, cz) {
  const n = chunkSamples(level), span = chunkTiles(level), step = span / n;
  const x0 = cx * span, z0 = cz * span;
  const perTile = step === 1, detailed = level >= DETAIL_LEVEL;
  const relief = 0.08 / Math.sqrt(step);
  const pixels = new Uint8ClampedArray(n * n * 4);
  const tierPixels = new Uint8ClampedArray(n * n * 4);
  const regGrid = new Uint8Array(n * n);
  const objs = detailed ? new Uint16Array(n * n) : null;
  const names = [], ids = new Map();
  const xs = new Int32Array(n + 1);
  for (let i = -1; i < n; i++) xs[i + 1] = Math.floor(x0 + (i + 0.5) * step);
  let above = new Float32Array(n + 1), row = new Float32Array(n + 1);
  let aboveReg = new Uint8Array(n + 1), rowReg = new Uint8Array(n + 1);
  const zAt = (j) => Math.floor(z0 + (j + 0.5) * step);
  // below a pixel a tile a landmark is a speck, and planning the thousands of landmark squares a far
  // chunk spans would take seconds: the land there is drawn without them
  const tile = level < 0 ? (x, z) => gen.overview(x, z) : (x, z) => gen.tile(x, z);
  for (let i = 0; i <= n; i++) {
    const topTile = tile(xs[i], zAt(-1));
    above[i] = topTile.h;
    aboveReg[i] = tileRegionIndex(topTile);
  }
  for (let j = 0; j < n; j++) {
    const tz = zAt(j);
    const leftTile = tile(xs[0], tz);
    row[0] = leftTile.h;
    rowReg[0] = tileRegionIndex(leftTile);
    for (let i = 0; i < n; i++) {
      const tx = xs[i + 1], t = tile(tx, tz);
      row[i + 1] = t.h;
      const reg = tileRegionIndex(t);
      rowReg[i + 1] = reg;
      let c = tileColour(t, tx, tz, detailed);
      if (!t.water && !t.lava && !t.ice && !t.boiling) {
        const k = Math.max(-0.22, Math.min(0.22, (t.h - above[i]) * relief));
        if (k) c = shade(c, 1 + k);
      }
      // The lakeside plan shows its paving and top roof at tile scale.
      if (perTile && t.settlementLayout === 'blossom_lake' && !t.water) {
        const cell = gen.settledAt(tx, tz);
        const upperRoof = cell?.up && Object.values(cell.up).findLast(layer => layer?.roof)?.roof;
        const roof = upperRoof ?? cell?.roof;
        if (roof) c = 0x475269;
        else if (cell?.floor) c = floorTint(cell.floor);
      } else if (!detailed && t.settled && !t.water) {
        if (perTile) {
          const roof = gen.roofAt?.(tx, tz), floor = roof ? null : (gen.plannedFloorAt ?? gen.floorAt)?.call(gen, tx, tz);
          if (roof) c = roofTint(roof);
          else if (floor) c = floorTint(floor);
        } else if (level >= -3) {
          c = 0x9aa0ac;
        }
      }
      const p = (j * n + i) * 4;
      pixels[p] = c >> 16;
      pixels[p + 1] = (c >> 8) & 255;
      pixels[p + 2] = c & 255;
      pixels[p + 3] = 255;
      regGrid[j * n + i] = reg;

      const [tr, tg, tb] = TIER_COLORS_BY_INDEX[reg];
      const isBorder = reg !== rowReg[i] || reg !== aboveReg[i + 1];
      tierPixels[p] = isBorder ? Math.min(255, tr + 35) : tr;
      tierPixels[p + 1] = isBorder ? Math.min(255, tg + 35) : tg;
      tierPixels[p + 2] = isBorder ? Math.min(255, tb + 35) : tb;
      tierPixels[p + 3] = isBorder ? TIER_BORDER_ALPHA : TIER_FILL_ALPHA;

      if (objs) {
        const o = gen.object(tx, tz);
        if (o) {
          let k = ids.get(o.t);
          if (!k) {
            names.push(o.t);
            ids.set(o.t, (k = names.length));
          }
          objs[j * n + i] = k;
        }
      }
    }
    [above, row] = [row, above];
    [aboveReg, rowReg] = [rowReg, aboveReg];
  }
  return { n, pixels, tierPixels, regGrid, objs, names };
}
