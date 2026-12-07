import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { NODE, atRank } from '../../src/game/progression/skilltree.js';
import { SLAM_RISE, SLAM_HANG, SLAM_FALL } from '../../src/game/combat/actives.js';
import { rangedOf } from '../../src/game/combat/archery.js';

// The second rework of the early skills: Dash climbs, Blink passes through what stands in the way,
// Wind walk walks through walls and on air, the spin and the slam, bow skills that take up the bow,
// Piercing shot and Fireball that charge while held, and Frost nova's circle and shards.

const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.progress.level = 400;
  for (let i = 0; i < 80; i++) g.raiseStat('spirit');
  g.player.mana = g.maxMana;
  return g;
};
const ready = (g) => {
  g.player.mana = g.maxMana;
  g.actives.cool = {};
};
const run = (g, seconds, dt = 0.02) => {
  for (let t = 0; t < seconds; t += dt) {
    g.player.hunger = g.player.thirst = 10;
    g.tick(dt);
  }
};
const foe = (g, ox, oz) => {
  const e = g.spawnEnemy(g.player.x + ox, g.player.z + oz, 'brute');
  e.hp = e.maxHp = 1e6;
  return e;
};
const listen = (g, type) => {
  const seen = [];
  g.on((t, d) => t === type && seen.push(d));
  return seen;
};
const withBow = (g, arrow = 'arrow') => {
  g.inv.slots.fill(null);
  g.inv.add('stone', 5);
  g.inv.add('hunting_bow', 1);
  g.inv.add(arrow, 20);
};

describe('movement skills', () => {
  it('Blink passes through a wall in the way', () => {
    const g = newGame(), p = g.player;
    g.progress.ranks.set('blink', 1);
    const x0 = p.x;
    for (let dz = -3; dz <= 3; dz++) g.world.set(Math.floor(x0) + 3, Math.floor(p.z) + dz, { t: 'stone_wall', placed: true });
    expect(g.actives.cast('blink', { x: x0 + 8, z: p.z })).toBe(true);
    expect(p.x).toBeGreaterThan(Math.floor(x0) + 4);
  });

  it('Wind walk lets the body through walls and holds it up on the air, for 10 s at full rank', () => {
    const g = newGame(), p = g.player;
    expect(atRank(NODE.wind_walk.active.time, 3)).toBe(10);
    g.progress.ranks.set('wind_walk', 1);
    const wall = { x: Math.floor(p.x) + 1, z: Math.floor(p.z) };
    g.world.set(wall.x, wall.z, { t: 'stone_wall', placed: true });
    expect(g.canEnter(wall.x + 0.5, wall.z + 0.5)).toBe(false);
    expect(g.actives.cast('wind_walk')).toBe(true);
    expect(g.canEnter(wall.x + 0.5, wall.z + 0.5)).toBe(true);
    const floor = g.standY(p.x, p.z);
    p.y = floor + 5;
    p.vy = 0;
    run(g, 1);
    expect(p.y).toBeGreaterThan(floor + 4.5);
  });
});

describe('Blossom sword spin and Ground slam', () => {
  it('the spin is Blossom sword spin, wider each rank', () => {
    expect(NODE.whirlwind.name).toBe('Blossom sword spin');
    expect(atRank(NODE.whirlwind.active.radius, 3)).toBeGreaterThan(atRank(NODE.whirlwind.active.radius, 1));
  });

  it('the slam leaps high, hangs, falls back onto the spot it left, and strikes what is round it', () => {
    const g = newGame(), p = g.player;
    g.progress.ranks.set('ground_slam', 1);
    const x0 = p.x, z0 = p.z, floor = g.standY(p.x, p.z), e = foe(g, 2, 0), rites = listen(g, 'rite');
    let struck = 0;
    const hit = g.actives.hit.bind(g.actives);
    g.actives.hit = (b, ...rest) => (b.enemy === e && struck++, hit(b, ...rest));
    expect(g.actives.cast('ground_slam', { x: p.x + 1, z: p.z })).toBe(true);
    let top = p.y;
    for (let t = 0; t < SLAM_RISE + SLAM_HANG + SLAM_FALL + 0.6; t += 0.02) {
      g.tick(0.02);
      top = Math.max(top, p.y);
    }
    expect(rites.map((r) => r.phase)).toEqual(['leap', 'hang', 'fall', 'impact', 'done']);
    expect(top).toBeGreaterThan(floor + 15);
    expect(p.x).toBeCloseTo(x0, 5);
    expect(p.z).toBeCloseTo(z0, 5);
    expect(struck).toBe(1);
    expect(g.actives.rite).toBeFalsy();
  });
});

describe('bow skills', () => {
  it('a bow skill goes on the bar only with a bow in the pack, and takes the bow up when cast', () => {
    const g = newGame();
    g.progress.ranks.set('volley', 1);
    g.inv.slots.fill(null);
    expect(g.assignSkill(0, 'volley')).toBe(false);
    withBow(g);
    g.selected = 0; // the stone in hand
    expect(g.assignSkill(0, 'volley')).toBe(true);
    expect(rangedOf(g.held)).toBeFalsy();
    expect(g.actives.cast('volley', { x: g.player.x + 6, z: g.player.z })).toBe(true);
    expect(rangedOf(g.held)).toBeTruthy();
  });

  it('Piercing shot looses a real arrow, carries its edge, and hits harder drawn to full', () => {
    const g = newGame();
    g.progress.ranks.set('piercing_shot', 1);
    withBow(g, 'fire_arrow');
    const shots = listen(g, 'pierceshot');
    const before = g.inv.count('fire_arrow');
    expect(g.actives.cast('piercing_shot', { x: g.player.x + 10, z: g.player.z, charge: 0 })).toBe(true);
    const quick = g.actives.shots.at(-1);
    expect(g.inv.count('fire_arrow')).toBe(before - 1);
    expect(shots[0].edge).toBe('ember');
    expect(quick.burn).toBeGreaterThan(0);
    ready(g);
    expect(g.actives.cast('piercing_shot', { x: g.player.x + 10, z: g.player.z, charge: 9 })).toBe(true);
    const full = g.actives.shots.at(-1);
    expect(full.power).toBeCloseTo(quick.power * 2, 5);
  });

  it('Hail of arrows covers more ground each rank', () => {
    expect(atRank(NODE.arrow_rain.active.radius, 3)).toBeGreaterThan(atRank(NODE.arrow_rain.active.radius, 1));
  });
});

describe('Fireball and Frost nova', () => {
  it('a charged fireball is bigger and stronger, and costs up to three times the mana', () => {
    const g = newGame(), p = g.player;
    g.progress.ranks.set('fireball', 1);
    let mana = p.mana;
    expect(g.actives.cast('fireball', { x: p.x + 8, z: p.z, charge: 0 })).toBe(true);
    const quickCost = mana - p.mana, quick = g.actives.shots.at(-1);
    ready(g);
    mana = p.mana;
    expect(g.actives.cast('fireball', { x: p.x + 8, z: p.z, charge: 9 })).toBe(true);
    const fullCost = mana - p.mana, full = g.actives.shots.at(-1);
    expect(fullCost).toBeCloseTo(quickCost * 3, 5);
    expect(full.size).toBeGreaterThan(1);
    expect(full.power).toBeGreaterThan(quick.power);
  });

  it('fire burns what grows', () => {
    const g = newGame(), p = g.player, tx = Math.floor(p.x) + 3, tz = Math.floor(p.z);
    g.world.set(tx, tz, { t: 'tree_red' });
    const seen = listen(g, 'scorch');
    expect(g.scorch(tx + 0.5, tz + 0.5, 1.5)).toBeGreaterThan(0);
    expect(g.world.get(tx, tz)).toBeFalsy();
    expect(seen[0].burned.some((q) => q.tree)).toBe(true);
  });

  it('Frost nova opens a circle, then slows what stands round the caster, wider each rank', () => {
    const g = newGame();
    expect(NODE.frost_nova.active.kind).toBe('nova');
    expect(atRank(NODE.frost_nova.active.radius, 3)).toBeGreaterThan(atRank(NODE.frost_nova.active.radius, 1));
    g.progress.ranks.set('frost_nova', 1);
    const e = foe(g, 3.5, 0);
    expect(g.actives.cast('frost_nova', { x: g.player.x, z: g.player.z })).toBe(true);
    run(g, 2);
    expect(e.slow ?? 0).toBeGreaterThan(0);
  });
});
