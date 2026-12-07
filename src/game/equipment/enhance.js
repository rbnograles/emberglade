/**
 * Weapon, tool, armor, and clothing enchantments (`ENHANCEMENTS`) alongside creature loot tables (`LOOT`).
 *
 * How: Declares 13 classic enhancements plus 7 quest-gated specialty enchantments (`waterstrider`,
 * `emberstride`, `windstep`, `frostveil`, `lifebloom`, `starlight`, `soulfire`) using newly invented
 * essence materials (`rune_vellum`, `tide_pearl`, `ember_heart`, `frost_heart`, `gale_feather`,
 * `sunweave_cloth`, `astral_thread`). Supports `on: 'wearable'` so utility/elemental enchantments can
 * be inscribed onto both non-back protective armor and crafted clothing outfits.
 * Why: Makes enchantments just as rewarding and progression-driven as high-tier clothing, tying
 * water walking, fire walking, starlight illumination, and sovereign combat edges to quests and exploration.
 * Benefits:
 * - Zero circular dependencies (`fits()` and `enhancementEffects()` are pure functions testable in Vitest).
 * - Preserves all existing enhancement IDs, costs, and armor/weapon/tool constraints.
 *
 * @module game/enhance
 */
export const ENHANCEMENTS = {
  venom: { name: 'Venom edge', on: 'weapon', color: 0x8be06a, cost: { venom_sac: 2, fiber: 1 }, text: 'Poisons what it strikes: 1 damage a second for 4 seconds' },
  ember: { name: 'Ember edge', on: 'weapon', color: 0xff8a3a, cost: { emberglass: 2, coal: 1 }, text: '+2 damage, and the wound burns for 2 seconds more' },
  frost: { name: 'Frost edge', on: 'weapon', color: 0x90d7e8, cost: { rimeglass: 2, bone: 1 }, text: 'Chills what it strikes to half speed for 3 seconds' },
  gloom: { name: 'Gloom edge', on: 'weapon', color: 0x9a6fd6, cost: { gloom_shard: 3 }, text: 'Each blow that lands heals you a quarter of a heart' },
  heavy: { name: 'Tusk weight', on: 'weapon', color: 0xf3e6cc, cost: { brute_tusk: 2, leather: 1 }, text: '+1 damage, and creatures stay knocked back for longer' },
  keen: { name: 'Fang edge', on: 'weapon', color: 0xdfe6ee, cost: { snapper_fang: 2, leather: 1 }, text: '+25% damage' },
  swift: { name: 'Feather balance', on: 'any', color: 0xfff6e3, cost: { feather: 4, fiber: 1 }, text: 'Swings a third faster' },
  lasting: { name: 'Golem core', on: 'any', color: 0x7ff0ff, cost: { golem_core: 1 }, text: 'Wears out half as fast' },
  plated: { name: 'Golem plating', on: 'armor', color: 0x7ff0ff, cost: { golem_core: 1, iron_bar: 1 }, def: 1, text: '+1 armour on this piece' },
  studded: { name: 'Diamond studs', on: 'armor', color: 0x7fe9f5, cost: { diamond: 2, leather: 1 }, def: 2, text: '+2 armour on this piece' },
  furred: { name: 'Fur lining', on: 'armor', color: 0xb08a5a, cost: { hide: 2, fleece: 1 }, warm: 1, text: 'This piece keeps out the freezing cold' },
  cooled: { name: 'Crystal lining', on: 'armor', color: 0x9fdcf5, cost: { crystal: 2, fiber: 1 }, cool: 1, text: 'This piece keeps out the scorching heat' },
  fleet: { name: 'Feather padding', on: 'armor', color: 0xfff6e3, cost: { feather: 4, leather: 1 }, speed: 0.05, text: 'A twentieth faster on foot for each piece padded' },
  // Quest-gated & specialty enchantments (can be inscribed onto armor OR physical clothing outfits)
  waterstrider: {
    name: 'Tidewalker rune',
    on: 'wearable',
    minRarity: 'uncommon',
    color: 0x38d9e8,
    cost: { tide_pearl: 2, rune_vellum: 1, silk_thread: 2 },
    questUnlock: 'harbour_tide',
    effects: { waterWalk: true, swimSpeed: 0.25 },
    text: 'Walk across water surfaces and swim 25% faster (Unique+ clothing or armour)',
  },
  emberstride: {
    name: 'Cinderstep rune',
    on: 'wearable',
    minRarity: 'uncommon',
    color: 0xff6a2a,
    cost: { ember_heart: 2, rune_vellum: 1, emberglass: 2 },
    questUnlock: 'keeper_hearth',
    cool: 1,
    effects: { fireWalk: true, boilingWalk: true, fireResist: 1 },
    text: 'Walk across lava & boiling seas unharmed, +1 Heat shield (Unique+ clothing or armour)',
  },
  windstep: {
    name: 'Zephyr rune',
    on: 'wearable',
    color: 0xc8f4ff,
    cost: { gale_feather: 2, rune_vellum: 1, silk_thread: 2 },
    questUnlock: 'guild_e',
    speed: 0.08,
    effects: { jumpBoost: 0.18, fall: 0.45 },
    text: '+8% move speed, +18% jump height, and 45% less fall damage',
  },
  frostveil: {
    name: 'Permafrost rune',
    on: 'wearable',
    color: 0x90e8ff,
    cost: { frost_heart: 2, rune_vellum: 1, rimeglass: 2 },
    questUnlock: 'frost_trial',
    warm: 1,
    effects: { chillAura: true },
    text: 'Chills melee attackers to half speed and +1 Cold shield',
  },
  lifebloom: {
    name: 'Vitalbloom rune',
    on: 'wearable',
    color: 0x76e88a,
    cost: { sunweave_cloth: 1, rune_vellum: 1, flower: 4, pearl: 1 },
    questUnlock: 'tailor_craft',
    effects: { regen: 0.4, needs: 0.12 },
    text: '+40% health regeneration and 12% slower hunger & thirst',
  },
  starlight: {
    name: 'Astral ward',
    on: 'wearable',
    color: 0xd09cff,
    cost: { astral_thread: 2, rune_vellum: 2, diamond: 1 },
    questUnlock: 'dungeon_delver',
    effects: { dodge: 0.08, manaRegen: 0.35, light: true },
    text: '+8% dodge, +35% mana refill speed, and radiates starlight in the dark',
  },
  soulfire: {
    name: 'Sovereign edge',
    on: 'weapon',
    color: 0xffd24a,
    cost: { astral_thread: 2, ember_heart: 1, rune_vellum: 2, starmetal_bar: 1 },
    questUnlock: 'the_twelve',
    text: '+4 damage, +15% vs Great creatures, and heals half a heart per blow',
  },
};

/**
 * Checks whether an enhancement can be applied to a given item definition.
 *
 * How: Evaluates enhancement slot constraints against `ITEMS[id]` properties:
 * - `'wearable'` enhancements fit both wearable protective armor (`def.armor && def.armor !== 'back'`)
 *   and physical clothing outfits (`def.outfit`).
 * - `'armor'` enhancements require wearable protective armor (excluding bags).
 * - `'lasting'` fits any durable tool/weapon/ranged/magic item or non-bag armor.
 * - `'any'` fits tools, weapons, ranged, or magic items; `'weapon'` requires `def.weapon`.
 * Why: Allows elemental/movement runes (`waterstrider`, `emberstride`, `windstep`, `frostveil`,
 * `lifebloom`, `starlight`) to enhance both armor and clothing while keeping classic weapon edges
 * and armor platings strictly separated.
 * Benefits:
 * - Preserves strict validation for existing tools, weapons, armor, and bags.
 * - Enables enchanting clothing outfits with water walking, fire walking, and utility runes.
 *
 * @param {string} id - Enhancement id from `ENHANCEMENTS`.
 * @param {Object|null} def - Item definition from `ITEMS`.
 * @returns {boolean} True when the enhancement is valid for the item.
 */
export function fits(id, def) {
  const e = ENHANCEMENTS[id];
  if (!e || !def) return false;
  if (e.on === 'wearable') {
    if (def.outfit) return !(e.minRarity && def.rarity === 'normal');
    return !!(def.armor && def.armor !== 'back');
  }
  // a piece worn on the head, shoulders, body, arms, legs, or feet; a bag is not armour
  if (e.on === 'armor') return !!def.armor && def.armor !== 'back';
  if (!def.uses) return false;
  if (id === 'lasting') return !!(def.weapon || def.tool || def.ranged || def.magic || (def.armor && def.armor !== 'back'));
  // a bow, crossbow, or magic staff takes the balance, but not a melee edge
  return e.on === 'any' ? !!(def.weapon || def.tool || def.ranged || def.magic) : !!def.weapon;
}

/**
 * Returns the special effect map granted by an enchanted armor or clothing slot, if any.
 *
 * @param {Object|null} slot - Item slot `{ id, n, e? }`.
 * @returns {Record<string, number|boolean>} Enchantment special effects map.
 */
export function enhancementEffects(slot) {
  const e = slot?.e && ENHANCEMENTS[slot.e];
  return e?.effects ?? {};
}

// What creatures leave behind when they fall: [item, min, max, chance].
export const LOOT = {
  gloomling: [['gloom_shard', 1, 1, 0.6], ['coal', 1, 1, 0.4], ['silk_thread', 1, 1, 0.25]],
  brute: [['brute_tusk', 1, 1, 0.7], ['coal', 2, 2], ['copper_ore', 1, 1, 0.5]],
  spitter: [['venom_sac', 1, 1, 0.7], ['coal', 1, 1, 0.6], ['silk_thread', 1, 1, 0.3]],
  golem: [['stone', 3, 3], ['iron_ore', 2, 2], ['crystal', 1, 1, 0.5], ['golem_core', 1, 1, 0.35]],
  snapper: [['raw_fish', 2, 2], ['snapper_fang', 1, 1, 0.6], ['pearl', 1, 1, 0.25], ['tide_pearl', 1, 1, 0.35]],
  frostprowler: [['rimeglass', 1, 1], ['hide', 1, 1, 0.6], ['frost_heart', 1, 1, 0.45]],
  kilncrab: [['emberglass', 1, 1], ['coal', 1, 2, 0.6], ['ember_heart', 1, 1, 0.45]],
};

/**
 * Applies asymptotic diminishing returns to raw loot/magic-find bonuses.
 *
 * How: Computes `(halfPoint * raw) / (halfPoint + raw)` for `raw > 0`.
 * Why: Prevents stacked loot modifiers (`mod('loot')`) from reaching 100% double-drop saturation.
 * Benefits:
 * - Industry-standard diminishing-return curve that keeps drop rates balanced at endgame.
 *
 * @param {number} rawBonus - Raw additive loot modifier (e.g. `0.5` for `+50%`).
 * @param {number} [halfPoint=1.0] - Value at which effective bonus reaches 50% of `halfPoint`.
 * @returns {number} Bounded effective bonus in `[0, halfPoint)`.
 */
export function effectiveLootBonus(rawBonus, halfPoint = 1.0) {
  if (!(rawBonus > 0) || !(halfPoint > 0)) return 0;
  return (halfPoint * rawBonus) / (halfPoint + rawBonus);
}

/**
 * Computes a Pseudo-Random Distribution (PRD) + hard-pity adjusted drop probability.
 *
 * How: Returns `Math.min(1, baseChance + step * Math.max(0, failCount - threshold))` when
 * `baseChance < 1`.
 * Why: Eliminates frustrating dry streaks on rare armor and weapon drops without raising the
 * initial base drop rate.
 * Benefits:
 * - Pure, deterministic formula directly testable in Vitest.
 *
 * @param {number} baseChance - Base drop probability in `(0, 1]`.
 * @param {number} [failCount=0] - Consecutive failed rolls since the last drop.
 * @param {number} [step=0.05] - Probability added per failed roll past `threshold`.
 * @param {number} [threshold=3] - Number of misses before pity scaling activates.
 * @returns {number} Adjusted probability in `[0, 1]`.
 */
export function prdChance(baseChance, failCount = 0, step = 0.05, threshold = 3) {
  if (baseChance >= 1) return 1;
  if (!(baseChance > 0)) return 0;
  const extra = step * Math.max(0, failCount - threshold);
  return Math.min(1, baseChance + extra);
}
