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
import { rankIndex } from '../settlements/guild.js';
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

/**
 * Rarity-tier stat scaling multipliers applied across the entire title catalogue so higher-tier
 * achievements (especially Legendary and Mythical titles) deliver dramatically larger stat bonuses
 * than Common, Uncommon, and Rare titles.
 *
 * How: Multiplies each base stat value in `TITLES_DATA` by its tier factor (`common: 1`,
 * `uncommon: 1`, `rare: 1.5`, `epic: 2.5`, `legendary: 5`, `mythical: 8`), rounding to the nearest
 * positive integer (`Math.max(1, Math.round(val * mul))`).
 * Why: Previously many Legendary titles (e.g. `+3/+2`) barely outpaced Epic or Rare titles.
 * Applying a unified curve makes earning Legendary and Mythical titles feel genuinely transformative.
 * Benefits:
 * - Single source of truth across all 600+ titles with zero manual drift.
 * - Immediately reflected in `TITLES[id].stats`, `titleStats()`, Character Sheet cards, and tooltips.
 *
 * @readonly
 * @type {Readonly<Record<string, number>>}
 */
export const TITLE_TIER_MULTIPLIER = Object.freeze({
  common: 1,
  uncommon: 1,
  rare: 1.5,
  epic: 2.5,
  legendary: 5,
  mythical: 8,
});

/**
 * Computes the tier-balanced stat bonuses for a raw title definition.
 *
 * @param {TitleDef} def - Raw title definition from `TITLES_DATA`.
 * @returns {Record<string, number>} Balanced stat map.
 */
export function balanceTitleStats(def) {
  const mul = TITLE_TIER_MULTIPLIER[def?.rarity] ?? 1;
  const out = {};
  for (const [stat, val] of Object.entries(def?.stats ?? {})) {
    out[stat] = Math.max(1, Math.round(val * mul));
  }
  return out;
}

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
 * @property {string}  [source] - What unlocks it: 'guild', 'hunt', 'quest', 'explore', 'craft', 'survive', 'story', 'achievement'.
 * @property {string}  [authority] - Optional command authority: 'king' | 'hero' | 'both'.
 */

/**
 * Canonical set of prestigious title IDs whose aura passively repels Rare and Common monsters
 * (and prevents them from aggroing or spawning ambiently near the player).
 *
 * How: Checked when building `TITLES` so each matching entry receives `repelRare: true`, and queried
 * by `Titles.repelsRare()` / `FearAura.repelsRare()`.
 * Why: Gives royal, heroic, seal-bearing, and apex slayer titles tangible world-presence perks beyond raw stats.
 * Benefits:
 * - Single source of truth across `TITLES`, `FearAura`, and Character Sheet badges.
 * - Zero mutation of raw `TITLES_DATA` JSON records.
 *
 * @readonly
 * @type {ReadonlySet<string>}
 */
export const RARE_REPEL_TITLE_IDS = new Set([
  'title_hero',
  'title_king',
  'title_seal_bearer',
  'title_grand_hero',
  'title_high_king',
  'title_legend',
  'title_world_saver',
  'title_emperor',
  'dragon_lord',
  'titan_breaker',
]);

/**
 * The full catalogue of titles, keyed by a stable id, with rarity-tier balanced stats.
 * Stat keys match progress.js STATS: vitality, endurance, hardiness, strength, agility, fortitude, spirit, precision.
 *
 * @type {Record<string, TitleDef>}
 */
export const TITLES = Object.fromEntries(
  Object.entries(TITLES_DATA).map(([id, def]) => [
    id,
    { ...def, stats: balanceTitleStats(def), ...(def.repelRare || RARE_REPEL_TITLE_IDS.has(id) ? { repelRare: true } : {}) },
  ])
);

// ─── Constants ──────────────────────────────────────────────────────────────────
/**
 * Maximum number of titles a player can have equipped simultaneously.
 *
 * ## How
 * - Caps the size of the `equipped` set at 35.
 * - Enforced during individual equip operations, save deserialization, and bulk equip operations.
 *
 * ## Why
 * - Prevents runaway stat inflation while still providing deep progression flexibility.
 * - Matches the player's capacity constraint requirement for balanced late-game stats.
 *
 * ## Benefits
 * - Keeps gameplay balance intact: 35 slots make the player choose which titles to stack.
 * - Provides a clear, satisfying collection and loadout target.
 *
 * @constant {number}
 */
export const MAX_EQUIPPED_TITLES = 35;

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

/**
 * Deterministic comparator ordering titles from strongest down to lowest.
 *
 * How: Orders by `power` descending, then rarity tier descending via `compareRarity`, preserving
 * catalogue stability on equal power & rarity ties.
 * Why: Ensures `equipAll()`, `equippedList()`, `unlockedList()`, and `catalogueList()` always
 * agree on the exact same strongest-to-lowest ranking.
 * Benefits:
 * - Eliminates ordering drift between the strongest badge, Equip All, and the catalogue grid.
 * - Produces a deterministic order that survives JSON serialization and cross-device sync.
 *
 * @param {{ power: number, rarity: string }} a - First title entry.
 * @param {{ power: number, rarity: string }} b - Second title entry.
 * @returns {number} Negative if `a` is stronger than `b`, positive if weaker, 0 if tied.
 */
export const compareTitleStrength = (a, b) =>
  b.power - a.power || compareRarity(b.rarity, a.rarity);

/**
 * Returns a human-readable badge label describing the command authority granted by a title,
 * or `null` if the title grants stat bonuses only.
 *
 * How: Inspects `def.authority` (`'king'`, `'hero'`, `'both'`) and optional capacity fields
 * (`npcCap`, `allyCap`) to format a concise UI badge string.
 * Why: Surfaces King (NPC command) and Hero (Mercenary & Adventurer command) powers clearly
 * in the Character Sheet Titles tab, HUD tooltips, and story quest reward previews.
 * Benefits:
 * - Single source of truth for authority badge wording across UI modules.
 *
 * @param {TitleDef|string|null} titleOrId - Title definition object or title id.
 * @returns {string|null} Formatted authority badge text, or `null`.
 */
export function authorityLabel(titleOrId) {
  const def = typeof titleOrId === 'string' ? TITLES[titleOrId] : titleOrId;
  if (!def?.authority) return null;
  if (def.authority === 'both') return '👑⚔ Commands NPCs & Warband';
  if (def.authority === 'king') return '👑 Commands NPCs';
  if (def.authority === 'hero') return '⚔ Commands Mercenaries & Adventurers';
  return null;
}

/**
 * Cuts a list of equipped title ids down to MAX_EQUIPPED_TITLES. A save or a cloud row from before
 * the limit came down can hold more: the strongest stay, in the order the player gave them.
 *
 * @param {string[]} ids - Equipped title ids, in the player's order.
 * @returns {string[]} At most MAX_EQUIPPED_TITLES ids.
 */
export function capEquipped(ids) {
  if (ids.length <= MAX_EQUIPPED_TITLES) return ids;
  const strongest = new Set([...ids].sort((a, b) => compareTitleStrength(TITLES[a], TITLES[b])).slice(0, MAX_EQUIPPED_TITLES));
  return ids.filter((id) => strongest.has(id));
}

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
    this.equipped = new Set(capEquipped((saved?.equipped ?? []).filter((id) => this.unlocked.has(id))));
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
   * Respects the MAX_EQUIPPED_TITLES limit (35).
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
   * - Prevents bugs or accidental overflows beyond the 35-title limit.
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
    this.game.clampVitals?.();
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
    if (had) {
      // the title's Vitality, Endurance or Spirit went with it: health, energy and mana above the
      // new maximum come down to it
      this.game.clampVitals?.();
      this.game.emit('title', { id });
    }
    return had;
  }

  /**
   * Bulk-equips the strongest unlocked titles up to the specified limit (default: 35) and orders
   * the equipped list strictly from strongest down to lowest.
   *
   * ## How
   * - Sorts all unlocked titles strongest-first using `compareTitleStrength` (power desc, rarity
   *   desc, name asc).
   * - Slices the top `targetCap = Math.min(limit, MAX_EQUIPPED_TITLES)` entries.
   * - Replaces `this.equipped` with a fresh `Set` in that exact strongest-to-lowest order so
   *   weaker previously-equipped titles never stay pinned at the top or push the set past 35.
   * - Resets `selectedTitleId` if a previously displayed custom title fell outside the top cap.
   * - Emits `'title'` whenever either the equipped membership OR the display order changed.
   *
   * ## Why
   * - Previously `equipAll` appended newly added titles onto the existing `Set`, leaving weaker
   *   earlier-equipped titles at the top of the list and failing to re-sort already-equipped sets.
   *
   * ## Benefits
   * - Clicking "Equip All" always renders the equipped list from strongest down to lowest.
   * - Enforces `MAX_EQUIPPED_TITLES` strictly even when weaker titles were equipped beforehand.
   * - Immediately triggers local save and cloud DB sync via the `'title'` event.
   *
   * @param {number} [limit=MAX_EQUIPPED_TITLES] - Target number of titles to equip.
   * @returns {number} The count of titles newly equipped (not previously equipped).
   */
  equipAll(limit = MAX_EQUIPPED_TITLES) {
    const targetCap = Math.min(limit, MAX_EQUIPPED_TITLES);
    const sorted = [...this.unlocked]
      .map((id) => ({ id, ...TITLES[id] }))
      .filter((t) => t && t.name)
      .sort(compareTitleStrength);

    const nextIds = sorted.slice(0, targetCap).map((t) => t.id);
    const prevList = [...this.equipped];
    const prevSet = this.equipped;
    let newlyEquipped = 0;
    for (const id of nextIds) {
      if (!prevSet.has(id)) newlyEquipped++;
    }
    const changed = prevList.length !== nextIds.length || prevList.some((id, idx) => id !== nextIds[idx]);

    this.equipped = new Set(nextIds);
    if (this.selectedTitleId && !this.equipped.has(this.selectedTitleId)) {
      this.selectedTitleId = null;
    }
    if (changed) {
      this.game.clampVitals?.(); // a stronger set can still drop a title that gave Vitality
      this.game.emit('title', {});
    }
    return newlyEquipped;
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
      this.game.clampVitals?.();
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

  // ── Command Authority (King / Hero) ────────────────────────────────────────

  /**
   * Checks whether the player currently has an **equipped** title granting `kind` command authority.
   *
   * How: Scans `this.equipped` for any title whose `authority` matches `kind` or `'both'`.
   * Why: Makes equipping royal (`King`, `High King`, `Emperor`) or heroic (`Hero`, `Grand Hero`,
   * `Living Legend`, `Savior of Emberglade`) titles an active gameplay choice that unlocks command
   * powers in the live world.
   * Benefits:
   * - Clean O(equipped) check with zero cached drift when equipping/unequipping titles.
   *
   * @param {'king'|'hero'} kind - Authority category to check.
   * @returns {boolean} True if an equipped title grants this authority.
   */
  hasAuthority(kind) {
    for (const id of this.equipped) {
      const auth = TITLES[id]?.authority;
      if (auth === kind || auth === 'both') return true;
    }
    return false;
  }

  /**
   * Checks whether the player has **unlocked** (even if not currently equipped) a title granting
   * `kind` command authority.
   *
   * How: Scans `this.unlocked` for any title with `authority === kind || authority === 'both'`.
   * Why: Lets the UI show a helpful "Equip your King/Hero title" hint rather than a locked message.
   * Benefits:
   * - Eliminates player confusion if they unlocked King/Hero but haven't equipped it yet.
   *
   * @param {'king'|'hero'} kind - Authority category to check.
   * @returns {boolean} True if any unlocked title grants this authority.
   */
  hasUnlockedAuthority(kind) {
    for (const id of this.unlocked) {
      const auth = TITLES[id]?.authority;
      if (auth === kind || auth === 'both') return true;
    }
    return false;
  }

  /**
   * Whether the player can currently command settlement NPCs (requires an equipped King-tier title).
   *
   * @returns {boolean}
   */
  canCommandNpcs() {
    return this.hasAuthority('king');
  }

  /**
   * Whether the player can currently command Mercenaries & Adventurers (requires an equipped Hero-tier title).
   *
   * @returns {boolean}
   */
  canCommandMercenaries() {
    return this.hasAuthority('hero');
  }

  /**
   * Maximum simultaneous NPCs the player can command under their equipped Royal titles.
   *
   * How: Takes the highest `npcCap` (defaulting to `4`) across all equipped `'king'` / `'both'` titles.
   * Why: Higher royal achievements (`High King`, `Emperor`, `Savior of Emberglade`) reward players
   * with a larger royal retinue (up to 6 NPCs).
   * Benefits:
   * - Scales cleanly as the player ascends from King -> High King -> Emperor.
   *
   * @returns {number} Maximum commanded NPC count (`0` when lacking King authority).
   */
  npcCommandCap() {
    let cap = 0;
    for (const id of this.equipped) {
      const def = TITLES[id];
      if (def?.authority === 'king' || def?.authority === 'both') {
        cap = Math.max(cap, def.npcCap ?? 4);
      }
    }
    return cap;
  }

  /**
   * Maximum simultaneous Mercenaries & Adventurers the player can command under equipped Hero titles.
   *
   * How: Takes the highest `allyCap` (defaulting to `3`) across all equipped `'hero'` / `'both'` titles.
   * Why: Higher heroic achievements (`Grand Hero`, `Living Legend`, `Emperor`, `Savior of Emberglade`)
   * expand the Hero's warband from 3 up to 5 elite fighters.
   * Benefits:
   * - Tangible progression payoff for climbing from Hero -> Grand Hero -> Living Legend.
   *
   * @returns {number} Maximum commanded Mercenary/Adventurer count (`0` when lacking Hero authority).
   */
  allyCommandCap() {
    let cap = 0;
    for (const id of this.equipped) {
      const def = TITLES[id];
      if (def?.authority === 'hero' || def?.authority === 'both') {
        cap = Math.max(cap, def.allyCap ?? 3);
      }
    }
    return cap;
  }

  /**
   * Checks whether any currently equipped title radiates a Rare-and-below monster repel aura.
   *
   * How: Iterates `this.equipped` and returns `true` as soon as a title with `repelRare: true` is found.
   * Why: Enables `FearAura` to repel Rare and Common monsters regardless of level when prestigious titles are equipped.
   * Benefits:
   * - Equipping Hero, King, Seal-Bearer, Dragon Lord, Titan Breaker, or Emperor immediately protects the player from lesser ambushes.
   *
   * @returns {boolean} True when at least one equipped title repels Rare & Common monsters.
   */
  repelsRare() {
    for (const id of this.equipped) {
      if (TITLES[id]?.repelRare) return true;
    }
    return false;
  }

  /**
   * Lists the display names of all equipped titles currently granting Rare-and-below monster repel.
   *
   * How: Filters `this.equipped` for entries with `TITLES[id]?.repelRare` and maps to their `.name`.
   * Why: Lets HUD/aura tooltips and tests explain *which* title is driving the repel aura.
   * Benefits:
   * - Transparent player feedback without duplicating title lookup logic.
   *
   * @returns {string[]} Equipped Rare-repelling title names.
   */
  repelTitleNames() {
    const names = [];
    for (const id of this.equipped) {
      if (TITLES[id]?.repelRare) names.push(TITLES[id].name);
    }
    return names;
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
      .sort(compareTitleStrength);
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
      .sort(compareTitleStrength);
  }

  /**
   * Complete catalogue of all 500+ titles with unlocked and equipped state,
   * sorted with equipped first (in the player's saved order — strongest-to-lowest after `equipAll`),
   * then unlocked strongest-first, then locked strongest-first.
   *
   * @returns {Array<{ id: string, unlocked: boolean, equipped: boolean, ...TitleDef }>}
   */
  catalogueList() {
    // the equipped ones come first, in the player's own order (see move / equipAll); the rest strongest first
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
        return compareTitleStrength(a, b);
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
  const mercKills = game.mercenaries?.kills ?? 0;
  const mercUnique = game.mercenaries?.defeated?.size ?? 0;
  const guildHunterKills = game.mercenaries?.guildKills ?? 0;
  const guildRankIdx = rankIndex(guildRank);
  const keepersRestored = Math.max(game.encounters?.restored?.size ?? 0, game.gen?.restored?.size ?? 0);
  const sealsTaken = game.twelve?.taken?.length ?? 0;
  const twelveDone = !!game.twelve?.done;
  const storyDone = !!game.story?.done;
  const villagerJobs = game.quests?.total ?? 0;
  const elderChains = Object.values(game.quests?.chains ?? {}).reduce((a, b) => a + b, 0);
  const totalQuests = questsDone + villagerJobs;
  const npcCommands = game.command?.stats?.npcCommands ?? 0;
  const allyCommands = game.command?.stats?.allyCommands ?? 0;
  const alliesRecruited = game.command?.stats?.alliesRecruited ?? 0;
  const legendaryKills = game.questlines?.counts?.['slay:legendary'] ?? 0;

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
      case 'mercenary_kills':
        met = mercKills >= rule.count;
        break;
      case 'mercenary_unique':
        met = mercUnique >= rule.count;
        break;
      case 'guild_hunter_kills':
        met = guildHunterKills >= rule.count;
        break;
      case 'story_done':
        met = storyDone;
        break;
      case 'twelve_done':
        met = twelveDone || sealsTaken >= 12;
        break;
      case 'questline_done': {
        const ql = game.questlines;
        const stage = ql?.stage?.[rule.questline] ?? 0;
        met = stage >= 6 || (rule.orBound && !!game.finale?.bound); // Savior of Emberglade: or bind the Titan (finale.js)
        break;
      }
      case 'adventurer_milestone':
        met = guildRankIdx >= rankIndex('E') || questsDone >= 5;
        break;
      case 'baron_milestone':
        met = keepersRestored >= 1 && (elderChains >= 1 || villagerJobs >= 5);
        break;
      case 'protector_milestone':
        met = npcCommands >= 1 || villagerJobs >= 10;
        break;
      case 'champion_milestone':
        met = guildRankIdx >= rankIndex('C') && (mercKills >= 3 || legendaryKills >= 1);
        break;
      case 'lord_milestone':
        met = keepersRestored >= 3 && level >= 50;
        break;
      case 'commander_milestone':
        met = alliesRecruited >= 1 || allyCommands >= 1;
        break;
      case 'hero_milestone':
        met = sealsTaken >= 3 || guildRankIdx >= rankIndex('A') || mercKills >= 5;
        break;
      case 'king_milestone':
        met = keepersRestored >= 6 && totalQuests >= 25;
        break;
      case 'grand_hero_milestone':
        met = t.has('title_hero') && (sealsTaken >= 6 || mercKills >= 15);
        break;
      case 'high_king_milestone':
        met = t.has('title_king') && (keepersRestored >= 12 || level >= 250);
        break;
      case 'legend_milestone':
        met = guildRankIdx >= rankIndex('S') && totalSlain >= 500;
        break;
      case 'emperor_milestone':
        met = t.has('title_king') && t.has('title_hero') && (twelveDone || sealsTaken >= 12);
        break;
      case 'fortresses_liberated':
        met = (game.worldStory?.liberated?.size ?? 0) >= rule.count;
        break;
      case 'merc_story_milestone': {
        const ws = game.worldStory;
        const mercDone = ws ? ws.quests.filter((q) => q.isMerc && ws.completed.has(q.id)).length : 0;
        met = mercDone >= rule.quests && (ws?.liberated?.size ?? 0) >= rule.fortresses;
        break;
      }
      case 'world_story_count':
        met = (game.worldStory?.completed?.size ?? 0) >= rule.count;
        break;
      case 'hesper_archon_milestone':
        met = (game.worldStory?.completed?.size ?? 0) >= rule.quests && (game.worldStory?.liberated?.size ?? 0) >= rule.fortresses;
        break;
    }

    if (met) t.unlock(rule.id);
  }
}
