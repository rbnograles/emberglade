/**
 * @fileoverview Pure cloud progress and accomplishment summary builders for Supabase sync
 * and the World Leaderboard.
 *
 * ## How
 * - `summarise(game)` produces the core 8-column `public.players` payload (legacy compatible).
 * - `summariseAccomplishments(game)` produces the full accomplishment row stored in `public.players`
 *   when `supabase/leaderboard.sql` is applied, backed by `extractAccomplishments(game)`.
 * - `eventFor(key, game)` maps game milestone keys to rows for `public.events`.
 *
 * ## Why
 * - Keeps cloud serialization pure and testable without requiring network access.
 * - Preserves full backwards compatibility with existing Supabase projects that have not yet run
 *   `supabase/leaderboard.sql`.
 *
 * ## Benefits
 * - Every cloud save automatically refreshes the player's global leaderboard accomplishments.
 * - Zero drift between in-game Accomplishment Score and the score stored in Supabase.
 *
 * @module game/summary
 */

import { extractAccomplishments } from '../persistence/leaderboard.js';

/**
 * Extracts the legacy 8-column `public.players` progress summary from a live `Game` instance.
 *
 * How: Reads seed, day, level, difficulty, goals index, and Keeper encounter counts.
 * Why: Used as the guaranteed fallback payload if a Supabase project has only run `schema.sql`.
 * Benefits:
 * - Zero breaking changes for existing tests and pre-migration Supabase databases.
 *
 * @param {Object} game - Live `Game` instance.
 * @returns {{ seed: number, day: number, level: number, difficulty: string, goals_done: number, keepers_found: number, keepers_restored: number, finished: boolean }}
 */
export function summarise(game) {
  const pr = game.progress, enc = game.encounters;
  return {
    seed: game.seed,
    day: game.day,
    level: pr.level,
    difficulty: game.difficulty,
    goals_done: game.goals.index,
    keepers_found: enc.discovered.size,
    keepers_restored: enc.restored.size,
    finished: enc.complete,
  };
}

/**
 * Extracts the full World Leaderboard accomplishment payload for `public.players` upsert.
 *
 * How: Runs `extractAccomplishments(game)` and maps every field onto the snake_case columns
 * defined in `supabase/schema.sql` and `supabase/leaderboard.sql`.
 * Why: Feeds the global World Leaderboard with character identity, Guild rank, Twelve seals,
 * Unmade Titan binding, dungeons, fortresses, quests, kills, Colosseum record, titles,
 * exploration, building/crafting counts, earned milestone badges, and total Accomplishment Score.
 * Benefits:
 * - Single pure payload generator shared across autosaves and manual leaderboard refreshes.
 * - Superset of `summarise(game)` so all original columns remain populated identically.
 *
 * @param {Object} game - Live `Game` instance.
 * @returns {Object} Full snake_case `public.players` row payload.
 */
export function summariseAccomplishments(game) {
  const acc = extractAccomplishments(game);
  return {
    ...summarise(game),
    character_name: acc.characterName,
    character_class: acc.characterClass,
    guild_rank: acc.guildRank,
    titles_unlocked: acc.titlesUnlocked,
    display_title: acc.displayTitle,
    seals_taken: acc.sealsTaken,
    titan_bound: acc.titanBound,
    prologue_done: acc.prologueDone,
    dungeons_cleared: acc.dungeonsCleared,
    fortresses_liberated: acc.fortressesLiberated,
    quests_done: acc.questsDone,
    monsters_slain: acc.monstersSlain,
    bosses_slain: acc.bossesSlain,
    mercenaries_beaten: acc.mercenariesBeaten,
    colosseum_wins: acc.colosseumWins,
    colosseum_rank: acc.colosseumRank,
    regions_discovered: acc.regionsDiscovered,
    items_built: acc.itemsBuilt,
    items_crafted: acc.itemsCrafted,
    score: acc.score,
    badges: acc.badges,
  };
}

/**
 * Maps recorded gameplay keys to milestone event rows for `public.events`.
 *
 * How: Returns `{ type, detail }` for notable world events and `null` for routine actions.
 * Why: Keeps the event log focused on major progression milestones.
 * Benefits:
 * - Compact audit trail without flooding the database on every harvested tile.
 *
 * @param {string} key - Recorded gameplay milestone key.
 * @param {Object} game - Live `Game` instance.
 * @returns {{ type: string, detail: Object }|null}
 */
export function eventFor(key, game) {
  const at = { day: game.day, level: game.progress.level };
  if (key === 'keeper:restore') return { type: 'keeper_restored', detail: { ...at, restored: game.encounters.restored.size } };
  if (key === 'keeper:found') return { type: 'keeper_found', detail: { ...at, found: game.encounters.discovered.size } };
  if (key === 'hoard') return { type: 'hoard_opened', detail: at };
  return null;
}
