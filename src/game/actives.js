// Active skills: casting them from the skill bar, their mana and cooldowns, and what they leave
// running (buffs, a ward, bolts in flight, zones on the ground). The numbers are in skilltree.js.
// The Game owns one of these as `actives`; the view reads `shots`, `zones` and the events it emits.
import { NODE, atRank } from './skilltree.js';
import { ENEMY_KINDS } from './game.js';
import { isGreat } from './mythics.js';
import { rangedOf, nextArrowSlot, shotPower, velocityAlong, ARROW_LIFE } from './archery.js';
import { ITEMS } from './items.js';

export const MANA_REFILL = 30; // seconds for an empty mana bar to fill
export const DEATHLESS_EVERY = 300; // seconds between two saves by Deathless
export const UNBROKEN_EVERY = 60; // seconds between two saves by Unbroken (an EX art)
const DASH_TIME = 0.2; // seconds a dash takes
const BURN_SHARE = 0.15; // a skill's fire burns for this share of its hit, every second
// the kinds of active that strike what they reach (the rest heal, guard, or move the player)
export const STRIKING = new Set(['strike', 'bolt', 'chain', 'zone', 'volley', 'burst']);
// who a body from Game.arrowTargets stands for, so one bolt or one leap strikes each only once
const bodyOwner = (b) => b.enemy ?? b.keeper ?? b.animal ?? b.soldier;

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

  // Why this active cannot be cast now, or '' when it can.
  blocker(id) {
    const g = this.game, node = NODE[id], a = node?.active;
    if (!a || !this.rank(id)) return node?.granted ? 'Granted at guild rank EX' : 'Not learned';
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
    const power = g.skillPower * (a.ranged ? 1 + g.mod('ranged') : 1);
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
    this.addBuff(id, v('time'), mods);
    return true;
  }

  cast_ward(id, a, v) {
    this.ward = { left: v('ward') * this.game.maxHealth, t: a.time };
    return true;
  }

  cast_dash(id, a, v, { dx, dz }) {
    this.dash = { dx: (dx * v('dist')) / DASH_TIME, dz: (dz * v('dist')) / DASH_TIME, t: DASH_TIME };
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
    const radius = v('radius') ?? a.radius;
    for (const b of this.within(p.x, p.z, radius)) {
      const d = Math.hypot(b.x - p.x, b.z - p.z) || 1;
      this.hit(b, power * (v('power') ?? 0), { kx: (b.x - p.x) / d, kz: (b.z - p.z) / d, shove: a.knock ?? 2, stun: v('stun'), slow: v('slow'), edge: a.look === 'frost' ? 'frost' : null });
    }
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
      id, x, z, r: v('radius') ?? a.radius, subRadius: a.subRadius ?? 0, t: a.time ?? 0, every: a.every ?? 0,
      wait: a.delay ?? 0, power: power * v('power'), single: !!a.single, self, burn: a.burn ?? 0,
      stun: v('stun') ?? 0, slow: v('slow') ?? 0, fear: v('fear') ?? 0, pull: !!a.pull, look: a.look ?? id, fired: false,
    });
    return true;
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
  // Everything a skill can strike within r of (x, z): creatures, the keeper being fought, wild animals.
  within(x, z, r) { return this.game.arrowTargets().filter((b) => Math.hypot(b.x - x, b.z - z) <= r + b.r * 0.5 && this.game.stillThere(b)); }

  // The creature (or keeper; or any body when `creatures` is false) nearest a point, no further than
  // range from the player.
  nearest(at, range, creatures) {
    const p = this.game.player;
    return this.game.arrowTargets().filter((b) => (b.enemy || b.keeper || !creatures) && Math.hypot(b.x - p.x, b.z - p.z) <= range)
      .sort((m, n) => Math.hypot(m.x - at.x, m.z - at.z) - Math.hypot(n.x - at.x, n.z - at.z))[0] ?? null;
  }

  hit(b, amount, { kx = 0, kz = 0, shove = 0, stun = 0, slow = 0, fear = 0, burn = 0, edge = null } = {}) {
    const g = this.game;
    if (b.enemy) {
      const e = b.enemy, great = isGreat(ENEMY_KINDS[e.kind].tier);
      if (amount > 0) g.woundEnemy(e, amount, edge, kx, kz, Math.max(e.stun ?? 0, (stun ?? 0) * (great ? 0.5 : 1), 0.15), shove * (great ? 0.3 : 1), { skill: true });
      else e.stun = Math.max(e.stun ?? 0, (stun ?? 0) * (great ? 0.5 : 1));
      if (slow) e.slow = Math.max(e.slow ?? 0, slow);
      if (fear) e.fear = Math.max(e.fear ?? 0, fear * (great ? 0.5 : 1));
      if (burn && g.enemies.includes(e)) e.burn = { t: burn, dps: amount * BURN_SHARE };
    } else if (b.keeper && amount > 0) g.encounters.shot(g, b.keeper, amount);
    else if (b.animal && amount > 0) g.wildlife.hit(b.animal, amount, false);
    else if (b.soldier && amount > 0) g.woundSoldier(b.soldier, amount, kx, kz, { skill: true });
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
    p.mana = Math.min(g.maxMana, (p.mana ?? g.maxMana) + (dt * g.maxMana * (1 + g.mod('manaRegen'))) / MANA_REFILL);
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
      const steps = 4;
      for (let i = 0; i < steps; i++) g.move((this.dash.dx * dt) / steps, (this.dash.dz * dt) / steps);
      if ((this.dash.t -= dt) <= 0) this.dash = null;
    }
    // what burns, and the marks that fade
    for (const e of [...g.enemies]) {
      if (e.mark && (e.mark.t -= dt) <= 0) e.mark = null;
      if (e.burn) {
        e.hp -= e.burn.dps * dt;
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
      for (const b of this.within(s.x, s.z, 0.6)) {
        const who = bodyOwner(b);
        if (s.struck.has(who) || Math.abs(s.y - b.y - b.h * 0.5) > b.h * 0.5 + 1.2) continue;
        s.struck.add(who);
        if (!s.radius) {
          const speed = Math.hypot(s.vx, s.vz) || 1;
          this.hit(b, s.power, {
            kx: s.vx / speed, kz: s.vz / speed, shove: 4, stun: 0.3, burn: s.burn,
            slow: s.slow ?? 0, edge: s.look === 'frost' ? 'frost' : null,
          });
          if (s.chain > 0) this.chainFrom(b, s.power * 0.7, s.chain, s.leap ?? 5, s.struck);
        }
        if (!s.pierce) {
          done = true;
          break;
        }
      }
      if (done) {
        if (s.radius) this.explode(s.x, s.z, s.radius, s.power, s.burn, s.look, { slow: s.slow ?? 0, stun: s.stun ?? 0.3 });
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

  explode(x, z, r, power, burn, look, { stun = 0.3, slow = 0, fear = 0, pull = false } = {}) {
    for (const b of this.within(x, z, r)) {
      const d = Math.hypot(b.x - x, b.z - z) || 1;
      const kx = pull ? (x - b.x) / d : (b.x - x) / d;
      const kz = pull ? (z - b.z) / d : (b.z - z) / d;
      this.hit(b, power, { kx, kz, shove: pull ? 7 : 4, stun, slow, fear, burn, edge: look === 'frost' ? 'frost' : null });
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
        if (zn.single) {
          const all = this.within(zn.x, zn.z, zn.r).filter((b) => b.enemy || b.keeper || b.soldier);
          const b = all[(Math.random() * all.length) | 0];
          if (zn.look === 'thunder') {
            const ang = Math.random() * Math.PI * 2, dist = Math.random() * zn.r * 0.7;
            const tx = b ? b.x : zn.x + Math.cos(ang) * dist, tz = b ? b.z : zn.z + Math.sin(ang) * dist;
            const gy = g.ground(tx, tz);
            g.emit('lightning', { path: [{ x: tx, y: gy + 18, z: tz }, { x: tx, y: gy + 0.5, z: tz }] });
            if (b) this.hit(b, zn.power, { stun: zn.stun || 0.6, burn: zn.burn });
            g.emit('skillburst', { x: tx, z: tz, r: 1.4, look: 'thunder' });
          } else if (b) {
            this.hit(b, zn.power, { stun: zn.stun || 0.2, burn: zn.burn });
            g.emit('skillburst', { x: b.x, z: b.z, r: 1, look: zn.look });
          }
        } else if (zn.subRadius > 0) {
          const ang = Math.random() * Math.PI * 2, dist = Math.random() * zn.r * 0.7;
          const mx = zn.x + Math.cos(ang) * dist, mz = zn.z + Math.sin(ang) * dist;
          this.explode(mx, mz, zn.subRadius, zn.power, zn.burn, 'meteor', { stun: zn.stun || 0.4, slow: zn.slow });
        } else {
          this.explode(zn.x, zn.z, zn.r, zn.power, zn.burn, zn.look, { stun: zn.stun, slow: zn.slow, fear: zn.fear, pull: zn.pull });
        }
        zn.wait = zn.every || Infinity;
        zn.fired = true;
      }
      if (zn.fired && zn.t <= 0) this.zones.splice(this.zones.indexOf(zn), 1);
    }
  }
}
