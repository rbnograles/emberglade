// First-person view: the camera sits at the character's eyes and looks where the player turns it.
// Yaw is the same angle the orbit camera uses (the orbit camera stands at +yaw and looks back at the
// character), so walking "forward" means the same thing in both views. Pitch is up (+) and down (-).
export const EYE = 1.45; // eye height above the feet
export const FP_FOV = 72;
export const MAX_LOOK = 1.45; // just short of straight up or straight down

export const clampLook = (pitch) => Math.max(-MAX_LOOK, Math.min(MAX_LOOK, pitch));

// Unit vector the eyes look along.
export function lookDir(yaw, pitch) {
  const c = Math.cos(pitch);
  return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
}

// The way the character faces (the angle the model and placing use: atan2 of x over z).
export const facingOf = (yaw) => Math.atan2(-Math.sin(yaw), -Math.cos(yaw));

// Turning the view by a mouse or a finger: right turns right, down looks down.
// -> [yaw, pitch] after moving (dx, dy) pixels at `speed` radians a pixel.
export function turnLook(yaw, pitch, dx, dy, speed) {
  return [yaw - dx * speed, clampLook(pitch - dy * speed)];
}
