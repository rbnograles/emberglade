// How far one frame closes a gap when easing at `rate` a second: the same feel at any frame rate.
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

// The close camera's height: it follows the head more slowly than it follows across the ground, so
// steps, terraces and jumps lift the view gently. It never trails more than maxLag behind, so a long
// fall or a teleport cannot leave the camera stranded above or below the character.
export const CLOSE_HEIGHT = { rate: 4, maxLag: 1 };
export function followHeight(y, goal, dt, { rate, maxLag } = CLOSE_HEIGHT) {
  const next = y + (goal - y) * ease(rate, dt);
  return Math.max(goal - maxLag, Math.min(goal + maxLag, next));
}

// The field of view opens a little while sprinting on foot, so speed shows on the screen.
export const SPRINT_VIEW = { widen: 5, rateIn: 5, rateOut: 3 };
export function sprintViewShare(share, sprinting, dt) {
  const goal = sprinting ? 1 : 0;
  return share + (goal - share) * ease(sprinting ? SPRINT_VIEW.rateIn : SPRINT_VIEW.rateOut, dt);
}
