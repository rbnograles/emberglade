import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS, ENGAGED, hitBodyOf } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { HIT_CEILING, GATES, RALLY_TIME, RALLY_TAKES, SLAM_EVERY, SLAM_WINDUP, ROAR_WINDUP, BURN_CEILING, guardBlow, gatesPassed, ceilingOf, bossSkillsOf, CHARGE_STEP_TIME } from '../../src/game/combat/bossfight.js';
import { greatToughness, MYTHICS, DENIZENS, WANDERERS, levelOf } from '../../src/game/creatures/mythics.js';

const newGame = (level = 100) => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.progress.level = level;
  return g;
};
const run = (g, seconds, dt = 0.05) => {
  for (let t = 0; t < seconds; t += dt) {
    g.player.hunger = g.player.thirst = 10;
    g.player.health = g.maxHealth;
    g.tick(dt);
  }
};

describe('a great creature fights as a boss', () => {
  it('takes no more than its ceiling from any one blow', () => {
    const g = newGame(), p = g.player;
    const e = g.spawnEnemy(p.x + 3, p.z, 'cockatrice'), max = ENEMY_KINDS.cockatrice.hp;
    const dealt = g.woundEnemy(e, 1e9, null, 0, 0, 0, 0, { skill: true });
    expect(dealt).toBeCloseTo(HIT_CEILING.legendary * max, 6);
    expect(e.hp).toBeCloseTo(max * (1 - HIT_CEILING.legendary), 6);
    expect(ceilingOf(ENEMY_KINDS.dragon)).toBeCloseTo(HIT_CEILING.mythical * ENEMY_KINDS.dragon.hp, 6);
    // a lesser creature still goes down at one blow
    const gloom = g.spawnEnemy(p.x - 3, p.z, 'gloomling');
    g.woundEnemy(gloom, 1e9, null, 0, 0, 0, 0, {});
    expect(g.enemies.includes(gloom)).toBe(false);
  });

  it('cannot be carried past a gate, and rallies there', () => {
    const g = newGame(), p = g.player, said = [];
    g.on((type, d) => said.push([type, d]));
    const e = g.spawnEnemy(p.x + 6, p.z, 'cockatrice'), max = ENEMY_KINDS.cockatrice.hp;
    let blows = 0;
    while (!(e.rally > 0) && blows < 50) {
      g.woundEnemy(e, 1e9, null, 0, 0, 0, 0, {});
      blows++;
    }
    expect(e.hp).toBeCloseTo(GATES[0] * max, 6);
    expect(e.gate).toBe(1);
    expect(e.rally).toBe(RALLY_TIME);
    expect(said.some(([t]) => t === 'bossrally')).toBe(true);
    // it roars: a shockwave marked round it, to land ROAR_WINDUP later
    const roar = g.quakes.find((q) => q.by === e && q.look === 'roar');
    expect(roar).toBeTruthy();
    expect(roar.wait).toBe(ROAR_WINDUP);
    // while it rallies a blow counts for a fifth, and still no more than the ceiling
    const before = e.hp;
    g.woundEnemy(e, 10, null, 0, 0, 0, 0, {});
    expect(before - e.hp).toBeCloseTo(10 * RALLY_TAKES, 6);
  });

  it('takes at least a dozen of the heaviest blows to bring down a Legendary', () => {
    const g = newGame(), p = g.player;
    const e = g.spawnEnemy(p.x + 6, p.z, 'manticore');
    let blows = 0;
    while (g.enemies.includes(e) && blows < 200) {
      e.rally = 0; // as if the player waited out every rally
      g.woundEnemy(e, 1e12, null, 0, 0, 0, 0, { skill: true });
      blows++;
    }
    expect(g.enemies.includes(e)).toBe(false);
    expect(blows).toBeGreaterThanOrEqual(Math.ceil(1 / HIT_CEILING.legendary));
  });

  it('counts the gates already passed by one that comes back wounded', () => {
    expect(gatesPassed(100, 100)).toBe(0);
    expect(gatesPassed(60, 100)).toBe(1);
    expect(gatesPassed(20, 100)).toBe(2);
    const spec = ENEMY_KINDS.troll, e = { hp: spec.hp * 0.5 };
    const { rally } = guardBlow(e, spec, 1);
    expect(e.gate).toBe(1);
    expect(rally).toBe(false);
  });

  it('keeps the ceiling but not the gates for a raid creature', () => {
    const spec = ENEMY_KINDS.troll, e = { hp: spec.hp * 0.67, disaster: true };
    const { taken, rally } = guardBlow(e, spec, spec.hp);
    expect(rally).toBe(false);
    expect(taken).toBeCloseTo(HIT_CEILING.mythical * spec.hp, 6);
  });

  it('burns no hotter than a share of its ceiling, and its gates hold against fire', () => {
    const g = newGame(), p = g.player;
    const e = g.spawnEnemy(p.x + 6, p.z, 'cockatrice'), spec = ENEMY_KINDS.cockatrice;
    g.actives.hit({ enemy: e }, 1e9, { burn: 30 });
    expect(e.burn.dps).toBeCloseTo(ceilingOf(spec) * BURN_CEILING, 6);
    e.rally = 0;
    e.hp = spec.hp * GATES[0] + 1;
    e.gate = 0;
    let rallied = null;
    g.on((type) => { if (type === 'bossrally' && rallied === null) rallied = e.hp; });
    run(g, 1);
    // the fire stops at the gate and it rallies; after that it burns on, at a rally's fifth
    expect(rallied).toBeCloseTo(spec.hp * GATES[0], 6);
    expect(e.gate).toBe(1);
    expect(e.hp).toBeGreaterThan(spec.hp * GATES[0] - e.burn.dps * RALLY_TAKES * 1.1);
  });

  it('shows on the boss bar once blows are traded', () => {
    const g = newGame(), p = g.player;
    expect(g.greatFoe()).toBe(null);
    const e = g.spawnEnemy(p.x + 6, p.z, 'peryton');
    g.woundEnemy(e, 1, null, 0, 0, 0, 0, {});
    expect(e.engaged).toBe(ENGAGED);
    const foe = g.greatFoe();
    expect(foe.name).toBe('Peryton');
    expect(foe.max).toBe(ENEMY_KINDS.peryton.hp);
    expect(foe.gates).toEqual(GATES);
    expect(foe.level).toBe(levelOf('peryton', 'legendary'));
  });
});

describe('slams and roars', () => {
  // a giant at home in its territory, hunting the player stood beside it
  const fight = (kind) => {
    const g = newGame(), p = g.player;
    const e = g.spawnEnemy(p.x + 2, p.z, kind);
    e.y = p.y;
    e.cool = 999; // no ordinary blows, to watch the slam alone
    return { g, p, e };
  };

  it('marks a ring and slams it SLAM_WINDUP later, hurting whoever stayed inside', () => {
    const { g, p, e } = fight('cyclops');
    e.slamIn = 0.01;
    g.rules.enemyDamage = 1;
    run(g, 0.1);
    const q = g.quakes.find((s) => s.by === e && s.look === 'slam');
    expect(q).toBeTruthy();
    expect(q.span).toBe(SLAM_WINDUP);
    expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeLessThan(q.r);
    expect(e.windup).toBeGreaterThan(0);
    let hurt = 0;
    g.on((type) => { if (type === 'hurt') hurt++; });
    const said = [];
    g.on((type, d) => said.push([type, d]));
    for (let t = 0; t < SLAM_WINDUP + 0.2; t += 0.05) {
      g.player.hunger = g.player.thirst = 10;
      g.tick(0.05);
    }
    expect(said.some(([t, d]) => t === 'quake' && d.struck)).toBe(true);
    expect(hurt).toBeGreaterThan(0);
  });

  it('misses whoever stepped out of the ring in time', () => {
    const { g, p, e } = fight('cyclops');
    e.slamIn = 0.01;
    run(g, 0.1);
    const q = g.quakes.find((s) => s.by === e);
    expect(q).toBeTruthy();
    // move the ring away from the player, as if they had run
    q.x = p.x + q.r + 30;
    const said = [];
    g.on((type, d) => said.push([type, d]));
    run(g, SLAM_WINDUP + 0.2);
    const landed = said.find(([t, d]) => t === 'quake' && d.look === q.look);
    expect(landed?.[1].struck).toBe(false);
  });

  it('comes to nothing when the creature falls first', () => {
    const { g, e } = fight('cyclops');
    e.slamIn = 0.01;
    run(g, 0.1);
    expect(g.quakes.length).toBeGreaterThan(0);
    g.killEnemy(e);
    run(g, 0.1);
    expect(g.quakes.length).toBe(0);
  });

  it('slams more often once enraged', () => {
    const { g, e } = fight('cyclops');
    e.gate = 2;
    e.slamIn = 0.01;
    run(g, 0.1);
    expect(e.slamIn).toBeLessThan(SLAM_EVERY * 0.85);
  });

  it('uses the Stormmare hooves in reach and throws lightning at a distance', () => {
    const { g, p, e } = fight('stormmare');
    g.canSee = () => true;
    g.campWardAt = () => false;
    e.slamIn = 999;
    e.cool = 0;
    g.updateEnemies(0.05);
    expect(e.clawStrike).toBe(true);
    expect(g.projectiles).toHaveLength(0);

    p.x = e.x - 6;
    p.y = e.y;
    e.cool = 0;
    e.strike = 0;
    g.updateEnemies(0.05);
    expect(e.clawStrike).toBe(false);
    expect(g.projectiles.some((shot) => shot.shot === 'bolt')).toBe(true);
  });

  it('uses the Manticore claw in reach and fires barbs at a distance', () => {
    const { g, p, e } = fight('manticore');
    g.canSee = () => true;
    g.campWardAt = () => false;
    e.slamIn = 999;
    e.cool = 0;
    g.updateEnemies(0.05);
    expect(e.clawStrike).toBe(true);
    expect(g.projectiles).toHaveLength(0);

    p.x = e.x - 6;
    p.y = e.y;
    e.cool = 0;
    e.strike = 0;
    g.updateEnemies(0.05);
    expect(e.clawStrike).toBe(false);
    expect(g.projectiles.some((shot) => shot.shot === 'barb')).toBe(true);
  });

  it('moves the Cockatrice once per Blight Surge impact', () => {
    const { g, p, e } = fight('cockatrice');
    g.gen.tile = () => ({ h: 1, bed: 1 });
    g.world.get = () => null;
    g.campWardAt = () => false;
    g.ground = () => 1;
    e.y = 1;
    const start = e.x, spec = ENEMY_KINDS.cockatrice;
    const charge = bossSkillsOf('cockatrice', spec).find((skill) => skill.id === 'charge');
    g.castBossSkill(e, spec, { ...p, x: start + 20, y: 1 }, null, charge);
    g.updateQuakes(charge.windup - 0.01);
    expect(e.x).toBe(start);
    for (let i = 1; i <= 4; i++) {
      g.updateQuakes(i === 1 ? 0.02 : CHARGE_STEP_TIME);
      expect(e.x).toBeCloseTo(start + hitBodyOf('cockatrice').r * 0.5 + i * 2.6);
    }
  });
});

describe('the damage pool', () => {
  it('adds the damage, set and melee bonuses together rather than multiplying them', () => {
    const g = newGame(), p = g.player;
    g.inv.slots[0] = { id: 'iron_sword', n: 1, d: ITEMS.iron_sword.uses };
    g.selected = 0;
    const plain = g.attackPower;
    g.progress._mods = { damage: 0.5, melee: 0.5 };
    expect(g.attackPower / plain).toBeCloseTo(2, 6); // 1 + 0.5 + 0.5, not 1.5 x 1.5
    expect(g.damageScale / g.strengthScale).toBeCloseTo(1.5, 6);
    expect(g.arrowDamage(10, 'arrow') - g.arrowDamage(0, 'arrow')).toBeCloseTo(10 * g.strengthScale * 1.5, 6);
    expect(p).toBeTruthy();
  });
});

describe('great-creature health', () => {
  it('raises the low and middle levels and leaves level 550 and up as they were', () => {
    expect(greatToughness(1)).toBeCloseTo(6, 6);
    expect(greatToughness(100)).toBeCloseTo(3.5, 6);
    expect(greatToughness(550)).toBe(1);
    expect(greatToughness(1000)).toBe(1);
    let last = Infinity;
    for (let level = 1; level <= 600; level += 10) {
      const t = greatToughness(level);
      expect(t).toBeLessThanOrEqual(last);
      last = t;
    }
    // the roaming Unique denizens are not bosses, and keep their health
    expect(DENIZENS.thornback.tier).toBe('unique');
    expect(greatToughness(levelOf('cockatrice', 'legendary'))).toBeGreaterThan(4);
    expect(MYTHICS.cockatrice.hp).toBeGreaterThan(600);
    expect(WANDERERS.titan.hp).toBe(6400000);
  });
});
