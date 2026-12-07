import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { NODE, atRank } from '../../src/game/progression/skilltree.js';
import { HAKI_STAGES } from '../../src/game/combat/haki.js';
import { ARMAMENT_MAX, RIFT_GESTURE } from '../../src/game/combat/actives.js';

// The Will and elemental rework: Armament Will's blows, Conqueror's Will's length, Thunder Call's reach,
// Dragon's Breath from the air, Gravity Crush's cross, the blizzard's slow, and Cosmic rift's cast.

const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.progress.level = 900;
  for (let i = 0; i < 140; i++) g.raiseStat('spirit');
  g.player.mana = g.maxMana;
  return g;
};
const learn = (g, id, rank = 1) => {
  if (NODE[id].questArt) g.progress.questArts.add(id);
  g.progress.ranks.set(id, rank);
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

describe('Will', () => {
  it('a blow in Armament Will shakes what stands near the one struck, and draws the hardening out, to 15 s', () => {
    const g = newGame();
    learn(g, 'armament_haki');
    expect(g.actives.cast('armament_haki')).toBe(true);
    const e = foe(g, 1.2, 0), near = foe(g, 2, 0.8), strikes = listen(g, 'hakistrike'), b = g.actives.buffOf('armament_haki');
    const left = b.t, hp = near.hp;
    g.attack(e);
    expect(strikes).toHaveLength(1);
    expect(near.hp).toBeLessThan(hp);
    expect(b.t).toBeGreaterThan(left);
    for (let i = 0; i < 60; i++) g.attack(e);
    expect(b.t).toBeLessThanOrEqual(ARMAMENT_MAX);
  });

  it('Conqueror\'s Will lasts longer each stage, 20 s at the last', () => {
    const time = NODE.conquerors_haki.active.time;
    expect(atRank(time, 1)).toBe(8);
    expect(atRank(time, HAKI_STAGES.length)).toBe(20);
  });
});

describe('elemental skills', () => {
  it('Thunder Call can be called past the usual circle', () => {
    expect(atRank(NODE.thunder_call.active.reach, 3)).toBeGreaterThan(30);
  });

  it('Dragon\'s Breath reaches down onto the ground from the air, and leaves it burning', () => {
    const g = newGame(), p = g.player;
    learn(g, 'dragon_breath');
    const cones = listen(g, 'skillcone');
    p.y = g.standY(p.x, p.z) + 10;
    expect(g.actives.cast('dragon_breath', { x: p.x + 6, z: p.z })).toBe(true);
    expect(cones[0].range).toBeGreaterThan(atRank(NODE.dragon_breath.active.range, 1) + 5);
    expect(g.actives.zones.some((z) => z.look === 'embers')).toBe(true);
  });

  it('Gravity Crush breaks the ground in a cross where it lands', () => {
    const g = newGame(), p = g.player;
    learn(g, 'gravity_crush');
    const cross = listen(g, 'groundcross');
    expect(g.actives.cast('gravity_crush', { x: p.x + 8, z: p.z })).toBe(true);
    run(g, 1);
    expect(cross).toHaveLength(1);
    expect(cross[0].arm).toBeGreaterThan(5);
  });

  it('the blizzard slows every foe in it', () => {
    const g = newGame(), p = g.player;
    learn(g, 'blizzard');
    const a = foe(g, 8, 0), b = foe(g, 10, 2);
    expect(g.actives.cast('blizzard', { x: p.x + 9, z: p.z + 1 })).toBe(true);
    run(g, 0.7);
    expect(a.slow ?? 0).toBeGreaterThan(0);
    expect(b.slow ?? 0).toBeGreaterThan(0);
  });
});

describe('Cosmic rift', () => {
  it('channels (shorter each rank), casts the hand down, then a crack drags foes in and closes on them', () => {
    expect(atRank(NODE.cosmic_rift.active.cast, 3)).toBeLessThan(atRank(NODE.cosmic_rift.active.cast, 1));
    const g = newGame(), p = g.player;
    learn(g, 'cosmic_rift');
    const rites = listen(g, 'rite');
    const x0 = p.x;
    expect(g.actives.cast('cosmic_rift', { x: p.x + 12, z: p.z })).toBe(true);
    run(g, 1);
    expect(g.actives.rite?.phase).toBe('channel');
    expect(p.x).toBeCloseTo(x0, 3);
    run(g, 1 + RIFT_GESTURE + 0.1);
    expect(rites.map((r) => r.phase)).toEqual(['channel', 'cast', 'open', 'done']);
    expect(g.actives.rite).toBeFalsy();
    // (spawned now: a creature spawned by hand does not stay long in the world)
    const rift = g.actives.zones.find((z) => z.look === 'rift'), e = foe(g, rift.x - p.x + 6, 0), hp = e.hp;
    e.stun = 100; // held where it stands, so only the crack moves it
    const d0 = Math.hypot(e.x - rift.x, e.z - rift.z);
    run(g, 0.5);
    expect(Math.hypot(e.x - rift.x, e.z - rift.z)).toBeLessThan(d0 - 1);
    run(g, 4);
    expect(e.hp).toBeLessThan(hp);
    expect(g.actives.zones.some((z) => z.look === 'rift')).toBe(false);
  });
});
