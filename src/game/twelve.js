import { TWELVE, TWELVE_ORDER, MYTHICS, LORE } from './mythics.js';
import { roomNear } from './territories.js';

// The Twelve: the guardians of the seals that bind the Unmade Titan, one at each of the sites in
// world/twelve.js. A guardian waits at its site and fights whoever comes near, as a territory's
// creature does, but once slain it never comes back and its seal stone opens; Use on the stone then
// takes the seal. A taken seal is a record kept here, not an item. Hesper tells of the Twelve at the
// end of her prologue; until then a site shows on the maps only once the player has found it.
export const TWELVE_WAKE = 32; // tiles: a guardian is at its site once the player is this close
export const TWELVE_REVEAL = 60; // tiles: a site is found on coming this close
const HOME = 'twelve:';
const ids = (list) => (Array.isArray(list) ? [...new Set(list.filter((id) => TWELVE[id]))] : []);

export class Twelve {
  constructor(game, saved) {
    this.game = game;
    const s = saved && typeof saved === 'object' ? saved : {};
    this.revealed = new Set(ids(s.revealed));
    this.slain = new Set(ids(s.slain));
    this.taken = ids(s.taken); // in the order taken
    this.heard = ids(s.heard).filter((id) => this.taken.includes(id)); // the seals Hesper has been told of
    this.wounds = Object.fromEntries(Object.entries(s.wounds && typeof s.wounds === 'object' ? s.wounds : {}).filter(([id, hp]) => TWELVE[id] && Number.isFinite(hp)));
    this.done = !!s.done; // chapter 1 closed: all twelve brought to Hesper
    this.wait = 0;
    this.syncStones();
  }

  get sites() { return this.game.gen.twelve; }
  // Hesper has told of the Twelve: the end of her prologue
  get told() { return !!this.game.story?.done; }
  // The lowest-level seal not yet taken, or null.
  get next() { return TWELVE_ORDER.find((id) => !this.taken.includes(id)) ?? null; }

  // A guardian's site as a territory ({ key, x, z, kind, tier, sea }), for the code that keeps a great
  // creature at home; null for any other key.
  site(key) {
    const id = key?.startsWith(HOME) ? key.slice(HOME.length) : null, s = id && this.sites?.get(id);
    return s ? { key, x: s.x + 0.5, z: s.z + 0.5, kind: id, tier: MYTHICS[id].tier, sea: s.sea } : null;
  }

  // Its seal can be taken: its guardian has fallen, or there are no hostile creatures in this world.
  open(id) { return this.slain.has(id) || !this.game.rules.enemies; }
  look(id) { return this.taken.includes(id) ? 'dark' : this.open(id) ? 'open' : 'lit'; }

  // The stones show their seal's state: lit while the guardian lives, open, and dark once taken.
  syncStones() {
    const w = this.game.world;
    for (const [id, s] of this.sites ?? []) {
      const look = this.look(id), have = w.get(s.x, s.z);
      if (have?.t === 'seal_stone' && (have.look ?? 'lit') !== look) w.set(s.x, s.z, { ...have, look });
    }
  }

  // Deep water near a sea site for its guardian to rise from, or null.
  seaSpot(s) {
    const gen = this.game.gen;
    for (const r of [6, 8, 10, 12]) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, x = s.x + 0.5 + Math.cos(a) * r, z = s.z + 0.5 + Math.sin(a) * r;
        const t = gen.tile(Math.floor(x), Math.floor(z));
        if (t.water && t.salt && t.bed <= -4) return [x, z];
      }
    }
    return null;
  }

  // A sea guardian rises only for someone afloat on the salt water by its site, or standing on its ring.
  rises(s) {
    const g = this.game, p = g.player, tx = Math.floor(p.x), tz = Math.floor(p.z), here = g.gen.tile(tx, tz);
    return (here.water && here.salt && (g.swimming || !!g.vehicle)) || g.gen.twelveAt(tx, tz) === s;
  }

  // Once a second: sites come into view, and the guardian of any the player has come near is there.
  tick(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const g = this.game, p = g.player;
    for (const [id, s] of this.sites ?? []) {
      const d = Math.hypot(s.x + 0.5 - p.x, s.z + 0.5 - p.z);
      if (d <= TWELVE_REVEAL && !this.revealed.has(id)) {
        this.revealed.add(id);
        g.toast(`The ${LORE[id].name} keeps the ${TWELVE[id].seal} here. Marked on your map`);
        g.emit('story', { state: 'revealed' });
      }
      if (d > TWELVE_WAKE || this.open(id) || g.enemies.some((e) => e.home === HOME + id)) continue;
      if (s.sea && !this.rises(s)) continue;
      const spot = s.sea ? this.seaSpot(s) : roomNear(g, s.x + 0.5, s.z + 0.5, id);
      if (!spot) continue;
      const e = g.spawnEnemy(spot[0], spot[1], id);
      e.home = HOME + id;
      if (s.sea) e.y = g.gen.tile(Math.floor(spot[0]), Math.floor(spot[1])).bed + 1;
      if (this.wounds[id]) e.hp = Math.min(e.hp, this.wounds[id]);
    }
  }

  // Its guardian has gone: slain for good, or left alive with its wounds kept until dawn.
  gone(e) {
    const id = e.home.slice(HOME.length);
    if (!TWELVE[id]) return;
    if (e.hp <= 0) {
      this.slain.add(id);
      delete this.wounds[id];
      this.game.toast(`The ${LORE[id].name} has fallen. Its seal stone lies open`);
      this.syncStones();
      this.game.emit('story', { state: 'slain' });
    } else if (e.hp < MYTHICS[id].hp) this.wounds[id] = e.hp;
  }

  // Dawn: wounds heal.
  newDay() { this.wounds = {}; }

  // Use on a seal stone.
  useStone(id) {
    const g = this.game, t = TWELVE[id];
    if (!t) return false;
    if (this.taken.includes(id)) g.toast('The stone is dark. Its seal is in your keeping.');
    else if (!this.open(id)) g.toast(`The ${LORE[id].name} will not let you near the ${t.seal}`);
    else this.take(id);
    return true;
  }

  // The word on the Use button at a stone.
  useWord(id) { return this.open(id) && !this.taken.includes(id) ? 'Take the seal' : 'Look'; }

  take(id) {
    const g = this.game;
    this.taken.push(id);
    this.revealed.add(id);
    g.toast(`You have taken the ${TWELVE[id].seal} (${this.taken.length}/${TWELVE_ORDER.length})`);
    g.record('seal');
    this.syncStones();
    g.emit('story', { state: 'seal' });
  }

  toJSON() {
    const sites = Object.fromEntries([...(this.sites ?? [])].map(([id, s]) => [id, { x: s.x, z: s.z }]));
    return { sites, revealed: [...this.revealed], slain: [...this.slain], taken: [...this.taken], heard: [...this.heard], wounds: { ...this.wounds }, done: this.done };
  }
}
