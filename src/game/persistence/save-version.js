// Which shape of save this build writes and reads, and the steps that bring older saves up to it.
// Plain data in, plain data out: no storage or DOM here, so the game, the save slots, cloud sync
// and the tests can all use it.

import { mightAt } from '../creatures/mythics.js';
import { xpToNext } from '../progression/progress.js';

// Bump this, and add a step to MIGRATIONS, whenever a change to Game.serialize() or to how the Game
// constructor reads a save would make another build misread it: a field changes shape or meaning,
// a field is renamed or removed, or saves can now hold content an older build does not know.
// Builds older than the save then refuse it instead of crashing on it, and never write over it.
// Adding a field that older builds can simply ignore needs no bump.
export const SAVE_VERSION = 3;

/**
 * How: Convert saved XP to the same fraction of the new level cost. Round down to whole XP.
 * Why: The curve changes above level 100.
 * Benefits: The player keeps their level and progress toward the next level.
 *
 * @param {Object} save - A version 2 world save.
 * @returns {Object} The world save with the new XP amount.
 */
function migratePlayerXp(save) {
  const level = Math.floor(save.progress?.level);
  const xp = save.progress?.xp;
  if (!(level > 100 && level < 1000) || !Number.isFinite(xp) || xp <= 0) return save;

  // Version 2 used a single slope from 16 kills at level 100 to 36 at level 1000.
  const oldKillTarget = 16 + (20 * (level - 100)) / 900;
  const oldCost = Math.round((0.45 * mightAt(level).xp * oldKillTarget) / 10) * 10;
  const newCost = xpToNext(level);
  const newXp = Math.min(newCost - 1, Math.floor(xp * newCost / oldCost));
  return { ...save, progress: { ...save.progress, xp: newXp } };
}

// MIGRATIONS[v] turns a version-v save into a version-(v + 1) save and returns it. It is handed a
// freshly parsed copy, so it may change that object in place. Keep every step forever: deleting
// one strands every save still at that version.
export const MIGRATIONS = {
  // The map layout stays valid. Inventory normalizes old material IDs as containers are loaded.
  1: (save) => save,
  2: migratePlayerXp,
};

// A save's version. Saves from before versioning have none: they are version 1, the shape the
// Game constructor already accepts.
export function saveVersion(save) {
  const v = Number(save?.version);
  return Number.isInteger(v) && v >= 1 ? v : 1;
}

/**
 * Brings a parsed save up to this build's version, one migration step at a time.
 *
 * @param {*} data - A parsed save. Migrations may change it in place.
 * @param {{ migrations?: Object, current?: number }} [options] - Override the chain (tests).
 * @returns {{ status: 'ok', version: number, save: Object }
 *   | { status: 'newer', version: number, save: Object }
 *   | { status: 'broken', version?: number, save: null }}
 *   'ok': `save` is at `current`, with `version` as its first key, which the slot code relies on.
 *   'newer': written by a newer build; `save` is the data untouched, for listing only.
 *   'broken': not a save object, or no step exists to upgrade it.
 */
export function upgradeSave(data, { migrations = MIGRATIONS, current = SAVE_VERSION } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { status: 'broken', save: null };
  let v = saveVersion(data);
  if (v > current) return { status: 'newer', version: v, save: data };
  let save = data;
  while (v < current) {
    const step = migrations[v];
    if (typeof step !== 'function') return { status: 'broken', version: v, save: null };
    save = step(save);
    if (!save || typeof save !== 'object') return { status: 'broken', version: v, save: null };
    v += 1;
  }
  const out = { version: v, ...save }; // the key goes first; the spread may carry an old value...
  out.version = v; // ...so set it again
  return { status: 'ok', version: v, save: out };
}
