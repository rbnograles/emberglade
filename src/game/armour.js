/**
 * Armour extensions beyond head, body, and feet: arm, leg, and shoulder pieces for every craftable
 * family, plus the Adventurers' Guild's six-piece rank sets (awarded on promotion and never crafted).
 *
 * How: Declares `LIMBS` (per-family arm, leg, and shoulder definitions with tier-scaled `uses` durability)
 * and `RANK_SETS` (E through EX promotion sets with `uses`), exporting `LIMB_PIECES`, `RANK_PIECES`,
 * `rankSetPieces()`, and `ARMOUR_ITEMS` for `items.js`, `sets.js`, and `render/armour-models.js`.
 * Why: Centralizes limb/shoulder gear and durability metadata in a pure data module with zero circular imports.
 * Benefits:
 * - Every craftable and rank gear set shares one source of truth for shoulder plates, stats, defense, and durability.
 * - Guarantees old save slot indices stay stable while expanding sets from 5 to 6 pieces.
 */

// [family, armId, armName, legId, legName, shoulderId, shoulderName, armStat, legStat, shoulderStat, tier, armDef, legDef, shoulderDef, colour, extra]
const LIMBS = [
  ['woven', 'woven_gloves', 'Woven gloves', 'woven_trousers', 'Woven trousers', 'woven_shoulders', 'Woven shoulder pads', 'agility', 'agility', 'endurance', 1, 1, 1, 1, 0xd9c27a],
  ['leather', 'leather_gloves', 'Leather gloves', 'leather_trousers', 'Leather trousers', 'leather_shoulders', 'Leather shoulder guards', 'precision', 'agility', 'fortitude', 2, 1, 2, 1, 0x8a5a34],
  ['fur', 'fur_mittens', 'Fur mittens', 'fur_leggings', 'Fur leggings', 'fur_shoulders', 'Fur shoulder guards', 'hardiness', 'hardiness', 'hardiness', 2, 1, 1, 1, 0xb08a5a, { warm: 1 }],
  ['heat', 'heat_gloves', 'Crystal gloves', 'heat_leggings', 'Crystal leggings', 'heat_shoulders', 'Crystal shoulder plates', 'endurance', 'endurance', 'endurance', 3, 1, 1, 1, 0x9fdcf5, { cool: 1 }],
  ['copper', 'copper_gauntlets', 'Copper gauntlets', 'copper_greaves', 'Copper greaves', 'copper_shoulders', 'Copper shoulder plates', 'precision', 'fortitude', 'strength', 3, 1, 2, 2, 0xd9803a],
  ['iron', 'iron_gauntlets', 'Iron gauntlets', 'iron_greaves', 'Iron greaves', 'iron_shoulders', 'Iron shoulder plates', 'precision', 'fortitude', 'fortitude', 4, 2, 3, 2, 0xb8c0c8],
  ['silver', 'silver_gauntlets', 'Silver gauntlets', 'silver_greaves', 'Silver greaves', 'silver_shoulders', 'Silver shoulder plates', 'precision', 'fortitude', 'agility', 4, 2, 3, 2, 0xdfe6ee],
  ['gold', 'gold_gauntlets', 'Gold gauntlets', 'gold_greaves', 'Gold greaves', 'gold_shoulders', 'Gold shoulder plates', 'precision', 'fortitude', 'vitality', 5, 3, 4, 3, 0xf2c94c],
  ['diamond', 'diamond_gauntlets', 'Diamond gauntlets', 'diamond_greaves', 'Diamond greaves', 'diamond_shoulders', 'Diamond shoulder plates', 'precision', 'fortitude', 'fortitude', 6, 4, 5, 4, 0x7fe9f5],
  ['starmetal', 'starmetal_gauntlets', 'Starmetal gauntlets', 'starmetal_greaves', 'Starmetal greaves', 'starmetal_shoulders', 'Starmetal shoulder plates', 'precision', 'fortitude', 'strength', 7, 5, 6, 5, 0x9a7cf0],
];

/**
 * Maximum hit durability (`uses`) for each craftable armor family, scaled by material tier.
 */
export const FAMILY_USES = Object.freeze({
  woven: 120, leather: 240, fur: 240, heat: 360, copper: 360,
  iron: 600, silver: 800, gold: 700, diamond: 1800, starmetal: 3200,
});

const CLIMATE_HINT = { warm: ' (keeps out the freezing cold)', cool: ' (keeps out the scorching heat)' };

// family -> { arms, legs, shoulders }: the piece ids for sets.js and armour-models.js
export const LIMB_PIECES = Object.freeze(Object.fromEntries(LIMBS.map(([family, arms, , legs, , shoulders]) => [family, Object.freeze({ arms, legs, shoulders })])));

const limbItems = Object.fromEntries(LIMBS.flatMap(([family, armId, armName, legId, legName, shId, shName, armStat, legStat, shStat, tier, armDef, legDef, shDef, color, extra = {}]) => {
  const hint = 'RMB: wear' + (CLIMATE_HINT[Object.keys(extra)[0]] ?? '');
  const uses = FAMILY_USES[family];
  return [
    [armId, { name: armName, armor: 'arms', stat: armStat, tier, def: armDef, uses, ...extra, color, stack: 1, hint }],
    [legId, { name: legName, armor: 'legs', stat: legStat, tier, def: legDef, uses, ...extra, color, stack: 1, hint }],
    [shId, { name: shName, armor: 'shoulders', stat: shStat, tier, def: shDef, uses, ...extra, color, stack: 1, hint }],
  ];
}));

// ---- the rank sets ----
// The six pieces of a rank set: [armour slot, the id's ending, the piece's name], and the stat each
// piece of every rank set gives.
export const RANK_PIECES = Object.freeze([
  ['head', 'helm', 'helm'],
  ['shoulders', 'pauldrons', 'pauldrons'],
  ['body', 'cuirass', 'cuirass'],
  ['arms', 'vambraces', 'vambraces'],
  ['legs', 'greaves', 'greaves'],
  ['feet', 'sabatons', 'sabatons'],
]);
const RANK_STATS = { head: 'spirit', shoulders: 'endurance', body: 'vitality', arms: 'strength', legs: 'fortitude', feet: 'agility' };
const RANK_USES = { E: 350, D: 500, C: 750, B: 1000, A: 1400, S: 2000, SS: 2600, SSS: 3500, EX: 5000 };

// One set for every rank a promotion reaches. tier and def: every piece's stat and armour. colour,
// trim and glow: the plate, its edging and the light in its gems (render/armour-models.js). part: the
// bonus at three pieces; full: at all five, with a passive (a fly of 1 lets the wearer take to the air).
// motion: how the full set's aura moves (render/characters.js).
const set = (rank, id, name, tier, def, colour, trim, glow, part, full, passive, passiveText, text, motion) =>
  Object.freeze({ rank, id, name, tier, def, colour, trim, glow, part, full, passive, passiveText, text, motion });
export const RANK_SETS = Object.freeze([
  set('E', 'fledgling', 'Fledgling', 2, 1, 0x6f9a52, 0xc9a86a, 0x9fe07a, { stat: 'agility', value: 2 }, { stat: 'vitality', value: 2 },
    { speed: 0.04, def: 1 }, 'Move 4% faster and +1 armor', 'Green-lacquered plate for a guild\'s newest names.', 'drift'),
  set('D', 'pathfinder', 'Pathfinder', 3, 2, 0x3f86ad, 0xd9d2c0, 0x9fe0ff, { stat: 'endurance', value: 3 }, { stat: 'precision', value: 3 },
    { needs: 0.1, def: 1 }, 'Hunger and thirst come 10% slower, and +1 armor', 'Sky-blue plate that has walked every road.', 'drift'),
  set('C', 'vanguard', 'Vanguard', 4, 2, 0x3a62b8, 0xdfe6ee, 0xbfe4ff, { stat: 'strength', value: 4 }, { stat: 'vitality', value: 4 },
    { damage: 0.06, def: 2 }, 'Deal 6% more damage, and +2 armor', 'Silver-edged blue steel for those who go first.', 'orbit'),
  set('B', 'nightwarden', 'Nightwarden', 5, 3, 0x6a4fb0, 0xf2c94c, 0xd9c2ff, { stat: 'fortitude', value: 5 }, { stat: 'strength', value: 5 },
    { damage: 0.08, def: 2, speed: 0.04 }, 'Deal 8% more damage, move 4% faster, and +2 armor', 'Violet plate with gold at every edge.', 'orbit'),
  set('A', 'champion', 'Champion', 6, 4, 0xc98a2e, 0xfff1c0, 0xff6a5a, { stat: 'strength', value: 6 }, { stat: 'vitality', value: 6 },
    { damage: 0.12, def: 3, warm: 1, cool: 1 }, 'Deal 12% more damage, +3 armor, and keeps out a step of cold and of heat', 'Amber plate set with rubies, the guild\'s own champions wear it.', 'rise'),
  set('S', 'paragon', 'Paragon', 8, 5, 0xf2d062, 0xffffff, 0x7fe9f5, { stat: 'strength', value: 8 }, { stat: 'vitality', value: 8 },
    { fly: 1, damage: 0.15, def: 3 }, 'Flight, 15% more damage and +3 armor', 'Winged gold, light enough to carry its wearer into the sky.', 'rise'),
  set('SS', 'exalted', 'Exalted', 9, 6, 0xe0662e, 0xffd27a, 0xfff27a, { stat: 'strength', value: 10 }, { stat: 'vitality', value: 10 },
    { fly: 1, damage: 0.2, def: 4, speed: 0.06 }, 'Flight, 20% more damage, move 6% faster, and +4 armor', 'Plate that burns like a sunset and never cools.', 'rise'),
  set('SSS', 'mythbound', 'Mythbound', 10, 7, 0xb8204a, 0xf2c94c, 0xff9ac0, { stat: 'strength', value: 12 }, { stat: 'spirit', value: 12 },
    { fly: 1, damage: 0.25, def: 5, warm: 2, cool: 2 }, 'Flight, 25% more damage, +5 armor, and keeps out two steps of cold and of heat', 'Crimson and gold, forged for those the stories are told about.', 'orbit'),
  set('EX', 'transcendent', 'Transcendent', 13, 9, 0xe8dcff, 0xffffff, 0xffffff, { stat: 'strength', value: 20 }, { stat: 'vitality', value: 20 },
    { fly: 1, damage: 0.4, def: 6, speed: 0.1, warm: 3, cool: 3, needs: 0.2 }, 'Flight, 40% more damage, move 10% faster, +6 armor, keeps out the worst of cold and heat, and hunger and thirst come 20% slower',
    'Light given the shape of armour. There is only ever one rank above all the others.', 'orbit'),
]);
export const RANK_SET = Object.freeze(Object.fromEntries(RANK_SETS.map((s) => [s.rank, s])));
export const rankPieceId = (s, end) => `rank_${s.rank.toLowerCase()}_${end}`;
// The ids of a rank's set, head to feet; none for a rank with no set (F).
export const rankSetPieces = (rank) => (RANK_SET[rank] ? RANK_PIECES.map(([, end]) => rankPieceId(RANK_SET[rank], end)) : []);

const rankItems = Object.fromEntries(RANK_SETS.flatMap((s) => RANK_PIECES.map(([slot, end, word]) => [rankPieceId(s, end), {
  name: `${s.name} ${word}`, armor: slot, stat: RANK_STATS[slot], tier: s.tier, def: s.def, uses: RANK_USES[s.rank], color: s.colour, stack: 1, rankSet: s.rank,
  hint: `RMB: wear. Given by the Adventurers' Guild on promotion to rank ${s.rank}`,
}])));

export const ARMOUR_ITEMS = Object.freeze({ ...limbItems, ...rankItems });
