// Russet lion with jointed bat wings and an overhead scorpion tail.
import { Vox } from '../../engine/voxel.js';
import { pair } from '../../characters/animals.js';
import { limb, shade, sbox } from '../shared.js';
import { paintBelly, path, ridge, scales, tube } from './dragon-rigs.js';

const fur = scales(0xa63826, 121);
const mane = scales(0x481614, 304), dark = 0x211412;
const ivory = 0xd8ccb8, venom = 0x9eff2a, amber = 0xd99b26, web = 0x3b1d1a;
const spines = { spike: dark, spikeTip: 0x5c1c18 };

function wings(side, parent) {
  const phase = side ? -1 : 1, zAt = (z) => side ? -1 - z : z;
  const wing = new Vox(), tip = new Vox();
  const rows = [
    [-5, 10], [-7, 9], [-9, 9], [-11, 8], [-12, 8], [-12, 7], [-11, 7], [-11, 6], [-10, 6], [-10, 5], [-10, 5],
    [-14, 5], [-19, 5], [-17, 5], [-14, 4], [-13, 4], [-12, 4], [-15, 3], [-13, 3], [-10, 2], [-9, 2], [-7, 1], [-7, 0], [-4, -1], [-2, -2],
  ];
  for (const [i, [back, front]] of rows.entries()) {
    const z = zAt(7 + i), v = i < 11 ? wing : tip;
    v.box(back, 28, z, front, 28, z, shade(web, 0.88 + (i % 3) * 0.06));
    v.set(back, 28, z, 0x9ee62e);
  }
  const spar = (v, points, end = dark) => path(v, points.map(([x, y, z]) => [x, y, zAt(z)]), dark, end, 2, false);
  spar(wing, [[10, 29, 7], [8, 29, 12], [5, 29, 17]]);
  spar(tip, [[5, 29, 18], [4, 30, 20], [7, 30, 19]], ivory);
  for (const end of [[-2, 28, 31], [-15, 28, 24], [-19, 28, 19]]) spar(tip, [[5, 29, 18], end], 0x9ee62e);
  return [
    { ...limb('wing', phase, [10, 28, zAt(7)], wing), refine: false },
    { ...limb('wingtip', phase, [5, 29, zAt(18)], tip), parent, refine: false },
  ];
}

function leg(side, front) {
  const x = front ? 12 : -14, y = front ? 16 : 17, z = side ? -7 : 6;
  const upper = new Vox().blob(x, y, z, front ? 3.8 : 4.4, 5.1, 3.7, fur, 0.1, front ? 501 : 601);
  const joints = front ? [[0, 12, 2.6], [0, 7, 2.2], [1, 2, 1.8]] : [[2, 12, 2.8], [-4, 7, 2.1], [-3, 5, 1.8], [1, 2, 1.7]];
  const lower = tube(new Vox(), joints.map(([dx, dy, r]) => [x + dx, dy, r]), fur, 511);
  for (const [vx, vy, vz, color] of lower.m.values()) upper.set(vx, vy, vz + z, color);
  sbox(upper, side, x - 1, 0, 4, x + 3, 2, 8, fur);
  for (const toe of [4, 5, 7, 8]) {
    sbox(upper, side, x + 4, 0, toe, x + 4, 1, toe, fur);
    sbox(upper, side, x + 5, 0, toe, x + 5, 0, toe, dark);
  }
  return { ...limb('leg', (front ? 1 : -1) * (side ? -1 : 1), [x, y, z], upper), refine: false };
}

export function buildManticoreRig() {
  const body = new Vox().blob(-14, 19, -0.5, 8, 6.4, 6.7, fur, 0.11, 101)
    .blob(-2, 20, -0.5, 9.5, 7.2, 7.2, fur, 0.11, 202)
    .blob(10, 22, -0.5, 8.5, 8.2, 8, fur, 0.11, 303);
  paintBelly(body, 0xc99666, 3);
  tube(body, [[12, 24, 6.2], [15, 27, 5.4], [18, 30, 4.8]], fur, 308);
  body.blob(14, 26, -0.5, 6.8, 8.4, 8.6, mane, 0.14, 304)
    .blob(9, 27, -0.5, 5.8, 7.2, 7.7, mane, 0.14, 305);
  ridge(body, [-17, -13, -9, -5, -1, 3, 7, 11], spines, (x) => x > 3 ? 4 : 3);

  const head = new Vox().blob(22, 32, -0.5, 5.6, 5, 5.4, fur, 0.1, 404)
    .blob(19, 32, -0.5, 4.4, 5.6, 6.2, mane, 0.12, 405)
    .box(25, 29, -4, 29, 33, 3, fur).box(29, 30, -3, 32, 32, 2, fur)
    .box(31, 31, -2, 32, 33, 1, dark);
  pair(head, 24, 34, 3, 27, 35, 4, dark);
  pair(head, 25, 33, 4, 26, 33, 4, venom);
  path(head, [[21, 35, 4], [19, 39, 5], [15, 42, 6], [12, 43, 6]], ivory, 0x2a2220);
  path(head, [[22, 35, 4], [20, 39, 5], [16, 42, 6]], ivory, ivory);
  path(head, [[28, 30, 2], [28, 27, 2]], ivory, ivory);
  const jaw = new Vox().box(20, 27, -3, 27, 28, 2, fur)
    .box(27, 27, -2, 30, 28, 1, fur).box(22, 29, -2, 29, 29, 1, 0x5c1414);
  pair(jaw, 29, 29, 1, 29, 30, 1, ivory);

  const chitin = (x, y, z) => (x + y) % 5 === 0 ? dark : fur(x, y, z);
  const tail = tube(new Vox(), [[-20, 21, 4.2], [-30, 24, 3.6], [-43, 31, 2.9], [-46, 40, 2.6], [-38, 48, 2.1]], chitin, 607);
  ridge(tail, [-47, -44, -40, -36, -32, -28, -24], spines, () => 3);
  const tip = new Vox().blob(-35, 49, -0.5, 4, 2.8, 2.8, amber, 0.1, 707);
  path(tip, [[-34, 50, 0], [-28, 53, 0], [-24, 51, 0], [-25, 48, 0]], dark, venom, 2, false);
  path(tip, [[-35, 50, 1], [-30, 52, 3], [-27, 51, 4]], amber, venom);
  path(tip, [[-35, 48, 1], [-29, 49, 3], [-27, 48, 4]], amber, venom);

  return {
    size: 0.0378, gait: 'walk', glow: 0x1a0806, keepSurface: true, refineBody: false, body,
    parts: [
      limb('head', 0, [18, 30, 0], head),
      { ...limb('jaw', 0, [20, 28, 0], jaw), parent: 0 },
      ...wings(0, 2), ...wings(1, 4),
      leg(0, true), leg(1, true), leg(0, false), leg(1, false),
      { ...limb('tail', 1, [-21, 21, 0], tail), refine: false },
      { ...limb('tailtip', 1, [-38, 48, 0], tip), parent: 10 },
    ],
  };
}
