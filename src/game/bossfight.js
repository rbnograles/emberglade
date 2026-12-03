/**
 * Boss combat rules for great creatures (Legendary, Mythical, Abomination, and Absolute tiers).
 *
 * How: Enforces per-blow damage ceilings (`HIT_CEILING`), phase health gates (`GATES`) that trigger
 * defensive rallies and shockwave roars, rage scaling (`furyPace`, `furySpeed`), and a 4-skill
 * combat kit (`bossSkillsOf`, `nextBossSkill`) tailored to each boss's combat style and element:
 *   1. Signature Impact (`slam` / `barrage`) — heavy close-range slam or targeted barrage
 *   2. Rush / Line Assault (`charge` / `line`) — multi-step linear dash or piercing elemental line
 *   3. Shockwave Ring / Radial Nova (`nova`) — donut ring telegraph with an inner safe zone + radial bolts
 *   4. Cataclysm / Multi-Strike (`cataclysm`) — staggered multi-impact salvo with elemental effects
 * Why: Previously bosses only rotated a single slam/barrage plus gate roars, making encounters repetitive;
 * giving every boss 4 readable, distinct telegraphed skills creates dynamic dodging, positioning, and
 * memorable boss identity across land, ranged, and sea encounters.
 * Benefits:
 * - Pure, deterministic rule helpers cleanly decoupled from rendering and easily testable in Vitest.
 * - Preserves full compatibility with existing gate, ceiling, and first-skill `slam`/`barrage` timings.
 * - Scales cleanly across every Legendary, Mythical (The Twelve), Abomination, and Absolute boss.
 */
import { isGreat, SHOTS } from './mythics.js';

export const HIT_CEILING = { legendary: 0.08, mythical: 0.05, abomination: 0.04, absolute: 0.03 };
export const GATES = [2 / 3, 1 / 3];
export const RALLY_TIME = 2.5, RALLY_TAKES = 0.2;
export const ROAR_WINDUP = 1.2, ROAR_BLOW = 2, ROAR_REACH = 7;
export const SLAM_EVERY = 7, SLAM_WINDUP = 1.1, SLAM_BLOW = 1.5, SLAM_REACH = 3;
export const FURY_PACE = 0.15, FURY_SPEED = 0.12;
// Fire and venom left by a blow burn a great creature for no more than this share of its ceiling a second.
export const BURN_CEILING = 0.25;

/** Number of distinct telegraphed combat skills each boss possesses. */
export const BOSS_SKILL_COUNT = 4;

/** Timing and geometry constants for Boss Skill 2 (Charge / Line Assault). */
export const CHARGE_WINDUP = 1.0, CHARGE_BLOW = 1.4, CHARGE_STEPS = 4, CHARGE_STEP_DIST = 2.6, CHARGE_RADIUS = 2.4;

/** Timing and geometry constants for Boss Skill 3 (Donut Shockwave / Radial Nova). */
export const NOVA_WINDUP = 1.25, NOVA_BLOW = 1.35, NOVA_INNER = 2.6, NOVA_OUTER = 8.2, NOVA_VOLLEY = 6;

/** Timing and geometry constants for Boss Skill 4 (Staggered Multi-Strike Cataclysm). */
export const CATACLYSM_WINDUP = 1.15, CATACLYSM_STAGGER = 0.28, CATACLYSM_BLOW = 1.25, CATACLYSM_COUNT = 4, CATACLYSM_RADIUS = 2.6;

/** Visual hex colors and projectile look per boss element. */
export const BOSS_ELEMENT_STYLE = Object.freeze({
  fire: Object.freeze({ color: 0xff5a22, shot: 'fire', status: 'burn' }),
  frost: Object.freeze({ color: 0x6cd8ff, shot: 'ice', status: 'chill' }),
  venom: Object.freeze({ color: 0x62d957, shot: 'venom', status: 'poison' }),
  storm: Object.freeze({ color: 0x4da6ff, shot: 'bolt', status: 'shock' }),
  gloom: Object.freeze({ color: 0xb066ff, shot: 'foxfire', status: 'drain' }),
  abyss: Object.freeze({ color: 0x26b8c8, shot: 'ice', status: 'chill' }),
  earth: Object.freeze({ color: 0xe87b2e, shot: 'barb', status: 'shove' }),
  titan: Object.freeze({ color: 0xff2e63, shot: 'fire', status: 'burn' }),
});

/** Skill names per element for the 4 universal tactical skill slots. */
const ELEMENT_SKILL_NAMES = Object.freeze({
  fire: ['Dragonfire Impact', 'Scorching Line', 'Ring of Embers', 'Inferno Meteors'],
  frost: ['Glacial Crush', 'Frostbite Rush', 'Permafrost Ring', 'Glacier Hail'],
  venom: ['Venomous Slam', 'Blight Surge', 'Plague Ring', 'Toxic Sporefall'],
  storm: ['Thunderburst', 'Lightning Lance', 'Tempest Halo', 'Skyfall Bolts'],
  gloom: ['Shadow Impact', 'Phantom Streak', 'Eclipse Ring', 'Soul Eruption'],
  abyss: ['Abyssal Breach', 'Riptide Lunge', 'Maelstrom Ring', 'Abyssal Geysers'],
  earth: ['Earthshaker Slam', 'Juggernaut Charge', 'Seismic Ring', 'Rockfall Salvo'],
  titan: ['Worldbreaker Slam', 'Sundering Rush', 'Annihilation Ring', 'Unmaking Cataclysm'],
});

/** Bespoke skill titles for iconic bosses (The Twelve & endgame apex bosses). */
const BESPOKE_TITLES = Object.freeze({
  griffin: ['Gale Slam', 'Skyward Dive', 'Tempest Halo', 'Featherstorm'],
  kitsune: ['Foxfire Barrage', 'Nine-Tail Beam', 'Illusion Ring', 'Spirit Starfall'],
  leshy: ['Oakroot Slam', 'Bramble Charge', 'Thornwood Ring', 'Root Eruption'],
  troll: ['Boulder Crush', 'Rampaging Rush', 'Tremor Ring', 'Stonefall'],
  sphinx: ['Sandstorm Slam', 'Riddle Lance', 'Mirage Ring', 'Solar Judgment'],
  minotaur: ['Labyrinth Slam', 'Bullrush Charge', 'Hornbreaker Ring', 'Maze Collapse'],
  cyclops: ['Titan Club Slam', 'Juggernaut Charge', 'Seismic Ring', 'Boulder Salvo'],
  kraken: ['Abyssal Breach', 'Riptide Lunge', 'Maelstrom Ring', 'Tentacle Barrage'],
  jotun: ['First-Winter Slam', 'Glacier Charge', 'Permafrost Ring', 'Avalanche'],
  mammoth: ['Tuskbreaker Slam', 'Stampede Charge', 'Frostquake Ring', 'Ivory Tremors'],
  cerberus: ['Hellhound Slam', 'Three-Fang Rush', 'Brimstone Ring', 'Underworld Eruption'],
  dragon: ['Dragonfire Barrage', 'Scorching Breath', 'Ring of Embers', 'Inferno Meteors'],
  hydra: ['Venomous Barrage', 'Tri-Fang Line', 'Toxic Ring', 'Acid Rain'],
  behemoth: ['Mountain Slam', 'Colossus Charge', 'Cataclysm Ring', 'Tectonic Shatter'],
  archon: ['Ashen Barrage', 'Cinder Sweep', 'Ember Halo', 'Ashfall Meteors'],
  titan: ['Worldbreaker Slam', 'Sundering Rush', 'Annihilation Ring', 'Unmaking Cataclysm'],
});

const tierOf = (spec) => (spec && isGreat(spec.tier) ? spec.tier : null);

// The most one blow can take from a creature of this kind, or Infinity for a lesser one.
export const ceilingOf = (spec) => (tierOf(spec) ? HIT_CEILING[spec.tier] * spec.hp : Infinity);

// How many gates a creature at this health has already passed.
export const gatesPassed = (hp, max) => GATES.filter((g) => hp <= g * max + 1e-9).length;

/**
 * Resolves the elemental theme for a boss creature from its kind, projectile, sea flag, and resistances.
 *
 * How: Checks special-case `'titan'`, `spec.sea` (`'abyss'`), projectile type in `SHOTS[kind]`, and
 * finally `spec.resist` before defaulting to `'earth'`.
 * Why: Drives cohesive skill naming, telegraph palette tinting, radial nova projectile type, and
 * cataclysm status effects without manually listing every single boss.
 * Benefits:
 * - Works automatically for all 50+ great creatures and any future boss additions.
 *
 * @param {string} kind - Creature identifier in `ENEMY_KINDS`.
 * @param {Object|null} spec - Creature specification entry.
 * @returns {'fire'|'frost'|'venom'|'storm'|'gloom'|'abyss'|'earth'|'titan'} Canonical boss element key.
 */
export function bossElementOf(kind, spec) {
  if (kind === 'titan') return 'titan';
  if (spec?.sea) return 'abyss';
  const shot = SHOTS[kind];
  if (shot === 'fire') return 'fire';
  if (shot === 'ice') return 'frost';
  if (shot === 'venom' || shot === 'pollen') return 'venom';
  if (shot === 'bolt') return 'storm';
  if (shot === 'foxfire' || shot === 'wail') return 'gloom';
  const res = spec?.resist;
  if (res === 'ember') return 'fire';
  if (res === 'frost') return 'frost';
  if (res === 'venom') return 'venom';
  if (res === 'swift') return 'storm';
  if (res === 'gloom') return 'gloom';
  return 'earth';
}

const SKILL_KIT_CACHE = new Map();

/**
 * Returns the canonical 4-skill boss combat kit for creature `kind`.
 *
 * How: Builds and memoizes 4 distinct skill descriptors (`impact`, `line`, `nova`, `cataclysm`) tailored
 * to whether the boss is melee, ranged, or sea-dwelling, styled by `bossElementOf(kind, spec)` and
 * named with `BESPOKE_TITLES[kind]` or `ELEMENT_SKILL_NAMES[element]`.
 * Why: Guarantees every boss in the game has 4 readable, tactically varied skills with clear ground
 * telegraphs, distinct dodge patterns (move out, sidestep line, dive inside donut ring, weave meteors),
 * and consistent first-skill compatibility (`slam` / `barrage`).
 * Benefits:
 * - Zero per-frame allocations thanks to per-kind memoization.
 * - Single source of truth shared by `Game.castBossSkill()`, `BossBar`, `SkillFX`, and Vitest specs.
 *
 * @param {string} kind - Boss creature id.
 * @param {Object} spec - Creature spec from `ENEMY_KINDS`.
 * @returns {ReadonlyArray<Object>} Frozen array of exactly 4 skill descriptors.
 */
export function bossSkillsOf(kind, spec) {
  if (SKILL_KIT_CACHE.has(kind)) return SKILL_KIT_CACHE.get(kind);
  const element = bossElementOf(kind, spec);
  const style = BOSS_ELEMENT_STYLE[element] ?? BOSS_ELEMENT_STYLE.earth;
  const titles = BESPOKE_TITLES[kind] ?? ELEMENT_SKILL_NAMES[element] ?? ELEMENT_SKILL_NAMES.earth;
  const ranged = !!spec?.ranged;
  const sea = !!spec?.sea;
  // The Unmade Titan owns more ground than ordinary bosses, but every lethal pattern announces
  // itself longer: bigger endgame pressure with readable dodge lanes instead of surprise damage.
  const titan = kind === 'titan';
  const kit = Object.freeze([
    Object.freeze({
      slot: 1,
      id: ranged ? 'barrage' : 'slam',
      type: 'impact',
      name: titles[0],
      look: ranged ? 'barrage' : 'slam',
      windup: titan ? 1.45 : SLAM_WINDUP,
      blow: titan ? 1.6 : SLAM_BLOW,
      reach: titan ? 5 : SLAM_REACH,
      ranged,
      sea,
      element,
      color: style.color,
      shot: style.shot,
      status: null,
    }),
    Object.freeze({
      slot: 2,
      id: ranged ? 'line' : 'charge',
      type: 'line',
      name: titles[1],
      look: ranged ? 'line' : 'charge',
      windup: titan ? 1.35 : CHARGE_WINDUP,
      blow: titan ? 1.55 : CHARGE_BLOW,
      steps: titan ? 6 : CHARGE_STEPS,
      stepDist: titan ? 3 : CHARGE_STEP_DIST,
      radius: titan ? 3.6 : CHARGE_RADIUS,
      ranged,
      sea,
      element,
      color: style.color,
      shot: style.shot,
      status: null,
    }),
    Object.freeze({
      slot: 3,
      id: 'nova',
      type: 'nova',
      name: titles[2],
      look: 'nova',
      windup: titan ? 1.6 : NOVA_WINDUP,
      blow: titan ? 1.5 : NOVA_BLOW,
      inner: titan ? 4 : NOVA_INNER,
      outer: titan ? 14 : NOVA_OUTER,
      volley: titan ? 12 : ranged || element !== 'earth' ? NOVA_VOLLEY : 0,
      ranged,
      sea,
      element,
      color: style.color,
      shot: style.shot,
      status: null,
    }),
    Object.freeze({
      slot: 4,
      id: 'cataclysm',
      type: 'cataclysm',
      name: titles[3],
      look: 'cataclysm',
      windup: titan ? 1.45 : CATACLYSM_WINDUP,
      stagger: titan ? 0.38 : CATACLYSM_STAGGER,
      blow: titan ? 1.45 : CATACLYSM_BLOW,
      count: titan ? 7 : CATACLYSM_COUNT,
      radius: titan ? 4.2 : CATACLYSM_RADIUS,
      ranged,
      sea,
      element,
      color: style.color,
      shot: style.shot,
      status: style.status,
    }),
  ]);
  SKILL_KIT_CACHE.set(kind, kit);
  return kit;
}

/**
 * Selects and advances the next boss skill in creature `e`'s 4-skill rotation.
 *
 * How: Reads `e.skillIndex ?? 0`, returns that skill from `bossSkillsOf(e.kind, spec)`, and increments
 * `e.skillIndex` modulo `BOSS_SKILL_COUNT` (4). Because the initial index is `0`, every boss opens with
 * Skill 1 (`slam` / `barrage`) before cycling through `charge`/`line`, `nova`, and `cataclysm`.
 * Why: Deterministic cycling ensures players experience all 4 skills in every boss encounter without
 * unlucky RNG repeats, while keeping existing opening-slam timing tests 100% deterministic.
 * Benefits:
 * - Guaranteed exposure to all 4 distinct boss skills in every fight.
 * - Zero dependency on global RNG state for reproducible testing.
 *
 * @param {Object} e - Boss enemy entity.
 * @param {Object} spec - Creature spec from `ENEMY_KINDS`.
 * @returns {Object} Selected skill descriptor from `bossSkillsOf`.
 */
export function nextBossSkill(e, spec) {
  const kit = bossSkillsOf(e.kind, spec);
  const idx = ((e.skillIndex ?? 0) % kit.length + kit.length) % kit.length;
  e.skillIndex = (idx + 1) % kit.length;
  return kit[idx];
}

// What a blow of `amount` takes from great creature `e` (whose kind is `spec`), and whether it
// reached a gate and should rally. Keeps e.gate, the gates passed. A lesser creature takes all of it.
export function guardBlow(e, spec, amount) {
  if (!tierOf(spec) || !(amount > 0)) return { taken: Math.max(0, amount), guarded: false, rally: false };
  const max = spec.hp;
  let taken = amount, guarded = false;
  if (e.rally > 0) {
    taken *= RALLY_TAKES;
    guarded = true;
  }
  if (taken > HIT_CEILING[spec.tier] * max) {
    taken = HIT_CEILING[spec.tier] * max;
    guarded = true;
  }
  if (e.disaster) return { taken, guarded, rally: false };
  const gates = Array.isArray(e.trialGates) && e.trialGates.length ? e.trialGates : GATES;
  e.gate ??= gates.filter((g) => e.hp <= g * max + 1e-9).length;
  const gate = gates[e.gate];
  if (gate === undefined || e.hp - taken > gate * max) return { taken, guarded, rally: false };
  // it stops at the gate, and rallies
  e.gate++;
  return { taken: Math.max(0, e.hp - gate * max), guarded: true, rally: true };
}

// How much quicker and faster a creature that has passed this many gates is.
export const furyPace = (e) => 1 - FURY_PACE * (e.gate ?? 0);
export const furySpeed = (e) => 1 + FURY_SPEED * (e.gate ?? 0);
