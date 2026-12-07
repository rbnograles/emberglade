import { Vox } from '../../engine/voxel.js';
import { hash2 } from '../../../core/noise.js';
import { part, WHITE } from '../../characters/animals.js';
import { limb, shade } from '../shared.js';

// The dragons, sculpted on one body and told apart by colour: the red Fire dragon of the volcano, the
// white, blue, brown and green dragons of the snow, the canyons, the sands and the pines, and over them
// the Dragon Lord, black and veined with fire, crowned and horned in gold (a palette with `crown`).
// One builder, so the five read as one family: a long S-curved neck, a horned wedge of a head with a
// jaw that drops, a deep chest on four clawed legs (the hind ones bent back like a cat's), a tail
// that tapers to a spade, and great wings of bone and membrane in two joints, so they can fold at
// rest and beat in flight (the 'wing' and 'wingtip' parts, see Enemies in characters.js).
// Faces +x and is symmetric about z = 0, like every other rig. Voxel units throughout.

// scales in staggered rows: three tones of one colour, every third scale of a row a shade darker
export const scales = (c, seed) => (x, y, z) => {
  const h = hash2(x * 7 + y * 3, z * 5 - y, seed);
  if ((((x + 2 * (y & 1) + (z & 1)) % 3) + 3) % 3 === 0 && h > 0.35) return shade(c, 0.86);
  return h < 0.33 ? shade(c, 0.94) : h < 0.66 ? c : shade(c, 1.06);
};

// the Dragon Lord's hide: cracked here and there through to the fire underneath
export const veins = (base, vein, seed) => (x, y, z) => (hash2(x * 3 + z * 7, y * 5 - z, seed + 99) > 0.93 ? vein : base(x, y, z));

// a round tube along points [x, y, r] in the middle plane, as overlapping blobs
export function tube(v, pts, color, seed) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0, r0] = pts[i], [x1, y1, r1] = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.5));
    for (let k = 0; k <= n; k++) {
      const t = k / n, r = r0 + (r1 - r0) * t;
      v.blob(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0, r * 1.05, r, r, color, 0.08, seed + i);
    }
  }
  return v;
}

// the underside of a sculpture in pale plates: the lowest two voxels of each column near the middle
export function paintBelly(v, belly, half = 2) {
  const low = new Map();
  for (const [x, y, z] of v.m.values()) {
    const k = x + ',' + z;
    if (!low.has(k) || y < low.get(k)) low.set(k, y);
  }
  for (const vox of v.m.values()) {
    const [x, y, z] = vox;
    if (z >= -half && z <= half - 1 && y <= low.get(x + ',' + z) + 1) vox[3] = x & 1 ? belly : shade(belly, 0.88);
  }
  return v;
}

// the top of the middle of a sculpture at each x: the spine
export function spineTops(v) {
  const top = new Map();
  for (const [x, y, z] of v.m.values()) if ((z === 0 || z === -1) && y > (top.get(x) ?? -Infinity)) top.set(x, y);
  return top;
}

// a line of voxels through points [x, y, z], every step sharing a face with the one before (so a
// diagonal never shows as loose dots); the last `tipLen` voxels in the tip colour; mirrored if `both`
export function path(v, pts, c, tip, tipLen = 2, both = true) {
  const cells = [];
  const push = (x, y, z) => {
    const last = cells[cells.length - 1];
    if (last && last[0] === x && last[1] === y && last[2] === z) return;
    if (last) {
      // step one axis at a time
      if (last[0] !== x && (last[1] !== y || last[2] !== z)) cells.push([x, last[1], last[2]]);
      const mid = cells[cells.length - 1];
      if (mid[1] !== y && mid[2] !== z) cells.push([mid[0], y, mid[2]]);
    }
    cells.push([x, y, z]);
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], n = Math.ceil(Math.max(...a.map((q, k) => Math.abs(b[k] - q))) * 3);
    for (let k = 0; k <= n; k++) push(...a.map((q, j) => Math.floor(q + (b[j] - q) * (k / n))));
  }
  cells.forEach(([x, y, z], i) => {
    const col = i >= cells.length - tipLen ? tip : c;
    v.set(x, y, z, col);
    if (both) v.set(x, y, -1 - z, col);
  });
  return v;
}

// a row of plates down the spine, swept back, each tipped in the accent colour
export function ridge(v, xs, P, height) {
  const top = spineTops(v);
  for (const x of xs) {
    const t = top.get(x);
    if (t === undefined) continue;
    const h = height(x);
    v.box(x, t + 1, -1, x + 1, t + 1, 0, P.spike);
    for (let j = 2; j <= h; j++) v.box(x - (j > 2 ? 1 : 0), t + j, -1, x - (j > 2 ? 1 : 0), t + j, 0, j === h ? P.spikeTip : P.spike);
  }
  return v;
}

// One wing, in two parts: the arm from the shoulder to the wrist ('wing'), and the hand beyond it
// ('wingtip', carried on the arm), so the hand can fold down at rest and lag behind the beat in flight.
// Drawn flat, as if spread: a membrane between three fingers, scalloped between their tips and
// lighter at the trailing edge, with the bones standing proud on top.
const SHOULDER = [3.5, 3], WRIST = [7.5, 12.5], TIPS = [[2.5, 27.5], [-6, 23.5], [-11.5, 16.5]], ROOT = [-7, 3];
const WING_Y = 12, FOLD = 13; // the height of the membrane, and the z where the hand begins
function wingParts(P, side, seed, at) {
  const inner = new Vox(), outer = new Vox(), zs = (z) => (side ? -1 - z : z);
  const put = (x, y, z, c) => (z < FOLD ? inner : outer).set(x, y, zs(z), c);
  const cross = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const tris = [[WRIST, TIPS[0], TIPS[1], true], [WRIST, TIPS[1], TIPS[2], true], [WRIST, TIPS[2], ROOT, true], [SHOULDER, WRIST, ROOT, false]];
  for (let x = -14; x <= 10; x++) {
    for (let z = 3; z <= 29; z++) {
      const p = [x + 0.5, z + 0.5];
      for (const [a, b, c, trailing] of tris) {
        const d1 = cross(a, b, p), d2 = cross(b, c, p), d3 = cross(c, a, p);
        if (!((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0))) continue;
        // how far in from the trailing edge b-c, and how far along it
        const ex = c[0] - b[0], ez = c[1] - b[1], len = Math.hypot(ex, ez);
        const t = Math.min(1, Math.max(0, ((p[0] - b[0]) * ex + (p[1] - b[1]) * ez) / (len * len)));
        const d = Math.abs(cross(b, c, p)) / len, sag = trailing ? 2.4 * Math.sin(Math.PI * t) : 0;
        if (d < sag) break; // the scallop between two fingertips
        const edge = trailing && d < sag + 1.2;
        put(x, WING_Y, z, edge ? P.memEdge : shade(P.mem, 0.86 + 0.12 * (z / 29) + (hash2(x, z, seed) - 0.5) * 0.08));
        break;
      }
    }
  }
  // the bones: a thick arm to the wrist, then three fingers out to the tips, each ending in a claw
  const line = (a, b, w, c) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 3);
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = Math.floor(a[0] + (b[0] - a[0]) * t), z = Math.floor(a[1] + (b[1] - a[1]) * t);
      for (let dx = 0; dx < w; dx++) for (const y of [WING_Y, WING_Y + 1]) put(x - dx, y, z, c);
    }
  };
  line(SHOULDER, WRIST, 2, P.arm);
  for (const tip of TIPS) line(WRIST, tip, 1, P.bone);
  for (const [x, z] of TIPS) put(Math.floor(x), WING_Y + 1, Math.floor(z) + 1, P.claw);
  // the thumb at the wrist, a hooked claw pointing forward
  put(8, WING_Y + 1, 11, P.arm);
  put(9, WING_Y + 2, 11, P.claw);
  put(10, WING_Y + 2, 11, P.claw);
  const sign = side ? -1 : 1;
  const arm = limb('wing', sign, [SHOULDER[0], WING_Y + 0.5, sign * SHOULDER[1]], inner);
  const hand = { ...limb('wingtip', sign, [WRIST[0], WING_Y + 0.5, sign * FOLD], outer), parent: at };
  return [arm, hand];
}

/**
 * Builds a dragon rig in one colour scheme.
 *
 * @param {object} P - Palette: scale, dark, belly, arm, bone, mem, memEdge, horn, hornTip, claw, eye, spike, spikeTip, glow.
 * @param {number} seed - Seed for the grain of the scales.
 * @returns {{ size: number, gait: string, glow: number, body: Vox, parts: object[] }} A rig for buildRigs.
 */
export function dragonRig(P, seed) {
  const lord = !!P.crown;
  const hide = (s) => (lord ? veins(scales(P.scale, s), P.vein, s) : scales(P.scale, s));
  const skin = hide(seed);
  // ---- the body: chest, barrel and hips, and the neck rising out of the chest in an S ----
  const body = new Vox()
    .blob(3, 10, 0, 5.5, 3.8, 3.6, skin, 0.1, seed)
    .blob(-1, 9.6, 0, 5, 3.4, 3.4, skin, 0.1, seed + 1)
    .blob(-5, 9.6, 0, 4.2, 3.2, 3.1, skin, 0.1, seed + 2);
  tube(body, [[6.5, 12, 2.7], [8.6, 14.4, 2.4], [9.8, 17, 2.2], [10.6, 19.6, 2], [11.6, 21.6, 1.85], [12.6, 22.6, 1.75]], skin, seed + 3);
  paintBelly(body, P.belly, 3);
  ridge(body, [12, 11, 10, 9, 8, 6, 4, 2, 0, -2, -4, -6], P, (x) => (x >= 8 ? 2 : x === 2 || x === -2 ? 4 : 3) + (lord ? 1 : 0));

  // ---- the head: a long wedge with a heavy brow, two pairs of swept horns and a jaw that drops ----
  // drawn at the old height and lifted onto the end of the neck by (HX, HY)
  const HX = 1, HY = 3;
  const head = new Vox(), jaw = new Vox(), hskin = hide(seed + 4);
  const h = { box: (x0, y0, z0, x1, y1, z1, c) => (head.box(x0 + HX, y0 + HY, z0, x1 + HX, y1 + HY, z1, c), h), set: (x, y, z, c) => (head.set(x + HX, y + HY, z, c), h) };
  h.box(11, 18, -2, 15, 22, 1, hskin); // the skull
  h.box(12, 18, -3, 14, 20, 2, hskin); // the cheeks
  h.box(16, 18, -2, 18, 20, 1, hskin).box(19, 18, -2, 20, 19, 1, hskin).box(21, 18, -1, 21, 19, 0, shade(P.scale, 0.9)); // the snout, narrowing
  h.box(16, 21, -2, 16, 22, -2, P.dark).box(16, 21, 1, 16, 22, 1, P.dark); // the brow, overhanging the eyes
  h.set(16, 20, 1, P.eye).set(16, 20, -2, P.eye).set(15, 20, 2, P.eye).set(15, 20, -3, P.eye);
  h.set(20, 19, 1, P.claw).set(20, 19, -2, P.claw); // nostrils
  for (const x of [17, 19]) h.set(x, 17, 1, WHITE).set(x, 17, -2, WHITE); // the teeth that show with the mouth shut
  h.set(20, 17, 1, WHITE).set(20, 17, -2, WHITE);
  // the great horns, from the back of the skull, sweeping back and up, two thick at the root
  path(head, [[13.5 + HX, 23 + HY, 1.5], [11 + HX, 24 + HY, 1.5], [8.5 + HX, 25.5 + HY, 2.5], [6.5 + HX, 27.5 + HY, 2.5]], P.horn, P.hornTip, 2);
  path(head, [[13.5 + HX, 22 + HY, 1.5], [10.5 + HX, 23 + HY, 2.5]], P.horn, P.horn, 0);
  // and the lesser horns behind the cheeks, swept out to the sides
  path(head, [[11.5 + HX, 20 + HY, 2.5], [9.5 + HX, 19.5 + HY, 3.5], [7.5 + HX, 19 + HY, 4.5]], P.horn, P.hornTip, 1);
  if (lord) {
    // a crown: a gold band round the top of the skull, raised in five points along each side
    h.box(11, 23, -2, 15, 23, 1, P.crown);
    for (const [x, tall] of [[11, 2], [12, 1], [13, 3], [14, 1], [15, 2]]) {
      for (let y = 24; y < 24 + tall; y++) h.set(x, y, -2, y === 23 + tall ? P.hornTip : P.crown).set(x, y, 1, y === 23 + tall ? P.hornTip : P.crown);
    }
    h.set(13, 24, -1, P.eye).set(13, 24, 0, P.eye); // and a stone of fire set in the front of it
    // the great horns run on, curling up at the ends
    path(head, [[6.5 + HX, 27.5 + HY, 2.5], [4.5 + HX, 29 + HY, 3.5], [3.5 + HX, 31 + HY, 3.5]], P.horn, P.hornTip, 2);
    // a frill of spines down the back of the cheeks
    path(head, [[12.5 + HX, 18 + HY, 2.5], [10 + HX, 17 + HY, 3.5]], P.horn, P.hornTip, 1);
    path(head, [[12 + HX, 19 + HY, 2.5], [9.5 + HX, 18 + HY, 4.5]], P.horn, P.hornTip, 1);
  } else {
    for (const x of [12, 14]) h.set(x, 23, -1, P.spike).set(x, 23, 0, P.spike); // a short crest between the horns
  }
  jaw.box(12 + HX, 16 + HY, -2, 16 + HX, 17 + HY, 1, P.belly).box(17 + HX, 16 + HY, -1, 19 + HX, 17 + HY, 0, P.belly);
  jaw.box(13 + HX, 17 + HY, -1, 17 + HX, 17 + HY, 0, lord ? P.vein : 0x8a1a1a); // the mouth, seen when it opens (the Lord's is molten)
  jaw.box(18 + HX, 17 + HY, -1, 18 + HX, 17 + HY, 0, WHITE).box(14 + HX, 15 + HY, -1, 14 + HX, 15 + HY, 0, P.spike); // a fang and a chin spike
  if (lord) {
    // a beard of gold spines under the jaw
    for (const [x, d] of [[13, 2], [15, 3], [17, 2]]) jaw.box(x + HX, 16 + HY - d, -1, x + HX, 15 + HY, 0, P.horn).set(x + HX, 16 + HY - d, -1, P.hornTip).set(x + HX, 16 + HY - d, 0, P.hornTip);
  }

  const parts = [part('head', [11.5 + HX, 19.5 + HY, 0], head), { ...part('jaw', [12 + HX, 17.5 + HY, 0], jaw), parent: 0 }];

  // ---- the legs: forelegs straight, hind legs bent back, all on clawed feet ----
  for (const side of [0, 1]) {
    const zs = (z) => (side ? -1 - z : z), sign = side ? -1 : 1;
    const box = (v, x0, y0, z0, x1, y1, z1, c) => v.box(x0, y0, Math.min(zs(z0), zs(z1)), x1, y1, Math.max(zs(z0), zs(z1)), c);
    const fore = box(new Vox(), 4, 6, 3, 6, 9, 4, skin);
    box(fore, 5, 2, 3, 6, 5, 4, P.dark);
    box(fore, 5, 0, 2, 8, 1, 5, shade(P.dark, 0.85));
    for (const z of [2, 4]) box(fore, 9, 0, z, 9, 0, z, P.claw);
    box(fore, 9, 0, 5, 9, 0, 5, P.claw);
    parts.push(limb('leg', side ? 1 : -1, [5.5, 9, sign * 3.5], fore));
    const hind = new Vox().blob(-5, 7.5, sign * 3.6, 2.6, 2.8, 1.6, skin, 0.1, seed + 5); // the thigh
    box(hind, -7, 3, 3, -6, 5, 4, P.dark);
    box(hind, -7, 0, 2, -3, 1, 5, shade(P.dark, 0.85));
    for (const z of [2, 4]) box(hind, -2, 0, z, -2, 0, z, P.claw);
    box(hind, -2, 0, 5, -2, 0, 5, P.claw);
    box(hind, -8, 4, 3, -8, 4, 4, P.claw); // the spur at the heel
    parts.push(limb('leg', side ? -1 : 1, [-5, 9, sign * 3.6], hind));
  }

  // ---- the wings ----
  for (const side of [0, 1]) parts.push(...wingParts(P, side, seed + 10 + side, parts.length));

  // ---- the tail: tapering in a long low curve to a spade ----
  const tail = tube(new Vox(), [[-8, 9.6, 2.7], [-11, 9, 2.3], [-14, 8.4, 2], [-17, 8, 1.7], [-20, 7.8, 1.4], [-23, 8, 1.15], [-26, 8.6, 0.95], [-29, 9.4, 0.8]], hide(seed + 7), seed + 7);
  paintBelly(tail, P.belly, 2);
  ridge(tail, [-9, -11, -13, -15, -17, -19, -21, -23, -25, -27], P, (x) => (x > -16 ? 3 : 2) + (lord ? 1 : 0));
  // the spade: a flat arrowhead, dark at the heart and bright at the edges
  [[-30, 1], [-31, 2], [-32, 3], [-33, 3], [-34, 2], [-35, 1]].forEach(([x, w]) => {
    tail.box(x, 9, -w, x, 9, w - 1, P.spikeTip);
    if (w > 1) tail.box(x, 9, -w + 1, x, 9, w - 2, P.spike);
  });
  tail.box(-32, 10, -1, -33, 10, 0, P.spike); // and a keel along its top
  if (lord) for (const [x, z] of [[-31, 3], [-32, 4], [-33, 4]]) tail.set(x, 9, z, P.horn).set(x, 9, -1 - z, P.horn); // the spade's edges barbed in gold
  parts.push(part('tail', [-7.5, 9.6, 0], tail));

  return { size: 0.11, gait: 'walk', glow: P.glow, body, parts };
}

// The colours. Each: scales, the dark of the legs and brow, the belly plates, the wing arm and
// finger bones, the membrane and its glowing trailing edge, horns and their tips, claws, eyes, and
// the plates down the spine; the Lord adds the fire in its cracks (vein) and its crown.
export const DRAGON_COLOURS = {
  red: { scale: 0xb52a1c, dark: 0x5e140e, belly: 0xf0b45a, arm: 0x8a2014, bone: 0x3a1410, mem: 0x6e1810, memEdge: 0xff7a2a, horn: 0x2a2220, hornTip: 0xffd05a, claw: 0x1e1614, eye: 0xffd05a, spike: 0x3a1410, spikeTip: 0xff8a2a, glow: 0x3a0c06 },
  white: { scale: 0xe4eaee, dark: 0x9aa8b4, belly: 0xf6fbff, arm: 0xc8d4dc, bone: 0xaebcc8, mem: 0xc6d4de, memEdge: 0x8fe8ff, horn: 0xdfe6ea, hornTip: 0x7ff0ff, claw: 0x5a6a78, eye: 0x7ff0ff, spike: 0xc8d6e0, spikeTip: 0x7ff0ff, glow: 0x0e2a34 },
  blue: { scale: 0x2a5cb4, dark: 0x16306a, belly: 0xa8d4f2, arm: 0x1f4890, bone: 0x122452, mem: 0x1e3f86, memEdge: 0x7fd8ff, horn: 0xe8e2d0, hornTip: 0xffffff, claw: 0x0e1a36, eye: 0xbff6ff, spike: 0x16306a, spikeTip: 0x7ff0ff, glow: 0x0a1838 },
  brown: { scale: 0x7a5232, dark: 0x4a301e, belly: 0xd9b47c, arm: 0x5e3e24, bone: 0x3a2616, mem: 0x6a4428, memEdge: 0xd89a52, horn: 0xe6d6b0, hornTip: 0xfff0c8, claw: 0x2a1c12, eye: 0xffb02e, spike: 0x4a301e, spikeTip: 0xe0a050, glow: 0x24160a },
  lord: { scale: 0x1c1b24, dark: 0x0e0d12, belly: 0xd9a53a, arm: 0x1e1a22, bone: 0xc8963a, mem: 0x4a0e0c, memEdge: 0xffb02e, horn: 0xe0b84a, hornTip: 0xfff0a8, claw: 0xf0c050, eye: 0xffe14a, spike: 0x2a2630, spikeTip: 0xffb02e, glow: 0x140806, vein: 0xff7a1a, crown: 0xe0b84a },
  green: { scale: 0x3a8a3c, dark: 0x1f4f26, belly: 0xd2de7a, arm: 0x2c6c30, bone: 0x183a1e, mem: 0x2a5e30, memEdge: 0xb8f25a, horn: 0x2e2a1e, hornTip: 0xd8ff5a, claw: 0x14200f, eye: 0xd8ff5a, spike: 0x1f4f26, spikeTip: 0xb8f25a, glow: 0x0e2a0c },
};

// creature id -> its rig. The Dragon Lord holds the Volcano's seal under the id the Fire dragon had
// ('dragon'); the Fire dragon and the four others are denizens of their countries (see DENIZEN_ROWS
// in game/mythics.js).
export const DRAGON_RIGS = {
  dragon: dragonRig(DRAGON_COLOURS.lord, 143),
  firedragon: dragonRig(DRAGON_COLOURS.red, 197),
  whitedragon: dragonRig(DRAGON_COLOURS.white, 193),
  bluedragon: dragonRig(DRAGON_COLOURS.blue, 194),
  browndragon: dragonRig(DRAGON_COLOURS.brown, 195),
  greendragon: dragonRig(DRAGON_COLOURS.green, 196),
};
