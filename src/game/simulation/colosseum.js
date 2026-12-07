// Bouts in the Sunken Colosseum (world/colosseum.js). Striking the gong on the pit floor calls one,
// two or three challengers from the Mercenary and Adventurers' Guild roster, matched to the player's
// level. Win and the purse is paid in coin and experience; win enough and the player climbs a rank,
// where the bouts are bigger and the purses richer. Falling in the pit is a yield, not a death: the
// player keeps their pack and stands again, and only the streak is lost.
import { FLOOR_R, COLOSSEUM_NAME } from '../../world/features/colosseum.js';
import { hash2 } from '../../core/noise.js';

export const ARENA_RANKS = Object.freeze([
  { name: 'Sand', wins: 3, foes: 1, lv: -2, purse: 1 },
  { name: 'Bronze', wins: 3, foes: 1, lv: 0, purse: 1.15 },
  { name: 'Iron', wins: 3, foes: 2, lv: -1, purse: 1.3 },
  { name: 'Silver', wins: 3, foes: 2, lv: 1, purse: 1.5 },
  { name: 'Gold', wins: 4, foes: 2, lv: 3, purse: 1.75 },
  { name: 'Obsidian', wins: 4, foes: 3, lv: 2, purse: 2.1 },
  { name: 'Champion', wins: Infinity, foes: 3, lv: 5, purse: 2.6 },
]);
export const SITE_KEY = 'colosseum';
const LEAVE_R = 84; // past the colonnade and its gallery: a fighter who walks out of the pit forfeits
const CALL_DELAY = 2.5; // seconds from the gong to the challengers stepping out
const YIELD_HEALTH = 0.35;

/**
 * Who answers the gong: how many challengers, at what level and strength, from which side.
 *
 * @param {number} rank - Index into ARENA_RANKS.
 * @param {number} wins - Wins already taken at this rank.
 * @param {number} playerLv - The player's level.
 * @param {number} bout - How many bouts have been called before (varies the challengers).
 * @returns {{ title: boolean, foes: Array<{ level: number, hpScale: number, hitScale: number, faction: string }> }}
 */
export function boutPlan(rank, wins, playerLv, bout) {
  const R = ARENA_RANKS[Math.max(0, Math.min(ARENA_RANKS.length - 1, rank))];
  const title = Number.isFinite(R.wins) && wins === R.wins - 1; // the bout that wins the next rank
  const n = R.foes, base = Math.max(1, Math.round(playerLv + R.lv));
  const foes = [];
  for (let i = 0; i < n; i++) {
    const lead = title && i === 0;
    foes.push({
      level: Math.max(1, base - (n > 1 ? 1 : 0) + (lead ? 3 : 0)),
      hpScale: (n === 1 ? 1.1 : 0.85) * (lead ? 1.3 : 1),
      hitScale: n === 1 ? 1 : 0.85,
      faction: (bout + i) % 2 ? 'guild' : 'mercenary',
    });
  }
  return { title, foes };
}

/** The purse for a won bout: what the challengers carried, raised by rank and by the win streak. */
export const purseFor = (carried, rank, streak) =>
  Math.round(carried * (ARENA_RANKS[rank]?.purse ?? 1) * (1 + Math.min(5, streak) * 0.1));

// a named fighter of the roster near `level`, from `faction`, not already in this bout
function pickTemplate(roster, faction, level, salt, taken) {
  const pool = roster.filter((h) => h.faction === faction && !taken.has(h.id));
  const list = (pool.length ? pool : roster.filter((h) => !taken.has(h.id)))
    .sort((a, b) => Math.abs((a.lv ?? 1) - level) - Math.abs((b.lv ?? 1) - level));
  return list[Math.floor(hash2(salt, level, 7411) * Math.min(6, list.length))] ?? roster[0];
}

export class Colosseum {
  constructor(game, saved) {
    this.game = game;
    const n = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
    this.rank = Math.min(ARENA_RANKS.length - 1, n(saved?.rank));
    this.wins = n(saved?.wins); // at the current rank
    this.totalWins = n(saved?.totalWins);
    this.losses = n(saved?.losses);
    this.streak = n(saved?.streak);
    this.best = n(saved?.best);
    this.bouts = n(saved?.bouts);
    this.seen = !!saved?.seen || this.bouts > 0; // the player has stood in the pit: its Chronicle page is written
    this.bout = null; // a bout under way is not saved: a reload ends it quietly
  }

  get site() { return this.game.gen?.colosseum ?? null; }
  get rankName() { return ARENA_RANKS[this.rank].name; }

  toJSON() {
    const { rank, wins, totalWins, losses, streak, best, bouts, seen } = this;
    return { rank, wins, totalWins, losses, streak, best, bouts, seen };
  }

  /** Whether `(x, z)` is inside the pit, the colonnade included. */
  inside(x, z) {
    const s = this.site;
    return !!s && Math.hypot(x - s.x, z - s.z) <= LEAVE_R;
  }

  /** Whether the player is down in the pit (below the rim): the world beyond it is then out of sight. */
  inPit() {
    const s = this.site, p = this.game.player;
    return !!s && p.y < s.h - 1 && this.inside(p.x, p.z);
  }

  /** The gong is struck: call the next bout, or say how the one under way stands. */
  strike() {
    const g = this.game, s = this.site;
    if (!s) return false;
    if (this.bout) {
      const left = this.fighters().length;
      g.toast(this.bout.call > 0 ? 'The challengers are coming out' : `Bout under way: ${left} challenger${left === 1 ? '' : 's'} still standing`);
      return true;
    }
    if (g.rules?.enemies === 0) return void g.toast('No one answers the gong in a peaceful world');
    if (g.vehicle) return void g.toast('Step down to fight in the pit');
    const plan = boutPlan(this.rank, this.wins, g.progress?.level ?? 1, this.bouts);
    this.bouts += 1;
    this.bout = { ...plan, call: CALL_DELAY, spawned: 0, downed: 0, carried: 0, xp: 0 };
    const R = ARENA_RANKS[this.rank], lv = plan.foes[0].level;
    const need = Number.isFinite(R.wins) ? ` · ${this.wins}/${R.wins} wins to ${ARENA_RANKS[this.rank + 1].name}` : '';
    g.toast(`🔔 ${plan.title ? 'Title bout' : `${R.name} bout`}: ${plan.foes.length} challenger${plan.foes.length > 1 ? 's' : ''}, Lv ${lv}${need}`);
    g.emit('colosseum', { state: 'called', rank: this.rank });
    return true;
  }

  /**
   * Starts a direct 1-on-1 Colosseum bout against one of the resident standing challenger NPCs.
   *
   * How: Validates that no bout is active and combat is allowed, picks a matching roster template
   * for the NPC's archetype and faction, removes the peaceful standing NPC copy from `villagers.list`,
   * and spawns them as an active `mercenaries.spawnSiteFighter` combatant in the pit with their own
   * name, title, battle cry, and level scaling.
   * Why: Lets players walk up to resident Colosseum gladiators and challenge them directly without
   * waiting on the gong, while keeping full Colosseum purse, rank, yield, and forfeit rules.
   * Benefits:
   * - Zero duplicate NPCs during combat (`bout.npcId` suppresses the standing copy until the bout ends).
   * - Wins against resident challengers count toward Colosseum rank, streak, coins, and bonus XP.
   *
   * @param {Object} npc - Resident colosseum challenger descriptor from `colosseumFolk()`.
   * @returns {boolean} True when the direct challenge bout started.
   */
  challengeNpc(npc) {
    const g = this.game, s = this.site, mercs = g.mercenaries;
    if (!s || !npc?.challenge) return false;
    if (this.bout) {
      const left = this.fighters().length;
      g.toast(this.bout.call > 0 ? 'The challengers are coming out' : `Bout under way: ${left} challenger${left === 1 ? '' : 's'} still standing`);
      return true;
    }
    if (g.rules?.enemies === 0) return void g.toast('No one accepts a challenge in a peaceful world');
    if (g.vehicle) return void g.toast('Step down to fight in the pit');
    if (!mercs) return false;

    const ch = npc.challenge;
    const playerLv = g.progress?.level ?? 1;
    const level = Math.max(1, Math.round(playerLv + (ch.lvOffset ?? 0)));
    const pool = mercs.roster.filter((h) => h.archetype === ch.archetype && (!ch.faction || h.faction === ch.faction));
    const fallback = mercs.roster.filter((h) => h.archetype === ch.archetype);
    const tpl = pool[0] ?? fallback[0] ?? pickTemplate(mercs.roster, ch.faction ?? 'mercenary', level, this.bouts * 11 + 3, new Set());

    this.bouts += 1;
    this.bout = {
      title: false,
      npcId: npc.id,
      foes: [{ level, hpScale: ch.hpScale ?? 1.1, hitScale: ch.hitScale ?? 1, faction: ch.faction ?? 'mercenary' }],
      call: 0,
      spawned: 1,
      downed: 0,
      carried: 0,
      xp: 0,
    };
    if (g.villagers?.list) {
      g.villagers.list = g.villagers.list.filter((v) => v.id !== npc.id);
    }
    const f = mercs.spawnSiteFighter({
      id: `${SITE_KEY}:${this.bouts}:0`,
      template: tpl,
      x: npc.x,
      y: s.floor,
      z: npc.z,
      siteKey: SITE_KEY,
      siteX: s.x + 0.5,
      siteZ: s.z + 0.5,
      level,
      hpScale: ch.hpScale ?? 1.1,
      hitScale: ch.hitScale ?? 1,
      shortName: npc.name,
      title: ch.title ?? 'Pit Challenger',
      cry: ch.cry ?? 'Draw your blade!',
    });
    f.colosseum = true;
    f.sponsor = COLOSSEUM_NAME;
    g.toast(`⚔ ${npc.name} (Lv ${level}) steps forward: "${ch.cry ?? 'Draw your blade!'}"`);
    g.emit('colosseum', { state: 'begun', rank: this.rank, npcId: npc.id });
    return true;
  }

  fighters() {
    return (this.game.mercenaries?.active ?? []).filter((h) => h.pinnedSite === SITE_KEY);
  }

  // the challengers step out on the far side of the floor from the player
  call() {
    const g = this.game, s = this.site, p = g.player, mercs = g.mercenaries, b = this.bout;
    if (!mercs) return this.end(false, 'quiet');
    const away = Math.atan2(p.z - s.z, p.x - s.x) + Math.PI;
    const taken = new Set();
    b.foes.forEach((foe, i) => {
      const tpl = pickTemplate(mercs.roster, foe.faction, foe.level, this.bouts * 7 + i, taken);
      taken.add(tpl.id);
      const a = away + (i - (b.foes.length - 1) / 2) * 0.45;
      const x = s.x + 0.5 + Math.cos(a) * (FLOOR_R - 5), z = s.z + 0.5 + Math.sin(a) * (FLOOR_R - 5);
      const f = mercs.spawnSiteFighter({
        id: `${SITE_KEY}:${this.bouts}:${i}`, template: tpl, x, y: s.floor, z,
        siteKey: SITE_KEY, siteX: s.x + 0.5, siteZ: s.z + 0.5,
        level: foe.level, hpScale: foe.hpScale, hitScale: foe.hitScale,
        title: b.title && i === 0 ? `${ARENA_RANKS[this.rank + 1]?.name ?? 'Champion'} Rank Holder` : tpl.title,
      });
      f.colosseum = true;
      f.sponsor = COLOSSEUM_NAME;
      b.spawned++;
    });
    g.toast(`⚔ ${b.foes.length > 1 ? 'The challengers enter' : 'Your challenger enters'} the pit!`);
    g.emit('colosseum', { state: 'begun', rank: this.rank });
  }

  tick(dt) {
    const b = this.bout, p = this.game.player;
    if (!this.seen && this.inside(p.x, p.z)) this.seen = true;
    if (!b) return;
    if (!this.inside(p.x, p.z)) return this.end(false, 'left');
    if (b.call > 0) {
      b.call -= dt;
      if (b.call <= 0) this.call();
      return;
    }
    // a challenger can also be taken away from outside (a peaceful-world switch, a leash): no result
    if (!this.fighters().length && b.downed < b.spawned) this.end(false, 'quiet');
  }

  /** A challenger is down (from Mercenaries.struck): their share of experience now, their coin into the purse. */
  onFighterDown(h) {
    const g = this.game, b = this.bout;
    g.gainXp(h.xp);
    if (!b) return;
    b.downed++;
    b.carried += h.coins;
    b.xp += h.xp;
    const left = b.spawned - b.downed;
    if (left > 0) g.toast(`${h.shortName} yields! ${left} still standing · +${h.xp} XP`);
    else this.end(true);
  }

  /**
   * The player has fallen in the pit during a bout: they yield and stand again, keeping their pack.
   *
   * @returns {boolean} True when the fall was taken as a yield (the caller must not faint).
   */
  spare() {
    const g = this.game, p = g.player;
    if (!this.bout || !this.inside(p.x, p.z)) return false;
    p.health = Math.max(1, Math.round(g.maxHealth * YIELD_HEALTH));
    this.end(false, 'yield');
    return true;
  }

  end(won, why = 'won') {
    const g = this.game, b = this.bout;
    this.bout = null;
    g.mercenaries?.clearSiteFighters(SITE_KEY);
    if (!b) return;
    if (!won) {
      if (why === 'quiet') return;
      this.losses += 1;
      this.streak = 0;
      g.toast(why === 'yield'
        ? 'You go down in the dust and yield. The crowd groans; your streak is over'
        : 'You left the pit: the bout is forfeit and your streak is over');
      g.emit('colosseum', { state: 'lost', why });
      return;
    }
    const R = ARENA_RANKS[this.rank];
    const coins = purseFor(b.carried, this.rank, this.streak);
    const xp = Math.round(b.xp * 0.25);
    this.streak += 1;
    this.best = Math.max(this.best, this.streak);
    this.wins += 1;
    this.totalWins += 1;
    g.give('coin', coins);
    if (xp) g.gainXp(xp);
    let line = `🏆 Victory! Purse +${coins} coins, +${xp} bonus XP · streak ${this.streak}`;
    if (this.wins >= R.wins && this.rank < ARENA_RANKS.length - 1) {
      this.rank += 1;
      this.wins = 0;
      const prize = coins * 2; // a promotion pays twice the purse that won it
      g.give('coin', prize);
      line += ` · Promoted to ${this.rankName} rank (+${prize} coins)`;
    }
    g.toast(line);
    g.emit('inv');
    g.emit('colosseum', { state: 'won', rank: this.rank, coins, xp });
  }
}
