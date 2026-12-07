// The Adventurers' Guild: ranks from F to SSS and EX above them all, the boards of quests in every
// castle hall and village square, promotion trials, and what guild work pays. Rank EX also grants
// the EX arts (skilltree.js), held by Progress for as long as the rank is. The quests themselves
// live with every other job in game.quests (ids 'guild:…'); this keeps the rank, the merit toward
// the next one, and which board quests are gone for the day.
import { hash2 } from '../../core/noise.js';
import { ITEMS } from '../equipment/items.js';
import { xpToNext, MAX_LEVEL } from '../progression/progress.js';
import { TIER_NAMES, TIER_LEVEL, WANDERER_OF, floorName, tierName } from '../creatures/mythics.js';
import { EX_ARTS, RANK_ARTS } from '../progression/skilltree.js';
import { RANK_SET, rankSetPieces } from '../equipment/armour.js';

export const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'EX'];
export const TOP_RANK = 'EX';
// level: needed to be promoted to it. merit: quests of the rank below it to finish first.
// mythicQuests: Mythical-creature-related guild quests required before taking the promotion trial
// (introduced from S -> SS onward, escalating for SSS and EX). fee: coins paid on promotion.
// purse: what one of its quests pays, before the kind of quest is reckoned in.
export const RANK = {
  F: { level: 1, merit: 0, mythicQuests: 0, fee: 0, purse: 10, colour: '#a8a29a' },
  E: { level: 10, merit: 8, mythicQuests: 0, fee: 60, purse: 20, colour: '#8fbf6a' },
  D: { level: 25, merit: 10, mythicQuests: 0, fee: 200, purse: 40, colour: '#5ab0d9' },
  C: { level: 50, merit: 14, mythicQuests: 0, fee: 500, purse: 80, colour: '#4a7fe0' },
  B: { level: 100, merit: 18, mythicQuests: 0, fee: 1200, purse: 150, colour: '#9a6fe0' },
  A: { level: 175, merit: 22, mythicQuests: 0, fee: 3000, purse: 300, colour: '#e0a040' },
  S: { level: 300, merit: 28, mythicQuests: 0, fee: 8000, purse: 600, colour: '#f2c94c' },
  SS: { level: 500, merit: 34, mythicQuests: 3, fee: 20000, purse: 1200, colour: '#ff7a3a' },
  SSS: { level: 800, merit: 42, mythicQuests: 6, fee: 50000, purse: 2500, colour: '#ff3a6a' },
  EX: { level: 1000, merit: 50, mythicQuests: 10, fee: 150000, purse: 5000, colour: '#f4d8ff' },
};
export const rankIndex = (r) => RANKS.indexOf(r);
export const nextRank = (r) => RANKS[rankIndex(r) + 1] ?? null;
// The highest level whose quests a rank is meant for: the level before the next rank opens.
export const rankTop = (r) => (nextRank(r) ? RANK[nextRank(r)].level - 1 : MAX_LEVEL);
// The rank a job stands at, so that every job can be sorted together: a guild quest's or an Elder's
// story's own, or for a villager's job, the highest rank open by the level at which its creature is a
// fair fight (a Rare one is E, a Mythical one SS). An errand with no creature to face is F.
export function jobRank(q) {
  if (RANK[q.rank]) return q.rank;
  const level = TIER_LEVEL[q.tier] ?? 1;
  return RANKS.findLast((r) => RANK[r].level <= level) ?? 'F';
}
export const XP_PER_RANK = 0.05; // every rank above F: this much more experience from everything
export const RANK_WEAPONS = {
  B: ['b_greatsword'],
  A: ['a_runeblade', 'a_aether_staff'],
  S: ['s_halberd', 's_solar_staff'],
  SS: ['ss_glaive', 'ss_astral_staff'],
  SSS: ['sss_greatsword', 'sss_celestial_staff'],
  EX: ['ex_blade', 'ex_staff'],
};
export const rankWeapons = (rank) => RANK_WEAPONS[rank] ?? [];
export const BOARD_SIZE = { castle: 8, village: 5 };
const SLOT_RANKS = [0, 0, -1, 1, 0, -2, 0, 1]; // each slot of a board: its rank against the player's

// What each kind of guild quest pays: a share of a level, and how many times the rank's purse.
export const SHARE = { slay: 0.33, fetch: 0.25, deliver: 0.3, hunt: 0.5 };
const COINS = { slay: 1, fetch: 0.8, deliver: 1, hunt: 1.5 };

// Experience for a share of a level, at the player's level but no higher than the top of the rank's band.
export const levelShare = (game, rank, share) => Math.round(xpToNext(Math.max(1, Math.min(game.progress.level, rankTop(rank)))) * share);

// What a guild quest of each rank asks. slay: [the least tier counted, how many, and the least grade
// within that tier]. fetch: [item, n]. hunt: a wanderer at a lair, or a great tier (and grade) in its
// territory. From Rank S upward, Mythical-tier slays and apex hunts count as Mythical quests toward
// SS, SSS, and EX promotions (and because Mythical-or-above counts The Twelve, Abominations, and the
// Titan, boards never soft-lock even after all Twelve seals are claimed).
export const ASKS = {
  F: { slay: ['common', 4], fetch: [['wood', 16], ['stone', 16], ['fiber', 12], ['berries', 10]] },
  E: { slay: ['common', 8], fetch: [['copper_ore', 8], ['coal', 10], ['hide', 4], ['feather', 6]] },
  D: { slay: ['rare', 4], fetch: [['iron_ore', 8], ['bone', 8], ['leather', 4], ['copper_bar', 4]], hunt: { lair: 'common' } },
  C: { slay: ['rare', 8], fetch: [['iron_bar', 6], ['crystal', 3], ['gloom_shard', 4], ['silver_ore', 6]], hunt: { lair: 'rare' } },
  B: { slay: ['rare', 12], fetch: [['silver_bar', 4], ['gold_ore', 6], ['venom_sac', 4], ['brute_tusk', 3]], hunt: { lair: 'unique' } },
  A: { slay: ['rare', 15], fetch: [['gold_bar', 4], ['golem_core', 2], ['rimeglass', 4], ['emberglass', 4]], hunt: { territory: 'legendary', or: 'unique' } },
  S: { slay: ['mythical', 1], fetch: [['diamond', 2], ['pearl', 4], ['emberglass', 8], ['rimeglass', 8]], hunt: { territory: 'legendary', grade: 3, any: true } },
  SS: { slay: ['mythical', 2], fetch: [['starmetal_ore', 6], ['diamond', 4], ['golem_core', 4]], hunt: { territory: 'abomination', any: true } },
  SSS: { slay: ['mythical', 3], fetch: [['starmetal_bar', 6], ['diamond', 8], ['golem_core', 6]], hunt: { territory: 'absolute', any: true } },
  EX: { slay: ['abomination', 2], fetch: [['starmetal_bar', 10], ['diamond', 12], ['golem_core', 8], ['pearl', 12]], hunt: { territory: 'absolute', any: true } },
};

// The trial for promotion to each rank: a slay of a tier, or a hunt (falling back to a slay of its
// tier when no lair or territory can be found near the hall).
// Promotions to SS and SSS explicitly require slaying Mythical-tier (or above) creatures.
export const TRIALS = {
  E: { slay: ['common', 6] },
  D: { hunt: { lair: 'common' }, slay: ['common', 10] },
  C: { hunt: { lair: 'rare' }, slay: ['rare', 4] },
  B: { hunt: { lair: 'unique' }, slay: ['rare', 10] },
  A: { hunt: { territory: 'legendary' }, slay: ['legendary', 1] },
  S: { hunt: { territory: 'legendary', grade: 3 }, slay: ['legendary', 1, 3] },
  SS: { slay: ['mythical', 2] },
  SSS: { slay: ['mythical', 4] },
  // beat Oswin Lastlight, the Last Warden, at the caldera stair (finale.js); in a world with no caldera,
  // slay an Absolute creature instead
  EX: { warden: true, slay: ['absolute', 1] },
};

const MYTHIC_TIERS = new Set(['mythical', 'abomination', 'absolute']);
const MYTHIC_RANKS = new Set(['S', 'SS', 'SSS', 'EX']);

/**
 * Determines whether a guild quest involves Mythical (or higher) creatures and therefore counts toward
 * the Mythical quest promotion requirement for Ranks SS, SSS, and EX.
 *
 * How: Checks the explicit `mythicQuest` tag or inspects the quest's `least` slay tier / `tier` hunt target
 * against `MYTHIC_TIERS` (`'mythical'`, `'abomination'`, `'absolute'`).
 * Why: Keeps Mythical-quest counting accurate for both freshly generated quests and quests restored from
 * older saves that lack the `mythicQuest` boolean.
 * Benefits:
 * - Zero migration friction for saved active guild quests.
 * - Single source of truth shared between `Guild.finished()`, `Guild.quest()`, and UI badges.
 *
 * @param {Object|null} q - Guild quest descriptor.
 * @returns {boolean} True when completing `q` counts as a Mythical creature guild quest.
 */
export function isMythicGuildQuest(q) {
  if (!q) return false;
  if (q.mythicQuest) return true;
  if (q.type === 'slay' && MYTHIC_TIERS.has(q.least)) return true;
  if (q.type === 'hunt' && MYTHIC_TIERS.has(q.tier)) return true;
  return false;
}

const number = (text) => {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return h;
};
// A creature's name after a verb: 'the Hydra', but 'The Sundered' keeps its own article.
const theName = (name) => (/^The /.test(name) ? name : 'the ' + name);
// "2 creatures of Legendary III or above"; "4 creatures" for any at all.
export function slayWords(n, least, grade = 0) {
  const some = `${n} creature${n === 1 ? '' : 's'}`;
  if (least === 'common') return some;
  return grade ? `${some} of ${floorName(least, grade)} or above` : `${some} of the ${TIER_NAMES[least]} tier or above`;
}

export class Guild {
  constructor(game, saved) {
    this.game = game;
    this.rank = RANKS.includes(saved?.rank) ? saved.rank : 'F'; // grants the EX arts, at EX
    this.merit = Math.max(0, Math.floor(saved?.merit ?? 0));
    this.mythicMerit = Math.max(0, Math.floor(saved?.mythicMerit ?? 0)); // Mythical-creature guild quests done toward SS/SSS/EX
    this.done = Math.max(0, Math.floor(saved?.done ?? 0)); // guild quests finished, all told
    // board key -> { day, gone: [slots taken or finished that day] }
    this.boards = Object.fromEntries(Object.entries(saved?.boards ?? {}).filter(([, b]) => Number.isFinite(b?.day) && Array.isArray(b.gone)).map(([k, b]) => [k, { day: b.day, gone: b.gone.filter(Number.isInteger) }]));
  }

  toJSON() { return { rank: this.rank, merit: this.merit, mythicMerit: this.mythicMerit, done: this.done, boards: this.boards }; }

  // The rank held. The S, SS, SSS, and EX arts come and go with the rank held, however it is set.
  get rank() { return this._rank; }
  set rank(r) {
    this._rank = r;
    this.game.progress?.grant(r);
  }

  get index() { return rankIndex(this.rank); }
  get xpBonus() { return this.index * XP_PER_RANK; }
  get next() { return nextRank(this.rank); }

  // Can a quest of this rank be taken? At most one rank above the player's own.
  canTake(rank) { return rankIndex(rank) <= this.index + 1; }

  // What a quest of this rank, done, adds toward the next rank: one at the player's rank, two above it,
  // and nothing once there is no rank left to rise to.
  meritFor(rank) { return !this.next ? 0 : rankIndex(rank) > this.index ? 2 : rankIndex(rank) === this.index ? 1 : 0; }

  /**
   * Returns a human-readable blocker explaining why the player cannot yet take the promotion trial
   * for the next rank, or `''` when all requirements (rank merit, Mythical quests, and level) are met.
   *
   * How: Checks `this.merit >= need.merit`, `this.mythicMerit >= need.mythicQuests` (for SS, SSS, EX),
   * and `this.game.progress.level >= need.level` in order.
   * Why: Enforces the heightened Guild progression standards, ensuring S -> SS, SS -> SSS, and SSS -> EX
   * adventurers prove themselves against Mythical-tier creatures before taking their promotion trials.
   * Benefits:
   * - Gives players clear, actionable feedback in the Guild Hall UI and toasts.
   *
   * @returns {string} Blocker text, or empty string when eligible.
   */
  trialBlocker() {
    const next = this.next;
    if (!next) return `There is no rank above ${this.rank}`;
    const need = RANK[next];
    if (this.merit < need.merit) return `Finish ${need.merit - this.merit} more ${this.rank}-rank quest${need.merit - this.merit === 1 ? '' : 's'} first`;
    const needMythic = need.mythicQuests ?? 0;
    if (this.mythicMerit < needMythic) {
      const left = needMythic - this.mythicMerit;
      return `Finish ${left} more Mythical creature guild quest${left === 1 ? '' : 's'} first`;
    }
    if (this.game.progress.level < need.level) return `Reach level ${need.level} first`;
    return '';
  }

  get trial() { return this.game.quests.active.get('guild:trial') ?? null; }

  // The promotion trial for the next rank, set by the guild master at a castle hall. Returns it, or null.
  startTrial(place) {
    const g = this.game, next = this.next, why = this.trialBlocker();
    if (why || this.trial) {
      if (why) g.toast(why);
      return null;
    }
    const t = TRIALS[next], roll = (salt) => hash2(number(place.key), this.done * 17 + salt, g.seed + 720);
    let step = t.warden ? g.finale?.wardenStep() ?? null : t.hunt ? this.huntFor(place, t.hunt, roll) : null;
    if (!step) {
      const [tier, n, grade = 0] = t.slay;
      step = { type: 'slay', least: tier, grade, n, count: 0, text: `Slay ${slayWords(n, tier, grade)}` };
    }
    const q = { ...step, id: 'guild:trial', guild: true, trial: true, rank: next, giver: 'the guild master', village: place.name, coins: 0, xp: levelShare(g, this.rank, 0.5),
      text: `Promotion trial for rank ${next}: ${step.text[0].toLowerCase()}${step.text.slice(1)}` };
    g.quests.active.set(q.id, q);
    g.toast(q.text);
    g.emit('quest', { quest: q, state: 'taken' });
    return q;
  }

  // Hand in a finished trial and pay the fee: the player goes up a rank and is given that rank's armour
  // set (armour.js), which must fit in the pack. Returns true when promoted.
  promote() {
    const g = this.game, q = this.trial, next = this.next;
    if (!q || !next || !g.quests.ready(q)) return false;
    const fee = RANK[next].fee;
    if (!g.inv.has('coin', fee)) {
      g.toast(`The fee for rank ${next} is ${fee} coins`);
      return false;
    }
    const gift = [
      ...rankSetPieces(next).map((id) => [id, 1]),
      ...rankWeapons(next).map((id) => [id, 1]),
    ];
    g.inv.remove('coin', fee);
    if (!g.fitsInPack(gift)) {
      g.inv.add('coin', fee);
      g.toast(`Make room in your pack for the rank ${next} armour: ${gift.length} free places`);
      return false;
    }
    for (const [id, n] of gift) g.inv.add(id, n);
    g.quests.active.delete(q.id);
    this.rank = next;
    this.merit = 0;
    this.mythicMerit = 0;
    g.gainXp(q.xp);
    if (rankIndex(next) >= rankIndex('D') && g.progress?.unlockFearAura?.()) {
      g.toast('Fear Aura unlocked! Lesser creatures now fear your presence.');
    }
    if (next === TOP_RANK) {
      for (const art of EX_ARTS) g.progress.toBar(art.id); // the EX arts that are cast go on free keys
      g.healPlayer(g.maxHealth, 'EX-rank promotion'); // Sovereign has just doubled both; trials may suppress healing
      g.player.mana = g.maxMana;
      g.toast('You are rank EX, the highest there is! The EX arts are yours: see them in the character sheet (K)');
    } else {
      const unlocked = RANK_ARTS.filter((art) => art.grantedRank === next);
      for (const art of unlocked) g.progress.toBar(art.id);
      g.toast(`You are now a rank ${next} adventurer! Every rank brings ${Math.round(XP_PER_RANK * 100)}% more experience`);
      if (unlocked.length) g.toast(`Rank ${next} guild arts unlocked! See them in the character sheet (K)`);
    }
    if (RANK_SET[next]) g.toast(`The guild gives you the ${RANK_SET[next].name} armour set. Wear all six pieces: ${RANK_SET[next].passiveText.toLowerCase()}`);
    const weapons = rankWeapons(next);
    if (weapons.length) g.toast(`Exclusive rank ${next} weapons awarded: ${weapons.map((id) => ITEMS[id].name).join(' & ')}`);
    g.emit('inv');
    g.emit('quest', { quest: q, state: 'done' });
    g.emit('guildrank', { rank: next });
    g.emit('progress');
    g.questlines?.check();
    return true;
  }

  // ---- the boards ----
  // A board's state for today: the slots gone (taken or finished) since this morning.
  gone(key) {
    const b = this.boards[key];
    return b && b.day === this.game.day ? b.gone : [];
  }

  markGone(key, slot) {
    if (this.boards[key]?.day !== this.game.day) this.boards[key] = { day: this.game.day, gone: [] };
    if (!this.boards[key].gone.includes(slot)) this.boards[key].gone.push(slot);
  }

  // Every quest on a board today: [{ slot, quest }], quest null where it has been taken or finished.
  // place: { key, kind ('castle' or 'village'), name, x, z }.
  board(place) {
    const g = this.game, size = BOARD_SIZE[place.kind] ?? BOARD_SIZE.village, gone = this.gone(place.key);
    const out = [];
    for (let slot = 0; slot < size; slot++) {
      const id = `guild:${place.key}:${g.day}:${slot}`;
      out.push({ slot, quest: gone.includes(slot) || g.quests.active.has(id) ? null : this.quest(place, slot) });
    }
    return out;
  }

  /**
   * Generates the deterministic guild board quest for a given `place`, `slot`, and game day.
   *
   * How: Computes the slot's rank relative to the player's rank via `SLOT_RANKS`, rolls quest type
   * (hunt, slay, deliver, fetch), and guarantees that high-rank boards (`S`, `SS`, `SSS`, `EX`) always
   * feature Mythical-creature-related quests on dedicated slots (slots 1 and 4) so adventurers working
   * toward SS, SSS, or EX promotions reliably find Mythical quests every day.
   * Why: Without guaranteed Mythical slots on S+ boards, RNG fetch/deliver rolls could stall promotion
   * progress for days even when the player is eager to hunt Mythical creatures.
   * Benefits:
   * - Consistent daily access to Mythical creature contracts from Rank S onward.
   * - Marks Mythical quests with `mythicQuest: true` for clear UI badges and `mythicMerit` tracking.
   *
   * @param {Object} place - Settlement `{ key, kind, name, x, z }`.
   * @param {number} slot - Board slot index (`0..7`).
   * @returns {Object} Generated guild quest object.
   */
  quest(place, slot) {
    const g = this.game, day = g.day;
    const roll = (salt) => hash2(number(place.key) + slot * 31, day * 7 + salt, g.seed + 700);
    const rank = RANKS[Math.max(0, Math.min(RANKS.length - 1, this.index + SLOT_RANKS[slot % SLOT_RANKS.length]))];
    const ask = ASKS[rank], kind = roll(1);
    const base = { id: `guild:${place.key}:${day}:${slot}`, guild: true, rank, board: place.key, slot, giver: 'the guild', village: place.name };
    const forceMythic = MYTHIC_RANKS.has(rank) && (slot === 1 || slot === 4);
    let q = null;
    if (forceMythic) {
      const [tier, n, grade = 0] = ask.slay;
      q = { type: 'slay', least: tier, grade, n, count: 0, text: `Slay ${slayWords(n, tier, grade)}` };
    }
    if (!q && ask.hunt && kind < 0.25) q = this.huntFor(place, ask.hunt, roll);
    if (!q && kind < 0.55) {
      const [tier, n, grade = 0] = ask.slay;
      q = { type: 'slay', least: tier, grade, n, count: 0, text: `Slay ${slayWords(n, tier, grade)}` };
    }
    if (!q && kind < 0.72) q = this.deliverFor(place, roll);
    if (!q) {
      const [item, n] = ask.fetch[(roll(2) * ask.fetch.length) | 0];
      q = { type: 'fetch', item, n, text: `Bring ${n} ${ITEMS[item].name.toLowerCase()} to any guild board` };
    }
    const built = { ...base, ...q, coins: Math.round(RANK[rank].purse * COINS[q.type]), xp: levelShare(g, rank, SHARE[q.type]) };
    if (isMythicGuildQuest(built)) built.mythicQuest = true;
    return built;
  }

  // A hunt from a place: a wanderer at a lair, or a great creature in its territory (and failing that,
  // the `or` wanderer's lair). Null when none can be found.
  huntFor(place, hunt, roll) {
    const qs = this.game.quests, from = { id: place.key, home: { x: place.x, z: place.z }, name: place.name, village: place.name };
    if (hunt.territory) {
      const t = qs.territoryHunt(from, roll, hunt.territory, { exact: !hunt.any, plain: true, grade: hunt.grade ?? 0 });
      if (t) return { ...t, text: `Hunt ${theName(t.name)} (${tierName(t.kind, t.tier)}) in its territory, marked on your map` };
      if (!hunt.or) return null;
    }
    const kind = WANDERER_OF[hunt.lair ?? hunt.or];
    const lair = qs.lairFor(from.home, kind, roll);
    return lair && { ...lair, text: `Hunt ${theName(lair.name)} (${TIER_NAMES[lair.tier]}) at its lair, ${lair.far} tiles to the ${lair.way}` };
  }

  /**
   * Generates a guild parcel delivery quest to another settlement across the region or continent.
   *
   * How: Queries settlements within 2,600 tiles of `place`, sorts by distance, and selects among
   * the 6 nearest candidates using the seeded `roll`.
   * Why: Extending the guild delivery radius from 700 to 2,600 tiles sends players across wider
   * regions where mounts and vehicles become practical.
   * Benefits:
   * - Spreads guild board delivery jobs across the world instead of only adjacent villages.
   *
   * @param {{ key: string, x: number, z: number }} place - Origin settlement/hall.
   * @param {(salt: number) => number} roll - Deterministic quest RNG helper.
   * @returns {object | null} Delivery quest descriptor or null if no other settlement is in range.
   */
  deliverFor(place, roll) {
    const g = this.game;
    const others = g.gen.settlementsNear(place.x, place.z, 2600).filter((st) => st.key !== place.key)
      .sort((a, b) => Math.hypot(a.x - place.x, a.z - place.z) - Math.hypot(b.x - place.x, b.z - place.z));
    const to = others[(roll(3) * Math.min(6, others.length)) | 0];
    if (!to) return null;
    const far = Math.round(Math.hypot(to.x - place.x, to.z - place.z));
    return { type: 'deliver', n: 1, to: to.key, toName: to.name, x: to.x, z: to.z, text: `Carry a guild letter to ${to.name}, ${far} tiles away, and give it to anyone there` };
  }

  // Take a quest from a board. Returns true when it was taken.
  take(place, slot) {
    const g = this.game, q = this.quest(place, slot);
    if (g.law?.guildLocked) {
      g.toast(`Guild Lockdown (Bounty Lv ${g.law.bountyLevel}): contracts are frozen! Pay your Exile Ransom at the Great Exile Pardon City of Velaris`);
      return false;
    }
    if (this.gone(place.key).includes(slot) || g.quests.active.has(q.id)) return false;
    if (!this.canTake(q.rank)) {
      g.toast(`A rank ${this.rank} adventurer can take quests up to rank ${RANKS[this.index + 1] ?? this.rank}`);
      return false;
    }
    if (g.quests.full()) return false; // guild quests share the places with every other job
    if (q.type === 'deliver' && g.inv.add('parcel', 1) > 0) {
      g.toast('No room to carry the letter');
      return false;
    }
    g.quests.active.set(q.id, q);
    this.markGone(place.key, slot);
    g.toast(`Guild quest taken (rank ${q.rank}): ${q.text}`);
    g.emit('inv');
    g.emit('quest', { quest: q, state: 'taken' });
    return true;
  }

  /**
   * Pays out a completed guild quest, awarding merit, Mythical promotion progress, coins, XP,
   * and a `mythic_relic` quest drop whenever a Mythical-tier (or above) guild contract is completed.
   *
   * How: Increments `this.done`, adds rank merit via `meritFor(q.rank)`, tracks `mythicMerit` when
   * the next rank requires Mythical quests, grants coins/XP, and calls `g.give('mythic_relic', 1)`
   * whenever `isMythicGuildQuest(q)` is true (regardless of whether the player is already Rank EX).
   * Why: Provides a reliable, repeatable Mythical quest drop source required to craft `infinite_bag`
   * without affecting players who already own or wear an Infinite bag.
   * Benefits:
   * - Ties Infinite bag crafting progression directly to Mythical-tier guild quests.
   * - Continues dropping `mythic_relic` even at Rank EX so late-game players can always craft bags.
   * - Surfaces the drop clearly in the completion toast.
   *
   * @param {Object} q - Completed guild quest descriptor.
   */
  finished(q) {
    const g = this.game;
    this.done++;
    const merit = this.meritFor(q.rank);
    this.merit += merit;
    const isMythic = isMythicGuildQuest(q);
    const mythic = merit > 0 && isMythic && (RANK[this.next]?.mythicQuests ?? 0) > 0;
    if (mythic) this.mythicMerit++;
    g.give('coin', q.coins);
    const rankPos = rankIndex(q.rank);
    if (rankPos >= rankIndex('B')) g.give('astral_thread', rankPos >= rankIndex('S') ? 2 : 1);
    else if (rankPos >= rankIndex('D')) g.give('rune_vellum', 1);
    if (isMythic) g.give('mythic_relic', 1);
    g.gainXp(q.xp);
    if (rankIndex(next) >= rankIndex('D') && g.progress?.unlockFearAura?.()) {
      g.toast('Fear Aura unlocked! Lesser creatures now fear your presence.');
    }
    const notes = [];
    if (merit) notes.push(`+${merit} toward rank ${this.next ?? this.rank}`);
    if (mythic) notes.push(`+1 Mythical quest (${this.mythicMerit}/${RANK[this.next].mythicQuests})`);
    if (rankPos >= rankIndex('B')) notes.push(`+${rankPos >= rankIndex('S') ? 2 : 1} ${ITEMS.astral_thread.name}`);
    else if (rankPos >= rankIndex('D')) notes.push(`+1 ${ITEMS.rune_vellum.name}`);
    if (isMythic) notes.push(`+1 ${ITEMS.mythic_relic.name}`);
    g.toast(`Guild quest done (rank ${q.rank}): ${q.coins} coins${notes.length ? ', ' + notes.join(', ') : ''}`);
  }
}

