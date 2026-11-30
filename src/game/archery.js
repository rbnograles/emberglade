// Bows, the crossbow and their arrows: how far a draw has gone, how an arrow is launched so that it
// lands where it is aimed, how it flies, and what it can be aimed at. These are the rules only; the
// game keeps the arrows in flight and the ones stuck where they fell (see Game.shoot).
import { ITEMS } from './items.js';

export const GRAVITY = 9; // tiles a second, every second, pulling an arrow down
export const ARROW_LIFE = 4; // seconds an arrow can stay in the air before it is gone
const ARROW_STEP = 0.25; // an arrow moves this far at a time, so it cannot skip through a thin body
export const STUCK_SECONDS = 60; // how long a missed arrow stays where it landed
export const MAX_STUCK = 48; // more than this lying about, and the oldest goes
export const PICKUP_REACH = 1.1; // tiles: walking this close to a stuck arrow picks it up
export const ASSIST_RANGE = 24; // touch and gamepad aim at creatures this close
const ASSIST_CONE = 0.9; // radians either side of the way the character faces
const SWIFT = 2 / 3; // feather balance: a draw or a reload takes two thirds as long
const FIRE_BONUS = 2; // a fire arrow hits as an ember edge does

// The ranged weapon in a stack: { damage, speed, draw } for a bow, { damage, speed, reload } for
// the crossbow. null for anything else.
export const rangedOf = (stack) => (stack ? ITEMS[stack.id]?.ranged ?? null : null);

/**
 * Returns the magic weapon definition of an item stack, or null if it isn't one.
 *
 * How: Looks up `ITEMS[stack.id].magic` and returns the full magic descriptor.
 * Why: Magic staves follow a parallel path to ranged bows but consume mana instead of arrows,
 * enabling long-range casting attacks with cooldowns and special effects.
 * Benefits: Reuses the existing item-lookup pattern so magic staves fit cleanly into the
 * weapon pipeline without special-casing in multiple call sites.
 *
 * @param {Object|null} stack - An inventory stack with `.id`.
 * @returns {Object|null} The magic weapon descriptor or null.
 */
export const magicOf = (stack) => (stack ? ITEMS[stack.id]?.magic ?? null : null);
export const isArrow = (id) => !!ITEMS[id]?.arrow;

// Seconds to a full draw of a bow, or for the crossbow to reload.
export function readyTime(stack) {
  const r = rangedOf(stack);
  if (!r) return 0;
  return (r.draw ?? r.reload) * (stack.e === 'swift' ? SWIFT : 1);
}

// How hard and how fast an arrow leaves the weapon. draw: the share of a full draw, 0 to 1; a tap
// is a weak lob, a full draw goes far and hits hard. The crossbow always shoots at full strength.
export function shotPower(ranged, draw) {
  const d = ranged.reload ? 1 : Math.max(0, Math.min(1, draw));
  return { damage: ranged.damage * (0.25 + 0.75 * d), speed: ranged.speed * (0.4 + 0.6 * d) };
}

// What the arrow itself adds to a hit. Its edge works as the weapon enhancement of the same name.
export const arrowBonus = (id) => (ITEMS[id]?.edge === 'ember' ? FIRE_BONUS : 0);

// The arrows a bow shoots next: the first stack of them, hotbar first, then the pack, left to right.
export const nextArrowSlot = (slots) => slots.findIndex((s) => s && isArrow(s.id));
export const arrowCount = (slots) => slots.reduce((n, s) => n + (s && isArrow(s.id) ? s.n : 0), 0);

// The velocity that lands an arrow shot at `speed` from `from` on `to`, on the lower of the two arcs
// that do. Out of its reach, it goes up at the angle that carries furthest and falls short.
export function launchVelocity(from, to, speed, g = GRAVITY) {
  const dx = to.x - from.x, dz = to.z - from.z, dy = to.y - from.y, d = Math.hypot(dx, dz);
  if (d < 1e-3) return { vx: 0, vy: dy < 0 ? -speed : speed, vz: 0 };
  const v2 = speed * speed, root = v2 * v2 - g * (g * d * d + 2 * dy * v2);
  const angle = root >= 0 ? Math.atan((v2 - Math.sqrt(root)) / (g * d)) : Math.PI / 4;
  const flat = Math.cos(angle) * speed;
  return { vx: (dx / d) * flat, vy: Math.sin(angle) * speed, vz: (dz / d) * flat };
}

// Straight along a direction (any length), at `speed`.
export function velocityAlong(dir, speed) {
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
  return { vx: (dir.x / len) * speed, vy: (dir.y / len) * speed, vz: (dir.z / len) * speed };
}

// Move an arrow on by dt, a short step at a time, falling as it goes. After every step `stop(arrow)`
// is asked whether it has struck something; the first answer that is not null ends the flight there
// and is returned. Otherwise the arrow ages and null comes back.
export function fly(a, dt, stop) {
  const steps = Math.max(1, Math.ceil((Math.hypot(a.vx, a.vy, a.vz) * dt) / ARROW_STEP)), h = dt / steps;
  for (let i = 0; i < steps; i++) {
    a.x += a.vx * h;
    a.y += a.vy * h;
    a.z += a.vz * h;
    a.vy -= GRAVITY * h;
    const hit = stop(a);
    if (hit) return hit;
  }
  a.life -= dt;
  return null;
}

// A body an arrow can strike: { x, z } its middle, y its feet, r how far out it reaches (hit, when
// given, for what flies at it: a great creature's whole flank), h how tall.
export const inBody = (p, b) => Math.hypot(p.x - b.x, p.z - b.z) < (b.hit ?? b.r) && p.y >= b.y && p.y <= b.y + b.h;
// Where to aim at a body: its chest.
export const chestOf = (b) => ({ x: b.x, y: b.y + b.h * 0.55, z: b.z });

// The body a ray from the camera points at: the nearest one it passes within reach of, or null.
export function bodyOnRay(origin, dir, bodies, far = 80) {
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1, ux = dir.x / len, uy = dir.y / len, uz = dir.z / len;
  let best = null, bestT = far;
  for (const b of bodies) {
    const c = chestOf(b), t = (c.x - origin.x) * ux + (c.y - origin.y) * uy + (c.z - origin.z) * uz;
    if (t <= 0 || t >= bestT) continue;
    const miss = Math.hypot(origin.x + ux * t - c.x, origin.y + uy * t - c.y, origin.z + uz * t - c.z);
    if (miss > Math.max(b.hit ?? b.r, b.h / 2) + 0.3) continue;
    best = b;
    bestT = t;
  }
  return best;
}

// For touch and the gamepad, which have no cursor: the nearest body in a cone ahead of the way the
// character faces (facing as the player model has it: the direction sin, cos). A creature that
// fights is chosen before a wild animal. cone: radians either side, Math.PI for all the way round.
export function assistTarget(from, facing, bodies, range = ASSIST_RANGE, cone = ASSIST_CONE) {
  let best = null, bestScore = Infinity;
  for (const b of bodies) {
    const dx = b.x - from.x, dz = b.z - from.z, d = Math.hypot(dx, dz);
    if (d > range || d < 0.2) continue;
    let off = Math.atan2(dx, dz) - facing;
    off -= Math.round(off / (Math.PI * 2)) * Math.PI * 2;
    if (Math.abs(off) > cone) continue;
    const score = d + (b.animal ? 1000 : 0);
    if (score < bestScore) {
      best = b;
      bestScore = score;
    }
  }
  return best;
}
