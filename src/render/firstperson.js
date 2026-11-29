import * as THREE from 'three';
import { toGeometry } from './chunks.js';

export const FIRST_PERSON_FOV = 72;
export const FIRST_PERSON_EYE = 1.42;
const MAX_PITCH = 1.48;
const CENTER_AIM = new THREE.Vector2(0, 0);
const DIRECTION = new THREE.Vector3();
const LOOK_AT = new THREE.Vector3();

export const aimNdc = (firstPerson, mouse) => (firstPerson ? CENTER_AIM : mouse);

export const firstPersonPresentation = (active, vehicleSpec = null) => ({
  hidePlayer: !!active || !!vehicleSpec?.enclosed,
  showItem: !!active,
  eyeLift: 0,
});

export function placeFirstPersonCamera(camera, player, yaw, pitch) {
  const clamped = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch));
  const flat = Math.cos(clamped);
  camera.position.set(player.x, player.y + FIRST_PERSON_EYE, player.z);
  DIRECTION.set(-Math.sin(yaw) * flat, -Math.sin(clamped), -Math.cos(yaw) * flat);
  LOOK_AT.copy(camera.position).add(DIRECTION);
  camera.lookAt(LOOK_AT);
  if (camera.fov !== FIRST_PERSON_FOV) {
    camera.fov = FIRST_PERSON_FOV;
    camera.updateProjectionMatrix();
  }
}

const REST_TOOL = [-0.35, -0.65, 0.18];
const REST_ITEM = [-0.1, -0.45, 0];
// A bow or crossbow is held up nearer the middle, turned to point where the crosshair is; drawn, it
// comes in closer and squarer to the eye. [x, y, z] offsets from the held item's corner, and turns.
const BOW_REST = { at: [-0.16, 0.02, 0], turn: 1.2, cant: 0.32 };
const BOW_DRAWN = { at: [-0.3, 0.07, 0.05], turn: 1.45, cant: 0.12 };

export class FirstPersonItem {
  constructor(camera, itemModels) {
    this.itemModels = itemModels;
    this.cache = new Map();
    this.heldKey = null;
    this.isTool = false;
    this.swing = 0;
    this.draw = 0; // how far the bow is drawn, 0 to 1
    this.kick = 0; // the jolt of a shot, fading
    this.clock = 0;
    // the arrow on the string while a bow is drawn, one shape per kind of arrow
    this.nockShapes = new Map();
    this.nock = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, depthTest: false, depthWrite: false }));
    this.nock.renderOrder = 101;
    this.nock.frustumCulled = false;
    this.nock.visible = false;
    this.group = new THREE.Group();
    this.group.position.set(0.38, -0.32, -0.7);
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({
      vertexColors: true,
      depthTest: false,
      depthWrite: false,
    }));
    this.mesh.visible = false;
    this.mesh.renderOrder = 100;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.mesh.add(this.nock);
    camera.add(this.group);
  }

  rest() {
    if (this.isBow) return this.aimBow();
    this.mesh.position.set(0, 0, 0);
    this.mesh.rotation.order = 'XYZ';
    this.mesh.rotation.set(...(this.isTool ? REST_TOOL : REST_ITEM));
  }

  // The bow, between resting and fully drawn; a fully drawn bow trembles a little, and a shot kicks.
  aimBow() {
    const k = this.draw, lerp = (a, b) => a + (b - a) * k;
    const shake = k >= 1 ? Math.sin(this.clock * 43) * 0.004 : 0;
    const [x0, y0, z0] = BOW_REST.at, [x1, y1, z1] = BOW_DRAWN.at;
    this.mesh.position.set(lerp(x0, x1) + shake, lerp(y0, y1) + shake * 0.6, lerp(z0, z1) + this.kick * 0.09);
    this.mesh.rotation.order = 'ZYX';
    this.mesh.rotation.set(-this.kick * 0.25, lerp(BOW_REST.turn, BOW_DRAWN.turn), lerp(BOW_REST.cant, BOW_DRAWN.cant));
  }

  // How far the bow in hand is drawn (0 to 1), and which arrow is on the string (null: none shown).
  setDraw(share, arrowId = null, arrowShape = null) {
    this.draw = this.isBow ? Math.max(0, Math.min(1, share)) : 0;
    const show = !!(this.isBow && this.draw > 0 && arrowId && arrowShape);
    this.nock.visible = show;
    if (!show) return;
    if (!this.nockShapes.has(arrowId)) {
      // lying along the bow's +x, the way it shoots, with the tip at the origin
      const g = toGeometry(arrowShape).clone();
      g.computeBoundingBox();
      g.translate(0, -g.boundingBox.max.y, 0);
      g.rotateZ(-Math.PI / 2);
      this.nockShapes.set(arrowId, g);
    }
    this.nock.geometry = this.nockShapes.get(arrowId);
    // the string comes back as the bow is drawn, taking the arrow with it until its head is at the grip
    this.nock.position.set(0.08 + (1 - this.draw) * 0.2, 0.012, 0);
  }

  startShot() {
    if (this.mesh.visible && this.isBow) this.kick = 1;
    this.nock.visible = false;
  }

  setHeld(id, isTool = false) {
    if (!id) {
      this.heldKey = null;
      this.mesh.visible = false;
      return;
    }
    const key = `${id}:${isTool === 'bow' ? 'bow' : isTool ? 'tool' : 'item'}`;
    this.isBow = isTool === 'bow';
    this.isTool = !!isTool;
    if (!this.cache.has(key)) {
      const geometry = toGeometry(this.itemModels.get(id)).clone();
      geometry.computeBoundingBox();
      const size = geometry.boundingBox.getSize(new THREE.Vector3());
      const centre = geometry.boundingBox.getCenter(new THREE.Vector3());
      const scale = 0.62 / Math.max(size.x, size.y, size.z);
      geometry.translate(-centre.x, -centre.y, -centre.z);
      geometry.scale(scale, scale, scale);
      this.cache.set(key, geometry);
    }
    this.heldKey = key;
    this.mesh.geometry = this.cache.get(key);
    this.mesh.visible = true;
    this.mesh.scale.setScalar(this.isBow ? 1.3 : this.isTool ? 1.15 : 0.75);
    if (!this.isBow) this.nock.visible = false;
    this.rest();
  }

  startSwing() {
    if (this.mesh.visible && !this.isBow) this.swing = 1;
  }

  update(dt) {
    this.clock += dt;
    this.swing = Math.max(0, this.swing - dt * 4);
    this.kick = Math.max(0, this.kick - dt * 5);
    this.rest();
    if (this.swing > 0) {
      const arc = Math.sin(this.swing * Math.PI);
      this.mesh.rotation.x -= arc * 0.8;
      this.mesh.rotation.z -= arc * 0.65;
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.mesh.material.dispose();
    for (const geometry of this.cache.values()) geometry.dispose();
    this.cache.clear();
    for (const geometry of this.nockShapes.values()) geometry.dispose();
    this.nockShapes.clear();
  }
}
