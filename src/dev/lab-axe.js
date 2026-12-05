import * as THREE from 'three';

// First-person axe and pickaxe chop for the motion lab (FLUID GRIP). Values are in the viewmodel
// group's space. Both tools share the angles; each has its own grip positions, because the
// pickaxe's head is wider and has a second point that comes back toward the eye, so it is held
// further out to keep that point on screen.
// axe / pickaxe: where the hand grips the handle. pitch: handle top forward (-) or back (+).
// lean: handle top in toward the reticle (+). SPIN turns the tool about its handle: PI/2 brings the
// model's +x side (the axe's edge, the pickaxe's front point) forward, and more turns it inward.
const SPIN = Math.PI / 2 + 0.26;
const KEYS = [
  { t: 0, pitch: -0.35, lean: 0.17, axe: [0.16, -0.26, -0.16], pickaxe: [0.136, -0.308, -0.5] },
  // wind-up: up to the right, pulled back, head loaded 40° back
  { t: 0.25, pitch: 0.36, lean: -0.05, axe: [0.117, -0.022, -0.2], pickaxe: [0.044, -0.034, -0.42] },
  // full reach: the edge or point is on the reticle, the wrist rolled 19° into the diagonal
  { t: 0.42, pitch: -0.7, lean: 0.5, axe: [-0.068, 0.196, -0.38], pickaxe: [-0.072, 0.255, -0.38] },
  // carried through into the lower left
  { t: 0.55, pitch: -1.3, lean: 0.62, axe: [-0.595, 0.07, -0.3], pickaxe: [-0.643, 0.152, -0.3] },
  // slowing at the bottom of the arc
  { t: 0.66, pitch: -1.42, lean: 0.62, axe: [-0.68, 0.027, -0.27], pickaxe: [-0.729, 0.113, -0.27] },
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
const SHOULDER = new THREE.Vector3(0.25, -0.68, 0.6); // below and behind the right of the eye
const pose = { pos: [0, 0, 0], pitch: 0, lean: 0 };
const euler = new THREE.Euler();
const along = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

/** 'axe' or 'pickaxe' when the held item chops with this pose, else null. */
export const chopKind = (def) => (def?.tool === 'axe' || def?.tool === 'pickaxe' ? def.tool : null);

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
 * Places the tool and the forearm in the viewmodel group for stroke time t.
 * The forearm points from the shoulder to the grip, and the handle runs through the middle of the fist.
 */
export function placeChop(fp, kind, t, cant = 0) {
  const p = chopPose(kind, t);
  fp.mesh.position.fromArray(p.pos);
  fp.mesh.rotation.copy(euler.set(p.pitch, SPIN, p.lean + cant, 'ZXY'));
  fp.hand.visible = true;
  along.copy(fp.mesh.position).sub(SHOULDER).normalize();
  fp.hand.quaternion.setFromUnitVectors(Y, along);
  fp.hand.position.copy(fp.mesh.position).addScaledVector(along, -FIST);
}
