import * as THREE from 'three';

const MAX = 128; // samples kept: hilt/tip pairs along the ribbon
const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scale = new THREE.Vector3();
const lerpPos = new THREE.Vector3(), lerpQuat = new THREE.Quaternion();
const box = new THREE.Box3(), corner = new THREE.Vector3(), toLocal = new THREE.Matrix4();

/**
 * The point of `object` farthest from its own origin (the grip), in its local space: the blade tip.
 * @param {THREE.Object3D} object Held weapon root.
 * @returns {THREE.Vector3} Tip in the object's local space.
 */
export function findTip(object) {
  object.updateMatrixWorld(true);
  toLocal.copy(object.matrixWorld).invert();
  const tip = new THREE.Vector3();
  object.traverse((o) => {
    const geometry = o.geometry;
    if (!geometry?.attributes?.position) return;
    geometry.computeBoundingBox();
    box.copy(geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toLocal, o.matrixWorld));
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
      if (corner.lengthSq() > tip.lengthSq()) tip.copy(corner);
    }
  });
  return tip;
}

/**
 * A fading ribbon swept by a blade, from its hilt edge to its tip. Between frames the blade's
 * turn is slerped in small steps, so a fast cut draws a round arc and not a fan of flat wedges.
 * Additive blending fades it by darkening its colour toward black.
 */
export class BladeTrail {
  /**
   * @param {THREE.Scene} scene Where the ribbon is drawn.
   * @param {{ life?: number, color?: number, step?: number, inner?: number, minTurn?: number }} [opts] life:
   *   seconds a sample lasts; step: radians between in-between samples; inner: where the ribbon starts along
   *   the blade (0 grip, 1 tip); minTurn: radians a second the blade must turn to draw, so the slow
   *   wind-up and recovery leave nothing and only the cut does.
   */
  constructor(scene, { life = 0.16, color = 0xd8f2ff, step = 0.07, inner = 0.32, minTurn = 28 } = {}) {
    this.life = life;
    this.minTurn = minTurn;
    this.step = step;
    this.inner = inner;
    this.color = new THREE.Color(color);
    this.samples = [];
    this.last = null;
    this.fast = false;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const index = [];
    for (let i = 0; i < MAX - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geometry.setIndex(index);
    geometry.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    scene.add(this.mesh);
  }

  /**
   * Ages the ribbon and, while `emitting`, adds the blade's current sweep.
   * @param {number} dt Scaled seconds (slow motion and hit-stop slow the fade too).
   * @param {boolean} emitting True while a stroke is under way.
   * @param {THREE.Object3D} object Held weapon, with its world matrix up to date.
   * @param {THREE.Vector3} tip Blade tip in the object's local space.
   */
  update(dt, emitting, object, tip) {
    for (const s of this.samples) s.age += dt;
    while (this.samples.length && this.samples[0].age >= this.life) this.samples.shift();
    if (emitting && object) {
      object.matrixWorld.decompose(pos, quat, scale);
      const turn = this.last ? this.last.quat.angleTo(quat) : 0;
      const fast = this.last && dt > 0 && turn / dt >= this.minTurn;
      if (fast && !this.fast) {
        // A new burst. Unlit spacers keep the ribbon from bridging back to the last cut.
        if (this.samples.length) {
          const tail = this.samples[this.samples.length - 1];
          this.samples.push({ start: tail.start.clone(), end: tail.end.clone(), age: tail.age, dark: true });
          this.add(this.last.pos, this.last.quat, tip, dt, true);
        }
        this.add(this.last.pos, this.last.quat, tip, dt);
      }
      this.fast = fast;
      if (fast) {
        const n = Math.min(24, Math.max(1, Math.ceil(turn / this.step)));
        for (let i = 1; i <= n; i++) {
          const k = i / n;
          lerpPos.lerpVectors(this.last.pos, pos, k);
          lerpQuat.slerpQuaternions(this.last.quat, quat, k);
          this.add(lerpPos, lerpQuat, tip, dt * (1 - k));
        }
      }
      this.last = { pos: pos.clone(), quat: quat.clone() };
    } else {
      this.last = null;
      this.fast = false;
    }
    while (this.samples.length > MAX) this.samples.shift();
    this.write();
  }

  add(at, turn, tip, age, dark = false) {
    const end = tip.clone().multiply(scale).applyQuaternion(turn).add(at);
    const start = tip.clone().multiplyScalar(this.inner).multiply(scale).applyQuaternion(turn).add(at);
    this.samples.push({ start, end, age, dark });
  }

  /** Drop the ribbon at once (weapon swap, view change). */
  clear() {
    this.samples.length = 0;
    this.last = null;
    this.fast = false;
    this.write();
  }

  write() {
    const geometry = this.mesh.geometry;
    const p = geometry.attributes.position.array, c = geometry.attributes.color.array;
    const n = this.samples.length;
    for (let i = 0; i < n; i++) {
      const s = this.samples[i];
      const fade = Math.max(0, 1 - s.age / this.life);
      const glow = s.dark ? 0 : fade * fade; // the newest edge bright, the tail gone quickly
      s.start.toArray(p, i * 6);
      s.end.toArray(p, i * 6 + 3);
      c[i * 6] = this.color.r * glow * 0.12; c[i * 6 + 1] = this.color.g * glow * 0.12; c[i * 6 + 2] = this.color.b * glow * 0.12;
      c[i * 6 + 3] = this.color.r * glow; c[i * 6 + 4] = this.color.g * glow; c[i * 6 + 5] = this.color.b * glow;
    }
    geometry.attributes.position.needsUpdate = geometry.attributes.color.needsUpdate = true;
    geometry.setDrawRange(0, n > 1 ? (n - 1) * 6 : 0);
  }
}
