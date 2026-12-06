/**
 * Armour extensions beyond head, body, and feet: arm, leg, and shoulder pieces for every craftable
 * family, plus the Adventurers' Guild's six-piece rank sets (awarded on promotion and registered
 * in the crafting menu once received so players can auto-equip and recraft them).
 *
 * How: Declares `LIMBS` (per-family arm, leg, and shoulder definitions with tier-scaled `uses` durability),
 * `RANK_SETS` (E through EX promotion sets with `uses`), `RANK_ARMOR_RECIPES` (shaped 3x3 recrafting
 * recipes gated by `rankSet`), and `unlockedRankArmor()`, exporting `LIMB_PIECES`, `RANK_PIECES`,
 * `rankSetPieces()`, and `ARMOUR_ITEMS` for `items.js`, `crafting.js`, `sets.js`, and `render/armour-models.js`.
 * Why: Centralizes limb/shoulder gear, Guild rank sets, recrafting blueprints, and durability metadata
 * in a pure data module with zero circular imports.
 * Benefits:
 * - Every craftable and rank gear set shares one source of truth for pieces, stats, defense, durability, and recrafting recipes.
 * - Guarantees old save slot indices stay stable while expanding sets from 5 to 6 pieces.
 * - Lets players recover broken or lost Guild rank armor pieces once earned, without spoiling locked ranks.
 */
import { prdChance } from './enhance.js';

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
    { damage: 0.12, def: 3, warm: 1, cool: 1, repelRare: 1 }, 'Deal 12% more damage, +3 armor, keeps out a step of cold and heat, and repels Rare & Common monsters', 'Amber plate set with rubies, the guild\'s own champions wear it.', 'rise'),
  set('S', 'paragon', 'Paragon', 8, 5, 0xf2d062, 0xffffff, 0x7fe9f5, { stat: 'strength', value: 8 }, { stat: 'vitality', value: 8 },
    { fly: 1, damage: 0.15, def: 3, repelRare: 1 }, 'Flight, 15% more damage, +3 armor, and repels Rare & Common monsters', 'Winged gold, light enough to carry its wearer into the sky.', 'rise'),
  set('SS', 'exalted', 'Exalted', 9, 6, 0xe0662e, 0xffd27a, 0xfff27a, { stat: 'strength', value: 10 }, { stat: 'vitality', value: 10 },
    { fly: 1, damage: 0.2, def: 4, speed: 0.06, repelRare: 1 }, 'Flight, 20% more damage, move 6% faster, +4 armor, and repels Rare & Common monsters', 'Plate that burns like a sunset and never cools.', 'rise'),
  set('SSS', 'mythbound', 'Mythbound', 10, 7, 0xb8204a, 0xf2c94c, 0xff9ac0, { stat: 'strength', value: 12 }, { stat: 'spirit', value: 12 },
    { fly: 1, damage: 0.25, def: 5, warm: 2, cool: 2, repelRare: 1 }, 'Flight, 25% more damage, +5 armor, keeps out two steps of cold and heat, and repels Rare & Common monsters', 'Crimson and gold, forged for those the stories are told about.', 'orbit'),
  set('EX', 'transcendent', 'Transcendent', 13, 9, 0xe8dcff, 0xffffff, 0xffffff, { stat: 'strength', value: 20 }, { stat: 'vitality', value: 20 },
    { fly: 1, damage: 0.4, def: 6, speed: 0.1, warm: 3, cool: 3, needs: 0.2, repelRare: 1 }, 'Flight, 40% more damage, move 10% faster, +6 armor, keeps out the worst of cold and heat, hunger and thirst come 20% slower, and repels Rare & Common monsters',
    'Light given the shape of armour. There is only ever one rank above all the others.', 'orbit'),
]);
export const RANK_SET = Object.freeze(Object.fromEntries(RANK_SETS.map((s) => [s.rank, s])));
export const rankPieceId = (s, end) => `rank_${s.rank.toLowerCase()}_${end}`;
// The ids of a rank's set, head to feet; none for a rank with no set (F).
export const rankSetPieces = (rank) => (RANK_SET[rank] ? RANK_PIECES.map(([, end]) => rankPieceId(RANK_SET[rank], end)) : []);

const rankItems = Object.fromEntries(RANK_SETS.flatMap((s) => RANK_PIECES.map(([slot, end, word]) => [rankPieceId(s, end), {
  name: `${s.name} ${word}`, armor: slot, stat: RANK_STATS[slot], tier: s.tier, def: s.def, uses: RANK_USES[s.rank], color: s.colour, stack: 1, rankSet: s.rank,
  hint: `RMB: wear. Awarded at Adventurers' Guild rank ${s.rank}; registered for recrafting once received`,
}])));

/**
 * Per-rank legend-key triplets `[plate, trim, crest]` used to generate distinct shaped 3x3 recrafting
 * recipes for each Adventurers' Guild rank armor set (E through EX).
 *
 * How: Maps each rank key to three distinct single-character crafting legend codes matching materials
 * from `crafting.js` (`C` copper, `I` iron, `S` silver, `G` gold, `D` diamond, `M` starmetal,
 * `L` leather, `P` pearl, `X` crystal, `A` feather, `B` bone, `N` gloom shard, `E` emberglass, `U` golem core).
 * Why: Giving every rank a unique `(plate, trim, crest)` trio guarantees zero crafting-grid collisions
 * with standard armor sets or other rank sets while matching each rank's visual lore and material tier.
 * Benefits:
 * - Keeps all 54 Guild rank armor recipes deterministic, balanced by rank progression, and 3x3 grid-valid.
 * - Single lookup table makes balancing material costs straightforward without duplicating 54 pattern literals.
 */
const RANK_RECIPE_KEYS = Object.freeze({
  E: ['C', 'L', 'A'], // Fledgling: copper plate, leather trim, feather crest
  D: ['I', 'L', 'B'], // Pathfinder: iron plate, leather trim, bone crest
  C: ['I', 'S', 'X'], // Vanguard: iron plate, silver trim, crystal crest
  B: ['S', 'G', 'N'], // Nightwarden: silver plate, gold trim, gloom shard crest
  A: ['G', 'I', 'E'], // Champion: gold plate, iron trim, emberglass crest
  S: ['G', 'P', 'A'], // Paragon: winged gold plate, pearl trim, feather crest
  SS: ['D', 'G', 'E'], // Exalted: diamond plate, gold trim, emberglass crest
  SSS: ['M', 'G', 'U'], // Mythbound: starmetal plate, gold trim, golem core crest
  EX: ['M', 'D', 'P'], // Transcendent: starmetal plate, diamond trim, pearl crest
});

/**
 * Builds the shaped 3x3 crafting pattern for one piece of a Guild rank armor set.
 *
 * How: Substitutes the rank's `[plate, trim, crest]` legend codes into six piece-specific armor silhouettes
 * (`helm`, `pauldrons`, `cuirass`, `vambraces`, `greaves`, `sabatons`) that all fit within the 3x3 workbench grid.
 * Why: Distinct silhouettes prevent any two pieces of the same rank set from sharing a grid arrangement
 * and prevent overlap with standard single-metal armor recipes.
 * Benefits:
 * - Every generated recipe uniquely round-trips through `matchRecipe(layout(r), stations)`.
 * - Preserves intuitive armor shapes in the crafting grid.
 *
 * @param {string} end - Piece suffix from `RANK_PIECES` (`'helm' | 'pauldrons' | 'cuirass' | 'vambraces' | 'greaves' | 'sabatons'`).
 * @param {string} p - Plate material legend code.
 * @param {string} t - Trim material legend code.
 * @param {string} r - Crest material legend code.
 * @returns {string[]} Shaped pattern rows for `crafting.js`.
 */
function rankPiecePattern(end, p, t, r) {
  switch (end) {
    case 'helm': return [`${t}${p}${t}`, `${p}${r}${p}`];
    case 'pauldrons': return [`${p}${r}${p}`, `${t}.${t}`];
    case 'cuirass': return [`${p}.${p}`, `${p}${r}${p}`, `${t}${p}${t}`];
    case 'vambraces': return [`${p}.${p}`, `${t}.${t}`, `.${r}.`];
    case 'greaves': return [`${p}${r}${p}`, `${p}.${p}`, `${t}.${t}`];
    case 'sabatons': return [`${t}.${t}`, `${p}${r}${p}`];
    default: return [`${p}${r}${p}`];
  }
}

/**
 * Complete list of recrafting recipes for all nine Adventurers' Guild rank armor sets (54 pieces).
 *
 * How: Maps each entry of `RANK_SETS` and `RANK_PIECES` to a workbench recipe tagged with `rankSet: s.rank`
 * so `Game.knowsRecipe()` hides it until the player receives armor from that rank.
 * Why: Allows players to register Guild rank armor into the Crafting -> Armor menu once received,
 * unlocking both 1-click set auto-equipping and piece recrafting if durability breaks or gear is lost.
 * Benefits:
 * - Reuses the existing `knowsRecipe()` gating architecture alongside keeper carvings.
 * - Automatically stays in sync if rank sets or pieces change in `RANK_SETS`.
 */
export const RANK_ARMOR_RECIPES = Object.freeze(
  RANK_SETS.flatMap((s) => {
    const [p, t, r] = RANK_RECIPE_KEYS[s.rank];
    return RANK_PIECES.map(([, end]) => Object.freeze({
      out: rankPieceId(s, end),
      n: 1,
      station: 'workbench',
      rankSet: s.rank,
      pattern: Object.freeze(rankPiecePattern(end, p, t, r)),
    }));
  }),
);

/**
 * Normalizes a saved collection of unlocked Guild rank armor keys into a validated `Set<string>`.
 *
 * How: Filters any iterable input down to rank strings that exist in `RANK_SET` (`'E'` through `'EX'`),
 * safely returning an empty `Set` when missing or malformed.
 * Why: Mirrors `unlockedOutfits()` in `outfits.js` so save deserialization never throws or retains
 * invalid rank keys across game updates.
 * Benefits:
 * - Resilient backward- and forward-compatible save loading.
 * - Pure helper directly testable in Vitest.
 *
 * @param {Iterable<string>|null|undefined} saved - Raw saved rank keys from `save.unlockedRankArmor`.
 * @returns {Set<string>} Validated set of unlocked Guild rank keys.
 */
export function unlockedRankArmor(saved) {
  const out = new Set();
  if (!saved || typeof saved[Symbol.iterator] !== 'function') return out;
  for (const rank of saved) {
    if (typeof rank === 'string' && Object.hasOwn(RANK_SET, rank)) out.add(rank);
  }
  return out;
}

// ---- creature tier special drop sets ----
const TIER_STATS = { head: 'spirit', shoulders: 'endurance', body: 'vitality', arms: 'strength', legs: 'fortitude', feet: 'agility' };
const TIER_LABEL = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  unique: 'Unique',
  divine: 'Divine',
  secret: 'Secret',
  legendary: 'Legendary',
  mythical: 'Mythical',
  abomination: 'Abomination',
  absolute: 'Absolute',
};

const tierSet = (creatureTier, id, name, tier, def, uses, dropChance, dropCount, visualRank, colour, trim, glow, emblem, part, full, passive, passiveText, text, motion) =>
  Object.freeze({
    creatureTier, id, name, tier, def, uses, dropChance, dropCount, visualRank,
    colour, trim, glow, emblem, part, full, passive, passiveText, text, motion,
  });

/**
 * Special 6-piece drop armor sets, one for each of the seven creature tiers (Common through Absolute).
 *
 * How: Declares progressive stats, defense, hit durability (`uses`), drop probability (`dropChance`),
 * drop count (`dropCount`), visual ornament tier (`visualRank`), palette (`colour`, `trim`, `glow`),
 * 10x10 emblem id (`emblem`), and 3-piece / 6-piece set bonuses matching `RANK_SETS` and `sets.js`.
 * Why: Gives players an exciting combat loot chase across every tier of creature—from early dusk
 * prowlers to the Twelve guardians, Abominations, and the Unmade Titan—where dropped pieces form
 * complete 6-piece sets with escalating passives and auras.
 * Benefits:
 * - Reuses the game's canonical 6-slot armor set architecture (`sets.js`, `gear.js`, `armour-models.js`).
 * - Scales cleanly alongside craftable ore sets and Adventurers' Guild rank sets without invalidating either.
 */
export const TIER_SETS = Object.freeze([
  tierSet(
    'common', 'tier_common', 'Prowler', 1, 1, 280, 0.08, 1, 1,
    0x4d5a46, 0x9eb88a, 0x8be06a, 'fang',
    { stat: 'agility', value: 2 }, { stat: 'endurance', value: 2 },
    { speed: 0.04, def: 1 }, 'Move 4% faster and +1 armor',
    'Patchwork hunter plate scavenged from dusk prowlers and wild packs.', 'drift',
  ),
  tierSet(
    'uncommon', 'tier_uncommon', 'Driftwood', 2, 2, 360, 0.11, 1, 2,
    0x6b5a3a, 0xbfa07a, 0xd4a37a, 'bark',
    { stat: 'agility', value: 3 }, { stat: 'endurance', value: 3 },
    { speed: 0.06, def: 2 }, 'Move 6% faster and +2 armor',
    'Woven driftwood and hide from uncommon coastal beasts.', 'drift',
  ),
  tierSet(
    'rare', 'tier_rare', 'Wildblood', 3, 3, 480, 0.14, 1, 3,
    0x8c4a32, 0xd9a86c, 0xff9a4a, 'claw',
    { stat: 'strength', value: 3 }, { stat: 'fortitude', value: 3 },
    { damage: 0.06, def: 3 }, 'Deal 6% more damage and +3 armor',
    'Hardened horn-and-hide armor prized from Rare beasts and mountain golems.', 'drift',
  ),
  tierSet(
    'unique', 'tier_unique', 'Riftwalker', 4, 4, 850, 0.28, 1, 4,
    0x4a7ea8, 0xb8e6ff, 0x7fe9f5, 'prism',
    { stat: 'precision', value: 4 }, { stat: 'agility', value: 4 },
    { damage: 0.09, speed: 0.05, def: 4, repelRare: 1 }, 'Deal 9% more damage, move 5% faster, +4 armor, and repels Rare & Common monsters',
    'Crystalline plates left behind by Unique wanderers and regional apex prowlers.', 'orbit',
  ),
  tierSet(
    'divine', 'tier_divine', 'Aetherwoven', 5, 5, 1100, 0.36, 1, 5,
    0x8a7ff0, 0xd4eaff, 0xbde0ff, 'star',
    { stat: 'spirit', value: 5 }, { stat: 'precision', value: 5 },
    { damage: 0.11, def: 5, repelRare: 1 }, 'Deal 11% more damage, +5 armor, and repels Rare & Common monsters',
    'Starlit silk and silver plate from Divine region apex creatures.', 'orbit',
  ),
  tierSet(
    'secret', 'tier_secret', 'Veilclad', 6, 6, 1300, 0.42, 1, 6,
    0x7a5ff0, 0xd4b4ff, 0xc084fc, 'veil',
    { stat: 'spirit', value: 6 }, { stat: 'precision', value: 6 },
    { damage: 0.13, def: 6, repelRare: 1 }, 'Deal 13% more damage, +6 armor, and repels Rare & Common monsters',
    'Shadow-woven regalia from Secret region apex creatures.', 'orbit',
  ),
  tierSet(
    'legendary', 'tier_legendary', 'Sovereign', 7, 7, 1500, 0.45, 1, 7,
    0xc47d2b, 0xffe08a, 0xffb84d, 'crest',
    { stat: 'strength', value: 6 }, { stat: 'vitality', value: 6 },
    { damage: 0.14, def: 7, warm: 1, cool: 1, repelRare: 1 }, 'Deal 14% more damage, +7 armor, keeps out a step of cold and heat, and repels Rare & Common monsters',
    'Gilded warplate claimed from Legendary territory bosses.', 'rise',
  ),
  tierSet(
    'mythical', 'tier_mythical', 'Sealbound', 8, 8, 2400, 1.0, 1, 8,
    0x6b3fa0, 0xf2c94c, 0xc084fc, 'sigil',
    { stat: 'spirit', value: 9 }, { stat: 'strength', value: 9 },
    { fly: 1, damage: 0.22, def: 8, warm: 2, cool: 2, repelRare: 1 }, 'Flight, 22% more damage, +8 armor, keeps out two steps of cold and heat, and repels Rare & Common monsters',
    'Runed violet plate infused with the seals of the Twelve.', 'orbit',
  ),
  tierSet(
    'abomination', 'tier_abomination', 'Dreadforged', 9, 9, 3400, 0.75, 2, 9,
    0x7a1c2e, 0xff7a3d, 0xff4433, 'skull',
    { stat: 'vitality', value: 12 }, { stat: 'strength', value: 12 },
    { fly: 1, damage: 0.3, speed: 0.06, def: 9, warm: 2, cool: 2, repelRare: 1 }, 'Flight, 30% more damage, move 6% faster, +9 armor, keeps out two steps of cold and heat, and repels Rare & Common monsters',
    'Charred crimson armor quenched in the wrath of Abomination titans.', 'rise',
  ),
  tierSet(
    'absolute', 'tier_absolute', 'Unmade', 10, 10, 5500, 1.0, 2, 10,
    0x221b30, 0xffd24a, 0xe0b0ff, 'eclipse',
    { stat: 'strength', value: 18 }, { stat: 'vitality', value: 22 },
    { fly: 1, damage: 0.45, speed: 0.1, def: 10, warm: 3, cool: 3, needs: 0.2, repelRare: 1 }, 'Flight, 45% more damage, move 10% faster, +10 armor, keeps out the worst of cold and heat, hunger and thirst come 20% slower, and repels Rare & Common monsters',
    'Eclipse-forged regalia torn from the Unmade Titan itself.', 'orbit',
  ),
]);

/** Map from creature tier (`'common'` .. `'absolute'`) to its special drop armor set definition. */
export const TIER_SET = Object.freeze(Object.fromEntries(TIER_SETS.map((s) => [s.creatureTier, s])));

/** Returns the canonical item ID for a creature-tier drop armor piece (e.g. `tier_legendary_cuirass`). */
export const tierPieceId = (s, end) => `tier_${s.creatureTier}_${end}`;

/**
 * Returns all six item IDs (head through feet) for a given creature tier's special drop armor set.
 *
 * How: Looks up `TIER_SET[tier]` and maps `RANK_PIECES` suffixes through `tierPieceId`.
 * Why: Mirrors `rankSetPieces()` so `sets.js`, `armour-models.js`, loot tables, and tests share one helper.
 * Benefits:
 * - Uniform 6-piece head-to-feet ordering across all creature tier drop sets.
 *
 * @param {string} tier - Creature tier (`'common' | 'rare' | 'unique' | 'legendary' | 'mythical' | 'abomination' | 'absolute'`).
 * @returns {string[]} Ordered array of six piece IDs, or empty array for unknown tiers.
 */
export const tierSetPieces = (tier) => (TIER_SET[tier] ? RANK_PIECES.map(([, end]) => tierPieceId(TIER_SET[tier], end)) : []);

/**
 * Exclusive 1-species-to-1-part mapping for Creature Drop Armor sets (`TIER_SETS`).
 *
 * How: Maps each creature species (`kind`) to the single armor part suffix (`helm`, `shoulders`,
 * `cuirass`, `gauntlets`, `greaves`, `boots`) it can drop from its tier's exclusive armor set.
 * Why: Enforces that defeating one creature species only yields its assigned equipment part,
 * encouraging players to hunt different species across biomes to complete a full 6-piece set.
 * Benefits:
 * - Single source of truth driving both `rollTierArmorDrop()` in combat and per-piece `Hunt:`
 *   labels in the Crafting -> Armor Sets menu and item tooltips.
 */
export const SPECIES_TIER_ARMOR_PART = Object.freeze({
  // Common (Prowler)
  gloomling: 'helm',
  spitter: 'pauldrons',
  snapper: 'cuirass',
  mosshound: 'sabatons',
  // Rare (Wildblood)
  brute: 'helm',
  stormcrow: 'pauldrons',
  golem: 'cuirass',
  frostprowler: 'vambraces',
  kilncrab: 'greaves',
  // Unique (Riftwalker)
  glasswalker: 'helm',
  gargoyle: 'helm',
  thornback: 'pauldrons',
  hookbeak: 'pauldrons',
  strawwight: 'cuirass',
  sabrecat: 'vambraces',
  dunevulture: 'greaves',
  moonmoth: 'sabatons',
  // Legendary (Sovereign)
  cockatrice: 'helm',
  barghest: 'helm',
  werewolf: 'helm',
  thunderbird: 'helm',
  icedrake: 'helm',
  banshee: 'helm',
  manticore: 'pauldrons',
  peryton: 'pauldrons',
  dunescorpion: 'pauldrons',
  roc: 'pauldrons',
  yeti: 'pauldrons',
  phoenix: 'pauldrons',
  wendigo: 'cuirass',
  direbear: 'cuirass',
  sandworm: 'cuirass',
  wyvern: 'cuirass',
  leviathan: 'cuirass',
  ifrit: 'cuirass',
  bloomwyrm: 'vambraces',
  chimera: 'vambraces',
  megalodon: 'vambraces',
  icewraith: 'vambraces',
  basilisk: 'vambraces',
  hydra: 'vambraces',
  stormmare: 'greaves',
  qilin: 'greaves',
  harvestwraith: 'greaves',
  hailstag: 'greaves',
  anglerking: 'greaves',
  sunscarab: 'greaves',
  amarok: 'sabatons',
  webmother: 'sabatons',
  rimewyrm: 'sabatons',
  gravedrake: 'sabatons',
  mesacolossus: 'sabatons',
  whitedragon: 'helm',
  bluedragon: 'pauldrons',
  greendragon: 'vambraces',
  browndragon: 'greaves',
  firedragon: 'cuirass',
  // Mythical (Sealbound — The Twelve, 2 guardians per part)
  griffin: 'helm',
  cyclops: 'helm',
  kitsune: 'pauldrons',
  kraken: 'pauldrons',
  leshy: 'cuirass',
  jotun: 'cuirass',
  troll: 'vambraces',
  mammoth: 'vambraces',
  sphinx: 'greaves',
  cerberus: 'greaves',
  minotaur: 'sabatons',
  dragon: 'sabatons',
  // Abomination (Dreadforged)
  cinderwyrm: 'helm',
  stormgiant: 'pauldrons',
  archon: 'cuirass',
  behemoth: 'vambraces',
});

/**
 * Returns the exact exclusive armor piece ID that a creature species drops for `tier`, or `null`
 * if the species has no single-part restriction (e.g. `titan`).
 *
 * @param {string} tier - Creature tier (`'common'` .. `'absolute'`).
 * @param {string|null|undefined} kind - Creature species id in `ENEMY_KINDS`.
 * @returns {string|null} Exclusive piece item id (e.g. `'tier_mythical_helm'`) or null.
 */
export function speciesExclusiveArmorPiece(tier, kind) {
  const def = TIER_SET[tier];
  const part = kind ? SPECIES_TIER_ARMOR_PART[kind] : null;
  return def && part ? tierPieceId(def, part) : null;
}

/**
 * Rolls special creature-tier armor drops when a creature of `tier` (and optional species `kind`)
 * is defeated.
 *
 * How: Checks `TIER_SET[tier].dropChance` against `rng()`. When `kind` is mapped in
 * `SPECIES_TIER_ARMOR_PART`, returns strictly that species's 1 assigned armor part so each
 * creature species only drops 1 specific part of its exclusive set. When `kind` is unmapped
 * (e.g. the singular Absolute Unmade Titan or generic tier calls), rolls `dropCount` pieces from
 * the tier set with unowned prioritization.
 * Why: Encourages players to hunt specific creature species for each equipment part instead of
 * farming a single species for an entire 6-piece set.
 * Benefits:
 * - Pure, injectable-RNG function directly testable in Vitest.
 * - Preserves full 6-piece set completability and backwards compatibility for tier-only callers.
 *
 * @param {string} tier - Defeated creature's tier.
 * @param {Set<string>|Iterable<string>|null} [ownedIds=null] - Piece IDs the player already holds, wears, or discovered.
 * @param {() => number} [rng=Math.random] - Uniform random generator in `[0, 1)`.
 * @param {string|null} [kind=null] - Optional defeated creature species id (`enemy.kind`).
 * @param {number} [failCount=0] - Consecutive failed armor rolls for this tier (PRD pity).
 * @returns {string[]} Array of dropped armor piece item IDs (empty when no armor dropped).
 */
export function rollTierArmorDrop(tier, ownedIds = null, rng = Math.random, kind = null, failCount = 0) {
  const def = TIER_SET[tier];
  if (!def) return [];
  const chance = prdChance(def.dropChance, failCount, 0.06, 2);
  if (chance < 1 && rng() >= chance) return [];
  const fixedPiece = speciesExclusiveArmorPiece(tier, kind);
  if (fixedPiece) return [fixedPiece];
  const all = tierSetPieces(tier);
  const owned = new Set(ownedIds ?? []);
  const dropped = [];
  const strictUnowned = tier === 'mythical' || tier === 'absolute';
  for (let i = 0; i < def.dropCount; i++) {
    const missing = all.filter((id) => !owned.has(id) && !dropped.includes(id));
    let pool = all.filter((id) => !dropped.includes(id));
    if (missing.length && (strictUnowned || rng() < 0.75)) pool = missing;
    if (!pool.length) pool = all;
    const pick = pool[Math.floor(rng() * pool.length) % pool.length];
    dropped.push(pick);
  }
  return dropped;
}

const tierItems = Object.fromEntries(
  TIER_SETS.flatMap((s) =>
    RANK_PIECES.map(([slot, end, word]) => [
      tierPieceId(s, end),
      {
        name: `${s.name} ${word}`,
        armor: slot,
        stat: TIER_STATS[slot],
        tier: s.tier,
        def: s.def,
        uses: s.uses,
        color: s.colour,
        stack: 1,
        tierSet: s.creatureTier,
        hint: `RMB: wear. Special drop from ${TIER_LABEL[s.creatureTier]} creatures (${s.name} set)`,
      },
    ]),
  ),
);

/**
 * Mythical Questline Armor Sets — exclusive 6-piece regalia awarded piece-by-piece through
 * dedicated mythical questlines (beginning with Velaris's **Sovereign's Absolution** set).
 *
 * How: Defines `QUEST_SETS`, `QUEST_SET`, `questPieceId()`, and `questSetPieces()` using the same
 * 6-piece (`RANK_PIECES`) schema and visual palette fields (`colour`, `trim`, `glow`, `visualRank`)
 * shared with `RANK_SETS` and `TIER_SETS`.
 * Why: Allows `sets.js`, `items.js`, `render/armour-models.js`, and `ui/set-badges.js` to consume
 * mythical quest armor sets with zero special-case branching.
 * Benefits:
 * - Full 6-piece mythical quest regalia can carry unique progression passives, from Sovereign's
 *   Absolution's bounty immunity to Poseidon's underwater capabilities.
 */
export const QUEST_SETS = Object.freeze([
  Object.freeze({
    id: 'absolution',
    questSet: 'pardon',
    name: 'Sovereign\'s Absolution',
    tier: 11,
    def: 8,
    uses: 4500,
    visualRank: 8,
    style: 'sol', // mecha armour after the Velaris design: ivory plate, sun-gold blades and a burning core
    colour: 0xeee3c8,
    trim: 0xf2b630,
    glow: 0xff9a2a,
    part: Object.freeze({ stat: 'fortitude', value: 12 }),
    full: Object.freeze({ stat: 'spirit', value: 15 }),
    passive: Object.freeze({ bountyImmune: 1, fly: 1, def: 5, speed: 0.08, damage: 0.2 }),
    passiveText: 'Absolute Pardon (immune to all bounties & hunters), Flight, +5 armor, +20% damage, and move 8% faster',
    text: 'Mythical ivory and sun-gold regalia with a burning core, sealed in the Great Exile Pardon City of Velaris. While worn in full, no realm, guild, or hunter may ever place a bounty on your head again.',
    emblem: 'scales',
    motion: 'orbit',
  }),
  Object.freeze({
    id: 'poseidon',
    questSet: 'poseidon',
    name: 'Poseidon',
    tier: 11,
    def: 8,
    uses: 4500,
    visualRank: 8,
    style: 'poseidon',
    colour: 0x147e9a,
    trim: 0xe7c95b,
    glow: 0x73efff,
    part: Object.freeze({ stat: 'endurance', value: 12 }),
    full: Object.freeze({ stat: 'spirit', value: 15 }),
    passive: Object.freeze({ waterBreathing: 1, underwaterSkills: 1, mermaid: 1, tirelessSwim: 1, seaSight: 1, swimSpeed: 0.5, def: 5 }),
    passiveText: 'Breathe underwater, swim without tiring, grow a merfolk tail in the sea and Surf (hold Sprint) as fast as flight, see through the sea to the creatures below, cast skills below the surface, +50% swim speed, and +5 armor',
    text: 'Mythical teal-and-gold sea armor, claimed from the Kraken. Its pressure wards hold the breath and power of the sea around its wearer.',
    emblem: 'trident',
    motion: 'orbit',
  }),
  // Ember Vigil, Oswin Lastlight's suit (docs/world-lore.md): never crafted. He rekindles a second one from
  // the cold plate of the fallen wardens, a piece for each step of the Path of the Last Vigil (questlines.js).
  Object.freeze({
    id: 'vigil',
    questSet: 'vigil',
    rank: 'EX',
    name: 'Ember Vigil',
    tier: 13,
    def: 9,
    uses: 5000,
    visualRank: 8,
    style: 'vigil',
    colour: 0x4a2418,
    trim: 0xd0a54c,
    glow: 0xff7a1f,
    uiColour: 0xd0a54c, // the menus, badge and aura take its old gold: the soot-black plate cannot be read on a dark panel
    part: Object.freeze({ stat: 'vitality', value: 24 }),
    full: Object.freeze({ stat: 'strength', value: 24 }),
    passive: Object.freeze({ fly: 1, damage: 0.5, def: 10, warm: 3, cool: 4, needs: 0.2, repelRare: 1 }),
    passiveText: 'Flight, 50% more damage, +10 armor, keeps out the worst of cold and every heat, hunger and thirst come 20% slower, and repels Rare & Common monsters',
    text: 'Soot-black plate and old gold, with a fire kept burning in its chest. The wardens wore it on the stair. Oswin rekindled this one for you.',
    emblem: 'brazier',
    motion: 'rise',
  }),
]);
export const QUEST_SET = Object.freeze(Object.fromEntries(QUEST_SETS.map((s) => [s.id, s])));
export const questPieceId = (s, end) => `${s.id}_${end}`;
export const questSetPieces = (id) => (QUEST_SET[id] ? RANK_PIECES.map(([, end]) => questPieceId(QUEST_SET[id], end)) : []);

const questItems = Object.fromEntries(
  QUEST_SETS.flatMap((s) =>
    RANK_PIECES.map(([slot, end, word]) => [
      questPieceId(s, end),
      {
        name: `${s.name} ${word}`,
        armor: slot,
        stat: RANK_STATS[slot],
        tier: s.tier,
        def: slot === 'body' ? s.def + 1 : s.def,
        uses: s.uses,
        color: s.colour,
        stack: 1,
        questSet: s.id,
        hint: `RMB: wear. Mythical relic (${s.name} set — full 6-piece: ${s.passiveText})`,
      },
    ]),
  ),
);

// ---- the EX suits ----
// Three more suits of the Guild's highest rank beside Transcendent, each its own frame of mecha
// armour (style: render/mecha-armour.js). Reaching EX registers all four for crafting (rankSet 'EX'),
// and like Transcendent a full suit makes its wearer three times their size (render/characters.js).
const exSuit = (id, name, style, colour, trim, glow, recipe, emblem, part, full, passive, passiveText, text, motion) =>
  Object.freeze({ rank: 'EX', id, name, style, tier: 13, def: 9, colour, trim, glow, recipe, emblem, part, full, passive, passiveText, text, motion });
export const EX_SUITS = Object.freeze([
  exSuit('aegis', 'Aegis Prime', 'aegis', 0x2f6fd8, 0xf2c94c, 0x7fe9ff, ['D', 'M', 'U'], 'shield',
    { stat: 'fortitude', value: 20 }, { stat: 'vitality', value: 24 },
    { fly: 1, damage: 0.3, def: 10, warm: 3, cool: 3, needs: 0.2, repelRare: 1 }, 'Flight, 30% more damage, +10 armor, keeps out the worst of cold and heat, hunger and thirst come 20% slower, and repels Rare & Common monsters',
    'Azure guardian frame with a tower shield and a gold crest. It was built to stand in front of everyone else.', 'orbit'),
  exSuit('eclipse', 'Eclipse Reaver', 'eclipse', 0xc8203c, 0xff4a5a, 0xff2a3a, ['M', 'N', 'E'], 'eclipse',
    { stat: 'strength', value: 24 }, { stat: 'precision', value: 20 },
    { fly: 1, damage: 0.6, def: 5, speed: 0.12, warm: 3, cool: 3, repelRare: 1 }, 'Flight, 60% more damage, move 12% faster, +5 armor, keeps out the worst of cold and heat, and repels Rare & Common monsters',
    'Gunmetal and blood-red, horned and clawed: a frame made for nothing but the kill.', 'rise'),
  exSuit('tempest', 'Tempest Zero', 'tempest', 0x22c08a, 0xdfe6ee, 0x7dffd0, ['M', 'X', 'A'], 'wing',
    { stat: 'agility', value: 24 }, { stat: 'endurance', value: 20 },
    { fly: 1, damage: 0.35, def: 6, speed: 0.25, warm: 3, cool: 3, needs: 0.2, repelRare: 1 }, 'Flight, 35% more damage, move 25% faster, +6 armor, keeps out the worst of cold and heat, hunger and thirst come 20% slower, and repels Rare & Common monsters',
    'White and emerald, all thrusters and swept fins. Nothing in the sky can keep up with it.', 'orbit'),
]);
export const EX_SUIT = Object.freeze(Object.fromEntries(EX_SUITS.map((s) => [s.id, s])));
export const exSuitPieceId = (s, end) => `${s.id}_${end}`;
export const exSuitPieces = (id) => (EX_SUIT[id] ? RANK_PIECES.map(([, end]) => exSuitPieceId(EX_SUIT[id], end)) : []);

// ---- the Warden's suit ----
// Ember Vigil (docs/world-lore.md): a suit of rank EX in a frame of its own (style 'vigil',
// render/mecha-armour.js). Oswin wears it (render/characters.js puts it on whoever carries suit: 'vigil'),
// and the Path of the Last Vigil gives the player a second one, piece by piece. It is never crafted.
export const WARDEN_SUIT = QUEST_SET.vigil;
/** The Warden's suit's piece ids, head to toe in RANK_PIECES order (head, shoulders, body, arms, legs, feet). */
export const wardenSuitPieces = () => RANK_PIECES.map(([, end]) => exSuitPieceId(WARDEN_SUIT, end));

const exSuitItems = Object.fromEntries(EX_SUITS.flatMap((s) => RANK_PIECES.map(([slot, end, word]) => [exSuitPieceId(s, end), {
  name: `${s.name} ${word}`, armor: slot, stat: RANK_STATS[slot], tier: s.tier, def: s.def, uses: RANK_USES.EX, color: s.colour, stack: 1, rankSet: 'EX', exSuit: s.id,
  hint: `RMB: wear. A suit of Adventurers' Guild rank EX; registered for crafting once you reach EX`,
}])));

/** Workbench recipes for the EX suits' pieces, shown once rank EX armour is registered. */
export const EX_SUIT_RECIPES = Object.freeze(EX_SUITS.flatMap((s) => {
  const [p, t, r] = s.recipe;
  return RANK_PIECES.map(([, end]) => Object.freeze({
    out: exSuitPieceId(s, end), n: 1, station: 'workbench', rankSet: 'EX', pattern: Object.freeze(rankPiecePattern(end, p, t, r)),
  }));
}));

export const ARMOUR_ITEMS = Object.freeze({ ...limbItems, ...rankItems, ...tierItems, ...questItems, ...exSuitItems });
