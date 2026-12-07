import * as THREE from 'three';
import { toGeometry } from '../environment/chunks.js';

// Creature loot that did not fit the bag: each pile is its item, shrunk small, turning slowly and
// bobbing a little above the ground over a soft glow, so it is easy to see and walk over.
const SIZE = 0.38; // tiles: the longest side of a floating item
const LIFT = 0.42; // tiles above the ground the item floats at
const BOB = 0.08, BOB_SPEED = 2.4, SPIN_SPEED = 1.6;
const SHOWN_WITHIN = 64; // tiles: piles further away are not drawn

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,236,170,0.85)');
  grad.addColorStop(0.4, 'rgba(255,220,140,0.3)');
  grad.addColorStop(1, 'rgba(255,220,140,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class LootView {
  constructor(scene, game, itemModels) {
    this.scene = scene;
    this.game = game;
    this.itemModels = itemModels;
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.glow = new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.fallback = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    this.shapes = new Map(); // item id -> { geometry, scale }
    this.pool = [];
  }

  // One geometry per item, centred on its middle, with the scale that makes its longest side SIZE.
  shape(id) {
    let s = this.shapes.get(id);
    if (s) return s;
    const model = this.itemModels.get(id);
    const geometry = model ? toGeometry(model) : this.fallback.clone();
    geometry.computeBoundingBox();
    const box = geometry.boundingBox, centre = new THREE.Vector3(), size = new THREE.Vector3();
    box.getCenter(centre);
    box.getSize(size);
    geometry.translate(-centre.x, -centre.y, -centre.z);
    s = { geometry, scale: SIZE / Math.max(size.x, size.y, size.z, 0.001) };
    this.shapes.set(id, s);
    return s;
  }

  update(clock) {
    const p = this.game.player;
    let used = 0;
    for (const l of this.game.loot) {
      if (Math.hypot(l.x - p.x, l.z - p.z) > SHOWN_WITHIN) continue;
      let entry = this.pool[used++];
      if (!entry) {
        const mesh = new THREE.Mesh(this.fallback, this.material);
        mesh.castShadow = true;
        const halo = new THREE.Sprite(this.glow);
        halo.scale.setScalar(0.9);
        this.scene.add(mesh, halo);
        entry = { mesh, halo };
        this.pool.push(entry);
      }
      const { geometry, scale } = this.shape(l.id);
      const { mesh, halo } = entry;
      mesh.geometry = geometry;
      mesh.scale.setScalar(scale);
      mesh.rotation.y = l.spin + clock * SPIN_SPEED;
      mesh.position.set(l.x, l.y + LIFT + Math.sin(clock * BOB_SPEED + l.spin) * BOB, l.z);
      halo.position.set(l.x, l.y + LIFT, l.z);
      mesh.visible = halo.visible = true;
    }
    for (let i = used; i < this.pool.length; i++) this.pool[i].mesh.visible = this.pool[i].halo.visible = false;
  }
}
