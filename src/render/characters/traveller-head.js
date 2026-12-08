import * as THREE from 'three';
import { V, geo, hash } from './hero-voxels.js';

// The traveller's head, face, hair and beard as voxels. The skull is 18 wide, 16 tall and 16 deep,
// twice as fine as the body, so eyes, brows and mouths have room for shape. x runs 0..17, y 0..15 from
// the chin up, z 0..15 with the face on z = 15. Hair lies outside that box.
const W = 18, H = 16, D = 16, F = D - 1;
const SX = 0.46 / W, SY = 0.42 / H, SZ = 0.42 / D;
const mixHex = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
const fit = (g) => g.translate(-(W - 1) / 2, -(H - 1) / 2, -(D - 1) / 2).scale(SX, SY, SZ);
const EMPTY = new THREE.BufferGeometry();

// Each eye is four cells wide and four tall, written from its top row down and from the outer corner
// in. W white, I iris, P pupil, H highlight, L lash, '.' skin.
export const EYES = {
  bright: ['LLLL', 'WHIW', 'WIPW', 'WIIW'],
  soft: ['.LL.', 'WHIW', 'WIPW', '.WW.'],
  wide: ['LLLL', 'WHIW', 'WPIW', 'WWWW'],
  narrow: ['....', 'LLLL', 'WIPW', '....'],
  sharp: ['L...', '.LLL', 'WHPW', '....'],
  sleepy: ['....', 'LLLL', 'LIPL', '.WW.'],
  closed: ['....', '.LL.', 'L..L', '....'],
};
// brow cells [x, y] for the left brow, mirrored for the right
const BROWS = {
  soft: [[3, 11], [4, 11], [5, 11], [6, 11]],
  bold: [[2, 11], [3, 11], [4, 11], [5, 11], [6, 11], [3, 12], [4, 12], [5, 12], [6, 12]],
  arched: [[2, 10], [3, 11], [4, 12], [5, 12], [6, 11]],
  stern: [[2, 12], [3, 12], [4, 11], [5, 11], [6, 10]],
};

/**
 * The head with its whole face painted in: eyes, brows, nose, mouth, ears, marks and stubble.
 * @param {object} look the character's look (colours and face choices)
 * @returns {THREE.BufferGeometry}
 */
export function headGeometry(look) {
  const { skin, hair, accent } = look, iris = look.eyes;
  const v = new V();
  const skinD = mixHex(skin, 0x4a2014, 0.2), lash = mixHex(skin, 0x160c10, 0.85);
  v.box(0, 0, 0, W - 1, H - 1, D - 1, skin).box(0, 0, 0, W - 1, 0, D - 1, skinD);
  // soften the box: the four upright corners go, and the jaw narrows a little
  for (const x of [0, W - 1]) for (const z of [0, D - 1]) for (let y = 0; y < H; y++) v.del(x, y, z);
  for (let z = 0; z < D; z++) v.del(0, 0, z).del(W - 1, 0, z);
  for (let x = 0; x < W; x++) v.del(x, 0, 0);
  const both = (x, y, c, z = F) => v.set(x, y, z, c).set(W - 1 - x, y, z, c);
  const blush = mixHex(skin, 0xe0706a, 0.2);
  both(2, 4, blush); both(3, 4, blush); both(2, 5, blush);
  // eyes
  const shape = EYES[look.eyeShape] ?? EYES.bright;
  const paint = { W: 0xf4efe6, I: iris, P: mixHex(iris, 0x000000, 0.72), H: 0xffffff, L: lash };
  shape.forEach((row, r) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    both(3 + i, 9 - r, ch === 'I' && r === 3 ? mixHex(iris, 0xffffff, 0.3) : paint[ch]);
  }));
  // brows stand a voxel proud of the face, so they shade the eyes
  const brow = mixHex(hair, skin, 0.12);
  for (const [x, y] of BROWS[look.brows] ?? []) both(x, y, brow, F + 1);
  // nose
  const nose = look.nose ?? 'button';
  if (nose === 'none') both(8, 5, skinD);
  else {
    both(8, 5, skin, F + 1);
    if (nose !== 'button') both(8, 6, skin, F + 1);
    if (nose === 'broad') both(7, 5, skin, F + 1);
    if (nose === 'pointed') both(8, 5, skin, F + 2);
  }
  // mouth
  const lip = mixHex(skin, 0x8a3038, 0.5), dark = mixHex(skin, 0x2a0e10, 0.75), mouth = look.mouth ?? 'neutral';
  if (mouth === 'smile') { both(7, 2, dark); both(8, 2, dark); both(6, 3, dark); }
  else if (mouth === 'grin') { both(7, 3, 0xf7f3ea); both(8, 3, 0xf7f3ea); both(7, 2, dark); both(8, 2, dark); both(6, 3, dark); }
  else if (mouth === 'pout') { both(8, 3, lip); both(8, 2, mixHex(lip, 0x000000, 0.25)); }
  else if (mouth === 'frown') { both(7, 3, dark); both(8, 3, dark); both(6, 2, dark); }
  else { both(7, 2, dark); both(8, 2, dark); }
  // ears
  for (const x of [-1, W]) v.box(x, 6, 6, x, 9, 8, skin).set(x, 7, 8, skinD).set(x, 8, 8, skinD);
  // stubble tints the jaw
  if (look.beard === 'stubble') {
    const shadow = mixHex(skin, hair, 0.38);
    for (const cell of [...v.m.values()]) {
      const [x, y, z, c] = cell;
      if ((c === skin || c === skinD) && ((z === F && y <= 3) || ((x <= 0 || x >= W - 1) && y <= 4 && z >= 7))) cell[3] = shadow;
    }
    both(6, 4, shadow); both(7, 4, shadow); both(8, 4, shadow);
  }
  // marks
  const mark = look.mark;
  if (mark === 'freckles') {
    const dot = mixHex(skin, 0x5a2f1a, 0.42);
    for (const [x, y] of [[2, 5], [4, 5], [3, 4], [5, 4], [7, 6]]) both(x, y, dot);
  } else if (mark === 'blush') {
    const rosy = mixHex(skin, 0xe8606e, 0.5);
    for (const [x, y] of [[1, 4], [2, 4], [3, 4], [4, 4], [2, 5], [3, 5], [2, 3], [3, 3]]) both(x, y, rosy);
  } else if (mark === 'scar') {
    const scar = mixHex(skin, 0x9a3038, 0.55);
    for (const [x, y] of [[15, 12], [14, 11], [14, 10], [13, 5], [13, 4], [12, 3]]) v.set(x, y, F, scar);
  } else if (mark === 'vitiligo') {
    const pale = mixHex(skin, 0xf8eee7, 0.65);
    v.box(1, 1, F, 4, 3, F, pale).set(5, 2, F, pale).set(2, 4, F, pale).box(12, 11, F, 15, 13, F, pale).set(11, 12, F, pale);
    v.box(0, 1, 9, 0, 4, F - 1, pale);
  } else if (mark === 'beauty') v.set(13, 3, F, mixHex(skin, 0x3b241b, 0.75));
  else if (mark === 'undereye') for (let x = 3; x <= 6; x++) both(x, 5, accent);
  else if (mark === 'paint') { for (let x = 1; x <= 6; x++) both(x, 5, accent); for (let x = 2; x <= 4; x++) both(x, 4, accent); both(8, 12, accent); both(8, 13, accent); }
  return fit(geo(v, { jitter: 0.015 }).solid);
}

// ---- hair: grey tones, tinted by the material's colour.
const HI = 0xffffff, MID = 0xd2d2d2, MID2 = 0xbdbdbd, LO = 0x8f8f8f, TIE = 0x5a5a5a;
const clampX = (x) => Math.max(0, Math.min(W - 1, x));
// A hairline that ends in pointed locks three voxels wide, each hanging to its own length.
const locks = (base, amp = 1) => (x) => base + Math.round([0, 1, 0, 2, 1, 0, 1][Math.floor((x + 1) / 3) % 7] * amp) + ((x + 1) % 3 === 1 ? 0 : 1);
const blunt = () => 12;
const curtain = (x) => Math.round(15 - Math.abs(x - 8.5) * 0.6);

// The body of the hair: a rounded mass round the skull, cut along a fringe, the sides and the back.
// vol: how thick it stands off the head; fy(x): how low the fringe hangs at column x (16 for none);
// sy and sideZ: how low and how far forward the sides come; by(x): how low the back hangs.
function mass(v, { vol = 1, fy = locks(12), sy = 7, sideZ = 9, by = locks(5) } = {}) {
  const ax = 9 + 1.7 * vol, ay = 8 + 2.5 * vol, azB = 8 + 2.1 * vol, azF = 8.9 + 1.2 * vol;
  for (let y = -12; y <= H + 6; y++) for (let z = -6; z <= D + 4; z++) for (let x = -6; x <= W + 5; x++) {
    if (x >= 0 && x < W && y < H && z >= 0 && z < D) continue;
    const dx = (x - 8.5) / ax, dy = y > 7.5 ? (y - 7.5) / ay : 0, dz = z > 7.5 ? (z - 7.5) / azF : (z - 7.5) / azB;
    if (dx ** 4 + dy ** 4 + dz ** 4 >= 1) continue;
    const low = y >= H ? -99 : z > F ? fy(clampX(x)) : z < 0 ? by(clampX(x)) : z <= sideZ ? sy : Math.max(sy, fy(x < 0 ? 0 : W - 1));
    if (y >= low) v.set(x, y, z, MID);
  }
  return shadeHair(v);
}
// Locks read by tone: neighbouring locks differ a little, tips darken, and the crown catches the light.
function shadeHair(v) {
  for (const cell of v.m.values()) {
    const [x, y, z] = cell;
    const lock = z < 0 || z > F ? Math.floor((x + 1) / 3) : Math.floor((z + 1) / 3) + 1;
    if (!v.has(x, y - 1, z) && y < H) cell[3] = LO;
    else if (!v.has(x, y + 1, z) && y >= H && z >= 4 && z <= 7 && hash(x >> 1, 6) > 0.25) cell[3] = HI;
    else cell[3] = lock % 2 ? MID : MID2;
  }
  return v;
}
// a plait hanging from (x, y, z): pairs of voxels stepping side to side, tied near the tip
function plait(v, x, y, z, n, alongX = true) {
  for (let t = 0; t < n; t++) {
    const o = t % 2, c = t === n - 2 ? TIE : t % 2 ? HI : MID;
    if (alongX) v.box(x + o - 1, y - t, z - 1, x + o + 1, y - t, z, c);
    else v.box(x, y - t, z + o - 1, x + 1, y - t, z + o + 1, c);
  }
}
// a tuft: a block of hair leaning as it rises, lit at the top
function tuft(v, x, y, z, w, n, lx = 0, lz = 0) {
  for (let k = 0; k < n; k++) {
    const s = k >= n - 1 ? 1 : 0;
    v.box(x + Math.round(k * lx) + s, y + k, z + Math.round(k * lz) + s, x + Math.round(k * lx) + w - 1 - s, y + k, z + Math.round(k * lz) + w - 1 - s, k >= n - 2 ? HI : k % 2 ? MID : MID2);
  }
}

const STYLES = {
  bald: () => {},
  short: (v) => mass(v, { vol: 0.8, fy: locks(13), sy: 9, sideZ: 8, by: locks(6) }),
  pixie: (v) => mass(v, { vol: 0.9, fy: (x) => 14 - Math.round(x / 5) + (x % 3 === 1 ? 0 : 1), sy: 10, sideZ: 10, by: locks(8) }),
  windswept: (v) => {
    const fringe = [12, 12, 13, 11, 12, 13, 13, 12, 11, 12, 13, 12, 14, 13, 12, 12, 13, 12];
    mass(v, { vol: 1.2, fy: (x) => fringe[x], sy: 6, sideZ: 10, by: locks(2, 1.5) });
    // the wind lifts the crown into tufts and throws a lock across the brow
    tuft(v, 3, 18, 8, 4, 3, 0.6, -0.4); tuft(v, 8, 18, 4, 4, 4, 0.7, -0.3); tuft(v, 12, 18, 9, 3, 3, 0.6, 0); tuft(v, 5, 18, 1, 3, 2, 0.5, -0.5); tuft(v, 13, 17, 1, 3, 3, 0.8, -0.4);
    for (let i = 0; i < 6; i++) v.box(4 + i, 15 - Math.round(i * 0.7), D + 1, 5 + i, 15 - Math.round(i * 0.7), D + 1, i < 2 ? HI : MID);
    tuft(v, W + 1, 9, 3, 2, 3, 0.5, -0.5); tuft(v, -3, 11, 5, 2, 2, -0.5, -0.5);
  },
  sideswept: (v) => {
    mass(v, { vol: 1.1, fy: (x) => Math.min(15, Math.round(8 + x * 0.45)), sy: 4, sideZ: 11, by: locks(3) });
    for (let i = 0; i < 7; i++) v.box(1 + i, 14 - Math.round(i * 0.3), D + 1, 2 + i, 15, D + 1, i % 3 ? MID : HI);
  },
  undercut: (v) => {
    mass(v, { vol: 1, fy: (x) => (x > 8 ? 16 - Math.round((x - 8) * 0.55) : 16), sy: 14, sideZ: 12, by: () => 13 });
    for (let k = 0; k < 2; k++) v.box(6 + k, 18 + k, 1, W + 1, 18 + k, 14, k ? HI : MID);
    v.box(W + 1, 13, 4, W + 2, 17, 13, MID2);
  },
  tuft: (v) => { mass(v, { vol: 0.6, fy: () => 14, sy: 11, sideZ: 7, by: locks(9) }); tuft(v, 6, 17, 7, 6, 5, 0, 0.8); },
  spiky: (v) => {
    mass(v, { vol: 0.8, fy: (x) => 13 + (x % 3 === 1 ? 0 : 1), sy: 9, sideZ: 8, by: locks(6) });
    for (let i = 0; i < 9; i++) tuft(v, 1 + (i % 3) * 6, 17, Math.floor(i / 3) * 5, 4, 4 + Math.floor(hash(i, 4) * 3), (i % 3 - 1) * 0.3, -0.45);
  },
  mohawk: (v) => {
    for (let z = -2; z <= D; z++) {
      const top = H + 5 - Math.round(Math.abs(z - 7) * 0.35);
      v.box(7, H, z, 10, top, z, (x, y) => (y >= top - 1 ? HI : (z >> 1) % 2 ? MID : MID2));
      v.del(7, top, z).del(10, top, z);
    }
    v.box(7, 6, -2, 10, H - 1, -1, MID2);
  },
  bob: (v) => mass(v, { vol: 1.3, fy: blunt, sy: 1, sideZ: 12, by: () => 0 }),
  long: (v) => mass(v, { vol: 1.2, fy: locks(12), sy: 3, sideZ: 9, by: locks(-9, 1.5) }),
  hime: (v) => {
    mass(v, { vol: 1.1, fy: blunt, sy: 2, sideZ: 12, by: () => -9 });
    for (const x of [0, 1, W - 2, W - 1]) v.box(x, 2, D, x, 11, D, x % 2 ? MID : MID2).set(x, 2, D, LO);
  },
  waves: (v) => {
    mass(v, { vol: 1.3, fy: curtain, sy: 1, sideZ: 10, by: locks(-8) });
    // swells running down and across the length
    for (let y = -7; y < 14; y++) for (let x = 0; x < W; x++) {
      const swell = Math.sin(y * 0.8 + x * 0.55);
      if (swell > 0.35) v.set(x, y, -4, swell > 0.85 ? HI : MID);
    }
    for (const x of [-3, W + 2]) for (let y = 2; y < 14; y++) for (let z = 0; z < 10; z++) if (Math.sin(y * 0.8 + z * 0.55) > 0.35) v.set(x, y, z, MID);
  },
  curls: (v) => {
    mass(v, { vol: 1.2, fy: locks(12), sy: 3, sideZ: 10, by: locks(-1) });
    for (let i = 0; i < 60; i++) {
      const a = hash(i, 5), b = hash(i, 6), side = i % 4;
      const [x, y, z] = side === 0 ? [Math.round(a * 17), 18, Math.round(b * 15)] : side === 1 ? [Math.round(a * 17), -1 + Math.round(b * 16), -3] : side === 2 ? [i % 8 < 4 ? -3 : W + 2, 3 + Math.round(a * 12), Math.round(b * 10)] : [Math.round(a * 17), 12 + Math.round(b * 3), D + 1];
      v.ball(x, y, z, 1.6, 1.6, 1.6, i % 3 === 0 ? HI : i % 3 === 1 ? MID : MID2);
    }
  },
  afro: (v) => {
    for (let y = 4; y <= 27; y++) for (let z = -8; z <= 21; z++) for (let x = -8; x <= 25; x++) {
      const inside = x >= 0 && x < W && y < H && z >= 0 && z < D, face = z > F && y < 13;
      const d = ((x - 8.5) / 12.5) ** 2 + ((y - 12) / 11) ** 2 + ((z - 6.5) / 12) ** 2;
      const h = hash(x >> 1, y >> 1, z >> 1);
      if (!inside && !face && d < 1 + (h - 0.5) * 0.2) v.set(x, y, z, h > 0.7 ? HI : h < 0.3 ? MID2 : MID);
    }
  },
  ponytail: (v) => {
    mass(v, { vol: 0.9, fy: locks(13), sy: 8, sideZ: 8, by: locks(7) });
    for (let t = 0; t < 14; t++) { const w = t > 2 && t < 11 ? 2 : 1, z = -3 - Math.min(3, Math.round(t * 0.5)); v.box(9 - w, 14 - t, z - 2, 8 + w, 14 - t, z, t === 1 ? TIE : t > 11 ? LO : t % 3 ? MID : MID2); }
  },
  bun: (v) => { mass(v, { vol: 0.9, fy: locks(13), sy: 8, sideZ: 8, by: locks(7) }); v.ball(8.5, 16, -4, 3.6, 3.6, 3.6, (x, y) => (y > 17 ? HI : y < 14 ? MID2 : MID)).box(7, 14, -2, 10, 15, -2, TIE); },
  topknot: (v) => {
    mass(v, { vol: 0.6, fy: () => 15, sy: 12, sideZ: 6, by: locks(10) });
    v.box(7, H + 1, 5, 10, H + 2, 8, TIE).ball(8.5, H + 5, 6.5, 2.8, 2.8, 2.8, (x, y) => (y > H + 5 ? HI : MID));
  },
  braids: (v) => { mass(v, { vol: 0.9, fy: curtain, sy: 6, sideZ: 9, by: locks(5) }); plait(v, 8, 6, -3, 16); },
  twinbraids: (v) => {
    mass(v, { vol: 0.9, fy: curtain, sy: 5, sideZ: 10, by: locks(4) });
    plait(v, -3, 5, 9, 13, false);
    plait(v, W + 1, 5, 9, 13, false);
  },
  locs: (v) => {
    mass(v, { vol: 0.9, fy: () => 14, sy: 12, sideZ: 9, by: () => 12 });
    const loc = (x, z, low, dx = 1, dz = 1) => { for (let y = low; y < H; y++) v.box(x, y, z, x + dx, y, z + dz, y === low ? LO : (y - low) % 4 === 2 ? MID2 : (x + z) % 3 ? MID : HI); };
    for (let x = -2; x < W; x += 3) loc(x, -3, -4 - Math.floor(hash(x, 8) * 6));
    for (const x of [-3, W + 1]) for (let z = 0; z < 10; z += 3) loc(x, z, 1 + Math.floor(hash(z, x, 9) * 3));
    for (const x of [0, 3, W - 5, W - 2]) loc(x, D, 10 + (x % 3), 1, 0);
  },
};

const T = (x) => (Math.floor((x + 1) / 2) % 2 ? MID : MID2);

const BEARDS = {
  moustache: (v) => v.box(6, 4, D, 11, 4, D, T).set(5, 3, D, T).set(12, 3, D, T),
  goatee: (v) => { BEARDS.moustache(v); v.box(7, 0, D, 10, 1, D, T).box(8, -1, D - 1, 9, -1, D, T).set(5, 2, D, T).set(12, 2, D, T); },
  full: (v) => {
    BEARDS.moustache(v);
    for (let x = 0; x < W; x++) for (let y = 0; y <= 3; y++) if (!(x >= 7 && x <= 10 && y >= 2)) v.set(x, y, D, T);
    for (const x of [-1, W]) v.box(x, 0, 6, x, 5, D, T);
    v.box(1, -1, 7, W - 2, -1, D, T).box(4, -2, 11, W - 5, -2, D, T);
  },
};

const brighten = (g) => {
  const c = g.attributes.color;
  for (let i = 0; i < c.array.length; i++) c.array[i] *= 1.5;
  return g;
};
const hairCache = new Map(), beardCache = new Map();

/**
 * Builds and caches a voxel hair mesh shared by every character that wears the style.
 *
 * How: Returns the shared `EMPTY` geometry right away when `under === 'helmet'` so no hair voxels
 * draw under a helmet. When `under === 'hat'`, trims voxels above `H + 2` so the crown fits under
 * a cosmetic hat. Caches built geometries by `${style}|${under}`.
 * Why: Hair voxels that remained at the sides and back clipped through crafted and mecha helmets.
 * Benefits:
 * - Prevents hair from poking through helmets across all hairstyles.
 * - Avoids building or storing extra voxel geometry when a character wears a helmet.
 *
 * @param {string} style - Hair style id from `STYLES`.
 * @param {''|'hat'|'helmet'} [under=''] - Headwear over the hair: `'hat'` flattens the crown, `'helmet'` hides all hair.
 * @returns {THREE.BufferGeometry} Shared voxel geometry, or `EMPTY` when hidden or bald.
 */
export function hairGeometry(style, under = '') {
  if (under === 'helmet') return EMPTY;
  const key = `${style}|${under}`;
  if (!hairCache.has(key)) {
    const v = new V();
    (STYLES[style] ?? STYLES.short)(v);
    if (under === 'hat') {
      for (const [x, y, z] of [...v.m.values()]) {
        if (y >= H + 2) v.del(x, y, z);
      }
    }
    const g = geo(v, { jitter: 0.03 }).solid;
    hairCache.set(key, g ? brighten(fit(g)) : EMPTY);
  }
  return hairCache.get(key);
}

/** A beard's mesh (moustache, goatee or full); empty for none and for stubble, which is painted on the skin. */
export function beardGeometry(beard) {
  if (!BEARDS[beard]) return EMPTY;
  if (!beardCache.has(beard)) {
    const v = new V();
    BEARDS[beard](v);
    beardCache.set(beard, brighten(fit(geo(v, { jitter: 0.03 }).solid)));
  }
  return beardCache.get(beard);
}

export const HAIR_STYLES = Object.keys(STYLES);
