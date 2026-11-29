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

export class FirstPersonItem {
  constructor(camera, itemModels) {
    this.itemModels = itemModels;
    this.cache = new Map();
    this.heldKey = null;
    this.isTool = false;
    this.swing = 0;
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
    camera.add(this.group);
  }

  rest() {
    this.mesh.rotation.set(...(this.isTool ? REST_TOOL : REST_ITEM));
  }

  setHeld(id, isTool = false) {
    if (!id) {
      this.heldKey = null;
      this.mesh.visible = false;
      return;
    }
    const key = `${id}:${isTool ? 'tool' : 'item'}`;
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
    this.mesh.scale.setScalar(this.isTool ? 1.15 : 0.75);
    this.rest();
  }

  startSwing() {
    if (this.mesh.visible) this.swing = 1;
  }

  update(dt) {
    this.swing = Math.max(0, this.swing - dt * 4);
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
  }
}
