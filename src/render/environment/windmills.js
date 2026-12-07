import * as THREE from 'three';
import { toGeometry } from './chunks.js';

// Windmill sails are left out of the chunk meshes and drawn here instead, so they can turn. The
// nearest few are shown, picked again now and then, the way chest sheens and fire lights are.
const SHOWN = 6;
const REACH = 220; // tiles
const SPIN = 0.6; // radians a second
const SIZE = 1.6; // the sails are drawn larger than their voxels, to span the tower
// the way a sail faces out of its tower, by the rotation it was placed with (0 +x, 1 +z, 2 -x, 3 -z)
const YAW = [Math.PI / 2, 0, -Math.PI / 2, Math.PI];
const OUT = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export class Windmills {
  constructor(scene, models) {
    const geo = models.has('windmill_sails') ? toGeometry(models.get('windmill_sails')) : null;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.picked = [];
    this.timer = 0;
    this.slots = Array.from({ length: SHOWN }, () => {
      const group = new THREE.Group(), blades = new THREE.Mesh(geo ?? new THREE.BufferGeometry(), mat);
      blades.castShadow = true;
      blades.scale.setScalar(SIZE);
      group.add(blades);
      group.visible = false;
      scene.add(group);
      return { group, blades };
    });
  }

  update(dt, clock, sails, px, pz) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.5;
      const list = typeof sails === 'function' ? sails() : sails;
      this.picked = list.map((s) => ({ s, d: Math.hypot(s.x - px, s.z - pz) })).filter((e) => e.d < REACH)
        .sort((a, b) => a.d - b.d).slice(0, SHOWN).map((e) => e.s);
    }
    this.slots.forEach(({ group, blades }, i) => {
      const s = this.picked[i];
      group.visible = !!s;
      if (!s) return;
      const r = s.rotation & 3, [ox, oz] = OUT[r];
      // the hub stands just proud of the tower face, high in its storey
      group.position.set(s.x - ox * 0.3, s.y + 1.3, s.z - oz * 0.3);
      group.rotation.y = YAW[r];
      // each windmill turns at its own phase, so a pair never moves in step
      blades.rotation.z = -(clock * SPIN + (s.x * 0.37 + s.z * 0.61));
    });
  }
}
