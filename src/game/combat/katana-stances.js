// The three katana stances. Each has its own pose, attack chain and rule, so a player sees the
// combat role at a glance (render/sword-poses.js draws the poses).
//   Middle:   balanced. Three fast cuts, and a guard that blocks and deflects.
//   High:     guard break. Two slow, heavy cuts, 30% slower walk, no guard.
//   Sheathed: burst movement. Hold to charge, let go to dash 5 tiles through every foe on the line,
//             press again just after to snap the blade home for more damage.
// The game owns one KatanaStances (game.katana). main.js feeds it the attack and guard input and
// game.tick advances it; game.hurt asks it whether a blow was blocked.
import { ENEMY_KINDS } from '../simulation/game.js';
import { isGreat } from '../creatures/mythics.js';
import { isKatana } from '../equipment/katanas.js';
import { ITEMS } from '../equipment/items.js';

export const STANCE_ORDER = Object.freeze(['middle', 'high', 'sheathed']);

/**
 * reach: tiles a cut reaches past the body's edge. walk: share of walking speed in the stance.
 * Moves (times in seconds at the base swing speed):
 *   time  - the whole move; hit - when it lands; cancel - when the next move of the chain may start
 *   power - times the weapon's blow; arc - half the angle of the cut in front, in radians
 *   push  - tiles a light foe is pushed back; step - tiles the body steps forward first
 *   pierce - goes through a foe's resistance and its footing; pin - seconds the foe cannot move
 *   warn  - seconds of wind-up that warn the foe; guardBreak - ends a rallying boss's guard
 *   shock - radius of the shockwave on the ground; launch - tiles a small foe is thrown up
 */
export const KATANA_STANCES = Object.freeze({
  middle: {
    name: 'Middle stance', role: 'Balanced combat', reach: 2, walk: 1, guard: true, pose: 'middle',
    moves: [
      { id: 'diagonal', name: 'Diagonal cut', time: 0.42, hit: 0.17, cancel: 0.26, power: 1, arc: 0.6 },
      { id: 'horizontal', name: 'Horizontal cut', time: 0.42, hit: 0.17, cancel: 0.26, power: 1, arc: 1.3, push: 1 },
      { id: 'thrust', name: 'Forward thrust', time: 0.5, hit: 0.2, cancel: 0.36, power: 1.35, arc: 0.4, step: 2, pierce: true, pin: 0.3 },
    ],
  },
  high: {
    name: 'High stance', role: 'Guard break', reach: 3, walk: 0.7, guard: false, pose: 'high',
    moves: [
      { id: 'cleave', name: 'Overhead cleave', time: 1.0, warn: 0.4, hit: 0.5, cancel: 1, power: 2.2, arc: 0.5, guardBreak: true, shock: 2, stun: 0.6 },
      { id: 'rising', name: 'Rising cut', time: 0.85, hit: 0.35, cancel: 1, power: 1.8, arc: 0.7, launch: 2 },
    ],
  },
  sheathed: {
    name: 'Sheathed stance', role: 'Burst movement', reach: 5, walk: 1, guard: false, pose: 'sheathed',
    charge: 0.6, dash: 5, dashTime: 0.15, width: 0.8, power: 1.6, snapWindow: 0.3, snapShare: 0.75,
    // pose clocks only: the dash and the snap strike in dashCut and scabbardSnap
    moves: [
      { id: 'dash', name: 'Dash cut', time: 0.45 },
      { id: 'snap', name: 'Scabbard snap', time: 0.3 },
    ],
  },
});

const BASE_SWING = 0.32; // Game.swingTime with no edge or skill: moves keep their listed times at it
const COMBO_RESET = 0.6; // seconds at rest before the chain starts again from its first move
const DEFLECT = 0.2; // seconds after the guard goes up in which a blow is deflected, not blocked
const GUARD_FRONT = Math.cos(1.3); // the guard covers blows from within 75 degrees of the facing
const BLOCK_COST = 1.5; // stamina a blocked blow costs (of MAX_STAMINA 10); a great creature's costs double
const GUARD_BROKEN = 0.8; // seconds the guard cannot go up after stamina runs out under it
const DEFLECT_STUN = 0.6; // seconds a deflected attacker reels (half for a great creature)
const GUARD_WALK = 0.5; // walking speed with the guard up
const CHARGE_WALK = 0.5; // and in the charge's low crouch
const STEP_TIME = 0.12; // seconds the thrust's step takes
const STEP_SHORT = 0.9; // the step stops this far short of the foe's body
const PUSH_STUN = 0.25; // seconds a push takes: shove = push / PUSH_STUN
const LIGHT_SIZE = 1.3; // a foe no bigger than this is light (pushed back); not great
const SMALL_SIZE = 1.2; // and no bigger than this is small (thrown up)
const TOSS_TIME = 0.7; // seconds a thrown foe is in the air
const SHOCK_SHARE = 0.6; // of the cleave's power the shockwave deals to the others it reaches
const PIN_GUARD = 0.3; // a pierced foe also loses its footing (poise) this long

const great = (e) => isGreat(ENEMY_KINDS[e.kind]?.tier);
const sizeOf = (e) => ENEMY_KINDS[e.kind]?.size ?? 1;
const clamp01 = (t) => Math.max(0, Math.min(1, t));

/** How high a thrown foe is above its feet now (render/characters.js adds it when drawing). */
export const tossHeight = (e) => {
  const t = e?.toss;
  if (!t) return 0;
  const u = clamp01(t.t / t.time);
  return 4 * t.h * u * (1 - u);
};

export class KatanaStances {
  constructor(game) {
    this.game = game;
    this.stance = 'middle';
    this.facing = 0;
    this.serial = 0; // counts moves started, so the pose blends out of the last one
    this.guardHeld = false;
    this.clear();
  }

  clear() {
    this.move = null; // { i, def, t, time, hit, cancel, struck }
    this.next = 0;
    this.queued = false;
    this.rest = Infinity;
    this.charge = null; // { t, ready }
    this.dash = null; // { t, time, from, ux, uz }
    this.snap = null; // { t, targets }
    this.snapQueued = false;
    this.guard = null; // { t }
    this.guardLock = 0;
  }

  get armed() { return isKatana(this.game.held?.id); }
  get spec() { return KATANA_STANCES[this.stance]; }
  get pace() { return Math.max(0.5, (this.game.swingTime ?? BASE_SWING) / BASE_SWING); }
  get busy() { return !!(this.move || this.dash || this.charge); }
  /** The body is carried by the move (the dash, the thrust's step): the stick does not steer it. */
  get lock() { return !!this.dash || (!!this.move?.def.step && this.move.t < STEP_TIME); }
  get noJump() { return !!this.charge; }
  get guarding() { return !!this.guard && this.armed && this.spec.guard && !this.move; }
  get walk() {
    if (!this.armed) return 1;
    return this.spec.walk * (this.guarding ? GUARD_WALK : 1) * (this.charge ? CHARGE_WALK : 1);
  }

  setStance(name) {
    if (!KATANA_STANCES[name] || name === this.stance) return false;
    this.stance = name;
    this.clear();
    this.game.emit('katanastance', { stance: name, name: KATANA_STANCES[name].name, role: KATANA_STANCES[name].role });
    return true;
  }

  cycle() { return this.setStance(STANCE_ORDER[(STANCE_ORDER.indexOf(this.stance) + 1) % STANCE_ORDER.length]); }

  /** The way the body faces while no move holds it (main.js sends it each frame). */
  aim(facing) { if (!this.busy) this.facing = facing; }

  /** The attack input went down (or is held, in the middle and high stances). Returns true when used. */
  press(facing = this.facing) {
    if (!this.armed) return false;
    this.guard = null;
    if (this.stance === 'sheathed') {
      if (this.snap) return this.scabbardSnap();
      if (this.dash) return (this.snapQueued = true); // a quick second press snaps as the dash ends
      if (this.busy) return false;
      this.facing = facing;
      this.charge = { t: 0, ready: false };
      this.game.emit('katanacharge', { stance: this.stance });
      return true;
    }
    if (this.move) {
      if (this.move.t < this.move.cancel) {
        this.queued = true;
        return true;
      }
    } else this.facing = facing;
    this.start();
    return true;
  }

  /** The attack input came up: a charge that is ready dashes, one that is not is dropped. */
  release() {
    const c = this.charge;
    if (!c) return false;
    this.charge = null;
    if (!c.ready) return false;
    return this.dashCut();
  }

  /** The guard input, held or let go. The guard only rises in a stance that has one, between moves. */
  setGuard(on) {
    this.guardHeld = !!on;
    if (!on) this.guard = null;
    else if (!this.guard && this.canGuard()) this.raiseGuard(0);
    return !!this.guard;
  }

  canGuard() { return this.armed && this.spec.guard && !this.busy && this.guardLock <= 0; }

  raiseGuard(t) {
    this.guard = { t };
    this.game.emit('katanaguard', { kind: 'raise' });
  }

  /** The nearest foe in front within `range` tiles of the body's edge (a wider cone than any cut). */
  foeAhead(range = this.spec.reach, cone = 1.2, facing = this.facing) {
    const p = this.game.player, ux = Math.sin(facing), uz = Math.cos(facing);
    let best = null, bestD = Infinity;
    for (const b of this.bodies(range)) {
      const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz), edge = d - (b.r ?? 0.4) * 0.5;
      const ahead = d > 0.01 ? (dx * ux + dz * uz) / d : 1;
      if (edge > range || (ahead < Math.cos(cone) && edge > 0.6)) continue;
      const score = edge + (1 - ahead) * 0.9;
      if (score < bestD) {
        best = b;
        bestD = score;
      }
    }
    return best;
  }

  // What a cut can reach: hostile bodies within `range` of the body's edge, not far above or below.
  bodies(range) {
    const g = this.game, p = g.player;
    if (!g.actives?.within) return [];
    return g.actives.within(p.x, p.z, range + 2, false).filter((b) => Math.hypot(b.x - p.x, b.z - p.z) - (b.r ?? 0.4) * 0.5 <= range &&
      !(Number.isFinite(b.y) && Number.isFinite(p.y) && Math.abs(b.y - p.y) > 2.5 + (b.r ?? 0)));
  }

  // The next move of the chain: it turns to the nearest foe in front, and the thrust steps in.
  start() {
    const g = this.game, p = g.player, s = this.spec;
    if (this.rest > COMBO_RESET * this.pace) this.next = 0;
    const i = this.next % s.moves.length, def = s.moves[i], pace = this.pace;
    const foe = this.foeAhead(s.reach + (def.step ?? 0));
    if (foe) this.facing = Math.atan2(foe.x - p.x, foe.z - p.z);
    this.move = { i, def, t: 0, time: def.time * pace, hit: def.hit * pace, cancel: def.cancel * pace, struck: false };
    this.next = i + 1;
    this.queued = false;
    this.rest = 0;
    this.serial++;
    if (def.step) {
      const gap = foe ? Math.hypot(foe.x - p.x, foe.z - p.z) - (foe.r ?? 0.4) * 0.5 - STEP_SHORT : def.step;
      this.carry(Math.max(0, Math.min(def.step, gap)), STEP_TIME);
    }
    g.emit('katanamove', { stance: this.stance, move: def.id, x: p.x, z: p.z, facing: this.facing, warn: def.warn ?? 0 });
  }

  // Moves the body `dist` tiles along the facing over `time` s (Actives' dash: through foes, unhurt).
  carry(dist, time) {
    const a = this.game.actives;
    if (!a || dist <= 0.05) return;
    const ux = Math.sin(this.facing), uz = Math.cos(this.facing);
    a.dash = { dx: (ux * dist) / time, dz: (uz * dist) / time, t: time, climb: 0.6 };
  }

  tick(dt) {
    this.tickTossed(dt);
    if (!this.armed) {
      if (this.busy || this.guard || this.snap) this.clear();
      return;
    }
    if (this.guardLock > 0) this.guardLock = Math.max(0, this.guardLock - dt);
    if (this.guard) this.guard.t += dt;
    else if (this.guardHeld && this.canGuard()) this.raiseGuard(DEFLECT); // risen again after a move: no deflect
    const m = this.move;
    if (m) {
      m.t += dt;
      if (!m.struck && m.t >= m.hit) {
        m.struck = true;
        this.resolve(m);
      }
      if (this.queued && m.t >= m.cancel) this.start();
      else if (m.t >= m.time) this.move = null;
    } else this.rest += dt;
    const c = this.charge;
    if (c) {
      c.t += dt;
      if (!c.ready && c.t >= this.spec.charge) {
        c.ready = true;
        const p = this.game.player;
        this.game.emit('katanacharged', { x: p.x, y: p.y, z: p.z });
      }
    }
    if (this.dash && (this.dash.t += dt) >= this.dash.time) this.endDash();
    if (this.snap && (this.snap.t += dt) > this.spec.snapWindow) this.snap = null;
  }

  // A middle or high cut lands: on everything in its arc, the nearest taking the full weapon blow.
  resolve(m) {
    const g = this.game, p = g.player, def = m.def, s = this.spec;
    if (!def.power) return;
    const ux = Math.sin(this.facing), uz = Math.cos(this.facing);
    const inArc = this.bodies(s.reach).filter((b) => {
      const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz);
      return d <= 0.6 + (b.r ?? 0.4) * 0.5 || (dx * ux + dz * uz) / d >= Math.cos(def.arc);
    }).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    inArc.forEach((b, n) => this.blow(b, def.power, def, n === 0));
    let shocked = [];
    if (def.shock) {
      const reach = Math.min(s.reach, 1.6), x = p.x + ux * reach, z = p.z + uz * reach;
      shocked = g.actives.within(x, z, def.shock, false).filter((b) => !inArc.includes(b));
      for (const b of shocked) this.blow(b, def.power * SHOCK_SHARE, { stun: 0.4 }, false);
      g.emit('katanashock', { x, z, r: def.shock });
    }
    g.emit('katanahit', { stance: this.stance, move: def.id, n: inArc.length + shocked.length, x: p.x, z: p.z, facing: this.facing });
  }

  // One body takes a cut. The first creature takes the full weapon blow (Game.attack: its edge, its
  // lightning, its cleave); the others take the move's power, as a skill's area does.
  blow(b, power, how, first) {
    const g = this.game, p = g.player, d = Math.hypot(b.x - p.x, b.z - p.z) || 1;
    const kx = (b.x - p.x) / d, kz = (b.z - p.z) / d;
    if (!b.enemy) {
      g.actives.hit(b, g.attackPower * power, { kx, kz, shove: how.push ? how.push / PUSH_STUN : 0, stun: how.pin ?? how.stun ?? 0.25 });
      return;
    }
    const e = b.enemy, heavy = great(e) || sizeOf(e) > LIGHT_SIZE;
    if (how.guardBreak && e.rally > 0) {
      e.rally = 0;
      g.emit('guardbreak', { x: e.x, y: e.y, z: e.z });
    }
    // A plain cut staggers as any blow does (poise lets a creature strike back between staggers); a
    // move whose effect is the stagger (push, pin, launch, the cleave) always lands it.
    const pushed = how.push && !heavy, force = !!(pushed || how.pin || how.launch || how.guardBreak);
    const stun = how.pin ?? how.stun ?? (pushed ? PUSH_STUN : 0.25);
    const shove = pushed ? how.push / PUSH_STUN : how.pin || how.launch ? 0 : 4;
    const blow = { power, stun, shove, kx, kz, force, pierce: !!how.pierce };
    if (first) g.attack(e, blow);
    else {
      const def = g.held ? ITEMS[g.held.id] : null;
      g.woundEnemy(e, g.attackPower * power * (def?.great && great(e) ? def.great : 1), g.held?.e ?? null, kx, kz, stun, shove, { melee: true, force, pierce: !!how.pierce });
    }
    if (how.pierce && g.enemies.includes(e)) e.poise = Math.max(e.poise ?? 0, PIN_GUARD);
    if (how.launch && g.enemies.includes(e) && !great(e) && sizeOf(e) <= SMALL_SIZE) {
      e.toss = { t: 0, time: TOSS_TIME, h: how.launch };
      e.stun = Math.max(e.stun ?? 0, TOSS_TIME);
      e.kx = e.kz = 0;
    }
  }

  // The charge was ready and let go: turn to the nearest foe within reach and dash through it.
  dashCut() {
    const g = this.game, p = g.player, s = this.spec;
    const foe = this.foeAhead(s.reach, Math.PI);
    if (foe) this.facing = Math.atan2(foe.x - p.x, foe.z - p.z);
    const ux = Math.sin(this.facing), uz = Math.cos(this.facing);
    this.dash = { t: 0, time: s.dashTime, from: { x: p.x, z: p.z }, ux, uz };
    this.carry(s.dash, s.dashTime);
    this.pose(0);
    g.emit('katanadash', { x: p.x, y: p.y, z: p.z, ux, uz, length: s.dash });
    return true;
  }

  // The dash is over: every body on the line from where it started to where the body stands is cut.
  endDash() {
    const g = this.game, p = g.player, s = this.spec, d = this.dash;
    this.dash = null;
    const ax = d.from.x, az = d.from.z, lx = p.x - ax, lz = p.z - az, len = Math.hypot(lx, lz);
    const near = (b) => {
      const u = len > 1e-6 ? Math.max(0, Math.min(1, ((b.x - ax) * lx + (b.z - az) * lz) / (len * len))) : 0;
      return Math.hypot(b.x - ax - lx * u, b.z - az - lz * u) <= s.width + (b.r ?? 0.4) * 0.5;
    };
    const cut = g.actives.within(ax + lx / 2, az + lz / 2, len / 2 + s.width + 1.5, false).filter(near)
      .sort((a, b) => Math.hypot(a.x - ax, a.z - az) - Math.hypot(b.x - ax, b.z - az));
    cut.forEach((b, n) => this.blow(b, s.power, { stun: 0.35 }, n === 0));
    this.snap = { t: 0, targets: cut };
    g.emit('katanacut', { from: { x: ax, z: az }, to: { x: p.x, z: p.z }, y: p.y, n: cut.length });
    if (this.snapQueued) this.scabbardSnap();
    this.snapQueued = false;
  }

  // Pressed again just after the dash: the blade goes home, and every body the dash cut takes more.
  scabbardSnap() {
    const g = this.game, s = this.spec, { targets } = this.snap;
    this.snap = null;
    const left = targets.filter((b) => (b.enemy ? g.enemies.includes(b.enemy) : g.stillThere?.(b) ?? true));
    for (const b of left) this.blow(b, s.power * s.snapShare, { stun: 0.3 }, false);
    this.pose(1);
    g.emit('katanasnap', { x: g.player.x, y: g.player.y, z: g.player.z, at: left.map((b) => ({ x: b.x, y: b.y, z: b.z })) });
    return true;
  }

  // A pose clock with no strike of its own (the sheathed stance's dash and snap).
  pose(i) {
    const def = this.spec.moves[i];
    this.move = { i, def, t: 0, time: def.time, hit: Infinity, cancel: def.time, struck: true };
    this.queued = false;
    this.rest = 0;
    this.serial++;
  }

  tickTossed(dt) {
    for (const e of this.game.enemies ?? []) {
      if (e.toss && (e.toss.t += dt) >= e.toss.time) delete e.toss;
    }
  }

  /**
   * A blow is about to land on the player (Game.hurt). With the guard up and the blow from in front,
   * it is deflected (the guard rose within DEFLECT s: no stamina, the attacker reels) or blocked (it
   * costs stamina). Returns 'deflect', 'block' or null (the blow lands; out of stamina breaks the guard).
   */
  guardHit(from) {
    if (!this.guarding || !from || !Number.isFinite(from.x) || !Number.isFinite(from.z)) return null;
    const g = this.game, p = g.player, dx = from.x - p.x, dz = from.z - p.z, d = Math.hypot(dx, dz) || 1;
    if ((dx * Math.sin(this.facing) + dz * Math.cos(this.facing)) / d < GUARD_FRONT) return null;
    const attacker = g.enemies.includes(from) ? from : g.enemies.includes(from.by) ? from.by : null;
    const big = !!attacker && great(attacker);
    if (this.guard.t <= DEFLECT) {
      if (attacker) {
        attacker.stun = Math.max(attacker.stun ?? 0, DEFLECT_STUN * (big ? 0.5 : 1));
        attacker.kx = attacker.kz = 0;
      }
      g.emit('katanaguard', { kind: 'deflect', x: p.x, y: p.y, z: p.z, fx: from.x, fz: from.z });
      return 'deflect';
    }
    const cost = BLOCK_COST * (big ? 2 : 1);
    if ((p.stamina ?? 0) < cost) {
      p.stamina = 0;
      this.guard = null;
      this.guardLock = GUARD_BROKEN;
      g.emit('katanaguard', { kind: 'break', x: p.x, y: p.y, z: p.z });
      return null;
    }
    p.stamina -= cost;
    g.emit('katanaguard', { kind: 'block', x: p.x, y: p.y, z: p.z, fx: from.x, fz: from.z });
    return 'block';
  }

  /** What the body is doing, for the pose (render/sword-motion.js) and the effects. */
  view() {
    if (!this.armed) return null;
    const s = this.spec, m = this.move;
    return {
      stance: this.stance,
      pose: s.pose,
      combo: m ? m.i : 0,
      progress: m ? clamp01(m.t / m.time) : 1,
      move: m?.def.id ?? null,
      serial: this.serial,
      charge: this.charge ? clamp01(this.charge.t / s.charge) : 0,
      charged: !!this.charge?.ready,
      guard: this.guarding,
      dashing: !!this.dash,
      snapOpen: !!this.snap,
    };
  }
}
