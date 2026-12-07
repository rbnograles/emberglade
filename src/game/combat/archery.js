// Bows, the crossbow and their arrows: how far a draw has gone, how an arrow is launched so that it
// lands where it is aimed, how it flies, and what it can be aimed at. These are the rules only; the
// game keeps the arrows in flight and the ones stuck where they fell (see Game.shoot).
import { ITEMS } from '../equipment/items.js';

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

/**
 * Finds the nearest target body intersected by a 3D camera ray.
 *
 * How: Normalizes `dir`, projects each candidate body's chest center onto the ray, and accepts the
 * closest hit whose perpendicular miss distance falls within the body's hit radius plus a small
 * visual forgiveness pad (`+0.55` for compact ground targets like horses/animals/soldiers so high
 * aerial camera angles register clicks accurately, `+0.35` for larger creatures).
 * Why: When fighting from the air, small ground creatures such as horses subtend fewer screen pixels
 * and previously slipped through the tight `+0.3` margin, causing clicks to fall through to ground aim.
 * Benefits:
 * - Crisp, reliable aerial and ground click-targeting across both small wildlife and giant bosses.
 * - Pure math helper with zero Three.js or DOM dependencies for Vitest coverage.
 *
 * @param {{ x: number, y: number, z: number }} origin - World-space ray origin (camera position).
 * @param {{ x: number, y: number, z: number }} dir - World-space ray direction vector.
 * @param {Array<Object>} bodies - Candidate target bodies from `Game.arrowTargets()`.
 * @param {number} [far=120] - Maximum ray distance to test in tiles.
 * @returns {Object|null} Closest intersected target body, or `null` if none matched.
 */
export function bodyOnRay(origin, dir, bodies, far = 120) {
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1, ux = dir.x / len, uy = dir.y / len, uz = dir.z / len;
  let best = null, bestT = far;
  for (const b of bodies) {
    const c = chestOf(b), t = (c.x - origin.x) * ux + (c.y - origin.y) * uy + (c.z - origin.z) * uz;
    if (t <= 0 || t >= bestT) continue;
    const miss = Math.hypot(origin.x + ux * t - c.x, origin.y + uy * t - c.y, origin.z + uz * t - c.z);
    const baseRadius = Math.max(b.hit ?? b.r, b.h / 2);
    const pad = baseRadius <= 0.65 ? 0.55 : 0.35;
    if (miss > baseRadius + pad) continue;
    best = b;
    bestT = t;
  }
  return best;
}

/**
 * Intersects a 3D camera ray with actual world terrain height (`groundAt(x, z)`) and clamps the
 * landing point horizontally within `maxRange` of the caster.
 *
 * How: Marches forward along `origin + dir * t` up to `maxRayDist` (`max(180, maxRange + 90)`) in
 * `step` increments until `y <= groundAt(x, z)`. Once a crossing bracket `[tPrev, tCurr]` is found,
 * refines the exact ground contact with 8 binary-search iterations before clamping horizontal distance
 * from `from` to `maxRange`. If the ray never strikes terrain (e.g. aimed above the horizon), projects
 * outward along `dir` to `maxRange` and samples terrain height there.
 * Why: Previously `skillAim()` intersected with the horizontal plane at the player's altitude `p.y`
 * (`(p.y - o.y) / d.y`). During aerial fights, `p.y` is high in the sky, so clicking a horse or enemy
 * on the ground below intersected mid-air directly beneath the character instead of on the ground.
 * Benefits:
 * - Pinpoint-accurate Meteor Rod, Black Hole, and ground-skill targeting from any flying altitude.
 * - Handles cliffs, hills, and slopes accurately via bisection refinement.
 * - Pure, deterministic, 100% unit-testable function.
 *
 * @param {{ x: number, y: number, z: number }} origin - Camera ray origin.
 * @param {{ x: number, y: number, z: number }} dir - Camera ray direction.
 * @param {{ x: number, y: number, z: number }} from - Caster position used for horizontal range clamping.
 * @param {number} maxRange - Maximum horizontal range from `from` in tiles.
 * @param {function(number, number): number} groundAt - Terrain surface height sampler `(x, z) => y`.
 * @param {Object} [options={}] - Optional ray-march parameters.
 * @param {number} [options.step=0.5] - Initial coarse march step in tiles.
 * @param {number} [options.yOffset=0] - Optional vertical offset added to the returned `y` (e.g. chest height for bolts).
 * @param {number} [options.maxRayDist] - Optional ray travel limit for cameras far above the ground.
 * @returns {{ x: number, y: number, z: number, hitGround: boolean }} Exact world landing point.
 */
export function rayTerrainPoint(origin, dir, from, maxRange, groundAt, { step = 0.5, yOffset = 0, maxRayDist: rayLimit = null } = {}) {
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const ux = dir.x / len, uy = dir.y / len, uz = dir.z / len;
  const reach = Math.max(2, maxRange || ASSIST_RANGE);
  const maxRayDist = Number.isFinite(rayLimit) ? Math.max(180, rayLimit) : Math.max(180, reach + 90);
  let prevT = 0;
  let hitT = null;
  for (let t = step; t <= maxRayDist; t += step) {
    const x = origin.x + ux * t, y = origin.y + uy * t, z = origin.z + uz * t;
    const top = groundAt(x, z);
    if (y <= top) {
      let lo = prevT, hi = t;
      for (let i = 0; i < 8; i++) {
        const mid = (lo + hi) * 0.5;
        const mx = origin.x + ux * mid, my = origin.y + uy * mid, mz = origin.z + uz * mid;
        if (my <= groundAt(mx, mz)) hi = mid;
        else lo = mid;
      }
      hitT = hi;
      break;
    }
    prevT = t;
  }
  const rx = hitT !== null ? origin.x + ux * hitT : from.x + ux * reach;
  const rz = hitT !== null ? origin.z + uz * hitT : from.z + uz * reach;
  const far = Math.hypot(rx - from.x, rz - from.z);
  const cx = far > reach ? from.x + ((rx - from.x) * reach) / far : rx;
  const cz = far > reach ? from.z + ((rz - from.z) * reach) / far : rz;
  const cy = hitT !== null
    ? groundAt(cx, cz) + yOffset
    : Math.max(groundAt(cx, cz) + yOffset, origin.y + uy * reach);
  return { x: cx, y: cy, z: cz, hitGround: hitT !== null };
}

/**
 * Finds the nearest candidate target body close to a ground/world aim point within weapon reach.
 *
 * How: Scans `bodies` within `maxRange` horizontally of `from` and picks the body closest to `point`
 * within `snapRadius` tiles, prioritizing hostile fighters over ambient wildlife when both sit
 * inside the snap zone.
 * Why: From high aerial angles, clicking the base or shadow of a horse or monster on the ground can
 * strike terrain half a tile beside its hitbox; snapping to the adjacent body makes clicks feel
 * spot-on without overriding deliberate empty-ground casts.
 * Benefits:
 * - Eliminates near-miss frustration when firing Meteor Rod or Black Hole Staff from the sky.
 *
 * @param {{ x: number, z: number }} point - Ground intersection coordinates.
 * @param {Array<Object>} bodies - Candidate target bodies from `Game.arrowTargets()`.
 * @param {number} snapRadius - Maximum horizontal snap distance in tiles.
 * @param {{ x: number, z: number }} from - Caster position for range validation.
 * @param {number} maxRange - Maximum horizontal weapon range in tiles.
 * @returns {Object|null} Snapped target body, or `null` if no body is within `snapRadius`.
 */
export function nearestBodyToPoint(point, bodies, snapRadius, from, maxRange) {
  let best = null, bestScore = Infinity;
  for (const b of bodies) {
    if (Math.hypot(b.x - from.x, b.z - from.z) > maxRange) continue;
    const hitPad = Math.max(0, (b.hit ?? b.r ?? 0.4) - 0.4);
    const d = Math.hypot(b.x - point.x, b.z - point.z);
    if (d > snapRadius + hitPad) continue;
    const score = d + (b.animal ? 0.35 : 0);
    if (score < bestScore) {
      best = b;
      bestScore = score;
    }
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

/**
 * Computes a chest-height aim point for a target body, with optional clamped velocity lead for
 * fast-moving foes.
 *
 * How: Starts from `chestOf(body)` and, when a projectile `speed > 0` and finite horizontal
 * velocity (`vx`, `vz`) are present on the body or its entity, projects the target forward by
 * `min(maxLead, distance / speed)` seconds, clamping the lead offset to 3 tiles.
 * Why: Long-range staff bolts travel in straight lines over 36–70 tiles; leading moving enemies
 * keeps shots landing cleanly on mobile without requiring pixel-precise cursor tracking.
 * Benefits: Pure, deterministic, zero-allocation aiming math that works seamlessly for both
 * stationary and moving targets.
 *
 * @param {{ x: number, y: number, z: number }} from - Caster launch origin.
 * @param {object} body - Target body entry from `Game.arrowTargets()`.
 * @param {number} [speed=0] - Projectile speed in tiles/sec (`0` disables lead).
 * @param {number} [maxLead=0.55] - Maximum lead time in seconds.
 * @returns {{ x: number, y: number, z: number }} Aim point in world coordinates.
 */
export function leadAimPoint(from, body, speed = 0, maxLead = 0.55) {
  const chest = chestOf(body);
  if (!(speed > 0)) return chest;
  const entity = body.enemy ?? body.keeper ?? body.soldier ?? body.mercenary ?? body.animal ?? body;
  const vx = Number.isFinite(body.vx) ? body.vx : Number.isFinite(entity?.vx) ? entity.vx : 0;
  const vz = Number.isFinite(body.vz) ? body.vz : Number.isFinite(entity?.vz) ? entity.vz : 0;
  if (vx === 0 && vz === 0) return chest;
  const dist = Math.hypot(chest.x - from.x, chest.y - from.y, chest.z - from.z);
  const t = Math.min(maxLead, dist / speed);
  let lx = vx * t, lz = vz * t;
  const leadLen = Math.hypot(lx, lz);
  if (leadLen > 3) {
    lx = (lx / leadLen) * 3;
    lz = (lz / leadLen) * 3;
  }
  return { x: chest.x + lx, y: chest.y, z: chest.z + lz };
}

/**
 * Resolves an accurate magic staff aim target for mobile third-person combat.
 *
 * How: Evaluates aiming modes in priority order:
 * 1. Manual thumb-drag on the Attack button (`drag` magnitude > 14px), rotating the drag vector by
 *    camera `yaw` into world space and magnetically snapping to nearby foes within `snapRadius`.
 * 2. Sticky target lock-on (`locked` entity still present in `bodies` and inside `range`).
 * 3. Smart auto-lock across the staff's full `range`: nearest hostile fighter in the forward cone,
 *    then nearest hostile fighter in 360 degrees (for kiting), then nearest wild animal ahead.
 * 4. Clean chest-height forward fallback along `facing` (never falling back to stale mouse coords).
 * Why: Third-person mobile players have no hover cursor; previously `rangedAim()` capped assist at
 * 24 tiles and fell back to stale cursor rays, firing bolts into the ground or off-angle.
 * Benefits: Accurate full-range staff targeting, smooth kiting, manual drag-to-aim precision, and
 * full unit-testability without Three.js or DOM dependencies.
 *
 * @param {{ x: number, y: number, z: number }} from - Caster launch origin (chest height).
 * @param {number} facing - Character facing angle in radians (`sin` = +x, `cos` = +z).
 * @param {Array<object>} bodies - Candidate target bodies from `Game.arrowTargets()`.
 * @param {number} range - Maximum effective range of the equipped staff in tiles.
 * @param {object} [options={}] - Optional aiming modifiers.
 * @param {object|null} [options.locked=null] - Sticky locked entity (enemy, keeper, villager, animal).
 * @param {{ dx: number, dy: number }|null} [options.drag=null] - Attack-button thumb drag vector in px.
 * @param {number} [options.yaw=0] - Camera yaw in radians used to orient `drag` into world space.
 * @param {number} [options.snapRadius=2.8] - Magnetic enemy snap radius in tiles during drag-aim.
 * @param {number} [options.dragMax=90] - Drag distance in px corresponding to full staff range.
 * @param {number} [options.speed=0] - Bolt speed in tiles/sec for moving-target lead (`0` for AoE fall).
 * @param {function(number, number): number|null} [options.groundAt=null] - Terrain height sampler.
 * @returns {{ x: number, y: number, z: number, body: object|null, person: object|null, mode: 'drag'|'lock'|'auto'|'forward' }} Resolved aim.
 */
export function staffTarget(from, facing, bodies, range, {
  locked = null,
  drag = null,
  yaw = 0,
  snapRadius = 2.8,
  dragMax = 90,
  speed = 0,
  groundAt = null,
} = {}) {
  const reach = Math.max(4, range || ASSIST_RANGE);
  if (drag && Math.hypot(drag.dx, drag.dy) > 14) {
    const c = Math.cos(yaw), sn = Math.sin(yaw), len = Math.hypot(drag.dx, drag.dy);
    const ux = (drag.dx * c + drag.dy * sn) / len;
    const uz = (-drag.dx * sn + drag.dy * c) / len;
    const dist = reach * Math.min(1, len / dragMax);
    const tx = from.x + ux * dist, tz = from.z + uz * dist;
    let best = null, bestScore = Infinity;
    for (const b of bodies) {
      if (Math.hypot(b.x - from.x, b.z - from.z) > reach) continue;
      const d = Math.hypot(b.x - tx, b.z - tz);
      if (d > snapRadius) continue;
      const score = d + (b.animal ? 10 : 0);
      if (score < bestScore) {
        best = b;
        bestScore = score;
      }
    }
    if (best) return { ...leadAimPoint(from, best, speed), body: best, person: best.soldier ?? null, mode: 'drag' };
    const y = (groundAt ? groundAt(tx, tz) : from.y - 1.3) + 0.9;
    return { x: tx, y, z: tz, body: null, person: null, mode: 'drag' };
  }
  if (locked) {
    const match = bodies.find((b) => (b.enemy === locked || b.keeper === locked || b.soldier === locked || b.animal === locked)
      && Math.hypot(b.x - from.x, b.z - from.z) <= reach);
    if (match) return { ...leadAimPoint(from, match, speed), body: match, person: match.soldier ?? null, mode: 'lock' };
  }
  const fighters = bodies.filter((b) => !b.animal);
  const auto = assistTarget(from, facing, fighters, reach, 0.95)
    ?? assistTarget(from, facing, fighters, reach, Math.PI)
    ?? assistTarget(from, facing, bodies, reach, 0.95);
  if (auto) return { ...leadAimPoint(from, auto, speed), body: auto, person: auto.soldier ?? null, mode: 'auto' };
  return {
    x: from.x + Math.sin(facing) * reach,
    y: from.y,
    z: from.z + Math.cos(facing) * reach,
    body: null,
    person: null,
    mode: 'forward',
  };
}
