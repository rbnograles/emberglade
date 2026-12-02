// Treasure chests come in seven tiers, Common and up. A chest the world grew takes its tier from where
// it lies, so it is the same every time its chunk is built and nothing about it needs saving.
import { hash2 } from '../core/noise.js';

// weight: how often, against the others. scale: what the chest's own hoard is multiplied by.
// extra: what the tier adds on top, as [item, min, max] or [item, min, max, chance].
export const CHEST_TIERS = [
  { id: 'common', name: 'Common', colour: 0xd8d2c0, weight: 50, scale: 1, extra: [] },
  { id: 'uncommon', name: 'Uncommon', colour: 0x7ad04f, weight: 25, scale: 1.3, extra: [['copper_bar', 2, 3], ['silk_thread', 1, 2, 0.45]] },
  { id: 'rare', name: 'Rare', colour: 0x4aa8ff, weight: 13, scale: 1.7, extra: [['iron_bar', 2, 3], ['crystal', 1, 2], ['silk_thread', 2, 3, 0.6], ['rune_vellum', 1, 1, 0.4]] },
  { id: 'epic', name: 'Epic', colour: 0xa86bff, weight: 7, scale: 2.2, extra: [['silver_bar', 2, 3], ['golem_core', 1, 1, 0.5], ['sunweave_cloth', 1, 2, 0.5], ['rune_vellum', 1, 2, 0.55]] },
  { id: 'legendary', name: 'Legendary', colour: 0xf2c94c, weight: 3.5, scale: 3, extra: [['gold_bar', 2, 3], ['large_bag', 1, 1, 0.3], ['astral_thread', 1, 2, 0.6]] },
  { id: 'mythic', name: 'Mythic', colour: 0xff5a8a, weight: 1.2, scale: 4, extra: [['diamond', 1, 2], ['huge_bag', 1, 1, 0.25], ['astral_thread', 2, 3, 0.75]] },
  { id: 'celestial', name: 'Celestial', colour: 0x7fffe8, weight: 0.3, scale: 5, extra: [['starmetal_bar', 1, 2], ['diamond', 2, 3], ['astral_thread', 3, 4]] },
];
const TOTAL = CHEST_TIERS.reduce((sum, t) => sum + t.weight, 0);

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

// The chest's own hoard grown by its tier, and the tier's extra on top.
export function chestLoot(hoard, tier = 0) {
  const t = CHEST_TIERS[tier] ?? CHEST_TIERS[0];
  const grown = hoard.map(([id, min, max, chance]) => [id, Math.max(1, Math.round(min * t.scale)), Math.max(1, Math.round(max * t.scale)),
    chance === undefined ? 1 : Math.min(1, chance * (1 + tier * 0.35))]);
  return [...grown, ...t.extra];
}
