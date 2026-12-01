import { ITEMS, ARMOR_SLOTS, ARMOR_SHOWN } from '../game/items.js';
import { OUTFITS, RARITIES } from '../game/outfits.js';
import { STATS } from '../game/progress.js';
import { gearBonus, gearRank, nextGearUpgrade, repairCost, planSetEquip } from '../game/gear.js';
import { SET_LIST, setOf } from '../game/sets.js';
import { hexOf, setLines } from './set-view.js';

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

/**
 * Builds the Enhance-tab repair view model for a worn durable armor piece, or `null` when undamaged.
 *
 * How: Queries `repairCost(slot)`, evaluates inventory counts via `count(id)`, and returns remaining/max
 * durability alongside formatted `[itemId, needed, have]` tuples and a `can` readiness flag.
 * Why: Decouples repair state formatting from DOM rendering in `panels.js` so repair presentation
 * can be unit tested directly in Vitest.
 * Benefits:
 * - Surfaces exact remaining armor health (`left / max`) and material cost in one clean descriptor.
 *
 * @param {Object|null} slot - Worn armor slot object.
 * @param {Function} count - Callback `(itemId) => number` returning inventory count.
 * @returns {{ left: number, max: number, can: boolean, cost: Array<[string, number, number]> }|null} Repair view model or null.
 */
export function gearRepairView(slot, count) {
  const costMap = repairCost(slot);
  if (!costMap) return null;
  const max = ITEMS[slot.id].uses;
  const left = Math.max(0, slot.d ?? max);
  const cost = Object.entries(costMap).map(([id, n]) => [id, n, count(id)]);
  return { left, max, can: cost.every(([, n, have]) => have >= n), cost };
}

// ---- crafted outfits: a physical slot of their own, with a fixed rarity perk ----
const RARITY_ORDER = Object.keys(RARITIES);

// What a recipe row says about an outfit: its written rarity and fixed perk. null for anything else.
export function outfitRecipeView(id) {
  const outfit = OUTFITS[id];
  if (!outfit) return null;
  const perk = `+${outfit.value} ${STATS[outfit.stat].name}`;
  return { rarity: outfit.rarity, label: RARITIES[outfit.rarity].label, perk, text: `Outfit perk ${perk}`, pips: RARITY_ORDER.indexOf(outfit.rarity) + 1 };
}

/**
 * Sorts Clothing recipes with any non-outfit gear first (ready-to-craft leading),
 * followed by craftable outfits ordered from Normal to Mythic and alphabetically within each tier.
 *
 * How: Splits recipes into outfit vs non-outfit buckets, sorts non-outfit entries by craftability,
 * and sorts outfit entries by `RARITIES` key index then localized outfit name.
 * Why: Keeps cosmetic outfit crafting predictable by rarity tier instead of raw `RECIPES` order.
 * Benefits:
 * - Players can browse outfits cleanly from starter Normal patterns to Mythic designs.
 * - Preserves deterministic ordering in both the Clothing tab and unit tests.
 *
 * @param {Array<Object>} recipes - Filtered recipe entries for the tab.
 * @param {Map<Object, boolean>} [ready=new Map()] - Map of recipe to whether it is currently craftable.
 * @returns {Array<Object>} Ordered list of recipes.
 */
export function sortClothing(recipes, ready = new Map()) {
  const outfit = (r) => OUTFITS[r.out];
  const armor = recipes.filter((r) => !outfit(r)).sort((a, b) => !!ready.get(b) - !!ready.get(a));
  const outfits = recipes.filter(outfit).sort((a, b) => RARITY_ORDER.indexOf(outfit(a).rarity) - RARITY_ORDER.indexOf(outfit(b).rarity) || outfit(a).name.localeCompare(outfit(b).name));
  return [...armor, ...outfits];
}

/**
 * Groups known armor recipes into ordered 6-piece armor set dropdowns (both craftable families
 * and unlocked Adventurers' Guild rank sets) plus ungrouped specialty armor.
 *
 * How: Indexes known armor recipes by output item id, iterates over every entry in `SET_LIST`
 * (including Guild rank sets once registered via `Game.knowsRecipe()`), collects each set's six
 * pieces in canonical head-to-feet order (`head`, `shoulders`, `body`, `arms`, `legs`, `feet`),
 * counts craftable pieces, and puts non-set armor (such as the diving mask) into `other`
 * (bags live on their own `bags` crafting tab).
 * When `onlyReady` is enabled, filters each set's visible pieces to craftable ones and omits empty sets.
 * Why: Grouping by set brings all six pieces of every craftable and unlocked Guild rank set together
 * under one collapsible header with a 1-click `Equip` button and recrafting rows.
 * Benefits:
 * - Unlocked Guild rank sets automatically appear alongside craftable sets without separate lookup tables.
 * - Locked Guild rank sets remain hidden because their recipes are absent from `recipes`.
 * - Pure data transformation decoupled from DOM, enabling fast Vitest verification.
 *
 * @param {Array<Object>} recipes - Known armor recipes (`categoryOf(r) === 'armor' && game.knowsRecipe(r)`).
 * @param {Map<Object, boolean>} [ready=new Map()] - Map of recipe to craftability boolean.
 * @param {Object} [options] - Filtering options.
 * @param {boolean} [options.onlyReady=false] - When true, keep only craftable pieces and non-empty sets.
 * @returns {{ sets: Array<Object>, other: Array<Object> }} Grouped armor sets and ungrouped armor recipes.
 */
export function armorSetGroups(recipes, ready = new Map(), { onlyReady = false } = {}) {
  const byOut = new Map(recipes.map((r) => [r.out, r]));
  const sets = [];
  for (const set of SET_LIST) {
    const pieces = set.pieces.map((id) => byOut.get(id)).filter(Boolean);
    if (!pieces.length) continue;
    const craftableCount = pieces.filter((r) => !!ready.get(r)).length;
    const visiblePieces = onlyReady ? pieces.filter((r) => !!ready.get(r)) : pieces;
    if (onlyReady && !visiblePieces.length) continue;
    sets.push({
      id: set.id,
      name: set.name,
      rank: set.rank ?? null,
      colour: hexOf(set.colour),
      text: set.text,
      iconId: set.pieces.find((id) => ITEMS[id]?.armor === 'body') ?? set.pieces[0],
      lines: setLines(set, 0),
      pieces,
      pieceIds: set.pieces,
      visiblePieces,
      craftableCount,
      total: pieces.length,
    });
  }
  const other = recipes
    .filter((r) => !setOf(r.out) && (!onlyReady || !!ready.get(r)))
    .sort((a, b) => !!ready.get(b) - !!ready.get(a));
  return { sets, other };
}

/**
 * Builds the quick-equip button state for an armor set dropdown header.
 *
 * How: Evaluates `planSetEquip(set, invSlots, armorSlots)` and derives `can`, `label`, `count`,
 * and descriptive tooltip text covering pack swaps vs already-worn status.
 * Why: Centralizes button labels (`Equip` vs `Equipped`) and tooltips outside DOM construction.
 * Benefits:
 * - Deterministic UI state testable without a browser DOM.
 * - Gives players clear feedback on whether pieces are ready in the pack or already worn.
 *
 * @param {Object} set - Set descriptor `{ id, name, pieces }`.
 * @param {Array<Object|null>} invSlots - Player inventory slots.
 * @param {Array<Object|null>} armorSlots - Player worn armor slots.
 * @returns {{ can: boolean, label: string, count: number, tip: string }} Quick-equip button state.
 */
export function equipSetView(set, invSlots, armorSlots) {
  const { swaps, wornCount, total } = planSetEquip(set, invSlots, armorSlots);
  const count = swaps.length;
  if (count > 0) {
    return {
      can: true,
      label: 'Equip',
      count,
      tip: `Equip ${count} ${set.name} piece${count > 1 ? 's' : ''} from your pack`,
    };
  }
  if (wornCount >= total && total > 0) {
    return { can: false, label: 'Equipped', count: 0, tip: `Wearing the full ${set.name} set` };
  }
  if (wornCount > 0) {
    return { can: false, label: 'Equipped', count: 0, tip: `All owned ${set.name} pieces are already worn` };
  }
  return { can: false, label: 'Equip', count: 0, tip: `Craft or carry ${set.name} pieces in your pack to equip them here` };
}

// The worn area of the inventory: the protective slots head to toe and the bag (index: the armor slot
// each one is), then the separate Outfit slot.
export function wornView({ armor, outfit }) {
  return {
    armor: ARMOR_SHOWN.map((index) => ({ label: ARMOR_SLOTS[index], slot: armor[index] ?? null, index })),
    outfit: { label: 'Outfit', slot: outfit ?? null, empty: 'Nothing worn as an outfit. Its perk is active while worn; change its look in Character.' },
  };
}
