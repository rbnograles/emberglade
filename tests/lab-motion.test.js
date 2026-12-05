import { describe, it, expect } from 'vitest';
import { spring, createLabMotion, MOTION_DEFAULTS } from '../src/dev/lab-motion.js';
import { sampleLabPose, applyLabPose } from '../src/dev/lab-poses.js';
import { PlayerModel } from '../src/render/characters.js';
import { DEFAULT_LOOK } from '../src/game/looks.js';
import { Vector3 } from 'three';

it('plants the support sole while the stepping foot lifts and the blade sweeps about the grip', () => {
  const hero = new PlayerModel(DEFAULT_LOOK);
  hero.heldStyle = 'sword';
  for (let combo = 0; combo < 3; combo++) {
    const sample = (t) => {
      applyLabPose(hero, t, combo, t, 0, MOTION_DEFAULTS);
      const soles = hero.joints.slice(2).map(j => j.hinge.localToWorld(new Vector3(0, -0.25, 0)));
      const direction = hero.held.localToWorld(new Vector3(0, 1, 0)).sub(hero.held.getWorldPosition(new Vector3())).normalize();
      return { plant: soles[combo === 1 ? 0 : 1], step: soles[combo === 1 ? 1 : 0], direction };
    };
    const rest = sample(0);
    for (const t of [0.2, 0.35, 0.52, 0.7, 1]) expect(sample(t).plant.distanceTo(rest.plant)).toBeLessThan(0.015);
    expect(sample(0.22).step.y - rest.step.y).toBeGreaterThan(0.07);
    expect(sample(0.52).step.z - rest.step.z).toBeGreaterThan(0.14);
    expect(Math.abs(sample(0.52).step.y - rest.step.y)).toBeLessThan(0.015);
    expect(sample(0.28).direction.angleTo(sample(0.59).direction)).toBeGreaterThan(1.3);
  }
});

describe('experimental presentation springs', () => {
  it('returns each combo to the same stance and keeps cut boundaries continuous', () => {
    for (let combo = 0; combo < 3; combo++) {
      const start = Object.values(sampleLabPose(0, combo)).flat();
      const end = Object.values(sampleLabPose(1, combo)).flat();
      start.forEach((angle, i) => expect(angle).toBeCloseTo(end[i], 12));
      for (const boundary of [0.28, 0.52]) {
        const before = sampleLabPose(boundary - 1e-7, combo);
        const after = sampleLabPose(boundary + 1e-7, combo);
        expect(before.yaw).toBeCloseTo(after.yaw, 8);
        before.right.forEach((angle, i) => expect(angle).toBeCloseTo(after.right[i], 8));
      }
    }
  });
  it('settles identically at different frame rates without overshoot', () => {
    const simulate = (hz) => {
      const state = { value: 0, velocity: 0 };
      for (let i = 0; i < hz; i++) {
        spring(state, 1, 10, 1 / hz);
        expect(state.value).toBeGreaterThanOrEqual(0);
        expect(state.value).toBeLessThanOrEqual(1);
      }
      return state.value;
    };
    expect(simulate(30)).toBeCloseTo(simulate(144), 10);
    expect(simulate(60)).toBeGreaterThan(0.999);
  });

  it('preserves paused state and smoothly decays a landing impulse', () => {
    const motion = createLabMotion({ ...MOTION_DEFAULTS, breath: 0 });
    const input = { speed: 0, lookX: 0, lookY: 0 };
    motion.land();
    const landed = motion.update(1 / 60, input);
    expect(landed.y).toBeLessThan(0);
    expect(motion.update(0, input)).toEqual(landed);
    let settled;
    for (let i = 0; i < 180; i++) settled = motion.update(1 / 60, input);
    expect(Math.abs(settled.y)).toBeLessThan(0.00001);
  });
});
