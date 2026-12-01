/**
 * Region progression tiers, level bands, level caps, and soft XP taper rules for the 12 biomes of Emberglade.
 *
 * How: Defines `REGIONS` (keyed by biome id) and `REGION_ORDER` (ordered from the gentlest starter region
 * Green Meadow Lv 1-50 up to Volcano Lv 860-940), along with pure helper functions `regionOf()`,
 * `regionCap()`, `regionBandText()`, `allowsTerritoryLevel()`, and `regionXpScale()`.
 * Why: Previously all 12 biomes mixed low-level mobs with Lv 150-250 Legendaries, Lv 500-940 Twelve guardians,
 * and random Lv 980-1000 Abomination/Titan territories, creating an unfair progression wall right after the
 * 3-day prologue. Giving every region an explicit level band and cap establishes a clear world progression ladder.
 * Benefits:
 * - Players can safely explore and progress region by region from Lv 1 all the way to Lv 940+.
 * - Players can still out-level regions and feel overpowered without hard stat nerfs, while soft XP tapering
 *   above `cap + XP_GRACE_LEVELS` gently encourages venturing into higher-tier regions.
 * - Single pure data module shared across creature definitions, territory spawning, XP rewards, HUD, and Journal.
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
 * Canonical progression metadata for every biome region:
 * - `min`: recommended entry level for the region
 * - `cap`: maximum level of regular creatures, territories, and the region's Twelve guardian
 * - `tier`: human-readable difficulty tier label
 * - `guardian`: id of the Twelve guardian anchored to this region
 * - `abomination`: whether endgame Abomination/Absolute wanderer territories may spawn here
 */
export const REGIONS = Object.freeze({
  meadow: Object.freeze({ id: 'meadow', order: 1, min: 1, cap: 50, tier: 'Starter', guardian: 'griffin', abomination: false }),
  blossom: Object.freeze({ id: 'blossom', order: 2, min: 40, cap: 100, tier: 'Early', guardian: 'kitsune', abomination: false }),
  autumn: Object.freeze({ id: 'autumn', order: 3, min: 90, cap: 160, tier: 'Early-Mid', guardian: 'leshy', abomination: false }),
  pine: Object.freeze({ id: 'pine', order: 4, min: 150, cap: 230, tier: 'Mid', guardian: 'troll', abomination: false }),
  sand: Object.freeze({ id: 'sand', order: 5, min: 220, cap: 310, tier: 'Mid', guardian: 'sphinx', abomination: false }),
  canyon: Object.freeze({ id: 'canyon', order: 6, min: 300, cap: 400, tier: 'Mid-High', guardian: 'minotaur', abomination: false }),
  mountain: Object.freeze({ id: 'mountain', order: 7, min: 390, cap: 500, tier: 'High', guardian: 'cyclops', abomination: false }),
  ocean: Object.freeze({ id: 'ocean', order: 8, min: 480, cap: 600, tier: 'High', guardian: 'kraken', abomination: false }),
  snow: Object.freeze({ id: 'snow', order: 9, min: 580, cap: 700, tier: 'Late', guardian: 'jotun', abomination: false }),
  winter: Object.freeze({ id: 'winter', order: 10, min: 680, cap: 800, tier: 'Late', guardian: 'mammoth', abomination: false }),
  ash: Object.freeze({ id: 'ash', order: 11, min: 780, cap: 880, tier: 'Endgame', guardian: 'cerberus', abomination: true }),
  volcano: Object.freeze({ id: 'volcano', order: 12, min: 860, cap: 940, tier: 'Endgame', guardian: 'dragon', abomination: true }),
});

/**
 * Returns the region progression record for a biome id, defaulting to Green Meadow if unknown.
 *
 * How: Performs a direct lookup in `REGIONS` keyed by `biome`, falling back to `REGIONS.meadow`.
 * Why: Prevents undefined crashes if a modded or fallback biome string is passed by UI or worldgen code.
 * Benefits:
 * - Safe, allocation-free lookup across combat, territories, and HUD formatting.
 *
 * @param {string} biome - Biome identifier (e.g., `'meadow'`, `'volcano'`).
 * @returns {{ id: string, order: number, min: number, cap: number, tier: string, guardian: string, abomination: boolean }} Region descriptor.
 */
export const regionOf = (biome) => REGIONS[biome] ?? REGIONS.meadow;

/**
 * Returns the level cap of a biome region.
 *
 * How: Reads `regionOf(biome).cap`.
 * Why: Gives callers a concise accessor for region enemy and territory level ceilings.
 * Benefits:
 * - Guarantees uniform cap enforcement across spawning and UI indicators.
 *
 * @param {string} biome - Biome identifier.
 * @returns {number} Region level cap.
 */
export const regionCap = (biome) => regionOf(biome).cap;

/**
 * Formats a concise display label for a region's level band (e.g., `'Lv 1–50'`).
 *
 * How: Reads `min` and `cap` from `regionOf(biome)` and formats them with an en-dash.
 * Why: Keeps HUD badges, Journal cards, and map hints visually consistent.
 * Benefits:
 * - Immediately communicates region danger and progression order to players.
 *
 * @param {string} biome - Biome identifier.
 * @returns {string} Human-readable level range string.
 */
export const regionBandText = (biome) => {
  const r = regionOf(biome);
  return `Lv ${r.min}–${r.cap}`;
};

/**
 * Checks whether a creature of `level` is allowed to spawn as a territory resident inside `biome`.
 *
 * How: Compares `level` against `regionOf(biome).cap`, with an explicit allowance for endgame
 * Abomination/Absolute apex threats (`level >= 950`) only in endgame regions where `abomination` is true
 * (or when `allowApex` is true for endgame regions).
 * Why: Stops Lv 150 Hydras, Lv 980 Behemoths, and Lv 1000 Unmade Titans from spawning inside starter
 * regions like Green Meadow or Blossom Grove while keeping them present in endgame Ashlands & Volcanoes.
 * Benefits:
 * - Preserves region level integrity across the entire world map.
 * - Keeps endgame Abomination and Titan territories thrilling and discoverable in high-level biomes.
 *
 * @param {string} biome - Biome identifier where the territory sits.
 * @param {number} level - Creature's canonical combat level.
 * @returns {boolean} True when the creature fits within the region's level cap rules.
 */
export function allowsTerritoryLevel(biome, level) {
  const r = regionOf(biome);
  if (level <= r.cap) return true;
  return r.abomination && level >= 950;
}

/**
 * Computes the soft XP multiplier for defeating a regular creature in `biome` at `playerLevel`.
 *
 * How: Returns `1` while `playerLevel <= regionCap(biome) + XP_GRACE_LEVELS`. Beyond that grace window,
 * linearly reduces the multiplier across `XP_TAPER_SPAN` levels down to `XP_TAPER_FLOOR` (0.25).
 * Why: Lets players out-level regions and enjoy feeling overpowered without ever zeroing out rewards,
 * while gently encouraging exploration into higher-level regions for optimal XP gain.
 * Benefits:
 * - Prevents trivial Lv 1–50 farming from replacing real world exploration.
 * - Never punishes combat stats or quest/boss milestone XP.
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
