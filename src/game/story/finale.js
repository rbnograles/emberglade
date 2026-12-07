import { TWELVE_ORDER } from '../creatures/mythics.js';
import { RISE_TIME } from './throne.js';
import { bearing } from './quests.js';
import { xpToNext } from '../progression/progress.js';
import { checkTitleUnlocks } from '../progression/titles.js';

// The finale of the Twelve (docs/world-lore.md, quests TW-FIN and EX-WARDEN in docs/quest-registry.md).
// Once all twelve seals are in the player's keeping, Hesper tells where the Titan sleeps: the Caldera of
// the Unmade (world/caldera.js). Oswin Lastlight, the Last Warden, keeps the head of its stair in his EX
// suit Ember Vigil; beaten, he yields (he never dies) and lets the player down. That duel is also the
// Guild's EX trial (game/guild.js). At the foot of the stair the true Titan, kind 'unmade', sits on its
// throne. Nothing harms it there. With all twelve seals held and the Warden beaten, it wakes when the
// player stands in its hall, rises over RISE_TIME and fights. Beaten down, it is bound to its throne
// again with the twelve seals, and sits there for good.
//
// The Titan's model reads e.seated (asleep on the throne) and e.rise (0 seated .. 1 standing); the game
// keeps a seated or rising Titan still and unharmed (game.js: the enemy loop and woundEnemy).
export const TITAN_HOME = 'caldera:unmade'; // the Titan's e.home, and its arena's key (territories.byKey)
export const WARDEN_SITE = 'caldera:warden'; // Oswin's pinnedSite
export const CALDERA_FOUND = 90; // tiles from the hall: the caldera is found on coming this close
const WARDEN_NEAR = 60; // tiles from his post: the Warden is there
const TITAN_NEAR = 110; // tiles from the throne: the Titan is seen on it
export const WARDEN_LEVEL = 990;
const COLOUR = '#ff7a1f';

/** Oswin Lastlight, the Last Warden, as a fighter template for Mercenaries.spawnSiteFighter. */
export const OSWIN = Object.freeze({
  id: 'oswin', shortName: 'Oswin Lastlight', title: 'the Last Warden', epithet: 'the Last Warden', faction: 'warden', tier: 1,
  rarity: 'mythical', rarityColor: '#ff3a6a', archetype: 'guild_warden', weapon: 'a_runeblade',
  skills: ['judgment_slam', 'flame_barrage', 'shield_bash', 'whirlwind_cleave', 'war_cry'], strength: 'unyielding', weakness: null,
  armor: [0x2f2b31, 0x4a2418, 0x2f2b31, null, 0x2f2b31, 0x2f2b31, 0xd0a54c],
  suit: 'vigil', // Ember Vigil (game/armour.js WARDEN_SUIT), drawn by render/characters.js
  yields: true, // never slain: at his last blow he yields (Mercenaries.struck)
  cry: 'The stair is mine to keep. Come and show me you can bear what sits below it.',
  bio: 'The last of the Twelve\'s wardens. He has kept the caldera stair since the seals first failed.',
  // A tough fight, short of the Titan's: an SSS level-1000 character with their actives (dev/fight-bot.js
  // build, the SSS set and arts) takes about three minutes and ends near 45% health (measured 2026-12-04).
  // His blows must be heavy: a level-1000 hero's regeneration drinks a light, steady rain of hits.
  hpScale: 50, hitScale: 2.9,
});

const LINES = {
  reveal: (dir) => [
    `It sleeps in the Caldera of the Unmade, in the volcanoes to the ${dir} of here. A great stair goes down into it, and at the foot of the stair is the throne they made for it.`,
    'They built that throne for it before they bound it. I think they meant to seat it there in honour, once it was finished. It never was, so they seated it there to keep it.',
    'An old man keeps the head of that stair. Oswin Lastlight, the last of the Twelve\'s wardens. He won\'t let anyone down who can\'t stand against him, and he\'s right not to.',
    'The wardens were an order who fought beside the guardians. Kaien was one of them, once. When the seals first began to fail they went to hold the stair, and Oswin is the only one still standing on it.',
    'Don\'t hate him for stopping you. Thank him after.',
    'Beat him, go down, and when it wakes, beat it down. Twelve seals will hold it on its throne again.',
  ],
  warden: (dir) => [`Oswin keeps the stair of the Caldera, to the ${dir}. Show him you can stand against him.`],
  passed: ['The Warden let you pass. Then the throne is waiting, and so is it.'],
  bound: [
    'It\'s bound, and the twelve seals hold it. Look at the sky. I never thought I\'d see the dusk lift.',
    'You\'ve earned the rest of it, so here it is. The ones who made it were not gods. They were people: smiths and wardens, a guild of them, from before there were any hearths.',
    'They wanted a fire nobody would ever have to keep. So they built something to carry the world\'s fire for them, and they lit it from the first fire there was.',
    'It woke wanting more. Why, nobody knows, and if Oswin knows he has never said. They stopped before it was finished, found they could not unmake it, and bound it.',
    'Oswin\'s order was the last of them. The keepers took embers from its fire and lit the hearths with them. Every fire you have sat by came, a long way back, from that thing on its throne.',
    'Bound is not ended. Something of it will still slip out now and then. But the days will grow longer from here, not shorter.',
    'Keep a fire lit anyway. Old habit.',
  ],
  after: ['It sits on its throne, and the seals hold it. Go carefully all the same.'],
  yields: [
    'Oswin Lastlight lowers his blade and kneels: "Enough. You can stand against me, so you may go down."',
    'Oswin Lastlight: "I held this stair for the ones who could not. Let me rest a while."',
    'Oswin Lastlight: "Take the twelve seals with you. When it wakes, do not let it stand for long."',
  ],
};

export class Finale {
  constructor(game, saved) {
    this.game = game;
    const s = saved && typeof saved === 'object' ? saved : {};
    this.revealed = !!s.revealed; // Hesper has told where the Titan sleeps
    this.found = !!s.found; // the player has come upon the caldera
    this.wardenBeaten = !!s.wardenBeaten; // Oswin has yielded
    this.bound = !!s.bound; // the Titan is beaten down and bound again
    this.boundHeard = !!s.boundHeard; // Hesper has been told
    this.wait = 0;
    this.hinted = false; // told this visit why the Titan does not wake
  }

  get site() { return this.game.gen.caldera ?? null; }
  get sealsHeld() { return (this.game.twelve?.taken.length ?? 0) >= TWELVE_ORDER.length; }
  get titan() { return this.game.enemies.find((e) => e.home === TITAN_HOME) ?? null; }

  // The Titan's arena, as a territory ({ key, x, z, kind, tier, sea, radius }) for territories.byKey.
  arena(key) {
    const s = this.site;
    return key === TITAN_HOME && s ? { key, x: s.hall.x, z: s.hall.z, kind: 'unmade', tier: 'absolute', sea: false, radius: s.hall.r } : null;
  }

  // The EX trial's step (game/guild.js), or null with no caldera in this world. Ready at once if Oswin
  // has already yielded.
  wardenStep() {
    const s = this.site;
    if (!s) return null;
    return { type: 'warden', n: 1, count: this.wardenBeaten ? 1 : 0, x: s.warden.x, z: s.warden.z,
      text: 'Beat Oswin Lastlight, the Last Warden, at the stair of the Caldera of the Unmade' };
  }

  // Each frame, for a Titan seated or rising (game.js keeps it out of the enemy loop meanwhile): it stays
  // on its throne, unharmed, and rises once woken.
  hold(e, dt) {
    const t = this.site?.titan;
    if (t) Object.assign(e, { x: t.x, z: t.z, y: t.y, dir: t.dir });
    e.windup = 0;
    e.stun = 0;
    if (!e.seated) e.rise = Math.min(1, (e.rise ?? 0) + dt / RISE_TIME);
  }

  // Once a second: the caldera is found, the Warden keeps his post, the Titan sits on its throne, and
  // wakes when it should.
  tick(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const g = this.game, s = this.site, p = g.player;
    if (!s) return;
    const fromHall = Math.hypot(p.x - s.hall.x, p.z - s.hall.z);
    if (!this.found && fromHall <= CALDERA_FOUND) {
      this.found = true;
      g.toast('The Caldera of the Unmade. A great stair goes down to a throne. Marked on your map');
      g.emit('story', { state: 'caldera' });
    }
    const enemies = g.rules?.enemies !== 0;
    // the Warden at the head of the stair
    const mercs = g.mercenaries;
    if (enemies && !this.wardenBeaten && mercs && Math.hypot(p.x - s.warden.x, p.z - s.warden.z) <= WARDEN_NEAR
      && !mercs.active.some((h) => h.pinnedSite === WARDEN_SITE)) {
      const look = { ...(mercs.roster?.[0]?.look ?? {}), hair: 0xd8d4cc, shirt: 0x2f2b31, pants: 0x2f2b31, accent: 0xd0a54c,
        extra: ['broad_shoulders', 'half_cape'], build: 'broad', height: 'tall' };
      mercs.spawnSiteFighter({ id: 'caldera:oswin', template: { ...OSWIN, look }, x: s.warden.x, y: s.warden.y, z: s.warden.z,
        siteKey: WARDEN_SITE, level: WARDEN_LEVEL, hpScale: OSWIN.hpScale, hitScale: OSWIN.hitScale });
    }
    // the Titan on its throne
    const t = this.titan, fromThrone = Math.hypot(p.x - s.titan.x, p.z - s.titan.z);
    if (!t && enemies && fromThrone <= TITAN_NEAR) {
      const e = g.spawnEnemy(s.titan.x, s.titan.z, 'unmade', s.titan.y);
      Object.assign(e, { home: TITAN_HOME, seated: true, rise: 0, dir: s.titan.dir, bound: this.bound });
    } else if (t?.seated && fromThrone > TITAN_NEAR + 20) g.removeEnemy(t);
    // it wakes
    const inHall = fromHall <= s.hall.r && Math.abs((p.y ?? s.floor) - s.floor) < 4;
    if (!inHall) this.hinted = false;
    if (t?.seated && inHall && !this.bound) {
      if (this.sealsHeld && this.wardenBeaten) this.wake(t);
      else if (!this.hinted) {
        this.hinted = true;
        g.toast(!this.wardenBeaten ? 'The Titan does not stir. The Last Warden still keeps the stair.'
          : 'The Titan does not stir. Without all twelve seals there is nothing to bind it with.');
      }
    }
  }

  wake(e) {
    const g = this.game;
    e.seated = false;
    e.rise = 0;
    e.engaged = 5;
    g.toast('The twelve seals burn in your keeping. The Unmade Titan rises from its throne');
    g.emit('story', { state: 'titan' });
  }

  // Oswin has taken his last blow: he yields, and the stair is open (and the EX trial done).
  wardenYields(h) {
    const g = this.game;
    this.wardenBeaten = true;
    for (const line of LINES.yields) g.toast(line);
    g.gainXp(h?.xp ?? 0);
    const q = g.quests?.active.get('guild:trial');
    if (q?.type === 'warden') {
      q.count = q.n;
      g.toast('Promotion trial for rank EX: done. Return to a guild master');
      g.emit('quest', { quest: q, state: 'progress' });
    }
    g.emit('story', { state: 'warden' });
  }

  // The Titan has gone (territories.gone): beaten down, it is bound again; otherwise it waits.
  gone(e) {
    if (e.hp > 0 || this.bound) return;
    const g = this.game;
    this.bound = true;
    g.gainXp(xpToNext(g.progress.level));
    g.toast('The Unmade Titan is beaten down. The twelve seals bind it to its throne again');
    g.toast('The long dusk lifts');
    g.emit('inv');
    g.emit('story', { state: 'bound' });
    checkTitleUnlocks(g); // Savior of Emberglade (titles-data.js)
  }

  // ---- Hesper ----
  // Her words after the twelfth seal (Twelve.talk): where it sleeps, then how it goes.
  talk() {
    const s = this.site;
    if (!s) return [];
    const dir = this.dir();
    if (!this.revealed) {
      this.revealed = true;
      this.game.emit('story', { state: 'caldera' });
      return LINES.reveal(dir);
    }
    if (this.bound) {
      if (this.boundHeard) return LINES.after;
      this.boundHeard = true;
      this.game.emit('story', { state: 'heard' });
      return LINES.bound;
    }
    return this.wardenBeaten ? LINES.passed : LINES.warden(dir);
  }

  words() { return this.site ? (this.revealed ? this.talkPreview() : []) : []; }
  talkPreview() { return this.bound ? LINES.after : this.wardenBeaten ? LINES.passed : LINES.warden(this.dir()); }

  dir() {
    const s = this.site, c = this.game.gen.camp, from = c ? { x: c.x + 0.5, z: c.z + 0.5 } : this.game.player;
    return bearing(from.x, from.z, s.hall.x, s.hall.z);
  }

  // The mark over Hesper: '!' while she has the caldera, or the binding, to tell of.
  mark() {
    if (!this.site) return '';
    return (!this.revealed && this.sealsHeld) || (this.bound && !this.boundHeard) ? '!' : '';
  }

  // The HUD's row once the Twelve's chapter is closed, or null.
  hudLine() {
    const s = this.site, p = this.game.player;
    if (!s || !this.revealed || this.bound) return null;
    const who = 'The Unmade Titan';
    if (!this.wardenBeaten) return { who, what: 'Beat the Last Warden at the caldera stair', state: `${Math.round(Math.hypot(s.warden.x - p.x, s.warden.z - p.z))} m` };
    return { who, what: 'Go down to the throne', state: `${Math.round(Math.hypot(s.hall.x - p.x, s.hall.z - p.z))} m` };
  }

  // ---- maps and compass ----
  marks() {
    const s = this.site;
    if (!s || !(this.revealed || this.found)) return [];
    return [{ id: 'caldera', x: s.hall.x, z: s.hall.z, color: COLOUR, label: this.bound ? 'Caldera of the Unmade ✓' : 'Caldera of the Unmade' }];
  }

  compassMark() {
    const s = this.site;
    return s && this.revealed && !this.bound ? { x: s.hall.x, z: s.hall.z, color: COLOUR } : null;
  }

  toJSON() {
    return { revealed: this.revealed, found: this.found, wardenBeaten: this.wardenBeaten, bound: this.bound, boundHeard: this.boundHeard };
  }
}
