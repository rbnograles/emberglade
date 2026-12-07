import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { villagersOf } from '../../src/game/settlements/villagers.js';
import { RANKS, SOLDIER_MAX, GARRISON_MAX, rankLevel, soldierHealth, soldierHit, soldierXp } from '../../src/game/settlements/garrison.js';
import { CALM_PER_STAR, FINE_PER_STAR, TOWERS_AT, MAX_HEAT } from '../../src/game/settlements/law.js';
import { OFFSCREEN_BREAKS, CASTLE_STAY, STOOD_GUARD, KING_GOLD } from '../../src/game/creatures/disasters.js';
import { LORE } from '../../src/game/creatures/mythics.js';
import { ENEMY_KINDS } from '../../src/game/simulation/game.js';
import { BOUNTY } from '../../src/game/story/quests.js';
import { villagerTip, creatureTip } from '../../src/ui/hud/creature-tip.js';

const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = Infinity;
  g.time = 0.2; // midday
  return g;
};
const goTo = (g, x, z) => Object.assign(g.player, { x, z, y: g.ground(x, z), vy: 0 });
const castlesOf = (g) => g.gen.settlementsNear(0, 0, 4000).filter((s) => s.kind === 'castle');
const castleOf = (g) => castlesOf(g).find((s) => g.territories.near(s.x, s.z, 600).some((t) => !t.sea));
// stand in the citadel yard: the garrison is about you
const inYard = (g, st) => {
  goTo(g, st.x + 0.5, st.z + 6.5);
  g.villagers.scan = 0; // look about now, not in a second's time
  g.villagers.tick(0.1);
};
// break one piece of the citadel's curtain wall
const breakWall = (g, st, dx = 5) => {
  for (let i = 0; i < 6 && g.world.get(st.x + dx, st.z - 13); i++) g.primary(st.x + dx, st.z - 13, null, 0);
};

describe('a castle garrison', () => {
  it('awards twice the same-level soldier XP for a king', () => {
    expect(soldierXp('soldier', 200)).toBe(4808);
    expect(soldierXp('king', 200)).toBe(9616);
  });

  it('caps soldiers at level 100, and the elite, knights and king at 300, the king above them all', () => {
    const g = newGame(), castles = castlesOf(g);
    expect(castles.length).toBeGreaterThan(5);
    const kings = [];
    for (const st of castles) {
      const people = villagersOf(st, g.seed), king = people.filter((v) => v.rank === 'king');
      expect(king.length).toBe(1);
      kings.push(king[0].lv);
        for (const v of people.filter((x) => x.rank)) {
          expect(v.lv).toBeGreaterThanOrEqual(1);
        expect(v.lv).toBeLessThanOrEqual(v.rank === 'soldier' ? SOLDIER_MAX : GARRISON_MAX);
        expect(v.lv).toBeLessThanOrEqual(king[0].lv);
        expect(v.hp).toBe(v.maxHp);
        expect(v.castle).toBe(st.key);
      }
      for (const v of people.filter((x) => x.archer)) expect(v.rank).toBe('soldier');
    }
    expect(new Set(kings).size).toBeGreaterThan(1); // castles differ
    // the bands at their ends
    expect(rankLevel('soldier', 1, 1)).toBe(SOLDIER_MAX);
    expect(rankLevel('king', 1, 1)).toBe(GARRISON_MAX);
    expect(rankLevel('soldier', 0, 0)).toBe(RANKS.soldier.band[0]);
    // rank and level both count
    expect(soldierHealth('knight', 150)).toBeGreaterThan(soldierHealth('soldier', 150));
    expect(soldierHit('king', 300)).toBeGreaterThan(soldierHit('soldier', 100));
    expect(soldierHealth('soldier', 100)).toBeGreaterThan(soldierHealth('soldier', 10));
  });

  it('makes the castles near where the player woke weaker than those far off', () => {
    const g = newGame(), st = castlesOf(g)[0];
    const near = villagersOf(st, g.seed, { x: st.x, z: st.z }), far = villagersOf(st, g.seed, { x: st.x + 5000, z: st.z });
    const king = (people) => people.find((v) => v.rank === 'king').lv;
    expect(king(near)).toBeLessThan(king(far));
    expect(Math.max(...near.filter((v) => v.rank === 'soldier').map((v) => v.lv))).toBeLessThan(40);
    expect(Math.min(...far.filter((v) => v.rank === 'soldier').map((v) => v.lv))).toBeGreaterThan(70);
  });

  it('keeps village militia at low levels, and ordinary villagers unranked', () => {
    const g = newGame(), village = g.gen.settlementsNear(0, 0, 4000).find((s) => s.kind === 'village');
    const people = villagersOf(village, g.seed);
    for (const v of people.filter((x) => x.guard)) {
      expect(v.rank).toBe('militia');
      expect(v.lv).toBeLessThanOrEqual(RANKS.militia.band[1]);
    }
    for (const v of people.filter((x) => !x.guard)) expect(v.rank).toBeFalsy();
  });
});

describe('breaking a castle', () => {
  it('warns on the first blow, and puts the player on its wanted list when a piece comes down', () => {
    const g = newGame(), st = castleOf(g);
    inYard(g, st);
    const toasts = [];
    g.on((type, d) => { if (type === 'toast') toasts.push(d.text); });
    g.primary(st.x + 5, st.z - 13, null, 0);
    expect(g.law.heat(st.key)).toBe(0);
    expect(toasts.some((t) => t.includes('watching'))).toBe(true);
    breakWall(g, st);
    expect(g.world.get(st.x + 5, st.z - 13)).toBe(null);
    expect(g.law.heat(st.key)).toBe(1);
    breakWall(g, st, 6);
    expect(g.law.heat(st.key)).toBe(2);
    // a wall the player built on the open yard is theirs to take down
    const yard = [st.x + 2, st.z + 6];
    expect(g.gen.settledCell(...yard)?.obj).toBeFalsy();
    g.world.set(...yard, { t: 'stone_wall', placed: true });
    for (let i = 0; i < 6 && g.world.get(...yard); i++) g.primary(...yard, null, 0);
    expect(g.world.get(...yard)).toBe(null);
    expect(g.law.heat(st.key)).toBe(2);
    // and it is kept with the save
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.law.heat(st.key)).toBe(2);
  });

  it('sends the soldiers after the player, more of them the more stars, and they strike', () => {
    const g = newGame(), st = castleOf(g);
    inYard(g, st);
    g.law.offend(st, 1);
    const hostile = () => g.villagers.list.filter((v) => g.law.hostile(v));
    expect(hostile().length).toBeGreaterThan(0);
    expect(hostile().every((v) => v.rank === 'soldier')).toBe(true);
    g.law.offend(st, 3);
    expect(hostile().some((v) => v.rank === 'king')).toBe(true);
    const health = g.player.health = g.maxHealth;
    for (let i = 0; i < 100 && g.player.health === health; i++) g.villagers.tick(0.1);
    expect(g.player.health).toBeLessThan(health);
    expect(g.villagers.list.some((v) => v.chase)).toBe(true);
  });

  it('lets the player fight back, and a beaten soldier is worth experience and another star', () => {
    const g = newGame(), st = castleOf(g);
    inYard(g, st);
    expect(g.arrowTargets().some((b) => b.soldier)).toBe(false); // nobody to fight while at peace
    g.law.offend(st, 1);
    const body = g.arrowTargets().find((b) => b.soldier);
    expect(body).toBeTruthy();
    const v = body.soldier, xp = g.progress.xp + g.progress.level * 1e9;
    g.woundSoldier(v, v.hp / 2);
    expect(g.villagers.list.includes(v)).toBe(true);
    g.woundSoldier(v, v.maxHp * 10);
    expect(g.villagers.list.includes(v)).toBe(false);
    expect(g.progress.xp + g.progress.level * 1e9).toBeGreaterThan(xp);
    expect(g.law.heat(st.key)).toBe(2);
    // back in the morning, mended
    g.startDay('sleep');
    g.time = 0.2;
    g.villagers.tick(1.1);
    const back = g.villagers.list.find((x) => x.id === v.id);
    expect(back?.hp).toBe(v.maxHp);
  });

  it('forgets the player one star at a time once out of sight, or for a fine', () => {
    const g = newGame(), st = castleOf(g);
    g.law.offend(st, 2);
    goTo(g, st.x + 400, st.z);
    g.villagers.tick(1.1);
    for (let t = 0; t < CALM_PER_STAR + 1; t++) g.law.tick(1);
    expect(g.law.heat(st.key)).toBe(1);
    for (let t = 0; t < CALM_PER_STAR + 1; t++) g.law.tick(1);
    expect(g.law.heat(st.key)).toBe(0);
    // the fine: stars times the price, paid to any of its soldiers
    g.law.offend(st, MAX_HEAT + 2);
    expect(g.law.heat(st.key)).toBe(MAX_HEAT);
    inYard(g, st);
    const v = g.villagers.list.find((x) => x.castle === st.key);
    expect(g.law.surrender(v)).toBe(false); // no coins
    g.inv.add('coin', FINE_PER_STAR * MAX_HEAT);
    expect(g.law.surrender(v)).toBe(true);
    expect(g.inv.count('coin')).toBe(0);
    expect(g.law.heat(st.key)).toBe(0);
  });

  it('takes the fine from a player knocked out in sight of its soldiers, and lets the matter rest', () => {
    const g = newGame(), st = castleOf(g);
    inYard(g, st);
    g.law.offend(st, 3);
    g.inv.add('coin', 50);
    g.player.health = g.maxHealth;
    for (let i = 0; i < 600 && g.law.heat(st.key); i++) {
      g.villagers.tick(0.1);
      if (g.player.health <= 0) g.faint();
    }
    expect(g.law.heat(st.key)).toBe(0);
    expect(g.inv.count('coin')).toBe(0); // all of it, being less than the fine
  });

  it('turns the towers on a player it wants badly enough, with shots a moving player can dodge', () => {
    const g = newGame();
    // Stand in the open ward just inside reach of an outer bastion tower, where that tower sees you (on a
    // castle up a hill the ward right under a tower may lie behind its walls: try the castles' towers in turn)
    let st = null, sx = 0, sz = 0;
    search: for (const c of castlesOf(g)) {
      const cx = c.x + c.court.dx, cz = c.z + c.court.dz;
      for (const [tdx, tdz] of c.court.outerTowers) {
        const tx = cx + Math.round(tdx * 0.85), tz = cz + Math.round(tdz * 0.85);
        for (let r = 0; r <= 12; r++) {
          for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
            const x = tx + dx, z = tz + dz;
            if (g.world.get(x, z) || Math.hypot(x - (cx + tdx), z - (cz + tdz)) >= 26) continue;
            goTo(g, x + 0.5, z + 0.5);
            g.refreshDefences();
            const w = [...g.defences.values()].find((d) => d.castle === c.key && Math.hypot(d.x - g.player.x, d.z - g.player.z) < 26);
            if (w && g.clearShot({ x: w.x, y: w.y + 0.3, z: w.z })) { st = c; sx = x; sz = z; break search; }
          }
        }
      }
    }
    expect(st).toBeTruthy();
    goTo(g, sx + 0.5, sz + 0.5);
    expect(g.world.get(sx, sz)).toBe(null);
    const shoot = () => {
      let n = 0;
      for (let i = 0; i < 200; i++) {
        g.updateDefences(0.05);
        n += g.bolts.filter((b) => b.free).length;
      }
      return n;
    };
    g.law.offend(st, TOWERS_AT - 1);
    expect(shoot()).toBe(0);
    g.law.offend(st, 1);
    const health = g.player.health = g.maxHealth;
    expect(shoot()).toBeGreaterThan(0);
    expect(g.player.health).toBeLessThan(health);
  });
});

describe('defending a castle from a breakout', () => {
  const veteran = (g) => {
    g.progress.level = 1000;
    return g;
  };
  // the creature of a territory near the castle has broken loose and marched there: it is in the
  // castle, and the player is in the citadel yard
  const begin = (g, st) => {
    goTo(g, st.x - 2 + 0.5, st.z + 11 + 0.5);
    const t = g.territories.near(st.x, st.z, 600).find((x) => !x.sea);
    g.disasters.coming = {
      kind: t.kind, name: LORE[t.kind].name, territory: t.key, from: { x: t.x, z: t.z },
      place: st.key, placeName: st.name, x: st.x + 0.5, z: st.z + 0.5, day: g.day,
    };
    g.time = 0.6;
    const d = g.disasters.start();
    Object.assign(d, { stop: d.stops.length - 1, x: st.x + 0.5 - 2, z: st.z + 0.5 + 19 });
    g.disasters.tick(0.1);
    return { d, e: g.enemies.find((x) => x.disaster) };
  };

  it('pays the player their share when the defenders finish it, and the castle forgives them', () => {
    const g = veteran(newGame()), st = castleOf(g);
    g.law.offend(st, 2);
    const { d, e } = begin(g, st);
    expect(d.place).toBe(st.key);
    // two fifths of it, a blow at a time: no one blow takes more than its ceiling (bossfight.js)
    for (let i = 0; i < 40 && d.dealt < ENEMY_KINDS[e.kind].hp * 0.4; i++) g.woundEnemy(e, e.hp * 0.4, null, 0, 0, 0, 0);
    expect(d.dealt).toBeGreaterThan(0);
    const coins = g.inv.count('coin'), [bounty] = BOUNTY[ENEMY_KINDS[e.kind].tier];
    e.hp = 0;
    g.removeEnemy(e); // brought down by the towers and the guards
    expect(g.disasters.current).toBe(null);
    expect(g.inv.count('coin') - coins).toBeGreaterThanOrEqual(Math.round(bounty * 0.4));
    expect(g.inv.count('gold_bar')).toBe(KING_GOLD[ENEMY_KINDS[e.kind].tier]);
    expect(g.law.heat(st.key)).toBe(0);
  });

  it('thanks whoever stood guard, and nobody who stayed away', () => {
    const watched = veteran(newGame()), alone = veteran(newGame()), st = castleOf(watched);
    // the player stood guard until its time at the castle was up, and it went home
    const a = begin(watched, st);
    Object.assign(a.d, { stood: STOOD_GUARD, stay: 0.05 });
    const coins = watched.inv.count('coin');
    watched.disasters.tick(0.1);
    expect(watched.disasters.current).toBe(null);
    expect(watched.inv.count('coin')).toBeGreaterThan(coins);
    // nobody came: the castle loses its share, and nobody is paid
    const b = begin(alone, st);
    alone.removeEnemy(b.e);
    alone.player.x += 400;
    const before = alone.inv.count('coin');
    for (let n = 0; n < 10 && alone.disasters.current; n++) alone.startDay('sleep'); // it goes on until its days are up
    expect(alone.inv.count('coin')).toBe(before);
    expect(alone.disasters.ruins.length).toBe(OFFSCREEN_BREAKS);
  });

  it('costs the castle only what nobody saw it break', () => {
    const g = veteran(newGame()), st = castleOf(g), { d, e } = begin(g, st);
    // it has stood at the castle half its time with the player there, and broken nothing
    g.removeEnemy(e);
    goTo(g, st.x + 400, st.z);
    Object.assign(d, { stage: 'wreck', stay: 0.5, full: CASTLE_STAY, unseen: CASTLE_STAY / 2 - 0.5, here: 0 });
    g.disasters.tick(1);
    expect(g.disasters.current).toBe(null); // the castle was the end of its way: it has gone home
    expect(g.disasters.ruins.length).toBe(OFFSCREEN_BREAKS / 2);
  });
});

describe('hover cards for villagers', () => {
  it('shows rank, level and health for the garrison, and trade for the villagers', () => {
    const g = newGame(), st = castleOf(g);
    inYard(g, st);
    const king = g.villagers.list.find((v) => v.rank === 'king');
    const tip = creatureTip({ kind: 'villager', entity: king }, g);
    expect(tip.name).toBe(king.name);
    expect(tip.kind).toContain('King');
    expect(tip.kind).toContain(`Lv ${king.lv}`);
    expect(tip.stats.find(([k]) => k === 'Level')[1]).toBe(String(king.lv));
    expect(tip.badge.text).toBe('King');
    g.law.offend(st, 4);
    expect(villagerTip(king, g).badge.text).toBe('Hostile');
    expect(villagerTip(king, g).traits.some((t) => t.label === 'Wanted')).toBe(true);
    const village = g.gen.settlementsNear(0, 0, 4000).find((s) => s.kind === 'village');
    const trader = villagersOf(village, g.seed).find((v) => !v.guard);
    const card = villagerTip(trader, g);
    expect(card.traits.map((t) => t.label)).toEqual(['Sells', 'Buys']);
    expect(card.badge.text).toBe('Villager');
  });

  it('tells what the guild master, the Elder and each trader have for the player', () => {
    const g = newGame(), st = castleOf(g);
    inYard(g, st);
    const master = villagerTip(g.villagers.list.find((v) => v.role === 'guildmaster'), g);
    expect(master.badge.text).toBe('Guild master');
    expect(master.traits.map((t) => t.label)).not.toContain('Sells');
    expect(master.stats).toContainEqual(['Your rank', g.guild.rank]);
    expect(master.note).toMatch(/Press F to talk/);

    const village = g.gen.settlementsNear(0, 0, 4000).find((s) => s.kind === 'village');
    const folk = villagersOf(village, g.seed);
    const elder = folk.find((v) => v.role === 'elder');
    const told = villagerTip(elder, g, (v) => 'face:' + v.id);
    expect(told.badge.text).toBe('Elder');
    expect(told.icon).toBe('face:' + elder.id);
    expect(told.stats).toContainEqual(['Story', 'Has a story for you']);
    expect(told.traits).toEqual([]);

    const trader = folk.find((v) => !v.guard && v.role !== 'elder');
    expect(villagerTip(trader, g).stats).toContainEqual(['Job', 'Has work for you']);
    expect(g.quests.accept(trader)).toBe(true);
    expect(villagerTip(trader, g).stats.find(([k]) => k === 'Job')[1]).toMatch(/^(Yours|Done)/);
    g.quests.abandon(trader.id);
    g.quests.rested[trader.id] = g.day;
    expect(villagerTip(trader, g).stats).toContainEqual(['Job', 'None till tomorrow']);
  });
});
