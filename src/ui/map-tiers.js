import { hash2 } from '../core/noise.js';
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
 * Canonical main-quest lore, province names, and sub-region naming tables for all 12 progression regions.
 */
export const REGION_LORE = Object.freeze({
  meadow: Object.freeze({
    title: "Hesper's Glade",
    questTie: 'Prologue & First Seal: Unseal the Griffin (Seal of Sight)',
    prefixes: ['Dawnwatch', 'Clover', 'Sunspire', 'Hearth', 'Briar', 'Alder'],
    suffixes: ['Vale', 'Shire', 'Glade', 'Meadows', 'Downs', 'Green'],
  }),
  blossom: Object.freeze({
    title: 'Petalwind Reach',
    questTie: 'Second Seal: Track the Kitsune & ward off the Unbound',
    prefixes: ['Petalwind', 'Orchid', 'Foxfire', 'Lantern', 'Silk', 'Bloom'],
    suffixes: ['Reach', 'Grove', 'Bower', 'Terrace', 'Hollow', 'Haven'],
  }),
  autumn: Object.freeze({
    title: 'Amberbough March',
    questTie: 'Third Seal: Calm the Leshy beneath the ancient oak roots',
    prefixes: ['Amberbough', 'Russet', 'Gilded', 'Hollow', 'Acorn', 'Duskwood'],
    suffixes: ['March', 'Weald', 'Woods', 'Thicket', 'Rise', 'Fold'],
  }),
  pine: Object.freeze({
    title: 'Deeppine Marches',
    questTie: 'Fourth Seal: Best the Elder Troll in the timber heartland',
    prefixes: ['Deeppine', 'Needle', 'Timber', 'Mossguard', 'Ironbark', 'Shadow'],
    suffixes: ['Marches', 'Reach', 'Forest', 'Wilds', 'Glen', 'Ridge'],
  }),
  sand: Object.freeze({
    title: 'Sunveil Wastes',
    questTie: 'Fifth Seal: Answer the Sphinx across the sunken dunes',
    prefixes: ['Sunveil', 'Ochre', 'Gilded', 'Mirage', 'Duneward', 'Sandspire'],
    suffixes: ['Wastes', 'Dunes', 'Basin', 'Flats', 'Expanse', 'Sands'],
  }),
  canyon: Object.freeze({
    title: 'Redrock Chasms',
    questTie: 'Sixth Seal: Brave the Minotaur in the Titan-forged gorges',
    prefixes: ['Redrock', 'Stormscar', 'Shattered', 'Coppervein', 'Highrim', 'Echo'],
    suffixes: ['Chasms', 'Gorge', 'Mesa', 'Canyons', 'Rift', 'Crags'],
  }),
  mountain: Object.freeze({
    title: 'Skycrown Spine',
    questTie: 'Seventh Seal: Challenge the Cyclops upon the high passes',
    prefixes: ['Skycrown', 'Bellstone', 'Cloudbreak', 'Granite', 'Eagle', 'Stonewatch'],
    suffixes: ['Spine', 'Peaks', 'Summits', 'Highlands', 'Bastion', 'Crest'],
  }),
  ocean: Object.freeze({
    title: 'Shattered Deep',
    questTie: 'Eighth Seal: Sail the deep sea to break the Kraken’s tide',
    prefixes: ['Shattered', 'Abyssal', 'Tempest', 'Starwake', 'Tidebreaker', 'Pearl'],
    suffixes: ['Deep', 'Sea', 'Sound', 'Straits', 'Trench', 'Reach'],
  }),
  snow: Object.freeze({
    title: 'Frostveil Heights',
    questTie: 'Ninth Seal: Ascend against the Jotun of the first winter',
    prefixes: ['Frostveil', 'Whitespire', 'Glacier', 'Icewind', 'Pale', 'Winterwatch'],
    suffixes: ['Heights', 'Crests', 'Peaks', 'Drift', 'Crown', 'Shelf'],
  }),
  winter: Object.freeze({
    title: 'Rimeheart Tundra',
    questTie: 'Tenth Seal: Reclaim the permafrost seal from the Elder Mammoth',
    prefixes: ['Rimeheart', 'Snowlantern', 'Permafrost', 'Coldharbour', 'Boreal', 'Northward'],
    suffixes: ['Tundra', 'Wastes', 'Expanse', 'Barrens', 'Steppe', 'Fjord'],
  }),
  ash: Object.freeze({
    title: 'Cinderward Ashlands',
    questTie: 'Eleventh Seal: Breach the Cerberus-guarded outer prison',
    prefixes: ['Cinderward', 'Ashen', 'Sootfall', 'Emberwake', 'Scorch', 'Brimstone'],
    suffixes: ['Ashlands', 'Mire', 'Frontier', 'Plains', 'Scars', 'March'],
  }),
  volcano: Object.freeze({
    title: 'Caldera of the Unmade',
    questTie: 'Final Seal: Confront the Dragon Lord & the Unmade Titan',
    prefixes: ['Unmade', 'Obsidian', 'Dragonfire', 'Basalt', 'Cinder', 'Titanfall'],
    suffixes: ['Caldera', 'Crucible', 'Furnace', 'Crater', 'Throne', 'Peak'],
  }),
});

/**
 * Returns the main-quest lore descriptor for a canonical region id.
 *
 * How: Looks up `regionId` in `REGION_LORE`, falling back to `REGION_LORE.meadow`.
 * Why: Links every map region and province directly to Emberglade's main story (`The Twelve Seals`
 * and `The Unmade Titan`).
 * Benefits:
 * - Gives players clear narrative purpose for exploring each tier of the world.
 *
 * @param {string} regionId - Canonical region identifier.
 * @returns {{ title: string, questTie: string, prefixes: string[], suffixes: string[] }} Lore record.
 */
export const regionLoreOf = (regionId) => REGION_LORE[regionId] ?? REGION_LORE.meadow;

/**
 * Generates a deterministic, lore-themed province name for a world label cell.
 *
 * How: Hashes `(gx, gz, seed)` via `hash2` to pick a thematic prefix and suffix from
 * `regionLoreOf(regionId)`, returning the canonical `title` near the origin `(gx === 0 && gz === 0)`
 * and unique poetic sub-names across outer continents.
 * Why: Prevents dozens of continents from all displaying identical generic biome names like
 * `GREEN MEADOW` or `SNOWY PEAKS`.
 * Benefits:
 * - Gives every province across the 60,000-tile world a memorable, stable fantasy name.
 *
 * @param {string} regionId - Canonical region id.
 * @param {number} seed - World seed.
 * @param {number} gx - Grid cell X index.
 * @param {number} gz - Grid cell Z index.
 * @returns {string} Province place name.
 */
export function regionPlaceName(regionId, seed, gx, gz) {
  const lore = regionLoreOf(regionId);
  if (gx === 0 && gz === 0) return lore.title;
  const h1 = Math.floor(hash2(gx, gz, seed + 811) * lore.prefixes.length);
  const h2 = Math.floor(hash2(gx + 17, gz - 23, seed + 827) * lore.suffixes.length);
  return `${lore.prefixes[h1]} ${lore.suffixes[h2]}`;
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
