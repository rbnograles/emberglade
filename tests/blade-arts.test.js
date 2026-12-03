import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { BLADE_POSE, BLADE_DASH, BLADE_CUT, MARK_TIME, MARK_HEAL } from '../src/game/actives.js';
import { NODE } from '../src/game/skilltree.js';
import { skillShape } from '../src/render/skillaim.js';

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
      expect(events).toEqual(['pose', 'dash', 'cut']);
      run(g, BLADE_CUT + 0.1);
      expect(g.actives.blade).toBeNull();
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
  }

  it('leaves an X mark that grows for 5 s, then cleaves the path and the impact point, and the ground grows back', () => {
    const g = newGame();
    learn(g, 'dimensional_cleave');
    const p = g.player, x0 = p.x, z0 = p.z;
    expect(g.actives.cast('dimensional_cleave', { x: x0 + 30, z: z0 })).toBe(true);
    run(g, BLADE_POSE + BLADE_DASH + 0.05);
    expect(g.actives.bladeMarks).toHaveLength(1);
    const mark = g.actives.bladeMarks[0];
    expect(mark.time).toBe(MARK_TIME);
    const struck = [];
    const hit = g.actives.hit.bind(g.actives);
    g.actives.hit = (b, ...rest) => (struck.push(b.enemy), hit(b, ...rest));
    let cleave = null;
    g.on((type, d) => type === 'bladexcleave' && (cleave = d));
    run(g, MARK_TIME - 0.3);
    expect(cleave).toBeNull();
    // a foe that steps onto the path after the cut, just before the mark goes, is caught by the cleave
    const foe = g.spawnEnemy(mark.x + mark.ux * 10, mark.z + mark.uz * 10, 'brute');
    foe.hp = 1e9;
    run(g, 0.4);
    expect(cleave).not.toBeNull();
    expect(g.actives.bladeMarks).toHaveLength(0);
    expect(struck).toContain(foe); // caught on the path by the cleave
    const torn = g.shatteredGround.size;
    expect(torn).toBeGreaterThan(0); // trench and crater torn open...
    run(g, MARK_HEAL + 0.5);
    expect(g.shatteredGround.size).toBe(0); // ...and grown back right after
  });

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
