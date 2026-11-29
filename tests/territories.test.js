import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS } from '../src/game/game.js';
import { MYTHICS_OF, isGreat } from '../src/game/mythics.js';
import { TERRITORY_RADIUS, RETURN_DAYS } from '../src/game/territories.js';
import { FIRST_DISASTER, OFFSCREEN_BREAKS, REBUILD_DAYS } from '../src/game/disasters.js';
import { BOUNTY } from '../src/game/quests.js';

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
    expect(list.length).toBeGreaterThan(40);
    expect(b.territories.near(0, 0, 3000)).toEqual(list);
    for (const t of list) {
      expect(isGreat(t.tier), t.kind).toBe(true);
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

  const landTerritory = (g) => g.territories.near(0, 0, 3000).find((t) => !t.sea);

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

  it('wakes one when the player comes near, keeps it in its territory, and remembers its wounds until dawn', () => {
    const g = newGame(), t = landTerritory(g);
    g.time = 0.2;
    goTo(g, t.x + 45, t.z);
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
    goTo(g, t.x + TERRITORY_RADIUS + 6, t.z);
    const health = g.player.health;
    for (let i = 0; i < 30 * 10; i++) g.updateEnemies(1 / 30);
    expect(g.player.health).toBe(health);
    expect(Math.hypot(e.x - t.x, e.z - t.z)).toBeLessThan(TERRITORY_RADIUS);
    // wounded and left behind: it keeps its wounds until dawn
    e.hp -= 50;
    const left = e.hp;
    goTo(g, t.x + 120, t.z);
    g.updateEnemies(1 / 30);
    expect(g.enemies.includes(e)).toBe(false);
    expect(g.territories.wounds[t.key]).toBe(left);
    goTo(g, t.x + 20, t.z);
    g.territories.wait = 0;
    g.territories.tick(1);
    const again = g.enemies.find((x) => x.home === t.key);
    expect(again.hp).toBe(left);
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

describe('disasters', () => {
  const castleOf = (g) => g.gen.settlementsNear(0, 0, 4000).find((s) => s.kind === 'castle' && g.territories.near(s.x, s.z, 600).some((t) => !t.sea));
  // stand in the castle yard: the castle is then the nearest place to the player
  const inYard = (g, st) => goTo(g, st.x - 2 + 0.5, st.z + 11 + 0.5);
  // a character of the highest level: any great creature may come for them (see withinReach)
  const veteran = (g) => {
    g.progress.level = 1000;
    return g;
  };

  it('brings a creature within reach of the player\'s level, the nearest of those', () => {
    const young = newGame(), old = veteran(newGame()), st = castleOf(young);
    for (const g of [young, old]) {
      inYard(g, st);
      g.day = FIRST_DISASTER;
      g.time = 0.6;
      g.disasters.start();
    }
    const near = old.territories.near(st.x, st.z, 600).filter((t) => !t.sea).sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z));
    expect(old.disasters.current.kind).toBe(near[0].kind); // the nearest of all, the Unmade Titan here
    expect(near[0].tier).toBe('absolute');
    expect(young.disasters.current.kind).not.toBe('titan'); // too far above a level-1 character
    expect(ENEMY_KINDS[young.disasters.current.kind].tier).toBe('mythical');
  });

  it('comes on its day at dusk, at the castle nearest the player, and not before', () => {
    const g = veteran(newGame()), st = castleOf(g);
    expect(g.disasters.next).toBe(FIRST_DISASTER);
    inYard(g, st);
    g.day = FIRST_DISASTER - 1;
    g.time = 0.6;
    g.disasters.tick(0.1);
    expect(g.disasters.current).toBe(null);
    g.day = FIRST_DISASTER;
    g.time = 0.5;
    g.disasters.tick(0.1);
    expect(g.disasters.current).toBe(null);
    g.time = 0.57;
    g.disasters.tick(0.1);
    const d = g.disasters.current;
    expect(d.place).toBe(st.key);
    const t = g.territories.byKey(d.territory);
    expect(t.kind).toBe(d.kind);
    expect(t.sea).toBe(false);
    // the player is there, so it comes
    g.disasters.tick(0.1);
    const e = g.enemies.find((x) => x.disaster);
    expect(e.kind).toBe(d.kind);
    // with no hostile creatures in the world, none ever comes
    const calm = newGame();
    calm.rules = { ...calm.rules, enemies: 0 }; // a copy: the rules object may be shared with other games
    inYard(calm, st);
    calm.day = 9;
    calm.time = 0.6;
    calm.disasters.tick(0.1);
    expect(calm.disasters.current).toBe(null);
  });

  it('smashes through the walls, pays a bounty when slain, and the walls are rebuilt three days on', () => {
    const g = veteran(newGame()), st = castleOf(g);
    inYard(g, st);
    g.day = FIRST_DISASTER;
    g.time = 0.6;
    const d = g.disasters.start();
    g.disasters.tick(0.1);
    const e = g.enemies.find((x) => x.disaster);
    for (let i = 0; i < 10 * 180 && !g.disasters.ruins.length; i++) {
      g.player.health = g.maxHealth; // the player stands and watches
      g.updateEnemies(1 / 10);
      g.disasters.tick(1 / 10);
    }
    expect(d.broken).toBeGreaterThan(0);
    expect(g.disasters.ruins.length).toBe(d.broken);
    const ruin = g.disasters.ruins[0];
    expect(g.gen.settledCell(ruin.x, ruin.z).obj).toBeTruthy(); // a piece of the castle
    expect(g.world.get(ruin.x, ruin.z)).toBe(null); // and it is down
    // slain by the player: the place is saved, the bounty paid, the territory empty for its days
    const coins = g.inv.count('coin');
    g.killEnemy(e);
    expect(g.disasters.current).toBe(null);
    expect(g.inv.count('coin') - coins).toBeGreaterThanOrEqual(BOUNTY[ENEMY_KINDS[e.kind].tier][0]);
    expect(g.territories.slain[d.territory]).toBe(g.day + RETURN_DAYS[ENEMY_KINDS[e.kind].tier]);
    expect(g.disasters.next).toBeGreaterThanOrEqual(g.day + 5);
    expect(g.disasters.next).toBeLessThanOrEqual(g.day + 7);
    // three mornings later the castle stands again
    for (let i = 0; i < REBUILD_DAYS; i++) g.startDay('sleep');
    expect(g.world.get(ruin.x, ruin.z)?.t).toBe(g.gen.settledCell(ruin.x, ruin.z).obj.t);
    expect(g.disasters.ruins).toEqual([]);
  });

  it('wrecks the place by dawn if nobody comes, and rebuilds all but what the player has built over', () => {
    const g = veteran(newGame()), st = castleOf(g);
    inYard(g, st);
    g.day = FIRST_DISASTER;
    g.time = 0.6;
    const d = g.disasters.start();
    goTo(g, st.x + 200, st.z); // and away
    g.disasters.tick(0.1);
    expect(g.enemies.some((x) => x.disaster)).toBe(false);
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.disasters.current).toEqual(d);
    g.startDay('sleep');
    expect(g.disasters.current).toBe(null);
    expect(g.disasters.ruins.length).toBe(OFFSCREEN_BREAKS);
    const [mine, ...rest] = g.disasters.ruins;
    g.world.set(mine.x, mine.z, { t: 'wood_wall', placed: true });
    for (let i = 0; i < REBUILD_DAYS; i++) g.startDay('sleep');
    expect(g.world.get(mine.x, mine.z).t).toBe('wood_wall');
    for (const r of rest) expect(g.world.get(r.x, r.z)?.t).toBe(g.gen.settledCell(r.x, r.z).obj.t);
  });
});
