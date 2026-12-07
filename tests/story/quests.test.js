import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { ROLES, villagersOf } from '../../src/game/settlements/villagers.js';
import { MAX_QUESTS } from '../../src/game/story/quests.js';
import { buildModels, buildItemModels } from '../../src/render/engine/models.js';

const newGame = () => new Game({ seed: 1 });
const villageOf = (g) => g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'village');
// every villager within a wide stretch of country, so there is one of each kind of job to be found
const everyone = (g) => g.gen.settlementsNear(0, 0, 6000).flatMap((st) => villagersOf(st, g.seed));
const withJob = (g, type) => {
  const v = everyone(g).find((who) => g.quests.offer(who)?.type === type);
  if (!v) throw new Error('nobody offers a ' + type + ' job');
  return v;
};

describe('more people in the villages', () => {
  it('has eight trades, and a village of three to six of them', () => {
    // the guild master, the Elder and Hesper trade nothing: they have the guild, their stories and their fire instead
    const trades = Object.keys(ROLES).filter((id) => !['guard', 'guildmaster', 'elder', 'wanderer', 'teacher', 'exile_broker', 'exile_warden', 'exile_questgiver', 'exile_citizen'].includes(id));
    expect(trades).toEqual(expect.arrayContaining(['farmer', 'hunter', 'smith', 'trader', 'cook', 'carpenter', 'mechanic', 'tailor']));
    for (const role of [...trades, 'guard'].map((id) => ROLES[id])) {
      expect(role.buys.length).toBeGreaterThan(2);
      for (const [id] of [...role.buys, ...role.sells]) expect(ITEMS[id], id).toBeTruthy();
    }
    const g = newGame();
    const sizes = new Set();
    for (const st of g.gen.settlementsNear(0, 0, 6000).filter((s) => s.kind === 'village')) {
      const traders = villagersOf(st, g.seed).filter((v) => !v.guard && v.role !== 'elder' && v.role !== 'guildmaster');
      expect(traders.length).toBeGreaterThanOrEqual(3);
      expect(traders.length).toBeLessThanOrEqual(6);
      expect(new Set(traders.map((v) => v.role)).size).toBe(traders.length); // no two of a trade
      const all = villagersOf(st, g.seed);
      expect(all.filter((v) => v.role === 'elder')).toHaveLength(1); // and one Elder, with stories to tell
      expect(all.filter((v) => v.role === 'guildmaster')).toHaveLength(1); // and the guild master in the guild hall
      expect(new Set(all.map((v) => v.name)).size, st.name).toBe(all.length); // and no two of a name
      // nobody is given a place to stand that something else is built on
      for (const v of all.filter((x) => !x.guard)) expect(g.gen.object(Math.floor(v.home.x), Math.floor(v.home.z)), v.id).toBeFalsy();
      sizes.add(traders.length);
    }
    expect(sizes.size).toBeGreaterThan(1); // villages are not all the same size
    // the new trades turn up somewhere
    const roles = new Set(everyone(g).map((v) => v.role));
    for (const role of ['cook', 'carpenter', 'mechanic', 'tailor']) expect(roles.has(role), role).toBe(true);
  });
});

describe('quests', () => {
  it('asks the same thing of anyone who comes, and pays when it is brought', () => {
    const g = newGame();
    const v = withJob(g, 'fetch');
    const q = g.quests.offer(v);
    expect(g.quests.offer(v)).toEqual(q);
    expect(newGame().quests.offer(v)).toEqual(q); // from the seed, not from chance
    expect(ITEMS[q.item]).toBeTruthy();
    expect(q.text).toContain(String(q.n));

    expect(g.quests.turnIn(v)).toBe(false); // not taken yet
    expect(g.quests.accept(v)).toBe(true);
    expect(g.quests.accept(v)).toBe(false); // only once
    expect(g.quests.list.length).toBe(1);
    expect(g.quests.progress(q)).toEqual([0, q.n]);
    g.inv.add(q.item, q.n - 1);
    expect(g.quests.ready(q)).toBe(false);
    expect(g.quests.turnIn(v)).toBe(false);
    g.inv.add(q.item, 3);
    expect(g.quests.ready(q)).toBe(true);
    const xp = g.progress.xp + g.progress.level * 1e6;
    expect(g.quests.turnIn(v)).toBe(true);
    expect(g.inv.count(q.item)).toBe(2); // only what was asked for is taken
    expect(g.inv.count('coin')).toBe(q.coins);
    expect(g.progress.xp + g.progress.level * 1e6).toBeGreaterThan(xp);
    expect(g.quests.list.length).toBe(0);
    expect(g.quests.total).toBe(1);

    // nothing more today; tomorrow there is another job
    expect(g.quests.offer(v)).toBe(null);
    g.day++;
    const next = g.quests.offer(v);
    expect(next).toBeTruthy();
    expect(next.round).toBe(1);
  });

  it('counts creatures seen off from the moment the job is taken', () => {
    const g = newGame();
    const v = withJob(g, 'slay');
    g.quests.note('kill'); // before taking it: does not count
    expect(g.quests.accept(v)).toBe(true);
    const q = g.quests.list[0];
    expect(q.count).toBe(0);
    for (let i = 0; i < q.n - 1; i++) g.record('kill');
    expect(g.quests.ready(q)).toBe(false);
    g.record('kill');
    g.record('kill'); // one too many is no trouble
    expect(g.quests.progress(q)).toEqual([q.n, q.n]);
    expect(g.quests.turnIn(v)).toBe(true);
    expect(g.inv.count('coin')).toBe(q.coins);
  });

  it('sends a parcel to another settlement, done on speaking to anyone who lives there', () => {
    const g = newGame();
    const v = withJob(g, 'deliver');
    const q = g.quests.offer(v);
    expect(q.to).not.toBe(v.id.slice(0, v.id.lastIndexOf(':')));
    expect(q.text).toContain(q.toName);
    expect(g.quests.accept(v)).toBe(true);
    expect(g.inv.count('parcel')).toBe(1);
    expect(g.quests.ready(q)).toBe(false); // not handed back to the sender
    expect(g.quests.deliver(v)).toBe(null); // nor to their neighbours
    const dest = g.gen.settlementsNear(q.x, q.z, 50).find((st) => st.key === q.to);
    const there = villagersOf(dest, g.seed)[0];
    expect(g.quests.deliver(there)).toBeTruthy();
    expect(g.inv.count('parcel')).toBe(0);
    expect(g.inv.count('coin')).toBe(q.coins);
    expect(g.quests.list.length).toBe(0);
  });

  it('carries twenty jobs at most, lets one be given up, and remembers them all in a save', () => {
    const g = newGame();
    expect(MAX_QUESTS).toBe(20);
    const people = everyone(g).filter((who) => { const q = g.quests.offer(who); return q && q.type !== 'deliver'; }).slice(0, MAX_QUESTS + 1);
    for (const who of people.slice(0, MAX_QUESTS)) expect(g.quests.accept(who)).toBe(true);
    expect(g.quests.accept(people[MAX_QUESTS])).toBe(false);
    expect(g.quests.list.length).toBe(MAX_QUESTS);
    expect(g.quests.abandon(people[0].id)).toBe(true);
    expect(g.quests.accept(people[MAX_QUESTS])).toBe(true);

    const parcel = withJob(g, 'deliver');
    g.quests.abandon(people[1].id);
    expect(g.quests.accept(parcel)).toBe(true);
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.quests.list).toEqual(g.quests.list);
    expect(copy.quests.offer(parcel)).toEqual(g.quests.offer(parcel));
    // giving up a parcel hands it back
    expect(g.quests.abandon(parcel.id)).toBe(true);
    expect(g.inv.count('parcel')).toBe(0);
  });

  it('gives something from the villager\'s own stock for every third job', () => {
    const g = newGame();
    // (a tailor gives silk or vellum with every job, and a harbourmaster never gives stock: neither keeps this rule)
    const v = villagersOf(villageOf(g), g.seed).find((who) => !who.guard && who.role !== 'tailor' && who.role !== 'harbourmaster');
    const jobs = [];
    for (let round = 0; round < 6; round++) {
      g.quests.done[v.id] = round;
      jobs.push(g.quests.make(v));
    }
    // (a great hunt has a prize of its own, whichever job it is)
    for (const q of jobs.filter((job) => !job.chain)) {
      expect(!!q.bonus, 'round ' + q.round).toBe(q.round % 3 === 2);
      if (q.bonus) expect(ROLES[v.role].sells.some(([id]) => id === q.bonus[0])).toBe(true);
    }
    expect(jobs.some((q) => !q.chain && q.bonus) || jobs.every((q) => q.chain || q.round % 3 !== 2)).toBe(true);
  });

  it('has a parcel to carry, with a picture', () => {
    expect(ITEMS.parcel.stack).toBe(1);
    expect(buildItemModels(buildModels()).get('parcel')).toBeTruthy();
  });
});

describe('tiers of creature', () => {
  it('has ten tiers, a wanderer to each of the six on its ladder, each twice as hard as the last', async () => {
    const { TIERS, tierHealth, WANDERER_OF, WANDERER_HEALTH, WANDERERS, LORE, MYTHICS, MYTHIC_HEALTH, MYTHIC_SIZE, mightOf, isGreat, greatToughness, levelOf } = await import('../../src/game/creatures/mythics.js');
    const { ENEMY_KINDS } = await import('../../src/game/simulation/game.js');
    const { ENEMY_RIGS } = await import('../../src/render/creature-rigs/creatures.js');
    expect(TIERS).toEqual(['common', 'uncommon', 'rare', 'unique', 'divine', 'secret', 'legendary', 'mythical', 'abomination', 'absolute']);
    // Mythical belongs to the Twelve, and Uncommon, Divine and Secret to the regional creatures
    const ladder = TIERS.filter((t) => !['mythical', 'uncommon', 'divine', 'secret'].includes(t));
    expect(ladder.map(tierHealth)).toEqual([1, 2, 4, 8, 16, 32]);
    expect(WANDERER_OF.mythical).toBeUndefined();
    let last = 0;
    for (const tier of ladder) {
      const kind = WANDERER_OF[tier], spec = ENEMY_KINDS[kind];
      expect(spec, tier).toBeTruthy();
      expect(spec.tier).toBe(tier);
      // twice the one below, and then the might of its tier or level on top, and a great one's
      // toughness as a boss of its level (greatToughness)
      const might = mightOf(kind, tier).hp * (isGreat(tier) ? greatToughness(levelOf(kind, tier)) : 1);
      expect(spec.hp).toBe(Math.round(WANDERER_HEALTH * tierHealth(tier) * might));
      if (last) expect(spec.hp / might).toBeCloseTo(last * 2, 1);
      last = spec.hp / might;
      expect(spec.wanderer).toBe(true);
      expect(spec.weak && spec.resist && spec.weak !== spec.resist).toBeTruthy();
      expect(LORE[kind].name && LORE[kind].strong && LORE[kind].text && LORE[kind].where).toBeTruthy();
      expect(ENEMY_RIGS[kind].parts.length).toBeGreaterThan(1); // a sculpture with moving parts
    }
    // six on the ladder, plus the two story-only bosses (the true Titan and Dewhaven's Duskmaw)
    expect(Object.keys(WANDERERS).length).toBe(8);
    expect(Object.keys(WANDERERS).filter((k) => !WANDERERS[k].story)).toEqual(ladder.map((tier) => WANDERER_OF[tier]));
    // bigger with every step too
    const sizes = ladder.map((tier) => ENEMY_KINDS[WANDERER_OF[tier]].size);
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
    // every creature in the game has a tier
    for (const [kind, spec] of Object.entries(ENEMY_KINDS)) expect(TIERS.includes(spec.tier), kind).toBe(true);
    // the country creatures: ten times the health and three times the size they were made with, and
    // then the might of their level on top, and (one of the Twelve) the square root of a low-level
    // boss's toughness; the dragon is past level 550, where there is none
    expect(MYTHIC_HEALTH).toBe(10);
    expect(MYTHIC_SIZE).toBe(3);
    expect(ENEMY_KINDS.griffin.hp).toBe(Math.round(460 * mightOf('griffin', 'mythical').hp * Math.sqrt(greatToughness(200))));
    expect(ENEMY_KINDS.griffin.size).toBeCloseTo(4.8);
    expect(ENEMY_KINDS.dragon.hp).toBe(Math.round(1100 * mightOf('dragon', 'mythical').hp));
    expect(ENEMY_KINDS.dragon.might).toBe(mightOf('dragon', 'mythical').hit);
    expect(Object.values(MYTHICS).filter((s) => s.tier === 'mythical').length).toBe(12);
  });

  it('sends the wanderers out, the lesser ones far more often, and never two at once', async () => {
    const { ENEMY_KINDS } = await import('../../src/game/simulation/game.js');
    const { TIERS } = await import('../../src/game/creatures/mythics.js');
    const g = newGame(), p = g.player;
    g.spawnTimer = g.golemTimer = Infinity;
    const seen = {};
    for (let i = 0; i < 4000; i++) {
      const e = g.trySpawnWanderer();
      if (!e) continue;
      expect(ENEMY_KINDS[e.kind].wanderer).toBe(true);
      expect(e.hp).toBeGreaterThanOrEqual(ENEMY_KINDS[e.kind].hp);
      expect(Math.hypot(e.x - p.x, e.z - p.z)).toBeGreaterThanOrEqual(15);
      seen[ENEMY_KINDS[e.kind].tier] = (seen[ENEMY_KINDS[e.kind].tier] ?? 0) + 1;
      g.removeEnemy(e);
    }
    expect(seen.common).toBeGreaterThan(seen.unique ?? 0);
    expect(seen.legendary ?? 0).toBe(0); // the greater three keep territories and never come by chance
    expect(seen.abomination ?? 0).toBe(0);
    expect(seen.absolute ?? 0).toBe(0);
    const asked = g.trySpawnWanderer('absolute') ?? g.trySpawnWanderer('absolute') ?? g.trySpawnWanderer('absolute');
    if (asked) expect(ENEMY_KINDS[asked.kind].tier).toBe('absolute');
    expect(TIERS.length).toBe(10);
    // one abroad: no second comes while it lives
    for (const e of [...g.enemies]) g.removeEnemy(e);
    g.day = 5;
    g.time = 0.2;
    let first = null;
    for (let i = 0; i < 400 && !first; i++) first = g.trySpawnWanderer('common');
    for (let i = 0; i < 200; i++) {
      g.wanderTimer = 0;
      g.mythicTimer = Infinity;
      g.updateEnemies(1 / 30);
    }
    expect(g.enemies.filter((e) => ENEMY_KINDS[e.kind].wanderer).length).toBe(1);
  });
});

describe('hunts', () => {
  it('sends the hunter to a lair on the map, where the creature waits, and pays by its tier', async () => {
    const { ENEMY_KINDS } = await import('../../src/game/simulation/game.js');
    const { TIERS } = await import('../../src/game/creatures/mythics.js');
    const g = newGame(), p = g.player;
    g.spawnTimer = g.golemTimer = Infinity;
    g.mythicTimer = g.wanderTimer = Infinity;
    const v = withJob(g, 'hunt');
    let q = g.quests.offer(v);
    expect(ENEMY_KINDS[q.kind]).toBeTruthy();
    expect(TIERS.includes(q.tier)).toBe(true);
    expect(q.text).toContain(q.name);
    const far = Math.hypot(q.x - v.home.x, q.z - v.home.z);
    expect(far).toBeGreaterThan(60);
    expect(far).toBeLessThan(q.territory ? 2300 : 450);
    const lair = g.gen.tile(Math.floor(q.x), Math.floor(q.z));
    expect(lair.water || lair.lava).toBeFalsy();

    expect(g.quests.accept(v)).toBe(true);
    expect(g.quests.list[0]).toEqual(q);
    q = g.quests.list[0]; // the job as it is now carried
    // far from the lair there is nothing yet
    for (let i = 0; i < 5; i++) { g.quests.tick(1); g.territories.wait = 0; g.territories.tick(1); }
    expect(g.enemies.length).toBe(0);
    // near it, the creature is there, and only the one
    Object.assign(p, { x: q.x + 14, z: q.z, y: g.ground(q.x + 14, q.z), vy: 0 });
    for (let i = 0; i < 5; i++) { g.quests.tick(1); g.territories.wait = 0; g.territories.tick(1); }
    const prey = g.enemies.filter((e) => e.quest === q.id);
    expect(prey.length).toBe(1);
    expect(prey[0].kind).toBe(q.kind);
    expect(prey[0].hp).toBe(ENEMY_KINDS[q.kind].hp);
    expect(Math.hypot(prey[0].x - q.x, prey[0].z - q.z)).toBeLessThan(10);

    expect(g.quests.ready(q)).toBe(false);
    g.killEnemy(prey[0]);
    expect(g.quests.ready(q)).toBe(true);
    for (let i = 0; i < 5; i++) { g.quests.tick(1); g.territories.wait = 0; g.territories.tick(1); }
    expect(g.enemies.filter((e) => e.quest === q.id).length).toBe(0); // it does not come back
    const coins = g.inv.count('coin');
    expect(g.quests.turnIn(v)).toBe(true);
    expect(g.inv.count('coin') - coins).toBe(q.coins);
    expect(q.coins).toBeGreaterThanOrEqual(20);
  });

  it('pays more for every tier, and trusts a proven hunter with greater creatures', () => {
    const g = newGame();
    const hunts = [];
    for (const who of everyone(g)) {
      for (let round = 0; round < 12; round++) {
        g.quests.done[who.id] = round;
        const q = g.quests.make(who);
        if (q.type === 'hunt' || q.chain) hunts.push(q);
      }
      delete g.quests.done[who.id];
    }
    const pay = {};
    for (const q of hunts) pay[q.tier] = q.coins;
    const tiers = ['common', 'rare', 'unique', 'legendary', 'abomination', 'absolute'].filter((tier) => pay[tier]);
    expect(tiers.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < tiers.length; i++) expect(pay[tiers[i]]).toBeGreaterThan(pay[tiers[i - 1]]);
    // nobody is sent after the greatest of them on a first job
    expect(hunts.filter((q) => q.round === 0).every((q) => q.tier !== 'absolute')).toBe(true);
    expect(hunts.some((q) => q.tier === 'absolute')).toBe(true);
  });
});

describe('great hunts', () => {
  // the first great hunt anyone offers for a creature of this tier
  const greatHunt = (g, tier) => {
    for (const who of everyone(g)) {
      for (let round = 0; round < 14; round++) {
        g.quests.done[who.id] = round;
        const q = g.quests.make(who);
        if (q.chain && q.tier === tier) return who;
      }
      delete g.quests.done[who.id];
    }
    throw new Error('no great hunt of tier ' + tier);
  };
  const goTo = (g, x, z) => Object.assign(g.player, { x, z, y: g.ground(x, z), vy: 0 });

  it('sends the hunter to a real territory for any creature of the Legendary tier and above', async () => {
    const { ENEMY_KINDS } = await import('../../src/game/simulation/game.js');
    const { isGreat } = await import('../../src/game/creatures/mythics.js');
    const g = newGame();
    let great = 0;
    for (const who of everyone(g).slice(0, 400)) {
      for (let round = 0; round < 12; round++) {
        g.quests.done[who.id] = round;
        const q = g.quests.make(who);
        if (q.type !== 'hunt' && !q.chain) continue;
        const last = q.chain ? q.chain.steps.at(-1) : q;
        if (!isGreat(ENEMY_KINDS[last.kind].tier)) {
          expect(last.territory).toBeUndefined();
          continue;
        }
        great++;
        const t = g.territories.byKey(last.territory);
        expect(t.kind).toBe(last.kind);
        expect([last.x, last.z]).toEqual([t.x, t.z]);
        const far = Math.hypot(t.x - who.home.x, t.z - who.home.z);
        expect(far).toBeGreaterThanOrEqual(120);
        if (t.tier !== 'abomination' && t.tier !== 'absolute') expect(far).toBeLessThanOrEqual(2200);
      }
      delete g.quests.done[who.id];
    }
    expect(great).toBeGreaterThan(5);
  });

  it('makes every hunt of Legendary III and above a chain: a trail, a weakness, then the lair', async () => {
    const { ENEMY_KINDS } = await import('../../src/game/simulation/game.js');
    const { ENHANCEMENTS } = await import('../../src/game/equipment/enhance.js');
    const { atOrAbove } = await import('../../src/game/creatures/mythics.js');
    const { BOUNTY } = await import('../../src/game/story/quests.js');
    const g = newGame();
    g.spawnTimer = g.golemTimer = g.mythicTimer = g.wanderTimer = Infinity;
    // no single-step hunt is ever for a creature that great
    for (const who of everyone(g)) {
      for (let round = 0; round < 10; round++) {
        g.quests.done[who.id] = round;
        const q = g.quests.make(who);
        if (q.type === 'hunt' && !q.chain) expect(atOrAbove(q.kind, q.tier, 'legendary', 3), q.kind).toBe(false);
        if (q.chain) expect(atOrAbove(q.target, q.tier, 'legendary', 3), q.target).toBe(true);
      }
      delete g.quests.done[who.id];
    }

    const v = greatHunt(g, 'legendary');
    expect(g.quests.accept(v)).toBe(true);
    const q = g.quests.list[0];
    expect(q.chain.steps.map((s) => s.type)).toEqual(['track', 'fetch', 'hunt']);
    expect(q.title).toContain('great hunt');
    const target = ENEMY_KINDS[q.target];
    expect(target.tier).toBe('legendary');

    // step 1: the trail is found by going to its mark, and not before
    expect(q.type).toBe('track');
    expect(g.quests.ready(q)).toBe(false);
    expect(g.quests.turnIn(v)).toBe(false);
    for (let i = 0; i < 3; i++) g.quests.tick(1);
    expect(q.chain.at).toBe(0);
    goTo(g, q.x + 3, q.z);
    for (let i = 0; i < 3; i++) g.quests.tick(1);
    expect(q.chain.at).toBe(1);

    // step 2: what its weakness is made from, brought to the one who asked; no pay yet
    expect(q.type).toBe('fetch');
    expect(Object.keys(ENHANCEMENTS[target.weak].cost)).toContain(q.item);
    expect(q.x).toBeUndefined(); // nothing to mark on the map for this one
    g.inv.add(q.item, q.n);
    expect(g.quests.last(q)).toBe(false);
    expect(g.quests.turnIn(v)).toBe(true);
    expect(g.inv.count('coin')).toBe(0);
    expect(g.inv.count(q.item)).toBe(0);
    expect(g.quests.list.length).toBe(1);

    // step 3: the creature itself, at its lair
    expect(q.type).toBe('hunt');
    expect(q.kind).toBe(q.target);
    expect(q.count).toBe(0);
    goTo(g, q.x + 14, q.z);
    for (let i = 0; i < 4; i++) { g.quests.tick(1); g.territories.wait = 0; g.territories.tick(1); }
    const prey = g.enemies.find((e) => e.quest === q.id);
    expect(g.enemies.filter((e) => e.kind === q.target).length).toBe(1); // the territory's own, and no second
    expect(prey.kind).toBe(q.target);
    expect(prey.hp).toBe(target.hp);
    g.killEnemy(prey);
    expect(g.quests.ready(q)).toBe(true);
    expect(g.quests.last(q)).toBe(true);
    const cores = g.inv.count('golem_core'), purse = g.inv.count('coin'); // (the creature left coins of its own)
    expect(g.quests.turnIn(v)).toBe(true);
    expect(g.inv.count('coin') - purse).toBe(q.coins);
    expect(q.coins).toBeGreaterThan(BOUNTY[target.tier][0]); // more than a plain hunt of the tier would pay
    expect(g.inv.count('golem_core')).toBeGreaterThan(cores);
    expect(g.quests.list.length).toBe(0);
  });

  it('puts a herald and a second trail before the Absolute, and is kept step by step in a save', () => {
    const g = newGame();
    g.spawnTimer = g.golemTimer = g.mythicTimer = g.wanderTimer = Infinity;
    const v = greatHunt(g, 'absolute');
    expect(g.quests.accept(v)).toBe(true);
    const q = g.quests.list[0];
    expect(q.chain.steps.map((s) => s.type)).toEqual(['track', 'fetch', 'hunt', 'track', 'hunt']);
    expect(q.chain.steps[2].kind).toBe('hydra');
    expect(q.chain.steps[4].kind).toBe('titan');
    expect(q.bonus[0]).toBe('infinite_bag');
    // every place it sends you is dry land
    for (const step of q.chain.steps) {
      if (step.x === undefined) continue;
      const t = g.gen.tile(Math.floor(step.x), Math.floor(step.z));
      expect(t.water || t.lava, step.type).toBeFalsy();
    }
    // two steps in, saved and loaded: still two steps in
    goTo(g, q.x, q.z);
    g.quests.tick(1);
    g.inv.add(q.item, q.n);
    g.quests.turnIn(v);
    expect(q.chain.at).toBe(2);
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    const again = copy.quests.list[0];
    expect(again.chain.at).toBe(2);
    expect(again.type).toBe('hunt');
    expect(again.kind).toBe('hydra');
    // the herald falls: reported, and the hunt goes on rather than paying out
    goTo(g, q.x + 14, q.z);
    for (let i = 0; i < 4; i++) g.quests.tick(1);
    g.killEnemy(g.enemies.find((e) => e.quest === q.id));
    const purse = g.inv.count('coin');
    expect(g.quests.turnIn(v)).toBe(true);
    expect(g.inv.count('coin')).toBe(purse);
    expect(q.type).toBe('track');
    expect(q.chain.at).toBe(3);
  });
});
