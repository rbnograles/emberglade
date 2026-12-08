// The traveller as a few painted boxes: about 35 boxes that share one pixel-art skin texture,
// instead of thousands of voxels. Shells larger than the limb (hair, mantle, skirt, sleeves) and a
// few tilted hair locks give the depth. Each limb is slim above its joint and chunky below it: a
// forearm and a fist, a boot and a foot, so a bent elbow or knee reads from far off. The paint gives the detail:
// each colour is a ramp whose shadows turn toward blue-violet and whose lights turn toward yellow,
// and two tones meet in an ordered dither. A trial, on with ?painted (see characters.js).
import * as THREE from 'three';
import { C } from './hero-voxels.js';
import { EYES } from './traveller-head.js';
import { fitHips } from './stance.js';

const ANKLE = 0.19; // the ankle, this far below the middle of the leg

const SIZE = 256; // a figure's skin texture, in pixels
const SRGB = THREE.SRGBColorSpace;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const tc = new THREE.Color();
const SHADE = [0.8, 0.72, 0.84], LIGHT = [255, 246, 208];
const mixHex = (a, b, t) => tc.setHex(a, SRGB).lerp(new THREE.Color().setHex(b, SRGB), t).getHex(SRGB);
const lerp = (a, b, t) => a + (b - a) * t;
const hash = (x, y, s = 0) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };

/**
 * A colour as six tones, from deep shadow (-3) to bright light (2). Shadows turn toward violet
 * (yellow goes to peach, red to magenta) and lights toward a warm white.
 * @param {number} colour the mid tone
 * @returns {(level: number, i?: number, j?: number) => number} The tone at a level. Between two tones, pixel (i, j) dithers.
 */
export function ramp(colour) {
  const tones = [], r = (colour >> 16) & 255, g = (colour >> 8) & 255, b = colour & 255;
  for (let step = -3; step <= 2; step++) {
    // a shadow is the colour times a violet grey; a light is the colour moved toward a warm white
    const k = Math.abs(step), t = 0.24 * k;
    const tone = step < 0 ? [r * SHADE[0] ** k, g * SHADE[1] ** k, b * SHADE[2] ** k] : [lerp(r, LIGHT[0], t), lerp(g, LIGHT[1], t), lerp(b, LIGHT[2], t)];
    tones.push((Math.round(tone[0]) << 16) | (Math.round(tone[1]) << 8) | Math.round(tone[2]));
  }
  return (level, i = 0, j = 0) => {
    // half tones only, so two tones meet in a clean checker and not in stray dots
    const at = Math.max(0, Math.min(5, Math.round((level + 3) * 2) / 2)), low = Math.floor(at);
    return tones[at - low > (BAYER[(i & 3) + (j & 3) * 4] + 0.5) / 16 ? low + 1 : low];
  };
}

export class Atlas {
  constructor(size = SIZE) {
    this.size = size;
    this.data = new Uint8Array(size * size * 4);
    this.texture = new THREE.DataTexture(this.data, size, size, THREE.RGBAFormat);
    // a white block in the corner: a plain part drawn with this texture points all its vertices here
    this.texture.userData.white = [1.5 / size, 1.5 / size];
    this.texture.colorSpace = SRGB;
    this.texture.magFilter = this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.reset();
  }

  reset() {
    this.data.fill(0);
    for (let j = 0; j < 3; j++) this.data.fill(255, j * this.size * 4, (j * this.size + 3) * 4);
    this.x = 4;
    this.y = 0;
    this.row = 3;
  }

  // A w by h rectangle of the texture, a pixel clear of its neighbours.
  face(w, h) {
    const SIZE = this.size;
    if (this.x + w + 1 > SIZE) { this.x = 0; this.y += this.row + 1; this.row = 0; }
    const x0 = this.x, y0 = this.y, d = this.data;
    this.x += w + 1;
    this.row = Math.max(this.row, h);
    if (y0 + h > SIZE) throw new Error('painted skin: the texture is full');
    return {
      w, h, x: x0, y: y0,
      // c: a colour, or null for a pixel cut away
      set(i, j, c) {
        if (i < 0 || j < 0 || i >= w || j >= h) return;
        const o = ((y0 + j) * SIZE + x0 + i) * 4;
        if (c === null) { d[o + 3] = 0; return; }
        d[o] = (c >> 16) & 255; d[o + 1] = (c >> 8) & 255; d[o + 2] = c & 255; d[o + 3] = 255;
      },
      // fn(i, j): a colour, null to cut the pixel away, undefined to keep it
      fill(fn) {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = fn(i, j); if (c !== undefined) this.set(i, j, c); }
        return this;
      },
    };
  }
}
const NO_FACE = { w: 0, h: 0, set() {}, fill() { return this; } };

// Each face seen from outside: its normal, then its top left, top right, bottom left and bottom
// right corners (in half sizes), and which two of the box's pixel sizes it spans.
const FACES = {
  f: [[0, 0, 1], [-1, 1, 1], [1, 1, 1], [-1, -1, 1], [1, -1, 1], 0, 1],
  b: [[0, 0, -1], [1, 1, -1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1], 0, 1],
  r: [[1, 0, 0], [1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], 2, 1],
  l: [[-1, 0, 0], [-1, 1, -1], [-1, 1, 1], [-1, -1, -1], [-1, -1, 1], 2, 1],
  t: [[0, 1, 0], [-1, 1, -1], [1, 1, -1], [-1, 1, 1], [1, 1, 1], 0, 2],
  u: [[0, -1, 0], [-1, -1, 1], [1, -1, 1], [-1, -1, -1], [1, -1, -1], 0, 2],
};

/**
 * A box whose faces are rectangles of the skin texture.
 * @param {Atlas} atlas the skin
 * @param {number[]} px the box in pixels: wide, tall, deep
 * @param {object} [o] unit: a pixel's size; at: the centre; skip: faces left out (f b r l t u)
 * @returns {{geometry: THREE.BufferGeometry, f: object, b: object, r: object, l: object, t: object, u: object}}
 */
export function box(atlas, px, { unit = 0.03, at = [0, 0, 0], skip = '', size = null } = {}) {
  const SIZE = atlas.size;
  const half = size ? size.map((s) => s / 2) : px.map((p) => (p * unit) / 2);
  const out = { geometry: new THREE.BufferGeometry() }, pos = [], norm = [], uv = [], e = 0.02;
  for (const [name, [n, tl, tr, bl, br, a, b]] of Object.entries(FACES)) {
    if (skip.includes(name)) { out[name] = NO_FACE; continue; }
    const face = (out[name] = atlas.face(px[a], px[b]));
    const u0 = (face.x + e) / SIZE, u1 = (face.x + face.w - e) / SIZE, v0 = (face.y + e) / SIZE, v1 = (face.y + face.h - e) / SIZE;
    for (const [corner, u, v] of [[tl, u0, v0], [bl, u0, v1], [tr, u1, v0], [tr, u1, v0], [bl, u0, v1], [br, u1, v1]]) {
      pos.push(corner[0] * half[0] + at[0], corner[1] * half[1] + at[1], corner[2] * half[2] + at[2]);
      norm.push(...n);
      uv.push(u, v);
    }
  }
  out.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  out.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}
const sides = (b) => [b.f, b.r, b.b, b.l];

// Cloth: lit at the top, shaded toward the hem, darker in the folds and at the edges.
function cloth(face, R, { top = 0, bottom = -1, folds = [0], edge = 0 } = {}) {
  return face.fill((i, j) => R(Math.round(lerp(top, bottom, face.h > 1 ? j / (face.h - 1) : 0) * 2) / 2 + folds[i % folds.length]
    + (i === 0 || i === face.w - 1 ? edge : 0), i, j));
}
// A hem cut into points: column i keeps `keep(i)` rows, and its last row is a dark tip.
function hem(face, R, keep, seed = 0) {
  for (let i = 0; i < face.w; i++) {
    const n = keep(i, seed);
    for (let j = 0; j < face.h; j++) if (j >= n) face.set(i, j, null); else if (j === n - 1) face.set(i, j, R(-2, i, j));
  }
}

const BROWS = {
  soft: [[2, 4], [3, 4], [4, 4], [5, 4]],
  bold: [[2, 4], [3, 4], [4, 4], [5, 4], [3, 3], [4, 3], [5, 3]],
  arched: [[2, 4], [3, 3], [4, 3], [5, 4]],
  stern: [[2, 3], [3, 3], [4, 4], [5, 4]],
};

// The head is 16 by 14 by 14 pixels. The face: brows on row 4, eyes on rows 6 to 9, nose and cheeks
// on row 10, the mouth on rows 11 and 12.
function paintHead(b, look) {
  const S = ramp(look.skin), H = ramp(look.hair), { skin, hair, accent } = look, f = b.f;
  for (const side of sides(b)) side.fill((i, j) => S(j < 2 ? -1 : j === 2 ? -0.5 : j === 13 ? -1 : 0, i, j));
  b.t.fill((i, j) => S(-0.5, i, j));
  b.u.fill((i, j) => S(-2, i, j));
  for (const side of [b.l, b.r]) { for (let j = 6; j <= 8; j++) side.set(6, j, S(-1)); side.set(7, 7, S(-2)); }
  const both = (i, j, c) => { f.set(i, j, c); f.set(15 - i, j, c); };
  const beard = look.beard;
  if (beard === 'stubble' || beard === 'full') {
    const full = beard === 'full', tone = (i, j) => (full ? H(j === 13 ? -1 : -0.2, i, j) : mixHex(skin, hair, (i + j) % 2 ? 0.42 : 0.28));
    f.fill((i, j) => (j >= 11 || (j === 10 && (i < 3 || i > 12)) ? tone(i, j) : undefined));
    for (const side of [b.l, b.r]) side.fill((i, j) => (j >= 9 && (side === b.r ? i < 6 : i > 7) ? tone(i, j) : undefined));
    b.u.fill((i, j) => (j < 6 ? tone(i, 13) : undefined));
  }
  both(2, 10, mixHex(skin, 0xe0706a, 0.16)); both(3, 10, mixHex(skin, 0xe0706a, 0.16));
  const iris = look.eyes, tones = { W: 0xf4efe6, I: iris, P: mixHex(iris, 0x000000, 0.72), H: 0xffffff, L: mixHex(skin, 0x160c10, 0.85) };
  (EYES[look.eyeShape] ?? EYES.bright).forEach((row, r) => [...row].forEach((ch, k) => {
    if (ch !== '.') both(2 + k, 6 + r, ch === 'I' && r === 3 ? mixHex(iris, 0xffffff, 0.3) : tones[ch]);
  }));
  for (const [i, j] of BROWS[look.brows] ?? []) both(i, j, mixHex(hair, skin, 0.12));
  const nose = look.nose ?? 'button';
  if (nose !== 'none') {
    both(7, 10, S(-1));
    if (nose === 'broad') both(6, 10, S(-1));
    if (nose === 'pointed') both(7, 9, S(1));
  }
  const lip = mixHex(skin, 0x8a3038, 0.5), dark = mixHex(skin, 0x2a0e10, 0.75), mouth = look.mouth ?? 'neutral';
  if (mouth === 'smile') { both(7, 12, dark); both(6, 11, dark); }
  else if (mouth === 'grin') { both(7, 11, 0xf7f3ea); both(6, 11, dark); both(7, 12, dark); both(6, 12, dark); }
  else if (mouth === 'pout') { both(7, 11, lip); both(7, 12, mixHex(lip, 0x000000, 0.25)); }
  else if (mouth === 'frown') { both(7, 11, dark); both(6, 12, dark); }
  else both(7, 12, dark);
  if (beard === 'moustache' || beard === 'goatee' || beard === 'full') for (const i of [5, 6, 7]) both(i, 11, H(-0.3, i, 11));
  if (beard === 'goatee') { both(6, 12, H(0)); both(6, 13, H(-1)); both(7, 13, H(-1)); }
  const mark = look.mark;
  if (mark === 'freckles') for (const [i, j] of [[3, 10], [5, 10], [4, 11], [1, 10]]) both(i, j, mixHex(skin, 0x5a2f1a, 0.42));
  else if (mark === 'blush') for (const [i, j] of [[1, 10], [2, 10], [3, 10], [4, 10], [2, 11], [3, 11]]) both(i, j, mixHex(skin, 0xe8606e, 0.5));
  else if (mark === 'scar') for (const [i, j] of [[12, 3], [12, 4], [12, 5], [11, 10], [11, 11]]) f.set(i, j, mixHex(skin, 0x9a3038, 0.55));
  else if (mark === 'vitiligo') f.fill((i, j) => ((i < 4 && j > 10) || (i > 10 && j < 4) ? mixHex(skin, 0xf8eee7, 0.65) : undefined));
  else if (mark === 'beauty') f.set(12, 11, mixHex(skin, 0x3b241b, 0.75));
  else if (mark === 'undereye') for (let i = 2; i <= 5; i++) both(i, 10, accent);
  else if (mark === 'paint') { for (let i = 1; i <= 5; i++) both(i, 10, accent); for (let i = 2; i <= 4; i++) both(i, 11, accent); both(7, 1, accent); both(7, 2, accent); }
}

// f: how the fringe is cut; s and b: the rows the sides and the back hang below the top of the
// head; vol: how far the hair stands off the head; locks: the tilted pieces it has.
const STYLES = {
  windswept: { f: 'sweep', s: 7, b: 9, locks: ['tuftA', 'tuftB'] },
  sideswept: { f: 'sweep', s: 9, b: 9, locks: ['sideL'] },
  pixie: { f: 'locks', s: 6, b: 7, locks: ['tuftA'] },
  hime: { f: 'blunt', s: 14, b: 21, locks: ['sideL', 'sideR'] },
  curls: { f: 'locks', s: 10, b: 11, vol: 1.08, locks: ['tuftA', 'tuftB', 'sideL', 'sideR'] },
  afro: { f: 'blunt', s: 9, b: 10, vol: 1.16, locks: ['dome'] },
  topknot: { f: 'none', s: 5, b: 6, locks: ['bun'] },
  short: { f: 'locks', s: 6, b: 8, locks: [] },
  long: { f: 'curtain', s: 13, b: 21, locks: ['sideL', 'sideR'] },
  bob: { f: 'blunt', s: 12, b: 12, locks: [] },
  waves: { f: 'curtain', s: 14, b: 19, locks: ['sideL', 'sideR', 'tuftB'] },
  ponytail: { f: 'locks', s: 6, b: 7, locks: ['tail'] },
  bun: { f: 'locks', s: 6, b: 7, locks: ['bunBack'] },
  braids: { f: 'curtain', s: 7, b: 8, locks: ['braidL', 'braidR'] },
  twinbraids: { f: 'locks', s: 7, b: 8, locks: ['braidL', 'braidR'] },
  locs: { f: 'locks', s: 12, b: 18, locks: ['braidL', 'braidR', 'sideL', 'sideR'] },
  undercut: { f: 'sweep', s: 2, b: 3, locks: [] },
  tuft: { f: 'none', s: 4, b: 5, locks: ['tuftA'] },
  spiky: { f: 'locks', s: 5, b: 6, locks: ['spikeA', 'spikeB', 'spikeC'] },
  mohawk: { f: 'none', s: 0, b: 0, locks: ['hawk'] },
};
// px: size in pixels; at: where it sits from the head's centre; rot: its tilt; top: hidden under a
// hat; point: its lower end is cut to a point; braid: plaited, with a tie
const LOCKS = {
  crown: { px: [16, 2, 13], at: [0, 0.3, -0.015], rot: [0, 0, 0] },
  dome: { px: [12, 2, 9], at: [0, 0.36, -0.015], rot: [0, 0, 0], top: true },
  tuftA: { px: [4, 3, 4], at: [0.09, 0.345, 0.03], rot: [-0.2, 0, -0.4], top: true },
  tuftB: { px: [3, 3, 3], at: [-0.09, 0.345, -0.06], rot: [0.2, 0, 0.35], top: true },
  sideL: { px: [3, 12, 2], at: [-0.25, -0.15, 0.2], rot: [-0.06, 0, -0.1], point: true },
  sideR: { px: [3, 12, 2], at: [0.25, -0.15, 0.2], rot: [-0.06, 0, 0.1], point: true },
  tail: { px: [4, 13, 4], at: [0, -0.06, -0.34], rot: [0.35, 0, 0], point: true },
  bun: { px: [6, 5, 6], at: [0, 0.38, -0.04], rot: [0, 0.3, 0], top: true },
  bunBack: { px: [6, 6, 5], at: [0, 0.1, -0.33], rot: [0.2, 0, 0], top: true },
  braidL: { px: [3, 13, 3], at: [-0.21, -0.24, 0.22], rot: [-0.05, 0, -0.05], braid: true },
  braidR: { px: [3, 13, 3], at: [0.21, -0.24, 0.22], rot: [-0.05, 0, 0.05], braid: true },
  spikeA: { px: [4, 6, 4], at: [-0.15, 0.34, 0.05], rot: [-0.2, 0, 0.5], top: true },
  spikeB: { px: [4, 7, 4], at: [0.01, 0.37, -0.07], rot: [0.25, 0, -0.1], top: true },
  spikeC: { px: [4, 6, 4], at: [0.16, 0.34, 0.04], rot: [-0.2, 0, -0.5], top: true },
  hawk: { px: [3, 6, 15], at: [0, 0.27, -0.01], rot: [0, 0, 0], top: true },
};
// The fringe: locks that hang over the brow, each a thin box tilted off the face. [wide, tall, x, turn]
const FRINGES = {
  locks: [[6, 6, -0.15, -0.1], [6, 5, 0.01, 0.04], [6, 6, 0.16, 0.12]],
  sweep: [[11, 6, 0.07, 0.2], [6, 5, -0.16, -0.14]],
  curtain: [[8, 7, -0.14, -0.38], [8, 7, 0.14, 0.38]],
  blunt: [[8, 5, -0.12, 0], [8, 5, 0.12, 0]],
  none: [],
};
const fringe = (kind) => FRINGES[kind].map(([w, h, x, turn]) => ({ px: [w, h, 2], at: [x, 0.23 - h * 0.015, 0.245], rot: [-0.12, 0, turn], point: kind !== 'blunt' }));
const JAG = [0, 1, 0, 2, 1, 0, 1];
// how much longer column i hangs: locks three pixels wide, each to its own length
const tip = (i) => JAG[Math.floor((i + 1) / 3) % 7] + ((i + 1) % 3 === 1 ? 0 : 1);
// Hair reads as locks three pixels wide: a mid tone, a lit strand on every second lock, and a dark
// line where the next lock starts. A band of shine runs under the crown, and the tips go dark.
const strand = (i, j, n) => (i % 3 === 2 ? -1 : i % 3 === 1 && Math.floor(i / 3) % 2 === 0 ? 1 : 0)
  + (j === 3 ? 1 : j === 4 ? 0.5 : 0) + (j >= n - 1 ? -1 : j >= n - 2 ? -0.5 : 0);

// The hair shell is the head with two pixels over it, at each side and behind, and one in front:
// 20 by 27 by 17. Its rows count from the top, so row 2 is the head's first row.
function paintHair(b, look, st) {
  const H = ramp(look.hair);
  const column = (face, i, n) => {
    for (let j = 0; j < face.h; j++) face.set(i, j, j < n ? H(strand(i, j, n), i, j) : null);
  };
  const side = (i) => (st.s ? 2 + st.s + tip(i) : 0), hairline = st.f === 'none' ? Math.min(3, st.s) : 4;
  for (let i = 0; i < 20; i++) { column(b.f, i, i < 2 || i > 17 ? side(i) : hairline); column(b.b, i, st.b ? 2 + st.b + tip(i) : 0); }
  for (const face of [b.r, b.l]) for (let i = 0; i < 17; i++) {
    const k = face === b.r ? i : 16 - i; // pixels back from the face
    column(face, i, k > 13 && st.b ? 2 + st.b + tip(k) : side(k));
  }
  b.t.fill((i, j) => (st.s ? H(i === 9 || i === 10 ? -1 : strand(i + 1, 0, 99), i, j) : null));
}

function paintLock(b, look, spec) {
  const H = ramp(look.hair), tie = ramp(look.accent), { t, u } = b;
  // a pointed lock keeps fewer rows toward its edges
  const keep = (face, i) => (spec.point ? face.h - (face.w < 3 ? 2 : Math.round((Math.abs(i - (face.w - 1) / 2) / (face.w / 2)) * 2.4)) : face.h);
  for (const face of sides(b)) face.fill((i, j) => {
    if (spec.braid) return j === face.h - 3 ? tie(0, i, j) : H(((j + i) >> 1) % 2 ? -1 : 0, i, j);
    const n = keep(face, i);
    return j < n ? H(strand(i, j + 5, n + 5) + (j === 0 ? 1 : 0), i, j) : null;
  });
  t.fill((i, j) => H(strand(i + 1, 0, 99) + 1, i, j));
  u.fill((i, j) => (spec.point ? null : H(-2, i, j)));
  if (spec.px[2] > 6) for (const face of [b.l, b.r]) face.fill((i, j) => H(strand(i, j + 5, 99), i, j)); // a crest: strands along its length
}

// The torso is 16 by 16 by 10 pixels: a collar, a strap and a belt over the tunic.
function paintTorso(b, look, T, trail) {
  const S = ramp(look.skin), L = ramp(C.leather), G = ramp(C.gold);
  for (const face of sides(b)) {
    const wide = face.w === 16;
    face.fill((i, j) => T(!wide || j < 2 || i === 3 || i === 12 ? -1 : j === 2 ? -0.5 : 0, i, j));
    face.fill((i, j) => (j === 11 ? L(1, i, j) : j === 12 ? L(-1, i, j) : j > 12 ? T(-1, i, j) : undefined));
  }
  // the neck and the open collar
  for (const [i, j] of [[6, 0], [7, 0], [8, 0], [9, 0], [7, 1], [8, 1]]) b.f.set(i, j, S(-1, i, j));
  for (const [i, j] of [[5, 0], [10, 0], [6, 1], [9, 1], [7, 2], [8, 2]]) b.f.set(i, j, T(1, i, j));
  if (trail) {
    // a strap from the shoulder to the hip, studded on the front
    for (let k = 0; k < 10; k++) {
      const i = 2 + k, j = 1 + k;
      b.f.set(i, j, k % 3 === 1 ? G(0) : L(0, i, j)); b.f.set(i + 1, j, L(-1, i, j));
      b.b.set(15 - i, j, L(0, i, j)); b.b.set(14 - i, j, L(-1, i, j));
    }
  }
  for (const [i, c] of [[6, G(1)], [7, G(0)], [8, C.leatherD], [9, G(-1)]]) { b.f.set(i, 11, c); b.f.set(i, 12, i === 8 ? G(0) : c); }
  b.t.fill((i, j) => (i > 5 && i < 10 && j > 2 && j < 8 ? S(-2, i, j) : T(1, i, j)));
  b.u.fill((i, j) => T(-2, i, j));
}

// An arm is 5 by 16 by 6 pixels: sleeve to row 4, then the arm under the forearm and the fist.
function paintArm(b, look, T) {
  const S = ramp(look.skin), L = ramp(C.leather), sleeves = look.sleeves ?? 'wraps';
  const hand = sleeves === 'wraps' || sleeves === 'gloves' ? L : S;
  for (const face of sides(b)) face.fill((i, j) => {
    const edge = 0;
    if (j < 5) return T(j === 4 ? -1 : 0, i, j);
    if (j > 12) return hand((j === 15 ? -1 : 0) + edge, i, j);
    if (j === 12) return sleeves === 'bare' ? S(edge, i, j) : sleeves === 'long' ? T(-1, i, j) : ramp(C.leatherL)(edge, i, j);
    if (sleeves === 'bare') return S(edge, i, j);
    if (sleeves === 'long' || sleeves === 'gloves') return T(0, i, j);
    if (j < 7) return S(j === 5 ? -1 : 0, i, j);
    return sleeves === 'bracers' ? L((j === 9 ? 1 : 0) + edge, i, j) : j % 2 ? C.band : C.bandD;
  });
  b.t.fill((i, j) => T(1, i, j));
  b.u.fill((i, j) => hand(-2, i, j));
}

// The forearm takes the sleeve's cut: wraps, a bracer, cloth or bare skin. The fist is a glove or skin.
function paintFore(fore, fist, look, T) {
  const S = ramp(look.skin), L = ramp(C.leather), sleeves = look.sleeves ?? 'wraps';
  const hand = sleeves === 'wraps' || sleeves === 'gloves' ? L : S;
  for (const face of sides(fore)) face.fill((i, j) => {
    if (sleeves === 'bare') return S(j === 0 ? -1 : 0, i, j);
    if (sleeves === 'long' || sleeves === 'gloves') return T(j === 5 ? -1 : j === 0 ? 1 : 0, i, j);
    if (sleeves === 'bracers') return j === 0 || j === 5 ? ramp(C.leatherL)(0, i, j) : i === 3 && j === 2 ? C.gold : L(j === 3 ? -1 : 0, i, j);
    return j === 5 ? ramp(C.leatherL)(0, i, j) : j % 2 ? C.bandD : C.band;
  });
  fore.t.fill((i, j) => (sleeves === 'bare' ? S(-1, i, j) : sleeves === 'wraps' ? C.bandD : sleeves === 'bracers' ? L(-1, i, j) : T(-1, i, j)));
  for (const face of sides(fist)) face.fill((i, j) => hand(j === 0 ? 1 : j === 3 ? -1 : j === 2 && i % 2 ? -1 : 0, i, j));
  fist.t.fill((i, j) => hand(1, i, j));
  fist.u.fill((i, j) => hand(-2, i, j));
}

// The boot: a turned cuff, a strap with a buckle, and a foot with a dark sole.
function paintBoot(shin, foot, look) {
  const B = ramp(look.boots);
  for (const face of sides(shin)) face.fill((i, j) => B(j === 0 ? 2 : j === 1 ? 1 : j === 2 ? -1 : j === 4 ? -1 : 0, i, j));
  shin.f.set(3, 4, C.gold); shin.f.set(4, 4, C.goldL);
  shin.t.fill((i, j) => B(-2, i, j));
  for (const face of sides(foot)) face.fill((i, j) => B(j === 2 ? -3 : j === 0 ? 1 : 0, i, j));
  foot.t.fill((i, j) => B(j > 7 ? 2 : 1, i, j));
  foot.u.fill((i, j) => B(-3, i, j));
}

// A leg is 6 by 16 by 7 pixels: trousers to row 8, then the boot under its shell.
function paintLeg(b, look) {
  const P = ramp(look.pants), B = ramp(look.boots), L = ramp(C.leather);
  for (const face of sides(b)) face.fill((i, j) => {
    if (j < 9) return P(j < 2 ? -1 : j === 2 ? -0.5 : 0, i, j);
    if (j === 15) return B(-3, i, j);
    return B(j === 12 ? -1 : 0, i, j);
  });
  for (const [i, j] of [[2, 5], [3, 5], [2, 6], [3, 6]]) b.f.set(i, j, L(j === 6 ? -1 : 0, i, j)); // a knee patch
  b.t.fill((i, j) => P(-1, i, j));
  b.u.fill(() => mixHex(look.boots, 0x000000, 0.7));
}

/**
 * How: Replace the box figure's head, body, cloak and limbs with painted boxes, and add the shells.
 * Why: A figure of about 30 boxes costs a fraction of the voxel figure, and the paint carries the detail.
 * Benefits: Same rig, poses, armour and creator choices as the voxel traveller (dressTraveller).
 * @param {object} rig PlayerModel
 * @param {THREE.Mesh} body Base shirt
 * @param {Function} part Coloured box builder
 * @returns {Function} Apply the current look and clothing cut.
 */
export function dressPainted(rig, body, part) {
  const atlas = new Atlas();
  const head = rig.neck = rig.lookParts.skin[0];
  const hips = fitHips(rig);
  rig.lookParts.skin.splice(0, 1);
  const flat = [...Object.values(rig.hairPieces), ...rig.brows, ...Object.values(rig.beardPieces), ...Object.values(rig.markPieces).flat(), ...rig.lookParts.eyes];
  for (const mesh of flat) mesh.removeFromParent();
  const wear = (mesh, shell = false) => {
    Object.assign(mesh.material, { map: atlas.texture, alphaTest: 0.5, side: shell ? THREE.DoubleSide : THREE.FrontSide });
    mesh.material.needsUpdate = true;
    return mesh;
  };
  const piece = (parent, shell = false) => {
    const mesh = wear(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: 0xffffff })), shell);
    mesh.castShadow = true;
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  };
  const arms = [rig.armL, rig.armR].map((l) => l.children[0]), legs = [rig.legL, rig.legR].map((l) => l.children[0]);
  const cape = rig.accessoryPieces.cape[0];
  cape.position.set(0, 0.99, -0.195);
  cape.rotation.x = 0.16;
  for (const mesh of [head, body, cape, ...arms, ...legs]) wear(mesh, mesh === cape);
  // the hair turns with the head, and the skirt stays with the legs when the body turns at the waist
  const hair = piece(head, true);
  const locks = Array.from({ length: 9 }, () => piece(head));
  const hood = piece(head, true);
  const mantle = piece(body, true), skirt = piece(hips, true), roll = piece(body), pouch = piece(body);
  skirt.position.copy(body.position);
  const sleeves = arms.map((arm) => piece(arm, true)), fores = arms.map((arm) => piece(arm)), fists = arms.map((arm) => piece(arm));
  const shins = legs.map((leg) => piece(leg)), feet = rig.feet = legs.map((leg) => piece(leg));
  // each foot turns at its ankle (stance.js); the limb cut reads the matrix, so set it now
  for (const foot of feet) {
    foot.position.y = -ANKLE;
    foot.updateMatrix();
  }
  const lamp = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: atlas.texture }));
  lamp.userData.fx = true;
  body.add(lamp);
  const fitted = part(0.46, 0.5, 0.3, 0, 0, 0.75, 0);
  rig.lookParts.shirt.push(fitted);
  rig.frame.add(fitted);
  for (const boot of rig.lookParts.boots) boot.visible = false;
  // Solid joint centres cover the inside of the cut when the lower limb turns.
  const jointOf = [];
  for (const [limb, y, width, channel] of [
    [rig.armL, -0.24, 0.128, 'skin'], [rig.armR, -0.24, 0.128, 'skin'],
    [rig.legL, -0.25, 0.158, 'pants'], [rig.legR, -0.25, 0.158, 'pants'],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.y = y;
    const joint = part(width, width, width, 0, 0, 0, 0);
    if (channel === 'skin') jointOf.push(joint);
    else rig.lookParts[channel].push(joint);
    pivot.add(joint);
    limb.add(pivot);
  }
  let state = { hairOn: false, top: [], rolled: false, trail: false, hood: false, caped: false };
  rig.fitTravelGear = () => {
    const worn = (slot) => rig.armorParts[slot][0].visible;
    const plate = worn(1) || rig.wornBody, pack = rig.bag.visible || worn(3) || rig.wornBack;
    const helmet = worn(0) || !!rig.wornHelm;
    fitted.visible = !!plate;
    body.visible = !plate;
    skirt.visible = state.trail && !plate;
    rig.neckLoose = !helmet && !rig.hat;
    roll.visible = state.rolled && !pack;
    if (pack || state.caped) cape.visible = false;
    rig.crownMesh?.scale.set(state.hairOn ? 1.2 : 1, 1, state.hairOn ? 1.2 : 1);
    hair.visible = state.hairOn && !helmet;
    locks.forEach((lock, n) => { lock.visible = n < state.top.length && !helmet && !(state.top[n] && (rig.hat || state.hood)); });
    hood.visible = state.hood && !helmet;
    // the paint has its own hood and mantle: the plain boxes of the crowd figure stay hidden
    if (rig.crowd) for (const name of ['hood', 'mantle']) for (const mesh of rig.outfitPieces[name] ?? []) mesh.visible = false;
    for (const sleeve of sleeves) sleeve.visible = !plate && !worn(4);
    for (const mesh of [...fores, ...fists]) mesh.visible = !worn(4) && !worn(6);
    for (const mesh of [...shins, ...feet]) mesh.visible = !worn(2) && !worn(5);
  };
  let made = [];
  return (look, trail, paint, raw = look) => {
    for (const g of made) g.dispose();
    made = [];
    atlas.reset();
    const set = (mesh, b) => { made.push(b.geometry); mesh.geometry = b.geometry; return b; };
    const T = ramp(look.shirt), A = ramp(look.accent);
    // one of a crowd wears the tunic alone: no travel kit, mantle or pouch, unless its look asks for them
    const kit = rig.crowd ? raw.kit ?? 'none' : look.kit ?? 'traveller', geared = !!(trail && (!rig.crowd || raw.extra?.includes('mantle')));
    // its sleeves are plain cloth, or rolled up on one in three
    if (rig.crowd && !raw.sleeves) look = { ...look, sleeves: (look.skin + look.shirt) % 3 ? 'long' : 'bare' };
    for (const mesh of [head, body, cape, ...arms, ...legs]) paint(mesh, 0xffffff);

    paintHead(set(head, box(atlas, [16, 14, 14], { size: [0.46, 0.42, 0.42] })), look);
    const st = STYLES[look.style] ?? (look.style === 'bald' ? null : STYLES.short);
    // the hair's tilted pieces: the crown, the fringe, then the style's own
    const worn = st ? [...(st.s ? [LOCKS.crown] : []), ...fringe(st.f), ...st.locks.map((name) => LOCKS[name])] : [];
    state = { hairOn: !!st?.s, top: worn.map((spec) => !!spec.top), rolled: kit === 'bedroll' || kit === 'traveller', trail, hood: rig.crowd && !!raw.extra?.includes('hood'),
      // a look with a cape, a coat or a fur mantle of its own (a knight, a king) does not wear the cloak too
      caped: rig.crowd && !!raw.extra?.some((name) => /cape|coat|_mantle/.test(name)) };
    if (st) {
      const vol = st.vol ?? 1;
      paintHair(set(hair, box(atlas, [20, 27, 17], { size: [0.58, 0.81, 0.51], at: [0, 0.27 - 0.405, -0.015], skip: 'u' })), look, st);
      hair.scale.set(vol, 1 + (vol - 1) * 0.5, vol);
      worn.forEach((spec, n) => {
        const lock = locks[n];
        paintLock(set(lock, box(atlas, spec.px)), look, spec);
        lock.position.set(spec.at[0] * vol, spec.at[1], spec.at[2] * vol);
        lock.rotation.set(...spec.rot);
      });
    }

    if (state.hood) {
      // a hood over the head and the hair, open at the face
      const h = set(hood, box(atlas, [22, 21, 19], { size: [0.64, 0.61, 0.56], at: [0, 0.3 - 0.305, -0.02], skip: 'u' }));
      for (const face of sides(h)) cloth(face, A, { top: 1, bottom: -1, folds: [0, 0, -1, 0], edge: -1 });
      h.f.fill((i, j) => (i > 2 && i < 19 && j > 5 ? null : i > 1 && i < 20 && j > 4 ? A(-2, i, j) : undefined));
      h.t.fill((i, j) => A(j > 16 ? 0 : 1, i, j));
    }

    paintTorso(set(body, box(atlas, [16, 16, 10], { size: [0.5, 0.5, 0.3] })), look, T, trail && !rig.crowd);
    // the cloak's mantle on the shoulders, and the tunic's skirt below the belt
    skirt.visible = trail;
    mantle.visible = geared;
    pouch.visible = trail && !rig.crowd;
    const m = set(mantle, box(atlas, [18, 6, 12], { at: [0, 0.25 - 0.075, 0], skip: 'u' }));
    for (const face of sides(m)) { cloth(face, A, { top: 1, bottom: 0, folds: [0, 0, -1] }); hem(face, A, (i) => 4 + Math.min(2, tip(i))); }
    m.t.fill((i, j) => A(i > 4 && i < 13 && j > 2 && j < 9 ? -2 : 1, i, j));
    for (const [i, j, c] of [[4, 2, C.goldL], [5, 2, C.gold], [4, 3, C.gold], [5, 3, mixHex(C.gold, 0x402000, 0.5)]]) m.f.set(i, j, c);
    const k = set(skirt, box(atlas, [18, 6, 12], { at: [0, -0.18, 0], skip: 'tu' }));
    for (const face of sides(k)) { cloth(face, T, { top: 0, bottom: -1, folds: [0, 0, -1] }); hem(face, T, (i) => 4 + Math.min(2, tip(i + 1))); }
    const p = set(pouch, box(atlas, [4, 4, 3], { at: [0.28, -0.14, 0.09] })), L = ramp(C.leatherL);
    for (const face of [...sides(p), p.t, p.u]) face.fill((i, j) => L(j === 0 ? 1 : j === 1 ? -1 : 0, i, j));
    p.f.set(1, 2, C.gold); p.f.set(2, 2, C.gold);

    // the cloak: folds down its length, a hem in points, a gold sprig on the outward face
    const c = set(cape, box(atlas, [20, 27, 1], { size: [0.62, 0.82, 0.035], at: [0, -0.38, 0] }));
    for (const face of sides(c)) {
      cloth(face, A, { top: 0, bottom: -1, folds: [0, 0, -1, -1, 0, 1, 0] });
      face.fill((i, j) => (hash(i >> 1, j >> 2, 5) > 0.9 ? A(1, i, j) : undefined));
      hem(face, A, (i) => 24 + tip(i) - (i < 2 || i > face.w - 3 ? 2 : 0));
    }
    for (const [i, j] of [[10, 9], [10, 10], [10, 11], [10, 12], [10, 13], [10, 14], [9, 11], [8, 10], [11, 12], [12, 11], [9, 13], [8, 12]]) c.b.set(i, j, C.goldL);
    c.t.fill((i, j) => A(1, i, j));

    const a = box(atlas, [5, 16, 6], { size: [0.14, 0.48, 0.19] });
    paintArm(a, look, T);
    // below the elbow: a forearm a size larger than the arm, and a fist larger again
    const fore = box(atlas, [6, 6, 7], { at: [0, -0.095, 0], skip: 'u' }), fist = box(atlas, [7, 4, 8], { at: [0, -0.21, 0.005] });
    paintFore(fore, fist, look, T);
    const s = box(atlas, [6, 5, 8], { at: [0, 0.24 - 0.07, 0], skip: 'u' });
    for (const face of sides(s)) { face.fill((i, j) => T(j === 0 ? 1 : 0, i, j)); hem(face, T, (i) => 4 + (i % 2)); }
    s.t.fill((i, j) => T(1, i, j));
    arms.forEach((arm, n) => { set(arm, a); set(sleeves[n], s); set(fores[n], fore); set(fists[n], fist); });

    const g = box(atlas, [6, 16, 7], { size: [0.18, 0.5, 0.22] });
    paintLeg(g, look);
    // below the knee: a boot wider than the thigh, and a foot that reaches forward
    const shin = box(atlas, [8, 6, 9], { at: [0, -0.1, 0.005], skip: 'u' }), foot = box(atlas, [8, 3, 11], { at: [0, ANKLE - 0.205, 0.035] });
    paintBoot(shin, foot, look);
    legs.forEach((leg, n) => { set(leg, g); set(shins[n], shin); set(feet[n], foot); });

    // the bedroll across the shoulders and the lantern at the hip
    const r = set(roll, box(atlas, [15, 6, 6], { size: [0.46, 0.2, 0.2], at: [-0.1, 0.3, -0.25] })), W = ramp(0x9a7448);
    for (const face of [r.f, r.b, r.t, r.u]) face.fill((i, j) => (i === 3 || i === 11 ? C.leatherD : W(j === 0 || j === face.h - 1 ? -1 : j === 2 ? 1 : 0, i, j)));
    for (const face of [r.l, r.r]) face.fill((i, j) => (Math.max(Math.abs(i - 2.5), Math.abs(j - 2.5)) % 2 < 1 ? 0xc49a62 : 0x7a5a34));
    const lit = kit === 'lantern' || kit === 'traveller', n = set(lamp, box(atlas, [4, 6, 4], { at: [-0.34, -0.27, 0.05] }));
    for (const face of sides(n)) face.fill((i, j) => (j === 0 || j === 5 || i === 0 || i === 3 ? 0x3a2a1a : j === 2 ? 0xfff0b0 : 0xffc860));
    n.t.fill(() => 0x3a2a1a); n.u.fill(() => 0x3a2a1a);
    lamp.visible = lit;

    for (const joint of jointOf) paint(joint, look.sleeves === 'long' || look.sleeves === 'gloves' ? look.shirt : look.skin);
    atlas.texture.needsUpdate = true;
  };
}
