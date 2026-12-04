// Armor sets: wearing the head, shoulders, body, arms, legs and feet pieces of one family together.
// Pure rules, like gear.js: the Game adds these on top of gear and never changes permanent Progress points.
//   part: the bonus at three pieces (a stat)
//   full: the bonus at all six (a stat and a passive); the three-piece bonus stays
//   passive: extra worn properties, in the same terms as an item's own: def, speed, warm, cool (added up
//            with the worn gear), damage and needs (fractions that scale damage dealt and hunger/thirst),
//            and traversal/combat flags such as fly, waterBreathing and underwaterSkills
//   emblem: which badge picture the set wears (see ui/set-badges.js)
//   motion: how its aura moves when the full set is worn
//   rank: for the Adventurers' Guild's rank sets (armour.js), the rank whose promotion gives it
import { LIMB_PIECES, RANK_SETS, rankSetPieces, TIER_SETS, tierSetPieces, QUEST_SETS, questSetPieces, EX_SUITS, exSuitPieces } from './armour.js';

export const PART_PIECES = 3; // pieces of one set for its first bonus; all of them for the second

const row = (id, name, pieces, colour, part, full, passive, passiveText, text, emblem, motion, rank = null, creatureTier = null, questSet = null) => Object.freeze({
  id, name, pieces: Object.freeze(pieces), colour, part: Object.freeze(part),
  full: Object.freeze({ ...full, passive: Object.freeze(passive), passiveText }), text, emblem, motion, rank, creatureTier, questSet,
});
/**
 * Assembles the six canonical armor piece IDs for a craftable family in head-to-toe order.
 *
 * How: Places the family's `shoulders` piece directly after `head` and before `body`, `arms`, `legs`, and `feet`.
 * Why: Keeps every gear set's piece list consistent with `ARMOR_SHOWN` and `RANK_PIECES`.
 * Benefits:
 * - Uniform 6-piece structure across all craftable and Guild rank armor sets.
 *
 * @param {string} family - Family key in `LIMB_PIECES`.
 * @param {string} head - Head piece item id.
 * @param {string} body - Body piece item id.
 * @param {string} feet - Feet piece item id.
 * @returns {string[]} Ordered six-piece item id array.
 */
const suit = (family, head, body, feet) => [head, LIMB_PIECES[family].shoulders, body, LIMB_PIECES[family].arms, LIMB_PIECES[family].legs, feet];
const RANK_EMBLEMS = { E: 'chevron', D: 'compass', C: 'blade', B: 'tower', A: 'laurel', S: 'wing', SS: 'flame', SSS: 'horns', EX: 'halo' };

export const SET_LIST = Object.freeze([
  row('woven', 'Wayfarer', suit('woven', 'woven_hat', 'woven_tunic', 'woven_boots'), 0xd9c27a, { stat: 'agility', value: 1 }, { stat: 'endurance', value: 1 },
    { speed: 0.03 }, 'Move 3% faster on foot', 'Light woven layers for long roads.', 'feather', 'drift'),
  row('leather', 'Trailwarden', suit('leather', 'leather_cap', 'leather_tunic', 'leather_boots'), 0xb8794a, { stat: 'agility', value: 1 }, { stat: 'vitality', value: 1 },
    { needs: 0.05 }, 'Hunger and thirst come 5% slower', 'Hardwearing leather for those who live outdoors.', 'arrow', 'drift'),
  row('fur', 'Frostborn', suit('fur', 'fur_hat', 'fur_coat', 'fur_boots'), 0xe0d2b4, { stat: 'hardiness', value: 1 }, { stat: 'vitality', value: 1 },
    { warm: 1 }, 'Keeps out one more step of freezing cold', 'Thick fur from head to heel.', 'snowflake', 'snow'),
  row('heat', 'Sunwalker', suit('heat', 'heat_hood', 'heat_suit', 'heat_boots'), 0x9fdcf5, { stat: 'endurance', value: 1 }, { stat: 'hardiness', value: 1 },
    { cool: 1 }, 'Keeps out one more step of scorching heat', 'Crystal-cooled layers for the burning lands.', 'sun', 'orbit'),
  row('copper', 'Emberforged', suit('copper', 'copper_helmet', 'copper_chestplate', 'copper_boots'), 0xd9803a, { stat: 'strength', value: 1 }, { stat: 'vitality', value: 1 },
    { damage: 0.03 }, 'Deal 3% more damage', 'Copper still warm from the forge.', 'hammer', 'rise'),
  row('iron', 'Ironclad', suit('iron', 'iron_helmet', 'iron_chestplate', 'iron_boots'), 0xb8c0c8, { stat: 'strength', value: 1 }, { stat: 'vitality', value: 1 },
    { def: 1 }, '+1 armor', 'A full suit of iron plate.', 'shield', 'rise'),
  row('silver', 'Moonwarden', suit('silver', 'silver_helmet', 'silver_chestplate', 'silver_boots'), 0xdfe6ee, { stat: 'strength', value: 1 }, { stat: 'agility', value: 1 },
    { speed: 0.04 }, 'Move 4% faster on foot', 'Silver that seems to glow after dark.', 'moon', 'orbit'),
  row('gold', 'Sunsworn', suit('gold', 'gold_helmet', 'gold_chestplate', 'gold_boots'), 0xf2c94c, { stat: 'vitality', value: 1 }, { stat: 'strength', value: 1 },
    { damage: 0.05 }, 'Deal 5% more damage', 'Gold that remembers the sun.', 'crown', 'rise'),
  row('diamond', 'Brightguard', suit('diamond', 'diamond_helmet', 'diamond_chestplate', 'diamond_boots'), 0x7fe9f5, { stat: 'strength', value: 1 }, { stat: 'endurance', value: 1 },
    { def: 2 }, '+2 armor', 'Cut diamond that turns blows aside.', 'gem', 'orbit'),
  row('starmetal', 'Skyforged', suit('starmetal', 'starmetal_helmet', 'starmetal_chestplate', 'starmetal_boots'), 0x9a7cf0, { stat: 'strength', value: 2 }, { stat: 'vitality', value: 2 },
    { def: 1, speed: 0.05 }, '+1 armor and move 5% faster', 'Metal that fell from the sky.', 'star', 'rise'),
  // the guild's rank sets, one for every promotion
  ...RANK_SETS.map((s) => row(s.id, s.name, rankSetPieces(s.rank), s.colour, s.part, s.full, s.passive, s.passiveText, s.text, RANK_EMBLEMS[s.rank], s.motion, s.rank, null)),
  // the three other suits of rank EX
  ...EX_SUITS.map((s) => row(s.id, s.name, exSuitPieces(s.id), s.colour, s.part, s.full, s.passive, s.passiveText, s.text, s.emblem, s.motion, s.rank, null)),
  // special drop armor sets, one for every creature tier (Common to Absolute)
  ...TIER_SETS.map((s) => row(s.id, s.name, tierSetPieces(s.creatureTier), s.colour, s.part, s.full, s.passive, s.passiveText, s.text, s.emblem, s.motion, null, s.creatureTier)),
  // mythical questline armor sets (such as Velaris's Sovereign's Absolution)
  ...QUEST_SETS.map((s) => row(s.id, s.name, questSetPieces(s.id), s.uiColour ?? s.colour, s.part, s.full, s.passive, s.passiveText, s.text, s.emblem, s.motion, null, null, s.questSet)),
]);

export const SETS = Object.freeze(Object.fromEntries(SET_LIST.map((set) => [set.id, set])));
const SET_OF_PIECE = Object.freeze(Object.fromEntries(SET_LIST.flatMap((set) => set.pieces.map((id) => [id, set]))));

export const setOf = (id) => SET_OF_PIECE[id] ?? null;

// Every set with at least one piece worn: how many, and which bonuses that unlocks. tier is the number of
// pieces whose bonus is in force: 0, PART_PIECES, or every piece (complete).
// slots: what is worn (the game's armor slots); anything else in them, like a bag, counts for nothing.
export function setProgress(slots) {
  const counts = new Map();
  for (const slot of slots ?? []) {
    const set = slot && setOf(slot.id);
    if (set) counts.set(set.id, (counts.get(set.id) ?? 0) + 1);
  }
  return [...counts].map(([id, count]) => {
    const total = SETS[id].pieces.length, complete = count >= total;
    return { id, name: SETS[id].name, count, total, tier: complete ? total : count >= PART_PIECES ? PART_PIECES : 0, complete, pieces: SETS[id].pieces };
  });
}

// What the worn sets add: stats by name, and passive properties added up.
export function setBonus(slots) {
  const stats = {}, passive = {};
  for (const { id, tier, complete } of setProgress(slots)) {
    const set = SETS[id];
    if (tier >= PART_PIECES) stats[set.part.stat] = (stats[set.part.stat] ?? 0) + set.part.value;
    if (complete) {
      stats[set.full.stat] = (stats[set.full.stat] ?? 0) + set.full.value;
      for (const [prop, n] of Object.entries(set.full.passive)) passive[prop] = (passive[prop] ?? 0) + n;
    }
  }
  return { stats, passive };
}
