import * as THREE from 'three';

// First-person axe chop for the motion lab (FLUID GRIP). Values are in the viewmodel group's space.
// pos: where the hand grips the handle. spin: turn about the handle (PI/2 brings the model's +x
// cutting edge forward, more turns it inward). pitch: handle top forward (-) or back (+).
// lean: handle top in toward the reticle (+).
const SPIN = Math.PI / 2 + 0.26;
const IDLE = { pos: [0.16, -0.26, -0.16], pitch: -0.35, lean: 0.17, spin: SPIN };
const KEYS = [
  [0, IDLE],
  // wind-up: up to the right, pulled back, head loaded 40° back
  [0.25, { pos: [0.117, -0.022, -0.2], pitch: 0.36, lean: -0.05, spin: SPIN }],
  // full reach: the edge is on the reticle, the wrist rolled 19° into the diagonal
  [0.42, { pos: [-0.068, 0.196, -0.38], pitch: -0.7, lean: 0.5, spin: SPIN }],
  // carried through into the lower left
  [0.55, { pos: [-0.595, 0.07, -0.3], pitch: -1.3, lean: 0.62, spin: SPIN }],
  // slowing at the bottom of the arc
  [0.66, { pos: [-0.68, 0.027, -0.27], pitch: -1.42, lean: 0.62, spin: SPIN }],
  [1, IDLE],
];
const EASE = [
  (k) => k * k * (3 - 2 * k), // lift
  (k) => k * k, // the strike gathers speed
  (k) => 1 - (1 - k) * (1 - k), // through the target, still fast
  (k) => 1 - Math.pow(1 - k, 3), // settles at the bottom
  (k) => k * k * (3 - 2 * k), // straight back to idle
];
const FIST = 0.325; // middle of the fist block on the forearm sculpt, where the handle crosses it
const SHOULDER = new THREE.Vector3(0.25, -0.68, 0.6); // below and behind the right of the eye
const pose = { pos: [0, 0, 0], pitch: 0, lean: 0, spin: 0 };
const euler = new THREE.Euler();
const along = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

/** True when the held item is an axe. */
export const isAxe = (def) => def?.tool === 'axe';

/** The chop pose at stroke time t (0..1; 1 and over is idle). */
export function axePose(t) {
  t = Math.min(1, Math.max(0, t));
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const [t0, a] = KEYS[i], [t1, b] = KEYS[i + 1];
  const k = EASE[i]((t - t0) / (t1 - t0));
  const mix = (u, v) => u + (v - u) * k;
  for (let j = 0; j < 3; j++) pose.pos[j] = mix(a.pos[j], b.pos[j]);
  for (const key of ['pitch', 'lean', 'spin']) pose[key] = mix(a[key], b[key]);
  return pose;
}

/**
 * Places the axe and the forearm in the viewmodel group for stroke time t.
 * The forearm points from the shoulder to the grip, and the handle runs through the middle of the fist.
 */
export function placeAxe(fp, t, cant = 0) {
  const p = axePose(t);
  fp.mesh.position.fromArray(p.pos);
  fp.mesh.rotation.copy(euler.set(p.pitch, p.spin, p.lean + cant, 'ZXY'));
  fp.hand.visible = true;
  along.copy(fp.mesh.position).sub(SHOULDER).normalize();
  fp.hand.quaternion.setFromUnitVectors(Y, along);
  fp.hand.position.copy(fp.mesh.position).addScaledVector(along, -FIST);
}
