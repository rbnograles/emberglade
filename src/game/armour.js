// Armour past the first head, body and feet: an arm piece and a leg piece for every family, and the
// Adventurers' Guild's rank sets, given whole on each promotion from E to EX and never crafted.
// items.js spreads ARMOUR_ITEMS into ITEMS, sets.js makes sets of them, and render/armour-models.js
// draws them. Data only: nothing here imports the rest of the game.

// [family, arm id, arm name, leg id, leg name, arm stat, leg stat, tier, arm def, leg def, colour, extra]
const LIMBS = [
  ['woven', 'woven_gloves', 'Woven gloves', 'woven_trousers', 'Woven trousers', 'agility', 'agility', 1, 1, 1, 0xd9c27a],
  ['leather', 'leather_gloves', 'Leather gloves', 'leather_trousers', 'Leather trousers', 'precision', 'agility', 2, 1, 2, 0x8a5a34],
  ['fur', 'fur_mittens', 'Fur mittens', 'fur_leggings', 'Fur leggings', 'hardiness', 'hardiness', 2, 1, 1, 0xb08a5a, { warm: 1 }],
  ['heat', 'heat_gloves', 'Crystal gloves', 'heat_leggings', 'Crystal leggings', 'endurance', 'endurance', 3, 1, 1, 0x9fdcf5, { cool: 1 }],
  ['copper', 'copper_gauntlets', 'Copper gauntlets', 'copper_greaves', 'Copper greaves', 'precision', 'fortitude', 3, 1, 2, 0xd9803a],
  ['iron', 'iron_gauntlets', 'Iron gauntlets', 'iron_greaves', 'Iron greaves', 'precision', 'fortitude', 4, 2, 3, 0xb8c0c8],
  ['silver', 'silver_gauntlets', 'Silver gauntlets', 'silver_greaves', 'Silver greaves', 'precision', 'fortitude', 4, 2, 3, 0xdfe6ee],
  ['gold', 'gold_gauntlets', 'Gold gauntlets', 'gold_greaves', 'Gold greaves', 'precision', 'fortitude', 5, 3, 4, 0xf2c94c],
  ['diamond', 'diamond_gauntlets', 'Diamond gauntlets', 'diamond_greaves', 'Diamond greaves', 'precision', 'fortitude', 6, 4, 5, 0x7fe9f5],
  ['starmetal', 'starmetal_gauntlets', 'Starmetal gauntlets', 'starmetal_greaves', 'Starmetal greaves', 'precision', 'fortitude', 7, 5, 6, 0x9a7cf0],
];
const CLIMATE_HINT = { warm: ' (keeps out the freezing cold)', cool: ' (keeps out the scorching heat)' };

// family -> { arms, legs }: the new pieces' ids, for sets.js
export const LIMB_PIECES = Object.freeze(Object.fromEntries(LIMBS.map(([family, arms, , legs]) => [family, Object.freeze({ arms, legs })])));

const limbItems = Object.fromEntries(LIMBS.flatMap(([, armId, armName, legId, legName, armStat, legStat, tier, armDef, legDef, color, extra = {}]) => {
  const hint = 'RMB: wear' + (CLIMATE_HINT[Object.keys(extra)[0]] ?? '');
  return [
    [armId, { name: armName, armor: 'arms', stat: armStat, tier, def: armDef, ...extra, color, stack: 1, hint }],
    [legId, { name: legName, armor: 'legs', stat: legStat, tier, def: legDef, ...extra, color, stack: 1, hint }],
  ];
}));

// ---- the rank sets ----
// The five pieces of a rank set: [armour slot, the id's ending, the piece's name], and the stat each
// piece of every rank set gives.
export const RANK_PIECES = Object.freeze([['head', 'helm', 'helm'], ['body', 'cuirass', 'cuirass'], ['arms', 'vambraces', 'vambraces'], ['legs', 'greaves', 'greaves'], ['feet', 'sabatons', 'sabatons']]);
const RANK_STATS = { head: 'spirit', body: 'vitality', arms: 'strength', legs: 'fortitude', feet: 'agility' };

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
  name: `${s.name} ${word}`, armor: slot, stat: RANK_STATS[slot], tier: s.tier, def: s.def, color: s.colour, stack: 1, rankSet: s.rank,
  hint: `RMB: wear. Given by the Adventurers' Guild on promotion to rank ${s.rank}`,
}])));

export const ARMOUR_ITEMS = Object.freeze({ ...limbItems, ...rankItems });
