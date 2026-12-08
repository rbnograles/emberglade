import * as THREE from 'three';

// The waist: a height up the figure (in the frame's own units) where the body turns and leans.
const WAIST = 0.55;
const THIGH = 0.25, SHIN = 0.19, ANKLE = 0.06; // hip to knee, knee to ankle, ankle to sole
const TOE = 0.2, HEEL = 0.13; // how far the sole reaches ahead of and behind the ankle
const GUARD_HOLD = 4; // seconds the guard stays up after a blow with bare hands
const MELEE = new Set(['sword', 'greatsword', 'dagger', 'heavy', 'polearm']);

// Each pose is the goal for its joint: [x, z] for a leg or an arm, one angle for a knee or an elbow.
const REST = { legL: [-0.06, -0.05], legR: [-0.06, 0.05], knee: 0.12, elbow: 0.3 };
const GUARD = {
  legL: [-0.55, -0.1], legR: [0.3, 0.12], kneeL: 0.9, kneeR: 0.55, heel: 0.22, // the rear heel off the ground
  armL: [-0.85, -0.1], elbowL: 1.75, // the lead fist at the chin
  armR: [-0.5, 0.12], elbowR: 2.0, // the rear fist at the cheek
  elbowArmed: 0.35, yaw: -0.32, pitch: 0.14,
};
const DRAW = { legL: [-0.1, -0.3], legR: [-0.1, 0.3], knee: 0.22 }; // feet wide to draw a bow
const STRIDE = { knee: 0.14, elbow: 0.35, twist: 0.4, lean: 0.17, bob: 0.5, foot: 0.45 }; // foot: how much a running foot follows its shin

const Q = new THREE.Quaternion(), BACK = new THREE.Quaternion(), BASE = new THREE.Quaternion(), TURN = new THREE.Quaternion();
const AXIS_X = new THREE.Vector3(1, 0, 0), AXIS_Z = new THREE.Vector3(0, 0, 1);
const E = new THREE.Euler(), W = new THREE.Vector3(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const M = new THREE.Matrix4(), S = new THREE.Matrix4(), SI = new THREE.Matrix4();

const toward = (now, goal, k) => now + (goal - now) * k;

function limb(pivot, [x, z], k) {
  pivot.rotation.x = toward(pivot.rotation.x, x, k);
  pivot.rotation.z = toward(pivot.rotation.z, z, k);
}

// How far down a bent leg reaches from the hip. `tilt` is the sole's own pitch: toes down above zero.
function reach(leg, knee, tilt) {
  const shin = leg.rotation.x + knee.rotation.x;
  return Math.cos(leg.rotation.z) * (THIGH * Math.cos(leg.rotation.x) + SHIN * Math.cos(shin))
    + ANKLE * Math.cos(tilt) + (tilt > 0 ? TOE : -HEEL) * Math.sin(tilt);
}

// The foot's lower half on a cut leg (the piece that the knee hinge carries), when the rig shows its own feet.
function footOf(rig, n) {
  const of = rig.feet?.[n];
  if (!of?.visible) return null;
  return rig.joints?.[2 + n]?.twins.find(([, from]) => from === of)?.[0] ?? null;
}

// Set a foot's pitch to `tilt` whatever the leg above it does: undo the knee, the spread and the thigh.
function level(foot, leg, knee, tilt) {
  foot.quaternion.setFromAxisAngle(AXIS_X, -knee.rotation.x)
    .multiply(TURN.setFromAxisAngle(AXIS_Z, -leg.rotation.z))
    .multiply(TURN.setFromAxisAngle(AXIS_X, tilt - leg.rotation.x));
}

/**
 * How: Blend the rest, guard, bow and stride poses over the limbs the animator has set.
 * Why: A figure with knees, elbows and a waist must stand and run on bent joints to look alive.
 * Benefits: The same rig gets a rest stance, a fighting guard and a running lean with no new clips.
 * @param {object} rig PlayerModel with `hips` (see fitHips)
 * @param {number} dt Seconds since the last frame
 * @param {object|null} c The frame's movement, or null when a special pose owns the body
 * @returns {{yaw:number, pitch:number, drop:number}} The waist's turn and lean, and how far the body sinks
 */
export function poseStance(rig, dt, c) {
  const st = rig.stance ??= { rest: 0, guard: 0, draw: 0, yaw: 0, pitch: 0, hold: 0, bent: false };
  const free = !!c && !c.yielding;
  const rate = Math.min(1, dt * (free ? 9 : 18));
  // one of a crowd (a guard at a post) stands at ease with a blade in hand, and guards only after a blow
  const eased = !!rig.crowd;
  st.hold = c?.swinging && (eased || !c.armed) ? GUARD_HOLD : Math.max(0, st.hold - dt);
  const still = free && !c.moving;
  const bow = free && c.style === 'bow';
  const ready = still && !bow && !c.aiming && (st.hold > 0 || !eased && c.armed && MELEE.has(c.style));
  st.guard = toward(st.guard, ready ? 1 : 0, rate);
  st.draw = toward(st.draw, bow && c.aiming ? 1 : 0, rate);
  st.rest = toward(st.rest, still ? 1 : 0, rate);
  let yaw = 0, pitch = 0, drop = 0;
  if (c) {
    const [elbowL, elbowR, kneeL, kneeR] = rig.splitJoints();
    const stride = free && c.moving ? Math.min(1, c.speed / 7) : 0;
    const g = st.guard, w = st.draw * (1 - 0.6 * stride), r = st.rest * (1 - g) * (1 - st.draw);
    const freeL = !bow, freeR = !c.armed && !c.swinging; // the arms that hold nothing

    if (stride) {
      kneeL.rotation.x += STRIDE.knee * stride;
      kneeR.rotation.x += STRIDE.knee * stride;
      rig.legL.rotation.x -= STRIDE.knee * stride * 0.5;
      rig.legR.rotation.x -= STRIDE.knee * stride * 0.5;
      if (!c.aiming && !c.swinging) {
        if (freeL) elbowL.rotation.x -= STRIDE.elbow * stride;
        if (freeR) elbowR.rotation.x -= STRIDE.elbow * stride;
      }
      yaw -= c.s * STRIDE.twist * stride;
      pitch += STRIDE.lean * stride;
    }
    if (r > 0.001) {
      limb(rig.legL, REST.legL, r);
      limb(rig.legR, REST.legR, r);
      kneeL.rotation.x = toward(kneeL.rotation.x, REST.knee, r);
      kneeR.rotation.x = toward(kneeR.rotation.x, REST.knee, r);
      if (freeL) elbowL.rotation.x = toward(elbowL.rotation.x, -REST.elbow, r);
      if (freeR) elbowR.rotation.x = toward(elbowR.rotation.x, -REST.elbow, r);
    }
    if (w > 0.001) {
      limb(rig.legL, DRAW.legL, w);
      limb(rig.legR, DRAW.legR, w);
      kneeL.rotation.x = toward(kneeL.rotation.x, DRAW.knee, w);
      kneeR.rotation.x = toward(kneeR.rotation.x, DRAW.knee, w);
    }
    if (g > 0.001) {
      limb(rig.legL, GUARD.legL, g);
      limb(rig.legR, GUARD.legR, g);
      kneeL.rotation.x = toward(kneeL.rotation.x, GUARD.kneeL, g);
      kneeR.rotation.x = toward(kneeR.rotation.x, GUARD.kneeR, g);
      limb(rig.armL, GUARD.armL, g);
      elbowL.rotation.x = toward(elbowL.rotation.x, -GUARD.elbowL, g);
      if (freeR) {
        limb(rig.armR, GUARD.armR, g);
        elbowR.rotation.x = toward(elbowR.rotation.x, -GUARD.elbowR, g);
      } else if (!c.swinging) elbowR.rotation.x = toward(elbowR.rotation.x, -GUARD.elbowArmed, g);
      yaw += GUARD.yaw * g;
      pitch += GUARD.pitch * g;
    }
    // the feet stay flat when the figure stands; a running foot follows its shin part of the way
    const tilts = [[rig.legL, kneeL, 0], [rig.legR, kneeR, GUARD.heel * g]].map(([leg, knee, heel], n) => {
      const shin = leg.rotation.x + knee.rotation.x, foot = footOf(rig, n);
      if (!foot) return shin;
      const tilt = shin * STRIDE.foot * stride + heel;
      level(foot, leg, knee, tilt);
      return tilt;
    });
    // the body sinks until the longer leg stands on the ground; a run takes a share of it, as a bob
    const sink = THIGH + SHIN + ANKLE - Math.max(reach(rig.legL, kneeL, tilts[0]), reach(rig.legR, kneeR, tilts[1]));
    drop = Math.max(0, sink) * (1 - (1 - STRIDE.bob) * stride) * Math.abs(rig.frame.scale.y);
  }
  else for (const n of [0, 1]) footOf(rig, n)?.quaternion.identity();
  st.yaw = toward(st.yaw, yaw, Math.min(1, dt * 16));
  st.pitch = toward(st.pitch, pitch, Math.min(1, dt * 12));
  st.drop = toward(st.drop ?? 0, drop, Math.min(1, dt * 18));
  return { yaw: st.yaw, pitch: st.pitch, drop: st.drop };
}

/**
 * How: Turn the whole frame about the waist, and turn the hips back by the same amount.
 * Why: Head, arms, body and worn pieces are all in the frame, so only the legs need a group of their own.
 * Benefits: The feet stay planted while the body twists and leans; armour needs no changes.
 * @param {object} rig PlayerModel with `hips`; its frame rotation must be set for this frame already
 * @param {number} yaw Turn about the spine, radians (negative brings the left shoulder forward)
 * @param {number} pitch Forward lean, radians
 * @param {number} [turn] A turn of the whole frame that the head must not follow (an archer side-on to the target)
 * @returns {void}
 */
export function poseWaist(rig, yaw, pitch, turn = 0) {
  const { frame, hips, neck } = rig, st = rig.stance ??= {};
  // The head keeps most of its line ahead. The frame is mirrored, so a turn about y runs the other way.
  if (neck) {
    const k = rig.neckLoose ? 1 : 0;
    neck.rotation.set(-pitch * 0.7 * k, (yaw + turn) * 0.85 * k, 0);
  }
  if (Math.abs(yaw) + Math.abs(pitch) < 1e-4) {
    if (st.bent) {
      st.bent = false;
      hips.matrix.identity();
      frame.position.x = frame.position.z = 0;
      if (rig.heroGrow === undefined) frame.position.y = 0;
    }
    return;
  }
  st.bent = true;
  Q.setFromEuler(E.set(pitch, yaw, 0, 'XYZ'));
  BASE.copy(frame.quaternion);
  W.set(0, WAIST * frame.scale.y, 0);
  V.copy(W).applyQuaternion(Q);
  V.subVectors(W, V).applyQuaternion(BASE);
  frame.position.set(V.x, (rig.heroGrow === undefined ? 0 : frame.position.y) + V.y, V.z);
  frame.quaternion.multiply(Q);
  // the hips undo the turn about the same point, inside the frame's (mirrored) scale
  BACK.copy(Q).invert();
  V.copy(W).applyQuaternion(BACK);
  M.compose(V.subVectors(W, V), BACK, ONE);
  S.makeScale(frame.scale.x, frame.scale.y, frame.scale.z);
  hips.matrix.copy(SI.copy(S).invert()).multiply(M).multiply(S);
  hips.matrixWorldNeedsUpdate = true;
}

/**
 * How: Put the legs in a group whose matrix poseWaist sets.
 * Why: The legs must not follow the frame when it turns at the waist.
 * @param {object} rig PlayerModel
 * @returns {THREE.Group}
 */
export function fitHips(rig) {
  const hips = rig.hips = new THREE.Group();
  hips.matrixAutoUpdate = false;
  rig.frame.add(hips);
  hips.add(rig.legL, rig.legR);
  return hips;
}
