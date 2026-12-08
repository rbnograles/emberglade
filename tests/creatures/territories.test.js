import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS, hitBodyOf } from '../../src/game/simulation/game.js';
import { MYTHICS_OF, isGreat, DENIZENS, DENIZENS_OF, LORE, SHOTS, TIER_MIGHT, levelOf, mightOf, mightAt, tierOfLevel, ROAM_BELOW } from '../../src/game/creatures/mythics.js';
import { killXp } from '../../src/game/progression/progress.js';
import { ENHANCEMENTS, LOOT } from '../../src/game/equipment/enhance.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { BIOMES } from '../../src/world/terrain/biomes.js';
import { ENEMY_RIGS } from '../../src/render/creature-rigs/creatures.js';
import { TERRITORY_RADIUS, RETURN_DAYS } from '../../src/game/creatures/territories.js';

const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = Infinity;
  return g;
};
const goTo = (g, x, z) => Object.assign(g.player, { x, z, y: g.ground(x, z), vy: 0 });

describe('great creatures keep territories', () => {
  it('places them from the seed, clear of settlements and the start, each where it can live', () => {
    const a = newGame(), b = newGame();
    const list = a.territories.near(0, 0, 3000);
    expect(list.length).toBeGreaterThan(8);
    expect(b.territories.near(0, 0, 3000)).toEqual(list);
    for (const t of list) {
      if (t.tier === 'unique') expect(['cockatrice', 'manticore', 'stormmare']).toContain(t.kind);
      else expect(isGreat(t.tier), t.kind).toBe(true);
      expect(a.gen.settlementsNear(t.x, t.z, 60)).toEqual([]);
      expect(Math.hypot(t.x, t.z)).toBeGreaterThanOrEqual(150);
      const tile = a.gen.tile(Math.floor(t.x), Math.floor(t.z));
      expect(!!ENEMY_KINDS[t.kind].sea, t.kind).toBe(t.sea);
      if (t.sea) expect(tile.salt && tile.water && tile.bed <= -4).toBe(true);
      else {
        expect(tile.water || tile.lava || tile.settled || tile.land, t.key).toBeFalsy();
        if (ENEMY_KINDS[t.kind].mythic) expect(MYTHICS_OF[tile.biome]).toContain(t.kind);
      }
    }
    expect(list.some((t) => t.sea)).toBe(true);
    expect(list.some((t) => !t.sea && ENEMY_KINDS[t.kind].mythic)).toBe(true);
    // a new world starts well away from all of them
    expect(a.territories.near(a.player.spawn.x, a.player.spawn.z, 150)).toEqual([]);
  });

  it('sinks each land arena into a pit deeper than its creature stands tall, walled but for one stair', () => {
    const g = newGame();
    const land = g.territories.near(0, 0, 3000).filter((t) => !t.sea);
    expect(land.length).toBeGreaterThan(3);
    for (const t of land) {
      const middle = g.gen.tile(Math.floor(t.x), Math.floor(t.z)), floor = middle.h, tall = hitBodyOf(t.kind).h;
      expect(middle.pit, t.kind).toBe(true);
      // round the rim, two tiles out: a wall higher than the creature, but where the stair is cut (built
      // ground, such as a castle's, keeps its own shape)
      const n = Math.ceil(Math.PI * 2 * (t.radius + 2) * 2), cut = new Set();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, x = Math.floor(t.x + Math.cos(a) * (t.radius + 2)), z = Math.floor(t.z + Math.sin(a) * (t.radius + 2));
        const rim = g.gen.tile(x, z);
        if (!rim.settled && rim.h - floor <= tall) cut.add(x + ',' + z);
      }
      expect(cut.size, t.kind).toBeGreaterThan(0);
      expect(cut.size, t.kind).toBeLessThanOrEqual(5);
      // the stair: from the floor up over the creature's height, on dry ground, a block at a time at most
      const pit = g.territories.pitFor(t), { ux, uz } = pit;
      let last = floor;
      for (let s = t.radius - 1; s <= t.radius + pit.reach && last - floor <= tall; s += 0.5) {
        const tile = g.gen.tile(Math.floor(t.x + ux * s), Math.floor(t.z + uz * s));
        expect(tile.water, t.kind).toBeFalsy();
        expect(tile.h - last, t.kind).toBeLessThanOrEqual(1);
        last = tile.h;
      }
      expect(last - floor, t.kind).toBeGreaterThan(tall);
    }
  });

  const landTerritory = (g) => g.territories.near(0, 0, 3000).find((t) => !t.sea);

  it('announces a phone discovery outside the arena before the boss wakes, once per territory', () => {
    const g = newGame(), t = landTerritory(g);
    const id = `boss-discovery:${t.key}`;
    const discoveries = () => g.zones.history.filter((entry) => entry.id === id);

    goTo(g, t.x + t.radius + 20, t.z);
    g.territories.tick(1);
    expect(g.territories.seen.has(t.key)).toBe(false);
    expect(discoveries()).toEqual([]);

    g.zones.phoneHud = true;
    g.territories.tick(1);
    expect(g.territories.seen.has(t.key)).toBe(true);
    expect(g.territories.out(t)).toBeNull();
    expect(discoveries()).toHaveLength(1);
    expect(discoveries()[0].title).toBe(LORE[t.kind].name);

    goTo(g, t.x + t.radius + 100, t.z);
    g.territories.tick(1);
    goTo(g, t.x + t.radius + 20, t.z);
    g.territories.tick(1);
    expect(discoveries()).toHaveLength(1);
  });

  it('never brings a great creature out at random', () => {
    const g = newGame();
    for (let i = 0; i < 3000; i++) {
      const e = g.trySpawnWanderer();
      if (!e) continue;
      expect(isGreat(ENEMY_KINDS[e.kind].tier), e.kind).toBe(false);
      g.removeEnemy(e);
    }
    for (const [day, time] of [[3, 0.2], [6, 0.7], [12, 0.2]]) {
      g.day = day;
      g.time = time;
      for (let i = 0; i < 900; i++) {
        g.wanderTimer = 0;
        g.updateEnemies(1 / 30);
      }
      expect(g.enemies.filter((e) => isGreat(ENEMY_KINDS[e.kind].tier))).toEqual([]);
      for (const e of [...g.enemies]) g.removeEnemy(e);
    }
  });

  it('wakes one when the player comes near, keeps it in its territory, and resets its health when the player leaves its arena', () => {
    const g = newGame(), t = landTerritory(g);
    g.time = 0.2;
    goTo(g, t.x + t.radius + 20, t.z); // its arena grows with its size (arenaRadius), and it wakes near the edge
    g.territories.tick(1);
    expect(g.enemies.filter((e) => e.home)).toEqual([]);
    goTo(g, t.x + 20, t.z);
    g.territories.wait = 0;
    g.territories.tick(1);
    const e = g.enemies.find((x) => x.home === t.key);
    expect(e.kind).toBe(t.kind);
    expect(g.territories.seen.has(t.key)).toBe(true);
    g.territories.wait = 0;
    g.territories.tick(1);
    expect(g.enemies.filter((x) => x.home === t.key).length).toBe(1); // only the one
    // the player just outside its ground: it stays at home and does not come for them
    goTo(g, t.x + t.radius + 6, t.z);
    const health = g.player.health;
    for (let i = 0; i < 30 * 10; i++) g.updateEnemies(1 / 30);
    expect(g.player.health).toBe(health);
    expect(Math.hypot(e.x - t.x, e.z - t.z)).toBeLessThan(t.radius);
    // wounded inside the arena, then player leaves the arena: boss immediately recovers to full health
    const fullHp = ENEMY_KINDS[t.kind].hp;
    goTo(g, t.x + 10, t.z);
    e.hp = fullHp - 50;
    goTo(g, t.x + t.radius + 3, t.z);
    g.updateEnemies(1 / 30);
    expect(e.hp).toBe(fullHp);
    goTo(g, t.x + t.radius + 95, t.z);
    g.updateEnemies(1 / 30);
    expect(g.enemies.includes(e)).toBe(false);
    expect(g.territories.wounds[t.key]).toBeUndefined();
    goTo(g, t.x + 20, t.z);
    g.territories.wait = 0;
    g.territories.tick(1);
    const again = g.enemies.find((x) => x.home === t.key);
    expect(again.hp).toBe(fullHp);
    g.removeEnemy(again);
    g.startDay();
    expect(g.territories.wounds).toEqual({});
  });

  it('comes back after its days once slain, and the save remembers', () => {
    const g = newGame(), t = landTerritory(g);
    goTo(g, t.x + 20, t.z);
    g.territories.tick(1);
    const e = g.enemies.find((x) => x.home === t.key);
    g.killEnemy(e);
    expect(g.territories.slain[t.key]).toBe(g.day + RETURN_DAYS[t.tier]);
    g.territories.wait = 0;
    g.territories.tick(1);
    expect(g.enemies.some((x) => x.home === t.key)).toBe(false);
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.territories.toJSON()).toEqual(g.territories.toJSON());
    expect(new Game({ seed: 1 }).territories.toJSON()).toEqual({ seen: [], slain: {}, wounds: {} }); // an older save
    g.day += RETURN_DAYS[t.tier] - 1;
    g.startDay(); // the morning of its return
    expect(t.key in g.territories.slain).toBe(false);
    g.territories.wait = 0;
    g.territories.tick(1);
    expect(g.enemies.some((x) => x.home === t.key)).toBe(true);
  });
});

describe('the denizens of the countries', () => {
  const kinds = Object.keys(DENIZENS), level = (k) => levelOf(k, DENIZENS[k].tier);

  it('are twenty-four, from level 20 to level 970, with some in every country', () => {
    expect(kinds.length).toBe(25); // twenty, and the five dragons of the countries
    expect(Math.min(...kinds.map(level))).toBe(20);
    expect(Math.max(...kinds.map(level))).toBe(970);
    for (const biome of Object.keys(BIOMES)) expect(DENIZENS_OF[biome]?.length, biome).toBeGreaterThan(0);
    for (const k of kinds) {
      const spec = ENEMY_KINDS[k];
      expect(spec, k).toBe(DENIZENS[k]);
      expect(['unique', 'legendary', 'abomination']).toContain(spec.tier);
      expect(DENIZENS_OF[spec.biome]).toContain(k);
      expect(LORE[k].name && LORE[k].strong && LORE[k].text, k).toBeTruthy();
      expect(ENHANCEMENTS[spec.weak] && ENHANCEMENTS[spec.resist] && spec.weak !== spec.resist, k).toBeTruthy();
      expect(!!SHOTS[k], k).toBe(!!spec.ranged);
      for (const [item] of LOOT[k]) expect(ITEMS[item], `${k} drops ${item}`).toBeTruthy();
      expect(ENEMY_RIGS[k].parts.length, k).toBeGreaterThan(1); // a sculpture with moving parts
      if (spec.sea) expect(spec.biome).toBe('ocean');
    }
  });

  it('grow in might and worth with their level, along the marks the tiers already set', () => {
    const byLevel = [...kinds].sort((a, b) => level(a) - level(b));
    for (let i = 1; i < byLevel.length; i++) {
      const [a, b] = [byLevel[i - 1], byLevel[i]];
      expect(mightOf(b).hp, b).toBeGreaterThan(mightOf(a).hp);
      expect(mightOf(b).hit, b).toBeGreaterThan(mightOf(a).hit);
      expect(killXp(b, DENIZENS[b].tier), b).toBeGreaterThan(killXp(a, DENIZENS[a].tier));
    }
    expect(mightAt(60).hit).toBeCloseTo(TIER_MIGHT.unique.hit);
    expect(mightAt(150).hit).toBeCloseTo(TIER_MIGHT.legendary.hit);
    expect(mightAt(500).hp).toBeCloseTo(TIER_MIGHT.mythical.hp);
    expect(mightAt(1000).hp).toBeCloseTo(TIER_MIGHT.absolute.hp);
    expect(mightAt(980).xp).toBeCloseTo(killXp('behemoth', 'abomination'), -1);
    expect(killXp('archon', 'abomination')).toBe(Math.round(mightAt(970).xp / 10) * 10);
    expect(ENEMY_KINDS.archon.hp).toBeGreaterThan(ENEMY_KINDS.behemoth.hp * 0.9);
    expect(ENEMY_KINDS.thornback.hp).toBeLessThan(ENEMY_KINDS.glasswalker.hp);
  });

  it('roam their own country when they are Unique, and only for someone near their level', () => {
    const g = newGame(), roamers = kinds.filter((k) => !DENIZENS[k].territorial);
    // somewhere in a country where some of them roam
    let spot = null;
    for (let r = 0; r < 3000 && !spot; r += 20) {
      for (let a = 0; a < 12 && !spot; a++) {
        const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r), t = g.gen.tile(x, z);
        if (!t.water && !t.lava && roamers.some((k) => DENIZENS[k].biome === t.biome)) spot = [x + 0.5, z + 0.5];
      }
    }
    goTo(g, ...spot);
    g.progress.level = 1;
    for (let i = 0; i < 300; i++) expect(g.trySpawnDenizen()).toBe(null); // a beginner is left alone
    g.progress.level = 1000;
    const seen = [];
    for (let i = 0; i < 1500; i++) {
      const e = g.trySpawnDenizen();
      if (!e) continue;
      const t = g.gen.tile(Math.floor(e.x), Math.floor(e.z));
      expect(roamers, e.kind).toContain(e.kind);
      expect(DENIZENS[e.kind].biome, e.kind).toBe(t.biome);
      expect(Math.hypot(e.x - g.player.x, e.z - g.player.z)).toBeGreaterThanOrEqual(15);
      seen.push(e.kind);
      g.removeEnemy(e);
    }
    expect(seen.length).toBeGreaterThan(0);
    g.progress.level = 20; // the Thornback boar (50) comes for a 20, and nothing higher does
    for (let i = 0; i < 1500; i++) {
      const e = g.trySpawnDenizen();
      if (!e) continue;
      expect(level(e.kind)).toBeLessThanOrEqual(20 + ROAM_BELOW);
      g.removeEnemy(e);
    }
  });

  it('keep territories in their own country when they do not roam', () => {
    const g = newGame(), held = g.territories.near(0, 0, 6000).filter((t) => DENIZENS[t.kind]);
    expect(held.length).toBeGreaterThan(5);
    for (const t of held) {
      expect(DENIZENS[t.kind].territorial).toBe(true);
      if (t.sea) expect(DENIZENS[t.kind].sea).toBe(true);
      else expect(DENIZENS_OF[g.gen.tile(Math.floor(t.x), Math.floor(t.z)).biome]).toContain(t.kind);
    }
  });
});
