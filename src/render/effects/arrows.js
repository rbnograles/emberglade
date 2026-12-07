import * as THREE from 'three';
import { toGeometry } from '../environment/chunks.js';
import { singleArrow, ARROW_LOOKS } from '../equipment/bowmodels.js';

const UP = new THREE.Vector3(0, 1, 0), DIR = new THREE.Vector3();
const SUNK = 0.18; // how far the head of a stuck arrow is buried in what it hit

// The player's arrows: in flight each points the way it is flying, and a stuck one stays leaning the
// way it came in, its head buried in the ground, a wall or a tree.
export class ArrowView {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    // one shape per kind of arrow, moved so its origin is the tip: the point that flies and strikes
    this.shapes = new Map(Object.keys(ARROW_LOOKS).map((id) => {
      const g = toGeometry(singleArrow(id));
      g.computeBoundingBox();
      g.translate(0, -g.boundingBox.max.y, 0);
      return [id, g];
    }));
    this.pool = [];
  }

  update() {
    let used = 0;
    const show = (a, sink) => {
      let m = this.pool[used++];
      if (!m) {
        m = new THREE.Mesh(this.shapes.get('arrow'), this.material);
        m.castShadow = true;
        this.scene.add(m);
        this.pool.push(m);
      }
      m.geometry = this.shapes.get(a.id) ?? this.shapes.get('arrow');
      DIR.set(a.vx, a.vy, a.vz).normalize();
      m.quaternion.setFromUnitVectors(UP, DIR);
      m.position.set(a.x + DIR.x * sink, a.y + DIR.y * sink, a.z + DIR.z * sink);
      m.visible = true;
    };
    for (const a of this.game.arrows) show(a, 0);
    for (const s of this.game.stuck) show(s, SUNK);
    for (let i = used; i < this.pool.length; i++) this.pool[i].visible = false;
  }
}
