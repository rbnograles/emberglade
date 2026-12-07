import { Vox } from '../../engine/voxel.js';
import { hash2 } from '../../../core/noise.js';
import { shade } from '../shared.js';
import { THRONE } from '../../../game/story/throne.js';
import { WANDERERS } from '../../../game/creatures/mythics.js';

// The true Unmade Titan (kind 'unmade'), the boss of the finale, who sleeps on its throne in the Caldera of
// the Unmade (docs/world-lore.md). A giant in black basalt and old gold that nothing else is coloured like,
// and it was never finished: the right side is plated and trimmed, the left is half made, with plates
// missing, a forearm that is only its gold frame and a crown broken on that side, and molten gold shows
// through every seam and gap. Its burning heart (the Dragon Lord's seal held it) shows through a cage in
// its chest, ringed by twelve burning stones, one for each seal whose part it has taken back.
//
// It is jointed so it can sit: hips, then a chest that bends at the waist, a head with a jaw, arms with
// elbows and hands with fingers, thighs with knees and feet. Its seated pose is measured against the
// throne (game/throne.js): the feet stay at its origin, the shins stand straight up from them to the seat,
// the thighs lie on the seat and the forearms on the armrests. The motion (TitanMotion, below) is its own:
// Enemies.update in characters.js poses it joint by joint instead of swinging parts like other creatures.
// Faces +x and is symmetric about z = 0 where it is finished, like every other rig. Voxel units throughout.

// ---- size: what one voxel is, drawn ----
export const TILE = 0.75; // tiles per voxel at the kind's own size: coarse enough to keep it near 40k triangles
const KIND_SIZE = WANDERERS.unmade?.size ?? 8;
const SIZE = TILE / KIND_SIZE; // rig.size
const vox = (tiles) => tiles / TILE;

// ---- the skeleton, in voxels, standing; the legs are measured from the throne ----
// Joints may fall between voxels: the seated pose turns the thigh's back (an x edge, standing) into its
// underside, so what rests on the seat is exact however the heights fall.
const ANKLE_Y = 3.5;
const THIGH_BACK = 3; // the thighs reach this far behind the hip joint: what rests on the seat
const BACK = 4; // the back reaches this far behind the hips' pivot: it must clear the backrest
const CALF = Math.floor(vox(THRONE.frontGap)); // the shins and heels reach no further back than this: the seat's front
const KNEE_Y = vox(THRONE.seatHeight) + THIGH_BACK; // the thigh lies on the seat with the shin standing under it
const L_SHIN = KNEE_Y - ANKLE_Y;
const L_THIGH = Math.floor(vox(THRONE.frontGap + THRONE.seatDepth)) - BACK; // the hips sit as far back as the backrest allows
const HIP_Y = KNEE_Y + L_THIGH;
const HIP = Math.floor(HIP_Y), KNEE = Math.floor(KNEE_Y); // the voxel rows they fall in
const WAIST_Y = 32;
const SHOULDER_Y = 40;
const L_ARM = 7, L_FORE = 7;
const ELBOW_Y = SHOULDER_Y - L_ARM;
const WRIST_Y = ELBOW_Y - L_FORE;
const LEG_Z = 5, ARM_Z = 10;
const NECK = [0.7, SHOULDER_Y + 1.5];
const SKULL = [1, SHOULDER_Y + 6.5]; // the middle of the skull
const HEART = [3.3, 37]; // x and y of the heart: z = 0
const CREST = SHOULDER_Y + 8; // the crown band sits here, over the brow

// ---- colours: black basalt, old gold, and molten gold where it is unfinished ----
const P = {
  stone: 0x2a2631, stoneD: 0x221f28, stoneL: 0x34303c, seam: 0x121015,
  gold: 0x9c7428, goldHi: 0xbe9440, goldLo: 0x6a4e1c, tarnish: 0x4a4026,
  molten: 0xff6a12, hot: 0xffa432, white: 0xffe9a6, ember: 0x8c2a0e,
  eye: 0xffcf3a, eyeRim: 0xff6a12, gem: 0xffd25e, field: 0x17141b,
  glow: 0x120806,
};

const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const key = (x, y, z) => `${x},${y},${z}`;
const onSurface = (v, x, y, z) => DIRS.some(([a, b, c]) => !v.m.has(key(x + a, y + b, z + c)));

// molten gold, from deep orange to white-hot, stable by position
const molten = (seed) => (x, y, z) => {
  const h = hash2(x * 7 + y * 5, z * 3 - y, seed);
  return h < 0.45 ? P.molten : h < 0.9 ? P.hot : P.white;
};

// Basalt laid in plates like fitted stone: rows five high, staggered, eight across, with dark seams
// between them, and some lengths of seam still glowing, as if the plates were never closed up.
const plateOf = (x, y, z) => {
  const row = Math.floor(y / 4), u = x + z + (row & 1) * 3;
  return { row, col: Math.floor(u / 6), ry: y - row * 4, ru: u - Math.floor(u / 6) * 6 };
};
function basalt(seed, hot = 0.16) {
  const fire = molten(seed + 7);
  return (x, y, z) => {
    const { row, col, ry, ru } = plateOf(x, y, z);
    if (ry === 0) return hash2(col * 3 + 7, row * 5 + 1, seed) < hot ? fire(x, y, z) : P.seam;
    if (ru === 0) return hash2(col * 5 + 2, row * 3 + 11, seed + 3) < hot * 0.7 ? fire(x, y, z) : P.seam;
    const h = hash2(col * 13 + 1, row * 7 + 3, seed + 5), g = hash2(x * 5 + y * 3, z * 7 - y, seed + 9);
    const tone = h < 0.34 ? P.stone : h < 0.67 ? P.stoneD : P.stoneL;
    return g > 0.94 ? shade(tone, 1.16) : g < 0.05 ? shade(tone, 0.82) : tone;
  };
}
// old gold, worn darker in places
const goldOf = (seed) => (x, y, z) => {
  const h = hash2(x * 7 + y * 3, z * 5 - y, seed);
  return h < 0.05 ? P.tarnish : h < 0.5 ? P.gold : h < 0.88 ? shade(P.gold, 0.9) : P.goldHi;
};

// ---- sculpting helpers ----
// overlapping blobs along a polyline of [x, y, z, rx, rz]: a limb, round in y by the smaller radius
function tube(v, pts, c, seed, rough = 0.04) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.5));
    for (let k = 0; k <= n; k++) {
      const t = k / n, at = (j) => a[j] + (b[j] - a[j]) * t;
      v.blob(at(0), at(1), at(2), at(3), Math.min(at(3), at(4)), at(4), c, rough, seed + i);
    }
  }
  return v;
}
// recolour what shows of a sculpture where `test` holds
function paint(v, test, c) {
  for (const cell of v.m.values()) {
    const [x, y, z] = cell;
    if (test(x, y, z) && onSurface(v, x, y, z)) cell[3] = typeof c === 'function' ? c(x, y, z) : c;
  }
  return v;
}
function carve(v, test) {
  for (const [k, [x, y, z]] of [...v.m]) if (test(x, y, z)) v.m.delete(k);
  return v;
}
// the frontmost voxel of each row (y, z): where to lay a plate on the front of a body
function fronts(v) {
  const top = new Map();
  for (const [x, y, z] of v.m.values()) {
    const k = y + ',' + z;
    if (!top.has(k) || x > top.get(k)) top.set(k, x);
  }
  return (y, z) => top.get(y + ',' + z) ?? null;
}
// the half at z >= 0 copied over the other, so a finished part is exactly symmetric
function symmetric(v) {
  for (const [k, [, , z]] of [...v.m]) if (z < 0) v.m.delete(k);
  for (const [x, y, z, c] of [...v.m.values()]) v.set(x, y, -1 - z, c);
  return v;
}
// a limb drawn on the right (+z) side, mirrored onto the left
function flip(v) {
  const out = new Vox();
  for (const [x, y, z, c] of v.m.values()) out.set(x, y, -1 - z, c);
  return out;
}
// Plates knocked out of the surface where `region` holds: each missing plate leaves a shallow hollow,
// and the stone under it glows.
function breakPlates(v, region, share, seed) {
  const gone = [];
  for (const [k, [x, y, z]] of v.m) {
    if (!region(x, y, z) || !onSurface(v, x, y, z)) continue;
    const { row, col } = plateOf(x, y, z);
    if (hash2(col * 17 + 3, row * 11 + 5, seed) < share) gone.push(k);
  }
  for (const k of gone) v.m.delete(k);
  const fire = molten(seed + 1);
  for (const k of gone) {
    const [x, y, z] = k.split(',').map(Number);
    for (const [a, b, c] of DIRS) {
      const n = v.m.get(key(x + a, y + b, z + c));
      if (n) n[3] = fire(n[0], n[1], n[2]);
    }
  }
  return v;
}
// A line of voxels through points [x, y, z], every step sharing a face with the one before, two cells
// thick (in x and z) for the first `thick` share of its length, and the last `tipLen` in the tip colour.
function spike(v, pts, c, tip, tipLen = 1, thick = 0.5) {
  const cells = [];
  const push = (x, y, z) => {
    const last = cells[cells.length - 1];
    if (last && last[0] === x && last[1] === y && last[2] === z) return;
    if (last) {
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
    const col = i >= cells.length - tipLen ? tip : typeof c === 'function' ? c(x, y, z) : c;
    v.set(x, y, z, col);
    if (i < cells.length * thick) v.set(x - 1, y, z, col).set(x, y, z - 1, col).set(x - 1, y, z - 1, col);
  });
  return v;
}

// ---- the parts ----
function hipsPart(seed) {
  const stone = basalt(seed), gold = goldOf(seed + 1), v = new Vox();
  const low = Math.ceil(HIP_Y - THIGH_BACK); // the seat of the hips: no lower than the underside of the thighs when it sits
  v.blob(0, (low + WAIST_Y) / 2, 0, 3.7, (WAIST_Y - low) / 2 + 0.5, 7, stone, 0.02, seed); // the pelvis
  v.blob(-1.3, HIP_Y - 0.3, 0, 2.6, 3, 6, stone, 0.02, seed + 1); // the seat, back to the backrest
  v.blob(0.3, WAIST_Y - 1, 0, 3.4, 2.4, 6.3, stone, 0.02, seed + 2); // the belly up to the waist
  carve(v, (x, y) => y < low || x < -BACK);
  // a broad belt of gold with a buckle, and a plate of stone hanging in front, edged in gold
  paint(v, (x, y) => y === WAIST_Y - 3 || y === WAIST_Y - 2, gold);
  paint(v, (x, y) => y === WAIST_Y - 4, P.goldLo);
  v.box(3, WAIST_Y - 4, -2, 4, WAIST_Y - 1, 1, gold).box(5, WAIST_Y - 3, -1, 5, WAIST_Y - 2, 0, P.goldHi);
  v.set(5, WAIST_Y - 3, 0, P.white); // a coal set in the buckle
  v.box(3, low + 1, -2, 3, WAIST_Y - 5, 1, stone).box(3, low, -2, 3, low, 1, P.goldLo);
  for (const z of [-2, 1]) v.box(3, low + 1, z, 3, WAIST_Y - 5, z, P.goldLo);
  return symmetric(v);
}

// the twelve seal stones round the heart: [rows above the heart's middle, z], for one side
const SEAL_STONES = [[4, 1], [3, 3], [1, 4], [-5, 1], [-4, 3], [-2, 4]];

function chestPart(seed) {
  const stone = basalt(seed), gold = goldOf(seed + 1), v = new Vox();
  v.blob(0.3, WAIST_Y + 1.3, 0, 3.4, 2.7, 6.3, stone, 0.02, seed); // the belly
  v.blob(0.3, 37.3, 0, 4.3, 4.3, 7.7, stone, 0.02, seed + 1); // the ribs, deep and broad
  v.blob(1, SHOULDER_Y - 1, 0, 3.7, 2.7, 8.3, stone, 0.02, seed + 2); // the breast
  v.blob(-1, SHOULDER_Y, 0, 3, 2.4, 7.3, stone, 0.02, seed + 3); // the shoulders behind the neck
  v.blob(0, SHOULDER_Y - 0.3, 9, 3, 3, 3, stone, 0.02, seed + 4); // the round of the shoulder
  carve(v, (x) => x < -BACK);

  // the heart: a hollow in the breast it burns in, lit red inside, barred across by ribs of gold
  const [hx, hy] = HEART, inHollow = (x, y, z) => ((x + 0.5 - hx - 1.2) / 2.2) ** 2 + ((y + 0.5 - hy) / 2.6) ** 2 + ((z + 0.5) / 2.4) ** 2 < 1;
  const front = fronts(v);
  carve(v, inHollow);
  for (const cell of v.m.values()) {
    const [x, y, z] = cell;
    if (DIRS.some(([a, b, c]) => inHollow(x + a, y + b, z + c))) cell[3] = hash2(x + y * 3, z, seed) < 0.5 ? P.ember : P.molten;
  }
  for (let y = hy - 3; y <= hy + 2; y++) {
    const f = front(y, 1);
    if (f !== null) v.set(f, y, 1, gold(f, y, 1));
  }
  // around it a field of dark stone in a ring of gold, set with the twelve seal stones, each in a gold bezel
  const sun = new Map();
  for (let y = hy - 7; y <= hy + 7; y++) {
    for (let z = 0; z <= 7; z++) {
      const r = Math.hypot(y + 0.5 - hy, z + 0.5), f = front(y, z);
      if (r < 2.6 || r > 6.1 || f === null) continue;
      sun.set(y + ',' + z, f);
      v.set(f + 1, y, z, r > 5.4 ? gold(f, y, z) : P.field);
    }
  }
  for (const [dy, z] of SEAL_STONES) {
    const y = hy + dy, f = sun.get(y + ',' + z);
    if (f === undefined) continue;
    for (const [ay, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (sun.has(y + ay + ',' + (z + az))) v.set(sun.get(y + ay + ',' + (z + az)) + 1, y + ay, z + az, P.goldHi);
    v.set(f + 2, y, z, P.gem).set(f + 1, y, z, P.white);
  }

  // the gorget: a high collar of gold rising behind the head, open in front over the heart
  for (let y = SHOULDER_Y + 1; y <= SHOULDER_Y + 4; y++) {
    for (let x = -5; x <= 5; x++) for (let z = 0; z <= 5; z++) {
      const r = Math.hypot(x + 0.5 - 0.3, z + 0.5);
      const up = x < 3 - (y - SHOULDER_Y - 1);
      if (r >= 3.4 && r < 4.6 && up) v.set(x, y, z, y === SHOULDER_Y + 1 ? P.goldLo : gold(x, y, z));
    }
  }

  // the pauldrons: a dome of gold over each shoulder and lames under it, each edged dark, and a
  // swept-back fin rising from it
  v.blob(0, SHOULDER_Y + 1, 10.7, 4, 2.3, 3.3, gold, 0.02, seed + 5);
  for (let x = -3; x <= 3; x++) {
    v.box(x, SHOULDER_Y - 2, 9, x, SHOULDER_Y - 2, 13, Math.abs(x) === 3 ? P.goldLo : gold);
    v.box(x, SHOULDER_Y - 3, 12, x, SHOULDER_Y - 3, 14, P.goldLo);
    if (Math.abs(x) <= 2) v.box(x, SHOULDER_Y - 4, 13, x, SHOULDER_Y - 4, 14, gold).box(x, SHOULDER_Y - 5, 13, x, SHOULDER_Y - 5, 15, P.goldLo);
  }
  spike(v, [[0.5, SHOULDER_Y + 3, 11.5], [-0.5, SHOULDER_Y + 5.5, 12], [-2, SHOULDER_Y + 7.5, 12.3]], gold, P.hot, 1, 0.6);
  symmetric(v);

  // unfinished: plates missing down the left flank, the left pauldron's lowest lame never fitted, and
  // the left fin snapped off short
  breakPlates(v, (x, y, z) => z < -3 && y > WAIST_Y && y < SHOULDER_Y - 2 && x > -3, 0.55, seed + 20);
  carve(v, (x, y, z) => z < -12 && y <= SHOULDER_Y - 4 && y >= SHOULDER_Y - 5);
  for (let x = -2; x <= 2; x += 2) v.set(x, SHOULDER_Y - 4, -13, molten(seed)(x, 0, 0)); // the stubs of its rivets
  carve(v, (x, y, z) => z < -10 && y > SHOULDER_Y + 4);
  v.set(0, SHOULDER_Y + 4, -13, P.white).set(-1, SHOULDER_Y + 4, -13, P.hot);
  return v;
}

function heartPart() {
  const [hx, hy] = HEART, v = new Vox();
  v.blob(hx, hy, 0, 1.8, 2.1, 1.8, (x, y, z) => {
    const r = Math.hypot((x + 0.5 - hx) / 1.8, (y + 0.5 - hy) / 2.1, (z + 0.5) / 1.8);
    return r < 0.5 ? P.white : r < 0.85 ? P.hot : P.molten;
  }, 0, 1);
  v.box(hx - 1, hy + 2, -1, hx - 1, hy + 3, 0, P.goldHi).set(hx - 1, hy + 2, 1, P.gold).set(hx - 1, hy + 2, -2, P.gold); // its vessels, gold
  return v;
}

function headPart(seed) {
  const stone = basalt(seed, 0.08), gold = goldOf(seed + 1), v = new Vox();
  const [sx, sy] = SKULL;
  tube(v, [[NECK[0] - 0.3, SHOULDER_Y, 0, 2.9, 2.9], [NECK[0] + 0.3, sy - 3, 0, 2.7, 2.7]], stone, seed);
  v.blob(sx, sy, 0, 3.5, 3.4, 3.5, stone, 0.02, seed + 1); // the skull
  v.blob(sx - 1.4, sy + 0.3, 0, 3, 3, 3.2, stone, 0.02, seed + 2); // the back of it
  v.blob(sx + 1.4, sy - 1.7, 2.4, 1.7, 1.5, 1.4, stone, 0.02, seed + 3); // the cheekbones
  // the face: a heavy brow overhanging burning eyes, a flat nose, and a gold half-mask over the cheeks
  const front = fronts(v), ey = Math.floor(sy) - 1;
  for (let z = 0; z <= 3; z++) {
    const f = front(ey + 1, z);
    if (f !== null) v.set(f + 1, ey + 1, z, P.seam); // the brow
  }
  v.set((front(ey + 2, 0) ?? 3) + 1, ey + 2, 0, P.seam); // drawn down in a scowl over the nose
  for (const z of [1, 2]) {
    const f = front(ey, z);
    if (f !== null) v.set(f + 1, ey, z, P.eye).set(f, ey, z, P.eyeRim); // set forward under the brow, where the light finds them
  }
  const fs = front(ey, 3);
  if (fs !== null) v.set(fs, ey, 3, P.eyeRim); // the corner, seen from the side
  for (let y = ey - 2; y <= ey - 1; y++) {
    for (let z = 0; z <= 3; z++) {
      const f = front(y, z);
      if (f === null) continue;
      if (z === 0) v.set(f + 1, y, z, stone); // the nose
      else v.set(f, y, z, y === ey - 2 ? P.goldLo : gold); // the mask
    }
  }
  // the mouth: a slot of fire under the mask, with gold fangs hanging over it
  const mouthY = ey - 3;
  for (let z = 0; z <= 2; z++) {
    const f = front(mouthY, z);
    if (f !== null) v.set(f, mouthY, z, P.hot);
  }
  const fz = front(mouthY, 1);
  if (fz !== null) v.set(fz + 1, mouthY, 1, P.goldHi);
  // the crown: a band of gold over the brow, raised in points with burning tips
  const R = 3.7;
  for (let y = CREST; y <= CREST + 1; y++) {
    for (let x = -4; x <= 6; x++) for (let z = 0; z <= 5; z++) {
      const r = Math.hypot(x + 0.5 - sx, z + 0.5);
      if (r >= R - 0.9 && r < R + 0.3) v.set(x, y, z, y === CREST ? P.goldLo : gold(x, y, z));
    }
  }
  for (const [deg, tall] of [[0, 3], [45, 2], [90, 2], [135, 1], [180, 1]]) {
    const t = (deg * Math.PI) / 180, x = sx + (R - 0.5) * Math.cos(t), z = Math.max(0.5, (R - 0.5) * Math.sin(t));
    spike(v, [[x, CREST + 2, z], [x - Math.cos(t) * 0.6, CREST + 1 + tall, z]], gold, P.hot, 1, 0.5);
  }
  v.set(Math.floor(sx + R), CREST, 0, P.white); // a coal set in the band, over the brow
  symmetric(v);

  // unfinished: the crown is broken on the left, a length of the band gone and its point with it, the
  // nearer point snapped, and a shard of it hanging loose by the gap; fire runs from the left eye
  carve(v, (x, y, z) => {
    if (y < CREST) return false;
    const a = (Math.atan2(z + 0.5, x + 0.5 - sx) * 180) / Math.PI;
    return a < -105 && a > -155;
  });
  carve(v, (x, y, z) => y > CREST + 2 && z < -1 && x > sx - 1.5 && x < sx + 1.5);
  v.set(Math.floor(sx), CREST + 2, -4, P.white);
  v.set(-3, CREST + 2, -5, gold).set(-3, CREST + 3, -5, gold).set(-2, CREST + 2, -6, P.goldLo).set(-3, CREST + 4, -5, P.hot);
  for (let y = ey - 1; y >= ey - 3; y--) {
    const z = -2 - ((ey - y) >> 1), f = front(y, -1 - z);
    if (f !== null) v.set(f + (y === ey - 1 ? 0 : 1), y, z, y === ey - 1 ? P.white : P.hot);
  }
  return v;
}

function jawPart(seed) {
  const stone = basalt(seed, 0.05), gold = goldOf(seed + 1), v = new Vox();
  const [sx, sy] = SKULL, top = Math.floor(sy) - 5;
  v.blob(sx + 1.7, top - 0.8, 0, 2.3, 1.4, 2.8, stone, 0.02, seed); // the jaw
  v.box(Math.floor(sx) + 2, top - 3, -1, Math.floor(sx) + 3, top - 1, 0, stone); // a square chin
  carve(v, (x, y) => y > top);
  const front = fronts(v);
  // its top is the floor of the mouth: molten, seen when it opens
  for (const cell of v.m.values()) if (cell[1] === top && cell[0] >= Math.floor(sx)) cell[3] = cell[0] >= Math.floor(sx) + 3 ? P.white : P.molten;
  for (let y = top - 3; y <= top - 1; y++) for (let z = -1; z <= 0; z++) {
    const f = front(y, z);
    if (f !== null) v.set(f + 1, y, z, y === top - 3 ? P.goldLo : gold); // the chin guard
  }
  const f = front(top, 1);
  if (f !== null) v.set(f, top + 1, 1, P.goldHi).set(f, top + 1, -2, P.goldHi); // lower fangs
  return v;
}

function armPart(seed) {
  const stone = basalt(seed), gold = goldOf(seed + 1), v = new Vox(), z = ARM_Z;
  v.blob(0, SHOULDER_Y - 0.3, z, 2.8, 2.8, 2.8, stone, 0.02, seed);
  tube(v, [[0.2, SHOULDER_Y - 2, z + 0.2, 2.5, 2.4], [0, ELBOW_Y + 1.5, z + 0.3, 2.1, 2.1], [0, ELBOW_Y, z + 0.3, 1.9, 1.9]], stone, seed + 1);
  paint(v, (x, y) => y === ELBOW_Y + 3, gold); // an armband
  v.blob(-1.8, ELBOW_Y, z + 0.3, 1, 1.3, 1.5, gold, 0, 1); // the elbow guard
  v.set(-3, ELBOW_Y, z, P.goldLo).set(-4, ELBOW_Y - 1, z, P.hot);
  return v;
}

function forearmPart(seed) {
  const stone = basalt(seed), gold = goldOf(seed + 1), v = new Vox(), z = ARM_Z + 0.3;
  tube(v, [[0, ELBOW_Y - 0.4, z, 2, 1.9], [0.1, ELBOW_Y - 3.3, z, 2.2, 2.1], [0, WRIST_Y + 0.4, z, 1.7, 1.6]], stone, seed);
  // a vambrace of gold over the middle, flared at both ends, and a seam of fire along its outer side
  paint(v, (x, y) => y >= WRIST_Y + 1 && y <= ELBOW_Y - 2, gold);
  paint(v, (x, y, vz) => y >= WRIST_Y + 2 && y <= ELBOW_Y - 3 && vz >= ARM_Z + 2 && x === 0, P.hot);
  for (const y of [WRIST_Y + 1, ELBOW_Y - 2]) {
    for (const cell of [...v.m.values()]) if (cell[1] === y) {
      const [x, , cz] = cell, dx = x + 0.5, dz = cz + 0.5 - z, r = Math.hypot(dx, dz) || 1;
      v.set(Math.round(x + dx / r), y, Math.round(cz + dz / r), P.goldLo);
    }
  }
  return v;
}

// a hand, hanging from the wrist with the palm turned in (to -z): three long fingers half curled and a
// thumb in front, each tipped with a claw of gold. `bare`: an unfinished hand of gold rods, its last
// finger never made.
function handPart(seed, bare = false) {
  const stone = bare ? goldOf(seed + 1) : basalt(seed, 0.05), v = new Vox(), z = ARM_Z, claw = bare ? P.hot : P.goldHi;
  v.blob(0, WRIST_Y - 2, z + 0.5, 2.3, 2, 1.3, stone, 0.02, seed);
  v.box(-2, WRIST_Y - 4, z, 2, WRIST_Y - 1, z + 1, stone);
  if (!bare) v.box(-1, WRIST_Y - 3, z + 2, 1, WRIST_Y - 2, z + 2, goldOf(seed + 2)).box(-2, WRIST_Y - 4, z + 2, 2, WRIST_Y - 4, z + 2, P.goldLo); // the back of the hand plated
  // fingers: down from the knuckles, then curling in towards the palm
  [[2, 4], [0, 5], [-2, 4]].forEach(([x, len], i) => {
    const y0 = WRIST_Y - 5;
    if (bare && i === 2) {
      v.set(x, y0, z, P.goldLo).set(x, y0 - 1, z, P.white); // a stub, never finished
      return;
    }
    for (let k = 0; k < len; k++) {
      const curl = k < 2 ? 0 : k - 1, y = y0 - k + (curl > 1 ? curl - 1 : 0), c = k === len - 1 ? claw : stone;
      v.set(x, y, z - curl, c).set(x, y, z + 1 - curl, c);
    }
  });
  // the thumb, from the front of the palm, forward and in
  spike(v, [[2.5, WRIST_Y - 2, z - 0.5], [3.8, WRIST_Y - 3.5, z - 1], [3.8, WRIST_Y - 5, z - 1.5]], stone, claw, 1, 0.4);
  return v;
}

function thighPart(seed) {
  const stone = basalt(seed), gold = goldOf(seed + 1), v = new Vox(), z = LEG_Z;
  tube(v, [[0, HIP_Y + 0.7, z, 3.2, 3.3], [0.1, HIP_Y - 4, z + 0.3, 3.3, 3.2], [0.3, KNEE_Y + 2.7, z + 0.1, 2.7, 2.5], [0.1, KNEE_Y + 0.3, z, 2.3, 2.3]], stone, seed);
  carve(v, (x) => x < -THIGH_BACK);
  // tassets: two lames of gold over the front and outside of the thigh, hung from the belt
  for (const [y0, y1] of [[HIP - 2, HIP + 1], [HIP - 5, HIP - 3]]) {
    for (const cell of [...v.m.values()]) {
      const [x, y, cz] = cell;
      if (y < y0 || y > y1 || x < -1 || cz < z - 1 || !onSurface(v, x, y, cz)) continue;
      const dx = x + 0.5, dz = cz + 0.5 - z, r = Math.hypot(dx, dz) || 1;
      v.set(Math.round(x + dx / r), y, Math.round(cz + dz / r), y === y0 ? P.goldLo : gold);
    }
  }
  return v;
}

function shinPart(seed, broken = false) {
  const stone = basalt(seed), gold = goldOf(seed + 1), v = new Vox(), z = LEG_Z;
  tube(v, [[0, KNEE_Y, z, 2.3, 2.3], [-0.1, KNEE_Y - 3.3, z, 1.9, 2.4], [0.1, ANKLE_Y + 4.7, z, 1.8, 2], [0, ANKLE_Y + 0.7, z, 1.8, 1.8]], stone, seed);
  carve(v, (x) => x < -CALF); // the calf stays clear of the seat's front
  // a greave of gold down the front, keeled down the middle, and a knee guard with a short spur
  const front = fronts(v), lo = broken ? 10 : 5;
  for (let y = lo; y <= KNEE - 2; y++) for (let cz = z - 2; cz <= z + 1; cz++) {
    const f = front(y, cz);
    if (f === null) continue;
    v.set(f + 1, y, cz, y === lo ? P.goldLo : gold);
    if (cz === z - 1 || cz === z) v.set(f + 2, y, cz, y % 3 === 0 ? P.goldHi : gold);
  }
  v.blob(2, KNEE_Y, z, 1.3, 1.7, 2, gold, 0, 1);
  v.box(3, KNEE, z - 1, 3, KNEE, z, P.goldLo).set(4, KNEE - 1, z - 1, P.hot).set(4, KNEE - 1, z, P.hot);
  if (broken) paint(v, (x, y) => y >= 5 && y < lo && x > 0, molten(seed + 3)); // the greave's lower half never forged
  return v;
}

function footPart(seed) {
  const stone = basalt(seed, 0.08), gold = goldOf(seed + 1), v = new Vox(), z = LEG_Z;
  v.blob(0, ANKLE_Y, z, 1.9, 1.9, 1.9, stone, 0.02, seed); // the ankle
  v.blob(1.7, 1.6, z, 3.3, 1.7, 2.8, stone, 0.02, seed + 1); // the foot
  v.blob(-0.4, 1.7, z, 1.6, 1.7, 2.1, stone, 0.02, seed + 2); // the heel
  carve(v, (x) => x < -CALF); // kept clear of the seat's front
  // a sabaton of gold in lames over the instep
  paint(v, (x, y) => y >= 2 && x >= 1 && x <= 4, (x) => (x & 1 ? P.goldLo : gold(x, 0, 0)));
  // three heavy toes, each with a claw of gold
  for (const tz of [z - 3, z - 1, z + 1]) v.box(5, 0, tz, 5, 1, tz + 1, stone).box(6, 0, tz, 6, 0, tz + 1, P.goldHi);
  return v;
}

// ---- the rig ----
const PIVOT = {
  hips: [0, HIP_Y, 0], chest: [0, WAIST_Y, 0], heart: [HEART[0], HEART[1], 0], head: [NECK[0], NECK[1], 0], jaw: [SKULL[0] + 0.5, SKULL[1] - 5.5, 0],
  arm: [0, SHOULDER_Y, ARM_Z], fore: [0, ELBOW_Y, ARM_Z + 0.5], hand: [0, WRIST_Y, ARM_Z + 0.5],
  thigh: [0, HIP_Y, LEG_Z], shin: [0, KNEE_Y, LEG_Z], foot: [0, ANKLE_Y, LEG_Z],
};
// the index of each part in the rig: sides are [right (+z), left (-z)]
export const TITAN_PART = Object.freeze({ hips: 0, chest: 1, heart: 2, head: 3, jaw: 4, arm: [5, 8], fore: [6, 9], hand: [7, 10], thigh: [11, 14], shin: [12, 15], foot: [13, 16] });

/**
 * Builds the Unmade Titan's rig.
 *
 * @param {number} [seed=170] - Seed for the grain of its plates.
 * @returns {{ size: number, gait: string, glow: number, body: Vox, parts: object[] }} A rig for buildRigs.
 */
export function titanRig(seed = 170) {
  const chest = chestPart(seed + 10);
  const sided = (build, s) => {
    const right = build(s, false), left = build(s + 1, true);
    return [right, flip(left)];
  };
  const [armR, armL] = sided((s) => armPart(s), seed + 30);
  const [foreR, foreL] = sided((s) => forearmPart(s), seed + 32);
  const [handR, handL] = sided((s, bare) => handPart(s, bare), seed + 34);
  const [thighR, thighL] = sided((s) => thighPart(s), seed + 36);
  const [shinR, shinL] = sided((s, broken) => shinPart(s, broken), seed + 38);
  const [footR, footL] = sided((s) => footPart(s), seed + 40);
  // the left forearm was never cased in stone: only its frame of gold rods round a molten core
  carve(foreL, (x, y) => y >= WRIST_Y + 2 && y <= ELBOW_Y - 3);
  for (let y = WRIST_Y + 2; y <= ELBOW_Y - 3; y++) {
    for (const x of [-2, 1]) for (const z of [-12, -9]) foreL.set(x, y, z, y === WRIST_Y + 3 ? P.goldHi : P.gold);
    foreL.box(-1, y, -11, 0, y, -10, molten(seed)(0, y, 0));
  }

  const side = (kind, pivot, v, s, parent) => ({ kind, phase: s ? -1 : 1, pivot: s ? [pivot[0], pivot[1], -pivot[2]] : pivot, v, ...(parent !== undefined ? { parent } : {}) });
  const parts = [
    { kind: 'hips', phase: 1, pivot: PIVOT.hips, v: hipsPart(seed) },
    { kind: 'chest', phase: 1, pivot: PIVOT.chest, v: chest, parent: 0 },
    { kind: 'heart', phase: 1, pivot: PIVOT.heart, v: heartPart(), parent: 1 },
    { kind: 'head', phase: 1, pivot: PIVOT.head, v: headPart(seed + 20), parent: 1 },
    { kind: 'jaw', phase: 1, pivot: PIVOT.jaw, v: jawPart(seed + 22), parent: 3 },
  ];
  for (const [s, arm, fore, hand] of [[0, armR, foreR, handR], [1, armL, foreL, handL]]) {
    const at = parts.length;
    parts.push(side('arm', PIVOT.arm, arm, s, 1), side('forearm', PIVOT.fore, fore, s, at), side('hand', PIVOT.hand, hand, s, at + 1));
  }
  for (const [s, thigh, shin, foot] of [[0, thighR, shinR, footR], [1, thighL, shinL, footL]]) {
    const at = parts.length;
    parts.push(side('leg', PIVOT.thigh, thigh, s, 0), side('shin', PIVOT.shin, shin, s, at), side('foot', PIVOT.foot, foot, s, at + 1));
  }
  // The body proper is empty: everything hangs from the hips, so that seated the whole figure can move
  // back onto the throne while its feet stay where they stand.
  return { size: SIZE, gait: 'walk', glow: P.glow, body: new Vox(), parts };
}

// ---- the seat, measured ----
// How far the forearm's underside lies below the line of its bones (its pivots), and the front of the hand
const FOREARM_UNDER = -Math.min(...[...forearmPart(0).m.values()].map((c) => c[0]));
const GRIP = 0.35; // the hands' swing, seated: bent down over the front of the armrests, gripping them

// ---- motion ----
// A pose is a set of joint values. Legs and arms are given by their swing in the side plane, measured
// from straight down (+ forward), so a leg keeps its foot on the ground whatever the hips do: the hips
// are placed from the legs (planted) rather than the legs hung from the hips.
const SIDES = [0, 1], SIGN = [1, -1];
const KEYS = ['hx', 'hy', 'hz', 'hipX', 'hipY', 'hipZ', 'chX', 'chY', 'chZ', 'hdY', 'hdZ', 'hdX', 'jaw', 'heart', 'grip', 'look'];
const PAIRS = ['a', 'b', 'ft', 'lgX', 'ua', 'ab', 'fa', 'ftw', 'ha', 'htw'];
const neutral = () => ({
  hx: 0, hy: 0, hz: 0, hipX: 0, hipY: 0, hipZ: 0, chX: 0, chY: 0, chZ: 0.02, hdY: 0, hdZ: 0, hdX: 0, jaw: 0.07, heart: 1, grip: 0, look: 1,
  a: [0, 0], b: [0, 0], ft: [0, 0], lgX: [0, 0], ua: [0.04, 0.04], ab: [0.08, 0.08], fa: [0.22, 0.22], ftw: [0, 0], ha: [0.3, 0.3], htw: [0, 0],
});
const clone = (J) => {
  const o = {};
  for (const k of KEYS) o[k] = J[k];
  for (const k of PAIRS) o[k] = [J[k][0], J[k][1]];
  return o;
};
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (A, B, t) => {
  const o = clone(A);
  for (const k of KEYS) o[k] = lerp(A[k], B[k], t);
  for (const k of PAIRS) o[k] = [lerp(A[k][0], B[k][0], t), lerp(A[k][1], B[k][1], t)];
  return o;
};
// add w times a partial pose D (a pair may be one number for both sides)
const addTo = (J, D, w) => {
  if (!w) return J;
  for (const k in D) {
    const d = D[k];
    if (PAIRS.includes(k)) {
      const [r, l] = Array.isArray(d) ? d : [d, d];
      J[k][0] += r * w;
      J[k][1] += l * w;
    } else J[k] += d * w;
  }
  return J;
};
const pose = (D) => addTo(neutral(), D, 1);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

// a leg's hip joint, from its foot on the ground: thigh swing a, shin swing b (0 = straight down)
const legX = (a, b) => -L_SHIN * Math.sin(b) - L_THIGH * Math.sin(a);
const legY = (a, b) => ANKLE_Y + L_SHIN * Math.cos(b) + L_THIGH * Math.cos(a);

// Two joints reaching from S to W in the side plane: the swing of the upper and lower link, the elbow
// bending so the lower link folds forward.
export function reach(sx, sy, wx, wy, upper = L_ARM, lower = L_FORE) {
  const dx = wx - sx, dy = wy - sy, d = clamp(Math.hypot(dx, dy), Math.abs(upper - lower) + 1e-4, upper + lower - 1e-4);
  const dir = Math.atan2(dx, -dy);
  const alpha = Math.acos(clamp((upper * upper + d * d - lower * lower) / (2 * upper * d), -1, 1));
  const inner = Math.acos(clamp((upper * upper + lower * lower - d * d) / (2 * upper * lower), -1, 1));
  return { upper: dir - alpha, lower: dir - alpha + (Math.PI - inner), stretched: Math.hypot(dx, dy) >= upper + lower - 1e-3 };
}

// where a shoulder is, in the side plane, for a pose's hips and chest
const shoulderOf = (J) => [
  J.hx - (WAIST_Y - HIP_Y) * Math.sin(J.hipZ) - (SHOULDER_Y - WAIST_Y) * Math.sin(J.hipZ + J.chZ),
  HIP_Y + J.hy + (WAIST_Y - HIP_Y) * Math.cos(J.hipZ) + (SHOULDER_Y - WAIST_Y) * Math.cos(J.hipZ + J.chZ),
];
// Seated it sits straight, a touch forward of upright, so its back stays off the backrest's face.
const SIT_LEAN = -0.04;
// Where each forearm lies on its armrest, level: the elbow under the shoulder and forward, as far as the
// upper arm reaches down to the armrest's height, and the wrist a forearm's length on from it. [x, y, z]
// of the wrist, where the hand bends down over the armrest's front end.
const REST = (() => {
  const sx = -L_THIGH - (SHOULDER_Y - WAIST_Y) * Math.sin(SIT_LEAN), sy = KNEE_Y + (WAIST_Y - HIP_Y) + (SHOULDER_Y - WAIST_Y) * Math.cos(SIT_LEAN);
  const ey = vox(THRONE.seatHeight + THRONE.armHeight) + FOREARM_UNDER, ex = sx + Math.sqrt(Math.max(0, L_ARM * L_ARM - (sy - ey) ** 2));
  return [ex + L_FORE, ey, vox(THRONE.seatWidth / 2 + 1)];
})();

/**
 * The Titan's own measurements that the throne must agree with, in tiles, at its drawn size.
 * Seated, with its feet at its origin and facing +x (forward):
 * - knee: the knee joint's height (the shin stands straight up to it);
 * - thigh: hip joint to knee joint, lying level on the seat;
 * - seatContact: the underside of its hips and thighs, which rests on the seat;
 * - hipBack: how far behind its feet its hip joints are;
 * - backBehind: how far behind its feet its back reaches (the backrest's front face is no nearer);
 * - calfBehind: how far behind its feet its shins and heels reach below the seat (the seat's front is no nearer);
 * - armRest: where each forearm lies level along its armrest: its underside's height, its middle's distance
 *   out from the Titan's middle, and the elbow's and the wrist's distance in front of its feet (negative:
 *   behind). The hand bends down over the armrest's front end at the wrist, so the armrest ends there.
 */
export const TITAN_SEAT = Object.freeze({
  tile: TILE,
  knee: (KNEE_Y) * TILE,
  thigh: L_THIGH * TILE,
  shin: L_SHIN * TILE,
  seatContact: (KNEE_Y - THIGH_BACK) * TILE,
  hipBack: L_THIGH * TILE,
  backBehind: (L_THIGH + BACK) * TILE,
  calfBehind: CALF * TILE,
  armRest: Object.freeze({ under: THRONE.seatHeight + THRONE.armHeight, out: REST[2] * TILE, elbow: (REST[0] - L_FORE) * TILE, wrist: REST[0] * TILE }),
});

// Places the hips from the legs, and the arms that grip the armrests from the shoulders. plant: how
// much the hips follow the legs fore and aft (the feet planted side by side) rather than staying over them.
function settle(J, plant) {
  const ys = SIDES.map((s) => legY(J.a[s], J.b[s]));
  J.hy += Math.max(...ys) - HIP_Y;
  J.hx += plant * (legX(J.a[0], J.b[0]) + legX(J.a[1], J.b[1])) / 2;
  if (J.grip > 0) {
    const [sx, sy] = shoulderOf(J), [wx, wy, wz] = REST, g = smooth(J.grip);
    const { upper, lower } = reach(sx, sy, wx, wy);
    const out = Math.atan2(wz - ARM_Z, Math.hypot(wx - sx, wy - sy));
    for (const s of SIDES) {
      J.ua[s] = lerp(J.ua[s], upper, g);
      J.fa[s] = lerp(J.fa[s], lower, g);
      J.ab[s] = lerp(J.ab[s], out, g);
      J.ha[s] = lerp(J.ha[s], GRIP, g);
      J.htw[s] = lerp(J.htw[s], (SIGN[s] * Math.PI) / 2, g);
    }
  }
  return J;
}

// The seated pose: legs folded square onto the seat, sitting upright against the backrest, the head
// bowed in sleep and the hands gripping the ends of the armrests.
const SEATED = pose({ a: Math.PI / 2, b: 0, chZ: SIT_LEAN, hdZ: -0.42, hdX: 0.04, jaw: 0.02, heart: 0, grip: 1, look: -1 });

// The rise from the throne, as key poses along `rise` (0..1): it stirs, takes hold of the armrests and
// leans out over its knees, heaves its hips off the seat, comes up on its legs, and straightens.
const RISE_KEYS = [
  [0, SEATED],
  [0.14, pose({ a: Math.PI / 2, b: 0, chZ: SIT_LEAN, hdZ: -0.1, jaw: 0.3, grip: 1, look: -1 })],
  [0.36, pose({ a: 1.42, b: -0.18, hipZ: -0.4, chZ: -0.24, hdZ: -0.05, jaw: 0.18, grip: 1, look: -0.6 })],
  [0.6, pose({ a: 0.86, b: -0.34, hipZ: -0.42, chZ: -0.2, hdZ: 0.05, jaw: 0.12, ua: 0.35, fa: 0.7, ab: 0.2, grip: 0, look: -0.2 })],
  [0.84, pose({ a: 0.18, b: -0.08, hipZ: -0.12, chZ: -0.04, hdZ: 0.08, jaw: 0.1, ua: 0.1, fa: 0.4, look: 0.6 })],
  [1, pose({ chZ: 0.02, look: 1 })],
];
// Catmull-Rom through the key poses, so the rise flows through each one instead of stopping at it
function riseTarget(r) {
  const n = RISE_KEYS.length;
  let i = 0;
  while (i < n - 2 && r > RISE_KEYS[i + 1][0]) i++;
  const [r0, P1] = RISE_KEYS[i], [r1, P2] = RISE_KEYS[i + 1];
  const P0 = RISE_KEYS[Math.max(0, i - 1)][1], P3 = RISE_KEYS[Math.min(n - 1, i + 2)][1];
  const t = clamp((r - r0) / (r1 - r0), 0, 1), t2 = t * t, t3 = t2 * t;
  const cr = (p0, p1, p2, p3) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  const o = neutral();
  for (const k of KEYS) o[k] = cr(P0[k], P1[k], P2[k], P3[k]);
  for (const k of PAIRS) o[k] = SIDES.map((s) => cr(P0[k][s], P1[k][s], P2[k][s], P3[k][s]));
  o.grip = clamp(o.grip, 0, 1);
  return o;
}

// Wind-ups, by skill: the coil it gathers itself into while e.windup counts down, and the blow it
// releases into. Unknown skills fall back on their look, then on the slam. Arms and legs are added to
// whatever it was doing (walking, standing), as swings in radians.
const MOVES = {
  slam: {
    coil: { chZ: 0.26, hipZ: 0.04, hdZ: 0.22, ua: 2.75, ab: 0.12, fa: 3.45, ha: 3.2, a: 0.2, b: -0.22, jaw: 0.3 },
    blow: { chZ: -0.5, hipZ: -0.22, hdZ: -0.12, ua: 0.85, ab: 0.05, fa: 1.05, ha: 1.2, a: 0.48, b: -0.42, jaw: 0.65 },
  },
  charge: {
    coil: { chY: 0.38, chZ: -0.22, hipY: 0.1, hdZ: -0.05, hdY: -0.3, ua: [-0.75, 0.6], fa: [-0.3, 0.95], a: [0.3, 0.42], b: [-0.36, -0.42], jaw: 0.2 },
    blow: { chY: -0.34, chZ: -0.46, hipY: -0.12, ua: [1.65, -0.5], fa: [1.55, -0.2], ab: [0.25, 0.1], a: [0.48, 0.2], b: [-0.4, -0.3], jaw: 0.55 },
  },
  nova: {
    coil: { chZ: -0.32, hipZ: -0.06, hdZ: -0.28, ua: 1.15, ab: -0.55, fa: 2.45, ha: 2.6, a: 0.36, b: -0.36, jaw: 0.1 },
    blow: { chZ: 0.32, hdZ: 0.38, ua: 0.3, ab: 1.45, fa: 0.55, ha: 0.6, a: 0.12, b: -0.1, jaw: 0.95 },
  },
  cataclysm: {
    coil: { chZ: 0.16, chY: 0.14, hdZ: 0.32, ua: [3.0, 1.45], fa: [3.05, 1.55], ab: [0.05, 0.1], ha: [3.05, 1.6], a: 0.12, b: -0.12, jaw: 0.4 },
    blow: { chZ: -0.38, chY: -0.16, hdZ: -0.1, ua: [0.95, 0.15], fa: [1.05, 0.4], ha: [1.1, 0.5], a: 0.34, b: -0.32, jaw: 0.7 },
  },
  roar: {
    coil: { chZ: -0.2, hdZ: -0.3, ua: 0.25, fa: 0.9, a: 0.18, b: -0.18, jaw: 0.1 },
    blow: { chZ: 0.36, hdZ: 0.48, ua: 0.25, ab: 0.95, fa: 0.6, jaw: 1.05, a: 0.06, b: -0.06 },
  },
  swipe: { blow: { chY: -0.3, chZ: -0.16, ua: [1.5, -0.2], fa: [1.75, 0], ab: [0.3, 0], hdY: -0.1, jaw: 0.35 } },
};
// the true Titan's own (game/bossfight.js): its gaze sweeps from one side to the other; its hunger
// reaches wide with the jaw hung open, drawing you in, then slams; its voice is a roar; and the seals
// are called down with both hands raised, then flung out as its heart bursts
MOVES.gaze = {
  coil: { chY: 0.42, hdY: 0.38, chZ: -0.08, hdZ: -0.16, ua: 0.2, fa: 0.5, jaw: 0.05 },
  blow: { chY: -0.42, hdY: -0.38, chZ: 0.04, hdZ: 0.04, ua: 0.2, fa: 0.5, jaw: 0.25 },
};
MOVES.hunger = {
  coil: { chZ: -0.26, hdZ: 0.12, ua: 1.25, ab: 0.85, fa: 1.55, ha: 1.7, a: 0.26, b: -0.26, jaw: 1.1 },
  blow: MOVES.slam.blow,
};
MOVES.voice = MOVES.roar;
MOVES.seals = {
  coil: { chZ: 0.3, hdZ: 0.36, ua: 2.6, ab: 0.65, fa: 2.75, ha: 2.9, a: 0.15, b: -0.15, jaw: 0.5 },
  blow: { chZ: -0.36, hipZ: -0.1, ua: 0.5, ab: 1.0, fa: 0.75, ha: 0.8, a: 0.42, b: -0.4, jaw: 0.95 },
};
MOVES.barrage = MOVES.cataclysm; // a ranged slot: it calls the fire down with a raised hand
MOVES.line = MOVES.charge;
export const TITAN_MOVES = MOVES;
const moveOf = (e) => {
  if (!(e.skillShow > 0) || !e.activeSkill) return 'roar'; // a wind-up with no skill shown is its rally roar
  const { id, look } = e.activeSkill;
  return MOVES[id] ? id : MOVES[look] ? look : 'slam';
};
const STRIDE = 2 * HIP_Y * TILE * Math.sin(0.3); // tiles covered by one step of its walk
const RELEASE = 0.22; // seconds: the blow starts this long before the wind-up runs out, so it lands with it
const RECOVER = 1.3; // and it takes this long to come back from it

/**
 * The Titan's motion, one per Titan on screen: it keeps what it needs from frame to frame (the stride,
 * the wind-up in progress, the joints as they ease) and gives back the pose to draw.
 *
 * update(e, dt, { time, speed, look }) reads the enemy's state: e.seated and e.rise (game/finale.js),
 * e.moving, e.windup with e.activeSkill and e.skillShow (game/game.js), e.strike and e.struck.
 * speed: how fast it is crossing the ground, tiles a second. look: where the player is, as a turn from
 * its facing and a pitch from its eyes, in radians, or null.
 */
export class TitanMotion {
  constructor() {
    this.J = null;
    this.phase = 0;
    this.walk = 0;
    this.time = 0;
    this.windup = 0;
    this.total = 1;
    this.move = 'slam';
    this.since = Infinity; // seconds since the blow was released
    this.struck = null;
    this.flinch = 0;
    this.beat = 0;
    this.lookY = 0;
    this.lookZ = 0;
    this.steps = [];
  }

  update(e, dt, { time = 0, speed = 0, look = null, kindSpeed = 1.4 } = {}) {
    const first = !this.J;
    this.time = time;
    this.steps.length = 0;
    const r = e.rise != null ? clamp(e.rise, 0, 1) : e.seated ? 0 : 1;
    const up = r >= 1;
    // ---- the walk: a long, slow stride, its pace from how fast it really goes ----
    this.walk += ((up && e.moving ? 1 : 0) - this.walk) * Math.min(1, dt * 2.5);
    const pace = up && e.moving ? clamp((Math.PI * (speed > 0.05 ? speed : kindSpeed)) / STRIDE, 1.15, 2.3) : 1.3;
    const before = this.phase;
    if (this.walk > 0.01) this.phase += pace * dt;
    for (const s of SIDES) {
      // a heel comes down where its swing is furthest forward
      const at = (p) => Math.floor((p + s * Math.PI - Math.PI / 2) / (Math.PI * 2));
      if (this.walk > 0.4 && at(this.phase) > at(before)) this.steps.push(s);
    }
    // ---- standing: breathing, a slow shift of weight, and the stride over it ----
    const t = time, breath = Math.sin(t * 1.35), sway = Math.sin(t * 0.23);
    const still = pose({ chZ: 0.02 + breath * 0.014, hy: 0, hz: sway * 0.4, hipX: sway * 0.02, chX: -sway * 0.012, ab: 0.08 + breath * 0.02, jaw: 0.07 - breath * 0.025, hdZ: Math.sin(t * 0.31) * 0.03 });
    let J = still;
    if (this.walk > 0.001) {
      const W = pose({});
      const A = 0.3, sw = [0, 0];
      for (const s of SIDES) {
        const p = this.phase + s * Math.PI;
        sw[s] = Math.max(0, Math.cos(p - 0.35));
        W.a[s] = A * Math.sin(p);
        W.b[s] = W.a[s] - (0.08 + 0.7 * sw[s] * sw[s]);
        W.ft[s] = -0.32 * sw[s] * sw[s] + 0.1 * Math.max(0, Math.sin(p));
        W.ua[s] = -0.34 * Math.sin(p) + 0.04;
        W.fa[s] = W.ua[s] + 0.26 + 0.24 * Math.max(0, -Math.sin(p));
        W.ha[s] = W.fa[s] + 0.12;
      }
      const c = Math.cos(this.phase);
      W.hipY = 0.07 * Math.sin(this.phase);
      W.chY = -0.15 * Math.sin(this.phase);
      W.hipX = 0.045 * c;
      W.chX = -0.025 * c;
      W.hz = -0.6 * c;
      W.chZ = -0.07 + breath * 0.008;
      W.hdZ = 0.04;
      J = mix(still, W, smooth(this.walk));
    }
    // ---- the throne, and the rise from it ----
    if (!up) {
      const seat = riseTarget(r);
      if (r <= 0) {
        // asleep: breathing slow and deep, the head sinking a little on each breath
        const slow = Math.sin(t * 0.7);
        addTo(seat, { chZ: (slow - 1) * 0.012, hdZ: -slow * 0.03, jaw: Math.max(0, slow) * 0.03 }, 1);
      }
      J = seat;
    }
    // ---- wind-ups and blows ----
    const w = e.windup > 0 ? e.windup : 0;
    if (up && w > this.windup + 1e-3) {
      // a fresh wind-up (or a longer one): gather for it
      this.total = w;
      this.move = moveOf(e);
      if (this.since < RELEASE) this.since = Infinity;
    }
    if (up && this.windup > RELEASE && w <= RELEASE && this.since === Infinity) this.since = 0;
    if (up && this.windup > 0 && w === 0 && this.since === Infinity) this.since = 0;
    this.windup = w;
    if (this.since !== Infinity) this.since += dt;
    if (up) {
      const M = MOVES[this.move] ?? MOVES.slam;
      let coil = 0, blow = 0;
      if (w > RELEASE && this.since === Infinity) {
        const p = 1 - (w - RELEASE) / Math.max(0.01, this.total - RELEASE);
        coil = smooth(Math.min(1, p / 0.45)) * (0.9 + 0.1 * smooth(p)); // gathered early, then held and creeping
        const tense = Math.max(0, p - 0.55) / 0.45; // and trembling with it towards the end
        addTo(J, { chZ: Math.sin(t * 31) * 0.008 * tense, hdZ: Math.sin(t * 27) * 0.01 * tense }, 1);
      } else if (this.since < RELEASE + RECOVER) {
        const s = this.since;
        coil = s < RELEASE ? 1 - smooth(s / RELEASE) : 0;
        blow = s < RELEASE ? (s / RELEASE) ** 2 : 1 - smooth((s - RELEASE) / RECOVER);
      }
      if (M.coil) addTo(J, M.coil, coil);
      addTo(J, M.blow, blow);
      // an ordinary blow (e.strike counts down from 0.35): a backhanded sweep of the right hand
      const strike = Math.sin(Math.min(1, (e.strike ?? 0) / 0.35) * Math.PI);
      if (strike > 0 && !coil && !blow) addTo(J, MOVES.swipe.blow, strike);
    }
    // ---- struck: a flinch, not a squash ----
    if ((e.struck ?? 0) !== this.struck) {
      if (this.struck !== null && up) this.flinch = 1;
      this.struck = e.struck ?? 0;
    }
    this.flinch = Math.max(0, this.flinch - dt * 3);
    addTo(J, { chZ: 0.07, hdZ: 0.1, jaw: 0.25 }, this.flinch * this.flinch);
    // ---- the heart: a slow double beat, quicker as it gathers for a blow ----
    const period = !up ? (r <= 0 ? 3.2 : 1.6) : w > 0 ? 0.65 : 1.5;
    this.beat = (this.beat + dt / period) % 1;
    const bump = (c) => Math.exp(-(((this.beat - c) / 0.045) ** 2));
    J.heart = 1 + (w > 0 ? 0.2 : r <= 0 ? 0.07 : 0.12) * (bump(0.08) + 0.7 * bump(0.26));
    // ---- the head follows the player, turning the chest with it past what the neck allows ----
    const lookW = clamp(J.look, 0, 1);
    if (look) {
      this.lookY = clamp(wrap(look.yaw), -1.05, 1.05);
      this.lookZ = clamp(look.pitch, -0.45, 0.3);
    }
    const tracking = look ? lookW : 0;
    J.chY += clamp(this.lookY * 0.3, -0.25, 0.25) * tracking;
    J.hdY += clamp(this.lookY * 0.75, -0.8, 0.8) * tracking;
    J.hdZ += this.lookZ * tracking;
    settle(J, up ? 1 - this.walk : 1);

    // ---- every joint eases to where it is going: nothing snaps ----
    if (first || !(dt > 0)) this.J = clone(J);
    else {
      const ease = (rate) => 1 - Math.exp(-rate * dt);
      const fast = ease(16), slow = ease(3.2), body = ease(10);
      for (const k of KEYS) this.J[k] = lerp(this.J[k], J[k], k === 'hdY' || k === 'hdZ' ? slow : k === 'heart' ? 1 : k.startsWith('ch') || k === 'jaw' ? fast : body);
      for (const k of PAIRS) for (const s of SIDES) this.J[k][s] = lerp(this.J[k][s], J[k][s], k === 'a' || k === 'b' || k === 'ft' ? body : fast);
    }
    return this.J;
  }
}

/**
 * Puts a pose on the Titan's parts: their meshes, in the rig's part order (TITAN_PART), and the rig's
 * pivots (in model units, as buildRigs gives them).
 *
 * @param {object[]} meshes - Each part's mesh: anything with position, rotation (with an order) and scale.
 * @param {number[][]} pivots - Each part's pivot, as built (multiplied by the rig's size).
 * @param {object} J - A pose from TitanMotion.update.
 */
export function poseTitan(meshes, pivots, J) {
  const T = TITAN_PART, k = SIZE;
  const hips = meshes[T.hips], chest = meshes[T.chest], head = meshes[T.head];
  hips.position.set(pivots[T.hips][0] + J.hx * k, pivots[T.hips][1] + J.hy * k, pivots[T.hips][2] + J.hz * k);
  hips.rotation.set(J.hipX, J.hipY, J.hipZ);
  chest.rotation.set(J.chX, J.chY, J.chZ);
  const body = J.hipZ + J.chZ;
  head.rotation.set(J.hdX - (J.hipX + J.chX) * 0.6, J.hdY - (J.hipY + J.chY), J.hdZ - body);
  meshes[T.jaw].rotation.set(0, 0, -clamp(J.jaw, 0, 1.2));
  meshes[T.heart].scale.setScalar(J.heart);
  for (const s of SIDES) {
    const sg = SIGN[s];
    const thigh = meshes[T.thigh[s]], shin = meshes[T.shin[s]], foot = meshes[T.foot[s]];
    thigh.rotation.set(-sg * J.lgX[s], 0, J.a[s] - J.hipZ);
    shin.rotation.set(sg * J.lgX[s], 0, J.b[s] - J.a[s]);
    foot.rotation.set(0, 0, J.ft[s] - J.b[s]);
    const arm = meshes[T.arm[s]], fore = meshes[T.fore[s]], hand = meshes[T.hand[s]];
    for (const m of [arm, fore, hand]) m.rotation.order = 'XZY'; // twist about the limb, then swing, then out
    arm.rotation.set(-sg * J.ab[s], 0, J.ua[s] - body);
    fore.rotation.set(0, J.ftw[s], J.fa[s] - J.ua[s]);
    hand.rotation.set(0, J.htw[s], J.ha[s] - J.fa[s]);
  }
}

// how high its eyes are, standing, in tiles: where its gaze is measured from
export const TITAN_EYES = (SKULL[1] - 1) * TILE;
