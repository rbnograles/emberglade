import { isGreat } from './mythics.js';
import { ENEMY_KINDS, bodyOf } from './game.js';
import { OBJECTS } from '../world/objects.js';
import { floorFor, floorBelow } from '../world/floors.js';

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

export const isGiant = (kind) => {
  const spec = ENEMY_KINDS[kind];
  return !!spec && !spec.sea && isGreat(spec.tier);
};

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
  return moved;
}
