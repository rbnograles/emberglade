import { describe, it, expect } from 'vitest';
import { TIERS, TWELVE, TWELVE_ORDER, MYTHICS, MYTHICS_OF, DENIZENS, WANDERERS, LORE, mightAt, gradeOf, tierName, atOrAbove, levelOf, tierOfLevel } from '../src/game/mythics.js';

const ROW_HP = { cockatrice: 34, megalodon: 100 };

describe('the tier ladder', () => {
  it('puts Abomination between Mythical and Absolute', () => {
    expect(TIERS).toEqual(['common', 'rare', 'unique', 'legendary', 'mythical', 'abomination', 'absolute']);
  });

  it('makes the Twelve Mythical at their levels and grades, one to each country', () => {
    const want = { griffin: [500, 1], kitsune: [530, 1], leshy: [560, 1], troll: [600, 2], sphinx: [650, 2], minotaur: [700, 3], cyclops: [750, 3], kraken: [800, 4], jotun: [850, 4], mammoth: [900, 5], cerberus: [920, 5], dragon: [940, 5] };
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

  it('declassifies the other 24 to Legendary I, II or III, weaker than before', () => {
    const old = { hp: 35, hit: 30 }; // the Mythical might they had
    const others = Object.keys(MYTHICS).filter((k) => !TWELVE[k]);
    expect(others.length).toBe(24);
    const grades = { 1: 0, 2: 0, 3: 0 };
    for (const k of others) {
      const spec = MYTHICS[k], level = levelOf(k, spec.tier);
      expect(spec.tier, k).toBe('legendary');
      expect([150, 200, 250]).toContain(level);
      grades[gradeOf('legendary', level)]++;
      expect(spec.might, k).toBeLessThan(old.hit);
      expect(spec.twelve).toBeUndefined();
    }
    expect(grades).toEqual({ 1: 8, 2: 8, 3: 8 });
    expect(tierName('cockatrice', 'legendary')).toBe('Legendary I');
    expect(MYTHICS.cockatrice.hp).toBe(3060);
    expect(MYTHICS.cockatrice.hp).toBeLessThan(ROW_HP.cockatrice * 10 * old.hp);
    expect(MYTHICS.megalodon.hp).toBeGreaterThan(22000);
    expect(MYTHICS.megalodon.hp).toBeLessThan(ROW_HP.megalodon * 10 * old.hp);
  });

  it('gives the Twelve health and blow by their level', () => {
    expect(MYTHICS.griffin.hp).toBe(59800);
    expect(MYTHICS.griffin.might * 3).toBe(240);
    expect(MYTHICS.dragon.hp).toBeGreaterThan(1.95e6);
    expect(MYTHICS.dragon.hp).toBeLessThan(2.05e6);
    expect(Math.round(MYTHICS.dragon.might * 5)).toBeGreaterThan(1080);
    expect(Math.round(MYTHICS.dragon.might * 5)).toBeLessThan(1100);
  });

  it('makes the Behemoth and the three strongest denizens Abominations, below the Titan', () => {
    expect([levelOf('cinderwyrm', 'abomination'), levelOf('stormgiant', 'abomination'), levelOf('archon', 'abomination'), levelOf('behemoth', 'abomination')]).toEqual([950, 960, 970, 980]);
    for (const k of ['cinderwyrm', 'stormgiant', 'archon']) expect(DENIZENS[k].tier).toBe('abomination');
    expect(WANDERERS.behemoth.tier).toBe('abomination');
    expect(WANDERERS.titan.hp).toBe(3328000);
    expect(WANDERERS.titan.might * 7).toBe(1750);
    expect(WANDERERS.behemoth.hp).toBeLessThan(WANDERERS.titan.hp);
    expect(WANDERERS.behemoth.might * 5.5).toBeLessThan(1750);
    // the four Mythical denizens below 500 are Legendary III now
    for (const k of ['sunscarab', 'rimewyrm', 'gravedrake', 'mesacolossus']) {
      expect(DENIZENS[k].tier).toBe('legendary');
      expect(tierName(k, 'legendary')).toBe('Legendary III');
    }
    expect(tierOfLevel(149)).toBe('unique');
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
    const { KILL_XP } = await import('../src/game/progress.js');
    const { BOUNTY } = await import('../src/game/quests.js');
    const { KING_GOLD } = await import('../src/game/disasters.js');
    const { RETURN_DAYS } = await import('../src/game/territories.js');
    expect(KILL_XP.abomination).toBe(40000);
    expect(BOUNTY.abomination).toEqual([450, 15000]);
    expect(KING_GOLD.abomination).toBe(5);
    expect(RETURN_DAYS.abomination).toBe(15);
  });

  it("pays the experience of a creature's level", async () => {
    const { killXp } = await import('../src/game/progress.js');
    expect(killXp('griffin', 'mythical')).toBe(25000);
    expect(killXp('cockatrice', 'legendary')).toBe(4000);
    expect(killXp('titan', 'absolute')).toBe(60000);
    expect(killXp('behemoth', 'abomination')).toBeGreaterThan(55000);
  });

  it('leaves the garrison as strong as it was', async () => {
    const { mightAt } = await import('../src/game/garrison.js');
    expect(mightAt(300)).toEqual({ hp: 35, hit: 30 });
    expect(mightAt(150)).toEqual({ hp: 16, hit: 14 });
    expect(mightAt(1000)).toEqual({ hp: 2600, hit: 250 });
  });
});

describe('territories after the Twelve', () => {
  it('never hold one of the Twelve, and hold an Abomination denizen only rarely', { timeout: 60000 }, async () => {
    const { Worldgen } = await import('../src/world/worldgen.js');
    const { territoryIn } = await import('../src/game/territories.js');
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
    const { Worldgen } = await import('../src/world/worldgen.js');
    const { planCamp } = await import('../src/world/camp.js');
    const { planSites } = await import('../src/world/twelve.js');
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
    const { TWELVE_CLEAR, FIRST_FAR } = await import('../src/world/twelve.js');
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
    const { SITE_RADIUS, SEA_RADIUS } = await import('../src/world/twelve.js');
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
    const { sitesFor } = await import('../src/world/twelve.js');
    const { gen, camp, sites } = await sitesOf(1);
    const saved = Object.fromEntries([...sites].map(([id, s]) => [id, { x: s.x + 1, z: s.z }]));
    const again = sitesFor(gen, camp, () => true, saved);
    for (const id of TWELVE_ORDER) expect([again.get(id).x, again.get(id).z]).toEqual([sites.get(id).x + 1, sites.get(id).z]);
  });
});
