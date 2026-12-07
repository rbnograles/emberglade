// Worn gear: every wearable family has one fixed stat, worth its tier, plus one per enhancement rank.
// Pure rules: the Game adds these on top of the permanent points in Progress and never changes those.
import { ITEMS, ARMOR_SLOTS } from './items.js';
import { STATS } from '../progression/progress.js';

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

/**
 * Computes the repair material cost for a damaged wearable armor piece, or `null` when undamaged or non-repairable.
 *
 * How: Checks whether `slot` holds a durable armor item (`def.armor && def.uses`) whose remaining durability
 * `slot.d` is below `def.uses`. Tier 1–2 pieces mend with `{ fiber: 2 }`, while Tier 3+ and rank sets mend with `{ repair_kit: 1 }`.
 * Why: With all armor sets now wearing down under combat hits (including non-craftable Guild rank sets),
 * players need an accessible way to restore damaged gear before it breaks.
 * Benefits:
 * - Keeps early-game woven/leather/fur repairs affordable with fiber while using `repair_kit` for higher tiers.
 * - Pure calculation shared between `Game.repairGear()` and the Enhance tab UI.
 *
 * @param {Object|null} slot - Inventory or armor slot `{ id, n, d? }`.
 * @returns {Record<string, number>|null} Map of required item id to count, or null if no repair is needed.
 */
export function repairCost(slot) {
  const def = slot && ITEMS[slot.id];
  if (!def?.armor || !def.uses) return null;
  const left = slot.d ?? def.uses;
  if (left >= def.uses) return null;
  return (def.tier ?? 1) <= 2 ? { fiber: 2 } : { repair_kit: 1 };
}

const pieceScore = (slot, uses) => [gearRank(slot), slot.d ?? uses ?? Infinity];
const isBetterPiece = (a, b, uses) => {
  const [ra, da] = pieceScore(a, uses), [rb, db] = pieceScore(b, uses);
  return ra !== rb ? ra > rb : da > db;
};

/**
 * Plans which inventory pieces of an armor set should be swapped into worn armor slots.
 *
 * How: Iterates over each piece id in `set.pieces`, finds the highest-ranked (then highest-durability)
 * matching copy in `invSlots`, and schedules a 1-for-1 swap whenever that slot is not already wearing
 * the piece or `invSlots` holds a strictly better copy. Also counts how many pieces are currently worn.
 * Why: Keeps quick-equip selection and button readiness consistent between `Game.equipSet()` and the UI,
 * while guaranteeing already-upgraded worn pieces are never overwritten by inferior duplicates.
 * Benefits:
 * - Swaps pieces 1-for-1 so equipping a set works even when the inventory is completely full.
 * - Pure planner reusable across game logic, UI view models, and Vitest unit tests.
 *
 * @param {Object|null} set - Armor set entry `{ id, name, pieces }` from `SETS`.
 * @param {Array<Object|null>} invSlots - Player inventory slots.
 * @param {Array<Object|null>} armorSlots - Player worn armor slots.
 * @returns {{ swaps: Array<{ pieceId: string, armorIndex: number, invIndex: number }>, wornCount: number, total: number }} Equip plan.
 */
export function planSetEquip(set, invSlots, armorSlots) {
  if (!set?.pieces?.length) return { swaps: [], wornCount: 0, total: 0 };
  const swaps = [];
  let wornCount = 0;
  for (const pieceId of set.pieces) {
    const def = ITEMS[pieceId];
    const armorIndex = def?.armor ? ARMOR_SLOTS.indexOf(def.armor) : -1;
    if (armorIndex < 0) continue;
    const worn = armorSlots?.[armorIndex] ?? null;
    if (worn?.id === pieceId) wornCount++;
    let bestIdx = -1;
    for (let i = 0; i < (invSlots?.length ?? 0); i++) {
      const s = invSlots[i];
      if (s?.id !== pieceId) continue;
      if (bestIdx < 0 || isBetterPiece(s, invSlots[bestIdx], def.uses)) bestIdx = i;
    }
    if (bestIdx < 0) continue;
    if (worn?.id === pieceId && !isBetterPiece(invSlots[bestIdx], worn, def.uses)) continue;
    swaps.push({ pieceId, armorIndex, invIndex: bestIdx });
  }
  return { swaps, wornCount, total: set.pieces.length };
}
