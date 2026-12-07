import * as THREE from 'three';

const DUST = 18;
const ring = new THREE.RingGeometry(0.82, 1, 48);
ring.rotateX(-Math.PI / 2);
const cube = new THREE.BoxGeometry(1, 1, 1);

/**
 * The leap slam's landing: a bright shockwave ring that races out over the ground and fades, a
 * fainter second ring behind it, and clods of earth thrown up that fall back under gravity.
 */
export class SlamBurst {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    const glow = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    this.rings = [glow(0xdff4ff), glow(0x8fd3ff)].map((material) => {
      const mesh = new THREE.Mesh(ring, material);
      mesh.renderOrder = 9;
      this.group.add(mesh);
      return mesh;
    });
    const dirt = new THREE.MeshStandardMaterial({ color: 0x9b8661, roughness: 1 });
    this.dust = Array.from({ length: DUST }, () => {
      const mesh = new THREE.Mesh(cube, dirt);
      mesh.castShadow = true;
      this.group.add(mesh);
      return { mesh, velocity: new THREE.Vector3(), spin: new THREE.Vector3() };
    });
    this.age = Infinity;
  }

  /** Starts a burst at `at` (world, on the ground). */
  trigger(at) {
    this.group.position.copy(at);
    this.group.visible = true;
    this.age = 0;
    this.dust.forEach((d, i) => {
      const a = (i / DUST) * Math.PI * 2 + Math.random() * 0.3, out = 2.2 + Math.random() * 2.4;
      d.mesh.position.set(Math.cos(a) * 0.35, 0.05, Math.sin(a) * 0.35);
      d.mesh.scale.setScalar(0.07 + Math.random() * 0.09);
      d.velocity.set(Math.cos(a) * out, 2.6 + Math.random() * 2.6, Math.sin(a) * out);
      d.spin.set(Math.random() * 12, Math.random() * 12, Math.random() * 12);
      d.mesh.visible = true;
    });
  }

  /** Scaled seconds; a hit-stop or slow motion slows the burst too. */
  update(dt) {
    if (!this.group.visible) return;
    this.age += dt;
    const t = this.age;
    this.rings.forEach((mesh, i) => {
      const k = Math.max(0, t - i * 0.05) / 0.42; // the second ring trails the first
      mesh.visible = k > 0 && k < 1;
      const r = 0.3 + 2.6 * (1 - (1 - Math.min(1, k)) ** 3);
      mesh.scale.set(r, 1, r);
      mesh.position.y = 0.03 + i * 0.01;
      mesh.material.opacity = (1 - k) ** 1.5 * (i ? 0.6 : 1);
    });
    for (const d of this.dust) {
      if (!d.mesh.visible) continue;
      d.velocity.y -= 14 * dt;
      d.mesh.position.addScaledVector(d.velocity, dt);
      d.mesh.rotation.x += d.spin.x * dt;
      d.mesh.rotation.y += d.spin.y * dt;
      if (d.mesh.position.y < 0) d.mesh.visible = false;
    }
    if (t > 1.6) this.group.visible = false;
  }
}
