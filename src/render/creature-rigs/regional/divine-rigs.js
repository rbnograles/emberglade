import { Vox } from '../../engine/voxel.js';
import { pair, part, WHITE } from '../../characters/animals.js';
import { limb, shade, sbox } from '../shared.js';
import { paintBelly, path, ridge, scales, tube } from '../country/dragon-rigs.js';
import { finish, foldWing, feathers, pelt, starred, sgn } from './sculpt-kit.js';

// The Divine creatures (see game/creatures/regional-rows.js), sculpted to the standard of the dragons:
// white and gold, each with one feature that names it from game distance. All face +x, stand on
// y = 0 and are symmetric about z = 0. Sculpted at half the final grid: buildRigs refines every model
// to twice the resolution, so a 30-voxel sculpture is drawn as 60 bevelled voxels.

// ---- the stags: the Dawnhart of the meadow and the Star stag of the snow ----
const STAGS = {
  dawnhart: { coat: 0xf4efe2, dark: 0x6e5428, belly: 0xfffaf0, mane: 0xfff6d8, sock: 0xe2b84a, horn: 0xf2c94c, hornTip: 0xfff2a8, claw: 0x3a2a14, eye: 0xffc21a, spike: 0xe8dcc0, spikeTip: 0xf2c94c, mouth: 0x7a2a2a, glow: 0x1c1606 },
  starstag: { coat: 0xc8e8ff, dark: 0x2a4a7a, belly: 0xf6fbff, mane: 0xeaf6ff, sock: 0x6f9fd0, horn: 0x8fe6ff, hornTip: 0xffffff, claw: 0x1a2a4a, eye: 0xe8fbff, spike: 0x3a5a9a, spikeTip: 0x8fe6ff, mouth: 0x4a3a6a, glow: 0x0e2a34, night: 0x34508c },
};

/**
 * Builds a stag rig: 25 voxels tall with its antlers, on four long legs.
 *
 * @param {string} id - 'dawnhart' or 'starstag'.
 * @param {number} tall - Measured height in tiles that the rig must keep.
 * @param {number} seed - Seed for the grain of the coat.
 * @returns {object} A rig for buildRigs.
 */
function stagRig(id, tall, seed) {
  const P = STAGS[id], star = !!P.night;
  const fur = pelt(P.coat, seed), skin = star ? starred(fur, P.night, WHITE, 11, seed) : fur, mane = pelt(P.mane, seed + 9);
  // ---- body: hips, barrel and chest, the neck rising from the chest ----
  const body = new Vox()
    .blob(-5, 10.6, 0, 3.4, 2.7, 2.5, skin, 0.12, seed)
    .blob(-1, 10.4, 0, 4, 2.8, 2.6, skin, 0.12, seed + 1)
    .blob(3.6, 11, 0, 3.4, 3.2, 2.7, skin, 0.12, seed + 2);
  tube(body, [[4.8, 12.2, 2.2], [6.3, 14.4, 1.9], [7.3, 16, 1.6], [7.8, 17, 1.5]], fur, seed + 3);
  body.blob(6, 11.2, 0, 1.8, 2.5, 2.1, mane, 0.14, seed + 4); // the ruff on the chest
  paintBelly(body, P.belly, 2);
  ridge(body, [5, 0, -5], P, (x) => (x >= 0 ? 3 : 2));

  // ---- head: skull and cheeks wider than the muzzle, brow over the eyes, and the antlers ----
  const head = new Vox();
  head.box(7, 16, -2, 10, 19, 1, fur).box(7, 16, -3, 9, 18, 2, fur); // skull, cheeks
  head.box(11, 16, -2, 11, 17, 1, fur).box(11, 18, -1, 11, 18, 0, fur); // muzzle root and bridge
  head.box(12, 16, -1, 13, 17, 0, shade(P.coat, 0.94)).box(14, 16, -1, 14, 16, 0, shade(P.coat, 0.94)).box(14, 17, -1, 14, 17, 0, P.claw); // muzzle and nose
  pair(head, 11, 18, 1, 11, 19, 1, P.dark); // brow
  pair(head, 11, 17, 1, 11, 17, 1, P.eye);
  pair(head, 10, 17, 2, 10, 17, 2, P.eye);
  pair(head, 10, 15, 1, 11, 15, 1, fur); // the lips that hide the mouth
  pair(head, 11, 15, 1, 11, 15, 1, WHITE);
  path(head, [[7.5, 18.5, 2.5], [6.5, 19.5, 3.5], [5.5, 20.5, 4.5]], P.coat, P.dark, 1); // ears
  if (star) {
    // crystal: three straight shards a side, and a four-pointed star standing between them
    path(head, [[8.5, 20, 1.5], [8.5, 22, 2.5], [7.5, 24.5, 3.5]], P.horn, P.hornTip, 2);
    path(head, [[9.5, 20, 1.5], [9.5, 21, 2.5]], P.horn, P.horn, 0);
    path(head, [[8.5, 21, 2.5], [6.5, 22.5, 4.5]], P.horn, P.hornTip, 1);
    path(head, [[8.5, 21.5, 2.5], [10.5, 22.5, 3.5], [11.5, 23.5, 3.5]], P.horn, P.hornTip, 2);
    head.box(7, 20, -1, 7, 24, 0, P.horn).box(7, 22, -3, 7, 22, 2, P.horn).box(7, 22, -1, 7, 22, 0, WHITE);
    head.box(7, 24, -1, 7, 24, 0, P.hornTip);
    pair(head, 7, 22, 2, 7, 22, 2, P.hornTip);
  } else {
    // gold: a beam with two tines a side, and the disc of the sun held between them
    path(head, [[8.5, 20, 1.5], [7.5, 21.5, 2.5], [6.5, 23, 3.5], [6.5, 24.5, 3.5]], P.horn, P.hornTip, 2);
    path(head, [[9.5, 20, 1.5], [8.5, 21, 2.5]], P.horn, P.horn, 0);
    path(head, [[7.5, 21.5, 2.5], [9.5, 22.5, 3.5], [10.5, 24.5, 3.5]], P.horn, P.hornTip, 2);
    path(head, [[6.5, 23, 3.5], [4.5, 23.5, 4.5]], P.horn, P.hornTip, 1);
    head.box(7, 20, -1, 7, 24, 0, P.horn).box(7, 21, -2, 7, 23, 1, P.horn).box(7, 22, -1, 7, 22, 0, P.hornTip);
  }
  const jaw = new Vox().box(8, 14, -1, 13, 14, 0, P.belly).box(9, 15, -1, 12, 15, 0, P.mouth);
  const parts = [part('head', [7.5, 16.5, 0], head), { ...part('jaw', [8, 15.5, 0], jaw), parent: 0 }];

  // ---- legs: straight in front, bent back at the hock behind, on cloven hooves ----
  for (const side of [0, 1]) {
    const s = sgn(side);
    const fore = new Vox().blob(3.8, 8.8, s * 2.3, 1.4, 1.9, 1.2, skin, 0.1, seed + 5);
    sbox(fore, side, 3, 4, 1, 4, 7, 2, fur);
    sbox(fore, side, 3, 1, 1, 4, 3, 2, P.sock);
    sbox(fore, side, 3, 0, 1, 5, 0, 2, P.dark);
    sbox(fore, side, 6, 0, 1, 6, 0, 2, P.claw);
    parts.push(limb('leg', side ? 1 : -1, [4, 8.5, s * 2.4], fore));
    const hind = new Vox().blob(-5, 8.7, s * 2.4, 1.9, 2.3, 1.3, skin, 0.1, seed + 6);
    sbox(hind, side, -6, 5, 1, -5, 6, 2, fur);
    sbox(hind, side, -7, 3, 1, -6, 4, 2, fur);
    sbox(hind, side, -7, 1, 1, -6, 2, 2, P.sock);
    sbox(hind, side, -7, 0, 1, -5, 0, 2, P.dark);
    sbox(hind, side, -4, 0, 1, -4, 0, 2, P.claw);
    sbox(hind, side, -8, 4, 1, -8, 4, 2, P.claw); // the spur on the hock
    parts.push(limb('leg', side ? -1 : 1, [-5, 8.5, s * 2.5], hind));
  }

  // ---- tail: short, and flat at the tip like a spade ----
  const tail = tube(new Vox(), [[-8, 11.6, 1.2], [-9.6, 12.1, 0.95], [-10.4, 12.4, 0.8]], fur, seed + 7);
  [[-11, 1], [-12, 2], [-13, 1]].forEach(([x, w]) => tail.box(x, 12, -w, x, 12, w - 1, x < -11 ? P.spikeTip : P.mane));
  tail.box(-12, 13, -1, -12, 13, 0, P.mane);
  parts.push(part('tail', [-8, 11.6, 0], tail));

  const motion = { stance: 'quad', lead: 'leg', drop: 7, bounce: 2, cadence: 11, tailLevel: 0.25 };
  return finish({ gait: 'walk', glow: P.glow, keepSurface: true, motion, body, parts }, id, tall, 8.5);
}

export const buildDawnhartRig = () => stagRig('dawnhart', 6.73, 240);
export const buildStarStagRig = () => stagRig('starstag', 7.75, 245);

// ---- the seraphs: the Petal seraph of the blossom, the Sky warden of the peaks, the Pyre seraph of the ash ----
const EAGLE = [[-2, 3], [-3, 4], [-4, 4], [-5, 5], [-5, 5], [-6, 5], [-6, 4], [-7, 4], [-7, 3], [-8, 1], [-8, -2], [-7, -5]];
const FLAME = [[-2, 3], [-4, 4], [-3, 4], [-6, 5], [-4, 5], [-7, 5], [-5, 4], [-8, 4], [-6, 3], [-9, 1], [-7, -2], [-8, -5]];
const PETAL = [[-1, 2], [-3, 3], [-4, 4], [-5, 4], [-5, 4], [-5, 3], [-4, 2], [-3, 1], [-2, -1]];
const PETAL_SMALL = [[-1, 1], [-3, 2], [-4, 2], [-3, 1], [-2, -1]];
const SERAPHS = {
  petalseraph: { coat: 0xfff0f6, dark: 0x9a5a78, belly: 0xffffff, wing: 0xffc8dc, edge: 0xf2c94c, bone: 0xf7a8c4, beak: 0xf2c94c, leg: 0xe8b84a, claw: 0x7a4a2a, eye: 0xffc21a, crest: 0xf2c94c, crestTip: 0xfff2a8, spike: 0xffc8dc, spikeTip: 0xf2c94c, mouth: 0x9a3a5a, glow: 0x1c1216, wings: 'six', top: 'halo', tail: 'ribbons' },
  skywarden: { coat: 0xe8f0ff, dark: 0x4a5a7a, belly: 0xffffff, wing: 0xd0dcf0, edge: 0xf2c94c, bone: 0xaebcd8, beak: 0xf2c94c, leg: 0xe0b040, claw: 0x2a3348, eye: 0xfff27a, crest: 0xf2c94c, crestTip: 0xfff7b0, spike: 0xd0dcf0, spikeTip: 0xf2c94c, mouth: 0x8a3a3a, glow: 0x12161c, wings: 'eagle', top: 'crown', tail: 'fan' },
  pyreseraph: { coat: 0xffe0a0, dark: 0x8a3a12, belly: 0xfff6d8, wing: 0xfff6d8, edge: 0xff7a2a, bone: 0xffc864, beak: 0xf2c94c, leg: 0xe0902a, claw: 0x4a1c0a, eye: 0xfff2c8, crest: 0xff7a2a, crestTip: 0xffd05a, spike: 0xffb040, spikeTip: 0xff7a2a, mouth: 0xa02a12, glow: 0x200a06, wings: 'flame', top: 'flame', tail: 'plumes' },
};

/**
 * Builds a seraph rig: a great bird about 25 voxels tall on two legs, with jointed wings.
 *
 * @param {string} id - 'petalseraph', 'skywarden' or 'pyreseraph'.
 * @param {number} tall - Measured height in tiles that the rig must keep.
 * @param {number} seed - Seed for the grain of the plumage.
 * @returns {object} A rig for buildRigs.
 */
function seraphRig(id, tall, seed) {
  const P = SERAPHS[id], skin = pelt(P.coat, seed), eagle = P.wings === 'eagle';
  // ---- body: hips, barrel and chest, carried upright, the neck rising from the chest ----
  const body = new Vox()
    .blob(-2.5, 9.2, 0, 2.6, 2.4, 2.2, skin, 0.12, seed)
    .blob(0, 10.2, 0, 3, 2.9, 2.5, skin, 0.12, seed + 1)
    .blob(2.4, 11.6, 0, 2.6, 3, 2.3, skin, 0.12, seed + 2);
  tube(body, [[3.2, 13, 1.8], [4, 15.2, 1.5], [4.4, 17, 1.35]], skin, seed + 3);
  paintBelly(body, P.belly, 2);
  ridge(body, [2, -1, -4], P, () => 2);

  // ---- head: skull and cheeks behind a hooked beak, brow over the eyes, and what crowns it ----
  const head = new Vox().box(3, 17, -2, 6, 20, 1, skin).box(3, 17, -3, 5, 18, 2, skin);
  head.box(7, 18, -1, 8, 19, 0, P.beak).box(9, 18, -1, 9, 18, 0, shade(P.beak, 0.8)).box(9, 17, -1, 9, 17, 0, P.claw); // the hook
  head.box(8, 19, -1, 8, 19, 0, shade(P.beak, 0.7)); // nostrils
  pair(head, 7, 19, 1, 7, 20, 1, P.dark); // brow
  pair(head, 7, 18, 1, 7, 18, 1, P.eye);
  pair(head, 6, 18, 2, 6, 18, 2, P.eye);
  pair(head, 7, 17, 1, 7, 17, 1, WHITE); // the tooth of the beak
  if (P.top === 'halo') {
    // a ring of gold standing behind the skull
    for (let y = 18; y <= 23; y++) for (let z = -3; z <= 2; z++) {
      const edge = y === 18 || y === 23 || z === -3 || z === 2, corner = (y === 18 || y === 23) && (z === -3 || z === 2);
      if (edge && !corner) head.set(2, y, z, y === 23 ? P.crestTip : P.crest);
    }
  } else if (P.top === 'crown') {
    head.box(3, 21, -2, 6, 21, 1, P.crest);
    for (const [x, h] of [[3, 1], [5, 1], [6, 2]]) for (let y = 22; y < 22 + h; y++) pair(head, x, y, 1, x, y, 1, y === 21 + h ? P.crestTip : P.crest);
    head.box(6, 22, -1, 6, 24, 0, P.crest).box(6, 24, -1, 6, 24, 0, P.crestTip);
  } else {
    path(head, [[5.5, 21, 0.5], [4.5, 23, 0.5], [3.5, 24.5, 0.5]], P.crest, P.crestTip, 2);
    path(head, [[4.5, 21, 1.5], [3.5, 22.5, 2.5], [2.5, 23.5, 2.5]], P.crest, P.crestTip, 1);
    path(head, [[6.5, 21, 0.5], [6.5, 22.5, 0.5]], P.crest, P.crestTip, 1);
  }
  const jaw = new Vox().box(6, 15, -1, 6, 16, 0, P.belly).box(7, 16, -1, 8, 16, 0, P.beak).box(7, 17, -1, 8, 17, 0, P.mouth);
  const parts = [part('head', [4.4, 17.2, 0], head), { ...part('jaw', [6.5, 17.5, 0], jaw), parent: 0 }];

  // ---- wings: feathered, in two joints ----
  const quill = feathers(P.wing, seed + 10);
  const wingOf = (side, rows, fold, y, z0, dx) => foldWing(side, parts.length, {
    y, z0, fold, rows: rows.map(([b, f]) => [b + dx, f + dx]), paint: quill, edge: P.edge, bone: P.bone, boneTip: P.edge,
  });
  for (const side of [0, 1]) {
    if (P.wings === 'six') {
      parts.push(...wingOf(side, PETAL, 4, 13, 3, 1));
      parts.push(...wingOf(side, PETAL_SMALL, 3, 15, 2, 2));
      parts.push(...wingOf(side, PETAL_SMALL, 3, 10, 3, -2));
    } else parts.push(...wingOf(side, eagle ? EAGLE : FLAME, 5, 13, 3, 0));
  }

  // ---- legs: a feathered thigh, the hock set back, three toes and a spur ----
  for (const side of [0, 1]) {
    const s = sgn(side), w = eagle ? 1 : 0;
    const leg = new Vox().blob(0, 7.4, s * 2, 1.4 + w * 0.3, 1.9, 1.1 + w * 0.2, skin, 0.1, seed + 5);
    sbox(leg, side, -w, 4, 2, 0, 5, 2, P.leg);
    sbox(leg, side, -1 - w, 1, 2, -1, 4, 2, P.leg);
    sbox(leg, side, -1 - w, 0, 2, 2, 0, 2, P.leg);
    for (const z of [1, 3]) sbox(leg, side, 0, 0, z, 1, 0, z, P.leg);
    sbox(leg, side, 3, 0, 2, 3, 0, 2, P.claw);
    for (const z of [1, 3]) sbox(leg, side, 2, 0, z, 2, 0, z, P.claw);
    sbox(leg, side, -2 - w, 0, 2, -2 - w, 0, 2, P.claw); // the spur
    parts.push(limb('leg', s, [0, 7.5, s * 2.5], leg));
  }

  // ---- tail: a fan, three ribbons or three plumes, in two joints ----
  const tail = new Vox(), tip = new Vox(), at = parts.length;
  if (P.tail === 'fan') {
    [[-5, 1], [-6, 2], [-7, 2]].forEach(([x, w]) => tail.box(x, 9, -w, x, 9, w - 1, quill(x, 0)));
    [[-8, 3], [-9, 3], [-10, 4]].forEach(([x, w]) => tip.box(x, 9, -w, x, 9, w - 1, x === -10 ? P.edge : quill(x, 1)));
  } else {
    tail.box(-9, 9, -1, -5, 9, 0, quill(0, 0));
    pair(tail, -8, 9, 1, -5, 9, 1, quill(1, 1));
    tip.box(-13, 9, -1, -10, 9, 0, quill(2, 0)).box(-14, 9, -2, -14, 9, 1, P.spike).box(-15, 9, -1, -15, 9, 0, P.spikeTip);
    pair(tip, -11, 9, 2, -9, 9, 2, quill(3, 1));
    pair(tip, -12, 9, 2, -12, 9, 2, P.spikeTip);
    if (P.tail === 'plumes') tip.box(-17, 9, -1, -16, 9, 0, P.spikeTip).box(-14, 10, -1, -14, 10, 0, P.eye);
  }
  parts.push(part('tail', [-4.5, 9.5, 0], tail), { ...part('tailtip', [P.tail === 'fan' ? -7.5 : -9.5, 9.5, 0], tip), parent: at });

  const motion = { stance: 'bird', lead: 'wing', drop: 6.5, bounce: 1.6, cadence: 17, tailLevel: 0.1, tipLevel: 0, restHead: -0.2 };
  return finish({ gait: 'hop', glow: P.glow, keepSurface: true, motion, body, parts }, id, tall, 7.5);
}

export const buildPetalSeraphRig = () => seraphRig('petalseraph', 7.52, 241);
export const buildSkyWardenRig = () => seraphRig('skywarden', 9.88, 244);
export const buildPyreSeraphRig = () => seraphRig('pyreseraph', 8.55, 246);

// The seraph builders are not in this map yet: the Petal seraph and the Pyre seraph are over the
// 12,000-triangle budget, so the game still draws the three seraphs from regional-rigs.js.
export const DIVINE_RIGS = {
  dawnhart: buildDawnhartRig(),
  starstag: buildStarStagRig(),
};
