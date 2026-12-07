import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { NODE } from '../../src/game/progression/skilltree.js';
import { SkillCam, MOVES, SKILL_MOVES, REST } from '../../src/render/cameras/skillcam.js';
import { BLADE_POSE, BLADE_DASH, BLADE_CUT } from '../../src/game/combat/actives.js';

// The big skills' camera moves (render/skillcam.js): laid over the follow camera and always back at rest.
const stubGame = () => {
  const listeners = [];
  return { listeners, on: (fn) => listeners.push(fn), emit: (t, d) => listeners.forEach((fn) => fn(t, d)), topAt: () => 3, actives: { blade: null } };
};
const runCam = (cam, seconds, dt = 1 / 60, each = null) => {
  for (let t = 0; t < seconds; t += dt) {
    cam.update(dt);
    each?.(cam.now);
  }
};

describe('skill camera moves', () => {
  it('names only active skills, and moves that exist', () => {
    for (const [id, move] of Object.entries(SKILL_MOVES)) {
      expect(NODE[id]?.active, id).toBeTruthy();
      expect(MOVES[move], move).toBeTruthy();
    }
  });

  it('ends every move that does not hold back at rest', () => {
    for (const [name, move] of Object.entries(MOVES)) {
      if (move.hold) continue;
      const last = move.beats[move.beats.length - 1][1];
      expect({ ...last, yaw: last.yaw % (Math.PI * 2) }, name).toEqual(REST);
      for (let i = 1; i < move.beats.length; i++) expect(move.beats[i][0], name).toBeGreaterThan(move.beats[i - 1][0]);
    }
  });

  it('pulls up and back over a great blast, then comes back to rest', () => {
    const g = stubGame(), cam = new SkillCam(g);
    expect(cam.active).toBe(false);
    g.emit('rite', { kind: 'nova', phase: 'erupt', tx: 4, tz: 0 });
    let far = 0, high = 0;
    runCam(cam, 3, 1 / 60, (p) => { far = Math.max(far, p.dist); high = Math.max(high, p.pitch); });
    expect(far).toBeGreaterThan(1.5);
    expect(high).toBeGreaterThan(0.3);
    expect(cam.now).toEqual(REST);
    expect(cam.active).toBe(false);
  });

  it('goes once round the hero for a transformation and ends facing as it began', () => {
    const g = stubGame(), cam = new SkillCam(g);
    g.emit('skill', { id: 'ex_form' });
    let most = 0;
    runCam(cam, 3, 1 / 60, (p) => (most = Math.max(most, p.yaw)));
    expect(most).toBeCloseTo(Math.PI * 2, 1);
    expect(cam.now.yaw).toBe(0);
  });

  it('looks toward where a sky strike is aimed, on the ground there', () => {
    const g = stubGame(), cam = new SkillCam(g);
    g.actives = { rite: { kind: 'judgment' } }; // held while the heavens open
    g.emit('rite', { kind: 'judgment', phase: 'open', tx: 30, ty: 3, tz: -12 });
    expect(cam.at).toEqual({ x: 30, y: 3, z: -12 });
    runCam(cam, 0.8);
    expect(cam.now.focus).toBeGreaterThan(0.3);
    expect(cam.now.pitch).toBeLessThan(0); // low, so the sky over the aim fills the view
    expect(cam.now.look).toBeGreaterThan(0.3);
  });

  it('leaves a skill without a move alone', () => {
    const g = stubGame(), cam = new SkillCam(g);
    g.emit('skill', { id: 'mend' });
    expect(cam.active).toBe(false);
  });

  it('follows a sword art by phase, and lets go once it is over', () => {
    const g = new Game({ seed: 1 });
    g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
    g.progress.level = 900;
    for (let i = 0; i < 60; i++) g.raiseStat('spirit');
    g.player.mana = g.maxMana;
    g.progress.ranks.set('dimensional_cleave', 1);
    const cam = new SkillCam(g), seen = [];
    const step = (seconds) => {
      for (let t = 0; t < seconds; t += 0.02) {
        g.player.hunger = g.player.thirst = 10;
        g.tick(0.02);
        cam.update(0.02);
        if (cam.name && seen.at(-1) !== cam.name) seen.push(cam.name);
      }
    };
    expect(g.actives.cast('dimensional_cleave', { x: g.player.x + 20, z: g.player.z })).toBe(true);
    step(BLADE_POSE + BLADE_DASH + BLADE_CUT + 3);
    expect(seen.slice(0, 3)).toEqual(['bladePose', 'bladeDash', 'bladeCut']);
    expect(g.actives.blade).toBe(null);
    expect(cam.active).toBe(false);
  });
});
