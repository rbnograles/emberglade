import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS, hitBodyOf } from '../../src/game/simulation/game.js';
import { meleeFoe } from '../../src/game/combat/melee.js';
import { LORE, isGreat, withinReach } from '../../src/game/creatures/mythics.js';
import { BOUNTY } from '../../src/game/story/quests.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { TERRITORY_RADIUS, RETURN_DAYS } from '../../src/game/creatures/territories.js';
import { isGiant, smashable } from '../../src/game/creatures/giants.js';
import {
  FIRST_DISASTER, BREAKOUT_EVERY, WARN_DAYS, BREAKOUT_FROM, CASTLE_REACH,
  VILLAGE_BREAKS, OFFSCREEN_BREAKS, REBUILD_DAYS, RAID_DAYS, raidDays, BREAKOUT_GUIDE_ID, MAX_VILLAGE_STOPS,
} from '../../src/game/creatures/disasters.js';
import { whereTo } from '../../src/game/story/guide.js';
import { DAY_SECONDS } from '../../src/game/simulation/game.js';
import { MAX_RAID_BREAKS } from '../../src/game/simulation/raids.js';

const newGame = () => {
  const g = new Game({ seed: 1, story: { met: true, done: true } });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.denizenTimer = Infinity;
  g.time = 0.2;
  return g;
};
const goTo = (g, x, z) => Object.assign(g.player, { x, z, y: g.ground(x, z), vy: 0 });
// a character of the highest level: any great creature may come for them (see withinReach)
const veteran = (g) => {
  g.progress.level = 1000;
  return g;
};
// every message to the whole world, as it is given
const heralds = (g) => {
  const told = [];
  g.on((type, d) => { if (type === 'herald') told.push(d.text); });
  return told;
};
const landTerritories = (g) => g.territories.near(0, 0, 3000).filter((t) => !t.sea);
// a territory whose breakout wrecks a village before it comes to a castle
const withVillage = (g) => {
  for (const t of landTerritories(g)) {
    const stops = g.disasters.route(t);
    if (stops?.length > 1) return { t, castle: g.disasters.settlement(stops.at(-1).key), stops };
  }
  return null;
};
// the world warned that this creature marches on this castle tonight
const warnOf = (g, t, castle) => {
  g.disasters.coming = {
    kind: t.kind, name: LORE[t.kind].name, territory: t.key, from: { x: t.x, z: t.z },
    place: castle.key, placeName: castle.name, x: castle.x + 0.5, z: castle.z + 0.5, day: g.day,
  };
};
// a land territory with dry, level ground across its middle from west to east, and a little beyond
const flatTerritory = (g) => landTerritories(g).find((t) => {
  const hs = [];
  for (let dz = -3; dz <= 3; dz++) {
    for (let dx = -12; dx <= TERRITORY_RADIUS + 4; dx++) {
      const tile = g.gen.tile(Math.floor(t.x) + dx, Math.floor(t.z) + dz);
      if (tile.water || tile.lava) return false;
      hs.push(tile.h);
    }
  }
  return Math.max(...hs) - Math.min(...hs) <= 2;
});
// nothing standing on the ground across the middle of a territory
const clearMiddle = (g, t) => {
  for (let dz = -3; dz <= 3; dz++) {
    for (let dx = -12; dx <= TERRITORY_RADIUS + 4; dx++) {
      const x = Math.floor(t.x) + dx, z = Math.floor(t.z) + dz;
      if (g.world.get(x, z)) g.world.remove(x, z, g.day, 0);
    }
  }
};
const run = (g, seconds, each = () => {}) => {
  for (let i = 0; i < seconds * 30; i++) {
    g.player.health = g.maxHealth; // the player stands and watches
    g.updateEnemies(1 / 30);
    each();
  }
};

describe('giants', () => {
  it('are every great creature on land', () => {
    for (const [kind, spec] of Object.entries(ENEMY_KINDS)) expect(isGiant(kind), kind).toBe(!spec.sea && isGreat(spec.tier));
  });

  it('walk straight through the trees in their way, knocking them down to grow back, but leave a full chest be', () => {
    const g = newGame(), t = flatTerritory(g), x = Math.floor(t.x), z = Math.floor(t.z);
    clearMiddle(g, t);
    for (let dz = -2; dz <= 2; dz++) g.world.set(x, z + dz, { t: 'tree_oak' });
    const chest = { t: 'chest', placed: true, items: [{ id: 'coin', n: 5 }] };
    g.world.set(x + 3, z + 4, chest);
    expect(smashable(chest)).toBe(false);
    expect(smashable({ t: 'tree_oak' })).toBe(true);
    const e = g.spawnEnemy(x - 5 + 0.5, z + 0.5, 'troll');
    e.home = t.key;
    goTo(g, x + 7 + 0.5, z + 0.5);
    run(g, 12);
    expect(e.x).toBeGreaterThan(x + 1); // through the trees, not round them
    expect(g.world.get(x, z)).toBe(null);
    expect(g.world.get(x + 3, z + 4)).toBe(chest);
    // one that grew there by itself falls at a single blow, and grows back on its days
    let wild = null;
    for (let dz = 6; dz < 30 && !wild; dz++) {
      for (let dx = -20; dx <= 20 && !wild; dx++) {
        const o = g.gen.object(x + dx, z + dz);
        if (o?.t.startsWith('tree') && g.world.get(x + dx, z + dz) === o) wild = { x: x + dx, z: z + dz, t: o.t };
      }
    }
    g.disasters.smash(wild.x, wild.z);
    expect(g.world.get(wild.x, wild.z)).toBe(null);
    expect(g.world.over.get(wild.x + ',' + wild.z)).toMatchObject({ t: 'empty', regrow: OBJECTS[wild.t].regrow });
  });

  it('never set foot outside their territory, even backing away from someone near its edge', () => {
    const g = newGame(), t = flatTerritory(g), x = Math.floor(t.x), z = Math.floor(t.z);
    clearMiddle(g, t);
    // one that shoots backs off from whoever comes close: here, out toward the edge of its ground
    // (its ground is the territory's own: t.radius, which grows with the size of the territory's creature)
    const e = g.spawnEnemy(x + t.radius - 1.5, z + 0.5, 'hydra');
    e.home = t.key;
    expect(isGiant('hydra')).toBe(true);
    goTo(g, x + t.radius - 3.5, z + 0.5);
    let far = 0;
    run(g, 6, () => { far = Math.max(far, Math.hypot(e.x - t.x, e.z - t.z)); });
    expect(far).toBeLessThanOrEqual(t.radius);
    expect(far).toBeGreaterThan(t.radius - 0.5); // as far as the edge, and no further
  });

  it('roam the whole of their territory while someone watches from outside it', () => {
    const g = newGame(), t = flatTerritory(g), x = Math.floor(t.x), z = Math.floor(t.z);
    clearMiddle(g, t);
    const e = g.spawnEnemy(x + 0.5, z + 0.5, 'troll');
    e.home = t.key;
    goTo(g, t.x + t.radius + 3, t.z);
    let wide = 0;
    run(g, 150, () => { wide = Math.max(wide, Math.hypot(e.x - t.x, e.z - t.z)); });
    expect(g.enemies).toContain(e); // never out of sight while the player stands by its territory
    expect(wide).toBeGreaterThan(8); // not only about the middle
    expect(wide).toBeLessThanOrEqual(t.radius);
  });
});

describe('the Low Ember breakout', () => {
  it.each(['story', 'exploration'])('waits for Act I in %s mode', (mode) => {
    const g = veteran(newGame()), t = landTerritories(g).find((x) => g.disasters.castleFor(x));
    g.story.mode = mode;
    g.story.done = false;
    goTo(g, t.x + 40, t.z);
    g.day = FIRST_DISASTER;
    g.disasters.tick(0.1);
    expect(g.disasters.coming).toBeNull();
    expect(g.disasters.current).toBeNull();
    warnOf(g, t, g.disasters.castleFor(t)); // A warning may remain in an older save.
    g.time = 0.5;
    g.sleep();
    expect(g.disasters.current).toBeNull();
  });


  it('warns the world three days ahead of a creature near the player, marching on the castle at the end of its route', () => {
    const g = veteran(newGame()), told = heralds(g), t = landTerritories(g).find((x) => g.disasters.castleFor(x));
    goTo(g, t.x + 40, t.z);
    expect(g.disasters.next).toBe(FIRST_DISASTER);
    g.day = FIRST_DISASTER - WARN_DAYS - 1;
    g.disasters.tick(0.1);
    expect(g.disasters.coming).toBe(null);
    g.day = FIRST_DISASTER - WARN_DAYS;
    g.disasters.tick(0.1);
    const c = g.disasters.coming, home = g.territories.byKey(c.territory);
    expect(c.day).toBe(FIRST_DISASTER);
    expect(home.sea).toBe(false);
    expect(Math.hypot(home.x - g.player.x, home.z - g.player.z)).toBeLessThanOrEqual(BREAKOUT_FROM);
    expect(c.place).toBe(g.disasters.route(home).at(-1).key);
    expect(g.disasters.settlement(c.place).kind).toBe('castle');
    expect(told.at(-1)).toContain(c.name);
    expect(told.at(-1)).toContain(c.placeName);
    expect(told.at(-1)).toContain('in 3 days');
    expect(g.disasters.hudLine().state).toBe('in 3d');
    // told again each morning, and nothing comes before its night
    g.startDay();
    expect(told.at(-1)).toContain('in 2 days');
    g.startDay();
    expect(told.at(-1)).toContain('tomorrow night');
    g.startDay();
    expect(told.at(-1)).toContain('tonight');
    g.time = 0.5;
    g.disasters.tick(0.1);
    expect(g.disasters.current).toBe(null);
    g.time = 0.57;
    g.disasters.tick(0.1);
    expect(g.disasters.current.territory).toBe(c.territory);
    expect(g.disasters.current.place).toBe(c.place);
    expect(told.at(-1)).toContain('broken loose');
    expect(g.disasters.next).toBe(FIRST_DISASTER + BREAKOUT_EVERY);
  });

  it('brings only a creature the player can face, and none at all to a world without hostile creatures', () => {
    const young = newGame(), t = landTerritories(young).find((x) => young.disasters.castleFor(x));
    goTo(young, t.x + 40, t.z);
    young.day = FIRST_DISASTER - WARN_DAYS;
    young.disasters.tick(0.1);
    const p = young.player, near = young.territories.near(p.x, p.z, BREAKOUT_FROM).filter((x) => !x.sea && young.disasters.castleFor(x));
    expect(withinReach(near, young.progress.level).map((x) => x.key)).toContain(young.disasters.coming.territory);
    const calm = newGame();
    calm.rules = { ...calm.rules, enemies: 0 }; // a copy: the rules object may be shared with other games
    goTo(calm, t.x + 40, t.z);
    calm.day = FIRST_DISASTER;
    calm.time = 0.6;
    calm.disasters.tick(0.1);
    expect(calm.disasters.coming).toBe(null);
    expect(calm.disasters.current).toBe(null);
  });

  it('does not come when its creature was slain before its night', () => {
    const g = veteran(newGame()), told = heralds(g), { t, castle } = withVillage(g);
    goTo(g, t.x + 5000, t.z);
    warnOf(g, t, castle);
    g.territories.slain[t.key] = g.day + RETURN_DAYS[t.tier];
    g.time = 0.6;
    g.disasters.tick(0.1);
    expect(g.disasters.current).toBe(null);
    expect(told.at(-1)).toContain(`${castle.name} is safe`);
    expect(g.disasters.next).toBe(g.day + BREAKOUT_EVERY);
  });

  it('marches on unseen, wrecking the nearest structure, then the next nearest, until a castle, and goes home', () => {
    const g = veteran(newGame()), { t, castle, stops } = withVillage(g);
    // each stop is the village or castle nearest to the one before it; the first castle is the last stop
    expect(stops.at(-1).key).toBe(castle.key);
    for (const s of stops.slice(0, -1)) expect(s.kind).toBe('village');
    expect(stops.length).toBeLessThanOrEqual(MAX_VILLAGE_STOPS + 1);
    const all = g.gen.settlementsNear(t.x, t.z, CASTLE_REACH).filter((s) => s.kind === 'village' || s.kind === 'castle');
    const done = new Set();
    let at = t;
    for (const [i, s] of stops.entries()) {
      const from = (o) => Math.hypot(o.x + 0.5 - at.x, o.z + 0.5 - at.z);
      const rest = all.filter((o) => !done.has(o.key) && (i < MAX_VILLAGE_STOPS || o.kind === 'castle'));
      expect(Math.hypot(s.x - at.x, s.z - at.z)).toBeCloseTo(Math.min(...rest.map(from)), 5);
      done.add(s.key);
      at = s;
    }
    goTo(g, t.x + 5000, t.z); // far from all of it
    warnOf(g, t, castle);
    g.time = 0.6;
    g.disasters.tick(0.1);
    const d = g.disasters.current;
    expect(d.stops).toEqual(stops);
    expect(d.quota).toBe((stops.length - 1) * VILLAGE_BREAKS + OFFSCREEN_BREAKS);
    let seconds = 0;
    while (d.stage === 'march' && seconds < d.length) {
      g.disasters.tick(1);
      seconds++;
    }
    expect(d.razed).toBeGreaterThan(0); // it trampled what lay on its road
    expect(d.stage).toBe('wreck');
    expect(d.stop).toBe(0);
    expect(g.enemies.some((e) => e.disaster)).toBe(false); // nobody there: it marched unseen
    expect(g.disasters.hudLine().what).toContain(`wrecking ${stops[0].name}`);
    for (let i = 0, stay = d.full; i < stay; i++) g.disasters.tick(1);
    expect(d.stop).toBe(1);
    expect(g.disasters.ruins.length).toBe(VILLAGE_BREAKS);
    for (const r of g.disasters.ruins) expect(Math.hypot(r.x - stops[0].x, r.z - stops[0].z)).toBeLessThan(stops[0].radius * 1.5);
    // the save remembers it on the march
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.disasters.current).toEqual(d);
    // on to the end of its way, and home
    for (let i = 0; i < 2 * d.length && g.disasters.current; i++) g.disasters.tick(1);
    expect(g.disasters.current).toBe(null);
    // its raid lasted its days, from leaving its field to its last blow on the castle
    expect(d.elapsed).toBeGreaterThanOrEqual(d.length - 2);
    expect(d.elapsed).toBeLessThanOrEqual(d.length * 1.05);
    expect(g.raids.breaks).toBe(1); // nobody stopped it: one raid not prevented
    expect(g.disasters.ruins.length).toBe(d.quota);
    expect(g.disasters.ruins.filter((r) => Math.hypot(r.x - castle.x, r.z - castle.z) < castle.radius * 1.5).length).toBe(OFFSCREEN_BREAKS);
  });

  it('seen, smashes through the castle, pays a bounty when slain, and the castle is rebuilt three days on', () => {
    const g = veteran(newGame()), { t, castle } = withVillage(g);
    goTo(g, castle.x - 2 + 0.5, castle.z + 11 + 0.5); // in the citadel yard
    warnOf(g, t, castle);
    g.time = 0.6;
    const d = g.disasters.start();
    // as if it had marched there: inside the castle, well away from the player
    Object.assign(d, { stop: d.stops.length - 1, x: castle.x + 0.5 + 30, z: castle.z + 0.5 + 25 });
    g.disasters.tick(0.1);
    const e = g.enemies.find((x) => x.disaster);
    expect(e.kind).toBe(t.kind);
    for (let i = 0; i < 10 * 180 && !g.disasters.ruins.length; i++) {
      g.player.health = g.maxHealth;
      g.updateEnemies(1 / 10);
      g.disasters.tick(1 / 10);
    }
    expect(d.broken).toBeGreaterThan(0);
    expect(g.disasters.ruins.length).toBe(d.broken);
    const ruin = g.disasters.ruins[0];
    expect(g.gen.settledCell(ruin.x, ruin.z).obj).toBeTruthy(); // a piece of the castle
    expect(g.world.get(ruin.x, ruin.z)).toBe(null); // and it is down
    // slain by the player: the castle is saved, the bounty paid, the territory empty for its days
    const coins = g.inv.count('coin');
    g.killEnemy(e);
    expect(g.disasters.current).toBe(null);
    expect(g.inv.count('coin') - coins).toBeGreaterThanOrEqual(BOUNTY[ENEMY_KINDS[e.kind].tier][0]);
    expect(g.territories.slain[d.territory]).toBe(g.day + RETURN_DAYS[ENEMY_KINDS[e.kind].tier]);
    expect(g.disasters.next).toBe(g.day + BREAKOUT_EVERY);
    // three mornings later the castle stands again
    for (let i = 0; i < REBUILD_DAYS; i++) g.startDay('sleep');
    expect(g.world.get(ruin.x, ruin.z)?.t).toBe(g.gen.settledCell(ruin.x, ruin.z).obj.t);
    expect(g.disasters.ruins).toEqual([]);
  });

  it('goes on past dawn and through the nights slept, ends when its days are up, and rebuilds all but what the player has built over', () => {
    const g = veteran(newGame()), { t, castle } = withVillage(g);
    goTo(g, t.x + 5000, t.z);
    warnOf(g, t, castle);
    g.time = 0.6;
    g.disasters.tick(1);
    const d = g.disasters.current;
    expect(d.days).toBe(raidDays(t.kind));
    g.startDay(); // the natural dawn
    expect(g.disasters.current).toBe(d);
    let nights = 0;
    while (g.disasters.current && nights < 20) {
      g.startDay('sleep');
      nights++;
    }
    expect(nights).toBeGreaterThanOrEqual(d.days - 1); // a night's sleep no longer ends it
    expect(nights).toBeLessThanOrEqual(d.days + 1);
    expect(g.disasters.current).toBe(null);
    expect(d.broken).toBe(d.quota); // a village it wrecked early on may already be rebuilt by the end of its days
    expect(g.disasters.ruins.length).toBeGreaterThan(0);
    const [mine, ...rest] = g.disasters.ruins;
    g.world.set(mine.x, mine.z, { t: 'wood_wall', placed: true });
    for (let i = 0; i < REBUILD_DAYS; i++) g.startDay('sleep');
    expect(g.world.get(mine.x, mine.z).t).toBe('wood_wall');
    for (const r of rest) expect(g.world.get(r.x, r.z)?.t).toBe(g.gen.settledCell(r.x, r.z).obj.t);
  });

  it('lasts three days, and a day more for each great tier', () => {
    const kinds = Object.keys(ENEMY_KINDS).filter(isGiant);
    for (const k of kinds) expect(raidDays(k)).toBe(RAID_DAYS + { legendary: 1, mythical: 2, abomination: 2, absolute: 3 }[ENEMY_KINDS[k].tier]);
    const g = veteran(newGame()), { t, castle } = withVillage(g);
    goTo(g, t.x + 5000, t.z);
    warnOf(g, t, castle);
    g.time = 0.6;
    const d = g.disasters.start();
    expect(d.length).toBe(raidDays(t.kind) * DAY_SECONDS * g.rules.dayLength);
  });

  it('is told of by villagers, with where it is, where it goes and what lies in its path', () => {
    const g = veteran(newGame()), { t, castle, stops } = withVillage(g);
    const v = { home: { x: stops[0].x, z: stops[0].z }, village: stops[0].name, place: stops[0].key };
    expect(g.disasters.rumour(v)).toBe(null);
    warnOf(g, t, castle);
    g.disasters.coming.stops = stops;
    let heard = g.disasters.rumour(v);
    expect(heard).toContain(castle.name);
    expect(heard).toMatch(/tiles to the (north|south|east|west)/);
    expect(heard).toContain('We are in its path');
    expect(g.disasters.hudLine().what).toContain(`${MAX_RAID_BREAKS} unprevented`);
    g.time = 0.6;
    g.disasters.start();
    heard = g.disasters.rumour(v);
    expect(heard).toContain(`making for ${stops[0].name}`);
    expect(heard).toMatch(/rampage \d+ more day/);
    expect(g.disasters.hudLine().state).toMatch(/\d+d left/);
  });

  it('keeps the wounds the player gave its boss, and where it stood, through a save made mid-fight', () => {
    const g = veteran(newGame()), { t, castle } = withVillage(g);
    warnOf(g, t, castle);
    g.time = 0.6;
    const d = g.disasters.start();
    goTo(g, d.x + 20, d.z);
    g.disasters.tick(0.1);
    const e = g.enemies.find((x) => x.disaster);
    g.woundEnemy(e, e.hp * 0.3, null, 0, 0, 0, 0);
    const hp = e.hp, dealt = d.dealt;
    expect(dealt).toBeGreaterThan(0);
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    const again = copy.disasters.current;
    expect(again.hp).toBeCloseTo(hp);
    expect(again.dealt).toBeCloseTo(dealt);
    expect(Math.hypot(again.x - e.x, again.z - e.z)).toBeLessThan(0.01);
    // back in sight, it is as wounded as it was
    copy.disasters.tick(0.1);
    expect(copy.enemies.find((x) => x.disaster).hp).toBeCloseTo(hp);
    const bar = copy.disasters.bossBar();
    expect(bar).toMatchObject({ name: d.name, near: true, max: ENEMY_KINDS[d.kind].hp });
    expect(bar.hp).toBeCloseTo(hp);
    expect(bar.share).toBeCloseTo(dealt / ENEMY_KINDS[d.kind].hp);
  });

  it('can be struck anywhere on its body: legs, wings, head and tail, not only its middle', () => {
    const g = veteran(newGame()), t = flatTerritory(g);
    const e = g.spawnEnemy(t.x, t.z, t.kind);
    const body = hitBodyOf(t.kind), size = ENEMY_KINDS[t.kind].size;
    expect(body.r).toBeGreaterThanOrEqual(1.1 * size);
    expect(body.h).toBeGreaterThanOrEqual(2 * size);
    // an arrow or a spell that meets the edge of its body, high up, lands
    const b = g.arrowTargets().find((x) => x.enemy === e);
    expect(b.r).toBe(body.r);
    // a blow from beside its outstretched side, well away from its middle
    goTo(g, e.x + body.r + 1.5, e.z);
    g.player.y = e.y;
    expect(meleeFoe(g, null, Math.PI * 1.5)).toBe(e);
    // standing up on its back
    goTo(g, e.x + 1, e.z);
    g.player.y = e.y + body.h - 0.5;
    expect(meleeFoe(g, null, 0)).toBe(e);
    // but not from far off
    goTo(g, e.x + body.r + 6, e.z);
    g.player.y = e.y;
    expect(meleeFoe(g, null, Math.PI * 1.5)).toBe(null);
  });

  it('lets an older save\'s disaster go, and keeps its day', () => {
    const save = JSON.parse(JSON.stringify(newGame().serialize()));
    save.disasters = {
      next: 12, ruins: [],
      current: { place: '1,1', placeName: 'Old Keep', name: 'Troll', kind: 'troll', territory: '0,1', x: 0, z: 0, from: { x: 0, z: 0 }, hp: 10, broken: 0 },
    };
    const old = new Game(save);
    expect(old.disasters.current).toBe(null);
    expect(old.disasters.coming).toBe(null);
    expect(old.disasters.next).toBe(12);
  });

  it('keeps a persistent Creature Breakout big-quest row between months and tracks stopped breakouts across saves', () => {
    const g = veteran(newGame());
    // Day 1: dormant countdown before first breakout
    expect(g.disasters.hudLine()).toMatchObject({
      who: 'Creature Breakout',
      state: `in ${FIRST_DISASTER - 1}d`,
      danger: false,
      trackable: false,
    });
    expect(g.disasters.hudLine().what).toContain(`0/${MAX_RAID_BREAKS} unprevented`);
    expect(whereTo(g, { id: BREAKOUT_GUIDE_ID }).note).toContain(`Every ${BREAKOUT_EVERY} days`);

    // Day 51 after a Day 30 breakout: still shows countdown to Day 60
    g.day = 51;
    g.disasters.next = 60;
    expect(g.disasters.hudLine()).toMatchObject({
      who: 'Creature Breakout',
      state: 'in 9d',
      danger: false,
    });

    // Stopping a breakout increments stopped count and persists through save/load
    const { t, castle } = withVillage(g);
    warnOf(g, t, castle);
    g.time = 0.6;
    const d = g.disasters.start();
    goTo(g, d.x + 15, d.z);
    g.disasters.tick(0.1);
    g.killEnemy(g.enemies.find((x) => x.disaster));
    expect(g.disasters.stopped).toBe(1);
    expect(g.disasters.hudLine().who).toBe('Creature Breakout · 1 stopped');

    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.disasters.stopped).toBe(1);
    expect(copy.disasters.hudLine().who).toBe('Creature Breakout · 1 stopped');

    // Peaceful / crumbled worlds hide the breakout row
    const calm = newGame();
    calm.rules = { ...calm.rules, enemies: 0 };
    expect(calm.disasters.hudLine()).toBe(null);
  });

  it('tracks warned and active breakouts through Guide and clears once the breakout ends', () => {
    const g = veteran(newGame()), { t, castle } = withVillage(g);
    goTo(g, t.x + 300, t.z);
    warnOf(g, t, castle);
    expect(g.disasters.hudLine()).toMatchObject({ danger: true, trackable: true });

    const spot = g.guide.follow({ id: BREAKOUT_GUIDE_ID });
    expect(g.guide.id).toBe(BREAKOUT_GUIDE_ID);
    expect(spot.x).toBe(t.x);
    expect(spot.z).toBe(t.z);

    // Starts marching: guide updates to the creature's moving position
    g.time = 0.6;
    const d = g.disasters.start();
    d.x += 25;
    g.guide.tick(1.1);
    expect(g.guide.spot.x).toBe(d.x);

    // Ends: guide stops automatically
    g.disasters.finish();
    g.guide.tick(1.1);
    expect(g.guide.id).toBe(null);
    expect(g.guide.spot).toBe(null);
  });

  it('starts a breakout due tonight when sleeping in early evening before dusk', () => {
    const g = veteran(newGame()), { t, castle } = withVillage(g);
    goTo(g, t.x + 5000, t.z);
    warnOf(g, t, castle);
    g.time = 0.52; // evening (sleep allowed >= 0.5), before DUSK (0.56)
    expect(g.sleep()).toBe(true);
    expect(g.disasters.coming).toBe(null);
    expect(g.disasters.current).not.toBe(null);
    expect(g.disasters.current.elapsed).toBeGreaterThan(0);
    expect(g.disasters.next).toBe(g.day - 1 + BREAKOUT_EVERY);
  });
});
