// Crafted armour: what the workbench makes from cloth, leather, fur, crystal and the metals, and what
// the world's people wear (guards, knights, wardens, mercenaries) and the kings with their crowns.
// It is made by hand, and it looks it: woven cloth, stitched leather, fur, medieval plate on straps
// with rivets and mail. Faces stay open. It has none of the Guild's mecha (mecha-armour.js): no V-fin,
// no visor, no thrusters or wings. A family's tier adds to it: trim, then engraving, a plume, and gems.
//
// Every piece is drawn in the same voxel frames as the mecha pieces (see the emberglade-armour skill),
// so render/characters.js wears either the same way: helm x/z 0..7 with the face toward +z; cuirass
// x 0..7, z 0..3; a limb piece x 0..3 with its outer edge at x = 0 (its partner mirrored); greaves a
// skirt 10 wide over two legs; sabatons a foot along z.
import { Vox } from '../engine/voxel.js';
import { frame, tube, hand, tone, pairOf } from './armour-models.js';
import { hash2 } from '../../core/noise.js';

const BLACK = 0x1e1a22;
// tube with a plain colour or a colour by voxel
const tb = (f, x0, x1, y0, y1, z0, z1, c) => tube(f, x0, x1, y0, y1, z0, z1, typeof c === 'function' ? c : () => c);
// a cloth's weave, a chain mail's rings and a pelt's tufts: the colour, varied voxel by voxel
const weave = (c) => (x, y, z) => ((x + y + z) & 1 ? c : tone(c, 0.9));
const mail = (c) => (x, y, z) => ((x + y + z) & 1 ? c : tone(c, 0.72));
const pelt = (c) => (x, y, z) => (hash2(x * 7 + y * 3, z * 5 - y, 61) < 0.45 ? c : tone(c, 0.88));
const ermine = (x, y, z) => (hash2(x * 5 + y, z * 3 + y * 7, 33) < 0.12 ? BLACK : 0xf4f1ea);

// The look of a suit: kind ('cloth', 'leather', 'fur', 'crystal', 'plate' or 'royal'), tier 0..7, P its
// main material (D, L its shade and light), T the straps, cloth or trim, A the metal fittings and
// rivets, F fur, G the light of a gem.
export const craftedLook = ({ kind, tier = 0, P, T, A = 0xc9a86a, F = 0xe0d2b4, G = 0x7fe9f5 }) => ({
  kind, tier, P, D: tone(P, 0.74), L: tone(P, 1.18), T, TD: tone(T, 0.74), A, F, G,
  plate: kind === 'plate' || kind === 'royal', mail: mail(tone(0xa8b0b8, 0.9)),
});

// The workbench families, by the material their pieces are made of
export const FAMILY_LOOKS = {
  woven: { kind: 'cloth', tier: 0, P: 0xd9c27a, T: 0x8a5a34, A: 0xb8433a },
  leather: { kind: 'leather', tier: 1, P: 0x8a5a34, T: 0x5c3a20, A: 0xc9a86a },
  fur: { kind: 'fur', tier: 1, P: 0x7a5a3a, T: 0x4a3424, A: 0xc9a86a, F: 0xe0d2b4 },
  heat: { kind: 'crystal', tier: 2, P: 0xe8f1f4, T: 0x9fdcf5, A: 0x5fb8d8 },
  copper: { kind: 'plate', tier: 2, P: 0xd9803a, T: 0x6b4a2e, A: 0xf0b070 },
  iron: { kind: 'plate', tier: 3, P: 0xb8c0c8, T: 0x5c3a20, A: 0x7a828c },
  silver: { kind: 'plate', tier: 4, P: 0xdfe6ee, T: 0x3f5f8a, A: 0xf2f6fa },
  gold: { kind: 'plate', tier: 5, P: 0xf2c94c, T: 0x7a1f3a, A: 0xfff1c0 },
  diamond: { kind: 'plate', tier: 6, P: 0x9fe6ee, T: 0x2b4f7a, A: 0xe8fbff, G: 0x7fe9f5 },
  starmetal: { kind: 'plate', tier: 7, P: 0x9a7cf0, T: 0x2b2440, A: 0xf2c94c, G: 0xb48cff },
};

// What the world's people wear: the garrison by rank, Velaris's wardens, and the kings
export const NPC_LOOKS = {
  militia: { kind: 'leather', tier: 1, P: 0x7a5236, T: 0x7a2f3a, A: 0xb8c0c8 },
  soldier: { kind: 'plate', tier: 3, P: 0xb8c0c8, T: 0x7a2f3a, A: 0x7a828c },
  elite: { kind: 'plate', tier: 4, P: 0xe2e8ee, T: 0x7a2f3a, A: 0xe0b04a },
  knight: { kind: 'plate', tier: 5, P: 0x5d6672, T: 0x2f3d5c, A: 0xc0c8d0 },
  warden: { kind: 'plate', tier: 5, P: 0x2d687b, T: 0x1b3746, A: 0xf2c94c, G: 0x7fe9f5 },
  king: { kind: 'royal', tier: 7, P: 0xf2c94c, T: 0x7a1f3a, A: 0xfff1c0, F: 0xf4f1ea, G: 0xd9432f },
};

// ---------- the pieces ----------

// The helm, face toward +z and always open. A hat for cloth, a cap for leather, a fur hat, a crystal
// hood, a plate helmet with a nose guard (mail at the neck from iron, a plume from gold, a gem from
// diamond), or a king's crown.
function helm(p) {
  const v = new Vox(), halves = [frame(v, 0, false, 8), frame(v, 0, true, 8)];
  const openFace = () => {
    for (const [x, y, z] of [...v.m.values()]) if (z >= 6 && x >= 1 && x <= 6 && y <= 5) v.m.delete(`${x},${y},${z}`);
  };
  if (p.kind === 'royal') {
    // a crown: a gold band round the head on an ermine rim, a crimson cap inside, points set with gems
    for (let x = 0; x <= 7; x++) for (let z = 0; z <= 7; z++) {
      if (x > 0 && x < 7 && z > 0 && z < 7) continue;
      v.set(x, 5, z, ermine).box(x, 6, z, x, 7, z, p.P);
    }
    v.box(1, 8, 1, 6, 8, 6, p.T).box(2, 9, 2, 5, 9, 5, p.TD);
    for (const [x, z] of [[0, 0], [7, 0], [0, 7], [7, 7], [3, 7], [4, 7], [3, 0], [4, 0], [0, 3], [0, 4], [7, 3], [7, 4]]) v.set(x, 8, z, p.P);
    for (const [x, z] of [[0, 0], [7, 0], [0, 7], [7, 7]]) v.set(x, 9, z, p.A);
    for (const [x, z] of [[3, 7], [4, 7], [3, 0], [4, 0]]) v.set(x, 9, z, p.P);
    v.box(3, 10, 7, 4, 10, 7, p.A).box(3, 10, 0, 4, 10, 0, p.A);
    v.box(3, 6, 8, 4, 7, 8, p.G).box(0, 6, 3, 0, 7, 4, p.G).box(7, 6, 3, 7, 7, 4, p.G).box(3, 6, -1, 4, 7, -1, p.G); // gems
    v.box(3, 10, 3, 4, 11, 4, p.P).set(3, 12, 3, p.A); // an orb and cross on top
    v.glow = ['3,6,8', '4,6,8', '3,7,8', '4,7,8'];
    v.crown = true;
    return v;
  }
  if (p.kind === 'cloth') {
    // a woven hat: a crown with a ribbon round it and a broad brim
    v.box(1, 6, 1, 6, 8, 6, weave(p.P)).box(2, 9, 2, 5, 9, 5, weave(p.P));
    v.box(1, 6, 1, 6, 6, 6, p.A);
    for (let x = -2; x <= 9; x++) for (let z = -2; z <= 9; z++) {
      const edge = Math.max(Math.abs(x - 3.5), Math.abs(z - 3.5));
      if (edge > 5.5 || (edge > 4.5 && Math.min(Math.abs(x - 3.5), Math.abs(z - 3.5)) > 4)) continue;
      if (edge > 2.5) v.set(x, 5, z, edge > 4.5 ? p.D : weave(p.P));
    }
    return v;
  }
  // a shell over the crown and the sides of the head
  const shell = p.kind === 'crystal' ? weave(p.P) : p.kind === 'plate' ? p.P : p.P;
  v.box(0, 2, 0, 7, 6, 7, shell).box(1, 7, 1, 6, 7, 6, p.plate ? p.L : shell);
  openFace(); // before what is fitted over the face: a nose guard, cheek pieces
  if (p.kind === 'leather') {
    v.box(3, 7, 0, 4, 7, 7, p.T); // a stitched seam over the crown
    for (const h of halves) h.box(0, 0, 3, 0, 1, 6, p.P).set(0, 0, 6, p.A); // ear flaps, a brass stud
  } else if (p.kind === 'fur') {
    v.box(-1, 4, -1, 8, 5, 8, pelt(p.F)); // a thick fur rim
    for (const h of halves) h.box(-1, 0, 3, -1, 3, 6, pelt(p.F)); // fur ear flaps
    v.box(3, 8, 3, 4, 8, 4, pelt(p.F)); // a tuft
  } else if (p.kind === 'crystal') {
    v.box(0, 0, 0, 7, 1, 1, weave(p.P)); // the hood falls to the shoulders behind
    for (const x of [1, 3, 4, 6]) v.set(x, 6, 8, p.T).set(x, x === 3 || x === 4 ? 8 : 7, 8, p.T); // a circlet of crystal shards
    v.box(3, 7, 8, 4, 7, 8, p.T);
  } else {
    // plate: a brow band with rivets, cheek pieces and a nose guard
    v.box(0, 5, 0, 7, 5, 7, p.D);
    for (const x of [0, 2, 5, 7]) v.set(x, 5, 8, p.A);
    v.box(0, 5, 8, 7, 5, 8, p.D);
    for (const h of halves) h.box(0, 0, 4, 0, 4, 7, p.P).box(1, 0, 6, 1, 3, 7, p.D); // a cheek piece
    v.box(3, 1, 8, 4, 5, 8, p.L); // the nose guard
    if (p.tier >= 3) for (const h of halves) h.box(0, -1, 0, 0, 1, 4, p.mail).box(0, -1, -1, 7, 1, -1, p.mail); // mail at the neck
    if (p.tier >= 4) v.box(3, 7, 0, 4, 8, 7, p.T).box(3, 8, 1, 4, 8, 6, p.TD); // a ridge, its trim engraved
    if (p.tier >= 5) for (let i = 0; i < 6; i++) v.box(3, 9 + (i < 2 ? i : 2) - (i > 4 ? 1 : 0), 5 - i, 4, 9 + (i < 2 ? i : 2) - (i > 4 ? 1 : 0), 5 - i, i % 2 ? p.T : tone(p.T, 1.2)); // a plume swept back
    if (p.tier >= 6) {
      v.box(3, 6, 8, 4, 6, 8, p.G); // a gem on the brow
      v.glow = ['3,6,8', '4,6,8'];
    }
    if (p.tier >= 7) v.set(2, 6, 8, p.A).set(5, 6, 8, p.A).set(3, 7, 8, p.A).set(4, 7, 8, p.A);
  }
  return v;
}

// The body: a tunic, a jerkin, a fur coat, a crystal-cooled robe, or plate (a breastplate with a
// ridge over faulds and a leather belt, mail beneath from iron, a surcoat from gold), or a king's gold
// over crimson with an ermine collar.
function cuirass(p) {
  const v = new Vox(), halves = [frame(v, 0, false, 8), frame(v, 0, true, 8)];
  const main = p.kind === 'cloth' || p.kind === 'crystal' ? weave(p.P) : p.P;
  v.box(0, 0, 0, 7, 10, 3, main);
  v.box(1, 11, 0, 6, 11, 3, p.plate ? p.L : main); // the collar
  v.box(0, 3, 4, 7, 3, 4, p.T).box(3, 3, 5, 4, 3, 5, p.A); // a belt and its buckle
  if (p.kind === 'cloth') {
    v.box(3, 8, 4, 4, 10, 4, p.D).set(3, 7, 4, p.D); // a laced neck
    v.box(0, 0, 4, 7, 0, 4, p.D); // the hem
  } else if (p.kind === 'leather') {
    for (const h of halves) {
      h.box(1, 4, 4, 1, 10, 4, p.T); // stitched seams down the front
      h.box(0, 1, 4, 1, 2, 5, p.D).set(1, 2, 5, p.A); // a pouch on the belt
    }
    v.box(2, 9, 4, 5, 10, 4, p.D);
  } else if (p.kind === 'fur') {
    v.box(-1, 10, -1, 8, 11, 4, pelt(p.F)); // a thick fur collar
    v.box(0, 0, 4, 7, 1, 4, pelt(p.F)); // fur at the hem
    for (const y of [5, 7]) v.box(3, y, 4, 4, y, 4, p.A); // toggles
    v.box(3, 4, 4, 4, 9, 4, p.D).box(3, 6, 4, 4, 6, 4, p.A).box(3, 8, 4, 4, 8, 4, p.A);
  } else if (p.kind === 'crystal') {
    for (const h of halves) h.box(1, 9, 4, 1, 9, 4, p.T).set(2, 8, 4, p.T); // crystal shards at the chest
    v.box(3, 4, 4, 4, 10, 4, p.A); // a sash
    v.box(3, 7, 5, 4, 8, 5, p.T);
  } else {
    // plate
    v.box(0, 4, 4, 7, 10, 4, p.P).box(3, 5, 5, 4, 10, 5, p.L); // the breastplate and its ridge
    for (const h of halves) {
      h.box(0, 10, 4, 1, 10, 4, p.L);
      h.set(0, 5, 5, p.A).set(0, 9, 5, p.A); // rivets
    }
    for (let y = 0; y <= 2; y++) v.box(0, y, 4, 7, y, 4, y % 2 ? p.D : p.P); // faulds, lame on lame
    if (p.tier >= 3) v.box(0, -1, 0, 7, -1, 4, p.mail); // mail beneath
    if (p.tier >= 4) for (const h of halves) h.box(0, 4, 5, 0, 10, 5, p.T).paint(0, 10, 5, 0, 10, 5, p.T); // engraved edges
    if (p.tier >= 5 || p.kind === 'royal') {
      // a surcoat over the plate: cloth from the chest to the knees, a device on it
      v.box(2, -2, 5, 5, 7, 5, p.T).box(3, 4, 6, 4, 6, 6, p.A).box(2, -2, 5, 5, -2, 5, p.TD);
    }
    if (p.tier >= 6 && p.kind !== 'royal') {
      v.box(2, 8, 6, 5, 9, 6, p.A).box(3, 8, 7, 4, 8, 7, p.G); // a gem over the heart, in a setting
      v.glow = ['3,8,7', '4,8,7'];
    }
    if (p.kind === 'royal') {
      v.box(-1, 10, -1, 8, 12, 4, ermine); // an ermine collar
      for (const x of [1, 6]) v.set(x, 9, 5, p.A).set(x, 8, 6, p.A); // a chain of office
      v.box(3, 7, 6, 4, 7, 6, p.A).box(3, 6, 7, 4, 6, 7, p.G);
    }
  }
  return v;
}

// Shoulders: a cloth wrap, a leather pad on a strap, a fur pelt, a crystal pad, or plate in layered
// lames with rivets (a raised rim from gold), or a king's gold edged with ermine.
function pauldrons(p, side) {
  const v = new Vox();
  for (const [ox, flip] of pairOf([[0, false], [8, true]], side)) {
    const s = frame(v, ox, flip, 4);
    if (p.kind === 'cloth' || p.kind === 'crystal') {
      s.box(-1, 5, 0, 3, 6, 3, weave(p.P)).box(-1, 5, 0, -1, 6, 3, p.T);
      if (p.kind === 'crystal') s.set(-1, 7, 1, p.T).set(-1, 8, 1, p.T).set(-1, 7, 2, p.T);
    } else if (p.kind === 'leather') {
      s.box(-1, 4, -1, 3, 6, 4, p.P).box(-1, 4, -1, -1, 4, 4, p.D).box(1, 7, -1, 2, 7, 4, p.T).set(-1, 5, 4, p.A);
    } else if (p.kind === 'fur') {
      s.box(-1, 4, -1, 3, 7, 4, pelt(p.F)).box(-1, 4, -1, 3, 4, 4, p.P);
    } else {
      s.box(-1, 6, -1, 3, 6, 4, p.L); // lames, each wider than the one above it
      s.box(-2, 5, -1, 3, 5, 4, p.P).box(-2, 4, -1, 2, 4, 4, p.D).box(-2, 3, -1, 1, 3, 4, p.P);
      s.set(-2, 5, 4, p.A).set(-2, 3, 4, p.A);
      if (p.tier >= 4) s.paint(-2, 3, -1, -2, 5, 4, p.T);
      if (p.tier >= 5) s.box(2, 7, 0, 3, 8, 3, p.P).box(2, 8, 0, 3, 8, 3, p.L); // a raised rim against a blow to the neck
      if (p.kind === 'royal') s.box(-2, 7, -1, 3, 7, 4, ermine);
    }
  }
  return v;
}

// Arms: a cloth sleeve, a laced leather bracer and glove, a fur mitten, or plate (a fanned elbow, a
// riveted vambrace and a gauntlet with a flared cuff). Worn, a piece hangs upside down: high y is
// toward the hand.
function vambraces(p, side) {
  const v = new Vox();
  for (const [ox, flip] of pairOf([[0, false], [7, true]], side)) {
    const a = frame(v, ox, flip, 4);
    if (p.kind === 'cloth' || p.kind === 'crystal') {
      tb(a, 0, 3, 0, 6, 0, 3, weave(p.P));
      a.paint(0, 2, 0, 3, 2, 3, p.T).paint(0, 5, 0, 3, 5, 3, p.T);
      if (p.kind === 'crystal') a.set(-1, 3, 1, p.T).set(-1, 4, 2, p.T);
      hand(a, 7, p.D, () => p.D, p.D);
    } else if (p.kind === 'leather' || p.kind === 'fur') {
      tb(a, 0, 3, 0, 1, 0, 3, () => p.D);
      tb(a, -1, 4, 2, 6, -1, 4, (x, y) => (y === 2 || y === 6 ? p.D : p.P)); // a bracer
      for (let y = 3; y <= 5; y++) a.set(1, y, 5, y % 2 ? p.T : p.D).set(2, y, 5, y % 2 ? p.D : p.T); // laced
      if (p.kind === 'fur') {
        tb(a, -1, 4, 6, 7, -1, 4, pelt(p.F)); // a fur cuff
        a.box(0, 8, 0, 3, 12, 2, p.P).box(-1, 9, 1, -1, 11, 2, p.P); // a mitten
      } else hand(a, 7, p.D, (x, k) => (k % 2 ? p.P : p.D), p.D);
    } else {
      tb(a, 0, 3, 0, 1, 0, 3, () => p.L); // the elbow
      a.box(-1, 0, 1, -1, 1, 2, p.P).box(-1, 0, 0, -1, 0, 3, p.D); // its fan
      tb(a, 0, 3, 2, 6, 0, 3, (x, y, z) => (z === 3 && x === 1 ? p.L : p.P)); // the vambrace
      a.set(0, 3, 4, p.A).set(3, 3, 4, p.A).set(0, 5, 4, p.A).set(3, 5, 4, p.A);
      tb(a, -1, 4, 6, 7, -1, 4, (x, y) => (y === 7 ? p.L : p.D)); // the gauntlet's cuff
      hand(a, 8, p.P, (x, k) => (k % 2 ? p.D : p.P), p.L);
      if (p.tier >= 4) a.paint(0, 2, 4, 3, 2, 4, p.T);
      if (p.kind === 'royal') tb(a, -1, 4, 7, 7, -1, 4, () => p.T);
    }
  }
  return v;
}

// Legs: trousers (cloth, leather, fur, crystal) under a belt, or plate (tassets at the waist, a cuisse
// over the thigh, a poleyn at the knee and a greave on the shin). side: 'waist', 'L' or 'R'.
function greaves(p, side) {
  const v = new Vox();
  if (side === null || side === 'waist') {
    v.box(0, 10, 0, 9, 11, 3, p.plate ? p.T : p.D); // the waist
    v.box(0, 11, 4, 9, 11, 4, p.T).box(4, 11, 5, 5, 11, 5, p.A); // a belt and its buckle
    if (p.plate) {
      for (const h of [frame(v, 0, false, 10), frame(v, 0, true, 10)]) {
        h.box(0, 8, 4, 3, 10, 4, p.P).box(0, 8, 4, 3, 8, 4, p.D).set(0, 10, 5, p.A); // a tasset
      }
    }
  }
  const legs = side === 'waist' ? [] : side === 'L' ? [frame(v, 0, false, 10)] : side === 'R' ? [frame(v, 0, true, 10)] : [frame(v, 0, false, 10), frame(v, 0, true, 10)];
  for (const h of legs) {
    if (!p.plate) {
      const cloth = p.kind === 'cloth' || p.kind === 'crystal' ? weave(p.P) : p.P;
      tb(h, 0, 3, 0, 9, 0, 3, cloth);
      h.paint(0, 0, 0, 3, 0, 3, p.D);
      if (p.kind === 'leather') h.box(1, 4, 4, 2, 5, 4, p.D); // a knee patch
      if (p.kind === 'fur') tb(h, -1, 4, 1, 2, -1, 4, pelt(p.F)); // fur wraps at the shin
      continue;
    }
    tb(h, 0, 3, 6, 9, 0, 3, (x, y, z) => (z === 3 && x === 1 ? p.L : p.P)); // the cuisse
    h.box(0, 4, 0, 3, 5, 3, p.D).box(0, 4, 4, 3, 5, 4, p.L).box(-1, 4, 2, -1, 5, 3, p.P); // the poleyn and its wing
    tb(h, 0, 3, 0, 3, 0, 3, (x, y, z) => (z === 3 && x === 1 ? p.L : p.P)); // the greave
    h.set(0, 2, 4, p.A).set(3, 2, 4, p.A);
    if (p.tier >= 4) h.paint(1, 0, 3, 2, 3, 3, p.T);
  }
  return v;
}

// Feet: a cloth shoe, a leather boot with a turned-down cuff, a fur boot, or plate sabatons in lames
// with a pointed toe.
function sabatons(p, side) {
  const v = new Vox();
  for (const [ox, flip] of pairOf([[0, false], [6, true]], side)) {
    const b = frame(v, ox, flip, 4);
    const sole = tone(p.P, 0.45);
    b.box(0, 0, -1, 3, 0, 6, sole);
    if (!p.plate) {
      const c = p.kind === 'cloth' || p.kind === 'crystal' ? weave(p.P) : p.P;
      b.box(0, 1, -1, 3, 2, 6, c).box(1, 1, 7, 2, 1, 7, c);
      const top = p.kind === 'cloth' ? 4 : 6;
      tb(b, 0, 3, 3, top, 0, 3, c);
      if (p.kind === 'leather') {
        tb(b, -1, 4, top, top, -1, 4, () => p.D); // a turned-down cuff
        b.set(1, 3, 4, p.T).set(2, 4, 4, p.T); // laces
      } else if (p.kind === 'fur') tb(b, -1, 4, 5, 6, -1, 4, pelt(p.F));
      else if (p.kind === 'cloth') b.paint(0, 3, 0, 3, 3, 3, p.T); // a wrap at the ankle
      else b.set(1, 4, 4, p.T).set(2, 5, 4, p.T);
      continue;
    }
    for (let z = 0; z <= 7; z++) b.box(0, 1, z, 3, 2, z, z % 2 ? p.D : p.P); // lames over the foot
    b.box(1, 1, 8, 2, 1, 8, p.L); // a pointed toe
    b.box(0, 1, -1, 3, 2, -1, p.D);
    tb(b, 0, 3, 3, 6, 0, 3, (x, y, z) => (z === 3 && x === 1 ? p.L : p.P));
    b.set(0, 4, 4, p.A).set(3, 4, 4, p.A);
    if (p.kind === 'royal') tb(b, 0, 3, 6, 6, 0, 3, () => p.T);
  }
  return v;
}

export const CRAFTED_BUILDERS = Object.freeze({ helm, cuirass, pauldrons, vambraces, greaves, sabatons });
