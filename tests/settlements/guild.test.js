import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS } from '../../src/game/simulation/game.js';
import { RANKS, RANK, BOARD_SIZE, XP_PER_RANK, SHARE, rankTop, jobRank } from '../../src/game/settlements/guild.js';
import { EX_ARTS, MOD_LIMITS, describe as describeNode } from '../../src/game/progression/skilltree.js';
import { rankSetPieces } from '../../src/game/equipment/armour.js';
import { STATS } from '../../src/game/progression/progress.js';
import { MAX_QUESTS } from '../../src/game/story/quests.js';
import { GEAR, STORIES } from '../../src/game/progression/chains.js';
import { xpToNext } from '../../src/game/progression/progress.js';
import { villagersOf } from '../../src/game/settlements/villagers.js';
import { ARMOR_SLOTS } from '../../src/game/equipment/items.js';
import { GUILD_BOARD } from '../../src/world/settlements/structures.js';
import { questMark } from '../../src/render/characters/characters.js';

const newGame = (level = 1) => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.progress.level = level;
  return g;
};
const places = (g, kind) => g.gen.settlementsNear(0, 0, 4000).filter((s) => s.kind === kind);
const castle = (g) => g.guildPlace(places(g, 'castle')[0]);
const village = (g) => g.guildPlace(places(g, 'village')[0]);
const kill = (g, kind) => g.killEnemy(g.spawnEnemy(g.player.x + 8, g.player.z, kind));
// a quest of a kind on a board, taken: the first slot whose quest is that kind
const takeKind = (g, place, type) => {
  const slot = g.guild.board(place).find((s) => s.quest?.type === type);
  if (!slot) return null;
  expect(g.guild.take(place, slot.slot)).toBe(true);
  return g.quests.active.get(slot.quest.id);
};

describe('guild ranks', () => {
  it('climb from F to SSS and then EX, each asking more level, more quests and a bigger fee', () => {
    expect(RANKS).toEqual(['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'EX']);
    for (let i = 1; i < RANKS.length; i++) {
      const [was, now] = [RANK[RANKS[i - 1]], RANK[RANKS[i]]];
      expect(now.level).toBeGreaterThan(was.level);
      expect(now.fee).toBeGreaterThan(was.fee);
      expect(now.purse).toBeGreaterThan(was.purse);
      expect(now.merit).toBeGreaterThanOrEqual(was.merit);
    }
    expect(rankTop('SSS')).toBe(999);
    expect(rankTop('EX')).toBe(1000);
    expect(rankTop('F')).toBe(9);
  });
});

describe('guild boards', () => {
  it('stand in every castle hall and village guild hall, with their guild master', () => {
    const g = newGame();
    for (const kind of ['castle', 'village']) {
      const st = places(g, kind)[0], [dx, dz] = GUILD_BOARD[kind];
      expect(g.gen.settledCell(st.x + dx, st.z + dz)?.obj?.t, kind).toBe('guild_board');
      const people = villagersOf(st, g.seed);
      expect(people.filter((v) => v.role === 'guildmaster'), kind).toHaveLength(1); // the castle's, or the village guild hall's
      if (kind === 'village') expect(people.filter((v) => v.role === 'elder')).toHaveLength(1);
    }
    // using a board opens the guild for that place
    const st = places(g, 'village')[0], [dx, dz] = GUILD_BOARD.village;
    const x = st.x + dx, z = st.z + dz, opened = [];
    g.on((type, d) => { if (type === 'guild') opened.push(d.place); });
    Object.assign(g.player, { x: x + 0.5, z: z + 1.5, y: g.standY(x + 0.5, z + 1.5) });
    expect(g.interact(x, z)).toBe(true);
    expect(opened[0]).toMatchObject({ key: st.key, kind: 'village' });
  });

  it('hold the same quests all day and new ones each morning, around the player\'s rank', () => {
    const g = newGame(60);
    g.guild.rank = 'C';
    const place = castle(g), today = g.guild.board(place).map((s) => s.quest.text);
    expect(today).toHaveLength(BOARD_SIZE.castle);
    expect(g.guild.board(village(g))).toHaveLength(BOARD_SIZE.village);
    expect(g.guild.board(place).map((s) => s.quest.text)).toEqual(today);
    const ranks = new Set(g.guild.board(place).map((s) => s.quest.rank));
    expect([...ranks].every((r) => ['E', 'D', 'C', 'B'].includes(r))).toBe(true);
    expect(ranks.has('C')).toBe(true);
    g.day++;
    expect(g.guild.board(place).map((s) => s.quest.text)).not.toEqual(today);
  });

  it('share the twenty places with every other job, and a taken one is gone from the board', () => {
    const g = newGame(30);
    const place = castle(g);
    const people = places(g, 'village').flatMap((st) => villagersOf(st, g.seed)).filter((who) => { const q = g.quests.offer(who); return q && q.type !== 'deliver'; });
    for (const who of people.slice(0, MAX_QUESTS - 3)) expect(g.quests.accept(who)).toBe(true);
    for (let slot = 0; slot < 3; slot++) expect(g.guild.take(place, slot)).toBe(true);
    expect(g.quests.guildCount).toBe(3);
    expect(g.quests.count).toBe(MAX_QUESTS);
    expect(g.guild.take(place, 3)).toBe(false); // every place is taken
    expect(g.guild.board(place)[0].quest).toBe(null);
    g.quests.abandon(people[0].id);
    expect(g.guild.take(place, 3)).toBe(true);
  });

  it('gives every job a rank: the guild\'s and an Elder\'s their own, a villager\'s by the creature it faces', () => {
    expect(jobRank({ type: 'slay', rank: 'C' })).toBe('C');
    expect(jobRank({ type: 'fetch', item: 'wood' })).toBe('F');
    const byTier = { common: 'F', rare: 'E', unique: 'C', legendary: 'B', mythical: 'SS', abomination: 'SSS', absolute: 'EX' };
    for (const [tier, rank] of Object.entries(byTier)) expect(jobRank({ type: 'hunt', tier }), tier).toBe(rank);
  });
});

describe('guild quests', () => {
  it('count kills of their tier and above, and are handed in at any board for coins, experience and merit', () => {
    const g = newGame(30);
    g.guild.rank = 'D';
    let q = null;
    for (let d = 0; d < 30 && !q; d++, g.day++) q = takeKind(g, castle(g), 'slay');
    expect(q).toBeTruthy();
    q.least = 'rare';
    q.n = 2;
    kill(g, 'gloomling'); // a common creature does not count toward a rare slay
    expect(q.count).toBe(0);
    kill(g, 'golem');
    kill(g, 'hydra'); // greater ones do
    expect(q.count).toBe(2);
    expect(g.quests.ready(q)).toBe(true);
    const coins = g.inv.count('coin'), merit = g.guild.merit, got = [], gain = g.gainXp.bind(g);
    g.gainXp = (n) => {
      got.push(n);
      gain(n);
    };
    expect(g.quests.turnInGuild(q.id)).toBe(true); // at any board: the hand-in names no place
    expect(g.inv.count('coin') - coins).toBe(q.coins);
    expect(got).toContain(q.xp);
    expect(g.guild.merit - merit).toBe(g.guild.meritFor(q.rank));
    expect(g.quests.active.has(q.id)).toBe(false);
  });

  it('pay about a third of a level for a slay at the player\'s rank, and merit only at or above it', () => {
    const g = newGame(120);
    g.guild.rank = 'B';
    const q = g.guild.quest(castle(g), 0); // slot 0 is always of the player's rank
    expect(q.rank).toBe('B');
    expect(q.xp).toBe(Math.round(xpToNext(120) * SHARE[q.type]));
    expect(g.guild.meritFor('B')).toBe(1);
    expect(g.guild.meritFor('A')).toBe(2);
    expect(g.guild.meritFor('C')).toBe(0);
    // a quest far below the player's level pays as the top of its own band
    g.guild.rank = 'F';
    expect(g.guild.quest(castle(g), 0).xp).toBe(Math.round(xpToNext(rankTop('F')) * SHARE[g.guild.quest(castle(g), 0).type]));
  });

  it('take a fetch in with the things asked for, and a letter on reaching its place', () => {
    const g = newGame(5);
    let fetch = null, deliver = null;
    for (let d = 0; d < 40 && !(fetch && deliver); d++, g.day++) {
      const place = castle(g);
      if (!fetch) fetch = takeKind(g, place, 'fetch');
      if (!deliver) deliver = takeKind(g, place, 'deliver');
    }
    expect(fetch && deliver).toBeTruthy();
    expect(g.quests.turnInGuild(fetch.id)).toBe(false);
    g.inv.add(fetch.item, fetch.n);
    expect(g.quests.turnInGuild(fetch.id)).toBe(true);
    expect(g.inv.count(fetch.item)).toBe(0);
    expect(g.inv.count('parcel')).toBe(1);
    const [cx, cz] = deliver.to.split(',').map(Number), st = g.gen.settlementFor(cx, cz);
    const someone = villagersOf(st, g.seed)[0];
    expect(g.quests.deliver(someone)).toBe(deliver);
    expect(g.inv.count('parcel')).toBe(0);
    expect(g.guild.done).toBe(2);
  });
});

describe('promotion', () => {
  it('needs the merit and the level, then the guild master\'s trial and the fee', () => {
    const g = newGame(5), hall = castle(g), toasts = [];
    g.on((type, d) => { if (type === 'toast') toasts.push(d.text); });
    expect(g.guild.trialBlocker()).toMatch(/F-rank quests/);
    g.guild.merit = RANK.E.merit;
    expect(g.guild.trialBlocker()).toMatch(/level 10/);
    g.progress.level = 10;
    expect(g.guild.trialBlocker()).toBe('');
    const trial = g.guild.startTrial(hall);
    expect(trial).toMatchObject({ trial: true, rank: 'E', type: 'slay', least: 'common', n: 6 });
    expect(g.quests.guildCount).toBe(0); // a trial does not take one of the places
    for (let i = 0; i < 6; i++) kill(g, 'gloomling');
    expect(g.quests.ready(trial)).toBe(true);
    expect(g.guild.promote()).toBe(false); // the fee is owed
    expect(toasts.at(-1)).toMatch(new RegExp(`${RANK.E.fee} coins`));
    g.inv.add('coin', RANK.E.fee);
    // the rank's armour set comes with the promotion, so there must be room for it
    const filler = g.inv.slots.map((s, i) => (s ? null : i)).filter((i) => i !== null && i < g.inv.limit);
    for (const i of filler) g.inv.slots[i] = { id: 'stone', n: 99 };
    expect(g.guild.promote()).toBe(false);
    expect(toasts.at(-1)).toMatch(/Make room/);
    expect(g.inv.count('coin')).toBe(RANK.E.fee); // the fee is given back
    for (const i of filler) g.inv.slots[i] = null;
    expect(g.guild.promote()).toBe(true);
    for (const id of rankSetPieces('E')) expect(g.inv.count(id), id).toBe(1);
    expect(g.unlockedRankArmor.has('E')).toBe(true);
    expect(g.guild.rank).toBe('E');
    expect(g.guild.merit).toBe(0);
    expect(g.inv.count('coin')).toBe(0);
    expect(g.guild.xpBonus).toBeCloseTo(XP_PER_RANK);
    // and every rank makes experience come faster
    const before = g.progress.xp + g.progress.level * 1e6;
    g.gainXp(100);
    expect(g.progress.xp + g.progress.level * 1e6 - before).toBeGreaterThanOrEqual(105 - 1);
  });

  it('sets the higher trials as hunts or as slays of the great tiers, requiring Mythical creatures for SS and SSS', () => {
    const g = newGame(1000);
    for (const [rank, next] of [['C', 'B'], ['S', 'SS'], ['SS', 'SSS']]) {
      g.quests.active.delete('guild:trial');
      g.guild.rank = rank;
      g.guild.merit = RANK[next].merit;
      g.guild.mythicMerit = RANK[next].mythicQuests;
      const t = g.guild.startTrial(castle(g));
      expect(t.rank, next).toBe(next);
      if (next === 'B') expect(['hunt', 'slay']).toContain(t.type);
      else expect(t).toMatchObject(next === 'SS' ? { type: 'slay', least: 'mythical', n: 2 } : { type: 'slay', least: 'mythical', n: 4 });
    }
  });

  it('requires escalating Mythical creature guild quests from S to SS, SS to SSS, and SSS to EX', () => {
    const g = newGame(1000), hall = castle(g);
    expect(RANK.S.mythicQuests).toBe(0);
    expect(RANK.SS.mythicQuests).toBeGreaterThan(0);
    expect(RANK.SSS.mythicQuests).toBeGreaterThan(RANK.SS.mythicQuests);
    expect(RANK.EX.mythicQuests).toBeGreaterThan(RANK.SSS.mythicQuests);

    // At Rank S: meeting merit & level alone is not enough until Mythical guild quests are completed
    g.guild.rank = 'S';
    g.guild.merit = RANK.SS.merit;
    g.guild.mythicMerit = 0;
    expect(g.guild.trialBlocker()).toMatch(/Mythical creature guild quests/);
    expect(g.guild.startTrial(hall)).toBe(null);

    // S-rank board always guarantees Mythical creature quests
    const board = g.guild.board(hall).map((s) => s.quest).filter(Boolean);
    const mythicQuests = board.filter((q) => q.mythicQuest);
    expect(mythicQuests.length).toBeGreaterThanOrEqual(2);

    // Completing Mythical guild quests increments mythicMerit and persists over save/load
    for (let i = 0; i < RANK.SS.mythicQuests; i++) {
      g.guild.finished({ id: `test:m:${i}`, rank: 'S', type: 'slay', least: 'mythical', mythicQuest: true, coins: 10, xp: 10 });
    }
    expect(g.guild.mythicMerit).toBe(RANK.SS.mythicQuests);
    expect(g.guild.trialBlocker()).toBe('');

    const reloaded = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(reloaded.guild.mythicMerit).toBe(RANK.SS.mythicQuests);
  });
});

describe('rank EX', () => {
  it('is reached from SSS by a trial against the Last Warden, and has nothing above it', () => {
    const g = newGame(1000);
    g.guild.rank = 'SSS';
    g.guild.merit = RANK.EX.merit - 1;
    g.guild.mythicMerit = RANK.EX.mythicQuests;
    expect(g.guild.trialBlocker()).toMatch(/1 more SSS-rank quest/);
    g.guild.merit = RANK.EX.merit;
    g.guild.mythicMerit = RANK.EX.mythicQuests - 1;
    expect(g.guild.trialBlocker()).toMatch(/1 more Mythical creature guild quest/);
    g.guild.mythicMerit = RANK.EX.mythicQuests;
    expect(g.guild.trialBlocker()).toBe('');
    const t = g.guild.startTrial(castle(g));
    expect(t.rank).toBe('EX');
    expect(t.type).toBe('warden'); // beat Oswin Lastlight at the caldera stair (game/finale.js)
    expect(g.quests.ready(t)).toBe(false);
    g.finale.wardenYields(null);
    expect(g.quests.ready(t)).toBe(true);
    g.armor.slots[ARMOR_SLOTS.indexOf('back')] = { id: 'infinite_bag', n: 1 }; // the fee is more than any other bag holds
    g.updateCapacity();
    expect(g.inv.add('coin', RANK.EX.fee)).toBe(0);
    expect(g.guild.promote()).toBe(true);
    expect(g.guild.rank).toBe('EX');
    expect(g.guild.next).toBe(null);
    expect(g.guild.trialBlocker()).toMatch(/no rank above EX/);
    expect(g.guild.meritFor('EX')).toBe(0);
    for (const id of rankSetPieces('EX')) expect(g.inv.count(id), id).toBe(1);
    // the arts it casts go on the skill bar, and the player stands at their new, doubled, full health
    for (const art of EX_ARTS.filter((a) => a.active)) expect(g.progress.bar).toContain(art.id);
    expect(g.player.health).toBe(g.maxHealth);
    const board = g.guild.board(castle(g)).map((s) => s.quest.rank);
    expect(board.every((r) => ['SS', 'SSS', 'EX'].includes(r))).toBe(true);
    expect(board).toContain('EX');
  });

  it('grants the EX arts while it is held, never learned with points, and kept over a save', () => {
    const g = newGame(1000), health = g.maxHealth, damage = g.damageScale;
    expect(EX_ARTS.length).toBeGreaterThanOrEqual(6);
    for (const art of EX_ARTS) expect(describeNode(art), art.id).not.toMatch(/undefined|NaN|\{|\}/);
    expect(g.progress.rank('ex_decree')).toBe(0);
    expect(g.learnSkill('ex_sovereign')).toBe(false);
    expect(g.actives.blocker('ex_decree')).toMatch(/rank EX/);
    g.guild.rank = 'EX';
    expect(g.progress.skillPoints).toBe(1000); // they cost nothing
    expect(g.maxHealth).toBeCloseTo(health * 2);
    expect(g.damageScale).toBeCloseTo(damage * 2);
    expect(g.mod('loot')).toBe(1);
    // Limitless: the caps on modifiers and stats are raised
    g.actives.addBuff('test', 10, { dodge: 0.5, crit: 0.9 });
    expect(g.mod('dodge')).toBeGreaterThan(MOD_LIMITS.dodge);
    expect(g.critChance).toBeGreaterThan(MOD_LIMITS.crit);
    expect(g.progress.cap('vitality')).toBe(STATS.vitality.cap + 100);
    for (let i = 0; i < 350; i++) g.raiseStat('vitality');
    expect(g.progress.stats.vitality).toBe(350);
    g.assignSkill(0, 'ex_decree');
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.guild.rank).toBe('EX');
    expect(again.progress.stats.vitality).toBe(350); // not cut back to the usual cap on loading
    expect(again.progress.bar[0]).toBe('ex_decree');
    expect(again.progress.toJSON().skills).toEqual({}); // granted, not saved as learned
  });

  it('casts the EX arts, and Unbroken turns a fatal blow into full health once a minute', () => {
    const g = newGame(1000);
    g.guild.rank = 'EX';
    // the EX arts are the costliest skills there are: a caster needs real Spirit behind them
    for (let i = 0; i < 100; i++) g.raiseStat('spirit');
    g.player.mana = g.maxMana;
    for (const art of EX_ARTS.filter((a) => a.active)) expect(g.actives.manaCost(art.id), art.id).toBeLessThanOrEqual(g.maxMana);
    const near = [0, 1, 2].map((i) => g.spawnEnemy(g.player.x + 6 + i, g.player.z, 'gloomling'));
    expect(g.actives.cast('ex_decree', { dx: 1, dz: 0 })).toBe(true);
    for (let i = 0; i < 150 && g.actives.rite; i++) g.tick(0.02); // the hero rises, then the decree strikes
    for (const e of near) expect(g.enemies).not.toContain(e); // nothing common survives it
    g.player.mana = g.maxMana;
    expect(g.actives.cast('ex_form', { dx: 1, dz: 0 })).toBe(true);
    expect(g.actives.immune).toBe(true);
    g.actives.buffs = [];
    g.player.health = 1;
    g.hurt(g.maxHealth * 10, null, false);
    expect(g.player.health).toBe(g.maxHealth);
    expect(g.actives.unbroken).toBeGreaterThan(0);
  });
});

describe('Elders and their chains', () => {
  it('tell a story of linked steps that move on by themselves, and pay well at the end', () => {
    const g = newGame(30), st = places(g, 'village')[0];
    g.guild.rank = 'D';
    const elder = villagersOf(st, g.seed).find((v) => v.role === 'elder');
    expect(questMark(g, elder)).toBe('!');
    const offer = g.quests.chainOffer(elder);
    expect(STORIES.map((s) => s.id)).toContain(offer.story);
    expect(offer.chain.steps.length).toBeGreaterThanOrEqual(3);
    expect(offer.rank).toBe('D');
    expect(offer.bonus).toEqual([GEAR.D, 1]);
    expect(g.quests.acceptChain(elder)).toBe(true);
    expect(questMark(g, elder)).toBe('');
    const q = g.quests.active.get(offer.id), got = [], gain = g.gainXp.bind(g);
    g.gainXp = (n) => {
      got.push(n);
      gain(n);
    };
    // walk it through: each step done as a player would do it
    let guard = 0;
    while (g.quests.active.has(q.id) && guard++ < 12) {
      const at = q.chain.at;
      if (q.type === 'track') Object.assign(g.player, { x: q.x, z: q.z });
      else if (q.type === 'slay') for (let i = 0; i < q.n; i++) kill(g, q.least === 'common' ? 'gloomling' : 'golem');
      else if (q.type === 'hunt') kill(g, q.kind);
      else if (q.type === 'fetch') {
        g.inv.add(q.item, q.n);
        expect(questMark(g, elder)).toBe('?');
        expect(g.quests.turnInChain(elder)).toBe(true);
      } else if (q.type === 'deliver') {
        const [cx, cz] = q.to.split(',').map(Number);
        expect(g.quests.deliver(villagersOf(g.gen.settlementFor(cx, cz), g.seed)[0])).toBe(q);
      }
      g.quests.wait = 0;
      g.quests.tick(1);
      if (g.quests.active.has(q.id)) expect(q.chain.at, `step ${at} (${q.type}) moved on`).toBeGreaterThan(at);
    }
    expect(g.quests.active.has(q.id)).toBe(false);
    expect(g.inv.count(GEAR.D)).toBe(1);
    expect(got).toContain(offer.xp); // two levels' worth at the end
    expect(offer.xp).toBe(Math.round(xpToNext(30) * 2));
    // and the next story is ready at once
    expect(g.quests.chainOffer(elder).round).toBe(1);
    expect(questMark(g, elder)).toBe('!');
  });
});

describe('Elders\' stories, told many times', () => {
  it('never ask for the same thing twice in one story, and grow with the player\'s rank', () => {
    const g = newGame(1000), elders = places(g, 'village').slice(0, 6).map((st) => villagersOf(st, g.seed).find((v) => v.role === 'elder'));
    for (const rank of ['F', 'C', 'S', 'SSS', 'EX']) {
      g.guild.rank = rank;
      for (const elder of elders) {
        for (let round = 0; round < 4; round++) {
          g.quests.chains[elder.id] = round;
          const q = g.quests.chainOffer(elder), items = q.chain.steps.filter((s) => s.type === 'fetch').map((s) => s.item);
          expect(new Set(items).size, `${elder.village} ${rank} ${round}`).toBe(items.length);
          expect(q.rank).toBe(rank);
          expect(q.bonus).toEqual([GEAR[rank], 1]);
        }
      }
    }
  });
});

describe('saving', () => {
  it('keeps the rank, the merit, the boards, the chains and the quests carried', () => {
    const g = newGame(40), place = castle(g), st = places(g, 'village')[0];
    g.guild.rank = 'D';
    g.guild.merit = 4;
    g.guild.take(place, 1);
    const elder = villagersOf(st, g.seed).find((v) => v.role === 'elder');
    g.quests.acceptChain(elder);
    g.quests.chains[elder.id] = 2;
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.guild.toJSON()).toEqual(g.guild.toJSON());
    expect(again.guild.board(place)[1].quest).toBe(null);
    expect(again.quests.guildCount).toBe(1);
    expect(again.quests.active.has('chain:' + elder.id)).toBe(true);
    expect(again.quests.chains[elder.id]).toBe(2);
    // a world from before the guild starts at rank F
    expect(new Game({ seed: 1 }).guild.rank).toBe('F');
    expect(ENEMY_KINDS.golem.tier).toBe('rare');
  });

  it('drops mythic_relic on Mythical guild quests but not on lower-tier guild quests', () => {
    const g = newGame(500);
    g.guild.rank = 'S';
    const normalQuest = { id: 'guild:test:1', guild: true, rank: 'S', type: 'fetch', item: 'diamond', n: 2, coins: 100, xp: 100 };
    g.guild.finished(normalQuest);
    expect(g.inv.count('mythic_relic')).toBe(0);

    const mythicQuest = { id: 'guild:test:2', guild: true, rank: 'S', type: 'slay', least: 'mythical', n: 1, count: 1, mythicQuest: true, coins: 200, xp: 200 };
    g.guild.finished(mythicQuest);
    expect(g.inv.count('mythic_relic')).toBe(1);
  });
});
