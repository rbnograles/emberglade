// Active skills: casting them from the skill bar, their mana and cooldowns, and what they leave
// running (buffs, a ward, bolts in flight, zones on the ground). The numbers are in skilltree.js.
// The Game owns one of these as `actives`; the view reads `shots`, `zones` and the events it emits.
import { NODE, atRank } from './skilltree.js';
import { ENEMY_KINDS } from './game.js';
import { isGreat, levelOf } from './mythics.js';
import { ceilingOf, BURN_CEILING } from './bossfight.js';
import { rangedOf, nextArrowSlot, shotPower, velocityAlong, ARROW_LIFE } from './archery.js';
import { ITEMS } from './items.js';

export const MANA_REFILL = 30; // seconds for an empty mana bar to fill
export const DEATHLESS_EVERY = 300; // seconds between two saves by Deathless
export const UNBROKEN_EVERY = 60; // seconds between two saves by Unbroken (an EX art)
const DASH_TIME = 0.2; // seconds a dash takes
const BURN_SHARE = 0.15; // a skill's fire burns for this share of its hit, every second
// the kinds of active that strike what they reach (the rest heal, guard, or move the player)
export const STRIKING = new Set(['strike', 'bolt', 'chain', 'zone', 'volley', 'burst', 'line', 'cone']);
const STRIKE_SPOT = 0.65; // the share of Meteor Call's meteors that come down on a creature in the circle
export const METEOR_FALL = 0.45; // seconds one of Meteor Call's meteors is seen falling before it lands
// Conqueror's Haki. Its will is the caster's level, and WILL_PER_RANK more of it for every rank past the
// first. A body whose level is under this share of the will falls (dies, or is beaten), freezes in fear,
// flees or is weakened; one at or above the will is only angered, and comes for the caster.
export const AWE = { fell: 0.1, froze: 0.35, fled: 0.7, weakened: 1 };
const WILL_PER_RANK = 0.15;
export const WEAK_TIME = 8, RAGE_TIME = 20; // seconds weakened, and enraged
export const WEAK_TAKES = 1.3, WEAK_DEALS = 0.7, RAGE_DEALS = 1.2; // what a weakened or enraged creature takes and deals
const AWE_WORDS = { fell: 'fell', froze: 'froze in fear', fled: 'fled', weakened: 'weakened', enraged: 'enraged' };
const aweReport = (tally) => {
  const parts = Object.keys(AWE_WORDS).filter((k) => tally[k]).map((k) => `${tally[k]} ${AWE_WORDS[k]}`);
  return parts.length ? `Conqueror's Haki: ${parts.join(', ')}` : 'Conqueror\'s Haki: nothing within reach';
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
    this.shots = []; // skill bolts in flight: { id, x, y, z, vx, vz, left, power, radius, pierce, burn, struck, look }
    this.zones = []; // ground being struck: { id, x, z, r, t, every, wait, power, single, self, burn, ranged, look }
  }

  toJSON() { return { cool: { ...this.cool }, deathless: this.deathless, unbroken: this.unbroken }; }

  // ---- what is in force ----
  buffMod(key) { return this.buffs.reduce((sum, b) => sum + (b.mods[key] ?? 0), 0); }
  get immune() { return !!this.dash || this.buffs.some((b) => b.mods.immune); }
  buffOf(id) { return this.buffs.find((b) => b.id === id) ?? null; }

  // ---- costs ----
  rank(id) { return this.game.progress.rank(id); }
  manaCost(id) { return Math.round(NODE[id].active.mana * (1 - this.game.mod('manaCost'))); }
  cooldownOf(id) { return atRank(NODE[id].active.cd, this.rank(id)) * (1 - this.game.mod('cooldown')); }
  left(id) { return this.cool[id] ?? 0; }

  /**
   * Returns the reason an active skill cannot currently be cast, or `''` when ready.
   *
   * How: Checks unlock rank, cooldown, mana, `canShoot`, bow/arrow requirements, and enforces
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
    if (!a || !this.rank(id)) return node?.questArt ? `Unlock via ${node.questPath ?? 'Progression Paths'}` : node?.granted ? `Granted at guild rank ${node.grantedRank ?? 'EX'}` : 'Not learned';
    if (STRIKING.has(a.kind) && g.inNeutralZone) return 'Neutral Zone: no fighting inside the Great Exile Pardon City of Velaris';
    if (this.left(id) > 0) return `${node.name} is ready in ${Math.ceil(this.left(id))} s`;
    if ((g.player.mana ?? 0) < this.manaCost(id)) return `Not enough mana for ${node.name}`;
    if (!g.canShoot) return g.vehicle ? 'Not from a vehicle' : 'Not under water';
    if (a.bow || a.kind === 'volley') {
      if (!rangedOf(g.held)) return `${node.name} needs a bow or crossbow in hand`;
      if (nextArrowSlot(g.inv.slots) < 0) return 'No arrows';
    }
    return '';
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
    const at = Number.isFinite(aim.x) ? { x: aim.x, z: aim.z } : { x: p.x + dx * 6, z: p.z + dz * 6 };
    // a bow skill's ranged bonus joins the damage pool (see damageBonus in game.js), not multiplies it
    const power = g.skillPower * (a.ranged ? (1 + g.damageBonus('ranged')) / (1 + g.damageBonus()) : 1);
    const ok = this['cast_' + a.kind](id, a, v, { p, dx, dz, at, power, r });
    if (ok === false) {
      if (person) person.aimed = wasAimed ?? 0;
      return false;
    }
    p.mana = Math.max(0, (p.mana ?? 0) - this.manaCost(id));
    this.cool[id] = this.cooldownOf(id);
    g.emit('skill', { id, kind: a.kind, look: a.look ?? id, x: p.x, z: p.z, tx: at.x, tz: at.z, r: v('radius') ?? 0 });
    g.emit('progress');
    return true;
  }

  // ---- the kinds of active ----
  cast_heal(id, a, v, { p }) {
    const g = this.game, amount = v('heal') * g.maxHealth * (1 + g.mod('healing'));
    if (a.time) this.addBuff(id, a.time, {}, amount / a.time);
    else p.health = Math.min(g.maxHealth, p.health + amount);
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
    this.dash = { dx: (ux * v('dist')) / DASH_TIME, dz: (uz * v('dist')) / DASH_TIME, t: DASH_TIME };
    return true;
  }

  // Straight to the cursor (as far as the range), stopping at the first thing in the way.
  cast_blink(id, a, v, { p, at }) {
    const g = this.game, far = Math.min(v('range'), Math.hypot(at.x - p.x, at.z - p.z));
    if (far < 1) return false;
    const ux = (at.x - p.x) / Math.hypot(at.x - p.x, at.z - p.z), uz = (at.z - p.z) / Math.hypot(at.x - p.x, at.z - p.z);
    for (let d = 0; d < far; d += 0.4) {
      const x = p.x, z = p.z;
      g.move(ux * 0.4, uz * 0.4);
      if (Math.hypot(p.x - x, p.z - z) < 0.05) break;
    }
    return true;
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
    for (const b of this.within(p.x, p.z, a.range)) {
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
    return true;
  }

  cast_bolt(id, a, v, { p, dx, dz, at, power }) {
    const tx = at.x - p.x, tz = at.z - p.z, d = Math.hypot(tx, tz);
    const [ux, uz] = d > 0.5 ? [tx / d, tz / d] : [dx, dz];
    this.shots.push({ id, x: p.x + ux * 0.6, y: p.y + 1.2, z: p.z + uz * 0.6, vx: ux * a.speed, vz: uz * a.speed, left: a.range, power: power * v('power'), radius: a.radius ?? 0, pierce: !!a.pierce, burn: a.burn ?? 0, struck: new Set(), look: a.look ?? id });
    return true;
  }

  cast_chain(id, a, v, { p, at, power }) {
    const first = this.nearest(at, a.range, false);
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
      b = this.within(from.x, from.z, a.leap).filter((o) => !struck.has(bodyOwner(o)))
        .sort((m, n) => Math.hypot(m.x - from.x, m.z - from.z) - Math.hypot(n.x - from.x, n.z - from.z))[0];
      if (b) struck.add(bodyOwner(b));
    }
    this.game.emit('lightning', { path });
    return true;
  }

  cast_zone(id, a, v, { p, at, power }) {
    const self = !!a.self, x = self ? p.x : at.x, z = self ? p.z : at.z;
    this.zones.push({
      id, x, z, r: v('radius') ?? a.radius, subRadius: a.subRadius ?? 0, t: v('time') ?? 0, every: a.every ?? 0,
      wait: a.delay ?? 0, power: power * v('power'), single: !!a.single, self, burn: a.burn ?? 0,
      stun: v('stun') ?? 0, slow: v('slow') ?? 0, fear: v('fear') ?? 0, pull: !!a.pull, great: a.great ?? 1, look: a.look ?? id, fired: false,
      ...(a.haki ? { haki: true, will: this.game.progress.level * (1 + WILL_PER_RANK * (Math.max(1, this.rank(id)) - 1)) } : {}),
    });
    return true;
  }

  // ---- Conqueror's Haki ----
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
    this.game.emit('skillburst', { x: zn.x, z: zn.z, r: zn.r, look: zn.look });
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
    this.game.emit('skillline', { x: p.x, z: p.z, dx: ux, dz: uz, length: len, width: half * 2, look: a.look ?? id });
    return true;
  }

  // Everything within `range` of the caster and inside an `arc`-degree wedge toward the aim.
  cast_cone(id, a, v, { p, dx, dz, at, power }) {
    const [ux, uz] = this.toward(p, at, dx, dz), range = v('range'), half = ((a.arc ?? 60) * Math.PI) / 360;
    for (const b of this.within(p.x, p.z, range, true)) {
      const ox = b.x - p.x, oz = b.z - p.z, d = Math.hypot(ox, oz) || 0.01;
      // a body partly inside the wedge counts: its own half-width widens the angle it can be at
      const off = Math.acos(Math.max(-1, Math.min(1, (ox * ux + oz * uz) / d)));
      if (off > half + Math.atan2(b.r * 0.5, d)) continue;
      this.hit(b, power * v('power'), { kx: ox / d, kz: oz / d, shove: a.knock ?? 3, stun: v('stun') ?? 0.3, burn: a.burn ?? 0, slow: v('slow') ?? 0, great: a.great, edge: a.look === 'frost' ? 'frost' : null });
    }
    this.game.emit('skillcone', { x: p.x, z: p.z, dx: ux, dz: uz, range, arc: a.arc ?? 60, look: a.look ?? id });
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
    return true;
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
  // range from the player.
  nearest(at, range, creatures) {
    const p = this.game.player;
    return this.game.arrowTargets().filter((b) => (b.enemy || b.keeper || !creatures) && Math.hypot(b.x - p.x, b.z - p.z) <= range)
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
      p.health = g.maxHealth * this.phoenix.rise;
      this.phoenix = null;
      g.toast('Phoenix heart! You rise again');
      g.emit('skill', { id: 'phoenix_rise', kind: 'phoenix', look: 'phoenix', x: p.x, z: p.z, r: 3 });
      return true;
    }
    if (g.mod('unbroken') && this.unbroken <= 0) {
      p.health = g.maxHealth;
      this.unbroken = UNBROKEN_EVERY;
      g.toast('Unbroken! A rank EX adventurer does not fall');
      g.emit('skill', { id: 'ex_unbroken', kind: 'phoenix', look: 'phoenix', x: p.x, z: p.z, r: 4 });
      return true;
    }
    if (g.mod('deathless') && this.deathless <= 0) {
      p.health = g.maxHealth / 10;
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
    return amount - taken;
  }

  addBuff(id, time, mods, heal = 0) {
    this.buffs = this.buffs.filter((b) => b.id !== id);
    this.buffs.push({ id, t: time, time, mods, heal });
    this.game.clampVitals?.();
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
    if (regen > 0 && p.health > 0) p.health = Math.min(g.maxHealth, p.health + regen * dt);
    const before = this.buffs.length;
    for (const b of this.buffs) b.t -= dt;
    this.buffs = this.buffs.filter((b) => b.t > 0);
    if (this.buffs.length !== before) g.clampVitals?.();
    if (this.ward && (this.ward.t -= dt) <= 0) this.ward = null;
    if (this.phoenix && (this.phoenix.t -= dt) <= 0) this.phoenix = null;
    if (this.dash) {
      // Clamp the final frame's delta to remaining dash time so irregular frame rates do not
      // overshoot the aimed landing reticle distance, and clear floating-point residue.
      const stepDt = Math.min(dt, this.dash.t);
      const steps = 4;
      for (let i = 0; i < steps; i++) g.move((this.dash.dx * stepDt) / steps, (this.dash.dz * stepDt) / steps);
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

  tickShots(dt) {
    const g = this.game;
    for (const s of [...this.shots]) {
      const step = Math.hypot(s.vx, s.vy ?? 0, s.vz) * dt;
      s.x += s.vx * dt;
      s.y += (s.vy ?? 0) * dt;
      s.z += s.vz * dt;
      s.left -= step;
      let done = s.left <= 0;
      const ground = g.arrowStop({ x: s.x, y: s.y, z: s.z });
      if (ground) done = true;
      for (const b of this.flyingInto(s.x, s.z)) {
        const who = bodyOwner(b);
        if (s.struck.has(who) || Math.abs(s.y - b.y - b.h * 0.5) > b.h * 0.5 + 1.2) continue;
        s.struck.add(who);
        if (!s.radius) {
          const speed = Math.hypot(s.vx, s.vz) || 1;
          this.hit(b, s.power, {
            kx: s.vx / speed, kz: s.vz / speed, shove: 4, stun: s.stun ?? 0.3, burn: s.burn,
            slow: s.slow ?? 0, edge: s.look === 'frost' ? 'frost' : null, great: s.great,
          });
          if (s.chain > 0) this.chainFrom(b, s.power * 0.7, s.chain, s.leap ?? 5, s.struck);
        }
        if (!s.pierce) {
          done = true;
          break;
        }
      }
      if (done) {
        if (s.radius) this.explode(s.x, s.z, s.radius, s.power, s.burn, s.look, { slow: s.slow ?? 0, stun: s.stun ?? 0.3, great: s.great });
        this.shots.splice(this.shots.indexOf(s), 1);
      }
    }
  }

  /**
   * Arcs lightning from an initial projectile hit to nearby targets.
   *
   * How: Walks up to `leaps` unhit targets within `leap` tiles, dealing reduced shock damage and
   * emitting a `lightning` event for the renderer.
   * Why: Enables long-range storm magic weapons to chain electricity across clustered enemies.
   * Benefits: Reuses existing `within`, `hit`, and `lightning` FX pipelines with zero duplication.
   */
  chainFrom(first, power, leaps, leap, struck) {
    const path = [{ x: first.x, z: first.z }];
    let cur = first;
    for (let i = 0; cur && i < leaps; i++) {
      const from = cur;
      cur = this.within(from.x, from.z, leap).filter((o) => !struck.has(bodyOwner(o)))
        .sort((m, n) => Math.hypot(m.x - from.x, m.z - from.z) - Math.hypot(n.x - from.x, n.z - from.z))[0];
      if (!cur) break;
      struck.add(bodyOwner(cur));
      path.push({ x: cur.x, z: cur.z });
      this.hit(cur, power, { shove: 0, stun: 0.35 });
    }
    if (path.length > 1) this.game.emit('lightning', { path });
  }

  explode(x, z, r, power, burn, look, { stun = 0.3, slow = 0, fear = 0, pull = false, great = 1 } = {}) {
    for (const b of this.within(x, z, r, true)) {
      const d = Math.hypot(b.x - x, b.z - z) || 1;
      const kx = pull ? (x - b.x) / d : (b.x - x) / d;
      const kz = pull ? (z - b.z) / d : (b.z - z) / d;
      this.hit(b, power, { kx, kz, shove: pull ? 7 : 4, stun, slow, fear, burn, great, edge: look === 'frost' || look === 'blizzard' ? 'frost' : null });
    }
    this.game.emit('skillburst', { x, z, r, look });
  }

  tickZones(dt) {
    const g = this.game, p = g.player;
    for (const zn of [...this.zones]) {
      if (zn.self) [zn.x, zn.z] = [p.x, p.z];
      zn.wait -= dt;
      zn.t -= dt;
      if (zn.wait <= 0) {
        if (zn.haki) {
          const tally = this.overawe(zn);
          if (!zn.fired) g.toast(aweReport(tally));
        } else if (zn.single) {
          const all = this.within(zn.x, zn.z, zn.r, true).filter((b) => b.enemy || b.keeper || b.soldier || b.mercenary);
          const b = all[(Math.random() * all.length) | 0];
          if (zn.look === 'thunder') {
            const ang = Math.random() * Math.PI * 2, dist = Math.random() * zn.r * 0.7;
            const tx = b ? b.x : zn.x + Math.cos(ang) * dist, tz = b ? b.z : zn.z + Math.sin(ang) * dist;
            const gy = g.ground(tx, tz);
            g.emit('lightning', { path: [{ x: tx, y: gy + 18, z: tz }, { x: tx, y: gy + 0.5, z: tz }] });
            if (b) this.hit(b, zn.power, { stun: zn.stun || 0.6, burn: zn.burn, great: zn.great });
            g.emit('skillburst', { x: tx, z: tz, r: 1.4, look: 'thunder' });
          } else if (b) {
            this.hit(b, zn.power, { stun: zn.stun || 0.2, burn: zn.burn, great: zn.great });
            g.emit('skillburst', { x: b.x, z: b.z, r: 1, look: zn.look });
          }
        } else if (zn.subRadius > 0) {
          // most meteors come down on a creature inside the circle; the rest anywhere in it
          const foes = this.within(zn.x, zn.z, zn.r, true).filter((b) => b.enemy || b.keeper || b.soldier || b.mercenary);
          const ang = Math.random() * Math.PI * 2, dist = Math.random() * zn.r * 0.7;
          const foe = foes.length && Math.random() < STRIKE_SPOT ? foes[(Math.random() * foes.length) | 0] : null;
          const mx = foe ? foe.x : zn.x + Math.cos(ang) * dist, mz = foe ? foe.z : zn.z + Math.sin(ang) * dist;
          // it is seen falling first, and strikes when it lands (below)
          (zn.falling ??= []).push({ x: mx, z: mz, t: METEOR_FALL });
        } else {
          this.explode(zn.x, zn.z, zn.r, zn.power, zn.burn, zn.look, { stun: zn.stun, slow: zn.slow, fear: zn.fear, pull: zn.pull, great: zn.great });
        }
        zn.wait = zn.every || Infinity;
        zn.fired = true;
      }
      for (const m of [...(zn.falling ?? [])]) {
        if ((m.t -= dt) > 0) continue;
        zn.falling.splice(zn.falling.indexOf(m), 1);
        this.explode(m.x, m.z, zn.subRadius, zn.power, zn.burn, 'meteor', { stun: zn.stun || 0.4, slow: zn.slow, great: zn.great });
      }
      if (zn.fired && zn.t <= 0 && !zn.falling?.length) this.zones.splice(this.zones.indexOf(zn), 1);
    }
  }
}
