import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Feel, TIERS, TRAUMA_DECAY, STOP_SCALE, STOP_MOST, POP_TIME, SHAKE_TURN, popScale, easeOutBack } from '../../src/render/effects/feel.js';

// A fake clock in milliseconds, moved by hand.
const clock = () => {
  const c = { ms: 1000 };
  c.now = () => c.ms;
  return c;
};

describe('hit-stop', () => {
  it('two hit-stops 30 ms apart restore time to 1.0 after the longer one', () => {
    const c = clock(), feel = new Feel({ now: c.now });
    feel.hitStop(TIERS.medium.stop); // 50 ms
    expect(feel.timeScale()).toBe(STOP_SCALE);
    c.ms += 30;
    feel.hitStop(TIERS.large.stop); // 120 ms, from 30 ms in
    c.ms += 40; // 70 ms: the first one's end has passed, the second still holds
    expect(feel.timeScale()).toBe(STOP_SCALE);
    c.ms = 1000 + Math.min(30 + TIERS.large.stop * 1000, STOP_MOST * 1000) + 1;
    expect(feel.timeScale()).toBe(1);
  });

  it('a shorter stop inside a longer one never ends the freeze early', () => {
    const c = clock(), feel = new Feel({ now: c.now });
    feel.hitStop(0.12);
    c.ms += 30;
    feel.hitStop(0.05); // would end at 80 ms; the first holds to 120
    c.ms = 1000 + 100;
    expect(feel.timeScale()).toBe(STOP_SCALE);
    c.ms = 1000 + 121;
    expect(feel.timeScale()).toBe(1);
  });

  it('a chain of blows cannot hold one freeze past STOP_MOST', () => {
    const c = clock(), feel = new Feel({ now: c.now });
    for (let k = 0; k < 7; k++) {
      feel.hitStop(0.12); // a blow every 20 ms, each asking for 120 ms more
      c.ms += 20;
    }
    c.ms = 1000 + STOP_MOST * 1000 + 1;
    expect(feel.timeScale()).toBe(1);
  });

  it('small blows do not freeze; medium and large do', () => {
    const c = clock(), feel = new Feel({ now: c.now });
    feel.feedback('small');
    expect(feel.timeScale()).toBe(1);
    feel.feedback('medium');
    expect(feel.timeScale()).toBe(STOP_SCALE);
  });
});

describe('trauma shake', () => {
  it('reaches 0 within 1 / decay seconds of real time, and the view comes back to rest', () => {
    const feel = new Feel({ settings: { shake: 1 } });
    feel.feedback('large', { stop: false });
    feel.addTrauma(1);
    const dt = 1 / 60;
    feel.update(dt);
    expect(feel.trauma).toBeGreaterThan(0.9);
    let seconds = dt;
    while (seconds < 1 / TRAUMA_DECAY + dt) {
      feel.update(dt);
      seconds += dt;
    }
    expect(feel.trauma).toBe(0);
    expect(feel.turn).toEqual({ yaw: 0, pitch: 0, roll: 0 });
  });

  it('blows in one frame add once (the largest); blows in different frames add up', () => {
    const feel = new Feel();
    for (let k = 0; k < 8; k++) feel.feedback('medium', { stop: false }); // one cut, eight creatures
    feel.update(0);
    expect(feel.trauma).toBeCloseTo(TIERS.medium.trauma);
    feel.feedback('medium', { stop: false });
    feel.update(0);
    expect(feel.trauma).toBeCloseTo(2 * TIERS.medium.trauma);
    for (let k = 0; k < 5; k++) {
      feel.feedback('large', { stop: false });
      feel.update(0);
    }
    expect(feel.trauma).toBe(1);
  });

  it('a tremor holds trauma up to its level without stacking', () => {
    const feel = new Feel();
    for (let k = 0; k < 10; k++) {
      feel.raiseTrauma(0.3);
      feel.update(0);
    }
    expect(feel.trauma).toBeCloseTo(0.3);
  });

  it('the shake is smooth: the turn changes little between frames, not a fresh random offset', () => {
    const feel = new Feel({ settings: { shake: 1 } });
    let last = null, worst = 0;
    for (let k = 0; k < 30; k++) {
      feel.raiseTrauma(1);
      feel.update(1 / 60);
      if (last !== null) worst = Math.max(worst, Math.abs(feel.turn.yaw - last));
      last = feel.turn.yaw;
    }
    // a fresh random offset jumps up to the whole span (twice the amplitude) in a frame
    expect(worst).toBeLessThan(SHAKE_TURN.yaw * 0.7);
  });

  it('scales with the screen-shake setting, and reduce motion stops it', () => {
    const settings = { shake: 0 };
    const feel = new Feel({ settings });
    feel.raiseTrauma(1);
    feel.update(0.016);
    expect(feel.turn).toEqual({ yaw: 0, pitch: 0, roll: 0 });
    settings.shake = 1;
    settings.reduceMotion = true;
    feel.raiseTrauma(1);
    feel.update(0.016);
    expect(feel.turn).toEqual({ yaw: 0, pitch: 0, roll: 0 });
    settings.reduceMotion = false;
    feel.raiseTrauma(1);
    feel.update(0.016);
    expect(Math.abs(feel.turn.yaw) + Math.abs(feel.turn.pitch) + Math.abs(feel.turn.roll)).toBeGreaterThan(0);
  });

  it('turns the camera only for the drawn frame, then puts it back exactly', () => {
    const feel = new Feel({ settings: { shake: 1 } });
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(3, 4, 5);
    camera.lookAt(0, 0, 0);
    const aimed = camera.quaternion.clone();
    feel.raiseTrauma(1);
    feel.update(0.05);
    expect(feel.shake(camera)).toBe(true);
    expect(camera.quaternion.angleTo(aimed)).toBeGreaterThan(0);
    expect(camera.position.toArray()).toEqual([3, 4, 5]); // turned, never moved
    feel.unshake(camera);
    expect(camera.quaternion.angleTo(aimed)).toBeLessThan(1e-9);
  });
});

describe('squash pop', () => {
  it('squashes at the blow, overshoots, and ends at exactly its rest scale', () => {
    const [wide0, tall0] = popScale(0);
    expect(wide0).toBeGreaterThan(1.2);
    expect(tall0).toBeLessThan(0.8);
    let overshoot = false;
    for (let t = 0; t < POP_TIME; t += 0.005) if (popScale(t)[1] > 1) overshoot = true;
    expect(overshoot).toBe(true);
    expect(popScale(POP_TIME)).toEqual([1, 1]);
    expect(popScale(Infinity)).toEqual([1, 1]);
    expect(easeOutBack(1)).toBe(1);
  });
});
