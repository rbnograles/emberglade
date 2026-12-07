// Cockatrice sculpture and joints. Draw every part in the same voxel space.
import { Vox } from '../../engine/voxel.js';
import { pair } from '../../characters/animals.js';
import { limb, sbox, shade } from '../shared.js';
import { paintBelly, path, ridge, tube } from './dragon-rigs.js';

const moss = [0x4e7a2e, 0x5d8e38, 0x3f6624];
const plumage = (x, y, z) => {
  const row = Math.floor(y / 2), offset = Math.floor((x + row % 2 + Math.abs(z + 0.5)) / 2);
  return moss[((offset + row) % 3 + 3) % 3];
};
const dark = 0x1e2e16, belly = 0xc9c298, comb = 0xb82824, wattle = 0x9e1f1c;
const beak = 0xc88a28, hook = 0x4a3214, claw = 0x1a1c14;
const venom = 0x9eff2a, trim = 0x8ce62e, web = 0x344a28;
const spines = { spike: 0x2d441b, spikeTip: 0x4f782c };

function headParts() {
  const head = new Vox().blob(14, 40, -0.5, 4.6, 3.6, 4.0, plumage, 0.12, 404)
    .box(17, 39, -2, 20, 41, 1, beak)
    .box(20, 39, -1, 22, 40, 0, beak).box(22, 38, -1, 22, 39, 0, hook);
  pair(head, 15, 42, 2, 18, 43, 3, dark);
  pair(head, 16, 41, 3, 16, 41, 3, venom);
  pair(head, 17, 41, 2, 17, 41, 2, venom);
  pair(head, 19, 40, 1, 19, 40, 1, dark);
  pair(head, 19, 38, 1, 19, 38, 1, venom);

  head.box(10, 43, -1, 17, 44, 0, comb);
  for (const [x, y, tipX, tipY] of [[10, 43, 8, 46], [12, 44, 10, 48], [14, 44, 13, 48], [16, 44, 16, 47], [17, 43, 18, 46]]) {
    path(head, [[x, y, 0], [tipX, tipY, 0]], comb, shade(comb, 1.2), 1);
    path(head, [[x + 1, y, 0], [tipX + 1, tipY - 1, 0]], comb, comb);
  }
  path(head, [[15, 39, 2], [15, 36, 2], [14, 34, 1]], wattle, comb);
  path(head, [[16, 39, 2], [16, 36, 2], [15, 35, 1]], wattle, comb);

  const jaw = new Vox().box(14, 37, -2, 18, 38, 1, hook)
    .box(18, 37, -1, 21, 37, 0, beak).box(16, 38, -1, 19, 38, 0, venom);
  return [limb('head', 0, [13, 39, 0], head), { ...limb('jaw', 0, [14, 38, 0], jaw), parent: 0 }];
}

function wingParts(side, parent) {
  const phase = side ? -1 : 1, zAt = (z) => side ? -1 - z : z;
  const wing = new Vox(), tip = new Vox();
  // Each row follows the leading spar and steps back to the trailing edge.
  const rows = [
    [-7, 6], [-9, 6], [-10, 6], [-10, 5], [-9, 5], [-8, 4], [-7, 4], [-7, 3],
    [-13, 3], [-15, 3], [-13, 3], [-11, 3], [-10, 3], [-11, 2], [-9, 2],
    [-7, 2], [-8, 1], [-6, 1], [-4, 0], [-2, 0], [-1, -1],
  ];
  for (const [i, [back, front]] of rows.entries()) {
    const z = 5 + i, v = z < 13 ? wing : tip;
    v.box(back, 27, zAt(z), front, 27, zAt(z), i % 3 === 0 ? shade(web, 1.12) : web);
    v.set(back, 27, zAt(z), trim).set(front, 28, zAt(z), dark);
  }
  const draw = (v, points, color, end = color) => path(v, points.map(([x, y, z]) => [x, y, zAt(z)]), color, end, 2, false);
  draw(wing, [[6, 28, 5], [5, 28, 9], [3, 28, 12]], dark);
  draw(wing, [[5, 28, 9], [-1, 28, 8], [-5, 27, 7]], plumage(5, 28, 9));
  draw(tip, [[3, 28, 13], [5, 29, 13], [6, 29, 12]], dark, claw);
  draw(tip, [[3, 28, 13], [2, 28, 18], [-1, 28, 25]], dark, claw);
  draw(tip, [[3, 28, 13], [-4, 28, 17], [-8, 27, 21]], dark, trim);
  draw(tip, [[3, 28, 13], [-7, 28, 14], [-15, 27, 14]], dark, trim);
  // Single-layer membranes keep their grid at the original resolution.
  return [{ ...limb('wing', phase, [6, 27, zAt(5)], wing), refine: false },
    { ...limb('wingtip', phase, [3, 28, zAt(13)], tip), parent, refine: false }];
}

function legParts(side, parent) {
  const phase = side ? -1 : 1, zAt = (z) => side ? -1 - z : z;
  const thigh = new Vox().blob(-2, 16, zAt(4), 3.5, 4.9, 3.0, plumage, 0.12, 505);
  sbox(thigh, side, -4, 9, 4, -1, 13, 6, beak);
  sbox(thigh, side, -5, 8, 4, -3, 11, 6, hook);
  const foot = new Vox();
  for (let y = 1; y <= 9; y++) {
    const x = -1 - Math.floor(y / 3);
    sbox(foot, side, x - 1, y, 4, x + 1, y, 6, y % 3 === 0 ? shade(beak, 0.74) : beak);
  }
  sbox(foot, side, -2, 0, 4, 1, 1, 6, beak);
  const toe = (points, color, end) => path(foot, points.map(([x, y, z]) => [x, y, zAt(z)]), color, end, 2, false);
  for (const [x, z] of [[4, 2], [6, 5], [4, 8], [-5, 6]]) toe([[0, 0, 5], [x, 0, z]], beak, claw);
  toe([[-2, 4, 6], [-4, 4, 6], [-6, 5, 6]], claw, trim);
  return [{ ...limb('leg', phase, [-2, 17, zAt(4)], thigh), refine: false },
    { ...limb('hock', phase, [-4, 9, zAt(5)], foot), parent, refine: false }];
}

export function buildCockatriceRig() {
  const body = new Vox().blob(-5, 18, -0.5, 6.2, 5.1, 4.9, plumage, 0.12, 101)
    .blob(1, 20, -0.5, 7.2, 6.2, 5.8, plumage, 0.12, 202)
    .blob(7, 23, -0.5, 6.4, 7, 5.2, plumage, 0.12, 303);
  tube(body, [[9, 24, 4.5], [8, 30, 3.7], [10, 35, 3.2], [13, 39, 2.8]], plumage, 308);
  paintBelly(body, belly);
  const neckFront = new Map();
  for (const [x, y, z] of body.m.values()) if (z === 0) neckFront.set(y, Math.max(x, neckFront.get(y) ?? -Infinity));
  for (let y = 27; y <= 38; y++) {
    const front = neckFront.get(y);
    body.box(front - 1, y, -1, front, y, 0, y % 2 ? belly : shade(belly, 0.88));
  }
  ridge(body, [-7, -4, -1, 2, 5, 7, 9, 11], spines, (x) => x < 7 ? 3 : 2);

  const tail = tube(new Vox(), [[-8, 18, 3.8], [-13, 15, 3.1], [-19, 11, 2.4], [-22, 11, 2.05]], plumage, 607);
  const tip = tube(new Vox(), [[-21, 11, 2], [-25, 12, 1.65], [-29, 15, 1.25], [-30, 16, 1]], plumage, 613);
  ridge(tail, [-20, -17, -14, -11], spines, () => 3);
  ridge(tip, [-28, -25, -22], spines, () => 2);
  tip.box(-31, 16, -1, -29, 16, 0, trim).box(-32, 16, -2, -31, 16, 1, trim)
    .box(-33, 16, -1, -33, 16, 0, trim).set(-34, 16, 0, venom);

  const parts = [...headParts(), ...wingParts(0, 2), ...wingParts(1, 4),
    ...legParts(0, 6), ...legParts(1, 8), { ...limb('tail', 1, [-9, 18, 0], tail), refine: false }];
  parts.push({ ...limb('tailtip', 1, [-21, 11, 0], tip), parent: 10, refine: false });
  return { size: 0.0557, gait: 'walk', glow: 0x0a1c08, keepSurface: true, body, parts };
}
