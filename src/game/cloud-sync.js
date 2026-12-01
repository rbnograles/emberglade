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

import { NODE, SKILL_SLOTS } from './skilltree.js';
import { TITLES, MAX_EQUIPPED_TITLES } from './titles.js';

/** Millisecond tolerance within which local and cloud timestamps are treated as already in sync. */
export const SYNC_SKEW_MS = 1000;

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
 * Decides how to reconcile one world slot between this device and the cloud database.
 *
 * How:
 * - If neither side has a world -> `'noop'`.
 * - If only cloud has a world -> `'pull'` (`remote-only`, seamless new-device sync).
 * - If only local has a world -> `'push'` (`local-only`, initial upload).
 * - If both have worlds with DIFFERENT seeds -> `'conflict'` (preserve user choice dialog).
 * - If both have the SAME seed -> pulls when cloud is newer by `> SYNC_SKEW_MS`, pushes when
 *   local is newer by `> SYNC_SKEW_MS`, or `'noop'` when already synchronized.
 * Why: Fixes the critical bug where same-seed worlds on a second device silently overwrote newer
 * database state instead of pulling the latest skill slots, titles, and progress.
 * Benefits:
 * - Deterministic, transparent cross-device reconciliation with zero accidental overwrites.
 *
 * @param {{ localSave: Object|null, cloudRow: { data?: Object, updated_at?: string }|null }} input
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

  if (localSave.seed !== cloudRow.data.seed) {
    return { action: 'conflict', reason: 'different-seed', localMs, cloudMs };
  }
  if (cloudMs > localMs + SYNC_SKEW_MS) {
    return { action: 'pull', reason: 'remote-newer', localMs, cloudMs };
  }
  if (localMs > cloudMs + SYNC_SKEW_MS) {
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
 * @param {Object} settingsObj - Live `settings` object from `src/settings.js`.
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
