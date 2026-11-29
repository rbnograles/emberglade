// Craftable wardrobe designs. Cosmetic presentation and the physical outfit perk deliberately
// share this catalogue, but Game keeps their state separate.
export const RARITIES = Object.freeze({
  normal: Object.freeze({ label: 'Normal', value: 1 }),
  uncommon: Object.freeze({ label: 'Uncommon', value: 2 }),
  rare: Object.freeze({ label: 'Rare', value: 3 }),
  epic: Object.freeze({ label: 'Epic', value: 4 }),
  legendary: Object.freeze({ label: 'Legendary', value: 5 }),
  mythic: Object.freeze({ label: 'Mythic', value: 6 }),
});

export const STARTER_CUTS = Object.freeze([
  ['trail', 'Trail Shirt'], ['layered', 'Layered Tunic'], ['apron', 'Work Apron'],
  ['coat', 'Long Coat'], ['wrapped', 'Wrapped Top'], ['vest', 'Field Vest'],
].map(Object.freeze));

const row = (id, name, rarity, stat, primary, secondary, accent, details, text, station, ingredients) => Object.freeze({
  id, name, rarity, stat, value: RARITIES[rarity].value, primary, secondary, accent,
  details: Object.freeze(details), text, station, ingredients: Object.freeze(ingredients),
});

export const OUTFIT_LIST = Object.freeze([
  row('foragers_wrap', "Forager's Wrap", 'normal', 'agility', 0x6f8f55, 0xd8c48f, 0x9f6b3f, ['sash', 'pockets'], 'A practical cross-body wrap with room for gathered herbs.', null, ['fiber', 'fiber', 'fiber', 'flower']),
  row('hearthworker_apron', 'Hearthworker Apron', 'normal', 'vitality', 0x9d6548, 0xe3c9a1, 0x5b3b2d, ['apron', 'rolled_sleeves'], 'A sturdy full apron made for long days by the fire.', null, ['fiber', 'fiber', 'fiber', 'leather']),
  row('reedwalker_set', 'Reedwalker Set', 'normal', 'endurance', 0x638b78, 0xc3b77a, 0x375f59, ['reed_collar', 'tied_cuffs'], 'Light layers tied clear of marsh water.', null, ['fiber', 'fiber', 'fiber', 'kelp']),
  row('trailhand_vest', 'Trailhand Vest', 'normal', 'strength', 0x8b5b3d, 0xd7bd8b, 0x4c6f52, ['vest', 'utility_belt'], 'A short vest and dependable utility belt.', 'workbench', ['fiber', 'fiber', 'fiber', 'leather', 'wood']),
  row('mossbound_tunic', 'Mossbound Tunic', 'uncommon', 'hardiness', 0x4f7447, 0x8faa66, 0xd4b65d, ['capelet', 'leaf_trim'], 'A layered tunic that borrows the woodland colours.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'flower', 'flower', 'hide']),
  row('copperstitch_coat', 'Copperstitch Coat', 'uncommon', 'vitality', 0x38536b, 0x8b6849, 0xd9803a, ['coat_tails', 'fasteners'], 'A long coat held with bright copper fasteners.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'leather', 'leather', 'copper_bar']),
  row('tidecaller_garb', 'Tidecaller Garb', 'uncommon', 'endurance', 0x397d88, 0xb9d9d2, 0xe5d29b, ['split_sash', 'wave_shoulders'], 'Sea-coloured layers that move like a breaking wave.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'kelp', 'kelp', 'pearl']),
  row('emberweave_robe', 'Emberweave Robe', 'uncommon', 'strength', 0x5b3030, 0x252532, 0xe66a35, ['mantle', 'ember_trim'], 'Dark cloth edged with the glow of banked embers.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'coal', 'coal', 'emberglass']),
  row('frostwarden_mantle', 'Frostwarden Mantle', 'rare', 'hardiness', 0x6e8795, 0xdcebf0, 0x91d5e8, ['high_collar', 'fur_mantle'], 'A high, fur-lined mantle in the colours of winter.', 'workbench', ['fleece', 'fleece', 'fleece', 'fleece', 'hide', 'hide', 'rimeglass', 'rimeglass']),
  row('duneveil_wanderer', 'Duneveil Wanderer', 'rare', 'endurance', 0xb28b59, 0xe0c78e, 0x745447, ['shoulder_veil', 'waist_wraps'], 'Layered wraps for long roads under an open sky.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'fiber', 'leather', 'leather', 'crystal']),
  row('wildwood_ranger', 'Wildwood Ranger', 'rare', 'agility', 0x355d43, 0x768b4f, 0xb8864d, ['half_cape', 'bracers', 'hood'], 'A hooded half-cape and bracers for moving unseen.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'leather', 'leather', 'gloom_shard', 'feather']),
  row('ironroot_artisan', 'Ironroot Artisan', 'rare', 'strength', 0x5c493a, 0xa27b50, 0xbcc3c8, ['reinforced_apron', 'gloves', 'buckles'], 'A reinforced maker’s apron with iron-bright buckles.', 'workbench', ['leather', 'leather', 'leather', 'leather', 'fiber', 'fiber', 'iron_bar', 'iron_bar']),
  row('stormglass_regalia', 'Stormglass Regalia', 'epic', 'endurance', 0x314b72, 0x8fcfe6, 0xd9f5ff, ['crystal_trim', 'bright_sash'], 'Jagged crystal trim catches every flash of light.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'crystal', 'crystal', 'rimeglass', 'rimeglass', 'iron_bar']),
  row('moonpetal_formal', 'Moonpetal Formal', 'epic', 'agility', 0x634d7d, 0xd99abd, 0xf2e3b5, ['petal_panels', 'brooch'], 'Formal petal panels gathered at a luminous brooch.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'flower', 'flower', 'flower', 'pearl', 'silver_bar']),
  row('ashen_vanguard', 'Ashen Vanguard', 'epic', 'vitality', 0x3d3b42, 0x7a4140, 0xe07a3f, ['broad_shoulders', 'battle_coat'], 'A split battle coat under one broad shoulder guard.', 'workbench', ['leather', 'leather', 'leather', 'leather', 'emberglass', 'emberglass', 'iron_bar', 'iron_bar', 'brute_tusk']),
  row('deepcurrent_suit', 'Deepcurrent Suit', 'epic', 'hardiness', 0x24566a, 0x4d9a9a, 0xd9c9a2, ['ribbed_panels', 'fin_cuffs'], 'Ribbed sea panels end in small fin-like cuffs.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'coral', 'coral', 'pearl', 'pearl', 'snapper_fang']),
  row('sunkeeper_vestments', 'Sunkeeper Vestments', 'legendary', 'vitality', 0xb86d32, 0xf1c95b, 0xfff0ae, ['sun_collar', 'layered_panels'], 'Layered gold panels spread from a sunburst collar.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'gold_bar', 'gold_bar', 'crystal', 'crystal', 'feather']),
  row('nightbloom_ensemble', 'Nightbloom Ensemble', 'legendary', 'agility', 0x282845, 0x6e4f8b, 0xc47bb0, ['star_cape', 'bloom_shoulders'], 'A star-speckled cape flowering over the shoulders.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'silver_bar', 'silver_bar', 'gloom_shard', 'gloom_shard', 'diamond']),
  row('worldheart_raiment', 'Worldheart Raiment', 'mythic', 'hardiness', 0x315b3d, 0x79a85b, 0xe06f78, ['vine_trim', 'heart_crystal', 'soft_glow'], 'Living vines cradle a softly pulsing crystal heart.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'starmetal_bar', 'diamond', 'rimeglass', 'golem_core', 'flower']),
  row('skyfire_sovereign', 'Skyfire Sovereign', 'mythic', 'strength', 0x49324f, 0xd25b39, 0xffc857, ['winged_mantle', 'crown_trim', 'ember_glow'], 'A winged mantle crowned in quiet skyfire.', 'workbench', ['fiber', 'fiber', 'fiber', 'fiber', 'starmetal_bar', 'diamond', 'emberglass', 'golem_core', 'feather']),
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
