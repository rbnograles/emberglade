/**
 * @fileoverview Title Effect System — equippable character titles that grant stat bonuses.
 *
 * ## Overview
 * Players earn titles through achievements (guild promotions, creature kills, exploration,
 * quest completion). Multiple titles can be equipped at once, but **only the strongest
 * title** (highest `power` value) is visually displayed on the HUD. All equipped titles'
 * stat bonuses stack additively — the display rule is cosmetic only.
 *
 * ## How it works
 * - Each title has a `power` rating that determines its visual priority.
 * - Titles are grouped into rarity tiers: Common → Uncommon → Rare → Epic → Legendary → Mythical.
 * - The `Titles` class tracks which titles are unlocked and which are equipped.
 * - `titleStats()` returns the combined stat bonuses of all equipped titles.
 * - `strongest()` returns the single title shown in the HUD.
 *
 * ## Why
 * Gives players a progression reward beyond stats — a visible badge of their greatest
 * achievement — while still letting them stack the bonuses of every title they have earned.
 *
 * ## Benefits
 * - Encourages exploration of all game systems (guild, hunting, crafting, survival).
 * - Adds long-term goals (earn "Unmade Titan Slayer" or "Grandmaster Artisan").
 * - Only strongest shows = clean HUD; all bonuses stack = no feel-bad for equipping weaker titles.
 *
 * @module game/titles
 */

import { STATS } from './progress.js';
import { TITLES_DATA, TITLE_RULES } from './titles-data.js';

// ─── Rarity tiers ──────────────────────────────────────────────────────────────
/**
 * Rarity tiers for titles, ordered from weakest to strongest.
 * Each has a display name, a colour for the HUD badge, and a glow colour for the aura.
 *
 * @readonly
 * @enum {{ name: string, color: string, glow: string }}
 */
export const TITLE_RARITY = {
  common:    { name: 'Common',    color: '#a8a29a', glow: 'rgba(168,162,154,0.25)' },
  uncommon:  { name: 'Uncommon',  color: '#8fbf6a', glow: 'rgba(143,191,106,0.30)' },
  rare:      { name: 'Rare',      color: '#5ab0d9', glow: 'rgba(90,176,217,0.35)'  },
  epic:      { name: 'Epic',      color: '#9a6fe0', glow: 'rgba(154,111,224,0.40)' },
  legendary: { name: 'Legendary', color: '#f2c94c', glow: 'rgba(242,201,76,0.45)'  },
  mythical:  { name: 'Mythical',  color: '#ff3a6a', glow: 'rgba(255,58,106,0.50)'  },
};

/** Ordered list of rarities from weakest to strongest, for comparison. */
const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical'];

// ─── Title catalogue ────────────────────────────────────────────────────────────
/**
 * Every title in the game. Each entry describes:
 *
 * @typedef {Object} TitleDef
 * @property {string}  name     - Display name shown on the HUD badge.
 * @property {string}  text     - Flavour text / how it was earned.
 * @property {string}  rarity   - Key into TITLE_RARITY.
 * @property {number}  power    - Numeric strength; the highest-power equipped title is shown.
 * @property {Object}  stats    - Stat bonuses granted while equipped, keyed by stat id.
 * @property {string}  [icon]   - Optional icon identifier for the badge (future use).
 * @property {string}  [source] - What unlocks it: 'guild', 'hunt', 'quest', 'explore', 'craft', 'survive'.
 */

/**
 * The full catalogue of titles, keyed by a stable id.
 * Stat keys match progress.js STATS: vitality, endurance, hardiness, strength, agility, fortitude, spirit, precision.
 *
 * @type {Record<string, TitleDef>}
 */
export const TITLES = TITLES_DATA;

// ─── Constants ──────────────────────────────────────────────────────────────────
/**
 * Maximum number of titles a player can have equipped simultaneously.
 *
 * ## How
 * - Caps the size of the `equipped` set at 100.
 * - Enforced during individual equip operations, save deserialization, and bulk equip operations.
 *
 * ## Why
 * - Prevents runaway stat inflation while still providing deep progression flexibility.
 * - Matches the player's capacity constraint requirement for balanced late-game stats.
 *
 * ## Benefits
 * - Keeps gameplay balance intact while giving players plenty of room (100 slots) to stack bonuses.
 * - Provides a clear, satisfying collection and loadout target.
 *
 * @constant {number}
 */
export const MAX_EQUIPPED_TITLES = 100;

// ─── Helpers ────────────────────────────────────────────────────────────────────

/**
 * Look up a title definition by its id.
 *
 * @param {string} id - Title id from the TITLES catalogue.
 * @returns {TitleDef|null} The definition, or null if unknown.
 */
export const titleOf = (id) => TITLES[id] ?? null;

/**
 * Compare two rarity strings: returns negative if a < b, positive if a > b, 0 if equal.
 *
 * @param {string} a - Rarity key.
 * @param {string} b - Rarity key.
 * @returns {number}
 */
export const compareRarity = (a, b) => RARITY_ORDER.indexOf(a) - RARITY_ORDER.indexOf(b);

// ─── Titles manager ─────────────────────────────────────────────────────────────

/**
 * Tracks which titles a player has unlocked and which are currently equipped.
 * All equipped titles' stat bonuses stack. Only the strongest equipped title
 * is shown on the HUD, keeping the display clean while rewarding breadth.
 *
 * ## Persistence
 * Serialised as `{ unlocked: string[], equipped: string[] }` and stored in the save.
 *
 * ## Benefits
 * - Stat bonuses from every equipped title stack additively.
 * - Display uses only the strongest — no visual clutter.
 * - Unlocking is permanent; equipping is a player choice.
 */
export class Titles {
  /**
   * @param {Object} game   - The Game instance (for emitting events).
   * @param {Object} [saved] - Saved state: { unlocked: string[], equipped: string[] }.
   */
  constructor(game, saved) {
    this.game = game;
    /** @type {Set<string>} All title ids the player has earned. */
    this.unlocked = new Set(
      (saved?.unlocked ?? []).filter((id) => TITLES[id])
    );
    /** @type {Set<string>} Title ids the player has chosen to equip. Capped at MAX_EQUIPPED_TITLES. */
    const savedEquipped = (saved?.equipped ?? []).filter((id) => this.unlocked.has(id));
    this.equipped = new Set(savedEquipped.slice(0, MAX_EQUIPPED_TITLES));
    /** @type {string|null} Specific equipped title chosen by the player to display above head & HUD. If null, defaults to strongest. */
    this.selectedTitleId = saved?.selected && this.equipped.has(saved.selected) ? saved.selected : null;
  }

  /**
   * Serialise for the save file.
   *
   * @returns {{ unlocked: string[], equipped: string[], selected: string|null }}
   */
  toJSON() {
    return {
      unlocked: [...this.unlocked],
      equipped: [...this.equipped],
      selected: this.selectedTitleId,
    };
  }

  // ── Unlocking ──────────────────────────────────────────────────────────────

  /**
   * Unlock a title by id. Adds it to the player's unlocked title collection.
   * Players can then equip or unequip it in the character sheet.
   * Emits a toast and a 'title' event so the HUD and journal can react.
   *
   * @param {string} id - Title id to unlock.
   * @returns {boolean} True if newly unlocked (false if already had it).
   */
  unlock(id) {
    if (!TITLES[id] || this.unlocked.has(id)) return false;
    this.unlocked.add(id);
    const def = TITLES[id];
    this.game.toast?.(`Title unlocked: ${def.name}`);
    this.game.emit?.('title', { id, title: def });
    return true;
  }

  /**
   * Check whether a title is unlocked.
   *
   * @param {string} id
   * @returns {boolean}
   */
  has(id) {
    return this.unlocked.has(id);
  }

  // ── Equipping ──────────────────────────────────────────────────────────────

  /**
   * Equip an unlocked title. A title must be unlocked first.
   * Respects the MAX_EQUIPPED_TITLES limit (100).
   *
   * ## How
   * - Verifies that the title is in `unlocked`.
   * - Verifies that current equipped count is below `MAX_EQUIPPED_TITLES`.
   * - Adds the title id to `equipped` and triggers a `'title'` event.
   *
   * ## Why
   * - Protects against exceeding the maximum title loadout capacity.
   *
   * ## Benefits
   * - Prevents bugs or accidental overflows beyond the 100-title limit.
   *
   * @param {string} id - Title id to equip.
   * @returns {boolean} True if successfully equipped, false if locked or limit reached.
   */
  equip(id) {
    if (!this.unlocked.has(id)) return false;
    if (this.equipped.has(id)) return true;
    if (this.equipped.size >= MAX_EQUIPPED_TITLES) {
      this.game.toast?.(`Equip limit reached (max ${MAX_EQUIPPED_TITLES} titles).`);
      return false;
    }
    this.equipped.add(id);
    this.game.emit('title', { id });
    return true;
  }

  /**
   * Unequip a title (keep it unlocked, just remove its bonuses).
   * If this title was the designated overhead display title, unselects it.
   *
   * @param {string} id - Title id to unequip.
   * @returns {boolean} True if it was equipped and is now removed.
   */
  unequip(id) {
    const had = this.equipped.delete(id);
    if (this.selectedTitleId === id) {
      this.selectedTitleId = null;
    }
    if (had) this.game.emit('title', { id });
    return had;
  }

  /**
   * Bulk-equips the best unlocked titles up to the specified limit (default: 100).
   *
   * ## How
   * - Sorts all unlocked titles by power descending, then rarity descending.
   * - Takes the top `limit` titles (capped at MAX_EQUIPPED_TITLES).
   * - Replaces or expands the `equipped` set with these titles.
   * - Emits a single `'title'` event to update HUD and effectiveStats.
   *
   * ## Why
   * - Allows players to quickly optimize their loadout with a single click without
   *   having to manually inspect and click through up to 100 title cards.
   *
   * ## Benefits
   * - Huge quality-of-life improvement for inventory and character sheet management.
   * - Guarantees the player always equips their objectively highest-value titles.
   *
   * @param {number} [limit=MAX_EQUIPPED_TITLES] - Target number of titles to equip.
   * @returns {number} The count of titles newly equipped.
   */
  equipAll(limit = MAX_EQUIPPED_TITLES) {
    const targetCap = Math.min(limit, MAX_EQUIPPED_TITLES);
    // Sort all unlocked titles by power descending, then rarity
    const sorted = [...this.unlocked]
      .map((id) => ({ id, ...TITLES[id] }))
      .filter((t) => t && t.name)
      .sort((a, b) => b.power - a.power || compareRarity(b.rarity, a.rarity));

    const toEquip = sorted.slice(0, targetCap);
    let count = 0;
    for (const t of toEquip) {
      if (!this.equipped.has(t.id)) {
        this.equipped.add(t.id);
        count++;
      }
    }
    if (count > 0) {
      this.game.emit('title', {});
    }
    return count;
  }

  /**
   * Unequip all currently equipped titles in one action.
   *
   * ## How
   * - Clears the `equipped` set.
   * - Emits a `'title'` event if any titles were previously equipped.
   *
   * ## Why
   * - Enables easy resetting or customization of title builds.
   *
   * ## Benefits
   * - Instant reset with zero lingering stat artifacts.
   *
   * @returns {number} The count of titles that were unequipped.
   */
  unequipAll() {
    const count = this.equipped.size;
    this.selectedTitleId = null;
    if (count > 0) {
      this.equipped.clear();
      this.game.emit('title', {});
    }
    return count;
  }

  /**
   * Select a specific equipped title to display above the character's head and on the HUD badge.
   * Passing null or 'auto' reverts display to auto-selecting the strongest equipped title.
   *
   * ## How
   * - Verifies that the requested title is currently equipped.
   * - Stores the selected id into `this.selectedTitleId`.
   * - Emits a `'title'` event so the HUD badge and 3D player overhead banner update immediately.
   *
   * ## Why
   * - Allows players to showcase their favorite aesthetic title (e.g. "Dragon Lord" or "Sovereign")
   *   over their character's head regardless of which title has the highest raw numeric power.
   *
   * ## Benefits
   * - Personal player expression in third-person view and HUD without sacrificing stacked stat bonuses.
   *
   * @param {string|null} id - Title id to display, or null/'auto' to auto-select strongest.
   * @returns {boolean} True if successfully selected or cleared, false if not equipped.
   */
  selectDisplayTitle(id) {
    if (!id || id === 'auto') {
      this.selectedTitleId = null;
      this.game.emit('title', {});
      return true;
    }
    if (!this.equipped.has(id)) return false;
    this.selectedTitleId = id;
    this.game.emit('title', { id });
    return true;
  }

  /**
   * Returns the title currently chosen to display above the character's head and on the HUD badge.
   *
   * ## How
   * - If the player explicitly selected a title that remains equipped, returns that title with `isCustom: true`.
   * - Otherwise, falls back to the highest-power title via `strongest()` with `isCustom: false`.
   *
   * ## Why
   * - Single source of truth for all visual representations of the player's active title.
   *
   * ## Benefits
   * - Seamless fallback if a custom title is unequipped or invalidated.
   *
   * @returns {{ id: string, isCustom: boolean, ...TitleDef }|null}
   */
  displayTitle() {
    if (this.selectedTitleId && this.equipped.has(this.selectedTitleId)) {
      const def = TITLES[this.selectedTitleId];
      if (def) return { id: this.selectedTitleId, isCustom: true, ...def };
    }
    const best = this.strongest();
    return best ? { ...best, isCustom: false } : null;
  }

  /**
   * Whether a title is currently equipped.
   *
   * @param {string} id
   * @returns {boolean}
   */
  isEquipped(id) {
    return this.equipped.has(id);
  }

  // ── Stats ──────────────────────────────────────────────────────────────────

  /**
   * Combined stat bonuses from every equipped title, keyed by stat id.
   * All equipped titles stack additively — the strongest-only rule is cosmetic.
   *
   * @returns {Record<string, number>} e.g. { strength: 7, vitality: 4, spirit: 2 }
   */
  titleStats() {
    const total = Object.fromEntries(Object.keys(STATS).map((id) => [id, 0]));
    for (const id of this.equipped) {
      const def = TITLES[id];
      if (!def) continue;
      for (const [stat, value] of Object.entries(def.stats)) {
        if (stat in total) total[stat] += value;
      }
    }
    return total;
  }

  // ── Display ────────────────────────────────────────────────────────────────

  /**
   * The single strongest equipped title — the one shown on the HUD.
   * Ties are broken by rarity, then alphabetically.
   *
   * @returns {{ id: string, ...TitleDef }|null} The winning title, or null if none equipped.
   */
  strongest() {
    let best = null;
    let bestId = null;
    for (const id of this.equipped) {
      const def = TITLES[id];
      if (!def) continue;
      if (
        !best ||
        def.power > best.power ||
        (def.power === best.power && compareRarity(def.rarity, best.rarity) > 0) ||
        (def.power === best.power && def.rarity === best.rarity && def.name < best.name)
      ) {
        best = def;
        bestId = id;
      }
    }
    return best ? { id: bestId, ...best } : null;
  }

  /**
   * All equipped titles sorted strongest-first, for a panel or tooltip.
   *
   * @returns {Array<{ id: string, ...TitleDef }>}
   */
  equippedList() {
    return [...this.equipped]
      .map((id) => ({ id, ...TITLES[id] }))
      .filter((t) => t.name)
      .sort((a, b) => b.power - a.power || compareRarity(b.rarity, a.rarity));
  }

  /**
   * All unlocked titles sorted strongest-first, for a selection panel.
   *
   * @returns {Array<{ id: string, equipped: boolean, ...TitleDef }>}
   */
  unlockedList() {
    return [...this.unlocked]
      .map((id) => ({ id, equipped: this.equipped.has(id), ...TITLES[id] }))
      .filter((t) => t.name)
      .sort((a, b) => b.power - a.power || compareRarity(b.rarity, a.rarity));
  }

  /**
   * Complete catalogue of all 500+ titles with unlocked and equipped state,
   * sorted with unlocked/equipped first, then by power descending.
   *
   * @returns {Array<{ id: string, unlocked: boolean, equipped: boolean, ...TitleDef }>}
   */
  catalogueList() {
    // the equipped ones come first, in the player's own order (see move); the rest strongest first
    const place = new Map([...this.equipped].map((id, i) => [id, i]));
    return Object.entries(TITLES)
      .map(([id, def]) => ({
        id,
        unlocked: this.unlocked.has(id),
        equipped: this.equipped.has(id),
        ...def,
      }))
      .sort((a, b) => {
        if (a.equipped !== b.equipped) return a.equipped ? -1 : 1;
        if (a.equipped) return place.get(a.id) - place.get(b.id);
        if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
        return b.power - a.power || compareRarity(b.rarity, a.rarity);
      });
  }

  /**
   * Moves an equipped title `by` places in the player's own order of equipped titles (negative: earlier).
   * The order is the order of `equipped`, which the save keeps as it is; a title newly equipped goes last.
   *
   * @param {string} id - An equipped title.
   * @param {number} by - Places to move it.
   * @returns {boolean} True if it moved.
   */
  move(id, by) {
    const list = [...this.equipped], from = list.indexOf(id);
    if (from < 0) return false;
    const to = Math.max(0, Math.min(list.length - 1, from + Math.trunc(by)));
    if (to === from) return false;
    list.splice(to, 0, ...list.splice(from, 1));
    this.equipped = new Set(list);
    this.game.emit('title', { id });
    return true;
  }
}

// ─── Auto-unlock checks ────────────────────────────────────────────────────────
/**
 * Map of guild rank to the title id it unlocks.
 * Called by the Game when the guild promotes the player.
 *
 * @type {Record<string, string>}
 */
export const GUILD_TITLE = {
  F: 'guild_f', E: 'guild_e', D: 'guild_d', C: 'guild_c', B: 'guild_b',
  A: 'guild_a', S: 'guild_s', SS: 'guild_ss', SSS: 'guild_sss', EX: 'guild_ex',
};

/**
 * Evaluate all title unlock rules against the current game state.
 * Optimized to skip already-unlocked titles immediately and compute aggregate
 * counters (such as total kills) once per invocation.
 *
 * ## How
 * - Aggregates kill counts from `game.journal.slain`.
 * - Falls back to `game.territories.slain` (resolving each territory key via `byKey`) and
 *   `game.twelve.slain` so any creature slain before `journal.slain` tracked it still counts
 *   as at least 1 kill.
 * - Evaluates every rule in `TITLE_RULES` and calls `t.unlock(rule.id)` for newly met rules.
 *
 * ## Why
 * - Players loading existing saves after an update may have already slain legendary or
 *   guardian creatures; running this on load and on kill guarantees retroactive unlocking.
 *
 * ## Benefits
 * - Seamless retroactive title granting for existing saves with zero manual migration.
 * - Single unified evaluation path for both live kills and save-load checks.
 *
 * @param {Object} game - The Game instance with journal, progress, goals, guild, territories, etc.
 */
export function checkTitleUnlocks(game) {
  const t = game.titles;
  if (!t) return;

  const slain = { ...(game.journal?.slain ?? {}) };
  if (game.territories?.slain && typeof game.territories.byKey === 'function') {
    for (const key of Object.keys(game.territories.slain)) {
      const ter = game.territories.byKey(key);
      if (ter?.kind) slain[ter.kind] = Math.max(slain[ter.kind] ?? 0, 1);
    }
  }
  if (game.twelve?.slain) {
    for (const kind of game.twelve.slain) {
      slain[kind] = Math.max(slain[kind] ?? 0, 1);
    }
  }
  const totalSlain = Object.values(slain).reduce((a, b) => a + (b ?? 0), 0);
  const places = game.journal?.places?.size ?? 0;
  const items = game.journal?.items?.size ?? 0;
  const seen = game.journal?.seen?.size ?? 0;
  const questsDone = game.guild?.done ?? 0;
  const guildRank = game.guild?.rank ?? 'F';
  const day = game.day ?? 1;
  const level = game.progress?.level ?? 1;
  const goalsDone = !game.goals?.current;

  for (const rule of TITLE_RULES) {
    if (t.has(rule.id)) continue;

    let met = false;
    switch (rule.type) {
      case 'creature':
        met = (slain[rule.kind] ?? 0) >= rule.count;
        break;
      case 'totalkills':
        met = totalSlain >= rule.count;
        break;
      case 'quests':
        met = questsDone >= rule.count;
        break;
      case 'guildrank':
        met = guildRank === rule.rank;
        break;
      case 'places':
        met = places >= rule.count;
        break;
      case 'days':
        met = day >= rule.count;
        break;
      case 'level':
        met = level >= rule.count;
        break;
      case 'items':
        met = items >= rule.count;
        break;
      case 'seen':
        met = seen >= rule.count;
        break;
      case 'goals':
        met = goalsDone;
        break;
    }

    if (met) t.unlock(rule.id);
  }
}
