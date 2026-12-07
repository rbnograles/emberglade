// Treasure chests come in seven tiers, Common and up. A chest the world grew takes its tier from where
// it lies, so it is the same every time its chunk is built and nothing about it needs saving.
import { hash2 } from '../../core/noise.js';

// weight: how often, against the others. scale: what the chest's own hoard is multiplied by.
// extra: what the tier adds on top, as [item, min, max] or [item, min, max, chance].
export const CHEST_TIERS = [
  { id: 'common', name: 'Common', colour: 0xd8d2c0, weight: 55, scale: 1, extra: [] },
  { id: 'uncommon', name: 'Uncommon', colour: 0x7ad04f, weight: 25, scale: 1.3, extra: [['copper_bar', 2, 3], ['silk_thread', 1, 2, 0.45]] },
  { id: 'rare', name: 'Rare', colour: 0x4aa8ff, weight: 12, scale: 1.7, extra: [['iron_bar', 2, 3], ['crystal', 1, 2], ['silk_thread', 2, 3, 0.6], ['rune_vellum', 1, 1, 0.35]] },
  { id: 'epic', name: 'Epic', colour: 0xa86bff, weight: 5, scale: 2.2, extra: [['silver_bar', 2, 3], ['golem_core', 1, 1, 0.5], ['sunweave_cloth', 1, 2, 0.5], ['rune_vellum', 1, 2, 0.55]] },
  { id: 'legendary', name: 'Legendary', colour: 0xf2c94c, weight: 2.2, scale: 3, extra: [['gold_bar', 2, 3], ['large_bag', 1, 1, 0.3], ['astral_thread', 1, 2, 0.6], ['mythic_relic', 1, 1, 0.2]] },
  { id: 'mythic', name: 'Mythic', colour: 0xff5a8a, weight: 0.65, scale: 4, extra: [['diamond', 1, 2], ['huge_bag', 1, 1, 0.25], ['astral_thread', 2, 3, 0.75], ['mythic_relic', 1, 1, 0.5]] },
  { id: 'celestial', name: 'Celestial', colour: 0x7fffe8, weight: 0.15, scale: 5, extra: [['starmetal_bar', 1, 2], ['diamond', 2, 3], ['astral_thread', 3, 4], ['mythic_relic', 1, 2, 1]] },
];
const TOTAL = CHEST_TIERS.reduce((sum, t) => sum + t.weight, 0);

/**
 * Selects one entry from a weighted table using ticket-weight random selection.
 *
 * How: Sums `.weight` across all entries, rolls a uniform value in `[0, totalWeight)`, and
 * subtracts weights sequentially until the roll drops below `0`.
 * Why: Industry-standard weighted selection lets designers tune rarity without requiring
 * percentages to sum to 100.
 * Benefits:
 * - Pure, injectable-RNG helper reusable for chests, caches, and weighted drop pools.
 *
 * @template {{ weight: number }} T
 * @param {T[]} entries - Non-empty array of weighted entries.
 * @param {() => number} [rng=Math.random] - Uniform RNG in `[0, 1)`.
 * @returns {T|null} Selected entry, or `null` if `entries` is empty.
 */
export function rollWeighted(entries, rng = Math.random) {
  if (!entries?.length) return null;
  const total = entries.reduce((sum, e) => sum + Math.max(0, e.weight ?? 0), 0);
  if (total <= 0) return entries[0];
  let r = rng() * total;
  for (let i = 0; i < entries.length; i++) {
    const w = Math.max(0, entries[i].weight ?? 0);
    if (r < w) return entries[i];
    r -= w;
  }
  return entries[entries.length - 1];
}

export const isTreasure = (t) => t === 'treasure_chest' || t === 'sunken_chest';

export function chestTier(seed, x, z) {
  let r = hash2(x, z, seed + 77) * TOTAL;
  for (let i = 0; i < CHEST_TIERS.length; i++) {
    if (r < CHEST_TIERS[i].weight) return i;
    r -= CHEST_TIERS[i].weight;
  }
  return 0;
}

export const tierOf = (obj) => CHEST_TIERS[obj?.tier ?? 0] ?? CHEST_TIERS[0];

export const chestName = (obj, base) => (obj?.tier ? `${tierOf(obj).name} ${base.toLowerCase()}` : base);

/**
 * Computes chest loot by scaling base hoard quantities by tier and applying diminishing-return
 * luck scaling to non-guaranteed probabilities, then appending tier extras.
 *
 * How: Multiplies `min`/`max` by `tier.scale` (floored at 1), scales optional `chance` by
 * `1 + (tier * 0.35) / (1 + tier * 0.35)` (capped at `1`), and concatenates `tier.extra`.
 * Why: Prevents high-tier chests from saturating every optional roll to 100% while preserving
 * meaningful rarity and grand high-tier extras.
 * Benefits:
 * - Balances Epic, Legendary, Mythic, and Celestial chest payouts cleanly.
 *
 * @param {Array} hoard - Base `[item, min, max, chance?]` rows.
 * @param {number} [tier=0] - Chest tier index (`0..6`).
 * @returns {Array} Scaled drop table rows.
 */
export function chestLoot(hoard, tier = 0) {
  const t = CHEST_TIERS[tier] ?? CHEST_TIERS[0];
  const rawLuck = Math.max(0, tier) * 0.35;
  const luckScale = 1 + rawLuck / (1 + rawLuck);
  const grown = hoard.map(([id, min, max, chance]) => [id, Math.max(1, Math.round(min * t.scale)), Math.max(1, Math.round(max * t.scale)),
    chance === undefined ? 1 : Math.min(1, chance * luckScale)]);
  return [...grown, ...t.extra];
}
