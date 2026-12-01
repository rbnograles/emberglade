import { BIOMES } from '../world/biomes.js';
import { REGIONS, REGION_ORDER, regionBandText } from '../world/regions.js';

/**
 * Color palette and pure region-classification helpers for the world map level-tier overlay.
 *
 * How: Maps each of the 12 progression biomes in `REGION_ORDER` to a distinct RGB color (`TIER_PALETTE`),
 * an integer index (`REGION_INDEX`), and provides pure helpers (`tileRegionId()`, `tierColorOf()`,
 * `tierOverlayRgba()`, `tierLegendEntries()`) shared by chunk sampling (`map-tiles.js`) and UI rendering (`bigmap.js`).
 * Why: Players exploring Emberglade need to see at a glance how the world is divided into level tiers
 * (from Starter Lv 1–50 Green Meadow up to Endgame Lv 860–940 Volcano) without guessing biome boundaries.
 * Benefits:
 * - Zero-allocation integer region indexing lets `sampleChunk()` and `map-worker.js` compute tier
 *   overlay pixels and crisp region-boundary dividing lines off the main thread.
 * - Single source of truth for tier colors across the map canvas overlay, dividing borders, and legend.
 */

export const TIER_FILL_ALPHA = 54; // subtle translucent fill so terrain and coastlines stay crisp
export const TIER_BORDER_ALPHA = 245; // high-contrast dividing lines between adjacent level tiers

/**
 * RGB color table for each of the 12 progression regions, ordered from safest (green) to deadliest (crimson).
 * @type {Record<string, readonly [number, number, number]>}
 */
export const TIER_PALETTE = Object.freeze({
  meadow: Object.freeze([74, 222, 128]),   // Starter (Lv 1–50): emerald
  blossom: Object.freeze([163, 230, 53]), // Early (Lv 40–100): spring lime
  autumn: Object.freeze([250, 204, 21]),  // Early-Mid (Lv 90–160): warm gold
  pine: Object.freeze([45, 212, 191]),    // Mid (Lv 150–230): forest teal
  sand: Object.freeze([245, 158, 11]),    // Mid (Lv 220–310): amber
  canyon: Object.freeze([249, 115, 22]),  // Mid-High (Lv 300–400): terracotta orange
  mountain: Object.freeze([96, 165, 250]),// High (Lv 390–500): alpine blue
  ocean: Object.freeze([59, 130, 246]),   // High (Lv 480–600): deep sea blue
  snow: Object.freeze([167, 139, 250]),   // Late (Lv 580–700): frost violet
  winter: Object.freeze([192, 132, 252]), // Late (Lv 680–800): glacial purple
  ash: Object.freeze([244, 63, 94]),      // Endgame (Lv 780–880): ember rose
  volcano: Object.freeze([220, 38, 38]),  // Endgame (Lv 860–940): volcanic crimson
});

/**
 * Precomputed array of `[r, g, b]` tuples indexed by `REGION_ORDER` position (`0..11`).
 * @type {ReadonlyArray<readonly [number, number, number]>}
 */
export const TIER_COLORS_BY_INDEX = Object.freeze(
  REGION_ORDER.map((id) => TIER_PALETTE[id] ?? TIER_PALETTE.meadow)
);

/**
 * Lookup map from biome id to its `REGION_ORDER` index (`0..11`).
 * @type {Map<string, number>}
 */
export const REGION_INDEX = new Map(REGION_ORDER.map((id, i) => [id, i]));

/**
 * Resolves the canonical progression region id for a sampled world tile.
 *
 * How: Treats saltwater sea tiles (`t.water && t.salt`) as `'ocean'`, otherwise uses `t.biome`
 * if it exists in `REGIONS`, falling back to `'meadow'`.
 * Why: Freshwater lakes/rivers carry their surrounding land biome while open sea belongs to the
 * `'ocean'` progression tier (`Lv 480–600`), matching the HUD biome readout.
 * Benefits:
 * - Guarantees every tile maps cleanly to one of the 12 progression regions without undefined lookups.
 *
 * @param {{ biome?: string, water?: boolean, salt?: boolean }} t - Sampled terrain tile.
 * @returns {string} Canonical region identifier from `REGION_ORDER`.
 */
export function tileRegionId(t) {
  if (t?.water && t?.salt) return 'ocean';
  return t?.biome && REGIONS[t.biome] ? t.biome : 'meadow';
}

/**
 * Returns the `REGION_ORDER` index (`0..11`) for a sampled world tile.
 *
 * How: Resolves `tileRegionId(t)` and looks up its integer index in `REGION_INDEX`.
 * Why: Storing a single byte index per sample enables fast neighbor comparison for border detection.
 * Benefits:
 * - Avoids string comparisons in the inner chunk-sampling loop.
 *
 * @param {{ biome?: string, water?: boolean, salt?: boolean }} t - Sampled terrain tile.
 * @returns {number} Region index in `[0, REGION_ORDER.length - 1]`.
 */
export function tileRegionIndex(t) {
  return REGION_INDEX.get(tileRegionId(t)) ?? 0;
}

/**
 * Returns the CSS hex color string for a region id (e.g., `'#4ade80'`).
 *
 * How: Reads the RGB tuple from `TIER_PALETTE` (defaulting to `'meadow'`) and formats as `#rrggbb`.
 * Why: Used by the BigMap tier legend and hover indicators to match the canvas overlay exactly.
 * Benefits:
 * - Ensures 1:1 color consistency between map canvas pixels and DOM legend swatches.
 *
 * @param {string} regionId - Region identifier from `REGION_ORDER`.
 * @returns {string} Six-digit CSS hex color string.
 */
export function tierHexColor(regionId) {
  const [r, g, b] = TIER_PALETTE[regionId] ?? TIER_PALETTE.meadow;
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

/**
 * Builds the ordered list of legend entries for all 12 world level tiers.
 *
 * How: Iterates `REGION_ORDER` and combines `BIOMES[id].name`, `REGIONS[id]` metadata, `regionBandText(id)`,
 * and `tierHexColor(id)` into plain descriptor objects.
 * Why: Decouples legend data assembly from DOM creation in `BigMap`.
 * Benefits:
 * - Easy to unit-test and reuse in any map or UI panel.
 *
 * @returns {Array<{ id: string, order: number, name: string, tier: string, band: string, color: string }>} Legend entries.
 */
export function tierLegendEntries() {
  return REGION_ORDER.map((id) => {
    const reg = REGIONS[id];
    return {
      id,
      order: reg.order,
      name: BIOMES[id]?.name ?? id,
      tier: reg.tier,
      band: regionBandText(id),
      color: tierHexColor(id),
    };
  });
}

/**
 * Generates an `n x n` RGBA highlight overlay isolating a single hovered or selected region.
 *
 * How: Walks `regGrid` (`n * n` region indices) checking 4-connected neighbors (plus 2-step edge
 * thickness) for pixels belonging to `activeIdx`. Boundary pixels get a bright gold/tier outline,
 * interior pixels get a luminous highlight tint, and other regions optionally dim when `dimOthers` is set.
 * Why: Produces an Assassin's Creed-style glowing country border and focus highlight when hovering
 * or clicking a region on the world map.
 * Benefits:
 * - Computed purely from cached `regGrid` bytes without re-running world generation.
 *
 * @param {Uint8Array} regGrid - Flat `n * n` array of region indices (`0..11`).
 * @param {number} n - Chunk sample resolution per side.
 * @param {number} activeIdx - Target `REGION_ORDER` index to highlight.
 * @param {boolean} [dimOthers=false] - Whether to softly dim non-selected regions.
 * @returns {Uint8ClampedArray} `n * n * 4` RGBA pixel buffer.
 */
export function buildRegionHighlightPixels(regGrid, n, activeIdx, dimOthers = false) {
  const out = new Uint8ClampedArray(n * n * 4);
  const [r, g, b] = TIER_COLORS_BY_INDEX[activeIdx] ?? TIER_PALETTE.meadow;
  for (let j = 0; j < n; j++) {
    const row = j * n;
    for (let i = 0; i < n; i++) {
      const idx = row + i;
      const p = idx * 4;
      if (regGrid[idx] !== activeIdx) {
        if (dimOthers) {
          out[p] = 10;
          out[p + 1] = 15;
          out[p + 2] = 30;
          out[p + 3] = 85;
        }
        continue;
      }
      const edge =
        (i > 0 && regGrid[idx - 1] !== activeIdx) ||
        (i + 1 < n && regGrid[idx + 1] !== activeIdx) ||
        (j > 0 && regGrid[idx - n] !== activeIdx) ||
        (j + 1 < n && regGrid[idx + n] !== activeIdx);
      const thickEdge = !edge && (
        (i > 1 && regGrid[idx - 2] !== activeIdx) ||
        (i + 2 < n && regGrid[idx + 2] !== activeIdx) ||
        (j > 1 && regGrid[idx - n * 2] !== activeIdx) ||
        (j + 2 < n && regGrid[idx + n * 2] !== activeIdx)
      );
      if (edge) {
        out[p] = 255;
        out[p + 1] = 224;
        out[p + 2] = 102;
        out[p + 3] = 250;
      } else if (thickEdge) {
        out[p] = Math.min(255, Math.round((r + 255) * 0.5));
        out[p + 1] = Math.min(255, Math.round((g + 224) * 0.5));
        out[p + 2] = Math.min(255, Math.round((b + 102) * 0.5));
        out[p + 3] = 200;
      } else {
        out[p] = r;
        out[p + 1] = g;
        out[p + 2] = b;
        out[p + 3] = 76;
      }
    }
  }
  return out;
}
