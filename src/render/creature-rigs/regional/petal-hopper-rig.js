// Petal hopper: a pink frog that sits among fallen petals and looks like one of them. A ruff of
// petals behind the head, petals laid down the back, golden eyes on top of a wide flat head, banded
// hind legs folded ready to leap, and long webbed feet. Faces +x, mirrored about z = 0.
// A common creature that comes in numbers, so it stays near 28 voxels tall and unrefined, under 12k
// triangles (every open voxel face is two triangles).
import { Vox } from '../../engine/voxel.js';
import { hash2 } from '../../../core/noise.js';
import { limb, shade } from '../shared.js';
import { paintBelly, path } from '../country/dragon-rigs.js';

const PINK = 0xe89ac0, ROSE = 0xc8608e, CREAM = 0xfff0f6, PETAL = 0xf6c0d8, RIM = 0xffe6f0;
const PLUM = 0x5a1c3c, MOUTH = 0x8a2448, TONGUE = 0xe0507a, GOLD = 0xffc83a, PUPIL = 0x160810;

// overlapping petals laid back along the hide: rows three voxels tall, each petal four long, with a
// dark seam at one end and a pale free edge at the other, every row offset from the one below
const skin = (x, y, z) => {
  const az = Math.floor(Math.abs(z + 0.5)), row = Math.floor(y / 3) + Math.floor(az / 3);
  const u = (((x + (row & 1) * 2) % 4) + 4) % 4, h = hash2(x * 7 + y * 3, az * 5 - y, 211);
  if (u === 3) return shade(PINK, 0.91);
  return u === 0 ? shade(PINK, 1.05) : h < 0.4 ? shade(PINK, 0.95) : PINK;
};
const bandX = (x, y, z) => ((x + 63) % 3 === 0 ? ROSE : skin(x, y, z));
const bandY = (x, y, z) => (y % 3 === 1 ? ROSE : skin(x, y, z));

// a limb as a row of overlapping round blobs from a to b (blob centres: the mirror of z is -z)
function rod(v, a, b, r0, r1, c, seed) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.6));
  for (let k = 0; k <= n; k++) {
    const t = k / n, r = r0 + (r1 - r0) * t;
    v.blob(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, r, r, r, c, 0.1, seed);
  }
  return v;
}
const cut = (v, drop) => {
  for (const [k, [x, y, z]] of v.m) if (drop(x, y, z)) v.m.delete(k);
  return v;
};
const has = (v, x, y, z) => v.m.has(`${x},${y},${z}`);

function headParts() {
  const head = new Vox().blob(14.7, 15.9, 0, 6.3, 4.2, 7.7, skin, 0.05, 404).blob(19.6, 15.2, 0, 3.9, 2.8, 5.6, skin, 0.05, 405);
  cut(head, (x, y) => y < 13);
  for (const vox of head.m.values()) {
    const [x, y, z] = vox;
    // the lip line round the edge, and the roof of the mouth inside it
    if (y === 13) vox[3] = has(head, x + 1, y, z) && has(head, x - 1, y, z) && has(head, x, y, z + 1) && has(head, x, y, z - 1) ? MOUTH : PLUM;
    // the round eardrum behind each eye
    const d = Math.hypot(x + 0.5 - 11.5, y + 0.5 - 17);
    if (Math.abs(z + 0.5) >= 5.5 && d <= 1.9) vox[3] = d <= 1 ? shade(ROSE, 0.78) : ROSE;
  }
  // the eyes bulge out of the top of the head: gold domes, the pupil a black bar across the outer
  // face, and the upper lid a cap of skin, dark along its front edge
  const [ex, ey, ez] = [15.4, 20.1, 4.55];
  for (const side of [0, 1]) {
    const eye = new Vox().blob(ex, ey, ez, 3, 3, 3, GOLD, 0.04, 406);
    for (const [x, y, z] of eye.m.values()) {
      const dy = y + 0.5 - ey, fx = x + 0.5 - ex, fz = z + 0.5 - ez;
      const outer = (fx > 1.2 && Math.abs(fz) < 1.6) || (fz > 1.2 && Math.abs(fx) < 1.6);
      const lid = dy - fx * 0.35 >= 1.3, c = lid ? (dy - fx * 0.35 < 2 && fx > 0 ? PLUM : skin(x, y, z)) : dy >= -0.6 && dy < 0.4 && outer ? PUPIL : GOLD;
      head.set(x, y, side ? -1 - z : z, c);
    }
  }
  // the nostrils, on the front of the snout
  for (const z of [1, -2]) {
    let x = 0;
    while (has(head, x + 1, 17, z)) x++;
    head.set(x, 17, z, PLUM);
  }
  // the ruff: seven petals fanned about the back of the head, swept back, pale at the edges
  for (const a of [-1.45, -0.95, -0.48, 0, 0.48, 0.95, 1.45]) {
    const len = a === 0 ? 8.4 : Math.abs(a) > 1.2 ? 6.3 : 7.7, r0 = 2.8;
    for (let y = 7; y <= 33; y++) for (let z = -14; z <= 13; z++) {
      const py = y + 0.5 - 16.6, pz = z + 0.5;
      const along = py * Math.cos(a) + pz * Math.sin(a) - r0, across = -py * Math.sin(a) + pz * Math.cos(a);
      if (along < 0 || along > len) continue;
      const t = along / len, hw = 0.5 + 1.9 * Math.sin(Math.PI * t ** 0.7);
      if (Math.abs(across) > hw) continue;
      const x = 9 - Math.floor(along * 0.25);
      const c = t > 0.8 || Math.abs(across) > hw - 0.9 ? RIM : t < 0.3 ? ROSE : PETAL;
      head.set(x, y, z, c);
      if (t < 0.45) head.set(x - 1, y, z, c);
    }
  }

  // the jaw: wide and flat, a pale throat pouch underneath, and a fat tongue lying in the mouth
  const jaw = new Vox().blob(15.4, 12.4, 0, 6.7, 2.4, 7.7, skin, 0.08, 407).blob(19.6, 12.4, 0, 4, 2.1, 5.6, skin, 0.08, 408);
  cut(jaw, (x, y) => y > 12);
  for (const vox of jaw.m.values()) {
    const [x, y, z] = vox;
    if (y <= 10) vox[3] = x & 1 ? CREAM : shade(CREAM, 0.92);
    if (y !== 12) continue;
    const inner = has(jaw, x + 1, y, z) && has(jaw, x - 1, y, z) && has(jaw, x, y, z + 1) && has(jaw, x, y, z - 1);
    if (inner) vox[3] = x >= 12 && x <= 19 && Math.abs(z + 0.5) < 2.5 ? (x === 19 ? ROSE : TONGUE) : MOUTH;
  }
  return [
    { ...limb('head', 0, [9, 14, 0], head), refine: false },
    { ...limb('jaw', 0, [9, 12, 0], jaw), parent: 0, refine: false },
  ];
}

// a short straight arm and a splayed four-fingered hand
function foreleg(side) {
  const zc = (z) => (side ? -z : z), zv = (z) => (side ? -1 - z : z);
  const v = new Vox().blob(7.5, 7.2, zc(6.2), 2.3, 2.4, 2.1, skin, 0.1, 501 + side);
  rod(v, [8, 6, zc(6.5)], [9.8, 1.8, zc(7.4)], 1.6, 1.2, bandY, 511 + side);
  v.blob(10.5, 0.7, zc(7.4), 1.7, 1, 1.6, skin, 0.08, 521 + side);
  for (const [x, z] of [[14, 5], [15, 7], [14, 9], [12, 10]]) {
    path(v, [[10, 0, zv(7)], [x, 0, zv(z)]], skin, PLUM, 1, false);
    path(v, [[10, 1, zv(7)], [Math.round((x + 10) / 2), 1, zv(Math.round((z + 7) / 2))]], skin, skin, 0, false);
  }
  return { ...limb('leg', side ? -1 : 1, [7.5, 8, zc(6.2)], v), refine: false };
}

// the hind leg in two parts: the thigh, folded forward along the flank, and the shin and foot,
// folded back under it, so a hop can open the knee
function hindleg(side, parent) {
  const zc = (z) => (side ? -z : z), zv = (z) => (side ? -1 - z : z), phase = side ? -1 : 1;
  const thigh = rod(new Vox(), [-7.5, 8.5, zc(6.9)], [1.2, 5, zc(9.6)], 3.3, 2.2, bandX, 601 + side);
  const shin = rod(new Vox(), [1.2, 4.4, zc(10.5)], [-10, 2.1, zc(10.9)], 1.8, 1.4, bandX, 611 + side);
  shin.blob(-10, 1.8, zc(10.9), 1.6, 1.6, 1.6, skin, 0.08, 621 + side);
  rod(shin, [-10, 0.9, zc(10.9)], [-3.5, 0.9, zc(11.2)], 1.15, 1, skin, 631 + side);
  // five long toes fanned forward, webbed between in a deeper rose
  const tips = [[2, 8], [4, 11], [4, 13], [1, 15], [-1, 16]], base = [-4, 11];
  const cross = (u, w, p) => (w[0] - u[0]) * (p[1] - u[1]) - (w[1] - u[1]) * (p[0] - u[0]);
  for (let i = 0; i < tips.length - 1; i++) {
    const a = tips[i].map((n, k) => base[k] + (n - base[k]) * 0.8), b = tips[i + 1].map((n, k) => base[k] + (n - base[k]) * 0.8);
    for (let x = base[0]; x <= 4; x++) for (let z = 6; z <= 17; z++) {
      const p = [x + 0.5, z + 0.5], d1 = cross(base, a, p), d2 = cross(a, b, p), d3 = cross(b, base, p);
      if ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)) shin.set(x, 0, zv(z), shade(ROSE, 0.92));
    }
  }
  for (const [x, z] of tips) path(shin, [[base[0], 0, zv(base[1])], [x, 0, zv(z)]], skin, PLUM, 1, false);
  return [
    { ...limb('leg', phase, [-7.5, 8.5, zc(6.9)], thigh), refine: false },
    { ...limb('hock', phase, [1.2, 4.7, zc(10.2)], shin), parent, refine: false },
  ];
}

export function buildPetalHopperRig() {
  // the mass: a hunched rump, a round barrel and a low chest, each its own blob
  const body = new Vox()
    .blob(-7, 10.3, 0, 7.5, 7, 8, skin, 0.05, 101)
    .blob(0, 10, 0, 8.5, 6.5, 8.8, skin, 0.05, 202)
    .blob(6, 10.5, 0, 6, 5.5, 7.5, skin, 0.05, 303);
  paintBelly(body, CREAM, 6);
  // petals fallen on its back, paler than the hide: each lies flat and points back, its free tip
  // standing one voxel proud
  const tops = new Map();
  for (const [x, y, z] of body.m.values()) if (y > (tops.get(x + ',' + z) ?? -1)) tops.set(x + ',' + z, y);
  const petal = (x0, z0, len, w) => {
    for (let i = 0; i < len; i++) {
      const t = (i + 0.5) / len, hw = 0.6 + w * Math.sin(Math.PI * t ** 0.8);
      for (let z = Math.floor(z0 - hw - 1); z <= Math.ceil(z0 + hw); z++) {
        const off = Math.abs(z + 0.5 - z0), x = x0 - i, top = tops.get(x + ',' + z);
        if (off > hw || top === undefined) continue;
        const c = off > hw - 1 || i === len - 1 ? RIM : t < 0.25 ? ROSE : PETAL;
        body.set(x, top + 1, z, c);
        if (t > 0.7) body.set(x, top + 2, z, c);
      }
    }
  };
  petal(4, 0, 6, 1.8);
  for (const z of [3.2, -3.2]) petal(-1, z, 6, 1.5);
  petal(-6, 0, 6, 1.8);
  for (const z of [3.5, -3.5]) petal(-10, z, 5, 1.4);

  const parts = [...headParts(), foreleg(0), foreleg(1), ...hindleg(0, 4), ...hindleg(1, 6)];
  return { size: 0.0325, gait: 'hop', glow: 0x140608, keepSurface: true, refineBody: false, body, parts };
}
