// Levels, stat points and the skill tree. Pure rules: the Game asks this what the player's bonuses are.
import { NODE, NODES, EX_ARTS, RANK_ARTS, QUEST_ARTS, MOD_LIMITS, EX_LIMITS, SKILL_SLOTS } from './skilltree.js';
const GUILD_RANK_ORDER = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'EX'];
import { LEVEL_XP, mightAt } from '../creatures/mythics.js';
export { BRANCHES, NODES as SKILLS, SKILL_SLOTS } from './skilltree.js';

export const MAX_LEVEL = 1000;

// The eight stats, what a point is worth and how many points each can hold. A stat point comes with
// every level; the caps add up to far more than a character ever has, so a build has to choose.
// Every point spent, on whichever stat, also adds HEALTH_PER_POINT max health; a point in Vitality adds
// VITALITY_HEALTH in all.
export const HEALTH_PER_POINT = 1;
export const VITALITY_HEALTH = 5;
export const STATS = {
  vitality: { name: 'Vitality', text: `+${VITALITY_HEALTH} max health per point`, cap: 300 },
  endurance: { name: 'Endurance', text: '+1 max energy per point', cap: 200 },
  hardiness: { name: 'Hardiness', text: 'Hunger and thirst come 2% slower per point', cap: 30 },
  strength: { name: 'Strength', text: '+4% damage per point', cap: 300 },
  agility: { name: 'Agility', text: '+0.25% chance to dodge per point', cap: 60 },
  fortitude: { name: 'Fortitude', text: '0.2% less damage from every blow per point', cap: 200 },
  spirit: { name: 'Spirit', text: '+2 max mana and +1% skill power per point', cap: 300 },
  precision: { name: 'Precision', text: '+0.25% critical chance per point', cap: 200 },
};
export const STAT_CAP = 300; // the most any one stat holds before Limit break

/**
 * Experience awarded per recorded game action, matched on the start of the event key.
 *
 * How: Pairs event prefixes with balanced base XP values. Early gathering (`collect:`),
 * crafting (`craft:`), and base goal ticks (`goal`) stay modest so the opening 3 goals do not
 * skip the early levels, while hunting (`hunt`), night combat (`kill`), and goal-specific
 * `reward.xp` payouts scale smoothly alongside Hesper's Prologue.
 * Why: Previously a flat `25` XP per goal pushed players to Level 5 in 90 seconds from picking
 * sticks and stones, while fighting a gloomling at night paid only `8` XP.
 * Benefits:
 * - Aligns Level 2 (stats), Level 3 (Journal), Level 5 (Skills), and Level 7 (Mercenaries) with
 *   natural gameplay milestones across Days 1–3.
 * - Makes early combat and hunting meaningfully rewarding compared to raw stick gathering.
 */
const XP = [
  ['keeper:restore', 120], ['keeper:found', 25], ['hoard', 25], ['goal', 4], ['kill', 12], ['dig', 0], ['sleep', 4], ['hunt', 4],
  ['craft:', 0], ['enhance', 8], ['trade', 0], ['plant', 0], ['place:', 0], ['collect:', 0], ['water', 0],
];
export const xpFor = (key) => XP.find(([start]) => key.startsWith(start))?.[1] ?? 0;

// What bringing down a creature is worth, by its tier. A creature with a level of its own (the country
// creatures, the denizens and the Behemoth) is worth what its level is (see mightAt in mythics.js).
export const KILL_XP = { common: 12, uncommon: 18, rare: 26, unique: 400, divine: 800, secret: 1500, legendary: 4000, mythical: 25000, abomination: 40000, absolute: 60000 };
export const killXp = (kind, tier) => LEVEL_XP[kind] ?? KILL_XP[tier] ?? KILL_XP.common;

// A creature above its own level pays this share of the experience of the level it came at (mightAt in
// mythics.js; see killEnemy in game.js), and a great creature (Legendary and up) GREAT_KILL_XP times its worth.
export const LEVELLED_KILL_SHARE = 0.45;
export const GREAT_KILL_XP = 3;

// The flat climb used by mercenaries so companions keep a steady pace from level 1 to 1000.
export const flatXpToNext = (level) => (level < 100 ? 20 + level * 10 : 1020 + (level - 100) * 3);

// Target same-level regular kills per level, rising smoothly from early game through level 1000.
export const KILLS_AT_1 = 4.5, KILLS_AT_100 = 16, KILLS_AT_TOP = 36;
const MIDGAME_LEVEL = 300;
const ENDGAME_LEVEL = 600;

/** Add the slope increases at the two boundaries to the initial slope of 2. */
const killCurveWeight = (level) => (
  2 * (level - 100) + 3 * Math.max(0, level - MIDGAME_LEVEL) + 4 * Math.max(0, level - ENDGAME_LEVEL)
);
const TOTAL_KILL_CURVE_WEIGHT = killCurveWeight(MAX_LEVEL);

/**
 * Computes the target number of same-level regular mob kills required for a level-up.
 *
 * How: Use the early power curve through level 100. Then increase the target at relative rates of
 * 2, 5 and 9, with slope changes at levels 300 and 600.
 * Why: Give the later levels a steeper climb while keeping early game pacing.
 * Benefits: The target rises at both boundaries and reaches 36 at level 1000.
 *
 * @param {number} level - Current character level (1–1000).
 * @returns {number} Target same-level kills needed for the next level.
 */
export const killsPerLevel = (level) => {
  if (level <= 1) return KILLS_AT_1;
  if (level < 100) return KILLS_AT_1 + (KILLS_AT_100 - KILLS_AT_1) * ((level - 1) / 99) ** 0.45;
  return KILLS_AT_100 + (KILLS_AT_TOP - KILLS_AT_100) * killCurveWeight(level) / TOTAL_KILL_CURVE_WEIGHT;
};

/**
 * Experience points required to advance from `level` to `level + 1`.
 *
 * How: Anchors level 1 at 45 XP for prologue pacing, then multiplies `LEVELLED_KILL_SHARE *
 * mightAt(level).xp * killsPerLevel(level)`, rounded to 5 XP below level 10 or 10 XP from level 10
 * upward, floored at `flatXpToNext(level)`.
 * Why: Ties level-up requirements directly to mob kill XP across all 1000 levels so neither mid-game
 * regular mobs nor high-tier bosses grant unintended multi-level jumps per kill.
 * Benefits:
 * - The XP requirement increases at every level from level 1 through level 999.
 * - Self-balances guild, village, dungeon, and story XP rewards that scale as shares of `xpToNext`.
 *
 * @param {number} level - Current character level (1–1000).
 * @returns {number} XP needed to reach the next level.
 */
export const xpToNext = (level) => {
  if (level <= 1) return 45;
  const step = level < 10 ? 5 : 10;
  const byKills = Math.round((LEVELLED_KILL_SHARE * mightAt(level).xp * killsPerLevel(level)) / step) * step;
  return Math.max(flatXpToNext(level), byKills);
};

// The modifiers the tree's ranks (and an active's buffs) add up: every key starts at nothing.
export const emptyMods = () => ({});
// lifted: Limitless (an EX art) is held, and the higher EX_LIMITS apply instead.
export const limitMod = (key, value, lifted = false) => {
  const limits = lifted ? EX_LIMITS : MOD_LIMITS;
  return key in limits ? Math.min(limits[key], value) : value;
};

export class Progress {
  // arts: the EX arts are held from the start (a save at guild rank EX), so that the stat caps Limitless
  // raises are in force before the saved stats are held to them.
  constructor(saved = {}, { arts = false, guildRank = null, dev = false } = {}) {
    this.dev = !!dev;
    this.level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(saved.level ?? 1) || 1));
    this.xp = Math.max(0, saved.xp ?? 0);
    // ranks held: a save from before ranks lists the ids it has, each at rank one
    this.ranks = new Map();
    const skills = saved.skills;
    if (Array.isArray(skills)) for (const id of skills) if (NODE[id]) this.ranks.set(id, 1);
    if (skills && !Array.isArray(skills) && typeof skills === 'object') {
      for (const [id, r] of Object.entries(skills)) if (NODE[id] && r >= 1) this.ranks.set(id, Math.min(NODE[id].ranks, Math.floor(r)));
    }
    this._mods = null;
    this.guildRank = GUILD_RANK_ORDER.includes(guildRank) ? guildRank : (arts ? 'EX' : 'F');
    this.arts = !!arts || this.guildRank === 'EX' || this.dev; // EX arts are held at rank EX or exposed in dev mode
    // Questline-unlocked Relic Arts (synced by Questlines, also accepted from saved state)
    this.questArts = new Set(Array.isArray(saved.questArts) ? saved.questArts.filter((id) => NODE[id]?.questArt) : []);
    // Questline-unlocked Will & Anime Invocations (preserves any Invocation already learned in legacy saves)
    this.unlockedInvocations = new Set(Array.isArray(saved.unlockedInvocations) ? saved.unlockedInvocations.filter((id) => NODE[id]?.invocationQuest) : []);
    for (const id of this.ranks.keys()) if (NODE[id]?.invocationQuest) this.unlockedInvocations.add(id);
    this.hakiMastery = Math.max(0, Math.min(NODE.conquerors_haki.ranks, Math.floor(saved.hakiMastery ?? this.ranks.get('conquerors_haki') ?? 0)));
    // stat points a class starts with, on top of the one earned at every level
    this.bonus = Math.max(0, Math.min(10, Math.floor(saved.bonus ?? 0)));
    // permanent bonus stat & skill points earned from Progression Questlines
    this.questStatPoints = Math.max(0, Math.floor(saved.questStatPoints ?? 0));
    this.questSkillPoints = Math.max(0, Math.floor(saved.questSkillPoints ?? 0));
    this.fearAuraUnlocked = !!saved.fearAuraUnlocked;
    this.pity = {
      weapon: Math.max(0, Math.floor(saved.pity?.weapon ?? 0)),
      armor: saved.pity?.armor && typeof saved.pity.armor === 'object' ? { ...saved.pity.armor } : {},
    };
    this.stats = Object.fromEntries(Object.keys(STATS).map((id) => [id, Math.max(0, Math.min(this.cap(id), Math.floor(saved.stats?.[id] ?? 0)))]));
    // the skill bar: the actives on its nine keys (a save from before has six, and the rest start empty)
    this.bar = Array.from({ length: SKILL_SLOTS }, (_, i) => {
      const id = saved.bar?.[i];
      return NODE[id]?.active && (this.ranks.has(id) || NODE[id].granted) ? id : null;
    });
  }

  toJSON() {
    return {
      level: this.level, xp: this.xp, stats: this.stats, skills: Object.fromEntries(this.ranks),
      bonus: this.bonus, questStatPoints: this.questStatPoints, questSkillPoints: this.questSkillPoints,
      fearAuraUnlocked: this.fearAuraUnlocked, pity: this.pity,
      questArts: [...this.questArts], unlockedInvocations: [...this.unlockedInvocations], hakiMastery: this.hakiMastery, bar: this.bar,
    };
  }

  /**
   * Unlocks the passive Fear Aura after completing its qualifying combat quest.
   *
   * How: Sets `this.fearAuraUnlocked = true` idempotently and returns `true` only on the first unlock.
   * Why: Prevents low-level monsters from vanishing on Day 2 before the player earns presence deterrence.
   * Benefits:
   * - Persists cleanly via `toJSON()` across local and cloud saves.
   *
   * @returns {boolean} True if Fear Aura was newly unlocked.
   */
  unlockFearAura() {
    if (this.fearAuraUnlocked) return false;
    this.fearAuraUnlocked = true;
    return true;
  }

  // ---- the tree ----
  hasGuildRank(needRank = 'EX') {
    return this.dev || GUILD_RANK_ORDER.indexOf(this.guildRank) >= GUILD_RANK_ORDER.indexOf(needRank);
  }

  /**
   * Synchronizes the set of Relic Arts unlocked via Progression Questlines.
   *
   * How: Replaces `this.questArts` with valid `NODE[id]?.questArt` entries and invalidates cached `_mods`.
   * Why: Keeps passive Relic Art modifiers and active skill eligibility automatically up-to-date without
   * mutating skill points or spent ranks.
   * Benefits:
   * - Clean one-way sync from `Questlines` into `Progress`.
   *
   * @param {Iterable<string>} ids - Unlocked quest art ids.
   */
  setQuestArts(ids) {
    this.questArts = new Set([...(ids ?? [])].filter((id) => NODE[id]?.questArt));
    this._mods = null;
  }

  /**
   * Synchronizes questline-unlocked Invocations (Will & sovereign anime arts) and grants Rank 1 free.
   *
   * How: Replaces `this.unlockedInvocations` with valid `NODE[id]?.invocationQuest` entries, ensures
   * each unlocked Invocation holds at least Rank 1 in `this.ranks`, and invalidates cached `_mods`.
   * Why: Makes Will and sovereign anime Invocations earned directly through the Path of the Kindled Will
   * questline while still allowing players to spend skill points to rank them further.
   * Benefits:
   * - Unlocked Invocations become immediately castable at Rank 1 without charging extra skill points.
   * - Preserves higher ranks already invested by the player.
   *
   * @param {Iterable<string>} ids - Unlocked invocation node ids.
   * @returns {void}
   */
  setUnlockedInvocations(ids) {
    const prev = this.unlockedInvocations;
    this.unlockedInvocations = new Set([...(ids ?? [])].filter((id) => NODE[id]?.invocationQuest));
    for (const id of prev) if (this.ranks.has(id)) this.unlockedInvocations.add(id);
    for (const id of this.unlockedInvocations) {
      if (!this.ranks.has(id)) this.ranks.set(id, 1);
    }
    if (this.unlockedInvocations.has('conquerors_haki')) this.unlockFearAura();
    this._mods = null;
  }

  /** Raises Conqueror's Will to the highest quest-earned mastery stage without charging points. */
  setHakiMastery(rank) {
    const node = NODE.conquerors_haki;
    const next = Math.max(0, Math.min(node?.ranks ?? 0, Math.floor(rank ?? 0)));
    if (!next || !node) return;
    this.unlockedInvocations.add('conquerors_haki');
    this.hakiMastery = Math.max(this.hakiMastery, next);
    this.ranks.set('conquerors_haki', Math.max(this.rank('conquerors_haki'), next));
    this.unlockFearAura();
    this._mods = null;
    this.toBar('conquerors_haki');
  }

  /**
   * Adds permanent bonus stat points awarded by Progression Questlines.
   *
   * @param {number} n - Positive integer stat points to award.
   */
  addBonusStats(n) {
    if (Number.isFinite(n) && n > 0) this.questStatPoints += Math.floor(n);
  }

  /**
   * Adds permanent bonus skill points awarded by Progression Questlines.
   *
   * @param {number} n - Positive integer skill points to award.
   */
  addBonusSkills(n) {
    if (Number.isFinite(n) && n > 0) this.questSkillPoints += Math.floor(n);
  }

  rank(id) {
    if (NODE[id]?.questArt) return this.questArts.has(id) ? NODE[id].ranks : 0;
    if (NODE[id]?.granted) return this.hasGuildRank(NODE[id].grantedRank ?? 'EX') ? NODE[id].ranks : 0;
    return this.ranks.get(id) ?? 0;
  }
  has(id) { return this.rank(id) > 0; }

  // The S, SS, SSS, and EX arts come with the guild's higher ranks. The Guild says when; they are never saved here.
  grant(rankOrOn) {
    const nextRank = typeof rankOrOn === 'string' && GUILD_RANK_ORDER.includes(rankOrOn) ? rankOrOn : (rankOrOn ? 'EX' : 'F');
    const nextArts = nextRank === 'EX' || this.dev;
    if (this.guildRank === nextRank && this.arts === nextArts) return;
    this.guildRank = nextRank;
    this.arts = nextArts;
    this._mods = null;
  }

  // Everything the ranks held add up to, by modifier, before limits (see mod).
  get mods() {
    if (!this._mods) {
      const total = {};
      for (const [id, r] of this.ranks) for (const [k, v] of Object.entries(NODE[id].mods)) total[k] = (total[k] ?? 0) + v * r;
      for (const art of [...EX_ARTS, ...RANK_ARTS]) {
        if (this.hasGuildRank(art.grantedRank ?? 'EX')) {
          for (const [k, v] of Object.entries(art.mods)) total[k] = (total[k] ?? 0) + v;
        }
      }
      for (const art of QUEST_ARTS) {
        if (this.questArts.has(art.id)) {
          for (const [k, v] of Object.entries(art.mods)) total[k] = (total[k] ?? 0) + v;
        }
      }
      this._mods = total;
    }
    return this._mods;
  }

  get lifted() { return !!this.mods.limitless; }
  mod(key) { return limitMod(key, this.mods[key] ?? 0, this.lifted); }

  get spentSkill() {
    let sum = 0;
    for (const [id, r] of this.ranks) {
      const node = NODE[id];
      const free = id === 'conquerors_haki' ? this.hakiMastery : node?.invocationQuest && this.unlockedInvocations.has(id) ? 1 : 0;
      sum += node.cost * Math.max(0, r - free);
    }
    return sum;
  }
  get skillPoints() { return this.level + this.questSkillPoints - this.spentSkill; }

  // The tier below in the same branch has at least one rank learned (tier I needs nothing).
  opened(id) {
    const node = NODE[id];
    const grandfathered = !!node?.invocationQuest && this.unlockedInvocations.has(id) && this.rank(id) > 0;
    return !!node && (grandfathered || this.level >= node.level) && (node.tier === 0 || NODES.some((n) => n.branch === node.branch && n.tier === node.tier - 1 && this.has(n.id)));
  }

  // Why a node cannot take another rank now, or '' when it can.
  blocker(id) {
    const node = NODE[id];
    if (!node) return 'Unknown';
    if (node.questArt) return this.questArts.has(id) ? 'Unlocked' : `Unlock via ${node.questPath ?? 'Progression Paths'}`;
    if (node.granted) {
      const need = node.grantedRank ?? 'EX';
      return this.hasGuildRank(need) ? 'Granted' : `Granted at guild rank ${need}`;
    }
    if (node.invocationQuest && !this.unlockedInvocations.has(id) && !this.dev) {
      return `Unlock via ${node.questPath ?? 'Path of the Kindled Will'}`;
    }
    if (id === 'conquerors_haki' && !this.dev && this.rank(id) < node.ranks) {
      return `Train with Master Kaien to unlock Will Stage ${this.rank(id) + 1}`;
    }
    if (this.rank(id) >= node.ranks) return 'Mastered';
    const grandfathered = node.invocationQuest && this.unlockedInvocations.has(id) && this.rank(id) > 0;
    if (!grandfathered && this.level < node.level) return `Opens at level ${node.level}`;
    if (!this.opened(id)) return 'Learn a skill in the tier below';
    if (this.skillPoints < node.cost) return `Needs ${node.cost} point${node.cost === 1 ? '' : 's'}`;
    return '';
  }

  // Dev arena: a skill at its top rank whatever unlocks it (tree, questline, guild rank, Haki training).
  master(id) {
    const node = NODE[id];
    if (!node) return false;
    if (node.questArt) this.questArts.add(id);
    else if (node.granted) {
      if (!this.hasGuildRank(node.grantedRank ?? 'EX')) this.grant('EX');
    } else {
      this.ranks.set(id, node.ranks ?? 1);
      if (node.invocationQuest) this.unlockedInvocations.add(id);
      if (id === 'conquerors_haki') {
        this.hakiMastery = node.ranks;
        this.unlockFearAura();
      }
    }
    this._mods = null;
    return true;
  }

  canLearn(id) { return !this.blocker(id); }

  learn(id) {
    if (!this.canLearn(id)) return false;
    const first = !this.has(id);
    this.ranks.set(id, this.rank(id) + 1);
    this._mods = null;
    if (first) this.toBar(id);
    return true;
  }

  // A new active goes on the first free key of the skill bar, if there is one.
  toBar(id) {
    if (!NODE[id]?.active || this.bar.includes(id)) return;
    const free = this.bar.indexOf(null);
    if (free >= 0) this.bar[free] = id;
  }

  /**
   * Assigns a learned active skill to a skill bar slot (swapping with its prior slot if already
   * equipped elsewhere), or clears the slot when `id` is `null`.
   *
   * How: Validates slot bounds, clears directly on `null`, or confirms the skill is an unlocked
   * active before placing it in `this.bar[slot]` and moving any displaced skill into the old slot.
   * Why: Provides an atomic, duplicate-free primitive for binding skills to the 9 action keys.
   * Benefits:
   * - Guarantees a skill can never occupy two slots simultaneously.
   * - Supports direct slot selection, picker assignment, and drag-and-drop workflows cleanly.
   *
   * @param {number} slot - Zero-based skill bar index (`0` to `SKILL_SLOTS - 1`).
   * @param {string|null} id - Learned active skill id, or `null` to clear the slot.
   * @returns {boolean} True when the slot assignment was accepted.
   */
  assign(slot, id) {
    if (!(slot >= 0 && slot < SKILL_SLOTS)) return false;
    if (id === null) {
      if (this.bar[slot] === null) return false;
      this.bar[slot] = null;
      return true;
    }
    if (!NODE[id]?.active || !this.has(id)) return false;
    const was = this.bar.indexOf(id);
    if (was === slot) return false;
    if (was >= 0) this.bar[was] = this.bar[slot];
    this.bar[slot] = id;
    return true;
  }

  /**
   * Swaps the contents of two skill bar slots (including moving a skill into an empty slot).
   *
   * How: Validates both zero-based indices, exits early on identical slots or two empty slots,
   * and exchanges `this.bar[fromSlot]` with `this.bar[toSlot]`.
   * Why: Enables effortless drag-and-drop reordering and ◀/▶ slot nudging without losing skills
   * when the destination slot is empty.
   * Benefits:
   * - Allows rearranging the 9-key bar in a single gesture or click.
   * - Avoids no-op state updates and unnecessary cloud saves when nothing changed.
   *
   * @param {number} fromSlot - Source zero-based slot index.
   * @param {number} toSlot - Target zero-based slot index.
   * @returns {boolean} True if the bar arrangement changed.
   */
  swapSlots(fromSlot, toSlot) {
    if (!(fromSlot >= 0 && fromSlot < SKILL_SLOTS) || !(toSlot >= 0 && toSlot < SKILL_SLOTS)) return false;
    if (fromSlot === toSlot) return false;
    if (this.bar[fromSlot] === null && this.bar[toSlot] === null) return false;
    const tmp = this.bar[fromSlot];
    this.bar[fromSlot] = this.bar[toSlot];
    this.bar[toSlot] = tmp;
    return true;
  }

  /**
   * Returns all currently learned or unlocked active skill nodes across every tree branch and art
   * category (regular branches, Invocations, Relic Arts, Rank Arts, and EX Arts).
   *
   * How: Filters `Object.values(NODE)` to entries with `.active` where `this.has(node.id)` is true,
   * then sorts alphabetically by skill name within branch order for predictable browsing.
   * Why: Previously players had to hunt through 12 separate tabs just to find their learned actives
   * to put on the skill bar.
   * Benefits:
   * - Powers the unified Quick Skill Picker so any learned skill can be assigned in 1–2 clicks.
   * - Automatically includes new arts (EX, Rank, Relic, Invocations) with zero manual maintenance.
   *
   * @returns {Array<Object>} List of unlocked active skill node definitions.
   */
  learnedActives() {
    return Object.values(NODE)
      .filter((n) => n?.active && this.has(n.id))
      .sort((a, b) => a.branch.localeCompare(b.branch) || a.name.localeCompare(b.name));
  }

  /**
   * Automatically fills empty skill bar slots with currently unassigned learned active skills.
   *
   * How: Finds all learned actives not already present in `this.bar`, then inserts them into empty
   * (`null`) slots in order without disturbing already-assigned slots.
   * Why: Lets players populate a fresh or partially empty bar in one click instead of assigning
   * skills one-by-one across multiple branches.
   * Benefits:
   * - Non-destructive: preserves existing manual slot placements.
   * - Returns the exact count of newly filled slots for clear UI feedback and sync triggering.
   *
   * @returns {number} Number of empty slots that were filled.
   */
  autoFillBar() {
    const equipped = new Set(this.bar.filter(Boolean));
    const available = this.learnedActives().filter((n) => !equipped.has(n.id));
    let filled = 0;
    for (let i = 0; i < SKILL_SLOTS && available.length > 0; i++) {
      if (this.bar[i] !== null) continue;
      this.bar[i] = available.shift().id;
      filled++;
    }
    return filled;
  }

  /**
   * Clears all occupied slots on the 9-key skill bar.
   *
   * How: Checks if any slot is occupied, replaces all entries in `this.bar` with `null`, and
   * returns the count of cleared slots.
   * Why: Gives players a quick clean slate when rebuilding their combat rotation.
   * Benefits:
   * - Eliminates clicking `×` up to nine separate times.
   * - Emits zero redundant updates when the bar is already empty.
   *
   * @returns {number} Number of skills removed from the bar.
   */
  clearBar() {
    let cleared = 0;
    for (let i = 0; i < SKILL_SLOTS; i++) {
      if (this.bar[i] !== null) {
        this.bar[i] = null;
        cleared++;
      }
    }
    return cleared;
  }

  // Forget every skill and take back the points; the skill bar keeps only the EX arts on it. Stats above
  // the caps the tree gave come back as stat points.
  reset() {
    this.ranks.clear();
    for (const id of this.unlockedInvocations) if (NODE[id]?.invocationQuest) this.ranks.set(id, id === 'conquerors_haki' ? Math.max(1, this.hakiMastery) : 1);
    this._mods = null;
    this.bar.forEach((id, i) => { if (!NODE[id]?.granted && !(NODE[id]?.invocationQuest && this.unlockedInvocations.has(id))) this.bar[i] = null; });
    for (const id of Object.keys(this.stats)) this.stats[id] = Math.min(this.stats[id], this.cap(id));
    // the points Transcend gave go too: take them back from the fullest stats
    while (this.statPoints < 0) {
      const [top] = Object.entries(this.stats).sort((a, b) => b[1] - a[1])[0];
      this.stats[top]--;
    }
  }

  // ---- stats ----
  cap(id) { return (STATS[id]?.cap ?? 0) + (this.mods.statCap ?? 0); }
  get statPoints() { return this.level - 1 + this.bonus + this.questStatPoints + (this.mods.statPoints ?? 0) - Object.values(this.stats).reduce((a, b) => a + b, 0); }

  raise(stat) {
    if (!(stat in this.stats) || this.statPoints < 1 || this.stats[stat] >= this.cap(stat)) return false;
    this.stats[stat]++;
    return true;
  }

  // Returns how many levels were gained.
  addXp(n) {
    if (this.level >= MAX_LEVEL || n <= 0) return 0;
    this.xp += n;
    let gained = 0;
    while (this.level < MAX_LEVEL && this.xp >= xpToNext(this.level)) {
      this.xp -= xpToNext(this.level);
      this.level++;
      gained++;
    }
    if (this.level >= MAX_LEVEL) this.xp = 0;
    return gained;
  }

  // ---- what the points are worth, before gear (the Game adds gear, outfits and sets) ----
  // health from the points spent: Vitality's own, and HEALTH_PER_POINT for every point in the other stats
  get pointHealth() {
    let h = 0;
    for (const [id, n] of Object.entries(this.stats)) h += n * (id === 'vitality' ? VITALITY_HEALTH : HEALTH_PER_POINT);
    return h;
  }
  get maxHealth() { return 10 + this.pointHealth; }
  get maxStamina() { return 10 + this.stats.endurance; }
  get maxMana() { return 20 + this.stats.spirit * 2; }
  get needsScale() { return 1 - this.stats.hardiness * 0.02; }
  get damageScale() { return (1 + this.stats.strength * 0.04) * (1 + this.mod('damage')); }
  get speedScale() { return 1 + this.stats.agility * 0.01; }
}
