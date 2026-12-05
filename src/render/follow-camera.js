import { Raycaster, Vector3 } from 'three';

// How far one frame closes a gap when easing at `rate` a second: the same feel at any frame rate.
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

// The close camera's height: it follows the head more slowly than it follows across the ground, so
// steps, terraces and jumps lift the view gently. It never trails more than maxLag behind, so a long
// fall or a teleport cannot leave the camera stranded above or below the character.
export const CLOSE_HEIGHT = { rate: 4, maxLag: 1 };
export function followHeight(y, goal, dt, { rate, maxLag } = CLOSE_HEIGHT) {
  const next = y + (goal - y) * ease(rate, dt);
  return Math.max(goal - maxLag, Math.min(goal + maxLag, next));
}

// The field of view opens a little while sprinting on foot, so speed shows on the screen.
export const SPRINT_VIEW = { widen: 5, rateIn: 5, rateOut: 3 };
export function sprintViewShare(share, sprinting, dt) {
  const goal = sprinting ? 1 : 0;
  return share + (goal - share) * ease(sprinting ? SPRINT_VIEW.rateIn : SPRINT_VIEW.rateOut, dt);
}

const cameraRay = new Raycaster();
const cameraArm = new Vector3();
const cameraHits = [];

/**
 * How: Casts from the player toward the desired camera, stopping at the closest visible surface.
 * Why: Solid scenery can hide the player when it sits across the camera arm.
 * Benefits: Moves in immediately to clear the obstruction and eases out as the path opens.
 * @param {Vector3} focus - Camera anchor near the player's head.
 * @param {Vector3} desired - Desired camera position before checking scene geometry.
 * @param {import('three').Object3D[]} meshes - Visible terrain and scenery meshes.
 * @param {number} previous - Last frame's inset, in tiles.
 * @param {number} dt - Elapsed time in seconds.
 * @param {number} clearance - Gap reserved in front of the near plane, in tiles.
 * @returns {number} Distance to move inward along the camera arm.
 */
export function followCameraInset(focus, desired, meshes, previous, dt, clearance) {
  const length = cameraArm.subVectors(desired, focus).length();
  if (length <= clearance) return 0;
  cameraRay.set(focus, cameraArm.divideScalar(length));
  cameraRay.far = length + clearance;
  cameraRay.intersectObjects(meshes, false, cameraHits);
  const first = cameraHits[0]?.distance ?? Infinity;
  cameraHits.length = 0;
  return Math.min(length - 0.05, Math.max(length + clearance - first, previous * (1 - ease(7, dt))));
}
