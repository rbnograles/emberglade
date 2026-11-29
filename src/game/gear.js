// Worn gear: every wearable family has one fixed stat, worth its tier, plus one per enhancement rank.
// Pure rules: the Game adds these on top of the permanent points in Progress and never changes those.
import { ITEMS } from './items.js';
import { STATS } from './progress.js';

export const MAX_GEAR_RANK = 3;

// What each rank costs, in order. A piece must be at rank n - 1 to take rank n.
export const GEAR_UPGRADE_COSTS = {
  1: { copper_bar: 1, crystal: 1 },
  2: { iron_bar: 2, golem_core: 1 },
  3: { rimeglass: 1, emberglass: 1, golem_core: 1 },
};

// The rank saved on a slot as `u`; anything missing or malformed reads as a whole number from 0 to 3.
export function gearRank(slot) {
  const u = Math.floor(Number(slot?.u));
  return Number.isFinite(u) ? Math.max(0, Math.min(MAX_GEAR_RANK, u)) : 0;
}

// The stat a worn piece gives, or null for bags and anything that is not gear.
export function gearBonus(slot) {
  const def = slot && ITEMS[slot.id];
  if (!def?.armor || !def.stat || !def.tier) return null;
  return { stat: def.stat, value: def.tier + gearRank(slot) };
}

export function sumGearStats(slots) {
  const total = Object.fromEntries(Object.keys(STATS).map((id) => [id, 0]));
  for (const slot of slots ?? []) {
    const bonus = gearBonus(slot);
    if (bonus) total[bonus.stat] += bonus.value;
  }
  return total;
}

// The rank this piece can take next and what it costs, or null when it has none left to take.
export function nextGearUpgrade(slot) {
  if (!gearBonus(slot)) return null;
  const rank = gearRank(slot) + 1;
  return rank > MAX_GEAR_RANK ? null : { rank, cost: GEAR_UPGRADE_COSTS[rank] };
}
