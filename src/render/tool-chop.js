import * as THREE from 'three';

// First-person chop for the axe, pickaxe, shovel and hoe, in the game and the motion lab. Values are
// in the space of FirstPersonItem's viewmodel group at rest. All four tools share the angles; each
// has its own grip positions, set so its striking point (edge, point or tip) reaches the reticle at
// full reach and its head stays on screen. The pickaxe is held further out, so its back point stays
// in view; the shovel's tip is far up the shaft, so its hand stays lower.
// axe / pickaxe / shovel / hoe: where the hand grips the handle. pitch: handle top forward (-) or
// back (+). lean: handle top in toward the reticle (+). SPIN turns the tool about its handle: PI/2
// brings the model's +x side (the axe's edge, the pickaxe's front point, the hoe's blade) forward,
// and more turns it inward.
const SPIN = Math.PI / 2 + 0.26;
const KEYS = [
  { t: 0, pitch: -0.35, lean: 0.17, axe: [-0.02, -0.21, -0.16], pickaxe: [-0.044, -0.258, -0.5],
    shovel: [-0.02, -0.21, -0.16], hoe: [-0.02, -0.21, -0.16] },
  // wind-up: up to the right, pulled back, head loaded 40° back
  { t: 0.25, pitch: 0.36, lean: -0.05, axe: [-0.063, 0.028, -0.2], pickaxe: [-0.136, 0.016, -0.42],
    shovel: [-0.06, -0.03, -0.26], hoe: [-0.113, -0.018, -0.2] },
  // full reach: the edge or point is on the reticle, the wrist rolled 19° into the diagonal
  { t: 0.42, pitch: -0.7, lean: 0.5, axe: [-0.248, 0.246, -0.38], pickaxe: [-0.252, 0.305, -0.38],
    shovel: [-0.103, -0.187, -0.38], hoe: [-0.221, 0.141, -0.38] },
  // carried through into the lower left
  { t: 0.55, pitch: -1.3, lean: 0.62, axe: [-0.775, 0.12, -0.3], pickaxe: [-0.823, 0.202, -0.3],
    shovel: [-0.684, -0.297, -0.3], hoe: [-0.745, 0.011, -0.3] },
  // slowing at the bottom of the arc
  { t: 0.66, pitch: -1.42, lean: 0.62, axe: [-0.86, 0.077, -0.27], pickaxe: [-0.909, 0.163, -0.27],
    shovel: [-0.812, -0.346, -0.27], hoe: [-0.838, -0.035, -0.27] },
];
KEYS.push({ ...KEYS[0], t: 1 }); // straight back to idle
const EASE = [
  (k) => k * k * (3 - 2 * k), // lift
  (k) => k * k, // the strike gathers speed
  (k) => 1 - (1 - k) * (1 - k), // through the target, still fast
  (k) => 1 - Math.pow(1 - k, 3), // settles at the bottom
  (k) => k * k * (3 - 2 * k), // straight back to idle
];
const FIST = 0.325; // middle of the fist block on the forearm sculpt, where the handle crosses it
const SHOULDER = new THREE.Vector3(0.07, -0.63, 0.6); // below and behind the right of the eye
const pose = { pos: [0, 0, 0], pitch: 0, lean: 0 };
const euler = new THREE.Euler();
const along = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

const KINDS = ['axe', 'pickaxe', 'shovel', 'hoe'];

/** The tool's kind when the held item chops with this pose, else null. A tool that is also a weapon keeps its own swing. */
export const chopKind = (def) => (KINDS.includes(def?.tool) && !def.weapon ? def.tool : null);

/** The chop pose of a tool at stroke time t (0..1; 1 and over is idle). */
export function chopPose(kind, t) {
  t = Math.min(1, Math.max(0, t));
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const k = EASE[i]((t - a.t) / (b.t - a.t));
  const mix = (u, v) => u + (v - u) * k;
  for (let j = 0; j < 3; j++) pose.pos[j] = mix(a[kind][j], b[kind][j]);
  pose.pitch = mix(a.pitch, b.pitch);
  pose.lean = mix(a.lean, b.lean);
  return pose;
}

/**
 * Places the tool and the forearm in the viewmodel group for stroke time t. shift (a Vector3) moves
 * the whole pose, for a viewmodel group that does not sit at the game's rest.
 * The forearm points from the shoulder to the grip, and the handle runs through the middle of the fist.
 */
export function placeChop(fp, kind, t, cant = 0, shift = null) {
  const p = chopPose(kind, t);
  fp.mesh.position.fromArray(p.pos);
  if (shift) fp.mesh.position.add(shift);
  fp.mesh.rotation.copy(euler.set(p.pitch, SPIN, p.lean + cant, 'ZXY'));
  fp.hand.visible = true;
  along.copy(fp.mesh.position).sub(SHOULDER);
  if (shift) along.sub(shift);
  along.normalize();
  fp.hand.quaternion.setFromUnitVectors(Y, along);
  fp.hand.position.copy(fp.mesh.position).addScaledVector(along, -FIST);
}
