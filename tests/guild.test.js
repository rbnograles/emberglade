import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS } from '../src/game/game.js';
import { RANKS, RANK, BOARD_SIZE, XP_PER_RANK, SHARE, rankTop, jobRank } from '../src/game/guild.js';
import { MAX_QUESTS } from '../src/game/quests.js';
import { GEAR, STORIES } from '../src/game/chains.js';
import { xpToNext } from '../src/game/progress.js';
import { villagersOf } from '../src/game/villagers.js';
import { GUILD_BOARD } from '../src/world/structures.js';
import { questMark } from '../src/render/characters.js';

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
  it('climb from F to SSS, each asking more level, more quests and a bigger fee', () => {
    expect(RANKS).toEqual(['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS']);
    for (let i = 1; i < RANKS.length; i++) {
      const [was, now] = [RANK[RANKS[i - 1]], RANK[RANKS[i]]];
      expect(now.level).toBeGreaterThan(was.level);
      expect(now.fee).toBeGreaterThan(was.fee);
      expect(now.purse).toBeGreaterThan(was.purse);
      expect(now.merit).toBeGreaterThanOrEqual(was.merit);
    }
    expect(rankTop('SSS')).toBe(1000);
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
    const byTier = { common: 'F', rare: 'E', unique: 'C', legendary: 'B', mythical: 'S', absolute: 'SSS' };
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
    expect(toasts.at(-1)).toMatch(/30 coins/);
    g.inv.add('coin', 30);
    expect(g.guild.promote()).toBe(true);
    expect(g.guild.rank).toBe('E');
    expect(g.guild.merit).toBe(0);
    expect(g.inv.count('coin')).toBe(0);
    expect(g.guild.xpBonus).toBeCloseTo(XP_PER_RANK);
    // and every rank makes experience come faster
    const before = g.progress.xp + g.progress.level * 1e6;
    g.gainXp(100);
    expect(g.progress.xp + g.progress.level * 1e6 - before).toBeGreaterThanOrEqual(105 - 1);
  });

  it('sets the higher trials as hunts or as slays of the great tiers', () => {
    const g = newGame(1000);
    for (const [rank, next] of [['C', 'B'], ['S', 'SS'], ['SS', 'SSS']]) {
      g.quests.active.delete('guild:trial');
      g.guild.rank = rank;
      g.guild.merit = RANK[next].merit;
      const t = g.guild.startTrial(castle(g));
      expect(t.rank, next).toBe(next);
      if (next === 'B') expect(['hunt', 'slay']).toContain(t.type);
      else expect(t).toMatchObject({ type: 'slay', least: 'mythical', n: next === 'SS' ? 3 : 5 });
    }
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
    for (const rank of ['F', 'C', 'S', 'SSS']) {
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
});
