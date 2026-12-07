import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { NODE } from '../../src/game/progression/skilltree.js';
import {
  DECREE_RISE, DECREE_RELEASE, DECREE_DESCEND, DECREE_LIFT, CLEAVE_POISE, CLEAVE_RAISE, CLEAVE_STRIKE, CLEAVE_WAVE,
  NOVA_CIRCLE, NOVA_EVERY, JUDGMENT_OPEN, JUDGMENT_FALL, SOVEREIGN_HOVER, heldTillSlain,
} from '../../src/game/combat/actives.js';
import { skillShape } from '../../src/render/effects/skillaim.js';

const newGame = (level = 1000, rank = 'EX') => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.progress.level = level;
  g.guild.rank = rank;
  for (let i = 0; i < 100; i++) g.raiseStat('spirit');
  g.player.mana = g.maxMana;
  return g;
};
const run = (g, seconds, dt = 0.02, each = null) => {
  for (let t = 0; t < seconds; t += dt) {
    g.player.hunger = g.player.thirst = 10;
    g.tick(dt);
    each?.();
  }
};
const listen = (g, type) => {
  const out = [];
  g.on((t, d) => t === type && out.push(d));
  return out;
};

describe('Decree of ending', () => {
  it('rises in its circle, strikes everything in reach with chained lightning, and comes back down', () => {
    const g = newGame(), p = g.player, y0 = p.y, rites = listen(g, 'rite');
    const near = [0, 1, 2].map((i) => g.spawnEnemy(p.x + 6 + i, p.z, 'gloomling'));
    expect(NODE.ex_decree.active.cd).toBe(90);
    expect(g.actives.cast('ex_decree', { dx: 1, dz: 0 })).toBe(true);
    expect(g.actives.immune).toBe(true);
    run(g, DECREE_RISE * 0.9);
    expect(p.y).toBeGreaterThan(y0 + DECREE_LIFT * 0.8); // levitating
    for (const e of near) expect(g.enemies).toContain(e); // nothing struck yet
    run(g, 0.3);
    for (const e of near) expect(g.enemies).not.toContain(e);
    const release = rites.find((d) => d.phase === 'release');
    expect(release.at.length).toBeGreaterThanOrEqual(3); // the lightning knows where each one stood
    run(g, DECREE_RELEASE + DECREE_DESCEND + 0.2);
    expect(rites.map((d) => d.phase)).toEqual(['rise', 'release', 'descend', 'done']);
    expect(g.actives.rite).toBe(null);
    expect(Math.abs(p.y - y0)).toBeLessThan(0.3);
  });
});

describe('Sovereign form', () => {
  it('lasts 40 s on a 2:45 cooldown, and floats the body over the ground the whole time', () => {
    const g = newGame(), p = g.player;
    expect(g.actives.cast('ex_form', { dx: 1, dz: 0 })).toBe(true);
    expect(NODE.ex_form.active.cd).toBe(165);
    expect(g.actives.buffOf('ex_form').t).toBe(40);
    const fall = () => g.physics(0.02, false); // main.js runs the body's physics each frame
    run(g, 2, 0.02, fall);
    expect(p.y - g.standY(p.x, p.z)).toBeCloseTo(SOVEREIGN_HOVER, 1);
    expect(g.actives.immune).toBe(true);
    g.actives.buffs = [];
    run(g, 2, 0.02, fall);
    expect(p.y - g.standY(p.x, p.z)).toBeLessThan(0.1); // back on its feet
  });
});

describe('The world stands still', () => {
  it('holds everything below Legendary III until it is slain', () => {
    const g = newGame(), p = g.player, ends = listen(g, 'stillend');
    g.time = 0.6; // night, so daylight does not burn the night creatures away
    const a = g.spawnEnemy(p.x + 8, p.z, 'gloomling'), b = g.spawnEnemy(p.x - 8, p.z, 'brute');
    expect(heldTillSlain('gloomling')).toBe(true);
    expect(g.actives.cast('ex_stillworld', { dx: 1, dz: 0 })).toBe(true);
    run(g, 30, 0.1, () => (g.time = 0.6));
    for (const e of [a, b]) {
      expect(g.enemies).toContain(e);
      expect(e.stun).toBeGreaterThan(0); // still frozen long after the old 10 s
    }
    g.actives.cool = {};
    p.mana = g.maxMana;
    expect(g.actives.blocker('ex_stillworld')).toMatch(/already/);
    a.hp = 0;
    g.killEnemy(a);
    run(g, 0.2);
    expect(g.actives.still).not.toBe(null);
    b.hp = 0;
    g.killEnemy(b);
    run(g, 0.2);
    expect(g.actives.still).toBe(null);
    expect(ends.length).toBe(1);
  });
});

describe('Heaven cleave', () => {
  it('poses without dashing, raises the sword, then cleaves the ground for two months; once per fight', () => {
    const g = newGame(800, 'S'), p = g.player, x0 = p.x, z0 = p.z, rites = listen(g, 'rite');
    const foe = g.spawnEnemy(p.x + 12, p.z, 'brute'), hp = foe.hp;
    expect(g.actives.cast('s_heaven_slash', { x: p.x + 20, z: p.z, dx: 1, dz: 0 })).toBe(true);
    run(g, CLEAVE_POISE + CLEAVE_RAISE + CLEAVE_STRIKE + CLEAVE_WAVE + 0.5);
    expect(Math.hypot(p.x - x0, p.z - z0)).toBeLessThan(0.2); // no dash
    expect(rites.map((d) => d.phase)).toEqual(['poise', 'raise', 'strike', 'wave', 'done']);
    expect(g.enemies.includes(foe) ? foe.hp : 0).toBeLessThan(hp);
    const scars = [...g.shatteredGround.values()];
    expect(scars.length).toBeGreaterThan(20);
    expect(Math.min(...scars.map((s) => s.at)) - g.day - g.time).toBeGreaterThan(59);
    g.engage();
    g.actives.cool = {};
    p.mana = g.maxMana;
    expect(g.actives.blocker('s_heaven_slash')).toMatch(/spent/);
    g.combatTimer = 0;
    run(g, 0.1);
    expect(g.actives.blocker('s_heaven_slash')).toBe('');
  });
});

describe('Cataclysmic nova', () => {
  it('draws its circle, then erupts ring by ring outward, burning what it strikes', () => {
    const g = newGame(800, 'SS'), p = g.player, rings = listen(g, 'novaring');
    const foe = g.spawnEnemy(p.x + 10, p.z, 'brute'), hp = foe.hp;
    expect(g.actives.cast('ss_cataclysm', { dx: 1, dz: 0 })).toBe(true);
    run(g, NOVA_CIRCLE - 0.1);
    expect(rings.length).toBe(0);
    run(g, 0.2 + NOVA_EVERY * 20);
    expect(rings[0].ring).toBe(0);
    for (let i = 1; i < rings.length; i++) expect(rings[i].d).toBeGreaterThan(rings[i - 1].d);
    expect(foe.hp).toBeLessThan(hp);
    // wider at a higher level
    expect(g.actives.novaRadius(NODE.ss_cataclysm.active)).toBeGreaterThan(g.actives.novaRadius({ ...NODE.ss_cataclysm.active, grow: 0 }));
  });
});

describe('Celestial judgment', () => {
  it('opens the heavens, drops the sword where it is aimed, and the sword\'s aura burns on', () => {
    const g = newGame(1000, 'SSS'), p = g.player, rites = listen(g, 'rite');
    const foe = g.spawnEnemy(p.x + 8, p.z, 'golem'), hp = foe.hp;
    expect(g.actives.cast('sss_star_judgment', { x: foe.x, z: foe.z })).toBe(true);
    run(g, JUDGMENT_OPEN * 0.9);
    expect(foe.hp).toBe(hp);
    run(g, JUDGMENT_OPEN * 0.1 + JUDGMENT_FALL + 0.1);
    expect(rites.map((d) => d.phase)).toEqual(['open', 'fall', 'land']);
    expect(foe.hp).toBeLessThan(hp);
    expect(g.actives.zones.some((z) => z.sword)).toBe(true);
    expect(skillShape(NODE.sss_star_judgment.active).mode).toBe('target');
  });
});
