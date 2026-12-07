/**
 * Region progression tiers, non-overlapping country level bands, strict level guarding, and soft XP
 * taper rules for the 12 countries/biomes of Emberglade.
 *
 * How: Defines `REGIONS` (keyed by biome id) and `REGION_ORDER` ordered from the **Level 1–35
 * Starter Country** (`meadow`) through **Volcano** (`Lv 881–940`). Provides pure guard helpers:
 * `regionOf()`, `regionCap()`, `regionMin()`, `clampLevelToRegion()`, `regionBandText()`,
 * `allowsTerritoryLevel()`, and `regionXpScale()`.
 * Why: Every player begins in the Lv 1–35 Starter Country (`meadow`), and every country on the
 * World Map strictly guards its mob levels to `[min, cap]` so Level 1 monsters NEVER spawn inside a
 * Level 250+ country and high-level monsters NEVER leak into the Level 1–35 starting country.
 * Benefits:
 * - Zero Lv 1 mobs in Lv 231–310 (`sand`) or higher tagged map countries.
 * - Clean, non-overlapping progression ladder from Lv 1–35 up to Lv 881–940 (+ Lv 950–1000 endgame apex).
 * - Single pure data module shared across spawning, territories, raids, BigMap tags, HUD, and Chronicle.
 *
 * @module world/regions
 */

export const REGION_ORDER = Object.freeze([
  'meadow',
  'blossom',
  'autumn',
  'pine',
  'sand',
  'canyon',
  'mountain',
  'ocean',
  'snow',
  'winter',
  'ash',
  'volcano',
]);

/**
 * Number of levels above a region's cap where kills still award 100% XP before tapering smoothly
 * down toward `XP_TAPER_FLOOR`.
 */
export const XP_GRACE_LEVELS = 25;
export const XP_TAPER_SPAN = 150;
export const XP_TAPER_FLOOR = 0.25;

/**
 * Canonical progression metadata for every country/biome region:
 * - `min`: strict minimum mob level in this country (no lower-level mobs may spawn here)
 * - `cap`: strict maximum level of regular creatures, territories, and the country's Twelve guardian
 * - `tier`: human-readable difficulty tier label
 * - `guardian`: id of the Twelve guardian anchored to this country
 * - `abomination`: whether endgame Abomination/Absolute apex territories (Lv 950–1000) may spawn here
 */
export const REGIONS = Object.freeze({
  meadow: Object.freeze({ id: 'meadow', order: 1, min: 1, cap: 35, tier: 'Starter', guardian: 'griffin', abomination: false }),
  blossom: Object.freeze({ id: 'blossom', order: 2, min: 36, cap: 95, tier: 'Early', guardian: 'kitsune', abomination: false }),
  autumn: Object.freeze({ id: 'autumn', order: 3, min: 96, cap: 160, tier: 'Early-Mid', guardian: 'leshy', abomination: false }),
  pine: Object.freeze({ id: 'pine', order: 4, min: 161, cap: 230, tier: 'Mid', guardian: 'troll', abomination: false }),
  sand: Object.freeze({ id: 'sand', order: 5, min: 231, cap: 310, tier: 'Mid', guardian: 'sphinx', abomination: false }),
  canyon: Object.freeze({ id: 'canyon', order: 6, min: 311, cap: 400, tier: 'Mid-High', guardian: 'minotaur', abomination: false }),
  mountain: Object.freeze({ id: 'mountain', order: 7, min: 401, cap: 500, tier: 'High', guardian: 'cyclops', abomination: false }),
  ocean: Object.freeze({ id: 'ocean', order: 8, min: 501, cap: 600, tier: 'High', guardian: 'kraken', abomination: false }),
  snow: Object.freeze({ id: 'snow', order: 9, min: 601, cap: 700, tier: 'Late', guardian: 'jotun', abomination: false }),
  winter: Object.freeze({ id: 'winter', order: 10, min: 701, cap: 800, tier: 'Late', guardian: 'mammoth', abomination: false }),
  ash: Object.freeze({ id: 'ash', order: 11, min: 801, cap: 880, tier: 'Endgame', guardian: 'cerberus', abomination: true }),
  volcano: Object.freeze({ id: 'volcano', order: 12, min: 881, cap: 940, tier: 'Endgame', guardian: 'dragon', abomination: true }),
});

/**
 * Returns the region progression record for a biome id, defaulting to Green Meadow (Lv 1–35).
 *
 * @param {string} biome - Biome identifier (e.g., `'meadow'`, `'sand'`, `'volcano'`).
 * @returns {{ id: string, order: number, min: number, cap: number, tier: string, guardian: string, abomination: boolean }}
 */
export const regionOf = (biome) => (biome && typeof biome === 'object' ? biome : REGIONS[biome] ?? REGIONS.meadow);

/**
 * Each tier's band split into three touching sub-bands, one per region of that tier. The starting
 * meadow is fixed at 1–10, 10–20, 20–35; every other tier is cut into rounded thirds.
 */
export const SUB_BANDS = Object.freeze(Object.fromEntries(REGION_ORDER.map((tier) => {
  const { min, cap } = REGIONS[tier];
  if (tier === 'meadow') return [tier, Object.freeze([[1, 10], [10, 20], [20, 35]])];
  const b = min + Math.round((cap - min) / 3), c = min + Math.round(((cap - min) * 2) / 3);
  return [tier, Object.freeze([[min, b], [b, c], [c, cap]])];
})));

/** The [min, cap] of one region: `tier` a REGION_ORDER id, `sub` 0 (nearest the start) to 2. */
export const subBand = (tier, sub) => SUB_BANDS[tier][sub];

/**
 * Returns the strict minimum mob level of a country/biome region.
 *
 * @param {string} biome - Biome identifier.
 * @returns {number} Country minimum level.
 */
export const regionMin = (biome) => regionOf(biome).min;

/**
 * Returns the strict level cap of a country/biome region.
 *
 * @param {string} biome - Biome identifier.
 * @returns {number} Country level cap.
 */
export const regionCap = (biome) => regionOf(biome).cap;

/**
 * Strictly guards (clamps) any candidate creature level into the country's `[min, cap]` band.
 *
 * How: Clamps `Math.round(level)` between `regionOf(biome).min` and `regionOf(biome).cap`.
 * Why: Guarantees no Level 1 mob ever slips into a Lv 231–310 or Lv 401–500 area, and no Lv 250
 * mob leaks into the Lv 1–35 Starter Country.
 * Benefits:
 * - Single uniform guard shared across ambient, cave, sea, wanderer, and denizen spawners.
 *
 * @param {string} biome - Biome identifier where the mob is spawning.
 * @param {number} level - Candidate level.
 * @returns {number} Guarded level guaranteed to satisfy `min <= result <= cap`.
 */
export function clampLevelToRegion(biome, level) {
  const r = regionOf(biome);
  const lv = Number.isFinite(level) ? Math.round(level) : r.min;
  return Math.max(r.min, Math.min(r.cap, lv));
}

/**
 * Formats a concise display label for a region's level band (e.g., `'Lv 1–35'`, `'Lv 231–310'`).
 *
 * @param {string} biome - Biome identifier.
 * @returns {string} Human-readable level range string.
 */
export const regionBandText = (biome) => {
  const r = regionOf(biome);
  return `Lv ${r.min}–${r.cap}`;
};

/**
 * Checks whether a territory creature of `level` is allowed to reside inside `biome`.
 *
 * How: Enforces BOTH the lower and upper country bounds (`level >= r.min && level <= r.cap`), with
 * an explicit endgame allowance for Abomination/Absolute apex threats (`level >= 950`) strictly in
 * endgame regions (`ash`, `volcano`) where `r.abomination === true`.
 * Why: Prevents low-level creatures (e.g. Lv 150 Hydra) from spawning in Lv 881–940 Volcanoes AND
 * prevents high-level bosses from invading the Lv 1–35 Starter Country.
 * Benefits:
 * - 100% level-guarded territory placement matching every country's World Map tag.
 *
 * @param {string} biome - Biome identifier where the territory sits.
 * @param {number} level - Creature's canonical combat level.
 * @returns {boolean} True when the creature fits strictly inside the country's level band.
 */
export function allowsTerritoryLevel(biome, level) {
  const r = regionOf(biome);
  if (level >= r.min && level <= r.cap) return true;
  return r.abomination && level >= 950;
}

/**
 * Computes the soft XP multiplier for defeating a regular creature in `biome` at `playerLevel`.
 *
 * @param {number} playerLevel - Current player level (1–1000).
 * @param {string} biome - Biome id where the creature was defeated.
 * @returns {number} Multiplier in the inclusive range `[XP_TAPER_FLOOR, 1]`.
 */
export function regionXpScale(playerLevel, biome) {
  const cap = regionCap(biome);
  const over = playerLevel - (cap + XP_GRACE_LEVELS);
  if (over <= 0) return 1;
  const t = Math.min(1, over / XP_TAPER_SPAN);
  return Math.round((1 - t * (1 - XP_TAPER_FLOOR)) * 100) / 100;
}
