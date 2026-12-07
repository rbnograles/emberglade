import { describe, it, expect } from 'vitest';
import { Game, DAY_SECONDS } from '../../src/game/simulation/game.js';
import { METEOR_RELEASE, METEOR_HEAL, STAR_DESCEND } from '../../src/game/combat/actives.js';
import { NODE, atRank } from '../../src/game/progression/skilltree.js';
import { skillShape } from '../../src/render/effects/skillaim.js';
import { SkillCam } from '../../src/render/cameras/skillcam.js';

// The meteor series: Meteor and Meteor Fall channel in a circle, cast a hand down, then the meteor falls
// and shatters the ground for ten minutes; Meteor Call rains small meteors on creatures round the caster;
// Starfall lifts the caster into the sky and rains stars on the point aimed at.
const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.progress.level = 900;
  g.time = 0.7; // night: the brutes held as targets burn away in daylight
  for (let i = 0; i < 120; i++) g.raiseStat('spirit');
  g.player.mana = g.maxMana;
  return g;
};
const learn = (g, id, rank = 1) => g.progress.ranks.set(id, rank);
const heldFoe = (g, x, z) => {
  const foe = g.spawnEnemy(x, z, 'brute');
  foe.hp = 1e9;
  const update = g.updateEnemies.bind(g);
  g.updateEnemies = (dt) => {
    update(dt);
    Object.assign(foe, { x, z });
  };
  return foe;
};
const watch = (g) => {
  const log = { clock: 0, beats: [] };
  g.on((type, d) => type === 'meteorcast' && log.beats.push({ ...d, at: log.clock }));
  log.run = (seconds, dt = 0.02) => {
    for (let t = 0; t < seconds; t += dt, log.clock += dt) {
      g.player.hunger = g.player.thirst = 10;
      g.tick(dt);
    }
  };
  log.beat = (phase) => log.beats.find((d) => d.phase === phase);
  return log;
};

describe('meteor series', () => {
  for (const id of ['meteor', 'meteor_fall']) {
    it(`${id}: channels in place, casts the hand down, then the meteor falls and lands once`, () => {
      const g = newGame(), p = g.player;
      learn(g, id);
      const foe = heldFoe(g, p.x + 10, p.z), log = watch(g), x = p.x, z = p.z;
      let blows = 0;
      const hit = g.actives.hit.bind(g.actives);
      g.actives.hit = (b, amount, o) => {
        if (b.enemy === foe) blows++;
        return hit(b, amount, o);
      };
      expect(g.actives.cast(id, { x: foe.x, z: foe.z })).toBe(true);
      expect(g.actives.meteor.phase).toBe('channel');
      log.run(1);
      expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(0.05);
      expect(g.actives.blocker('fireball')).toMatch(/being cast/);
      const a = NODE[id].active;
      log.run(2 + METEOR_RELEASE + atRank(a.fall, 1) + 0.3);
      expect(log.beats.map((d) => d.phase)).toEqual(['channel', 'release', 'fall', 'land']);
      expect(log.beat('release').at).toBeCloseTo(2, 1);
      expect(log.beat('land').at - log.beat('fall').at).toBeCloseTo(atRank(a.fall, 1), 1);
      expect(blows).toBe(1);
      expect(g.actives.meteor).toBe(null);
      expect(g.actives.zones).toHaveLength(0);
    });
  }

  it('casts faster at higher ranks', () => {
    const times = [1, 2, 3].map((rank) => {
      const g = newGame();
      learn(g, 'meteor', rank);
      const log = watch(g);
      g.actives.cast('meteor', { x: g.player.x + 8, z: g.player.z });
      log.run(2.2);
      return log.beat('release').at;
    });
    expect(times[0]).toBeGreaterThan(times[1]);
    expect(times[1]).toBeGreaterThan(times[2]);
  });

  it('draws its mana into the circle over the channel, all of it by the release', () => {
    const g = newGame(), p = g.player;
    learn(g, 'meteor');
    g.actives.tick = ((tick) => (dt) => {
      const full = g.maxMana;
      tick(dt);
      return full;
    })(g.actives.tick.bind(g.actives));
    const cost = g.actives.manaCost('meteor'), start = p.mana;
    g.actives.cast('meteor', { x: p.x + 8, z: p.z });
    expect(p.mana).toBe(start);
    g.actives.tick(1);
    expect(start - p.mana).toBeGreaterThan(cost * 0.3);
    expect(start - p.mana).toBeLessThan(cost * 0.8);
    g.actives.tick(1.05);
    expect(g.actives.meteor.phase).toBe('release');
    expect(g.actives.meteor.owed).toBe(0);
  });

  it('shatters the ground where it lands, and the ground comes back after ten minutes of play', () => {
    const g = newGame(), p = g.player;
    learn(g, 'meteor_fall');
    const log = watch(g);
    g.actives.cast('meteor_fall', { x: p.x + 10, z: p.z });
    log.run(2 + METEOR_RELEASE + NODE.meteor_fall.active.fall + 0.3);
    expect(g.shatteredGround.size).toBeGreaterThan(0);
    const heal = METEOR_HEAL / (DAY_SECONDS * (g.rules.dayLength ?? 1));
    const at = Math.min(...[...g.shatteredGround.values()].map((e) => e.at));
    expect(at - (g.day + g.time)).toBeGreaterThan(heal * 0.95);
    expect(at - (g.day + g.time)).toBeLessThan(heal * 1.01);
  });

  it('Meteor Call strikes creatures round the caster, as Starfall does', () => {
    const g = newGame(), p = g.player;
    learn(g, 'meteor_call');
    expect(NODE.meteor_call.active.self).toBe(true);
    const foe = heldFoe(g, p.x + 5, p.z + 2), hp = foe.hp;
    expect(g.actives.cast('meteor_call', { x: p.x - 20, z: p.z })).toBe(true);
    watch(g).run(3);
    expect(foe.hp).toBeLessThan(hp);
    expect(g.actives.zones).toHaveLength(0);
  });

  it('aims Meteor and Meteor Fall at a spot, and Meteor Call round the caster', () => {
    const pick = (v) => atRank(v, 1);
    expect(skillShape(NODE.meteor.active, pick)).toEqual({ mode: 'target', radius: 5 });
    expect(skillShape(NODE.meteor_fall.active, pick)).toEqual({ mode: 'target', radius: 6 });
    expect(skillShape(NODE.meteor_call.active, pick)).toEqual({ mode: 'self', radius: 9 });
  });

  it('moves the camera in on the caster, round to the face, then up to the sky and out to the landing', () => {
    const g = newGame(), cam = new SkillCam(g), p = g.player;
    learn(g, 'meteor');
    g.actives.cast('meteor', { x: p.x + 8, z: p.z });
    expect(cam.name).toBe('meteorChannel');
    let front = 0, look = 0, dist = 1;
    for (let t = 0; t < 2.45; t += 0.02) {
      g.actives.tick(0.02);
      const now = cam.update(0.02);
      front = Math.max(front, now.front);
      dist = Math.min(dist, now.dist);
    }
    expect(dist).toBeLessThan(0.52);
    expect(front).toBeGreaterThan(0.9);
    expect(cam.name).toBe('meteorSky');
    // the gaze is locked on the meteor for the whole of its fall
    let track = 1;
    for (let t = 0; t < 1; t += 0.02) look = Math.max(look, cam.update(0.02).track);
    for (let t = 1; t < 2.3; t += 0.02) track = Math.min(track, cam.update(0.02).track);
    expect(look).toBeGreaterThan(0.95);
    expect(track).toBeGreaterThan(0.95);
    for (let t = 0; t < 3; t += 0.02) cam.update(0.02);
    expect(cam.active).toBe(false);
  });

  it('falls slowly enough to follow: over two seconds from the sky', () => {
    expect(NODE.meteor.active.fall).toBeGreaterThanOrEqual(2);
    expect(NODE.meteor_fall.active.fall).toBeGreaterThanOrEqual(2);
  });

  it('Starfall lifts the caster into the sky, rains stars on the point aimed at, then sets them down', () => {
    const g = newGame(), p = g.player;
    learn(g, 'starfall');
    const a = NODE.starfall.active, y0 = p.y, x0 = p.x, z0 = p.z;
    const foe = heldFoe(g, p.x + 14, p.z), hp = foe.hp;
    const log = watch(g);
    expect(g.actives.cast('starfall', { x: foe.x, z: foe.z })).toBe(true);
    expect(g.actives.blocker('meteor')).toMatch(/being cast/);
    log.run(a.cast + 0.1);
    expect(p.y - y0).toBeGreaterThan(a.rise * 0.95);
    expect(g.actives.immune).toBe(true);
    expect(Math.hypot(p.x - x0, p.z - z0)).toBeLessThan(0.05); // held where they rose
    const zone = g.actives.zones.find((z) => z.shower);
    expect(zone.x).toBeCloseTo(foe.x);
    expect(zone.z).toBeCloseTo(foe.z);
    log.run(a.time * 0.5);
    expect(p.y - y0).toBeGreaterThan(a.rise * 0.9); // still hanging in the sky through the shower
    expect(foe.hp).toBeLessThan(hp);
    log.run(a.time * 0.5 + 0.4 + STAR_DESCEND + 0.2);
    expect(g.actives.meteor).toBe(null);
    expect(g.actives.immune).toBe(false);
    expect(Math.abs(p.y - g.topAt(p.x, p.z))).toBeLessThan(0.6);
    expect(['channel', 'shower', 'descend', 'done'].map((ph) => !!log.beat(ph))).toEqual([true, true, true, true]);
  });

  it('aims Starfall at a spot, and moves the camera low and up as the caster rises, then wide on the shower', () => {
    expect(skillShape(NODE.starfall.active, (v) => atRank(v, 1))).toEqual({ mode: 'target', radius: 12 });
    const g = newGame(), cam = new SkillCam(g), p = g.player;
    learn(g, 'starfall');
    g.actives.cast('starfall', { x: p.x + 12, z: p.z });
    expect(cam.name).toBe('starRise');
    for (let t = 0; t < 2; t += 0.02) (g.actives.tick(0.02), cam.update(0.02));
    expect(cam.name).toBe('starShower');
    for (let t = 0; t < 7.5; t += 0.02) (g.actives.tick(0.02), cam.update(0.02));
    for (let t = 0; t < 1.5; t += 0.02) (g.actives.tick(0.02), cam.update(0.02));
    expect(cam.active).toBe(false);
  });
});
