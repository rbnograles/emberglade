/**
 * Shared Story, Quest, Guild, Dungeon, and Exploration unlock predicates for weapons,
 * craftable clothing (`outfits.js`), and gear enchantments (`enhance.js`).
 *
 * How: Maps each `questUnlock` identifier to a human-readable `label`, `category`
 * (`'story' | 'quest' | 'guild' | 'dungeon'`), and pure `unlocked(game)` predicate that
 * inspects live story, Twelve, questline, villager/guild quest, dungeon clear, and
 * restoration progress.
 * Why: Centralizes progression-gating rules in a zero-dependency module so weapons,
 * high-tier clothing designs, and powerful enchantments share one deterministic unlock
 * contract without introducing circular imports between `items.js`, `outfits.js`, and
 * `enhance.js`.
 * Benefits:
 * - Prevents spoilers and premature crafting/enchanting before earning the matching quest/milestone.
 * - Automatically unlocks recipes if a player already owns or discovered the item in their world.
 * - Cleanly unit-testable in headless Vitest with zero DOM or Three.js dependencies.
 *
 * @module game/unlocks
 */
const GUILD_RANK_ORDER = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'EX'];
const rankIndex = (r) => GUILD_RANK_ORDER.indexOf(r);

/**
 * Canonical unlock rules shared by Story/Quest weapons, Quest-locked clothing, and Enchantments.
 */
export const QUEST_UNLOCK_RULES = Object.freeze({
  hesper_story: {
    id: 'hesper_story',
    category: 'story',
    label: "Story: Hesper's Prologue",
    unlocked: (game) => !!(game?.story?.met || game?.story?.done),
  },
  hesper_day2: {
    id: 'hesper_day2',
    category: 'story',
    label: "Story: Hesper's Prologue (Day 2)",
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
      if ((game?.questlines?.stage?.forge ?? 0) >= 1) return true;
      const quests = [...(game?.quests?.active?.values() ?? [])];
      return quests.some((q) => q.role === 'smith' || q.role === 'mechanic');
    },
  },
  questline_hunter: {
    id: 'questline_hunter',
    category: 'quest',
    label: 'Quest: Path of the Beast Hunter / Hunt Contract',
    unlocked: (game) => {
      if ((game?.questlines?.stage?.hunter ?? 0) >= 1) return true;
      const quests = [...(game?.quests?.active?.values() ?? []), ...(game?.guild?.active ?? [])];
      return quests.some((q) => q.type === 'hunt' || q.type === 'slay' || q.role === 'hunter');
    },
  },
  questline_hearths: {
    id: 'questline_hearths',
    category: 'quest',
    label: 'Quest: Path of the Hearths',
    unlocked: (game) => {
      if ((game?.questlines?.stage?.hearths ?? 0) >= 1) return true;
      return (game?.encounters?.restored?.size ?? 0) >= 1;
    },
  },
  questline_arcanist: {
    id: 'questline_arcanist',
    category: 'quest',
    label: 'Quest: Path of the Arcanist',
    unlocked: (game) => {
      if ((game?.questlines?.stage?.arcanist ?? 0) >= 1) return true;
      return (game?.progress?.ranks?.size ?? 0) >= 3;
    },
  },
  questline_vanguard: {
    id: 'questline_vanguard',
    category: 'quest',
    label: 'Quest: Path of the Vanguard / Guild Contract',
    unlocked: (game) => {
      if ((game?.questlines?.stage?.vanguard ?? 0) >= 1) return true;
      return (game?.guild?.active?.length ?? 0) > 0 || (game?.guild?.done ?? 0) > 0;
    },
  },
  tailor_craft: {
    id: 'tailor_craft',
    category: 'quest',
    label: 'Quest: Loom & Needle (Complete a Tailor/Villager job or Path of the Loom)',
    unlocked: (game) => {
      if ((game?.questlines?.stage?.artisan ?? 0) >= 1) return true;
      if ((game?.quests?.total ?? 0) >= 1) return true;
      const quests = [...(game?.quests?.active?.values() ?? [])];
      return quests.some((q) => q.role === 'tailor');
    },
  },
  harbour_tide: {
    id: 'harbour_tide',
    category: 'quest',
    label: 'Quest: Tidewarden (Start/complete a Harbourmaster cargo run or Artisan Step 2)',
    unlocked: (game) => {
      if ((game?.questlines?.stage?.artisan ?? 0) >= 2) return true;
      const quests = [...(game?.quests?.active?.values() ?? [])];
      return quests.some((q) => q.role === 'harbourmaster' || q.type === 'cargo');
    },
  },
  keeper_hearth: {
    id: 'keeper_hearth',
    category: 'quest',
    label: 'Quest: Rekindle 1 Keeper Hearth',
    unlocked: (game) => Math.max(game?.encounters?.restored?.size ?? 0, game?.gen?.restored?.size ?? 0) >= 1,
  },
  keeper_3: {
    id: 'keeper_3',
    category: 'quest',
    label: 'Quest: Rekindle 3 Keeper Hearths',
    unlocked: (game) => Math.max(game?.encounters?.restored?.size ?? 0, game?.gen?.restored?.size ?? 0) >= 3,
  },
  frost_trial: {
    id: 'frost_trial',
    category: 'quest',
    label: 'Quest: Frostbound Trial (Explore Snow/Winter lands or slay a Rare creature)',
    unlocked: (game) => {
      if ((game?.journal?.places?.has?.('snow') ?? false) || (game?.journal?.places?.has?.('winter') ?? false)) return true;
      return (game?.questlines?.counts?.['slay:rare'] ?? 0) >= 1;
    },
  },
  guild_e: {
    id: 'guild_e',
    category: 'guild',
    label: 'Guild Rank E+ (or 2+ Villager/Guild jobs)',
    unlocked: (game) => rankIndex(game?.guild?.rank ?? 'F') >= rankIndex('E') || (game?.guild?.done ?? 0) >= 2 || (game?.quests?.total ?? 0) >= 2,
  },
  guild_c: {
    id: 'guild_c',
    category: 'guild',
    label: 'Guild Rank C+ (or 8+ Guild quests)',
    unlocked: (game) => rankIndex(game?.guild?.rank ?? 'F') >= rankIndex('C') || (game?.guild?.done ?? 0) >= 8,
  },
  guild_a: {
    id: 'guild_a',
    category: 'guild',
    label: 'Guild Rank A+ (or 4+ Seals of the Twelve)',
    unlocked: (game) => rankIndex(game?.guild?.rank ?? 'F') >= rankIndex('A') || (game?.twelve?.taken?.length ?? 0) >= 4,
  },
  dungeon_delver: {
    id: 'dungeon_delver',
    category: 'dungeon',
    label: 'Dungeon: Clear any Multi-Floor Dungeon',
    unlocked: (game) => Object.values(game?.dungeons?.clears ?? {}).some((n) => n > 0) || (game?.twelve?.taken?.length ?? 0) >= 1,
  },
  sovereign_hero: {
    id: 'sovereign_hero',
    category: 'story',
    label: 'Story: Path of the Sovereign & Hero (Step 2+ or 4+ Seals)',
    unlocked: (game) => (game?.questlines?.stage?.sovereign ?? 0) >= 2 || (game?.twelve?.taken?.length ?? 0) >= 4 || !!(game?.titles?.has?.('title_hero') || game?.titles?.has?.('title_king')),
  },
});

/**
 * Returns the unlock rule metadata for a `questUnlock` key, or `null` if unknown.
 *
 * @param {string|null|undefined} questUnlock - Unlock rule key in `QUEST_UNLOCK_RULES`.
 * @returns {Object|null} Rule metadata object or `null`.
 */
export function unlockRuleOf(questUnlock) {
  return questUnlock ? (QUEST_UNLOCK_RULES[questUnlock] ?? null) : null;
}

/**
 * Evaluates whether a story/quest/guild/dungeon-gated recipe, clothing item, weapon,
 * or enchantment is currently unlocked for `game`.
 *
 * How: Returns `true` immediately if `questUnlock` is falsy or if `game.dev` is enabled.
 * Otherwise checks whether the player already owns/discovered `itemId` (so looted or
 * traded items are never hidden) or whether `QUEST_UNLOCK_RULES[questUnlock].unlocked(game)`
 * evaluates to `true`.
 * Why: Provides one consistent unlock predicate across `Game.knowsRecipe()`, `Game.knowsWeapon()`,
 * `Game.enhance()`, and Crafting/Enhance UI rows.
 * Benefits:
 * - Zero drift between crafting validation and UI unlock indicators.
 *
 * @param {string|null|undefined} questUnlock - Unlock rule key in `QUEST_UNLOCK_RULES`.
 * @param {Object|null} game - Live `Game` instance.
 * @param {string|null} [itemId=null] - Optional item id allowing ownership/journal bypass.
 * @returns {boolean} True when unlocked.
 */
export function isQuestUnlocked(questUnlock, game, itemId = null) {
  if (!questUnlock) return true;
  if (!game) return false;
  if (game.dev) return true;
  if (itemId) {
    if (game.journal?.items?.has?.(itemId)) return true;
    if ((game.inv?.count?.(itemId) ?? 0) > 0) return true;
    if (game.outfit?.id === itemId) return true;
  }
  const rule = QUEST_UNLOCK_RULES[questUnlock];
  return rule ? !!rule.unlocked(game) : true;
}

/**
 * Canonical level thresholds for progressive HUD & core-system unlocks.
 *
 * How: Maps each early-to-midgame feature ID to the player level that opens it so a brand-new
 * Level 1 character sees only essential survival controls and unlocks deeper RPG systems as they grow.
 * Why: Showing Journal/Chronicle, Mercenaries & Bounties, Skills, Creature Breakouts, and World
 * Chronicles all at once on Day 1 overwhelms new players and spoils Hesper's Prologue.
 * Benefits:
 * - Single numeric table referenced by rules, HUD, Character Sheet, Field Guide, and tests.
 *
 * @type {Readonly<{ journal: number, skills: number, mercenaries: number, breakout: number, world_story: number }>}
 */
export const FEATURE_UNLOCK_LEVELS = Object.freeze({
  journal: 3,
  skills: 5,
  mercenaries: 7,
  breakout: 15,
  world_story: 15,
});

/**
 * Progressive core-feature unlock predicates for HUD elements, menus, and world events.
 */
export const FEATURE_UNLOCKS = Object.freeze({
  journal: {
    id: 'journal',
    name: 'Your Chronicle',
    minLevel: FEATURE_UNLOCK_LEVELS.journal,
    unlockText: `Reach Level ${FEATURE_UNLOCK_LEVELS.journal} to unlock Your Chronicle (J)`,
    toastText: 'Journal Unlocked: Your Chronicle (J) is now open to track lore, creatures, and paths!',
    unlocked: (game) => {
      if (!game) return false;
      if (game.arenaMode) return true;
      return (game.progress?.level ?? 1) >= FEATURE_UNLOCK_LEVELS.journal || !!game.story?.done;
    },
  },
  skills: {
    id: 'skills',
    name: 'Skills',
    minLevel: FEATURE_UNLOCK_LEVELS.skills,
    unlockText: `Reach Level ${FEATURE_UNLOCK_LEVELS.skills} to unlock the Skill Tree and active skills`,
    toastText: 'Skills Unlocked! Open your Character Sheet (K → Skill tree) to learn your first skill!',
    unlocked: (game) => {
      if (!game) return false;
      if (game.arenaMode) return true;
      return (game.progress?.level ?? 1) >= FEATURE_UNLOCK_LEVELS.skills
        || (game.progress?.ranks?.size ?? 0) > 0
        || (game.progress?.bar?.some(Boolean) ?? false);
    },
  },
  mercenaries: {
    id: 'mercenaries',
    name: 'Mercenaries & Bounties',
    minLevel: FEATURE_UNLOCK_LEVELS.mercenaries,
    unlockText: `Reach Level ${FEATURE_UNLOCK_LEVELS.mercenaries} to unlock the Mercenaries & Bounties bar`,
    toastText: 'Mercenaries & Bounties Unlocked! Inspect hunters and realm bounties from your HUD.',
    unlocked: (game) => {
      if (!game) return false;
      if (game.arenaMode) return true;
      return (game.progress?.level ?? 1) >= FEATURE_UNLOCK_LEVELS.mercenaries
        || (game.law?.bountyLevel ?? 0) > 0
        || (game.mercenaries?.kills ?? 0) > 0
        || !!game.story?.done;
    },
  },
  breakout: {
    id: 'breakout',
    name: 'Creature Breakout',
    minLevel: FEATURE_UNLOCK_LEVELS.breakout,
    unlockText: `Finish Hesper's Prologue (or reach Level ${FEATURE_UNLOCK_LEVELS.breakout}) to unlock Creature Breakouts`,
    toastText: 'The Low Ember revealed: Great Creatures break loose every 15 days — watch your HUD!',
    unlocked: (game) => {
      if (!game) return false;
      if (game.arenaMode) return true;
      return !!game.story?.done
        || (game.progress?.level ?? 1) >= FEATURE_UNLOCK_LEVELS.breakout
        || !!(game.disasters?.current || game.disasters?.coming || (game.disasters?.stopped ?? 0) > 0 || (game.raids?.breaks ?? 0) > 0);
    },
  },
  world_story: {
    id: 'world_story',
    name: 'World Chronicles',
    minLevel: FEATURE_UNLOCK_LEVELS.world_story,
    unlockText: `Finish Hesper's Prologue (or reach Level ${FEATURE_UNLOCK_LEVELS.world_story}) to unlock World Chronicles`,
    toastText: "Hesper's World Chronicles are now open across the twelve countries!",
    unlocked: (game) => {
      if (!game) return false;
      if (game.arenaMode) return true;
      return !!game.story?.done
        || (game.progress?.level ?? 1) >= FEATURE_UNLOCK_LEVELS.world_story
        || (game.worldStory?.claimed?.size ?? 0) > 0
        || (game.worldStory?.liberated?.size ?? 0) > 0;
    },
  },
});

const CHRONICLE_TAB_ORDER = Object.freeze([
  'paths', 'worldstory', 'seals', 'lore', 'world', 'creatures', 'skills', 'vehicles', 'items',
]);

const MOUNT_WILD_KINDS = Object.freeze([
  'wild_horse', 'wild_camel', 'wild_unicorn', 'black_war_horse', 'white_war_horse', 'wild_pegasus',
]);

/**
 * Checks whether the player has discovered any mount in the wild or held any vehicle/frame item.
 *
 * How: Inspects `game.journal.seen` for mount species and `game.journal.items` for vehicle or
 * vehicle-frame identifiers.
 * Why: Keeps the Chronicle's Vehicles chapter hidden until the player actually encounters a mount,
 * crafts/loots a vehicle part, or reaches mid-early exploration (Level 8).
 * Benefits:
 * - Prevents spoiling late-game airships, submarines, and motorbikes at Level 3.
 *
 * @param {object|null|undefined} game - Active `Game` instance.
 * @returns {boolean} True when any mount or vehicle item has been discovered.
 */
function hasDiscoveredVehicleOrMount(game) {
  const seen = game?.journal?.seen;
  if (seen && MOUNT_WILD_KINDS.some((k) => seen.has(k))) return true;
  const items = game?.journal?.items;
  if (!items) return false;
  for (const id of items) {
    if (/(boat|raft|cart|carriage|bike|car|truck|plane|airship|sub|frame|saddle|fuel_can|repair_kit)/i.test(id)) {
      return true;
    }
  }
  return false;
}

/**
 * Progressive unlock predicates for individual Chronicle Lore field notes (`src/ui/lore-notes.js`).
 *
 * How: Maps each lore note title to a pure `unlocked(game)` predicate tied to early survival basics,
 * level milestones, discovered systems, or story completion. Starter survival notes are open as soon
 * as Your Chronicle unlocks at Level 3; deeper RPG/endgame lore unlocks one by one.
 * Why: Showing all 32 Lore notes (including Rank EX, Flight, Disasters, and the Unmade Titan) at
 * Level 3 spoils the entire campaign and overwhelms new players with endgame terminology.
 * Benefits:
 * - Makes the Lore chapter grow organically alongside the player's actual journey.
 * - Zero DOM dependencies so every unlock rule is directly testable in Vitest.
 *
 * @type {Readonly<Record<string, (game: object) => boolean>>}
 */
export const CHRONICLE_LORE_RULES = Object.freeze({
  // Starter survival field notes (open immediately when Journal unlocks at Lv 3)
  'Day and night': () => true,
  'Fire and floors': () => true,
  'Villages': () => true,
  'Farming': () => true,
  'Digging down': () => true,
  'Combat mode': () => true,

  // Skills & early combat (Lv 5+)
  'Skills': (g) => isFeatureUnlocked(g, 'skills'),
  'Aiming skills': (g) => isFeatureUnlocked(g, 'skills'),
  'Area skills': (g) => isFeatureUnlocked(g, 'skills'),
  'Better gear': (g) => (g?.progress?.level ?? 1) >= 5
    || ['copper_ore', 'copper_bar', 'iron_ore', 'iron_bar', 'silver_ore', 'gold_ore'].some((id) => g?.journal?.items?.has?.(id)),
  'Weaknesses': (g) => (g?.progress?.level ?? 1) >= 6 || (g?.journal?.seen?.size ?? 0) >= 3,
  'Jobs': (g) => (g?.progress?.level ?? 1) >= 5 || (g?.quests?.active?.size ?? 0) > 0 || (g?.quests?.total ?? 0) > 0,
  'Treasure': (g) => (g?.progress?.level ?? 1) >= 6 || !!(g?.journal?.items?.has?.('treasure_map')),

  // Mid-early settlements, elders, guild, katana, vehicles (Lv 7–12)
  'Elders': (g) => (g?.progress?.level ?? 1) >= 7 || (g?.quests?.total ?? 0) >= 1,
  'The Adventurers\' Guild': (g) => isFeatureUnlocked(g, 'mercenaries') || (g?.guild?.done ?? 0) > 0,
  'Castles': (g) => (g?.progress?.level ?? 1) >= 8 || isFeatureUnlocked(g, 'mercenaries'),
  'Katana stances': (g) => (g?.progress?.level ?? 1) >= 10
    || [...(g?.journal?.items ?? [])].some((id) => /katana/i.test(id)),
  'Vehicles': (g) => (g?.progress?.level ?? 1) >= 8 || hasDiscoveredVehicleOrMount(g),
  'Fuel': (g) => (g?.progress?.level ?? 1) >= 10 || !!(g?.journal?.items?.has?.('fuel_can')),
  'Repairs': (g) => (g?.progress?.level ?? 1) >= 10 || !!(g?.journal?.items?.has?.('repair_kit')),
  'Vehicle upgrades': (g) => (g?.progress?.level ?? 1) >= 12 || hasDiscoveredVehicleOrMount(g),
  'Rank armour': (g) => (g?.progress?.level ?? 1) >= 12 || rankIndex(g?.guild?.rank ?? 'F') >= rankIndex('E'),

  // World Chronicles, Breakouts, and Seals of the Twelve (after Hesper's Prologue / Lv 15+)
  'Tiers': (g) => isFeatureUnlocked(g, 'world_story'),
  'Wanderers': (g) => isFeatureUnlocked(g, 'world_story'),
  'Territories': (g) => isFeatureUnlocked(g, 'world_story'),
  'Disasters': (g) => isFeatureUnlocked(g, 'breakout'),
  'Mythical creatures': (g) => !!g?.story?.done || (g?.twelve?.revealed?.size ?? 0) > 0 || (g?.twelve?.taken?.length ?? 0) > 0,
  'Giant-slaying weapons': (g) => !!g?.story?.done || (g?.progress?.level ?? 1) >= 25,
  'Great hunts': (g) => !!g?.story?.done || (g?.twelve?.taken?.length ?? 0) > 0,
  'Conqueror\'s Will': (g) => (g?.progress?.level ?? 1) >= 30 || !!(g?.progress?.has?.('conquerors_will')),
  'Flight': (g) => (g?.progress?.level ?? 1) >= 100 || rankIndex(g?.guild?.rank ?? 'F') >= rankIndex('S'),
  'Rank EX': (g) => (g?.progress?.level ?? 1) >= 200 || rankIndex(g?.guild?.rank ?? 'F') >= rankIndex('SS'),
});

/**
 * Evaluates whether a specific Lore field note should be visible in Your Chronicle.
 *
 * How: Immediately returns `true` when `all` or `game.arenaMode` is enabled; otherwise runs the
 * matching predicate in `CHRONICLE_LORE_RULES` (defaulting to `true` for unknown custom notes).
 * Why: Keeps Your Chronicle's Lore tab spoiler-free early while progressively surfacing deeper mechanics.
 * Benefits:
 * - Players learn survival fundamentals first, then skills, guild, vehicles, breakouts, and endgame arts.
 *
 * @param {string} title - Lore note heading from `LORE_NOTES`.
 * @param {object|null|undefined} game - Active `Game` instance.
 * @param {{ all?: boolean }} [opts] - Options (`all: true` unlocks every note for arena testing).
 * @returns {boolean} True when the lore note is unlocked.
 */
export function isLoreNoteUnlocked(title, game, { all = false } = {}) {
  if (all || game?.arenaMode) return true;
  const pred = CHRONICLE_LORE_RULES[title];
  return pred ? !!pred(game) : true;
}

/**
 * Evaluates whether a specific chapter tab inside Your Chronicle is currently unlocked.
 *
 * How: Gates each Chronicle tab behind the exact milestone that introduces it:
 * - `'lore'`, `'world'`, `'creatures'`, `'items'`: open as soon as Journal unlocks (Lv 3), showing only discovered entries.
 * - `'skills'`: opens at Lv 5 (`isFeatureUnlocked(game, 'skills')`).
 * - `'vehicles'`: opens once a mount/vehicle item is discovered or at Lv 8+.
 * - `'paths'`: opens once at least one Progression Path has been unlocked (never displays all 13 locked paths upfront).
 * - `'worldstory'`: opens only when World Chronicles unlocks (Hesper's Prologue done or Lv 15).
 * - `'seals'`: opens only once Hesper's Prologue finishes or any Seal is revealed/taken.
 * Why: Prevents the Journal from immediately revealing endgame Progression Paths, World Story chapters,
 * the Twelve Seals, and Skills tabs before the player reaches those milestones.
 * Benefits:
 * - Every tab in Your Chronicle unlocks one by one as the player progresses.
 * - Pure, side-effect-free predicate shared by `Chronicle` UI and unit tests.
 *
 * @param {string} tabId - Chronicle tab identifier.
 * @param {object|null|undefined} game - Active `Game` instance.
 * @param {{ all?: boolean }} [opts] - Options (`all: true` reveals every tab for arena mode).
 * @returns {boolean} True when the tab should appear in Your Chronicle.
 */
export function isChronicleTabUnlocked(tabId, game, { all = false } = {}) {
  if (all || game?.arenaMode) return true;
  if (!game) return false;
  switch (tabId) {
    case 'lore':
    case 'world':
    case 'creatures':
    case 'items':
      return true;
    case 'skills':
      return isFeatureUnlocked(game, 'skills');
    case 'vehicles':
      return (game.progress?.level ?? 1) >= 8 || hasDiscoveredVehicleOrMount(game);
    case 'paths':
      return (game.questlines?.journalRows?.() ?? []).some((row) => !row.hidden);
    case 'worldstory':
      return isFeatureUnlocked(game, 'world_story');
    case 'seals':
      return !!game.story?.done
        || (game.twelve?.revealed?.size ?? 0) > 0
        || (game.twelve?.taken?.length ?? 0) > 0;
    default:
      return true;
  }
}

/**
 * Returns the ordered list of Chronicle tab IDs currently unlocked for `game`.
 *
 * How: Filters `CHRONICLE_TAB_ORDER` through `isChronicleTabUnlocked(tabId, game, { all })`.
 * Why: Allows `Chronicle.render()` to build bookmarks, top navigation tabs, and safe fallback tab
 * selection from one authoritative list.
 * Benefits:
 * - Guarantees a locked tab can never be active or rendered as an empty spoiler page.
 *
 * @param {object|null|undefined} game - Active `Game` instance.
 * @param {{ all?: boolean }} [opts] - Options (`all: true` reveals every tab).
 * @returns {string[]} Ordered list of unlocked tab identifiers.
 */
export function visibleChronicleTabs(game, { all = false } = {}) {
  return CHRONICLE_TAB_ORDER.filter((tabId) => isChronicleTabUnlocked(tabId, game, { all }));
}

/**
 * Evaluates whether a World Story regional arc should be shown in Your Chronicle once World Story unlocks.
 *
 * How: Reveals the starter Green Meadow arc (`arc_meadow`) first, plus any country arc whose biome
 * the player has walked (`game.journal.places`) or where any chapter has been discovered, tracked,
 * completed, or claimed.
 * Why: Even after Hesper's Prologue finishes, showing all 12 continental regions and 76 chapters at
 * once spoils distant endgame lands before the player sets foot in them.
 * Benefits:
 * - Regional World Story chapters unfold country by country as you explore Emberglade.
 * - Any already-completed or tracked chapter is always visible and claimable.
 *
 * @param {object} arc - World Story arc descriptor (`{ id, biome, questIds }`).
 * @param {object|null|undefined} game - Active `Game` instance.
 * @param {{ all?: boolean }} [opts] - Options (`all: true` reveals all arcs).
 * @returns {boolean} True when the arc should be listed in Chronicle → World Story.
 */
export function isWorldStoryArcVisible(arc, game, { all = false } = {}) {
  if (!arc) return false;
  if (all || game?.arenaMode) return true;
  if (!isFeatureUnlocked(game, 'world_story')) return false;
  if (arc.biome === 'meadow' || arc.id === 'arc_meadow') return true;
  if (arc.biome && game?.journal?.places?.has?.(arc.biome)) return true;
  const ws = game?.worldStory;
  if (!ws) return false;
  return (arc.questIds ?? []).some(
    (id) => ws.completed?.has?.(id) || ws.claimed?.has?.(id) || ws.discovered?.has?.(id) || ws.trackedId === id,
  );
}

/**
 * Evaluates whether a core UI/gameplay feature (`'journal'`, `'skills'`, `'mercenaries'`,
 * `'breakout'`, or `'world_story'`) is currently unlocked for `game`.
 *
 * How: Looks up `featureId` in `FEATURE_UNLOCKS` and invokes its pure `unlocked(game)` predicate.
 * Why: Guarantees HUD visibility, keyboard shortcuts, Character Sheet tabs, touch pads, and
 * background event schedulers all agree on the exact same unlock boundaries.
 * Benefits:
 * - Zero drift between UI controls and game rules.
 * - Cleanly bypasses gates in `game.dev` mode for testing and arena workflows.
 *
 * @param {object|null|undefined} game - Active `Game` instance.
 * @param {string} featureId - Feature key in `FEATURE_UNLOCKS`.
 * @returns {boolean} True when unlocked.
 */
export function isFeatureUnlocked(game, featureId) {
  const rule = FEATURE_UNLOCKS[featureId];
  return rule ? !!rule.unlocked(game) : true;
}

/**
 * Returns the list of level-gated features that crossed their `minLevel` threshold between
 * `prevLevel` and `nextLevel` (used to fire celebratory unlock announcements on level-up).
 *
 * How: Filters `Object.values(FEATURE_UNLOCKS)` to level-based entries where
 * `prevLevel < rule.minLevel && nextLevel >= rule.minLevel` and the feature is now unlocked.
 * Why: Gives players clear, immediate feedback the moment Journal (Lv 3), Skills (Lv 5), or
 * Mercenaries & Bounties (Lv 7) open up.
 * Benefits:
 * - Prevents silent UI pop-ins and rewards early level-ups with tangible system milestones.
 *
 * @param {number} prevLevel - Player level before gaining XP.
 * @param {number} nextLevel - Player level after gaining XP.
 * @param {object|null|undefined} [game=null] - Optional live `Game` instance.
 * @returns {Array<object>} Newly unlocked feature rule descriptors.
 */
export function newlyUnlockedFeatures(prevLevel, nextLevel, game = null) {
  if (!(nextLevel > prevLevel)) return [];
  return Object.values(FEATURE_UNLOCKS).filter(
    (rule) => prevLevel < rule.minLevel && nextLevel >= rule.minLevel && (!game || rule.unlocked(game)),
  );
}
