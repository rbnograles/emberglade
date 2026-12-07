import { isGreat, canFlyKind } from './mythics.js';
import { ENEMY_KINDS, bodyOf, heightOfKind } from '../simulation/game.js';
import { OBJECTS } from '../../world/features/objects.js';
import { BLOCK } from '../../world/terrain/columns.js';
import { floorFor, floorBelow } from '../../world/terrain/floors.js';
import { craterReach } from '../combat/tank.js';

// The great creatures on land (Legendary, Mythical and Absolute) are giants. They do not pick their way
// round the country: they walk straight over it, and what stands in their way they knock down. A tree,
// a rock or a bush goes at one blow and grows back on its own days; a wall, a house or anything built
// takes SMASH_HITS. What they cannot break (a full chest, a hoard, a tent) they step over. They wade
// rivers and shallows with their feet on the bed; only lava and water deeper than WADE_SHARE of their
// height (the open sea) stop them, and those they step round. A ledge of three they climb, and a drop
// of six they take.
export const GIANT_STEP = { up: 3, down: 6, height: 0 };
export const WADE_SHARE = 0.65;
export const wadeOf = (kind) => heightOfKind(kind) * WADE_SHARE;
export const GIANT_REACH_HEIGHT = 3; // a giant's blow reaches three up or down: from a river bed onto the bank
export const SMASH_HITS = 3; // blows to bring down one built piece
const SMASH_EVERY = 1.3, STUCK = 0.4; // seconds between blows on a built piece, and held up this long before the first
const TRAMPLE_EVERY = 0.35; // seconds between blows on the trees and rocks in its way
const SIDESTEPS = [0.8, -0.8, 1.6, -1.6]; // radians: the ways it tries round what it cannot break
// On the rampage (hunting someone, unleashed, or broken loose) it flattens the country in front of it
// this often, across its body and this much either side, and breaks down ground rising over its knees.
const RAMPAGE_EVERY = 0.25, SWATH = 0.75;
export const KNEE = 1;
// Shares of its blow that whoever is near takes from what else a giant does: trodden on as it strides
// (within a tile of its body), caught by the rock it brings down (DEBRIS_REACH of it, at most every
// DEBRIS_EVERY seconds), or thrown by the crater of a blow that struck something else.
export const STOMP_SHARE = 0.4, DEBRIS_SHARE = 0.25, SPLASH_SHARE = 0.3;
const DEBRIS_REACH = 1.6, DEBRIS_EVERY = 1;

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
 * Determines whether ground-transmitted camera shake should apply to the player right now.
 *
 * How: Negates `game.inAir` so grounded, swimming, and climbing players feel ground tremors while
 * airborne players (jumping, gliding, soaring, or flying aircraft) do not.
 * Why: Keeps audio cues (giant footsteps/stomp sounds) intact while preventing unrealistic ground
 * camera shake when the player is up in the air.
 * Benefits:
 * - Pure, unit-testable gate decoupled from Three.js camera state.
 *
 * @param {import('../simulation/game.js').Game|null|undefined} g - Active game instance.
 * @returns {boolean} True when ground tremors should shake the camera.
 */
export function shouldGroundShake(g) {
  return !g?.inAir;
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
 * @param {import('../simulation/game.js').Game} g - Active game instance.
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
  const tile = g.gen.tile(Math.floor(e.x), Math.floor(e.z));
  g.emit('tremor', {
    source: 'giant',
    kind: e.kind,
    x: e.x,
    y: e.y,
    z: e.z,
    distance: dist,
    intensity,
    airborne: !shouldGroundShake(g),
    wet: !!tile.water, // a stride through water: a splash at its surface, not dust
    surface: tile.water ? tile.h : null,
  });
  return true;
}

/**
 * Applies the impact feedback of a giant creature's attack (flattening wild growth, splash shockwave,
 * and camera/audio tremor) WITHOUT carving craters or altering terrain height/shape.
 *
 * How: Computes an impact radius from the giant's `size`, crushes wild growth (`g.crush`) in the
 * impact zone, applies splash shockwave damage (`shake`) when `splash` is true, and emits a `'tremor'`
 * event with `source: 'giant_attack'` when within `TREMOR_RANGE`. Terrain blocks (`cutGround`) are
 * intentionally untouched so boss fights never gouge deep pits or deform the ground.
 * Why: Deeply altered boss craters made arena footing awkward and ruined surrounding terrain shapes;
 * keeping tremors, splash, and foliage crushing preserves visceral boss weight while keeping the
 * landscape playable and intact.
 * Benefits:
 * - Zero permanent terrain gouging or deep pits during long boss fights.
 * - Retains full camera shake, audio rumble, particle burst, and foliage impact feedback.
 *
 * @param {import('../simulation/game.js').Game} g - Active game instance.
 * @param {{ kind: string, x: number, y: number, z: number }} e - Attacking giant creature.
 * @param {number} x - Impact world X coordinate.
 * @param {number} y - Impact world Y coordinate.
 * @param {number} z - Impact world Z coordinate.
 * @param {number} [radiusScale=1] - Optional multiplier for impact radius (e.g. smaller for ranged projectiles).
 * @param {boolean} [splash=false] - The blow struck someone or something other than the player, who is thrown if in the blast.
 * @returns {boolean} True if any wild growth was flattened.
 */
export function giantAttackBreakLandscape(g, e, x, y, z, radiusScale = 1, splash = false) {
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
        if (g.campWardAt(tx + 0.5, tz + 0.5, base)) continue;
        if (g.crush(tx, tz)) broken = true;
      }
    }
  }
  if (splash && e?.kind) shake(g, e, x, y, z, R + 0.5, SPLASH_SHARE);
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
      airborne: !shouldGroundShake(g),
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
  return !!(def.block || def.door || def.solid || o.t === 'gate' || def.gate || o.t === 'fence' || def.fence);
}

// A piece that grew there: neither put there by the player nor part of a village or castle.
export const natural = (g, x, z, o) => !o.placed && !g.gen.settledCell(x, z)?.obj;

// How far (px, pz) is from the nearest point of tile (tx, tz).
const toTile = (px, pz, tx, tz) => Math.hypot(px - Math.max(tx, Math.min(px, tx + 1)), pz - Math.max(tz, Math.min(pz, tz + 1)));

// Can a giant stand here? Lava stops it, and water deeper than its kind can wade (any water at all when
// no kind is given), and whatever it can bring down but has not yet. from {x, z}: where it stands now.
// What its body already touches holds it only when the step takes it further in, so nothing brushing
// its side can pin it where it is.
export function giantClear(g, x, z, body, kind = null, from = null) {
  if (g.gen.tile(Math.floor(x), Math.floor(z)).lava) return false;
  const wade = kind ? wadeOf(kind) : -Infinity, cx = Math.floor(x), cz = Math.floor(z), span = Math.ceil(body + 0.5);
  for (let tz = cz - span; tz <= cz + span; tz++) {
    for (let tx = cx - span; tx <= cx + span; tx++) {
      const t = g.gen.tile(tx, tz);
      let into; // how far the body at (px, pz) reaches into it: over 0 when they touch
      if (t.water) {
        if (t.h - t.bed <= wade) continue;
        into = (px, pz) => body - toTile(px, pz, tx, tz);
      } else {
        const o = g.world.get(tx, tz), od = o && OBJECTS[o.t];
        if (!smashable(o)) continue;
        if (od.block || od.squareCollision || ((o.t === 'gate' || od.gate) && !o.open) || (od.door && o.open !== true) || o.t === 'fence' || od.fence) into = (px, pz) => body - toTile(px, pz, tx, tz);
        else if (od.solid) into = (px, pz) => body + od.solid - Math.hypot(px - tx - 0.5, pz - tz - 0.5);
        else continue;
      }
      const now = into(x, z);
      if (now > 0 && (!from || now > into(from.x, from.z) + 1e-9)) return false;
    }
  }
  return true;
}

// The height a giant's feet come to where it stands: the floor it steps to, which in water is the bed,
// but never deeper under the surface than it can wade.
export function giantFloor(g, e) {
  const tile = g.gen.tile(Math.floor(e.x), Math.floor(e.z));
  const y = floorFor(tile, e.y, GIANT_STEP) ?? floorBelow(tile, e.y, 3);
  return tile.water ? Math.max(y, tile.h - wadeOf(e.kind)) : y;
}

// Whoever is within `reach` of (x, z), and near enough that height, is thrown by what a giant breaks
// there: `share` of its blow, more the nearer they are. Returns the damage dealt.
export function shake(g, e, x, y, z, reach, share) {
  const p = g.player, spec = ENEMY_KINDS[e.kind];
  const d = Math.hypot((p?.x ?? Infinity) - x, (p?.z ?? Infinity) - z);
  if (!spec || d > reach || Math.abs(p.y - y) > GIANT_REACH_HEIGHT) return 0;
  const amount = spec.damage * share * (1 - (0.5 * d) / reach) * (g.rules?.enemyDamage ?? 1);
  if (amount > 0) g.hurt(amount, e);
  return Math.max(0, amount);
}

/**
 * Flattens wild trees, rocks, and bushes in front of a rampaging giant WITHOUT altering terrain height or shape.
 *
 * How: Scans tiles ahead of the giant within `bodyOf(e.kind) + SWATH` along heading `(ux, uz)` and
 * crushes natural obstacles (`natural(g, tx, tz, o) && g.crush(tx, tz)`). Ground elevation blocks
 * (`cutGround`) are never cut, preventing bosses from slicing cliffs, digging channels, or flooding shores.
 * Why: Keeps rampaging bosses able to smash cleanly through forest obstacles without leaving deep
 * excavated scars or impassable terrain pits behind.
 * Benefits:
 * - Preserves natural hills, shores, and boss arena terrain geometry permanently.
 * - Still knocks down trees/rocks in a charging giant's swath (which regrow normally).
 *
 * @param {import('../simulation/game.js').Game} g - Active game instance.
 * @param {Object} e - Rampaging giant entity.
 * @param {number} ux - Unit movement X direction.
 * @param {number} uz - Unit movement Z direction.
 * @returns {boolean} True if any natural obstacle was crushed.
 */
export function rampage(g, e, ux, uz) {
  const r = bodyOf(e.kind) + SWATH, tall = heightOfKind(e.kind);
  let broken = false;
  for (let tz = Math.floor(e.z - r); tz <= Math.floor(e.z + r); tz++) {
    for (let tx = Math.floor(e.x - r); tx <= Math.floor(e.x + r); tx++) {
      const dx = tx + 0.5 - e.x, dz = tz + 0.5 - e.z, ahead = dx * ux + dz * uz;
      if (Math.hypot(dx, dz) > r || ahead < -0.25) continue;
      const t = g.gen.tile(tx, tz), o = g.world.get(tx, tz);
      if (o && t.h + 3 > e.y && t.h < e.y + tall && natural(g, tx, tz, o) && g.crush(tx, tz)) broken = true;
    }
  }
  if (broken) e.strike = Math.max(e.strike ?? 0, 0.35);
  return broken;
}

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
// is clear, wading through water, knocks down what blocks it, and otherwise steps round (the open sea,
// lava). keep(x, z): may it stand there at all (a creature at home keeps to its territory, and never
// steps out of it to go round something). wild: it is on the rampage, and flattens the country before
// it as it goes. Sets its height on the ground it comes to. Returns whether it moved.
export function giantStep(g, e, ux, uz, step, dt, keep = () => true, wild = false) {
  const body = bodyOf(e.kind), open = (x, z) => keep(x, z) && giantClear(g, x, z, body, e.kind, e);
  e.debris = Math.max(0, (e.debris ?? 0) - dt);
  if (wild && (e.rampage = (e.rampage ?? 0) - dt) <= 0) {
    e.rampage = RAMPAGE_EVERY;
    rampage(g, e, ux, uz);
  }
  if (e.vault || startVault(g, e, ux, uz, body, keep)) return vaultStep(g, e, dt);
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
  e.y = giantFloor(g, e);
  // each stride lands on whoever is under its feet
  if (tickGiantTremor(g, e, moved, dt)) shake(g, e, e.x, e.y, e.z, body + 1, STOMP_SHARE);
  return moved;
}

// A wall too tall to step up (the side of a boss pit, a cliff) does not stop a giant that is loose. A
// winged one flies up, over the edge and down. The rest leap it in one arc and land with a tremor. A
// giant at home never vaults: keep() holds it inside its arena, and the pit wall is outside it.
export const VAULT_MAX = 48; // tiles: the tallest wall it goes over
const VAULT_CLEAR = 1.5; // tiles: how far over the top of the wall it passes

// Starts a vault when, within a body's width ahead, there is a wall it cannot step up. Returns whether it did.
function startVault(g, e, ux, uz, body, keep) {
  let reach = 0, top = -Infinity;
  for (let s = 0.5; s <= body + 0.5 && reach === 0; s += 0.5) {
    const t = g.gen.tile(Math.floor(e.x + ux * s), Math.floor(e.z + uz * s));
    const h = floorBelow(t, e.y + VAULT_MAX, 0);
    if (h - e.y <= GIANT_STEP.up) continue;
    if (t.water || t.lava) return false;
    [reach, top] = [s, h];
  }
  const px = e.x + ux * reach, pz = e.z + uz * reach;
  if (!reach || !keep(px, pz)) return false;
  // it comes down past the edge, a body's width past it if it can, on clear ground if there is any
  const spots = [body + 1, body * 0.5 + 1, 1];
  for (const [past, clear] of [...spots.map((p) => [p, true]), ...spots.map((p) => [p, false])]) {
    const lx = px + ux * past, lz = pz + uz * past;
    if (!keep(lx, lz) || (clear && !giantClear(g, lx, lz, body, e.kind))) continue;
    const land = g.gen.tile(Math.floor(lx), Math.floor(lz));
    if (land.lava) continue;
    const y1 = land.water ? Math.max(land.bed ?? land.h, land.h - wadeOf(e.kind)) : floorBelow(land, top + GIANT_STEP.up, 0);
    if (y1 - top > GIANT_STEP.up) continue;
    const v = { x0: e.x, z0: e.z, y0: e.y, x1: lx, z1: lz, y1, t: 0, fly: canFlyKind(e.kind) };
    if (v.fly) {
      // straight up, across at its own speed, and down
      const climb = Math.max(4, (ENEMY_KINDS[e.kind]?.speed ?? 2) * 1.8);
      v.cruise = Math.max(top, y1) + VAULT_CLEAR + 1;
      v.up = (v.cruise - e.y) / climb;
      v.across = v.up + (reach + past) / Math.max(3, ENEMY_KINDS[e.kind]?.speed ?? 3);
      v.end = v.across + (v.cruise - y1) / climb;
    } else {
      // one arc, high enough to clear the edge where it crosses it
      const k = reach / (reach + past), under = e.y + (y1 - e.y) * k;
      v.peak = Math.max(1.5, (top + VAULT_CLEAR - under) / (4 * k * (1 - k)));
      v.end = Math.min(2.2, Math.max(0.9, 0.8 + Math.sqrt(top - e.y) * 0.25));
    }
    e.vault = v;
    e.dir = Math.atan2(-uz, ux);
    return true;
  }
  return false;
}

/**
 * Moves a giant one frame along its vault (see startVault), and sets it down on the ground at the end.
 *
 * @param {import('../simulation/game.js').Game} g - Active game instance.
 * @param {Object} e - The giant, with `e.vault` set.
 * @param {number} dt - Seconds since the last frame.
 * @returns {boolean} Always true: a vaulting giant is moving.
 */
export function vaultStep(g, e, dt) {
  const v = e.vault, t = Math.min((v.t += dt), v.end);
  let k;
  if (v.fly) {
    k = t <= v.up ? 0 : Math.min(1, (t - v.up) / (v.across - v.up));
    e.y = t <= v.up ? v.y0 + (v.cruise - v.y0) * (t / v.up) : t <= v.across ? v.cruise : v.cruise + (v.y1 - v.cruise) * ((t - v.across) / (v.end - v.across));
  } else {
    k = t / v.end;
    e.y = v.y0 + (v.y1 - v.y0) * k + 4 * v.peak * k * (1 - k);
  }
  e.x = v.x0 + (v.x1 - v.x0) * k;
  e.z = v.z0 + (v.z1 - v.z0) * k;
  if (v.t >= v.end) {
    delete e.vault;
    e.y = giantFloor(g, e);
    if (!v.fly) shake(g, e, e.x, e.y, e.z, bodyOf(e.kind) + 2, STOMP_SHARE); // the landing shakes the ground
  }
  return true;
}
