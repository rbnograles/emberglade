/**
 * @file fear.test.js — Tests for the passive Fear Aura (src/game/fear.js).
 *
 * What: covers the pure rules (who is cowed, the defiance odds, who is exempt), the spawn gate wired
 * into Game's chance spawners, and the per-pulse behaviour over living creatures.
 * Why: the aura touches every ambient spawner, so a regression here could silently empty (or flood)
 * the world. Benefit: locks in "scripted spawns are never affected" and "Uniques may defy".
 */
import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import {
  FearAura, cowedBy, defyChance, exemptFromFear, kindLevel,
  FEAR_AWAKEN, FEAR_RADIUS, FEAR_FLEE, DEFY_MAX, DEFY_MIN,
} from '../src/game/fear.js';

/** A quiet game with every timed spawner switched off, at the given level. */
const newGame = (level = 1) => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.denizenTimer = Infinity;
  g.progress.level = level;
  return g;
};

describe('fear aura rules', () => {
  it('sleeps below the awakening level', () => {
    expect(cowedBy('gloomling', FEAR_AWAKEN - 1)).toBe(false);
    expect(cowedBy('gloomling', FEAR_AWAKEN)).toBe(true);
  });

  it('cows only kinds strictly below the player level', () => {
    expect(kindLevel('brute')).toBe(10);
    expect(cowedBy('brute', 10)).toBe(false);
    expect(cowedBy('brute', 11)).toBe(true);
  });

  it('never cows the great tiers', () => {
    expect(cowedBy('griffin', 1000)).toBe(false); // one of the Twelve
    expect(cowedBy('hydra', 1000)).toBe(false); // a Legendary wanderer
  });

  it('lets only Uniques defy, likelier the closer they are', () => {
    expect(defyChance('gloomling', 50)).toBe(0);
    const near = defyChance('thornback', 40), far = defyChance('thornback', 400);
    expect(near).toBeGreaterThan(far);
    expect(near).toBeLessThanOrEqual(DEFY_MAX);
    expect(far).toBe(DEFY_MIN);
    expect(defyChance('thornback', 20)).toBe(0); // Lv 32 is above a Lv 20 player: not cowed at all
  });

  it('exempts scripted creatures', () => {
    for (const flag of ['quest', 'raid', 'home', 'disaster', 'keeper', 'unleashed']) expect(exemptFromFear({ [flag]: 1 })).toBe(true);
    expect(exemptFromFear({})).toBe(false);
  });
});

describe('fear aura spawn gate', () => {
  it('refuses lower-level chance spawns near the player', () => {
    const g = newGame(50), p = g.player;
    expect(g.spawnWild(p.x + 5, p.z, 'gloomling')).toBeNull();
    expect(g.enemies.length).toBe(0);
  });

  it('allows them outside the radius and before the aura awakens', () => {
    const g = newGame(50), p = g.player;
    expect(g.fear.allowSpawn('gloomling', p.x + FEAR_RADIUS + 5, p.z).ok).toBe(true);
    const young = newGame(1);
    expect(young.spawnWild(young.player.x + 5, young.player.z, 'gloomling')).not.toBeNull();
  });

  it('lets a Unique through as defiant when it wins its roll', () => {
    const g = newGame(40), p = g.player;
    g.fear.roll = () => 0; // always defies
    const e = g.spawnWild(p.x + 5, p.z, 'thornback');
    expect(e).not.toBeNull();
    expect(e.defiant).toBe(true);
    expect(e.rage).toBeGreaterThan(0);
    g.fear.roll = () => 0.99; // never defies
    expect(g.spawnWild(p.x + 6, p.z, 'thornback')).toBeNull();
  });

  it('leaves scripted spawnEnemy untouched', () => {
    const g = newGame(500), p = g.player;
    expect(g.spawnEnemy(p.x + 5, p.z, 'gloomling')).toBeTruthy();
  });
});

describe('fear aura pulse', () => {
  it('scares lower-level creatures into flight but not exempt or stronger ones', () => {
    const g = newGame(50), p = g.player;
    const weak = g.spawnEnemy(p.x + 4, p.z, 'gloomling');
    const raider = Object.assign(g.spawnEnemy(p.x - 4, p.z, 'gloomling'), { raid: true });
    const strong = g.spawnEnemy(p.x, p.z + 6, 'glasswalker'); // Lv 60 > 50
    g.fear.overawe();
    expect(weak.fear).toBe(FEAR_FLEE);
    expect(raider.fear ?? 0).toBe(0);
    expect(strong.fear ?? 0).toBe(0);
  });

  it('rolls a Unique once: defiant ones hunt, the rest flee', () => {
    const g = newGame(40), p = g.player;
    const a = g.spawnEnemy(p.x + 4, p.z, 'thornback');
    g.fear.roll = () => 0;
    g.fear.overawe();
    expect(a.defiant).toBe(true);
    expect(a.fear).toBe(0);
    const b = g.spawnEnemy(p.x - 4, p.z, 'thornback');
    g.fear.roll = () => 0.99;
    g.fear.overawe();
    expect(b.defiant).toBeFalsy();
    expect(b.fear).toBe(FEAR_FLEE);
    g.fear.roll = () => 0; // already rolled: no second chance
    g.fear.overawe();
    expect(b.defiant).toBeFalsy();
  });

  it('heralds the awakening once on crossing the level', () => {
    const said = [];
    const aura = new FearAura({ herald: (t) => said.push(t), progress: { level: 1 } });
    aura.levelled(FEAR_AWAKEN, FEAR_AWAKEN - 1);
    aura.levelled(FEAR_AWAKEN + 1, FEAR_AWAKEN);
    expect(said.filter((t) => t.includes('fear you')).length).toBe(1);
  });
});
