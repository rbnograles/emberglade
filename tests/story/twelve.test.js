import { describe, it, expect } from 'vitest';
import { TIERS, TWELVE, TWELVE_ORDER, MYTHICS, MYTHICS_OF, DENIZENS, WANDERERS, LORE, mightAt, gradeOf, tierName, atOrAbove, levelOf, tierOfLevel } from '../../src/game/creatures/mythics.js';

const ROW_HP = { cockatrice: 34, megalodon: 100 };

describe('the tier ladder', () => {
  it('puts Abomination between Mythical and Absolute', () => {
    expect(TIERS).toEqual(['common', 'uncommon', 'rare', 'unique', 'divine', 'secret', 'legendary', 'mythical', 'abomination', 'absolute']);
  });

  it('makes the Twelve Mythical at the campaign levels and grades, one to each country', () => {
    const want = { griffin: [200, 1], kitsune: [260, 1], leshy: [320, 2], troll: [380, 2], sphinx: [440, 3], minotaur: [500, 3], cyclops: [570, 3], kraken: [640, 4], jotun: [710, 4], mammoth: [790, 4], cerberus: [870, 5], dragon: [940, 5] };
    expect(TWELVE_ORDER).toEqual(Object.keys(want));
    for (const [id, [level, grade]] of Object.entries(want)) {
      expect(MYTHICS[id].tier, id).toBe('mythical');
      expect(levelOf(id, 'mythical'), id).toBe(level);
      expect(gradeOf('mythical', level), id).toBe(grade);
      expect(MYTHICS[id].twelve).toBe(true);
      expect(TWELVE[id].seal).toMatch(/^Seal of /);
    }
    expect(tierName('minotaur', 'mythical')).toBe('Mythical III');
    const countries = TWELVE_ORDER.map((id) => MYTHICS[id].biome).sort();
    expect(countries).toEqual(Object.keys(MYTHICS_OF).sort());
  });

  it('places the other 24 country bosses in Unique or Legendary within their region caps', () => {
    const others = Object.keys(MYTHICS).filter((k) => !TWELVE[k]);
    expect(others.length).toBe(24);
    const grades = { 1: 0, 2: 0, 3: 0 };
    for (const k of others) {
      const spec = MYTHICS[k], level = levelOf(k, spec.tier);
      expect(spec.tier, k).toBe(level < 65 ? 'unique' : 'legendary');
      expect(level, k).toBeGreaterThanOrEqual(20);
      expect(level, k).toBeLessThanOrEqual(940);
      if (spec.tier === 'legendary') grades[gradeOf(spec.tier, level)]++;
      expect(spec.twelve).toBeUndefined();
    }
    expect(grades[1]).toBeGreaterThan(0);
    expect(grades[2]).toBeGreaterThan(0);
    expect(grades[3]).toBeGreaterThan(0);
    expect(tierName('cockatrice', MYTHICS.cockatrice.tier)).toBe('Unique');
    expect(MYTHICS.cockatrice.hp).toBeLessThan(MYTHICS.griffin.hp);
    expect(MYTHICS.megalodon.hp).toBeGreaterThan(MYTHICS.cockatrice.hp);
  });

  it('gives the Twelve the health and blow of their campaign level, and the might of a guardian on top', () => {
    expect(MYTHICS.griffin.hp).toBeGreaterThan(mightAt(200).hp);
    expect(MYTHICS.griffin.might * 3).toBeGreaterThan(mightAt(200).hit);
    expect(MYTHICS.dragon.hp).toBeGreaterThan(3.9e6);
    expect(MYTHICS.dragon.hp).toBeLessThan(4.1e6);
    expect(Math.round(MYTHICS.dragon.might * 5)).toBeGreaterThan(1600);
    expect(Math.round(MYTHICS.dragon.might * 5)).toBeLessThan(1680);
    // still below the Titan
    expect(MYTHICS.dragon.hp).toBeLessThan(WANDERERS.titan.hp);
    expect(MYTHICS.dragon.might * 5).toBeLessThan(WANDERERS.titan.might * 7);
  });

  it('makes the Behemoth and the three strongest denizens Abominations, below the Titan', () => {
    expect([levelOf('cinderwyrm', 'abomination'), levelOf('stormgiant', 'abomination'), levelOf('archon', 'abomination'), levelOf('behemoth', 'abomination')]).toEqual([950, 960, 970, 980]);
    for (const k of ['cinderwyrm', 'stormgiant', 'archon']) expect(DENIZENS[k].tier).toBe('abomination');
    expect(WANDERERS.behemoth.tier).toBe('abomination');
    expect(WANDERERS.titan.hp).toBe(6400000); // tougher than its tier since giants cannot be pinned (#59)
    expect(WANDERERS.titan.might * 7).toBe(1750);
    expect(WANDERERS.behemoth.hp).toBeLessThan(WANDERERS.titan.hp);
    expect(WANDERERS.behemoth.might * 5.5).toBeLessThan(1750);
    // endgame territory denizens are Legendary III
    for (const k of ['anglerking', 'hailstag', 'rimewyrm', 'gravedrake']) {
      expect(DENIZENS[k].tier).toBe('legendary');
      expect(tierName(k, 'legendary')).toBe('Legendary III');
    }
    expect(tierOfLevel(64)).toBe('unique');
    expect(tierOfLevel(65)).toBe('legendary');
    expect(tierOfLevel(499)).toBe('legendary');
    expect(tierOfLevel(949)).toBe('mythical');
    expect(tierOfLevel(999)).toBe('abomination');
    expect(tierOfLevel(1000)).toBe('absolute');
  });

  it('carries the might curve on to 1000, unchanged up to 500', () => {
    expect(mightAt(300).hp).toBeCloseTo(35, 6);
    expect(mightAt(500).hp).toBeCloseTo(130, 6);
    expect(mightAt(500).hit).toBeCloseTo(80, 6);
    expect(mightAt(500).xp).toBeCloseTo(25000, 3);
    expect(mightAt(1000).hp).toBeCloseTo(2600, 6);
    expect(mightAt(1000).hit).toBeCloseTo(250, 6);
    expect(mightAt(1000).xp).toBeCloseTo(60000, 3);
    let last = 0;
    for (let level = 60; level <= 1000; level += 10) {
      const m = mightAt(level).hp;
      expect(m).toBeGreaterThan(last);
      last = m;
    }
  });

  it('compares a creature with a floor of tier and grade', () => {
    expect(atOrAbove('megalodon', 'legendary', 'legendary', 3)).toBe(true);
    expect(atOrAbove('roc', 'legendary', 'legendary', 3)).toBe(false);
    expect(atOrAbove('griffin', 'mythical', 'legendary', 3)).toBe(true);
    expect(atOrAbove('behemoth', 'abomination', 'mythical')).toBe(true);
    expect(atOrAbove('glasswalker', 'unique', 'legendary')).toBe(false);
  });

  it('has a seal and a few lines for each of the Twelve', () => {
    for (const id of TWELVE_ORDER) {
      expect(TWELVE[id].heard.length, id).toBeGreaterThan(20);
      expect(TWELVE[id].text.length, id).toBeGreaterThan(20);
      expect(LORE[id].name).toBeTruthy();
    }
    expect(new Set(TWELVE_ORDER.map((id) => TWELVE[id].seal)).size).toBe(12);
  });
});

describe('the tables keyed by tier', () => {
  it('know the Abomination tier', async () => {
    const { KILL_XP } = await import('../../src/game/progression/progress.js');
    const { BOUNTY } = await import('../../src/game/story/quests.js');
    const { KING_GOLD } = await import('../../src/game/creatures/disasters.js');
    const { RETURN_DAYS } = await import('../../src/game/creatures/territories.js');
    expect(KILL_XP.abomination).toBe(40000);
    expect(BOUNTY.abomination).toEqual([450, 15000]);
    expect(KING_GOLD.abomination).toBe(5);
    expect(RETURN_DAYS.abomination).toBe(15);
  });

  it("pays the experience of a creature's level", async () => {
    const { killXp } = await import('../../src/game/progression/progress.js');
    expect(killXp('cyclops', 'mythical')).toBe(Math.round(mightAt(570).xp / 10) * 10);
    expect(killXp('griffin', 'mythical')).toBe(Math.round(mightAt(200).xp / 10) * 10);
    expect(killXp('cockatrice', MYTHICS.cockatrice.tier)).toBe(Math.round(mightAt(24).xp / 10) * 10);
    expect(killXp('titan', 'absolute')).toBe(60000);
    expect(killXp('behemoth', 'abomination')).toBeGreaterThan(55000);
  });

  it('leaves the garrison as strong as it was', async () => {
    const { mightAt } = await import('../../src/game/settlements/garrison.js');
    expect(mightAt(300)).toEqual({ hp: 35, hit: 30 });
    expect(mightAt(150)).toEqual({ hp: 16, hit: 14 });
    expect(mightAt(1000)).toEqual({ hp: 2600, hit: 250 });
  });
});

describe('territories after the Twelve', () => {
  it('never hold one of the Twelve, and hold an Abomination denizen only rarely', { timeout: 60000 }, async () => {
    const { Worldgen } = await import('../../src/world/generation/worldgen.js');
    const { territoryIn } = await import('../../src/game/creatures/territories.js');
    const gen = new Worldgen(7, 'continents');
    let all = 0, abom = 0;
    for (let cz = -14; cz <= 14; cz++) {
      for (let cx = -14; cx <= 14; cx++) {
        const t = territoryIn(gen, cx, cz);
        if (!t) continue;
        all++;
        expect(TWELVE[t.kind], t.kind).toBeUndefined();
        if (['cinderwyrm', 'stormgiant', 'archon'].includes(t.kind)) abom++;
      }
    }
    expect(all).toBeGreaterThan(200);
    expect(abom / all).toBeLessThan(0.05);
  });
});

describe("the Twelve's sites", () => {
  const sitesOf = async (seed) => {
    const { Worldgen } = await import('../../src/world/generation/worldgen.js');
    const { planCamp } = await import('../../src/world/features/camp.js');
    const { planSites } = await import('../../src/world/features/twelve.js');
    const gen = new Worldgen(seed, 'continents'), camp = planCamp(gen);
    gen.setCamp(camp);
    return { gen, camp, sites: planSites(gen, camp) };
  };

  it('are planned the same for the same seed', { timeout: 120000 }, async () => {
    const a = (await sitesOf(1)).sites, b = (await sitesOf(1)).sites;
    expect([...a.values()].map((s) => [s.x, s.z])).toEqual([...b.values()].map((s) => [s.x, s.z]));
    expect([...a.keys()]).toEqual(TWELVE_ORDER);
  });

  it('stand in their own countries, apart, and clear of the camp and settlements', { timeout: 120000 }, async () => {
    const { TWELVE_CLEAR, FIRST_FAR } = await import('../../src/world/features/twelve.js');
    for (const seed of [1, 2]) {
      const { gen, camp, sites } = await sitesOf(seed);
      const list = [...sites.values()];
      for (const s of list) {
        const t = gen.natural(s.x, s.z);
        if (s.sea) expect(t.water && t.salt && t.bed <= -6, s.id).toBe(true);
        else expect(t.biome, `${seed} ${s.id}`).toBe(MYTHICS[s.id].biome);
        expect(Math.hypot(s.x - camp.x, s.z - camp.z), s.id).toBeGreaterThanOrEqual(TWELVE_CLEAR.camp);
        expect(gen.settlementsNear(s.x, s.z, TWELVE_CLEAR.settlements), s.id).toEqual([]);
        for (const o of list) if (o !== s) expect(Math.hypot(s.x - o.x, s.z - o.z)).toBeGreaterThanOrEqual(TWELVE_CLEAR.sites);
      }
      const griffin = sites.get('griffin');
      expect(Math.hypot(griffin.x - camp.x, griffin.z - camp.z)).toBeGreaterThanOrEqual(FIRST_FAR);
    }
  });

  it('lay out a seal stone on level, settled ground with a standing stone at each corner', { timeout: 120000 }, async () => {
    const { SITE_RADIUS, SEA_RADIUS } = await import('../../src/world/features/twelve.js');
    const { gen, sites } = await sitesOf(1);
    gen.setTwelve(sites);
    const s = sites.get('griffin'), r = SITE_RADIUS;
    expect(gen.object(s.x, s.z)).toMatchObject({ t: 'seal_stone', fixed: true, guardian: 'griffin' });
    for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) expect(gen.object(s.x + dx, s.z + dz)).toMatchObject({ t: 'standing_stone', fixed: true });
    expect(gen.object(s.x + 1, s.z + 2)).toBe(null); // nothing wild grows on it
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const t = gen.tile(s.x + dx, s.z + dz);
        expect(t.settled).toBe(true);
        expect(t.h).toBe(s.h);
        expect(gen.twelveAt(s.x + dx, s.z + dz)).toBe(s);
      }
    }
    expect(gen.twelveAt(s.x + r + 1, s.z)).toBe(null);
    const k = sites.get('kraken');
    expect(k.sea).toBe(true);
    expect(k.radius).toBe(SEA_RADIUS);
    expect(gen.tile(k.x, k.z).water).toBe(false);
    expect(gen.tile(k.x + SEA_RADIUS, k.z).water).toBe(false);
    expect(gen.object(k.x, k.z)).toMatchObject({ t: 'seal_stone', guardian: 'kraken' });
  });

  it('are rebuilt where a save put them, with no search', { timeout: 120000 }, async () => {
    const { sitesFor } = await import('../../src/world/features/twelve.js');
    const { gen, camp, sites } = await sitesOf(1);
    const saved = Object.fromEntries([...sites].map(([id, s]) => [id, { x: s.x + 1, z: s.z }]));
    const again = sitesFor(gen, camp, () => true, saved);
    for (const id of TWELVE_ORDER) expect([again.get(id).x, again.get(id).z]).toEqual([sites.get(id).x + 1, sites.get(id).z]);
  });
});

const game = async (extra = {}) => {
  const { Game } = await import('../../src/game/simulation/game.js');
  const g = new Game(null, { seed: 1, mode: 'story', ...extra });
  g.story.done = true;
  g.twelve.syncStones();
  return g;
};
// (on the ground there, as a player who walked up would be)
const stand = (g, site, off = 0) => {
  const x = site.x + 0.5 + off, z = site.z + 0.5;
  return Object.assign(g.player, { x, z, y: g.ground(x, z), vy: 0 });
};
const guardian = (g, id) => g.enemies.find((e) => e.home === 'twelve:' + id);

it('keeps a discovered seal dormant before Act II, even on peaceful worlds', { timeout: 60000 }, async () => {
  const g = await game(), s = g.gen.twelve.get('griffin');
  g.story.done = false;
  stand(g, s);
  g.twelve.tick(1);
  expect(guardian(g, 'griffin')).toBeUndefined();
  expect(g.twelve.marks()).toEqual([expect.objectContaining({ state: 'dormant' })]);
  const toasts = [];
  g.on((event, data) => { if (event === 'toast') toasts.push(data.text); });
  g.rules = { ...g.rules, enemies: 0 };
  expect(g.twelve.useStone('griffin')).toBe(true);
  expect(toasts.join(' ')).toMatch(/dormant/i);
  expect(g.twelve.take('griffin')).toBeFalsy();
  expect(g.twelve.taken).toEqual([]);
});

it('announces an earlier dormant discovery once when the player returns in Act II', { timeout: 60000 }, async () => {
  const { Twelve } = await import('../../src/game/story/twelve.js');
  const g = await game(), s = g.gen.twelve.get('griffin');
  const announcements = [];
  g.on((event, data) => { if (event === 'announce') announcements.push(data); });
  g.zones.phoneHud = true;
  g.story.done = false;
  stand(g, s);
  g.twelve.tick(1);
  expect(announcements).toEqual([]);
  g.twelve = new Twelve(g, g.twelve.toJSON());

  g.story.done = true;
  g.twelve.tick(1);
  g.twelve.tick(1);
  expect(announcements).toEqual([expect.objectContaining({ id: 'boss-discovery:twelve:griffin' })]);
});

describe('the guardians', () => {
  it('wake within 32 tiles of their site and not beyond', { timeout: 60000 }, async () => {
    const { TWELVE_WAKE } = await import('../../src/game/story/twelve.js');
    const { arenaRadius, TERRITORY_RADIUS } = await import('../../src/game/creatures/territories.js');
    // a guardian with a big arena (it grows with the creature) wakes as far beyond 32 as its arena is beyond 25
    const g = await game(), s = g.gen.twelve.get('griffin'), wake = TWELVE_WAKE + arenaRadius('griffin') - TERRITORY_RADIUS;
    stand(g, s, wake + 6);
    g.twelve.tick(1);
    expect(guardian(g, 'griffin')).toBeUndefined();
    stand(g, s, wake - 4);
    g.twelve.wait = 0;
    g.twelve.tick(1);
    expect(guardian(g, 'griffin')).toBeTruthy();
    g.twelve.wait = 0;
    g.twelve.tick(1);
    expect(g.enemies.filter((e) => e.home === 'twelve:griffin').length).toBe(1);
    // it keeps to its site as a territory's creature does
    expect(g.territories.byKey('twelve:griffin')).toMatchObject({ x: s.x + 0.5, z: s.z + 0.5, kind: 'griffin', tier: 'mythical' });
  });

  it('never come back once slain, and leave their stone open', { timeout: 60000 }, async () => {
    const g = await game(), s = g.gen.twelve.get('griffin');
    stand(g, s, 20);
    g.twelve.tick(1);
    const e = guardian(g, 'griffin');
    e.hp = 0;
    g.removeEnemy(e);
    expect(g.twelve.slain.has('griffin')).toBe(true);
    expect(g.twelve.open('griffin')).toBe(true);
    expect(g.world.get(s.x, s.z)).toMatchObject({ t: 'seal_stone', look: 'open' });
    for (let d = 0; d < 30; d++) g.startDay('sleep');
    g.twelve.wait = 0;
    g.twelve.tick(1);
    expect(guardian(g, 'griffin')).toBeUndefined();
  });

  it('keep their wounds until dawn', { timeout: 60000 }, async () => {
    const g = await game(), s = g.gen.twelve.get('griffin');
    stand(g, s, 20);
    g.twelve.tick(1);
    const e = guardian(g, 'griffin');
    const wounded = Math.floor(e.hp / 2);
    e.hp = wounded;
    g.removeEnemy(e);
    expect(g.twelve.wounds.griffin).toBe(wounded);
    g.twelve.wait = 0;
    g.twelve.tick(1);
    expect(guardian(g, 'griffin').hp).toBe(wounded);
    g.startDay('sleep');
    expect(g.twelve.wounds).toEqual({});
  });
});

describe('the seals', () => {
  it('can be taken once, and only after the guardian has fallen', { timeout: 60000 }, async () => {
    const g = await game(), s = g.gen.twelve.get('sphinx'), toasts = [];
    g.toast = (t) => toasts.push(t);
    g.twelve.useStone('sphinx');
    expect(toasts.at(-1)).toBe('The Sphinx will not let you near the Seal of Silence');
    expect(g.twelve.useWord('sphinx')).not.toBe('Take the seal');
    g.twelve.slain.add('sphinx');
    expect(g.twelve.useWord('sphinx')).toBe('Take the seal');
    g.twelve.useStone('sphinx');
    expect(toasts).toContain('You have taken the Seal of Silence (1/12)');
    expect(g.twelve.taken).toEqual(['sphinx']);
    expect(g.world.get(s.x, s.z)).toMatchObject({ look: 'dark' });
    g.twelve.useStone('sphinx');
    expect(toasts.at(-1)).toBe('The stone is dark. Its seal is in your keeping.');
    expect(g.twelve.taken).toEqual(['sphinx']);
  });

  it('are all open in a world with no hostile creatures, and no guardian wakes', { timeout: 60000 }, async () => {
    const g = await game();
    g.rules.enemies = false;
    const s = g.gen.twelve.get('griffin');
    stand(g, s, 10);
    g.twelve.tick(1);
    expect(guardian(g, 'griffin')).toBeUndefined();
    for (const id of TWELVE_ORDER) expect(g.twelve.open(id)).toBe(true);
  });

  it('are taken by Use on the stone', { timeout: 60000 }, async () => {
    const g = await game(), s = g.gen.twelve.get('griffin');
    g.twelve.slain.add('griffin');
    stand(g, s, 1.5);
    expect(g.interact(s.x, s.z)).toBe(true);
    expect(g.twelve.taken).toEqual(['griffin']);
  });

  it('lie on ground that cannot be dug, built on or broken', { timeout: 60000 }, async () => {
    const g = await game(), s = g.gen.twelve.get('griffin');
    expect(g.mineProblem({ x: s.x + 2, z: s.z, y: s.h - 0.5 })).toMatch(/seal/i);
    expect(g.sparedGround(s.x + 3, s.z)).toBe(true);
    expect(g.clearOfGreatCreatures(s.x + 20, s.z)).toBe(false);
  });
});

describe('the sites are revealed', () => {
  it('on coming within 60 tiles', { timeout: 60000 }, async () => {
    const { TWELVE_REVEAL } = await import('../../src/game/story/twelve.js');
    const g = await game(), s = g.gen.twelve.get('leshy');
    stand(g, s, TWELVE_REVEAL + 10);
    g.twelve.tick(1);
    expect(g.twelve.revealed.has('leshy')).toBe(false);
    stand(g, s, TWELVE_REVEAL - 5);
    g.twelve.wait = 0;
    g.twelve.tick(1);
    expect(g.twelve.revealed.has('leshy')).toBe(true);
  });
});

describe('saving the Twelve', () => {
  it('loads a saved twelve back as it was', { timeout: 60000 }, async () => {
    const { Game } = await import('../../src/game/simulation/game.js');
    const g = await game();
    g.twelve.revealed.add('griffin');
    g.twelve.slain.add('griffin');
    g.twelve.take('griffin');
    g.twelve.wounds.kitsune = 500;
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(Object.keys(saved.twelve.sites)).toEqual(TWELVE_ORDER);
    const copy = new Game(saved);
    expect(copy.twelve.toJSON()).toEqual(g.twelve.toJSON());
    expect([...copy.gen.twelve.values()].map((s) => [s.x, s.z])).toEqual([...g.gen.twelve.values()].map((s) => [s.x, s.z]));
    const s = copy.gen.twelve.get('griffin');
    expect(copy.world.get(s.x, s.z)).toMatchObject({ look: 'dark' });
  });

  it('upgrades a save from before the Twelve: the sites are planned on load', { timeout: 60000 }, async () => {
    const { Game } = await import('../../src/game/simulation/game.js');
    const g = await game(), sites = [...g.gen.twelve.values()].map((s) => [s.x, s.z]);
    const { twelve, ...old } = JSON.parse(JSON.stringify(g.serialize()));
    const copy = new Game(old);
    expect([...copy.gen.twelve.values()].map((s) => [s.x, s.z])).toEqual(sites);
    expect(copy.twelve.taken).toEqual([]);
  });
});

const hesper = { role: 'wanderer' };
const afterPrologue = async () => {
  const g = await game();
  Object.assign(g.story, { met: true, done: true });
  return g;
};
const takeAll = (g, list) => {
  for (const id of list) {
    g.twelve.slain.add(id);
    g.twelve.take(id);
  }
};

describe("Hesper's chapter 1", () => {
  it('ends Act I by naming the country of the gentlest seal', { timeout: 60000 }, async () => {
    const { ACT_I, ENDING } = await import('../../src/game/story/story.js');
    const g = await game();
    Object.assign(g.story, { met: true, done: false, day: ACT_I.length - 1, step: 0 });
    g.progress.level = 200;
    const said = g.story.talkedTo(hesper);
    expect(g.story.done).toBe(true);
    expect(said.at(-1)).toContain('Start with the gentlest: somewhere in the Green Meadow.');
    expect(said.join(' ')).toMatch(/twelve seals/);
    expect(ENDING.at(-1)).toContain('{country}');
  });

  it('has a line for each seal taken since she last heard, in the order taken', { timeout: 60000 }, async () => {
    const g = await afterPrologue();
    expect(g.story.talkedTo(hesper)).toEqual([expect.stringMatching(/^The next is somewhere in the Green Meadow, to the [a-z-]+ of here\.$/)]);
    takeAll(g, ['kitsune', 'griffin']);
    expect(g.story.mark()).toBe('!');
    expect(g.story.talkedTo(hesper)).toEqual([TWELVE.kitsune.heard, TWELVE.griffin.heard]);
    expect(g.story.mark()).toBe('');
    expect(g.story.talkedTo(hesper)[0]).toMatch(/^The next is somewhere in the Autumn Woods/);
  });

  it('closes the chapter at twelve of twelve, paying once', { timeout: 60000 }, async () => {
    const g = await afterPrologue();
    takeAll(g, TWELVE_ORDER);
    expect(g.story.mark()).toBe('?');
    expect(g.story.hudLine()).toMatchObject({ who: 'The Twelve · 12/12', what: 'Go back to Hesper' });
    const coins = g.inv.count('coin'), level = g.progress.level;
    const said = g.story.talkedTo(hesper);
    // twelve seals heard, the chapter's close, then where the Titan sleeps (game/finale.js)
    expect(said.length).toBe(19);
    expect(said[12]).toBe("Twelve seals, and all of them in your keeping. Then it's time I told you where the Titan sleeps.");
    expect(said[13]).toMatch(/^It sleeps in the Caldera of the Unmade/);
    expect(g.twelve.done).toBe(true);
    expect(g.inv.count('coin')).toBe(coins + 120);
    expect(g.progress.level).toBeGreaterThan(level);
    expect(g.story.talkedTo(hesper)).toEqual([expect.stringMatching(/^Oswin keeps the stair/)]);
    expect(g.inv.count('coin')).toBe(coins + 120);
    expect(g.story.hudLine()).toMatchObject({ who: 'The Unmade Titan', what: 'Beat the Last Warden at the caldera stair' });
    expect(g.story.mark()).toBe('');
  });

  it('names the next seal on the HUD as it is found, opened and taken', { timeout: 60000 }, async () => {
    const g = await afterPrologue();
    expect(g.story.hudLine()).toMatchObject({ who: 'The Twelve · 0/12', what: expect.stringMatching(/^Next: \? Green Meadow, to the /) });
    g.twelve.revealed.add('griffin');
    expect(g.story.hudLine().what).toBe("Next: the Griffin's Seal of Sight");
    g.twelve.slain.add('griffin');
    expect(g.story.hudLine().what).toBe('Take the Seal of Sight');
    g.twelve.take('griffin');
    expect(g.story.hudLine()).toMatchObject({ who: 'The Twelve · 1/12', what: expect.stringMatching(/^Next: \? Blossom Grove/) });
  });
});

describe('the guild on the new ladder', () => {
  it('asks the S to EX ranks for Mythical and apex creatures', async () => {
    const { ASKS, TRIALS, slayWords } = await import('../../src/game/settlements/guild.js');
    expect(ASKS.S.slay).toEqual(['mythical', 1]);
    expect(ASKS.SS.slay).toEqual(['mythical', 2]);
    expect(ASKS.SSS.slay).toEqual(['mythical', 3]);
    expect(ASKS.EX.slay).toEqual(['abomination', 2]);
    expect(ASKS.S.hunt).toEqual({ territory: 'legendary', grade: 3, any: true });
    expect(ASKS.SS.hunt).toEqual({ territory: 'abomination', any: true });
    expect(TRIALS.S).toEqual({ hunt: { territory: 'legendary', grade: 3 }, slay: ['legendary', 1, 3] });
    expect(TRIALS.SS).toEqual({ slay: ['mythical', 2] });
    expect(TRIALS.SSS).toEqual({ slay: ['mythical', 4] });
    expect(slayWords(2, 'legendary', 3)).toBe('2 creatures of Legendary III or above');
    expect(slayWords(1, 'rare')).toBe('1 creature of the Rare tier or above');
    expect(slayWords(4, 'common')).toBe('4 creatures');
  });

  it('counts a slay of a grade floor only for creatures at or above it', { timeout: 60000 }, async () => {
    const g = await game();
    const q = { id: 'test:slay', type: 'slay', least: 'legendary', grade: 3, n: 2, count: 0, text: 'x' };
    g.quests.active.set(q.id, q);
    g.quests.slain({ kind: 'roc' });
    expect(q.count).toBe(0);
    g.quests.slain({ kind: 'megalodon' });
    g.quests.slain({ kind: 'griffin' });
    expect(q.count).toBe(2);
  });

  it('sets an S trial against Legendary III or above', { timeout: 60000 }, async () => {
    const g = await game();
    const castle = g.gen.settlementsNear(0, 0, 4000).find((st) => st.kind === 'castle');
    g.guild.rank = 'A';
    g.guild.merit = 99;
    g.progress.level = 300;
    const t = g.guild.startTrial(g.guildPlace(castle));
    expect(t).toBeTruthy();
    if (t.type === 'slay') expect(t).toMatchObject({ least: 'legendary', grade: 3 });
    else expect(t.tier === 'legendary' ? ENEMY_LEVEL(t.kind) : 300).toBeGreaterThanOrEqual(250);
  });
});

const ENEMY_LEVEL = (kind) => levelOf(kind, MYTHICS[kind]?.tier ?? DENIZENS[kind]?.tier ?? WANDERERS[kind]?.tier);

describe('showing the Twelve', () => {
  it('marks each site by what is known of it', { timeout: 60000 }, async () => {
    const g = await afterPrologue();
    g.twelve.revealed.add('kitsune');
    takeAll(g, ['griffin']);
    const byId = Object.fromEntries(g.twelve.marks().map((m) => [m.id, m]));
    expect(Object.keys(byId).length).toBe(12);
    expect(byId.griffin.label).toBe('Seal of Sight ✓');
    expect(byId.kitsune.label).toBe('Kitsune · Seal of Guile');
    expect(byId.leshy.label).toBe('? Autumn Woods');
    expect(g.twelve.compassMark()).toMatchObject({ x: g.gen.twelve.get('kitsune').x + 0.5, z: g.gen.twelve.get('kitsune').z + 0.5 });
  });

  it('shows a site found before Hesper told of them, and no others', { timeout: 60000 }, async () => {
    const g = await game();
    g.story.done = false;
    g.twelve.revealed.add('troll');
    expect(g.twelve.marks().map((m) => m.id)).toEqual(['troll']);
    expect(g.twelve.compassMark()).toBe(null);
    expect(g.twelve.journalRows()).toEqual([]);
  });

  it("fills the journal's Seals tab", { timeout: 60000 }, async () => {
    const g = await afterPrologue();
    g.twelve.revealed.add('kitsune');
    takeAll(g, ['griffin']);
    const rows = g.twelve.journalRows();
    expect(rows.length).toBe(12);
    expect(rows.map((r) => r.state).slice(0, 3)).toEqual(['taken', 'revealed', 'unknown']);
    expect(rows[0].lines).toContain(TWELVE.griffin.text);
    expect(rows[1].lines).toEqual(['Not yet taken']);
    expect(rows[2].title).toBe('Somewhere in the Autumn Woods');
  });

  it("names a Twelve's seal where the journal says where it is", async () => {
    const { creatureWhere } = await import('../../src/ui/story/chronicle-facts.js');
    expect(creatureWhere(MYTHICS.sphinx, LORE.sphinx, true, 'sphinx')).toBe('Guards the Seal of Silence in the Sandy Flats');
    expect(creatureWhere(MYTHICS.sphinx, LORE.sphinx, false, 'sphinx')).toBe('Something great guards a seal in the Sandy Flats.');
    expect(creatureWhere(MYTHICS.roc, LORE.roc, true, 'roc')).toBe('Keeps a territory in the Mountains');
  });

  it('notes on the hover card that a guardian is one of the Twelve', async () => {
    const { creatureTip } = await import('../../src/ui/hud/creature-tip.js');
    const tip = creatureTip({ kind: 'enemy', entity: { id: 1, kind: 'minotaur', home: 'twelve:minotaur' } }, { day: 5 });
    expect(tip.kind).toContain('Mythical III creature · Lv 500');
    expect(tip.note).toBe('One of the Twelve: it guards the Seal of Ways');
  });
});

describe('the seal stones are drawn', () => {
  it('in three looks for each of the Twelve, with standing stones', async () => {
    const { buildModels } = await import('../../src/render/engine/models.js');
    const { sealModel } = await import('../../src/render/environment/homestead.js');
    const M = buildModels();
    for (const id of TWELVE_ORDER) for (const look of ['lit', 'open', 'dark']) expect(M.get(`seal_stone:${id}:${look}`), `${id} ${look}`).toBeTruthy();
    expect(M.get('standing_stone')).toBeTruthy();
    expect(sealModel({ t: 'seal_stone', guardian: 'sphinx' })).toBe('seal_stone:sphinx:lit');
    expect(sealModel({ t: 'seal_stone', guardian: 'sphinx', look: 'dark' })).toBe('seal_stone:sphinx:dark');
  });
});
