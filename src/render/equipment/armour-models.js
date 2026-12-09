// Item models for the arm and leg pieces of every armour family, and for the Adventurers' Guild's
// rank sets. A family piece is cut to its material like the hats, tunics and boots in models.js.
// A rank set is drawn by one builder per piece that layers ornament on by rank, so each set is
// grander than the one below: rivets and a strap, then engraving and a gem, flared plates and a
// crest, a plume and rubies, wings from S, flames at SS, horns and stars at SSS, and at EX plate
// that shimmers through every colour under a halo.
import { Vox } from '../engine/voxel.js';
import { hash2 } from '../../core/noise.js';
import { ARMOUR_ITEMS, LIMB_PIECES, RANK_SETS, RANK_PIECES, rankPieceId, TIER_SETS, tierPieceId, QUEST_SETS, questPieceId, EX_SUITS, exSuitPieceId } from '../../game/equipment/armour.js';
import { MECHA_BUILDERS } from './mecha-armour.js';
import { CRAFTED_BUILDERS, FAMILY_LOOKS, NPC_LOOKS, craftedLook } from './crafted-armour.js';
import { SET_LIST } from '../../game/equipment/sets.js';

const WRAP = 0x5c3a20, GOLD = 0xf2c94c, RIBBON = 0xb8433a, SOOT = 0x2b2b33, WHITE = 0xffffff;

const tone = (hex, k) => {
  const f = (s) => Math.min(255, Math.round(((hex >> s) & 255) * k));
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
const blend = (a, b, t) => {
  const f = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
};

// Draws into a Vox in a frame of its own, where x runs inward from the piece's outer edge: the
// right-hand piece of a pair, or the right half of a helm, is the left one mirrored.
const frame = (v, ox, flip, w) => {
  const X = (x) => (flip ? ox + w - 1 - x : ox + x);
  const key = (x, y, z) => `${X(x)},${y},${z}`;
  const each = (x0, y0, z0, x1, y1, z1, fn) => {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) {
        for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) fn(x, y, z);
      }
    }
  };
  const f = {
    set(x, y, z, c) {
      v.set(X(x), y, z, c);
      return f;
    },
    box(x0, y0, z0, x1, y1, z1, c) {
      each(x0, y0, z0, x1, y1, z1, (x, y, z) => f.set(x, y, z, c));
      return f;
    },
    has: (x, y, z) => v.m.has(key(x, y, z)),
    // recolour what is already there, adding nothing
    paint(x0, y0, z0, x1, y1, z1, c) {
      each(x0, y0, z0, x1, y1, z1, (x, y, z) => f.has(x, y, z) && f.set(x, y, z, c));
      return f;
    },
    cut(x, y, z) {
      v.m.delete(key(x, y, z));
      return f;
    },
  };
  return f;
};
// a box with its four upright edges taken off, so a limb or a sleeve of plate reads as round
const tube = (f, x0, x1, y0, y1, z0, z1, colour) => {
  for (let y = y0; y <= y1; y++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) if (!((x === x0 || x === x1) && (z === z0 || z === z1))) f.set(x, y, z, colour(x, y, z));
    }
  }
  return f;
};
// a hand seen from the back, thumb out to the side (-x) and fingers up, its wrist at y
const hand = (g, y, c, finger, tip) => {
  g.box(0, y, 0, 3, y + 3, 2, c); // the back of the hand
  g.box(-1, y, 1, -1, y + 2, 2, c).box(-2, y + 2, 1, -2, y + 3, 2, c).box(-2, y + 3, 1, -2, y + 3, 2, tip); // the thumb
  // the fingers, index (beside the thumb) to little, each tipped with light
  [3, 4, 3, 2].forEach((n, x) => {
    for (let k = 0; k < n; k++) g.box(x, y + 4 + k, 1, x, y + 4 + k, 2, k === n - 1 ? tip : finger(x, k));
  });
};

// ---------- the family arm and leg pieces ----------
// Each has a shadow tone below, a light tone where it catches the sun, and one accent, like the
// hats, tunics and boots beside them. kind: 'cloth', 'leather', 'fur', 'crystal' or 'plate'.
const KINDS = { woven: 'cloth', leather: 'leather', fur: 'fur', heat: 'crystal' };
const fleece = (c) => (x, y, z) => (hash2(x * 7 + y * 3, z * 5 - y, 61) < 0.5 ? c : tone(c, 0.9));

// A pair of gloves, backs of the hands toward the viewer and the thumbs standing out.
const gloves = (c, kind) => {
  const d = tone(c, 0.72), l = tone(c, 1.22), v = new Vox();
  const plate = kind === 'plate', fur = kind === 'fur';
  for (const [ox, flip] of [[0, false], [6, true]]) {
    const g = frame(v, ox, flip, 4);
    // an open cuff, a little fuller than the wrist; plate and fleece flare further out
    const x0 = plate || fur ? -1 : 0;
    g.box(x0, 0, -1, 3, 2, 3, fur ? fleece(l) : c).box(x0, 0, -1, 3, 0, 3, fur ? l : d);
    if (fur) {
      // a mitten: the fingers in one pouch, round at the top, with a shaggy fleece at the wrist
      g.box(0, 3, 0, 3, 8, 2, fleece(c)).box(1, 9, 0, 2, 9, 2, l).box(0, 8, 0, 0, 8, 2, l).box(3, 8, 0, 3, 8, 2, l);
      g.box(-1, 3, 1, -1, 5, 2, c).box(-2, 5, 1, -2, 6, 2, c).box(-2, 6, 1, -2, 6, 2, l);
      for (const [x, z] of [[-1, -1], [1, -1], [3, -1], [-1, 3], [1, 3], [3, 3]]) g.set(x, 3, z, l);
      continue;
    }
    hand(g, 3, c, (x, k) => (plate ? (k % 2 ? d : c) : x % 2 ? tone(c, 0.88) : c), l);
    if (plate) {
      // a gauntlet: a ridge of knuckle plates, a dark wrist between hand and cuff, rivets on the cuff
      g.box(0, 6, 3, 3, 7, 3, c).box(0, 7, 3, 3, 7, 3, l).box(0, 3, 0, 3, 3, 2, d);
      g.box(-1, 2, -1, 3, 2, 3, l).paint(0, 1, 3, 0, 1, 3, l).paint(2, 1, 3, 2, 1, 3, l);
    } else if (kind === 'leather') {
      g.box(0, 3, 0, 3, 3, 2, WRAP).set(1, 3, 3, GOLD).box(0, 6, 2, 3, 6, 2, d); // a wrist strap and buckle, a stitched seam
    } else if (kind === 'crystal') {
      g.box(1, 4, 2, 2, 5, 2, WHITE).box(0, 6, 2, 3, 6, 2, l).box(0, 2, -1, 3, 2, 3, l); // a lit stone on the back of the hand
    } else {
      g.box(0, 2, -1, 3, 2, 3, RIBBON).box(1, 4, 2, 2, 5, 2, l).paint(0, 1, 3, 0, 1, 3, l).paint(2, 1, 3, 2, 1, 3, l); // a red band, a pale knit panel
    }
  }
  return v.build(0.1);
};

// A pair of trousers, seen from the front: the waist at the top, open to show it is a garment, and
// the legs well apart.
const trousers = (c, kind) => {
  const d = tone(c, 0.72), l = tone(c, 1.22), v = new Vox();
  const body = kind === 'fur' ? fleece(c) : c;
  v.box(0, 8, 0, 9, 10, 3, body).box(0, 10, 0, 9, 10, 3, l).box(1, 10, 1, 8, 10, 2, SOOT); // seat, waistband, the opening
  v.box(4, 7, 3, 5, 7, 3, d); // the fork, in shadow
  const legs = [frame(v, 0, false, 10), frame(v, 0, true, 10)];
  for (const g of legs) g.box(0, 0, 0, 3, 7, 3, body).box(-1, 0, 0, 3, 1, 3, body).box(-1, 0, 0, 3, 0, 3, d); // a leg, flaring at the hem
  if (kind === 'cloth') {
    v.box(3, 9, 4, 3, 9, 4, RIBBON).box(6, 9, 4, 6, 9, 4, RIBBON).box(3, 8, 4, 3, 8, 4, RIBBON).box(6, 8, 4, 6, 8, 4, RIBBON); // the drawstring's ends
    for (const g of legs) g.paint(-1, 1, 0, 3, 1, 3, l).box(1, 4, 3, 2, 5, 3, l); // rolled cuffs, a pale patch on the knee
  } else if (kind === 'leather') {
    v.box(0, 9, 0, 9, 9, 3, WRAP).box(4, 9, 4, 5, 9, 4, GOLD); // a belt and buckle
    for (const g of legs) g.paint(0, 6, 0, 3, 6, 3, WRAP).set(1, 6, 4, GOLD).box(1, 3, 4, 2, 4, 4, d); // thigh straps, knee pads
  } else if (kind === 'fur') {
    v.box(-1, 10, -1, 10, 11, 4, fleece(l)).box(1, 11, 1, 8, 11, 2, SOOT); // fleece at the waist...
    for (const x of [-1, 2, 5, 8]) v.set(x, 12, 4, l).set(x + 1, 12, -1, l);
    for (const g of legs) g.box(-1, 0, -1, 3, 2, 4, fleece(l)).set(-1, 3, 4, l).set(1, 3, 4, l).set(3, 3, -1, l); // ...and at the ankles
  } else if (kind === 'crystal') {
    for (const g of legs) g.box(1, 4, 3, 2, 5, 3, WHITE).paint(-1, 1, 0, 3, 1, 3, l).paint(0, 6, 3, 3, 6, 3, l); // lit stones at the knees
    v.box(0, 9, 3, 9, 9, 3, l);
  } else {
    // plate: a fauld lit along its top edge, then a knee cop and a shin plate on each leg
    v.box(0, 9, 4, 9, 9, 4, l).set(1, 9, 4, d).set(8, 9, 4, d);
    for (const g of legs) {
      g.box(0, 4, 4, 3, 5, 4, c).box(0, 4, 4, 3, 4, 4, d).box(1, 5, 4, 2, 5, 4, l); // the knee cop
      g.box(1, 1, 4, 2, 2, 4, l).paint(-1, 0, 0, 3, 0, 3, tone(c, 0.5)); // the shin plate, a dark sole edge
    }
  }
  return v.build(0.1);
};

/**
 * Builds a voxel model of a pair of shoulder plates / guards for a craftable armor family.
 *
 * How: Mirrors a layered shoulder cap across left (`ox=0`) and right (`ox=7`) frames, adding
 * family-specific trim (woven ribbon, leather strap & buckle, shaggy fleece, crystal core, or
 * riveted plate flange).
 * Why: Gives every craftable shoulder piece a distinct silhouette in inventory icons and tooltips.
 * Benefits:
 * - Visually distinguishes cloth, leather, fur, crystal, and metal shoulder armor at a glance.
 *
 * @param {number} c - Primary base hex color (`0xRRGGBB`).
 * @param {string} kind - Material style (`'cloth' | 'leather' | 'fur' | 'crystal' | 'plate'`).
 * @returns {Object} Built voxel model from `Vox.build(0.1)`.
 */
const shoulders = (c, kind) => {
  const d = tone(c, 0.72), l = tone(c, 1.22), v = new Vox();
  const body = kind === 'fur' ? fleece(c) : c;
  for (const [ox, flip] of [[0, false], [7, true]]) {
    const s = frame(v, ox, flip, 4);
    // arched cap over the shoulder joint, stepping outward at the deltoid
    s.box(0, 2, 0, 3, 4, 3, body).box(0, 4, 0, 3, 4, 3, l).box(0, 2, 0, 3, 2, 3, d);
    s.box(-1, 0, 0, 0, 3, 3, body).box(-1, 0, 0, 0, 0, 3, d).box(-1, 3, 0, 0, 3, 3, l);
    if (kind === 'cloth') {
      s.box(0, 3, 0, 3, 3, 3, RIBBON).paint(-1, 1, 0, 0, 1, 3, l);
    } else if (kind === 'leather') {
      s.box(-1, 1, 0, 3, 1, 3, WRAP).set(1, 1, 3, GOLD).box(1, 4, 1, 2, 4, 2, d);
    } else if (kind === 'fur') {
      s.box(-1, 3, -1, 3, 5, 4, fleece(l)).set(-1, 5, 4, l).set(2, 5, 4, l).set(0, 5, -1, l);
    } else if (kind === 'crystal') {
      s.box(1, 3, 3, 2, 4, 3, WHITE).box(-1, 2, 1, -1, 3, 2, WHITE).paint(-1, 0, 0, 0, 0, 3, l);
    } else {
      // layered plate lames with an outer flange and rivets
      s.box(-2, 0, 0, -2, 2, 3, c).box(-2, 0, 0, -2, 0, 3, d).box(-2, 2, 0, -2, 2, 3, l);
      s.paint(0, 3, 3, 0, 3, 3, l).paint(2, 3, 3, 2, 3, 3, l).paint(-1, 1, 3, -1, 1, 3, l);
    }
  }
  return v.build(0.1);
};

// ---------- the rank sets ----------
// r: the rank's place, 0 for E up to 8 for EX. Every builder reads the same palette: P the plate
// (D in shadow, L in the light), T the trim, G the glow of gems and lit cores.
const IRIS = [0xffd1ec, 0xd9c6ff, 0xb9ecff, 0xfff0b3];
const iris = (x, y, z) => {
  const s = ((((x + y + z * 0.5) / 2) % 4) + 4) % 4, i = Math.floor(s);
  return blend(IRIS[i], IRIS[(i + 1) % 4], s - i);
};
const HALO = 0xffcf4a; // the gold of a halo, a crown and the edge of a celestial wing
// EX's shadows fall cool and violet and its lights run toward white, so the pale plate keeps its
// form; its trim is a warm cream so that the white of its glow still stands out
const exShadow = (x, y, z) => blend(iris(x, y, z), 0x6a5acd, 0.42);
const exLight = (x, y, z) => blend(iris(x, y, z), WHITE, 0.3);
const paletteOf = (set, r) => {
  const ex = r === 8 && set.id === 'transcendent', plate = ex ? iris : set.colour;
  return {
    r, ex, style: set.style ?? null, P: plate, D: ex ? exShadow : tone(plate, 0.72), L: ex ? exLight : tone(plate, 1.22),
    T: ex ? 0xfff3c4 : set.trim, TD: ex ? 0xb9a6e8 : tone(set.trim, 0.74), TL: ex ? 0xfff0b3 : tone(set.trim, 1.15),
    G: set.glow, GD: ex ? 0x9fdcf5 : tone(set.glow, 0.72), core: r >= 5 ? WHITE : tone(set.glow, 1.2),
    dark: ex ? 0x3a2d66 : 0x1e1a28, strap: ex ? HALO : r >= 5 ? set.trim : WRAP, sole: ex ? exShadow : tone(plate, 0.5),
  };
};

// A spread wing in the x-y plane, reaching out (toward -x in its frame) from its root: a leading
// edge arching over the top, a row of coverts under it and, over the longer feathers, a second row in
// the trim, flight feathers hanging in alternate shades and lit tips, a dark socket where it meets the
// plate and a lit knuckle standing over its bend. [bottom, top] of each feather, root outward.
const WINGS = {
  small: [[0, 3], [-1, 4], [0, 5], [2, 5]],
  medium: [[-1, 3], [-2, 5], [-2, 6], [-1, 6], [1, 6]],
  large: [[-1, 3], [-2, 5], [-3, 6], [-3, 7], [-2, 8], [0, 8], [3, 7]],
};
// the feathers of each rank: white edged in gold at S, fire at SS, night-dark crimson at SSS, and
// white shot with every colour at EX. i: the feather, outward; part: 'edge', 'covert', 'marginal'
// (the second row of coverts), 'tip' or 'a'/'b'
const feather = (p, i, n, part) => {
  if (p.style) return { edge: p.T, covert: p.L, marginal: p.TD, tip: p.G, a: p.P, b: p.D }[part]; // a styled suit (mecha-armour.js) in its own colours
  if (p.r === 5) return { edge: p.P, covert: WHITE, marginal: p.T, tip: p.G, a: WHITE, b: 0xdde9f1 }[part];
  if (p.r === 6) {
    const fire = [p.L, p.L, p.T, p.T, p.G, p.G, p.G][Math.round((i / Math.max(1, n - 1)) * 6)];
    return { edge: p.T, covert: p.G, marginal: p.TL, tip: WHITE, a: fire, b: tone(fire, 0.88) }[part];
  }
  if (p.r === 7) return { edge: p.T, covert: p.TD, marginal: p.G, tip: p.G, a: 0x5a1028, b: 0x7a1a38 }[part];
  return { edge: HALO, covert: WHITE, marginal: 0xfff0b3, tip: WHITE, a: WHITE, b: iris }[part];
};
// back: the wing sweeps back (toward -z) along the outer side instead, which is how a pair of
// boots or bracers wears it without growing wider.
const wing = (f, x, y, z, size, p, back = false) => {
  const cols = WINGS[size];
  // a voxel i feathers out from the root and k up, laid in the wing's plane
  const at = (i, k, c, deep = 0) => (back ? f.set(x - deep, y + k, z - i, c) : f.set(x - i, y + k, z - deep, c));
  cols.forEach(([b, t], i) => {
    for (let k = b; k <= t; k++) {
      const part = k === t ? 'edge' : k === b ? 'tip' : k === t - 1 ? 'covert' : k === t - 2 && t - b >= 4 ? 'marginal' : i % 2 ? 'a' : 'b';
      const c = feather(p, i, cols.length, part);
      at(i, k, c);
      if (!back && k >= t - 2) at(i, k, c, 1); // thicker along the arm of the wing
    }
  });
  // the knuckle over the bend (the highest feather), lit
  const bend = cols.reduce((best, [, t], i) => (t > cols[best][1] ? i : best), 0);
  at(bend, cols[bend][1] + 1, p.G);
  // a dark socket where the wing's root meets the plate, unless the plate is already there
  const [sx, sy, sz] = back ? [x, y + cols[0][1] - 1, z + 1] : [x + 1, y + cols[0][1] - 1, z];
  if (!f.has?.(sx, sy, sz)) f.set(sx, sy, sz, p.J ?? p.dark);
};
// a tongue of flame two voxels thick rising from (x, y, z), leaning outward by lx and back by lz
// for each step up, burning from the plate's light through trim and glow to white at its tip
const flame = (f, x, y, z, h, p, lx = 0, lz = 0) => {
  const cols = [p.L, p.L, p.T, p.G, WHITE];
  for (let i = 0; i < h; i++) {
    const c = cols[Math.round((i / Math.max(1, h - 1)) * 4)], fx = x - Math.round(i * lx), fz = z - Math.round(i * lz);
    f.set(fx, y + i, fz, c);
    if (i < h - 1) f.set(fx, y + i, fz - 1, i < h - 2 ? c : p.G);
  }
};
// a horn curving outward and up, its point turned back in; two voxels thick until its point
const HORNS = {
  big: [[0, 0], [-1, 0], [-1, 1], [-2, 1], [-2, 2], [-2, 3], [-3, 4], [-3, 5], [-2, 6], [-2, 7], [-1, 8]],
  small: [[0, 0], [-1, 0], [-1, 1], [-2, 2], [-2, 3], [-1, 4]],
};
const horn = (f, x, y, z, p, size = 'big') => {
  const path = HORNS[size];
  path.forEach(([dx, dy], i) => {
    const k = i / (path.length - 1);
    f.set(x + dx, y + dy, z, k > 0.8 ? p.G : k > 0.45 ? p.TL : p.T);
    if (k < 0.8) f.set(x + dx, y + dy, z - 1, p.TD);
    if (k < 0.3) f.set(x + dx, y + dy + 1, z, p.T).set(x + dx, y + dy + 1, z - 1, p.TD); // a heavy root
  });
};
// a mote of starlight hanging in the air
const star = (f, x, y, z, p, arm = p.G) => f.set(x, y, z, WHITE).set(x - 1, y, z, arm).set(x + 1, y, z, arm).set(x, y - 1, z, arm).set(x, y + 1, z, arm);
// a flat ring of light around (cx, cz) at height y
const ring = (v, cx, y, cz, radius, a, b) => {
  for (let z = Math.floor(cz - radius - 1); z <= Math.ceil(cz + radius); z++) {
    for (let x = Math.floor(cx - radius - 1); x <= Math.ceil(cx + radius); x++) {
      if (Math.abs(Math.hypot(x + 0.5 - cx, z + 0.5 - cz) - radius) < 0.6) v.set(x, y, z, (x + z) & 1 ? a : b);
    }
  }
};
// side: null draws the whole pair (the item's icon); 'L' or 'R' only that one of it, in a frame at 0,
// to be worn on one limb (see wornArmourParts). The stars hung between a pair stay off a single piece.
const pairOf = (pairs, side) => (side === 'L' ? [[0, false]] : side === 'R' ? [[0, true]] : pairs);

// The set and ornament rank behind every rank, drop and quest piece: id -> [set, r, end].
const SET_PIECES = new Map([
  ...RANK_SETS.flatMap((set, r) => RANK_PIECES.map(([, end]) => [rankPieceId(set, end), [set, r, end]])),
  ...TIER_SETS.flatMap((set) => RANK_PIECES.map(([, end]) => [tierPieceId(set, end), [set, set.visualRank, end]])),
  ...QUEST_SETS.flatMap((set) => RANK_PIECES.map(([, end]) => [questPieceId(set, end), [set, set.visualRank, end]])), // Ember Vigil among them
  ...EX_SUITS.flatMap((set) => RANK_PIECES.map(([, end]) => [exSuitPieceId(set, end), [set, 8, end]])),
]);
// How a piece splits to be worn: one sculpture on the body, or one per limb (and a fauld at the waist).
const WORN_SPLIT = { helm: [null], cuirass: [null], pauldrons: ['L', 'R'], vambraces: ['L', 'R'], greaves: ['waist', 'L', 'R'], sabatons: ['L', 'R'] };
const wornCache = new Map();

// The workbench families' pieces: id -> [look, end]. Their suits in sets.js run head to toe in
// RANK_PIECES order, so each piece's end is its place in the suit.
let craftedPieces = null;
const CRAFTED_PIECES = () => (craftedPieces ??= new Map(SET_LIST.filter((set) => FAMILY_LOOKS[set.id])
  .flatMap((set) => set.pieces.map((id, i) => [id, [craftedLook(FAMILY_LOOKS[set.id]), RANK_PIECES[i][1]]]))));

// What the world's people wear, by virtual id: 'look:<key>:<end>' for a look in NPC_LOOKS, or
// 'look:merc.<theme>.<tier>:<end>' with its colours registered through registerArmourLook.
const lookStore = new Map();
const lookOf = (key) => {
  if (lookStore.has(key)) return lookStore.get(key);
  const spec = NPC_LOOKS[key];
  const look = spec ? craftedLook(spec) : null;
  lookStore.set(key, look);
  return look;
};
/**
 * Registers a crafted look under a key, for an NPC whose armour is not one of NPC_LOOKS (a mercenary
 * in their theme's colours).
 *
 * @param {string} key - The look's key (no ':').
 * @param {Object} spec - craftedLook's options: kind, tier, P, T, A, F, G.
 */
export function registerArmourLook(key, spec) {
  if (!lookStore.get(key)) lookStore.set(key, craftedLook(spec));
}
// the slot each end is worn in, in ARMOR_SLOTS order: head, body, feet, back, arms, legs, shoulders
const END_OF_SLOT = ['helm', 'cuirass', 'sabatons', null, 'vambraces', 'greaves', 'pauldrons'];
/**
 * The seven worn ids (ARMOR_SLOTS order, null for the back) of an NPC look, for
 * PlayerModel.setWornArmour.
 *
 * @param {string} key - A key of NPC_LOOKS, or one given to registerArmourLook.
 * @returns {Array<string|null>}
 */
export const npcArmourIds = (key) => END_OF_SLOT.map((end) => (end ? `look:${key}:${end}` : null));
// a crafted piece's look and end, or null
const craftedOf = (id) => {
  if (id.startsWith('look:')) {
    const [, key, end] = id.split(':');
    const look = lookOf(key);
    return look && WORN_SPLIT[end] ? [look, end] : null;
  }
  return CRAFTED_PIECES().get(id) ?? null;
};

// Every rank, drop and quest set is mecha armour (mecha-armour.js), drawn at its rank or visualRank;
// the suits of rank EX and Velaris's set each in a style of its own. What is made at the workbench, and
// what the world's people wear, is crafted armour instead (crafted-armour.js).
const buildersOf = () => MECHA_BUILDERS;
// A piece's sculpture as it is worn, part by part (WORN_SPLIT): the helm open at the face, the cuirass
// without what would reach past the body, and each of a pair on its own.
// A crafted piece (crafted-armour.js) is split the same way.
const craftedVox = (look, end) => Object.fromEntries(WORN_SPLIT[end].map((side) => [side ?? 'whole', CRAFTED_BUILDERS[end](look, side)]));
const wornVox = (set, r, end) => Object.fromEntries(WORN_SPLIT[end].map((side) => [side ?? 'whole',
  buildersOf(set)[end](set, r, end === 'helm' ? 'open' : end === 'cuirass' ? 'worn' : side)]));
// A piece's icon is its worn parts and nothing else: a pair laid side by side, outer edges out, and
// the greaves' skirt and legs where they stand. So what the inventory shows is what the player wears.
function iconVox(set, r, end) {
  return iconOf(wornVox(set, r, end));
}
function iconOf(parts) {
  if (parts.whole) return parts.whole;
  const out = new Vox();
  const copy = (vox, dx) => { for (const [x, y, z, c] of vox.m.values()) out.set(x + dx, y, z, c); };
  if (parts.waist) {
    for (const k of ['waist', 'L', 'R']) copy(parts[k], 0);
    return out;
  }
  const xs = (vox) => [...vox.m.values()].map(([x]) => x);
  copy(parts.L, 0);
  copy(parts.R, Math.max(...xs(parts.L)) + 2 - Math.min(...xs(parts.R)));
  return out;
}

/**
 * The voxels of a piece as it is worn, part by part: what wornArmourParts builds its models from.
 * The painted armour (painted-armour.js) bakes its boxes and its paint from them.
 *
 * @param {string} id - Armour item id.
 * @returns {Record<string, Vox>|null} A sculpture per part (`whole`, `L`, `R`, `waist`), or null.
 */
export function wornArmourVox(id) {
  const src = SET_PIECES.get(id), crafted = !src && craftedOf(id);
  return src ? wornVox(...src) : crafted ? craftedVox(...crafted) : null;
}

/**
 * The very sculpture a set piece's icon is made of, split into the parts a character wears.
 *
 * How: Rebuilds the piece with its set's builders (mecha for every rank, drop and quest set; crafted
 * for the workbench families and the looks NPCs wear), once per part in `WORN_SPLIT` (the whole helm or cuirass; each of a pair on
 * its own limb; greaves' skirt apart from its legs), uncentred so every part keeps its voxel frame
 * (x 0..3 for a limb piece, its outer edge at x = 0 on the left part).
 * Why: The icon (iconVox) is made of the same parts, so what the player wears is what the menus show.
 *
 * @param {string} id - Armour item id.
 * @returns {{end: string, parts: Record<string, Object>}|null} The piece's end and a model per part
 *   (`whole`, `L`, `R`, `waist`), or null for a piece that is not part of a set or an NPC look. `crown`
 *   is true for a crown, which leaves the hair showing.
 */
export function wornArmourParts(id) {
  if (wornCache.has(id)) return wornCache.get(id);
  const src = SET_PIECES.get(id), crafted = !src && craftedOf(id);
  let out = null;
  if (src || crafted) {
    const [end, vox] = src ? [src[2], wornVox(...src)] : [crafted[1], craftedVox(...crafted)];
    out = { end, parts: Object.fromEntries(Object.entries(vox).map(([k, part]) => [k, part.build(0.1, { center: false, jitter: 0 })])), glow: {} };
    if (vox.whole?.crown) out.crown = true; // a crown sits on the hair, which stays
    // the lit voxels alone (the eyes of a closed helm, a cuirass's core), to be drawn shining over the part
    for (const [k, part] of Object.entries(vox)) {
      if (!part.glow?.length) continue;
      const lit = new Vox();
      for (const key of part.glow) lit.set(...part.m.get(key));
      out.glow[k] = lit.build(0.1, { center: false, jitter: 0 });
    }
  }
  wornCache.set(id, out);
  return out;
}

/**
 * Registers voxel item models for craftable limb/shoulder pieces, Guild rank sets, and all seven
 * creature-tier drop armor sets into model map `m`.
 *
 * How: Builds material-styled limb/shoulder models for every family in `LIMB_PIECES`, and for every
 * rank, drop and quest set piece its icon from the parts it is worn as (iconVox): mecha armour for
 * `RANK_SETS` by rank and `TIER_SETS` and `QUEST_SETS` by `visualRank`, crafted armour for the families.
 * Why: Every set piece's inventory icon, tooltip and dropped item shows exactly what the player wears.
 *
 * @param {Map<string, Object>} m - Target item model registry map.
 */
export function addArmourModels(m) {
  for (const [family, { arms, legs, shoulders: sh }] of Object.entries(LIMB_PIECES)) {
    const kind = KINDS[family] ?? 'plate';
    m.later(arms, () => gloves(ARMOUR_ITEMS[arms].color, kind));
    m.later(legs, () => trousers(ARMOUR_ITEMS[legs].color, kind));
    m.later(sh, () => shoulders(ARMOUR_ITEMS[sh].color, kind));
  }
  for (const [id, [set, r, end]] of SET_PIECES) m.later(id, () => iconVox(set, r, end).build(0.1, { jitter: 0 }));
  // the workbench families' pieces, crafted by hand (crafted-armour.js), over their older models
  for (const [id, [look, end]] of CRAFTED_PIECES()) m.later(id, () => iconOf(craftedVox(look, end)).build(0.1, { jitter: 0 }));
}

// shared with render/mecha-armour.js
export { frame, tube, hand, paletteOf, wing, ring, star, tone, pairOf, HALO };
