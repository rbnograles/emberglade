import { SWORD_DEFAULTS } from '../../render/characters/sword-poses.js';

/** Experimental presentation only; no game state or save dependencies. */
export const MOTION_DEFAULTS = Object.freeze({ response: 10, sway: 1, bob: 1, breath: 1, x: -0.18, y: 0.05, z: 0, timeScale: 1, ...SWORD_DEFAULTS });

/**
 * How: Analytically integrates a critically damped spring toward a fixed target.
 * Why: Mouse and movement input should settle without a frame-rate-dependent lerp.
 * Benefits: No overshoot or instability when previewing at slow motion or low FPS.
 * @param {{value:number, velocity:number}} state Mutable spring state.
 * @param {number} target Desired value.
 * @param {number} response Spring frequency, in inverse seconds.
 * @param {number} dt Simulation step, in seconds.
 * @returns {number} Updated value.
 */
export function spring(state, target, response, dt) {
  const offset = state.value - target;
  const decay = Math.exp(-response * dt);
  const impulse = state.velocity + response * offset;
  state.value = target + (offset + impulse * dt) * decay;
  state.velocity = (state.velocity - response * impulse * dt) * decay;
  return state.value;
}

/**
 * How: Combines continuous stride phase, breathing, mouse inertia and landing impulses.
 * Why: The lab needs an independent motion layer without changing the shipping rig.
 * Benefits: Identical preview inputs can compare the current and experimental presentation.
 * @param {object} tuning Live lab controls.
 * @returns {object} Stateful motion sampler.
 */
export function createLabMotion(tuning) {
  const axis = () => ({ value: 0, velocity: 0 });
  const speed = axis(), horizontal = axis(), vertical = axis(), landing = axis();
  let phase = 0, clock = 0;
  return {
    land() { landing.velocity -= 1.5; },
    update(dt, input) {
      clock += dt;
      const pace = spring(speed, input.speed, tuning.response, dt);
      phase += pace * dt * 2.4;
      const weight = Math.min(1, pace / 4);
      const sx = spring(horizontal, Math.max(-1, Math.min(1, input.lookX)), tuning.response, dt);
      const sy = spring(vertical, Math.max(-1, Math.min(1, input.lookY)), tuning.response, dt);
      const dip = spring(landing, 0, 14, dt);
      return {
        speed: pace,
        x: -sx * 0.055 * tuning.sway + Math.sin(phase) * 0.022 * weight * tuning.bob,
        y: sy * 0.045 * tuning.sway + Math.cos(phase * 2) * 0.016 * weight * tuning.bob + Math.sin(clock * 1.7) * 0.008 * tuning.breath + dip,
        roll: -sx * 0.07 * tuning.sway + Math.sin(phase) * 0.025 * weight * tuning.bob,
      };
    },
  };
}
