// Stormmare: a winged warhorse the colour of a thunderhead, with a silver mane, a gold lightning horn
// and a tail that ends in a gold bolt. Faces +x, hooves at y = 0, mirrored about z = 0.
// About 52 voxels tall to the horn tip and 67 long, drawn 8.7 tiles tall (see `size`).
import { Vox } from '../../engine/voxel.js';
import { pair } from '../../characters/animals.js';
import { limb, sbox, shade } from '../shared.js';
import { paintBelly, path, ridge, scales, tube } from '../country/dragon-rigs.js';

const coat = scales(0x3b4e87, 691);
const dark = 0x182038, cloud = 0xd8dfee, cloudShade = 0xb8c2d8;
const mouth = 0x4a1e38, tooth = 0xf2f0e6, gold = 0xffe45e, goldTip = 0xfff4a8;
// long hair in streaks that run along the strands
const hair = (x, y, z) => ((y * 2 + z + (x >> 2)) % 5 === 0 ? cloudShade : cloud);
const zs = (side, z) => (side ? -1 - z : z);

// a tube moved `z` out from the middle plane, mirrored for the far side
function tubeAt(v, side, pts, z, color, seed) {
  for (const [x, y, vz, c] of tube(new Vox(), pts, color, seed).m.values()) v.set(x, y, zs(side, vz + z), c);
  return v;
}

const lowAt = (v, x, z) => {
  let low = null;
  for (const [vx, vy, vz] of v.m.values()) if (vx === x && vz === z && (low === null || vy < low)) low = vy;
  return low;
};

// a hoof: dark, wider than the leg, with a heel spur, under a flared band of silver feathering
function hoof(leg, side, x) {
  sbox(leg, side, x - 1, 0, 1, x + 2, 1, 4, dark);
  sbox(leg, side, x - 1, 2, 2, x + 1, 2, 4, dark);
  sbox(leg, side, x - 2, 1, 2, x - 2, 1, 3, dark);
  sbox(leg, side, x - 1, 3, 2, x + 1, 4, 4, cloudShade);
  sbox(leg, side, x - 2, 3, 2, x - 2, 3, 4, cloud);
}

function foreleg(side) {
  const leg = new Vox().blob(11, 21, zs(side, 3), 3.4, 4.6, 2.5, coat, 0.12, 700 + side);
  tubeAt(leg, side, [[11, 19, 2.3], [10, 13, 1.9], [10, 11, 1.8], [10, 6, 1.4], [10, 4, 1.5]], 3, coat, 702 + side);
  hoof(leg, side, 10);
  return { ...limb('leg', side ? -1 : 1, [11, 22, zs(side, 3)], leg), refine: false };
}

// the hind leg bends back at the hock, then the cannon drops straight to the hoof
function hindleg(side) {
  const leg = new Vox().blob(-11, 21, zs(side, 3), 4.4, 5.4, 2.8, coat, 0.12, 704 + side);
  tubeAt(leg, side, [[-11, 19, 2.6], [-13, 13, 2], [-14, 10, 1.8], [-12, 6, 1.4], [-11, 4, 1.5]], 3, coat, 706 + side);
  hoof(leg, side, -11);
  return { ...limb('leg', side ? 1 : -1, [-11, 22, zs(side, 3)], leg), refine: false };
}

// [back, front] of each row of feathers, root to tip: the arm (z 6..18), then the hand (z 19..32),
// whose primaries step out in turn so the trailing edge reads as separate feathers
const ROWS = [
  [-5, 13], [-6, 13], [-7, 13], [-8, 12], [-8, 12], [-9, 12], [-9, 12], [-10, 12], [-10, 11], [-11, 11], [-11, 11], [-12, 11], [-12, 11],
  [-14, 11], [-12, 10], [-15, 10], [-13, 9], [-16, 9], [-13, 8], [-15, 7], [-12, 7], [-13, 6], [-10, 5], [-10, 4], [-7, 3], [-5, 2], [-2, 0],
];
const HAND = 13; // the first row of the hand

function wings(side, parent) {
  const wing = new Vox(), tip = new Vox(), y = 30;
  for (const [i, [back, front]] of ROWS.entries()) {
    const z = zs(side, 6 + i), hand = i >= HAND, v = hand ? tip : wing;
    for (let x = back; x <= front; x++) {
      const d = front - x;
      let c = d <= 1 ? dark : d <= 4 ? (hand ? cloudShade : cloud) : coat(x, y, z);
      if (hand && (i - HAND) % 3 === 2 && d > 4) c = shade(0x3b4e87, 0.8); // the seam between two primaries
      if (hand && x === back) c = i >= ROWS.length - 3 ? goldTip : gold;
      if (!hand && i >= HAND - 3 && x === back) c = gold;
      v.set(x, y, z, c);
    }
  }
  // the bones stand proud on top of the leading edge
  const spar = (v, pts, end) => path(v, pts.map(([x, py, z]) => [x, py, zs(side, z)]), dark, end, 2, false);
  spar(wing, [[13, y + 1, 6], [12, y + 1, 12], [11, y + 1, 18]], dark);
  spar(tip, [[11, y + 1, 19], [7, y + 1, 26], [1, y + 1, 31]], gold);
  const phase = side ? -1 : 1;
  return [
    { ...limb('wing', phase, [12, y, zs(side, 6)], wing), refine: false },
    { ...limb('wingtip', phase, [11, y, zs(side, 19)], tip), parent, refine: false },
  ];
}

export function buildStormmareRig() {
  // hips, barrel and chest, then the neck rising forward from the chest
  const body = new Vox()
    .blob(-11, 25, -0.5, 7.5, 6.2, 5.4, coat, 0.12, 691)
    .blob(0, 24.5, -0.5, 9.5, 6.4, 5.6, coat, 0.13, 692)
    .blob(10, 26, -0.5, 7, 6.8, 5.4, coat, 0.12, 693);
  paintBelly(body, cloud, 3);
  tube(body, [[10, 29, 4.6], [13, 33, 4], [16, 37, 3.4], [18, 40, 3]], coat, 694);
  // silver plumage over the shoulders, where the wings root, with feathers hanging below
  for (let side = 0; side < 2; side++) body.blob(10, 30, zs(side, 4), 3.4, 2.6, 1.8, cloud, 0.14, 695 + side);
  // the mane: tufts along the top of the neck, longest at the withers, falling to both sides
  const top = new Map();
  for (const [x, y, z] of body.m.values()) if ((z === 0 || z === -1) && x >= 9 && y > (top.get(x) ?? -Infinity)) top.set(x, y);
  for (const [x, t] of top) {
    const h = x < 15 ? 3 : 2;
    body.box(x, t + 1, -1, x, t + h, 0, hair);
    pair(body, x, t - 2, 1, x, t, 1, cloudShade);
  }
  ridge(body, [-14, -11, -8, -5, -2, 1, 4, 7], { spike: cloudShade, spikeTip: gold }, (x) => (x > 2 ? 3 : 2));

  // a long horse's head: skull and cheeks, then the muzzle tapering forward and down
  const head = new Vox()
    .blob(19, 41, -0.5, 4.6, 4.2, 3.6, coat, 0.11, 697)
    .blob(18, 39, -0.5, 3.6, 3.4, 4.3, coat, 0.11, 698);
  tube(head, [[21, 40, 3.2], [25, 38, 2.6], [28, 36.5, 2.2]], coat, 699);
  for (const [x, y, z] of head.m.values()) if (x >= 29) head.set(x, y, z, dark); // the dark nose
  pair(head, 29, 36, 1, 29, 37, 1, 0x0c1020); // nostrils
  pair(head, 21, 43, 3, 23, 43, 3, dark); // the brow, overhanging the eyes
  pair(head, 22, 43, 4, 23, 43, 4, dark);
  pair(head, 22, 42, 3, 23, 42, 3, gold); // the eyes, seen from the side
  pair(head, 24, 42, 3, 24, 42, 3, goldTip); // and from the front
  for (let x = 25; x <= 28; x++) {
    const y = lowAt(head, x, 1);
    if (y !== null) pair(head, x, y, 1, x, y, 1, tooth); // teeth showing along the lip
  }
  path(head, [[17, 44, 2], [17, 46, 2], [18, 48, 2]], coat, dark, 1); // ears
  path(head, [[18, 45, 0], [21, 44, 0], [23, 43, 0]], cloud, cloudShade, 1); // forelock
  // the horn, a lightning bolt in gold, thick at the root
  path(head, [[22, 44, 0], [23, 47, 0], [22, 48, 0], [24, 51, 0]], gold, goldTip, 2);
  path(head, [[21, 44, 1], [22, 46, 1]], gold, gold);

  const jaw = new Vox().box(20, 33, -2, 27, 34, 1, coat).box(27, 33, -1, 28, 34, 0, coat).box(21, 35, -2, 27, 35, 1, mouth);
  pair(jaw, 26, 36, 1, 27, 36, 1, tooth);

  // a long tail of silver hair, then a tip that ends in a flat gold bolt
  const tail = tube(new Vox(), [[-16, 29, 2.4], [-20, 29.5, 2.3], [-24, 27, 2.1], [-27, 24, 1.8]], hair, 708);
  const tip = tube(new Vox(), [[-27, 24, 1.8], [-30, 21, 1.4], [-32, 19, 1]], hair, 709);
  path(tip, [[-32, 19, 0], [-35, 17, 0], [-33, 16, 0], [-37, 12, 0]], gold, goldTip, 2);

  return {
    size: 0.0523, gait: 'walk', glow: 0x161408, keepSurface: true, refineBody: false, body,
    parts: [
      limb('head', 0, [18, 38, 0], head),
      { ...limb('jaw', 0, [20, 35, 0], jaw), parent: 0 },
      ...wings(0, 2), ...wings(1, 4),
      foreleg(0), foreleg(1), hindleg(0), hindleg(1),
      limb('tail', 1, [-16, 29, 0], tail),
      { ...limb('tailtip', 1, [-27, 24, 0], tip), parent: 10 },
    ],
  };
}
