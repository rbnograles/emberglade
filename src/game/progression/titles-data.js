/**
 * @fileoverview Complete Catalogue of 500+ Character Titles and Evaluation Rules.
 *
 * ## Overview
 * Contains 589 distinct equippable character titles spanning:
 * - Specific creature slayers (hostile enemies, mythics, denizens, wanderers, wildlife)
 * - Dedicated Legendary-rarity titles for each of the 35 Legendary-tier creatures slain
 * - Mass kill milestones up to 50,000 kills
 * - Quest completion milestones up to 1,500 quests
 * - Guild rank trial promotions (F through EX)
 * - Exploration, landmarks, survival days, level thresholds, and logbook collection
 *
 * ## Why
 * Gives players immense progression goals and visible badges of honor for every
 * achievement across combat, questing, hunting, and survival.
 *
 * ## Benefits
 * - All equipped titles add their stat bonuses together additively.
 * - Only the highest power title is selected as the HUD badge display.
 * - Fast evaluation via structured unlock rule objects.
 *
 * @module game/titles-data
 */

/**
 * @typedef {Object} TitleDef
 * @property {string} name - Display name shown on the HUD badge.
 * @property {string} text - Lore / requirement description.
 * @property {string} rarity - 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythical'.
 * @property {number} power - Numeric display priority.
 * @property {Record<string, number>} stats - Stat bonuses granted while equipped.
 * @property {string} source - 'hunt' | 'quest' | 'guild' | 'explore' | 'survive' | 'milestone' | 'collection'.
 */

/**
 * Compact specification table for the 35 Legendary-tier creature slayer titles.
 * Each tuple is `[kind, titleName, creatureDisplayName, stats]`.
 *
 * ## How
 * - Maps each Legendary-tier creature `kind` to a unique Legendary-rarity title (`legendary_<kind>`)
 *   with `power: 180`, `rarity: 'legendary'`, `source: 'hunt'`, and a `count: 1` creature rule.
 * - Generates both `LEGENDARY_SLAY_TITLES` and `LEGENDARY_SLAY_RULES` from this single table so
 *   definitions and unlock rules stay in lockstep.
 *
 * ## Why
 * - Existing `slay_<kind>_1` titles are Common-rarity (+1 stat); slaying a Legendary creature
 *   deserves an immediate Legendary-rarity reward alongside the 10/25/50/100 kill milestones.
 *
 * ## Benefits
 * - Zero boilerplate duplication across 35 creatures.
 * - Preserves existing `slay_<kind>_1` titles for backward compatibility with older saves.
 * - Automatically granted retroactively on load via `checkTitleUnlocks(game)`.
 *
 * @type {Array<[string, string, string, Record<string, number>]>}
 */
const LEGENDARY_SLAY_SPECS = [
  ['manticore',     'Barbed Sovereign',        'Manticore',      { strength: 3, precision: 2 }],
  ['cockatrice',    'Gorgon-Beak Breaker',     'Cockatrice',     { agility: 3, precision: 2 }],
  ['wendigo',       'Winter-Hunger Ender',     'Wendigo',        { strength: 3, endurance: 2 }],
  ['barghest',      'Shadow-Hound Vanquisher', 'Barghest',       { agility: 3, fortitude: 2 }],
  ['peryton',       'Antlered Shadow Bane',    'Peryton',        { agility: 3, strength: 2 }],
  ['bloomwyrm',     'Petal-Venom Purger',      'Bloom wyrm',     { vitality: 3, fortitude: 2 }],
  ['direbear',      'Pine-Titan Feller',       'Dire bear',      { strength: 3, hardiness: 2 }],
  ['werewolf',      'Silver-Moon Hunter',      'Werewolf',       { agility: 3, strength: 2 }],
  ['sandworm',      'Dune-Shaker Slayer',      'Sand wyrm',      { vitality: 3, hardiness: 2 }],
  ['dunescorpion',  'Stinger of the Sands',    'Dune scorpion',  { precision: 3, fortitude: 2 }],
  ['roc',           'Sky-King Clipper',        'Roc',            { agility: 3, precision: 2 }],
  ['wyvern',        'Crag-Wing Cleaver',       'Wyvern',         { strength: 3, agility: 2 }],
  ['yeti',          'Glacier-Brute Tamer',     'Yeti',           { hardiness: 3, strength: 2 }],
  ['icedrake',      'Rime-Breath Queller',     'Ice drake',      { fortitude: 3, spirit: 2 }],
  ['amarok',        'Frost-Wolf Alpha',        'Amarok',         { agility: 3, endurance: 2 }],
  ['icewraith',     'Frozen-Wraith Banisher',  'Ice wraith',     { spirit: 3, fortitude: 2 }],
  ['phoenix',       'Ashen-Plume Extinguisher','Phoenix',        { spirit: 3, agility: 2 }],
  ['ifrit',         'Molten-Fist Shatterer',   'Ifrit',          { strength: 3, fortitude: 2 }],
  ['basilisk',      'Venom-Gaze Breaker',      'Basilisk',       { fortitude: 3, precision: 2 }],
  ['banshee',       'Wail-Silencer',           'Banshee',        { spirit: 3, fortitude: 2 }],
  ['thunderbird',   'Canyon-Storm Tamer',      'Thunderbird',    { spirit: 3, agility: 2 }],
  ['chimera',       'Tri-Beast Conqueror',     'Chimera',        { strength: 3, vitality: 2 }],
  ['megalodon',     'Deep-Jaw Reckoner',       'Megalodon',      { strength: 3, vitality: 2 }],
  ['leviathan',     'Tide-Serpent Subduer',    'Leviathan',      { vitality: 3, fortitude: 2 }],
  ['stormmare',     'Thunder-Steed Rider',     'Stormmare',      { agility: 3, spirit: 2 }],
  ['qilin',         'Spirit-Stag Challenger',  'Qilin',          { spirit: 3, precision: 2 }],
  ['harvestwraith', 'Lantern-Reaper',          'Harvest wraith', { fortitude: 3, spirit: 2 }],
  ['hailstag',      'Crown-of-Hail Breaker',   'Hailstag',       { endurance: 3, fortitude: 2 }],
  ['anglerking',    'Abyss-Lamp Snuffer',      'Angler king',    { precision: 3, vitality: 2 }],
  ['webmother',     'Brood-Silk Severer',      'Webmother',      { precision: 3, agility: 2 }],
  ['sunscarab',     'Gilded-Carapace Cracker', 'Sun scarab',     { hardiness: 3, strength: 2 }],
  ['rimewyrm',      'Snowfield-Wyrm Slayer',   'Rime wyrm',      { fortitude: 3, strength: 2 }],
  ['gravedrake',    'Tomb-Wyrm Quieter',       'Grave drake',    { spirit: 3, hardiness: 2 }],
  ['whitedragon',   'Frost-Wing Sovereign Slayer', 'White dragon', { fortitude: 3, spirit: 2 }],
  ['bluedragon',    'Storm-Crown Breaker',     'Blue dragon',    { agility: 3, spirit: 2 }],
  ['browndragon',   'Dune-Wyrm Unearther',     'Brown dragon',   { hardiness: 3, strength: 2 }],
  ['greendragon',   'Venom-Canopy Feller',     'Green dragon',   { precision: 3, vitality: 2 }],
  ['firedragon',    'Caldera-Wing Queller',    'Fire dragon',    { strength: 3, fortitude: 2 }],
  ['mesacolossus',  'Red-Cliff Toppler',       'Mesa colossus',  { hardiness: 3, strength: 2 }],
  ['duskmaw',       'Duskhollow Watcher',     'Duskmaw',        { precision: 3, spirit: 2 }],
  ['hydra',         'Three-Headed Bane',       'Hydra',          { vitality: 3, strength: 2 }],
];

/** @type {Record<string, TitleDef>} */
const LEGENDARY_SLAY_TITLES = Object.fromEntries(
  LEGENDARY_SLAY_SPECS.map(([kind, name, displayName, stats]) => [
    `legendary_${kind}`,
    {
      name,
      text: `Slay the ${displayName}.`,
      rarity: 'legendary',
      power: 180,
      stats,
      source: 'hunt',
    },
  ])
);

/** @type {Array<{ id: string, type: 'creature', kind: string, count: number }>} */
const LEGENDARY_SLAY_RULES = LEGENDARY_SLAY_SPECS.map(([kind]) => ({
  id: `legendary_${kind}`,
  type: 'creature',
  kind,
  count: 1,
}));

export const TITLES_DATA = {
  "slay_frostprowler_1": {
    "name": "Frostprowler Hunter",
    "text": "Slay 1 Frostprowler.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_frostprowler_10": {
    "name": "Frostprowler Slayer",
    "text": "Slay 10 Frostprowlers.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_frostprowler_25": {
    "name": "Frostprowler Scourge",
    "text": "Slay 25 Frostprowlers.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_frostprowler_50": {
    "name": "Frostprowler Nemesis",
    "text": "Slay 50 Frostprowlers.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_kilncrab_1": {
    "name": "Kilncrab Hunter",
    "text": "Slay 1 Kilncrab.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_kilncrab_10": {
    "name": "Kilncrab Slayer",
    "text": "Slay 10 Kilncrabs.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_kilncrab_25": {
    "name": "Kilncrab Scourge",
    "text": "Slay 25 Kilncrabs.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_kilncrab_50": {
    "name": "Kilncrab Nemesis",
    "text": "Slay 50 Kilncrabs.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_gloomling_1": {
    "name": "Gloomling Hunter",
    "text": "Slay 1 Gloomling.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_gloomling_10": {
    "name": "Gloomling Slayer",
    "text": "Slay 10 Gloomlings.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_gloomling_25": {
    "name": "Gloomling Scourge",
    "text": "Slay 25 Gloomlings.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_gloomling_50": {
    "name": "Gloomling Nemesis",
    "text": "Slay 50 Gloomlings.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "slay_brute_1": {
    "name": "Brute Hunter",
    "text": "Slay 1 Brute.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_brute_10": {
    "name": "Brute Slayer",
    "text": "Slay 10 Brutes.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "vitality": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_brute_25": {
    "name": "Brute Scourge",
    "text": "Slay 25 Brutes.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "vitality": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_brute_50": {
    "name": "Brute Nemesis",
    "text": "Slay 50 Brutes.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "vitality": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_snapper_1": {
    "name": "Snapper Hunter",
    "text": "Slay 1 Snapper.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_snapper_10": {
    "name": "Snapper Slayer",
    "text": "Slay 10 Snappers.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "endurance": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_snapper_25": {
    "name": "Snapper Scourge",
    "text": "Slay 25 Snappers.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "endurance": 2,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_snapper_50": {
    "name": "Snapper Nemesis",
    "text": "Slay 50 Snappers.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "endurance": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "slay_golem_1": {
    "name": "Golem Hunter",
    "text": "Slay 1 Golem.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_golem_10": {
    "name": "Golem Slayer",
    "text": "Slay 10 Golems.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_golem_25": {
    "name": "Golem Scourge",
    "text": "Slay 25 Golems.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_golem_50": {
    "name": "Golem Nemesis",
    "text": "Slay 50 Golems.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_spitter_1": {
    "name": "Spitter Hunter",
    "text": "Slay 1 Spitter.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_spitter_10": {
    "name": "Spitter Slayer",
    "text": "Slay 10 Spitters.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "precision": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_spitter_25": {
    "name": "Spitter Scourge",
    "text": "Slay 25 Spitters.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "precision": 2,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_spitter_50": {
    "name": "Spitter Nemesis",
    "text": "Slay 50 Spitters.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "precision": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "slay_griffin_1": {
    "name": "Griffin Hunter",
    "text": "Slay 1 Griffin.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_griffin_10": {
    "name": "Griffin Slayer",
    "text": "Slay 10 Griffins.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_griffin_25": {
    "name": "Griffin Scourge",
    "text": "Slay 25 Griffins.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_griffin_50": {
    "name": "Griffin Nemesis",
    "text": "Slay 50 Griffins.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_manticore_1": {
    "name": "Manticore Hunter",
    "text": "Slay 1 Manticore.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_manticore_10": {
    "name": "Manticore Slayer",
    "text": "Slay 10 Manticores.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_manticore_25": {
    "name": "Manticore Scourge",
    "text": "Slay 25 Manticores.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_manticore_50": {
    "name": "Manticore Nemesis",
    "text": "Slay 50 Manticores.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_cockatrice_1": {
    "name": "Cockatrice Hunter",
    "text": "Slay 1 Cockatrice.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_cockatrice_10": {
    "name": "Cockatrice Slayer",
    "text": "Slay 10 Cockatrices.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "precision": 1,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_cockatrice_25": {
    "name": "Cockatrice Scourge",
    "text": "Slay 25 Cockatrices.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "precision": 2,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_cockatrice_50": {
    "name": "Cockatrice Nemesis",
    "text": "Slay 50 Cockatrices.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "precision": 3,
      "spirit": 2
    },
    "source": "hunt"
  },
  "slay_wendigo_1": {
    "name": "Wendigo Hunter",
    "text": "Slay 1 Wendigo.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_wendigo_10": {
    "name": "Wendigo Slayer",
    "text": "Slay 10 Wendigos.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "vitality": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_wendigo_25": {
    "name": "Wendigo Scourge",
    "text": "Slay 25 Wendigos.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "vitality": 2,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_wendigo_50": {
    "name": "Wendigo Nemesis",
    "text": "Slay 50 Wendigos.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "vitality": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "slay_leshy_1": {
    "name": "Leshy Hunter",
    "text": "Slay 1 Leshy.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_leshy_10": {
    "name": "Leshy Slayer",
    "text": "Slay 10 Leshys.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "spirit": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_leshy_25": {
    "name": "Leshy Scourge",
    "text": "Slay 25 Leshys.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "spirit": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_leshy_50": {
    "name": "Leshy Nemesis",
    "text": "Slay 50 Leshys.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_barghest_1": {
    "name": "Barghest Hunter",
    "text": "Slay 1 Barghest.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_barghest_10": {
    "name": "Barghest Slayer",
    "text": "Slay 10 Barghests.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_barghest_25": {
    "name": "Barghest Scourge",
    "text": "Slay 25 Barghests.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_barghest_50": {
    "name": "Barghest Nemesis",
    "text": "Slay 50 Barghests.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "slay_kitsune_1": {
    "name": "Kitsune Hunter",
    "text": "Slay 1 Kitsune.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_kitsune_10": {
    "name": "Kitsune Slayer",
    "text": "Slay 10 Kitsunes.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "spirit": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_kitsune_25": {
    "name": "Kitsune Scourge",
    "text": "Slay 25 Kitsunes.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "spirit": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_kitsune_50": {
    "name": "Kitsune Nemesis",
    "text": "Slay 50 Kitsunes.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_peryton_1": {
    "name": "Peryton Hunter",
    "text": "Slay 1 Peryton.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_peryton_10": {
    "name": "Peryton Slayer",
    "text": "Slay 10 Perytons.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_peryton_25": {
    "name": "Peryton Scourge",
    "text": "Slay 25 Perytons.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_peryton_50": {
    "name": "Peryton Nemesis",
    "text": "Slay 50 Perytons.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "spirit": 2
    },
    "source": "hunt"
  },
  "slay_bloomwyrm_1": {
    "name": "Bloomwyrm Hunter",
    "text": "Slay 1 Bloomwyrm.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_bloomwyrm_10": {
    "name": "Bloomwyrm Slayer",
    "text": "Slay 10 Bloomwyrms.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "vitality": 1,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_bloomwyrm_25": {
    "name": "Bloomwyrm Scourge",
    "text": "Slay 25 Bloomwyrms.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "vitality": 2,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_bloomwyrm_50": {
    "name": "Bloomwyrm Nemesis",
    "text": "Slay 50 Bloomwyrms.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "vitality": 3,
      "spirit": 2
    },
    "source": "hunt"
  },
  "slay_troll_1": {
    "name": "Troll Hunter",
    "text": "Slay 1 Troll.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_troll_10": {
    "name": "Troll Slayer",
    "text": "Slay 10 Trolls.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_troll_25": {
    "name": "Troll Scourge",
    "text": "Slay 25 Trolls.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_troll_50": {
    "name": "Troll Nemesis",
    "text": "Slay 50 Trolls.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_direbear_1": {
    "name": "Direbear Hunter",
    "text": "Slay 1 Direbear.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_direbear_10": {
    "name": "Direbear Slayer",
    "text": "Slay 10 Direbears.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_direbear_25": {
    "name": "Direbear Scourge",
    "text": "Slay 25 Direbears.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_direbear_50": {
    "name": "Direbear Nemesis",
    "text": "Slay 50 Direbears.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_werewolf_1": {
    "name": "Werewolf Hunter",
    "text": "Slay 1 Werewolf.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_werewolf_10": {
    "name": "Werewolf Slayer",
    "text": "Slay 10 Werewolfs.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_werewolf_25": {
    "name": "Werewolf Scourge",
    "text": "Slay 25 Werewolfs.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_werewolf_50": {
    "name": "Werewolf Nemesis",
    "text": "Slay 50 Werewolfs.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_sandworm_1": {
    "name": "Sandworm Hunter",
    "text": "Slay 1 Sandworm.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_sandworm_10": {
    "name": "Sandworm Slayer",
    "text": "Slay 10 Sandworms.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_sandworm_25": {
    "name": "Sandworm Scourge",
    "text": "Slay 25 Sandworms.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_sandworm_50": {
    "name": "Sandworm Nemesis",
    "text": "Slay 50 Sandworms.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "endurance": 2
    },
    "source": "hunt"
  },
  "slay_sphinx_1": {
    "name": "Sphinx Hunter",
    "text": "Slay 1 Sphinx.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_sphinx_10": {
    "name": "Sphinx Slayer",
    "text": "Slay 10 Sphinxs.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "spirit": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_sphinx_25": {
    "name": "Sphinx Scourge",
    "text": "Slay 25 Sphinxs.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "spirit": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_sphinx_50": {
    "name": "Sphinx Nemesis",
    "text": "Slay 50 Sphinxs.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_dunescorpion_1": {
    "name": "Dune Scorpion Hunter",
    "text": "Slay 1 Dune Scorpion.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_dunescorpion_10": {
    "name": "Dune Scorpion Slayer",
    "text": "Slay 10 Dune Scorpions.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "precision": 1,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_dunescorpion_25": {
    "name": "Dune Scorpion Scourge",
    "text": "Slay 25 Dune Scorpions.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "precision": 2,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_dunescorpion_50": {
    "name": "Dune Scorpion Nemesis",
    "text": "Slay 50 Dune Scorpions.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "precision": 3,
      "fortitude": 2
    },
    "source": "hunt"
  },
  "slay_cyclops_1": {
    "name": "Cyclops Hunter",
    "text": "Slay 1 Cyclops.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_cyclops_10": {
    "name": "Cyclops Slayer",
    "text": "Slay 10 Cyclopss.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_cyclops_25": {
    "name": "Cyclops Scourge",
    "text": "Slay 25 Cyclopss.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_cyclops_50": {
    "name": "Cyclops Nemesis",
    "text": "Slay 50 Cyclopss.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_roc_1": {
    "name": "Roc Hunter",
    "text": "Slay 1 Roc.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_roc_10": {
    "name": "Roc Slayer",
    "text": "Slay 10 Rocs.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_roc_25": {
    "name": "Roc Scourge",
    "text": "Slay 25 Rocs.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_roc_50": {
    "name": "Roc Nemesis",
    "text": "Slay 50 Rocs.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "endurance": 2
    },
    "source": "hunt"
  },
  "slay_wyvern_1": {
    "name": "Wyvern Hunter",
    "text": "Slay 1 Wyvern.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_wyvern_10": {
    "name": "Wyvern Slayer",
    "text": "Slay 10 Wyverns.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "precision": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_wyvern_25": {
    "name": "Wyvern Scourge",
    "text": "Slay 25 Wyverns.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "precision": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_wyvern_50": {
    "name": "Wyvern Nemesis",
    "text": "Slay 50 Wyverns.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "precision": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_yeti_1": {
    "name": "Yeti Hunter",
    "text": "Slay 1 Yeti.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_yeti_10": {
    "name": "Yeti Slayer",
    "text": "Slay 10 Yetis.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_yeti_25": {
    "name": "Yeti Scourge",
    "text": "Slay 25 Yetis.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_yeti_50": {
    "name": "Yeti Nemesis",
    "text": "Slay 50 Yetis.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_jotun_1": {
    "name": "Jotun Hunter",
    "text": "Slay 1 Jotun.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_jotun_10": {
    "name": "Jotun Slayer",
    "text": "Slay 10 Jotuns.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_jotun_25": {
    "name": "Jotun Scourge",
    "text": "Slay 25 Jotuns.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_jotun_50": {
    "name": "Jotun Nemesis",
    "text": "Slay 50 Jotuns.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "fortitude": 2
    },
    "source": "hunt"
  },
  "slay_icedrake_1": {
    "name": "Icedrake Hunter",
    "text": "Slay 1 Icedrake.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_icedrake_10": {
    "name": "Icedrake Slayer",
    "text": "Slay 10 Icedrakes.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "spirit": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_icedrake_25": {
    "name": "Icedrake Scourge",
    "text": "Slay 25 Icedrakes.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "spirit": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_icedrake_50": {
    "name": "Icedrake Nemesis",
    "text": "Slay 50 Icedrakes.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_mammoth_1": {
    "name": "Mammoth Hunter",
    "text": "Slay 1 Mammoth.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_mammoth_10": {
    "name": "Mammoth Slayer",
    "text": "Slay 10 Mammoths.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "vitality": 1,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_mammoth_25": {
    "name": "Mammoth Scourge",
    "text": "Slay 25 Mammoths.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "vitality": 2,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_mammoth_50": {
    "name": "Mammoth Nemesis",
    "text": "Slay 50 Mammoths.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "vitality": 3,
      "fortitude": 2
    },
    "source": "hunt"
  },
  "slay_amarok_1": {
    "name": "Amarok Hunter",
    "text": "Slay 1 Amarok.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_amarok_10": {
    "name": "Amarok Slayer",
    "text": "Slay 10 Amaroks.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_amarok_25": {
    "name": "Amarok Scourge",
    "text": "Slay 25 Amaroks.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_amarok_50": {
    "name": "Amarok Nemesis",
    "text": "Slay 50 Amaroks.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_icewraith_1": {
    "name": "Icewraith Hunter",
    "text": "Slay 1 Icewraith.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_icewraith_10": {
    "name": "Icewraith Slayer",
    "text": "Slay 10 Icewraiths.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "spirit": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_icewraith_25": {
    "name": "Icewraith Scourge",
    "text": "Slay 25 Icewraiths.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "spirit": 2,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_icewraith_50": {
    "name": "Icewraith Nemesis",
    "text": "Slay 50 Icewraiths.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "slay_dragon_1": {
    "name": "Dragon Hunter",
    "text": "Slay the Dragon Lord.",
    "rarity": "common",
    "power": 65,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_dragon_10": {
    "name": "Dragon Slayer",
    "text": "Slay the Dragon Lord 10 times.",
    "rarity": "uncommon",
    "power": 85,
    "stats": {
      "strength": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_dragon_25": {
    "name": "Dragon Scourge",
    "text": "Slay the Dragon Lord 25 times.",
    "rarity": "rare",
    "power": 120,
    "stats": {
      "strength": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_dragon_50": {
    "name": "Dragon Nemesis",
    "text": "Slay the Dragon Lord 50 times.",
    "rarity": "epic",
    "power": 170,
    "stats": {
      "strength": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_phoenix_1": {
    "name": "Phoenix Hunter",
    "text": "Slay 1 Phoenix.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_phoenix_10": {
    "name": "Phoenix Slayer",
    "text": "Slay 10 Phoenixs.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "spirit": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_phoenix_25": {
    "name": "Phoenix Scourge",
    "text": "Slay 25 Phoenixs.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "spirit": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_phoenix_50": {
    "name": "Phoenix Nemesis",
    "text": "Slay 50 Phoenixs.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_ifrit_1": {
    "name": "Ifrit Hunter",
    "text": "Slay 1 Ifrit.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_ifrit_10": {
    "name": "Ifrit Slayer",
    "text": "Slay 10 Ifrits.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_ifrit_25": {
    "name": "Ifrit Scourge",
    "text": "Slay 25 Ifrits.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_ifrit_50": {
    "name": "Ifrit Nemesis",
    "text": "Slay 50 Ifrits.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "spirit": 2
    },
    "source": "hunt"
  },
  "slay_cerberus_1": {
    "name": "Cerberus Hunter",
    "text": "Slay 1 Cerberus.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_cerberus_10": {
    "name": "Cerberus Slayer",
    "text": "Slay 10 Cerberuss.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_cerberus_25": {
    "name": "Cerberus Scourge",
    "text": "Slay 25 Cerberuss.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_cerberus_50": {
    "name": "Cerberus Nemesis",
    "text": "Slay 50 Cerberuss.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_basilisk_1": {
    "name": "Basilisk Hunter",
    "text": "Slay 1 Basilisk.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_basilisk_10": {
    "name": "Basilisk Slayer",
    "text": "Slay 10 Basilisks.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "precision": 1,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_basilisk_25": {
    "name": "Basilisk Scourge",
    "text": "Slay 25 Basilisks.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "precision": 2,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_basilisk_50": {
    "name": "Basilisk Nemesis",
    "text": "Slay 50 Basilisks.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "precision": 3,
      "fortitude": 2
    },
    "source": "hunt"
  },
  "slay_banshee_1": {
    "name": "Banshee Hunter",
    "text": "Slay 1 Banshee.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_banshee_10": {
    "name": "Banshee Slayer",
    "text": "Slay 10 Banshees.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "spirit": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_banshee_25": {
    "name": "Banshee Scourge",
    "text": "Slay 25 Banshees.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "spirit": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_banshee_50": {
    "name": "Banshee Nemesis",
    "text": "Slay 50 Banshees.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_thunderbird_1": {
    "name": "Thunderbird Hunter",
    "text": "Slay 1 Thunderbird.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_thunderbird_10": {
    "name": "Thunderbird Slayer",
    "text": "Slay 10 Thunderbirds.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_thunderbird_25": {
    "name": "Thunderbird Scourge",
    "text": "Slay 25 Thunderbirds.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_thunderbird_50": {
    "name": "Thunderbird Nemesis",
    "text": "Slay 50 Thunderbirds.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "spirit": 2
    },
    "source": "hunt"
  },
  "slay_minotaur_1": {
    "name": "Minotaur Hunter",
    "text": "Slay 1 Minotaur.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_minotaur_10": {
    "name": "Minotaur Slayer",
    "text": "Slay 10 Minotaurs.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_minotaur_25": {
    "name": "Minotaur Scourge",
    "text": "Slay 25 Minotaurs.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_minotaur_50": {
    "name": "Minotaur Nemesis",
    "text": "Slay 50 Minotaurs.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "fortitude": 2
    },
    "source": "hunt"
  },
  "slay_chimera_1": {
    "name": "Chimera Hunter",
    "text": "Slay 1 Chimera.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_chimera_10": {
    "name": "Chimera Slayer",
    "text": "Slay 10 Chimeras.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "vitality": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_chimera_25": {
    "name": "Chimera Scourge",
    "text": "Slay 25 Chimeras.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "vitality": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_chimera_50": {
    "name": "Chimera Nemesis",
    "text": "Slay 50 Chimeras.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "vitality": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_megalodon_1": {
    "name": "Megalodon Hunter",
    "text": "Slay 1 Megalodon.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_megalodon_10": {
    "name": "Megalodon Slayer",
    "text": "Slay 10 Megalodons.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "vitality": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_megalodon_25": {
    "name": "Megalodon Scourge",
    "text": "Slay 25 Megalodons.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "vitality": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_megalodon_50": {
    "name": "Megalodon Nemesis",
    "text": "Slay 50 Megalodons.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "vitality": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_kraken_1": {
    "name": "Kraken Hunter",
    "text": "Slay 1 Kraken.",
    "rarity": "common",
    "power": 65,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_kraken_10": {
    "name": "Kraken Slayer",
    "text": "Slay 10 Krakens.",
    "rarity": "uncommon",
    "power": 85,
    "stats": {
      "strength": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_kraken_25": {
    "name": "Kraken Scourge",
    "text": "Slay 25 Krakens.",
    "rarity": "rare",
    "power": 120,
    "stats": {
      "strength": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_kraken_50": {
    "name": "Kraken Nemesis",
    "text": "Slay 50 Krakens.",
    "rarity": "epic",
    "power": 170,
    "stats": {
      "strength": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_leviathan_1": {
    "name": "Leviathan Hunter",
    "text": "Slay 1 Leviathan.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_leviathan_10": {
    "name": "Leviathan Slayer",
    "text": "Slay 10 Leviathans.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_leviathan_25": {
    "name": "Leviathan Scourge",
    "text": "Slay 25 Leviathans.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_leviathan_50": {
    "name": "Leviathan Nemesis",
    "text": "Slay 50 Leviathans.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "spirit": 2
    },
    "source": "hunt"
  },
  "slay_thornback_1": {
    "name": "Thornback Hunter",
    "text": "Slay 1 Thornback.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_thornback_10": {
    "name": "Thornback Slayer",
    "text": "Slay 10 Thornbacks.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_thornback_25": {
    "name": "Thornback Scourge",
    "text": "Slay 25 Thornbacks.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_thornback_50": {
    "name": "Thornback Nemesis",
    "text": "Slay 50 Thornbacks.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_moonmoth_1": {
    "name": "Moonmoth Hunter",
    "text": "Slay 1 Moonmoth.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_moonmoth_10": {
    "name": "Moonmoth Slayer",
    "text": "Slay 10 Moonmoths.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "spirit": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_moonmoth_25": {
    "name": "Moonmoth Scourge",
    "text": "Slay 25 Moonmoths.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "spirit": 2,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_moonmoth_50": {
    "name": "Moonmoth Nemesis",
    "text": "Slay 50 Moonmoths.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "slay_strawwight_1": {
    "name": "Strawwight Hunter",
    "text": "Slay 1 Strawwight.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_strawwight_10": {
    "name": "Strawwight Slayer",
    "text": "Slay 10 Strawwights.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_strawwight_25": {
    "name": "Strawwight Scourge",
    "text": "Slay 25 Strawwights.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_strawwight_50": {
    "name": "Strawwight Nemesis",
    "text": "Slay 50 Strawwights.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_hookbeak_1": {
    "name": "Hookbeak Hunter",
    "text": "Slay 1 Hookbeak.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_hookbeak_10": {
    "name": "Hookbeak Slayer",
    "text": "Slay 10 Hookbeaks.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "precision": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_hookbeak_25": {
    "name": "Hookbeak Scourge",
    "text": "Slay 25 Hookbeaks.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "precision": 2,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_hookbeak_50": {
    "name": "Hookbeak Nemesis",
    "text": "Slay 50 Hookbeaks.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "precision": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "slay_dunevulture_1": {
    "name": "Dune Vulture Hunter",
    "text": "Slay 1 Dune Vulture.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_dunevulture_10": {
    "name": "Dune Vulture Slayer",
    "text": "Slay 10 Dune Vultures.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_dunevulture_25": {
    "name": "Dune Vulture Scourge",
    "text": "Slay 25 Dune Vultures.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_dunevulture_50": {
    "name": "Dune Vulture Nemesis",
    "text": "Slay 50 Dune Vultures.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "endurance": 2
    },
    "source": "hunt"
  },
  "slay_sabrecat_1": {
    "name": "Sabrecat Hunter",
    "text": "Slay 1 Sabrecat.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_sabrecat_10": {
    "name": "Sabrecat Slayer",
    "text": "Slay 10 Sabrecats.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_sabrecat_25": {
    "name": "Sabrecat Scourge",
    "text": "Slay 25 Sabrecats.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_sabrecat_50": {
    "name": "Sabrecat Nemesis",
    "text": "Slay 50 Sabrecats.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "slay_gargoyle_1": {
    "name": "Gargoyle Hunter",
    "text": "Slay 1 Gargoyle.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_gargoyle_10": {
    "name": "Gargoyle Slayer",
    "text": "Slay 10 Gargoyles.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_gargoyle_25": {
    "name": "Gargoyle Scourge",
    "text": "Slay 25 Gargoyles.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_gargoyle_50": {
    "name": "Gargoyle Nemesis",
    "text": "Slay 50 Gargoyles.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_stormmare_1": {
    "name": "Stormmare Hunter",
    "text": "Slay 1 Stormmare.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_stormmare_10": {
    "name": "Stormmare Slayer",
    "text": "Slay 10 Stormmares.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_stormmare_25": {
    "name": "Stormmare Scourge",
    "text": "Slay 25 Stormmares.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_stormmare_50": {
    "name": "Stormmare Nemesis",
    "text": "Slay 50 Stormmares.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "spirit": 2
    },
    "source": "hunt"
  },
  "slay_qilin_1": {
    "name": "Qilin Hunter",
    "text": "Slay 1 Qilin.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_qilin_10": {
    "name": "Qilin Slayer",
    "text": "Slay 10 Qilins.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "spirit": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_qilin_25": {
    "name": "Qilin Scourge",
    "text": "Slay 25 Qilins.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "spirit": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_qilin_50": {
    "name": "Qilin Nemesis",
    "text": "Slay 50 Qilins.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_harvestwraith_1": {
    "name": "Harvestwraith Hunter",
    "text": "Slay 1 Harvestwraith.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_harvestwraith_10": {
    "name": "Harvestwraith Slayer",
    "text": "Slay 10 Harvestwraiths.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "vitality": 1,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_harvestwraith_25": {
    "name": "Harvestwraith Scourge",
    "text": "Slay 25 Harvestwraiths.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "vitality": 2,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_harvestwraith_50": {
    "name": "Harvestwraith Nemesis",
    "text": "Slay 50 Harvestwraiths.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "vitality": 3,
      "spirit": 2
    },
    "source": "hunt"
  },
  "slay_hailstag_1": {
    "name": "Hailstag Hunter",
    "text": "Slay 1 Hailstag.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_hailstag_10": {
    "name": "Hailstag Slayer",
    "text": "Slay 10 Hailstags.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "endurance": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_hailstag_25": {
    "name": "Hailstag Scourge",
    "text": "Slay 25 Hailstags.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "endurance": 2,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_hailstag_50": {
    "name": "Hailstag Nemesis",
    "text": "Slay 50 Hailstags.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "endurance": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "slay_anglerking_1": {
    "name": "Angler King Hunter",
    "text": "Slay 1 Angler King.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_anglerking_10": {
    "name": "Angler King Slayer",
    "text": "Slay 10 Angler Kings.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "spirit": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_anglerking_25": {
    "name": "Angler King Scourge",
    "text": "Slay 25 Angler Kings.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "spirit": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_anglerking_50": {
    "name": "Angler King Nemesis",
    "text": "Slay 50 Angler Kings.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_webmother_1": {
    "name": "Webmother Hunter",
    "text": "Slay 1 Webmother.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_webmother_10": {
    "name": "Webmother Slayer",
    "text": "Slay 10 Webmothers.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "precision": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_webmother_25": {
    "name": "Webmother Scourge",
    "text": "Slay 25 Webmothers.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "precision": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_webmother_50": {
    "name": "Webmother Nemesis",
    "text": "Slay 50 Webmothers.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "precision": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_sunscarab_1": {
    "name": "Sunscarab Hunter",
    "text": "Slay 1 Sunscarab.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_sunscarab_10": {
    "name": "Sunscarab Slayer",
    "text": "Slay 10 Sunscarabs.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_sunscarab_25": {
    "name": "Sunscarab Scourge",
    "text": "Slay 25 Sunscarabs.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_sunscarab_50": {
    "name": "Sunscarab Nemesis",
    "text": "Slay 50 Sunscarabs.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "endurance": 2
    },
    "source": "hunt"
  },
  "slay_rimewyrm_1": {
    "name": "Rimewyrm Hunter",
    "text": "Slay 1 Rimewyrm.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_rimewyrm_10": {
    "name": "Rimewyrm Slayer",
    "text": "Slay 10 Rimewyrms.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "vitality": 1,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_rimewyrm_25": {
    "name": "Rimewyrm Scourge",
    "text": "Slay 25 Rimewyrms.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "vitality": 2,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_rimewyrm_50": {
    "name": "Rimewyrm Nemesis",
    "text": "Slay 50 Rimewyrms.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "vitality": 3,
      "fortitude": 2
    },
    "source": "hunt"
  },
  "slay_gravedrake_1": {
    "name": "Gravedrake Hunter",
    "text": "Slay 1 Gravedrake.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_whitedragon_1": {
    "name": "White Dragon Hunter",
    "text": "Slay 1 White Dragon.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_bluedragon_1": {
    "name": "Blue Dragon Hunter",
    "text": "Slay 1 Blue Dragon.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_browndragon_1": {
    "name": "Brown Dragon Hunter",
    "text": "Slay 1 Brown Dragon.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_greendragon_1": {
    "name": "Green Dragon Hunter",
    "text": "Slay 1 Green Dragon.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_firedragon_1": {
    "name": "Fire Dragon Hunter",
    "text": "Slay 1 Fire Dragon.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_gravedrake_10": {
    "name": "Gravedrake Slayer",
    "text": "Slay 10 Gravedrakes.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_whitedragon_10": {
    "name": "White Dragon Slayer",
    "text": "Slay 10 White Dragons.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_bluedragon_10": {
    "name": "Blue Dragon Slayer",
    "text": "Slay 10 Blue Dragons.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_browndragon_10": {
    "name": "Brown Dragon Slayer",
    "text": "Slay 10 Brown Dragons.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_greendragon_10": {
    "name": "Green Dragon Slayer",
    "text": "Slay 10 Green Dragons.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_firedragon_10": {
    "name": "Fire Dragon Slayer",
    "text": "Slay 10 Fire Dragons.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_gravedrake_25": {
    "name": "Gravedrake Scourge",
    "text": "Slay 25 Gravedrakes.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_whitedragon_25": {
    "name": "White Dragon Scourge",
    "text": "Slay 25 White Dragons.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_bluedragon_25": {
    "name": "Blue Dragon Scourge",
    "text": "Slay 25 Blue Dragons.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_browndragon_25": {
    "name": "Brown Dragon Scourge",
    "text": "Slay 25 Brown Dragons.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_greendragon_25": {
    "name": "Green Dragon Scourge",
    "text": "Slay 25 Green Dragons.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_firedragon_25": {
    "name": "Fire Dragon Scourge",
    "text": "Slay 25 Fire Dragons.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_gravedrake_50": {
    "name": "Gravedrake Nemesis",
    "text": "Slay 50 Gravedrakes.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_whitedragon_50": {
    "name": "White Dragon Nemesis",
    "text": "Slay 50 White Dragons.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_bluedragon_50": {
    "name": "Blue Dragon Nemesis",
    "text": "Slay 50 Blue Dragons.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_browndragon_50": {
    "name": "Brown Dragon Nemesis",
    "text": "Slay 50 Brown Dragons.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_greendragon_50": {
    "name": "Green Dragon Nemesis",
    "text": "Slay 50 Green Dragons.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_firedragon_50": {
    "name": "Fire Dragon Nemesis",
    "text": "Slay 50 Fire Dragons.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_mesacolossus_1": {
    "name": "Mesa Colossus Hunter",
    "text": "Slay 1 Mesa Colossus.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_mesacolossus_10": {
    "name": "Mesa Colossus Slayer",
    "text": "Slay 10 Mesa Colossuss.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_mesacolossus_25": {
    "name": "Mesa Colossus Scourge",
    "text": "Slay 25 Mesa Colossuss.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_mesacolossus_50": {
    "name": "Mesa Colossus Nemesis",
    "text": "Slay 50 Mesa Colossuss.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_cinderwyrm_1": {
    "name": "Cinderwyrm Hunter",
    "text": "Slay 1 Cinderwyrm.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_cinderwyrm_10": {
    "name": "Cinderwyrm Slayer",
    "text": "Slay 10 Cinderwyrms.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_cinderwyrm_25": {
    "name": "Cinderwyrm Scourge",
    "text": "Slay 25 Cinderwyrms.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_cinderwyrm_50": {
    "name": "Cinderwyrm Nemesis",
    "text": "Slay 50 Cinderwyrms.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "fortitude": 2
    },
    "source": "hunt"
  },
  "slay_stormgiant_1": {
    "name": "Storm Giant Hunter",
    "text": "Slay 1 Storm Giant.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_stormgiant_10": {
    "name": "Storm Giant Slayer",
    "text": "Slay 10 Storm Giants.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "vitality": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_stormgiant_25": {
    "name": "Storm Giant Scourge",
    "text": "Slay 25 Storm Giants.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "vitality": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_stormgiant_50": {
    "name": "Storm Giant Nemesis",
    "text": "Slay 50 Storm Giants.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "vitality": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_archon_1": {
    "name": "Archon Hunter",
    "text": "Slay 1 Archon.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_archon_10": {
    "name": "Archon Slayer",
    "text": "Slay 10 Archons.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "spirit": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_archon_25": {
    "name": "Archon Scourge",
    "text": "Slay 25 Archons.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "spirit": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_archon_50": {
    "name": "Archon Nemesis",
    "text": "Slay 50 Archons.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_mosshound_1": {
    "name": "Mosshound Hunter",
    "text": "Slay 1 Mosshound.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_mosshound_10": {
    "name": "Mosshound Slayer",
    "text": "Slay 10 Mosshounds.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_mosshound_25": {
    "name": "Mosshound Scourge",
    "text": "Slay 25 Mosshounds.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_mosshound_50": {
    "name": "Mosshound Nemesis",
    "text": "Slay 50 Mosshounds.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_stormcrow_1": {
    "name": "Stormcrow Hunter",
    "text": "Slay 1 Stormcrow.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_stormcrow_10": {
    "name": "Stormcrow Slayer",
    "text": "Slay 10 Stormcrows.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "precision": 1,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_stormcrow_25": {
    "name": "Stormcrow Scourge",
    "text": "Slay 25 Stormcrows.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "precision": 2,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_stormcrow_50": {
    "name": "Stormcrow Nemesis",
    "text": "Slay 50 Stormcrows.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "precision": 3,
      "spirit": 2
    },
    "source": "hunt"
  },
  "slay_glasswalker_1": {
    "name": "Glasswalker Hunter",
    "text": "Slay 1 Glasswalker.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_glasswalker_10": {
    "name": "Glasswalker Slayer",
    "text": "Slay 10 Glasswalkers.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_glasswalker_25": {
    "name": "Glasswalker Scourge",
    "text": "Slay 25 Glasswalkers.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_glasswalker_50": {
    "name": "Glasswalker Nemesis",
    "text": "Slay 50 Glasswalkers.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_duskmaw_1": {
    "name": "Duskmaw Hunter",
    "text": "Slay Duskmaw.",
    "rarity": "common",
    "power": 15,
    "stats": { "precision": 1 },
    "source": "hunt"
  },
  "slay_hydra_1": {
    "name": "Hydra Hunter",
    "text": "Slay 1 Hydra.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_hydra_10": {
    "name": "Hydra Slayer",
    "text": "Slay 10 Hydras.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "vitality": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_hydra_25": {
    "name": "Hydra Scourge",
    "text": "Slay 25 Hydras.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "vitality": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_hydra_50": {
    "name": "Hydra Nemesis",
    "text": "Slay 50 Hydras.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "vitality": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_behemoth_1": {
    "name": "Behemoth Hunter",
    "text": "Slay 1 Behemoth.",
    "rarity": "common",
    "power": 65,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_behemoth_10": {
    "name": "Behemoth Slayer",
    "text": "Slay 10 Behemoths.",
    "rarity": "uncommon",
    "power": 85,
    "stats": {
      "strength": 1,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_behemoth_25": {
    "name": "Behemoth Scourge",
    "text": "Slay 25 Behemoths.",
    "rarity": "rare",
    "power": 120,
    "stats": {
      "strength": 2,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_behemoth_50": {
    "name": "Behemoth Nemesis",
    "text": "Slay 50 Behemoths.",
    "rarity": "epic",
    "power": 170,
    "stats": {
      "strength": 3,
      "fortitude": 2
    },
    "source": "hunt"
  },
  "slay_titan_1": {
    "name": "Sundered Hunter",
    "text": "Slay 1 of the Sundered.",
    "rarity": "common",
    "power": 65,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_titan_10": {
    "name": "Sundered Slayer",
    "text": "Slay 10 of the Sundered.",
    "rarity": "uncommon",
    "power": 85,
    "stats": {
      "spirit": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_titan_25": {
    "name": "Sundered Scourge",
    "text": "Slay 25 of the Sundered.",
    "rarity": "rare",
    "power": 120,
    "stats": {
      "spirit": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_titan_50": {
    "name": "Sundered Nemesis",
    "text": "Slay 50 of the Sundered.",
    "rarity": "epic",
    "power": 170,
    "stats": {
      "spirit": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_deer_1": {
    "name": "Deer Hunter",
    "text": "Slay 1 Deer.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_deer_10": {
    "name": "Deer Slayer",
    "text": "Slay 10 Deers.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_deer_25": {
    "name": "Deer Scourge",
    "text": "Slay 25 Deers.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_deer_50": {
    "name": "Deer Nemesis",
    "text": "Slay 50 Deers.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "endurance": 2
    },
    "source": "hunt"
  },
  "slay_hen_1": {
    "name": "Hen Hunter",
    "text": "Slay 1 Hen.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_hen_10": {
    "name": "Hen Slayer",
    "text": "Slay 10 Hens.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "endurance": 1,
      "hardiness": 1
    },
    "source": "hunt"
  },
  "slay_hen_25": {
    "name": "Hen Scourge",
    "text": "Slay 25 Hens.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "endurance": 2,
      "hardiness": 1
    },
    "source": "hunt"
  },
  "slay_hen_50": {
    "name": "Hen Nemesis",
    "text": "Slay 50 Hens.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "endurance": 3,
      "hardiness": 2
    },
    "source": "hunt"
  },
  "slay_ram_1": {
    "name": "Ram Hunter",
    "text": "Slay 1 Ram.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_ram_10": {
    "name": "Ram Slayer",
    "text": "Slay 10 Rams.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_ram_25": {
    "name": "Ram Scourge",
    "text": "Slay 25 Rams.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_ram_50": {
    "name": "Ram Nemesis",
    "text": "Slay 50 Rams.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_hare_1": {
    "name": "Hare Hunter",
    "text": "Slay 1 Hare.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_hare_10": {
    "name": "Hare Slayer",
    "text": "Slay 10 Hares.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_hare_25": {
    "name": "Hare Scourge",
    "text": "Slay 25 Hares.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_hare_50": {
    "name": "Hare Nemesis",
    "text": "Slay 50 Hares.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_ptarmigan_1": {
    "name": "Ptarmigan Hunter",
    "text": "Slay 1 Ptarmigan.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_ptarmigan_10": {
    "name": "Ptarmigan Slayer",
    "text": "Slay 10 Ptarmigans.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "precision": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_ptarmigan_25": {
    "name": "Ptarmigan Scourge",
    "text": "Slay 25 Ptarmigans.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "precision": 2,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_ptarmigan_50": {
    "name": "Ptarmigan Nemesis",
    "text": "Slay 50 Ptarmigans.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "precision": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "slay_fox_1": {
    "name": "Fox Hunter",
    "text": "Slay 1 Fox.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_fox_10": {
    "name": "Fox Slayer",
    "text": "Slay 10 Foxs.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_fox_25": {
    "name": "Fox Scourge",
    "text": "Slay 25 Foxs.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "slay_fox_50": {
    "name": "Fox Nemesis",
    "text": "Slay 50 Foxs.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "slay_boar_1": {
    "name": "Boar Hunter",
    "text": "Slay 1 Boar.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_boar_10": {
    "name": "Boar Slayer",
    "text": "Slay 10 Boars.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "vitality": 1,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_boar_25": {
    "name": "Boar Scourge",
    "text": "Slay 25 Boars.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "vitality": 2,
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_boar_50": {
    "name": "Boar Nemesis",
    "text": "Slay 50 Boars.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "vitality": 3,
      "strength": 2
    },
    "source": "hunt"
  },
  "slay_wild_horse_1": {
    "name": "Wild Horse Hunter",
    "text": "Slay 1 Wild Horse.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_wild_horse_10": {
    "name": "Wild Horse Slayer",
    "text": "Slay 10 Wild Horses.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_wild_horse_25": {
    "name": "Wild Horse Scourge",
    "text": "Slay 25 Wild Horses.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_wild_horse_50": {
    "name": "Wild Horse Nemesis",
    "text": "Slay 50 Wild Horses.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "endurance": 2
    },
    "source": "hunt"
  },
  "slay_black_war_horse_1": {
    "name": "Black War Horse Hunter",
    "text": "Slay 1 Black War Horse.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "slay_black_war_horse_10": {
    "name": "Black War Horse Slayer",
    "text": "Slay 10 Black War Horses.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_black_war_horse_25": {
    "name": "Black War Horse Scourge",
    "text": "Slay 25 Black War Horses.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_black_war_horse_50": {
    "name": "Black War Horse Nemesis",
    "text": "Slay 50 Black War Horses.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "endurance": 2
    },
    "source": "hunt"
  },
  "slay_white_war_horse_1": {
    "name": "White War Horse Hunter",
    "text": "Slay 1 White War Horse.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_white_war_horse_10": {
    "name": "White War Horse Slayer",
    "text": "Slay 10 White War Horses.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "endurance": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_white_war_horse_25": {
    "name": "White War Horse Scourge",
    "text": "Slay 25 White War Horses.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "endurance": 2,
      "vitality": 1
    },
    "source": "hunt"
  },
  "slay_white_war_horse_50": {
    "name": "White War Horse Nemesis",
    "text": "Slay 50 White War Horses.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "endurance": 3,
      "vitality": 2
    },
    "source": "hunt"
  },
  "slay_wild_camel_1": {
    "name": "Camel Hunter",
    "text": "Slay 1 Camel.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "hardiness": 1
    },
    "source": "hunt"
  },
  "slay_wild_camel_10": {
    "name": "Camel Slayer",
    "text": "Slay 10 Camels.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "hardiness": 1,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_wild_camel_25": {
    "name": "Camel Scourge",
    "text": "Slay 25 Camels.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "hardiness": 2,
      "endurance": 1
    },
    "source": "hunt"
  },
  "slay_wild_camel_50": {
    "name": "Camel Nemesis",
    "text": "Slay 50 Camels.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "hardiness": 3,
      "endurance": 2
    },
    "source": "hunt"
  },
  "slay_wild_unicorn_1": {
    "name": "Unicorn Hunter",
    "text": "Slay 1 Unicorn.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_wild_unicorn_10": {
    "name": "Unicorn Slayer",
    "text": "Slay 10 Unicorns.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "spirit": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_wild_unicorn_25": {
    "name": "Unicorn Scourge",
    "text": "Slay 25 Unicorns.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "spirit": 2,
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_wild_unicorn_50": {
    "name": "Unicorn Nemesis",
    "text": "Slay 50 Unicorns.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "slay_wild_pegasus_1": {
    "name": "Pegasus Hunter",
    "text": "Slay 1 Pegasus.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "hunt"
  },
  "slay_wild_pegasus_10": {
    "name": "Pegasus Slayer",
    "text": "Slay 10 Pegasuss.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "agility": 1,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_wild_pegasus_25": {
    "name": "Pegasus Scourge",
    "text": "Slay 25 Pegasuss.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "agility": 2,
      "spirit": 1
    },
    "source": "hunt"
  },
  "slay_wild_pegasus_50": {
    "name": "Pegasus Nemesis",
    "text": "Slay 50 Pegasuss.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "agility": 3,
      "spirit": 2
    },
    "source": "hunt"
  },
  "slay_salamander_1": {
    "name": "Salamander Hunter",
    "text": "Slay 1 Salamander.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "fortitude": 1
    },
    "source": "hunt"
  },
  "slay_salamander_10": {
    "name": "Salamander Slayer",
    "text": "Slay 10 Salamanders.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "fortitude": 1,
      "hardiness": 1
    },
    "source": "hunt"
  },
  "slay_salamander_25": {
    "name": "Salamander Scourge",
    "text": "Slay 25 Salamanders.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "fortitude": 2,
      "hardiness": 1
    },
    "source": "hunt"
  },
  "slay_salamander_50": {
    "name": "Salamander Nemesis",
    "text": "Slay 50 Salamanders.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "fortitude": 3,
      "hardiness": 2
    },
    "source": "hunt"
  },
  "totalkills_10": {
    "name": "First Kill",
    "text": "Defeat 10 creatures in total.",
    "rarity": "common",
    "power": 10,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "totalkills_25": {
    "name": "Blooded",
    "text": "Defeat 25 creatures in total.",
    "rarity": "common",
    "power": 18,
    "stats": {
      "strength": 1
    },
    "source": "hunt"
  },
  "totalkills_50": {
    "name": "Bounty Seeker",
    "text": "Defeat 50 creatures in total.",
    "rarity": "common",
    "power": 25,
    "stats": {
      "strength": 1,
      "vitality": 1
    },
    "source": "hunt"
  },
  "totalkills_75": {
    "name": "Pathfinder Hunter",
    "text": "Defeat 75 creatures in total.",
    "rarity": "uncommon",
    "power": 32,
    "stats": {
      "strength": 1,
      "agility": 1
    },
    "source": "hunt"
  },
  "totalkills_100": {
    "name": "Centurion Hunter",
    "text": "Defeat 100 creatures in total.",
    "rarity": "uncommon",
    "power": 40,
    "stats": {
      "strength": 2
    },
    "source": "hunt"
  },
  "totalkills_150": {
    "name": "Beast Cleanser",
    "text": "Defeat 150 creatures in total.",
    "rarity": "uncommon",
    "power": 48,
    "stats": {
      "strength": 2,
      "fortitude": 1
    },
    "source": "hunt"
  },
  "totalkills_200": {
    "name": "Wildstalker",
    "text": "Defeat 200 creatures in total.",
    "rarity": "uncommon",
    "power": 55,
    "stats": {
      "strength": 2,
      "endurance": 1
    },
    "source": "hunt"
  },
  "totalkills_250": {
    "name": "Tracker of the Glade",
    "text": "Defeat 250 creatures in total.",
    "rarity": "rare",
    "power": 65,
    "stats": {
      "strength": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "totalkills_300": {
    "name": "Reaper of Beasts",
    "text": "Defeat 300 creatures in total.",
    "rarity": "rare",
    "power": 75,
    "stats": {
      "strength": 2,
      "vitality": 2
    },
    "source": "hunt"
  },
  "totalkills_400": {
    "name": "Predator's Eye",
    "text": "Defeat 400 creatures in total.",
    "rarity": "rare",
    "power": 85,
    "stats": {
      "strength": 3,
      "precision": 1
    },
    "source": "hunt"
  },
  "totalkills_500": {
    "name": "Cullmaster",
    "text": "Defeat 500 creatures in total.",
    "rarity": "rare",
    "power": 95,
    "stats": {
      "strength": 3,
      "endurance": 2
    },
    "source": "hunt"
  },
  "totalkills_600": {
    "name": "Wilds Conqueror",
    "text": "Defeat 600 creatures in total.",
    "rarity": "rare",
    "power": 105,
    "stats": {
      "strength": 3,
      "agility": 2
    },
    "source": "hunt"
  },
  "totalkills_750": {
    "name": "Lord of Prey",
    "text": "Defeat 750 creatures in total.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "vitality": 2,
      "precision": 1
    },
    "source": "hunt"
  },
  "totalkills_900": {
    "name": "Unrelenting Blade",
    "text": "Defeat 900 creatures in total.",
    "rarity": "epic",
    "power": 135,
    "stats": {
      "strength": 4,
      "endurance": 2
    },
    "source": "hunt"
  },
  "totalkills_1000": {
    "name": "The Thousandfold",
    "text": "Defeat 1,000 creatures in total.",
    "rarity": "epic",
    "power": 150,
    "stats": {
      "strength": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "totalkills_1250": {
    "name": "Glade Slayer",
    "text": "Defeat 1,250 creatures in total.",
    "rarity": "epic",
    "power": 165,
    "stats": {
      "strength": 4,
      "agility": 2,
      "precision": 2
    },
    "source": "hunt"
  },
  "totalkills_1500": {
    "name": "Death's Herald",
    "text": "Defeat 1,500 creatures in total.",
    "rarity": "epic",
    "power": 180,
    "stats": {
      "strength": 4,
      "fortitude": 3
    },
    "source": "hunt"
  },
  "totalkills_1750": {
    "name": "Doom of Monsters",
    "text": "Defeat 1,750 creatures in total.",
    "rarity": "epic",
    "power": 195,
    "stats": {
      "strength": 5,
      "vitality": 2
    },
    "source": "hunt"
  },
  "totalkills_2000": {
    "name": "Apex Harvester",
    "text": "Defeat 2,000 creatures in total.",
    "rarity": "legendary",
    "power": 215,
    "stats": {
      "strength": 5,
      "precision": 3
    },
    "source": "hunt"
  },
  "totalkills_2500": {
    "name": "Bane of All Beasts",
    "text": "Defeat 2,500 creatures in total.",
    "rarity": "legendary",
    "power": 235,
    "stats": {
      "strength": 5,
      "vitality": 3,
      "spirit": 2
    },
    "source": "hunt"
  },
  "totalkills_3000": {
    "name": "Titan of Slaughter",
    "text": "Defeat 3,000 creatures in total.",
    "rarity": "legendary",
    "power": 250,
    "stats": {
      "strength": 6,
      "fortitude": 3
    },
    "source": "hunt"
  },
  "totalkills_4000": {
    "name": "Calamity Incarnate",
    "text": "Defeat 4,000 creatures in total.",
    "rarity": "legendary",
    "power": 265,
    "stats": {
      "strength": 6,
      "vitality": 4,
      "precision": 2
    },
    "source": "hunt"
  },
  "totalkills_5000": {
    "name": "Legendary Cleanser",
    "text": "Defeat 5,000 creatures in total.",
    "rarity": "legendary",
    "power": 280,
    "stats": {
      "strength": 7,
      "agility": 3
    },
    "source": "hunt"
  },
  "totalkills_6000": {
    "name": "World Sunderer",
    "text": "Defeat 6,000 creatures in total.",
    "rarity": "legendary",
    "power": 295,
    "stats": {
      "strength": 7,
      "vitality": 4
    },
    "source": "hunt"
  },
  "totalkills_7500": {
    "name": "Soul Harvester",
    "text": "Defeat 7,500 creatures in total.",
    "rarity": "mythical",
    "power": 310,
    "stats": {
      "strength": 7,
      "spirit": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "totalkills_10000": {
    "name": "God of the Hunt",
    "text": "Defeat 10,000 creatures in total.",
    "rarity": "mythical",
    "power": 330,
    "stats": {
      "strength": 8,
      "vitality": 5,
      "agility": 3
    },
    "source": "hunt"
  },
  "totalkills_12500": {
    "name": "Extinction Bringer",
    "text": "Defeat 12,500 creatures in total.",
    "rarity": "mythical",
    "power": 350,
    "stats": {
      "strength": 8,
      "fortitude": 5,
      "spirit": 3
    },
    "source": "hunt"
  },
  "totalkills_15000": {
    "name": "Vanquisher of Worlds",
    "text": "Defeat 15,000 creatures in total.",
    "rarity": "mythical",
    "power": 370,
    "stats": {
      "strength": 9,
      "vitality": 6
    },
    "source": "hunt"
  },
  "totalkills_20000": {
    "name": "The Eternal Cull",
    "text": "Defeat 20,000 creatures in total.",
    "rarity": "mythical",
    "power": 390,
    "stats": {
      "strength": 9,
      "precision": 5,
      "spirit": 4
    },
    "source": "hunt"
  },
  "totalkills_25000": {
    "name": "The Untamed Calamity",
    "text": "Defeat 25,000 creatures in total.",
    "rarity": "mythical",
    "power": 410,
    "stats": {
      "strength": 10,
      "vitality": 6,
      "fortitude": 4
    },
    "source": "hunt"
  },
  "totalkills_30000": {
    "name": "Bane of Creation",
    "text": "Defeat 30,000 creatures in total.",
    "rarity": "mythical",
    "power": 430,
    "stats": {
      "strength": 10,
      "spirit": 6,
      "precision": 5
    },
    "source": "hunt"
  },
  "totalkills_50000": {
    "name": "The Absolute End",
    "text": "Defeat 50,000 creatures in total.",
    "rarity": "mythical",
    "power": 500,
    "stats": {
      "strength": 12,
      "vitality": 8,
      "spirit": 6
    },
    "source": "hunt"
  },
  "quests_1": {
    "name": "Errand Runner",
    "text": "Complete 1 guild quests or village errands.",
    "rarity": "common",
    "power": 10,
    "stats": {
      "endurance": 1
    },
    "source": "quest"
  },
  "quests_2": {
    "name": "Village Helper",
    "text": "Complete 2 guild quests or village errands.",
    "rarity": "common",
    "power": 14,
    "stats": {
      "endurance": 1
    },
    "source": "quest"
  },
  "quests_3": {
    "name": "Good Neighbour",
    "text": "Complete 3 guild quests or village errands.",
    "rarity": "common",
    "power": 18,
    "stats": {
      "endurance": 1,
      "vitality": 1
    },
    "source": "quest"
  },
  "quests_5": {
    "name": "Reliable Hand",
    "text": "Complete 5 guild quests or village errands.",
    "rarity": "common",
    "power": 24,
    "stats": {
      "endurance": 1,
      "hardiness": 1
    },
    "source": "quest"
  },
  "quests_8": {
    "name": "Town Favorite",
    "text": "Complete 8 guild quests or village errands.",
    "rarity": "uncommon",
    "power": 30,
    "stats": {
      "endurance": 2
    },
    "source": "quest"
  },
  "quests_10": {
    "name": "Helping Hand",
    "text": "Complete 10 guild quests or village errands.",
    "rarity": "uncommon",
    "power": 36,
    "stats": {
      "endurance": 2,
      "spirit": 1
    },
    "source": "quest"
  },
  "quests_15": {
    "name": "Trusty Courier",
    "text": "Complete 15 guild quests or village errands.",
    "rarity": "uncommon",
    "power": 44,
    "stats": {
      "endurance": 2,
      "agility": 1
    },
    "source": "quest"
  },
  "quests_20": {
    "name": "Guild Regular",
    "text": "Complete 20 guild quests or village errands.",
    "rarity": "uncommon",
    "power": 52,
    "stats": {
      "endurance": 2,
      "strength": 1
    },
    "source": "quest"
  },
  "quests_25": {
    "name": "Contractor",
    "text": "Complete 25 guild quests or village errands.",
    "rarity": "uncommon",
    "power": 60,
    "stats": {
      "endurance": 3
    },
    "source": "quest"
  },
  "quests_30": {
    "name": "Questrunner",
    "text": "Complete 30 guild quests or village errands.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "endurance": 3,
      "spirit": 1
    },
    "source": "quest"
  },
  "quests_40": {
    "name": "Problem Solver",
    "text": "Complete 40 guild quests or village errands.",
    "rarity": "rare",
    "power": 80,
    "stats": {
      "endurance": 3,
      "vitality": 2
    },
    "source": "quest"
  },
  "quests_50": {
    "name": "Troubleshooter",
    "text": "Complete 50 guild quests or village errands.",
    "rarity": "rare",
    "power": 90,
    "stats": {
      "endurance": 3,
      "fortitude": 2
    },
    "source": "quest"
  },
  "quests_60": {
    "name": "Oathkeeper",
    "text": "Complete 60 guild quests or village errands.",
    "rarity": "rare",
    "power": 100,
    "stats": {
      "endurance": 4,
      "spirit": 2
    },
    "source": "quest"
  },
  "quests_75": {
    "name": "Shield of the Realm",
    "text": "Complete 75 guild quests or village errands.",
    "rarity": "epic",
    "power": 115,
    "stats": {
      "endurance": 4,
      "vitality": 2,
      "fortitude": 1
    },
    "source": "quest"
  },
  "quests_90": {
    "name": "Guild Exemplar",
    "text": "Complete 90 guild quests or village errands.",
    "rarity": "epic",
    "power": 130,
    "stats": {
      "endurance": 4,
      "spirit": 2,
      "strength": 2
    },
    "source": "quest"
  },
  "quests_100": {
    "name": "Fatesworn",
    "text": "Complete 100 guild quests or village errands.",
    "rarity": "epic",
    "power": 145,
    "stats": {
      "endurance": 5,
      "spirit": 2
    },
    "source": "quest"
  },
  "quests_125": {
    "name": "Champion of Deeds",
    "text": "Complete 125 guild quests or village errands.",
    "rarity": "epic",
    "power": 160,
    "stats": {
      "endurance": 5,
      "vitality": 3
    },
    "source": "quest"
  },
  "quests_150": {
    "name": "Hero of the People",
    "text": "Complete 150 guild quests or village errands.",
    "rarity": "epic",
    "power": 175,
    "stats": {
      "endurance": 5,
      "spirit": 3,
      "precision": 2
    },
    "source": "quest"
  },
  "quests_175": {
    "name": "Paragon of Trust",
    "text": "Complete 175 guild quests or village errands.",
    "rarity": "epic",
    "power": 190,
    "stats": {
      "endurance": 5,
      "fortitude": 3
    },
    "source": "quest"
  },
  "quests_200": {
    "name": "Beacon of Hope",
    "text": "Complete 200 guild quests or village errands.",
    "rarity": "legendary",
    "power": 210,
    "stats": {
      "endurance": 6,
      "spirit": 3,
      "vitality": 2
    },
    "source": "quest"
  },
  "quests_250": {
    "name": "Legend of the Boards",
    "text": "Complete 250 guild quests or village errands.",
    "rarity": "legendary",
    "power": 230,
    "stats": {
      "endurance": 6,
      "strength": 3,
      "precision": 2
    },
    "source": "quest"
  },
  "quests_300": {
    "name": "Grand Arbiter",
    "text": "Complete 300 guild quests or village errands.",
    "rarity": "legendary",
    "power": 250,
    "stats": {
      "endurance": 6,
      "vitality": 4,
      "fortitude": 2
    },
    "source": "quest"
  },
  "quests_350": {
    "name": "Guild Paragon",
    "text": "Complete 350 guild quests or village errands.",
    "rarity": "legendary",
    "power": 270,
    "stats": {
      "endurance": 7,
      "spirit": 4
    },
    "source": "quest"
  },
  "quests_400": {
    "name": "Saviour of Glades",
    "text": "Complete 400 guild quests or village errands.",
    "rarity": "legendary",
    "power": 290,
    "stats": {
      "endurance": 7,
      "vitality": 4,
      "strength": 3
    },
    "source": "quest"
  },
  "quests_450": {
    "name": "Eternal Oathbound",
    "text": "Complete 450 guild quests or village errands.",
    "rarity": "mythical",
    "power": 320,
    "stats": {
      "endurance": 8,
      "spirit": 5,
      "vitality": 3
    },
    "source": "quest"
  },
  "quests_500": {
    "name": "The Sovereign Hand",
    "text": "Complete 500 guild quests or village errands.",
    "rarity": "mythical",
    "power": 350,
    "stats": {
      "endurance": 8,
      "strength": 5,
      "fortitude": 4
    },
    "source": "quest"
  },
  "quests_600": {
    "name": "Mythic Benefactor",
    "text": "Complete 600 guild quests or village errands.",
    "rarity": "mythical",
    "power": 380,
    "stats": {
      "endurance": 9,
      "spirit": 6
    },
    "source": "quest"
  },
  "quests_750": {
    "name": "Avatar of Duty",
    "text": "Complete 750 guild quests or village errands.",
    "rarity": "mythical",
    "power": 410,
    "stats": {
      "endurance": 9,
      "vitality": 6,
      "precision": 4
    },
    "source": "quest"
  },
  "quests_1000": {
    "name": "The Boundless Hero",
    "text": "Complete 1000 guild quests or village errands.",
    "rarity": "mythical",
    "power": 460,
    "stats": {
      "endurance": 10,
      "spirit": 7,
      "vitality": 5
    },
    "source": "quest"
  },
  "quests_1500": {
    "name": "The God of Deeds",
    "text": "Complete 1500 guild quests or village errands.",
    "rarity": "mythical",
    "power": 520,
    "stats": {
      "endurance": 12,
      "strength": 8,
      "spirit": 8
    },
    "source": "quest"
  },
  "guild_f": {
    "name": "Greenhorn",
    "text": "Earn guild rank F.",
    "rarity": "common",
    "power": 10,
    "stats": {
      "vitality": 1
    },
    "source": "guild"
  },
  "guild_e": {
    "name": "Proven Scout",
    "text": "Earn guild rank E.",
    "rarity": "common",
    "power": 20,
    "stats": {
      "agility": 1
    },
    "source": "guild"
  },
  "guild_d": {
    "name": "Seasoned Blade",
    "text": "Earn guild rank D.",
    "rarity": "uncommon",
    "power": 35,
    "stats": {
      "strength": 1,
      "vitality": 1
    },
    "source": "guild"
  },
  "guild_c": {
    "name": "Ironwill",
    "text": "Earn guild rank C.",
    "rarity": "uncommon",
    "power": 50,
    "stats": {
      "fortitude": 2
    },
    "source": "guild"
  },
  "guild_b": {
    "name": "Dawnbreaker",
    "text": "Earn guild rank B.",
    "rarity": "rare",
    "power": 70,
    "stats": {
      "strength": 2,
      "endurance": 1
    },
    "source": "guild"
  },
  "guild_a": {
    "name": "Goldsword",
    "text": "Earn guild rank A.",
    "rarity": "rare",
    "power": 90,
    "stats": {
      "strength": 2,
      "agility": 2
    },
    "source": "guild"
  },
  "guild_s": {
    "name": "Stormwarden",
    "text": "Earn guild rank S.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "strength": 3,
      "spirit": 2
    },
    "source": "guild"
  },
  "guild_ss": {
    "name": "Flamecrown",
    "text": "Earn guild rank SS.",
    "rarity": "epic",
    "power": 160,
    "stats": {
      "strength": 3,
      "vitality": 3
    },
    "source": "guild"
  },
  "guild_sss": {
    "name": "Worldbreaker",
    "text": "Earn guild rank SSS.",
    "rarity": "legendary",
    "power": 220,
    "stats": {
      "strength": 4,
      "vitality": 3,
      "spirit": 2
    },
    "source": "guild"
  },
  "guild_ex": {
    "name": "Sovereign",
    "text": "Earn guild rank EX.",
    "rarity": "mythical",
    "power": 300,
    "stats": {
      "strength": 5,
      "vitality": 5,
      "spirit": 3
    },
    "source": "guild"
  },
  "explorer_1": {
    "name": "Step Outdoors",
    "text": "Discover 1 distinct places or landmarks across the world.",
    "rarity": "common",
    "power": 5,
    "stats": {
      "agility": 1
    },
    "source": "explore"
  },
  "explorer_3": {
    "name": "Trailseeker",
    "text": "Discover 3 distinct places or landmarks across the world.",
    "rarity": "common",
    "power": 10,
    "stats": {
      "agility": 1
    },
    "source": "explore"
  },
  "explorer_5": {
    "name": "Glade Roamer",
    "text": "Discover 5 distinct places or landmarks across the world.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "agility": 1
    },
    "source": "explore"
  },
  "explorer_10": {
    "name": "Wanderer",
    "text": "Discover 10 distinct places or landmarks across the world.",
    "rarity": "common",
    "power": 22,
    "stats": {
      "agility": 1,
      "endurance": 1
    },
    "source": "explore"
  },
  "explorer_15": {
    "name": "Horizon Gazer",
    "text": "Discover 15 distinct places or landmarks across the world.",
    "rarity": "uncommon",
    "power": 30,
    "stats": {
      "agility": 2
    },
    "source": "explore"
  },
  "explorer_20": {
    "name": "Path Finder",
    "text": "Discover 20 distinct places or landmarks across the world.",
    "rarity": "uncommon",
    "power": 38,
    "stats": {
      "agility": 2,
      "endurance": 1
    },
    "source": "explore"
  },
  "explorer_25": {
    "name": "Scout of the Wilds",
    "text": "Discover 25 distinct places or landmarks across the world.",
    "rarity": "uncommon",
    "power": 46,
    "stats": {
      "agility": 2,
      "precision": 1
    },
    "source": "explore"
  },
  "explorer_30": {
    "name": "Wayfinder",
    "text": "Discover 30 distinct places or landmarks across the world.",
    "rarity": "uncommon",
    "power": 55,
    "stats": {
      "agility": 2,
      "vitality": 1
    },
    "source": "explore"
  },
  "explorer_40": {
    "name": "Expeditionist",
    "text": "Discover 40 distinct places or landmarks across the world.",
    "rarity": "rare",
    "power": 65,
    "stats": {
      "agility": 3
    },
    "source": "explore"
  },
  "explorer_50": {
    "name": "Surveyor of the Known",
    "text": "Discover 50 distinct places or landmarks across the world.",
    "rarity": "rare",
    "power": 75,
    "stats": {
      "agility": 3,
      "endurance": 1
    },
    "source": "explore"
  },
  "explorer_60": {
    "name": "Cartographer",
    "text": "Discover 60 distinct places or landmarks across the world.",
    "rarity": "rare",
    "power": 85,
    "stats": {
      "agility": 3,
      "spirit": 1
    },
    "source": "explore"
  },
  "explorer_75": {
    "name": "Trail Blazer",
    "text": "Discover 75 distinct places or landmarks across the world.",
    "rarity": "rare",
    "power": 98,
    "stats": {
      "agility": 3,
      "vitality": 2
    },
    "source": "explore"
  },
  "explorer_90": {
    "name": "Vanguard Traveler",
    "text": "Discover 90 distinct places or landmarks across the world.",
    "rarity": "epic",
    "power": 110,
    "stats": {
      "agility": 4,
      "endurance": 2
    },
    "source": "explore"
  },
  "explorer_100": {
    "name": "World Walker",
    "text": "Discover 100 distinct places or landmarks across the world.",
    "rarity": "epic",
    "power": 125,
    "stats": {
      "agility": 4,
      "spirit": 2
    },
    "source": "explore"
  },
  "explorer_125": {
    "name": "Master of Horizons",
    "text": "Discover 125 distinct places or landmarks across the world.",
    "rarity": "epic",
    "power": 145,
    "stats": {
      "agility": 4,
      "vitality": 2,
      "precision": 1
    },
    "source": "explore"
  },
  "explorer_150": {
    "name": "Uncharted Explorer",
    "text": "Discover 150 distinct places or landmarks across the world.",
    "rarity": "epic",
    "power": 165,
    "stats": {
      "agility": 5,
      "endurance": 2
    },
    "source": "explore"
  },
  "explorer_175": {
    "name": "Glade Navigator",
    "text": "Discover 175 distinct places or landmarks across the world.",
    "rarity": "legendary",
    "power": 190,
    "stats": {
      "agility": 5,
      "spirit": 3
    },
    "source": "explore"
  },
  "explorer_200": {
    "name": "The Boundless Nomad",
    "text": "Discover 200 distinct places or landmarks across the world.",
    "rarity": "legendary",
    "power": 220,
    "stats": {
      "agility": 5,
      "vitality": 3,
      "endurance": 2
    },
    "source": "explore"
  },
  "explorer_250": {
    "name": "Cosmic Wayfarer",
    "text": "Discover 250 distinct places or landmarks across the world.",
    "rarity": "legendary",
    "power": 250,
    "stats": {
      "agility": 6,
      "spirit": 4
    },
    "source": "explore"
  },
  "explorer_300": {
    "name": "The Horizon God",
    "text": "Discover 300 distinct places or landmarks across the world.",
    "rarity": "mythical",
    "power": 300,
    "stats": {
      "agility": 7,
      "vitality": 4,
      "spirit": 4
    },
    "source": "explore"
  },
  "survivor_1": {
    "name": "First Dawn",
    "text": "Survive for 1 in-game days.",
    "rarity": "common",
    "power": 6,
    "stats": {
      "hardiness": 1
    },
    "source": "survive"
  },
  "survivor_2": {
    "name": "Second Breath",
    "text": "Survive for 2 in-game days.",
    "rarity": "common",
    "power": 10,
    "stats": {
      "hardiness": 1
    },
    "source": "survive"
  },
  "survivor_3": {
    "name": "Camp Dweller",
    "text": "Survive for 3 in-game days.",
    "rarity": "common",
    "power": 15,
    "stats": {
      "hardiness": 1,
      "endurance": 1
    },
    "source": "survive"
  },
  "survivor_5": {
    "name": "Survivor of the Night",
    "text": "Survive for 5 in-game days.",
    "rarity": "common",
    "power": 20,
    "stats": {
      "hardiness": 1,
      "vitality": 1
    },
    "source": "survive"
  },
  "survivor_7": {
    "name": "One Week Through",
    "text": "Survive for 7 in-game days.",
    "rarity": "uncommon",
    "power": 28,
    "stats": {
      "hardiness": 2
    },
    "source": "survive"
  },
  "survivor_10": {
    "name": "Tenacious",
    "text": "Survive for 10 in-game days.",
    "rarity": "uncommon",
    "power": 36,
    "stats": {
      "hardiness": 2,
      "fortitude": 1
    },
    "source": "survive"
  },
  "survivor_14": {
    "name": "Fortnight Bastion",
    "text": "Survive for 14 in-game days.",
    "rarity": "uncommon",
    "power": 45,
    "stats": {
      "hardiness": 2,
      "endurance": 1
    },
    "source": "survive"
  },
  "survivor_21": {
    "name": "Seasoned Camper",
    "text": "Survive for 21 in-game days.",
    "rarity": "uncommon",
    "power": 55,
    "stats": {
      "hardiness": 2,
      "vitality": 1
    },
    "source": "survive"
  },
  "survivor_30": {
    "name": "Ironheart",
    "text": "Survive for 30 in-game days.",
    "rarity": "rare",
    "power": 68,
    "stats": {
      "hardiness": 3,
      "fortitude": 1
    },
    "source": "survive"
  },
  "survivor_45": {
    "name": "Enduring Soul",
    "text": "Survive for 45 in-game days.",
    "rarity": "rare",
    "power": 80,
    "stats": {
      "hardiness": 3,
      "endurance": 2
    },
    "source": "survive"
  },
  "survivor_60": {
    "name": "Undying",
    "text": "Survive for 60 in-game days.",
    "rarity": "rare",
    "power": 95,
    "stats": {
      "hardiness": 3,
      "fortitude": 2
    },
    "source": "survive"
  },
  "survivor_75": {
    "name": "Wilderness Born",
    "text": "Survive for 75 in-game days.",
    "rarity": "epic",
    "power": 110,
    "stats": {
      "hardiness": 4,
      "vitality": 2
    },
    "source": "survive"
  },
  "survivor_90": {
    "name": "Unbreakable",
    "text": "Survive for 90 in-game days.",
    "rarity": "epic",
    "power": 125,
    "stats": {
      "hardiness": 4,
      "fortitude": 2
    },
    "source": "survive"
  },
  "survivor_100": {
    "name": "Eternal",
    "text": "Survive for 100 in-game days.",
    "rarity": "epic",
    "power": 140,
    "stats": {
      "hardiness": 4,
      "fortitude": 3
    },
    "source": "survive"
  },
  "survivor_125": {
    "name": "Glade Veteran",
    "text": "Survive for 125 in-game days.",
    "rarity": "epic",
    "power": 160,
    "stats": {
      "hardiness": 5,
      "vitality": 2
    },
    "source": "survive"
  },
  "survivor_150": {
    "name": "Immovable Root",
    "text": "Survive for 150 in-game days.",
    "rarity": "legendary",
    "power": 185,
    "stats": {
      "hardiness": 5,
      "fortitude": 3
    },
    "source": "survive"
  },
  "survivor_180": {
    "name": "Half-Year Sentinel",
    "text": "Survive for 180 in-game days.",
    "rarity": "legendary",
    "power": 210,
    "stats": {
      "hardiness": 5,
      "endurance": 3,
      "vitality": 2
    },
    "source": "survive"
  },
  "survivor_200": {
    "name": "Defier of Death",
    "text": "Survive for 200 in-game days.",
    "rarity": "legendary",
    "power": 235,
    "stats": {
      "hardiness": 6,
      "fortitude": 3
    },
    "source": "survive"
  },
  "survivor_250": {
    "name": "The Unsleeping",
    "text": "Survive for 250 in-game days.",
    "rarity": "legendary",
    "power": 260,
    "stats": {
      "hardiness": 6,
      "vitality": 4
    },
    "source": "survive"
  },
  "survivor_300": {
    "name": "The Ageless",
    "text": "Survive for 300 in-game days.",
    "rarity": "mythical",
    "power": 290,
    "stats": {
      "hardiness": 7,
      "fortitude": 4,
      "vitality": 3
    },
    "source": "survive"
  },
  "survivor_365": {
    "name": "Year of the Wild",
    "text": "Survive for 365 in-game days.",
    "rarity": "mythical",
    "power": 330,
    "stats": {
      "hardiness": 8,
      "endurance": 4,
      "spirit": 3
    },
    "source": "survive"
  },
  "survivor_500": {
    "name": "The Immortal Glade-Walker",
    "text": "Survive for 500 in-game days.",
    "rarity": "mythical",
    "power": 400,
    "stats": {
      "hardiness": 10,
      "fortitude": 5,
      "vitality": 5
    },
    "source": "survive"
  },
  "level_5": {
    "name": "Initiate",
    "text": "Reach character level 5.",
    "rarity": "common",
    "power": 10,
    "stats": {
      "vitality": 1
    },
    "source": "milestone"
  },
  "level_10": {
    "name": "Apprentice",
    "text": "Reach character level 10.",
    "rarity": "common",
    "power": 18,
    "stats": {
      "vitality": 1,
      "strength": 1
    },
    "source": "milestone"
  },
  "level_20": {
    "name": "Journeyman",
    "text": "Reach character level 20.",
    "rarity": "uncommon",
    "power": 30,
    "stats": {
      "vitality": 1,
      "strength": 1,
      "spirit": 1
    },
    "source": "milestone"
  },
  "level_30": {
    "name": "Adventurer",
    "text": "Reach character level 30.",
    "rarity": "uncommon",
    "power": 42,
    "stats": {
      "vitality": 2,
      "strength": 1
    },
    "source": "milestone"
  },
  "level_40": {
    "name": "Adept",
    "text": "Reach character level 40.",
    "rarity": "uncommon",
    "power": 54,
    "stats": {
      "vitality": 2,
      "strength": 2
    },
    "source": "milestone"
  },
  "level_50": {
    "name": "Veteran",
    "text": "Reach character level 50.",
    "rarity": "rare",
    "power": 68,
    "stats": {
      "vitality": 2,
      "strength": 2,
      "endurance": 1
    },
    "source": "milestone"
  },
  "level_75": {
    "name": "Master",
    "text": "Reach character level 75.",
    "rarity": "rare",
    "power": 85,
    "stats": {
      "vitality": 3,
      "strength": 2,
      "spirit": 1
    },
    "source": "milestone"
  },
  "level_100": {
    "name": "Centurion",
    "text": "Reach character level 100.",
    "rarity": "rare",
    "power": 100,
    "stats": {
      "vitality": 3,
      "strength": 3,
      "spirit": 1
    },
    "source": "milestone"
  },
  "level_150": {
    "name": "High Champion",
    "text": "Reach character level 150.",
    "rarity": "epic",
    "power": 125,
    "stats": {
      "vitality": 4,
      "strength": 3,
      "precision": 1
    },
    "source": "milestone"
  },
  "level_200": {
    "name": "Grandmaster",
    "text": "Reach character level 200.",
    "rarity": "epic",
    "power": 150,
    "stats": {
      "vitality": 4,
      "strength": 4,
      "spirit": 2
    },
    "source": "milestone"
  },
  "level_250": {
    "name": "Paragon",
    "text": "Reach character level 250.",
    "rarity": "epic",
    "power": 175,
    "stats": {
      "vitality": 5,
      "strength": 4,
      "endurance": 2
    },
    "source": "milestone"
  },
  "level_300": {
    "name": "Ascendant",
    "text": "Reach character level 300.",
    "rarity": "epic",
    "power": 200,
    "stats": {
      "vitality": 5,
      "strength": 5,
      "spirit": 2
    },
    "source": "milestone"
  },
  "level_350": {
    "name": "Demigod",
    "text": "Reach character level 350.",
    "rarity": "legendary",
    "power": 230,
    "stats": {
      "vitality": 6,
      "strength": 5,
      "fortitude": 2
    },
    "source": "milestone"
  },
  "level_400": {
    "name": "The Supreme",
    "text": "Reach character level 400.",
    "rarity": "legendary",
    "power": 260,
    "stats": {
      "vitality": 6,
      "strength": 6,
      "spirit": 3
    },
    "source": "milestone"
  },
  "level_500": {
    "name": "Transcendent",
    "text": "Reach character level 500.",
    "rarity": "legendary",
    "power": 290,
    "stats": {
      "vitality": 7,
      "strength": 6,
      "agility": 3
    },
    "source": "milestone"
  },
  "level_600": {
    "name": "Immortal Mind",
    "text": "Reach character level 600.",
    "rarity": "legendary",
    "power": 320,
    "stats": {
      "vitality": 7,
      "strength": 7,
      "spirit": 4
    },
    "source": "milestone"
  },
  "level_700": {
    "name": "Apex Sovereign",
    "text": "Reach character level 700.",
    "rarity": "mythical",
    "power": 360,
    "stats": {
      "vitality": 8,
      "strength": 7,
      "precision": 4
    },
    "source": "milestone"
  },
  "level_800": {
    "name": "The Omnipotent",
    "text": "Reach character level 800.",
    "rarity": "mythical",
    "power": 400,
    "stats": {
      "vitality": 8,
      "strength": 8,
      "spirit": 5
    },
    "source": "milestone"
  },
  "level_900": {
    "name": "Cosmic Avatar",
    "text": "Reach character level 900.",
    "rarity": "mythical",
    "power": 450,
    "stats": {
      "vitality": 9,
      "strength": 9,
      "fortitude": 5
    },
    "source": "milestone"
  },
  "level_1000": {
    "name": "The Exalted",
    "text": "Reach character level 1000.",
    "rarity": "mythical",
    "power": 500,
    "stats": {
      "vitality": 10,
      "strength": 10,
      "spirit": 6
    },
    "source": "milestone"
  },
  "items_10": {
    "name": "Collector",
    "text": "Discover and hold 10 distinct item types in your Chronicle.",
    "rarity": "common",
    "power": 12,
    "stats": {
      "spirit": 1
    },
    "source": "collection"
  },
  "items_25": {
    "name": "Curator",
    "text": "Discover and hold 25 distinct item types in your Chronicle.",
    "rarity": "uncommon",
    "power": 28,
    "stats": {
      "spirit": 1,
      "endurance": 1
    },
    "source": "collection"
  },
  "items_50": {
    "name": "Connoisseur",
    "text": "Discover and hold 50 distinct item types in your Chronicle.",
    "rarity": "rare",
    "power": 55,
    "stats": {
      "spirit": 2,
      "endurance": 1
    },
    "source": "collection"
  },
  "items_75": {
    "name": "Master Collector",
    "text": "Discover and hold 75 distinct item types in your Chronicle.",
    "rarity": "rare",
    "power": 85,
    "stats": {
      "spirit": 3
    },
    "source": "collection"
  },
  "items_100": {
    "name": "Grand Archivist",
    "text": "Discover and hold 100 distinct item types in your Chronicle.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "spirit": 3,
      "vitality": 2
    },
    "source": "collection"
  },
  "items_150": {
    "name": "Keeper of Wonders",
    "text": "Discover and hold 150 distinct item types in your Chronicle.",
    "rarity": "legendary",
    "power": 180,
    "stats": {
      "spirit": 4,
      "vitality": 3
    },
    "source": "collection"
  },
  "items_200": {
    "name": "Omniscient Hoarder",
    "text": "Discover and hold 200 distinct item types in your Chronicle.",
    "rarity": "mythical",
    "power": 250,
    "stats": {
      "spirit": 6,
      "vitality": 4
    },
    "source": "collection"
  },
  "seen_5": {
    "name": "Beast Spotter",
    "text": "Log 5 different creature species in your Chronicle.",
    "rarity": "common",
    "power": 10,
    "stats": {
      "precision": 1
    },
    "source": "collection"
  },
  "seen_10": {
    "name": "Fauna Observer",
    "text": "Log 10 different creature species in your Chronicle.",
    "rarity": "common",
    "power": 20,
    "stats": {
      "precision": 1,
      "agility": 1
    },
    "source": "collection"
  },
  "seen_15": {
    "name": "Naturalist",
    "text": "Log 15 different creature species in your Chronicle.",
    "rarity": "uncommon",
    "power": 32,
    "stats": {
      "precision": 2
    },
    "source": "collection"
  },
  "seen_20": {
    "name": "Monster Scholar",
    "text": "Log 20 different creature species in your Chronicle.",
    "rarity": "uncommon",
    "power": 45,
    "stats": {
      "precision": 2,
      "spirit": 1
    },
    "source": "collection"
  },
  "seen_25": {
    "name": "Bestiary Scribe",
    "text": "Log 25 different creature species in your Chronicle.",
    "rarity": "rare",
    "power": 65,
    "stats": {
      "precision": 2,
      "spirit": 2
    },
    "source": "collection"
  },
  "seen_30": {
    "name": "Logbook Master",
    "text": "Log 30 different creature species in your Chronicle.",
    "rarity": "rare",
    "power": 85,
    "stats": {
      "precision": 3,
      "spirit": 2
    },
    "source": "collection"
  },
  "seen_40": {
    "name": "Glade Zoologist",
    "text": "Log 40 different creature species in your Chronicle.",
    "rarity": "epic",
    "power": 120,
    "stats": {
      "precision": 3,
      "agility": 2,
      "spirit": 1
    },
    "source": "collection"
  },
  "seen_50": {
    "name": "The Sightful",
    "text": "Log 50 different creature species in your Chronicle.",
    "rarity": "epic",
    "power": 160,
    "stats": {
      "precision": 4,
      "spirit": 2
    },
    "source": "collection"
  },
  "seen_60": {
    "name": "Eye of the Wilds",
    "text": "Log 60 different creature species in your Chronicle.",
    "rarity": "legendary",
    "power": 210,
    "stats": {
      "precision": 5,
      "spirit": 3
    },
    "source": "collection"
  },
  "seen_70": {
    "name": "The Living Encyclopedia",
    "text": "Log 70 different creature species in your Chronicle.",
    "rarity": "mythical",
    "power": 280,
    "stats": {
      "precision": 6,
      "spirit": 4,
      "agility": 3
    },
    "source": "collection"
  },
  "all_goals": {
    "name": "Glade Master",
    "text": "Complete all story goals.",
    "rarity": "legendary",
    "power": 260,
    "stats": {
      "vitality": 4,
      "spirit": 4,
      "hardiness": 2
    },
    "source": "quest"
  },
  "titan_breaker": {
    "name": "Titan Breaker",
    "text": "Slay the Unmade Titan.",
    "rarity": "mythical",
    "power": 340,
    "stats": {
      "strength": 6,
      "precision": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "behemoth_feller": {
    "name": "Behemoth Feller",
    "text": "Slay the Behemoth.",
    "rarity": "mythical",
    "power": 320,
    "stats": {
      "strength": 6,
      "fortitude": 4,
      "endurance": 2
    },
    "source": "hunt"
  },
  "dragon_lord": {
    "name": "Dragon Lord",
    "text": "Defeat the Dragon Lord 10 times.",
    "rarity": "mythical",
    "power": 310,
    "stats": {
      "strength": 6,
      "vitality": 4,
      "spirit": 3
    },
    "source": "hunt"
  },
  "kraken_scourge": {
    "name": "Scourge of the Depths",
    "text": "Defeat 5 Krakens.",
    "rarity": "legendary",
    "power": 280,
    "stats": {
      "strength": 5,
      "vitality": 4,
      "endurance": 3
    },
    "source": "hunt"
  },
  "leviathan_bane": {
    "name": "Abyssal Vanquisher",
    "text": "Defeat 5 Leviathans.",
    "rarity": "legendary",
    "power": 280,
    "stats": {
      "fortitude": 5,
      "vitality": 4,
      "spirit": 2
    },
    "source": "hunt"
  },
  "hydra_severer": {
    "name": "Hydra Decapitator",
    "text": "Defeat 5 Hydras.",
    "rarity": "legendary",
    "power": 270,
    "stats": {
      "vitality": 6,
      "strength": 4
    },
    "source": "hunt"
  },
  "archon_smiter": {
    "name": "Archon Smiter",
    "text": "Defeat 5 Archons.",
    "rarity": "legendary",
    "power": 290,
    "stats": {
      "spirit": 6,
      "vitality": 3,
      "precision": 2
    },
    "source": "hunt"
  },
  "stormgiant_toppler": {
    "name": "Giant Toppler",
    "text": "Defeat 5 Storm Giants.",
    "rarity": "legendary",
    "power": 275,
    "stats": {
      "strength": 5,
      "fortitude": 4
    },
    "source": "hunt"
  },
  "apex_griffin_100": {
    "name": "Apex Griffin Bane",
    "text": "Slay 100 Griffins.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "agility": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_manticore_100": {
    "name": "Apex Manticore Bane",
    "text": "Slay 100 Manticores.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_cockatrice_100": {
    "name": "Apex Cockatrice Bane",
    "text": "Slay 100 Cockatrices.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "precision": 4,
      "spirit": 3
    },
    "source": "hunt"
  },
  "apex_wendigo_100": {
    "name": "Apex Wendigo Bane",
    "text": "Slay 100 Wendigos.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "vitality": 4,
      "agility": 3
    },
    "source": "hunt"
  },
  "apex_leshy_100": {
    "name": "Apex Leshy Bane",
    "text": "Slay 100 Leshys.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "spirit": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_barghest_100": {
    "name": "Apex Barghest Bane",
    "text": "Slay 100 Barghests.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "agility": 3
    },
    "source": "hunt"
  },
  "apex_kitsune_100": {
    "name": "Apex Kitsune Bane",
    "text": "Slay 100 Kitsunes.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "spirit": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_peryton_100": {
    "name": "Apex Peryton Bane",
    "text": "Slay 100 Perytons.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "agility": 4,
      "spirit": 3
    },
    "source": "hunt"
  },
  "apex_bloomwyrm_100": {
    "name": "Apex Bloomwyrm Bane",
    "text": "Slay 100 Bloomwyrms.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "vitality": 4,
      "spirit": 3
    },
    "source": "hunt"
  },
  "apex_troll_100": {
    "name": "Apex Troll Bane",
    "text": "Slay 100 Trolls.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "fortitude": 4,
      "strength": 3
    },
    "source": "hunt"
  },
  "apex_direbear_100": {
    "name": "Apex Direbear Bane",
    "text": "Slay 100 Direbears.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_werewolf_100": {
    "name": "Apex Werewolf Bane",
    "text": "Slay 100 Werewolfs.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "agility": 4,
      "strength": 3
    },
    "source": "hunt"
  },
  "apex_sandworm_100": {
    "name": "Apex Sandworm Bane",
    "text": "Slay 100 Sandworms.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "fortitude": 4,
      "endurance": 3
    },
    "source": "hunt"
  },
  "apex_sphinx_100": {
    "name": "Apex Sphinx Bane",
    "text": "Slay 100 Sphinxs.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "spirit": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_dunescorpion_100": {
    "name": "Apex Dune Scorpion Bane",
    "text": "Slay 100 Dune Scorpions.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "precision": 4,
      "fortitude": 3
    },
    "source": "hunt"
  },
  "apex_cyclops_100": {
    "name": "Apex Cyclops Bane",
    "text": "Slay 100 Cyclopss.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_roc_100": {
    "name": "Apex Roc Bane",
    "text": "Slay 100 Rocs.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "agility": 4,
      "endurance": 3
    },
    "source": "hunt"
  },
  "apex_wyvern_100": {
    "name": "Apex Wyvern Bane",
    "text": "Slay 100 Wyverns.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "precision": 4,
      "strength": 3
    },
    "source": "hunt"
  },
  "apex_yeti_100": {
    "name": "Apex Yeti Bane",
    "text": "Slay 100 Yetis.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "fortitude": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_jotun_100": {
    "name": "Apex Jotun Bane",
    "text": "Slay 100 Jotuns.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "fortitude": 3
    },
    "source": "hunt"
  },
  "apex_icedrake_100": {
    "name": "Apex Icedrake Bane",
    "text": "Slay 100 Icedrakes.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "spirit": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_mammoth_100": {
    "name": "Apex Mammoth Bane",
    "text": "Slay 100 Mammoths.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "vitality": 4,
      "fortitude": 3
    },
    "source": "hunt"
  },
  "apex_amarok_100": {
    "name": "Apex Amarok Bane",
    "text": "Slay 100 Amaroks.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "agility": 4,
      "strength": 3
    },
    "source": "hunt"
  },
  "apex_icewraith_100": {
    "name": "Apex Icewraith Bane",
    "text": "Slay 100 Icewraiths.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "spirit": 4,
      "agility": 3
    },
    "source": "hunt"
  },
  "apex_dragon_100": {
    "name": "Apex Dragon Bane",
    "text": "Slay the Dragon Lord 100 times.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_phoenix_100": {
    "name": "Apex Phoenix Bane",
    "text": "Slay 100 Phoenixs.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "spirit": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_ifrit_100": {
    "name": "Apex Ifrit Bane",
    "text": "Slay 100 Ifrits.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "spirit": 3
    },
    "source": "hunt"
  },
  "apex_cerberus_100": {
    "name": "Apex Cerberus Bane",
    "text": "Slay 100 Cerberuss.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "fortitude": 4,
      "strength": 3
    },
    "source": "hunt"
  },
  "apex_basilisk_100": {
    "name": "Apex Basilisk Bane",
    "text": "Slay 100 Basilisks.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "precision": 4,
      "fortitude": 3
    },
    "source": "hunt"
  },
  "apex_banshee_100": {
    "name": "Apex Banshee Bane",
    "text": "Slay 100 Banshees.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "spirit": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_thunderbird_100": {
    "name": "Apex Thunderbird Bane",
    "text": "Slay 100 Thunderbirds.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "agility": 4,
      "spirit": 3
    },
    "source": "hunt"
  },
  "apex_minotaur_100": {
    "name": "Apex Minotaur Bane",
    "text": "Slay 100 Minotaurs.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "fortitude": 3
    },
    "source": "hunt"
  },
  "apex_chimera_100": {
    "name": "Apex Chimera Bane",
    "text": "Slay 100 Chimeras.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "vitality": 4,
      "strength": 3
    },
    "source": "hunt"
  },
  "apex_megalodon_100": {
    "name": "Apex Megalodon Bane",
    "text": "Slay 100 Megalodons.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "vitality": 4,
      "strength": 3
    },
    "source": "hunt"
  },
  "apex_kraken_100": {
    "name": "Apex Kraken Bane",
    "text": "Slay 100 Krakens.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_leviathan_100": {
    "name": "Apex Leviathan Bane",
    "text": "Slay 100 Leviathans.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "fortitude": 4,
      "spirit": 3
    },
    "source": "hunt"
  },
  "apex_thornback_100": {
    "name": "Apex Thornback Bane",
    "text": "Slay 100 Thornbacks.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "fortitude": 4,
      "strength": 3
    },
    "source": "hunt"
  },
  "apex_moonmoth_100": {
    "name": "Apex Moonmoth Bane",
    "text": "Slay 100 Moonmoths.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "spirit": 4,
      "agility": 3
    },
    "source": "hunt"
  },
  "apex_strawwight_100": {
    "name": "Apex Strawwight Bane",
    "text": "Slay 100 Strawwights.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "agility": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_hookbeak_100": {
    "name": "Apex Hookbeak Bane",
    "text": "Slay 100 Hookbeaks.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "precision": 4,
      "agility": 3
    },
    "source": "hunt"
  },
  "apex_dunevulture_100": {
    "name": "Apex Dune Vulture Bane",
    "text": "Slay 100 Dune Vultures.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "agility": 4,
      "endurance": 3
    },
    "source": "hunt"
  },
  "apex_sabrecat_100": {
    "name": "Apex Sabrecat Bane",
    "text": "Slay 100 Sabrecats.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "agility": 3
    },
    "source": "hunt"
  },
  "apex_gargoyle_100": {
    "name": "Apex Gargoyle Bane",
    "text": "Slay 100 Gargoyles.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "fortitude": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_stormmare_100": {
    "name": "Apex Stormmare Bane",
    "text": "Slay 100 Stormmares.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "agility": 4,
      "spirit": 3
    },
    "source": "hunt"
  },
  "apex_qilin_100": {
    "name": "Apex Qilin Bane",
    "text": "Slay 100 Qilins.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "spirit": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_harvestwraith_100": {
    "name": "Apex Harvestwraith Bane",
    "text": "Slay 100 Harvestwraiths.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "vitality": 4,
      "spirit": 3
    },
    "source": "hunt"
  },
  "apex_hailstag_100": {
    "name": "Apex Hailstag Bane",
    "text": "Slay 100 Hailstags.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "endurance": 4,
      "agility": 3
    },
    "source": "hunt"
  },
  "apex_anglerking_100": {
    "name": "Apex Angler King Bane",
    "text": "Slay 100 Angler Kings.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "spirit": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_webmother_100": {
    "name": "Apex Webmother Bane",
    "text": "Slay 100 Webmothers.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "precision": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_sunscarab_100": {
    "name": "Apex Sunscarab Bane",
    "text": "Slay 100 Sunscarabs.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "fortitude": 4,
      "endurance": 3
    },
    "source": "hunt"
  },
  "apex_rimewyrm_100": {
    "name": "Apex Rimewyrm Bane",
    "text": "Slay 100 Rimewyrms.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "vitality": 4,
      "fortitude": 3
    },
    "source": "hunt"
  },
  "apex_gravedrake_100": {
    "name": "Apex Gravedrake Bane",
    "text": "Slay 100 Gravedrakes.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_whitedragon_100": {
    "name": "Apex White Dragon Bane",
    "text": "Slay 100 White Dragons.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_bluedragon_100": {
    "name": "Apex Blue Dragon Bane",
    "text": "Slay 100 Blue Dragons.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_browndragon_100": {
    "name": "Apex Brown Dragon Bane",
    "text": "Slay 100 Brown Dragons.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_greendragon_100": {
    "name": "Apex Green Dragon Bane",
    "text": "Slay 100 Green Dragons.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_firedragon_100": {
    "name": "Apex Fire Dragon Bane",
    "text": "Slay 100 Fire Dragons.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_mesacolossus_100": {
    "name": "Apex Mesa Colossus Bane",
    "text": "Slay 100 Mesa Colossuss.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "fortitude": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_cinderwyrm_100": {
    "name": "Apex Cinderwyrm Bane",
    "text": "Slay 100 Cinderwyrms.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "fortitude": 3
    },
    "source": "hunt"
  },
  "apex_stormgiant_100": {
    "name": "Apex Storm Giant Bane",
    "text": "Slay 100 Storm Giants.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "vitality": 4,
      "strength": 3
    },
    "source": "hunt"
  },
  "apex_archon_100": {
    "name": "Apex Archon Bane",
    "text": "Slay 100 Archons.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "spirit": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_mosshound_100": {
    "name": "Apex Mosshound Bane",
    "text": "Slay 100 Mosshounds.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "agility": 4,
      "vitality": 3
    },
    "source": "hunt"
  },
  "apex_stormcrow_100": {
    "name": "Apex Stormcrow Bane",
    "text": "Slay 100 Stormcrows.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "precision": 4,
      "spirit": 3
    },
    "source": "hunt"
  },
  "apex_glasswalker_100": {
    "name": "Apex Glasswalker Bane",
    "text": "Slay 100 Glasswalkers.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "fortitude": 4,
      "precision": 3
    },
    "source": "hunt"
  },
  "apex_hydra_100": {
    "name": "Apex Hydra Bane",
    "text": "Slay 100 Hydras.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "vitality": 4,
      "strength": 3
    },
    "source": "hunt"
  },
  "apex_behemoth_100": {
    "name": "Apex Behemoth Bane",
    "text": "Slay 100 Behemoths.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "strength": 4,
      "fortitude": 3
    },
    "source": "hunt"
  },
  "apex_titan_100": {
    "name": "Apex Sundered Bane",
    "text": "Slay 100 of the Sundered.",
    "rarity": "legendary",
    "power": 240,
    "stats": {
      "spirit": 4,
      "strength": 3
    },
    "source": "hunt"
  },
  ...LEGENDARY_SLAY_TITLES,
  /**
   * Player-earnable Mercenary & Guild Enforcer titles unlocked by defeating hunters across the
   * 100-NPC Bounty Ladder (Common -> Mythical).
   *
   * How: Defines six progressive milestone titles tied to `mercenary_kills` and `guild_hunter_kills`
   * rules evaluated by `checkTitleUnlocks(game)`.
   * Why: Rewards outlaw players who stand and fight the Hundred with prestigious equippable titles.
   * Benefits:
   * - Integrates the 100-NPC Mercenary Ladder directly into Emberglade's stacking Title system.
   */
  /**
   * 14 Player-Earnable Mercenary & Guild-Defiance Titles (10 progressive defeat-count milestones
   * plus the 4 supreme high-tier Apex Titles: Mercenary Lord, Mercenary King, Mercenary Overlord,
   * and Primordial Mercenary).
   *
   * How: Combines kill-count milestones (`1, 3, 5, 10, 15, 25, 35`), Guild Enforcer defiance (`5`),
   * and unique 100-Hunter Ladder conquests (`50, 60, 70, 80, 90, 100`) evaluated by
   * `checkTitleUnlocks(game)` inside `src/game/progression/titles.js`.
   * Why: Gives players a rich, rewarding Mercenary Title ladder culminating in 4 legendary/mythical
   * high-tier titles as they conquer The Hundred.
   * Benefits:
   * - Stacks stat bonuses cleanly inside Emberglade's existing Title Effect System.
   * - Preserves backward-compatible IDs (`merc_slayer_1..100`, `guild_defier_5`).
   */
  merc_slayer_1: {
    name: 'Bounty Breaker',
    text: 'Defeat your first Mercenary or Adventurers\' Guild Enforcer.',
    rarity: 'common',
    power: 25,
    stats: { strength: 1, agility: 1 },
    source: 'hunt',
  },
  merc_slayer_3: {
    name: 'Bloodhound Bane',
    text: 'Defeat 3 Mercenaries or Guild Enforcers hunting your bounty.',
    rarity: 'common',
    power: 40,
    stats: { strength: 1, precision: 2 },
    source: 'hunt',
  },
  merc_slayer_5: {
    name: 'Sellsword Slayer',
    text: 'Defeat 5 Mercenaries or Guild Enforcers hunting your bounty.',
    rarity: 'uncommon',
    power: 58,
    stats: { strength: 2, precision: 2 },
    source: 'hunt',
  },
  merc_slayer_10: {
    name: 'Iron-Blooded Duelist',
    text: 'Defeat 10 Mercenaries or Guild Enforcers in combat.',
    rarity: 'uncommon',
    power: 82,
    stats: { strength: 2, vitality: 2, agility: 1 },
    source: 'hunt',
  },
  merc_slayer_15: {
    name: 'Scourge of the Free Companies',
    text: 'Defeat 15 Mercenaries or Guild Enforcers across the realm.',
    rarity: 'rare',
    power: 112,
    stats: { strength: 3, vitality: 2, agility: 2 },
    source: 'hunt',
  },
  merc_slayer_25: {
    name: 'Hunter of Hunters',
    text: 'Defeat 25 Mercenaries or Guild Enforcers sent after your head.',
    rarity: 'rare',
    power: 148,
    stats: { strength: 4, agility: 3, precision: 3 },
    source: 'hunt',
  },
  guild_defier_5: {
    name: 'Defier of the Guild',
    text: 'Defeat 5 Adventurers\' Guild Enforcers sent after your head.',
    rarity: 'epic',
    power: 172,
    stats: { strength: 4, spirit: 3, fortitude: 3 },
    source: 'guild',
  },
  merc_slayer_35: {
    name: 'Crimson Executioner',
    text: 'Defeat 35 Mercenaries or Guild Enforcers across the realm.',
    rarity: 'epic',
    power: 210,
    stats: { strength: 5, vitality: 4, precision: 4 },
    source: 'hunt',
  },
  merc_slayer_50: {
    name: 'Bane of the Hundred',
    text: 'Defeat 50 unique Mercenaries and Guild Enforcers from the Ladder.',
    rarity: 'legendary',
    power: 280,
    stats: { strength: 6, vitality: 5, precision: 5 },
    source: 'hunt',
  },
  merc_slayer_60: {
    name: 'Sovereign of the Blade',
    text: 'Defeat 60 unique Mercenaries and Guild Enforcers from the Ladder.',
    rarity: 'legendary',
    power: 340,
    stats: { strength: 7, vitality: 6, agility: 6, precision: 6 },
    source: 'hunt',
  },
  merc_lord: {
    name: 'Mercenary Lord',
    text: 'High-Tier Mercenary Title: defeat 70 unique Mercenaries and Guild Enforcers.',
    rarity: 'legendary',
    power: 410,
    stats: { strength: 9, vitality: 7, agility: 7, precision: 7, fortitude: 5 },
    source: 'hunt',
  },
  merc_king: {
    name: 'Mercenary King',
    text: 'High-Tier Mercenary Title: defeat 80 unique Mercenaries and Guild Enforcers.',
    rarity: 'mythical',
    power: 480,
    stats: { strength: 11, vitality: 9, agility: 9, precision: 9, fortitude: 7 },
    source: 'hunt',
  },
  merc_overlord: {
    name: 'Mercenary Overlord',
    text: 'High-Tier Mercenary Title: defeat 90 unique Mercenaries and Guild Enforcers.',
    rarity: 'mythical',
    power: 550,
    stats: { strength: 14, vitality: 11, agility: 11, precision: 11, fortitude: 9, spirit: 8 },
    source: 'hunt',
  },
  merc_slayer_100: {
    name: 'Primordial Mercenary',
    text: 'Supreme High-Tier Title: defeat all 100 unique Mercenaries and Guild Enforcers in the realm.',
    rarity: 'mythical',
    power: 650,
    stats: { strength: 18, vitality: 15, agility: 15, precision: 15, fortitude: 12, spirit: 12 },
    source: 'hunt',
  },
  /**
   * Royal, Heroic, and Story Achievement Titles (Hero, King, High King, Grand Hero, Emperor,
   * Living Legend, Baron, Lord, Champion, Protector, Warband Commander, Savior of Emberglade, etc.).
   *
   * How: Adds 16 prestigious titles spanning story milestones, Keeper restoration, Guild mastery,
   * and leadership achievements. Titles carrying `authority: 'king'` grant Royal Command over NPCs
   * (villagers, militia, castle guards); titles carrying `authority: 'hero'` grant Warband Command
   * over Mercenaries and Adventurers' Guild Enforcers; titles with `authority: 'both'` grant both.
   * Optional `npcCap` and `allyCap` fields scale maximum simultaneous followers/allies.
   * Why: Turns achievement and story titles from pure stat badges into active RPG leadership roles
   * woven directly into Hesper's narrative and the Path of the Sovereign & Hero story questline.
   * Benefits:
   * - Equipping `King` empowers the player to rally, guard, and command settlement NPCs.
   * - Equipping `Hero` empowers the player to recruit and command Mercenaries & Adventurers.
   * - Unlockable both via the story questline AND via organic achievement milestones.
   */
  title_adventurer: {
    name: 'Famed Adventurer',
    text: 'Story & Guild Achievement: heed the realm\'s call, reach Guild Rank E, or complete 5 Guild quests.',
    rarity: 'uncommon',
    power: 55,
    stats: { agility: 2, endurance: 1 },
    source: 'story',
  },
  title_baron: {
    name: 'Baron of the Frontier',
    text: 'Noble Achievement: restore 1 Keeper hearth and complete an Elder story chain or 5 villager jobs.',
    rarity: 'rare',
    power: 130,
    stats: { vitality: 2, hardiness: 2, fortitude: 1 },
    source: 'achievement',
  },
  title_protector: {
    name: 'Protector of the Weak',
    text: 'Royal Achievement: command NPCs in defense of Emberglade or complete 10 villager jobs.',
    rarity: 'rare',
    power: 145,
    stats: { vitality: 3, hardiness: 2, fortitude: 2 },
    source: 'achievement',
  },
  title_artisan_master: {
    name: 'Grandmaster Artisan',
    text: 'Achievement: complete the Path of the Forge.',
    rarity: 'epic',
    power: 165,
    stats: { strength: 3, hardiness: 3, endurance: 2 },
    source: 'achievement',
  },
  title_peacemaker: {
    name: 'Voice of the Crown',
    text: 'Story Achievement: complete Hesper\'s Prologue and hear the truth of the Unmade Titan.',
    rarity: 'epic',
    power: 175,
    stats: { spirit: 3, fortitude: 2, vitality: 2 },
    source: 'story',
  },
  title_champion: {
    name: 'Champion of the Realm',
    text: 'Heroic Achievement: reach Guild Rank C and defeat 3 Mercenaries or a Legendary creature.',
    rarity: 'epic',
    power: 185,
    stats: { strength: 3, agility: 3, precision: 2 },
    source: 'achievement',
  },
  title_lord: {
    name: 'Lord of Emberglade',
    text: 'Noble Achievement: restore 3 Keeper hearths and reach Level 50.',
    rarity: 'epic',
    power: 190,
    stats: { vitality: 3, strength: 2, fortitude: 3, hardiness: 2 },
    source: 'achievement',
  },
  title_commander: {
    name: 'Warband Commander',
    text: 'Heroic Achievement: recruit and command Mercenaries or Adventurers in battle.',
    rarity: 'epic',
    power: 205,
    stats: { strength: 4, agility: 3, precision: 2, spirit: 2 },
    source: 'achievement',
  },
  title_hero: {
    name: 'Hero',
    text: 'Story & Heroic Title: earned in the Path of the Sovereign & Hero (or claim 3 Seals / Guild Rank A). Grants authority to command Mercenaries and Adventurers.',
    rarity: 'legendary',
    power: 260,
    stats: { strength: 5, agility: 4, precision: 4, spirit: 3 },
    source: 'story',
    authority: 'hero',
    allyCap: 3,
  },
  title_king: {
    name: 'King',
    text: 'Story & Royal Title: crowned in the Path of the Sovereign & Hero (or restore 6 Keeper hearths & complete 25 quests). Grants royal authority to command NPCs.',
    rarity: 'legendary',
    power: 265,
    stats: { vitality: 5, hardiness: 4, fortitude: 4, strength: 3 },
    source: 'story',
    authority: 'king',
    npcCap: 4,
  },
  title_seal_bearer: {
    name: 'Seal-Bearer',
    text: 'Story Achievement: gather all twelve Seals of the Twelve for Hesper.',
    rarity: 'legendary',
    power: 280,
    stats: { spirit: 6, vitality: 5, fortitude: 5, precision: 4 },
    source: 'story',
  },
  title_grand_hero: {
    name: 'Grand Hero',
    text: 'Mythic Heroic Title: hold the Hero title and claim 6 Seals of the Twelve (or defeat 15 Mercenaries). Expands Mercenary & Adventurer warband cap to 5.',
    rarity: 'mythical',
    power: 340,
    stats: { strength: 7, agility: 6, precision: 6, spirit: 5, vitality: 4 },
    source: 'achievement',
    authority: 'hero',
    allyCap: 5,
  },
  title_high_king: {
    name: 'High King',
    text: 'Mythic Royal Title: hold the King title and restore all 12 Keeper hearths (or reach Level 250). Expands NPC royal retinue cap to 6.',
    rarity: 'mythical',
    power: 345,
    stats: { vitality: 7, hardiness: 6, fortitude: 6, strength: 5, endurance: 4 },
    source: 'achievement',
    authority: 'king',
    npcCap: 6,
  },
  title_legend: {
    name: 'Living Legend',
    text: 'Mythic Heroic Title: reach Guild Rank S with 500 total kills. Commands Mercenaries & Adventurers (cap 5).',
    rarity: 'mythical',
    power: 380,
    stats: { strength: 8, agility: 7, precision: 7, vitality: 6, spirit: 6 },
    source: 'achievement',
    authority: 'hero',
    allyCap: 5,
  },
  title_world_saver: {
    name: 'Savior of Emberglade',
    text: 'Supreme Story Title: complete the Path of the Sovereign & Hero, or bind the Unmade Titan to its throne. Grants supreme command over both NPCs (cap 6) and Mercenaries & Adventurers (cap 5).',
    rarity: 'mythical',
    power: 400,
    stats: { vitality: 8, strength: 8, agility: 7, spirit: 7, fortitude: 7, precision: 7 },
    source: 'story',
    authority: 'both',
    npcCap: 6,
    allyCap: 5,
  },
  title_emperor: {
    name: 'Emperor of the Glade',
    text: 'Supreme Achievement Title: hold both King and Hero titles and gather all 12 Seals of the Twelve. Commands both NPCs (cap 6) and Mercenaries & Adventurers (cap 5).',
    rarity: 'mythical',
    power: 420,
    stats: { vitality: 10, strength: 9, hardiness: 8, fortitude: 8, spirit: 8, precision: 7 },
    source: 'achievement',
    authority: 'both',
    npcCap: 6,
    allyCap: 5,
  },
  title_fortress_breaker: {
    name: 'Fortress Breaker',
    text: 'Liberate 5 Unbound & Mercenary Fortresses across the continents.',
    rarity: 'rare',
    power: 165,
    stats: { strength: 4, hardiness: 3, vitality: 3 },
    source: 'story',
  },
  title_iron_company_bane: {
    name: 'Bane of the Iron Company',
    text: 'Complete 20 Mercenary Story Quests and liberate 12 Fortresses.',
    rarity: 'epic',
    power: 245,
    stats: { strength: 6, precision: 5, agility: 4 },
    source: 'story',
  },
  title_world_chronicler: {
    name: 'World Chronicler',
    text: 'Fulfill 50 World Story & Mercenary Chronicles for Hesper\'s Watch.',
    rarity: 'legendary',
    power: 330,
    stats: { vitality: 6, spirit: 6, endurance: 5, fortitude: 5 },
    source: 'story',
  },
  title_hesper_archon: {
    name: 'Archon of the Watchfire',
    text: 'Fulfill 120 World Story Chronicles and liberate 30 Fortresses across Emberglade.',
    rarity: 'mythical',
    power: 410,
    stats: { vitality: 9, strength: 8, spirit: 8, precision: 7, agility: 6 },
    source: 'story',
  },
};

export const TITLE_RULES = [
  {
    "id": "slay_frostprowler_1",
    "type": "creature",
    "kind": "frostprowler",
    "count": 1
  },
  {
    "id": "slay_frostprowler_10",
    "type": "creature",
    "kind": "frostprowler",
    "count": 10
  },
  {
    "id": "slay_frostprowler_25",
    "type": "creature",
    "kind": "frostprowler",
    "count": 25
  },
  {
    "id": "slay_frostprowler_50",
    "type": "creature",
    "kind": "frostprowler",
    "count": 50
  },
  {
    "id": "slay_kilncrab_1",
    "type": "creature",
    "kind": "kilncrab",
    "count": 1
  },
  {
    "id": "slay_kilncrab_10",
    "type": "creature",
    "kind": "kilncrab",
    "count": 10
  },
  {
    "id": "slay_kilncrab_25",
    "type": "creature",
    "kind": "kilncrab",
    "count": 25
  },
  {
    "id": "slay_kilncrab_50",
    "type": "creature",
    "kind": "kilncrab",
    "count": 50
  },
  {
    "id": "slay_gloomling_1",
    "type": "creature",
    "kind": "gloomling",
    "count": 1
  },
  {
    "id": "slay_gloomling_10",
    "type": "creature",
    "kind": "gloomling",
    "count": 10
  },
  {
    "id": "slay_gloomling_25",
    "type": "creature",
    "kind": "gloomling",
    "count": 25
  },
  {
    "id": "slay_gloomling_50",
    "type": "creature",
    "kind": "gloomling",
    "count": 50
  },
  {
    "id": "slay_brute_1",
    "type": "creature",
    "kind": "brute",
    "count": 1
  },
  {
    "id": "slay_brute_10",
    "type": "creature",
    "kind": "brute",
    "count": 10
  },
  {
    "id": "slay_brute_25",
    "type": "creature",
    "kind": "brute",
    "count": 25
  },
  {
    "id": "slay_brute_50",
    "type": "creature",
    "kind": "brute",
    "count": 50
  },
  {
    "id": "slay_snapper_1",
    "type": "creature",
    "kind": "snapper",
    "count": 1
  },
  {
    "id": "slay_snapper_10",
    "type": "creature",
    "kind": "snapper",
    "count": 10
  },
  {
    "id": "slay_snapper_25",
    "type": "creature",
    "kind": "snapper",
    "count": 25
  },
  {
    "id": "slay_snapper_50",
    "type": "creature",
    "kind": "snapper",
    "count": 50
  },
  {
    "id": "slay_golem_1",
    "type": "creature",
    "kind": "golem",
    "count": 1
  },
  {
    "id": "slay_golem_10",
    "type": "creature",
    "kind": "golem",
    "count": 10
  },
  {
    "id": "slay_golem_25",
    "type": "creature",
    "kind": "golem",
    "count": 25
  },
  {
    "id": "slay_golem_50",
    "type": "creature",
    "kind": "golem",
    "count": 50
  },
  {
    "id": "slay_spitter_1",
    "type": "creature",
    "kind": "spitter",
    "count": 1
  },
  {
    "id": "slay_spitter_10",
    "type": "creature",
    "kind": "spitter",
    "count": 10
  },
  {
    "id": "slay_spitter_25",
    "type": "creature",
    "kind": "spitter",
    "count": 25
  },
  {
    "id": "slay_spitter_50",
    "type": "creature",
    "kind": "spitter",
    "count": 50
  },
  {
    "id": "slay_griffin_1",
    "type": "creature",
    "kind": "griffin",
    "count": 1
  },
  {
    "id": "slay_griffin_10",
    "type": "creature",
    "kind": "griffin",
    "count": 10
  },
  {
    "id": "slay_griffin_25",
    "type": "creature",
    "kind": "griffin",
    "count": 25
  },
  {
    "id": "slay_griffin_50",
    "type": "creature",
    "kind": "griffin",
    "count": 50
  },
  {
    "id": "slay_manticore_1",
    "type": "creature",
    "kind": "manticore",
    "count": 1
  },
  {
    "id": "slay_manticore_10",
    "type": "creature",
    "kind": "manticore",
    "count": 10
  },
  {
    "id": "slay_manticore_25",
    "type": "creature",
    "kind": "manticore",
    "count": 25
  },
  {
    "id": "slay_manticore_50",
    "type": "creature",
    "kind": "manticore",
    "count": 50
  },
  {
    "id": "slay_cockatrice_1",
    "type": "creature",
    "kind": "cockatrice",
    "count": 1
  },
  {
    "id": "slay_cockatrice_10",
    "type": "creature",
    "kind": "cockatrice",
    "count": 10
  },
  {
    "id": "slay_cockatrice_25",
    "type": "creature",
    "kind": "cockatrice",
    "count": 25
  },
  {
    "id": "slay_cockatrice_50",
    "type": "creature",
    "kind": "cockatrice",
    "count": 50
  },
  {
    "id": "slay_wendigo_1",
    "type": "creature",
    "kind": "wendigo",
    "count": 1
  },
  {
    "id": "slay_wendigo_10",
    "type": "creature",
    "kind": "wendigo",
    "count": 10
  },
  {
    "id": "slay_wendigo_25",
    "type": "creature",
    "kind": "wendigo",
    "count": 25
  },
  {
    "id": "slay_wendigo_50",
    "type": "creature",
    "kind": "wendigo",
    "count": 50
  },
  {
    "id": "slay_leshy_1",
    "type": "creature",
    "kind": "leshy",
    "count": 1
  },
  {
    "id": "slay_leshy_10",
    "type": "creature",
    "kind": "leshy",
    "count": 10
  },
  {
    "id": "slay_leshy_25",
    "type": "creature",
    "kind": "leshy",
    "count": 25
  },
  {
    "id": "slay_leshy_50",
    "type": "creature",
    "kind": "leshy",
    "count": 50
  },
  {
    "id": "slay_barghest_1",
    "type": "creature",
    "kind": "barghest",
    "count": 1
  },
  {
    "id": "slay_barghest_10",
    "type": "creature",
    "kind": "barghest",
    "count": 10
  },
  {
    "id": "slay_barghest_25",
    "type": "creature",
    "kind": "barghest",
    "count": 25
  },
  {
    "id": "slay_barghest_50",
    "type": "creature",
    "kind": "barghest",
    "count": 50
  },
  {
    "id": "slay_kitsune_1",
    "type": "creature",
    "kind": "kitsune",
    "count": 1
  },
  {
    "id": "slay_kitsune_10",
    "type": "creature",
    "kind": "kitsune",
    "count": 10
  },
  {
    "id": "slay_kitsune_25",
    "type": "creature",
    "kind": "kitsune",
    "count": 25
  },
  {
    "id": "slay_kitsune_50",
    "type": "creature",
    "kind": "kitsune",
    "count": 50
  },
  {
    "id": "slay_peryton_1",
    "type": "creature",
    "kind": "peryton",
    "count": 1
  },
  {
    "id": "slay_peryton_10",
    "type": "creature",
    "kind": "peryton",
    "count": 10
  },
  {
    "id": "slay_peryton_25",
    "type": "creature",
    "kind": "peryton",
    "count": 25
  },
  {
    "id": "slay_peryton_50",
    "type": "creature",
    "kind": "peryton",
    "count": 50
  },
  {
    "id": "slay_bloomwyrm_1",
    "type": "creature",
    "kind": "bloomwyrm",
    "count": 1
  },
  {
    "id": "slay_bloomwyrm_10",
    "type": "creature",
    "kind": "bloomwyrm",
    "count": 10
  },
  {
    "id": "slay_bloomwyrm_25",
    "type": "creature",
    "kind": "bloomwyrm",
    "count": 25
  },
  {
    "id": "slay_bloomwyrm_50",
    "type": "creature",
    "kind": "bloomwyrm",
    "count": 50
  },
  {
    "id": "slay_troll_1",
    "type": "creature",
    "kind": "troll",
    "count": 1
  },
  {
    "id": "slay_troll_10",
    "type": "creature",
    "kind": "troll",
    "count": 10
  },
  {
    "id": "slay_troll_25",
    "type": "creature",
    "kind": "troll",
    "count": 25
  },
  {
    "id": "slay_troll_50",
    "type": "creature",
    "kind": "troll",
    "count": 50
  },
  {
    "id": "slay_direbear_1",
    "type": "creature",
    "kind": "direbear",
    "count": 1
  },
  {
    "id": "slay_direbear_10",
    "type": "creature",
    "kind": "direbear",
    "count": 10
  },
  {
    "id": "slay_direbear_25",
    "type": "creature",
    "kind": "direbear",
    "count": 25
  },
  {
    "id": "slay_direbear_50",
    "type": "creature",
    "kind": "direbear",
    "count": 50
  },
  {
    "id": "slay_werewolf_1",
    "type": "creature",
    "kind": "werewolf",
    "count": 1
  },
  {
    "id": "slay_werewolf_10",
    "type": "creature",
    "kind": "werewolf",
    "count": 10
  },
  {
    "id": "slay_werewolf_25",
    "type": "creature",
    "kind": "werewolf",
    "count": 25
  },
  {
    "id": "slay_werewolf_50",
    "type": "creature",
    "kind": "werewolf",
    "count": 50
  },
  {
    "id": "slay_sandworm_1",
    "type": "creature",
    "kind": "sandworm",
    "count": 1
  },
  {
    "id": "slay_sandworm_10",
    "type": "creature",
    "kind": "sandworm",
    "count": 10
  },
  {
    "id": "slay_sandworm_25",
    "type": "creature",
    "kind": "sandworm",
    "count": 25
  },
  {
    "id": "slay_sandworm_50",
    "type": "creature",
    "kind": "sandworm",
    "count": 50
  },
  {
    "id": "slay_sphinx_1",
    "type": "creature",
    "kind": "sphinx",
    "count": 1
  },
  {
    "id": "slay_sphinx_10",
    "type": "creature",
    "kind": "sphinx",
    "count": 10
  },
  {
    "id": "slay_sphinx_25",
    "type": "creature",
    "kind": "sphinx",
    "count": 25
  },
  {
    "id": "slay_sphinx_50",
    "type": "creature",
    "kind": "sphinx",
    "count": 50
  },
  {
    "id": "slay_dunescorpion_1",
    "type": "creature",
    "kind": "dunescorpion",
    "count": 1
  },
  {
    "id": "slay_dunescorpion_10",
    "type": "creature",
    "kind": "dunescorpion",
    "count": 10
  },
  {
    "id": "slay_dunescorpion_25",
    "type": "creature",
    "kind": "dunescorpion",
    "count": 25
  },
  {
    "id": "slay_dunescorpion_50",
    "type": "creature",
    "kind": "dunescorpion",
    "count": 50
  },
  {
    "id": "slay_cyclops_1",
    "type": "creature",
    "kind": "cyclops",
    "count": 1
  },
  {
    "id": "slay_cyclops_10",
    "type": "creature",
    "kind": "cyclops",
    "count": 10
  },
  {
    "id": "slay_cyclops_25",
    "type": "creature",
    "kind": "cyclops",
    "count": 25
  },
  {
    "id": "slay_cyclops_50",
    "type": "creature",
    "kind": "cyclops",
    "count": 50
  },
  {
    "id": "slay_roc_1",
    "type": "creature",
    "kind": "roc",
    "count": 1
  },
  {
    "id": "slay_roc_10",
    "type": "creature",
    "kind": "roc",
    "count": 10
  },
  {
    "id": "slay_roc_25",
    "type": "creature",
    "kind": "roc",
    "count": 25
  },
  {
    "id": "slay_roc_50",
    "type": "creature",
    "kind": "roc",
    "count": 50
  },
  {
    "id": "slay_wyvern_1",
    "type": "creature",
    "kind": "wyvern",
    "count": 1
  },
  {
    "id": "slay_wyvern_10",
    "type": "creature",
    "kind": "wyvern",
    "count": 10
  },
  {
    "id": "slay_wyvern_25",
    "type": "creature",
    "kind": "wyvern",
    "count": 25
  },
  {
    "id": "slay_wyvern_50",
    "type": "creature",
    "kind": "wyvern",
    "count": 50
  },
  {
    "id": "slay_yeti_1",
    "type": "creature",
    "kind": "yeti",
    "count": 1
  },
  {
    "id": "slay_yeti_10",
    "type": "creature",
    "kind": "yeti",
    "count": 10
  },
  {
    "id": "slay_yeti_25",
    "type": "creature",
    "kind": "yeti",
    "count": 25
  },
  {
    "id": "slay_yeti_50",
    "type": "creature",
    "kind": "yeti",
    "count": 50
  },
  {
    "id": "slay_jotun_1",
    "type": "creature",
    "kind": "jotun",
    "count": 1
  },
  {
    "id": "slay_jotun_10",
    "type": "creature",
    "kind": "jotun",
    "count": 10
  },
  {
    "id": "slay_jotun_25",
    "type": "creature",
    "kind": "jotun",
    "count": 25
  },
  {
    "id": "slay_jotun_50",
    "type": "creature",
    "kind": "jotun",
    "count": 50
  },
  {
    "id": "slay_icedrake_1",
    "type": "creature",
    "kind": "icedrake",
    "count": 1
  },
  {
    "id": "slay_icedrake_10",
    "type": "creature",
    "kind": "icedrake",
    "count": 10
  },
  {
    "id": "slay_icedrake_25",
    "type": "creature",
    "kind": "icedrake",
    "count": 25
  },
  {
    "id": "slay_icedrake_50",
    "type": "creature",
    "kind": "icedrake",
    "count": 50
  },
  {
    "id": "slay_mammoth_1",
    "type": "creature",
    "kind": "mammoth",
    "count": 1
  },
  {
    "id": "slay_mammoth_10",
    "type": "creature",
    "kind": "mammoth",
    "count": 10
  },
  {
    "id": "slay_mammoth_25",
    "type": "creature",
    "kind": "mammoth",
    "count": 25
  },
  {
    "id": "slay_mammoth_50",
    "type": "creature",
    "kind": "mammoth",
    "count": 50
  },
  {
    "id": "slay_amarok_1",
    "type": "creature",
    "kind": "amarok",
    "count": 1
  },
  {
    "id": "slay_amarok_10",
    "type": "creature",
    "kind": "amarok",
    "count": 10
  },
  {
    "id": "slay_amarok_25",
    "type": "creature",
    "kind": "amarok",
    "count": 25
  },
  {
    "id": "slay_amarok_50",
    "type": "creature",
    "kind": "amarok",
    "count": 50
  },
  {
    "id": "slay_icewraith_1",
    "type": "creature",
    "kind": "icewraith",
    "count": 1
  },
  {
    "id": "slay_icewraith_10",
    "type": "creature",
    "kind": "icewraith",
    "count": 10
  },
  {
    "id": "slay_icewraith_25",
    "type": "creature",
    "kind": "icewraith",
    "count": 25
  },
  {
    "id": "slay_icewraith_50",
    "type": "creature",
    "kind": "icewraith",
    "count": 50
  },
  {
    "id": "slay_dragon_1",
    "type": "creature",
    "kind": "dragon",
    "count": 1
  },
  {
    "id": "slay_dragon_10",
    "type": "creature",
    "kind": "dragon",
    "count": 10
  },
  {
    "id": "slay_dragon_25",
    "type": "creature",
    "kind": "dragon",
    "count": 25
  },
  {
    "id": "slay_dragon_50",
    "type": "creature",
    "kind": "dragon",
    "count": 50
  },
  {
    "id": "slay_phoenix_1",
    "type": "creature",
    "kind": "phoenix",
    "count": 1
  },
  {
    "id": "slay_phoenix_10",
    "type": "creature",
    "kind": "phoenix",
    "count": 10
  },
  {
    "id": "slay_phoenix_25",
    "type": "creature",
    "kind": "phoenix",
    "count": 25
  },
  {
    "id": "slay_phoenix_50",
    "type": "creature",
    "kind": "phoenix",
    "count": 50
  },
  {
    "id": "slay_ifrit_1",
    "type": "creature",
    "kind": "ifrit",
    "count": 1
  },
  {
    "id": "slay_ifrit_10",
    "type": "creature",
    "kind": "ifrit",
    "count": 10
  },
  {
    "id": "slay_ifrit_25",
    "type": "creature",
    "kind": "ifrit",
    "count": 25
  },
  {
    "id": "slay_ifrit_50",
    "type": "creature",
    "kind": "ifrit",
    "count": 50
  },
  {
    "id": "slay_cerberus_1",
    "type": "creature",
    "kind": "cerberus",
    "count": 1
  },
  {
    "id": "slay_cerberus_10",
    "type": "creature",
    "kind": "cerberus",
    "count": 10
  },
  {
    "id": "slay_cerberus_25",
    "type": "creature",
    "kind": "cerberus",
    "count": 25
  },
  {
    "id": "slay_cerberus_50",
    "type": "creature",
    "kind": "cerberus",
    "count": 50
  },
  {
    "id": "slay_basilisk_1",
    "type": "creature",
    "kind": "basilisk",
    "count": 1
  },
  {
    "id": "slay_basilisk_10",
    "type": "creature",
    "kind": "basilisk",
    "count": 10
  },
  {
    "id": "slay_basilisk_25",
    "type": "creature",
    "kind": "basilisk",
    "count": 25
  },
  {
    "id": "slay_basilisk_50",
    "type": "creature",
    "kind": "basilisk",
    "count": 50
  },
  {
    "id": "slay_banshee_1",
    "type": "creature",
    "kind": "banshee",
    "count": 1
  },
  {
    "id": "slay_banshee_10",
    "type": "creature",
    "kind": "banshee",
    "count": 10
  },
  {
    "id": "slay_banshee_25",
    "type": "creature",
    "kind": "banshee",
    "count": 25
  },
  {
    "id": "slay_banshee_50",
    "type": "creature",
    "kind": "banshee",
    "count": 50
  },
  {
    "id": "slay_thunderbird_1",
    "type": "creature",
    "kind": "thunderbird",
    "count": 1
  },
  {
    "id": "slay_thunderbird_10",
    "type": "creature",
    "kind": "thunderbird",
    "count": 10
  },
  {
    "id": "slay_thunderbird_25",
    "type": "creature",
    "kind": "thunderbird",
    "count": 25
  },
  {
    "id": "slay_thunderbird_50",
    "type": "creature",
    "kind": "thunderbird",
    "count": 50
  },
  {
    "id": "slay_minotaur_1",
    "type": "creature",
    "kind": "minotaur",
    "count": 1
  },
  {
    "id": "slay_minotaur_10",
    "type": "creature",
    "kind": "minotaur",
    "count": 10
  },
  {
    "id": "slay_minotaur_25",
    "type": "creature",
    "kind": "minotaur",
    "count": 25
  },
  {
    "id": "slay_minotaur_50",
    "type": "creature",
    "kind": "minotaur",
    "count": 50
  },
  {
    "id": "slay_chimera_1",
    "type": "creature",
    "kind": "chimera",
    "count": 1
  },
  {
    "id": "slay_chimera_10",
    "type": "creature",
    "kind": "chimera",
    "count": 10
  },
  {
    "id": "slay_chimera_25",
    "type": "creature",
    "kind": "chimera",
    "count": 25
  },
  {
    "id": "slay_chimera_50",
    "type": "creature",
    "kind": "chimera",
    "count": 50
  },
  {
    "id": "slay_megalodon_1",
    "type": "creature",
    "kind": "megalodon",
    "count": 1
  },
  {
    "id": "slay_megalodon_10",
    "type": "creature",
    "kind": "megalodon",
    "count": 10
  },
  {
    "id": "slay_megalodon_25",
    "type": "creature",
    "kind": "megalodon",
    "count": 25
  },
  {
    "id": "slay_megalodon_50",
    "type": "creature",
    "kind": "megalodon",
    "count": 50
  },
  {
    "id": "slay_kraken_1",
    "type": "creature",
    "kind": "kraken",
    "count": 1
  },
  {
    "id": "slay_kraken_10",
    "type": "creature",
    "kind": "kraken",
    "count": 10
  },
  {
    "id": "slay_kraken_25",
    "type": "creature",
    "kind": "kraken",
    "count": 25
  },
  {
    "id": "slay_kraken_50",
    "type": "creature",
    "kind": "kraken",
    "count": 50
  },
  {
    "id": "slay_leviathan_1",
    "type": "creature",
    "kind": "leviathan",
    "count": 1
  },
  {
    "id": "slay_leviathan_10",
    "type": "creature",
    "kind": "leviathan",
    "count": 10
  },
  {
    "id": "slay_leviathan_25",
    "type": "creature",
    "kind": "leviathan",
    "count": 25
  },
  {
    "id": "slay_leviathan_50",
    "type": "creature",
    "kind": "leviathan",
    "count": 50
  },
  {
    "id": "slay_thornback_1",
    "type": "creature",
    "kind": "thornback",
    "count": 1
  },
  {
    "id": "slay_thornback_10",
    "type": "creature",
    "kind": "thornback",
    "count": 10
  },
  {
    "id": "slay_thornback_25",
    "type": "creature",
    "kind": "thornback",
    "count": 25
  },
  {
    "id": "slay_thornback_50",
    "type": "creature",
    "kind": "thornback",
    "count": 50
  },
  {
    "id": "slay_moonmoth_1",
    "type": "creature",
    "kind": "moonmoth",
    "count": 1
  },
  {
    "id": "slay_moonmoth_10",
    "type": "creature",
    "kind": "moonmoth",
    "count": 10
  },
  {
    "id": "slay_moonmoth_25",
    "type": "creature",
    "kind": "moonmoth",
    "count": 25
  },
  {
    "id": "slay_moonmoth_50",
    "type": "creature",
    "kind": "moonmoth",
    "count": 50
  },
  {
    "id": "slay_strawwight_1",
    "type": "creature",
    "kind": "strawwight",
    "count": 1
  },
  {
    "id": "slay_strawwight_10",
    "type": "creature",
    "kind": "strawwight",
    "count": 10
  },
  {
    "id": "slay_strawwight_25",
    "type": "creature",
    "kind": "strawwight",
    "count": 25
  },
  {
    "id": "slay_strawwight_50",
    "type": "creature",
    "kind": "strawwight",
    "count": 50
  },
  {
    "id": "slay_hookbeak_1",
    "type": "creature",
    "kind": "hookbeak",
    "count": 1
  },
  {
    "id": "slay_hookbeak_10",
    "type": "creature",
    "kind": "hookbeak",
    "count": 10
  },
  {
    "id": "slay_hookbeak_25",
    "type": "creature",
    "kind": "hookbeak",
    "count": 25
  },
  {
    "id": "slay_hookbeak_50",
    "type": "creature",
    "kind": "hookbeak",
    "count": 50
  },
  {
    "id": "slay_dunevulture_1",
    "type": "creature",
    "kind": "dunevulture",
    "count": 1
  },
  {
    "id": "slay_dunevulture_10",
    "type": "creature",
    "kind": "dunevulture",
    "count": 10
  },
  {
    "id": "slay_dunevulture_25",
    "type": "creature",
    "kind": "dunevulture",
    "count": 25
  },
  {
    "id": "slay_dunevulture_50",
    "type": "creature",
    "kind": "dunevulture",
    "count": 50
  },
  {
    "id": "slay_sabrecat_1",
    "type": "creature",
    "kind": "sabrecat",
    "count": 1
  },
  {
    "id": "slay_sabrecat_10",
    "type": "creature",
    "kind": "sabrecat",
    "count": 10
  },
  {
    "id": "slay_sabrecat_25",
    "type": "creature",
    "kind": "sabrecat",
    "count": 25
  },
  {
    "id": "slay_sabrecat_50",
    "type": "creature",
    "kind": "sabrecat",
    "count": 50
  },
  {
    "id": "slay_gargoyle_1",
    "type": "creature",
    "kind": "gargoyle",
    "count": 1
  },
  {
    "id": "slay_gargoyle_10",
    "type": "creature",
    "kind": "gargoyle",
    "count": 10
  },
  {
    "id": "slay_gargoyle_25",
    "type": "creature",
    "kind": "gargoyle",
    "count": 25
  },
  {
    "id": "slay_gargoyle_50",
    "type": "creature",
    "kind": "gargoyle",
    "count": 50
  },
  {
    "id": "slay_stormmare_1",
    "type": "creature",
    "kind": "stormmare",
    "count": 1
  },
  {
    "id": "slay_stormmare_10",
    "type": "creature",
    "kind": "stormmare",
    "count": 10
  },
  {
    "id": "slay_stormmare_25",
    "type": "creature",
    "kind": "stormmare",
    "count": 25
  },
  {
    "id": "slay_stormmare_50",
    "type": "creature",
    "kind": "stormmare",
    "count": 50
  },
  {
    "id": "slay_qilin_1",
    "type": "creature",
    "kind": "qilin",
    "count": 1
  },
  {
    "id": "slay_qilin_10",
    "type": "creature",
    "kind": "qilin",
    "count": 10
  },
  {
    "id": "slay_qilin_25",
    "type": "creature",
    "kind": "qilin",
    "count": 25
  },
  {
    "id": "slay_qilin_50",
    "type": "creature",
    "kind": "qilin",
    "count": 50
  },
  {
    "id": "slay_harvestwraith_1",
    "type": "creature",
    "kind": "harvestwraith",
    "count": 1
  },
  {
    "id": "slay_harvestwraith_10",
    "type": "creature",
    "kind": "harvestwraith",
    "count": 10
  },
  {
    "id": "slay_harvestwraith_25",
    "type": "creature",
    "kind": "harvestwraith",
    "count": 25
  },
  {
    "id": "slay_harvestwraith_50",
    "type": "creature",
    "kind": "harvestwraith",
    "count": 50
  },
  {
    "id": "slay_hailstag_1",
    "type": "creature",
    "kind": "hailstag",
    "count": 1
  },
  {
    "id": "slay_hailstag_10",
    "type": "creature",
    "kind": "hailstag",
    "count": 10
  },
  {
    "id": "slay_hailstag_25",
    "type": "creature",
    "kind": "hailstag",
    "count": 25
  },
  {
    "id": "slay_hailstag_50",
    "type": "creature",
    "kind": "hailstag",
    "count": 50
  },
  {
    "id": "slay_anglerking_1",
    "type": "creature",
    "kind": "anglerking",
    "count": 1
  },
  {
    "id": "slay_anglerking_10",
    "type": "creature",
    "kind": "anglerking",
    "count": 10
  },
  {
    "id": "slay_anglerking_25",
    "type": "creature",
    "kind": "anglerking",
    "count": 25
  },
  {
    "id": "slay_anglerking_50",
    "type": "creature",
    "kind": "anglerking",
    "count": 50
  },
  {
    "id": "slay_webmother_1",
    "type": "creature",
    "kind": "webmother",
    "count": 1
  },
  {
    "id": "slay_webmother_10",
    "type": "creature",
    "kind": "webmother",
    "count": 10
  },
  {
    "id": "slay_webmother_25",
    "type": "creature",
    "kind": "webmother",
    "count": 25
  },
  {
    "id": "slay_webmother_50",
    "type": "creature",
    "kind": "webmother",
    "count": 50
  },
  {
    "id": "slay_sunscarab_1",
    "type": "creature",
    "kind": "sunscarab",
    "count": 1
  },
  {
    "id": "slay_sunscarab_10",
    "type": "creature",
    "kind": "sunscarab",
    "count": 10
  },
  {
    "id": "slay_sunscarab_25",
    "type": "creature",
    "kind": "sunscarab",
    "count": 25
  },
  {
    "id": "slay_sunscarab_50",
    "type": "creature",
    "kind": "sunscarab",
    "count": 50
  },
  {
    "id": "slay_rimewyrm_1",
    "type": "creature",
    "kind": "rimewyrm",
    "count": 1
  },
  {
    "id": "slay_rimewyrm_10",
    "type": "creature",
    "kind": "rimewyrm",
    "count": 10
  },
  {
    "id": "slay_rimewyrm_25",
    "type": "creature",
    "kind": "rimewyrm",
    "count": 25
  },
  {
    "id": "slay_rimewyrm_50",
    "type": "creature",
    "kind": "rimewyrm",
    "count": 50
  },
  {
    "id": "slay_gravedrake_1",
    "type": "creature",
    "kind": "gravedrake",
    "count": 1
  },
  {
    "id": "slay_whitedragon_1",
    "type": "creature",
    "kind": "whitedragon",
    "count": 1
  },
  {
    "id": "slay_bluedragon_1",
    "type": "creature",
    "kind": "bluedragon",
    "count": 1
  },
  {
    "id": "slay_browndragon_1",
    "type": "creature",
    "kind": "browndragon",
    "count": 1
  },
  {
    "id": "slay_greendragon_1",
    "type": "creature",
    "kind": "greendragon",
    "count": 1
  },
  {
    "id": "slay_firedragon_1",
    "type": "creature",
    "kind": "firedragon",
    "count": 1
  },
  {
    "id": "slay_gravedrake_10",
    "type": "creature",
    "kind": "gravedrake",
    "count": 10
  },
  {
    "id": "slay_whitedragon_10",
    "type": "creature",
    "kind": "whitedragon",
    "count": 10
  },
  {
    "id": "slay_bluedragon_10",
    "type": "creature",
    "kind": "bluedragon",
    "count": 10
  },
  {
    "id": "slay_browndragon_10",
    "type": "creature",
    "kind": "browndragon",
    "count": 10
  },
  {
    "id": "slay_greendragon_10",
    "type": "creature",
    "kind": "greendragon",
    "count": 10
  },
  {
    "id": "slay_firedragon_10",
    "type": "creature",
    "kind": "firedragon",
    "count": 10
  },
  {
    "id": "slay_gravedrake_25",
    "type": "creature",
    "kind": "gravedrake",
    "count": 25
  },
  {
    "id": "slay_whitedragon_25",
    "type": "creature",
    "kind": "whitedragon",
    "count": 25
  },
  {
    "id": "slay_bluedragon_25",
    "type": "creature",
    "kind": "bluedragon",
    "count": 25
  },
  {
    "id": "slay_browndragon_25",
    "type": "creature",
    "kind": "browndragon",
    "count": 25
  },
  {
    "id": "slay_greendragon_25",
    "type": "creature",
    "kind": "greendragon",
    "count": 25
  },
  {
    "id": "slay_firedragon_25",
    "type": "creature",
    "kind": "firedragon",
    "count": 25
  },
  {
    "id": "slay_gravedrake_50",
    "type": "creature",
    "kind": "gravedrake",
    "count": 50
  },
  {
    "id": "slay_whitedragon_50",
    "type": "creature",
    "kind": "whitedragon",
    "count": 50
  },
  {
    "id": "slay_bluedragon_50",
    "type": "creature",
    "kind": "bluedragon",
    "count": 50
  },
  {
    "id": "slay_browndragon_50",
    "type": "creature",
    "kind": "browndragon",
    "count": 50
  },
  {
    "id": "slay_greendragon_50",
    "type": "creature",
    "kind": "greendragon",
    "count": 50
  },
  {
    "id": "slay_firedragon_50",
    "type": "creature",
    "kind": "firedragon",
    "count": 50
  },
  {
    "id": "slay_mesacolossus_1",
    "type": "creature",
    "kind": "mesacolossus",
    "count": 1
  },
  {
    "id": "slay_mesacolossus_10",
    "type": "creature",
    "kind": "mesacolossus",
    "count": 10
  },
  {
    "id": "slay_mesacolossus_25",
    "type": "creature",
    "kind": "mesacolossus",
    "count": 25
  },
  {
    "id": "slay_mesacolossus_50",
    "type": "creature",
    "kind": "mesacolossus",
    "count": 50
  },
  {
    "id": "slay_cinderwyrm_1",
    "type": "creature",
    "kind": "cinderwyrm",
    "count": 1
  },
  {
    "id": "slay_cinderwyrm_10",
    "type": "creature",
    "kind": "cinderwyrm",
    "count": 10
  },
  {
    "id": "slay_cinderwyrm_25",
    "type": "creature",
    "kind": "cinderwyrm",
    "count": 25
  },
  {
    "id": "slay_cinderwyrm_50",
    "type": "creature",
    "kind": "cinderwyrm",
    "count": 50
  },
  {
    "id": "slay_stormgiant_1",
    "type": "creature",
    "kind": "stormgiant",
    "count": 1
  },
  {
    "id": "slay_stormgiant_10",
    "type": "creature",
    "kind": "stormgiant",
    "count": 10
  },
  {
    "id": "slay_stormgiant_25",
    "type": "creature",
    "kind": "stormgiant",
    "count": 25
  },
  {
    "id": "slay_stormgiant_50",
    "type": "creature",
    "kind": "stormgiant",
    "count": 50
  },
  {
    "id": "slay_archon_1",
    "type": "creature",
    "kind": "archon",
    "count": 1
  },
  {
    "id": "slay_archon_10",
    "type": "creature",
    "kind": "archon",
    "count": 10
  },
  {
    "id": "slay_archon_25",
    "type": "creature",
    "kind": "archon",
    "count": 25
  },
  {
    "id": "slay_archon_50",
    "type": "creature",
    "kind": "archon",
    "count": 50
  },
  {
    "id": "slay_mosshound_1",
    "type": "creature",
    "kind": "mosshound",
    "count": 1
  },
  {
    "id": "slay_mosshound_10",
    "type": "creature",
    "kind": "mosshound",
    "count": 10
  },
  {
    "id": "slay_mosshound_25",
    "type": "creature",
    "kind": "mosshound",
    "count": 25
  },
  {
    "id": "slay_mosshound_50",
    "type": "creature",
    "kind": "mosshound",
    "count": 50
  },
  {
    "id": "slay_stormcrow_1",
    "type": "creature",
    "kind": "stormcrow",
    "count": 1
  },
  {
    "id": "slay_stormcrow_10",
    "type": "creature",
    "kind": "stormcrow",
    "count": 10
  },
  {
    "id": "slay_stormcrow_25",
    "type": "creature",
    "kind": "stormcrow",
    "count": 25
  },
  {
    "id": "slay_stormcrow_50",
    "type": "creature",
    "kind": "stormcrow",
    "count": 50
  },
  {
    "id": "slay_glasswalker_1",
    "type": "creature",
    "kind": "glasswalker",
    "count": 1
  },
  {
    "id": "slay_glasswalker_10",
    "type": "creature",
    "kind": "glasswalker",
    "count": 10
  },
  {
    "id": "slay_glasswalker_25",
    "type": "creature",
    "kind": "glasswalker",
    "count": 25
  },
  {
    "id": "slay_glasswalker_50",
    "type": "creature",
    "kind": "glasswalker",
    "count": 50
  },
  {
    "id": "slay_duskmaw_1",
    "type": "creature",
    "kind": "duskmaw",
    "count": 1
  },
  {
    "id": "slay_hydra_1",
    "type": "creature",
    "kind": "hydra",
    "count": 1
  },
  {
    "id": "slay_hydra_10",
    "type": "creature",
    "kind": "hydra",
    "count": 10
  },
  {
    "id": "slay_hydra_25",
    "type": "creature",
    "kind": "hydra",
    "count": 25
  },
  {
    "id": "slay_hydra_50",
    "type": "creature",
    "kind": "hydra",
    "count": 50
  },
  {
    "id": "slay_behemoth_1",
    "type": "creature",
    "kind": "behemoth",
    "count": 1
  },
  {
    "id": "slay_behemoth_10",
    "type": "creature",
    "kind": "behemoth",
    "count": 10
  },
  {
    "id": "slay_behemoth_25",
    "type": "creature",
    "kind": "behemoth",
    "count": 25
  },
  {
    "id": "slay_behemoth_50",
    "type": "creature",
    "kind": "behemoth",
    "count": 50
  },
  {
    "id": "slay_titan_1",
    "type": "creature",
    "kind": "titan",
    "count": 1
  },
  {
    "id": "slay_titan_10",
    "type": "creature",
    "kind": "titan",
    "count": 10
  },
  {
    "id": "slay_titan_25",
    "type": "creature",
    "kind": "titan",
    "count": 25
  },
  {
    "id": "slay_titan_50",
    "type": "creature",
    "kind": "titan",
    "count": 50
  },
  {
    "id": "slay_deer_1",
    "type": "creature",
    "kind": "deer",
    "count": 1
  },
  {
    "id": "slay_deer_10",
    "type": "creature",
    "kind": "deer",
    "count": 10
  },
  {
    "id": "slay_deer_25",
    "type": "creature",
    "kind": "deer",
    "count": 25
  },
  {
    "id": "slay_deer_50",
    "type": "creature",
    "kind": "deer",
    "count": 50
  },
  {
    "id": "slay_hen_1",
    "type": "creature",
    "kind": "hen",
    "count": 1
  },
  {
    "id": "slay_hen_10",
    "type": "creature",
    "kind": "hen",
    "count": 10
  },
  {
    "id": "slay_hen_25",
    "type": "creature",
    "kind": "hen",
    "count": 25
  },
  {
    "id": "slay_hen_50",
    "type": "creature",
    "kind": "hen",
    "count": 50
  },
  {
    "id": "slay_ram_1",
    "type": "creature",
    "kind": "ram",
    "count": 1
  },
  {
    "id": "slay_ram_10",
    "type": "creature",
    "kind": "ram",
    "count": 10
  },
  {
    "id": "slay_ram_25",
    "type": "creature",
    "kind": "ram",
    "count": 25
  },
  {
    "id": "slay_ram_50",
    "type": "creature",
    "kind": "ram",
    "count": 50
  },
  {
    "id": "slay_hare_1",
    "type": "creature",
    "kind": "hare",
    "count": 1
  },
  {
    "id": "slay_hare_10",
    "type": "creature",
    "kind": "hare",
    "count": 10
  },
  {
    "id": "slay_hare_25",
    "type": "creature",
    "kind": "hare",
    "count": 25
  },
  {
    "id": "slay_hare_50",
    "type": "creature",
    "kind": "hare",
    "count": 50
  },
  {
    "id": "slay_ptarmigan_1",
    "type": "creature",
    "kind": "ptarmigan",
    "count": 1
  },
  {
    "id": "slay_ptarmigan_10",
    "type": "creature",
    "kind": "ptarmigan",
    "count": 10
  },
  {
    "id": "slay_ptarmigan_25",
    "type": "creature",
    "kind": "ptarmigan",
    "count": 25
  },
  {
    "id": "slay_ptarmigan_50",
    "type": "creature",
    "kind": "ptarmigan",
    "count": 50
  },
  {
    "id": "slay_fox_1",
    "type": "creature",
    "kind": "fox",
    "count": 1
  },
  {
    "id": "slay_fox_10",
    "type": "creature",
    "kind": "fox",
    "count": 10
  },
  {
    "id": "slay_fox_25",
    "type": "creature",
    "kind": "fox",
    "count": 25
  },
  {
    "id": "slay_fox_50",
    "type": "creature",
    "kind": "fox",
    "count": 50
  },
  {
    "id": "slay_boar_1",
    "type": "creature",
    "kind": "boar",
    "count": 1
  },
  {
    "id": "slay_boar_10",
    "type": "creature",
    "kind": "boar",
    "count": 10
  },
  {
    "id": "slay_boar_25",
    "type": "creature",
    "kind": "boar",
    "count": 25
  },
  {
    "id": "slay_boar_50",
    "type": "creature",
    "kind": "boar",
    "count": 50
  },
  {
    "id": "slay_wild_horse_1",
    "type": "creature",
    "kind": "wild_horse",
    "count": 1
  },
  {
    "id": "slay_wild_horse_10",
    "type": "creature",
    "kind": "wild_horse",
    "count": 10
  },
  {
    "id": "slay_wild_horse_25",
    "type": "creature",
    "kind": "wild_horse",
    "count": 25
  },
  {
    "id": "slay_wild_horse_50",
    "type": "creature",
    "kind": "wild_horse",
    "count": 50
  },
  {
    "id": "slay_black_war_horse_1",
    "type": "creature",
    "kind": "black_war_horse",
    "count": 1
  },
  {
    "id": "slay_black_war_horse_10",
    "type": "creature",
    "kind": "black_war_horse",
    "count": 10
  },
  {
    "id": "slay_black_war_horse_25",
    "type": "creature",
    "kind": "black_war_horse",
    "count": 25
  },
  {
    "id": "slay_black_war_horse_50",
    "type": "creature",
    "kind": "black_war_horse",
    "count": 50
  },
  {
    "id": "slay_white_war_horse_1",
    "type": "creature",
    "kind": "white_war_horse",
    "count": 1
  },
  {
    "id": "slay_white_war_horse_10",
    "type": "creature",
    "kind": "white_war_horse",
    "count": 10
  },
  {
    "id": "slay_white_war_horse_25",
    "type": "creature",
    "kind": "white_war_horse",
    "count": 25
  },
  {
    "id": "slay_white_war_horse_50",
    "type": "creature",
    "kind": "white_war_horse",
    "count": 50
  },
  {
    "id": "slay_wild_camel_1",
    "type": "creature",
    "kind": "wild_camel",
    "count": 1
  },
  {
    "id": "slay_wild_camel_10",
    "type": "creature",
    "kind": "wild_camel",
    "count": 10
  },
  {
    "id": "slay_wild_camel_25",
    "type": "creature",
    "kind": "wild_camel",
    "count": 25
  },
  {
    "id": "slay_wild_camel_50",
    "type": "creature",
    "kind": "wild_camel",
    "count": 50
  },
  {
    "id": "slay_wild_unicorn_1",
    "type": "creature",
    "kind": "wild_unicorn",
    "count": 1
  },
  {
    "id": "slay_wild_unicorn_10",
    "type": "creature",
    "kind": "wild_unicorn",
    "count": 10
  },
  {
    "id": "slay_wild_unicorn_25",
    "type": "creature",
    "kind": "wild_unicorn",
    "count": 25
  },
  {
    "id": "slay_wild_unicorn_50",
    "type": "creature",
    "kind": "wild_unicorn",
    "count": 50
  },
  {
    "id": "slay_wild_pegasus_1",
    "type": "creature",
    "kind": "wild_pegasus",
    "count": 1
  },
  {
    "id": "slay_wild_pegasus_10",
    "type": "creature",
    "kind": "wild_pegasus",
    "count": 10
  },
  {
    "id": "slay_wild_pegasus_25",
    "type": "creature",
    "kind": "wild_pegasus",
    "count": 25
  },
  {
    "id": "slay_wild_pegasus_50",
    "type": "creature",
    "kind": "wild_pegasus",
    "count": 50
  },
  {
    "id": "slay_salamander_1",
    "type": "creature",
    "kind": "salamander",
    "count": 1
  },
  {
    "id": "slay_salamander_10",
    "type": "creature",
    "kind": "salamander",
    "count": 10
  },
  {
    "id": "slay_salamander_25",
    "type": "creature",
    "kind": "salamander",
    "count": 25
  },
  {
    "id": "slay_salamander_50",
    "type": "creature",
    "kind": "salamander",
    "count": 50
  },
  {
    "id": "totalkills_10",
    "type": "totalkills",
    "count": 10
  },
  {
    "id": "totalkills_25",
    "type": "totalkills",
    "count": 25
  },
  {
    "id": "totalkills_50",
    "type": "totalkills",
    "count": 50
  },
  {
    "id": "totalkills_75",
    "type": "totalkills",
    "count": 75
  },
  {
    "id": "totalkills_100",
    "type": "totalkills",
    "count": 100
  },
  {
    "id": "totalkills_150",
    "type": "totalkills",
    "count": 150
  },
  {
    "id": "totalkills_200",
    "type": "totalkills",
    "count": 200
  },
  {
    "id": "totalkills_250",
    "type": "totalkills",
    "count": 250
  },
  {
    "id": "totalkills_300",
    "type": "totalkills",
    "count": 300
  },
  {
    "id": "totalkills_400",
    "type": "totalkills",
    "count": 400
  },
  {
    "id": "totalkills_500",
    "type": "totalkills",
    "count": 500
  },
  {
    "id": "totalkills_600",
    "type": "totalkills",
    "count": 600
  },
  {
    "id": "totalkills_750",
    "type": "totalkills",
    "count": 750
  },
  {
    "id": "totalkills_900",
    "type": "totalkills",
    "count": 900
  },
  {
    "id": "totalkills_1000",
    "type": "totalkills",
    "count": 1000
  },
  {
    "id": "totalkills_1250",
    "type": "totalkills",
    "count": 1250
  },
  {
    "id": "totalkills_1500",
    "type": "totalkills",
    "count": 1500
  },
  {
    "id": "totalkills_1750",
    "type": "totalkills",
    "count": 1750
  },
  {
    "id": "totalkills_2000",
    "type": "totalkills",
    "count": 2000
  },
  {
    "id": "totalkills_2500",
    "type": "totalkills",
    "count": 2500
  },
  {
    "id": "totalkills_3000",
    "type": "totalkills",
    "count": 3000
  },
  {
    "id": "totalkills_4000",
    "type": "totalkills",
    "count": 4000
  },
  {
    "id": "totalkills_5000",
    "type": "totalkills",
    "count": 5000
  },
  {
    "id": "totalkills_6000",
    "type": "totalkills",
    "count": 6000
  },
  {
    "id": "totalkills_7500",
    "type": "totalkills",
    "count": 7500
  },
  {
    "id": "totalkills_10000",
    "type": "totalkills",
    "count": 10000
  },
  {
    "id": "totalkills_12500",
    "type": "totalkills",
    "count": 12500
  },
  {
    "id": "totalkills_15000",
    "type": "totalkills",
    "count": 15000
  },
  {
    "id": "totalkills_20000",
    "type": "totalkills",
    "count": 20000
  },
  {
    "id": "totalkills_25000",
    "type": "totalkills",
    "count": 25000
  },
  {
    "id": "totalkills_30000",
    "type": "totalkills",
    "count": 30000
  },
  {
    "id": "totalkills_50000",
    "type": "totalkills",
    "count": 50000
  },
  {
    "id": "quests_1",
    "type": "quests",
    "count": 1
  },
  {
    "id": "quests_2",
    "type": "quests",
    "count": 2
  },
  {
    "id": "quests_3",
    "type": "quests",
    "count": 3
  },
  {
    "id": "quests_5",
    "type": "quests",
    "count": 5
  },
  {
    "id": "quests_8",
    "type": "quests",
    "count": 8
  },
  {
    "id": "quests_10",
    "type": "quests",
    "count": 10
  },
  {
    "id": "quests_15",
    "type": "quests",
    "count": 15
  },
  {
    "id": "quests_20",
    "type": "quests",
    "count": 20
  },
  {
    "id": "quests_25",
    "type": "quests",
    "count": 25
  },
  {
    "id": "quests_30",
    "type": "quests",
    "count": 30
  },
  {
    "id": "quests_40",
    "type": "quests",
    "count": 40
  },
  {
    "id": "quests_50",
    "type": "quests",
    "count": 50
  },
  {
    "id": "quests_60",
    "type": "quests",
    "count": 60
  },
  {
    "id": "quests_75",
    "type": "quests",
    "count": 75
  },
  {
    "id": "quests_90",
    "type": "quests",
    "count": 90
  },
  {
    "id": "quests_100",
    "type": "quests",
    "count": 100
  },
  {
    "id": "quests_125",
    "type": "quests",
    "count": 125
  },
  {
    "id": "quests_150",
    "type": "quests",
    "count": 150
  },
  {
    "id": "quests_175",
    "type": "quests",
    "count": 175
  },
  {
    "id": "quests_200",
    "type": "quests",
    "count": 200
  },
  {
    "id": "quests_250",
    "type": "quests",
    "count": 250
  },
  {
    "id": "quests_300",
    "type": "quests",
    "count": 300
  },
  {
    "id": "quests_350",
    "type": "quests",
    "count": 350
  },
  {
    "id": "quests_400",
    "type": "quests",
    "count": 400
  },
  {
    "id": "quests_450",
    "type": "quests",
    "count": 450
  },
  {
    "id": "quests_500",
    "type": "quests",
    "count": 500
  },
  {
    "id": "quests_600",
    "type": "quests",
    "count": 600
  },
  {
    "id": "quests_750",
    "type": "quests",
    "count": 750
  },
  {
    "id": "quests_1000",
    "type": "quests",
    "count": 1000
  },
  {
    "id": "quests_1500",
    "type": "quests",
    "count": 1500
  },
  {
    "id": "guild_f",
    "type": "guildrank",
    "rank": "F"
  },
  {
    "id": "guild_e",
    "type": "guildrank",
    "rank": "E"
  },
  {
    "id": "guild_d",
    "type": "guildrank",
    "rank": "D"
  },
  {
    "id": "guild_c",
    "type": "guildrank",
    "rank": "C"
  },
  {
    "id": "guild_b",
    "type": "guildrank",
    "rank": "B"
  },
  {
    "id": "guild_a",
    "type": "guildrank",
    "rank": "A"
  },
  {
    "id": "guild_s",
    "type": "guildrank",
    "rank": "S"
  },
  {
    "id": "guild_ss",
    "type": "guildrank",
    "rank": "SS"
  },
  {
    "id": "guild_sss",
    "type": "guildrank",
    "rank": "SSS"
  },
  {
    "id": "guild_ex",
    "type": "guildrank",
    "rank": "EX"
  },
  {
    "id": "explorer_1",
    "type": "places",
    "count": 1
  },
  {
    "id": "explorer_3",
    "type": "places",
    "count": 3
  },
  {
    "id": "explorer_5",
    "type": "places",
    "count": 5
  },
  {
    "id": "explorer_10",
    "type": "places",
    "count": 10
  },
  {
    "id": "explorer_15",
    "type": "places",
    "count": 15
  },
  {
    "id": "explorer_20",
    "type": "places",
    "count": 20
  },
  {
    "id": "explorer_25",
    "type": "places",
    "count": 25
  },
  {
    "id": "explorer_30",
    "type": "places",
    "count": 30
  },
  {
    "id": "explorer_40",
    "type": "places",
    "count": 40
  },
  {
    "id": "explorer_50",
    "type": "places",
    "count": 50
  },
  {
    "id": "explorer_60",
    "type": "places",
    "count": 60
  },
  {
    "id": "explorer_75",
    "type": "places",
    "count": 75
  },
  {
    "id": "explorer_90",
    "type": "places",
    "count": 90
  },
  {
    "id": "explorer_100",
    "type": "places",
    "count": 100
  },
  {
    "id": "explorer_125",
    "type": "places",
    "count": 125
  },
  {
    "id": "explorer_150",
    "type": "places",
    "count": 150
  },
  {
    "id": "explorer_175",
    "type": "places",
    "count": 175
  },
  {
    "id": "explorer_200",
    "type": "places",
    "count": 200
  },
  {
    "id": "explorer_250",
    "type": "places",
    "count": 250
  },
  {
    "id": "explorer_300",
    "type": "places",
    "count": 300
  },
  {
    "id": "survivor_1",
    "type": "days",
    "count": 1
  },
  {
    "id": "survivor_2",
    "type": "days",
    "count": 2
  },
  {
    "id": "survivor_3",
    "type": "days",
    "count": 3
  },
  {
    "id": "survivor_5",
    "type": "days",
    "count": 5
  },
  {
    "id": "survivor_7",
    "type": "days",
    "count": 7
  },
  {
    "id": "survivor_10",
    "type": "days",
    "count": 10
  },
  {
    "id": "survivor_14",
    "type": "days",
    "count": 14
  },
  {
    "id": "survivor_21",
    "type": "days",
    "count": 21
  },
  {
    "id": "survivor_30",
    "type": "days",
    "count": 30
  },
  {
    "id": "survivor_45",
    "type": "days",
    "count": 45
  },
  {
    "id": "survivor_60",
    "type": "days",
    "count": 60
  },
  {
    "id": "survivor_75",
    "type": "days",
    "count": 75
  },
  {
    "id": "survivor_90",
    "type": "days",
    "count": 90
  },
  {
    "id": "survivor_100",
    "type": "days",
    "count": 100
  },
  {
    "id": "survivor_125",
    "type": "days",
    "count": 125
  },
  {
    "id": "survivor_150",
    "type": "days",
    "count": 150
  },
  {
    "id": "survivor_180",
    "type": "days",
    "count": 180
  },
  {
    "id": "survivor_200",
    "type": "days",
    "count": 200
  },
  {
    "id": "survivor_250",
    "type": "days",
    "count": 250
  },
  {
    "id": "survivor_300",
    "type": "days",
    "count": 300
  },
  {
    "id": "survivor_365",
    "type": "days",
    "count": 365
  },
  {
    "id": "survivor_500",
    "type": "days",
    "count": 500
  },
  {
    "id": "level_5",
    "type": "level",
    "count": 5
  },
  {
    "id": "level_10",
    "type": "level",
    "count": 10
  },
  {
    "id": "level_20",
    "type": "level",
    "count": 20
  },
  {
    "id": "level_30",
    "type": "level",
    "count": 30
  },
  {
    "id": "level_40",
    "type": "level",
    "count": 40
  },
  {
    "id": "level_50",
    "type": "level",
    "count": 50
  },
  {
    "id": "level_75",
    "type": "level",
    "count": 75
  },
  {
    "id": "level_100",
    "type": "level",
    "count": 100
  },
  {
    "id": "level_150",
    "type": "level",
    "count": 150
  },
  {
    "id": "level_200",
    "type": "level",
    "count": 200
  },
  {
    "id": "level_250",
    "type": "level",
    "count": 250
  },
  {
    "id": "level_300",
    "type": "level",
    "count": 300
  },
  {
    "id": "level_350",
    "type": "level",
    "count": 350
  },
  {
    "id": "level_400",
    "type": "level",
    "count": 400
  },
  {
    "id": "level_500",
    "type": "level",
    "count": 500
  },
  {
    "id": "level_600",
    "type": "level",
    "count": 600
  },
  {
    "id": "level_700",
    "type": "level",
    "count": 700
  },
  {
    "id": "level_800",
    "type": "level",
    "count": 800
  },
  {
    "id": "level_900",
    "type": "level",
    "count": 900
  },
  {
    "id": "level_1000",
    "type": "level",
    "count": 1000
  },
  {
    "id": "items_10",
    "type": "items",
    "count": 10
  },
  {
    "id": "items_25",
    "type": "items",
    "count": 25
  },
  {
    "id": "items_50",
    "type": "items",
    "count": 50
  },
  {
    "id": "items_75",
    "type": "items",
    "count": 75
  },
  {
    "id": "items_100",
    "type": "items",
    "count": 100
  },
  {
    "id": "items_150",
    "type": "items",
    "count": 150
  },
  {
    "id": "items_200",
    "type": "items",
    "count": 200
  },
  {
    "id": "seen_5",
    "type": "seen",
    "count": 5
  },
  {
    "id": "seen_10",
    "type": "seen",
    "count": 10
  },
  {
    "id": "seen_15",
    "type": "seen",
    "count": 15
  },
  {
    "id": "seen_20",
    "type": "seen",
    "count": 20
  },
  {
    "id": "seen_25",
    "type": "seen",
    "count": 25
  },
  {
    "id": "seen_30",
    "type": "seen",
    "count": 30
  },
  {
    "id": "seen_40",
    "type": "seen",
    "count": 40
  },
  {
    "id": "seen_50",
    "type": "seen",
    "count": 50
  },
  {
    "id": "seen_60",
    "type": "seen",
    "count": 60
  },
  {
    "id": "seen_70",
    "type": "seen",
    "count": 70
  },
  {
    "id": "all_goals",
    "type": "goals"
  },
  {
    "id": "titan_breaker",
    "type": "creature",
    "kind": "unmade",
    "count": 1
  },
  {
    "id": "behemoth_feller",
    "type": "creature",
    "kind": "behemoth",
    "count": 1
  },
  {
    "id": "dragon_lord",
    "type": "creature",
    "kind": "dragon",
    "count": 10
  },
  {
    "id": "kraken_scourge",
    "type": "creature",
    "kind": "kraken",
    "count": 5
  },
  {
    "id": "leviathan_bane",
    "type": "creature",
    "kind": "leviathan",
    "count": 5
  },
  {
    "id": "hydra_severer",
    "type": "creature",
    "kind": "hydra",
    "count": 5
  },
  {
    "id": "archon_smiter",
    "type": "creature",
    "kind": "archon",
    "count": 5
  },
  {
    "id": "stormgiant_toppler",
    "type": "creature",
    "kind": "stormgiant",
    "count": 5
  },
  {
    "id": "apex_griffin_100",
    "type": "creature",
    "kind": "griffin",
    "count": 100
  },
  {
    "id": "apex_manticore_100",
    "type": "creature",
    "kind": "manticore",
    "count": 100
  },
  {
    "id": "apex_cockatrice_100",
    "type": "creature",
    "kind": "cockatrice",
    "count": 100
  },
  {
    "id": "apex_wendigo_100",
    "type": "creature",
    "kind": "wendigo",
    "count": 100
  },
  {
    "id": "apex_leshy_100",
    "type": "creature",
    "kind": "leshy",
    "count": 100
  },
  {
    "id": "apex_barghest_100",
    "type": "creature",
    "kind": "barghest",
    "count": 100
  },
  {
    "id": "apex_kitsune_100",
    "type": "creature",
    "kind": "kitsune",
    "count": 100
  },
  {
    "id": "apex_peryton_100",
    "type": "creature",
    "kind": "peryton",
    "count": 100
  },
  {
    "id": "apex_bloomwyrm_100",
    "type": "creature",
    "kind": "bloomwyrm",
    "count": 100
  },
  {
    "id": "apex_troll_100",
    "type": "creature",
    "kind": "troll",
    "count": 100
  },
  {
    "id": "apex_direbear_100",
    "type": "creature",
    "kind": "direbear",
    "count": 100
  },
  {
    "id": "apex_werewolf_100",
    "type": "creature",
    "kind": "werewolf",
    "count": 100
  },
  {
    "id": "apex_sandworm_100",
    "type": "creature",
    "kind": "sandworm",
    "count": 100
  },
  {
    "id": "apex_sphinx_100",
    "type": "creature",
    "kind": "sphinx",
    "count": 100
  },
  {
    "id": "apex_dunescorpion_100",
    "type": "creature",
    "kind": "dunescorpion",
    "count": 100
  },
  {
    "id": "apex_cyclops_100",
    "type": "creature",
    "kind": "cyclops",
    "count": 100
  },
  {
    "id": "apex_roc_100",
    "type": "creature",
    "kind": "roc",
    "count": 100
  },
  {
    "id": "apex_wyvern_100",
    "type": "creature",
    "kind": "wyvern",
    "count": 100
  },
  {
    "id": "apex_yeti_100",
    "type": "creature",
    "kind": "yeti",
    "count": 100
  },
  {
    "id": "apex_jotun_100",
    "type": "creature",
    "kind": "jotun",
    "count": 100
  },
  {
    "id": "apex_icedrake_100",
    "type": "creature",
    "kind": "icedrake",
    "count": 100
  },
  {
    "id": "apex_mammoth_100",
    "type": "creature",
    "kind": "mammoth",
    "count": 100
  },
  {
    "id": "apex_amarok_100",
    "type": "creature",
    "kind": "amarok",
    "count": 100
  },
  {
    "id": "apex_icewraith_100",
    "type": "creature",
    "kind": "icewraith",
    "count": 100
  },
  {
    "id": "apex_dragon_100",
    "type": "creature",
    "kind": "dragon",
    "count": 100
  },
  {
    "id": "apex_phoenix_100",
    "type": "creature",
    "kind": "phoenix",
    "count": 100
  },
  {
    "id": "apex_ifrit_100",
    "type": "creature",
    "kind": "ifrit",
    "count": 100
  },
  {
    "id": "apex_cerberus_100",
    "type": "creature",
    "kind": "cerberus",
    "count": 100
  },
  {
    "id": "apex_basilisk_100",
    "type": "creature",
    "kind": "basilisk",
    "count": 100
  },
  {
    "id": "apex_banshee_100",
    "type": "creature",
    "kind": "banshee",
    "count": 100
  },
  {
    "id": "apex_thunderbird_100",
    "type": "creature",
    "kind": "thunderbird",
    "count": 100
  },
  {
    "id": "apex_minotaur_100",
    "type": "creature",
    "kind": "minotaur",
    "count": 100
  },
  {
    "id": "apex_chimera_100",
    "type": "creature",
    "kind": "chimera",
    "count": 100
  },
  {
    "id": "apex_megalodon_100",
    "type": "creature",
    "kind": "megalodon",
    "count": 100
  },
  {
    "id": "apex_kraken_100",
    "type": "creature",
    "kind": "kraken",
    "count": 100
  },
  {
    "id": "apex_leviathan_100",
    "type": "creature",
    "kind": "leviathan",
    "count": 100
  },
  {
    "id": "apex_thornback_100",
    "type": "creature",
    "kind": "thornback",
    "count": 100
  },
  {
    "id": "apex_moonmoth_100",
    "type": "creature",
    "kind": "moonmoth",
    "count": 100
  },
  {
    "id": "apex_strawwight_100",
    "type": "creature",
    "kind": "strawwight",
    "count": 100
  },
  {
    "id": "apex_hookbeak_100",
    "type": "creature",
    "kind": "hookbeak",
    "count": 100
  },
  {
    "id": "apex_dunevulture_100",
    "type": "creature",
    "kind": "dunevulture",
    "count": 100
  },
  {
    "id": "apex_sabrecat_100",
    "type": "creature",
    "kind": "sabrecat",
    "count": 100
  },
  {
    "id": "apex_gargoyle_100",
    "type": "creature",
    "kind": "gargoyle",
    "count": 100
  },
  {
    "id": "apex_stormmare_100",
    "type": "creature",
    "kind": "stormmare",
    "count": 100
  },
  {
    "id": "apex_qilin_100",
    "type": "creature",
    "kind": "qilin",
    "count": 100
  },
  {
    "id": "apex_harvestwraith_100",
    "type": "creature",
    "kind": "harvestwraith",
    "count": 100
  },
  {
    "id": "apex_hailstag_100",
    "type": "creature",
    "kind": "hailstag",
    "count": 100
  },
  {
    "id": "apex_anglerking_100",
    "type": "creature",
    "kind": "anglerking",
    "count": 100
  },
  {
    "id": "apex_webmother_100",
    "type": "creature",
    "kind": "webmother",
    "count": 100
  },
  {
    "id": "apex_sunscarab_100",
    "type": "creature",
    "kind": "sunscarab",
    "count": 100
  },
  {
    "id": "apex_rimewyrm_100",
    "type": "creature",
    "kind": "rimewyrm",
    "count": 100
  },
  {
    "id": "apex_gravedrake_100",
    "type": "creature",
    "kind": "gravedrake",
    "count": 100
  },
  {
    "id": "apex_whitedragon_100",
    "type": "creature",
    "kind": "whitedragon",
    "count": 100
  },
  {
    "id": "apex_bluedragon_100",
    "type": "creature",
    "kind": "bluedragon",
    "count": 100
  },
  {
    "id": "apex_browndragon_100",
    "type": "creature",
    "kind": "browndragon",
    "count": 100
  },
  {
    "id": "apex_greendragon_100",
    "type": "creature",
    "kind": "greendragon",
    "count": 100
  },
  {
    "id": "apex_firedragon_100",
    "type": "creature",
    "kind": "firedragon",
    "count": 100
  },
  {
    "id": "apex_mesacolossus_100",
    "type": "creature",
    "kind": "mesacolossus",
    "count": 100
  },
  {
    "id": "apex_cinderwyrm_100",
    "type": "creature",
    "kind": "cinderwyrm",
    "count": 100
  },
  {
    "id": "apex_stormgiant_100",
    "type": "creature",
    "kind": "stormgiant",
    "count": 100
  },
  {
    "id": "apex_archon_100",
    "type": "creature",
    "kind": "archon",
    "count": 100
  },
  {
    "id": "apex_mosshound_100",
    "type": "creature",
    "kind": "mosshound",
    "count": 100
  },
  {
    "id": "apex_stormcrow_100",
    "type": "creature",
    "kind": "stormcrow",
    "count": 100
  },
  {
    "id": "apex_glasswalker_100",
    "type": "creature",
    "kind": "glasswalker",
    "count": 100
  },
  {
    "id": "apex_hydra_100",
    "type": "creature",
    "kind": "hydra",
    "count": 100
  },
  {
    "id": "apex_behemoth_100",
    "type": "creature",
    "kind": "behemoth",
    "count": 100
  },
  {
    "id": "apex_titan_100",
    "type": "creature",
    "kind": "titan",
    "count": 100
  },
  ...LEGENDARY_SLAY_RULES,
  { id: 'merc_slayer_1', type: 'mercenary_kills', count: 1 },
  { id: 'merc_slayer_3', type: 'mercenary_kills', count: 3 },
  { id: 'merc_slayer_5', type: 'mercenary_kills', count: 5 },
  { id: 'merc_slayer_10', type: 'mercenary_kills', count: 10 },
  { id: 'merc_slayer_15', type: 'mercenary_kills', count: 15 },
  { id: 'merc_slayer_25', type: 'mercenary_kills', count: 25 },
  { id: 'guild_defier_5', type: 'guild_hunter_kills', count: 5 },
  { id: 'merc_slayer_35', type: 'mercenary_kills', count: 35 },
  { id: 'merc_slayer_50', type: 'mercenary_unique', count: 50 },
  { id: 'merc_slayer_60', type: 'mercenary_unique', count: 60 },
  { id: 'merc_lord', type: 'mercenary_unique', count: 70 },
  { id: 'merc_king', type: 'mercenary_unique', count: 80 },
  { id: 'merc_overlord', type: 'mercenary_unique', count: 90 },
  { id: 'merc_slayer_100', type: 'mercenary_unique', count: 100 },
  // Royal, Heroic, and Story Achievement unlock rules
  { id: 'title_adventurer', type: 'adventurer_milestone' },
  { id: 'title_baron', type: 'baron_milestone' },
  { id: 'title_protector', type: 'protector_milestone' },
  { id: 'title_artisan_master', type: 'questline_done', questline: 'forge' },
  { id: 'title_peacemaker', type: 'story_done' },
  { id: 'title_champion', type: 'champion_milestone' },
  { id: 'title_lord', type: 'lord_milestone' },
  { id: 'title_commander', type: 'commander_milestone' },
  { id: 'title_hero', type: 'hero_milestone' },
  { id: 'title_king', type: 'king_milestone' },
  { id: 'title_seal_bearer', type: 'twelve_done' },
  { id: 'title_grand_hero', type: 'grand_hero_milestone' },
  { id: 'title_high_king', type: 'high_king_milestone' },
  { id: 'title_legend', type: 'legend_milestone' },
  { id: 'title_world_saver', type: 'questline_done', questline: 'sovereign', orBound: true },
  { id: 'title_emperor', type: 'emperor_milestone' },
  { id: 'title_fortress_breaker', type: 'fortresses_liberated', count: 5 },
  { id: 'title_iron_company_bane', type: 'merc_story_milestone', quests: 20, fortresses: 12 },
  { id: 'title_world_chronicler', type: 'world_story_count', count: 50 },
  { id: 'title_hesper_archon', type: 'hesper_archon_milestone', quests: 120, fortresses: 30 },
];
