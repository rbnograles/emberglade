// Three world slots in the browser's localStorage, plus export / import as a file.
import { SAVE_VERSION, saveVersion, upgradeSave } from './save-version.js';

const BASE = 'emberglade-save-v1';
const SLOT_KEY = 'emberglade-slot';
const OWNER_KEY = 'emberglade-save-owner';
export const SLOTS = 3;

/**
 * Returns the cloud account `userId` that owns the world saves currently stored in `localStorage`.
 *
 * How: Reads `emberglade-save-owner` from `localStorage` and trims empty strings to `null`.
 * Why: Browser `localStorage` is shared across accounts on the same device; tracking the owner lets
 * login and signup detect leftover worlds from a previous account before showing Continue or syncing.
 * Benefits:
 * - Prevents another account's local worlds from leaking onto a newly signed-in or newly created account.
 * - Preserves offline progress when the same account returns on the same browser.
 *
 * @returns {string|null} Stored account owner ID, or `null` if unset or storage is unavailable.
 */
export function saveOwner() {
  try {
    const id = localStorage.getItem(OWNER_KEY);
    return id && id.trim() ? id.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Records which cloud account `userId` owns the world slots currently cached in `localStorage`.
 *
 * How: Writes `userId` to `emberglade-save-owner`, or removes the key when passed a falsy value.
 * Why: Establishes clear ownership of cached worlds immediately after session adoption, login, or signup.
 * Benefits:
 * - Lets future logins distinguish the same returning account from a different account on one device.
 *
 * @param {string|null|undefined} userId - Cloud account owner UUID, or null/empty to clear.
 * @returns {void}
 */
export function setSaveOwner(userId) {
  try {
    if (userId) localStorage.setItem(OWNER_KEY, String(userId));
    else localStorage.removeItem(OWNER_KEY);
  } catch {
    // storage unavailable: ownership lasts for this session only
  }
}

export function currentSlot() {
  try {
    const n = Number(localStorage.getItem(SLOT_KEY)) || 1;
    return n >= 1 && n <= SLOTS ? n : 1;
  } catch {
    return 1;
  }
}

export function setSlot(n) {
  try {
    localStorage.setItem(SLOT_KEY, String(n));
  } catch {
    // storage unavailable: stays on the current slot
  }
}

// Slot 1 keeps the original key so worlds saved before slots existed still load.
const keyFor = (slot) => (slot === 1 ? BASE : `${BASE}-slot${slot}`);

/**
 * What a slot holds: { status, version, save }.
 * - 'ok': a world this build can play, already migrated up to SAVE_VERSION.
 * - 'newer': saved by a newer build. `save` is the stored data, only for listing the slot; it is
 *   never opened here, and this build never writes over it (see `store`).
 * - 'empty', or 'broken' (unreadable text, or no migration step for it): `save` is null.
 */
export function readSlot(slot = currentSlot()) {
  try {
    const raw = localStorage.getItem(keyFor(slot));
    if (!raw) return { status: 'empty', save: null };
    return upgradeSave(JSON.parse(raw));
  } catch {
    return { status: 'broken', save: null };
  }
}

// The world in a slot, ready for `new Game`; null when it is empty, unreadable or from a newer build.
export function loadSave(slot = currentSlot()) {
  const slotNow = readSlot(slot);
  return slotNow.status === 'ok' ? slotNow.save : null;
}

// The version a slot holds; 0 when empty. Read from the start of the text, where every save written
// since versioning keeps it, so the frequent autosaves do not parse the whole world. Text with a
// version elsewhere is parsed; text with none is a save from before versioning: version 1.
function storedVersion(slot) {
  const raw = localStorage.getItem(keyFor(slot));
  if (!raw) return 0;
  const lead = /^\{"version":(\d+)[,}]/.exec(raw.slice(0, 32));
  if (lead) return Number(lead[1]);
  if (!raw.includes('"version":')) return 1;
  try {
    return saveVersion(JSON.parse(raw));
  } catch {
    return 1;
  }
}

// True when a slot holds a save from a newer build than this one, which nothing here may replace.
export function holdsNewerSave(slot = currentSlot()) {
  try {
    return storedVersion(slot) > SAVE_VERSION;
  } catch {
    return false;
  }
}

// Writes `data` with its version first. Refuses (false) when the slot holds a save from a newer
// build than this one and `data` is older than it: this build would wipe a world it cannot read.
function store(slot, data) {
  const v = saveVersion(data), held = storedVersion(slot);
  if (held > SAVE_VERSION && v < held) return false;
  const stamped = { version: v, ...data }; // the key goes first; the spread may carry an old value...
  stamped.version = v; // ...so set it again
  localStorage.setItem(keyFor(slot), JSON.stringify(stamped));
  return true;
}

/**
 * Serializes and writes the active world to `localStorage` with a millisecond `savedAt` stamp.
 *
 * How: Calls `game.serialize()` (keeping `serialize()` deterministic and pure) and stores a
 * shallow copy with `savedAt` attached into the slot's localStorage key.
 * Why: Cross-device auto-sync needs an accurate client-side timestamp to tell whether the local
 * save or the database copy is newer for the same world seed.
 * Benefits:
 * - Zero breaking changes to `game.serialize()` or existing save tests.
 * - Enables exact freshness comparison against Supabase `public.saves.updated_at` / `data.savedAt`.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {number} [slot=currentSlot()] - Target save slot (1–3).
 * @param {number} [savedAt=Date.now()] - Epoch milliseconds timestamp to stamp onto the save.
 * @returns {number} The `savedAt` timestamp written (also when a newer build's save kept it from being written).
 */
export function writeSave(game, slot = currentSlot(), savedAt = Date.now()) {
  try {
    store(slot, { ...game.serialize(), savedAt });
  } catch {
    // storage unavailable or full: the game keeps running without saving
  }
  return savedAt;
}

export function clearSave(slot = currentSlot()) {
  try {
    localStorage.removeItem(keyFor(slot));
  } catch {
    // nothing to clear
  }
}

/**
 * Removes all locally cached world slots, active slot pointer, pending new-game setup, and owner tag
 * from `localStorage` without touching device preferences (`emberglade-settings`).
 *
 * How: Removes `keyFor(1..SLOTS)`, `SLOT_KEY`, `NEW_KEY`, and `OWNER_KEY` inside a try/catch block.
 * Why: When a player signs out or switches to a different/new account on the same browser, leftover
 * saves from the prior account must be wiped so they never appear under Continue or upload into the
 * new account's cloud storage.
 * Benefits:
 * - Guarantees a clean slate for new accounts and account switches on shared browsers.
 * - Keeps user device settings (volume, graphics, keybinds) intact across sign-outs.
 *
 * @returns {void}
 */
export function clearAllSaves() {
  try {
    for (let s = 1; s <= SLOTS; s++) localStorage.removeItem(keyFor(s));
    localStorage.removeItem(SLOT_KEY);
    localStorage.removeItem(NEW_KEY);
    localStorage.removeItem(OWNER_KEY);
  } catch {
    // storage unavailable: nothing to clear
  }
}

// "Day 4" for a used slot, or null when empty.
export function slotSummary(slot) {
  const { save } = readSlot(slot);
  return save ? `Day ${save.day ?? 1}` : null;
}

// What the menus show about a slot: { day, level, name, cls, worldType, mode, difficulty, newer }, or null when it is empty.
// newer: saved by a newer build, so this one lists it but cannot open it.
export function slotInfo(slot) {
  const { status, save } = readSlot(slot);
  if (!save) return null;
  return {
    day: save.day ?? 1, level: save.progress?.level ?? 1, name: save.character?.name ?? null, cls: save.character?.cls ?? null,
    worldType: save.worldType ?? 'continents', mode: save.mode === 'story' ? 'story' : 'exploration',
    difficulty: save.rules ? save.difficulty ?? 'custom' : save.difficulty ?? 'standard',
    newer: status === 'newer',
  };
}

// ---- starting a new world ----
// The new-game screen cannot build a world in place: the page reloads into it. What was chosen
// waits here across that reload, and is taken exactly once.
const NEW_KEY = 'emberglade-newgame';

// setup: { slot, seed, worldType, mode, difficulty, rules, character }
export function stashNewGame(setup) {
  try {
    localStorage.setItem(NEW_KEY, JSON.stringify(setup));
    return true;
  } catch {
    return false;
  }
}

// The waiting setup, if it is for the slot now being loaded; it is removed either way.
export function takeNewGame() {
  try {
    const raw = localStorage.getItem(NEW_KEY);
    localStorage.removeItem(NEW_KEY);
    const setup = raw ? JSON.parse(raw) : null;
    return setup && typeof setup === 'object' && setup.slot === currentSlot() ? setup : null;
  } catch {
    return null;
  }
}

// Set before reloading into a world that should start playing at once, without the title screen.
const PLAY_KEY = 'emberglade-autoplay';
export function playAfterReload() {
  try {
    sessionStorage.setItem(PLAY_KEY, '1');
  } catch {
    // no session storage: the title screen shows, which is harmless
  }
}
export function takeAutoplay() {
  try {
    const on = sessionStorage.getItem(PLAY_KEY) === '1';
    sessionStorage.removeItem(PLAY_KEY);
    return on;
  } catch {
    return false;
  }
}

// Offer the current world as a .json file download.
export function exportSave(game) {
  exportSaveData(game.serialize());
}

export function exportSaveData(save) {
  const blob = new Blob([JSON.stringify(save)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `emberglade-world-${currentSlot()}-day${save.day ?? 1}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/**
 * Replaces a local save slot with a world fetched from the cloud database, stamping `savedAt`
 * so subsequent startup sync checks recognize this device as already up to date.
 *
 * How: Validates core world structure (`seed`, `player`, `inv`), merges `savedAt` (preferring an
 * explicit `syncedAt`, then `data.savedAt`, then `Date.now()`), and writes into `keyFor(slot)`.
 * Why: Supports syncing all 3 world slots across devices and prevents infinite reload loops when
 * pulling older cloud rows that predate `data.savedAt`.
 * Benefits:
 * - Works for both active and background slots (`1..3`).
 * - Keeps local and remote timestamps aligned to the millisecond after a pull.
 *
 * @param {Object} data - Deserialized world payload from the cloud.
 * @param {number} [slot=currentSlot()] - Target save slot (1–3).
 * @param {number|null} [syncedAt=null] - Canonical cloud timestamp in epoch ms.
 * @returns {boolean} True when the payload looked valid and was stored (false too when the slot
 *   holds a newer build's save and this copy is older than it).
 */
export function writeRaw(data, slot = currentSlot(), syncedAt = null) {
  try {
    if (typeof data?.seed !== 'number' || !data.player || !Array.isArray(data.inv)) return false;
    const stamped = Math.max(Number(syncedAt) || 0, Number(data.savedAt) || 0) || Date.now();
    return store(slot, { ...data, savedAt: stamped });
  } catch {
    return false;
  }
}
// Replace the current slot with a world read from an exported file. Resolves true when it looked
// valid and this build can open it (a file from a newer build is refused).
export async function importSave(file) {
  try {
    const data = JSON.parse(await file.text());
    if (typeof data.seed !== 'number' || !data.player || !Array.isArray(data.inv)) return false;
    if (saveVersion(data) > SAVE_VERSION) return false;
    return store(currentSlot(), data);
  } catch {
    return false;
  }
}
