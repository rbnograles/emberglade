import { RANKS } from './garrison.js';

// Breaking a castle puts you on its wanted list. Every piece brought down adds a star, and the more
// stars, the more of the garrison comes after you (RANKS[rank].joins): soldiers and archers at one,
// the elite at two, the knights at three (when the towers turn on you too), the king himself at four.
// Out of their sight the stars fall away one at a time; or pay the fine to any of its soldiers (F
// beside one). Saving the castle from a disaster wipes the slate clean (disasters.js).
export const MAX_HEAT = 5;
export const CALM_PER_STAR = 45; // seconds out of sight of its soldiers to lose one star
export const FINE_PER_STAR = 40; // coins
export const SEEN = 24; // tiles: a soldier after you this close keeps you wanted (an archer, within its own sight)
export const TOWERS_AT = 3; // stars at which the weapons on the towers turn on you too
const WARN_EVERY = 20; // seconds between warnings for blows that have not brought anything down yet

export class Law {
  constructor(game, saved) {
    this.game = game;
    this.wanted = new Map(); // castle key -> { key, name, heat, calm }
    for (const w of Array.isArray(saved) ? saved : []) {
      if (typeof w?.key !== 'string' || typeof w.name !== 'string' || !Number.isInteger(w.heat) || w.heat <= 0) continue;
      this.wanted.set(w.key, { key: w.key, name: w.name, heat: Math.min(MAX_HEAT, w.heat), calm: Number.isFinite(w.calm) ? w.calm : 0 });
    }
    this.warned = 0;
  }

  toJSON() { return [...this.wanted.values()].map(({ key, name, heat, calm }) => ({ key, name, heat, calm })); }

  get list() { return [...this.wanted.values()]; }

  heat(key) { return (key && this.wanted.get(key)?.heat) || 0; }

  fine(key) { return FINE_PER_STAR * this.heat(key); }

  // Is this one of a castle's garrison out to get the player, or anyone the player has struck and who
  // has turned on them (Villagers.provoked)?
  hostile(v) {
    if (v?.angry > 0) return true;
    const h = this.heat(v?.castle);
    return h > 0 && (!!v.archer || h >= (RANKS[v.rank]?.joins ?? Infinity));
  }

  // The player has wronged this castle: `stars` more, up to MAX_HEAT. Returns the stars now.
  offend(st, stars = 1, why = 'damage') {
    const g = this.game, was = this.wanted.get(st.key), heat = Math.min(MAX_HEAT, (was?.heat ?? 0) + stars);
    this.wanted.set(st.key, { key: st.key, name: st.name, heat, calm: 0 });
    if (!was) g.toast(`You are wanted by ${st.name}! Its soldiers will hunt you down`);
    else if (heat > was.heat) g.toast(`${st.name} wants you more: ${'★'.repeat(heat)}`);
    g.emit('wanted', { key: st.key, name: st.name, heat, why });
    return heat;
  }

  // A blow on a piece of the castle that has not brought it down yet.
  warn(st) {
    if (this.heat(st.key) || this.warned > 0) return;
    this.warned = WARN_EVERY;
    this.game.toast(`The soldiers of ${st.name} are watching. Break any of the castle and you will be wanted`);
  }

  // The slate is wiped clean. Returns true when there was something on it.
  pardon(key, why = 'pardon') {
    const w = this.wanted.get(key);
    if (!w) return false;
    this.wanted.delete(key);
    this.game.emit('wanted', { key, name: w.name, heat: 0, why });
    return true;
  }

  // F beside one of the garrison while wanted: pay the fine and be left in peace.
  surrender(v) {
    const g = this.game, w = this.wanted.get(v?.castle);
    if (!w) return false;
    const fine = this.fine(w.key);
    if (!g.inv.has('coin', fine)) {
      g.toast(`The fine is ${fine} coins, and you do not have that much`);
      return false;
    }
    g.inv.remove('coin', fine);
    g.emit('inv');
    this.pardon(w.key, 'fine');
    g.toast(`You pay ${fine} coins. ${w.name} lets the matter rest`);
    return true;
  }

  // The player is knocked out where a castle's soldiers can see them: they take what they can of the
  // fine and call it square, so nobody wakes in the middle of them only to be knocked down again.
  arrest() {
    const g = this.game;
    for (const w of this.list) {
      if (!this.seen(w.key)) continue;
      const paid = Math.min(this.fine(w.key), g.inv.count('coin'));
      if (paid) g.inv.remove('coin', paid);
      this.pardon(w.key, 'arrest');
      g.toast(`The soldiers of ${w.name} took ${paid} coins from you while you were out. The matter rests`);
    }
  }

  // Is anyone of this castle after the player, and close enough to see them?
  seen(key) {
    const p = this.game.player;
    return this.game.villagers.list.some((v) => v.castle === key && this.hostile(v) && Math.hypot(v.x - p.x, v.z - p.z) < (v.archer ? v.sight : SEEN));
  }

  tick(dt) {
    const g = this.game;
    this.warned = Math.max(0, this.warned - dt);
    for (const w of [...this.wanted.values()]) {
      if (this.seen(w.key)) {
        w.calm = 0;
        continue;
      }
      if ((w.calm += dt) < CALM_PER_STAR) continue;
      w.calm = 0;
      if (--w.heat > 0) {
        g.emit('wanted', { key: w.key, name: w.name, heat: w.heat, why: 'calm' });
        continue;
      }
      this.wanted.delete(w.key);
      g.toast(`${w.name} has stopped looking for you`);
      g.emit('wanted', { key: w.key, name: w.name, heat: 0, why: 'calm' });
    }
  }
}
