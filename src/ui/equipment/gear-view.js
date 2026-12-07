import { ITEMS, ARMOR_SLOTS, ARMOR_SHOWN } from '../../game/equipment/items.js';
import { OUTFITS, RARITIES } from '../../game/equipment/outfits.js';
import { unlockRuleOf } from '../../game/progression/unlocks.js';
import { STATS } from '../../game/progression/progress.js';
import { gearBonus, gearRank, nextGearUpgrade, repairCost, planSetEquip } from '../../game/equipment/gear.js';
import { SET_LIST, setOf } from '../../game/equipment/sets.js';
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

/**
 * Builds the Crafting & Clothing UI view model for a craftable outfit item.
 *
 * @param {string} id - Outfit item id in `OUTFITS`.
 * @returns {Object|null} Formatted rarity, stat perk, active effect text, and quest unlock label.
 */
export function outfitRecipeView(id) {
  const outfit = OUTFITS[id];
  if (!outfit) return null;
  const perk = `+${outfit.value} ${STATS[outfit.stat].name}`;
  const unlockLabel = outfit.questUnlock ? (unlockRuleOf(outfit.questUnlock)?.label ?? outfit.questUnlock) : null;
  return {
    rarity: outfit.rarity,
    label: RARITIES[outfit.rarity].label,
    perk,
    text: `Outfit perk ${perk}`,
    effectText: outfit.effectText || '',
    unlockLabel,
    pips: RARITY_ORDER.indexOf(outfit.rarity) + 1,
  };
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
 * Groups known armor recipes into ordered 6-piece armor set dropdowns (craftable families,
 * unlocked Adventurers' Guild rank sets, and discovered/owned drop-only creature-tier sets)
 * plus ungrouped specialty armor.
 *
 * How: Indexes known armor recipes by output item id, iterates over every entry in `SET_LIST`:
 * - Craftable and unlocked Guild rank sets collect their six recipes in canonical head-to-feet order.
 * - Drop-only creature-tier sets (`set.creatureTier`) have no crafting recipes (`craftable: false`,
 *   `pieces: []`) and are included whenever `ownedIds` contains at least one piece of the set
 *   (unless `onlyReady` is enabled, since drop-only armor cannot be crafted).
 * Non-set armor (such as the diving mask) goes into `other`.
 * Why: Lets players auto-equip dropped creature-tier armor sets with one click directly from the
 * Crafting -> Armor menu alongside craftable and Guild rank sets, while keeping them strictly
 * non-craftable drop-only gear.
 * Benefits:
 * - Uniform 1-click quick-equip UX across every armor set in the game without adding crafting recipes.
 * - Backward-compatible when `ownedIds` is omitted (`null`), keeping existing recipe-only callers clean.
 * - Pure data transformation decoupled from DOM, enabling fast Vitest verification.
 *
 * @param {Array<Object>} recipes - Known armor recipes (`categoryOf(r) === 'armor' && game.knowsRecipe(r)`).
 * @param {Map<Object, boolean>} [ready=new Map()] - Map of recipe to craftability boolean.
 * @param {Object} [options] - Filtering and discovery options.
 * @param {boolean} [options.onlyReady=false] - When true, keep only craftable pieces and non-empty craftable sets.
 * @param {Iterable<string>|null} [options.ownedIds=null] - Owned/worn/discovered item IDs used to surface drop-only creature-tier sets.
 * @param {boolean} [options.showAllDropSets=false] - When true (dev mode), include all creature-tier drop sets even before any piece is owned.
 * @returns {{ sets: Array<Object>, other: Array<Object> }} Grouped armor sets and ungrouped armor recipes.
 */
// The armour menu's tier bands, from the workbench's first cloth to the EX suits (item tier 13).
export const ARMOR_TIER_BANDS = Object.freeze([
  Object.freeze({ id: 't1', short: 'Tier 1–3', min: 1, max: 3 }),
  Object.freeze({ id: 't4', short: 'Tier 4–6', min: 4, max: 6 }),
  Object.freeze({ id: 't7', short: 'Tier 7–9', min: 7, max: 9 }),
  Object.freeze({ id: 't10', short: 'Tier 10–12', min: 10, max: 12 }),
  Object.freeze({ id: 'ex', short: 'EX · Tier 13', min: 13, max: Infinity }),
]);
/** The tier band id ('t1' … 'ex') an armour tier falls in. */
export const armorTierBand = (tier) => (ARMOR_TIER_BANDS.find((b) => tier >= b.min && tier <= b.max) ?? ARMOR_TIER_BANDS[0]).id;
const setTier = (set) => Math.max(0, ...set.pieces.map((id) => ITEMS[id]?.tier ?? 0));

export function armorSetGroups(recipes, ready = new Map(), { onlyReady = false, ownedIds = null, showAllDropSets = false } = {}) {
  const byOut = new Map(recipes.map((r) => [r.out, r]));
  const owned = ownedIds ? new Set(ownedIds) : null;
  const sets = [];
  for (const set of SET_LIST) {
    if (set.creatureTier || set.questSet) {
      if (onlyReady) continue;
      if (!showAllDropSets && !owned) continue;
      const ownedCount = owned ? set.pieces.filter((id) => owned.has(id)).length : 0;
      if (!showAllDropSets && !ownedCount) continue;
      sets.push({
        id: set.id,
        name: set.name,
        tier: setTier(set),
        rank: null,
        creatureTier: set.creatureTier ?? null,
        questSet: set.questSet ?? null,
        craftable: false,
        colour: hexOf(set.colour),
        text: set.text,
        iconId: set.pieces.find((id) => ITEMS[id]?.armor === 'body') ?? set.pieces[0],
        lines: setLines(set, 0),
        pieces: [],
        pieceIds: set.pieces,
        visiblePieces: [],
        craftableCount: 0,
        ownedCount,
        total: set.pieces.length,
      });
      continue;
    }
    const pieces = set.pieces.map((id) => byOut.get(id)).filter(Boolean);
    if (!pieces.length) continue;
    const craftableCount = pieces.filter((r) => !!ready.get(r)).length;
    const visiblePieces = onlyReady ? pieces.filter((r) => !!ready.get(r)) : pieces;
    if (onlyReady && !visiblePieces.length) continue;
    sets.push({
      id: set.id,
      name: set.name,
      tier: setTier(set),
      rank: set.rank ?? null,
      creatureTier: null,
      craftable: true,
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
 * and descriptive tooltip text covering pack swaps, already-worn status, and drop-only vs craftable hints.
 * Why: Centralizes button labels (`Equip` vs `Equipped`) and tooltips outside DOM construction.
 * Benefits:
 * - Deterministic UI state testable without a browser DOM.
 * - Gives players accurate feedback for both craftable sets and drop-only creature-tier sets.
 *
 * @param {Object} set - Set descriptor `{ id, name, pieces, creatureTier? }`.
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
  if (set.creatureTier) {
    return { can: false, label: 'Equip', count: 0, tip: `Drop-only armor: carry ${set.name} pieces in your pack to equip them here` };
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
