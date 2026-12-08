/**
 * @file fear.js — The Fear Aura: a passive presence that grows with the player's level.
 *
 * What:
 *   Once the player reaches {@link FEAR_AWAKEN} their very presence becomes an aura reaching
 *   {@link FEAR_RADIUS} tiles. Every monster whose level is *below* the player's is cowed by it:
 *   - **No spawns**: lower-level monsters never appear by chance (night creatures, wanderers,
 *     roaming denizens, cave dwellers, sea snappers, mountain golems) within the aura.
 *   - **Scared off**: lower-level monsters already about turn tail and flee (they reuse the same
 *     `e.fear` flight that Conqueror's Will drives in `Game.updateEnemies`), and so drift past the
 *     despawn range and vanish.
 *   - **Defiance**: a *Unique*-tier monster (the Glasswalker, the roaming denizens) is proud. Each one
 *     rolls once to defy the aura; the closer its level to the player's, the likelier it is
 *     ({@link defyChance}). A defiant monster is not scared: it hunts the player at any hour, from
 *     further off, using the existing `e.rage` behaviour (see actives.js / RAGE_DEALS).
 *
 * How:
 *   `Game` owns one `FearAura` as `game.fear`. Ambient spawners call {@link FearAura#allowSpawn}
 *   before placing a creature, and `Game.tick` calls {@link FearAura#tick} once per frame, which
 *   pulses every {@link FEAR_PULSE} seconds over `game.enemies`.
 *
 * Why:
 *   Late-game players were constantly pestered by Lv 1 gloomlings and Lv 10 brutes that offered no
 *   challenge or reward. The aura makes progression *felt*: the weak world steps aside, while the
 *   occasional proud Unique still steps up to test the player.
 *
 * Benefits:
 *   - Fewer trivial enemies late game → less noise, better frame budget, more meaningful fights.
 *   - Zero change to scripted content: raids, quests, territories, disasters, keepers and the
 *     great tiers (Legendary and above) are never touched.
 *   - Reuses existing AI states (`fear`, `rage`), so no new renderer or AI branches are needed.
 *   - Pure helper functions ({@link cowedBy}, {@link defyChance}, {@link exemptFromFear}) are
 *     unit-testable without a running game.
 *
 * @module game/fear
 */
import { ENEMY_KINDS } from '../simulation/game.js';
import { LEGENDARY_MIN_LEVEL, isBoss, levelOf, LORE, mightAt } from '../creatures/mythics.js';
import { regionOf, clampLevelToRegion } from '../../world/geography/regions.js';

/** Player level at which the aura awakens. Below it, nothing fears the player. @type {number} */
export const FEAR_AWAKEN = 5;
/** Tiles around the player that the aura reaches. @type {number} */
export const FEAR_RADIUS = 100;
/**
 * Level proximity margin for Common monsters at mid/late levels (`playerLevel >= 20`).
 * Common creatures within this many levels below the player are considered near-level peers
 * and may still engage unless a Rare-and-below repel Title, Armor Set, or Skill is active.
 * @type {number}
 */
export const NEAR_LEVEL_BAND = 10;
/** Monster tiers repelled unconditionally by Rare-and-below repel Titles, Armor Sets, and Skills. @type {ReadonlySet<string>} */
export const RARE_OR_BELOW_TIERS = new Set(['common', 'uncommon', 'rare']);
/** Seconds between two pulses of the aura over the living creatures. @type {number} */
export const FEAR_PULSE = 0.5;
/** Seconds of flight each pulse lays on a cowed creature (refreshed while it stays in the aura). @type {number} */
export const FEAR_FLEE = 1.5;
/** Seconds of `rage` a defiant creature keeps, refreshed every pulse while it is in the aura. @type {number} */
export const DEFY_RAGE = 6;
/** Highest chance a Unique monster defies the aura (reached as its level nears the player's). @type {number} */
export const DEFY_MAX = 0.5;
/** Lowest chance a Unique monster defies the aura, however far below the player it is. @type {number} */
export const DEFY_MIN = 0.05;
/** Seconds between two "defies your aura" heralds, so a crowd of them does not spam the log. @type {number} */
const HERALD_EVERY = 20;

/**
 * The level a creature kind is reckoned at, as the journal and hover tip show it.
 *
 * @param {string} kind - An `ENEMY_KINDS` key.
 * @returns {number} Its level (1 when unknown).
 */
export const kindLevel = (kind) => levelOf(kind, ENEMY_KINDS[kind]?.tier);

/** Keep Common through Unique levels inside the home region's band. */
export function regionCreatureLevel(kind, region, level = null) {
  const tier = ENEMY_KINDS[kind]?.tier ?? 'common';
  return ['common', 'uncommon', 'rare', 'unique'].includes(tier)
    ? clampLevelToRegion(region, level ?? kindLevel(kind))
    : level;
}

/**
 * Resolves the effective combat level of a live enemy instance.
 *
 * How: Prefers `e.dungeon.level` (for scaled dungeon chamber guardians) or an explicit `e.level`,
 * falling back to `kindLevel(e.kind)`.
 * Why: Dungeon common/rare enemies can be scaled to Lv 100+ even though their base kind is Lv 1;
 * checking their real combat level keeps near-level common fights working accurately.
 * Benefits:
 * - Single source of truth for live-enemy level checks across `FearAura` and `Game.updateEnemies`.
 *
 * @param {Object|null} e - An entry of `game.enemies`.
 * @returns {number} Effective combat level of `e`.
 */
export const enemyLevel = (e) => e?.dungeon?.level ?? e?.level ?? kindLevel(e?.kind);

/**
 * Checks whether a creature tier is Rare or below (`'common'` or `'rare'`).
 *
 * How: Membership test against {@link RARE_OR_BELOW_TIERS}.
 * Why: Shared predicate for Titles, Armor Sets, and Skills that repel Rare monsters and below.
 * Benefits:
 * - Prevents tier-string drift between `fear.js`, `titles.js`, `armour.js`, and `skilltree.js`.
 *
 * @param {string|undefined} tier - Creature tier id.
 * @returns {boolean} True for `'common'` and `'rare'`.
 */
export const isRareOrBelow = (tier) => RARE_OR_BELOW_TIERS.has(tier);

/**
 * Is this creature kind cowed by a player of this level and repel loadout?
 *
 * How:
 *   1. Great tiers (`legendary` and above) are never cowed.
 *   2. When `repelRare` is active (from an equipped Title, complete Armor Set, or learned Skill),
 *      every `common` and `rare` monster is unconditionally cowed regardless of its level.
 *   3. Otherwise, the passive Fear Aura must be awake (`playerLevel >= FEAR_AWAKEN`).
 *   4. At `playerLevel >= 20`, a `common` monster whose effective level is within
 *      {@link NEAR_LEVEL_BAND} levels of the player (`lv >= playerLevel - NEAR_LEVEL_BAND`) is
 *      treated as a near-level peer and may still engage unless `repelRare` is active.
 *   5. Any other non-great creature strictly below `playerLevel` (such as a Lv 1 Common against
 *      a Lv 105 player) is cowed and flees.
 * Why: One unified rule shared by the spawn gate, per-pulse sweep, and frame-0 aggro guard so
 * weaker monsters (e.g. Lv 1 Commons vs Lv 105) never attack, while near-level Commons can fight
 * unless the player equips Rare-repelling Titles, Armor Sets, or Skills.
 * Benefits:
 * - Backward-compatible with 2-argument callers (`cowedBy(kind, playerLevel)`).
 * - Pure and deterministic for headless Vitest testing.
 *
 * @param {string} kind - An `ENEMY_KINDS` key.
 * @param {number} playerLevel - The player's level.
 * @param {{ enemyLevel?: number, repelRare?: boolean }} [opts={}] - Optional live-enemy level and Rare-repel flag.
 * @returns {boolean} True when the creature fears / is repelled by the player.
 */
export function cowedBy(kind, playerLevel, opts = {}) {
  const spec = ENEMY_KINDS[kind];
  if (!spec || isBoss(spec)) return false;
  if (opts.repelRare && isRareOrBelow(spec.tier)) return true;
  if (opts.fearUnlocked === false) return false;
  if (playerLevel < FEAR_AWAKEN) return false;
  const lv = opts.enemyLevel ?? kindLevel(kind);
  if (isRareOrBelow(spec.tier) && playerLevel >= 20 && lv >= playerLevel - NEAR_LEVEL_BAND) return false;
  return lv < playerLevel;
}

/**
 * Computes the strictly region-guarded combat level for any ambient wild monster spawning in `biome`.
 *
 * How: Always enforces `reg.min <= level <= reg.cap` (`REGIONS[biome]`):
 * - When `playerLevel < reg.min` (e.g., a Lv 1–50 player steps into `sand` Lv 231–310): NEVER drops
 *   to Lv 1; rolls strictly inside the lower quarter of the country (`[reg.min, min(reg.cap, reg.min + span)]`)
 *   so every monster in a Lv 250 area is genuinely Lv 231–310!
 * - When `reg.min <= playerLevel <= reg.cap`: anchors smoothly around `playerLevel` (respecting
 *   `base` for early Meadow monsters like Lv 1 gloomlings and Lv 10 brutes) while staying inside `[reg.min, reg.cap]`.
 * - When `playerLevel > reg.cap` (e.g., Lv 105 player in Lv 1–35 Meadow): clamps strictly to
 *   `[max(reg.min, reg.cap - 6), reg.cap]` so Meadow monsters never exceed Lv 35.
 * Why: Fixes the world-map mismatch where Level 1 gloomlings spawned inside Level 250+ countries
 * whenever a lower-level player visited them, and guarantees the starter country stays strictly Lv 1–35.
 * Benefits:
 * - Zero Lv 1 mobs inside Lv 231–310 (`sand`) or higher-tier countries.
 * - Zero high-level ambient mobs leaking into the Lv 1–35 Starter Country (`meadow`).
 *
 * @param {string} biome - Biome identifier (`'meadow'`, `'sand'`, `'ocean'`, etc.).
 * @param {string} kind - An `ENEMY_KINDS` key.
 * @param {number} playerLevel - Current player level.
 * @param {() => number} [roll=Math.random] - Optional RNG for deterministic tests.
 * @returns {number} Guarded combat level strictly within `[region.min, region.cap]`.
 */
export function wildSpawnLevel(biome, kind, playerLevel, roll = Math.random) {
  const base = kindLevel(kind);
  const spec = ENEMY_KINDS[kind];
  const reg = regionOf(biome);
  if (!spec) return reg.min;
  if (!isRareOrBelow(spec.tier)) {
    return clampLevelToRegion(biome, Math.max(base, reg.min));
  }
  // Under-leveled visitor in a higher country (e.g. Lv 1 player entering Lv 231–310 country):
  // NEVER spawn Lv 1 mobs — strictly guard to the country's [min, cap] band!
  if (playerLevel < reg.min) {
    const entrySpan = Math.max(6, Math.round((reg.cap - reg.min) * 0.25));
    const hi = Math.min(reg.cap, reg.min + entrySpan);
    return Math.round(reg.min + roll() * Math.max(0, hi - reg.min));
  }
  // Over-leveled player in a lower country (e.g. Lv 105 in Lv 1–35 Meadow): clamp to <= reg.cap
  if (playerLevel > reg.cap) {
    const low = Math.max(reg.min, reg.cap - 6);
    return Math.round(low + roll() * Math.max(0, reg.cap - low));
  }
  // Player is inside this country's [min, cap] band
  if (playerLevel <= base) {
    return clampLevelToRegion(biome, Math.max(reg.min, base));
  }
  const top = Math.min(reg.cap, playerLevel);
  const low = Math.max(reg.min, Math.min(top, Math.max(base, top - 6)));
  return Math.round(low + roll() * Math.max(0, top - low));
}

/**
 * Scales an enemy's level, HP, maxHp, and blow might to match `targetLevel` using `mightAt()`.
 *
 * How: Always stamps `e.level = lv` (rounded >= 1) and scales `hp`, `maxHp`, and `might` proportionally
 * from `mightAt(lv) / mightAt(baseLv)` whenever `lv !== baseLv`.
 * Why: Guarantees region-guarded spawns in higher countries (e.g., Lv 240 gloomlings in Sandy Flats)
 * carry authentic Lv 240 combat stats AND always expose their guarded `e.level` in hover tooltips.
 * Benefits:
 * - Hover tooltips (`creature-tip.js`), `FearAura`, and `Game.hurt()` all read the same guarded `e.level` / `e.might`.
 *
 * @param {Object|null} e - Spawned enemy entity.
 * @param {number} targetLevel - Target combat level.
 * @returns {Object|null} The scaled enemy entity.
 */
export function scaleEnemyToLevel(e, targetLevel) {
  if (!e || !Number.isFinite(targetLevel)) return e;
  const baseLv = kindLevel(e.kind);
  const lv = Math.max(ENEMY_KINDS[e.kind]?.tier === 'legendary' ? LEGENDARY_MIN_LEVEL : 1, Math.round(targetLevel));
  e.level = lv;
  if (lv === baseLv) return e;
  const spec = ENEMY_KINDS[e.kind];
  if (!spec) return e;
  const mBase = mightAt(baseLv);
  const mTarget = mightAt(lv);
  const hpScale = mTarget.hp / Math.max(0.05, mBase.hp);
  const hitScale = mTarget.hit / Math.max(0.5, mBase.hit);
  const scaledHp = Math.max(1, Math.round(spec.hp * hpScale));
  e.hp = scaledHp;
  e.maxHp = scaledHp;
  e.might = Number(((spec.might ?? 1) * hitScale).toFixed(2));
  return e;
}

/**
 * Is this kind proud enough to *possibly* defy the aura? Only the Unique tier.
 *
 * @param {string} kind - An `ENEMY_KINDS` key.
 * @returns {boolean} True for Unique-tier kinds.
 */
export const mayDefy = (kind) => ['unique', 'divine', 'secret'].includes(ENEMY_KINDS[kind]?.tier);

/**
 * The chance a Unique monster of this kind defies a player of this level.
 *
 * How: scales with how close the creature is to the player: `DEFY_MAX × (its level / player level)`,
 * never below `DEFY_MIN`. A Lv 32 Thornback against a Lv 40 player defies 40% of the time; against
 * a Lv 400 player, only the 5% floor.
 * Why: "some unique monsters will choose to fight" — the near-equals do, the hopelessly outclassed rarely.
 *
 * @param {string} kind - An `ENEMY_KINDS` key.
 * @param {number} playerLevel - The player's level.
 * @returns {number} A probability in [0, DEFY_MAX]; 0 when the kind cannot defy.
 */
export function defyChance(kind, playerLevel) {
  if (!mayDefy(kind) || !cowedBy(kind, playerLevel)) return 0;
  return Math.max(DEFY_MIN, Math.min(DEFY_MAX, DEFY_MAX * (kindLevel(kind) / playerLevel)));
}

/**
 * Is this living creature outside the aura's rule, whatever its level?
 *
 * Why: scripted encounters must play out as written. A raid wave that fled on sight, or a quest
 * target that never came, would break those systems.
 *
 * @param {Object} e - An entry of `game.enemies`.
 * @returns {boolean} True for quest, raid, territory, disaster, keeper and unleashed creatures.
 */
export const exemptFromFear = (e) => !!(e.quest || e.raid || e.home || e.disaster || e.keeper || e.unleashed || e.arena);

/**
 * The player's passive Fear Aura. One per `Game`, as `game.fear`.
 *
 * @example
 *   // in a spawner
 *   const gate = this.fear.allowSpawn(kind, x, z);
 *   if (!gate.ok) return null;
 *   const e = this.spawnEnemy(x, z, kind);
 *   this.fear.mark(e, gate);
 */
export class FearAura {
  /**
   * @param {import('../simulation/game.js').Game} game - The game this aura belongs to.
   * @param {() => number} [roll=Math.random] - Source of randomness (injectable for tests).
   */
  constructor(game, roll = Math.random) {
    this.game = game;
    this.roll = roll;
    this.pulse = 0;
    this.heraldWait = 0;
  }

  /** @returns {number} The player's current level. */
  get level() { return this.game.progress?.level ?? 1; }

  /**
   * Whether the player has unlocked Conqueror's Will (`conquerors_haki`).
   *
   * How: Checks whether `game.progress` holds at least Rank 1 of `conquerors_haki` or lists
   * `'conquerors_haki'` in `unlockedInvocations`.
   * Why: Passive monster-repelling Fear Aura must stay locked until Conqueror's Will opens (or
   * until the player wears a qualifying Armor Set with `repelRare`).
   * Benefits:
   * - Single source of truth tying passive presence deterrence directly to Conqueror's Will.
   *
   * @returns {boolean} True when Conqueror's Will is unlocked.
   */
  get conquerorsWillUnlocked() {
    const prog = this.game?.progress;
    if (!prog) return false;
    return (prog.rank?.('conquerors_haki') ?? 0) > 0 || !!prog.unlockedInvocations?.has?.('conquerors_haki');
  }

  /**
   * Whether the player currently wears a complete Armor Set that grants passive monster repel.
   *
   * How: Checks `(game.setPassive?.repelRare ?? 0) > 0`.
   * Why: Allows qualifying full armor sets to project the monster-repelling aura even before
   * Conqueror's Will is unlocked.
   * Benefits:
   * - Automatically turns on when all pieces are equipped and off when a piece is removed.
   *
   * @returns {boolean} True when an aura-granting armor set is complete and equipped.
   */
  get hasArmorSetAura() {
    return (this.game?.setPassive?.repelRare ?? 0) > 0;
  }

  /**
   * Whether the player has permanently unlocked passive Fear Aura via Conqueror's Will.
   *
   * How: Mirrors {@link FearAura#conquerorsWillUnlocked}.
   * Why: Keeps early-game combat active until the player unlocks Conqueror's Will (or equips an
   * aura-granting armor set).
   * Benefits:
   * - Prevents weak monsters from fleeing or failing to spawn before Conqueror's Will opens.
   *
   * @returns {boolean} True when passive Fear Aura is permanently unlocked by Conqueror's Will.
   */
  get questUnlocked() {
    return this.conquerorsWillUnlocked;
  }

  /**
   * Whether the monster-repelling Presence / Fear Aura is currently active.
   *
   * How: Active only when Conqueror's Will is unlocked OR a complete armor set with `repelRare`
   * is equipped.
   * Why: Ensures monsters still approach and fight normally until the player earns Conqueror's
   * Will or wears an armor set that carries the aura.
   * Benefits:
   * - Keeps visual aura state and monster deterrence 100% in sync.
   *
   * @returns {boolean} True when the aura is active.
   */
  get awake() { return this.conquerorsWillUnlocked || this.hasArmorSetAura; }

  /**
   * Lists active monster-repelling aura sources across Conqueror's Will and equipped Armor Sets.
   *
   * How: Checks {@link hasArmorSetAura} and {@link conquerorsWillUnlocked}. When neither is
   * active, returns an empty array so titles or early guild ranks never trigger the aura early.
   * Why: Enforces the rule that the monster-repelling aura only works after Conqueror's Will
   * unlocks or while a qualifying armor set is equipped.
   * Benefits:
   * - Clear source labels for UI and debugging.
   * - Powers both combat deterrence and the stylized anime flame aura rendering.
   *
   * @returns {string[]} Human-readable source tags (empty when the aura is inactive).
   */
  repelSources() {
    const g = this.game;
    const sources = [];
    if (this.hasArmorSetAura) {
      const full = g.setProgress?.find?.((s) => s.complete)?.name;
      sources.push(full ? `Set: ${full}` : 'Armor Set');
    }
    if (this.conquerorsWillUnlocked) {
      sources.push("Conqueror's Will");
    }
    return sources;
  }

  /**
   * Returns whether Conqueror's Will is unlocked or a qualifying Armor Set is equipped to repel
   * Rare and Common monsters.
   *
   * @returns {boolean} True when Rare-and-below repel is active.
   */
  repelsRare() {
    return this.conquerorsWillUnlocked || this.hasArmorSetAura;
  }

  /**
   * Pure visual descriptor for the player character's blazing anime flame Presence / Fear Aura.
   *
   * How: Returns `{ active: false, tier: 'none', ... }` unless {@link awake} is true (Conqueror's
   * Will unlocked or qualifying Armor Set equipped). When active, maps the player's level and
   * Conqueror's Will progression to a blazing fire palette (`color`, `accent`) and `intensity`.
   * Why: Keeps the blazing flame aura strictly gated behind Conqueror's Will or an aura-granting
   * armor set while preserving Emberglade's rules-vs-rendering split.
   * Benefits:
   * - Zero aura clutter on early-game characters before Conqueror's Will or an aura armor set.
   * - Visually escalates between base aura (`repel_rare`) and Sovereign blaze (`sovereign`).
   *
   * @returns {{ active: boolean, tier: string, color: number, accent: number, intensity: number, repelsRare: boolean, sources: string[] }}
   */
  auraVisual() {
    const lv = this.level;
    const sources = this.repelSources();
    if (!this.awake) {
      return { active: false, tier: 'none', color: 0x000000, accent: 0x000000, intensity: 0, repelsRare: false, sources };
    }
    if (lv >= 300 || (this.conquerorsWillUnlocked && lv >= 150)) {
      return { active: true, tier: 'sovereign', color: 0xff5a14, accent: 0xffd84d, intensity: 1.2, repelsRare: true, sources };
    }
    return { active: true, tier: 'repel_rare', color: 0xff6b1a, accent: 0xffd24a, intensity: 1.0, repelsRare: true, sources };
  }

  /**
   * Is (x, z) inside the aura?
   *
   * @param {number} x
   * @param {number} z
   * @returns {boolean}
   */
  within(x, z) {
    const p = this.game.player;
    return Math.hypot(x - p.x, z - p.z) <= FEAR_RADIUS;
  }

  /**
   * Checks whether a live enemy is currently cowed/repelled by the player's aura.
   *
   * How: Verifies the aura is awake, the creature is alive, not exempt, not defiant, inside
   * {@link FEAR_RADIUS}, and fails {@link cowedBy} using its real {@link enemyLevel} and
   * {@link repelsRare}.
   * Why: Called per-frame in `Game.updateEnemies()` to close the 0.5s pulse gap so weaker monsters
   * (such as Lv 1 Commons against a Lv 105 player) can never sneak in a hit before the next pulse.
   * Benefits:
   * - Zero-frame deterrence against weak monsters and Rare-repelled monsters.
   *
   * @param {Object} e - An entry of `game.enemies`.
   * @returns {boolean} True when `e` should immediately flee and never attack the player.
   */
  isCowed(e) {
    if (!e || e.hp <= 0 || !this.awake || !this.game.rules?.enemies) return false;
    if (exemptFromFear(e) || e.defiant || !this.within(e.x, e.z)) return false;
    return cowedBy(e.kind, this.level, { enemyLevel: enemyLevel(e), repelRare: this.repelsRare(), fearUnlocked: this.questUnlocked });
  }

  /**
   * May an ambient (chance) spawn of this kind happen at (x, z)?
   *
   * How: outside the aura, or for a kind that is not cowed, always yes. A cowed Unique rolls its
   * defiance chance and, on success, may come anyway as a defiant one. Any other cowed kind: no.
   * Only for chance spawns — scripted spawns (raids, quests, territories) must not call this.
   *
   * @param {string} kind - An `ENEMY_KINDS` key.
   * @param {number} x
   * @param {number} z
   * @param {number|null} [level=null] - Optional explicit combat level for the candidate spawn.
   * @returns {{ ok: boolean, defiant: boolean }} Whether to spawn, and whether it comes defiant.
   */
  allowSpawn(kind, x, z, level = null) {
    if (!this.awake) return { ok: true, defiant: false };
    const opts = { enemyLevel: level ?? kindLevel(kind), repelRare: this.repelsRare(), fearUnlocked: this.questUnlocked };
    if (!this.within(x, z) || !cowedBy(kind, this.level, opts)) return { ok: true, defiant: false };
    if (mayDefy(kind) && this.roll() < defyChance(kind, this.level)) return { ok: true, defiant: true };
    return { ok: false, defiant: false };
  }

  /**
   * Stamps a freshly spawned creature with what the spawn gate decided.
   *
   * @param {Object|null} e - The creature `spawnEnemy` returned (null is ignored).
   * @param {{ defiant: boolean }} gate - The result of {@link FearAura#allowSpawn}.
   * @returns {Object|null} The same creature, for chaining.
   */
  mark(e, gate) {
    if (!e) return e;
    e.defyRolled = true; // a creature that came through the gate has already had its roll
    if (gate?.defiant) this.defy(e);
    return e;
  }

  /**
   * Turns a creature defiant: it hunts the player at any hour (via `rage`) and is never scared.
   *
   * @param {Object} e - An entry of `game.enemies`.
   */
  defy(e) {
    e.defiant = true;
    e.fear = 0;
    e.rage = Math.max(e.rage ?? 0, DEFY_RAGE);
    if (this.heraldWait <= 0) {
      this.heraldWait = HERALD_EVERY;
      const name = LORE[e.kind]?.name ?? e.kind;
      this.game.herald?.(`A ${name} defies your aura and comes for you!`);
    }
    this.game.emit?.('feardefy', { x: e.x, z: e.z, kind: e.kind });
  }

  /**
   * One pulse of the aura over the creatures about: defiant ones keep their rage, cowed ones
   * either roll to defy (Uniques, once each) or flee.
   *
   * @returns {{ fled: number, defiant: number }} How many fled and how many are defiant this pulse.
   */
  overawe() {
    const tally = { fled: 0, defiant: 0 };
    if (!this.awake || !this.game.rules?.enemies) return tally;
    const lv = this.level;
    const repelRare = this.repelsRare();
    for (const e of this.game.enemies) {
      if (e.hp <= 0 || exemptFromFear(e) || !this.within(e.x, e.z)) continue;
      if (!e.defiant && !cowedBy(e.kind, lv, { enemyLevel: enemyLevel(e), repelRare, fearUnlocked: this.questUnlocked })) continue;
      if (!e.defiant && !e.defyRolled && mayDefy(e.kind)) {
        e.defyRolled = true;
        if (this.roll() < defyChance(e.kind, lv)) this.defy(e);
      }
      if (e.defiant) {
        e.rage = Math.max(e.rage ?? 0, DEFY_RAGE);
        tally.defiant++;
      } else {
        e.fear = Math.max(e.fear ?? 0, FEAR_FLEE);
        tally.fled++;
      }
    }
    return tally;
  }

  /**
   * Per-frame update: counts down and pulses every {@link FEAR_PULSE} seconds.
   *
   * @param {number} dt - Seconds since the last frame.
   */
  tick(dt) {
    this.heraldWait = Math.max(0, this.heraldWait - dt);
    if ((this.pulse -= dt) > 0) return;
    this.pulse = FEAR_PULSE;
    this.overawe();
  }

  /**
   * Called on level-up: heralds the moment the aura first awakens.
   *
   * @param {number} level - The new level.
   * @param {number} before - The level before.
   */
  levelled(level, before) {
    if (this.questUnlocked && before < FEAR_AWAKEN && level >= FEAR_AWAKEN) {
      this.game.herald?.(`Your presence has grown. Lesser creatures now fear you within ${FEAR_RADIUS} tiles.`);
    }
  }
}
