// Active skills: casting them from the skill bar, their mana and cooldowns, and what they leave
// running (buffs, a ward, bolts in flight, zones on the ground). The numbers are in skilltree.js.
// The Game owns one of these as `actives`; the view reads `shots`, `zones` and the events it emits.
import { NODE, atRank } from '../progression/skilltree.js';
import { ENEMY_KINDS, DAY_SECONDS } from '../simulation/game.js';
import { isGreat, levelOf, gradeOf, TIERS } from '../creatures/mythics.js';
import { ceilingOf, BURN_CEILING } from './bossfight.js';
import { rangedOf, nextArrowSlot, shotPower, velocityAlong, ARROW_LIFE } from './archery.js';
import { ITEMS } from '../equipment/items.js';

export const MANA_REFILL = 30; // seconds for an empty mana bar to fill
export const DEATHLESS_EVERY = 300; // seconds between two saves by Deathless
export const UNBROKEN_EVERY = 60; // seconds between two saves by Unbroken (an EX art)
const DASH_TIME = 0.2; // seconds a dash takes
const HERO_DESCENT_LEAP_MULT = 1; // travel to the marked landing point; range supplies the fivefold reach increase
const HERO_DESCENT_HEIGHT = 240; // high enough to pull the hero toward the camera for the descent shot
const BURN_SHARE = 0.15; // a skill's fire burns for this share of its hit, every second
// the kinds of active that strike what they reach (the rest heal, guard, or move the player)
export const STRIKING = new Set(['strike', 'bolt', 'chain', 'zone', 'volley', 'burst', 'line', 'cone', 'warp', 'flash_step', 'hero_descent', 'blade_art', 'meteor', 'starfall', 'decree', 'stillworld', 'heaven_cleave', 'nova', 'judgment', 'slam', 'arrow_shot', 'rift']);
// A sword art's beats on the ground (stance, dash, cut) and in the air (the untouchable charge, then the cut).
export const MANA_PER_RANK = 0.1;
export const BLADE_POSE = 0.42, BLADE_DASH = 0.2, BLADE_CUT = 0.38, BLADE_REACH = 40;
// How long the crescent flies before the cut lands, its strike and its burst together: a short flight
// along the ground, and a longer one from the air (down from the sky, or across to a creature aloft).
export const BLADE_FLIGHT = 0.08, BLADE_FALL = 0.26;
// A burst this far over the ground (on a creature in flight) goes off in the air: no crater, no tremor.
export const BLADE_ALOFT = 2.5;
// The bat: once the cut strikes anything, the sword bats what it struck up and over into where the art
// bursts, and the burst goes off as they come down there, BLADE_BAT s on.
export const BLADE_BAT = 0.5;
// The dome over the burst burns what is inside it while it shows: a blow of BLADE_DOME_SHARE of the art's
// power every BLADE_DOME_TICK s, from BLADE_DOME_START to BLADE_DOME_END s after the burst (the dome's
// own beats in SkillFx.bladeFinale), over the dome's radius (bladeDomeRadius).
export const BLADE_DOME_START = 0.3, BLADE_DOME_END = 1.9, BLADE_DOME_TICK = 0.25, BLADE_DOME_SHARE = 0.12;
export const bladeDomeRadius = (burst) => Math.max(5, Math.max(4, burst) * 1.9);
// How far on the one a sword art keeps to is batted past where it stood, in bursts.
const BAT_ON = 1.5;
// How high a sword art's dash goes up onto what it runs into, in tiles.
const BLADE_DASH_CLIMB = 8;

/**
 * Where one creature batted by a sword art is, `k` (0..1) of the way along its flight.
 *
 * @param {{ x: number, y: number, z: number, tx: number, ty: number, tz: number, h: number }} f - From
 *   (x, y, z) to (tx, ty, tz), arcing `h` tiles over the straight line at its height.
 * @param {number} k - How far along, 0 to 1.
 * @returns {{ x: number, y: number, z: number }}
 */
export function batFlight(f, k) {
  const s = Math.min(1, Math.max(0, k)), e = 1 - (1 - s) ** 2; // fast off the blade, slowing as it drops in
  return { x: f.x + (f.tx - f.x) * e, y: f.y + (f.ty - f.y) * s + Math.sin(Math.PI * s) * f.h, z: f.z + (f.tz - f.z) * e };
}
// The rites: the EX and rank arts that play out in beats of their own (this.rite, see tickRite).
// Decree of ending: the caster rises DECREE_LIFT tiles over DECREE_RISE s in a crackling circle, the decree
// strikes, they hang there DECREE_RELEASE s and come down over DECREE_DESCEND s.
export const DECREE_RISE = 1.6, DECREE_RELEASE = 0.7, DECREE_DESCEND = 0.6, DECREE_LIFT = 2.4;
// Heaven cleave: the sword held out (POISE), raised as it grows (RAISE), brought down (STRIKE), and the cut
// running out along the ground (WAVE). The gorge it leaves closes after CLEAVE_SCAR_DAYS (two months).
export const CLEAVE_POISE = 0.5, CLEAVE_RAISE = 1.1, CLEAVE_STRIKE = 0.22, CLEAVE_WAVE = 0.55, CLEAVE_SCAR_DAYS = 60;
// below the caster's feet the gorge goes this deep; above them, everything in its path goes
export const CLEAVE_DIG = 6;
// Cataclysmic nova: the casting circle for NOVA_CIRCLE s, then a ring of lava pillars every NOVA_EVERY s,
// NOVA_STEP tiles further out each time, from the caster's feet to the edge.
export const NOVA_CIRCLE = 0.9, NOVA_EVERY = 0.11, NOVA_STEP = 2.2, NOVA_SEAR = 4;
// Celestial judgment: the heavens open for JUDGMENT_OPEN s, then the sword falls for JUDGMENT_FALL s.
export const JUDGMENT_OPEN = 1.4, JUDGMENT_FALL = 0.45;
// The world stands still: what it holds until slain (everything below a Legendary III).
export const STILL_HOLDS = { tier: 'legendary', grade: 3 };
export function heldTillSlain(kind) {
  const tier = ENEMY_KINDS[kind]?.tier;
  if (!tier) return false;
  const at = TIERS.indexOf(tier), top = TIERS.indexOf(STILL_HOLDS.tier);
  return at < top || (at === top && gradeOf(tier, levelOf(kind, tier)) < STILL_HOLDS.grade);
}
// Sovereign form keeps the body this far over the ground (game.physics).
export const SOVEREIGN_HOVER = 1.3;
// Ground slam: up three trees' height, a moment at the top, then down onto the spot it left (tickRite).
export const SLAM_RISE = 0.55, SLAM_HANG = 0.25, SLAM_FALL = 0.3, SLAM_HEIGHT = 18;
// How long a skill that charges while its key is held (Fireball, Piercing shot) can charge, in seconds.
export const CHARGE_MAX = 2;
// Armament Will: a blow's black lightning reaches this far round the one struck, and each blow that lands
// draws the hardening out by HAKI_STACK s, to ARMAMENT_MAX s left at most
export const HAKI_SPLASH = 2.4, HAKI_STACK = 0.6, ARMAMENT_MAX = 15;
// Cosmic rift: the hand cast down after the channel, before the crack opens
export const RIFT_GESTURE = 0.45;
// How high a dash can carry the body up a ledge or a wall it meets, at most.
export const DASH_CLIMB = 6;
const ease3 = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const STRIKE_SPOT = 0.65; // the share of Meteor Call's meteors that come down on a creature in the circle
export const METEOR_FALL = 0.45; // seconds one of Meteor Call's meteors is seen falling before it lands
// The meteor cast (Meteor, Meteor Fall): a channel in a growing circle (the node's `cast`, shorter by rank),
// the hand cast down for METEOR_RELEASE s, then the meteor falls from METEOR_SKY tiles up for the node's
// `fall`. The ground it shatters comes back after METEOR_HEAL s of play.
export const METEOR_RELEASE = 0.35, METEOR_SKY = 32, METEOR_HEAL = 600;
// Starfall: the caster rises (the node's `rise`, in tiles) over the channel and hangs there while the stars
// fall on the point aimed at for the node's `time`, then comes down over STAR_DESCEND s. A star is seen
// falling for STAR_FALL s before it lands.
export const STAR_DESCEND = 0.9, STAR_FALL = 0.6;
// Conqueror's Will. Its will is the caster's level, and WILL_PER_RANK more of it for every rank past the
// first. A body whose level is under this share of the will falls (dies, or is beaten), freezes in fear,
// flees or is weakened; one at or above the will is only angered, and comes for the caster.
export const AWE = { fell: 0.1, froze: 0.35, fled: 0.7, weakened: 1 };
const WILL_PER_RANK = 0.15;
export const WEAK_TIME = 8, RAGE_TIME = 20; // seconds weakened, and enraged
export const WEAK_TAKES = 1.3, WEAK_DEALS = 0.7, RAGE_DEALS = 1.2; // what a weakened or enraged creature takes and deals
const AWE_WORDS = { fell: 'fell', froze: 'froze in fear', fled: 'fled', weakened: 'weakened', enraged: 'enraged' };
const aweReport = (tally) => {
  const parts = Object.keys(AWE_WORDS).filter((k) => tally[k]).map((k) => `${tally[k]} ${AWE_WORDS[k]}`);
  return parts.length ? `Conqueror's Will: ${parts.join(', ')}` : 'Conqueror\'s Will: nothing within reach';
};
// who a body from Game.arrowTargets stands for, so one bolt or one leap strikes each only once
const bodyOwner = (b) => b.enemy ?? b.keeper ?? b.animal ?? b.soldier ?? b.mercenary;

export class Actives {
  constructor(game, saved = {}) {
    this.game = game;
    this.cool = Object.fromEntries(Object.entries(saved?.cool ?? {}).filter(([id, t]) => NODE[id]?.active && Number.isFinite(t) && t > 0));
    this.deathless = Number.isFinite(saved?.deathless) ? Math.max(0, saved.deathless) : 0;
    this.unbroken = Number.isFinite(saved?.unbroken) ? Math.max(0, saved.unbroken) : 0;
    this.buffs = []; // { id, t, time, mods, heal }: heal is health a second, for a heal over time
    this.ward = null; // { left, t }
    this.phoenix = null; // { t, rise }
    this.dash = null; // { dx, dz, t }
    this.descent = null; // { id, sx, sy, sz, tx, ty, tz, peakY, t, riseTime, totalTime, radius, power, stun, knock, great, look }
    this.flashImmune = 0; // brief invulnerability window after Flash Step
    this.blade = null; // a sword art under way: { id, phase: 'pose'|'dash'|'charge'|'cut', t, air, ... } (see cast_blade_art)
    this.rite = null; // an EX or rank art playing out: { id, kind, phase, t, ... } (see tickRite)
    this.still = null; // the world held still: { id, x, z, r, held: Set of creatures } (see cast_stillworld)
    this.spent = new Set(); // arts used once a fight (Heaven cleave), until the fight is over
    this.meteor = null; // a meteor being called: { id, phase: 'channel'|'release', t, time, tx, ty, tz, ... } (see cast_meteor)
    this.shots = []; // skill bolts in flight: { id, x, y, z, vx, vz, left, power, radius, pierce, burn, struck, look }
    this.zones = []; // ground being struck: { id, x, z, r, t, every, wait, power, single, self, burn, ranged, look }
  }

  toJSON() { return { cool: { ...this.cool }, deathless: this.deathless, unbroken: this.unbroken }; }

  // ---- what is in force ----
  buffMod(key) { return this.buffs.reduce((sum, b) => sum + (b.mods[key] ?? 0), 0); }
  get immune() { return !!this.dash || !!this.descent || !!this.blade || !!this.rite?.immune || !!this.meteor?.star || this.flashImmune > 0 || this.buffs.some((b) => b.mods.immune); }
  buffOf(id) { return this.buffs.find((b) => b.id === id) ?? null; }

  // ---- costs ----
  rank(id) { return this.game.progress.rank(id); }
  // A stronger rank of a skill costs more: a tenth more of its mana for every rank past the first.
  manaCost(id) { return Math.round(NODE[id].active.mana * (1 + MANA_PER_RANK * Math.max(0, this.rank(id) - 1)) * (1 - this.game.mod('manaCost'))); }
  cooldownOf(id) { return atRank(NODE[id].active.cd, this.rank(id)) * (1 - this.game.mod('cooldown')); }
  left(id) { return this.cool[id] ?? 0; }

  /**
   * Returns the reason an active skill cannot currently be cast, or `''` when ready.
   *
   * How: Checks unlock rank, cooldown, mana, `canShoot` (with the full Poseidon set's underwater skill
   * permission), bow/arrow requirements, and enforces
   * Velaris's Neutral Zone peace ward for any `STRIKING` skill (`strike`, `bolt`, `chain`, `zone`,
   * `volley`, `burst`, `line`, `cone`).
   * Why: Blocks offensive skill casts inside the Great Exile Pardon City of Velaris while still
   * permitting peaceful heals, buffs, wards, and movement skills inside the sanctuary.
   * Benefits:
   * - Single clean gate for both manual skill-bar casts and automated skill tests.
   *
   * @param {string} id - Skill node ID.
   * @returns {string} Blocker message, or empty string if castable.
   */
  blocker(id) {
    const g = this.game, node = NODE[id], a = node?.active;
    if (this.meteor) return `${NODE[this.meteor.id].name} is being cast`;
    if (this.rite?.lock) return `${NODE[this.rite.id].name} is being cast`;
    if (!a || !this.rank(id)) return node?.questArt ? `Unlock via ${node.questPath ?? 'Progression Paths'}` : node?.granted ? `Granted at guild rank ${node.grantedRank ?? 'EX'}` : 'Not learned';
    if (STRIKING.has(a.kind) && g.inNeutralZone) return 'Neutral Zone: no fighting inside the Great Exile Pardon City of Velaris';
    if (this.left(id) > 0) return `${node.name} is ready in ${Math.ceil(this.left(id))} s`;
    if (a.oncePerFight && this.spent.has(id)) return `${node.name} is spent until this fight is over`;
    if (a.kind === 'stillworld' && this.still) return 'The world already stands still';
    if ((g.player.mana ?? 0) < this.manaCost(id)) return `Not enough mana for ${node.name}`;
    if (!g.canShoot) return 'Not from a vehicle';
    // a bow skill takes up a bow from the pack if none is in hand (equipBow)
    if (a.bow || a.kind === 'volley') {
      if (!rangedOf(g.held) && this.bowSlot() < 0) return `${node.name} needs a bow or crossbow`;
      if (nextArrowSlot(g.inv.slots) < 0) return 'No arrows';
    }
    return '';
  }

  // Where a bow or crossbow is in the pack (-1: none).
  bowSlot() { return this.game.inv.slots.findIndex((s) => !!rangedOf(s)); }

  // A bow skill cast with no bow in hand takes one up first.
  equipBow() {
    const g = this.game;
    if (rangedOf(g.held)) return;
    const i = this.bowSlot();
    if (i >= 0) g.equip(i);
  }

  // The active on a key of the skill bar.
  castSlot(slot, aim) {
    const id = this.game.progress.bar[slot];
    if (!id) {
      this.game.toast('No skill on that key. Choose one in the character sheet (K)');
      return false;
    }
    return this.cast(id, aim);
  }

  // Cast an active toward aim: { x, z } on the ground, and { dx, dz } the way the character faces;
  // aim.person, a villager it is aimed at, whom a skill that strikes may then hit (Villagers.aimedAt).
  // Returns true when it went off.
  cast(id, aim = {}) {
    if (this.descent && this.descent.id === id && (this.descent.phase === 'hover' || this.descent.phase === 'leap')) {
      // aimed in the air (touch): a second press slams onto the mark as steered, not a new guess
      return this.confirmHeroDescent(this.descent.airAim ? {} : aim);
    }
    const g = this.game, why = this.blocker(id);
    if (why) {
      g.toast(why);
      return false;
    }
    const p = g.player, node = NODE[id], a = node.active, r = this.rank(id);
    const v = (key) => atRank(a[key], r);
    // a skill that strikes, aimed at one of a place's people, is a choice to fight them; one that
    // does not go off takes the choice back
    const person = STRIKING.has(a.kind) ? aim.person : null, wasAimed = person?.aimed;
    if (person) g.villagers.aimedAt(person);
    // the way the character faces, and the point aimed at (in front, when nothing is under the cursor)
    let dx = aim.dx ?? 0, dz = aim.dz ?? 0;
    if (!(dx || dz) && Number.isFinite(aim.x)) [dx, dz] = [aim.x - p.x, aim.z - p.z];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    if (!(dx || dz)) dz = 1;
    const at = Number.isFinite(aim.x) ? { x: aim.x, y: aim.y, z: aim.z } : { x: p.x + dx * 6, z: p.z + dz * 6 };
    // a bow skill's ranged bonus joins the damage pool (see damageBonus in game.js), not multiplies it
    const power = g.skillPower * (a.ranged ? (1 + g.damageBonus('ranged')) / (1 + g.damageBonus()) : 1);
    const fx = p.x, fy = p.y, fz = p.z; // where the caster stood, for a skill that moves them (Blink, the warps)
    // a skill that charges while its key is held (aim.charge, seconds) costs more the longer it charged,
    // and charges no further than the mana there is
    let charge = a.charged ? Math.min(1, Math.max(0, (aim.charge ?? 0) / CHARGE_MAX)) : 0;
    const base = this.manaCost(id);
    if (charge && a.chargeMana) charge = Math.min(charge, Math.max(0, ((p.mana ?? 0) / base - 1) / a.chargeMana));
    const cost = base * (1 + (a.chargeMana ?? 0) * charge);
    if (a.bow || a.kind === 'volley') this.equipBow();
    // body: the creature (or person) under the cursor, for a skill that keeps to its target (the sword arts)
    const ok = this['cast_' + a.kind](id, a, v, { p, dx, dz, at, power, r, body: aim.body ?? null, charge, airAim: !!aim.airAim });
    if (ok === false) {
      if (person) person.aimed = wasAimed ?? 0;
      return false;
    }
    // a meteor's mana is drawn into its circle over the channel (tickMeteor), the rest is paid now
    if (a.kind === 'meteor' || a.kind === 'starfall') this.meteor.owed = this.manaCost(id);
    else p.mana = Math.max(0, (p.mana ?? 0) - cost);
    this.cool[id] = this.cooldownOf(id);
    g.emit('skill', { id, kind: a.kind, look: a.look ?? id, x: p.x, y: p.y, z: p.z, fx, fy, fz, dx, dz, tx: at.x, tz: at.z, r: v('radius') ?? 0, rank: r, charge, ex: a.haki && g.progress.hasGuildRank('EX') });
    g.emit('progress');
    return true;
  }

  // ---- the kinds of active ----
  cast_heal(id, a, v, { p }) {
    const g = this.game, amount = v('heal') * g.maxHealth * (1 + g.mod('healing'));
    if (a.time) this.addBuff(id, a.time, {}, amount / a.time);
    else g.healPlayer?.(amount, id) ?? (p.health = Math.min(g.maxHealth, p.health + amount));
    if (a.energy) p.stamina = g.maxStamina;
    return true;
  }

  cast_phoenix(id, a, v) {
    this.phoenix = { t: a.time, rise: v('rise') };
    return true;
  }

  cast_buff(id, a, v, { r }) {
    const mods = Object.fromEntries(Object.entries(a.buff).map(([k, x]) => [k, atRank(x, r)]));
    const heal = a.heal ? v('heal') * this.game.maxHealth * (1 + this.game.mod('healing')) : 0;
    this.addBuff(id, v('time'), mods, heal);
    return true;
  }

  cast_ward(id, a, v) {
    this.ward = { left: v('ward') * this.game.maxHealth, t: a.time };
    return true;
  }

  /**
   * Executes a dash skill along the aimed pointer direction while granting brief immunity.
   *
   * How: Resolves the unit dash vector via `this.toward(p, at, dx, dz)` (aiming toward the
   * cursor/pointer when it is more than 0.5 tiles away, or falling back to facing `(dx, dz)`
   * when omitted or underfoot) and stores per-second velocity over `DASH_TIME`.
   * Why: Previously `cast_dash` only read `{ dx, dz }` (character facing), ignoring `{ x, z }`
   * from the aiming pointer so the player always dashed straight ahead regardless of where the
   * reticle pointed.
   * Benefits: Matches the on-screen `SkillAim` pointer/reticle, aligns dash behavior with other
   * directional skills (`cast_line`, `cast_cone`), and preserves backwards compatibility for
   * callers that only supply `{ dx, dz }`.
   *
   * @param {string} id - Skill identifier.
   * @param {object} a - Active skill definition from `skilltree.js`.
   * @param {function(string): number} v - Rank-resolved attribute getter.
   * @param {{ p: { x: number, z: number }, dx: number, dz: number, at: { x: number, z: number } }} ctx - Cast context.
   * @returns {boolean} True when the dash begins.
   */
  cast_dash(id, a, v, { p, dx, dz, at }) {
    const [ux, uz] = this.toward(p, at, dx, dz);
    this.dash = { dx: (ux * v('dist')) / DASH_TIME, dz: (uz * v('dist')) / DASH_TIME, t: DASH_TIME, climb: v('climb') ?? DASH_CLIMB };
    return true;
  }

  /**
   * Advances one substep of an active dash, automatically elevating the player up onto higher
   * terrain layers or vaulting over walls, doors, fences, and solid obstacles up to `dash.climb`.
   *
   * How: Calls `g.move(mx, mz)`, measures any unconsumed horizontal delta `(remX, remZ)`, probes
   * the full destination footprint via `g.dashClimbHeight(destX, destZ, climb, ux, uz)` (falling
   * back to a `0.6`-tile `standY` lookahead for minimal mocks), lifts `p.y` to `top + 0.02` with
   * `p.vy = 0`, and retries `g.move(remX, remZ)`. If lifting still makes no forward progress
   * (e.g., an obstacle taller than `climb` stands immediately behind), restores `p.y`.
   * Why: Previously `dashStep` probed only `0.45` tiles ahead, which fell short of `PLAYER_RADIUS`
   * (`0.47`) so Dash stopped inside the player's own tile and could neither vault walls nor lift
   * the player from lower ground layers onto higher levels; it also discarded partial-step deltas.
   * Benefits: Smoothly climbs multi-tile ledges and vaults over built walls/doors/fences across
   * all frame rates and angles, and recovers cleanly even if the player starts wedged against a wall.
   *
   * @param {number} mx - Horizontal X step for this substep.
   * @param {number} mz - Horizontal Z step for this substep.
   * @returns {void}
   */
  dashStep(mx, mz) {
    const g = this.game, p = g.player, x = p.x, z = p.z;
    g.move(mx, mz);
    if (!this.dash) return;
    const remX = mx - (p.x - x), remZ = mz - (p.z - z);
    if (Math.hypot(remX, remZ) < 1e-6) return;
    const len = Math.hypot(mx, mz) || 1, ux = mx / len, uz = mz / len;
    const destX = p.x + remX, destZ = p.z + remZ;
    const top = g.dashClimbHeight
      ? g.dashClimbHeight(destX, destZ, this.dash.climb, ux, uz)
      : g.standY(p.x + ux * 0.6, p.z + uz * 0.6, p.y + this.dash.climb);
    if (!(top > p.y + 0.15) || top - p.y > this.dash.climb + 1e-6) return;
    const prevY = p.y, beforeX = p.x, beforeZ = p.z;
    p.y = top + 0.02;
    p.vy = 0;
    g.move(remX, remZ);
    if (Math.hypot(p.x - beforeX, p.z - beforeZ) < 1e-6) {
      p.y = prevY;
      return;
    }
    this.dash.climbed = (this.dash.climbed ?? 0) + 1;
  }

  // Straight to the cursor (as far as the range), through whatever is in the way: walls, trees, houses
  // and rock. It comes out on the clear spot nearest the end of its reach, on the ground or the floor
  // there; in the air it keeps its height.
  cast_blink(id, a, v, { p, at }) {
    const g = this.game, d = Math.hypot(at.x - p.x, at.z - p.z);
    if (d < 1) return false;
    const far = Math.min(v('range'), d), ux = (at.x - p.x) / d, uz = (at.z - p.z) / d, y0 = p.y;
    const aloft = p.y > g.standY(p.x, p.z) + 1;
    for (let s = far; s >= 0.5; s -= 0.4) {
      const x = p.x + ux * s, z = p.z + uz * s, floor = g.standY(x, z, Math.max(y0, g.topAt?.(x, z) ?? y0));
      const y = aloft ? Math.max(floor, y0) : floor;
      p.y = y;
      const clear = !g.blocked(x, z, 0.3) && g.canEnter?.(x, z) !== false;
      p.y = y0;
      if (!clear) continue;
      p.x = x;
      p.z = z;
      p.y = y;
      p.vy = 0;
      g.revealForPlayer?.();
      return true;
    }
    return false;
  }

  /**
   * Resolves a clamped ground destination `(tx, tz)` toward `at` within `maxRange`, stepping
   * slightly back if the exact point is blocked by a solid wall or deep cliff.
   *
   * How: Clamps distance from `(p.x, p.z)` to `maxRange` (falling back along `(dx, dz)` when `at`
   * is underfoot), then walks back in 0.5-tile increments if `game.blocked(x, z, 0.3)` is true.
   * Why: Shared by `cast_warp`, `cast_flash_step`, and `cast_hero_descent` so teleportation and
   * leap-targeting skills never strand the player inside solid rock or walls.
   * Benefits: Zero duplicated clamping/landing safety code across three movement skills.
   *
   * @param {{ x: number, z: number }} p - Player position.
   * @param {{ x: number, z: number }} at - Aimed ground coordinate.
   * @param {number} dx - Facing X component.
   * @param {number} dz - Facing Z component.
   * @param {number} maxRange - Maximum range in tiles.
   * @returns {{ x: number, z: number, y: number }} Safe landing coordinates.
   */
  resolveLandingSpot(p, at, dx, dz, maxRange) {
    const g = this.game;
    let ox = at.x - p.x, oz = at.z - p.z, dist = Math.hypot(ox, oz);
    if (dist < 0.5) [ox, oz, dist] = [dx * 6, dz * 6, 6];
    const far = Math.min(maxRange, dist);
    const ux = ox / (dist || 1), uz = oz / (dist || 1);
    for (let d = far; d >= 0.5; d -= 0.5) {
      const cx = p.x + ux * d, cz = p.z + uz * d;
      const cy = g.standY(cx, cz);
      if (!g.blocked?.(cx, cz, 0.3, false, cy)) return { x: cx, z: cz, y: cy };
    }
    return { x: p.x, z: p.z, y: g.standY(p.x, p.z) };
  }

  /**
   * Spatial Warp (Space teleportation): warps across space directly to the target spot,
   * pulling nearby enemies inward with a spatial distortion burst on arrival.
   *
   * How: Teleports past mid-path obstacles to `resolveLandingSpot`, updates `p.x/y/z`, emits a
   * departure/arrival `'skillburst'`, and calls `explode(..., { pull: true })`.
   * Why: Provides a true Space-element teleport that crosses chasms/obstacles unlike Blink.
   * Benefits: Clean tactical repositioning plus crowd-gathering spatial pull on arrival.
   */
  cast_warp(id, a, v, { p, dx, dz, at, power }) {
    const g = this.game;
    const fromX = p.x, fromZ = p.z;
    const dest = this.resolveLandingSpot(p, at, dx, dz, v('range'));
    if (Math.hypot(dest.x - fromX, dest.z - fromZ) < 0.6) return false;
    g.emit('skillburst', { x: fromX, z: fromZ, r: 1.8, look: a.look ?? 'space' });
    p.x = dest.x;
    p.z = dest.z;
    p.y = dest.y;
    p.vy = 0;
    this.flashImmune = Math.max(this.flashImmune, 0.35);
    this.explode(p.x, p.z, a.radius ?? 4, power * v('power'), 0, a.look ?? 'space', { pull: true, stun: 0.6, great: a.great ?? 1 });
    return true;
  }

  /**
   * Flash Step (the Ember Step): instantaneous anime teleport-slash to the target point with brief
   * invulnerability and an arrival blade shockwave.
   *
   * How: Moves instantly to `resolveLandingSpot` within `v('range')`, grants `0.5s` `flashImmune`,
   * emits a slash line trail from origin to destination, and strikes all foes within `a.radius`.
   * Why: Fulfills the Ember Step / Will teleportation strike fantasy in `INVOCATIONS`.
   * Benefits: High-speed assassination and gap-closing tool with clean visual slash trail.
   */
  cast_flash_step(id, a, v, { p, dx, dz, at, power }) {
    const g = this.game;
    const fromX = p.x, fromZ = p.z;
    const dest = this.resolveLandingSpot(p, at, dx, dz, v('range'));
    const dist = Math.hypot(dest.x - fromX, dest.z - fromZ);
    if (dist < 0.6) return false;
    const ux = (dest.x - fromX) / dist, uz = (dest.z - fromZ) / dist;
    g.emit('skillline', { x: fromX, z: fromZ, dx: ux, dz: uz, length: dist, width: 1.6, look: a.look ?? 'flash_step' });
    p.x = dest.x;
    p.z = dest.z;
    p.y = dest.y;
    p.vy = 0;
    this.flashImmune = Math.max(this.flashImmune, 0.5);
    this.explode(p.x, p.z, a.radius ?? 4, power * v('power'), 0, a.look ?? 'flash_step', { stun: a.stun ?? 0.8, great: a.great ?? 1.4 });
    return true;
  }

  /**
   * Hero Descent (Rank S Art): leaps sky-high toward the targeted location and crashes down,
   * carving a crater, unleashing an aura shockwave, and stunning nearby enemies.
   *
   * How: Starts an invulnerable `this.descent` arc (`riseTime = 0.36s`, `diveTime = 0.32s`) that
   * elevates the player `160` tiles above terrain before slamming onto `resolveLandingSpot` and
   * triggering `finishHeroDescent()`.
   * Why: Delivers the S-rank signature Hero Descent aerial slam without self-damage.
   * Benefits: Seamless integration with `Actives.immune`, `PlayerModel.descending`, terrain cratering,
   * and stun shockwaves.
   */
  /**
   * Starts S-Rank Hero Descent (Part 1: Explosive Leap & Aerial Hover Aiming).
   *
   * How: Shatters the takeoff ground immediately (`carveCrater` with 0.5-day respawn `shatterAt`),
   * blasts close takeoff foes, emits `'herodescentleap'` and `'tremor'`, and launches the caster skyward
   * (`phase: 'leap'`) into a suspended mid-air pause (`phase: 'hover'`) where they adjust the target before plunging.
   * Why: Turns Hero Descent into a dramatic two-part entrance: shattering the earth beneath the leap,
   * pausing high above to adjust aim cleanly, then crashing onto the final target.
   * Benefits: Supports interactive cursor/movement target adjustment while airborne and auto-dives if unconfirmed.
   */
  cast_hero_descent(id, a, v, { p, dx, dz, at, power, airAim = false }) {
    const g = this.game;
    if (this.descent) return false;
    const range = v('range') ?? 120;
    // airAim (touch): rise straight up with the mark beneath, and pick the landing from the air
    const dest = airAim ? { x: p.x, y: g.standY(p.x, p.z), z: p.z } : this.resolveLandingSpot(p, at, dx, dz, range);
    // Part 1 Takeoff Shatter: fractures launch terrain (heals in 0.5 days like takeoff craters)
    const takeoffY = g.standY(p.x, p.z);
    g.carveCrater?.(p.x, p.z, 3.2, 1.1, { shatterAt: g.day + g.time + 0.5 });
    this.explode(p.x, p.z, 3.8, power * 4.5, 0, 'hero_descent', { stun: 0.9, great: a.great ?? 2.0, shove: 6 });
    g.emit('herodescentleap', { x: p.x, y: takeoffY, z: p.z, radius: 3.4 });
    this.descent = {
      id,
      phase: 'leap',
      sx: p.x,
      sy: p.y,
      sz: p.z,
      tx: dest.x,
      ty: dest.y,
      tz: dest.z,
      range,
      dx,
      dz,
      peakY: Math.max(p.y, dest.y) + HERO_DESCENT_HEIGHT,
      t: 0,
      riseTime: 0.9,
      hoverTime: 0,
      maxHover: airAim ? 6.0 : 4.0,
      airAim,
      diveTime: 0.32,
      diveT: 0,
      radius: v('radius') ?? a.radius ?? 12,
      power: power * v('power'),
      stun: v('stun') ?? 3.0,
      knock: a.knock ?? 10,
      great: a.great ?? 2.0,
      look: a.look ?? 'hero_descent',
    };
    g.soaring = false;
    g.soarDropping = false;
    g.emit('skillburst', { x: p.x, z: p.z, r: 3.2, look: 'hero_descent' });
    return true;
  }

  /**
   * Adjusts the planned landing spot of an active Hero Descent while paused in mid-air (`phase: 'hover'`).
   *
   * How: Clamps `aim` relative to the hover position against `d.range` via `resolveLandingSpot`.
   * Why: Allows players to steer/refine where the S-Rank Hero Descent slam lands while hovering above.
   * Benefits: Responsive real-time cursor targeting right before plunging down.
   *
   * @param {{ x?: number, z?: number }} [aim={}] - Updated world aim coordinates.
   * @returns {boolean} True when target was updated.
   */
  adjustHeroDescent(aim = {}) {
    const d = this.descent;
    if (!d || (d.phase !== 'hover' && d.phase !== 'leap') || !Number.isFinite(aim.x) || !Number.isFinite(aim.z)) return false;
    const p = this.game.player;
    const dest = this.resolveLandingSpot(p, aim, d.dx, d.dz, d.range ?? 120);
    d.tx = dest.x;
    d.ty = dest.y;
    d.tz = dest.z;
    return true;
  }

  // Slides the landing mark by (mx, mz) tiles while hovering, kept within range of the hero and off
  // blocked ground (the mark stays put rather than jump when the slide would land on a wall).
  nudgeHeroDescent(mx, mz) {
    const d = this.descent;
    if (!d || d.phase !== 'hover' || !(mx || mz)) return false;
    const g = this.game, p = g.player, range = d.range ?? 120;
    let x = d.tx + mx, z = d.tz + mz;
    const far = Math.hypot(x - p.x, z - p.z);
    if (far > range) [x, z] = [p.x + ((x - p.x) * range) / far, p.z + ((z - p.z) * range) / far];
    const y = g.standY(x, z);
    if (g.blocked?.(x, z, 0.3, false, y)) return false;
    d.tx = x;
    d.ty = y;
    d.tz = z;
    return true;
  }

  /**
   * Confirms Part 2 of Hero Descent, plunging from the aerial hover onto the adjusted landing zone.
   *
   * How: Optionally updates target via `adjustHeroDescent(aim)`, snapshots the diver's current `(x, y, z)`
   * as plunge origin, and switches `d.phase = 'plunge'` (resetting `diveT = 0`).
   * Why: Lets the player commit the high-speed slam via Click, Space, or re-pressing the skill hotkey.
   * Benefits: Clean two-stage cadence (Leap + Shatter -> Hover Pause -> Adjusted Slam) with zero delay.
   *
   * @param {{ x?: number, z?: number }} [aim={}] - Optional final aim coordinates on slam confirm.
   * @returns {boolean} True if Hero Descent transitioned into plunge.
   */
  confirmHeroDescent(aim = {}) {
    const d = this.descent;
    if (!d) return false;
    const p = this.game.player;
    if (Number.isFinite(aim.x) && Number.isFinite(aim.z)) this.adjustHeroDescent(aim);
    if (d.phase === 'plunge') return true;
    d.sx = p.x;
    d.sy = p.y;
    d.sz = p.z;
    d.phase = 'plunge';
    d.diveT = 0;
    return true;
  }

  /**
   * Executes the ground impact of Hero Descent upon touchdown.
   *
   * How: Places player cleanly on ground, carves a crater via `game.carveCrater`, deals massive AoE
   * shockwave damage + knockback + stun via `explode`, and emits `'herodescent'` + `'tremor'`.
   * Why: Ensures Hero Descent's crater, shockwave, and stun fire atomically at touchdown.
   * Benefits: Keeps `Actives.tick` concise and clean.
   */
  finishHeroDescent(d) {
    const g = this.game, p = g.player;
    p.x = d.tx;
    p.z = d.tz;
    g.carveCrater?.(d.tx, d.tz, Math.min(5.5, d.radius * 0.72), 2.4);
    const groundY = g.standY(d.tx, d.tz);
    p.y = groundY;
    p.vy = 0;
    this.flashImmune = Math.max(this.flashImmune, 0.3);
    this.explode(d.tx, d.tz, d.radius, d.power, 0, d.look, { stun: d.stun, great: d.great, shove: d.knock });
    g.emit('herodescent', { x: d.tx, y: groundY, z: d.tz, radius: d.radius, stun: d.stun });
    g.emit('tremor', { source: 'hero_descent', x: d.tx, y: groundY, z: d.tz, radius: d.radius, intensity: 1.0 });
  }

  /**
   * Sword arts (Dimensional Cleave, Divine Departure): a stance, a dash and one great cut.
   *
   * How: On the ground the caster holds a stance for `BLADE_POSE` s, dashes `a.dash` tiles toward the
   * aim over `BLADE_DASH` s, then looses a crescent down a strip `length` long onward from where the dash
   * ended (what the dash went through is cut at once). In the air they hang where they are for `a.charge`
   * s, aim following the cursor (`adjustBladeArt`), then loose it straight at that point for `a.air`x
   * power. The crescent flies `BLADE_FLIGHT` s (from the air `BLADE_FALL` s) and the cut lands when it
   * arrives (`landBladeArt`): the strip is struck, then a burst of radius `a.burst` goes off where the
   * cut ends. Aimed at a creature, the art keeps to it (`lock`): the crescent goes to it, up in the air
   * if it flies, and the burst goes off on it, so it takes the cut and the burst both. Untouchable
   * throughout (see `immune`).
   * Why: The anime sword-art fantasy: a draw that is read before it lands, and a charged strike from
   * above; and the blow is felt (hit-stop, shake) on the frame the crescent arrives, not before it.
   *
   * @returns {boolean} False when another sword art or Hero Descent is already under way.
   */
  cast_blade_art(id, a, v, { p, dx, dz, at, power, body = null }) {
    const g = this.game;
    if (this.blade || this.descent) return false;
    const [ux, uz] = this.toward(p, at, dx, dz);
    // lock: who it was aimed at (bodyOwner of the body under the cursor), kept to until the cut lands
    const base = { id, t: 0, ux, uz, length: v('length'), width: a.width ?? 3, power: power * v('power'), stun: v('stun') ?? 1, knock: a.knock ?? 4, great: a.great ?? 1, look: a.look ?? id, burst: a.burst ?? 5, lock: body ? bodyOwner(body) ?? null : null };
    if (g.inAir) {
      const tx = Number.isFinite(at.x) ? at.x : p.x + ux * base.length, tz = Number.isFinite(at.z) ? at.z : p.z + uz * base.length;
      this.blade = { ...base, air: true, phase: 'charge', time: a.charge ?? 3, x: p.x, y: p.y, z: p.z, tx, tz, ty: g.standY(tx, tz), mult: a.air ?? 1.5 };
      this.clampBladeAim();
      g.soarDropping = false;
      p.vy = 0;
    } else {
      this.blade = { ...base, air: false, phase: 'pose', x: p.x, z: p.z, dash: a.dash ?? 6, fromX: p.x, fromZ: p.z };
    }
    g.emit('bladeart', { id, phase: this.blade.phase, look: base.look, air: this.blade.air, x: p.x, y: p.y, z: p.z, ux, uz, time: this.blade.air ? this.blade.time : BLADE_POSE });
    return true;
  }

  // Keep the aim of an air charge within reach of the caster, at the height of the creature it keeps to
  // (aloft: that creature is up in the air, so the guide and the strike go up to it, not to the ground).
  clampBladeAim() {
    const b = this.blade, ox = b.tx - b.x, oz = b.tz - b.z, d = Math.hypot(ox, oz);
    if (d > BLADE_REACH) {
      b.tx = b.x + (ox / d) * BLADE_REACH;
      b.tz = b.z + (oz / d) * BLADE_REACH;
    }
    let body = this.lockedBody();
    if (body && Math.hypot(body.x - b.x, body.z - b.z) > BLADE_REACH + (body.r ?? 0)) body = b.lock = null; // out of reach
    const ground = this.game.standY(b.tx, b.tz);
    b.ty = body ? body.y + (body.h ?? 1) * 0.5 : ground;
    b.aloft = !!body && b.ty - ground > BLADE_ALOFT;
    if (d > 0.5) [b.ux, b.uz] = [ox / d, oz / d];
  }

  // The body (Game.arrowTargets) of who the sword art under way keeps to, where it is now; null when it
  // keeps to no one, or they are gone.
  lockedBody() {
    const o = this.blade?.lock;
    return o ? this.game.arrowTargets().find((t) => bodyOwner(t) === o && this.game.stillThere(t)) ?? null : null;
  }

  /**
   * Moves the point a charging air sword art will strike (the cursor, each frame while charging).
   *
   * @param {{ x?: number, z?: number, body?: object }} aim - World aim coordinates, and the body under
   *   the cursor (skillAim), which the strike then keeps to.
   * @returns {boolean} True when the aim was taken.
   */
  adjustBladeArt(aim = {}) {
    const b = this.blade;
    if (!b || b.phase !== 'charge' || !Number.isFinite(aim.x) || !Number.isFinite(aim.z)) return false;
    b.tx = aim.x;
    b.tz = aim.z;
    b.lock = aim.body ? bodyOwner(aim.body) ?? null : null;
    this.clampBladeAim();
    return true;
  }

  // One frame of a sword art under way.
  tickBladeArt(dt) {
    const g = this.game, p = g.player, b = this.blade;
    b.t += dt;
    if (b.phase === 'pose') {
      p.x = b.x;
      p.z = b.z;
      if (b.t >= BLADE_POSE) {
        b.phase = 'dash';
        b.t = 0;
        g.emit('bladeart', { id: b.id, phase: 'dash', look: b.look, air: false, x: p.x, y: p.y, z: p.z, ux: b.ux, uz: b.uz, length: b.dash });
      }
    } else if (b.phase === 'dash') {
      const stepDt = Math.min(dt, Math.max(0, BLADE_DASH - (b.t - dt)));
      const speed = b.dash / BLADE_DASH;
      // nothing stops the dash: it goes through walls, trees and blocks, and up over steps and ledges
      for (let i = 0; i < 4; i++) {
        p.x += (b.ux * speed * stepDt) / 4;
        p.z += (b.uz * speed * stepDt) / 4;
        const top = g.standY(p.x, p.z, p.y + BLADE_DASH_CLIMB);
        if (top > p.y) [p.y, p.vy] = [top, 0];
      }
      if (b.t >= BLADE_DASH) this.releaseBladeArt();
    } else if (b.phase === 'charge') {
      p.x = b.x;
      p.y = b.y;
      p.z = b.z;
      p.vy = 0;
      if (b.t >= b.time) this.releaseBladeArt();
    } else if (b.phase === 'cut') {
      if (b.air) {
        p.x = b.x;
        p.y = b.y;
        p.z = b.z;
        p.vy = 0;
      }
      // the crescent arrives and the cut lands (always before the art lets go, however long the frame)
      if (!b.landed && (b.t >= b.travel || b.t >= BLADE_CUT)) this.landBladeArt();
      if (this.blade?.phase === 'bat') return;
      if (b.t >= BLADE_CUT) {
        this.blade = null;
        this.flashImmune = Math.max(this.flashImmune, 0.25);
      }
    }
  }

  // The release: the crescent leaves the blade. What the dash went through is cut now; the rest of the
  // cut lands when the crescent arrives, `travel` seconds on (landBladeArt).
  releaseBladeArt() {
    const g = this.game, p = g.player, b = this.blade;
    b.phase = 'cut';
    b.t = 0;
    b.travel = b.air ? BLADE_FALL : BLADE_FLIGHT;
    b.landed = false;
    b.sx = p.x;
    b.sz = p.z;
    b.hitPower = b.air ? b.power * b.mult : b.power;
    if (!b.air) {
      // what stood in the dash's path is cut on the way through
      const dashLen = Math.hypot(p.x - b.fromX, p.z - b.fromZ);
      if (dashLen > 0.5) this.strikeStrip(b.fromX, b.fromZ, b.ux, b.uz, dashLen, b.width / 2, b.hitPower, b);
    }
    const end = this.bladeEnd(), fromY = b.air ? p.y + 1.2 : g.standY(b.sx, b.sz) + 1.1;
    [b.ux, b.uz] = [end.ux, end.uz];
    // travel: how long the view's crescent takes to get from (x, y, z) to (tx, ty, tz), where it lands
    g.emit('bladeart', { id: b.id, phase: 'cut', look: b.look, air: b.air, x: b.sx, y: fromY, z: b.sz, tx: end.tx, ty: end.ty, tz: end.tz, ux: b.ux, uz: b.uz, length: end.len, width: b.width, burst: b.burst, travel: b.travel });
  }

  /**
   * Where the cut of the sword art under way goes: the crescent to (tx, ty, tz), `len` tiles over the
   * ground along (ux, uz) from where it was loosed, and the burst at (bx, by, bz), `aloft` when that is
   * up in the air. From the air it goes to the point aimed at, or to the creature it keeps to wherever
   * that is now (in the air, if it flies). On the ground the crescent runs the cut's whole length; the
   * burst goes off at its far end, or on the creature it keeps to when the cut (or the dash) reaches it.
   */
  bladeEnd() {
    const g = this.game, b = this.blade, body = this.lockedBody(), centre = (t) => t.y + (t.h ?? 1) * 0.5;
    if (b.air) {
      const x = body ? body.x : b.tx, z = body ? body.z : b.tz, ground = g.standY(x, z), y = body ? centre(body) : ground + 0.4;
      const ox = x - b.sx, oz = z - b.sz, d = Math.hypot(ox, oz), [ux, uz] = d > 0.5 ? [ox / d, oz / d] : [b.ux, b.uz];
      return { ux, uz, len: Math.max(1, d), tx: x, ty: y, tz: z, bx: x, by: y, bz: z, aloft: y - ground > BLADE_ALOFT };
    }
    const tx = b.sx + b.ux * b.length, tz = b.sz + b.uz * b.length, ty = g.standY(tx, tz) + 1.1;
    const end = { ux: b.ux, uz: b.uz, len: b.length, tx, ty, tz, bx: tx, by: ty, bz: tz, aloft: false };
    if (body) {
      const ox = body.x - b.sx, oz = body.z - b.sz, r = body.r ?? 0.5;
      const along = ox * b.ux + oz * b.uz, side = ox * -b.uz + oz * b.ux;
      if ((along >= -r && along <= b.length + r && Math.abs(side) <= b.width / 2 + r) || b.struck?.has(b.lock)) {
        const y = centre(body);
        Object.assign(end, { bx: body.x, by: y, bz: body.z, aloft: y - g.standY(body.x, body.z) > BLADE_ALOFT });
      }
    }
    return end;
  }

  // The crescent arrives and the cut lands: the strip is struck (what the dash went through is not struck
  // again), then the burst goes off where the cut ends, on the creature it keeps to when that is there,
  // which so takes the cut and the burst both. A burst up in the air carves no crater and shakes no ground.
  landBladeArt() {
    const g = this.game, b = this.blade;
    let end = this.bladeEnd();
    b.landed = true;
    this.strikeStrip(b.sx, b.sz, end.ux, end.uz, end.len, b.width / 2, b.hitPower, b);
    if (b.struck?.size) {
      // it struck something: the sword bats it on into where the art bursts, which goes off as it lands
      b.phase = 'bat';
      b.t = 0;
      b.end = end = this.batEnd(end);
      b.flung = this.batFlights(end);
      g.emit('bladeart', { id: b.id, phase: 'bat', look: b.look, air: b.air, x: b.air ? g.player.x : b.sx, y: g.player.y, z: b.air ? g.player.z : b.sz, tx: end.bx, ty: end.by, tz: end.bz, ux: end.ux, uz: end.uz, time: BLADE_BAT, flung: b.flung.map(({ x, y, z, tx, ty, tz, h, body }) => ({ x, y, z, tx, ty, tz, h, size: body.h ?? 1 })) });
      return;
    }
    this.burstBladeArt(end);
  }

  // The burst of a sword art, where its cut ends (end: bladeEnd), with the 'land' beat the view shows.
  burstBladeArt(end) {
    const g = this.game, b = this.blade;
    // quiet: the art shows its own burst (the 'land' below), not a skill's generic one
    const burstHits = this.explode(end.bx, end.bz, b.burst, b.hitPower, 0, b.look, { stun: b.stun, great: b.great, shove: b.knock, y: end.aloft ? end.by : null, quiet: true });
    if (b.air && !end.aloft) {
      g.carveCrater?.(end.bx, end.bz, Math.min(3.5, b.burst * 0.5), 1.4, { shatterAt: g.day + g.time + 0.5 });
      g.emit('tremor', { source: b.id, x: end.bx, y: g.standY(end.bx, end.bz), z: end.bz, radius: b.burst, intensity: 0.8 });
    }
    // the dome burns what stays inside it while it shows
    (this.bladeDomes ??= []).push({ x: end.bx, z: end.bz, y: end.aloft ? end.by : null, r: bladeDomeRadius(b.burst), power: b.hitPower * BLADE_DOME_SHARE, great: b.great, look: b.look, t: 0, next: BLADE_DOME_START });
    // hits: what the cut and the burst struck (the view stops time for the landing only when it struck something)
    g.emit('bladeart', { id: b.id, phase: 'land', look: b.look, air: b.air, x: end.bx, y: end.by, z: end.bz, tx: end.tx, ty: end.ty, tz: end.tz, ux: end.ux, uz: end.uz, width: b.width, burst: b.burst, aloft: end.aloft, hits: (b.struck?.size ?? 0) + burstHits });
  }

  // The domes of sword arts that have burst: each strikes all inside it every BLADE_DOME_TICK s while it shows.
  tickBladeDomes(dt) {
    for (const d of this.bladeDomes) {
      d.t += dt;
      while (d.next <= d.t && d.next <= BLADE_DOME_END) {
        d.next += BLADE_DOME_TICK;
        for (const t of this.within(d.x, d.z, d.r, true)) {
          if (d.y !== null && (d.y < t.y - d.r || d.y > t.y + (t.h ?? 1) + d.r)) continue;
          this.hit(t, d.power, { stun: 0.2, great: d.great });
        }
      }
    }
    this.bladeDomes = this.bladeDomes.filter((d) => d.t <= BLADE_DOME_END);
  }

  // The bat: what the cut struck flies up and over into where it bursts (batFlight), and the burst goes
  // off as they come down there. A great creature, a keeper, and the one the art keeps to stay where they
  // are (too heavy to bat, or already where it bursts).
  tickBladeBat(dt) {
    const g = this.game, p = g.player, b = this.blade;
    if (b.air) {
      p.x = b.x;
      p.y = b.y;
      p.z = b.z;
      p.vy = 0;
    } else {
      p.x = b.sx;
      p.z = b.sz;
    }
    const k = b.t / BLADE_BAT;
    for (const f of b.flung) {
      if (!this.game.stillThere(f.body)) continue;
      const at = batFlight(f, k), o = f.ref;
      o.x = at.x;
      o.z = at.z;
      if (Number.isFinite(o.y)) o.y = at.y;
      if ('kx' in o) o.kx = o.kz = 0; // the blow's own shove would drag it off its flight
    }
    if (b.t >= BLADE_BAT) {
      this.burstBladeArt(b.end);
      this.blade = null;
      this.flashImmune = Math.max(this.flashImmune, 0.25);
    }
  }

  // Where a sword art that struck something bursts: on the ground, at the far end of the cut; from the air,
  // where it was aimed, or BAT_ON bursts on past the creature it keeps to. Always on the ground: whatever
  // the cut struck, a creature in flight too, is batted down into it.
  batEnd(end) {
    const g = this.game, b = this.blade, on = b.lock ? b.burst * BAT_ON : 0;
    const x = b.air ? end.bx + end.ux * on : end.tx, z = b.air ? end.bz + end.uz * on : end.tz;
    return { ...end, bx: x, bz: z, by: g.standY(x, z) + 1.1, aloft: false };
  }

  // Everything the cut struck, great creatures too, batted into the burst at `end`, with their flights
  // (batFlight). The one it keeps to comes down in the middle; the rest round it.
  batFlights(end) {
    const g = this.game, b = this.blade, out = [];
    const bodies = [...(b.bodies ?? [])].filter((t) => g.stillThere(t));
    bodies.forEach((t, i) => {
      const o = bodyOwner(t);
      if (!o) return;
      const ang = (i / Math.max(1, bodies.length)) * Math.PI * 2 + Math.random() * 0.8;
      const rr = o === b.lock ? 0 : Math.min(b.burst * 0.4, 0.6 + Math.random() * b.burst * 0.35);
      const tx = end.bx + Math.cos(ang) * rr, tz = end.bz + Math.sin(ang) * rr;
      const y = Number.isFinite(o.y) ? o.y : g.standY(t.x, t.z), ty = end.aloft ? end.by - (t.h ?? 1) * 0.5 : g.standY(tx, tz);
      if (t.enemy) t.enemy.stun = Math.max(t.enemy.stun ?? 0, BLADE_BAT + 0.2);
      out.push({ body: t, ref: o, x: o.x, y, z: o.z, tx, ty, tz, h: 2.5 + Math.hypot(tx - o.x, tz - o.z) * 0.18 });
    });
    return out;
  }

  // Everything on a strip from (x, z) along (ux, uz), `len` long and `half` either side, plus the buildings on it.
  strikeStrip(x, z, ux, uz, len, half, power, b) {
    for (const t of this.within(x + (ux * len) / 2, z + (uz * len) / 2, len / 2 + half, true)) {
      const ox = t.x - x, oz = t.z - z, along = ox * ux + oz * uz, side = ox * -uz + oz * ux;
      if (along < -t.r * 0.5 || along > len + t.r * 0.5 || Math.abs(side) > half + t.r * 0.5) continue;
      if (b.struck?.has(bodyOwner(t) ?? t)) continue;
      (b.struck ??= new Set()).add(bodyOwner(t) ?? t);
      (b.bodies ??= new Set()).add(t);
      const s = Math.sign(side) || 1;
      this.hit(t, power, { kx: -uz * s, kz: ux * s, shove: b.knock, stun: b.stun, great: b.great });
    }
    const dmg = Math.max(2, power * 0.1);
    for (let step = 1; step <= len; step += 1.5) this.game.damageNonPlayerStructures?.(x + ux * step, z + uz * step, Math.max(1.2, half), dmg);
  }

  cast_mark(id, a, v, { at }) {
    const e = this.nearest(at, a.range, true)?.enemy;
    if (!e) {
      this.game.toast('Nothing to mark there');
      return false;
    }
    e.mark = { bonus: v('mark'), t: a.time };
    return true;
  }

  cast_burst(id, a, v, { p, power }) {
    const radius = v('radius') ?? a.radius, struck = [];
    for (const b of this.within(p.x, p.z, radius, true)) {
      const d = Math.hypot(b.x - p.x, b.z - p.z) || 1;
      const great = b.enemy && isGreat(ENEMY_KINDS[b.enemy.kind].tier) ? a.great ?? 1 : 1;
      struck.push({ x: b.x, y: b.y, z: b.z, h: b.h });
      this.hit(b, power * (v('power') ?? 0) * great, { kx: (b.x - p.x) / d, kz: (b.z - p.z) / d, shove: a.knock ?? 2, stun: v('stun'), slow: v('slow'), edge: a.look === 'frost' ? 'frost' : null });
    }
    // where each one stood, for the view (a pillar of light on each, for the Decree)
    this.game.emit('skillstruck', { id, look: a.look ?? id, x: p.x, z: p.z, r: radius, at: struck });
    return true;
  }

  // The creature most nearly in front, within range.
  cast_strike(id, a, v, { p, dx, dz, power }) {
    let best = null, score = Infinity;
    for (const b of this.within(p.x, p.z, a.range, true)) {
      const ox = b.x - p.x, oz = b.z - p.z, d = Math.hypot(ox, oz) || 0.01;
      const facing = (ox * dx + oz * dz) / d;
      if (facing < 0.3) continue;
      if (d - facing * 2 < score) [best, score] = [b, d - facing * 2];
    }
    if (!best) {
      this.game.toast('Nothing in front to strike');
      return false;
    }
    const great = best.enemy && isGreat(ENEMY_KINDS[best.enemy.kind].tier) ? a.great ?? 1 : 1;
    this.hit(best, power * v('power') * great, { kx: dx, kz: dz, shove: 8, stun: 0.6 });
    // the blow lands on what was struck, not on the cursor: the view needs where it stood and how tall it is
    this.game.emit('skillstrike', { id, look: a.look ?? id, x: p.x, y: p.y, z: p.z, tx: best.x, ty: best.y, tz: best.z, h: best.h ?? 1.6, dx, dz, great: great > 1 });
    this.game.damageNonPlayerStructures?.(p.x + dx * 2, p.z + dz * 2, 2.2, Math.max(2, power * (v('power') ?? 1) * 0.1));
    return true;
  }

  cast_bolt(id, a, v, { p, dx, dz, at, power, charge = 0 }) {
    const [ux, uy, uz] = this.aim3(p, at, dx, dz);
    // a charged bolt (Fireball held) is bigger, hits harder and burns longer
    const grow = 1 + (a.chargeSize ?? 0) * charge, punch = 1 + (a.chargePower ?? 0) * charge;
    this.shots.push({
      id, x: p.x + ux * 0.6, y: p.y + 1.2, z: p.z + uz * 0.6, vx: ux * a.speed, vy: uy * a.speed, vz: uz * a.speed, left: (a.range ?? 24) + (Math.abs(uy) > 0 ? 20 : 0),
      power: power * v('power') * punch, radius: (v('radius') ?? a.radius ?? 0) * grow, pierce: !!a.pierce, burn: (a.burn ?? 0) * grow, struck: new Set(), look: a.look ?? id, size: grow, charge,
    });
    return true;
  }

  cast_chain(id, a, v, { p, at, power }) {
    const first = this.nearest(at, a.range, false, true);
    if (!first) {
      this.game.toast('Nothing for the lightning to strike');
      return false;
    }
    const struck = new Set([bodyOwner(first)]), path = [{ x: p.x, z: p.z }];
    let b = first;
    for (let i = 0; b && i <= v('leaps'); i++) {
      path.push({ x: b.x, z: b.z });
      this.hit(b, power * v('power'), { kx: 0, kz: 0, shove: 0, stun: 0.4 });
      const from = b;
      b = this.within(from.x, from.z, a.leap, true).filter((o) => !struck.has(bodyOwner(o)))
        .sort((m, n) => Math.hypot(m.x - from.x, m.z - from.z) - Math.hypot(n.x - from.x, n.z - from.z))[0];
      if (b) struck.add(bodyOwner(b));
    }
    this.game.emit('lightning', { path });
    return true;
  }

  /**
   * Spawns a floating, expanding, then gravity-sinking Black Hole zone shared by `black_hole`
   * and `blackhole_staff`.
   *
   * How: Anchors `startY` strictly at the true impact surface/elevation (`y` or `topAt(x, z)`) so
   * throwing onto mountains or cliffs never teleports the singularity to the ocean floor below.
   * Starts as a small floating seed (`growth = 0.24`, `floatY = startY + lift`), grows steadily
   * larger over the first ~48% of its duration, then begins descending downward into the earth
   * (`sink` increasing until `t <= 0`) while devouring surroundings and pulling enemies into its core.
   * Why: Matches both exact mountain impact anchoring and the two-phase float-grow -> sink-disappear curve.
   * Benefits: Works identically on flat ground, tall plateaus, mountainsides, and buildings.
   */
  spawnBlackHoleZone({ id, x, y = null, z, radius, time, every, power, stun = 0.5, slow = 2.5, great = 2.0 }) {
    const g = this.game;
    const maxR = Math.max(2.5, radius || 5.2);
    const maxLife = Math.max(0.5, time || 3.5);
    const surfaceTop = g.topAt ? g.topAt(x, z) : g.ground(x, z);
    const startY = Number.isFinite(y) ? y : surfaceTop;
    const floatY = startY + Math.max(1.25, maxR * 0.24);
    const startGrowth = 0.24;
    this.zones.push({
      id,
      x,
      z,
      y: floatY,
      startY,
      floatY,
      r: maxR * startGrowth,
      maxR,
      maxLife,
      growth: startGrowth,
      sink: 0,
      maxSink: Math.min(3.6, 1.8 + maxR * 0.24),
      subRadius: 0,
      t: maxLife,
      every: every || 0.35,
      wait: Math.min(0.18, every || 0.35),
      power,
      single: false,
      self: false,
      burn: 0,
      stun,
      slow,
      fear: 0,
      pull: true,
      devour: true,
      great,
      look: 'blackhole',
      fired: false,
    });
    g.alertSettlementAt?.(x, z, maxR, 'assault');
  }

  /**
   * Spawns a localized thunderstorm zone over the impact coordinate for the Stormcaller Staff
   * (`storm_staff`), raining sky lightning bolts onto enemies and structures beneath the storm cloud.
   *
   * How: Anchors `startY` to the target surface elevation, caps concurrent weapon storms at 3 by
   * evicting the oldest weapon-storm zone when needed, and registers a `'thunder'` single-bolt zone.
   * Why: Gives the Stormcaller Staff a true localized storm-cloud effect with periodic lightning strikes
   * instead of a single brief chain spark.
   * Benefits: Reuses the unified `tickZones` `'thunder'` pipeline and overhead thundercloud FX.
   *
   * @param {{ id: string, x: number, y?: number|null, z: number, radius?: number, time?: number, every?: number, power: number, stun?: number, great?: number }} cfg - Storm zone configuration.
   * @returns {Object} Spawned thunderstorm zone descriptor.
   */
  spawnStormZone({ id, x, y = null, z, radius = 4.8, time = 3.0, every = 0.4, power, stun = 0.55, great = 1.2 }) {
    const g = this.game;
    const weaponStorms = this.zones.filter((zn) => zn.weaponStorm);
    if (weaponStorms.length >= 3) {
      const oldest = weaponStorms[0];
      const idx = this.zones.indexOf(oldest);
      if (idx >= 0) this.zones.splice(idx, 1);
    }
    const surfaceTop = g.topAt ? g.topAt(x, z) : g.ground(x, z);
    const startY = Number.isFinite(y) ? y : surfaceTop;
    const zn = {
      id,
      x,
      z,
      y: startY,
      startY,
      r: Math.max(2.5, radius),
      subRadius: 0,
      t: Math.max(0.8, time),
      every: Math.max(0.25, every),
      wait: 0.05,
      power,
      single: true,
      self: false,
      burn: 0,
      stun,
      slow: 0,
      fear: 0,
      pull: false,
      devour: false,
      great,
      look: 'thunder',
      weaponStorm: true,
      fired: false,
    };
    this.zones.push(zn);
    g.alertSettlementAt?.(x, z, zn.r, 'assault');
    return zn;
  }

  // Meteor and Meteor Fall: the caster stands in a magic circle that grows for the cast time, then casts
  // a hand down, and the meteor falls onto the point aimed at (tickMeteor). The view follows each beat.
  cast_meteor(id, a, v, ctx) { return this.startMeteor(id, a, v, ctx); }

  // Starfall: the meteor cast's channel, but the caster rises into the sky as they gather it, and hangs
  // there while a shower of stars falls on the point aimed at, then comes back down (tickMeteor).
  cast_starfall(id, a, v, ctx) {
    const p = ctx.p;
    return this.startMeteor(id, a, v, ctx, {
      star: true, baseY: p.y, rise: v('rise') ?? 9, shower: v('time') ?? 6, every: v('every') ?? 0.15, subRadius: v('subRadius') ?? 2,
    });
  }

  startMeteor(id, a, v, { p, dx, dz, at, power }, extra = {}) {
    if (this.blade || this.descent || this.meteor) return false;
    const g = this.game, ty = Number.isFinite(at.y) ? at.y : g.topAt?.(at.x, at.z) ?? g.ground(at.x, at.z);
    let ux = at.x - p.x, uz = at.z - p.z;
    const len = Math.hypot(ux, uz);
    if (len > 0.01) [ux, uz] = [ux / len, uz / len];
    else [ux, uz] = [dx, dz];
    this.meteor = {
      id, phase: 'channel', t: 0, time: v('cast') ?? 2, fall: v('fall') ?? 1.2, look: a.look ?? id, tx: at.x, ty, tz: at.z, ux, uz,
      radius: v('radius'), power: power * v('power'), burn: a.burn ?? 0, stun: v('stun') ?? 0.6, great: a.great ?? 1, owed: 0, ...extra,
    };
    g.emit('meteorcast', this.meteorEvent());
    return true;
  }

  meteorEvent() {
    const p = this.game.player, m = this.meteor;
    return {
      id: m.id, phase: m.phase, look: m.look, star: !!m.star, x: p.x, y: p.y, z: p.z, tx: m.tx, ty: m.ty, tz: m.tz, ux: m.ux, uz: m.uz,
      time: m.time, fall: m.fall, radius: m.radius, sky: METEOR_SKY, rise: m.rise, shower: m.shower,
    };
  }

  tickMeteor(dt) {
    const g = this.game, p = g.player, m = this.meteor;
    m.t += dt;
    if (m.star) {
      // held in the air the whole time (game.physics skips the player while a star cast holds them)
      const ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3, top = m.baseY + m.rise;
      p.vy = 0;
      if (m.phase === 'channel') p.y = m.baseY + m.rise * ease(m.t / m.time);
      else if (m.phase === 'shower') p.y = top + Math.sin(m.t * 1.6) * 0.12;
      else if (m.phase === 'descend') {
        const floor = g.topAt?.(p.x, p.z) ?? m.baseY;
        p.y = floor + (top - floor) * (1 - ease(m.t / STAR_DESCEND));
        if (m.t >= STAR_DESCEND) {
          p.y = floor;
          m.phase = 'done';
          g.emit('meteorcast', this.meteorEvent());
          this.meteor = null;
        }
        return;
      }
    }
    if (m.phase === 'channel') {
      const cost = m.cost ??= m.owed, take = Math.min(m.owed, (cost * dt) / m.time);
      p.mana = Math.max(0, (p.mana ?? 0) - take);
      m.owed -= take;
      if (m.t < m.time) return;
      p.mana = Math.max(0, (p.mana ?? 0) - m.owed);
      m.owed = 0;
      if (m.star) return void this.startShower(m);
      m.phase = 'release';
      m.t = 0;
      g.emit('meteorcast', this.meteorEvent());
      g.emit('tremor', { intensity: 0.4, x: p.x, z: p.z, source: 'skill' });
      return;
    }
    if (m.phase === 'shower') {
      if (m.t < m.shower + 0.4) return;
      m.phase = 'descend';
      m.t = 0;
      g.emit('meteorcast', this.meteorEvent());
      return;
    }
    if (m.t < METEOR_RELEASE) return;
    // the meteor: a zone that strikes once, where it lands, and shatters the ground there
    this.zones.push({
      id: m.id, x: m.tx, y: m.ty, z: m.tz, r: m.radius, subRadius: 0, t: 0, maxT: 0, every: 0, wait: m.fall, power: m.power,
      single: false, self: false, burn: m.burn, stun: m.stun, slow: 0, fear: 0, pull: false, devour: false, great: m.great,
      look: 'meteor', art: m.look, fired: false, cast: { fall: m.fall, ux: m.ux, uz: m.uz, sky: METEOR_SKY }, shatter: true,
    });
    g.alertSettlementAt?.(m.tx, m.tz, m.radius, 'assault');
    m.phase = 'fall';
    g.emit('meteorcast', this.meteorEvent());
    this.meteor = null;
  }

  // Starfall's shower: stars fall on the point aimed at, most onto creatures in the circle, each bursting
  // where it lands, for as long as the caster hangs in the sky.
  startShower(m) {
    const g = this.game, p = g.player;
    m.phase = 'shower';
    m.t = 0;
    this.zones.push({
      id: m.id, x: m.tx, y: m.ty, z: m.tz, r: m.radius, subRadius: m.subRadius, t: m.shower, maxT: m.shower, every: m.every, wait: 0.2,
      power: m.power, single: false, self: false, burn: m.burn, stun: m.stun, slow: 0, fear: 0, pull: false, devour: false, great: m.great,
      look: m.look, fired: false, shower: true, fallTime: STAR_FALL,
    });
    g.alertSettlementAt?.(m.tx, m.tz, m.radius, 'assault');
    g.emit('meteorcast', this.meteorEvent());
    g.emit('tremor', { intensity: 0.25, x: p.x, z: p.z, source: 'skill' });
  }

  cast_zone(id, a, v, { p, at, power }) {
    const self = !!a.self, x = self ? p.x : at.x, z = self ? p.z : at.z;
    const radius = v('radius') ?? a.radius;
    const time = v('time') ?? 0;
    if (a.look === 'blackhole' || a.devour) {
      this.spawnBlackHoleZone({
        id, x, y: at.y, z, radius, time, every: a.every ?? 0.35,
        power: power * v('power'), stun: v('stun') ?? 0.5, slow: v('slow') ?? 2.5, great: a.great ?? 2.0,
      });
      return true;
    }
    this.zones.push({
      id, x, z, r: radius, subRadius: a.subRadius ?? 0, t: time, maxT: time, every: a.every ?? 0,
      wait: a.delay ?? 0, power: power * v('power'), single: !!a.single, self, burn: a.burn ?? 0,
      stun: v('stun') ?? 0, slow: v('slow') ?? 0, fear: v('fear') ?? 0, pull: !!a.pull, devour: !!a.devour, great: a.great ?? 1, look: a.look ?? id, fired: false,
      crack: !!a.crack, ...(a.crack ? (([ux, uz]) => ({ ux, uz }))(this.toward(p, at, 1, 0)) : {}),
      ...(a.haki ? { haki: true, hakiStage: this.rank(id), hakiEx: this.game.progress.hasGuildRank('EX'), will: this.game.progress.level * (1 + WILL_PER_RANK * (Math.max(1, this.rank(id)) - 1)) } : {}),
    });
    return true;
  }

  // ---- Conqueror's Will ----
  // The level a body answers the will with: a creature's own (as the journal gives it), a soldier's,
  // and 1 for a townsman or a wild animal. A keeper is never cowed.
  levelOfBody(b) {
    if (b.enemy) return levelOf(b.enemy.kind, ENEMY_KINDS[b.enemy.kind].tier);
    if (b.soldier) return b.soldier.lv ?? 1;
    if (b.mercenary) return b.mercenary.lv ?? 1;
    return b.keeper ? Infinity : 1;
  }

  // One pulse of the aura: everything in it answers by its level against the will behind it (the
  // caster's level, raised by the rank held). See AWE. Returns how many went each way.
  overawe(zn) {
    const tally = {};
    for (const b of this.within(zn.x, zn.z, zn.r, true)) {
      const share = this.levelOfBody(b) / zn.will, great = !!b.enemy && isGreat(ENEMY_KINDS[b.enemy.kind].tier);
      // a great creature never simply falls: the most it does is freeze
      const how = share < AWE.fell && !great ? 'fell' : share < AWE.froze ? 'froze' : share < AWE.fled ? 'fled' : share < AWE.weakened ? 'weakened' : 'enraged';
      this.awe(b, how, zn);
      tally[how] = (tally[how] ?? 0) + 1;
    }
    this.game.emit('skillburst', { x: zn.x, z: zn.z, r: zn.r, look: zn.look, rank: zn.hakiStage, ex: zn.hakiEx });
    return tally;
  }

  awe(b, how, zn) {
    const g = this.game, t = zn.fear || 4;
    if (b.keeper) return;
    if (b.animal) {
      // short of falling, an animal only runs
      if (how === 'fell') g.wildlife.hit(b.animal, b.animal.hp + 1, false);
      else b.animal.flee = Math.max(b.animal.flee ?? 0, t);
      return;
    }
    if (b.soldier) {
      const v = b.soldier;
      if (how === 'enraged') return void g.villagers.provoked(v);
      if (how === 'froze' || how === 'fled') Object.assign(v, { awed: t, awedRun: how === 'fled' && !v.archer });
      g.woundSoldier(v, how === 'fell' ? (v.hp ?? 10) + 1 : zn.power, 0, 0, { skill: true });
      return;
    }
    if (b.mercenary) {
      const h = b.mercenary;
      if (how === 'froze') h.stun = Math.max(h.stun ?? 0, t);
      g.woundMercenary(h, how === 'fell' ? (h.hp ?? 10) + 1 : zn.power, 0, 0, { skill: true });
      return;
    }
    const e = b.enemy;
    if (how === 'fell') return void (e.hp = 0, g.killEnemy(e));
    if (how === 'enraged') {
      e.rage = Math.max(e.rage ?? 0, RAGE_TIME);
      e.fear = 0;
      return;
    }
    if (how === 'weakened') e.weak = Math.max(e.weak ?? 0, WEAK_TIME);
    this.hit(b, zn.power, how === 'froze' ? { stun: t } : how === 'fled' ? { fear: t } : {});
  }

  // Everything on a strip of ground from the caster toward the aim, `length` long and `width` across.
  cast_line(id, a, v, { p, dx, dz, at, power }) {
    const [ux, uz] = this.toward(p, at, dx, dz), len = v('length'), half = (a.width ?? 2) / 2;
    for (const b of this.within(p.x + (ux * len) / 2, p.z + (uz * len) / 2, len / 2 + half, true)) {
      const ox = b.x - p.x, oz = b.z - p.z, along = ox * ux + oz * uz, side = ox * -uz + oz * ux;
      if (along < -b.r * 0.5 || along > len + b.r * 0.5 || Math.abs(side) > half + b.r * 0.5) continue;
      const s = Math.sign(side) || 1;
      this.hit(b, power * v('power'), { kx: -uz * s, kz: ux * s, shove: a.knock ?? 3, stun: v('stun'), burn: a.burn ?? 0, great: a.great });
    }
    const lineDmg = Math.max(2, power * (v('power') ?? 1) * 0.1);
    for (let step = 1; step <= len; step += 1.5) {
      this.game.damageNonPlayerStructures?.(p.x + ux * step, p.z + uz * step, Math.max(1.2, half), lineDmg);
    }
    this.game.emit('skillline', { x: p.x, z: p.z, dx: ux, dz: uz, length: len, width: half * 2, look: a.look ?? id });
    return true;
  }

  // Everything within `range` of the caster and inside an `arc`-degree wedge toward the aim.
  cast_cone(id, a, v, { p, dx, dz, at, power }) {
    // from the air the breath goes down onto the ground ahead: it reaches as much further as the caster is high
    const g = this.game, floor = g.standY(p.x, p.z), drop = Math.max(0, (p.y ?? floor) - floor);
    const [ux, uz] = this.toward(p, at, dx, dz), range = v('range') + drop * 0.9, half = ((a.arc ?? 60) * Math.PI) / 360;
    for (const b of this.within(p.x, p.z, range, true)) {
      const ox = b.x - p.x, oz = b.z - p.z, d = Math.hypot(ox, oz) || 0.01;
      // a body partly inside the wedge counts: its own half-width widens the angle it can be at
      const off = Math.acos(Math.max(-1, Math.min(1, (ox * ux + oz * uz) / d)));
      if (off > half + Math.atan2(b.r * 0.5, d)) continue;
      this.hit(b, power * v('power'), { kx: ox / d, kz: oz / d, shove: a.knock ?? 3, stun: v('stun') ?? 0.3, burn: a.burn ?? 0, slow: v('slow') ?? 0, great: a.great, edge: a.look === 'frost' ? 'frost' : null });
    }
    const coneDmg = Math.max(2, power * (v('power') ?? 1) * 0.1);
    for (let dist = 1.5; dist <= range; dist += 2) {
      this.game.damageNonPlayerStructures?.(p.x + ux * dist, p.z + uz * dist, Math.max(1.5, dist * Math.sin(half)), coneDmg);
    }
    if (a.embers) {
      // fire takes hold on the ground it swept, and keeps burning what stands in it
      const mx = p.x + ux * range * 0.55, mz = p.z + uz * range * 0.55;
      this.game.scorch?.(mx, mz, range * 0.45);
      this.zones.push({
        id, x: mx, z: mz, r: range * 0.45, subRadius: 0, t: v('embers'), maxT: v('embers'), every: 0.6, wait: 0.6, power: power * v('power') * 0.12, single: false,
        self: false, burn: 2, stun: 0, slow: 0, fear: 0, pull: false, devour: false, great: 1, look: 'embers', fired: false, ux, uz,
      });
    }
    this.game.emit('skillcone', { x: p.x, y: p.y, z: p.z, dx: ux, dz: uz, range, arc: a.arc ?? 60, look: a.look ?? id, drop, embers: v('embers') ?? 0 });
    return true;
  }

  // The unit direction from the caster to the aim, or the way they face when the aim is underfoot.
  toward(p, at, dx, dz) {
    const tx = at.x - p.x, tz = at.z - p.z, d = Math.hypot(tx, tz);
    return d > 0.5 ? [tx / d, tz / d] : [dx, dz];
  }

  // Five, seven or nine arrows in a fan from the bow in hand, at full draw, for the price of one arrow.
  cast_volley(id, a, v, { p, dx, dz, at }) {
    const g = this.game, ranged = rangedOf(g.held), slot = nextArrowSlot(g.inv.slots), arrow = g.inv.slots[slot].id;
    const { damage, speed } = shotPower(ranged, 1), n = v('arrows');
    const tx = at.x - p.x, tz = at.z - p.z, d = Math.hypot(tx, tz), base = d > 0.5 ? Math.atan2(tz, tx) : Math.atan2(dz, dx);
    for (let i = 0; i < n; i++) {
      const turn = base + (i - (n - 1) / 2) * 0.09;
      const vel = velocityAlong({ x: Math.cos(turn), y: 0.08, z: Math.sin(turn) }, speed);
      g.arrows.push({ x: p.x, y: p.y + 1.3, z: p.z, ...vel, life: ARROW_LIFE, id: arrow, damage: g.arrowDamage(damage, arrow), edge: ITEMS[arrow].edge ?? null, heavy: !!ranged.reload, ranged: true });
    }
    g.useArrow(slot);
    g.emit('shoot', { dx: Math.cos(base), dz: Math.sin(base), crossbow: !!ranged.reload });
    g.emit('volley', { id, x: p.x, y: p.y, z: p.z, base, n, spread: 0.09, arrow, edge: ITEMS[arrow].edge ?? null });
    return true;
  }

  // Piercing shot: a real arrow from the pack, drawn as long as the key is held (charge), loosed through
  // everything in a line; the arrow's own edge (fire, frost, venom) goes into every wound it makes.
  cast_arrow_shot(id, a, v, { p, dx, dz, at, power, charge = 0 }) {
    const g = this.game, slot = nextArrowSlot(g.inv.slots), arrow = g.inv.slots[slot].id, edge = ITEMS[arrow].edge ?? null;
    const [ux, uy, uz] = this.aim3(p, at, dx, dz, 1.3), k = 1 + (a.chargePower ?? 1) * charge, speed = a.speed * (1 + 0.4 * charge);
    this.shots.push({
      id, x: p.x + ux * 0.6, y: p.y + 1.3, z: p.z + uz * 0.6, vx: ux * speed, vy: uy * speed, vz: uz * speed, left: v('range') * (1 + 0.5 * charge),
      power: power * v('power') * k * (edge ? 1.1 : 1), radius: 0, pierce: true, burn: edge === 'ember' ? 2 + 2 * charge : 0, slow: edge === 'frost' ? 3 : 0,
      edge, struck: new Set(), look: 'arrow', arrow, charge, stun: 0.3 + 0.5 * charge,
    });
    g.useArrow(slot);
    g.emit('shoot', { dx: ux, dz: uz, crossbow: !!rangedOf(g.held)?.reload });
    g.emit('pierceshot', { id, x: p.x, y: p.y, z: p.z, ux, uy, uz, arrow, edge, charge });
    return true;
  }

  // The way from the caster's hands (`up` over the feet) to the point aimed at, in three dimensions, so a
  // shot from high in the air or from the sea comes down onto it: [ux, uy, uz].
  aim3(p, at, dx, dz, up = 1.2) {
    const g = this.game, ox = at.x - p.x, oz = at.z - p.z, flat = Math.hypot(ox, oz);
    const [ux, uz] = flat > 0.5 ? [ox / flat, oz / flat] : [dx, dz];
    const ty = Number.isFinite(at.y) ? at.y + 0.6 : (g.topAt?.(at.x, at.z) ?? p.y) + 0.6, rise = ty - (p.y + up);
    // only a real drop or climb tilts it; on level ground it flies flat
    if (flat < 0.5 || Math.abs(rise) < 2.5) return [ux, 0, uz];
    const len = Math.hypot(flat, rise);
    return [(ux * flat) / len, rise / len, (uz * flat) / len];
  }

  // ---- striking ----
  // Everything a skill can strike within r of (x, z): creatures, the keeper being fought, wild animals,
  // and the villagers who are fair game. area: the blast of a burst, zone, line or cone, which also
  // catches any villager of a lower level than the player (Game.areaTargets).
  within(x, z, r, area = false) {
    const g = this.game;
    return (area ? g.areaTargets() : g.arrowTargets()).filter((b) => Math.hypot(b.x - x, b.z - z) <= r + b.r * 0.5 &&
      (area && b.soldier ? g.villagers.list.includes(b.soldier) && !b.soldier.calm : g.stillThere(b)));
  }
  // What a bolt at (x, z) flies into: anything whose body (a great creature's whole flank) it touches.
  flyingInto(x, z) { return this.game.arrowTargets().filter((b) => Math.hypot(b.x - x, b.z - z) <= 0.4 + (b.hit ?? b.r) && this.game.stillThere(b)); }

  // The creature (or keeper; or any body when `creatures` is false) nearest a point, no further than
  // range from the player. When `area` is true, also includes peaceful/high-level NPCs in range.
  nearest(at, range, creatures, area = false) {
    const p = this.game.player;
    const pool = area ? this.game.areaTargets() : this.game.arrowTargets();
    return pool.filter((b) => (b.enemy || b.keeper || !creatures) && Math.hypot(b.x - p.x, b.z - p.z) <= range)
      .sort((m, n) => Math.hypot(m.x - at.x, m.z - at.z) - Math.hypot(n.x - at.x, n.z - at.z))[0] ?? null;
  }

  // greatMul: what the blow is multiplied by against a Legendary, Mythical or Absolute creature.
  hit(b, amount, { kx = 0, kz = 0, shove = 0, stun = 0, slow = 0, fear = 0, burn = 0, edge = null, great: greatMul = 1 } = {}) {
    const g = this.game;
    if (b.enemy) {
      const e = b.enemy, great = isGreat(ENEMY_KINDS[e.kind].tier);
      if (great) amount *= greatMul ?? 1;
      if (amount > 0) g.woundEnemy(e, amount, edge, kx, kz, Math.max(e.stun ?? 0, (stun ?? 0) * (great ? 0.5 : 1), 0.15), shove * (great ? 0.3 : 1), { skill: true });
      else e.stun = Math.max(e.stun ?? 0, (stun ?? 0) * (great ? 0.5 : 1));
      if (slow) e.slow = Math.max(e.slow ?? 0, slow);
      if (fear) e.fear = Math.max(e.fear ?? 0, fear * (great ? 0.5 : 1));
      // fire on a great creature burns no hotter than a share of the most one blow can take from it
      if (burn && g.enemies.includes(e)) e.burn = { t: burn, dps: Math.min(amount * BURN_SHARE, ceilingOf(ENEMY_KINDS[e.kind]) * BURN_CEILING) };
    } else if (b.keeper && amount > 0) g.encounters.shot(g, b.keeper, amount);
    else if (b.animal && amount > 0) g.wildlife.hit(b.animal, amount, false);
    else if (b.soldier && amount > 0) g.woundSoldier(b.soldier, amount, kx, kz, { skill: true });
    else if (b.mercenary && amount > 0) g.woundMercenary(b.mercenary, amount, kx, kz, { skill: true });
  }

  // A blow is about to make the character faint: Phoenix heart, or else Unbroken, or else Deathless,
  // may save them.
  // Returns true when it was turned aside.
  saveFromFainting() {
    const g = this.game, p = g.player;
    if (this.phoenix) {
      g.healPlayer?.(g.maxHealth * this.phoenix.rise, 'Phoenix Heart') ?? (p.health = g.maxHealth * this.phoenix.rise);
      this.phoenix = null;
      g.toast('Phoenix heart! You rise again');
      g.emit('skill', { id: 'phoenix_rise', kind: 'phoenix', look: 'phoenix', x: p.x, z: p.z, r: 3 });
      return true;
    }
    if (g.mod('unbroken') && this.unbroken <= 0) {
      g.healPlayer?.(g.maxHealth, 'Unbroken') ?? (p.health = g.maxHealth);
      this.unbroken = UNBROKEN_EVERY;
      g.toast('Unbroken! A rank EX adventurer does not fall');
      g.emit('skill', { id: 'ex_unbroken', kind: 'phoenix', look: 'phoenix', x: p.x, z: p.z, r: 4 });
      return true;
    }
    if (g.mod('deathless') && this.deathless <= 0) {
      g.healPlayer?.(g.maxHealth / 10, 'Deathless') ?? (p.health = g.maxHealth / 10);
      this.deathless = DEATHLESS_EVERY;
      g.toast('Deathless! You refuse to fall');
      return true;
    }
    return false;
  }

  // Soak up harm with the ward; returns what gets through.
  soak(amount) {
    if (!this.ward || amount <= 0) return amount;
    const taken = Math.min(this.ward.left, amount);
    this.ward.left -= taken;
    if (this.ward.left <= 0.01) this.ward = null;
    this.game.emit('wardsoak', { taken, broke: !this.ward }); // the ward ripples where it is struck, and shatters when spent
    return amount - taken;
  }

  addBuff(id, time, mods, heal = 0) {
    this.buffs = this.buffs.filter((b) => b.id !== id);
    this.buffs.push({ id, t: time, time, mods, heal });
    this.game.clampVitals?.();
  }

  // ---- the rites: EX and rank arts that play out in beats (this.rite, advanced in tickRite) ----
  get busy() { return !!(this.blade || this.descent || this.meteor || this.rite); }

  // What the view needs of the rite under way, for its 'rite' event.
  riteEvent(extra = {}) {
    const p = this.game.player, r = this.rite;
    return { id: r.id, kind: r.kind, phase: r.phase, look: r.look, x: p.x, y: p.y, z: p.z, tx: r.tx, ty: r.ty, tz: r.tz, ux: r.ux, uz: r.uz, radius: r.radius, length: r.length, width: r.width, ...extra };
  }

  setRite(phase, extra) {
    this.rite.phase = phase;
    this.rite.t = 0;
    this.game.emit('rite', this.riteEvent(extra));
  }

  // Decree of ending: rise in the circle, then the decree strikes everything in reach (tickRite).
  cast_decree(id, a, v, { p, dx, dz, power }) {
    if (this.busy) return false;
    this.rite = {
      id, kind: 'decree', phase: 'rise', t: 0, immune: true, lock: true, hold: true, look: a.look ?? id, baseY: p.y, sx: p.x, sz: p.z,
      tx: p.x, ty: p.y, tz: p.z, ux: dx, uz: dz, radius: v('radius'), power: power * v('power'), stun: v('stun'), knock: a.knock ?? 6,
    };
    this.game.emit('rite', this.riteEvent({ time: DECREE_RISE }));
    return true;
  }

  // The world stands still: what is short of a Legendary III stays frozen until it is slain (tickStill);
  // the mightiest are only held for the node's stun.
  cast_stillworld(id, a, v, { p }) {
    const g = this.game, r = v('radius'), held = new Set(), at = [];
    for (const b of this.within(p.x, p.z, r, true)) {
      at.push({ x: b.x, y: b.y, z: b.z, h: b.h });
      if (b.enemy && !b.keeper && heldTillSlain(b.enemy.kind)) {
        held.add(b.enemy);
        b.enemy.stun = Math.max(b.enemy.stun ?? 0, 1);
        b.enemy.stilled = true;
      } else this.hit(b, 0, { stun: v('stun') });
    }
    if (held.size) this.still = { id, x: p.x, z: p.z, r, held };
    g.emit('skillstruck', { id, look: a.look ?? id, x: p.x, z: p.z, r, at, held: held.size });
    return true;
  }

  tickStill() {
    const g = this.game, s = this.still;
    for (const e of [...s.held]) {
      if (e.hp <= 0 || !g.enemies.includes(e)) {
        s.held.delete(e);
        continue;
      }
      e.stun = Math.max(e.stun ?? 0, 0.5);
      e.kx = e.kz = 0;
    }
    if (!s.held.size) {
      this.still = null;
      g.emit('stillend', { id: s.id, x: s.x, z: s.z, r: s.r });
    }
  }

  // Heaven cleave: no dash. The sword held out, raised as it grows huge in a golden aura, then brought down,
  // and the cut runs out along the ground, splitting whatever stands in its way (tickRite).
  cast_heaven_cleave(id, a, v, { p, dx, dz, at, power }) {
    if (this.busy) return false;
    const [ux, uz] = this.toward(p, at, dx, dz), length = v('length');
    this.spent.add(id);
    this.rite = {
      id, kind: 'cleave', phase: 'poise', t: 0, immune: true, lock: true, look: a.look ?? id, sx: p.x, sy: p.y, sz: p.z, ux, uz,
      tx: p.x + ux * length, ty: p.y, tz: p.z + uz * length, length, width: v('width'), depth: v('depth'),
      power: power * v('power'), stun: v('stun'), knock: a.knock ?? 10, great: v('great') ?? 1, done: 0, struck: new Set(), bodies: new Set(),
    };
    this.game.emit('rite', this.riteEvent({ time: CLEAVE_POISE }));
    return true;
  }

  // How far a nova reaches: its radius, growing with the caster's level (see the node's grow).
  novaRadius(a, rank = 1) {
    const base = atRank(a.radius, rank), lv = this.game.progress?.level ?? 1;
    return Math.min(a.maxRadius ?? Infinity, base + Math.max(0, lv - (a.growFrom ?? 0)) * (a.grow ?? 0));
  }

  // Cataclysmic nova: the casting circle, then the ground erupts ring by ring out from the caster (tickRite).
  cast_nova(id, a, v, { p, dx, dz, power, r }) {
    if (this.busy) return false;
    const radius = this.novaRadius(a, r);
    this.rite = {
      id, kind: 'nova', phase: 'circle', t: 0, immune: true, lock: true, look: a.look ?? id, tx: p.x, ty: p.y, tz: p.z, ux: dx, uz: dz,
      radius, power: power * v('power'), burn: v('burn') ?? 0, stun: v('stun') ?? 0, slow: v('slow') ?? 0, knock: a.knock ?? 6, rings: Math.ceil(radius / NOVA_STEP) + 1, next: 0, struck: new Set(),
      circle: a.circle ?? NOVA_CIRCLE,
    };
    // the circle sears what stands close round the caster as it is drawn
    for (const b of this.within(p.x, p.z, Math.min(NOVA_SEAR, radius * 0.5), true)) this.hit(b, this.rite.power * 0.15, { burn: this.rite.burn, slow: this.rite.slow, stun: 0.3 });
    this.game.emit('rite', this.riteEvent({ time: this.rite.circle }));
    return true;
  }

  // Cosmic rift: a channel in a circle that grows, the hand cast down, then a crack opening in space over the
  // point aimed at, that drags what is near into it (tickRite, then a 'rift' zone; see tickZones).
  cast_rift(id, a, v, { p, at, power }) {
    if (this.busy) return false;
    const g = this.game, far = Math.hypot(at.x - p.x, at.z - p.z), reach = v('range') ?? 30, k = far > reach ? reach / far : 1;
    const tx = p.x + (at.x - p.x) * k, tz = p.z + (at.z - p.z) * k, ty = g.topAt?.(tx, tz) ?? g.ground(tx, tz);
    const [ux, uz] = this.toward(p, { x: tx, z: tz }, 0, 1);
    this.rite = {
      id, kind: 'rift', phase: 'channel', t: 0, lock: true, look: a.look ?? id, tx, ty, tz, ux, uz, radius: v('radius'), power: power * v('power'),
      stun: v('stun') ?? 1, great: a.great ?? 1, channel: v('cast') ?? 2, open: v('time') ?? 3, every: a.every ?? 0.5,
    };
    g.emit('rite', this.riteEvent({ time: this.rite.channel }));
    return true;
  }

  // Ground slam: a leap three trees high, straight up, and down again onto the spot it left (tickRite).
  cast_slam(id, a, v, { p, dx, dz, power }) {
    if (this.busy) return false;
    const floor = this.game.standY(p.x, p.z);
    this.rite = {
      id, kind: 'slam', phase: 'leap', t: 0, immune: true, lock: true, hold: true, look: a.look ?? id, sx: p.x, sz: p.z, baseY: floor,
      tx: p.x, ty: floor, tz: p.z, ux: dx, uz: dz, radius: v('radius'), power: power * v('power'), stun: v('stun'), knock: a.knock ?? 3,
      height: a.height ?? SLAM_HEIGHT, from: p.y,
    };
    this.game.emit('rite', this.riteEvent({ time: SLAM_RISE, height: this.rite.height }));
    return true;
  }

  // Celestial judgment: the heavens open over the point aimed at, and a colossal sword falls into it (tickRite).
  cast_judgment(id, a, v, { p, at, power }) {
    if (this.busy) return false;
    const g = this.game, far = Math.hypot(at.x - p.x, at.z - p.z), k = far > (a.range ?? 40) ? (a.range ?? 40) / far : 1;
    const tx = p.x + (at.x - p.x) * k, tz = p.z + (at.z - p.z) * k, ty = g.topAt?.(tx, tz) ?? g.ground(tx, tz);
    const [ux, uz] = this.toward(p, { x: tx, z: tz }, 0, 1);
    this.rite = {
      id, kind: 'judgment', phase: 'open', t: 0, immune: true, lock: true, look: a.look ?? id, tx, ty, tz, ux, uz, radius: v('radius'),
      impact: power * v('impact'), power: power * v('power'), stun: v('stun'), great: v('great') ?? 1, time: v('time'), every: a.every ?? 0.6,
    };
    g.emit('rite', this.riteEvent({ time: JUDGMENT_OPEN, fall: JUDGMENT_FALL }));
    return true;
  }

  // The top layer of ground broken round (x, z), and a cross cut into it along (ux, uz) and across it; it
  // heals in time (restoreShatteredGround). Gravity Crush and Ground slam. Returns the length of an arm.
  // look: told to the view ('groundcross'), for the glow of the cut; none when the caller draws its own.
  breakCross(x, z, radius, ux, uz, look = null, floorY = null) {
    const g = this.game, days = METEOR_HEAL / (DAY_SECONDS * (g.rules?.dayLength ?? 1)), shatterAt = g.day + g.time + days;
    const floor = floorY ?? g.standY(x, z), arm = radius * 1.1, n = Math.hypot(ux, uz) || 1;
    g.carveCrater?.(x, z, radius * 0.8, 0.5, { shatterAt });
    for (const [cx, cz] of [[ux / n, uz / n], [-uz / n, ux / n]]) g.cleaveGround?.(x, z, cx, cz, -arm, arm, 0.7, 1, { floorY: floor - 1, shatterAt });
    if (look) g.emit('groundcross', { x, z, y: floor, ux: ux / n, uz: uz / n, arm, radius, look });
    return arm;
  }

  // Armament Will in a blow struck with it: black lightning from the one struck into whatever stands close
  // round it, and every blow that lands draws the hardening out a little longer (to ARMAMENT_MAX s left).
  hakiBlow(e, power) {
    const g = this.game, b = this.buffOf('armament_haki');
    if (!b) return;
    const shaken = [];
    for (const o of this.within(e.x, e.z, HAKI_SPLASH, true)) {
      if (o.enemy === e) continue;
      const d = Math.hypot(o.x - e.x, o.z - e.z) || 1;
      this.hit(o, power * 0.4, { kx: (o.x - e.x) / d, kz: (o.z - e.z) / d, shove: 3, stun: 0.35 });
      shaken.push({ x: o.x, y: o.y, z: o.z });
    }
    b.t = Math.min(ARMAMENT_MAX, b.t + HAKI_STACK);
    b.time = Math.max(b.time, b.t);
    const p = g.player;
    g.emit('hakistrike', { x: e.x, y: e.y ?? g.standY(e.x, e.z), z: e.z, fx: p.x, fy: p.y, fz: p.z, shaken, left: b.t });
  }

  tickRite(dt) {
    const g = this.game, p = g.player, r = this.rite;
    r.t += dt;
    if (r.kind === 'decree') {
      p.x = r.sx;
      p.z = r.sz;
      p.vy = 0;
      if (r.phase === 'rise') {
        p.y = r.baseY + DECREE_LIFT * ease3(r.t / DECREE_RISE);
        if (r.t < DECREE_RISE) return;
        const at = [];
        for (const b of this.within(r.sx, r.sz, r.radius, true)) {
          const d = Math.hypot(b.x - r.sx, b.z - r.sz) || 1;
          at.push({ x: b.x, y: b.y, z: b.z, h: b.h ?? 1.6 });
          this.hit(b, r.power, { kx: (b.x - r.sx) / d, kz: (b.z - r.sz) / d, shove: r.knock, stun: r.stun });
        }
        g.damageNonPlayerStructures?.(r.sx, r.sz, Math.min(8, r.radius), Math.max(4, r.power * 0.05));
        g.emit('tremor', { intensity: 0.9, x: r.sx, z: r.sz, source: 'skill' });
        // where each one stood, for the chained lightning
        return void this.setRite('release', { at: at.slice(0, 40), time: DECREE_RELEASE });
      }
      if (r.phase === 'release') {
        p.y = r.baseY + DECREE_LIFT;
        if (r.t >= DECREE_RELEASE) this.setRite('descend', { time: DECREE_DESCEND });
        return;
      }
      const floor = g.topAt?.(p.x, p.z) ?? r.baseY;
      p.y = floor + (r.baseY + DECREE_LIFT - floor) * (1 - ease3(r.t / DECREE_DESCEND));
      if (r.t >= DECREE_DESCEND) {
        p.y = floor;
        this.endRite();
      }
      return;
    }
    if (r.kind === 'cleave') {
      if (r.phase !== 'wave') {
        p.x = r.sx;
        p.z = r.sz;
      }
      if (r.phase === 'poise') {
        if (r.t >= CLEAVE_POISE) this.setRite('raise', { time: CLEAVE_RAISE });
        return;
      }
      if (r.phase === 'raise') {
        if (r.t >= CLEAVE_RAISE) this.setRite('strike', { time: CLEAVE_STRIKE });
        return;
      }
      if (r.phase === 'strike') {
        if (r.t < CLEAVE_STRIKE) return;
        g.emit('tremor', { intensity: 1, x: r.sx, z: r.sz, source: 'skill' });
        return void this.setRite('wave', { time: CLEAVE_WAVE });
      }
      // the cut runs out along the ground: what it reaches is struck once, and the ground it passes split
      const reach = r.length * Math.min(1, r.t / CLEAVE_WAVE);
      if (reach > r.done) {
        const from = r.done, half = r.width / 2;
        this.strikeStrip(r.sx + r.ux * from, r.sz + r.uz * from, r.ux, r.uz, reach - from, half, r.power, r);
        const days = CLEAVE_SCAR_DAYS;
        g.cleaveGround?.(r.sx, r.sz, r.ux, r.uz, Math.max(1.2, from), reach, half, r.depth, { floorY: r.sy - CLEAVE_DIG, shatterAt: g.day + g.time + days });
        r.done = reach;
      }
      if (r.t >= CLEAVE_WAVE + 0.3) this.endRite({ hits: r.struck.size });
      return;
    }
    if (r.kind === 'nova') {
      if (r.phase === 'circle') {
        p.x = r.tx;
        p.z = r.tz;
        if (r.t >= r.circle) {
          r.lock = r.immune = false;
          this.setRite('erupt', { rings: r.rings, every: NOVA_EVERY, step: NOVA_STEP });
          g.emit('tremor', { intensity: 0.9, x: r.tx, z: r.tz, source: 'skill' });
        }
        return;
      }
      while (r.next < r.rings && r.t >= r.next * NOVA_EVERY) this.novaRing(r, r.next++);
      if (r.next >= r.rings && r.t >= r.rings * NOVA_EVERY + 0.3) this.endRite();
      return;
    }
    if (r.kind === 'slam') {
      p.x = r.sx;
      p.z = r.sz;
      p.vy = 0;
      const top = r.baseY + r.height;
      if (r.phase === 'leap') {
        p.y = r.from + (top - r.from) * ease3(r.t / SLAM_RISE);
        if (r.t >= SLAM_RISE) this.setRite('hang', { time: SLAM_HANG });
        return;
      }
      if (r.phase === 'hang') {
        p.y = top;
        if (r.t >= SLAM_HANG) this.setRite('fall', { time: SLAM_FALL });
        return;
      }
      if (r.phase === 'fall') {
        const k = Math.min(1, r.t / SLAM_FALL);
        p.y = top - r.height * k * k;
        if (r.t < SLAM_FALL) return;
        p.y = r.baseY;
        // the blow: everything round is struck and stunned, the top layer of ground broken, and a cross
        // cut into the broken ground
        const hits = this.explode(r.sx, r.sz, r.radius, r.power, 0, r.look, { stun: r.stun, shove: r.knock, quiet: true });
        const arm = this.breakCross(r.sx, r.sz, r.radius, r.ux || 1, r.uz || 0, null, r.baseY);
        g.emit('tremor', { intensity: 0.9, x: r.sx, z: r.sz, source: 'skill' });
        return void this.setRite('impact', { hits, time: 0.35, arm });
      }
      if (r.t >= 0.35) this.endRite();
      return;
    }
    if (r.kind === 'rift') {
      if (r.phase === 'channel') {
        if (r.t >= r.channel) this.setRite('cast', { time: RIFT_GESTURE });
        return;
      }
      if (r.t < RIFT_GESTURE) return;
      // the hand comes down: the crack opens, and lives on as a zone, so the caster is free again
      this.zones.push({
        id: r.id, x: r.tx, z: r.tz, r: r.radius, subRadius: 0, t: r.open, maxT: r.open, every: r.every, wait: 0, power: r.power * 0.2, single: false, self: false,
        burn: 0, stun: 0.3, slow: 0, fear: 0, pull: true, devour: false, great: r.great, look: 'rift', fired: false, finale: r.power, finaleStun: r.stun,
      });
      this.setRite('open', { time: r.open });
      return void this.endRite();
    }
    if (r.kind === 'judgment') {
      if (r.phase === 'open') {
        if (r.t >= JUDGMENT_OPEN) this.setRite('fall', { time: JUDGMENT_FALL });
        return;
      }
      if (r.t < JUDGMENT_FALL) return;
      // the sword strikes: one great blow, a crater where it stands, and its aura burning on round it
      const hits = this.explode(r.tx, r.tz, r.radius, r.impact, 0, r.look, { stun: r.stun, great: r.great, shove: 9, quiet: true });
      const days = METEOR_HEAL / (DAY_SECONDS * (g.rules?.dayLength ?? 1));
      g.carveCrater?.(r.tx, r.tz, 3.5, 2.6, { shatterAt: g.day + g.time + days });
      g.emit('tremor', { intensity: 1, x: r.tx, z: r.tz, source: 'skill' });
      this.zones.push({
        id: r.id, x: r.tx, y: r.ty, z: r.tz, r: r.radius * 0.8, subRadius: 0, t: r.time, maxT: r.time, every: r.every, wait: r.every, power: r.power,
        single: false, self: false, burn: 0, stun: 0.4, slow: 0, fear: 0, pull: false, devour: false, great: r.great, look: r.look, fired: false, sword: true,
      });
      this.setRite('land', { hits, time: r.time });
      this.rite = null;
    }
  }

  // One ring of the nova's eruption, `i` rings out from the caster: lava pillars all round it, and what
  // stands on it struck, burned and thrown out.
  novaRing(r, i) {
    const g = this.game, d = i * NOVA_STEP, lo = Math.max(0, d - NOVA_STEP * 0.6), hi = d + NOVA_STEP * 0.6;
    for (const b of this.within(r.tx, r.tz, hi, true)) {
      const o = bodyOwner(b) ?? b, dist = Math.hypot(b.x - r.tx, b.z - r.tz);
      if (r.struck.has(o) || dist < lo - b.r * 0.5) continue;
      r.struck.add(o);
      const k = dist || 1;
      this.hit(b, r.power, { kx: (b.x - r.tx) / k, kz: (b.z - r.tz) / k, shove: r.knock, stun: r.stun, burn: r.burn, slow: r.slow, edge: r.slow ? 'frost' : null });
    }
    if (d > 0) g.damageNonPlayerStructures?.(r.tx, r.tz, hi, Math.max(2, r.power * 0.08));
    const n = i ? Math.max(5, Math.round((Math.PI * 2 * d) / 2.4)) : 1, turn = Math.random() * Math.PI * 2, points = [];
    for (let k = 0; k < n; k++) {
      const ang = turn + (k / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.3, rr = i ? d + (Math.random() - 0.5) * 0.8 : 0;
      const x = r.tx + Math.cos(ang) * rr, z = r.tz + Math.sin(ang) * rr;
      points.push({ x, y: g.topAt?.(x, z) ?? g.ground(x, z), z });
    }
    g.emit('novaring', { id: r.id, look: r.look, x: r.tx, y: r.ty, z: r.tz, ring: i, rings: r.rings, d, radius: r.radius, points });
  }

  endRite(extra = {}) {
    this.setRite('done', extra);
    this.rite = null;
  }

  // ---- every frame ----
  tick(dt) {
    const g = this.game, p = g.player;
    for (const id of Object.keys(this.cool)) if ((this.cool[id] -= dt) <= 0) delete this.cool[id];
    if (this.deathless > 0) this.deathless = Math.max(0, this.deathless - dt);
    if (this.unbroken > 0) this.unbroken = Math.max(0, this.unbroken - dt);
    p.mana = Math.min(g.maxMana, (p.mana ?? g.maxMana) + (dt * g.maxMana * (1 + g.mod('manaRegen') + (g.effectValue?.('manaRegen') ?? 0))) / MANA_REFILL);
    // healing over time: from buffs, and Evergreen whatever the stomach says
    const regen = this.buffs.reduce((s, b) => s + b.heal, 0) + g.mod('evergreen') * g.maxHealth;
    if (regen > 0 && p.health > 0) {
      if (g.healPlayer) g.healPlayer(regen * dt, 'skill regeneration');
      else p.health = Math.min(g.maxHealth, p.health + regen * dt);
    }
    const before = this.buffs.length;
    for (const b of this.buffs) b.t -= dt;
    this.buffs = this.buffs.filter((b) => b.t > 0);
    if (this.buffs.length !== before) g.clampVitals?.();
    if (this.ward && (this.ward.t -= dt) <= 0) this.ward = null;
    if (this.phoenix && (this.phoenix.t -= dt) <= 0) this.phoenix = null;
    if (this.flashImmune > 0) this.flashImmune = Math.max(0, this.flashImmune - dt);
    if (this.bladeDomes?.length) this.tickBladeDomes(dt);
    if (this.blade?.phase === 'bat') {
      this.blade.t += dt;
      this.tickBladeBat(dt);
    } else if (this.blade) this.tickBladeArt(dt);
    if (this.meteor) this.tickMeteor(dt);
    if (this.rite) this.tickRite(dt);
    if (this.still) this.tickStill();
    // a once-a-fight art is ready again once the fight is over
    if (this.spent.size && !this.game.inCombat && !this.rite) this.spent.clear();
    if (this.descent) {
      const d = this.descent;
      if (d.phase === 'leap') {
        d.t += dt;
        const k = Math.min(1, d.t / d.riseTime);
        const ease = 1 - (1 - k) ** 2;
        p.x = d.sx + (d.tx - d.sx) * HERO_DESCENT_LEAP_MULT * k;
        p.z = d.sz + (d.tz - d.sz) * HERO_DESCENT_LEAP_MULT * k;
        p.y = d.sy + (d.peakY - d.sy) * ease;
        p.vy = 0;
        if (d.t >= d.riseTime) {
          d.phase = 'hover';
          d.hoverTime = 0;
        }
      } else if (d.phase === 'hover') {
        d.hoverTime += dt;
        p.y = d.peakY;
        p.vy = 0;
        if (d.hoverTime >= d.maxHover) {
          this.confirmHeroDescent();
        }
      } else if (d.phase === 'plunge') {
        d.diveT += dt;
        const k = Math.min(1, d.diveT / d.diveTime);
        const ease = k * k;
        p.x = d.sx + (d.tx - d.sx) * k;
        p.z = d.sz + (d.tz - d.sz) * k;
        p.y = d.sy + (d.ty - d.sy) * ease;
        p.vy = -28;
        if (d.diveT >= d.diveTime) {
          this.descent = null;
          this.finishHeroDescent(d);
        }
      }
    }
    if (this.dash) {
      // Clamp the final frame's delta to remaining dash time so irregular frame rates do not
      // overshoot the aimed landing reticle distance, and clear floating-point residue.
      const stepDt = Math.min(dt, this.dash.t);
      const steps = 4;
      for (let i = 0; i < steps; i++) this.dashStep((this.dash.dx * stepDt) / steps, (this.dash.dz * stepDt) / steps);
      if ((this.dash.t -= dt) <= 1e-9) this.dash = null;
    }
    // what burns, and the marks that fade
    for (const e of [...g.enemies]) {
      if (e.mark && (e.mark.t -= dt) <= 0) e.mark = null;
      if (e.weak > 0) e.weak = Math.max(0, e.weak - dt);
      if (e.rage > 0) e.rage = Math.max(0, e.rage - dt);
      if (e.burn) {
        g.harmEnemy(e, e.burn.dps * dt); // a great creature's gates hold against fire too
        if ((e.burn.t -= dt) <= 0) e.burn = null;
        if (e.hp <= 0) g.killEnemy(e);
      }
    }
    this.tickShots(dt);
    this.tickZones(dt);
  }

  /**
   * Advances active magic projectiles each simulation tick, resolving direct hits, piercing AoE
   * bursts, elemental lightning/cosmic chains, and Black Hole singularity blooms.
   *
   * How: Integrates `(vx, vy, vz)` over `dt`, detects terrain/wall stops (`arrowStop`) and creature
   * collisions (`flyingInto`), and ensures weapons with combined `radius` + `chain` or `radius` +
   * `pierce` trigger their full explosion, chain arcs, and per-impact VFX on contact rather than
   * skipping chain or waiting until max range.
   * Why: Previously `if (!s.radius)` skipped `chainFrom` on every AoE chaining staff (`astral_weaver_staff`,
   * `cosmos_staff`, `sss_celestial_staff`, `ex_staff`, `chronicle_staff`) and skipped damage on
   * piercing AoE blasts until they hit a distant wall.
   * Benefits:
   * - Every rod and staff delivers 100% of the effects promised in its weapon description.
   * - Emits `'magicimpact'` on direct hits so piercing lances trigger true elemental impact bursts.
   *
   * @param {number} dt - Frame delta in seconds.
   * @returns {void}
   */
  tickShots(dt) {
    const g = this.game;
    for (const s of [...this.shots]) {
      const step = Math.hypot(s.vx, s.vy ?? 0, s.vz) * dt;
      s.x += s.vx * dt;
      s.y += (s.vy ?? 0) * dt;
      s.z += s.vz * dt;
      s.left -= step;
      let done = s.left <= 0;
      s.wet ??= g.submerged; // cast from under the sea: it flies on through the water
      const ground = g.arrowStop({ x: s.x, y: s.y, z: s.z }, s.wet);
      if (ground) done = true;
      let firstHit = null;
      for (const b of this.flyingInto(s.x, s.z)) {
        const who = bodyOwner(b);
        if (s.struck.has(who) || Math.abs(s.y - b.y - b.h * 0.5) > b.h * 0.5 + 1.2) continue;
        s.struck.add(who);
        firstHit ??= b;
        if (s.blackhole) {
          done = true;
          break;
        }
        if (!s.radius) {
          const speed = Math.hypot(s.vx, s.vz) || 1;
          this.hit(b, s.power, {
            kx: s.vx / speed, kz: s.vz / speed, shove: 4, stun: s.stun ?? 0.3, burn: s.burn,
            slow: s.slow ?? 0, edge: s.edge ?? (s.look === 'frost' ? 'frost' : null), great: s.great,
          });
          g.emit('magicimpact', { x: b.x, y: b.y + b.h * 0.55, z: b.z, look: s.look, id: s.id, edge: s.edge ?? null, charge: s.charge ?? 0 });
          if (s.chain > 0) this.chainFrom(b, s.power * 0.72, s.chain, s.leap ?? 5, s.struck, s.look);
          if (s.storm && !s.stormed) {
            s.stormed = true;
            this.spawnStormZone({
              id: s.id, x: b.x, y: b.y, z: b.z,
              radius: s.storm.radius, time: s.storm.time, every: s.storm.every,
              power: s.power * (s.storm.powerMul ?? 0.65), stun: s.storm.stun ?? 0.55, great: s.great ?? 1.2,
            });
          }
        } else if (s.pierce) {
          this.explode(b.x, b.z, s.radius, s.power, s.burn, s.look, {
            slow: s.slow ?? 0, stun: s.stun ?? 0.35, pull: !!s.pull, great: s.great, edge: s.edge ?? null,
          });
          if (s.chain > 0) this.chainFrom(b, s.power * 0.65, s.chain, s.leap ?? 6, s.struck, s.look);
          s.bursted = true;
        }
        if (!s.pierce) {
          done = true;
          break;
        }
      }
      if (done) {
        if (s.blackhole) {
          const r = s.radius || 5.2;
          const seedR = Math.max(1.5, r * 0.26);
          const hitY = Number.isFinite(s.y) ? s.y : (g.topAt ? g.topAt(s.x, s.z) : g.ground(s.x, s.z));
          this.explode(s.x, s.z, seedR, s.power * 0.35, 0, 'blackhole', { stun: s.stun ?? 0.5, pull: true, great: s.great });
          this.spawnBlackHoleZone({
            id: s.id, x: s.x, y: hitY, z: s.z, radius: r, time: s.time ?? 3.2, every: s.every ?? 0.35,
            power: s.power * 0.52, stun: s.stun ?? 0.5, slow: s.slow ?? 2.5, great: s.great ?? 2.0,
          });
          g.devourGround?.(s.x, s.z, seedR, 0.5, { centerY: hitY });
        } else if (s.radius && !s.bursted) {
          this.explode(s.x, s.z, s.radius, s.power, s.burn, s.look, { slow: s.slow ?? 0, stun: s.stun ?? 0.35, pull: !!s.pull, great: s.great, edge: s.edge ?? null });
          if (s.chain > 0) {
            const origin = firstHit ?? this.within(s.x, s.z, s.radius, true)[0];
            if (origin) this.chainFrom(origin, s.power * 0.65, s.chain, s.leap ?? 6, s.struck, s.look);
          }
        } else {
          g.damageNonPlayerStructures?.(s.x, s.z, Math.max(1.2, s.radius || 1.2), Math.max(1.5, s.power * 0.1));
          if (s.storm && !s.stormed) {
            s.stormed = true;
            this.spawnStormZone({
              id: s.id, x: s.x, y: s.y, z: s.z,
              radius: s.storm.radius, time: s.storm.time, every: s.storm.every,
              power: s.power * (s.storm.powerMul ?? 0.65), stun: s.storm.stun ?? 0.55, great: s.great ?? 1.2,
            });
          }
        }
        this.shots.splice(this.shots.indexOf(s), 1);
      }
    }
  }

  /**
   * Arcs lightning or cosmic starlight from an initial projectile hit to nearby targets.
   *
   * How: Walks up to `leaps` unhit targets within `leap` tiles, dealing reduced shock damage and
   * emitting a `lightning` event tagged with `look` so the renderer tints thunder, astral, and
   * sovereign decree arcs accurately.
   * Why: Enables storm, astral, and celestial magic weapons to visibly chain energy across clusters.
   * Benefits: Reuses existing `within`, `hit`, and `lightning` FX pipelines with distinct visual themes.
   *
   * @param {Object} first - First struck target body.
   * @param {number} power - Damage per chain leap.
   * @param {number} leaps - Maximum number of secondary targets.
   * @param {number} leap - Maximum leap distance in tiles.
   * @param {Set<Object>} struck - Already-hit target set.
   * @param {string} [look='lightning'] - Visual theme key (`'lightning' | 'stars' | 'space' | 'decree'`).
   * @returns {void}
   */
  chainFrom(first, power, leaps, leap, struck, look = 'lightning') {
    const path = [{ x: first.x, y: first.y + (first.h ?? 1.2) * 0.6, z: first.z }];
    let cur = first;
    for (let i = 0; cur && i < leaps; i++) {
      const from = cur;
      cur = this.within(from.x, from.z, leap, true).filter((o) => !struck.has(bodyOwner(o)))
        .sort((m, n) => Math.hypot(m.x - from.x, m.z - from.z) - Math.hypot(n.x - from.x, n.z - from.z))[0];
      if (!cur) break;
      struck.add(bodyOwner(cur));
      path.push({ x: cur.x, y: cur.y + (cur.h ?? 1.2) * 0.6, z: cur.z });
      this.hit(cur, power, { shove: 0, stun: 0.35 });
    }
    if (path.length > 1) this.game.emit('lightning', { path, look });
  }

  // A blast of radius r at (x, z); returns how many it struck. y: a blast up in the air, which reaches
  // only what is within r of that height too; quiet: the caller shows the blast itself (no 'skillburst').
  explode(x, z, r, power, burn, look, { stun = 0.3, slow = 0, fear = 0, pull = false, great = 1, shove = 4, edge = null, y = null, quiet = false, art = null } = {}) {
    this.game.damageNonPlayerStructures?.(x, z, r, Math.max(1.5, power * 0.1));
    // fire burns what grows there (trees, bushes, crops), and the buildings it reaches catch light
    if (burn > 0 && (look === 'fire' || look === 'embers')) this.game.scorch?.(x, z, r);
    this.game.alertSettlementAt?.(x, z, r, 'assault');
    let struck = 0;
    for (const b of this.within(x, z, r, true)) {
      if (y !== null && (y < b.y - r || y > b.y + (b.h ?? 1) + r)) continue;
      struck++;
      const d = Math.hypot(b.x - x, b.z - z) || 1;
      const kx = pull ? (x - b.x) / d : (b.x - x) / d;
      const kz = pull ? (z - b.z) / d : (b.z - z) / d;
      this.hit(b, power, { kx, kz, shove: pull ? Math.min(7, d * 1.4) : shove, stun, slow, fear, burn, great, edge: edge ?? (look === 'frost' || look === 'blizzard' ? 'frost' : null) });
    }
    // pull: it drags what it strikes in, so the view draws it collapsing inward rather than blowing out
    if (!quiet) this.game.emit('skillburst', pull ? { x, z, r, look, pull } : art ? { x, z, r, look, art } : { x, z, r, look });
    return struck;
  }

  tickZones(dt) {
    const g = this.game, p = g.player;
    for (const zn of [...this.zones]) {
      if (zn.self) [zn.x, zn.z] = [p.x, p.z];
      // Two-stage Black Hole lifecycle:
      // 1) Float above impact (`y = floatY`) while expanding from small seed to large singularity (`progress 0 -> 0.48`).
      // 2) After reaching big size (`progress >= 0.48`), sink steadily downward into the earth (`sink 0 -> maxSink`)
      //    while continuing to expand, devour surroundings around its elevation, and vanish once submerged.
      if (zn.maxR && zn.maxLife) {
        const progress = Math.min(1, Math.max(0, 1 - zn.t / zn.maxLife));
        zn.growth = Math.min(1, 0.24 + 0.76 * progress);
        zn.r = zn.maxR * zn.growth;
        if (zn.devour) {
          const sinkPhase = progress > 0.48 ? (progress - 0.48) / 0.52 : 0;
          zn.sink = sinkPhase * (zn.maxSink ?? 3.0);
          if (Number.isFinite(zn.floatY)) zn.y = zn.floatY - zn.sink;
        }
      }
      if (zn.pull || zn.devour) {
        const pullRadius = Math.max(zn.r * (zn.look === 'rift' ? 1.8 : 1.35), 3.2);
        for (const b of this.within(zn.x, zn.z, pullRadius, true)) {
          if (b.animal?.tame) continue;
          const dx = zn.x - b.x, dz = zn.z - b.z, dist = Math.hypot(dx, dz);
          const pullRate = Math.min(dist, (zn.devour ? 4.2 + (zn.growth ?? 1) * 3.0 : zn.look === 'rift' ? 5 : 3.4) * dt);
          const ref = b.enemy ?? b.soldier ?? b.mercenary ?? b.animal ?? b.keeper;
          if (ref && dist > 0.3) {
            ref.x += (dx / dist) * pullRate;
            ref.z += (dz / dist) * pullRate;
          }
          if (ref && Number.isFinite(ref.y)) {
            const targetY = Number.isFinite(zn.y) ? zn.y : g.standY(ref.x, ref.z);
            const floorY = g.standY(ref.x, ref.z);
            if (ref.y > targetY + 0.2) ref.y = Math.max(floorY, ref.y - 14 * dt);
            else if (zn.sink <= 0.1 && ref.y < targetY - 0.3) ref.y = Math.min(targetY, ref.y + 4 * dt);
          }
          if (b.enemy) b.enemy.slow = Math.max(b.enemy.slow ?? 0, 0.5);
        }
      }
      zn.wait -= dt;
      zn.t -= dt;
      // a shower's stars fall for longer than the gap between them: once its time is up it calls no more
      if (zn.wait <= 0 && !(zn.shower && zn.t <= 0)) {
        if (zn.haki) {
          const tally = this.overawe(zn);
          if (!zn.fired) g.toast(aweReport(tally));
        } else if (zn.single) {
          const all = this.within(zn.x, zn.z, zn.r, true).filter((b) => b.enemy || b.keeper || b.soldier || b.mercenary);
          const b = all[(Math.random() * all.length) | 0];
          if (zn.look === 'thunder') {
            const ang = Math.random() * Math.PI * 2, dist = Math.random() * zn.r * 0.7;
            const tx = b ? b.x : zn.x + Math.cos(ang) * dist, tz = b ? b.z : zn.z + Math.sin(ang) * dist;
            const gy = g.topAt ? g.topAt(tx, tz) : g.ground(tx, tz);
            g.emit('lightning', { path: [{ x: tx, y: gy + 18, z: tz }, { x: tx, y: gy + 0.5, z: tz }], look: 'thunder' });
            const shocked = this.within(tx, tz, 1.8, true);
            if (b && !shocked.includes(b)) shocked.unshift(b);
            for (const target of shocked) {
              this.hit(target, target === b ? zn.power : zn.power * 0.65, { stun: zn.stun || 0.6, burn: zn.burn, great: zn.great });
            }
            g.damageNonPlayerStructures?.(tx, tz, 1.8, Math.max(2, zn.power * 0.12));
            g.alertSettlementAt?.(tx, tz, 2.5, 'assault');
            g.emit('skillburst', { x: tx, z: tz, r: 1.6, look: 'thunder' });
          } else if (b) {
            this.hit(b, zn.power, { stun: zn.stun || 0.2, burn: zn.burn, great: zn.great });
            // strike: one blow from the sky onto one body (a star, a judgment), seen coming down onto it
            g.emit('skillburst', { x: b.x, z: b.z, r: 1, look: zn.look, strike: true, y: b.y, h: b.h ?? 1.6 });
          }
        } else if (zn.subRadius > 0) {
          // most meteors come down on a creature inside the circle; the rest anywhere in it
          const foes = this.within(zn.x, zn.z, zn.r, true).filter((b) => b.enemy || b.keeper || b.soldier || b.mercenary);
          const ang = Math.random() * Math.PI * 2, dist = Math.random() * zn.r * 0.7;
          const foe = foes.length && (zn.self || Math.random() < STRIKE_SPOT) ? foes[(Math.random() * foes.length) | 0] : null;
          const mx = foe ? foe.x : zn.x + Math.cos(ang) * dist, mz = foe ? foe.z : zn.z + Math.sin(ang) * dist;
          // it is seen falling first, and strikes when it lands (below)
          (zn.falling ??= []).push({ x: mx, z: mz, t: zn.fallTime ?? METEOR_FALL });
        } else {
          const pulseScale = zn.growth ? 0.55 + 0.55 * zn.growth : 1;
          if (zn.devour) {
            const carveY = Number.isFinite(zn.startY) ? Math.min(zn.startY, zn.y ?? zn.startY) : null;
            g.devourGround?.(zn.x, zn.z, zn.r, 0.45 + (zn.growth ?? 1) * 0.95, { centerY: carveY });
          }
          this.explode(zn.x, zn.z, zn.r, zn.power * pulseScale, zn.burn, zn.look, { stun: zn.stun, slow: zn.slow, fear: zn.fear, pull: zn.pull, great: zn.great, art: zn.art });
          if (zn.crack && !zn.fired) this.breakCross(zn.x, zn.z, zn.r, zn.ux ?? 1, zn.uz ?? 0, zn.look);
          if (zn.shatter) {
            const days = METEOR_HEAL / (DAY_SECONDS * (g.rules?.dayLength ?? 1));
            g.carveCrater?.(zn.x, zn.z, Math.min(6, zn.r * 0.8), Math.min(2.8, 1.2 + zn.r * 0.2), { shatterAt: g.day + g.time + days });
            g.emit('meteorcast', { phase: 'land', id: zn.id, look: zn.art, tx: zn.x, ty: zn.y, tz: zn.z, radius: zn.r });
          }
        }
        zn.wait = zn.every || Infinity;
        zn.fired = true;
      }
      for (const m of [...(zn.falling ?? [])]) {
        if ((m.t -= dt) > 0) continue;
        zn.falling.splice(zn.falling.indexOf(m), 1);
        const shower = zn.look === 'stars';
        this.explode(m.x, m.z, zn.subRadius, zn.power, zn.burn, shower ? 'stars' : 'meteor', { stun: zn.stun || 0.4, slow: zn.slow, great: zn.great, art: shower ? null : zn.look });
      }
      if (zn.fired && zn.t <= 0 && !zn.falling?.length) {
        this.zones.splice(this.zones.indexOf(zn), 1);
        // Cosmic rift closes with one last blow on all it drew in
        if (zn.finale) this.explode(zn.x, zn.z, zn.r, zn.finale, 0, 'space', { stun: zn.finaleStun, great: zn.great, pull: true });
      }
    }
  }
}
