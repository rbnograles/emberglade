/**
 * @fileoverview Pure cross-device cloud sync planner and live arrangement applicator.
 *
 * ## How
 * - Compares millisecond timestamps (`savedAt` and Supabase `updated_at`) between local
 *   `localStorage` world slots and remote `public.saves` rows to decide per-slot actions:
 *   `'pull'`, `'push'`, `'conflict'`, or `'noop'`.
 * - Packs/unpacks UI arrangement preferences (`skillDigits`, `titleView`) into `saves.data.preferences`
 *   without mutating the deterministic `game.serialize()` contract.
 * - Applies synced skill bar (`progress.bar`) and title (`titles`) arrangements live onto a running
 *   `Game` instance if a newer cloud snapshot arrives after gameplay has already started.
 *
 * ## Why
 * - Previously logging in on another device overwrote newer cloud saves whenever `seed` matched,
 *   prompted unnecessarily on empty devices, and only checked a single slot.
 * - Keeping reconciliation logic pure and side-effect-free makes every multi-device edge case
 *   exhaustively testable in Vitest without requiring a live Supabase network connection.
 *
 * ## Benefits
 * - Automatic, conflict-free syncing of skill slot layouts, title arrangements, and world progress
 *   across phones, tablets, and desktops.
 * - Zero new database migrations needed — rides cleanly inside `public.saves.data` JSONB.
 * - Safe against clock jitter (1 s tolerance) and reload loops.
 *
 * @module game/cloud-sync
 */

import { NODE, SKILL_SLOTS } from '../progression/skilltree.js';
import { TITLES, MAX_EQUIPPED_TITLES } from '../progression/titles.js';
import { SAVE_VERSION, saveVersion } from './save-version.js';

/** Millisecond tolerance within which local and cloud timestamps are treated as already in sync. */
export const SYNC_SKEW_MS = 1000;

/**
 * Canonical set of gameplay events representing durable player progress that should trigger
 * automatic local persistence and debounced cloud synchronization.
 *
 * Covers:
 * - Building & world modification (`built`, `break`, `restored`, `marker`, `open`)
 * - Crafting, inventory, gear & loot (`inv`, `pickup`, `tierdrop`)
 * - Slaying monsters & combat progression (`enemygone`, `journal`, `levelup`, `progress`, `skillbar`, `title`)
 * - Quests, guild, dungeons, story, taming & world milestones (`record`, `goal`, `quest`, `questlines`,
 *   `guild`, `guildrank`, `dungeon`, `dungeon_discover`, `dungeon_cleared`, `dungeon_reported`,
 *   `story`, `charm`, `newday`, `faint`, `wanted`, `bounty`, `pardon_city`, `raid`, `disaster`, `worldcrumble`)
 */
export const PROGRESS_SYNC_EVENTS = new Set([
  'built', 'break', 'restored', 'marker', 'open',
  'inv', 'pickup', 'tierdrop',
  'enemygone', 'journal', 'levelup', 'progress', 'skillbar', 'title',
  'record', 'goal', 'quest', 'questlines',
  'guild', 'guildrank',
  'dungeon', 'dungeon_discover', 'dungeon_cleared', 'dungeon_reported',
  'story', 'charm', 'newday', 'faint',
  'wanted', 'bounty', 'pardon_city',
  'raid', 'disaster', 'worldcrumble',
]);

/** High-priority milestone events that should sync to the cloud almost immediately (~800 ms). */
const MILESTONE_SYNC_EVENTS = new Set([
  'levelup', 'skillbar', 'title', 'restored', 'guildrank',
  'dungeon_cleared', 'dungeon_reported', 'newday', 'faint', 'pardon_city', 'worldcrumble',
]);

/**
 * Returns the debounce window (in ms) for scheduling a cloud sync after a gameplay progress event.
 *
 * How: Returns `800` ms for major milestones (`levelup`, `skillbar`, `title`, `dungeon_cleared`,
 * `guildrank`, `restored`, `newday`, etc.) and `2000` ms for rapid burst actions (placing walls,
 * shift-crafting, mining, slaying packs of monsters) so bursts coalesce into a single DB write.
 * Why: Keeps cloud saves near-real-time for all player progress without hitting Supabase rate limits
 * during rapid building or combat streaks.
 * Benefits:
 * - Building, crafting, and slaying progress reaches the server within ~2 seconds instead of 3 minutes.
 * - Combined with `flushCloudSync()` on pause/tab-hide/unload, zero progress is lost on exit.
 *
 * @param {string} eventType - Event name emitted by `Game`.
 * @returns {number} Debounce delay in milliseconds.
 */
export function cloudSyncDelayFor(eventType) {
  return MILESTONE_SYNC_EVENTS.has(eventType) ? 800 : 2000;
}

/**
 * Extracts a canonical UTC epoch millisecond timestamp from a local save object.
 *
 * How: Reads `save.savedAt` when it is a finite positive number, otherwise returns `0`.
 * Why: Legacy saves written before timestamp tracking lack `savedAt` and should yield to newer
 * timestamped cloud copies during cross-device sync.
 * Benefits:
 * - Safe fallback for pre-existing localStorage worlds without breaking backwards compatibility.
 *
 * @param {Object|null|undefined} save - Parsed local save object.
 * @returns {number} Epoch milliseconds, or `0` if absent.
 */
export function localTimestamp(save) {
  return Number.isFinite(save?.savedAt) && save.savedAt > 0 ? save.savedAt : 0;
}

/**
 * Extracts a canonical UTC epoch millisecond timestamp from a Supabase `public.saves` row.
 *
 * How: Takes the greater of `row.data.savedAt` (client stamp) and `Date.parse(row.updated_at)`
 * (server/row timestamp), falling back to `0` if neither is valid.
 * Why: Handles both newly stamped saves and older cloud rows that only have `updated_at`.
 * Benefits:
 * - Guarantees accurate freshness comparisons across devices regardless of save format version.
 *
 * @param {{ data?: Object, updated_at?: string }|null|undefined} row - Cloud save row.
 * @returns {number} Epoch milliseconds, or `0` if absent.
 */
export function cloudTimestamp(row) {
  const dataTs = Number.isFinite(row?.data?.savedAt) && row.data.savedAt > 0 ? row.data.savedAt : 0;
  const colTs = typeof row?.updated_at === 'string' ? Date.parse(row.updated_at) : 0;
  return Math.max(dataTs, Number.isFinite(colTs) && colTs > 0 ? colTs : 0);
}

/**
 * Extracts comprehensive progression markers from a local save or cloud row covering level, day,
 * XP, monsters slain, structures/blocks built, items crafted/unlocked, and quests/milestones done.
 *
 * How: Reads top-level row fields (`level`, `day`) and deep serialized payload fields (`progress`,
 * `journal.slain`, `stats`, `world`/`floors`/`roofs`/`upper`/`torches`/`ground`, `wardrobe`,
 * `unlockedRankArmor`, `quests.done`, `goals.index`, `guild`, `dungeons`, `titles.unlocked`).
 * Why: Allows `planSlotSync` to detect not only level/day regressions (e.g. Level 261 vs Level 31)
 * but also building, crafting, monster-slaying, and questing progress on the exact same level/day.
 * Benefits:
 * - Protects every dimension of player progress from accidental overwrite by a stale device.
 * - Backwards-compatible with older saves that lack `stats`.
 *
 * @param {Object|null|undefined} save - Local save payload or cloud row `data`.
 * @param {{ level?: number, day?: number }|null} [row=null] - Optional cloud row wrapper.
 * @returns {{ level: number, day: number, xp: number, slain: number, built: number, crafted: number, questsDone: number }}
 */
export function saveProgress(save, row = null) {
  const level = Number.isFinite(row?.level)
    ? row.level
    : Number.isFinite(save?.progress?.level)
      ? save.progress.level
      : 1;
  const day = Number.isFinite(row?.day)
    ? row.day
    : Number.isFinite(save?.day)
      ? save.day
      : 1;
  const xp = Number.isFinite(save?.progress?.xp) && save.progress.xp > 0 ? save.progress.xp : 0;

  const journalSlain = Object.values(save?.journal?.slain ?? {})
    .reduce((sum, n) => sum + (Number.isFinite(n) && n > 0 ? n : 0), 0);
  const statSlain = Number.isFinite(save?.stats?.slain) && save.stats.slain > 0 ? save.stats.slain : 0;
  const slain = Math.max(journalSlain, statSlain);

  const countKeys = (obj) => (obj && typeof obj === 'object' ? Object.keys(obj).length : 0);
  const worldBuilt = countKeys(save?.world) + countKeys(save?.floors) + countKeys(save?.roofs)
    + countKeys(save?.upper) + countKeys(save?.torches) + countKeys(save?.ground);
  const statBuilt = Number.isFinite(save?.stats?.built) && save.stats.built > 0 ? save.stats.built : 0;
  const built = Math.max(worldBuilt, statBuilt);

  const statCrafted = Number.isFinite(save?.stats?.crafted) && save.stats.crafted > 0 ? save.stats.crafted : 0;
  const unlockedGear = (Array.isArray(save?.wardrobe) ? save.wardrobe.length : 0)
    + (Array.isArray(save?.unlockedRankArmor) ? save.unlockedRankArmor.length : 0);
  const crafted = statCrafted + unlockedGear;

  const questsCompleted = Number.isFinite(save?.quests?.done) ? save.quests.done : 0;
  const goalsDone = Number.isFinite(save?.goals?.index) ? save.goals.index : 0;
  const dungeonsCleared = countKeys(save?.dungeons?.cleared);
  const titlesUnlocked = Array.isArray(save?.titles?.unlocked) ? save.titles.unlocked.length : 0;
  const questsDone = questsCompleted + goalsDone + dungeonsCleared + titlesUnlocked;

  return { level, day, xp, slain, built, crafted, questsDone };
}

/**
 * Checks whether the cloud save holds strictly further player progress than the local save
 * across level, day, XP, monster kills, building, crafting, or quests/milestones.
 *
 * How: Compares normalized `saveProgress()` metrics from both saves and returns `true` if the
 * cloud copy is ahead on level, day, XP (at equal level), slain count, built count, crafted count,
 * or completed quests/milestones.
 * Why: Prevents a stale local device with a newer `savedAt` timestamp from silently overwriting
 * newer building, crafting, slaying, or leveling progress stored on the server.
 * Benefits:
 * - Zero silent loss of any player progress category.
 *
 * @param {ReturnType<typeof saveProgress>} localProg
 * @param {ReturnType<typeof saveProgress>} cloudProg
 * @returns {boolean}
 */
export function hasHigherRemoteProgress(localProg, cloudProg) {
  if (cloudProg.level > localProg.level) return true;
  if (cloudProg.day > localProg.day) return true;
  if (cloudProg.level === localProg.level && cloudProg.xp > localProg.xp) return true;
  if (cloudProg.slain > localProg.slain) return true;
  if (cloudProg.built > localProg.built) return true;
  if (cloudProg.crafted > localProg.crafted) return true;
  if (cloudProg.questsDone > localProg.questsDone) return true;
  return false;
}

/**
 * Determines which FrontDoor screen should be shown when the game opens.
 *
 * How:
 * - When cloud is disabled (local/test build) -> `'title'`.
 * - When cloud is enabled and initial session check has not settled yet -> `'syncing'`.
 * - When cloud is enabled, settled, and signed into an account -> `'title'` (after sync completes).
 * - When cloud is enabled, settled, and NOT signed into an account -> `'account'` (login prompt).
 * Why: Ensures players are always prompted to log in when opening the game unauthenticated so they
 * sync their server saves before playing, rather than silently dropping into an old guest save.
 * Benefits:
 * - Prevents accidental guest play on secondary devices with stale local worlds.
 * - Avoids flashing the login screen for players whose cloud session is already active.
 *
 * @param {{ cloudEnabled: boolean, cloudAccount: string|null, cloudSettled: boolean }} state
 * @returns {'title'|'syncing'|'account'}
 */
export function initialFrontDoorScreen({ cloudEnabled, cloudAccount, cloudSettled }) {
  if (!cloudEnabled) return 'title';
  if (!cloudSettled) return 'syncing';
  return cloudAccount ? 'title' : 'account';
}

/**
 * Determines whether locally cached `localStorage` worlds must be discarded before syncing a
 * signed-in cloud account.
 *
 * How: Returns `true` when:
 * - `isNewAccount` is true (a brand-new signup never owns worlds left on the device),
 * - `localOwner` is recorded and differs from `userId` (switching to a different account), or
 * - `isFreshLogin` is true and `localOwner` is missing (explicit login over legacy unowned saves
 *   left behind before owner tracking or from a prior pre-fix sign-out).
 * Returns `false` when the same account returns (`localOwner === userId`), or when an already-signed-in
 * browser adopts its existing session at startup (`isFreshLogin === false`, `localOwner === null`).
 * Why: Prevents a previous account's cached worlds from showing a Continue button for a brand-new or
 * different account and stops `reconcile()` from uploading those leftover worlds into the new account's
 * Supabase rows.
 * Benefits:
 * - Eliminates cross-account save leakage on shared browsers and back-to-back account signups.
 * - Preserves seamless offline-progress sync for returning already-signed-in players.
 *
 * @param {{ localOwner: string|null, userId: string|null, isNewAccount?: boolean, isFreshLogin?: boolean }} input
 * @returns {boolean} True when cached local worlds should be wiped before cloud reconciliation.
 */
export function shouldClearLocalSaves({ localOwner, userId, isNewAccount = false, isFreshLogin = false }) {
  if (!userId) return false;
  if (isNewAccount) return true;
  if (localOwner && localOwner !== userId) return true;
  if (isFreshLogin && !localOwner) return true;
  return false;
}

/**
 * Decides how to reconcile one world slot between this device and the cloud database.
 *
 * How:
 * - If neither side has a world -> `'noop'`.
 * - If only cloud has a world -> `'pull'` (`remote-only`, seamless new-device sync).
 * - If only local has a world -> `'push'` (`local-only`, initial upload).
 * - If both have worlds with DIFFERENT seeds -> `'conflict'` (preserve user choice dialog).
 * - If both have the SAME seed -> pulls when cloud is newer by `> SYNC_SKEW_MS`; when local has
 *   a newer timestamp by `> SYNC_SKEW_MS`, guards against progress regressions by flagging
 *   `'conflict'` (`remote-higher-progress`) if the server save has a higher level or higher day,
 *   otherwise pushes (`local-newer`); returns `'noop'` when already synchronized.
 * Why: Prevents a stale local save (e.g. Level 31) that received a newer `savedAt` timestamp from
 * silently overwriting a higher-progress server save (e.g. Level 261) on the same world seed.
 * Benefits:
 * - Deterministic, transparent cross-device reconciliation with zero accidental progress loss.
 * - Still auto-pushes legitimate offline progress and skill/title rearrangements seamlessly.
 *
 * @param {{ localSave: Object|null, cloudRow: { data?: Object, day?: number, level?: number, updated_at?: string }|null }} input
 * @returns {{ action: 'pull'|'push'|'conflict'|'noop', reason: string, localMs: number, cloudMs: number }}
 */
export function planSlotSync({ localSave, cloudRow }) {
  const hasLocal = !!(localSave && typeof localSave.seed === 'number');
  const hasCloud = !!(cloudRow?.data && typeof cloudRow.data.seed === 'number');
  const localMs = hasLocal ? localTimestamp(localSave) : 0;
  const cloudMs = hasCloud ? cloudTimestamp(cloudRow) : 0;

  if (!hasLocal && !hasCloud) return { action: 'noop', reason: 'both-empty', localMs, cloudMs };
  if (!hasLocal && hasCloud) return { action: 'pull', reason: 'remote-only', localMs, cloudMs };
  if (hasLocal && !hasCloud) return { action: 'push', reason: 'local-only', localMs, cloudMs };

  // a cloud copy saved by a newer build than this one is never pushed over: this build cannot read it
  if (saveVersion(cloudRow.data) > SAVE_VERSION) return { action: 'pull', reason: 'newer-build', localMs, cloudMs };

  // a world of a newer generation wins outright: an older one can no longer be played
  const lg = Number(localSave.gen) || 0, cg = Number(cloudRow.data.gen) || 0;
  if (lg !== cg) return { action: lg > cg ? 'push' : 'pull', reason: 'world-version', localMs, cloudMs };
  if (localSave.seed !== cloudRow.data.seed) {
    return { action: 'conflict', reason: 'different-seed', localMs, cloudMs };
  }
  if (cloudMs > localMs + SYNC_SKEW_MS) {
    return { action: 'pull', reason: 'remote-newer', localMs, cloudMs };
  }
  if (localMs > cloudMs + SYNC_SKEW_MS) {
    const localProg = saveProgress(localSave);
    const cloudProg = saveProgress(cloudRow.data, cloudRow);
    if (hasHigherRemoteProgress(localProg, cloudProg)) {
      return { action: 'conflict', reason: 'remote-higher-progress', localMs, cloudMs };
    }
    return { action: 'push', reason: 'local-newer', localMs, cloudMs };
  }
  return { action: 'noop', reason: 'in-sync', localMs, cloudMs };
}

/**
 * Extracts syncable UI arrangement preferences from the player's local settings object.
 *
 * How: Copies `skillDigits` (1–9 vs letter keys toggle) and `titleView` (filter + search) into a
 * compact plain JSON object suitable for storing under `saves.data.preferences`.
 * Why: Keeps skill bar key mode and title view preferences consistent across devices alongside
 * the world's skill bar slots and equipped title order.
 * Benefits:
 * - Lightweight JSON payload embedded directly in existing `public.saves.data`.
 *
 * @param {Object} settingsObj - Live `settings` object from `src/core/settings.js`.
 * @returns {{ skillDigits: boolean, titleView: { filter: string, search: string } }}
 */
export function extractPreferences(settingsObj) {
  return {
    skillDigits: settingsObj?.skillDigits === true,
    titleView: {
      filter: typeof settingsObj?.titleView?.filter === 'string' ? settingsObj.titleView.filter : 'all',
      search: typeof settingsObj?.titleView?.search === 'string' ? settingsObj.titleView.search : '',
    },
  };
}

/**
 * Applies synced UI preferences from a cloud save onto the local `settings` object.
 *
 * How: Reads `data.preferences`, updates `settingsObj.skillDigits` and `settingsObj.titleView`
 * when present and changed, and calls `persistFn()` to write them to `localStorage`.
 * Why: Ensures a newly synced device immediately adopts the player's skill-key mode and title
 * filter preferences without requiring manual reconfiguration.
 * Benefits:
 * - Gracefully ignores older saves that do not have a `preferences` block.
 *
 * @param {Object|null|undefined} data - Cloud save data object.
 * @param {Object} settingsObj - Mutable `settings` object.
 * @param {Function} [persistFn] - Callback (e.g. `saveSettings`) to persist updated settings.
 * @returns {boolean} True if any local setting changed.
 */
export function applyPreferences(data, settingsObj, persistFn) {
  const prefs = data?.preferences;
  if (!prefs || typeof prefs !== 'object' || !settingsObj) return false;
  let changed = false;
  if (typeof prefs.skillDigits === 'boolean' && settingsObj.skillDigits !== prefs.skillDigits) {
    settingsObj.skillDigits = prefs.skillDigits;
    changed = true;
  }
  if (prefs.titleView && typeof prefs.titleView === 'object') {
    const nextFilter = typeof prefs.titleView.filter === 'string' ? prefs.titleView.filter : settingsObj.titleView?.filter ?? 'all';
    const nextSearch = typeof prefs.titleView.search === 'string' ? prefs.titleView.search : settingsObj.titleView?.search ?? '';
    if (!settingsObj.titleView || settingsObj.titleView.filter !== nextFilter || settingsObj.titleView.search !== nextSearch) {
      settingsObj.titleView = { filter: nextFilter, search: nextSearch };
      changed = true;
    }
  }
  if (changed) persistFn?.();
  return changed;
}

/**
 * Applies skill bar and title arrangements from a cloud snapshot onto a live `Game` instance
 * without disrupting active gameplay.
 *
 * How: Validates each skill id in `cloudData.progress.bar` against learned/granted actives before
 * updating `game.progress.bar`, and merges/reorders `game.titles` (`unlocked`, ordered `equipped`
 * up to `MAX_EQUIPPED_TITLES`, and `selectedTitleId`).
 * Why: When an already-signed-in device finishes connecting to Supabase after the player has
 * already clicked Continue, live-applying arrangements syncs skill slots and titles immediately
 * without interrupting play with an unexpected page reload.
 * Benefits:
 * - Preserves exact equipped title ordering (including strongest-to-lowest from `equipAll` or
 *   custom `◀`/`▶` positions) and all 9 skill slots in real time.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {Object} cloudData - Deserialized `data` payload from `public.saves`.
 * @returns {{ changed: boolean, barChanged: boolean, titlesChanged: boolean }}
 */
export function applySyncedArrangements(game, cloudData) {
  if (!game || !cloudData || cloudData.seed !== game.seed) {
    return { changed: false, barChanged: false, titlesChanged: false };
  }
  let barChanged = false;
  let titlesChanged = false;

  if (Array.isArray(cloudData.progress?.bar) && game.progress) {
    const nextBar = Array.from({ length: SKILL_SLOTS }, (_, i) => {
      const id = cloudData.progress.bar[i];
      return id && NODE[id]?.active && game.progress.has(id) ? id : null;
    });
    if (nextBar.some((id, i) => game.progress.bar[i] !== id)) {
      game.progress.bar = nextBar;
      barChanged = true;
    }
  }

  if (cloudData.titles && game.titles) {
    const tm = game.titles;
    const prevUnlocked = [...tm.unlocked];
    const prevEquipped = [...tm.equipped];
    const prevSelected = tm.selectedTitleId;

    // Union unlocked titles so no local progress is ever lost
    const mergedUnlocked = new Set(prevUnlocked);
    for (const id of cloudData.titles.unlocked ?? []) {
      if (TITLES[id]) mergedUnlocked.add(id);
    }

    const nextEquippedList = (cloudData.titles.equipped ?? [])
      .filter((id) => mergedUnlocked.has(id))
      .slice(0, MAX_EQUIPPED_TITLES);
    const nextEquippedSet = new Set(nextEquippedList);
    const nextSelected = cloudData.titles.selected && nextEquippedSet.has(cloudData.titles.selected)
      ? cloudData.titles.selected
      : null;

    const unlockedDiff = mergedUnlocked.size !== prevUnlocked.length;
    const equippedDiff = prevEquipped.length !== nextEquippedList.length || prevEquipped.some((id, i) => id !== nextEquippedList[i]);
    const selectedDiff = prevSelected !== nextSelected;

    if (unlockedDiff || equippedDiff || selectedDiff) {
      tm.unlocked = mergedUnlocked;
      tm.equipped = nextEquippedSet;
      tm.selectedTitleId = nextSelected;
      titlesChanged = true;
    }
  }

  return { changed: barChanged || titlesChanged, barChanged, titlesChanged };
}
