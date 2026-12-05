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
        || (game.worldStory?.completed?.size ?? 0) > 0
        || (game.worldStory?.liberated?.size ?? 0) > 0;
    },
  },
});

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
