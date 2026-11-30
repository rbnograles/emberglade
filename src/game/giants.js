import { isGreat } from './mythics.js';
import { ENEMY_KINDS, bodyOf } from './game.js';
import { OBJECTS } from '../world/objects.js';
import { BLOCK } from '../world/columns.js';
import { floorFor, floorBelow } from '../world/floors.js';
import { craterReach } from './tank.js';

// The great creatures on land (Legendary, Mythical and Absolute) are giants. They do not pick their way
// round the country: they walk straight over it, and what stands in their way they knock down. A tree,
// a rock or a bush goes at one blow and grows back on its own days; a wall, a house or anything built
// takes SMASH_HITS. Only water and lava stop them, and those they step round. A ledge of three they
// climb, and a drop of six they take.
export const GIANT_STEP = { up: 3, down: 6, height: 0 };
export const SMASH_HITS = 3; // blows to bring down one built piece
const SMASH_EVERY = 1.3, STUCK = 0.4; // seconds between blows on a built piece, and held up this long before the first
const TRAMPLE_EVERY = 0.35; // seconds between blows on the trees and rocks in its way
const SIDESTEPS = [0.8, -0.8, 1.6, -1.6]; // radians: the ways it tries round what it cannot break

/**
 * Interval in seconds between ground tremors emitted while a giant creature is walking.
 * @type {number}
 */
export const TREMOR_STEP_INTERVAL = 0.65;

/**
 * Maximum distance in tiles from the player at which a giant creature's footsteps cause tremors.
 * @type {number}
 */
export const TREMOR_RANGE = 42;

const TIER_WEIGHT = { legendary: 0.75, mythical: 0.9, abomination: 0.95, absolute: 1.0 };

export const isGiant = (kind) => {
  const spec = ENEMY_KINDS[kind];
  return !!spec && !spec.sea && isGreat(spec.tier);
};

/**
 * Computes the normalized tremor intensity `[0..1]` felt by the player from a giant creature at `dist` tiles away.
 *
 * How: Combines linear distance falloff within `TREMOR_RANGE` with the creature's tier weight and body size scale.
 * Why: Ensures massive creatures (e.g., Jotun, Elder Mammoth, Fire Dragon) feel heavier than smaller legendaries
 * and fade naturally as the player moves out of earshot.
 * Benefits: Gives players an intuitive spatial warning when a giant approaches and avoids offscreen camera clutter.
 *
 * @param {{ kind: string }} e - The giant creature entity.
 * @param {number} dist - Horizontal distance in tiles from the player to the creature.
 * @returns {number} Normalized tremor intensity in `[0, 1]`.
 */
export function giantTremorIntensity(e, dist) {
  if (!Number.isFinite(dist) || dist > TREMOR_RANGE) return 0;
  const spec = ENEMY_KINDS[e.kind];
  const falloff = Math.max(0, 1 - dist / TREMOR_RANGE);
  const sizeFactor = Math.min(1.2, Math.max(0.65, (spec?.size ?? 1.5) / 2.2));
  const tierFactor = TIER_WEIGHT[spec?.tier] ?? 0.8;
  return Math.min(1, falloff * sizeFactor * tierFactor);
}

/**
 * Advances a giant creature's footstep tremor timer while walking and emits a `'tremor'` event each stride.
 *
 * How: Decrements `e.stepTimer` by `dt` only when `moved` is true; when it reaches zero, resets the timer
 * to `TREMOR_STEP_INTERVAL` and emits `'tremor'` with `source: 'giant'`, coordinates, and distance-scaled intensity
 * if the player is within `TREMOR_RANGE`.
 * Why: Centralizes footstep tremor emission for both territorial giants (`Game.updateEnemies`) and breakout
 * giants (`Disasters.move`) without duplicating stride timers.
 * Benefits: Consistent, frame-rate-independent footstep tremors wherever a giant walks on land.
 *
 * @param {import('./game.js').Game} g - Active game instance.
 * @param {object} e - Giant creature entity.
 * @param {boolean} moved - Whether the giant moved this frame.
 * @param {number} dt - Frame delta time in seconds.
 * @returns {boolean} True if a tremor event was emitted this frame.
 */
export function tickGiantTremor(g, e, moved, dt) {
  if (!moved) return false;
  e.stepTimer = (e.stepTimer ?? TREMOR_STEP_INTERVAL * 0.5) - dt;
  if (e.stepTimer > 0) return false;
  e.stepTimer = TREMOR_STEP_INTERVAL;
  const p = g.player;
  const dist = Math.hypot((p?.x ?? 0) - e.x, (p?.z ?? 0) - e.z);
  const intensity = giantTremorIntensity(e, dist);
  if (intensity <= 0) return false;
  g.emit('tremor', {
    source: 'giant',
    kind: e.kind,
    x: e.x,
    y: e.y,
    z: e.z,
    distance: dist,
    intensity,
  });
  return true;
}

/**
 * Breaks the landscape around a giant creature's attack impact point, flattening wild growth and carving craters.
 *
 * How: Computes an impact radius from the giant's `size`, iterates over tiles within the radius using `craterReach`,
 * crushes wild growth (`g.crush`) in the impact zone, cuts terrain blocks (`g.cutGround`) on non-spared tiles
 * (`!g.sparedGround`), and emits a `'tremor'` event with `source: 'giant_attack'` when within `TREMOR_RANGE`.
 * Why: Giant melee slams and ranged blasts carry immense force and should visibly scar natural terrain while
 * respecting settlements, water, lava, and player-built structures via `sparedGround`.
 * Benefits: Reuses the engine's existing `crush`, `sparedGround`, and `cutGround` primitives for safe, persistent
 * voxel terrain deformation and unified camera/audio/particle feedback.
 *
 * @param {import('./game.js').Game} g - Active game instance.
 * @param {{ kind: string, x: number, y: number, z: number }} e - Attacking giant creature.
 * @param {number} x - Impact world X coordinate.
 * @param {number} y - Impact world Y coordinate.
 * @param {number} z - Impact world Z coordinate.
 * @param {number} [radiusScale=1] - Optional multiplier for impact radius (e.g. smaller for ranged projectiles).
 * @returns {boolean} True if any ground block or wild growth was broken.
 */
export function giantAttackBreakLandscape(g, e, x, y, z, radiusScale = 1) {
  const spec = ENEMY_KINDS[e?.kind];
  const size = spec?.size ?? 1.5;
  const R = Math.min(2.8, Math.max(1.2, 0.85 * size)) * radiusScale;
  let broken = false;
  for (let tz = Math.floor(z - R); tz <= Math.floor(z + R); tz++) {
    for (let tx = Math.floor(x - R); tx <= Math.floor(x + R); tx++) {
      const reach = craterReach(Math.hypot(tx + 0.5 - x, tz + 0.5 - z), R);
      if (reach <= 0) continue;
      const here = g.gen.tile(tx, tz);
      const base = here.h;
      if (base < y + reach && base + 3 > y - reach) {
        if (g.crush(tx, tz)) broken = true;
      }
      if (g.sparedGround(tx, tz)) continue;
      const lo = Math.round((y - reach * 0.65) / BLOCK) * BLOCK;
      const hi = Math.round((y + reach) / BLOCK) * BLOCK;
      if (g.cutGround(tx, tz, lo, hi)) broken = true;
    }
  }
  const p = g.player;
  const dist = Math.hypot((p?.x ?? 0) - x, (p?.z ?? 0) - z);
  if (dist <= TREMOR_RANGE) {
    const intensity = Math.min(1, Math.max(0.25, giantTremorIntensity(e, dist) * 1.35));
    g.emit('tremor', {
      source: 'giant_attack',
      kind: e?.kind,
      x,
      y,
      z,
      distance: dist,
      intensity,
      broken,
    });
  }
  return broken;
}

// What a giant can bring down: anything solid on the ground, but never a chest with things in it, a
// lost pack, a hoard, a cache or anything that cannot be broken at all.
export function smashable(o) {
  const def = o && OBJECTS[o.t];
  if (!def || o.items?.some(Boolean) || o.t === 'lostbag' || def.hoard || def.cache || def.opens || def.hp === Infinity) return false;
  return !!(def.block || def.door || def.solid || o.t === 'gate' || o.t === 'fence');
}

// A piece that grew there: neither put there by the player nor part of a village or castle.
export const natural = (g, x, z, o) => !o.placed && !g.gen.settledCell(x, z)?.obj;

// Can a giant stand here? Only water, lava and what it has not yet knocked down stop it.
export const giantClear = (g, x, z, body) => !g.blocked(x, z, body, true) && !g.gen.tile(Math.floor(x), Math.floor(z)).lava;

// The piece it can bring down nearest in front of it, within its reach, as { x, z, natural }; or null.
export function inTheWay(g, e, ux, uz, body) {
  const r = Math.ceil(body + 1.6);
  let best = null, score = 0.2;
  for (let tz = Math.floor(e.z) - r; tz <= Math.floor(e.z) + r; tz++) {
    for (let tx = Math.floor(e.x) - r; tx <= Math.floor(e.x) + r; tx++) {
      const o = g.world.get(tx, tz);
      if (!smashable(o)) continue;
      const ox = tx + 0.5 - e.x, oz = tz + 0.5 - e.z, od = Math.hypot(ox, oz) || 0.01;
      if (od > body + 1.6) continue;
      const s = (ox * ux + oz * uz) / od - od * 0.05;
      if (s > score) {
        best = { x: tx, z: tz, natural: natural(g, tx, tz, o) };
        score = s;
      }
    }
  }
  return best;
}

// One step of a giant, `step` tiles along (ux, uz), a direction of length one. It walks on where the way
// is clear, knocks down what blocks it, and otherwise steps round (water, a chest). keep(x, z): may it
// stand there at all (a creature at home keeps to its territory, and never steps out of it to go
// round something). Sets its height on the ground it comes to. Returns whether it moved.
export function giantStep(g, e, ux, uz, step, dt, keep = () => true) {
  const body = bodyOf(e.kind), open = (x, z) => keep(x, z) && giantClear(g, x, z, body);
  const nx = e.x + ux * step, nz = e.z + uz * step;
  let moved = false;
  e.smash = (e.smash ?? 0) - dt;
  if (open(nx, nz)) {
    e.x = nx;
    e.z = nz;
    e.held = 0;
    moved = true;
  } else if (keep(nx, nz)) {
    const target = inTheWay(g, e, ux, uz, body);
    if (target) {
      e.held = (e.held ?? 0) + dt;
      if ((target.natural || e.held >= STUCK) && e.smash <= 0) {
        e.smash = target.natural ? TRAMPLE_EVERY : SMASH_EVERY;
        e.strike = 0.35;
        g.disasters.smash(target.x, target.z);
      }
    } else {
      const a = Math.atan2(uz, ux);
      for (const turn of SIDESTEPS) {
        const sx = e.x + Math.cos(a + turn) * step, sz = e.z + Math.sin(a + turn) * step;
        if (!open(sx, sz)) continue;
        e.x = sx;
        e.z = sz;
        moved = true;
        break;
      }
    }
  }
  const tile = g.gen.tile(Math.floor(e.x), Math.floor(e.z));
  e.y = floorFor(tile, e.y, GIANT_STEP) ?? floorBelow(tile, e.y, 3);
  tickGiantTremor(g, e, moved, dt);
  return moved;
}
