/**
 * Craftable wardrobe designs (`OUTFIT_LIST`), rarities, special movement/combat/survival effects,
 * and quest-gated crafting recipes.
 *
 * How: Defines 20 distinct outfits from Normal to Mythic rarity. Each entry combines a base stat
 * perk (`stat`, `value`), active special `effects` (such as `waterWalk`, `fireWalk`, `boilingWalk`,
 * `frostShield`, `heatShield`, `chillAura`, `light`, `glide`, `soar`, `dodge`, `regen`, `manaRegen`,
 * `speed`, `swimSpeed`, `breath`, `fall`, `jumpBoost`, `thorns`, `gather`, `minePower`, `armorBonus`,
 * `damage`, `needs`, `staminaCost`, `fireResist`, `knockResist`, `mealScale`), an optional `questUnlock`
 * progression gate, and challenging multi-material `ingredients` (<= 9 slots for the 3x3 grid).
 * Why: Transforms clothing from trivial cosmetic items with +1..+6 stats into meaningful, hard-earned
 * equipment with unmistakable gameplay powers and layered character visibility.
 * Benefits:
 * - Zero circular imports (`items.js`, `crafting.js`, `characters.js`, and UI modules all read safely).
 * - Preserves cosmetic-vs-physical separation: only the physically worn outfit grants stats and effects.
 *
 * @module game/outfits
 */
export const RARITIES = Object.freeze({
  normal: Object.freeze({ label: 'Normal', value: 1 }),
  uncommon: Object.freeze({ label: 'Uncommon', value: 2 }),
  rare: Object.freeze({ label: 'Rare', value: 3 }),
  epic: Object.freeze({ label: 'Epic', value: 4 }),
  legendary: Object.freeze({ label: 'Legendary', value: 5 }),
  mythic: Object.freeze({ label: 'Mythic', value: 6 }),
});

/**
 * Rarity-scaled restrictions for elemental traversal (`waterWalk`, `fireWalk`) and aerial flight (`soar`),
 * plus per-tier Sonic Speed Boost duration capping at 60 seconds for Mythic tier.
 *
 * - Normal outfits cannot use Water Walking, Fire Walking, or Flight.
 * - Uncommon / Rare / Epic outfits grant restricted traversal (drains stamina, bounded flight ceiling,
 *   pauses when winded) and shorter Sonic Boost durations.
 * - Legendary & Mythic outfits have zero stamina/ceiling restrictions, with Mythic reaching 60s Sonic Boost.
 */
export const OUTFIT_TIER_RULES = Object.freeze({
  normal: Object.freeze({ allowElemental: false, allowFlight: false, unrestricted: false, waterDrain: 0, fireDrain: 0, flyCeiling: 0, flyDrain: 0, sonicSeconds: 0, sonicMult: 1 }),
  uncommon: Object.freeze({ allowElemental: true, allowFlight: false, unrestricted: false, waterDrain: 4.5, fireDrain: 6.0, flyCeiling: 0, flyDrain: 0, sonicSeconds: 0, sonicMult: 1 }),
  rare: Object.freeze({ allowElemental: true, allowFlight: true, unrestricted: false, waterDrain: 2.5, fireDrain: 3.5, flyCeiling: 18, flyDrain: 5.5, sonicSeconds: 10, sonicMult: 2.2 }),
  epic: Object.freeze({ allowElemental: true, allowFlight: true, unrestricted: false, waterDrain: 1.5, fireDrain: 2.0, flyCeiling: 32, flyDrain: 3.5, sonicSeconds: 20, sonicMult: 2.5 }),
  legendary: Object.freeze({ allowElemental: true, allowFlight: true, unrestricted: true, waterDrain: 0, fireDrain: 0, flyCeiling: 64, flyDrain: 0, sonicSeconds: 40, sonicMult: 2.85 }),
  mythic: Object.freeze({ allowElemental: true, allowFlight: true, unrestricted: true, waterDrain: 0, fireDrain: 0, flyCeiling: 64, flyDrain: 0, sonicSeconds: 60, sonicMult: 3.2 }),
});

export const STARTER_CUTS = Object.freeze([
  ['trail', 'Trail Shirt'], ['layered', 'Layered Tunic'], ['apron', 'Work Apron'],
  ['coat', 'Long Coat'], ['wrapped', 'Wrapped Top'], ['vest', 'Field Vest'],
].map(Object.freeze));

const row = (
  id,
  name,
  rarity,
  stat,
  primary,
  secondary,
  accent,
  details,
  text,
  station,
  ingredients,
  effects = {},
  effectText = '',
  questUnlock = null,
) => Object.freeze({
  id,
  name,
  rarity,
  stat,
  value: RARITIES[rarity].value,
  primary,
  secondary,
  accent,
  details: Object.freeze(details),
  text,
  station,
  ingredients: Object.freeze(ingredients),
  effects: Object.freeze(effects),
  effectText,
  questUnlock,
});

export const OUTFIT_LIST = Object.freeze([
  row(
    'foragers_wrap', "Forager's Wrap", 'normal', 'agility', 0x6f8f55, 0xd8c48f, 0x9f6b3f,
    ['sash', 'pockets'], 'A practical cross-body wrap with room for gathered herbs.',
    null, ['fiber', 'fiber', 'fiber', 'fiber', 'leather', 'flower', 'flower'],
    { speed: 0.06, gather: 0.25 }, '+6% move speed & +25% bonus gather drop',
  ),
  row(
    'hearthworker_apron', 'Hearthworker Apron', 'normal', 'vitality', 0x9d6548, 0xe3c9a1, 0x5b3b2d,
    ['apron', 'rolled_sleeves'], 'A sturdy full apron made for long days by the fire.',
    'workbench', ['fiber', 'fiber', 'leather', 'leather', 'coal', 'coal', 'copper_bar'],
    { fireResist: 0.5, mealScale: 0.15 }, '50% less fire/lava damage & +15% meal healing',
  ),
  row(
    'reedwalker_set', 'Reedwalker Set', 'normal', 'endurance', 0x638b78, 0xc3b77a, 0x375f59,
    ['reed_collar', 'tied_cuffs'], 'Light layers woven to skim swiftly through marsh and shallows.',
    'workbench', ['fiber', 'fiber', 'fiber', 'kelp', 'kelp', 'leather', 'silk_thread'],
    { swimSpeed: 0.35, breath: 0.5 }, '+35% swim speed & +50% underwater breath',
  ),
  row(
    'trailhand_vest', 'Trailhand Vest', 'normal', 'strength', 0x8b5b3d, 0xd7bd8b, 0x4c6f52,
    ['vest', 'utility_belt'], 'A short vest and dependable utility belt.',
    'workbench', ['fiber', 'fiber', 'leather', 'leather', 'wood', 'copper_bar', 'feather'],
    { speed: 0.05, staminaCost: 0.15 }, '+5% move speed & 15% less sprint stamina drain',
  ),
  row(
    'mossbound_tunic', 'Mossbound Tunic', 'uncommon', 'hardiness', 0x4f7447, 0x8faa66, 0xd4b65d,
    ['capelet', 'leaf_trim'], 'A layered tunic that borrows the woodland colours.',
    'workbench', ['fiber', 'fiber', 'silk_thread', 'silk_thread', 'hide', 'hide', 'flower', 'flower'],
    { needs: 0.12, regen: 0.25 }, '12% slower hunger/thirst & +25% health regen',
    'hesper_story',
  ),
  row(
    'copperstitch_coat', 'Copperstitch Coat', 'uncommon', 'vitality', 0x38536b, 0x8b6849, 0xd9803a,
    ['coat_tails', 'fasteners'], 'A long coat held with bright copper fasteners.',
    'workbench', ['leather', 'leather', 'silk_thread', 'silk_thread', 'copper_bar', 'copper_bar', 'copper_bar', 'feather'],
    { thorns: 0.15, knockResist: 0.2 }, 'Reflects 15% melee damage & +20% knockback resist',
    'tailor_craft',
  ),
  row(
    'tidecaller_garb', 'Tidecaller Garb', 'uncommon', 'endurance', 0x397d88, 0xb9d9d2, 0xe5d29b,
    ['split_sash', 'wave_shoulders'], 'Sea-coloured layers that move like a breaking wave.',
    'workbench', ['silk_thread', 'silk_thread', 'kelp', 'kelp', 'pearl', 'pearl', 'tide_pearl', 'tide_pearl'],
    { waterWalk: true, breath: 0.75, swimSpeed: 0.35 }, 'Water Walking (stamina-limited), +75% breath & +35% swim speed',
    'harbour_tide',
  ),
  row(
    'emberweave_robe', 'Emberweave Robe', 'uncommon', 'strength', 0x5b3030, 0x252532, 0xe66a35,
    ['mantle', 'ember_trim'], 'Dark cloth edged with the glow of banked embers.',
    'workbench', ['silk_thread', 'silk_thread', 'coal', 'coal', 'emberglass', 'emberglass', 'ember_heart', 'ember_heart'],
    { fireWalk: true, heatShield: 1, fireResist: 1 }, 'Fire/Lava Walking (stamina-limited) & +1 Heat shield',
    'keeper_hearth',
  ),
  row(
    'frostwarden_mantle', 'Frostwarden Mantle', 'rare', 'hardiness', 0x6e8795, 0xdcebf0, 0x91d5e8,
    ['high_collar', 'fur_mantle'], 'A high, fur-lined mantle in the colours of winter.',
    'workbench', ['sunweave_cloth', 'fleece', 'fleece', 'hide', 'hide', 'rimeglass', 'rimeglass', 'frost_heart', 'frost_heart'],
    { waterWalk: true, frostShield: 2, chillAura: true }, 'Frost-step Water Walking (drains stamina), +2 Cold shield & chills attackers',
    'frost_trial',
  ),
  row(
    'duneveil_wanderer', 'Duneveil Wanderer', 'rare', 'endurance', 0xb28b59, 0xe0c78e, 0x745447,
    ['shoulder_veil', 'waist_wraps'], 'Layered wraps for long roads under an open sky.',
    'workbench', ['sunweave_cloth', 'sunweave_cloth', 'leather', 'leather', 'crystal', 'crystal', 'gale_feather', 'rune_vellum'],
    { speed: 0.1, heatShield: 1, needs: 0.15 }, '+10% move speed, +1 Heat shield & 15% slower needs',
    'questline_hearths',
  ),
  row(
    'wildwood_ranger', 'Wildwood Ranger', 'rare', 'agility', 0x355d43, 0x768b4f, 0xb8864d,
    ['half_cape', 'bracers', 'hood'], 'A hooded half-cape and gale bracers for silent skies and canopies.',
    'workbench', ['sunweave_cloth', 'leather', 'leather', 'gloom_shard', 'gloom_shard', 'gale_feather', 'gale_feather', 'rune_vellum'],
    { dodge: 0.1, speed: 0.1, fall: 0.4, soar: true }, 'Restricted Sky Flight (5s Sonic Boost), +10% dodge, +10% speed & 40% less fall damage',
    'questline_hunter',
  ),
  row(
    'ironroot_artisan', 'Ironroot Artisan', 'rare', 'strength', 0x5c493a, 0xa27b50, 0xbcc3c8,
    ['reinforced_apron', 'gloves', 'buckles'], 'A reinforced maker’s apron with iron-bright buckles.',
    'workbench', ['sunweave_cloth', 'leather', 'leather', 'iron_bar', 'iron_bar', 'iron_bar', 'iron_bar', 'golem_core', 'rune_vellum'],
    { minePower: 1, armorBonus: 2 }, '+1 tool mining power & +2 bonus armor',
    'questline_forge',
  ),
  row(
    'stormglass_regalia', 'Stormglass Regalia', 'epic', 'endurance', 0x314b72, 0x8fcfe6, 0xd9f5ff,
    ['crystal_trim', 'bright_sash'], 'Jagged crystal trim catches every flash of light.',
    'workbench', ['sunweave_cloth', 'sunweave_cloth', 'crystal', 'crystal', 'rimeglass', 'gale_feather', 'tide_pearl', 'rune_vellum', 'astral_thread'],
    { waterWalk: true, soar: true, speed: 0.12, manaRegen: 0.35 }, 'Water Walking & Sky Flight (8s Sonic Boost, stamina-limited), +12% speed & +35% mana refill',
    'dungeon_delver',
  ),
  row(
    'moonpetal_formal', 'Moonpetal Formal', 'epic', 'agility', 0x634d7d, 0xd99abd, 0xf2e3b5,
    ['petal_panels', 'brooch'], 'Formal petal panels gathered at a luminous brooch.',
    'workbench', ['sunweave_cloth', 'sunweave_cloth', 'silver_bar', 'silver_bar', 'pearl', 'pearl', 'gale_feather', 'rune_vellum', 'astral_thread'],
    { dodge: 0.14, jumpBoost: 0.22, fall: 0.6 }, '+14% dodge, +22% jump height & 60% less fall damage',
    'guild_c',
  ),
  row(
    'ashen_vanguard', 'Ashen Vanguard', 'epic', 'vitality', 0x3d3b42, 0x7a4140, 0xe07a3f,
    ['broad_shoulders', 'battle_coat'], 'A split battle coat under one broad shoulder guard.',
    'workbench', ['sunweave_cloth', 'leather', 'leather', 'iron_bar', 'iron_bar', 'emberglass', 'ember_heart', 'ember_heart', 'astral_thread'],
    { fireWalk: true, soar: true, heatShield: 2, damage: 0.1, fireResist: 1 }, 'Fire/Lava Walking & Sky Flight (8s Sonic Boost, stamina-limited), +2 Heat shield & +10% damage',
    'keeper_3',
  ),
  row(
    'deepcurrent_suit', 'Deepcurrent Suit', 'epic', 'hardiness', 0x24566a, 0x4d9a9a, 0xd9c9a2,
    ['ribbed_panels', 'fin_cuffs'], 'Ribbed sea panels end in small fin-like cuffs.',
    'workbench', ['sunweave_cloth', 'coral', 'coral', 'pearl', 'pearl', 'tide_pearl', 'tide_pearl', 'snapper_fang', 'astral_thread'],
    { waterWalk: true, boilingWalk: true, breath: 2.0, swimSpeed: 0.5 }, 'Water & Boiling-Sea Walking (stamina-limited), 3× breath & +50% swim speed',
    'harbour_tide',
  ),
  row(
    'sunkeeper_vestments', 'Sunkeeper Vestments', 'legendary', 'vitality', 0xb86d32, 0xf1c95b, 0xfff0ae,
    ['sun_collar', 'layered_panels'], 'Layered gold panels spread from a sunburst collar.',
    'workbench', ['sunweave_cloth', 'sunweave_cloth', 'gold_bar', 'gold_bar', 'ember_heart', 'ember_heart', 'crystal', 'rune_vellum', 'astral_thread'],
    { fireWalk: true, soar: true, heatShield: 3, light: true, regen: 0.5, fireResist: 1 }, 'Unrestricted Fire/Lava Walking & Flight (12s Sonic Boost), full Heat shield, light & +50% regen',
    'the_twelve',
  ),
  row(
    'nightbloom_ensemble', 'Nightbloom Ensemble', 'legendary', 'agility', 0x282845, 0x6e4f8b, 0xc47bb0,
    ['star_cape', 'bloom_shoulders'], 'A star-speckled cape flowering over the shoulders.',
    'workbench', ['sunweave_cloth', 'sunweave_cloth', 'silver_bar', 'silver_bar', 'gloom_shard', 'diamond', 'diamond', 'rune_vellum', 'astral_thread'],
    { waterWalk: true, soar: true, speed: 0.18, dodge: 0.18, fall: 0.85 }, 'Unrestricted Water Walking & Flight (12s Sonic Boost), +18% speed, +18% dodge & 85% less fall damage',
    'guild_a',
  ),
  row(
    'worldheart_raiment', 'Worldheart Raiment', 'mythic', 'hardiness', 0x315b3d, 0x79a85b, 0xe06f78,
    ['vine_trim', 'heart_crystal', 'soft_glow'], 'Living vines cradle a softly pulsing crystal heart.',
    'workbench', ['sunweave_cloth', 'starmetal_bar', 'diamond', 'frost_heart', 'tide_pearl', 'golem_core', 'astral_thread', 'astral_thread', 'mythic_relic'],
    { waterWalk: true, boilingWalk: true, soar: true, frostShield: 3, regen: 1.0, needs: 0.25, glide: true     }, 'Unrestricted Water & Boiling-Sea Walking & Flight (60s Sonic Boost), full Cold shield, +100% regen & 25% slower needs',
    'titan_hunt',
  ),
  row(
    'skyfire_sovereign', 'Skyfire Sovereign', 'mythic', 'strength', 0x49324f, 0xd25b39, 0xffc857,
    ['winged_mantle', 'crown_trim', 'ember_glow'], 'A winged mantle crowned in quiet skyfire.',
    'workbench', ['sunweave_cloth', 'starmetal_bar', 'diamond', 'ember_heart', 'gale_feather', 'golem_core', 'astral_thread', 'astral_thread', 'mythic_relic'],
    { fireWalk: true, waterWalk: true, boilingWalk: true, soar: true, heatShield: 3, damage: 0.2, speed: 0.15, fall: 1.0, fireResist: 1     }, 'Unrestricted Fire & Water Walking & Flight (60s Sonic Boost), full Heat shield, +20% damage, +15% speed & fall immunity',
    'sovereign_hero',
  ),
]);

export const OUTFITS = Object.freeze(Object.fromEntries(OUTFIT_LIST.map((entry) => [entry.id, entry])));

export const outfitOf = (id) => OUTFITS[id] ?? null;
export const rarityOf = (id) => {
  const rarity = OUTFITS[id]?.rarity ?? (typeof id === 'string' && RARITIES[id] ? id : null);
  return rarity ? RARITIES[rarity] : null;
};

export function unlockedOutfits(raw) {
  return new Set(Array.isArray(raw) ? raw.filter((id) => !!OUTFITS[id]) : []);
}

export function outfitBonus(item) {
  if (!item || !Number.isInteger(item.n) || item.n < 1) return null;
  const outfit = OUTFITS[item.id];
  return outfit ? { stat: outfit.stat, value: outfit.value } : null;
}

/**
 * Extracts active gameplay effects granted by a physically equipped outfit item.
 *
 * How: Validates `item` has positive integer stack count `n >= 1` and looks up `OUTFITS[item.id].effects`.
 * Why: Keeps physical outfit powers cleanly decoupled from cosmetic `look.outfit` overrides.
 * Benefits:
 * - Returns an empty object when no outfit is worn, keeping `Game.effectValue()` branch-free.
 *
 * @param {Object|null} item - Equipped `game.outfit` slot `{ id, n, e? }`.
 * @returns {Record<string, number|boolean>} Active effect map for the equipped outfit.
 */
export function outfitEffects(item) {
  if (!item || !Number.isInteger(item.n) || item.n < 1) return {};
  return OUTFITS[item.id]?.effects ?? {};
}
