import * as THREE from 'three';

export const FIRST_PERSON_FOV = 72;
export const FIRST_PERSON_EYE = 1.42;
const MAX_PITCH = 1.48;
const CENTER_AIM = new THREE.Vector2(0, 0);
const DIRECTION = new THREE.Vector3();
const LOOK_AT = new THREE.Vector3();

export const aimNdc = (firstPerson, mouse) => (firstPerson ? CENTER_AIM : mouse);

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
