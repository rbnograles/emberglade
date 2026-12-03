// The dev arena's damage meter: what the player deals (split by melee, skill, ranged and thorns),
// what they take, and how long each kill took. It keeps its own clock, advanced by the arena with the
// game's tick, so a paused game does not dilute the damage per second.
import { nameOf } from './arena-spawn.js';

export const SOURCES = ['melee', 'skill', 'ranged', 'thorns', 'other'];
export const FIGHT_GAP = 5; // seconds without a blow either way that end one fight

const fresh = () => ({
  dealt: 0, hits: 0, crits: 0, biggest: null, bySource: Object.fromEntries(SOURCES.map((s) => [s, 0])),
  taken: 0, struck: 0, dodges: 0, worst: 0,
  start: null, last: null, kills: [], log: [],
});

export class DamageMeter {
  constructor(game) {
    this.game = game;
    this.clock = 0;
    this.firstHit = new WeakMap(); // target -> when the player first struck it
    this.reset();
    game.on((type, data) => this.note(type, data));
  }

  reset() {
    Object.assign(this, fresh());
    this.lastFight = null;
  }

  advance(dt) {
    this.clock += dt;
  }

  // a blow either way: the fight goes on, or a new one starts after a quiet spell
  touch() {
    if (this.last != null && this.clock - this.last > FIGHT_GAP) {
      this.lastFight = this.summary();
      const { kills, log } = this;
      Object.assign(this, fresh(), { kills, log });
    }
    this.start ??= this.clock;
    this.last = this.clock;
  }

  note(type, data) {
    if (type === 'hit' && Number.isFinite(data?.amount) && (data.foe || data.npc)) this.dealtTo(data);
    else if (type === 'hurt' && data?.from && Number.isFinite(data.amount)) {
      this.touch();
      this.taken += data.amount;
      this.struck++;
      this.worst = Math.max(this.worst, data.amount);
    } else if (type === 'dodge') {
      this.touch();
      this.dodges++;
    }
  }

  dealtTo({ amount, crit, source = 'other', foe, npc }) {
    this.touch();
    const target = foe ?? npc, src = SOURCES.includes(source) ? source : 'other';
    this.dealt += amount;
    this.hits++;
    if (crit) this.crits++;
    this.bySource[src] += amount;
    if (!this.biggest || amount > this.biggest.amount) this.biggest = { amount, source: src };
    if (!this.firstHit.has(target)) this.firstHit.set(target, this.clock);
    const name = foe ? nameOf(foe.kind) : npc.shortName ?? npc.name;
    this.log.unshift({ amount, crit, source: src, name });
    this.log.length = Math.min(this.log.length, 8);
    // a creature has already lost the blow when it is told of; a hunter or soldier has not yet
    const left = foe ? foe.hp : npc.hp - amount;
    if (left <= 0 && !foe?.dummy) {
      this.kills.unshift({ name, level: target.level ?? target.lv ?? null, t: this.clock - this.firstHit.get(target) });
      this.kills.length = Math.min(this.kills.length, 5);
    }
  }

  get fightTime() {
    return this.start == null ? 0 : Math.max(0.5, this.last - this.start + 0.5);
  }

  summary() {
    const t = this.fightTime;
    return { t, dealt: this.dealt, dps: t ? this.dealt / t : 0, taken: this.taken, dtps: t ? this.taken / t : 0, hits: this.hits, critRate: this.hits ? this.crits / this.hits : 0 };
  }
}
