/**
 * @file fear.js — The Fear Aura: a passive presence that grows with the player's level.
 *
 * What:
 *   Once the player reaches {@link FEAR_AWAKEN} their very presence becomes an aura reaching
 *   {@link FEAR_RADIUS} tiles. Every monster whose level is *below* the player's is cowed by it:
 *   - **No spawns**: lower-level monsters never appear by chance (night creatures, wanderers,
 *     roaming denizens, cave dwellers, sea snappers, mountain golems) within the aura.
 *   - **Scared off**: lower-level monsters already about turn tail and flee (they reuse the same
 *     `e.fear` flight that Conqueror's Haki drives in `Game.updateEnemies`), and so drift past the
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
import { ENEMY_KINDS } from './game.js';
import { isGreat, levelOf, LORE } from './mythics.js';

/** Player level at which the aura awakens. Below it, nothing fears the player. @type {number} */
export const FEAR_AWAKEN = 5;
/** Tiles around the player that the aura reaches. @type {number} */
export const FEAR_RADIUS = 100;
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

/**
 * Is this creature kind cowed by a player of this level?
 *
 * How: the aura must be awake (`playerLevel >= FEAR_AWAKEN`), the kind must not be of a great tier
 * (Legendary and above: bosses keep their pride), and its level must be strictly below the player's.
 * Why: one rule shared by the spawn gate and the scare pulse, so the two never disagree.
 *
 * @param {string} kind - An `ENEMY_KINDS` key.
 * @param {number} playerLevel - The player's level.
 * @returns {boolean} True when the kind fears the player.
 */
export function cowedBy(kind, playerLevel) {
  const spec = ENEMY_KINDS[kind];
  if (!spec || playerLevel < FEAR_AWAKEN || isGreat(spec.tier)) return false;
  return kindLevel(kind) < playerLevel;
}

/**
 * Is this kind proud enough to *possibly* defy the aura? Only the Unique tier.
 *
 * @param {string} kind - An `ENEMY_KINDS` key.
 * @returns {boolean} True for Unique-tier kinds.
 */
export const mayDefy = (kind) => ENEMY_KINDS[kind]?.tier === 'unique';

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
export const exemptFromFear = (e) => !!(e.quest || e.raid || e.home || e.disaster || e.keeper || e.unleashed);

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
   * @param {import('./game.js').Game} game - The game this aura belongs to.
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

  /** @returns {boolean} Whether the aura is awake at the player's level. */
  get awake() { return this.level >= FEAR_AWAKEN; }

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
   * May an ambient (chance) spawn of this kind happen at (x, z)?
   *
   * How: outside the aura, or for a kind that is not cowed, always yes. A cowed Unique rolls its
   * defiance chance and, on success, may come anyway as a defiant one. Any other cowed kind: no.
   * Only for chance spawns — scripted spawns (raids, quests, territories) must not call this.
   *
   * @param {string} kind - An `ENEMY_KINDS` key.
   * @param {number} x
   * @param {number} z
   * @returns {{ ok: boolean, defiant: boolean }} Whether to spawn, and whether it comes defiant.
   */
  allowSpawn(kind, x, z) {
    if (!this.within(x, z) || !cowedBy(kind, this.level)) return { ok: true, defiant: false };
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
    for (const e of this.game.enemies) {
      if (e.hp <= 0 || exemptFromFear(e) || !this.within(e.x, e.z)) continue;
      if (!e.defiant && !cowedBy(e.kind, lv)) continue;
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
    if (before < FEAR_AWAKEN && level >= FEAR_AWAKEN) {
      this.game.herald?.(`Your presence has grown. Lesser creatures now fear you within ${FEAR_RADIUS} tiles.`);
    }
  }
}
