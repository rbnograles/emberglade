import { TWELVE, TWELVE_ORDER, MYTHICS, LORE, canAttackAir } from '../creatures/mythics.js';
import { seaSubmergeY } from '../simulation/game.js';
import { roomNear, arenaRadius, TERRITORY_RADIUS } from '../creatures/territories.js';
import { bearing } from './quests.js';
import { xpToNext } from '../progression/progress.js';
import { BIOMES } from '../../world/terrain/biomes.js';
import { checkTitleUnlocks } from '../progression/titles.js';
import { WATER_Y } from '../../world/generation/worldgen.js';

// The Twelve: the guardians of the seals that bind the Unmade Titan, one at each of the sites in
// world/twelve.js. A guardian waits at its site and fights whoever comes near, as a territory's
// creature does, but once slain it never comes back and its seal stone opens; Use on the stone then
// takes the seal. A taken seal is a record kept here, not an item. Hesper tells of the Twelve at the
// end of Act I; until then a site shows on the maps only once the player has found it.
export const TWELVE_WAKE = 32; // tiles: a guardian is at its site once the player is this close
export const TWELVE_REVEAL = 60; // tiles: a site is found on coming this close
export const CHAPTER_COINS = 120; // what bringing Hesper all twelve seals pays
export const SEAL_XP_SHARE = 0.35; // share of a level awarded on taking each seal stone
export const REPORT_SEAL_XP_SHARE = 0.2; // share of a level awarded when reporting a new seal to Hesper
const HOME = 'twelve:';
// map colours: a site not yet found (a muted violet, apart from the keepers' grey "?" hearths),
// found, and its seal taken
const COLOURS = { dormant: '#a0a0ad', unknown: '#8a6fc4', revealed: '#a070ff', taken: '#ffd24a' };
const CLOSE = "Twelve seals, and all of them in your keeping. Then it's time I told you where the Titan sleeps.";
// A guardian's country as the maps name it, and as Hesper says it.
export const countryName = (id) => BIOMES[MYTHICS[id].biome].name;
export const countryWords = (id) => (MYTHICS[id].biome === 'volcano' ? 'the volcanoes' : `the ${countryName(id)}`);
const ids = (list) => (Array.isArray(list) ? [...new Set(list.filter((id) => TWELVE[id]))] : []);

export class Twelve {
  constructor(game, saved) {
    this.game = game;
    const s = saved && typeof saved === 'object' ? saved : {};
    this.revealed = new Set(ids(s.revealed));
    this.dormant = new Set(ids(s.dormant).filter((id) => this.revealed.has(id)));
    this.slain = new Set(ids(s.slain));
    this.taken = ids(s.taken); // in the order taken
    this.heard = ids(s.heard).filter((id) => this.taken.includes(id)); // the seals Hesper has been told of
    this.wounds = Object.fromEntries(Object.entries(s.wounds && typeof s.wounds === 'object' ? s.wounds : {}).filter(([id, hp]) => TWELVE[id] && Number.isFinite(hp)));
    this.done = !!s.done; // chapter 1 closed: all twelve brought to Hesper
    this.wait = 0;
    this.syncStones();
  }

  get sites() { return this.game.gen.twelve; }
  // Hesper has told of the Twelve: the end of Act I
  get told() { return !!this.game.story?.done; }
  // The lowest-level seal not yet taken, or null.
  get next() { return TWELVE_ORDER.find((id) => !this.taken.includes(id)) ?? null; }

  // A guardian's site as a territory ({ key, x, z, kind, tier, sea }), for the code that keeps a great
  // creature at home; null for any other key.
  site(key) {
    const id = key?.startsWith(HOME) ? key.slice(HOME.length) : null, s = id && this.sites?.get(id);
    return s ? { key, x: s.x + 0.5, z: s.z + 0.5, kind: id, tier: MYTHICS[id].tier, sea: s.sea, radius: arenaRadius(id) } : null;
  }

  // Its seal can be taken: its guardian has fallen, or there are no hostile creatures in this world.
  open(id) { return this.told && (this.slain.has(id) || !this.game.rules.enemies); }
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

  /**
   * Determines whether a sea guardian (e.g. Kraken) rises when the player enters its site domain
   * by sea, on its ring island, or airborne within aerial attack reach.
   *
   * @param {{ x: number, z: number, sea: boolean }} s - Twelve site descriptor.
   * @param {string|null} [id=null] - Guardian creature id.
   * @returns {boolean} True when the sea guardian should spawn and defend its domain.
   */
  rises(s, id = null) {
    const g = this.game, p = g.player, tx = Math.floor(p.x), tz = Math.floor(p.z), here = g.gen.tile(tx, tz);
    return (here.water && here.salt && (g.swimming || !!g.vehicle))
      || g.gen.twelveAt(tx, tz) === s
      || (!!g.inAir && p.y <= WATER_Y + 32 && canAttackAir(id ?? s.id ?? 'kraken'));
  }

  // Once a second: sites come into view, and the guardian of any the player has come near is there.
  tick(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const g = this.game, p = g.player;
    for (const [id, s] of this.sites ?? []) {
      const d = Math.hypot(s.x + 0.5 - p.x, s.z + 0.5 - p.z);
      const wakes = this.told && this.dormant.has(id);
      if (d <= TWELVE_REVEAL && (wakes || !this.revealed.has(id))) {
        this.revealed.add(id);
        if (this.told) {
          this.dormant.delete(id);
          if (g.zones?.phoneHud) g.zones.discoverBoss(HOME + id, id, 'mythical');
          else g.toast(`The ${LORE[id].name} keeps the ${TWELVE[id].seal} here. Marked on your map`);
        } else {
          this.dormant.add(id);
          g.toast('Dormant seal stone. Finish the Twelve Trials to wake it.');
        }
        g.emit('story', { state: 'revealed' });
      }
      if (!this.told || d > TWELVE_WAKE + arenaRadius(id) - TERRITORY_RADIUS || this.open(id) || g.enemies.some((e) => e.home === HOME + id)) continue;
      if (s.sea && !this.rises(s, id)) continue;
      const spot = s.sea ? this.seaSpot(s) : roomNear(g, s.x + 0.5, s.z + 0.5, id);
      if (!spot) continue;
      const e = g.spawnEnemy(spot[0], spot[1], id);
      e.home = HOME + id;
      if (s.sea) e.y = seaSubmergeY(id, g.gen.tile(Math.floor(spot[0]), Math.floor(spot[1])).bed ?? -6);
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
    else if (!this.told) g.toast('Dormant seal stone. Finish the Twelve Trials to wake it.');
    else if (!this.open(id)) g.toast(`The ${LORE[id].name} will not let you near the ${t.seal}`);
    else this.take(id);
    return true;
  }

  // The word on the Use button at a stone.
  useWord(id) { return this.open(id) && !this.taken.includes(id) ? 'Take the seal' : 'Look'; }

  /**
   * Claims a Seal Stone after its guardian has fallen and awards scaled Chapter I story XP.
   *
   * How: Appends `id` to `this.taken`, awards `SEAL_XP_SHARE` of the current level's XP requirement,
   * records `'seal'`, updates stone visuals, and emits `'story'`.
   * Why: Ensures Hesper's main story continues paying steady, level-relevant XP moving forward into
   * Chapter I rather than paying only on the 12th seal.
   * Benefits:
   * - Every Seal taken feels like a major story milestone with tangible character growth.
   *
   * @param {string} id - Guardian id from `TWELVE_ORDER`.
   * @returns {void}
   */
  take(id) {
    if (!this.sites?.has(id) || !this.open(id) || this.taken.includes(id)) return false;
    const g = this.game;
    this.taken.push(id);
    this.revealed.add(id);
    this.dormant.delete(id);
    const sealXp = Math.round(xpToNext(g.progress.level) * SEAL_XP_SHARE);
    if (sealXp > 0) g.gainXp(sealXp);
    g.toast(`You have taken the ${TWELVE[id].seal} (${this.taken.length}/${TWELVE_ORDER.length})`);
    g.record('seal');
    this.syncStones();
    g.emit('story', { state: 'seal' });
    return true;
  }

  // ---- Hesper, chapter 1 ----
  // The country of the next seal, as Hesper says it, or null with all twelve taken.
  nextCountry() { return this.next ? countryWords(this.next) : null; }

  // Her line pointing the way to the next seal, from her camp.
  pointer() {
    const id = this.next, s = id && this.sites?.get(id), c = this.game.gen.camp;
    if (!s) return CLOSE;
    const from = c ? { x: c.x + 0.5, z: c.z + 0.5 } : this.game.player;
    return `The next is somewhere in ${countryWords(id)}, to the ${bearing(from.x, from.z, s.x + 0.5, s.z + 0.5)} of here.`;
  }

  // Spoken to after her prologue: a line for each seal taken since she last heard, in the order
  // taken; at twelve of twelve, the chapter's close (paid once); otherwise the way to the next.
  talk() {
    const out = [];
    let newlyHeard = 0;
    for (const id of this.taken) {
      if (this.heard.includes(id)) continue;
      out.push(TWELVE[id].heard);
      this.heard.push(id);
      newlyHeard++;
    }
    if (newlyHeard > 0) {
      const reportXp = Math.round(xpToNext(this.game.progress.level) * REPORT_SEAL_XP_SHARE * newlyHeard);
      if (reportXp > 0) this.game.gainXp(reportXp);
    }
    if (this.taken.length === TWELVE_ORDER.length) {
      if (!this.done) {
        out.push(CLOSE);
        this.finish();
      }
      out.push(...(this.game.finale?.talk() ?? [])); // where the Titan sleeps, and how it goes (finale.js)
      if (!out.length) out.push(CLOSE);
    } else if (!out.length) out.push(this.pointer());
    this.game.emit('story', { state: 'heard' });
    return out;
  }

  // What she would say now, without being told anything.
  words() {
    const next = this.done ? this.game.finale?.words() ?? [] : [];
    return next.length ? next : [this.done || this.taken.length === TWELVE_ORDER.length ? CLOSE : this.pointer()];
  }

  finish() {
    const g = this.game;
    this.done = true;
    g.give('coin', CHAPTER_COINS);
    g.gainXp(xpToNext(g.progress.level));
    checkTitleUnlocks(g);
    g.questlines?.check();
    g.toast(`The Twelve: all twelve seals are in your keeping. ${CHAPTER_COINS} coins`);
    g.emit('inv');
    g.emit('story', { state: 'twelve' });
  }

  // The row the HUD shows over the jobs once the prologue is done, or null once the chapter is closed.
  hudLine() {
    if (this.done) return this.game.finale?.hudLine() ?? null;
    const n = this.taken.length, who = `The Twelve · ${n}/${TWELVE_ORDER.length}`;
    if (n === TWELVE_ORDER.length) return { who, what: 'Go back to Hesper', state: 'see Hesper' };
    const id = this.next, s = this.sites?.get(id), p = this.game.player;
    if (!s) return null;
    const x = s.x + 0.5, z = s.z + 0.5, state = `${Math.round(Math.hypot(x - p.x, z - p.z))} m`;
    if (this.open(id)) return { who, what: `Take the ${TWELVE[id].seal}`, state };
    if (this.revealed.has(id)) return { who, what: `Next: the ${LORE[id].name}'s ${TWELVE[id].seal}`, state };
    return { who, what: `Next: ? ${countryName(id)}, to the ${bearing(p.x, p.z, x, z)}`, state };
  }

  // The mark over Hesper: '?' at twelve of twelve until she is told, '!' while she has seals to hear of.
  mark() {
    if (this.done) return this.game.finale?.mark() ?? '';
    if (this.taken.length === TWELVE_ORDER.length) return '?';
    return this.taken.some((id) => !this.heard.includes(id)) ? '!' : '';
  }

  // ---- what the maps, the compass and the journal show ----
  // Every site once Hesper has told of them, and any found before that.
  marks() {
    const out = [];
    for (const id of TWELVE_ORDER) {
      const s = this.sites?.get(id);
      if (!s || (!this.told && !this.revealed.has(id))) continue;
      const m = { id, x: s.x + 0.5, z: s.z + 0.5 };
      if (this.taken.includes(id)) out.push({ ...m, color: COLOURS.taken, label: `${TWELVE[id].seal} ✓` });
      else if (!this.told) out.push({ ...m, state: 'dormant', color: COLOURS.dormant, label: 'Dormant seal stone' });
      else if (this.revealed.has(id)) out.push({ ...m, color: COLOURS.revealed, label: `${LORE[id].name} · ${TWELVE[id].seal}` });
      else out.push({ ...m, color: COLOURS.unknown, label: `? ${countryName(id)}` });
    }
    out.push(...(this.game.finale?.marks() ?? [])); // the Caldera of the Unmade
    return out;
  }

  // The compass shows only the next seal, once told.
  compassMark() {
    if (this.done) return this.game.finale?.compassMark() ?? null;
    const id = this.told && !this.done ? this.next : null, s = id && this.sites?.get(id);
    return s ? { x: s.x + 0.5, z: s.z + 0.5, color: this.revealed.has(id) ? COLOURS.revealed : COLOURS.unknown } : null;
  }

  // The journal's Seals tab: one row to each, in the order of levels, hidden until told or found.
  journalRows() {
    if (!this.told) return [];
    return TWELVE_ORDER.map((id) => {
      const t = TWELVE[id], name = LORE[id].name;
      if (this.taken.includes(id)) return { id, state: 'taken', title: `${t.seal}: ${name}`, lines: [t.text] };
      if (this.revealed.has(id)) return { id, state: 'revealed', title: `${t.seal}: ${name}`, lines: ['Not yet taken'] };
      return { id, state: 'unknown', title: `Somewhere in ${countryWords(id)}`, lines: [] };
    });
  }

  toJSON() {
    const sites = Object.fromEntries([...(this.sites ?? [])].map(([id, s]) => [id, { x: s.x, z: s.z }]));
    return { sites, revealed: [...this.revealed], dormant: [...this.dormant], slain: [...this.slain], taken: [...this.taken], heard: [...this.heard], wounds: { ...this.wounds }, done: this.done };
  }
}
