import * as THREE from 'three';

const FORWARD = new THREE.Vector3(1, 0, 0), DIR = new THREE.Vector3();

// The tank's shells in flight (game.shells): a dark iron slug, glowing faintly, nose first along
// the way it is flying. One mesh to a shell, kept and reused.
export class ShellView {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.geometry = new THREE.BoxGeometry(0.5, 0.2, 0.2);
    this.material = new THREE.MeshLambertMaterial({ color: 0x3d4248, emissive: 0x2a1a08 });
    this.pool = [];
  }

  update() {
    const shells = this.game.shells;
    shells.forEach((s, i) => {
      let m = this.pool[i];
      if (!m) {
        m = new THREE.Mesh(this.geometry, this.material);
        m.castShadow = true;
        this.scene.add(m);
        this.pool.push(m);
      }
      DIR.set(s.vx, s.vy, s.vz).normalize();
      m.quaternion.setFromUnitVectors(FORWARD, DIR);
      m.position.set(s.x, s.y, s.z);
      m.visible = true;
    });
    for (let i = shells.length; i < this.pool.length; i++) this.pool[i].visible = false;
  }
}
