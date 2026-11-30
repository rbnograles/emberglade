import { ITEMS, ARMOR_SLOTS, ARMOR_SHOWN } from '../game/items.js';
import { OUTFITS, RARITIES } from '../game/outfits.js';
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

// ---- crafted outfits: a physical slot of their own, with a fixed rarity perk ----
const RARITY_ORDER = Object.keys(RARITIES);

// What a recipe row says about an outfit: its written rarity and fixed perk. null for anything else.
export function outfitRecipeView(id) {
  const outfit = OUTFITS[id];
  if (!outfit) return null;
  const perk = `+${outfit.value} ${STATS[outfit.stat].name}`;
  return { rarity: outfit.rarity, label: RARITIES[outfit.rarity].label, perk, text: `Outfit perk ${perk}`, pips: RARITY_ORDER.indexOf(outfit.rarity) + 1 };
}

// The Clothing list: armor first, what you can make leading as everywhere else, then the outfits
// from Normal to Mythic and by name within a rarity. `ready` maps a recipe to whether it can be made.
export function sortClothing(recipes, ready = new Map()) {
  const outfit = (r) => OUTFITS[r.out];
  const armor = recipes.filter((r) => !outfit(r)).sort((a, b) => !!ready.get(b) - !!ready.get(a));
  const outfits = recipes.filter(outfit).sort((a, b) => RARITY_ORDER.indexOf(outfit(a).rarity) - RARITY_ORDER.indexOf(outfit(b).rarity) || outfit(a).name.localeCompare(outfit(b).name));
  return [...armor, ...outfits];
}

// The worn area of the inventory: the protective slots head to toe and the bag (index: the armor slot
// each one is), then the separate Outfit slot.
export function wornView({ armor, outfit }) {
  return {
    armor: ARMOR_SHOWN.map((index) => ({ label: ARMOR_SLOTS[index], slot: armor[index] ?? null, index })),
    outfit: { label: 'Outfit', slot: outfit ?? null, empty: 'Nothing worn as an outfit. Its perk is active while worn; change its look in Character.' },
  };
}
