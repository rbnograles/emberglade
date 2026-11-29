import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { ITEMS } from '../src/game/items.js';
import { ROLES, villagersOf } from '../src/game/villagers.js';
import { MAX_QUESTS } from '../src/game/quests.js';
import { buildModels, buildItemModels } from '../src/render/models.js';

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
    const trades = Object.keys(ROLES).filter((id) => id !== 'guard');
    expect(trades).toEqual(expect.arrayContaining(['farmer', 'hunter', 'smith', 'trader', 'cook', 'carpenter', 'mechanic', 'tailor']));
    for (const role of Object.values(ROLES)) {
      expect(role.buys.length).toBeGreaterThan(2);
      for (const [id] of [...role.buys, ...role.sells]) expect(ITEMS[id], id).toBeTruthy();
    }
    const g = newGame();
    const sizes = new Set();
    for (const st of g.gen.settlementsNear(0, 0, 6000).filter((s) => s.kind === 'village')) {
      const traders = villagersOf(st, g.seed).filter((v) => !v.guard);
      expect(traders.length).toBeGreaterThanOrEqual(3);
      expect(traders.length).toBeLessThanOrEqual(6);
      expect(new Set(traders.map((v) => v.role)).size).toBe(traders.length); // no two of a trade
      const all = villagersOf(st, g.seed);
      expect(new Set(all.map((v) => v.name)).size, st.name).toBe(all.length); // and no two of a name
      // nobody is given a place to stand that something else is built on
      for (const v of traders) expect(g.gen.object(Math.floor(v.home.x), Math.floor(v.home.z)), v.id).toBeFalsy();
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
    const there = everyone(g).find((who) => who.id.startsWith(q.to + ':'));
    expect(g.quests.deliver(there)).toBeTruthy();
    expect(g.inv.count('parcel')).toBe(0);
    expect(g.inv.count('coin')).toBe(q.coins);
    expect(g.quests.list.length).toBe(0);
  });

  it('carries three jobs at most, lets one be given up, and remembers them all in a save', () => {
    const g = newGame();
    const people = everyone(g).filter((who) => g.quests.offer(who)?.type !== 'deliver').slice(0, MAX_QUESTS + 1);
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
    const v = villagersOf(villageOf(g), g.seed).find((who) => !who.guard);
    const jobs = [];
    for (let round = 0; round < 6; round++) {
      g.quests.done[v.id] = round;
      jobs.push(g.quests.make(v));
    }
    expect(jobs.filter((q) => q.bonus).map((q) => q.round)).toEqual([2, 5]);
    for (const q of jobs) if (q.bonus) expect(ROLES[v.role].sells.some(([id]) => id === q.bonus[0])).toBe(true);
  });

  it('has a parcel to carry, with a picture', () => {
    expect(ITEMS.parcel.stack).toBe(1);
    expect(buildItemModels(buildModels()).get('parcel')).toBeTruthy();
  });
});

describe('tiers of creature', () => {
  it('has six tiers, each twice as hard as the last, and one wanderer to each', async () => {
    const { TIERS, tierHealth, WANDERER_OF, WANDERER_HEALTH, WANDERERS, LORE, MYTHICS, MYTHIC_HEALTH, MYTHIC_SIZE } = await import('../src/game/mythics.js');
    const { ENEMY_KINDS } = await import('../src/game/game.js');
    const { ENEMY_RIGS } = await import('../src/render/creatures.js');
    expect(TIERS).toEqual(['common', 'rare', 'unique', 'legendary', 'mythical', 'absolute']);
    expect(TIERS.map(tierHealth)).toEqual([1, 2, 4, 8, 16, 32]);
    let last = 0;
    for (const tier of TIERS) {
      const kind = WANDERER_OF[tier], spec = ENEMY_KINDS[kind];
      expect(spec, tier).toBeTruthy();
      expect(spec.tier).toBe(tier);
      expect(spec.hp).toBe(WANDERER_HEALTH * tierHealth(tier));
      if (last) expect(spec.hp).toBe(last * 2);
      last = spec.hp;
      expect(spec.wanderer).toBe(true);
      expect(spec.weak && spec.resist && spec.weak !== spec.resist).toBeTruthy();
      expect(LORE[kind].name && LORE[kind].strong && LORE[kind].text && LORE[kind].where).toBeTruthy();
      expect(ENEMY_RIGS[kind].parts.length).toBeGreaterThan(1); // a sculpture with moving parts
    }
    expect(Object.keys(WANDERERS).length).toBe(6);
    // bigger with every tier too
    const sizes = TIERS.map((tier) => ENEMY_KINDS[WANDERER_OF[tier]].size);
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
    // every creature in the game has a tier
    for (const [kind, spec] of Object.entries(ENEMY_KINDS)) expect(TIERS.includes(spec.tier), kind).toBe(true);
    // the mythical beasts: ten times the health and three times the size they were made with
    expect(MYTHIC_HEALTH).toBe(10);
    expect(MYTHIC_SIZE).toBe(3);
    expect(ENEMY_KINDS.griffin.hp).toBe(460);
    expect(ENEMY_KINDS.griffin.size).toBeCloseTo(4.8);
    expect(ENEMY_KINDS.dragon.hp).toBe(1100);
    for (const spec of Object.values(MYTHICS)) expect(spec.tier).toBe('mythical');
  });

  it('sends the wanderers out, the lesser ones far more often, and never two at once', async () => {
    const { ENEMY_KINDS } = await import('../src/game/game.js');
    const { TIERS } = await import('../src/game/mythics.js');
    const g = newGame(), p = g.player;
    g.spawnTimer = g.golemTimer = Infinity;
    const seen = {};
    for (let i = 0; i < 4000; i++) {
      const e = g.trySpawnWanderer();
      if (!e) continue;
      expect(ENEMY_KINDS[e.kind].wanderer).toBe(true);
      expect(e.hp).toBe(ENEMY_KINDS[e.kind].hp);
      expect(Math.hypot(e.x - p.x, e.z - p.z)).toBeGreaterThanOrEqual(15);
      seen[ENEMY_KINDS[e.kind].tier] = (seen[ENEMY_KINDS[e.kind].tier] ?? 0) + 1;
      g.removeEnemy(e);
    }
    expect(seen.common).toBeGreaterThan(seen.legendary ?? 0);
    expect(seen.common).toBeGreaterThan((seen.absolute ?? 0) * 5);
    const asked = g.trySpawnWanderer('absolute') ?? g.trySpawnWanderer('absolute') ?? g.trySpawnWanderer('absolute');
    if (asked) expect(ENEMY_KINDS[asked.kind].tier).toBe('absolute');
    expect(TIERS.length).toBe(6);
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
    const { ENEMY_KINDS } = await import('../src/game/game.js');
    const { TIERS } = await import('../src/game/mythics.js');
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
    expect(far).toBeLessThan(180);
    const lair = g.gen.tile(Math.floor(q.x), Math.floor(q.z));
    expect(lair.water || lair.lava).toBeFalsy();

    expect(g.quests.accept(v)).toBe(true);
    expect(g.quests.list[0]).toEqual(q);
    q = g.quests.list[0]; // the job as it is now carried
    // far from the lair there is nothing yet
    for (let i = 0; i < 5; i++) g.quests.tick(1);
    expect(g.enemies.length).toBe(0);
    // near it, the creature is there, and only the one
    Object.assign(p, { x: q.x + 14, z: q.z, y: g.ground(q.x + 14, q.z), vy: 0 });
    for (let i = 0; i < 5; i++) g.quests.tick(1);
    const prey = g.enemies.filter((e) => e.quest === q.id);
    expect(prey.length).toBe(1);
    expect(prey[0].kind).toBe(q.kind);
    expect(prey[0].hp).toBe(ENEMY_KINDS[q.kind].hp);
    expect(Math.hypot(prey[0].x - q.x, prey[0].z - q.z)).toBeLessThan(10);

    expect(g.quests.ready(q)).toBe(false);
    g.killEnemy(prey[0]);
    expect(g.quests.ready(q)).toBe(true);
    for (let i = 0; i < 5; i++) g.quests.tick(1);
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
        if (q.type === 'hunt') hunts.push(q);
      }
      delete g.quests.done[who.id];
    }
    const pay = {};
    for (const q of hunts) pay[q.tier] = q.coins;
    const tiers = ['common', 'rare', 'unique', 'legendary', 'mythical', 'absolute'].filter((tier) => pay[tier]);
    expect(tiers.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < tiers.length; i++) expect(pay[tiers[i]]).toBeGreaterThan(pay[tiers[i - 1]]);
    // nobody is sent after the greatest of them on a first job
    expect(hunts.filter((q) => q.round === 0).every((q) => q.tier !== 'absolute')).toBe(true);
    expect(hunts.some((q) => q.tier === 'absolute')).toBe(true);
  });
});
