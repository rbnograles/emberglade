import { Box3, Matrix4 } from 'three';

const DEG = 180 / Math.PI;
const rotatedPart = new Box3(), viewRotation = new Matrix4(), partMatrix = new Matrix4();

/**
 * How: Projects each posed part's bounds into the camera's horizontal axes.
 * Why: A world-aligned box around a turned creature can overstate its width and depth.
 * Benefits: A tighter fit keeps the camera close while allowing space for limbs and weapons.
 * @param {import('three').Object3D} model - Live creature rig.
 * @param {number} yaw - Camera yaw in radians.
 * @param {Box3} bounds - Reusable output for the projected bounds.
 * @returns {void}
 */
export function bossCameraBounds(model, yaw, bounds) {
  bounds.makeEmpty();
  viewRotation.makeRotationY(-yaw);
  model.updateWorldMatrix(true, true);
  model.traverse((part) => {
    if (!part.isMesh || part.userData.farFigure) return;
    const geometry = part.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    partMatrix.multiplyMatrices(viewRotation, part.matrixWorld);
    bounds.union(rotatedPart.copy(geometry.boundingBox).applyMatrix4(partMatrix));
  });
}

/**
 * How: Fits the vertical angles from the hero's feet to the boss's top and allows for boss width.
 * Why: A close camera can see more of a large creature by tilting up and widening its lens.
 * Benefits: Keeps the player in the foreground and gives narrow screens room for wide creatures.
 * @param {number} eyeY - Camera height in world coordinates.
 * @param {number} heroY - Height of the hero's feet.
 * @param {number} heroDepth - Forward distance to the hero.
 * @param {number} bossTop - Height of the boss's upper silhouette.
 * @param {number} bossDepth - Forward distance to the near side of the boss's silhouette.
 * @param {number} bossHalfWidth - Estimated half-width of the boss.
 * @param {number} aspect - Viewport width divided by height.
 * @returns {{pitch: number, fov: number}} Upward pitch in radians and vertical FOV in degrees.
 */
export function bossCameraLens(eyeY, heroY, heroDepth, bossTop, bossDepth, bossHalfWidth, aspect) {
  const feet = Math.atan2(heroY - eyeY, Math.max(0.5, heroDepth));
  const limit = 55 / DEG;
  // Leave room for the hotbar below the hero and the health bar above the creature.
  const bottom = feet - 0.16;
  const depth = Math.max(1, bossDepth);
  const crest = Math.atan2(bossTop - eyeY, depth);
  const top = crest + 0.25;
  const center = Math.max(-0.1, (top + bottom) / 2);
  const pitch = Math.max(crest - limit, Math.min(feet + limit - 0.01, center));
  const horizontalFit = Math.atan((bossHalfWidth + 0.5) / (depth * Math.max(0.25, aspect)));
  const halfFov = Math.max(pitch - bottom, top - pitch, horizontalFit + 0.08);
  return { pitch, fov: Math.min(110, Math.max(72, 2 * halfFov * DEG)) };
}
