// Item models for the arm and leg pieces of every armour family, and for the Adventurers' Guild's
// rank sets. A family piece is cut to its material like the hats, tunics and boots in models.js.
// A rank set is drawn by one builder per piece that layers ornament on by rank, so each set is
// grander than the one below: rivets and a strap, then engraving and a gem, flared plates and a
// crest, a plume and rubies, wings from S, flames at SS, horns and stars at SSS, and at EX plate
// that shimmers through every colour under a halo.
import { Vox } from './voxel.js';
import { hash2 } from '../core/noise.js';
import { ARMOUR_ITEMS, LIMB_PIECES, RANK_SETS, RANK_PIECES, rankPieceId, TIER_SETS, tierPieceId, QUEST_SETS, questPieceId } from '../game/armour.js';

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
  const ex = r === 8 && set.rank === 'EX', plate = ex ? iris : set.colour;
  return {
    r, ex, P: plate, D: ex ? exShadow : tone(plate, 0.72), L: ex ? exLight : tone(plate, 1.22),
    T: ex ? 0xfff3c4 : set.trim, TD: ex ? 0xb9a6e8 : tone(set.trim, 0.74), TL: ex ? 0xfff0b3 : tone(set.trim, 1.15),
    G: set.glow, GD: ex ? 0x9fdcf5 : tone(set.glow, 0.72), core: r >= 5 ? WHITE : tone(set.glow, 1.2),
    dark: ex ? 0x3a2d66 : 0x1e1a28, strap: ex ? HALO : r >= 5 ? set.trim : WRAP, sole: ex ? exShadow : tone(plate, 0.5),
  };
};

// A spread wing in the x-y plane, reaching out (toward -x in its frame) from its root: a leading
// edge arching over the top, a row of coverts under it, flight feathers hanging in alternate shades
// and lit tips. [bottom, top] of each feather, root outward.
const WINGS = {
  small: [[0, 3], [-1, 4], [0, 5], [2, 5]],
  medium: [[-1, 3], [-2, 5], [-2, 6], [-1, 6], [1, 6]],
  large: [[-1, 3], [-2, 5], [-3, 6], [-3, 7], [-2, 8], [0, 8], [3, 7]],
};
// the feathers of each rank: white edged in gold at S, fire at SS, night-dark crimson at SSS, and
// white shot with every colour at EX. i: the feather, outward; part: 'edge', 'covert', 'tip' or 'a'/'b'
const feather = (p, i, n, part) => {
  if (p.r === 5) return { edge: p.P, covert: WHITE, tip: p.G, a: WHITE, b: 0xdde9f1 }[part];
  if (p.r === 6) {
    const fire = [p.L, p.L, p.T, p.T, p.G, p.G, p.G][Math.round((i / Math.max(1, n - 1)) * 6)];
    return { edge: p.T, covert: p.G, tip: WHITE, a: fire, b: tone(fire, 0.88) }[part];
  }
  if (p.r === 7) return { edge: p.T, covert: p.TD, tip: p.G, a: 0x5a1028, b: 0x7a1a38 }[part];
  return { edge: HALO, covert: WHITE, tip: WHITE, a: WHITE, b: iris }[part];
};
// back: the wing sweeps back (toward -z) along the outer side instead, which is how a pair of
// boots or bracers wears it without growing wider.
const wing = (f, x, y, z, size, p, back = false) => {
  const cols = WINGS[size];
  cols.forEach(([b, t], i) => {
    for (let k = b; k <= t; k++) {
      const part = k === t ? 'edge' : k === b ? 'tip' : k >= t - 1 ? 'covert' : i % 2 ? 'a' : 'b';
      const c = feather(p, i, cols.length, part);
      if (back) f.set(x, y + k, z - i, c);
      else {
        f.set(x - i, y + k, z, c);
        if (k >= t - 2) f.set(x - i, y + k, z - 1, c); // thicker along the arm of the wing
      }
    }
  });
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
// A gem facing the viewer, its top-left stone at (x, y) on the plate face z: two stones set in the
// plate at C, standing proud from B, then from A a 2x2 stone in a trim setting with a lit core.
const gem = (f, x, y, z, p, big = p.r >= 4) => {
  if (p.r < 2) return;
  if (!big) {
    const out = p.r >= 3 ? 1 : 0;
    f.box(x, y, z + out, x + 1, y, z + out, p.G);
    if (p.r >= 5) f.set(x, y, z + out, p.core);
    return;
  }
  f.paint(x - 1, y - 2, z, x + 2, y + 1, z, p.T);
  f.box(x, y - 1, z + 1, x + 1, y, z + 1, p.G).set(x + 1, y - 1, z + 1, p.GD).set(x, y, z + 1, p.core);
};

// The helm, face toward +z. Its crown changes with rank: a fin at B, a plume at A, a tall crest
// between wings at S, a crest of fire at SS, horns and a crown at SSS, a crown under a halo at EX.
const rankHelm = (set, r) => {
  const p = paletteOf(set, r), v = new Vox();
  const halves = [frame(v, 0, false, 8), frame(v, 0, true, 8)];
  for (let y = 0; y <= 8; y++) {
    const lo = y <= 6 ? 0 : y - 6, hi = 7 - lo;
    for (let z = lo; z <= hi; z++) {
      for (let x = lo; x <= hi; x++) {
        if ((x === lo || x === hi) && (z === lo || z === hi)) continue;
        v.set(x, y, z, y === 0 ? p.T : y >= 7 ? p.L : y === 1 ? p.D : p.P);
      }
    }
  }
  // the face: brow and cheek plates stand proud, so the eye and breath slits sit back in shadow
  v.box(1, 4, 7, 6, 4, 7, p.dark).box(3, 1, 7, 4, 3, 7, p.dark);
  v.box(1, 5, 8, 6, 5, 8, p.T).box(3, 0, 8, 4, 0, 8, p.T);
  for (const h of halves) h.box(1, 0, 8, 2, 3, 8, p.P).box(1, 0, 8, 2, 0, 8, p.T).box(1, 3, 8, 2, 3, 8, p.L);
  if (r >= 5) v.set(2, 4, 7, r >= 6 ? WHITE : p.G).set(5, 4, 7, r >= 6 ? WHITE : p.G); // eyes alight
  if (r >= 6) v.set(1, 4, 7, p.G).set(6, 4, 7, p.G);
  if (r >= 1) for (const h of halves) h.paint(0, 6, 0, 3, 6, 7, p.D).paint(0, 6, 2, 0, 6, 2, p.TL).paint(0, 6, 5, 0, 6, 5, p.TL).paint(1, 6, 7, 1, 6, 7, p.TL).paint(1, 2, 8, 1, 2, 8, p.TL); // a riveted band
  if (r >= 2) {
    // a ridge of trim over the crown, front to back, and a gem in the brow
    v.box(3, 8, 2, 4, 8, 5, p.T).box(3, 7, 1, 4, 7, 1, p.T).box(3, 7, 6, 4, 7, 6, p.T).box(3, 6, 0, 4, 6, 0, p.T).box(3, 6, 7, 4, 6, 7, p.T);
    v.box(3, 5, 8, 4, 5, 8, p.G);
  }
  if (r >= 3) {
    for (const h of halves) h.box(-1, 0, 4, -1, 2, 7, p.P).box(-1, 0, 4, -1, 0, 7, p.T).box(-1, 2, 4, -1, 2, 7, p.L); // flared cheek guards
    v.box(1, 0, -1, 6, 1, -1, p.P).box(1, 0, -1, 6, 0, -1, p.T); // and a neck guard
  }
  if (r >= 4) {
    v.box(3, 5, 9, 4, 5, 9, p.G).set(3, 5, 9, p.core); // the brow gem stands out
    for (const h of halves) h.set(-1, 4, 5, p.G);
  }
  if (r === 3) v.box(3, 9, 1, 4, 9, 6, p.T).box(3, 10, 2, 4, 10, 5, p.TL);
  if (r === 4) {
    // a plume, sweeping back
    v.box(3, 9, 3, 4, 9, 6, p.T);
    for (const [z, y] of [[5, 9], [4, 10], [3, 11], [2, 11], [1, 11], [0, 11], [-1, 10], [-2, 9], [-2, 8]]) {
      v.box(3, y, z, 4, y, z, p.GD).box(3, y + 1, z, 4, y + 1, z, p.G).box(3, y + 2, z, 4, y + 2, z, tone(p.G, 1.15));
    }
  }
  if (r === 5) v.box(3, 9, 1, 4, 10, 6, p.T).box(3, 11, 2, 4, 11, 5, p.T).box(3, 12, 3, 4, 12, 4, p.TL).box(3, 10, 7, 4, 10, 7, p.G);
  if (r === 6) {
    for (const [z, h] of [[6, 3], [5, 5], [4, 6], [3, 5], [2, 4], [1, 3]]) for (const x of [3, 4]) flame(halves[0], x, 9, z, h - (x === 4 && z % 2 ? 1 : 0), p, 0, 0.3);
    for (const h of halves) h.paint(0, 2, 0, 7, 2, 6, p.T).paint(-1, 1, 4, -1, 1, 7, p.T); // a second line of trim
  }
  if (r >= 7) {
    // a crown: a band of trim round the dome and points standing up from it
    const band = r === 8 ? HALO : p.T;
    for (let z = 0; z <= 7; z++) for (let x = 0; x <= 7; x++) if (x === 0 || x === 7 || z === 0 || z === 7) halves[0].paint(x, 6, z, x, 6, z, band);
    for (const [x, z, h] of [[1, 7, 2], [3, 7, 4], [4, 7, 4], [6, 7, 2], [0, 4, 3], [7, 4, 3], [0, 1, 2], [7, 1, 2]]) {
      v.box(x, 7, z, x, 6 + h, z, band).set(x, 6 + h, z, r === 8 ? WHITE : p.G);
    }
    v.box(3, 6, 8, 4, 6, 8, p.G).set(3, 6, 8, p.core);
  }
  if (r === 7) for (const h of halves) horn(h, -1, 5, 5, p);
  if (r === 8) ring(v, 4, 12, 4, 4.4, WHITE, HALO);
  if (r >= 5) for (const h of halves) wing(h, -1, 4, 3, r === 8 ? 'medium' : 'small', p, true);
  if (r >= 7) star(halves[0], -1, r === 8 ? 10 : 11, 7, p);
  return v.build(0.1);
};

// The cuirass, front toward +z. Its pauldrons step out with rank and carry the set's flames and
// horns; from S, wings spread from the back.
const rankCuirass = (set, r) => {
  const p = paletteOf(set, r), v = new Vox();
  const halves = [frame(v, 0, false, 8), frame(v, 0, true, 8)];
  if (r >= 3) v.box(0, 0, 0, 7, 1, 4, p.P).box(0, 0, 0, 7, 0, 4, p.T); // a skirt of lames
  else v.box(1, 0, 0, 6, 1, 3, p.P).box(1, 0, 0, 6, 0, 3, p.T);
  v.box(0, 2, 0, 7, 2, 3, r >= 1 ? p.strap : p.D); // the belt
  v.box(0, 3, 0, 7, 10, 3, p.P).box(0, 10, 0, 7, 10, 3, p.L); // the body, its shoulders in the light
  // the breastplate stands forward: lit down its ridge, shadowed at its sides and foot
  for (let y = 4; y <= 9; y++) {
    for (let x = 1; x <= 6; x++) v.set(x, y, 4, y === 4 || x === 1 || x === 6 ? p.D : x === 3 || x === 4 || y === 9 ? p.L : p.P);
  }
  v.box(3, 10, 1, 4, 10, 2, SOOT);
  for (let z = 0; z <= 3; z++) for (let x = 2; x <= 5; x++) if (x < 3 || x > 4 || z < 1 || z > 2) v.set(x, 11, z, p.T); // the collar
  for (const h of halves) {
    h.box(-1, 10, 0, 1, 11, 3, p.P).box(-1, 11, 0, 1, 11, 3, p.L); // a pauldron capping the shoulder...
    h.box(-1, 8, 0, -1, 9, 3, p.P).box(-1, 8, 0, -1, 8, 3, p.T); // ...and hanging down the arm
    if (r >= 3) h.box(-2, 7, 0, -2, 10, 3, p.P).box(-2, 7, 0, -2, 7, 3, p.T).box(-2, 10, 0, -2, 10, 3, p.L);
    if (r >= 4) h.box(-3, 6, 0, -3, 8, 3, p.P).box(-3, 6, 0, -3, 6, 3, p.T).box(-3, 8, 0, -3, 8, 3, p.L).box(1, 12, 0, 1, 12, 3, p.T);
    if (r >= 1) h.paint(0, 2, 3, 0, 2, 3, p.TL).paint(-1, 9, 3, -1, 9, 3, p.TL).paint(0, 11, 3, 0, 11, 3, p.TL); // rivets
    if (r >= 4) h.set(-2, 9, 4, p.G).set(-2, 8, 4, p.GD);
    if (r >= 5) h.set(-2, 9, 4, p.core);
  }
  if (r >= 1) v.box(3, 2, 4, 4, 2, 4, p.T); // the buckle
  if (r >= 2) {
    for (const [x, y] of [[1, 8], [2, 7], [3, 6], [4, 6], [5, 7], [6, 8]]) v.set(x, y, 4, p.T); // an engraved chevron
    if (r >= 6) for (const [x, y] of [[1, 7], [2, 6], [3, 5], [4, 5], [5, 6], [6, 7]]) v.set(x, y, 4, p.T);
    gem(halves[0], 3, 8, 4, p);
  }
  if (r >= 5) v.box(0, 1, 5, 7, 1, 5, p.G); // a lit seam along the skirt
  if (r >= 7) for (const h of halves) h.paint(0, 3, 3, 0, 9, 3, p.T).set(0, 5, 4, p.T).set(0, 7, 4, p.T); // gold filigree down the flanks
  if (r === 6) {
    for (const h of halves) {
      flame(h, -1, 12, 1, 4, p, 0.4);
      flame(h, 0, 12, 2, 3, p, 0.4);
      flame(h, -3, 9, 1, 3, p, 0.5);
    }
  }
  if (r === 7) for (const h of halves) horn(h, -2, 11, 2, p, 'small');
  if (r >= 5) for (const h of halves) wing(h, -1, 7, -1, r === 5 ? 'small' : 'medium', p);
  if (r === 8) for (const h of halves) wing(h, -1, 2, -1, 'small', p); // a second pair below: six wings, like a seraph's
  if (r === 8) {
    ring(v, 4, 14, 2, 3.2, WHITE, HALO); // a halo where the head would be
    for (const [x, y] of [[2, 9], [1, 10], [5, 9], [6, 10]]) v.set(x, y, 4, WHITE); // rays from the heart
  }
  if (r >= 7) star(halves[1], -3, 4, 5, p);
  return v.build(0.1);
};

// A pair of vambraces: a sleeve of plate from a flared elbow (below) to a gauntleted hand.
const rankVambraces = (set, r) => {
  const p = paletteOf(set, r), v = new Vox();
  for (const [ox, flip] of [[0, false], [7, true]]) {
    const a = frame(v, ox, flip, 4);
    tube(a, 0, 3, 1, 5, 0, 3, (x, y, z) => ((z === 3 && x === 1) || (x === 0 && z === 2) ? p.L : p.P));
    if (r >= 3) tube(a, -1, 4, 0, 1, -1, 4, (x, y) => (y === 0 ? p.T : p.L)); // a flared cuff at the elbow
    else tube(a, 0, 3, 0, 0, -1, 4, () => p.T);
    tube(a, 0, 3, 6, 6, 0, 3, () => p.T); // the wrist band
    hand(a, 7, p.P, (x, k) => (k % 2 ? p.D : p.P), p.L);
    a.box(0, 9, 3, 3, 10, 3, p.P).box(0, 10, 3, 3, 10, 3, r >= 3 ? p.T : p.L); // knuckle plates
    if (r >= 1) a.paint(0, 3, 0, 3, 3, 3, p.strap).paint(1, 3, 3, 2, 3, 3, p.T).paint(0, 1, 2, 0, 1, 2, p.TL).paint(3, 1, 2, 3, 1, 2, p.TL);
    if (r >= 2) a.paint(1, 5, 3, 2, 5, 3, p.T);
    if (r >= 4) gem(a, 1, 5, 3, p);
    else if (r >= 2) gem(a, 1, 4, 3, p);
    if (r === 4) a.box(-1, 1, 1, -1, 5, 2, p.T).box(-2, 1, 1, -2, 3, 2, p.T).set(-2, 3, 1, p.TL); // a blade down the outer side
    if (r >= 6) a.paint(-1, 1, -1, 4, 1, 4, p.T);
    if (r === 6) {
      flame(a, -1, 1, 0, 4, p, 0.3, 0.3);
      flame(a, 0, 1, -1, 3, p, 0, 0.5);
    }
    if (r === 7) horn(a, -1, 1, 2, p, 'small');
    if (r >= 7) a.paint(0, 1, 2, 0, 5, 2, p.T).paint(3, 1, 2, 3, 5, 2, p.T);
    if (r >= 5) wing(a, -1, 5, 1, r === 8 ? 'medium' : 'small', p, true);
    if (r === 8) ring(v, ox + 2, 3, 2, 3.4, WHITE, HALO);
  }
  if (r >= 7) star(frame(v, 0, false, 11), 5, 12, 2, p);
  return v.build(0.1);
};

// Greaves: two legs of plate under a fauld, knee cops growing with rank.
const rankGreaves = (set, r) => {
  const p = paletteOf(set, r), v = new Vox();
  const halves = [frame(v, 0, false, 10), frame(v, 0, true, 10)];
  v.box(0, 10, 0, 9, 11, 3, p.P).box(0, 11, 0, 9, 11, 3, p.L).box(3, 11, 1, 6, 11, 2, SOOT); // the fauld, open at the waist
  v.box(0, 10, 0, 9, 10, 3, r >= 1 ? p.strap : p.T);
  if (r >= 1) v.box(4, 10, 4, 5, 10, 4, p.T);
  if (r >= 2) v.box(4, 10, 4, 4, 10, 4, p.G);
  if (r >= 3) v.box(4, 10, 5, 4, 10, 5, p.r >= 5 ? p.core : p.G);
  for (const h of halves) {
    tube(h, 0, 3, 0, 9, 0, 3, (x, y, z) => (y === 0 ? p.T : z === 3 && x === 1 && (y >= 7 || y <= 3) ? p.L : p.P));
    // a knee cop: small and plain, then from A a domed cop with a gem and a fan at its side
    if (r >= 4) {
      h.box(0, 3, 4, 3, 6, 4, p.P).box(0, 3, 4, 3, 3, 4, p.D).box(0, 6, 4, 3, 6, 4, p.L).box(1, 4, 5, 2, 5, 5, p.L);
      h.box(-1, 4, 2, -1, 5, 4, p.T);
      h.set(1, 5, 6, p.core).set(2, 5, 6, p.G).set(1, 4, 6, p.G).set(2, 4, 6, p.GD);
    } else h.box(1, 4, 4, 2, 5, 4, p.L).box(1, 4, 4, 2, 4, 4, p.D);
    if (r >= 1) h.paint(0, 8, 2, 0, 8, 2, p.TL).paint(3, 8, 2, 3, 8, 2, p.TL);
    if (r >= 2) h.paint(0, 2, 0, 3, 2, 3, p.T); // an engraved line round the shin
    if (r >= 3) {
      h.box(0, 8, 4, 3, 9, 4, p.P).box(0, 8, 4, 3, 8, 4, p.T).box(0, 9, 4, 3, 9, 4, p.L); // tassets over the thighs
      tube(h, -1, 3, 0, 0, -1, 4, () => p.T).cut(3, 0, -1).cut(3, 0, 4).set(3, 0, 0, p.T).set(3, 0, 3, p.T); // the ankles flared
    }
    if (r >= 6) h.paint(0, 1, 0, 3, 1, 3, p.T).paint(0, 9, 4, 3, 9, 4, p.T);
    if (r === 6) {
      flame(h, 0, 7, 5, 4, p, 0.4);
      flame(h, 1, 7, 5, 3, p, 0.3);
      flame(h, -1, 6, 3, 3, p, 0.6);
    }
    if (r === 7) horn(h, -1, 5, 3, p, 'small');
    if (r >= 7) h.paint(0, 3, 2, 0, 8, 2, p.T);
    if (r >= 5) wing(h, -1, r === 8 ? 7 : 8, 1, r === 8 ? 'large' : 'small', p, true);
  }
  if (r >= 7) star(halves[0], 5, 13, 2, p);
  return v.build(0.1);
};

// A pair of sabatons, toes toward the viewer: lames step down to a pointed toe.
const rankSabatons = (set, r) => {
  const p = paletteOf(set, r), v = new Vox();
  const top = r >= 4 ? 8 : 7;
  for (const [ox, flip] of [[0, false], [6, true]]) {
    const b = frame(v, ox, flip, 4);
    b.box(0, 0, 0, 3, 0, 6, p.sole).box(1, 0, 7, 2, 0, 7, p.sole);
    tube(b, 0, 3, 1, top - 1, 0, 3, (x, y, z) => (z === 3 && x === 1 ? p.L : p.P));
    for (const [z, h] of [[4, 4], [5, 3], [6, 2]]) b.box(0, 1, z, 3, h, z, p.P).box(0, h, z, 3, h, z, z % 2 ? p.P : p.L);
    b.box(1, 1, 7, 2, 1, 7, p.T); // the toe cap
    if (r >= 3) {
      tube(b, -1, 3, top, top, -1, 4, () => p.T); // a flared cuff
      b.box(1, 2, -1, 2, 2, -1, p.T).set(1, 2, -2, p.G).set(2, 2, -2, p.G); // and a spur at the heel
    } else tube(b, 0, 3, top, top, 0, 3, () => p.T);
    b.box(1, top, 1, 2, top, 2, SOOT); // the opening
    if (r >= 1) b.paint(0, 1, 5, 3, 3, 5, p.strap).paint(1, 3, 5, 2, 3, 5, p.T).paint(0, top - 2, 2, 0, top - 2, 2, p.TL).paint(3, top - 2, 2, 3, top - 2, 2, p.TL);
    if (r >= 2) b.paint(1, 2, 3, 2, 3, 3, p.T);
    if (r >= 4) b.box(0, top - 2, 4, 3, top - 1, 4, p.P).box(0, top - 1, 4, 3, top - 1, 4, p.L); // a guard over the ankle
    gem(b, 1, top - 1, r >= 4 ? 4 : 3, p, false);
    if (r >= 4) b.set(1, 4, 4, p.G).set(2, 4, 4, r >= 5 ? p.core : p.G);
    if (r >= 6) b.paint(-1, top - 3, -1, 4, top - 3, 4, p.T);
    if (r === 6) {
      flame(b, -1, top + 1, 1, 4, p, 0.5);
      flame(b, 0, top + 1, 3, 3, p, 0.4);
      flame(b, 3, top + 1, 0, 2, p, 0);
    }
    if (r === 7) horn(b, -1, top - 3, 3, p, 'small');
    if (r >= 7) b.paint(0, 1, 2, 0, top - 1, 2, p.T);
    if (r >= 5) wing(b, -1, r === 8 ? 4 : 5, 0, r === 8 ? 'medium' : 'small', p, true);
    if (r === 8) ring(v, ox + 2, 5, 2, 3.4, WHITE, HALO);
  }
  if (r >= 7) star(frame(v, 0, false, 10), 5, top + 3, 2, p);
  return v.build(0.1);
};

/**
 * Builds a voxel model of paired Guild rank pauldrons, scaling ornamentation from rank E to EX.
 *
 * How: Constructs layered outer-stepping shoulder plates in mirrored frames and adds rank-tiered
 * rivets, trim, gems, flames, horns, wings, and EX halo rings matching `rankCuirass` and `rankVambraces`.
 * Why: Keeps Guild rank promotion sets visually cohesive across all six armor slots.
 * Benefits:
 * - Distinct progression silhouettes across all 9 Guild rank tiers.
 *
 * @param {Object} set - Rank set entry from `RANK_SETS`.
 * @param {number} r - Zero-based rank index (`0` = E through `8` = EX).
 * @returns {Object} Built voxel model from `Vox.build(0.1)`.
 */
const rankPauldrons = (set, r) => {
  const p = paletteOf(set, r), v = new Vox();
  for (const [ox, flip] of [[0, false], [8, true]]) {
    const s = frame(v, ox, flip, 4);
    s.box(0, 3, 0, 3, 5, 3, p.P).box(0, 5, 0, 3, 5, 3, p.L).box(0, 3, 0, 3, 3, 3, p.T);
    s.box(-1, 1, 0, 0, 4, 3, p.P).box(-1, 1, 0, 0, 1, 3, p.T).box(-1, 4, 0, 0, 4, 3, p.L);
    if (r >= 3) s.box(-2, 0, 0, -2, 3, 3, p.P).box(-2, 0, 0, -2, 0, 3, p.T).box(-2, 3, 0, -2, 3, 3, p.L);
    if (r >= 1) s.paint(0, 4, 3, 0, 4, 3, p.TL).paint(-1, 2, 3, -1, 2, 3, p.TL);
    gem(s, 0, 4, 3, p, r >= 4);
    if (r === 6) {
      flame(s, -1, 5, 1, 4, p, 0.4);
      flame(s, 1, 6, 2, 3, p, 0.2);
    }
    if (r === 7) horn(s, -2, 4, 2, p, 'small');
    if (r >= 5) wing(s, -1, 5, 1, r === 8 ? 'medium' : 'small', p, true);
    if (r === 8) ring(v, ox + 2, 8, 2, 3.2, WHITE, HALO);
  }
  if (r >= 7) star(frame(v, 0, false, 12), 6, 9, 2, p);
  return v.build(0.1);
};

const RANK_BUILDERS = { helm: rankHelm, pauldrons: rankPauldrons, cuirass: rankCuirass, vambraces: rankVambraces, greaves: rankGreaves, sabatons: rankSabatons };

/**
 * Registers voxel item models for craftable limb/shoulder pieces, Guild rank sets, and all seven
 * creature-tier drop armor sets into model map `m`.
 *
 * How: Builds material-styled limb/shoulder models for every family in `LIMB_PIECES`, rank-scaled
 * plate models for `RANK_SETS`, and creature-tier plate/regalia models for `TIER_SETS` using each
 * tier set's `visualRank` ornament level and custom palette.
 * Why: Ensures every dropped creature-tier armor piece renders as a rich 3D voxel icon in inventory,
 * tooltips, and dropped item meshes without missing-model fallbacks.
 * Benefits:
 * - Zero duplicate voxel geometry code while giving each tier set a distinct progression silhouette.
 *
 * @param {Map<string, Object>} m - Target item model registry map.
 */
export function addArmourModels(m) {
  for (const [family, { arms, legs, shoulders: sh }] of Object.entries(LIMB_PIECES)) {
    const kind = KINDS[family] ?? 'plate';
    m.set(arms, gloves(ARMOUR_ITEMS[arms].color, kind));
    m.set(legs, trousers(ARMOUR_ITEMS[legs].color, kind));
    m.set(sh, shoulders(ARMOUR_ITEMS[sh].color, kind));
  }
  RANK_SETS.forEach((set, r) => {
    for (const [, end] of RANK_PIECES) m.set(rankPieceId(set, end), RANK_BUILDERS[end](set, r));
  });
  for (const set of TIER_SETS) {
    for (const [, end] of RANK_PIECES) m.set(tierPieceId(set, end), RANK_BUILDERS[end](set, set.visualRank));
  }
  for (const set of QUEST_SETS) {
    for (const [, end] of RANK_PIECES) m.set(questPieceId(set, end), RANK_BUILDERS[end](set, set.visualRank));
  }
}
