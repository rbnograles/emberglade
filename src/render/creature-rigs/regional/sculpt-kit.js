import { Vox } from '../../engine/voxel.js';
import { hash2 } from '../../../core/noise.js';
import { limb, shade } from '../shared.js';
import { paceFor } from '../extended-motion.js';
import { REGIONAL_ROWS } from '../../../game/creatures/regional-rows.js';

// Shared tools for the Divine and Secret rigs: mirrored drawing, jointed wings from a table of rows,
// and the scale math that holds each re-sculpt to the height the Bestiary measured before it.
export const zs = (side, z) => (side ? -1 - z : z);
export const sgn = (side) => (side ? -1 : 1);
const ROW = Object.fromEntries(REGIONAL_ROWS.map((r) => [r[0], { speed: r[6], size: r[8] }]));

// The folded wing pose of render/effects/gusts.js: the Bestiary measures a winged rig with it.
const FOLD = { up: 1.05, sweep: 1.0, tip: -2.3, tipSweep: 0.2 };
const turn = ([x, y, z], rx, ry) => {
  let c = Math.cos(ry), s = Math.sin(ry);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(rx);
  s = Math.sin(rx);
  return [x, y * c - z * s, y * s + z * c];
};

/**
 * How: Measures the sculpture from feet to top with its wings folded, as the Bestiary does.
 * Why: `rig.size` must give the same measured height after a re-sculpt.
 * Benefits: A sculpt change never changes the creature's height in the world.
 * @param {{body: Vox, parts: object[]}} rig Sculpted rig.
 * @returns {number} Height at rest, in voxels.
 */
export function restHeight(rig) {
  let low = Infinity, high = -Infinity;
  const see = (y) => {
    low = Math.min(low, y);
    high = Math.max(high, y);
  };
  const about = (p, q, rx, ry) => turn(q.map((n, k) => n - p.pivot[k]), rx, ry).map((n, k) => n + p.pivot[k]);
  for (const p of [{ v: rig.body }, ...rig.parts]) for (const [x, y, z] of p.v.m.values()) {
    for (const corner of [[x, y, z], [x + 1, y + 1, z + 1], [x + 1, y, z], [x, y + 1, z + 1], [x, y, z + 1], [x + 1, y + 1, z]]) {
      let q = corner;
      if (p.kind === 'wingtip') {
        const arm = rig.parts[p.parent];
        q = about(arm, about(p, q, -p.phase * FOLD.tip, -p.phase * FOLD.tipSweep), -arm.phase * FOLD.up, -arm.phase * FOLD.sweep);
      } else if (p.kind === 'wing') q = about(p, q, -p.phase * FOLD.up, -p.phase * FOLD.sweep);
      see(q[1]);
    }
  }
  return high - low;
}

/**
 * How: Sets `rig.size` from the measured height, and the walk beat from the creature's speed.
 * Why: The Bestiary height is voxels x rig.size x the kind's size, and that product must not change.
 * Benefits: Each builder states its target height once.
 * @param {object} rig Sculpted rig with a `motion` block.
 * @param {string} id Creature id in REGIONAL_ROWS.
 * @param {number} tall Measured height in tiles before the re-sculpt.
 * @param {number} legLength Hip height in voxels (0 for a creature with no legs).
 * @returns {object} The rig.
 */
export function finish(rig, id, tall, legLength) {
  const { speed, size } = ROW[id];
  rig.voxels = restHeight(rig);
  rig.size = Math.round((tall / (rig.voxels * size)) * 1e4) / 1e4;
  rig.motion.pace = legLength ? Math.round(paceFor(speed, legLength * rig.size * size) * 100) / 100 : rig.motion.pace;
  return rig;
}

/**
 * How: Draws a flat wing from rows of [back, front] and splits it at `fold` into arm and hand.
 * Why: A wing in two joints folds at rest and lags through a beat.
 * Benefits: Feathered and membrane wings share one builder and one pivot rule.
 * @param {number} side 0 for +z, 1 for the mirror image.
 * @param {number} parent Part index the arm will have.
 * @param {object} o y, z0, rows, fold, paint(i, x, back, front), edge, bone, boneTip, shoulderX, tipLen.
 * @returns {object[]} The `wing` part and its `wingtip` child.
 */
export function foldWing(side, parent, o) {
  const { y, z0, rows, fold } = o, arm = new Vox(), hand = new Vox(), s = sgn(side);
  rows.forEach(([back, front], i) => {
    const v = i < fold ? arm : hand, z = zs(side, z0 + i);
    const tip = i >= rows.length - (o.tipLen ?? 2), bone = tip ? o.boneTip : o.bone;
    for (let x = back; x <= front; x++) v.set(x, y, z, x === back ? o.edge : x === front ? bone : o.paint(i, x, back, front));
    // the bone on the leading edge of the arm: raised, and joined from row to row
    if (i >= fold) return;
    const next = rows[i + 1][1];
    for (let x = Math.min(front, next); x <= Math.max(front, next); x++) v.set(x, y + 1, z, o.bone);
  });
  return [
    limb('wing', s, [o.shoulderX ?? rows[0][1], y + 0.5, s * z0], arm),
    { ...limb('wingtip', s, [rows[fold][1], y + 0.5, s * (z0 + fold)], hand), parent },
  ];
}

// feathers in rows across a wing: each row a tone of its own, every fourth feather a shade darker
export const feathers = (c, seed) => (i, x) => shade(c, 0.9 + 0.1 * ((i + x) & 1) + (hash2(i, x, seed) - 0.5) * 0.06 - (x % 4 === 0 ? 0.08 : 0));

// a coat with a saddle of a second colour over the back, flecked with points of light
export const starred = (coat, night, star, y0, seed) => (x, y, z) => (y < y0 ? coat(x, y, z) : hash2(x * 5 + y, z * 7 - x, seed) > 0.9 ? star : shade(night, 0.92 + 0.14 * hash2(x, y + z, seed + 1)));

// scales() at a third of the contrast, for white and pale coats that scales() turns grey
export const pelt = (c, seed) => (x, y, z) => {
  const h = hash2(x * 7 + y * 3, z * 5 - y, seed);
  if ((((x + 2 * (y & 1) + (z & 1)) % 3) + 3) % 3 === 0 && h > 0.35) return shade(c, 0.94);
  return h < 0.33 ? shade(c, 0.97) : h < 0.66 ? c : shade(c, 1.03);
};
