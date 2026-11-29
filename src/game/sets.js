// Armor sets: wearing the head, body and feet pieces of one family together. Pure rules, like gear.js:
// the Game adds these on top of gear and never changes the permanent points in Progress.
//   two:  the bonus at two pieces (a stat)
//   full: the bonus at all three (a stat and a passive); the two-piece bonus stays
//   passive: extra worn properties, in the same terms as an item's own: def, speed, warm, cool (added up
//            with the worn gear), damage and needs (fractions that scale damage dealt and hunger/thirst)
//   emblem: which badge picture the set wears (see ui/set-badges.js)
//   motion: how its aura moves when the full set is worn
const row = (id, name, pieces, colour, two, full, passive, passiveText, text, emblem, motion) => Object.freeze({
  id, name, pieces: Object.freeze(pieces), colour, two: Object.freeze(two),
  full: Object.freeze({ ...full, passive: Object.freeze(passive), passiveText }), text, emblem, motion,
});

export const SET_LIST = Object.freeze([
  row('woven', 'Wayfarer', ['woven_hat', 'woven_tunic', 'woven_boots'], 0xd9c27a, { stat: 'agility', value: 1 }, { stat: 'endurance', value: 1 },
    { speed: 0.03 }, 'Move 3% faster on foot', 'Light woven layers for long roads.', 'feather', 'drift'),
  row('leather', 'Trailwarden', ['leather_cap', 'leather_tunic', 'leather_boots'], 0xb8794a, { stat: 'agility', value: 1 }, { stat: 'vitality', value: 1 },
    { needs: 0.05 }, 'Hunger and thirst come 5% slower', 'Hardwearing leather for those who live outdoors.', 'arrow', 'drift'),
  row('fur', 'Frostborn', ['fur_hat', 'fur_coat', 'fur_boots'], 0xe0d2b4, { stat: 'hardiness', value: 1 }, { stat: 'vitality', value: 1 },
    { warm: 1 }, 'Keeps out one more step of freezing cold', 'Thick fur from head to heel.', 'snowflake', 'snow'),
  row('heat', 'Sunwalker', ['heat_hood', 'heat_suit', 'heat_boots'], 0x9fdcf5, { stat: 'endurance', value: 1 }, { stat: 'hardiness', value: 1 },
    { cool: 1 }, 'Keeps out one more step of scorching heat', 'Crystal-cooled layers for the burning lands.', 'sun', 'orbit'),
  row('copper', 'Emberforged', ['copper_helmet', 'copper_chestplate', 'copper_boots'], 0xd9803a, { stat: 'strength', value: 1 }, { stat: 'vitality', value: 1 },
    { damage: 0.03 }, 'Deal 3% more damage', 'Copper still warm from the forge.', 'hammer', 'rise'),
  row('iron', 'Ironclad', ['iron_helmet', 'iron_chestplate', 'iron_boots'], 0xb8c0c8, { stat: 'strength', value: 1 }, { stat: 'vitality', value: 1 },
    { def: 1 }, '+1 armor', 'A full suit of iron plate.', 'shield', 'rise'),
  row('silver', 'Moonwarden', ['silver_helmet', 'silver_chestplate', 'silver_boots'], 0xdfe6ee, { stat: 'strength', value: 1 }, { stat: 'agility', value: 1 },
    { speed: 0.04 }, 'Move 4% faster on foot', 'Silver that seems to glow after dark.', 'moon', 'orbit'),
  row('gold', 'Sunsworn', ['gold_helmet', 'gold_chestplate', 'gold_boots'], 0xf2c94c, { stat: 'vitality', value: 1 }, { stat: 'strength', value: 1 },
    { damage: 0.05 }, 'Deal 5% more damage', 'Gold that remembers the sun.', 'crown', 'rise'),
  row('diamond', 'Brightguard', ['diamond_helmet', 'diamond_chestplate', 'diamond_boots'], 0x7fe9f5, { stat: 'strength', value: 1 }, { stat: 'endurance', value: 1 },
    { def: 2 }, '+2 armor', 'Cut diamond that turns blows aside.', 'gem', 'orbit'),
  row('starmetal', 'Skyforged', ['starmetal_helmet', 'starmetal_chestplate', 'starmetal_boots'], 0x9a7cf0, { stat: 'strength', value: 2 }, { stat: 'vitality', value: 2 },
    { def: 1, speed: 0.05 }, '+1 armor and move 5% faster', 'Metal that fell from the sky.', 'star', 'rise'),
]);

export const SETS = Object.freeze(Object.fromEntries(SET_LIST.map((set) => [set.id, set])));
const SET_OF_PIECE = Object.freeze(Object.fromEntries(SET_LIST.flatMap((set) => set.pieces.map((id) => [id, set]))));

export const setOf = (id) => SET_OF_PIECE[id] ?? null;

// Every set with at least one piece worn: how many, and which bonuses that unlocks (tier 0, 2 or 3).
// slots: what is worn (the game's armor slots); anything else in them, like a bag, counts for nothing.
export function setProgress(slots) {
  const counts = new Map();
  for (const slot of slots ?? []) {
    const set = slot && setOf(slot.id);
    if (set) counts.set(set.id, (counts.get(set.id) ?? 0) + 1);
  }
  return [...counts].map(([id, count]) => ({
    id, name: SETS[id].name, count, total: SETS[id].pieces.length, tier: count >= 3 ? 3 : count === 2 ? 2 : 0, pieces: SETS[id].pieces,
  }));
}

// What the worn sets add: stats by name, and passive properties added up.
export function setBonus(slots) {
  const stats = {}, passive = {};
  for (const { id, tier } of setProgress(slots)) {
    const set = SETS[id];
    if (tier >= 2) stats[set.two.stat] = (stats[set.two.stat] ?? 0) + set.two.value;
    if (tier >= 3) {
      stats[set.full.stat] = (stats[set.full.stat] ?? 0) + set.full.value;
      for (const [prop, n] of Object.entries(set.full.passive)) passive[prop] = (passive[prop] ?? 0) + n;
    }
  }
  return { stats, passive };
}
