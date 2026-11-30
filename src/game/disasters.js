import { hash2 } from '../core/noise.js';
import { LORE, withinReach } from './mythics.js';
import { ENEMY_KINDS, bodyOf, reachOf } from './game.js';
import { BOUNTY } from './quests.js';
import { roomNear } from './territories.js';
import { OBJECTS } from '../world/objects.js';
import { TOP_LEVEL } from '../world/worldstate.js';
import { floorFor, floorBelow } from '../world/floors.js';

// A giant steps up a cliff of three and down one of six; and a blow reaches three up or down.
const GIANT_STEP = { up: 3, down: 6, height: 0 };
const GIANT_REACH_HEIGHT = 3;

// Disasters: every few days a great creature leaves its territory at dusk and attacks the castle or
// village nearest the player. It smashes what stands in its way and strikes whoever is near; towers
// and guards do little to it. Killed, it pays a bounty; at dawn it goes home either way. Whatever of
// the place it broke is rebuilt three days later.
export const FIRST_DISASTER = 7; // the day of the first
export const DISASTER_REACH = 250; // tiles: the place is the nearest castle or village this close to the player
const DISASTER_FROM = 600; // tiles: the attacker keeps a territory this close to the place
export const DISASTER_NEAR = 60; // tiles: the creature is at the place while the player is this close to it
export const SMASH_HITS = 3; // blows to bring down one piece
const SMASH_EVERY = 1.3, STUCK = 0.4; // seconds between blows, and held up this long before it starts
export const OFFSCREEN_BREAKS = 20; // pieces down by dawn when nobody came
export const REBUILD_DAYS = 3;
export const DEFENDER_SHARE = 0.2; // towers and guards do a fifth of their damage to a great creature
const DUSK = 0.56;
// Defending a place is rewarded. Whoever brings its creature down is paid the bounty; whoever did a
// fair share of the damage is paid that share of it; and whoever was there (dealt a fair share, or
// stood guard by the place long enough) is thanked besides, with half the bounty's coins and a
// quarter of its experience for every piece still standing, and gold from a castle's king. A castle
// saved forgives the player whatever they have done to it (law.js). And a place watched over through
// the night loses that much less by dawn than one nobody came to.
export const FAIR_SHARE = 0.1; // of the damage the creature took
export const STOOD_GUARD = 30; // seconds near the place while its creature is there
export const NIGHT_WATCH = 120; // seconds of standing guard that spare the place everything nobody stopped
export const KING_GOLD = { common: 1, rare: 1, unique: 2, legendary: 3, mythical: 4, absolute: 6 }; // gold bars

// What a great creature can bring down: anything solid on the ground, but never a chest with things in it.
const smashable = (o) => !!o && !o.items?.some(Boolean) && o.t !== 'lostbag' &&
  !!(OBJECTS[o.t]?.block || OBJECTS[o.t]?.door || OBJECTS[o.t]?.solid || o.t === 'gate');

export class Disasters {
  constructor(game, saved) {
    this.game = game;
    this.next = Number.isFinite(saved?.next) ? saved.next : Math.max(FIRST_DISASTER, game.day + 1);
    const c = saved?.current;
    this.current = c && typeof c.kind === 'string' && ENEMY_KINDS[c.kind] && typeof c.place === 'string' && typeof c.territory === 'string' &&
      [c.x, c.z, c.hp, c.broken, c.from?.x, c.from?.z].every(Number.isFinite) ? { ...c, from: { ...c.from } } : null;
    this.ruins = (Array.isArray(saved?.ruins) ? saved.ruins : [])
      .filter((r) => Number.isInteger(r?.x) && Number.isInteger(r?.z) && Number.isFinite(r?.day)).map((r) => ({ x: r.x, z: r.z, day: r.day }));
    this.hits = new Map(); // "x,z" -> blows a piece can still take
  }

  toJSON() { return { next: this.next, current: this.current, ruins: this.ruins }; }

  // The settlement the current disaster is at.
  place() {
    const [cx, cz] = this.current.place.split(',').map(Number);
    return this.game.gen.settlementFor(cx, cz);
  }

  creature() { return this.game.enemies.find((e) => e.disaster) ?? null; }

  // Has a disaster broken the piece at, or next to, this tile? A tower that has does not shoot.
  ruinedNear(x, z) { return this.ruins.some((r) => Math.abs(r.x - x) <= 1 && Math.abs(r.z - z) <= 1); }

  tick(dt = 0) {
    const g = this.game;
    if (!this.current && g.day >= this.next && g.time >= DUSK && g.rules.enemies > 0) this.start();
    const d = this.current;
    if (!d) return;
    const p = g.player, e = this.creature(), near = Math.hypot(p.x - d.x, p.z - d.z) <= DISASTER_NEAR;
    if (near && e) d.stood = (d.stood ?? 0) + dt;
    if (near && !e) this.arrive();
    else if (!near && e) g.removeEnemy(e); // its health is kept in `current` by gone()
  }

  // Begin one now: the nearest place to the player, and the nearest great creature on land to it.
  start() {
    const g = this.game, p = g.player;
    this.next = g.day + 1; // if nothing comes of it, try again tomorrow
    const dist = (a, x, z) => Math.hypot(a.x - x, a.z - z);
    const place = g.gen.settlementsNear(p.x, p.z, DISASTER_REACH).sort((a, b) => dist(a, p.x, p.z) - dist(b, p.x, p.z))[0];
    if (!place) return null;
    const out = new Set(g.enemies.filter((e) => e.home).map((e) => e.home));
    // the nearest of those within the player's reach (see withinReach)
    const t = withinReach(g.territories.near(place.x, place.z, DISASTER_FROM).filter((x) => !x.sea && g.territories.alive(x) && !out.has(x.key)), g.progress.level)
      .sort((a, b) => dist(a, place.x, place.z) - dist(b, place.x, place.z))[0];
    if (!t) return null;
    const max = ENEMY_KINDS[t.kind].hp, name = LORE[t.kind].name;
    this.current = {
      place: place.key, placeName: place.name, name, kind: t.kind, territory: t.key, x: place.x + 0.5, z: place.z + 0.5,
      from: { x: t.x, z: t.z }, hp: Math.min(max, g.territories.wounds[t.key] ?? max), broken: 0, dealt: 0, stood: 0,
    };
    this.current.max = this.current.hp; // what it came with, against which the player's share is reckoned
    g.toast(`The ${name} has left its territory and is marching on ${place.name}! Defend it before dawn`);
    g.emit('disaster', { state: 'start', disaster: this.current });
    return this.current;
  }

  // The player is near: it comes up out of the country on the side its home lies.
  arrive() {
    const g = this.game, d = this.current, st = this.place();
    const len = Math.hypot(d.from.x - d.x, d.from.z - d.z) || 1, out = (st?.radius ?? 20) + 8;
    const spot = roomNear(g, d.x + ((d.from.x - d.x) / len) * out, d.z + ((d.from.z - d.z) / len) * out, d.kind, 0);
    if (!spot) return null;
    const e = g.spawnEnemy(spot[0], spot[1], d.kind);
    Object.assign(e, { home: d.territory, disaster: true, hp: d.hp });
    return e;
  }

  // Can it stand here? Only water and lava stop it; ledges and cliffs do not.
  clear(x, z, body) { return !this.game.blocked(x, z, body, true) && !this.game.gen.tile(Math.floor(x), Math.floor(z)).lava; }

  // The piece nearest in front of it, within its reach, that it can bring down; or null.
  inTheWay(e, ux, uz, body) {
    const g = this.game, r = Math.ceil(body + 1.6);
    let best = null, score = 0.2;
    for (let tz = Math.floor(e.z) - r; tz <= Math.floor(e.z) + r; tz++) {
      for (let tx = Math.floor(e.x) - r; tx <= Math.floor(e.x) + r; tx++) {
        if (!smashable(g.world.get(tx, tz))) continue;
        const ox = tx + 0.5 - e.x, oz = tz + 0.5 - e.z, od = Math.hypot(ox, oz) || 0.01;
        if (od > body + 1.6) continue;
        const s = (ox * ux + oz * uz) / od - od * 0.05;
        if (s > score) {
          best = { x: tx, z: tz };
          score = s;
        }
      }
    }
    return best;
  }

  // Each frame, for the creature of the disaster: strike whoever is in reach, and make for the
  // middle of the place (or for whoever is close), smashing through what is in the way.
  move(e, dt) {
    const g = this.game, d = this.current, spec = ENEMY_KINDS[e.kind], body = bodyOf(e.kind), reach = reachOf(e.kind), p = g.player;
    if (!d) return;
    e.cool -= dt;
    e.strike = Math.max(0, (e.strike ?? 0) - dt);
    if (e.slow > 0) e.slow -= dt;
    if (e.stun > 0) {
      e.stun -= dt;
      return;
    }
    let foe = p, best = Math.hypot(p.x - e.x, p.z - e.z);
    for (const v of g.villagers.list) {
      if (v.calm) continue; // Hesper is no one's prey
      const dv = Math.hypot(v.x - e.x, v.z - e.z);
      if (dv < best) {
        foe = v;
        best = dv;
      }
    }
    // it strikes what it can reach: not across rock, nor from a floor far above or below
    const fy = foe === p ? p.y : foe.y ?? g.ground(foe.x, foe.z);
    if (best < reach + 0.3 && e.cool <= 0 && Math.abs(fy - e.y) <= GIANT_REACH_HEIGHT && g.canSee(e.x, e.y + 1, e.z, foe.x, fy + 1, foe.z)) {
      e.cool = 1.3;
      e.strike = 0.35;
      if (foe === p) g.hurt(spec.damage * g.rules.enemyDamage, e);
      else g.villagers.hurt(foe, spec.damage);
    }
    const goal = best < 10 ? foe : d, dx = goal.x - e.x, dz = goal.z - e.z, dist = Math.hypot(dx, dz);
    e.moving = false;
    if (dist < reach * 0.7) return;
    const ux = dx / dist, uz = dz / dist, step = spec.speed * (e.slow > 0 ? 0.5 : 1) * dt;
    e.dir = Math.atan2(-uz, ux);
    if (this.clear(e.x + ux * step, e.z + uz * step, body)) {
      e.x += ux * step;
      e.z += uz * step;
      e.moving = true;
      e.held = 0;
    } else {
      const target = this.inTheWay(e, ux, uz, body);
      if (target) {
        e.held = (e.held ?? 0) + dt;
        if (e.held >= STUCK && (e.smash = (e.smash ?? 0) - dt) <= 0) {
          e.smash = SMASH_EVERY;
          e.strike = 0.35;
          this.smash(target.x, target.z);
        }
      } else {
        // nothing to break: step round whatever it is (water, the edge of a lake)
        for (const turn of [0.8, -0.8, 1.6, -1.6]) {
          const a = Math.atan2(uz, ux) + turn, sx = e.x + Math.cos(a) * step, sz = e.z + Math.sin(a) * step;
          if (!this.clear(sx, sz, body)) continue;
          e.x = sx;
          e.z = sz;
          e.moving = true;
          break;
        }
      }
    }
    const tile = g.gen.tile(Math.floor(e.x), Math.floor(e.z));
    e.y = floorFor(tile, e.y, GIANT_STEP) ?? floorBelow(tile, e.y, 3);
  }

  // One blow on the piece at (x, z); the last brings it down.
  smash(x, z) {
    const g = this.game, key = x + ',' + z, o = g.world.get(x, z);
    if (!o) return;
    const left = (this.hits.get(key) ?? SMASH_HITS) - 1;
    g.emit('hit', { x, z, object: o.t, destroyed: left <= 0 });
    if (left > 0) return void this.hits.set(key, left);
    this.hits.delete(key);
    this.breakColumn(x, z);
  }

  // Bring down the piece on the ground here and everything built above it: walls, windows and roofs
  // on every storey (floors stay). A piece of the settlement's own is remembered, to be rebuilt.
  breakColumn(x, z) {
    const g = this.game, w = g.world, o = w.get(x, z), planned = !!g.gen.settledCell(x, z)?.obj;
    w.remove(x, z, g.day, planned ? 0 : OBJECTS[o?.t]?.regrow ?? 0);
    if (!planned) return; // a tree or a rock knocked aside on the way: nature regrows it, and it does not count
    for (let l = 1; l <= TOP_LEVEL; l++) {
      if (w.getAt(x, z, l)) w.put(x, z, l, 'obj', null);
      if (w.getRoof(x, z, l)) w.put(x, z, l, 'roof', null);
    }
    if (w.getRoof(x, z)) w.setRoof(x, z, null);
    this.ruins.push({ x, z, day: g.day });
    if (this.current) this.current.broken++;
  }

  // Nobody came: by dawn this many of the place's pieces are down, the same ones for the same night.
  breakAway(n) {
    const g = this.game, st = this.place();
    if (!st || n <= 0) return;
    const pieces = [];
    for (const [k, cell] of st.cells) {
      if (!smashable(cell.obj)) continue;
      const [dx, dz] = k.split(',').map(Number), x = st.x + dx, z = st.z + dz;
      if (smashable(g.world.get(x, z))) pieces.push([x, z]);
    }
    const order = (a) => hash2(a[0], a[1], g.seed + g.day);
    pieces.sort((a, b) => order(a) - order(b));
    for (const [x, z] of pieces.slice(0, n)) this.breakColumn(x, z);
  }

  // Damage the player has done to the creature of the disaster.
  credit(amount) {
    if (this.current && amount > 0) this.current.dealt = (this.current.dealt ?? 0) + amount;
  }

  // The place thanks its defender (see FAIR_SHARE). killed: the player brought its creature down;
  // left: the health it still has. Pays it out and returns { coins, xp, gold, pardoned }, or null
  // when the player did nothing to earn it.
  reward(killed, left = 0) {
    const g = this.game, d = this.current, tier = ENEMY_KINDS[d.kind].tier, [coins, xp] = BOUNTY[tier];
    const taken = Math.max(1, (d.max ?? d.hp) - Math.max(0, left));
    const share = killed ? 1 : Math.min(1, (d.dealt ?? 0) / taken), fair = share >= FAIR_SHARE;
    if (!fair && (d.stood ?? 0) < STOOD_GUARD) return null;
    const saved = Math.max(0, 1 - d.broken / OFFSCREEN_BREAKS);
    const paid = fair ? share : 0, st = this.place(), castle = st?.kind === 'castle';
    const r = {
      coins: Math.round(coins * (paid + 0.5 * saved)), xp: Math.round(xp * (paid + 0.25 * saved)),
      gold: castle && fair ? KING_GOLD[tier] ?? 1 : 0, pardoned: castle && g.law.pardon(d.place, 'saved'),
    };
    if (r.coins) g.give('coin', r.coins);
    if (r.gold) g.give('gold_bar', r.gold);
    if (r.xp) g.gainXp(r.xp);
    return r;
  }

  // What a reward came to, for the toast.
  static thanks(r) {
    if (!r) return '';
    const gold = r.gold ? ` and ${r.gold} gold bar${r.gold > 1 ? 's' : ''} from the King` : '';
    return ` ${r.coins} coins, ${r.xp} XP${gold}.${r.pardoned ? ' All you did here is forgiven.' : ''}`;
  }

  // Its creature has gone: walked off with the player away (its health kept), or brought down.
  gone(e) {
    const g = this.game, d = this.current;
    if (!d) return;
    if (e.hp > 0) {
      d.hp = e.hp;
      return;
    }
    const r = this.reward(!!e.byPlayer);
    if (e.byPlayer) g.toast(`You have saved ${d.placeName} from the ${d.name}! Its people thank you:${Disasters.thanks(r)}`);
    else g.toast(`The defenders of ${d.placeName} have brought down the ${d.name}${r ? `. For your part:${Disasters.thanks(r)}` : ''}`);
    this.finish();
  }

  finish() {
    const g = this.game;
    g.emit('disaster', { state: 'end', disaster: this.current });
    this.current = null;
    this.hits.clear();
    this.next = g.day + 5 + ((hash2(g.day, 17, g.seed) * 3) | 0);
  }

  // Dawn: a disaster still going ends (what nobody stopped is done by now), and what fell three or
  // more days ago is rebuilt, unless the player has built something of their own there since.
  newDay() {
    const g = this.game, w = g.world, d = this.current;
    if (d) {
      const e = this.creature(), left = e?.hp ?? d.hp;
      const r = this.reward(false, left); // before the dawn's damage: what stood while the player was there
      this.breakAway(Math.round((OFFSCREEN_BREAKS - d.broken) * (1 - Math.min(1, (d.stood ?? 0) / NIGHT_WATCH))));
      if (e) g.removeEnemy(e); // home, with its wounds (see Territories.gone)
      else if (d.hp < ENEMY_KINDS[d.kind].hp) g.territories.wounds[d.territory] = d.hp;
      g.toast(`The ${d.name} has gone back to its territory. ${d.placeName} will rebuild${r ? `. For holding the line:${Disasters.thanks(r)}` : ''}`);
      this.finish();
    }
    this.ruins = this.ruins.filter((r) => {
      if (g.day - r.day < REBUILD_DAYS) return true;
      const key = r.x + ',' + r.z;
      if (w.over.get(key)?.t === 'empty') {
        w.over.delete(key);
        for (let l = 1; l <= TOP_LEVEL; l++) w.upper.delete(key + ',' + l);
        w.roofs.delete(key);
        w.changed(r.x, r.z);
      }
      return false;
    });
  }
}
