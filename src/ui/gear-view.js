import { ITEMS } from '../game/items.js';
import { STATS } from '../game/progress.js';
import { gearBonus, gearRank, nextGearUpgrade } from '../game/gear.js';

// What the Enhance tab says about one worn piece. count(id) is how many of an item the player has.
// cost rows are [item, needed, have]. null for bags and empty slots.
export function gearUpgradeView(slot, count) {
  const bonus = gearBonus(slot);
  if (!bonus) return null;
  const next = nextGearUpgrade(slot);
  const cost = next ? Object.entries(next.cost).map(([id, n]) => [id, n, count(id)]) : [];
  return {
    name: ITEMS[slot.id].name,
    rank: gearRank(slot),
    stat: STATS[bonus.stat].name,
    now: bonus.value,
    next: bonus.value + (next ? 1 : 0),
    maxed: !next,
    can: !!next && cost.every(([, n, have]) => have >= n),
    cost,
    label: next ? `Upgrade to +${next.rank}` : 'Fully upgraded',
  };
}
