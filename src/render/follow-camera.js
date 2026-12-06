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

// See-through: scenery (trees, walls, props, roofs) between the camera and the character is cut
// away in a dithered hole round the line of sight, as in most third-person RPGs, so the camera
// passes through it instead of being shoved in. Only the ground and rock still stop the camera.
// from: the camera. to: the character's middle. floor: nothing below it is cut (the floor they
// stand on). radius: how wide the hole is. stop: how far short of the character it ends, so what
// they lean on stays. amount: 0 off to 1 fully on, eased so the hole never pops.
export const SEE_THROUGH = { radius: 1.15, stop: 0.6, floorLift: 0.15, rateOn: 6, rateOff: 10 };
export function seeThroughUniforms() {
  return {
    uSeeFrom: { value: new Vector3() },
    uSeeTo: { value: new Vector3() },
    uSeeFloor: { value: -1e9 },
    uSeeRadius: { value: SEE_THROUGH.radius },
    uSeeStop: { value: SEE_THROUGH.stop },
    uSeeAmount: { value: 0 },
  };
}

// Hooks a material's shaders (call inside onBeforeCompile, after any vertex changes of its own).
export function addSeeThrough(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSeeAt;')
    .replace('#include <project_vertex>', 'vSeeAt = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vSeeAt;
      uniform vec3 uSeeFrom, uSeeTo;
      uniform float uSeeFloor, uSeeRadius, uSeeStop, uSeeAmount;`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uSeeAmount > 0.001 && vSeeAt.y > uSeeFloor) {
        vec3 seeLine = uSeeTo - uSeeFrom;
        float seeLen = max(length(seeLine), 1e-3);
        vec3 seeDir = seeLine / seeLen, seeRel = vSeeAt - uSeeFrom;
        float seeAlong = dot(seeRel, seeDir), seeEnd = seeLen - uSeeStop;
        if (seeAlong > 0.0 && seeAlong < seeEnd) {
          float seeOff = length(seeRel - seeDir * seeAlong);
          float seeCut = smoothstep(uSeeRadius, uSeeRadius * 0.7, seeOff) * smoothstep(seeEnd, seeEnd - 0.5, seeAlong) * uSeeAmount;
          float seeNoise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (seeCut > seeNoise) discard;
        }
      }`);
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
  const need = Math.min(length - 0.05, Math.max(0, length + clearance - first));
  // in quickly but not in one frame, so a bump in the ground does not jolt the view; out gently
  return previous + (need - previous) * ease(need > previous ? 18 : 6, dt);
}
