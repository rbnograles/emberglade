/**
 * Expanded weapon catalogue, story/quest recipe unlock rules, creature & NPC weapon drop tables,
 * and unified drop-source / hunt-target lookups for the Crafting Weapons and Armor Sets menus.
 *
 * How: Declares 25 new weapons across melee, ranged, and magic archetypes (`WEAPON_ITEMS`) with
 * matching crafting recipes (`WEAPON_RECIPES`), 9 of which carry `questUnlock` gates evaluated by
 * `isQuestWeaponUnlocked()`. Maps every creature kind (`CREATURE_WEAPON_DROPS`) and NPC/garrison
 * rank (`NPC_WEAPON_DROPS`) to weighted weapon drops rolled via `rollCreatureWeaponDrop()` and
 * `rollNpcWeaponDrop()`. Exposes `weaponSources()` and `tierSetHuntTargets()` so the Crafting UI
 * and tooltips always display which creatures to hunt, which mercenaries carry a weapon, and which
 * quest or story unlocks it.
 * Why: Broadens combat build variety across every progression tier, ensures defeating creatures,
 * NPCs, and mercenaries feels richly rewarding with tangible weapon drops, and keeps every weapon
 * discoverable in the Crafting -> Weapons menu without spoiling quest/story weapons prematurely.
 * Benefits:
 * - Zero circular dependencies with `items.js` or `game.js` (pure rules module, 100% Vitest-testable).
 * - Single source of truth for drop rates, quest unlock visibility, and UI hunt/mercenary source tags.
 * - Preserves non-craftable Dungeon-Exclusive and Guild-Exclusive invariants while still registering
 *   every weapon in the Crafting -> Weapons catalogue.
 *
 * @module game/weapons
 */
import { LORE, COMMON_TIERS, TIER_NAMES } from './mythics.js';

/**
 * Metadata and predicates for Story & Quest weapon unlock gates.
 *
 * How: Each entry maps a `questUnlock` key on a weapon/recipe to a human-readable `label`, a
 * `category` (`'story' | 'quest'`), and a pure `unlocked(game)` predicate inspecting live story,
 * Twelve, questline, villager quest, or guild quest state.
 * Why: Keeps story- and quest-tied weapons hidden from the craft menu until the player actually
 * acquires or starts the corresponding story beat or quest.
 * Benefits:
 * - Adding new quest-gated weapons requires only a `questUnlock` key on the item and recipe.
 * - Automatically unlocks if the player already discovered or owns the weapon (e.g. from a drop).
 */
export const QUEST_UNLOCK_RULES = Object.freeze({
  hesper_story: {
    id: 'hesper_story',
    category: 'story',
    label: 'Story: Hesper\'s Prologue',
    unlocked: (game) => !!(game?.story?.met || game?.story?.done),
  },
  hesper_day2: {
    id: 'hesper_day2',
    category: 'story',
    label: 'Story: Hesper\'s Prologue (Day 2)',
    unlocked: (game) => !!((game?.story?.met && (game.story.day ?? 0) >= 1) || game?.story?.done),
  },
  the_twelve: {
    id: 'the_twelve',
    category: 'story',
    label: 'Story: Hunt of the Twelve',
    unlocked: (game) => !!(game?.story?.done || (game?.twelve?.taken?.length ?? 0) > 0),
  },
  titan_hunt: {
    id: 'titan_hunt',
    category: 'story',
    label: 'Story: The Unmade Titan (4+ Seals or Apex Hunt)',
    unlocked: (game) => {
      if ((game?.twelve?.taken?.length ?? 0) >= 4) return true;
      const quests = [...(game?.quests?.active?.values() ?? []), ...(game?.guild?.active ?? [])];
      return quests.some((q) => q.tier === 'abomination' || q.tier === 'absolute' || q.target === 'titan' || q.target === 'behemoth');
    },
  },
  questline_forge: {
    id: 'questline_forge',
    category: 'quest',
    label: 'Quest: Path of the Forge',
    unlocked: (game) => {
      const done = game?.questlines?.completed;
      if (done?.has('forge_1') || done?.has('forge_2')) return true;
      const quests = [...(game?.quests?.active?.values() ?? [])];
      return quests.some((q) => q.role === 'smith' || q.role === 'mechanic');
    },
  },
  questline_hunter: {
    id: 'questline_hunter',
    category: 'quest',
    label: 'Quest: Path of the Beast Hunter / Hunt Contract',
    unlocked: (game) => {
      const done = game?.questlines?.completed;
      if (done?.has('hunter_1') || done?.has('hunter_2')) return true;
      const quests = [...(game?.quests?.active?.values() ?? []), ...(game?.guild?.active ?? [])];
      return quests.some((q) => q.type === 'hunt' || q.type === 'slay' || q.role === 'hunter');
    },
  },
  questline_hearths: {
    id: 'questline_hearths',
    category: 'quest',
    label: 'Quest: Path of the Hearths',
    unlocked: (game) => {
      const done = game?.questlines?.completed;
      if (done?.has('hearths_1') || done?.has('hearths_2')) return true;
      return (game?.encounters?.restored?.size ?? 0) >= 1;
    },
  },
  questline_arcanist: {
    id: 'questline_arcanist',
    category: 'quest',
    label: 'Quest: Path of the Arcanist',
    unlocked: (game) => {
      const done = game?.questlines?.completed;
      if (done?.has('arcanist_1') || done?.has('arcanist_2')) return true;
      return (game?.progress?.ranks?.size ?? 0) >= 3;
    },
  },
  questline_vanguard: {
    id: 'questline_vanguard',
    category: 'quest',
    label: 'Quest: Path of the Vanguard / Guild Contract',
    unlocked: (game) => {
      const done = game?.questlines?.completed;
      if (done?.has('vanguard_1') || done?.has('vanguard_2')) return true;
      return (game?.guild?.active?.length ?? 0) > 0 || (game?.guild?.done ?? 0) > 0;
    },
  },
});

/**
 * Evaluates whether a story/quest-gated weapon or recipe is currently visible and unlocked.
 *
 * How: Returns `true` immediately when `questUnlock` is absent. Otherwise returns `true` if the
 * player already owns/discovered `itemId`, or if `QUEST_UNLOCK_RULES[questUnlock].unlocked(game)`
 * evaluates to `true`.
 * Why: Ensures quest-related weapons only appear in the craft menu once the player obtains the
 * relevant quest or story beat, while never hiding a weapon the player already acquired.
 * Benefits:
 * - Single shared check used by `Game.knowsRecipe()`, `Game.knowsWeapon()`, and `weaponCatalogueGroups()`.
 *
 * @param {string|null|undefined} questUnlock - Unlock rule key from `QUEST_UNLOCK_RULES`.
 * @param {Object|null} game - Live `Game` instance.
 * @param {string|null} [itemId=null] - Optional weapon item id to allow ownership bypass.
 * @returns {boolean} True when the weapon/recipe should be visible and craftable.
 */
export function isQuestWeaponUnlocked(questUnlock, game, itemId = null) {
  if (!questUnlock) return true;
  if (!game) return false;
  if (itemId) {
    if (game.journal?.items?.has(itemId)) return true;
    if (game.inv?.count?.(itemId) > 0) return true;
  }
  const rule = QUEST_UNLOCK_RULES[questUnlock];
  return rule ? !!rule.unlocked(game) : true;
}

/**
 * 25 new weapon item definitions merged into `ITEMS` in `src/game/items.js`.
 *
 * How: Covers 16 standard craftable/droppable weapons across daggers, spears, warhammers,
 * battleaxes, rapiers, halberds, tridents, claymores, recurve/bone/thunder bows, and frost/fire/
 * spectral wands & grimoires, plus 9 Story & Quest weapons tagged with `questUnlock`.
 * Why: Expands tactical weapon variety across every combat style and progression stage.
 * Benefits:
 * - Integrates seamlessly with `melee.js`, `archery.js`, `game.js` magic casting, and `models.js`.
 */
export const WEAPON_ITEMS = Object.freeze({
  // ---- 16 Standard Craftable & Creature/NPC/Mercenary Droppable Weapons ----
  flint_dagger: {
    name: 'Flint dagger', weapon: 4, uses: 110, stack: 1,
    hint: 'LMB: quick stone-edged blade favored by scouts and militia',
  },
  copper_spear: {
    name: 'Copper spear', weapon: 6, cleave: 0.2, uses: 280, stack: 1,
    hint: 'LMB: sweeping copper polearm that clips nearby foes',
  },
  iron_warhammer: {
    name: 'Iron warhammer', weapon: 8, stun: 0.4, uses: 520, stack: 1,
    hint: 'LMB: heavy iron maul that staggers foes for 0.4s',
  },
  iron_battleaxe: {
    name: 'Iron battleaxe', weapon: 9, cleave: 0.35, uses: 540, stack: 1,
    hint: 'LMB: broad iron axe that cleaves nearby enemies',
  },
  recurve_bow: {
    name: 'Recurve bow', ranged: { damage: 6, speed: 24, draw: 0.55 }, uses: 280, stack: 1,
    hint: 'Hold LMB to draw quickly, let go to shoot. Needs arrows',
  },
  bone_bow: {
    name: 'Bone warbow', ranged: { damage: 9, speed: 30, draw: 0.85 }, uses: 520, stack: 1,
    hint: 'Hold LMB to draw, let go to shoot. Sinew-backed warbow. Needs arrows',
  },
  silver_rapier: {
    name: 'Silver rapier', weapon: 10, cleave: 0.25, uses: 850, stack: 1,
    hint: 'LMB: balanced duelist blade carried by elite soldiers and stalkers',
  },
  venom_fang_dagger: {
    name: 'Venomfang kris', weapon: 11, cleave: 0.25, uses: 720, stack: 1,
    hint: 'LMB: serrated fang blade quenched in creature venom',
  },
  frostbite_halberd: {
    name: 'Frostbite halberd', weapon: 14, cleave: 0.4, great: 1.2, uses: 1400, stack: 1,
    hint: 'LMB: rimeglass polearm that cleaves foes and bites into great creatures (1.2x)',
  },
  volcanic_greataxe: {
    name: 'Volcanic greataxe', weapon: 17, cleave: 0.45, great: 1.3, uses: 2000, stack: 1,
    hint: 'LMB: emberglass cleaver that sweeps foes and deals 1.3x to great creatures',
  },
  thunder_javelin_bow: {
    name: 'Stormbow', ranged: { damage: 15, speed: 38, draw: 0.8, great: 1.35 }, uses: 1500, stack: 1,
    hint: 'Hold LMB to loose thunder-charged arrows (1.35x to great creatures). Needs arrows',
  },
  tidal_trident: {
    name: 'Tidal trident', weapon: 16, cleave: 0.4, great: 1.35, uses: 1800, stack: 1,
    hint: 'LMB: pearl-crested trident forged for deep-sea hunters (1.35x to great creatures)',
  },
  sunforged_claymore: {
    name: 'Sunforged claymore', weapon: 18, cleave: 0.4, stun: 0.5, uses: 2400, stack: 1,
    hint: 'LMB: gilded royal greatsword that cleaves and stuns foes for 0.5s',
  },
  glacier_wand: {
    name: 'Glacier wand', magic: { damage: 13, mana: 5, cd: 0.38, speed: 36, range: 40, slow: 3, look: 'frost' }, uses: 900, stack: 1,
    hint: 'LMB: rapid-cast frost bolt that chills enemies (5 mana)',
  },
  cinder_grimoire: {
    name: 'Cinder grimoire', magic: { damage: 17, mana: 7, cd: 0.44, speed: 32, range: 44, radius: 3.0, burn: 4, look: 'fire' }, uses: 1600, stack: 1,
    hint: 'LMB: unleashes a blazing fireburst that scorches an area (7 mana)',
  },
  banshee_lute_staff: {
    name: 'Wailcaller staff', magic: { damage: 20, mana: 7, cd: 0.4, speed: 40, range: 50, pierce: true, stun: 0.4, look: 'arcane' }, uses: 2200, stack: 1,
    hint: 'LMB: piercing spectral shriek that stuns enemies briefly (7 mana)',
  },

  // ---- 9 Story & Quest-Unlocked Weapons (only visible in Craft Menu when quest/story is obtained) ----
  hesper_emberblade: {
    name: 'Hesper\'s emberblade', weapon: 10, cleave: 0.3, uses: 950, stack: 1, questUnlock: 'hesper_story',
    hint: 'Story weapon. Watchfire blade taught by Hesper to fend off the lengthening dusk',
  },
  watcher_longbow: {
    name: 'Watchfire longbow', ranged: { damage: 12, speed: 32, draw: 0.7 }, uses: 1100, stack: 1, questUnlock: 'hesper_day2',
    hint: 'Story weapon. Balanced scout bow unlocked on Day 2 of Hesper\'s Prologue',
  },
  sealbreaker_lance: {
    name: 'Sealbreaker lance', weapon: 22, cleave: 0.45, great: 1.75, uses: 3600, stack: 1, questUnlock: 'the_twelve',
    hint: 'Story weapon. Forged for hunting The Twelve; deals 1.75x damage to great creatures',
  },
  hearthkeeper_staff: {
    name: 'Hearthkeeper staff', magic: { damage: 21, mana: 6, cd: 0.4, speed: 38, range: 50, radius: 3.0, burn: 4, great: 1.4, look: 'fire' }, uses: 3000, stack: 1, questUnlock: 'questline_hearths',
    hint: 'Quest weapon (Path of the Hearths). LMB: burning hearthfire burst (1.4x to great creatures)',
  },
  beastbane_cleaver: {
    name: 'Beastbane cleaver', weapon: 20, cleave: 0.5, great: 1.6, uses: 3200, stack: 1, questUnlock: 'questline_hunter',
    hint: 'Quest weapon (Beast Hunter). Wide cleaving blade dealing 1.6x damage to great creatures',
  },
  forgemaster_maul: {
    name: 'Forgemaster\'s maul', weapon: 23, stun: 0.9, cleave: 0.45, great: 1.5, uses: 4200, stack: 1, questUnlock: 'questline_forge',
    hint: 'Quest weapon (Path of the Forge). Stuns foes for 0.9s and deals 1.5x to great creatures',
  },
  arcanist_scepter: {
    name: 'Arcanist\'s scepter', magic: { damage: 24, mana: 7, cd: 0.36, speed: 46, range: 56, chain: 3, leap: 7, great: 1.5, look: 'lightning' }, uses: 3800, stack: 1, questUnlock: 'questline_arcanist',
    hint: 'Quest weapon (Path of the Arcanist). LMB: chaining arcane lance (1.5x to great creatures)',
  },
  vanguard_banner_spear: {
    name: 'Vanguard banner-spear', weapon: 21, cleave: 0.5, stun: 0.6, great: 1.4, uses: 3600, stack: 1, questUnlock: 'questline_vanguard',
    hint: 'Quest weapon (Path of the Vanguard). Sweeping Guild spear that stuns and cleaves',
  },
  titan_eclipse_edge: {
    name: 'Eclipse titanblade', weapon: 38, cleave: 0.6, stun: 1.1, great: 2.3, uses: 9500, relic: true, stack: 1, questUnlock: 'titan_hunt',
    hint: 'Story apex weapon. Unlocked while hunting the Unmade Titan; stuns, cleaves, and deals 2.3x to great creatures',
  },
});

/**
 * Crafting recipes for all 25 new weapons, merged into `RECIPES` in `src/game/crafting.js`.
 *
 * How: Story/quest weapons include `questUnlock` so `Game.knowsRecipe()` hides them until the
 * corresponding story beat or quest is obtained.
 * Why: Guarantees every new weapon is craftable at a workbench (or by hand for `flint_dagger`)
 * while respecting quest-gated discovery.
 * Benefits:
 * - Zero special-case crafting code needed; flows through `matchRecipe()` and `quickCraft()`.
 */
export const WEAPON_RECIPES = Object.freeze([
  { out: 'flint_dagger', n: 1, shapeless: ['stone', 'stick', 'fiber'], station: null },
  { out: 'copper_spear', n: 1, shapeless: ['copper_bar', 'stick', 'stick'], station: 'workbench' },
  { out: 'iron_warhammer', n: 1, shapeless: ['iron_bar', 'iron_bar', 'iron_bar', 'stick', 'stick'], station: 'workbench' },
  { out: 'iron_battleaxe', n: 1, shapeless: ['iron_bar', 'iron_bar', 'iron_bar', 'wood', 'stick'], station: 'workbench' },
  { out: 'recurve_bow', n: 1, shapeless: ['wood', 'wood', 'fiber', 'fiber', 'feather'], station: 'workbench' },
  { out: 'bone_bow', n: 1, shapeless: ['bone', 'bone', 'bone', 'fiber', 'fiber'], station: 'workbench' },
  { out: 'silver_rapier', n: 1, shapeless: ['silver_bar', 'silver_bar', 'iron_bar', 'leather'], station: 'workbench' },
  { out: 'venom_fang_dagger', n: 1, shapeless: ['iron_bar', 'snapper_fang', 'venom_sac', 'stick'], station: 'workbench' },
  { out: 'frostbite_halberd', n: 1, shapeless: ['silver_bar', 'silver_bar', 'rimeglass', 'rimeglass', 'stick'], station: 'workbench' },
  { out: 'volcanic_greataxe', n: 1, shapeless: ['gold_bar', 'gold_bar', 'emberglass', 'emberglass', 'stick'], station: 'workbench' },
  { out: 'thunder_javelin_bow', n: 1, shapeless: ['longbow', 'gold_bar', 'crystal', 'feather', 'feather'], station: 'workbench' },
  { out: 'tidal_trident', n: 1, shapeless: ['silver_bar', 'silver_bar', 'pearl', 'pearl', 'coral'], station: 'workbench' },
  { out: 'sunforged_claymore', n: 1, shapeless: ['gold_bar', 'gold_bar', 'diamond', 'iron_bar', 'leather'], station: 'workbench' },
  { out: 'glacier_wand', n: 1, shapeless: ['rimeglass', 'crystal', 'silver_bar', 'stick'], station: 'workbench' },
  { out: 'cinder_grimoire', n: 1, shapeless: ['emberglass', 'emberglass', 'gold_bar', 'leather', 'crystal'], station: 'workbench' },
  { out: 'banshee_lute_staff', n: 1, shapeless: ['gloom_shard', 'gloom_shard', 'gloom_shard', 'diamond', 'stick'], station: 'workbench' },
  // Story & Quest-Unlocked Weapon Recipes
  { out: 'hesper_emberblade', n: 1, shapeless: ['iron_sword', 'coal', 'coal', 'crystal'], station: 'workbench', questUnlock: 'hesper_story' },
  { out: 'watcher_longbow', n: 1, shapeless: ['hunting_bow', 'iron_bar', 'feather', 'feather', 'fiber'], station: 'workbench', questUnlock: 'hesper_day2' },
  { out: 'sealbreaker_lance', n: 1, shapeless: ['diamond_sword', 'crystal', 'crystal', 'golem_core', 'gold_bar'], station: 'workbench', questUnlock: 'the_twelve' },
  { out: 'hearthkeeper_staff', n: 1, shapeless: ['ember_staff', 'gold_bar', 'crystal', 'emberglass'], station: 'workbench', questUnlock: 'questline_hearths' },
  { out: 'beastbane_cleaver', n: 1, shapeless: ['iron_battleaxe', 'brute_tusk', 'snapper_fang', 'silver_bar'], station: 'workbench', questUnlock: 'questline_hunter' },
  { out: 'forgemaster_maul', n: 1, shapeless: ['iron_warhammer', 'gold_bar', 'diamond', 'golem_core'], station: 'workbench', questUnlock: 'questline_forge' },
  { out: 'arcanist_scepter', n: 1, shapeless: ['storm_staff', 'diamond', 'crystal', 'pearl'], station: 'workbench', questUnlock: 'questline_arcanist' },
  { out: 'vanguard_banner_spear', n: 1, shapeless: ['copper_spear', 'silver_bar', 'gold_bar', 'diamond'], station: 'workbench', questUnlock: 'questline_vanguard' },
  { out: 'titan_eclipse_edge', n: 1, shapeless: ['starmetal_sword', 'starmetal_bar', 'mythic_relic', 'golem_core', 'emberglass'], station: 'workbench', questUnlock: 'titan_hunt' },
]);

/**
 * Creature-to-weapon drop table: maps `ENEMY_KINDS` keys to arrays of `[weaponId, chance]`.
 *
 * How: Common/rare creatures have modest drop chances (10%–22%) so fighting night waves and cave
 * guardians occasionally yields weapons; regional Legendary bosses have 35%–50% drop chances;
 * The Twelve, Behemoth, and Unmade Titan have 65%–100% drop chances for signature weapons.
 * Why: Makes hunting specific creatures across every biome a direct, rewarding path to gear up.
 * Benefits:
 * - Drives both `rollCreatureWeaponDrop()` in live combat and `weaponSources()` in the Crafting menu.
 */
export const CREATURE_WEAPON_DROPS = Object.freeze({
  // Common & Rare night/cave/biome creatures
  gloomling: [['flint_dagger', 0.12], ['stone_sword', 0.08]],
  spitter: [['venom_fang_dagger', 0.12], ['recurve_bow', 0.08]],
  snapper: [['flint_dagger', 0.14], ['venom_fang_dagger', 0.1]],
  brute: [['copper_spear', 0.16], ['iron_battleaxe', 0.12]],
  golem: [['iron_warhammer', 0.22], ['giantbane_staff', 0.08]],
  frostprowler: [['frostbite_halberd', 0.16], ['glacier_wand', 0.14]],
  kilncrab: [['ember_pike', 0.18], ['volcanic_greataxe', 0.14]],
  // Wanderers
  boar: [['beastbane_cleaver', 0.25], ['iron_battleaxe', 0.2]],
  glasswalker: [['silver_rapier', 0.28], ['arcane_staff', 0.22]],
  // Green Meadow
  cockatrice: [['recurve_bow', 0.35], ['bone_bow', 0.25]],
  manticore: [['venom_fang_dagger', 0.4], ['recurve_bow', 0.3]],
  griffin: [['watcher_longbow', 0.65], ['thunder_javelin_bow', 0.45]],
  // Autumn Woods
  barghest: [['silver_rapier', 0.4], ['void_staff', 0.25]],
  wendigo: [['bone_bow', 0.4], ['iron_battleaxe', 0.3]],
  leshy: [['hearthkeeper_staff', 0.6], ['copper_spear', 0.4]],
  // Blossom Grove
  peryton: [['recurve_bow', 0.38], ['silver_rapier', 0.3]],
  bloomwyrm: [['venom_fang_dagger', 0.4], ['arcane_staff', 0.3]],
  kitsune: [['arcanist_scepter', 0.6], ['silver_rapier', 0.45]],
  // Pine Forest
  werewolf: [['bone_bow', 0.38], ['beastbane_cleaver', 0.32]],
  direbear: [['iron_battleaxe', 0.42], ['iron_warhammer', 0.35]],
  troll: [['forgemaster_maul', 0.65], ['iron_warhammer', 0.45]],
  // Sandy Flats
  dunescorpion: [['venom_fang_dagger', 0.45], ['crossbow', 0.3]],
  sandworm: [['copper_sword', 0.35], ['sunforged_claymore', 0.32]],
  sphinx: [['banshee_lute_staff', 0.65], ['sunforged_claymore', 0.45]],
  // Canyon Lands
  thunderbird: [['thunder_javelin_bow', 0.48], ['storm_staff', 0.38]],
  chimera: [['venom_fang_dagger', 0.4], ['ember_staff', 0.35]],
  minotaur: [['volcanic_greataxe', 0.65], ['iron_battleaxe', 0.45]],
  // Mountains
  roc: [['thunder_javelin_bow', 0.45], ['longbow', 0.35]],
  wyvern: [['thunder_javelin_bow', 0.45], ['arbalest', 0.35]],
  cyclops: [['forgemaster_maul', 0.7], ['titan_crusher', 0.35]],
  // Open Ocean
  leviathan: [['tidal_trident', 0.5], ['frost_scepter', 0.35]],
  megalodon: [['tidal_trident', 0.5], ['silver_rapier', 0.35]],
  kraken: [['tidal_trident', 0.75], ['astral_weaver_staff', 0.35]],
  // Snowy Peaks
  icedrake: [['glacier_wand', 0.5], ['frost_scepter', 0.4]],
  yeti: [['frostbite_halberd', 0.5], ['iron_warhammer', 0.35]],
  jotun: [['frostbite_halberd', 0.75], ['sealbreaker_lance', 0.45]],
  // Frozen Wastes
  icewraith: [['glacier_wand', 0.5], ['void_staff', 0.4]],
  amarok: [['frostbite_halberd', 0.5], ['starfall_bow', 0.3]],
  mammoth: [['arbalest', 0.6], ['forgemaster_maul', 0.55]],
  // Ashlands
  banshee: [['banshee_lute_staff', 0.55], ['void_staff', 0.4]],
  basilisk: [['venom_fang_dagger', 0.5], ['banshee_lute_staff', 0.4]],
  cerberus: [['volcanic_greataxe', 0.75], ['dawnbreaker_blade', 0.4]],
  // Volcano
  phoenix: [['cinder_grimoire', 0.55], ['meteor_rod', 0.4]],
  ifrit: [['volcanic_greataxe', 0.55], ['ember_staff', 0.4]],
  dragon: [['cinder_grimoire', 0.8], ['dawnbreaker_blade', 0.55], ['meteor_rod', 0.45]],
  // Apex Abomination & Absolute
  behemoth: [['titan_crusher', 0.85], ['titan_eclipse_edge', 0.6]],
  titan: [['titan_eclipse_edge', 1.0], ['dawnbreaker_blade', 0.7], ['astral_weaver_staff', 0.7]],
});

/**
 * NPC & Castle Garrison weapon drop table keyed by garrison rank (`militia`..`king`, `archer`)
 * or armed villager role (`guard`, `hunter`, `smith`).
 *
 * How: Each entry specifies a human-readable `label`, overall `dropChance`, and candidate `weapons`.
 * Why: Defeating hostile castle soldiers, wall archers, knights, kings, or armed guards now yields
 * weapon drops matching their rank and role, and surfaces in the Crafting -> Weapons source tags.
 * Benefits:
 * - Cleanly decoupled from `villagers.js` and `game.js` for unit testing and UI source lookup.
 */
export const NPC_WEAPON_DROPS = Object.freeze({
  militia: { label: 'Village Watch', chance: 0.35, weapons: ['flint_dagger', 'copper_spear', 'iron_sword'] },
  soldier: { label: 'Castle Soldier', chance: 0.45, weapons: ['iron_sword', 'iron_warhammer', 'iron_battleaxe'] },
  archer: { label: 'Wall Archer', chance: 0.45, weapons: ['hunting_bow', 'recurve_bow', 'longbow'] },
  elite: { label: 'Elite Soldier', chance: 0.55, weapons: ['silver_sword', 'silver_rapier', 'crossbow'] },
  knight: { label: 'Castle Knight', chance: 0.7, weapons: ['diamond_sword', 'sunforged_claymore', 'frostbite_halberd'] },
  king: { label: 'Castle King', chance: 0.9, weapons: ['gold_sword', 'sunforged_claymore', 'dawnbreaker_blade'] },
  guard: { label: 'Town Guard', chance: 0.35, weapons: ['copper_spear', 'iron_sword'] },
  hunter: { label: 'Village Hunter', chance: 0.35, weapons: ['hunting_bow', 'recurve_bow', 'bone_bow'] },
  smith: { label: 'Village Smith', chance: 0.35, weapons: ['iron_warhammer', 'copper_sword'] },
});

/**
 * Guild rank display lookup for exclusive Guild rank reward weapons.
 */
const GUILD_WEAPON_RANKS = Object.freeze({
  b_greatsword: 'B',
  a_runeblade: 'A',
  a_aether_staff: 'A',
  s_halberd: 'S',
  s_solar_staff: 'S',
  ss_glaive: 'SS',
  ss_astral_staff: 'SS',
  sss_greatsword: 'SSS',
  sss_celestial_staff: 'SSS',
  ex_blade: 'EX',
  ex_staff: 'EX',
});

/**
 * Checks whether an item definition represents a weapon (melee, ranged, or magic).
 *
 * @param {Object|null|undefined} def - Entry from `ITEMS`.
 * @returns {boolean} True when the item is a melee, ranged, or magic weapon.
 */
export const isWeaponItem = (def) => !!(def && (def.weapon || def.ranged || def.magic));

/**
 * Rolls a weapon drop when a creature of `kind` is defeated.
 *
 * How: Looks up `CREATURE_WEAPON_DROPS[kind]`, prioritizes weapons not yet in `ownedIds` so
 * hunting bosses steadily expands the player's arsenal, and tests each entry's drop probability
 * against `rng()` (returning at most 1 dropped weapon per kill).
 * Why: Gives creatures across all biomes meaningful weapon drops while preventing duplicate-only
 * frustration on rare bosses.
 * Benefits:
 * - Pure, deterministic function with injectable `rng` for Vitest unit tests.
 *
 * @param {string} kind - Creature identifier in `ENEMY_KINDS`.
 * @param {Iterable<string>|null} [ownedIds=null] - Weapon ids already owned or discovered.
 * @param {() => number} [rng=Math.random] - Uniform random number generator in `[0, 1)`.
 * @returns {string|null} Dropped weapon item ID, or `null` if no weapon dropped.
 */
export function rollCreatureWeaponDrop(kind, ownedIds = null, rng = Math.random) {
  const table = CREATURE_WEAPON_DROPS[kind];
  if (!table?.length) return null;
  const owned = ownedIds ? new Set(ownedIds) : null;
  // Prefer unowned weapons first so players discover new drops cleanly
  const ordered = owned
    ? [...table.filter(([id]) => !owned.has(id)), ...table.filter(([id]) => owned.has(id))]
    : table;
  for (const [id, chance] of ordered) {
    if (chance >= 1 || rng() < chance) return id;
  }
  return null;
}

/**
 * Rolls a weapon drop when a hostile NPC, garrison soldier, wall archer, knight, or king is defeated.
 *
 * How: Resolves the NPC's drop profile from `v.archer` (`'archer'`), `v.rank` (`militia`..`king`),
 * or `v.role` (`guard`, `hunter`, `smith`), checks `profile.chance` against `rng()`, and selects a
 * weapon from `profile.weapons` (preferring unowned weapons when `ownedIds` is provided).
 * Why: Rewards risky outlaw battles against castle garrisons and guards with rank-appropriate weapons.
 * Benefits:
 * - Pure, testable drop rule matching garrison progression from Militia up to Castle Kings.
 *
 * @param {Object|null} villager - Defeated NPC/guard entity.
 * @param {Iterable<string>|null} [ownedIds=null] - Weapon ids already owned or discovered.
 * @param {() => number} [rng=Math.random] - Uniform random number generator in `[0, 1)`.
 * @returns {string|null} Dropped weapon item ID, or `null` if no weapon dropped.
 */
export function rollNpcWeaponDrop(villager, ownedIds = null, rng = Math.random) {
  if (!villager) return null;
  const key = villager.archer ? 'archer' : (villager.rank ?? villager.role);
  const profile = NPC_WEAPON_DROPS[key];
  if (!profile || !profile.weapons.length) return null;
  if (profile.chance < 1 && rng() >= profile.chance) return null;
  const owned = ownedIds ? new Set(ownedIds) : null;
  const unowned = owned ? profile.weapons.filter((id) => !owned.has(id)) : [];
  const pool = unowned.length ? unowned : profile.weapons;
  return pool[Math.floor(rng() * pool.length) % pool.length];
}

// Precompute reverse index: weaponId -> creature names & npc labels
const CREATURES_BY_WEAPON = new Map();
for (const [kind, entries] of Object.entries(CREATURE_WEAPON_DROPS)) {
  const creatureName = LORE[kind]?.name ?? (kind[0].toUpperCase() + kind.slice(1));
  for (const [weaponId] of entries) {
    if (!CREATURES_BY_WEAPON.has(weaponId)) CREATURES_BY_WEAPON.set(weaponId, []);
    const list = CREATURES_BY_WEAPON.get(weaponId);
    if (!list.includes(creatureName)) list.push(creatureName);
  }
}

const NPCS_BY_WEAPON = new Map();
for (const profile of Object.values(NPC_WEAPON_DROPS)) {
  for (const weaponId of profile.weapons) {
    if (!NPCS_BY_WEAPON.has(weaponId)) NPCS_BY_WEAPON.set(weaponId, []);
    const list = NPCS_BY_WEAPON.get(weaponId);
    if (!list.includes(profile.label)) list.push(profile.label);
  }
}

/**
 * Returns structured acquisition and hunt-source details for any weapon ID.
 *
 * How: Aggregates creature drop sources (`CREATURES_BY_WEAPON`), NPC/garrison drop sources
 * (`NPCS_BY_WEAPON`), mercenary/enforcer carriers (`hunterOwners.get(id)`), story/quest unlock
 * metadata (`QUEST_UNLOCK_RULES`), Dungeon tier (`def.dungeonTier`), and Guild rank
 * (`GUILD_WEAPON_RANKS`).
 * Why: Powers the source chips in Crafting -> Weapons and item tooltips so players always know
 * exactly which creatures to hunt, which mercenary carries the weapon, or which quest unlocks it.
 * Benefits:
 * - Zero stale hardcoded UI strings — every source updates automatically from live data tables.
 *
 * @param {string} id - Weapon item id.
 * @param {Object} [options] - Optional context lookups.
 * @param {Object} [options.def=null] - Item definition from `ITEMS[id]`.
 * @param {Map<string, Array<{ name: string, faction: string }>>|null} [options.hunterOwners=null] - Map of weaponId -> mercenary/enforcer owners.
 * @returns {{ creatures: string[], mercenaries: string[], npcs: string[], quest: Object|null, dungeonTier: number|null, guildRank: string|null }}
 */
export function weaponSources(id, { def = null, hunterOwners = null } = {}) {
  const creatures = CREATURES_BY_WEAPON.get(id) ?? [];
  const npcs = NPCS_BY_WEAPON.get(id) ?? [];
  const rawHunters = hunterOwners?.get?.(id) ?? [];
  const mercenaries = rawHunters.map((h) => (typeof h === 'string' ? h : h.name));
  const questId = def?.questUnlock ?? WEAPON_ITEMS[id]?.questUnlock ?? null;
  const quest = questId && QUEST_UNLOCK_RULES[questId]
    ? { id: questId, category: QUEST_UNLOCK_RULES[questId].category, label: QUEST_UNLOCK_RULES[questId].label }
    : null;
  const dungeonTier = def?.dungeonTier ?? null;
  const guildRank = GUILD_WEAPON_RANKS[id] ?? null;
  return { creatures, mercenaries, npcs, quest, dungeonTier, guildRank };
}

/**
 * Returns the specific creatures to hunt for each Creature Drop Armor set tier (`common`..`absolute`).
 *
 * How: Maps each of the seven creature tiers to its canonical creature names from `LORE` and
 * `COMMON_TIERS` so the Crafting -> Armor Sets menu and tooltips tell players exactly which
 * creatures to hunt for every drop-only armor set.
 * Why: Previously Creature Drop Armor sets only showed the tier name without naming which
 * creatures belong to that tier.
 * Benefits:
 * - Gives players clear, actionable hunting targets right on every Armor Set card.
 *
 * @param {string} creatureTier - Creature tier (`'common' | 'rare' | 'unique' | 'legendary' | 'mythical' | 'abomination' | 'absolute'`).
 * @returns {{ tierLabel: string, creatures: string[], summary: string }|null} Hunt targets descriptor or null.
 */
export function tierSetHuntTargets(creatureTier) {
  if (!creatureTier || !TIER_NAMES[creatureTier]) return null;
  const nameOf = (k) => LORE[k]?.name ?? k;
  const byTier = {
    common: Object.entries(COMMON_TIERS).filter(([, t]) => t === 'common').map(([k]) => nameOf(k)),
    rare: Object.entries(COMMON_TIERS).filter(([, t]) => t === 'rare').map(([k]) => nameOf(k)),
    unique: ['Thornback Boar', 'Glasswalker'],
    legendary: ['Cockatrice', 'Manticore', 'Dire Bear', 'Wyvern', 'Yeti', 'Phoenix', 'Ifrit', 'Basilisk', 'Leviathan', 'Megalodon'],
    mythical: ['Griffin', 'Kitsune', 'Leshy', 'Troll', 'Sphinx', 'Minotaur', 'Cyclops', 'Kraken', 'Jotun', 'Elder Mammoth', 'Cerberus', 'Fire Dragon'],
    abomination: ['The Behemoth'],
    absolute: ['The Unmade Titan'],
  };
  const creatures = byTier[creatureTier] ?? [];
  const preview = creatures.length > 4 ? `${creatures.slice(0, 4).join(', ')} (+${creatures.length - 4} more)` : creatures.join(', ');
  return {
    tierLabel: TIER_NAMES[creatureTier],
    creatures,
    summary: `Hunt ${TIER_NAMES[creatureTier]} creatures: ${preview}`,
  };
}
