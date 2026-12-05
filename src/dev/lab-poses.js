import { Euler, Quaternion, Vector3 } from 'three';

// Angles for shoulder/torso/elbow motion, intentionally separate from combat rules.
const READY = { right: [-0.55, -0.12, 0.18], left: [-0.45, 0.1, -0.2], yaw: 0, pitch: 0, elbow: 0.55, knee: 0.08 };
const CUTS = [
  [
    { right: [-1.8, -0.45, 0.75], left: [-0.7, 0.15, -0.5], yaw: -0.55, pitch: -0.08, elbow: 1.0, knee: 0.23 },
    { right: [-0.8, 0.5, -0.85], left: [0.2, -0.1, -0.3], yaw: 0.65, pitch: 0.14, elbow: 0.12, knee: 0.28 },
  ],
  [
    { right: [-1.05, 0.5, -0.65], left: [-0.5, 0.2, -0.3], yaw: 0.5, pitch: 0.08, elbow: 0.8, knee: 0.18 },
    { right: [-1.2, -0.75, 1.0], left: [-0.3, -0.1, -0.6], yaw: -0.7, pitch: -0.03, elbow: 0.15, knee: 0.3 },
  ],
  [
    { right: [-2.1, -0.1, 0.25], left: [-1, 0.1, -0.3], yaw: -0.25, pitch: -0.12, elbow: 1.1, knee: 0.15 },
    { right: [-0.55, 0.1, -0.1], left: [-0.2, 0.1, -0.25], yaw: 0.22, pitch: 0.24, elbow: 0.12, knee: 0.4 },
  ],
];

/**
 * How: Samples eased anticipation, cut and recovery poses, starting/ending at the same stance.
 * Why: The reel's full-body attacks need readable weight shifts rather than just a moving wrist.
 * Benefits: Pause and slow-motion inspect continuous motion with the real articulated grip.
 * @param {number} progress Normalized attack time, or 1 for ready stance.
 * @param {number} combo Stroke index.
 * @returns {object} Interpolated local joint angles.
 */
export function sampleLabPose(progress, combo = 0) {
  const [wind, cut] = CUTS[((combo % CUTS.length) + CUTS.length) % CUTS.length];
  const t = Math.max(0, Math.min(1, progress));
  const [a, b, u] = t < 0.28 ? [READY, wind, t / 0.28]
    : t < 0.52 ? [wind, cut, (t - 0.28) / 0.24]
      : [cut, READY, (t - 0.52) / 0.48];
  const k = u * u * (3 - 2 * u);
  const mix = (x, y) => x + (y - x) * k;
  return {
    right: a.right.map((v, i) => mix(v, b.right[i])),
    left: a.left.map((v, i) => mix(v, b.left[i])),
    yaw: mix(a.yaw, b.yaw), pitch: mix(a.pitch, b.pitch),
    elbow: mix(a.elbow, b.elbow), knee: mix(a.knee, b.knee),
  };
}

const smooth = (t) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
const foot = new Vector3();
const inverse = new Quaternion();
const chain = new Quaternion();
const blade = new Quaternion();
const angles = new Euler(0, 0, 0, 'YXZ');

// Sword direction in the torso frame: heading across the body, angle from vertical.
// Keeping the authored path independent of elbow flexion makes the tip describe a clear arc.
const GUARD = [0.56, 0.87];
const BLADE_PATHS = [
  [[1.84, 0.96], [-1.13, 1.95]],
  [[-1.48, 1.42], [1.45, 1.62]],
  [[0.22, -0.96], [-0.24, 2.04]],
];

function aimBlade(hero, progress, combo, tilt) {
  const [wind, end] = BLADE_PATHS[Math.max(0, combo) % 3];
  const [from, to, fraction] = progress < 0.28 ? [GUARD, wind, progress / 0.28]
    : progress < 0.59 ? [wind, end, (progress - 0.28) / 0.31]
      : [end, GUARD, (progress - 0.59) / 0.41];
  const u = smooth(fraction);
  const heading = from[0] + (to[0] - from[0]) * u;
  const pitch = from[1] + (to[1] - from[1]) * u;
  blade.setFromEuler(angles.set(pitch, heading, tilt - 0.15, 'YXZ'));
  chain.identity();
  for (let node = hero.held.parent; node !== hero.frame; node = node.parent) chain.premultiply(node.quaternion);
  hero.held.quaternion.copy(chain.invert()).multiply(blade);
}

// Solve the two equal-length leg segments to a sole target. Undo the body twist and
// weight shift first so a planted foot stays on its mark as the hips move over it.
function placeFoot(hero, leg, hinge, x, lift, z) {
  const frame = hero.frame;
  foot.set(x, lift, z).multiply(frame.scale).sub(frame.position)
    .applyQuaternion(inverse.copy(frame.quaternion).invert()).divide(frame.scale).sub(leg.position);
  const down = Math.hypot(foot.x, foot.y);
  const knee = 2 * Math.acos(Math.min(1, foot.length() / 0.50));
  leg.rotation.set(-Math.atan2(foot.z, down) - knee / 2, 0, Math.atan2(foot.x, -foot.y), 'ZXY');
  hinge.rotation.x = knee;
}

/** Samples the feet, hips, arms and blade on the same stroke clock. */
export function applyLabPose(hero, progress, combo, clock, speed, tuning) {
  const pose = sampleLabPose(progress, combo);
  const stride = Math.min(1, speed / 4);
  const step = Math.sin(hero.phase);
  const lead = combo === 1 ? 1 : -1;
  // Lift before the cut, plant through follow-through, then pick up and return.
  const advance = smooth((progress - 0.09) / 0.26);
  const retract = smooth((progress - 0.69) / 0.31);
  const reach = advance - retract;
  const lift = Math.sin(Math.PI * advance) * 0.095 + Math.sin(Math.PI * retract) * 0.065;
  const load = smooth(progress / 0.21) - smooth((progress - 0.21) / 0.23);
  const transfer = smooth((progress - 0.22) / 0.29) - retract;
  const travel = stride * (1 - reach * 0.8);
  const sway = travel * Math.cos(hero.phase) * 0.022;
  const shift = lead * (0.054 * transfer - 0.035 * load) + sway;
  hero.frame.position.set(shift * hero.frame.scale.x, (-0.065 - 0.032 * load - 0.03 * transfer) * hero.frame.scale.y,
    (0.085 * transfer - 0.04 * load) * hero.frame.scale.z);
  hero.frame.rotation.set(pose.pitch * tuning.bodyWeight + Math.sin(clock * 1.7) * 0.012,
    pose.yaw * tuning.bodyWeight, -shift * 0.9);
  hero.armR.rotation.set(...pose.right);
  hero.armL.rotation.set(...pose.left);
  hero.armL.rotation.x -= step * travel * 0.42;
  hero.bendJoints({ elbowR: Math.max(0, pose.elbow + tuning.guard), elbowL: 0.48 + load * 0.28 });
  for (const side of [-1, 1]) {
    const stepping = side === lead;
    const leg = side < 0 ? hero.legL : hero.legR;
    const gaitLift = Math.max(0, side * Math.cos(hero.phase)) ** 2 * travel * 0.09;
    placeFoot(hero, leg, hero.joints[side < 0 ? 2 : 3].hinge,
      side * 0.184, gaitLift + (stepping ? lift : 0),
      -side * 0.035 + side * step * travel * 0.14 + (stepping ? reach * 0.19 : 0));
  }
  if (hero.heldStyle === 'sword') aimBlade(hero, progress, combo, tuning.tilt);
  else hero.held.rotation.z += tuning.tilt;
}
