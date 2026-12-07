import { describe, it, expect } from 'vitest';
import { spring, createLabMotion, MOTION_DEFAULTS } from '../../src/dev/animation/lab-motion.js';
import { sampleLabPose, applyLabPose, lungeAt, rootAt, strokeInfo, STROKE, LEAP, STANCE_NAMES } from '../../src/render/characters/sword-poses.js';
import { PlayerModel } from '../../src/render/characters/characters.js';
import { SwordMotion } from '../../src/render/characters/sword-motion.js';
import { DEFAULT_LOOK } from '../../src/game/equipment/looks.js';
import { Vector3 } from 'three';

it('blends a live sword swing from the normal pose and returns to it after recovery', () => {
  const hero = new PlayerModel(DEFAULT_LOOK);
  hero.heldStyle = 'sword';
  hero.heldId = 'a_runeblade';
  const motion = new SwordMotion();
  const dt = 1 / 120;
  const frame = () => {
    const swordSwing = motion.prepare(hero);
    hero.update(dt, false, 0, false, 0, false, swordSwing);
    motion.update(hero, null, dt);
  };

  frame();
  const idle = hero.frame.position.clone();
  expect(idle.y).toBe(0);
  hero.startSwing();
  frame();
  const entering = hero.frame.position.distanceTo(idle);
  for (let i = 0; i < 12; i++) frame();
  expect(entering).toBeGreaterThan(0);
  expect(entering).toBeLessThan(hero.frame.position.distanceTo(idle) / 4);
  for (let i = 0; i < 90; i++) frame();
  expect(hero.frame.position.toArray()).toEqual(idle.toArray());
  expect(hero.held.userData.labBase).toBeUndefined();
});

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
    expect(sample(STROKE.wind).direction.angleTo(sample(STROKE.cut).direction)).toBeGreaterThan(1.3);
  }
});

describe('sword stances', () => {
  it('starts and ends every stance and cut on its own ready pose', () => {
    for (const stance of STANCE_NAMES) for (let combo = 0; combo < 3; combo++) {
      const start = Object.values(sampleLabPose(0, combo, stance)).flat();
      Object.values(sampleLabPose(1, combo, stance)).flat().forEach((angle, i) => expect(angle).toBeCloseTo(start[i], 12));
    }
  });

  it('closes the left fist on the hilt below the right in the two-handed stance', () => {
    const hero = new PlayerModel(DEFAULT_LOOK);
    hero.heldStyle = 'greatsword';
    hero.heldId = 'b_greatsword';
    hero.held.position.set(0.02, -0.44, 0.04); // where setHeld puts a greatsword's grip: in the fist
    const tuning = { ...MOTION_DEFAULTS, stance: 'great' };
    for (const [t, combo] of [[1, 0], [0.3, 0], [0.5, 1], [LEAP.apex, 2]]) {
      applyLabPose(hero, t, combo, 0, 0, tuning);
      hero.frame.updateMatrixWorld(true);
      const right = hero.held.parent.localToWorld(hero.held.userData.labBase.clone());
      const up = new Vector3(0, 1, 0).transformDirection(hero.held.matrixWorld);
      const left = hero.joints[0].hinge.localToWorld(new Vector3(0, -0.19, 0));
      expect(left.distanceTo(right.addScaledVector(up, -0.12))).toBeLessThan(0.03);
    }
  });

  it('leaps off the ground and lands on the slam', () => {
    expect(strokeInfo('great', 2).leap).toBe(true);
    expect(strokeInfo('drawn', 2).leap).toBe(false);
    expect(rootAt(LEAP.crouch, 'great', 2).up).toBe(0);
    expect(rootAt((LEAP.launch + LEAP.slam) / 2, 'great', 2).up).toBeGreaterThan(0.9 * LEAP.peak);
    expect(rootAt(LEAP.hit, 'great', 2).up).toBe(0);
    expect(rootAt(1, 'great', 2).forward).toBeCloseTo(LEAP.travel, 6);
    expect(rootAt(0.5, 'great', 0).up).toBe(0);
  });
});

describe('experimental presentation springs', () => {
  it('returns each combo to the same stance and keeps cut boundaries continuous', () => {
    for (let combo = 0; combo < 3; combo++) {
      const start = Object.values(sampleLabPose(0, combo)).flat();
      const end = Object.values(sampleLabPose(1, combo)).flat();
      start.forEach((angle, i) => expect(angle).toBeCloseTo(end[i], 12));
      for (const boundary of [STROKE.wind, STROKE.cut, STROKE.follow]) {
        const before = sampleLabPose(boundary - 1e-7, combo);
        const after = sampleLabPose(boundary + 1e-7, combo);
        expect(before.yaw).toBeCloseTo(after.yaw, 5);
        before.right.forEach((angle, i) => expect(angle).toBeCloseTo(after.right[i], 5));
      }
    }
  });
  it('keeps the blade moving through the cut and winds up slower than it cuts', () => {
    const rate = (t, combo) => {
      const a = Object.values(sampleLabPose(t - 1e-4, combo)).flat(), b = Object.values(sampleLabPose(t + 1e-4, combo)).flat();
      return Math.hypot(...a.map((v, i) => b[i] - v)) / 2e-4;
    };
    for (let combo = 0; combo < 3; combo++) {
      const peak = (from, to) => Math.max(...Array.from({ length: 50 }, (_, i) => rate(from + (to - from) * (i + 0.5) / 50, combo)));
      expect(rate(STROKE.cut, combo)).toBeGreaterThan(0.25 * peak(STROKE.wind, STROKE.follow));
      expect(peak(STROKE.wind, STROKE.follow)).toBeGreaterThan(3 * peak(0, STROKE.wind));
    }
    expect(lungeAt(0)).toBe(0);
    expect(lungeAt(1)).toBeGreaterThan(0.2);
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
