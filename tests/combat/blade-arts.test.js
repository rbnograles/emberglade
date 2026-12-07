import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { BLADE_POSE, BLADE_DASH, BLADE_CUT, BLADE_FLIGHT, BLADE_FALL, BLADE_ALOFT, BLADE_BAT, BLADE_DOME_START, BLADE_DOME_END, BLADE_DOME_TICK, BLADE_DOME_SHARE } from '../../src/game/combat/actives.js';
import { NODE } from '../../src/game/progression/skilltree.js';
import { skillShape } from '../../src/render/effects/skillaim.js';

// Dimensional Cleave and Divine Departure: stance, dash, cut on the ground; a 3 s untouchable charge in the air.
const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.progress.level = 900;
  for (let i = 0; i < 60; i++) g.raiseStat('spirit');
  g.player.mana = g.maxMana;
  return g;
};
const run = (g, seconds, dt = 0.02) => {
  for (let t = 0; t < seconds; t += dt) {
    g.player.hunger = g.player.thirst = 10;
    g.tick(dt);
  }
};
const learn = (g, id) => {
  g.progress.ranks.set(id, 1);
  g.progress.bar[0] = id;
};
// A brute held at (x, y, z) with health to spare: put back after the creatures move each tick (they
// move before the skills do), so the sword art finds it where the test put it.
const heldFoe = (g, x, z, y) => {
  const foe = g.spawnEnemy(x, z, 'brute', y);
  foe.hp = 1e9;
  const hold = () => Object.assign(foe, { x, z, y, vy: 0 });
  const update = g.updateEnemies.bind(g);
  g.updateEnemies = (dt) => {
    update(dt);
    hold();
  };
  return foe;
};
// The sword art's beats and every blow on `foe`, each with the time it came at.
const watch = (g, foe) => {
  const log = { clock: 0, beats: [], blows: [] };
  g.on((type, d) => type === 'bladeart' && log.beats.push({ ...d, at: log.clock }));
  const hit = g.actives.hit.bind(g.actives);
  g.actives.hit = (b, amount, o) => {
    if (b.enemy === foe) log.blows.push(log.clock);
    return hit(b, amount, o);
  };
  log.run = (seconds, dt = 0.02) => {
    for (let t = 0; t < seconds; t += dt, log.clock += dt) {
      g.player.hunger = g.player.thirst = 10;
      g.tick(dt);
    }
  };
  log.beat = (phase) => log.beats.find((d) => d.phase === phase);
  return log;
};

describe('sword arts', () => {
  for (const id of ['dimensional_cleave', 'divine_departure']) {
    it(`${id} on the ground: holds a stance, dashes toward the aim, then cuts`, () => {
      const g = newGame();
      expect(g.inNeutralZone).toBe(false);
      learn(g, id);
      const p = g.player, x0 = p.x, z0 = p.z;
      expect(g.inAir).toBe(false);
      const events = [];
      g.on((type, d) => type === 'bladeart' && events.push(d.phase));
      expect(g.actives.cast(id, { x: x0 + 20, z: z0 })).toBe(true);
      expect(g.actives.blade.phase).toBe('pose');
      expect(g.actives.immune).toBe(true);
      run(g, BLADE_POSE * 0.8);
      expect(Math.hypot(p.x - x0, p.z - z0)).toBeLessThan(0.05); // still in the stance
      run(g, BLADE_POSE * 0.2 + BLADE_DASH + 0.05);
      expect(p.x - x0).toBeGreaterThan(1); // dashed toward the aim (walls may cut it short)
      expect(events.slice(0, 3)).toEqual(['pose', 'dash', 'cut']);
      run(g, BLADE_CUT + 0.1);
      expect(events).toEqual(['pose', 'dash', 'cut', 'land']); // the crescent arrives, and the cut lands
      expect(g.actives.blade).toBeNull();
    });

    it(`${id} on the ground: cuts as the crescent arrives, and bats the one aimed at to the far end of the cut, into the burst`, () => {
      const g = newGame();
      learn(g, id);
      const p = g.player, a = NODE[id].active;
      // further down the cut than the dash goes, so the cut (not the dash) reaches it
      const fx = p.x + a.dash + 6, fz = p.z, foe = heldFoe(g, fx, fz, g.ground(fx, fz));
      const log = watch(g, foe), body = g.arrowTargets().find((t) => t.enemy === foe);
      let at = null;
      g.on((type, d) => type === 'bladeart' && d.phase === 'land' && (at = { x: foe.x, z: foe.z }));
      expect(g.actives.cast(id, { x: fx, z: fz, body })).toBe(true);
      log.run(BLADE_POSE + BLADE_DASH + BLADE_CUT + BLADE_BAT + 0.1);
      const cut = log.beat('cut'), bat = log.beat('bat'), land = log.beat('land');
      expect(cut.travel).toBe(BLADE_FLIGHT);
      expect(bat.at - cut.at).toBeGreaterThanOrEqual(BLADE_FLIGHT - 0.001); // not before the crescent gets there
      expect(land.at - bat.at).toBeGreaterThanOrEqual(BLADE_BAT - 0.001); // the burst once the bat is done
      expect(log.blows.slice(0, 2)).toEqual([bat.at, land.at]); // the cut as it arrives, then the burst
      expect(Math.hypot(land.x - cut.tx, land.z - cut.tz)).toBeLessThan(0.5); // the burst at the far end of the cut
      expect(Math.hypot(at.x - land.x, at.z - land.z)).toBeLessThan(0.5); // and it was batted into the middle of it
      expect(land.aloft).toBe(false);
      expect(land.hits).toBeGreaterThanOrEqual(2);
    });

    it(`${id} on the ground: bats what the cut strikes into the burst, which goes off as it comes down`, () => {
      const g = newGame();
      learn(g, id);
      const p = g.player, a = NODE[id].active;
      // on the cut's path, near its start, not the one aimed at
      const fx = p.x + a.dash + 3, fz = p.z, foe = g.spawnEnemy(fx, fz, 'brute', g.ground(fx, fz));
      foe.hp = 1e9;
      const log = watch(g, foe);
      let at = null, peak = -Infinity;
      g.on((type, d) => type === 'bladeart' && d.phase === 'land' && (at = { x: foe.x, z: foe.z }));
      expect(g.actives.cast(id, { x: p.x + 30, z: p.z })).toBe(true);
      for (let t = 0; t < BLADE_POSE + BLADE_DASH + BLADE_CUT + BLADE_BAT + 0.1; t += 0.02) {
        log.run(0.02);
        if (g.actives.blade?.phase === 'bat') peak = Math.max(peak, foe.y - g.standY(foe.x, foe.z));
        expect(g.actives.immune || !g.actives.blade).toBe(true);
      }
      const bat = log.beat('bat'), land = log.beat('land');
      expect(bat.flung).toHaveLength(1);
      expect(peak).toBeGreaterThan(1.5); // up and over, not dragged along the ground
      expect(Math.hypot(at.x - land.x, at.z - land.z)).toBeLessThan(a.burst); // it came down in the burst
      expect(Math.hypot(at.x - fx, at.z - fz)).toBeGreaterThan(5); // a long way from where it was struck
      expect(log.blows.slice(0, 2)).toEqual([bat.at, land.at]); // struck by the cut, then by the burst it was batted into
      expect(g.actives.blade).toBeNull();
    });

    it(`${id}: bats a great creature into the burst too, and the dome burns what stays inside it`, () => {
      const g = newGame();
      learn(g, id);
      const p = g.player, a = NODE[id].active;
      const fx = p.x + a.dash + 3, fz = p.z, foe = g.spawnEnemy(fx, fz, 'peryton', g.ground(fx, fz));
      foe.hp = 1e9;
      const log = watch(g, foe);
      const blows = [];
      const hit = g.actives.hit.bind(g.actives);
      g.actives.hit = (b, amount, o) => (b.enemy === foe && blows.push(amount), hit(b, amount, o));
      expect(g.actives.cast(id, { x: p.x + 30, z: p.z })).toBe(true);
      // held still in the dome once batted in, so every pulse finds it
      let land = null;
      g.on((type, d) => type === 'bladeart' && d.phase === 'land' && (land = { x: foe.x, z: foe.z, y: foe.y }));
      const update = g.updateEnemies.bind(g);
      g.updateEnemies = (dt) => (update(dt), land && Object.assign(foe, land));
      log.run(BLADE_POSE + BLADE_DASH + BLADE_CUT + BLADE_BAT + BLADE_DOME_END + 0.2);
      expect(log.beat('bat').flung).toHaveLength(1);
      expect(Math.hypot(land.x - fx, land.z - fz)).toBeGreaterThan(5); // batted on, great as it is
      const pulses = Math.floor((BLADE_DOME_END - BLADE_DOME_START) / BLADE_DOME_TICK) + 1;
      expect(blows).toHaveLength(2 + pulses); // the cut, the burst, then one blow each pulse of the dome
      expect(blows[2] / blows[0]).toBeCloseTo(BLADE_DOME_SHARE, 5);
    });

    it(`${id}: dashes through a wall in its way`, () => {
      const g = newGame();
      learn(g, id);
      const p = g.player, x0 = p.x, z0 = p.z;
      for (let dz = -2; dz <= 2; dz++) g.world.set(Math.floor(x0) + 2, Math.floor(z0) + dz, { t: 'stone_wall', placed: true });
      expect(g.blocked(x0 + 2.5, z0)).toBe(true);
      expect(g.actives.cast(id, { x: x0 + 30, z: z0 })).toBe(true);
      run(g, BLADE_POSE + BLADE_DASH + 0.05);
      expect(p.x - x0).toBeGreaterThan(NODE[id].active.dash - 0.5); // the whole dash, through the wall
    });

    it(`${id} in the air: hangs untouchable for the charge, then strikes where the cursor points`, () => {
      const g = newGame();
      expect(g.inNeutralZone).toBe(false);
      learn(g, id);
      const p = g.player;
      p.y = g.standY(p.x, p.z) + 12;
      expect(g.inAir).toBe(true);
      const y0 = p.y;
      expect(g.actives.cast(id, { x: p.x + 10, z: p.z })).toBe(true);
      const b = g.actives.blade;
      expect(b.air).toBe(true);
      expect(b.phase).toBe('charge');
      // the cursor moves while charging; the strike follows it
      g.actives.adjustBladeArt({ x: p.x, z: p.z + 15 });
      const health = p.health;
      g.hurt(50, { x: p.x + 1, z: p.z });
      expect(p.health).toBe(health); // nothing touches the charging caster
      run(g, NODE[id].active.charge - 0.1);
      expect(g.actives.blade.phase).toBe('charge');
      expect(Math.abs(p.y - y0)).toBeLessThan(0.01); // no falling while charging
      let cut = null;
      g.on((type, d) => type === 'bladeart' && d.phase === 'cut' && (cut = d));
      run(g, 0.2);
      expect(cut).not.toBeNull();
      expect(cut.air).toBe(true);
      expect(cut.tz - p.z).toBeGreaterThan(10); // aimed where the cursor last pointed
      expect(Math.abs(cut.tx - p.x)).toBeLessThan(0.5);
    });

    it(`${id} in the air: keeps to a creature in flight, cuts it up there, then bats it down and on into the burst`, () => {
      const g = newGame();
      learn(g, id);
      const p = g.player;
      p.y = g.standY(p.x, p.z) + 12;
      const fx = p.x + 14, fz = p.z, fy = g.standY(fx, fz) + 9, foe = heldFoe(g, fx, fz, fy);
      const log = watch(g, foe);
      let at = null;
      g.on((type, d) => type === 'bladeart' && d.phase === 'land' && (at = { x: foe.x, y: foe.y, z: foe.z }));
      expect(g.actives.cast(id, { x: fx, z: fz })).toBe(true);
      // the cursor on the creature: the strike keeps to it, up at its height
      expect(g.actives.adjustBladeArt({ x: fx, z: fz, body: g.arrowTargets().find((t) => t.enemy === foe) })).toBe(true);
      expect(g.actives.blade.aloft).toBe(true);
      expect(g.actives.blade.ty).toBeGreaterThan(g.standY(fx, fz) + BLADE_ALOFT);
      log.run(NODE[id].active.charge + BLADE_CUT + BLADE_BAT + 0.1);
      const cut = log.beat('cut'), bat = log.beat('bat'), land = log.beat('land');
      expect(cut.travel).toBe(BLADE_FALL);
      expect(cut.ty).toBeGreaterThan(fy); // the crescent goes across to it, not down to the ground
      expect(land.aloft).toBe(false); // batted down out of the sky
      expect(land.x - fx).toBeGreaterThan(NODE[id].active.burst); // and on past where it flew
      expect(at.y).toBeLessThan(fy - 5); // brought down out of the sky
      expect(Math.hypot(at.x - land.x, at.z - land.z)).toBeLessThan(0.5);
      expect(log.blows.slice(0, 2)).toEqual([bat.at, land.at]); // the cut, and the burst after the bat
    });
  }

  it('charges more mana the higher the tier, and for every rank past the first', () => {
    const m = (id) => NODE[id].active.mana;
    expect(m('flash_step')).toBeLessThan(m('dimensional_cleave'));
    expect(m('dimensional_cleave')).toBeLessThan(m('divine_departure'));
    expect(m('s_heaven_slash')).toBeLessThan(m('ss_cataclysm'));
    expect(m('ss_cataclysm')).toBeLessThan(m('sss_star_judgment'));
    expect(m('sss_star_judgment')).toBeLessThan(m('ex_decree'));
    expect(m('fireball')).toBeLessThan(m('chain_lightning'));
    expect(m('chain_lightning')).toBeLessThan(m('meteor'));
    const g = newGame();
    learn(g, 'divine_departure');
    const one = g.actives.manaCost('divine_departure');
    g.progress.ranks.set('divine_departure', 3);
    expect(g.actives.manaCost('divine_departure')).toBe(Math.round(one * 1.2));
  });

  it('previews the whole dash and cut as one strip', () => {
    const a = NODE.dimensional_cleave.active;
    expect(skillShape(a, (v) => (Array.isArray(v) ? v[0] : v))).toEqual({ mode: 'strip', length: a.dash + a.length[0], width: a.width });
  });
});
