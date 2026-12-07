import * as THREE from 'three';
import { placeFoot, reachHand } from '../../render/characters/sword-poses.js';

// The motion lab's spear: a two-handed stance and a three-hit thrust combo (third and first person),
// the straight trails the tip leaves, the ring burst of the last hit and the lines each hit checks.
// A spear never swings.

/**
 * The three steps, each as shares of its own `time` (seconds): wind-up ends at `wind`, the tip
 * reaches full extension at `strike` (the hit is checked there and the combo window opens), the
 * active phase ends at `hold`, then it recovers to the stance. pull/reach: how far both hands move
 * back and forward along the aim. lift: how far the wind-up raises them. crouch: extra knee bend.
 * advance: how far the body travels along the aim, from `moveFrom` to `moveTo`.
 */
export const SPEAR_COMBO = Object.freeze([
  { name: 'Quick thrust', time: 0.5, wind: 0.28, strike: 0.42, hold: 0.52, pull: 0.08, reach: 0.3, lift: 0, crouch: 0, lean: 0.2,
    advance: 0, moveFrom: 0, moveTo: 1, line: 0.55, damage: 1, trail: { color: 0xd8f2ff, width: 0.05, life: 0.14 } },
  { name: 'Advancing thrust', time: 0.52, wind: 0.36, strike: 0.45, hold: 0.55, pull: 0.14, reach: 0.34, lift: 0.24, crouch: 0, lean: 0.24,
    advance: 0.22, moveFrom: 0, moveTo: 0.45, line: 0.55, damage: 1, trail: { color: 0xffffff, width: 0.09, life: 0.2, glow: 1.6 } },
  { name: 'Heavy piercing lunge', time: 0.95, wind: 0.46, strike: 0.56, hold: 0.66, pull: 0.26, reach: 0.4, lift: 0, crouch: 0.1, lean: 0.34,
    advance: 0.6, moveFrom: 0.46, moveTo: 0.58, line: 1.1, damage: 2.5, knockback: 0.45, ring: true,
    trail: { color: 0xffd38a, width: 0.2, life: 0.28, glow: 1.4 } },
]);
/** Seconds the next step may be pressed after the tip reaches full extension. */
export const COMBO_WINDOW = 0.6;
/** How far to each side of the line a hit reaches. */
export const THRUST_RADIUS = 0.08;

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const u = clamp01(t); return u * u * (3 - 2 * u); };
const easeOut = (t) => 1 - (1 - clamp01(t)) ** 3;
const stepOf = (step) => SPEAR_COMBO[step] ?? SPEAR_COMBO[0];

/** True for a thrusting polearm: spears, lances, pikes and tridents. Halberds and scythes still swing. */
export const isSpear = (id) => /(?:spear|lance|pike|trident)/.test(id ?? '');

/**
 * Where a step is at time t (0..1; 1 and over is the stance). push: -1 pulled back, +1 full reach.
 * raise: how far the wind-up lift is held. load: the deeper knee bend.
 */
export function thrustPhase(step, t) {
  const c = stepOf(step);
  if (t >= 1) return { push: 0, raise: 0, load: 0 };
  const recover = t < c.hold ? 0 : smooth((t - c.hold) / (1 - c.hold));
  const raise = t < c.hold ? smooth(t / c.wind) : 1 - recover;
  const load = (t < c.wind ? smooth(t / c.wind) : 1 - 0.4 * smooth((t - c.wind) / (c.strike - c.wind))) * (1 - recover);
  if (t < c.wind) return { push: -smooth(t / c.wind), raise, load };
  if (t < c.strike) return { push: -1 + 2 * easeOut((t - c.wind) / (c.strike - c.wind)), raise, load };
  return { push: 1 - recover, raise, load };
}

/** World units the step has carried the body along the aim by time t. */
export const spearRootAt = (step, t) => {
  const c = stepOf(step);
  return c.advance * smooth((Math.min(1, t) - c.moveFrom) / (c.moveTo - c.moveFrom));
};

/** True while the tip drives forward fast enough to leave a trail. */
export const thrustTrailing = (step, t) => t >= stepOf(step).wind && t < stepOf(step).hold;

/**
 * The combo: a counter (0 idle, 1 to 3 the step under way or just done) and a window timer. A press
 * when idle starts step 1; a press inside a step's window starts the next one. A press before the
 * active phase ends is kept for its end. Step 3 takes no press until its recovery is over, then the
 * counter goes back to 0. A window that runs out also puts the counter back to 0.
 */
export class SpearCombo {
  constructor() { this.reset(); }

  reset() {
    this.count = 0;
    this.step = 0;
    this.t = 1;
    this.window = 0; // seconds left; 0 when closed
    this.queued = false;
    this.struck = false; // this step has checked its hit
  }

  /** True while the aim may not turn: from the press to the end of the active phase. */
  get aimLocked() { return this.t < stepOf(this.step).hold; }

  /** True when a press now would start a step. */
  canStart() {
    if (this.count === 0) return true;
    if (this.count >= 3) return false;
    return this.t >= stepOf(this.step).hold && this.window > 0;
  }

  /** A click or F. Returns true when a step starts now. */
  press() {
    if (this.canStart()) return this.start(this.count);
    if (this.count < 3 && this.t < stepOf(this.step).hold) this.queued = true; // the active phase finishes first
    return false;
  }

  start(step) {
    this.step = step;
    this.count = step + 1;
    this.t = 0;
    this.window = 0;
    this.queued = false;
    this.struck = false;
    return true;
  }

  /**
   * Advances the step. Returns { strike, started, before }: `strike` is the step that reached full
   * extension this frame (or -1), `started` is true when a kept press started the next step.
   */
  update(dt) {
    const c = stepOf(this.step), before = this.t;
    let strike = -1, started = false;
    if (this.count > 0 && this.t < 1) {
      this.t = Math.min(1, this.t + dt / c.time);
      if (!this.struck && before < c.strike && this.t >= c.strike) {
        this.struck = true;
        strike = this.step;
        if (this.count < 3) this.window = COMBO_WINDOW - (this.t - c.strike) * c.time;
      }
    }
    if (this.window > 0 && strike < 0) this.window = Math.max(0, this.window - dt);
    if (this.queued && this.canStart()) started = this.start(this.count);
    else if (this.count > 0 && this.t >= 1 && (this.count >= 3 || this.window <= 0)) {
      this.count = 0; // the recovery already ends in the stance
      this.queued = false;
    }
    return { strike, started, before };
  }
}

// Third person, in the body's root space: +z ahead, +x the right (back) hand's side, feet at y 0.
const STANCE = {
  crouch: 0.1, // the knees bend to lower the body
  pitch: 0.1, // a small lean toward the aim
  twist: -0.45, // the torso turns side-on, left shoulder ahead (the rig is mirrored: negative turns it so)
  feet: [[-0.2, 0.2], [0.24, -0.17]], // [x, z] of the left (front) and right (back) soles
  back: new THREE.Vector3(0.07, 0.58, 0.03), // the right fist, at the waist by the back hip
  aim: new THREE.Vector3(-0.05, -0.15, 1).normalize(), // the shaft: ahead, a little in and down
};
// The model's own grip is 28% up a 1.44 shaft: the butt at -0.4, the middle at +0.32.
const BACK_GRIP = 0.22; // the right fist, this far behind that grip (near the butt)
const FRONT_GRIP = 0.17; // the left fist, this far ahead of it (near the middle of the shaft)
const UPPER_ARM = 0.24, FOREARM = 0.19, SHOULDER_REACH = 0.1; // the front shoulder comes forward up to this far
const HIP_HEIGHT = 0.5;
const Y = new THREE.Vector3(0, 1, 0);
const hand = new THREE.Vector3(), dir = new THREE.Vector3(), hip = new THREE.Vector3(), point = new THREE.Vector3();
const chain = new THREE.Quaternion(), spin = new THREE.Quaternion(), inverse = new THREE.Quaternion();

/** A point in the body's root space, in the space of `node`'s parent. */
function rootToParent(hero, node, p) {
  hero.group.localToWorld(point.copy(p).multiply(hero.frame.scale));
  return node.parent.worldToLocal(point);
}

/**
 * Two-handed spear stance, walk and combo step. Sets the feet, hips and both arms, then lays the
 * shaft along the aim with the right fist near the butt and the left fist near the middle of the
 * shaft. Replaces the game's own arm and leg pose for the frame.
 */
export function poseSpearHero(hero, step, t, clock, speed) {
  const frame = hero.frame, scale = frame.scale, held = hero.held, c = stepOf(step);
  hero.bendJoints({}); // split the limbs at elbow and knee
  hero.armL.scale.set(1, 1, 1);
  hero.armR.scale.set(1, 1, 1);
  hero.armL.userData.spearBase ??= hero.armL.position.clone();
  hero.armL.position.copy(hero.armL.userData.spearBase);
  const { push, raise, load } = thrustPhase(step, t), out = Math.max(0, push), back = Math.max(0, -push);
  const stride = Math.min(1, speed / 4), phase = hero.phase;
  const bob = Math.abs(Math.sin(phase)) * 0.022 * stride; // the body rises over each step
  // Body: low and side-on; leans back on the wind-up and forward into the thrust, the torso turning square.
  frame.position.set(0, (-0.065 - STANCE.crouch - c.crouch * load + bob) * scale.y, (0.1 * out - 0.03 * back) * scale.z);
  frame.rotation.set(STANCE.pitch + c.lean * out - 0.06 * back + Math.sin(clock * 1.7) * 0.01, STANCE.twist * (1 - 0.3 * out), 0);
  hip.set(0, HIP_HEIGHT, 0).multiply(scale);
  frame.position.add(hip).sub(hip.applyQuaternion(frame.quaternion)); // the lean bends at the hips
  // Feet: wide and planted; they step in place while walking, the front foot lifts while the body
  // travels, and slides into the thrust.
  const moving = c.advance > 0 && t < 1 ? Math.sin(Math.PI * clamp01((t - c.moveFrom) / (c.moveTo - c.moveFrom))) : 0;
  for (const [i, side] of [[0, -1], [1, 1]]) {
    const [x, z] = STANCE.feet[i];
    const lift = Math.max(0, side * Math.cos(phase)) ** 2 * stride * 0.08 + (side < 0 ? 0.09 * moving : 0);
    const slide = side * Math.sin(phase) * stride * 0.12 + (side < 0 ? 0.08 * out : 0);
    placeFoot(hero, side < 0 ? hero.legL : hero.legR, hero.joints[i + 2].hinge, x, lift, z + slide);
  }
  hero.group.updateMatrixWorld(true);
  // Back (right) hand: on the aim line, moved straight back and forward along it, raised by the lift.
  const shift = c.reach * out - c.pull * back;
  const sway = Math.sin(phase * 2 + 0.6) * 0.018 * stride + Math.sin(clock * 1.7) * 0.006; // the walk's small vertical motion
  hand.copy(STANCE.back).addScaledVector(STANCE.aim, shift);
  hand.y += sway + c.lift * raise;
  hero.joints[1].hinge.rotation.set(-reachHand(hero.armR, rootToParent(hero, hero.armR, hand), 1), 0, 0);
  hero.armR.updateMatrixWorld(true);
  // The shaft along the aim, in the body's frame (the frame has the rig's mirror, so undo its scale).
  inverse.copy(frame.quaternion).invert();
  dir.copy(STANCE.aim).multiply(scale).applyQuaternion(inverse).divide(scale).normalize();
  chain.identity();
  for (let node = held.parent; node !== frame; node = node.parent) chain.premultiply(node.quaternion);
  held.quaternion.copy(chain.invert()).multiply(spin.setFromUnitVectors(Y, dir));
  if (!held.userData.labBase || held.userData.labBaseFor !== hero.heldId) {
    held.userData.labBase = held.position.clone();
    held.userData.labBaseFor = hero.heldId;
  }
  held.scale.setScalar(hero.heldBaseScale ?? 1);
  // Slide the shaft forward through the fist so the fist closes near the butt.
  held.position.copy(held.userData.labBase).add(point.set(0, BACK_GRIP, 0).applyQuaternion(held.quaternion));
  // Front (left) hand: on the shaft near its middle; past its reach the arm goes straight.
  held.updateMatrixWorld(true);
  held.localToWorld(point.set(0, FRONT_GRIP, 0));
  hero.armL.parent.updateWorldMatrix(true, false);
  hero.armL.parent.worldToLocal(point);
  // Short blocky arms: a far grip brings the shoulder forward first, then the arm goes straight.
  const gap = point.distanceTo(hero.armL.position) - (UPPER_ARM + FOREARM) * 0.92;
  if (gap > 0) hero.armL.position.addScaledVector(hand.copy(point).sub(hero.armL.position).normalize(), Math.min(SHOULDER_REACH, gap));
  hero.joints[0].hinge.rotation.set(-reachHand(hero.armL, point, -1, 1.3), 0, 0);
}

/** Puts the front shoulder back where the rig keeps it. */
export function releaseSpearPose(hero) {
  if (hero.armL.userData.spearBase) hero.armL.position.copy(hero.armL.userData.spearBase);
}

// First person, in the viewmodel group's space (-z ahead): low at the right, the tip at the reticle.
// The first-person tool is built 0.84 long; the third-person spear is 1.44 against an arm the same width.
const FP_SIZE = (1.44 * 0.15 / 0.16) / 0.84;
const FP_REST = new THREE.Vector3(0.2, -0.3, -0.02);
const FP_AIM = new THREE.Vector3(-0.1, 0.07, -1).normalize();
const fpTurn = new THREE.Quaternion();

/** Places the first-person spear for the stance and each combo step, straight along the view. */
export function poseSpearFP(fp, step, t) {
  const c = stepOf(step), { push, raise } = thrustPhase(step, t);
  const m = fp.mesh;
  m.scale.setScalar(FP_SIZE);
  m.position.copy(FP_REST).addScaledVector(FP_AIM, push > 0 ? push * c.reach * 0.8 : push * c.pull * 0.8);
  m.position.y += c.lift * 0.45 * raise;
  m.quaternion.copy(fpTurn.setFromUnitVectors(Y, FP_AIM));
}

const ray = new THREE.Ray(), wide = new THREE.Box3(), hitAt = new THREE.Vector3();

/** True when `box` lies on the narrow line of `length` ahead of `tip` along `direction` (world). */
export function thrustHits(tip, direction, box, length) {
  wide.copy(box).expandByScalar(THRUST_RADIUS);
  if (wide.containsPoint(tip)) return true;
  ray.set(tip, direction);
  return !!ray.intersectBox(wide, hitAt) && hitAt.distanceTo(tip) <= length;
}

/**
 * A straight streak from where the thrust started to where the tip is now, bright at the tip and
 * clear at the tail. It turns about its own length to face the camera, and fades once the thrust stops.
 */
export class ThrustTrail {
  constructor(scene, { color = 0xd8f2ff, width = 0.09, life = 0.18, glow = 1 } = {}) {
    this.width = width;
    this.life = life;
    this.age = Infinity;
    this.start = new THREE.Vector3();
    this.end = new THREE.Vector3();
    this.emitting = false;
    const geometry = new THREE.BufferGeometry();
    // x 0 (tail) to 1 (tip), y -0.5 to 0.5; the colour fades to black at the tail (clear when added).
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0]), 3));
    const c = new THREE.Color(color).multiplyScalar(glow); // over 1 reads brighter when added
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array([0, 0, 0, c.r, c.g, c.b, c.r, c.g, c.b, 0, 0, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.axisX = new THREE.Vector3();
    this.axisY = new THREE.Vector3();
    this.axisZ = new THREE.Vector3();
  }

  clear() {
    this.emitting = false;
    this.age = Infinity;
    this.mesh.visible = false;
  }

  /**
   * @param {number} dt Scaled seconds.
   * @param {boolean} emitting True while the tip drives forward.
   * @param {THREE.Vector3|null} tip Tip in world space.
   * @param {THREE.Camera} camera The camera the streak faces.
   */
  update(dt, emitting, tip, camera) {
    if (emitting && tip) {
      if (!this.emitting) this.start.copy(tip);
      this.end.copy(tip);
      this.age = 0;
    } else this.age += dt;
    this.emitting = emitting && !!tip;
    const fade = 1 - this.age / this.life;
    const length = this.start.distanceTo(this.end);
    this.mesh.visible = fade > 0 && length > 0.05;
    if (!this.mesh.visible) return;
    this.mesh.material.opacity = Math.min(1, fade);
    const { axisX, axisY, axisZ } = this;
    axisX.copy(this.end).sub(this.start).divideScalar(length);
    axisZ.copy(camera.position).sub(this.start).projectOnPlane(axisX).normalize();
    axisY.crossVectors(axisZ, axisX).normalize();
    // A thinner streak as it fades.
    const w = this.width * (0.4 + 0.6 * Math.min(1, fade));
    this.mesh.matrix.makeBasis(axisX.multiplyScalar(length), axisY.multiplyScalar(w), axisZ).setPosition(this.start);
    this.mesh.matrixWorldNeedsUpdate = true; // the scene's own update copies it (the scene does not move)
  }
}

const Z = new THREE.Vector3(0, 0, 1);

/**
 * A ring burst round the spear tip: two rings square to the thrust that grow and fade, the second
 * a moment behind the first.
 */
export class RingBurst {
  constructor(scene, { color = 0xffe2a8, life = 0.32 } = {}) {
    this.life = life;
    this.age = Infinity;
    this.rings = [0, 0.06].map((delay) => {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40), new THREE.MeshBasicMaterial({
        color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      }));
      mesh.visible = false;
      mesh.renderOrder = 11;
      scene.add(mesh);
      return { mesh, delay };
    });
  }

  /** Starts a burst at `at`, square to `direction` (both world). */
  trigger(at, direction) {
    this.age = 0;
    for (const { mesh } of this.rings) {
      mesh.position.copy(at);
      mesh.quaternion.setFromUnitVectors(Z, direction);
    }
  }

  clear() {
    this.age = Infinity;
    for (const { mesh } of this.rings) mesh.visible = false;
  }

  update(dt) {
    this.age += dt;
    for (const { mesh, delay } of this.rings) {
      const k = (this.age - delay) / this.life;
      mesh.visible = k >= 0 && k < 1;
      if (!mesh.visible) continue;
      mesh.scale.setScalar(0.08 + 0.42 * (1 - (1 - k) ** 3));
      mesh.material.opacity = (1 - k) ** 1.5;
    }
  }
}
