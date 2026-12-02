import { describe, it, expect, vi } from 'vitest';
import { Game, ENEMY_KINDS, reachOf } from '../src/game/game.js';
import { NODES, NODE, ACTIVES, BRANCHES, TREE_COST, describe as describeNode, tierLevel } from '../src/game/skilltree.js';
import { killXp, STATS, VITALITY_HEALTH, HEALTH_PER_POINT } from '../src/game/progress.js';
import { levelOf, withinReach } from '../src/game/mythics.js';
import { armourBlock } from '../src/game/items.js';

const newGame = (level = 1) => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.progress.level = level;
  g.player.mana = g.maxMana;
  return g;
};
// learn a node and everything it needs: one rank of the first node of every tier below it
const teach = (g, id, ranks = 1) => {
  const node = NODE[id];
  for (let t = 0; t < node.tier; t++) {
    const first = NODES.find((n) => n.branch === node.branch && n.tier === t);
    if (!NODES.some((n) => n.branch === node.branch && n.tier === t && g.progress.has(n.id))) expect(g.learnSkill(first.id), first.id).toBe(true);
  }
  for (let r = 0; r < ranks; r++) expect(g.learnSkill(id), id).toBe(true);
};
// a deep well of mana, for the costlier actives
const fill = (g) => {
  for (let i = 0; i < 200; i++) g.raiseStat('spirit');
  g.player.mana = g.maxMana;
  return g;
};
const aimAt = (g, e) => ({ x: e.x, z: e.z, dx: Math.sign(e.x - g.player.x) || 1, dz: 0 });
const spawnNear = (g, kind, dx, dz = 0) => g.spawnEnemy(g.player.x + dx, g.player.z + dz, kind);
const run = (g, seconds, dt = 0.05) => {
  for (let t = 0; t < seconds; t += dt) {
    g.player.hunger = g.player.thirst = 10;
    g.tick(dt);
  }
};

describe('the skill tree', () => {
  it('has eight branches of eight tiers of two, with actives in every branch', () => {
    expect(Object.keys(BRANCHES)).toHaveLength(8);
    expect(NODES).toHaveLength(128);
    for (const b of Object.keys(BRANCHES)) {
      for (let t = 0; t < 8; t++) expect(NODES.filter((n) => n.branch === b && n.tier === t), `${b} ${t}`).toHaveLength(2);
      expect(ACTIVES.filter((n) => n.branch === b).length, b).toBeGreaterThanOrEqual(2);
    }
    expect(ACTIVES.length).toBeGreaterThanOrEqual(24);
    // the Ascendant opens at 300, and its last tier only at the highest level
    expect(tierLevel('ascendant', 0)).toBe(300);
    expect(tierLevel('ascendant', 7)).toBe(1000);
    expect(TREE_COST).toBeGreaterThan(1200);
    // every node says what it does, with its numbers filled in
    for (const n of NODES) for (let r = 1; r <= n.ranks; r++) expect(describeNode(n, r), n.id).not.toMatch(/undefined|NaN|\{|\}/);
    // the old twelve skills are still there, so old saves keep them
    for (const id of ['forager', 'iron_stomach', 'second_wind', 'mender', 'deep_lungs', 'swimmer', 'weatherproof', 'pathfinder', 'tough_hide', 'keen_edge', 'tool_care', 'giant_slayer']) expect(NODE[id], id).toBeTruthy();
  });
});

describe('stats and the tenths of health', () => {
  it('spends many points at once, up to what is left and what the stat can hold, in one update', () => {
    const g = newGame(500), events = [];
    g.on((type) => events.push(type));
    const points = g.progress.statPoints;
    expect(g.raiseStats('vitality', 100)).toBe(100);
    expect(g.progress.stats.vitality).toBe(100);
    expect(events.filter((t) => t === 'progress').length).toBe(1);
    // Max: as many as the stat can hold, never more than is left
    expect(g.raiseStats('vitality', Infinity)).toBe(Math.min(points - 100, g.progress.cap('vitality') - 100));
    expect(g.raiseStats('vitality', Infinity)).toBe(0);
    const left = g.progress.statPoints;
    expect(g.raiseStats('strength', Infinity)).toBe(Math.min(left, g.progress.cap('strength')));
    expect(g.progress.statPoints).toBe(left - Math.min(left, g.progress.cap('strength')));
  });

  it('turns points into health, mana, critical hits and fortitude', () => {
    const g = newGame(1000);
    for (let i = 0; i < 100; i++) g.raiseStat('vitality');
    for (let i = 0; i < 50; i++) g.raiseStat('spirit');
    for (let i = 0; i < 100; i++) g.raiseStat('precision');
    // Vitality's own health, and some for every point spent on the other stats too
    expect(g.maxHealth).toBe(10 + 100 * VITALITY_HEALTH + 150 * HEALTH_PER_POINT);
    expect(g.heart).toBe(g.maxHealth / 10);
    expect(g.maxMana).toBe(120);
    expect(g.critChance).toBeCloseTo(0.25);
    expect(Object.keys(STATS)).toEqual(['vitality', 'endurance', 'hardiness', 'strength', 'agility', 'fortitude', 'spirit', 'precision']);
    // Fortitude: every blow is lighter
    const brute = spawnNear(g, 'brute', 2);
    const blow = (game) => {
      game.player.health = 1000;
      game.hurt(10, brute);
      return 1000 - game.player.health;
    };
    const plain = blow(g);
    for (let i = 0; i < 200; i++) g.raiseStat('fortitude');
    expect(blow(g)).toBeCloseTo(plain * 0.6);
  });

  it('counts falls, lava, starving and healing in tenths of max health', () => {
    const small = newGame(1), big = newGame(1000);
    for (let i = 0; i < 290; i++) big.raiseStat('vitality');
    expect(big.maxHealth).toBe(10 + 290 * VITALITY_HEALTH);
    for (const g of [small, big]) {
      g.player.health = g.maxHealth;
      g.hurt(2 * g.heart); // what the lava does
    }
    expect(small.maxHealth - small.player.health).toBeCloseTo(2);
    expect(big.maxHealth - big.player.health).toBeCloseTo(big.maxHealth / 5);
  });
});

describe('experience', () => {
  it('pays for a kill by the tier of what fell', () => {
    for (const [kind, want] of [['brute', 30], ['glasswalker', 400], ['hydra', 4000], ['cyclops', 25000], ['titan', 60000]]) {
      const g = newGame(1), got = [], gain = g.gainXp.bind(g);
      g.gainXp = (n) => {
        got.push(n);
        gain(n);
      };
      g.killEnemy(spawnNear(g, kind, 5));
      expect(got, kind).toContain(want - 8); // on top of the 8 every kill is worth
      expect(killXp(kind, ENEMY_KINDS[kind].tier)).toBe(want);
    }
  });
});

describe('the great creatures', () => {
  it('have a level, and land their blows on the player with their might', () => {
    expect(levelOf('titan', 'absolute')).toBe(1000);
    expect(levelOf('behemoth', 'abomination')).toBe(980);
    expect(levelOf('griffin', 'mythical')).toBe(35);
    expect(levelOf('cyclops', 'mythical')).toBe(500);
    expect(levelOf('gloomling', 'common')).toBe(1);
    const g = newGame(1), titan = spawnNear(g, 'titan', 6), spec = ENEMY_KINDS.titan;
    expect(spec.might).toBeGreaterThan(100);
    g.player.health = 1e7;
    g.hurt(spec.damage, titan);
    expect(1e7 - g.player.health).toBeCloseTo(spec.damage * spec.might);
    // and through half of the armor only
    g.armor.slots[1] = { id: 'starmetal_chestplate', n: 1 };
    g.player.health = 1e7;
    g.hurt(spec.damage, titan);
    expect(1e7 - g.player.health).toBeCloseTo(spec.damage * spec.might * (1 - armourBlock(g.defense) * 0.5));
  });

  it('shrug off the stagger of ordinary blows', () => {
    const g = newGame(1000), titan = spawnNear(g, 'titan', 3), brute = spawnNear(g, 'brute', -3);
    g.woundEnemy(titan, 1, null, 1, 0, 0.25, 7, { melee: true });
    g.woundEnemy(brute, 1, null, 1, 0, 0.25, 7, { melee: true });
    expect(titan.stun).toBeCloseTo(0.05);
    expect(brute.stun).toBeCloseTo(0.25);
  });

  it('keep hunts and disasters to what the player can reach', () => {
    const list = [{ kind: 'titan', tier: 'absolute' }, { kind: 'cyclops', tier: 'mythical' }, { kind: 'hydra', tier: 'legendary' }];
    expect(withinReach(list, 1).map((t) => t.kind)).toEqual(['hydra']); // the least of them, when none is in reach
    expect(withinReach(list, 260).map((t) => t.kind)).toEqual(['hydra']);
    expect(withinReach(list, 460).map((t) => t.kind)).toEqual(['cyclops', 'hydra']);
    expect(withinReach(list, 1000)).toHaveLength(3);
  });
});

describe('active skills', () => {
  it('cost mana, cool down, and say why when they cannot be cast', () => {
    const g = newGame(30), p = g.player, toasts = [];
    g.on((type, d) => { if (type === 'toast') toasts.push(d.text); });
    teach(g, 'fireball');
    expect(g.progress.bar[0]).toBe('fireball');
    const brute = spawnNear(g, 'brute', 6);
    const mana = p.mana;
    expect(g.castSkill(0, aimAt(g, brute))).toBe(true);
    expect(p.mana).toBeCloseTo(mana - 12);
    expect(g.actives.left('fireball')).toBeCloseTo(3);
    expect(g.castSkill(0, aimAt(g, brute))).toBe(false);
    expect(toasts.at(-1)).toMatch(/ready in/);
    expect(g.castSkill(1, aimAt(g, brute))).toBe(false); // nothing on that key
    run(g, 3.1);
    p.mana = 5;
    expect(g.castSkill(0, aimAt(g, brute))).toBe(false);
    expect(toasts.at(-1)).toMatch(/mana/);
    // mana comes back: the whole bar in half a minute
    run(g, 30);
    expect(p.mana).toBeCloseTo(g.maxMana);
  });

  it('strike what they should: a burst near and not far, a bolt where it is aimed, lightning that leaps', () => {
    const g = newGame(200);
    g.time = 0.7; // night, so nothing is burned by daylight
    g.player.health = 1e6;
    teach(g, 'whirlwind');
    const near = spawnNear(g, 'golem', 2), far = spawnNear(g, 'golem', 9);
    const hp = ENEMY_KINDS.golem.hp;
    expect(g.actives.cast('whirlwind', aimAt(g, near))).toBe(true);
    expect(near.hp).toBeLessThan(hp);
    expect(far.hp).toBe(hp);

    const h = fill(newGame(400));
    h.time = 0.7;
    h.player.health = 1e6;
    teach(h, 'fireball');
    teach(h, 'chain_lightning');
    const target = spawnNear(h, 'golem', 6);
    expect(h.actives.cast('fireball', aimAt(h, target))).toBe(true);
    for (let i = 0; i < 40 && h.actives.shots.length; i++) h.actives.tick(0.05);
    expect(target.hp).toBeLessThan(ENEMY_KINDS.golem.hp);
    const row = [3, 7, 11].map((dx) => spawnNear(h, 'golem', dx, 3));
    const before = row.map((e) => e.hp);
    expect(h.actives.cast('chain_lightning', aimAt(h, row[0]))).toBe(true);
    row.forEach((e, i) => expect(e.hp, `golem ${i}`).toBeLessThan(before[i]));
  });

  it('a meteor lands after its fall, and arrows rain for their time', () => {
    const g = fill(newGame(1000));
    g.time = 0.7;
    g.player.health = 1e6;
    teach(g, 'meteor');
    const e = spawnNear(g, 'golem', 8);
    e.hp = 1e6;
    expect(g.actives.cast('meteor', aimAt(g, e))).toBe(true);
    g.actives.tick(0.5);
    expect(e.hp).toBe(1e6); // still falling
    g.actives.tick(0.8);
    expect(e.hp).toBeLessThan(1e6);
    expect(g.actives.zones).toHaveLength(0);
  });

  it('buffs, wards, the phoenix and deathless keep the character standing', () => {
    const g = fill(newGame(1000)), p = g.player, brute = spawnNear(g, 'brute', 2);
    const blow = () => {
      const before = p.health;
      g.hurt(4, brute);
      return before - p.health;
    };
    p.health = 1e4;
    const plain = blow();
    teach(g, 'iron_skin', 2);
    expect(g.actives.cast('iron_skin', {})).toBe(true);
    expect(blow()).toBeCloseTo(plain * 0.5);
    g.actives.tick(6.1);
    expect(g.actives.buffs).toHaveLength(0);
    expect(blow()).toBeCloseTo(plain);
    // a ward soaks up harm until it is spent
    teach(g, 'bulwark');
    p.health = g.maxHealth;
    expect(g.actives.cast('bulwark', {})).toBe(true);
    const ward = g.actives.ward.left;
    expect(ward).toBeCloseTo(0.3 * g.maxHealth);
    g.hurt(1, brute);
    expect(p.health).toBe(g.maxHealth);
    expect(g.actives.ward.left).toBeLessThan(ward);
    // the phoenix: a blow that would make you faint leaves you standing
    teach(g, 'phoenix_heart');
    let fainted = false;
    g.on((type) => { if (type === 'faint') fainted = true; });
    g.actives.ward = null;
    expect(g.actives.cast('phoenix_heart', {})).toBe(true);
    p.health = 1;
    g.hurt(1000, brute);
    expect(fainted).toBe(false);
    expect(p.health).toBeCloseTo(g.maxHealth * 0.4);
    // and then it is spent
    p.health = 1;
    g.hurt(1000, brute);
    expect(fainted).toBe(true);
  });

  it('dash and blink carry the character across open ground', () => {
    const g = fill(newGame(600)), p = g.player;
    teach(g, 'dash');
    teach(g, 'blink');
    const x = p.x;
    expect(g.actives.cast('dash', { dx: 1, dz: 0 })).toBe(true);
    expect(g.actives.immune).toBe(true);
    for (let i = 0; i < 8; i++) g.actives.tick(0.05);
    expect(g.actives.immune).toBe(false);
    expect(Math.abs(p.x - x)).toBeGreaterThan(1);
    const from = { x: p.x, z: p.z };
    expect(g.actives.cast('blink', { x, z: p.z, dx: -1, dz: 0 })).toBe(true);
    expect(Math.hypot(p.x - from.x, p.z - from.z)).toBeGreaterThan(0.5);
  });

  /**
   * Verifies that Dash follows the aimed pointer coordinates, falls back to facing when
   * underfoot, and clamps its final tick to prevent framerate-induced distance overshoot.
   *
   * How: Casts `dash` with an off-axis pointer `{ x, z }` while facing `{ dx: 1, dz: 0 }`,
   * then casts with an underfoot pointer, and finally ticks with an oversized `dt` while
   * stubbing `g.move` to measure exact unobstructed travel distance.
   * Why: Prevents regressions where `cast_dash` ignores `{ x, z }` or overshoots on lag spikes.
   * Benefits: Guarantees deterministic alignment between the aiming pointer and dash movement.
   */
  it('dash follows the aimed pointer, falls back to facing when underfoot, and does not overshoot', () => {
    const g = fill(newGame(600)), p = g.player;
    teach(g, 'dash');
    // Stub unobstructed movement to measure exact dash vector and distance independently of terrain
    g.move = (mx, mz) => { p.x += mx; p.z += mz; };
    const start = { x: p.x, z: p.z };
    // Facing +x, but pointer aimed +z (90 degrees off-axis): dash must go toward +z
    expect(g.actives.cast('dash', { x: p.x, z: p.z + 5, dx: 1, dz: 0 })).toBe(true);
    expect(g.actives.dash.dx).toBeCloseTo(0, 5);
    expect(g.actives.dash.dz).toBeGreaterThan(0);
    // Tick with an oversized dt (0.15 + 0.15 > 0.20): total travel must clamp to rank-1 dist (6)
    g.actives.tick(0.15);
    g.actives.tick(0.15);
    expect(g.actives.dash).toBeNull();
    expect(p.x - start.x).toBeCloseTo(0, 4);
    expect(p.z - start.z).toBeCloseTo(6, 4);

    // Reset cooldown and test underfoot pointer (within 0.5 tiles): must fall back to facing (+x)
    delete g.actives.cool.dash;
    const before = { x: p.x, z: p.z };
    expect(g.actives.cast('dash', { x: p.x, z: p.z + 0.2, dx: 1, dz: 0 })).toBe(true);
    expect(g.actives.dash.dx).toBeGreaterThan(0);
    expect(g.actives.dash.dz).toBeCloseTo(0, 5);
    g.actives.tick(0.5);
    expect(p.x - before.x).toBeCloseTo(6, 4);
    expect(p.z - before.z).toBeCloseTo(0, 4);
  });

  it('a mark and an exposed weakness make every blow count for more', () => {
    const g = fill(newGame(1000)), titan = spawnNear(g, 'titan', 4);
    titan.hp = 1e7;
    const hit = () => {
      const before = titan.hp;
      g.woundEnemy(titan, 100, null, 0, 0, 0, 0, { melee: true });
      return before - titan.hp;
    };
    const plain = hit();
    teach(g, 'hunters_mark', 3);
    expect(g.actives.cast('hunters_mark', aimAt(g, titan))).toBe(true);
    // (the Beastslayer skills learned on the way add their own share against great creatures)
    expect(hit()).toBeCloseTo(plain * (1 + g.mod('great')) * 1.3);
    teach(g, 'expose_weakness');
    expect(g.actives.cast('expose_weakness', {})).toBe(true);
    expect(hit()).toBeCloseTo(plain * (1 + g.mod('great')) * 1.3 * 1.5); // the Titan fears a keen edge
  });

  it('can be forgotten for coins, every point coming back', () => {
    const g = newGame(100);
    teach(g, 'mend');
    expect(g.progress.skillPoints).toBeLessThan(100);
    expect(g.resetSkills()).toBe(false); // no coins
    g.inv.add('coin', g.resetCost);
    expect(g.resetSkills()).toBe(true);
    expect(g.progress.skillPoints).toBe(100);
    expect(g.inv.count('coin')).toBe(0);
    expect(g.progress.bar.every((s) => s === null)).toBe(true);
  });

  it('come back from a save with their cooldowns, and the mana bar with them', () => {
    const g = newGame(30);
    teach(g, 'fireball');
    g.actives.cast('fireball', { x: g.player.x + 5, z: g.player.z });
    g.player.mana = 7;
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.actives.left('fireball')).toBeGreaterThan(0);
    expect(again.player.mana).toBe(7);
    expect(again.progress.bar[0]).toBe('fireball');
  });
});

// A strong character of a level against a great creature, the real game loop between them: the
// character closes in, swings whenever they can, and (when allowed) casts their actives as a player
// would, saving the life-savers for when they are needed.
function build(level) {
  const g = newGame(level), pr = g.progress;
  for (const b of ['warrior', 'guardian', 'beastslayer', 'survivor', 'ascendant', 'arcanist', 'explorer', 'hunter']) {
    for (let t = 0; t < 8; t++) for (const n of NODES.filter((x) => x.branch === b && x.tier === t)) while (pr.learn(n.id));
  }
  const points = pr.statPoints;
  for (const [s, f] of Object.entries({ vitality: 0.3, strength: 0.3, fortitude: 0.15, precision: 0.1, spirit: 0.15 })) for (let i = 0; i < Math.floor(points * f); i++) pr.raise(s);
  const metal = level >= 400 ? 'starmetal' : level >= 150 ? 'diamond' : 'iron';
  g.inv.slots[0] = { id: metal + '_sword', n: 1 };
  g.selected = 0;
  g.armor.slots[0] = { id: metal + '_helmet', n: 1, u: 3 };
  g.armor.slots[1] = { id: metal + '_chestplate', n: 1, u: 3 };
  g.armor.slots[3] = { id: metal + '_boots', n: 1, u: 3 };
  g.player.health = g.maxHealth;
  g.player.mana = g.maxMana;
  return g;
}

// The same dice every run (critical hits, dodges, how creatures wander), so the fights are fair to judge.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fight(kind, level, actives, seed = 7) {
  const dice = vi.spyOn(Math, 'random').mockImplementation(seeded(seed));
  try {
    return fightOnce(kind, level, actives);
  } finally {
    dice.mockRestore();
  }
}

function fightOnce(kind, level, actives) {
  const g = build(level), p = g.player, e = g.spawnEnemy(p.x + 6, p.z, kind), reach = reachOf(kind), dt = 1 / 20;
  let t = 0, swing = 0, fainted = false;
  g.on((type) => { if (type === 'faint') fainted = true; });
  const order = ['unbreakable', 'phoenix_heart', 'mend', 'rally', 'bulwark', 'iron_skin', 'avatar', 'slayers_oath', 'expose_weakness', 'hunters_mark', 'titan_breaker', 'ground_slam', 'whirlwind'];
  while (t < 240 && g.enemies.includes(e) && !fainted) {
    p.hunger = p.thirst = 10;
    g.tick(dt);
    t += dt;
    let d = Math.hypot(e.x - p.x, e.z - p.z);
    // a slam or roar marked under the player (bossfight.js): out of the ring before it lands, as a player would
    const ring = g.quakes.find((q) => Math.hypot(p.x - q.x, p.z - q.z) < q.r + 0.6);
    if (ring) {
      const rd = Math.hypot(p.x - ring.x, p.z - ring.z) || 1;
      g.move(((p.x - ring.x) / rd) * 4.2 * dt, ((p.z - ring.z) / rd) * 4.2 * dt);
      d = Math.hypot(e.x - p.x, e.z - p.z);
    } else if (d > reach * 0.8) {
      g.move(((e.x - p.x) / d) * 4.2 * dt, ((e.z - p.z) / d) * 4.2 * dt);
      d = Math.hypot(e.x - p.x, e.z - p.z);
    }
    if (actives) {
      const share = p.health / g.maxHealth, aim = { x: e.x, z: e.z, dx: (e.x - p.x) / d, dz: (e.z - p.z) / d };
      const want = (id) => g.progress.has(id) && !g.actives.blocker(id) &&
        !(id === 'unbreakable' && share > 0.3) && !(['mend', 'rally'].includes(id) && share > 0.55) && !(id === 'phoenix_heart' && share > 0.5) &&
        !(['titan_breaker', 'ground_slam', 'whirlwind'].includes(id) && d > reach);
      const id = order.find(want);
      if (id) g.actives.cast(id, aim);
    }
    if ((swing -= dt) <= 0 && d < reach && g.enemies.includes(e)) {
      g.attack(e);
      swing = g.swingTime;
    }
  }
  return { won: !g.enemies.includes(e) && !fainted, t };
}

describe('the balance of the great fights', () => {
  // Every stat point adds health (HEALTH_PER_POINT, and VITALITY_HEALTH for Vitality), and a great
  // creature is struck anywhere on its body (hitBodyOf). The Titan and the Dragon still ask for actives;
  // below them a strong build can outlast one with the sword alone, but its actives make it the quicker fight.
  it('a level-1000 character beats the Unmade Titan with their actives, slowly, and falls without them', () => {
    const hard = fight('titan', 1000, true);
    expect(hard.won).toBe(true);
    expect(hard.t).toBeGreaterThan(50);
    expect(hard.t).toBeLessThan(160);
    expect(fight('titan', 1000, false).won).toBe(false);
  }, 120000);

  it('makes each of the Twelve a fight for actives at its own level, the greatest of them not one for the sword alone', () => {
    const gentlest = fight('griffin', 50, true);
    expect(gentlest.won).toBe(true);
    const mid = fight('cyclops', 500, true);
    expect(mid.won).toBe(true);
    expect(mid.t).toBeGreaterThan(10);
    const plain = fight('cyclops', 500, false);
    expect(plain.t).toBeGreaterThan(mid.t * 2); // won or not, far slower without them
    expect(fight('jotun', 700, true).won).toBe(true);
    const greatest = fight('dragon', 940, true);
    expect(greatest.won).toBe(true);
    expect(greatest.t).toBeGreaterThan(40); // a long fight, short of the Titan's
    expect(fight('dragon', 940, false).won).toBe(false);
  }, 180000);

  it('a character at the level of a Legendary creature brings it down, quicker with their actives than with the sword alone', () => {
    const fair = fight('wyvern', 475, true);
    expect(fair.won).toBe(true);
    expect(fair.t).toBeGreaterThan(10);
    const plain = fight('wyvern', 475, false);
    expect(plain.t).toBeGreaterThan(fair.t * 1.5);
    // fifty levels on it is a comfortable fight, even without them
    expect(fight('wyvern', 525, false).won).toBe(true);
  }, 120000);
});
