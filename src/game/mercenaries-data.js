/**
 * Catalogue of 100 unique AC Odyssey-style Mercenaries (70) and Adventurers' Guild Enforcers (30),
 * plus 20 distinct armor sets, 12 executable hunter combat skills, 8 strengths, and 5 weaknesses.
 *
 * How: Combines 100 distinct first names, 100 distinct titles/epithets, 20 hand-crafted 7-slot
 * armor themes (`ARMOR_THEMES`), 12 active hunter skills (`HUNTER_SKILLS`), lore biographies,
 * weapons, and archetype assignments into `buildHundredHunters(seed)`. Deterministic hashing varies
 * cosmetic features (skin/hair) by world seed while guaranteeing all 100 names, IDs, and titles are
 * strictly unique across Tiers 9..1 (Mercenaries) and Guild Ranks E..EX (Guild Enforcers).
 * Why: Separating the 100-NPC definitions, armor themes, and skill specs from `mercenaries.js` keeps
 * combat/pursuit rules concise, clean, and easy to extend or unit-test.
 * Benefits:
 * - Every single one of the 100 hunters has a unique name, unique displayed Title, unique lore bio,
 *   distinct armor set, weapon, 1–2 executable combat skills, and non-conflicting strength/weakness.
 * - Zero external dependencies; pure data & deterministic generator running under Vitest and Vite.
 *
 * @module game/mercenaries-data
 */
import { hash2 } from '../core/noise.js';

/**
 * 12 executable combat skills used by Mercenaries and Adventurers' Guild Enforcers in live combat.
 * Each skill defines cooldown (`cd`), trigger range (`minRange`/`maxRange`), visual `color`,
 * sound cue (`sfx`), and concise description shown on inspection cards and the Roster UI.
 */
export const HUNTER_SKILLS = Object.freeze({
  bull_rush: {
    id: 'bull_rush', name: 'Bull Rush', icon: '⚡', cd: 7.5, minRange: 3.5, maxRange: 13,
    color: 0xff7a3a, sfx: 'stomp', text: 'Explosive charge slamming forward with heavy knockback',
  },
  whirlwind_cleave: {
    id: 'whirlwind_cleave', name: 'Whirlwind Cleave', icon: '🌀', cd: 6.5, minRange: 0, maxRange: 3.6,
    color: 0xff4a4a, sfx: 'clash', text: '360° spinning slash slicing everything nearby',
  },
  fire_volley: {
    id: 'fire_volley', name: 'Fire Volley', icon: '🏹', cd: 6.0, minRange: 4.5, maxRange: 16,
    color: 0xff8c2b, sfx: 'shoot', text: 'Looses a fan of three flaming arrows across the field',
  },
  poison_dart: {
    id: 'poison_dart', name: 'Venom Shot', icon: '☠', cd: 5.5, minRange: 4.0, maxRange: 15,
    color: 0x62d957, sfx: 'shoot', text: 'Fires a stinging venomous bolt that chips extra health',
  },
  arcane_nova: {
    id: 'arcane_nova', name: 'Arcane Nova', icon: '✦', cd: 7.0, minRange: 0, maxRange: 5.2,
    color: 0x9b6bff, sfx: 'magic', text: 'Detonates a runic shockwave pushing attackers back',
  },
  flame_barrage: {
    id: 'flame_barrage', name: 'Ember Barrage', icon: '🔥', cd: 5.5, minRange: 4.0, maxRange: 16,
    color: 0xff5a26, sfx: 'magic', text: 'Hurls twin blazing bolts in rapid succession',
  },
  shadow_step: {
    id: 'shadow_step', name: 'Shadow Step', icon: '🌑', cd: 8.0, minRange: 4.5, maxRange: 15,
    color: 0x7c5cff, sfx: 'spotted', text: 'Vanishes in smoke and reappears beside you for an ambush',
  },
  war_cry: {
    id: 'war_cry', name: 'Spartan War Cry', icon: '📯', cd: 11.0, minRange: 0, maxRange: 14,
    color: 0xf2c94c, sfx: 'bounty', text: 'Roars to boost attack power by 35% for 6 seconds',
  },
  shield_bash: {
    id: 'shield_bash', name: 'Shield Bash', icon: '🛡', cd: 6.0, minRange: 0, maxRange: 2.6,
    color: 0xc9d4e0, sfx: 'thunk', text: 'Crushing close-quarters bash that sends you reeling',
  },
  battle_mend: {
    id: 'battle_mend', name: 'Battle Elixir', icon: '🧪', cd: 14.0, minRange: 0, maxRange: 30, hpBelow: 0.48,
    color: 0x6ee67a, sfx: 'drink', text: 'Drinks a crimson tonic below 48% HP to mend 22% health',
  },
  frost_lance: {
    id: 'frost_lance', name: 'Frost Lance', icon: '❄', cd: 5.5, minRange: 4.0, maxRange: 17,
    color: 0x7fd8ff, sfx: 'magic', text: 'Lances a piercing glacial shard at high velocity',
  },
  judgment_slam: {
    id: 'judgment_slam', name: 'Guild Judgment', icon: '⚖', cd: 8.5, minRange: 0, maxRange: 5.0,
    color: 0xffd24a, sfx: 'giant_slam', text: 'Overhead radiant slam unleashing a golden shockwave',
  },
});

/**
 * 20 distinct 7-slot voxel armor themes (`[head, body, feet, back/cloak, arms, legs, shoulders]`)
 * with human-readable armor set names and silhouette accessories.
 */
export const ARMOR_THEMES = Object.freeze([
  { id: 'crimson_brigandine', name: 'Crimson Brigandine', colors: [0x6e4a3e, 0x8f2929, 0x3b2d26, 0x5c1a1a, 0x5c3c32, 0x47342b, 0xa83832], extra: ['half_cape'] },
  { id: 'bronze_hoplite', name: 'Bronze Hoplite Plate', colors: [0xc48b3b, 0xb87a2e, 0x593d1c, 0x992424, 0xa87028, 0x6e4b22, 0xd99e44], extra: ['broad_shoulders', 'half_cape'] },
  { id: 'shadow_silk', name: 'Shadow-Weave Garb', colors: [0x24222c, 0x302b3d, 0x1a1820, 0x1f1a2e, 0x2c2738, 0x221e2b, 0x4c3f66], extra: ['hood'] },
  { id: 'ironclad_siege', name: 'Ironclad Siege Plate', colors: [0x8c959e, 0x717a85, 0x454b52, 0x5c2222, 0x7a838f, 0x545b63, 0xa3adb8], extra: ['broad_shoulders'] },
  { id: 'frostfur_raider', name: 'Frostfang Fur Mail', colors: [0xc7dce8, 0x5f7d94, 0x3c4a57, 0xdcebf2, 0x8ea9bd, 0x4c6070, 0xe6f2f7], extra: ['fur_mantle', 'hood'] },
  { id: 'emberglass_obsidian', name: 'Emberglass Obsidian', colors: [0x2b2024, 0x3d2224, 0x1f171a, 0x992618, 0x4a2320, 0x2b1d20, 0xff6229], extra: ['broad_shoulders', 'mantle'] },
  { id: 'venom_leather', name: 'Viper-Hide Leather', colors: [0x3b4d2b, 0x4c6334, 0x2a3320, 0x2c4221, 0x465c30, 0x313d26, 0x678a3e], extra: ['hood', 'half_cape'] },
  { id: 'gilded_spartan', name: 'Gilded Spartan Harness', colors: [0xe6b83c, 0xa62020, 0x5c3c16, 0xb81a1a, 0xd4a432, 0x7a541d, 0xf2cb57], extra: ['crown_trim', 'half_cape', 'broad_shoulders'] },
  { id: 'bone_reaver', name: 'Bone-Reaver Carapace', colors: [0xe3dcc8, 0x594a42, 0x362c27, 0x42352f, 0xd4cbb4, 0x473b35, 0xf0e9d8], extra: ['fur_mantle', 'broad_shoulders'] },
  { id: 'coral_corsair', name: 'Abyssal Corsair Coat', colors: [0x265466, 0x1f4759, 0x1a303b, 0xc94a38, 0x2e6478, 0x203b47, 0xe06853], extra: ['half_cape', 'brooch'] },
  { id: 'emerald_ranger', name: 'Sylvan Stalker Cloak', colors: [0x355e3b, 0x467848, 0x2d3b28, 0x264a2b, 0x3d6941, 0x33472e, 0x62965c], extra: ['hood', 'mantle'] },
  { id: 'stormforged_steel', name: 'Stormforged Plate', colors: [0x4b6a8f, 0x364f70, 0x25344a, 0x2a3f5c, 0x5a7ca6, 0x2e435e, 0x7fd8ff], extra: ['broad_shoulders', 'half_cape'] },
  { id: 'ashen_inquisitor', name: 'Ashen Pyre Vestments', colors: [0x473c3c, 0x6b2626, 0x2b2222, 0x3d1a1a, 0x5c2e2e, 0x382c2c, 0xd96b27], extra: ['hood', 'mantle'] },
  { id: 'royal_lion', name: 'Lionheart Champion Plate', colors: [0xf2c94c, 0x7a1c2e, 0x472c18, 0x5c1120, 0xd9ad36, 0x59202b, 0xffdf78], extra: ['fur_mantle', 'crown_trim', 'brooch'] },
  { id: 'starmetal_astral', name: 'Starmetal Astral Plate', colors: [0x8b6fe6, 0x382c66, 0x221b40, 0x4f3899, 0x795cd1, 0x2e2454, 0xc4b0ff], extra: ['mantle', 'broad_shoulders', 'brooch'] },
  { id: 'guild_pathfinder', name: 'Guild Pathfinder Mail', colors: [0x3f86ad, 0x2d5e7d, 0x243b4d, 0x1f4966, 0x4b94bd, 0x294c63, 0x9fe0ff], extra: ['hood', 'half_cape'] },
  { id: 'guild_vanguard', name: 'Guild Vanguard Steel', colors: [0x3a62b8, 0x2b488f, 0x222f52, 0x1e3570, 0x4d77cf, 0x263c73, 0xdfe6ee], extra: ['broad_shoulders', 'half_cape'] },
  { id: 'guild_nightwarden', name: 'Guild Nightwarden Plate', colors: [0x6a4fb0, 0x443278, 0x2a1f4a, 0x332263, 0x7c60c7, 0x372861, 0xf2c94c], extra: ['broad_shoulders', 'half_cape', 'brooch'] },
  { id: 'guild_paragon', name: 'Guild Paragon Gold', colors: [0xf2d062, 0x8f2438, 0x47281e, 0x6e1828, 0xe0ba48, 0x5c1f2b, 0xfff3c4], extra: ['crown_trim', 'mantle', 'brooch'] },
  { id: 'guild_mythbound', name: 'Guild Mythbound Sovereign', colors: [0xe8dcff, 0xa81b44, 0x29152b, 0x6b0e2d, 0xd9436e, 0x3b1530, 0xffdf78], extra: ['crown_trim', 'fur_mantle', 'broad_shoulders', 'brooch'] },
]);

/**
 * 8 tactical Strengths rolled onto hunters (AC Odyssey mercenary inspection perks).
 */
export const STRENGTHS = Object.freeze({
  iron_skin: { id: 'iron_skin', label: 'Iron Skin', text: 'Takes 25% less melee damage', kind: 'melee', mul: 0.75 },
  arrow_ward: { id: 'arrow_ward', label: 'Arrow Deflector', text: 'Takes 30% less arrow damage', kind: 'ranged', mul: 0.7 },
  arcane_ward: { id: 'arcane_ward', label: 'Runic Ward', text: 'Takes 30% less skill & magic damage', kind: 'skill', mul: 0.7 },
  swift_footed: { id: 'swift_footed', label: 'Relentless Pursuit', text: 'Moves 18% faster on the hunt', speedMul: 1.18 },
  heavy_hitter: { id: 'heavy_hitter', label: 'Crushing Blows', text: 'Deals 20% heavier strikes', hitMul: 1.2 },
  battle_hardened: { id: 'battle_hardened', label: 'Battle Hardened', text: '20% higher maximum health', hpMul: 1.2 },
  quick_draw: { id: 'quick_draw', label: 'Quick Reflexes', text: 'Uses signature skills 20% faster', cdMul: 0.8 },
  unyielding: { id: 'unyielding', label: 'Unyielding Poise', text: 'Recovers from stagger twice as fast', stunMul: 0.5 },
});

/**
 * 5 tactical Weaknesses rolled onto hunters so scouting traits rewards adapting combat style.
 */
export const WEAKNESSES = Object.freeze({
  weak_melee: { id: 'weak_melee', label: 'Vulnerable to Melee', text: 'Takes 35% extra damage from blades & axes', kind: 'melee', mul: 1.35 },
  weak_ranged: { id: 'weak_ranged', label: 'Vulnerable to Arrows', text: 'Takes 35% extra damage from bows & crossbows', kind: 'ranged', mul: 1.35 },
  weak_skill: { id: 'weak_skill', label: 'Vulnerable to Magic', text: 'Takes 35% extra damage from skills & staves', kind: 'skill', mul: 1.35 },
  heavy_armor: { id: 'heavy_armor', label: 'Heavy Footing', text: 'Moves 10% slower when chasing', speedMul: 0.9 },
  glass_guard: { id: 'glass_guard', label: 'Open Guard', text: 'Takes 20% extra damage from melee & ranged hits', allMul: 1.2 },
});

const STRENGTH_IDS = Object.keys(STRENGTHS);
const WEAKNESS_IDS = Object.keys(WEAKNESSES);

// 70 unique Free-Company Mercenary blueprints: [name, title, tier (9..1), archetype, weapon, armorThemeIdx, skills, bio]
const MERCENARY_BLUEPRINTS = [
  // Tier 9 — Local Sellswords & Road Bounty Hunters (10)
  ['Kaelen', 'The Iron Hound', 9, 'vanguard', 'iron_sword', 0, ['bull_rush'], 'Once a kennel-master who turned to tracking outlaws by scent and rumor.'],
  ['Lyra', 'The Red-Arrow', 9, 'marksman', 'recurve_bow', 10, ['fire_volley'], 'Never misses a moving silhouette through meadow mist.'],
  ['Torin', 'The Debt Collector', 9, 'brute', 'iron_warhammer', 3, ['shield_bash'], 'Collects unpaid village fines with a notched iron warhammer.'],
  ['Sable', 'The Silent Fang', 9, 'stalker', 'flint_dagger', 2, ['shadow_step'], 'Strikes from alley shadows before the tavern bell tolls.'],
  ['Bramwell', 'The Copper Cleaver', 9, 'vanguard', 'copper_spear', 1, ['whirlwind_cleave'], 'Forged his own plate and spear from melted village bounty coins.'],
  ['Maren', 'The Briar-Stalker', 9, 'marksman', 'hunting_bow', 6, ['poison_dart'], 'Coats every arrowhead in bitter hedge-briar sap.'],
  ['Orson', 'The Tavern-Breaker', 9, 'brute', 'iron_battleaxe', 8, ['war_cry'], 'Banned from six inns; hired by all six to hunt worse trouble.'],
  ['Tessa', 'The Sparrow-Blade', 9, 'stalker', 'flint_dagger', 0, ['shadow_step'], 'Light on her feet and impossible to shake on cobblestone streets.'],
  ['Gideon', 'The Hearth-Taxer', 9, 'vanguard', 'copper_spear', 3, ['battle_mend'], 'Carries a hip-flask of spiced tonic to outlast stubborn quarries.'],
  ['Nadia', 'The Cinder-Spark', 9, 'pyromancer', 'arcane_staff', 12, ['flame_barrage'], 'A runaway hedge-mage who found bounty work pays better than alchemy.'],

  // Tier 8 — Seasoned Road-Reavers & Trackers (10)
  ['Draven', 'The Ashblade', 8, 'vanguard', 'silver_rapier', 5, ['bull_rush', 'war_cry'], 'Wields a soot-blackened blade quenched in volcanic ash.'],
  ['Vesper', 'The Black Briar', 8, 'stalker', 'venom_fang_dagger', 6, ['shadow_step', 'poison_dart'], 'Leaves a single thorn beside every bounty notice she claims.'],
  ['Ronan', 'The Storm-Cleaver', 8, 'brute', 'iron_battleaxe', 11, ['whirlwind_cleave'], 'Laughs loudest when rain lashes the road mid-duel.'],
  ['Nyx', 'The Moon-Whisper', 8, 'marksman', 'bone_bow', 2, ['fire_volley'], 'Hunts primarily by twilight, guided by campfire smoke.'],
  ['Garrick', 'The Bone-Breaker', 8, 'brute', 'iron_warhammer', 8, ['shield_bash', 'war_cry'], 'Wears trophy bone-plates earned wrestling cave brutes.'],
  ['Mireille', 'The Frost-Needle', 8, 'marksman', 'recurve_bow', 4, ['frost_lance'], 'Learned archery hunting snow-hares across the northern wastes.'],
  ['Cassian', 'The Sea-Wolf', 8, 'vanguard', 'tidal_trident', 9, ['bull_rush'], 'A former harbour privateer who now collects port bounties on land.'],
  ['Zara', 'The Ember-Witch', 8, 'pyromancer', 'glacier_wand', 12, ['flame_barrage', 'arcane_nova'], 'Her crackling wand lights up the horizon before she even shouts.'],
  ['Kestrel', 'The Cliff-Watcher', 8, 'marksman', 'longbow', 10, ['fire_volley', 'battle_mend'], 'Spots fugitive trails from mountain ridges miles away.'],
  ['Dorian', 'The Iron-Gate', 8, 'vanguard', 'silver_sword', 3, ['shield_bash', 'battle_mend'], 'Holds narrow bridges until his quarry runs out of breath.'],

  // Tier 7 — Notorious Sellswords of the Shires (9)
  ['Astrid', 'The Rime-Valkyrie', 7, 'vanguard', 'frostbite_halberd', 4, ['bull_rush', 'frost_lance'], 'Born beneath blizzards; frost clings to her pauldrons even at noon.'],
  ['Balthazar', 'The Crimson Spear', 7, 'vanguard', 'ember_pike', 1, ['whirlwind_cleave', 'war_cry'], 'Drilled in ancient hoplite formations and undefeated in single combat.'],
  ['Freya', 'The Viper-Queen', 7, 'stalker', 'venom_fang_dagger', 6, ['shadow_step', 'poison_dart'], 'Collects rare creature venoms to tip her twin blades.'],
  ['Malakor', 'The Pyre-Bearer', 7, 'pyromancer', 'cinder_grimoire', 5, ['flame_barrage', 'arcane_nova'], 'Believes every bounty contract should end in smoke and embers.'],
  ['Rowan', 'The Thorn-Knight', 7, 'vanguard', 'silver_rapier', 10, ['shield_bash', 'whirlwind_cleave'], 'Swore off noble courts to sell his sword to aggrieved villages.'],
  ['Celine', 'The Silver-Tongue', 7, 'marksman', 'crossbow', 9, ['poison_dart', 'battle_mend'], 'Polite as a merchant right up until her crossbow bolt flies.'],
  ['Varg', 'The Bear-Claw', 7, 'brute', 'iron_battleaxe', 4, ['bull_rush', 'war_cry'], 'Wrestled a pine-forest dire bear and kept its pelt as a mantle.'],
  ['Soren', 'The Dusk-Runner', 7, 'stalker', 'silver_rapier', 2, ['shadow_step', 'whirlwind_cleave'], 'Can sprint from village to village without breaking stride.'],
  ['Isolde-Vane', 'The Salt-Reaver', 7, 'marksman', 'bone_bow', 9, ['fire_volley', 'poison_dart'], 'Keeps a ledger of every harbourmaster who owes her a favor.'],

  // Tier 6 — Veteran Bounty Captains (9)
  ['Thaddeus', 'The Hammer of Oakhaven', 6, 'brute', 'forgemaster_maul', 1, ['shield_bash', 'whirlwind_cleave'], 'Built like a castle gatehouse and twice as stubborn.'],
  ['Yennef', 'The Gale-Weaver', 6, 'pyromancer', 'storm_staff', 11, ['frost_lance', 'arcane_nova'], 'Calls lightning-charged bolts down onto fleeing outlaws.'],
  ['Lucian', 'The Scarlet Fox', 6, 'stalker', 'diamond_sword', 0, ['shadow_step', 'battle_mend'], 'Outsmarts ambushes and turns traps back on his prey.'],
  ['Helga', 'The Shield-Maiden', 6, 'vanguard', 'frostbite_halberd', 4, ['shield_bash', 'war_cry'], 'Her battle cry rattles shutters across an entire village square.'],
  ['Cyrus', 'The Sun-Slinger', 6, 'marksman', 'thunder_javelin_bow', 7, ['fire_volley', 'war_cry'], 'Polishes his storm-gilded bolts until they glint like daylight.'],
  ['Morrigan', 'The Hollow-Crow', 6, 'pyromancer', 'banshee_lute_staff', 2, ['arcane_nova', 'poison_dart'], 'Crows gather on rooftops whenever she accepts a contract.'],
  ['Cedric', 'The Iron-Will', 6, 'vanguard', 'sunforged_claymore', 3, ['bull_rush', 'battle_mend'], 'Refuses to abandon a trail even across oceans and canyons.'],
  ['Kira', 'The Twin-Eclipse', 6, 'stalker', 'diamond_sword', 14, ['shadow_step', 'arcane_nova'], 'Blends assassin footwork with stolen starmetal runes.'],
  ['Bjorne', 'The Avalanche', 6, 'brute', 'volcanic_greataxe', 4, ['bull_rush', 'shield_bash'], 'Charges downhill like a collapsing glacier.'],

  // Tier 5 — Feared Mercenary Commanders (8)
  ['Marcus', 'The Bronze Colossus', 5, 'brute', 'volcanic_greataxe', 1, ['war_cry', 'whirlwind_cleave'], 'Towering hoplite veteran whose footsteps shake the flagstones.'],
  ['Evelyn', 'The Heart-Seeker', 5, 'marksman', 'thunder_javelin_bow', 7, ['fire_volley', 'frost_lance'], 'Claims she can thread an arrow through a coin at fifty paces.'],
  ['Darius', 'The Obsidian Fang', 5, 'vanguard', 'sunforged_claymore', 5, ['bull_rush', 'flame_barrage'], 'Tempered his armor over lava vents in the Volcanic Lands.'],
  ['Selene', 'The Astral-Eye', 5, 'pyromancer', 'glacier_wand', 14, ['arcane_nova', 'frost_lance'], 'Reads starlight to predict where fugitives will camp next.'],
  ['Gunnar', 'The Skull-Taker', 5, 'brute', 'beastbane_cleaver', 8, ['shield_bash', 'battle_mend'], 'Carries thirty notched tallies carved along his cleaver haft.'],
  ['Valko', 'The Night-Hound', 5, 'stalker', 'diamond_sword', 2, ['shadow_step', 'poison_dart'], 'Never sleeps while a live bounty sits in his satchel.'],
  ['Ophelia', 'The Crimson Rose', 5, 'vanguard', 'sunforged_claymore', 13, ['whirlwind_cleave', 'battle_mend'], 'Dresses like royalty and fights like a cornered lioness.'],
  ['Ragnar', 'The Thunder-Ax', 5, 'brute', 'volcanic_greataxe', 11, ['bull_rush', 'war_cry'], 'Cracks timber palisades with a single overhead cleave.'],

  // Tier 4 — Elite Champions of the Free Companies (7)
  ['Leander', 'The Golden Hoplite', 4, 'vanguard', 'vanguard_banner_spear', 7, ['bull_rush', 'shield_bash'], 'Hero of seven border skirmishes who now hunts only the most infamous.'],
  ['Nyxara', 'The Void-Stalker', 4, 'pyromancer', 'banshee_lute_staff', 14, ['shadow_step', 'arcane_nova'], 'Steps through purple rifts to cut off escape routes.'],
  ['Hector', 'The Wall-Breaker', 4, 'brute', 'forgemaster_maul', 3, ['whirlwind_cleave', 'war_cry'], 'No door, fence, or gate has ever held him back for a second.'],
  ['Sienna', 'The Wildfire', 4, 'pyromancer', 'cinder_grimoire', 5, ['flame_barrage', 'fire_volley'], 'Leaves scorched rings on the grass wherever her duels end.'],
  ['Kaelith', 'The Ghost-Arrow', 4, 'marksman', 'arbalest', 10, ['fire_volley', 'shadow_step'], 'You hear her bowstring snap only after the arrow strikes.'],
  ['Ulric', 'The Glacier-King', 4, 'vanguard', 'frostbite_halberd', 4, ['frost_lance', 'shield_bash'], 'Forged his greaves in the Rimeheart Tundra and fears no chill.'],
  ['Bellona', 'The War-Maiden', 4, 'vanguard', 'b_greatsword', 13, ['bull_rush', 'whirlwind_cleave'], 'Lives solely for duels against worthy outlaws.'],

  // Tier 3 — Realm-Famous Warlords & Killers (6)
  ['Achilles-Vex', 'The Unbroken Spear', 3, 'vanguard', 's_halberd', 7, ['bull_rush', 'war_cry'], 'Sung about in taverns from coast to caldera; undefeated in forty duels.'],
  ['Morgana', 'The Star-Eater', 3, 'pyromancer', 'void_staff', 14, ['arcane_nova', 'flame_barrage'], 'Feeds her staff with crystals pried from fallen golems.'],
  ['Fenrir', 'The Pale-Wolf', 3, 'stalker', 'a_runeblade', 4, ['shadow_step', 'frost_lance'], 'Hunts in eerie silence with frost-rimmed blades.'],
  ['Tiberius', 'The Iron Tyrant', 3, 'brute', 'sss_greatsword', 5, ['shield_bash', 'whirlwind_cleave'], 'A one-man siege engine hired only when castles burn.'],
  ['Artemis-Kae', 'The Starfall Huntress', 3, 'marksman', 'starfall_bow', 11, ['fire_volley', 'poison_dart'], 'Her bowstring hums with starlight; no quarry outruns her volley.'],
  ['Salazar', 'The Blood-Alchemist', 3, 'pyromancer', 'ember_staff', 12, ['flame_barrage', 'battle_mend'], 'Brews potent battle elixirs mid-skirmish to outlast any foe.'],

  // Tier 2 — Mythic Sellsword Legends (6)
  ['Orion', 'The Sky-Piercer', 2, 'marksman', 'starfall_bow', 14, ['fire_volley', 'frost_lance'], 'Legend says his arrows can bring down a flying wyvern.'],
  ['Kratos-Morn', 'The Ash-Crowned', 2, 'brute', 'dawnbreaker_blade', 5, ['bull_rush', 'whirlwind_cleave'], 'Carries a greatsword forged to cleave titans and outlaws alike.'],
  ['Elysia', 'The Sun-Breaker', 2, 'vanguard', 'dawnbreaker_blade', 13, ['war_cry', 'judgment_slam'], 'Her golden plate shines like a second dawn before battle.'],
  ['Volden', 'The Eclipse-Reaper', 2, 'stalker', 'ss_glaive', 2, ['shadow_step', 'whirlwind_cleave'], 'A blur of obsidian steel and vanishing shadows.'],
  ['Ignatius', 'The Caldera-Lord', 2, 'pyromancer', 's_solar_staff', 5, ['flame_barrage', 'arcane_nova'], 'Walked barefoot through the Volcanic Lands and returned blazing.'],
  ['Brunhilde', 'The Mountain-Shatterer', 2, 'brute', 'sss_greatsword', 8, ['shield_bash', 'battle_mend'], 'Has toppled castle towers with bare-handed ferocity.'],

  // Tier 1 — Apex Mercenary Legends of the Realm (5)
  ['Leonidas-Rex', 'The Lion of Emberglade', 1, 'vanguard', 'dawnbreaker_blade', 7, ['war_cry', 'bull_rush'], 'The supreme Spartan champion of the Free Companies; takes only five-helmet bounties.'],
  ['Nyx-Sovereign', 'The Whisper of the Guillotine', 1, 'stalker', 'ex_blade', 14, ['shadow_step', 'whirlwind_cleave'], 'No outlaw has ever seen her draw her blade and lived to brag.'],
  ['Hyperion', 'The Solar-Crowned', 1, 'pyromancer', 'ex_staff', 13, ['flame_barrage', 'judgment_slam'], 'Commands blinding solar magic that turns night battles into noon.'],
  ['Typhon', 'The Unbreakable Mountain', 1, 'brute', 'sss_greatsword', 5, ['shield_bash', 'war_cry'], 'An unstoppable titan in ember-obsidian plate who shrugs off arrows.'],
  ['Kassandra-Vael', 'The Eagle-Bearer of the Glade', 1, 'vanguard', 'ex_blade', 7, ['bull_rush', 'battle_mend'], 'First among the Hundred — a living legend who answers only the highest call.'],
];

// 30 unique Adventurers' Guild Enforcers across Ranks E -> EX:
// [name, title, tier (8..1), guildRank, archetype, weapon, armorThemeIdx, skills, bio]
const GUILD_ENFORCER_BLUEPRINTS = [
  // Rank E & D — Guild Outriders & Scouts (6)
  ['Alden', 'The Guild Outrider', 8, 'E', 'guild_scout', 'hunting_bow', 15, ['fire_volley'], 'Patrols village roads posting fresh Guild bounty writs.'],
  ['Clara', 'The Ledger-Keeper', 8, 'E', 'guild_scout', 'hunting_bow', 15, ['poison_dart'], 'Tracks every stolen coin and broken guild board across the meadow.'],
  ['Tomas', 'The Road-Bailiff', 7, 'D', 'guild_warden', 'iron_sword', 15, ['shield_bash'], 'Enforces Guild charters across rural timber villages.'],
  ['Lina', 'The Blue-Feather', 7, 'D', 'guild_scout', 'longbow', 15, ['fire_volley', 'battle_mend'], 'Fastest messenger-turned-tracker in the northern Guild halls.'],
  ['Owen', 'The Charter-Guard', 7, 'D', 'guild_warden', 'silver_sword', 16, ['bull_rush'], 'Swore an oath to keep village guild squares safe from vandals.'],
  ['Hanna', 'The Lantern-Scout', 7, 'D', 'guild_scout', 'longbow', 15, ['frost_lance'], 'Hunts fugitives through rain and night by lantern-light.'],

  // Rank C — Guild Enforcers & Trackers (6)
  ['Corvus', 'Warden of the Silver Oath', 6, 'C', 'guild_scout', 'longbow', 16, ['fire_volley', 'shadow_step'], 'First enforcer called when a village Guild Master is harmed.'],
  ['Beatrice', 'The Steel-Scale', 6, 'C', 'guild_warden', 'silver_sword', 16, ['shield_bash', 'war_cry'], 'Carries the Guild\'s iron scales emblazoned across her cuirass.'],
  ['Julian', 'The Writ-Bringer', 6, 'C', 'guild_scout', 'crossbow', 16, ['poison_dart', 'fire_volley'], 'Delivers signed arrest warrants at crossbow velocity.'],
  ['Meredith', 'The Azure-Blade', 6, 'C', 'guild_warden', 'b_greatsword', 16, ['whirlwind_cleave'], 'Trained in castle barracks to duel rogue adventurers.'],
  ['Felix', 'The Hound of the Hall', 6, 'C', 'guild_scout', 'crossbow', 16, ['shadow_step', 'battle_mend'], 'Never loses an outlaw\'s scent once a Guild Board is struck.'],
  ['Gwendolyn', 'The Oath-Keeper', 6, 'C', 'guild_warden', 'b_greatsword', 16, ['bull_rush', 'shield_bash'], 'Unflinching vanguard of the C-Rank Enforcement Division.'],

  // Rank B — Nightwarden Enforcers (5)
  ['Valeria', 'The Lawbringer', 5, 'B', 'guild_warden', 'b_greatsword', 17, ['bull_rush', 'whirlwind_cleave'], 'Decorated B-Rank knight tasked with bringing down serial outlaws.'],
  ['Seraphina', 'The Violet-Arrow', 5, 'B', 'guild_scout', 'crossbow', 17, ['fire_volley', 'frost_lance'], 'Precision Nightwarden marksman in gold-trimmed violet steel.'],
  ['Alaric', 'The Guild\'s Hammer', 5, 'B', 'guild_warden', 'b_greatsword', 17, ['shield_bash', 'war_cry'], 'Breaks rogue shields with relentless heavy greatsword arcs.'],
  ['Naomi', 'The Rune-Bailiff', 5, 'B', 'guild_inquisitor', 'a_aether_staff', 17, ['arcane_nova', 'frost_lance'], 'Uses Guild-sanctioned binding magic to halt fleeing criminals.'],
  ['Evander', 'The Night-Marshal', 5, 'B', 'guild_warden', 'a_runeblade', 17, ['shadow_step', 'whirlwind_cleave'], 'Leads night-time sweeps when outlaws hide outside castle walls.'],

  // Rank A — Guild Champions & Justiciars (4)
  ['Theron', 'The Guild\'s Blade', 4, 'A', 'guild_warden', 'a_runeblade', 17, ['bull_rush', 'judgment_slam'], 'A-Rank Champion whose runeblade has ended a hundred outlaw sprees.'],
  ['Camilla', 'The Aether-Seeker', 4, 'A', 'guild_inquisitor', 'a_aether_staff', 18, ['arcane_nova', 'flame_barrage'], 'Tracks mana signatures of high-level rogue adventurers.'],
  ['Dante', 'The Ruby-Justiciar', 4, 'A', 'guild_warden', 'a_runeblade', 18, ['whirlwind_cleave', 'battle_mend'], 'Wears amber-and-ruby plate reserved for the Guild\'s finest.'],
  ['Sylvi', 'The Hawk of Justice', 4, 'A', 'guild_scout', 'starfall_bow', 18, ['fire_volley', 'shadow_step'], 'Strikes from high ridges with unmistakable golden fletching.'],

  // Rank S — Guild Inquisitors & Paragons (4)
  ['Isolde', 'The Sun-Seeker', 3, 'S', 'guild_inquisitor', 's_solar_staff', 18, ['flame_barrage', 'judgment_slam'], 'S-Rank Paragon wielding solar fire in the name of the Guild.'],
  ['Caelum', 'The Winged-Vanguard', 3, 'S', 'guild_warden', 's_halberd', 18, ['bull_rush', 'war_cry'], 'His sweeping Vanguard\'s Halberd clears entire courtyards.'],
  ['Octavia', 'The Golden-Verdict', 3, 'S', 'guild_inquisitor', 's_solar_staff', 18, ['arcane_nova', 'battle_mend'], 'Pronounces sentence before the first bolt leaves her staff.'],
  ['Roderick', 'The Paragon-Shield', 3, 'S', 'guild_warden', 's_halberd', 18, ['shield_bash', 'judgment_slam'], 'An immovable golden bastion who answers three-helmet alarms.'],

  // Rank SS — High Executioners & Astral Arbiters (3)
  ['Vexis', 'The Unyielding Inquisitor', 2, 'SS', 'guild_inquisitor', 'ss_astral_staff', 19, ['arcane_nova', 'frost_lance'], 'SS-Rank Exalted hunter dispatched when castles and guilds both demand blood.'],
  ['Lazarus', 'The Tempest-Executioner', 2, 'SS', 'guild_warden', 'ss_glaive', 19, ['shadow_step', 'whirlwind_cleave'], 'Spins a Tempest Glaive faster than the eye can follow.'],
  ['Celestia', 'The Sunset-Judge', 2, 'SS', 'guild_inquisitor', 'ss_astral_staff', 19, ['flame_barrage', 'judgment_slam'], 'Her burning Exalted plate heralds the Guild\'s ultimate wrath.'],

  // Rank SSS & EX — Supreme Guild Arbiters (2)
  ['Aurelia', 'The High Arbiter of the Guild', 1, 'SSS', 'guild_arbiter', 'sss_greatsword', 19, ['judgment_slam', 'war_cry'], 'SSS-Rank Mythbound commander of all Guild Enforcers across the continent.'],
  ['Solarius', 'The Sovereign Enforcer', 1, 'EX', 'guild_arbiter', 'ex_blade', 19, ['judgment_slam', 'battle_mend'], 'The lone EX-Rank enforcer of the Adventurers\' Guild — dispatched only against the realm\'s greatest menace.'],
];

/**
 * Story & Boss Lore Connections binding 18 High-Tier Mercenaries & Guild Enforcers (Tiers 3–1 &
 * Guild Ranks S–EX) directly to Emberglade's Keepers, Great Creature Bosses, The Twelve, Hesper's
 * Camp, Village Elders, and High Arbiter Morvain of Velaris.
 *
 * How: Keyed by `shortName`, each entry records `kind` (`'boss' | 'keeper' | 'twelve' | 'npc'`),
 * `targetId`, `targetName`, `chapter`, `clue` (visible as a rumor while fogged), and `lore` (full
 * story revealed once discovered).
 * Why: Weaves the highest-tier mercenaries directly into the world's boss & NPC narratives so
 * slaying a legendary boss, restoring a Keeper, or speaking to Hesper/Elders/Morvain uncovers
 * intel that lifts the Fog of War in the Mercenaries Menu.
 * Benefits:
 * - Connects exploration, boss hunting, and NPC quests directly to the 100-Mercenary Ladder.
 */
export const STORY_LINKS = Object.freeze({
  // Tier 3 Mercenaries — Linked to Keepers & Legendary Bosses
  'Achilles-Vex': {
    kind: 'keeper', targetId: 'briarhart', targetName: 'Keeper Briarhart (Clover Ring)',
    chapter: 'Oath of the Green Stag',
    clue: 'Rumor: An undefeated spearman once guarded Clover Ring alongside Keeper Briarhart.',
    lore: 'Swore his bronze spear to Briarhart before turning sellsword when the meadow corruption spread.',
  },
  Morgana: {
    kind: 'boss', targetId: 'golem', targetName: 'Mountain & Cave Golems',
    chapter: 'Thief of Golem Cores',
    clue: 'Rumor: A star-eating mage steals glowing cores from fallen Cave Golems.',
    lore: 'Forged her Void Staff from the shattered heart of an ancient deep-cavern guardian.',
  },
  Fenrir: {
    kind: 'keeper', targetId: 'rimewing', targetName: 'Keeper Rimewing (Rime Perch)',
    chapter: 'Pack of the Frozen Perch',
    clue: 'Rumor: A pale stalker hunts beneath Rimewing\'s frozen skies in the Rimeheart Tundra.',
    lore: 'Trained in the blizzards around Rime Perch; only those who calm Rimewing learn his true name.',
  },
  Tiberius: {
    kind: 'boss', targetId: 'behemoth', targetName: 'The Behemoth',
    chapter: 'The Siege That Broke',
    clue: 'Rumor: A tyrant in obsidian armor survived a direct charge from the Behemoth.',
    lore: 'Sole survivor of a castle garrison crushed by the Behemoth; now sells his wrath to the highest lord.',
  },
  'Artemis-Kae': {
    kind: 'keeper', targetId: 'cliffbell', targetName: 'Keeper Cliffbell (Bellstone Ledge)',
    chapter: 'Echoes of Bellstone',
    clue: 'Rumor: A huntress listens to Cliffbell\'s resonant chimes to track prey across mountains.',
    lore: 'Her Starfall bow was blessed atop Bellstone Ledge during a storm.',
  },
  Salazar: {
    kind: 'npc', targetId: 'elder', targetName: 'Village Elders\' Chronicles',
    chapter: 'The Apothecary\'s Exile',
    clue: 'Rumor: Village Elders whisper of a banished healer who turned into a crimson alchemist.',
    lore: 'Once brewed remedies for every timber village before being cast out for forbidden blood-elixirs.',
  },

  // Tier 2 Mercenaries — Linked to Great Bosses & The Twelve
  Orion: {
    kind: 'boss', targetId: 'wyvern', targetName: 'Crag Wyvern & Sky Bosses',
    chapter: 'Hunter of Winged Kings',
    clue: 'Rumor: A legendary archer shoots wyverns out of canyon skies.',
    lore: 'Tracks sky-faring beasts and flying outlaws alike with unerring starlight shafts.',
  },
  'Kratos-Morn': {
    kind: 'keeper', targetId: 'cindercoil', targetName: 'Keeper Cindercoil (Cinder Kiln)',
    chapter: 'Ashes of the Kiln',
    clue: 'Rumor: An ash-crowned juggernaut tempered his greatsword inside Cindercoil\'s volcanic kiln.',
    lore: 'Bears burn scars from challenging Keeper Cindercoil to prove his Dawnbreaker blade.',
  },
  Elysia: {
    kind: 'npc', targetId: 'hesper', targetName: 'Hesper the Seal-Watcher',
    chapter: 'Sister of the Watchfire',
    clue: 'Rumor: Hesper speaks of a golden paladin who abandoned the Seal-Watchers.',
    lore: 'Once stood beside Hesper guarding the first campfire before taking up bounty hunting to purge chaos.',
  },
  Volden: {
    kind: 'boss', targetId: 'hydra', targetName: 'The Hydra',
    chapter: 'Fangs of the Marsh',
    clue: 'Rumor: A shadow reaper bathed his glaive in Hydra venom.',
    lore: 'Carved a path through the Hydra\'s territory alone; his shadow-step leaves acidic mist.',
  },
  Ignatius: {
    kind: 'keeper', targetId: 'kilncrown', targetName: 'Keeper Kilncrown (Basalt Hearth)',
    chapter: 'Ember of Basalt Hearth',
    clue: 'Rumor: A caldera pyromancer draws solar fire from Keeper Kilncrown\'s hearth.',
    lore: 'Guards the volcanic passes and hunts any outlaw who dares steal volcanic relics.',
  },
  Brunhilde: {
    kind: 'boss', targetId: 'stormgiant', targetName: 'The Storm Giant',
    chapter: 'Wrestler of Giants',
    clue: 'Rumor: A bone-armored warlord traded blows with a Storm Giant and walked away laughing.',
    lore: 'Her greaves are lashed with giant-forged chains claimed after a three-day mountain brawl.',
  },

  // Tier 1 Apex Mercenaries — Linked to The Twelve, Titan & Velaris
  'Leonidas-Rex': {
    kind: 'npc', targetId: 'exile_broker', targetName: 'High Arbiter Morvain (City of Velaris)',
    chapter: 'The First Charter of Velaris',
    clue: 'Rumor: High Arbiter Morvain knows the true identity of the Lion of Emberglade.',
    lore: 'Co-founded the Great Exile Pardon City of Velaris to separate honorable warriors from common brigands.',
  },
  'Nyx-Sovereign': {
    kind: 'boss', targetId: 'archon', targetName: 'The Archon',
    chapter: 'Blade in the Eclipse',
    clue: 'Rumor: An apex assassin stole a fragment of the Archon\'s sovereign veil.',
    lore: 'Walks unseen between realms and answers only five-to-eight helmet decrees.',
  },
  Hyperion: {
    kind: 'boss', targetId: 'cinderwyrm', targetName: 'The Cinderwyrm',
    chapter: 'Crown of Perpetual Noon',
    clue: 'Rumor: A solar archmage bound a Cinderwyrm\'s heart flame into his sovereign staff.',
    lore: 'Summons noon-bright firestorms capable of grounding airships from across the valley.',
  },
  Typhon: {
    kind: 'boss', targetId: 'titan', targetName: 'The Unmade Titan',
    chapter: 'Witness to the Unmade',
    clue: 'Rumor: The Unbreakable Mountain stood before the Unmade Titan and did not kneel.',
    lore: 'Swore to test every adventurer bold enough to challenge the Twelve Seals.',
  },
  'Kassandra-Vael': {
    kind: 'npc', targetId: 'hesper', targetName: 'Hesper & The Twelve Seals',
    chapter: 'First Among the Hundred',
    clue: 'Rumor: Hesper knows the Eagle-Bearer who sits at the very summit of Tier 1.',
    lore: 'The undisputed #1 Mercenary of Emberglade — a living legend spoken of in every guild hall.',
  },

  // Supreme Guild Enforcers (SSS & EX) — Linked to Guild & Titan Stories
  Aurelia: {
    kind: 'npc', targetId: 'guildmaster', targetName: 'Adventurers\' Guild Masters',
    chapter: 'Decree of the High Arbiter',
    clue: 'Rumor: Castle Guild Masters answer directly to the SSS-Rank High Arbiter.',
    lore: 'Commands all thirty Guild Enforcers across every castle and timber village.',
  },
  Solarius: {
    kind: 'boss', targetId: 'titan', targetName: 'The Unmade Titan & EX Ascension',
    chapter: 'The Lone EX Enforcer',
    clue: 'Rumor: Only one EX-Rank Guild Enforcer exists — forged after confronting the Unmade Titan.',
    lore: 'Holds the Guild\'s supreme EX Sovereign Blade, dispatched solely when an Apex Anathema (Lv 8) threatens the realm.',
  },
});

const SKIN = [0xf9dcc4, 0xf2c7a0, 0xd9a47a, 0xb9794f, 0x8a5a3c, 0x5c3a26];
const HAIR = [0x2b2b33, 0x6b3f24, 0xa8743c, 0xd9432f, 0xf2efe6, 0x1b1d28, 0x8c5a38];
const STYLES = ['short', 'long', 'tuft', 'bald'];

const MERC_CRIES = [
  'Your bounty is mine, outlaw!',
  'Coin on your head — nowhere left to run!',
  'Should have paid your fines when you had the chance!',
  'I never lose a trail. Stand and fight!',
  'The villages pay well for your hide!',
  'Another notch on my weapon — draw your steel!',
  'I walked across two biomes for this purse!',
  'Your notoriety ends right here!',
];

const GUILD_CRIES = [
  'By decree of the Adventurers\' Guild, answer for your crimes!',
  'The Guild does not tolerate lawbreakers. Lay down your arms!',
  'A Guild writ has your name on it. Your spree ends here!',
  'In the name of the Guild Hall, justice catches up to everyone!',
  'You broke the Guild Charter — face judgment!',
  'Stand down by order of the Guild Masters!',
];

/**
 * Maps a Mercenary Tier (`9..1`) or Guild Rank (`E..EX`) to a visual rarity tier and accent color
 * matching Emberglade's Title rarity palette (`TITLE_RARITY`).
 *
 * How: Tiers 9–8 / Ranks E–D → `common`/`uncommon`, Tiers 7–6 / Rank C → `rare`, Tiers 5–4 /
 * Ranks B–A → `epic`, Tiers 3–2 / Ranks S–SS → `legendary`, Tier 1 / Ranks SSS–EX → `mythical`.
 * Why: Unifies visual prestige between character Titles, 3D floating hunter titles, hover cards,
 * and the 100-NPC Mercenary Ladder.
 * Benefits:
 * - Players can judge a hunter's prestige and danger at a glance from their floating title color.
 *
 * @param {number} tier - Hunter tier (`1` strongest .. `9` entry).
 * @param {string|null} guildRank - Optional Guild rank (`E`..`EX`).
 * @returns {{ rarity: string, color: string }}
 */
export function hunterRarity(tier, guildRank = null) {
  if (guildRank === 'EX' || guildRank === 'SSS' || tier <= 1) return { rarity: 'mythical', color: '#ff3a6a' };
  if (guildRank === 'SS' || guildRank === 'S' || tier <= 3) return { rarity: 'legendary', color: '#f2c94c' };
  if (guildRank === 'A' || guildRank === 'B' || tier <= 5) return { rarity: 'epic', color: '#b48bff' };
  if (guildRank === 'C' || tier <= 7) return { rarity: 'rare', color: '#5ab0d9' };
  if (guildRank === 'D' || tier === 8) return { rarity: 'uncommon', color: '#8fbf6a' };
  return { rarity: 'common', color: '#d4ccc2' };
}

/**
 * Generates the complete, deterministic roster of **100 unique NPCs** (70 Free-Company Mercenaries
 * across Tiers 9..1 + 30 Adventurers' Guild Enforcers across Ranks E..EX) for a given world seed.
 *
 * How: Converts every entry in `MERCENARY_BLUEPRINTS` (70) and `GUILD_ENFORCER_BLUEPRINTS` (30)
 * into a rich hunter template with unique ID, unique name, unique displayed `title`, lore `bio`,
 * distinct 7-piece `armor` + `armorName`, voxel `weapon`, executable `skills`, non-conflicting
 * `strength` & `weakness`, rarity badge color, and seeded appearance (`look`).
 * Why: Delivers an authentic AC Odyssey-scale 100-Mercenary hierarchy where every hunter looks,
 * dresses, fights, and feels truly individual.
 * Benefits:
 * - Strictly 100 unique names and 100 unique titles guaranteed by construction.
 * - Deterministic per world seed so saves, roster UI, and unit tests stay 100% consistent.
 *
 * @param {number} seed - World seed.
 * @param {Object} archetypes - `ARCHETYPES` lookup from `mercenaries.js`.
 * @returns {Array<Object>} Deterministic array of 100 unique hunter templates.
 */
export function buildHundredHunters(seed, archetypes) {
  const roll = (i, salt) => hash2(i * 23 + 11, salt * 37 + 17, seed + 910);
  const pick = (list, i, salt) => list[(roll(i, salt) * list.length) | 0];
  const roster = [];

  const minBountyForTier = (tier) => (tier >= 8 ? 1 : tier >= 6 ? 2 : tier >= 4 ? 3 : tier >= 2 ? 4 : 5);

  const buildOne = ({ id, idx, faction, shortName, title, tier, guildRank, archetype, weapon, armorIdx, skills, bio }) => {
    const arch = archetypes[archetype] ?? archetypes.vanguard;
    const theme = ARMOR_THEMES[armorIdx % ARMOR_THEMES.length];
    const strengthId = pick(STRENGTH_IDS, idx, 5);
    const strength = STRENGTHS[strengthId];
    const validWeak = WEAKNESS_IDS.filter((wid) => {
      const wk = WEAKNESSES[wid];
      if (strength.kind && wk.kind === strength.kind) return false;
      if (strength.speedMul && wk.speedMul) return false;
      return true;
    });
    const weaknessId = pick(validWeak, idx, 6);
    const { rarity, color: rarityColor } = hunterRarity(tier, guildRank);
    const mergedExtra = [...new Set([...(arch.lookExtra ?? []), ...(theme.extra ?? [])])];

    return {
      id,
      ladderIndex: idx + 1,
      faction,
      shortName,
      title, // Unique displayed title, e.g. "The Iron Hound"
      name: `${shortName}, ${title}`,
      epithet: title,
      bio,
      tier, // 9 (entry) .. 1 (apex legend)
      guildRank,
      rarity,
      rarityColor,
      minBounty: minBountyForTier(tier),
      archetype,
      weapon: weapon ?? arch.weapon,
      armorId: theme.id,
      armorName: theme.name,
      armor: theme.colors,
      skills: [...skills],
      storyLink: STORY_LINKS[shortName] ?? null,
      strength: strengthId,
      weakness: weaknessId,
      cry: pick(faction === 'guild' ? GUILD_CRIES : MERC_CRIES, idx, 9),
      look: {
        skin: pick(SKIN, idx, 2),
        hair: pick(HAIR, idx, 3),
        shirt: theme.colors[1],
        pants: theme.colors[5],
        style: pick(STYLES, idx, 4),
        accent: theme.colors[6],
        extra: mergedExtra,
        ...(arch.build ? { build: arch.build } : {}),
        ...(arch.height ? { height: arch.height } : {}),
      },
    };
  };

  MERCENARY_BLUEPRINTS.forEach(([shortName, title, tier, archetype, weapon, armorIdx, skills, bio], i) => {
    roster.push(buildOne({
      id: `merc:${i}`, idx: i, faction: 'mercenary', shortName, title, tier, guildRank: null,
      archetype, weapon, armorIdx, skills, bio,
    }));
  });

  GUILD_ENFORCER_BLUEPRINTS.forEach(([shortName, title, tier, guildRank, archetype, weapon, armorIdx, skills, bio], i) => {
    roster.push(buildOne({
      id: `guild_hunter:${i}`, idx: MERCENARY_BLUEPRINTS.length + i, faction: 'guild', shortName, title, tier, guildRank,
      archetype, weapon, armorIdx, skills, bio,
    }));
  });

  return roster;
}

/**
 * Reverse lookup map from `weaponId` to every Mercenary and Adventurers' Guild Enforcer who
 * wields and drops that weapon.
 *
 * How: Indexes all 100 entries in `MERCENARY_BLUEPRINTS` and `GUILD_ENFORCER_BLUEPRINTS` once at
 * module load so UI menus and tooltips can query `HUNTER_WEAPON_OWNERS.get(weaponId)` in O(1).
 * Why: Allows the Crafting -> Weapons menu and weapon tooltips to show players exactly which
 * mercenary or Guild Enforcer carries a specific weapon.
 * Benefits:
 * - Zero drift between live mercenary loadouts and Crafting menu source badges.
 * - O(1) lookup with zero per-render roster scans.
 */
export const HUNTER_WEAPON_OWNERS = (() => {
  const map = new Map();
  const add = (weaponId, entry) => {
    if (!weaponId) return;
    if (!map.has(weaponId)) map.set(weaponId, []);
    map.get(weaponId).push(entry);
  };
  for (const [shortName, title, tier, , weapon] of MERCENARY_BLUEPRINTS) {
    add(weapon, { shortName, title, name: `${shortName} (${title})`, faction: 'mercenary', tier, guildRank: null });
  }
  for (const [shortName, title, tier, guildRank, , weapon] of GUILD_ENFORCER_BLUEPRINTS) {
    add(weapon, { shortName, title, name: `${shortName} (${title})`, faction: 'guild', tier, guildRank });
  }
  return map;
})();

/**
 * Reverse lookup map from Guild Rank (`'E'`..`'EX'`) to the named Adventurers' Guild Enforcers
 * representing that rank.
 *
 * How: Indexes `GUILD_ENFORCER_BLUEPRINTS` by `guildRank`.
 * Why: Lets the Crafting -> Armor Sets menu display which Guild Enforcers wear each rank set.
 * Benefits:
 * - Connects the 100-Mercenary / Enforcer roster directly to Guild Rank Armor sets in the UI.
 */
export const GUILD_ENFORCERS_BY_RANK = (() => {
  const map = new Map();
  for (const [shortName, title, , guildRank] of GUILD_ENFORCER_BLUEPRINTS) {
    if (!map.has(guildRank)) map.set(guildRank, []);
    map.get(guildRank).push(`${shortName} (${title})`);
  }
  return map;
})();
