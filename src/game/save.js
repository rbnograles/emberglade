// Three world slots in the browser's localStorage, plus export / import as a file.
const BASE = 'emberglade-save-v1';
const SLOT_KEY = 'emberglade-slot';
export const SLOTS = 3;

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

export function loadSave(slot = currentSlot()) {
  try {
    const raw = localStorage.getItem(keyFor(slot));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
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
 * @returns {number} The `savedAt` timestamp written.
 */
export function writeSave(game, slot = currentSlot(), savedAt = Date.now()) {
  try {
    const payload = { ...game.serialize(), savedAt };
    localStorage.setItem(keyFor(slot), JSON.stringify(payload));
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

// "Day 4" for a used slot, or null when empty.
export function slotSummary(slot) {
  const save = loadSave(slot);
  return save ? `Day ${save.day ?? 1}` : null;
}

// What the menus show about a slot: { day, level, name, cls, worldType, mode, difficulty }, or null when it is empty.
export function slotInfo(slot) {
  const save = loadSave(slot);
  if (!save) return null;
  return {
    day: save.day ?? 1, level: save.progress?.level ?? 1, name: save.character?.name ?? null, cls: save.character?.cls ?? null,
    worldType: save.worldType ?? 'continents', mode: save.mode === 'story' ? 'story' : 'exploration',
    difficulty: save.rules ? save.difficulty ?? 'custom' : save.difficulty ?? 'standard',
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
 * @returns {boolean} True when the payload looked valid and was stored.
 */
export function writeRaw(data, slot = currentSlot(), syncedAt = null) {
  try {
    if (typeof data?.seed !== 'number' || !data.player || !Array.isArray(data.inv)) return false;
    const stamped = Math.max(Number(syncedAt) || 0, Number(data.savedAt) || 0) || Date.now();
    localStorage.setItem(keyFor(slot), JSON.stringify({ ...data, savedAt: stamped }));
    return true;
  } catch {
    return false;
  }
}
// Replace the current slot with a world read from an exported file. Resolves true when it looked valid.
export async function importSave(file) {
  try {
    const data = JSON.parse(await file.text());
    if (typeof data.seed !== 'number' || !data.player || !Array.isArray(data.inv)) return false;
    localStorage.setItem(keyFor(currentSlot()), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
