/**
 * @fileoverview Pure rules, scoring, milestone tracking, and ranking engine for Emberglade's
 * World Leaderboard of Accomplishments.
 *
 * ## How
 * - Extracts normalized accomplishment records from live `Game` instances, serialized saves,
 *   cloud `public.players` / `get_world_leaderboard` rows, and deterministic world legends.
 * - Evaluates 18 iconic milestones (`ACCOMPLISHMENT_MILESTONES`) spanning story, Keepers,
 *   The Twelve, the Unmade Titan, Guild ranks, dungeons, fortresses, the Sunken Colosseum,
 *   mercenaries, titles, crafting, and exploration.
 * - Computes a deterministic, monotonic Accomplishment Score (`computeAccomplishmentScore`)
 *   and ranks entries across 8 specialized categories (`ACCOMPLISHMENT_CATEGORIES`).
 *
 * ## Why
 * - Keeps all leaderboard formulas, badge checks, and merge/deduplication rules completely
 *   decoupled from DOM and Three.js so Vitest can exhaustively test every case headless.
 * - Provides a single source of truth shared by cloud uploads (`summary.js` / `cloud.js`)
 *   and the in-game World Leaderboard overlay (`ui/leaderboard.js`).
 *
 * ## Benefits
 * - Works seamlessly both online (global Supabase rankings) and offline (local slots + World Legends).
 * - Backwards-compatible with older saves and legacy 8-column `public.players` database rows.
 * - Monotonic scoring ensures every accomplishment earned always moves the player forward.
 *
 * @module game/leaderboard
 */

import { hash2 } from '../../core/noise.js';
import { RANKS as GUILD_RANKS, rankIndex as guildRankIndex } from '../settlements/guild.js';
import { KEEPERS } from '../settlements/keepers.js';
import { TWELVE_ORDER } from '../creatures/mythics.js';
import { ARENA_RANKS } from '../simulation/colosseum.js';
import { OSWIN, WARDEN_LEVEL } from '../story/finale.js';
import { TITLES } from '../progression/titles.js';

const TOTAL_KEEPERS = KEEPERS.length;
const TOTAL_SEALS = TWELVE_ORDER.length;
const CHAMPION_ARENA_RANK = ARENA_RANKS.length - 1;

const nonNegInt = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
const safeRank = (r) => (GUILD_RANKS.includes(r) ? r : 'F');

/**
 * Leaderboard categories available for sorting and comparing accomplishments.
 *
 * How: Each category defines a stable `id`, display `label`, short metric `unit`,
 * `metric(entry)` extractor returning the primary sort number, and `format(entry)`
 * formatter returning a concise table string.
 * Why: Lets players compare overall accomplishment glory or drill into specific playstyles
 * (boss hunting, dungeon delving, questing, combat, building, or exploration).
 * Benefits:
 * - Drives both SQL category sorting (`get_world_leaderboard`) and client-side re-sorting.
 *
 * @readonly
 */
export const ACCOMPLISHMENT_CATEGORIES = Object.freeze([
  Object.freeze({
    id: 'overall',
    label: 'Overall',
    unit: 'Glory',
    metric: (e) => e.score,
    format: (e) => `${formatNumber(e.score)} pts`,
  }),
  Object.freeze({
    id: 'level',
    label: 'Level',
    unit: 'Level',
    metric: (e) => e.level,
    format: (e) => `Lv ${formatNumber(e.level)}`,
  }),
  Object.freeze({
    id: 'bosses',
    label: 'Bosses & Seals',
    unit: 'Feats',
    metric: (e) => (e.titanBound ? 1000 : 0) + e.sealsTaken * 50 + e.keepersRestored * 30 + e.bossesSlain,
    format: (e) => `${e.sealsTaken}/${TOTAL_SEALS} Seals · ${e.keepersRestored}/${TOTAL_KEEPERS} Keepers`,
  }),
  Object.freeze({
    id: 'dungeons',
    label: 'Dungeons',
    unit: 'Clears',
    metric: (e) => e.dungeonsCleared * 2 + e.fortressesLiberated,
    format: (e) => `${formatNumber(e.dungeonsCleared)} Dng · ${formatNumber(e.fortressesLiberated)} Fort`,
  }),
  Object.freeze({
    id: 'quests',
    label: 'Quests & Guild',
    unit: 'Rank / Done',
    metric: (e) => e.guildRankIndex * 100 + e.questsDone + e.goalsDone,
    format: (e) => `Rank ${e.guildRank} · ${formatNumber(e.questsDone)} Quests`,
  }),
  Object.freeze({
    id: 'combat',
    label: 'Combat & Arena',
    unit: 'Victories',
    metric: (e) => e.monstersSlain + e.mercenariesBeaten * 25 + e.colosseumWins * 20 + e.colosseumRank * 40,
    format: (e) => `${formatNumber(e.monstersSlain)} Slain · ${formatNumber(e.colosseumWins)} Arena`,
  }),
  Object.freeze({
    id: 'builder',
    label: 'Build & Craft',
    unit: 'Works',
    metric: (e) => e.itemsBuilt + e.itemsCrafted + e.titlesUnlocked * 15,
    format: (e) => `${formatNumber(e.itemsBuilt)} Built · ${formatNumber(e.itemsCrafted)} Crafted`,
  }),
  Object.freeze({
    id: 'explorer',
    label: 'Exploration',
    unit: 'Land & Days',
    metric: (e) => e.regionsDiscovered * 20 + e.keepersFound * 15 + e.day,
    format: (e) => `${formatNumber(e.regionsDiscovered)} Regions · Day ${formatNumber(e.day)}`,
  }),
]);

/** Lookup map from category id to category definition. */
export const CATEGORY_BY_ID = Object.freeze(
  Object.fromEntries(ACCOMPLISHMENT_CATEGORIES.map((c) => [c.id, c])),
);

/**
 * Curated catalogue of 18 iconic Emberglade accomplishments and milestone badges.
 *
 * How: Each milestone specifies an `id`, `name`, `icon`, `tier` (matching `TITLE_RARITY` tiers),
 * `points`, concise `description`, `total` target, and `value(metrics)` extractor returning the
 * player's raw progress toward `total`.
 * Why: Translates Emberglade's sprawling progression systems into recognizable trophies that
 * players can track, chase, and display on the World Leaderboard.
 * Benefits:
 * - Earned badge IDs are compact strings stored in `players.badges` JSONB.
 * - Progress bars update live from existing game state with zero extra save fields required.
 *
 * @readonly
 */
export const ACCOMPLISHMENT_MILESTONES = Object.freeze([
  Object.freeze({
    id: 'prologue_done',
    name: "Hesper's Trial",
    icon: '🔥',
    tier: 'common',
    points: 150,
    description: 'Finish the three-day prologue with Hesper.',
    total: 1,
    value: (m) => (m.prologueDone ? 1 : 0),
  }),
  Object.freeze({
    id: 'first_keeper',
    name: 'Hearth Seeker',
    icon: '🕯',
    tier: 'uncommon',
    points: 200,
    description: 'Restore your first Keeper hearth.',
    total: 1,
    value: (m) => Math.min(1, m.keepersRestored),
  }),
  Object.freeze({
    id: 'all_keepers',
    name: 'Keeper of Hearths',
    icon: '☀',
    tier: 'legendary',
    points: 1500,
    description: `Restore all ${TOTAL_KEEPERS} Keeper hearths across Emberglade.`,
    total: TOTAL_KEEPERS,
    value: (m) => Math.min(TOTAL_KEEPERS, m.keepersRestored),
  }),
  Object.freeze({
    id: 'first_seal',
    name: 'Seal Breaker',
    icon: '✦',
    tier: 'rare',
    points: 350,
    description: 'Claim your first seal from one of the Twelve.',
    total: 1,
    value: (m) => Math.min(1, m.sealsTaken),
  }),
  Object.freeze({
    id: 'six_seals',
    name: 'Half the Choir',
    icon: '⚜',
    tier: 'epic',
    points: 900,
    description: 'Claim 6 seals of the Twelve.',
    total: 6,
    value: (m) => Math.min(6, m.sealsTaken),
  }),
  Object.freeze({
    id: 'all_seals',
    name: 'Bearer of the Twelve',
    icon: '👑',
    tier: 'legendary',
    points: 2000,
    description: `Claim all ${TOTAL_SEALS} seals of the Twelve.`,
    total: TOTAL_SEALS,
    value: (m) => Math.min(TOTAL_SEALS, m.sealsTaken),
  }),
  Object.freeze({
    id: 'titan_bound',
    name: 'Binder of the Unmade',
    icon: '🌋',
    tier: 'mythical',
    points: 3500,
    description: 'Bind the Unmade Titan on its throne in the Caldera.',
    total: 1,
    value: (m) => (m.titanBound ? 1 : 0),
  }),
  Object.freeze({
    id: 'guild_s',
    name: 'S-Rank Adventurer',
    icon: '🛡',
    tier: 'epic',
    points: 800,
    description: 'Reach Adventurers Guild Rank S or higher.',
    total: 1,
    value: (m) => (m.guildRankIndex >= guildRankIndex('S') ? 1 : 0),
  }),
  Object.freeze({
    id: 'guild_ex',
    name: 'EX-Rank Legend',
    icon: '★',
    tier: 'mythical',
    points: 2500,
    description: 'Reach Adventurers Guild Rank EX.',
    total: 1,
    value: (m) => (m.guildRankIndex >= guildRankIndex('EX') ? 1 : 0),
  }),
  Object.freeze({
    id: 'dungeon_delver',
    name: 'Dungeon Delver',
    icon: '🗝',
    tier: 'rare',
    points: 400,
    description: 'Clear 5 underground dungeons.',
    total: 5,
    value: (m) => Math.min(5, m.dungeonsCleared),
  }),
  Object.freeze({
    id: 'dungeon_master',
    name: 'Abyss Conqueror',
    icon: '⚔',
    tier: 'legendary',
    points: 1400,
    description: 'Clear 20 underground dungeons.',
    total: 20,
    value: (m) => Math.min(20, m.dungeonsCleared),
  }),
  Object.freeze({
    id: 'fortress_breaker',
    name: 'Fortress Liberator',
    icon: '🏰',
    tier: 'epic',
    points: 750,
    description: 'Liberate 10 continental fortresses.',
    total: 10,
    value: (m) => Math.min(10, m.fortressesLiberated),
  }),
  Object.freeze({
    id: 'arena_champion',
    name: 'Colosseum Champion',
    icon: '🏆',
    tier: 'legendary',
    points: 1200,
    description: 'Reach Champion rank in the Sunken Colosseum.',
    total: CHAMPION_ARENA_RANK,
    value: (m) => Math.min(CHAMPION_ARENA_RANK, m.colosseumRank),
  }),
  Object.freeze({
    id: 'hunter_bane',
    name: 'Bane of Hunters',
    icon: '🎯',
    tier: 'epic',
    points: 700,
    description: 'Defeat 25 Mercenaries or Guild Enforcers.',
    total: 25,
    value: (m) => Math.min(25, m.mercenariesBeaten),
  }),
  Object.freeze({
    id: 'title_collector',
    name: 'Storied Name',
    icon: '📜',
    tier: 'rare',
    points: 500,
    description: 'Unlock 50 character titles.',
    total: 50,
    value: (m) => Math.min(50, m.titlesUnlocked),
  }),
  Object.freeze({
    id: 'centurion',
    name: 'Centurion of Emberglade',
    icon: '⚡',
    tier: 'rare',
    points: 450,
    description: 'Reach character level 100.',
    total: 100,
    value: (m) => Math.min(100, m.level),
  }),
  Object.freeze({
    id: 'ascendant',
    name: 'Apex of the Glade',
    icon: '🌟',
    tier: 'legendary',
    points: 1600,
    description: 'Reach character level 500.',
    total: 500,
    value: (m) => Math.min(500, m.level),
  }),
  Object.freeze({
    id: 'master_builder',
    name: 'Master Architect',
    icon: '🔨',
    tier: 'uncommon',
    points: 350,
    description: 'Build 250 structures and craft 250 items.',
    total: 500,
    value: (m) => Math.min(250, m.itemsBuilt) + Math.min(250, m.itemsCrafted),
  }),
]);

/** Lookup map from milestone id to milestone definition. */
export const MILESTONE_BY_ID = Object.freeze(
  Object.fromEntries(ACCOMPLISHMENT_MILESTONES.map((m) => [m.id, m])),
);

/**
 * Formats an integer with grouped thousands separators for compact HUD/leaderboard display.
 *
 * How: Rounds finite numeric input and formats with `en-GB` locale separators; defaults to `'0'`.
 * Why: Keeps scores, kills, and build counts scannable across desktop and mobile screens.
 * Benefits:
 * - Deterministic formatting across all leaderboard cells and summary cards.
 *
 * @param {number} n - Numeric value to format.
 * @returns {string} Formatted integer string.
 */
export function formatNumber(n) {
  return Math.round(Number.isFinite(Number(n)) ? Number(n) : 0).toLocaleString('en-GB');
}

/**
 * Evaluates every accomplishment milestone against a normalized metrics object.
 *
 * How: Runs each `ACCOMPLISHMENT_MILESTONES` entry's `value(metrics)` function and derives
 * `done`, `total`, `pct` (`0..1`), and `earned` (`done >= total`).
 * Why: Drives both the badge list uploaded to Supabase and the interactive progress cards
 * in the "My Accomplishments" tab.
 * Benefits:
 * - Guarantees earned badges and UI progress bars never disagree.
 *
 * @param {Object} metrics - Normalized accomplishment metrics object.
 * @returns {Array<{ id: string, name: string, icon: string, tier: string, points: number, description: string, done: number, total: number, pct: number, earned: boolean }>}
 */
export function evaluateMilestones(metrics) {
  return ACCOMPLISHMENT_MILESTONES.map((def) => {
    const done = Math.max(0, Math.min(def.total, nonNegInt(def.value(metrics))));
    const earned = done >= def.total;
    return {
      id: def.id,
      name: def.name,
      icon: def.icon,
      tier: def.tier,
      points: def.points,
      description: def.description,
      done,
      total: def.total,
      pct: def.total > 0 ? done / def.total : earned ? 1 : 0,
      earned,
    };
  });
}

/**
 * Computes the deterministic total Accomplishment Score ("Glory") for a player world.
 *
 * How: Sums weighted progression terms across all major Emberglade systems (level, Guild rank,
 * Keepers restored/found, Twelve seals, Unmade Titan binding, dungeons cleared, fortresses
 * liberated, bosses slain, quests/goals done, titles unlocked, Colosseum rank/wins, mercenaries
 * defeated, regions discovered, monsters slain, building/crafting, days survived) plus the
 * milestone bonus points of all earned badges.
 * Why: Gives players with different playstyles (combat, exploration, crafting, story, guild)
 * a fair, transparent, strictly non-decreasing headline score for global comparison.
 * Benefits:
 * - Pure math with zero external state; easy to audit and unit-test for monotonicity.
 * - Rewards major endgame feats (Unmade Titan, Twelve Seals, EX Rank) decisively while still
 *   giving early players visible score jumps from Day 1 onward.
 *
 * @param {Object} m - Normalized accomplishment metrics.
 * @returns {number} Non-negative integer Accomplishment Score.
 */
export function computeAccomplishmentScore(m) {
  const rankIdx = Number.isFinite(m.guildRankIndex) ? Math.max(0, m.guildRankIndex) : Math.max(0, guildRankIndex(safeRank(m.guildRank)));
  const badgeBonus = Array.isArray(m.badges)
    ? m.badges.reduce((sum, id) => sum + (MILESTONE_BY_ID[id]?.points ?? 0), 0)
    : evaluateMilestones(m).reduce((sum, b) => sum + (b.earned ? b.points : 0), 0);

  const base = nonNegInt(m.level) * 12
    + rankIdx * 260
    + nonNegInt(m.keepersFound) * 35
    + nonNegInt(m.keepersRestored) * 180
    + nonNegInt(m.sealsTaken) * 320
    + (m.titanBound ? 2500 : 0)
    + (m.finished ? 600 : 0)
    + nonNegInt(m.dungeonsCleared) * 95
    + nonNegInt(m.fortressesLiberated) * 70
    + nonNegInt(m.bossesSlain) * 45
    + nonNegInt(m.questsDone) * 18
    + nonNegInt(m.goalsDone) * 20
    + nonNegInt(m.titlesUnlocked) * 16
    + nonNegInt(m.colosseumWins) * 30
    + nonNegInt(m.colosseumRank) * 150
    + nonNegInt(m.mercenariesBeaten) * 35
    + nonNegInt(m.regionsDiscovered) * 24
    + Math.min(2000, Math.floor(nonNegInt(m.monstersSlain) * 0.5))
    + Math.min(1200, Math.floor((nonNegInt(m.itemsBuilt) + nonNegInt(m.itemsCrafted)) * 0.4))
    + Math.min(600, nonNegInt(m.day) * 4);

  return Math.max(0, Math.round(base + badgeBonus));
}

/**
 * Counts claimed questline steps across all parallel progression paths.
 *
 * @param {Record<string, number>|null|undefined} stageMap - `questlines.stage` map.
 * @returns {number} Total completed path steps.
 */
function countQuestlineSteps(stageMap) {
  if (!stageMap || typeof stageMap !== 'object') return 0;
  return Object.values(stageMap).reduce((sum, n) => sum + nonNegInt(n), 0);
}

/**
 * Counts unique cleared dungeons from `dungeons.clears` map.
 *
 * @param {Record<string, number>|null|undefined} clears - Map of dungeon key -> clear count.
 * @returns {number} Number of distinct dungeons cleared at least once.
 */
function countClearedDungeons(clears) {
  if (!clears || typeof clears !== 'object') return 0;
  return Object.values(clears).filter((n) => nonNegInt(n) > 0).length;
}

/**
 * Extracts a complete, normalized accomplishment entry from a live `Game` instance.
 *
 * How: Reads progression state across `progress`, `guild`, `encounters`, `twelve`, `finale`,
 * `dungeons`, `worldStory`, `questlines`, `quests`, `goals`, `territories`, `mercenaries`,
 * `colosseum`, `titles`, `stats`, `journal`, and `discoveredRegions`, then evaluates all
 * milestones and computes the total Accomplishment Score.
 * Why: Powers both Supabase `players` uploads and real-time self-ranking in the World
 * Leaderboard overlay without requiring a save round-trip.
 * Benefits:
 * - Zero mutations to `game`; safe to call on every render or autosave.
 * - Reflects live progress to the second (even between cloud syncs).
 *
 * @param {Object} game - Live `Game` instance.
 * @param {{ userId?: string|null, username?: string|null, slot?: number, updatedAt?: string|number, isSelf?: boolean, isLive?: boolean }} [meta={}]
 * @returns {Object} Normalized accomplishment leaderboard entry.
 */
export function extractAccomplishments(game, meta = {}) {
  const level = Math.max(1, nonNegInt(game?.progress?.level ?? 1));
  const day = Math.max(1, nonNegInt(game?.day ?? 1));
  const guildRank = safeRank(game?.guild?.rank ?? 'F');
  const guildRankIdx = Math.max(0, guildRankIndex(guildRank));

  const goalsDone = nonNegInt(game?.goals?.index);
  const keepersFound = nonNegInt(game?.encounters?.discovered?.size);
  const keepersRestored = nonNegInt(game?.encounters?.restored?.size);
  const finished = !!game?.encounters?.complete;

  const sealsTaken = nonNegInt(game?.twelve?.taken?.length);
  const titanBound = !!game?.finale?.bound;
  const prologueDone = !!game?.story?.done;

  const dungeonsCleared = countClearedDungeons(game?.dungeons?.clears);
  const fortressesLiberated = nonNegInt(game?.worldStory?.liberated?.size);

  const guildDone = nonNegInt(game?.guild?.done);
  const villagerDone = nonNegInt(game?.quests?.done);
  const storyDone = nonNegInt(game?.worldStory?.completed?.size);
  const pathSteps = countQuestlineSteps(game?.questlines?.stage);
  const questsDone = guildDone + villagerDone + storyDone + pathSteps;

  const journalSlain = Object.values(game?.journal?.slain ?? {}).reduce((sum, n) => sum + nonNegInt(n), 0);
  const monstersSlain = Math.max(journalSlain, nonNegInt(game?.stats?.slain));

  const territoryBosses = Object.keys(game?.territories?.slain ?? {}).length;
  const twelveSlain = nonNegInt(game?.twelve?.slain?.size);
  const bossesSlain = territoryBosses + twelveSlain + keepersRestored + (titanBound ? 1 : 0);

  const mercenariesBeaten = nonNegInt(game?.mercenaries?.kills);
  const colosseumWins = nonNegInt(game?.colosseum?.totalWins);
  const colosseumRank = Math.min(CHAMPION_ARENA_RANK, nonNegInt(game?.colosseum?.rank));
  const colosseumRankName = ARENA_RANKS[colosseumRank]?.name ?? 'Sand';

  const titlesUnlocked = nonNegInt(game?.titles?.unlocked?.size);
  const displayed = game?.titles?.displayTitle?.() ?? game?.titles?.strongest?.() ?? null;
  const displayTitle = displayed?.name ?? null;
  const displayTitleRarity = displayed?.rarity ?? null;

  const regionsDiscovered = nonNegInt(game?.discoveredRegions?.size);
  const itemsBuilt = nonNegInt(game?.stats?.built);
  const itemsCrafted = nonNegInt(game?.stats?.crafted);

  const characterName = (game?.character?.name ?? '').trim() || 'Wanderer';
  const characterClass = game?.character?.cls ?? null;
  const slot = nonNegInt(meta.slot) || 1;
  const userId = meta.userId ?? null;
  const username = meta.username ?? null;

  const metrics = {
    id: userId ? `${userId}:${slot}` : `local:${slot}`,
    userId,
    slot,
    seed: game?.seed ?? null,
    username,
    characterName,
    characterClass,
    displayTitle,
    displayTitleRarity,
    difficulty: game?.difficulty ?? 'normal',
    level,
    day,
    guildRank,
    guildRankIndex: guildRankIdx,
    goalsDone,
    keepersFound,
    keepersRestored,
    finished,
    sealsTaken,
    titanBound,
    prologueDone,
    dungeonsCleared,
    fortressesLiberated,
    questsDone,
    monstersSlain,
    bossesSlain,
    mercenariesBeaten,
    colosseumWins,
    colosseumRank,
    colosseumRankName,
    titlesUnlocked,
    regionsDiscovered,
    itemsBuilt,
    itemsCrafted,
    updatedAt: meta.updatedAt ? new Date(meta.updatedAt).toISOString() : new Date().toISOString(),
    isSelf: meta.isSelf !== false,
    isLive: meta.isLive !== false,
    source: meta.source ?? 'local',
    defeated: false,
  };

  metrics.badges = evaluateMilestones(metrics).filter((b) => b.earned).map((b) => b.id);
  metrics.score = computeAccomplishmentScore(metrics);
  return metrics;
}

/**
 * Extracts a normalized accomplishment entry from a serialized save JSON object (e.g. inactive local slots 1–3).
 *
 * How: Reads the same progression fields from raw `game.serialize()` JSON without needing to
 * instantiate `Worldgen` or `Game`.
 * Why: Allows offline/local leaderboards to compare all three saved worlds on the device instantly.
 * Benefits:
 * - Zero worldgen cost when reading inactive local save slots.
 * - Handles legacy saves missing newer optional properties cleanly.
 *
 * @param {Object|null|undefined} save - Serialized world save object.
 * @param {{ slot?: number, userId?: string|null, username?: string|null, isSelf?: boolean }} [meta={}]
 * @returns {Object|null} Normalized entry or `null` if `save` is invalid.
 */
export function extractSaveAccomplishments(save, meta = {}) {
  if (!save || typeof save !== 'object' || typeof save.seed !== 'number') return null;

  const level = Math.max(1, nonNegInt(save.progress?.level ?? 1));
  const day = Math.max(1, nonNegInt(save.day ?? 1));
  const guildRank = safeRank(save.guild?.rank ?? 'F');
  const guildRankIdx = Math.max(0, guildRankIndex(guildRank));

  const goalsDone = nonNegInt(save.goals?.index);
  const keepersFound = Array.isArray(save.encounters?.discovered) ? save.encounters.discovered.length : 0;
  const keepersRestored = Array.isArray(save.encounters?.restored) ? save.encounters.restored.length : 0;
  const finished = keepersRestored >= TOTAL_KEEPERS;

  const sealsTaken = Array.isArray(save.twelve?.taken) ? save.twelve.taken.length : 0;
  const titanBound = !!save.finale?.bound;
  const prologueDone = !!save.story?.done;

  const dungeonsCleared = countClearedDungeons(save.dungeons?.clears);
  const fortressesLiberated = Array.isArray(save.worldStory?.liberated) ? save.worldStory.liberated.length : 0;

  const guildDone = nonNegInt(save.guild?.done);
  const villagerDone = nonNegInt(save.quests?.done);
  const storyDone = Array.isArray(save.worldStory?.completed) ? save.worldStory.completed.length : 0;
  const pathSteps = countQuestlineSteps(save.questlines?.stage);
  const questsDone = guildDone + villagerDone + storyDone + pathSteps;

  const journalSlain = Object.values(save.journal?.slain ?? {}).reduce((sum, n) => sum + nonNegInt(n), 0);
  const monstersSlain = Math.max(journalSlain, nonNegInt(save.stats?.slain));

  const territoryBosses = Object.keys(save.territories?.slain ?? {}).length;
  const twelveSlain = Array.isArray(save.twelve?.slain) ? save.twelve.slain.length : 0;
  const bossesSlain = territoryBosses + twelveSlain + keepersRestored + (titanBound ? 1 : 0);

  const mercenariesBeaten = nonNegInt(save.mercenaries?.kills);
  const colosseumWins = nonNegInt(save.colosseum?.totalWins);
  const colosseumRank = Math.min(CHAMPION_ARENA_RANK, nonNegInt(save.colosseum?.rank));
  const colosseumRankName = ARENA_RANKS[colosseumRank]?.name ?? 'Sand';

  const unlockedArr = Array.isArray(save.titles?.unlocked) ? save.titles.unlocked : [];
  const titlesUnlocked = unlockedArr.length;
  const selectedId = save.titles?.selected;
  const equippedArr = Array.isArray(save.titles?.equipped) ? save.titles.equipped : [];
  let displayTitle = null;
  let displayTitleRarity = null;
  if (selectedId && TITLES[selectedId]) {
    displayTitle = TITLES[selectedId].name;
    displayTitleRarity = TITLES[selectedId].rarity;
  } else {
    let best = null;
    for (const id of equippedArr) {
      const t = TITLES[id];
      if (t && (!best || t.power > best.power)) best = t;
    }
    if (best) {
      displayTitle = best.name;
      displayTitleRarity = best.rarity;
    }
  }

  const regionsDiscovered = Array.isArray(save.discoveredRegions) ? save.discoveredRegions.length : 0;
  const itemsBuilt = nonNegInt(save.stats?.built);
  const itemsCrafted = nonNegInt(save.stats?.crafted);

  const slot = nonNegInt(meta.slot) || 1;
  const characterName = (save.character?.name ?? '').trim() || `World ${slot}`;
  const characterClass = save.character?.cls ?? null;

  const metrics = {
    id: meta.userId ? `${meta.userId}:${slot}` : `local:${slot}`,
    userId: meta.userId ?? null,
    slot,
    seed: save.seed,
    username: meta.username ?? null,
    characterName,
    characterClass,
    displayTitle,
    displayTitleRarity,
    difficulty: save.difficulty ?? 'normal',
    level,
    day,
    guildRank,
    guildRankIndex: guildRankIdx,
    goalsDone,
    keepersFound,
    keepersRestored,
    finished,
    sealsTaken,
    titanBound,
    prologueDone,
    dungeonsCleared,
    fortressesLiberated,
    questsDone,
    monstersSlain,
    bossesSlain,
    mercenariesBeaten,
    colosseumWins,
    colosseumRank,
    colosseumRankName,
    titlesUnlocked,
    regionsDiscovered,
    itemsBuilt,
    itemsCrafted,
    updatedAt: Number.isFinite(save.savedAt) && save.savedAt > 0 ? new Date(save.savedAt).toISOString() : null,
    isSelf: meta.isSelf !== false,
    isLive: false,
    source: 'local',
    defeated: false,
  };

  metrics.badges = evaluateMilestones(metrics).filter((b) => b.earned).map((b) => b.id);
  metrics.score = computeAccomplishmentScore(metrics);
  return metrics;
}

/**
 * Normalizes a Supabase row returned by `get_world_leaderboard` RPC or legacy `public.players`
 * query into the unified leaderboard entry shape.
 *
 * How: Maps snake_case SQL columns into camelCase fields, recomputes `badges` and `score` when
 * absent (such as legacy 8-column `players` rows created before `supabase/leaderboard.sql`),
 * and marks `isSelf` when `row.user_id === currentUserId`.
 * Why: Ensures the leaderboard renders cleanly on both upgraded and pre-migration Supabase
 * projects with zero `NaN` or `undefined` values.
 * Benefits:
 * - Graceful progressive enhancement when `supabase/leaderboard.sql` is rolled out.
 *
 * @param {Object} row - Raw database row from Supabase.
 * @param {string|null} [currentUserId=null] - Currently authenticated cloud user UUID.
 * @returns {Object} Normalized leaderboard entry.
 */
export function normalizeCloudRow(row, currentUserId = null) {
  const userId = row?.user_id ?? null;
  const slot = nonNegInt(row?.slot) || 1;
  const guildRank = safeRank(row?.guild_rank ?? 'F');
  const guildRankIdx = Math.max(0, guildRankIndex(guildRank));
  const colosseumRank = Math.min(CHAMPION_ARENA_RANK, nonNegInt(row?.colosseum_rank));
  const keepersRestored = nonNegInt(row?.keepers_restored);
  const sealsTaken = nonNegInt(row?.seals_taken);
  const titanBound = !!row?.titan_bound;
  const finished = !!row?.finished || keepersRestored >= TOTAL_KEEPERS;

  const shortAnon = userId ? `Adventurer ${String(userId).slice(0, 6).toUpperCase()}` : 'Adventurer';
  const username = typeof row?.username === 'string' && row.username.trim() ? row.username.trim() : null;
  const characterName = typeof row?.character_name === 'string' && row.character_name.trim()
    ? row.character_name.trim()
    : username ?? shortAnon;

  const entry = {
    id: userId ? `${userId}:${slot}` : `cloud:${Math.random()}`,
    userId,
    slot,
    seed: row?.seed ?? null,
    username,
    characterName,
    characterClass: row?.character_class ?? null,
    displayTitle: typeof row?.display_title === 'string' && row.display_title.trim() ? row.display_title.trim() : null,
    displayTitleRarity: null,
    difficulty: row?.difficulty ?? 'normal',
    level: Math.max(1, nonNegInt(row?.level ?? 1)),
    day: Math.max(1, nonNegInt(row?.day ?? 1)),
    guildRank,
    guildRankIndex: guildRankIdx,
    goalsDone: nonNegInt(row?.goals_done),
    keepersFound: nonNegInt(row?.keepers_found),
    keepersRestored,
    finished,
    sealsTaken,
    titanBound,
    prologueDone: !!row?.prologue_done || nonNegInt(row?.goals_done) >= 8 || sealsTaken > 0 || titanBound,
    dungeonsCleared: nonNegInt(row?.dungeons_cleared),
    fortressesLiberated: nonNegInt(row?.fortresses_liberated),
    questsDone: nonNegInt(row?.quests_done),
    monstersSlain: nonNegInt(row?.monsters_slain),
    bossesSlain: Math.max(nonNegInt(row?.bosses_slain), keepersRestored + sealsTaken + (titanBound ? 1 : 0)),
    mercenariesBeaten: nonNegInt(row?.mercenaries_beaten),
    colosseumWins: nonNegInt(row?.colosseum_wins),
    colosseumRank,
    colosseumRankName: ARENA_RANKS[colosseumRank]?.name ?? 'Sand',
    titlesUnlocked: nonNegInt(row?.titles_unlocked),
    regionsDiscovered: nonNegInt(row?.regions_discovered),
    itemsBuilt: nonNegInt(row?.items_built),
    itemsCrafted: nonNegInt(row?.items_crafted),
    updatedAt: row?.updated_at ?? null,
    isSelf: !!(currentUserId && userId && userId === currentUserId),
    isLive: false,
    source: 'cloud',
    defeated: false,
    // an account that has not saved a world yet is still listed; a guest has no account name
    hasWorld: row?.has_world !== false,
    isGuest: row?.is_guest === true,
  };

  const validBadges = Array.isArray(row?.badges) ? row.badges.filter((id) => !!MILESTONE_BY_ID[id]) : [];
  entry.badges = validBadges.length ? validBadges : evaluateMilestones(entry).filter((b) => b.earned).map((b) => b.id);
  const rawScore = nonNegInt(row?.score);
  entry.score = rawScore > 0 ? rawScore : computeAccomplishmentScore(entry);
  return entry;
}

/**
 * Builds deterministic World Legend entries for the current world seed from Oswin Lastlight
 * and the top Adventurers' Guild Enforcers & Free-Company Mercenaries in `game.mercenaries.roster`.
 *
 * How: Converts Oswin Lastlight (Last Warden of the Caldera, Lv 990) plus up to `limit` top
 * living/defeated hunters from `game.mercenaries.roster` into accomplishment records derived
 * deterministically from their real level, faction, rank/tier, and world seed. Marks legends
 * the player has already defeated (`defeated: true`).
 * Why: Gives solo and offline players a living, seed-authentic Hall of Fame inside their own
 * world to climb past — from local hunters up to EX-Rank Enforcers and Oswin Lastlight.
 * Benefits:
 * - Zero fake players mixed into Global Players; World Legends stay cleanly in their own tab.
 * - Ties directly into the player's actual 100-hunter roster and Caldera finale state.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {number} [limit=24] - Maximum number of roster legends to include (excluding Oswin).
 * @returns {Array<Object>} Deterministic World Legend entries.
 */
export function buildWorldLegends(game, limit = 24) {
  const seed = Number.isFinite(game?.seed) ? game.seed : 1;
  const legends = [];

  // Oswin Lastlight, the Last Warden — the pinnacle NPC benchmark of every Emberglade world.
  const oswinMetrics = {
    id: 'legend:oswin',
    userId: null,
    slot: 0,
    seed,
    username: 'Order of Wardens',
    characterName: OSWIN.shortName,
    characterClass: 'knight',
    displayTitle: OSWIN.title,
    displayTitleRarity: 'mythical',
    difficulty: game?.difficulty ?? 'normal',
    level: WARDEN_LEVEL,
    day: 365,
    guildRank: 'EX',
    guildRankIndex: guildRankIndex('EX'),
    goalsDone: 33,
    keepersFound: TOTAL_KEEPERS,
    keepersRestored: TOTAL_KEEPERS,
    finished: true,
    sealsTaken: TOTAL_SEALS,
    titanBound: false,
    prologueDone: true,
    dungeonsCleared: 24,
    fortressesLiberated: 18,
    questsDone: 140,
    monstersSlain: 2400,
    bossesSlain: 42,
    mercenariesBeaten: 30,
    colosseumWins: 25,
    colosseumRank: CHAMPION_ARENA_RANK,
    colosseumRankName: ARENA_RANKS[CHAMPION_ARENA_RANK].name,
    titlesUnlocked: 85,
    regionsDiscovered: 12,
    itemsBuilt: 120,
    itemsCrafted: 260,
    updatedAt: null,
    isSelf: false,
    isLive: false,
    source: 'legend',
    defeated: !!game?.finale?.wardenBeaten,
  };
  oswinMetrics.badges = evaluateMilestones(oswinMetrics).filter((b) => b.earned).map((b) => b.id);
  oswinMetrics.score = computeAccomplishmentScore(oswinMetrics);
  legends.push(oswinMetrics);

  const roster = Array.isArray(game?.mercenaries?.roster) ? game.mercenaries.roster : [];
  if (!roster.length) return legends;

  // Pick a spread across the world's hierarchy: top elites plus mid-tier benchmarks so the player climbs steadily.
  const sorted = [...roster].sort((a, b) => (b.lv ?? 1) - (a.lv ?? 1));
  const picked = [];
  const step = Math.max(1, Math.floor(sorted.length / Math.max(1, limit)));
  for (let i = 0; i < sorted.length && picked.length < limit; i += step) {
    picked.push(sorted[i]);
  }
  // Always ensure the very strongest hunter is included.
  if (sorted[0] && !picked.includes(sorted[0])) picked.unshift(sorted[0]);

  const rankFromLevel = (lv) => {
    if (lv >= 950) return 'EX';
    if (lv >= 760) return 'SSS';
    if (lv >= 480) return 'SS';
    if (lv >= 280) return 'S';
    if (lv >= 165) return 'A';
    if (lv >= 95) return 'B';
    if (lv >= 48) return 'C';
    if (lv >= 24) return 'D';
    if (lv >= 10) return 'E';
    return 'F';
  };

  for (let idx = 0; idx < picked.length; idx++) {
    const h = picked[idx];
    const lv = Math.max(1, nonNegInt(h.lv ?? 1));
    const r1 = hash2(seed + idx * 17, lv, 4109);
    const r2 = hash2(seed + idx * 31, lv, 7919);
    const gRank = h.faction === 'guild' && GUILD_RANKS.includes(h.guildRank) ? h.guildRank : rankFromLevel(lv);
    const gIdx = Math.max(0, guildRankIndex(gRank));
    const scale = Math.min(1, lv / 950);
    const keepersRestored = Math.min(TOTAL_KEEPERS - 1, Math.floor(scale * 10 + r1 * 2));
    const sealsTaken = Math.min(TOTAL_SEALS - 1, Math.floor(Math.max(0, (lv - 80) / 850) * 10 + r2 * 2));
    const dungeonsCleared = Math.max(0, Math.floor(scale * 18 + r1 * 4));
    const fortressesLiberated = Math.max(0, Math.floor(scale * 14 + r2 * 4));
    const colosseumRank = Math.min(CHAMPION_ARENA_RANK, Math.floor(scale * CHAMPION_ARENA_RANK + r1 * 0.8));

    const entry = {
      id: `legend:${h.id ?? idx}`,
      userId: null,
      slot: 0,
      seed,
      username: h.faction === 'guild' ? 'Guild Enforcer' : 'Free Mercenary',
      characterName: h.shortName ?? h.name ?? `Hunter ${idx + 1}`,
      characterClass: h.archetype ?? null,
      displayTitle: h.title ?? h.epithet ?? null,
      displayTitleRarity: h.rarity ?? 'rare',
      difficulty: game?.difficulty ?? 'normal',
      level: lv,
      day: Math.max(3, Math.floor(lv * 0.32 + r1 * 25)),
      guildRank: gRank,
      guildRankIndex: gIdx,
      goalsDone: Math.min(33, Math.floor(4 + scale * 28)),
      keepersFound: Math.min(TOTAL_KEEPERS, keepersRestored + Math.floor(r2 * 2)),
      keepersRestored,
      finished: false,
      sealsTaken,
      titanBound: false,
      prologueDone: lv >= 8,
      dungeonsCleared,
      fortressesLiberated,
      questsDone: Math.floor(3 + scale * 110 + r1 * 12),
      monstersSlain: Math.floor(15 + scale * 1900 + r2 * 180),
      bossesSlain: keepersRestored + sealsTaken + Math.floor(scale * 12),
      mercenariesBeaten: Math.floor(scale * 22 + r1 * 5),
      colosseumWins: Math.floor(scale * 20 + r2 * 6),
      colosseumRank,
      colosseumRankName: ARENA_RANKS[colosseumRank]?.name ?? 'Sand',
      titlesUnlocked: Math.max(1, Math.floor(2 + scale * 65 + r1 * 8)),
      regionsDiscovered: Math.max(1, Math.min(12, Math.floor(1 + scale * 11 + r2))),
      itemsBuilt: Math.floor(10 + scale * 180 + r1 * 40),
      itemsCrafted: Math.floor(12 + scale * 220 + r2 * 45),
      updatedAt: null,
      isSelf: false,
      isLive: false,
      source: 'legend',
      defeated: !!h.defeated,
    };
    entry.badges = evaluateMilestones(entry).filter((b) => b.earned).map((b) => b.id);
    entry.score = computeAccomplishmentScore(entry);
    legends.push(entry);
  }

  return legends;
}

/**
 * Merges cloud leaderboard rows with local world entries and the active live world.
 *
 * How:
 * - In cloud mode (`cloudRows.length > 0` or `hasCloud`): keeps one best row per cloud `userId`
 *   (comparing by `score`, then `level`), and replaces or inserts the player's own entry using
 *   `liveEntry` when the live world matches or exceeds the stored cloud row.
 * - In offline mode (no cloud rows): lists all non-null `localEntries` (slots 1–3), ensuring the
 *   active slot always reflects `liveEntry`.
 * Why: Prevents duplicate entries for the same account while guaranteeing the player immediately
 * sees their up-to-the-second score and rank without waiting for the next autosave.
 * Benefits:
 * - Zero flicker or stale rank right after beating a boss, clearing a dungeon, or leveling up.
 * - Cleanly supports multi-slot local play when Supabase is not configured.
 *
 * @param {{ cloudRows?: Array<Object>, localEntries?: Array<Object>, liveEntry?: Object|null, hasCloud?: boolean }} input
 * @returns {Array<Object>} Deduplicated list ready for `rankLeaderboardEntries()`.
 */
export function mergeGlobalWithLocal({ cloudRows = [], localEntries = [], liveEntry = null, hasCloud = false }) {
  if (!hasCloud && !cloudRows.length) {
    const bySlot = new Map();
    for (const loc of localEntries) {
      if (loc) bySlot.set(loc.slot, loc);
    }
    if (liveEntry) bySlot.set(liveEntry.slot, liveEntry);
    return [...bySlot.values()];
  }

  const byUser = new Map();
  const better = (a, b) => {
    if (!a) return b;
    if (!b) return a;
    if (b.score !== a.score) return b.score > a.score ? b : a;
    if (b.level !== a.level) return b.level > a.level ? b : a;
    return b.day > a.day ? b : a;
  };

  for (const row of cloudRows) {
    const key = row.userId ?? row.id;
    byUser.set(key, better(byUser.get(key), row));
  }

  if (liveEntry) {
    const selfKey = liveEntry.userId ?? liveEntry.id;
    const existing = byUser.get(selfKey);
    if (!existing || liveEntry.slot === existing.slot || liveEntry.score >= existing.score) {
      byUser.set(selfKey, {
        ...existing,
        ...liveEntry,
        username: liveEntry.username ?? existing?.username ?? null,
        isSelf: true,
        isLive: true,
      });
    } else {
      // Another slot on the same account is higher-scoring: keep it marked as self, and note live status.
      byUser.set(selfKey, { ...existing, isSelf: true });
    }
  }

  return [...byUser.values()];
}

/**
 * Sorts and ranks a list of accomplishment entries for a given category.
 *
 * How: Evaluates `category.metric(entry)` descending, breaking ties by overall `score`,
 * then `level`, then `day`, then `characterName`. Assigns 1-based rank numbers (`rank`),
 * preserves `metricValue` and `metricText` on each returned row, and locates the player's
 * own row (`selfRow`, `selfRank`).
 * Why: Centralizes sorting and tie-breaking so both Global Players and World Legends share
 * identical, deterministic ranking behavior.
 * Benefits:
 * - Pure non-mutating output; safe to re-run whenever the player clicks a category pill.
 *
 * @param {Array<Object>} entries - Normalized accomplishment entries.
 * @param {string} [categoryId='overall'] - Category id from `ACCOMPLISHMENT_CATEGORIES`.
 * @returns {{ category: Object, rows: Array<Object>, selfRow: Object|null, selfRank: number|null, total: number }}
 */
export function rankLeaderboardEntries(entries, categoryId = 'overall') {
  const category = CATEGORY_BY_ID[categoryId] ?? ACCOMPLISHMENT_CATEGORIES[0];
  const scored = (Array.isArray(entries) ? entries : []).filter(Boolean).map((entry) => ({
    ...entry,
    metricValue: nonNegInt(category.metric(entry)),
    metricText: category.format(entry),
  }));

  scored.sort((a, b) => (
    (b.metricValue - a.metricValue)
    || (b.score - a.score)
    || (b.level - a.level)
    || (b.day - a.day)
    || String(a.characterName ?? '').localeCompare(String(b.characterName ?? ''))
  ));

  let selfRow = null;
  let selfRank = null;
  const rows = scored.map((row, idx) => {
    const rank = idx + 1;
    const ranked = { ...row, rank };
    if (ranked.isSelf && !selfRow) {
      selfRow = ranked;
      selfRank = rank;
    }
    return ranked;
  });

  return { category, rows, selfRow, selfRank, total: rows.length };
}
