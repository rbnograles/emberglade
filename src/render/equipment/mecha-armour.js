// Mecha armour for the Adventurers' Guild rank sets: squared plate in white and the set's own colour
// over dark joints, in the manner of a giant robot. Each rank adds to it: ear sensors, then a V-fin
// crest that grows with every rank, chest intakes, a backpack and thrusters, knee armour and forearm
// blades, until wings fold from the back at S, the crest fans out at SS, a horn rises at SSS, and at EX
// the plate shimmers through every colour under a halo.
//
// A set with a style is a frame of its own on top of that (STYLES): the three other suits of rank EX
// (aegis, eclipse, tempest), Velaris's Sovereign's Absolution (sol) and the Warden's Ember Vigil (vigil). The lit parts of a full-face
// helm's eyes and a cuirass's core are listed in v.glow, so the wearer's model can make them shine.
//
// Every piece is drawn in the same voxel frame as the knightly pieces in armour-models.js (helm x/z
// 0..7 and y 0..8; cuirass x 0..7 with its chest on y 3..10; a limb piece x 0..3 with its outer edge
// at x = 0), so render/characters.js wears either the same way. side works as it does there: 'open'
// (helm) and 'worn' (cuirass) are the worn cuts, 'L'/'R' one of a pair, 'waist' the greaves' skirt.
import { Vox } from '../engine/voxel.js';
import { frame, tube, hand, paletteOf, wing, ring, tone, pairOf, HALO } from './armour-models.js';

const WHITE = 0xffffff, SOOT = 0x2b2b33;

// The rank set's palette with the mecha's own: W its white plate (WD in shadow), J the dark joints.
// A style may change the white plate and the joints (eclipse is gunmetal, sol ivory) and add S, the
// colour of the shins and feet (sol's are a dusky mauve).
const STYLE_PLATE = {
  aegis: { W: 0xeef1f6, WD: 0xb9c3d4, J: 0x2b3445 },
  eclipse: { W: 0x3d3947, WD: 0x2b2833, J: 0x17151c },
  tempest: { W: 0xf2f5f7, WD: 0xbfcad0, J: 0x2c3a3a },
  poseidon: { W: 0xb6e7e9, WD: 0x72aeb8, J: 0x183b4b, S: 0x247f8f },
  sol: { W: 0xf4efe4, WD: 0xd6cdbd, J: 0x34343e, S: 0xa58ea8 },
  vigil: { W: 0x2f2b31, WD: 0x1f1c22, J: 0x121014, S: 0x3a302b },
};
const mechaPalette = (set, r) => {
  const p = paletteOf(set, r);
  const J = p.ex ? 0x4a3f78 : 0x3b404b;
  const out = { ...p, style: set.style ?? null, W: p.ex ? 0xf6f3ff : 0xe8ebf0, WD: p.ex ? 0xc9c0ec : 0xb4bcc8, J, ...STYLE_PLATE[set.style] };
  out.JD = tone(out.J, 0.75);
  out.S ??= out.P;
  return out;
};
// the voxels of v in the given colours (and, if given, only those that pass keep): its lit parts
const litOf = (v, colours, keep = () => true) =>
  [...v.m.values()].filter(([x, y, z, c]) => colours.includes(c) && keep(x, y, z)).map(([x, y, z]) => `${x},${y},${z}`);
// an air intake: slats of trim between dark gaps
const vent = (f, x0, y0, x1, y1, z, p) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) f.set(x, y, z, (y - y0) % 2 ? p.J : p.T);
};

// The helm, face toward +z: a squared head with its crest on the brow. Worn ('open'), the face plate
// comes away so the wearer's own face shows; the inside of the helm left showing is dark.
const mechaHelm = (set, r, side = null) => {
  const p = mechaPalette(set, r), v = new Vox();
  const halves = [frame(v, 0, false, 8), frame(v, 0, true, 8)];
  v.box(0, 0, 0, 7, 6, 7, p.W); // the head
  v.box(1, 7, 0, 6, 7, 7, p.W).box(2, 8, 1, 5, 8, 6, p.WD); // its crown, stepped in
  v.box(0, 6, 0, 7, 6, 7, p.P).box(1, 6, 8, 6, 6, 8, p.P); // a band of colour round the brow, the brow plate
  v.box(1, 0, 8, 6, 1, 8, p.P); // the chin guard
  for (const h of halves) {
    h.box(0, 0, 8, 0, 5, 8, p.W).set(0, 0, 8, p.P); // a cheek guard
    h.paint(0, 2, 3, 0, 2, 5, p.J).paint(0, 4, 3, 0, 4, 5, p.J); // side vents
  }
  v.box(3, 6, 8, 4, 7, 8, p.P).box(3, 6, 9, 4, 6, 9, p.G); // the crest's base and its sensor
  if (r >= 5) v.set(3, 6, 9, p.core);
  if (r >= 1) for (const h of halves) h.box(-1, 2, 3, -1, 4, 4, p.T).set(-1, 3, 3, p.G).set(-1, 3, 4, p.G); // ear sensors
  if (r >= 2) halves[0].box(1, 1, -1, 6, 5, -1, p.W).paint(2, 2, -1, 5, 2, -1, p.J).paint(2, 4, -1, 5, 4, -1, p.J); // a back plate, vented
  if (r >= 3) v.box(3, 9, 2, 4, 9, 6, p.P).box(3, 10, 3, 4, 10, 5, p.L); // a ridge over the crown
  if (r >= 4) for (const h of halves) h.paint(0, 1, 8, 0, 4, 8, p.T).paint(0, 2, 8, 0, 2, 8, p.J).paint(0, 4, 8, 0, 4, 8, p.J); // trimmed cheek guards
  // the V-fin: two blades from the brow, up and out, longer and heavier with rank
  const fin = [0, 0, 2, 3, 4, 5, 5, 6, 6][r];
  for (const h of halves) {
    for (let i = 1; i <= fin; i++) {
      const c = i === fin && r >= 5 ? p.G : p.T;
      h.set(3 - i, 6 + i, 8, c).set(3 - i, 7 + i, 8, c);
      if (r >= 6) h.set(3 - i, 6 + i, 9, p.TD);
    }
    if (r === 6) for (let i = 1; i <= 3; i++) h.set(2 - i, 7 + Math.round(i * 0.5), 9, i === 3 ? p.G : p.TL); // a second, flatter pair: the crest fans out
    if (r >= 5 && p.style !== 'sol' && p.style !== 'eclipse' && p.style !== 'vigil') wing(h, -1, 4, 3, r === 8 ? 'medium' : 'small', p, true); // fins swept back from the ears
  }
  if (r >= 7 && p.style !== 'aegis' && p.style !== 'tempest' && p.style !== 'vigil') {
    // a horn rising from the brow, lit along its edge
    v.box(3, 8, 8, 4, 10, 8, p.T).box(3, 11, 8, 3, 12, 8, p.T).set(3, 13, 8, p.G);
    v.box(4, 8, 9, 4, 11, 9, p.G);
  }
  if (r === 8 && !p.style) ring(v, 4, 13, 4, 4.4, WHITE, HALO);
  STYLES[p.style]?.helm?.(v, p, halves);
  if (r >= 5) {
    // from S the helm closes over the face, a mecha's own: a white faceplate with two slanted eye
    // sensors lit in the set's glow, a ridge between them, slatted vents where a mouth would be and a
    // coloured chin under it all. Worn too: the wearer looks out through it.
    // the lenses: the set's glow, or for EX (whose glow is white on white plate) an icy blue
    const lens = p.ex ? 0x7feeff : p.G, eye = r >= 6 ? WHITE : lens;
    for (let y = 0; y <= 5; y++) for (let x = 1; x <= 6; x++) v.set(x, y, 8, p.W);
    for (const h of halves) {
      h.box(0, 3, 9, 2, 4, 9, p.J); // a dark recess for the eye...
      h.set(1, 4, 9, lens).set(2, 4, 9, eye).set(2, 3, 9, lens); // ...and the eye in it, slanting down toward the nose
      h.set(1, 5, 9, p.J).set(2, 5, 9, p.J); // shadowed under the brow
      h.box(1, 0, 8, 1, 2, 8, p.WD); // the cheek
      for (let y = 1; y <= 2; y++) h.set(2, y, 9, y % 2 ? p.J : p.WD); // the mouth vents
    }
    v.box(3, 2, 9, 4, 5, 9, p.W).box(3, 1, 9, 4, 1, 9, p.J); // the ridge down the middle, a slot under it
    v.box(2, 0, 9, 5, 0, 9, p.P).box(3, 0, 10, 4, 0, 10, p.P); // the chin, standing proud
  }
  if (side === 'open' && r < 5) {
    for (const [x, y, z] of [...v.m.values()]) if (z >= 7 && x >= 1 && x <= 6 && y <= 5) v.m.delete(`${x},${y},${z}`);
    for (let y = 0; y <= 5; y++) for (let x = 1; x <= 6; x++) v.set(x, y, 6, p.J);
  }
  // what shines: the eyes of a closed face and the sensor on its brow
  if (r >= 5) v.glow = litOf(v, [p.ex ? 0x7feeff : p.G, WHITE, p.core], (x, y, z) => z >= 9 && y >= 3 && y <= 6);
  return v;
};

// The cuirass, front toward +z: a coloured chest with intakes and a cockpit block over a white abdomen,
// a skirt in front, and from B a backpack whose thrusters and wings grow with rank. Worn ('worn'),
// nothing reaches past the body's sides: the pauldrons are the shoulders.
const mechaCuirass = (set, r, side = null) => {
  const p = mechaPalette(set, r), v = new Vox();
  const halves = [frame(v, 0, false, 8), frame(v, 0, true, 8)];
  v.box(1, 0, 0, 6, 1, 3, p.J); // the hips
  v.box(0, 2, 0, 7, 2, 3, p.J); // the waist joint
  v.box(1, 3, 0, 6, 4, 3, p.W); // the abdomen
  for (let y = 3; y <= 4; y++) for (let x = 2; x <= 5; x++) v.set(x, y, 4, x === 2 || x === 5 || y === 3 ? p.WD : p.W);
  v.box(0, 5, 0, 7, 10, 3, p.P).box(0, 10, 0, 7, 10, 3, p.L); // the chest, its shoulders in the light
  for (let y = 5; y <= 9; y++) for (let x = 0; x <= 7; x++) v.set(x, y, 4, y === 5 ? p.D : y === 9 ? p.L : p.P); // the chest plate
  v.box(3, 6, 5, 4, 8, 5, p.W).box(3, 9, 5, 4, 9, 5, p.WD); // the cockpit block
  v.box(1, 11, 0, 6, 11, 3, p.W).box(3, 11, 1, 4, 11, 2, SOOT); // the collar
  for (const h of halves) {
    h.box(0, 0, 4, 2, 2, 4, p.W).paint(0, 0, 4, 2, 0, 4, p.P); // a skirt plate, its hem coloured
    if (r >= 1) vent(h, 1, 7, 2, 8, 5, p); // an intake each side of the chest
    if (r >= 3) h.box(0, 0, 0, 0, 2, 3, p.W); // side skirts
    if (r >= 5) vent(h, 1, 6, 2, 8, 5, p);
    if (r >= 7) h.paint(0, 5, 4, 0, 9, 4, p.G); // lit seams down the chest's edges
  }
  v.box(3, 0, 4, 4, 1, 4, p.P); // between the skirt plates
  if (r >= 4) v.box(3, 7, 6, 4, 8, 6, p.G).set(3, 8, 6, r >= 5 ? p.core : p.G); // a core in the cockpit block
  if (r >= 2) v.box(2, 5, -1, 5, 9, -1, p.J).box(2, 6, -2, 5, 8, -2, p.W); // a backpack
  if (r >= 3) for (const h of halves) h.box(2, 4, -2, 2, 5, -2, p.J).set(2, 4, -3, p.G); // thrusters
  if (r >= 5 && !p.style) for (const h of halves) wing(h, 1, 6, -3, r === 5 ? 'small' : 'medium', p, true); // wings folded back
  if (r === 8 && !p.style) {
    for (const h of halves) wing(h, 1, 1, -3, 'small', p, true); // a second pair below: six wings, like a seraph's
    for (const [x, y] of [[2, 9], [1, 10], [5, 9], [6, 10]]) v.set(x, y, 4, WHITE); // rays from the heart
  }
  STYLES[p.style]?.cuirass?.(v, p, halves);
  if (side === 'worn') for (const [x, y, z] of [...v.m.values()]) if ((x < 0 || x > 7) && z > -3) v.m.delete(`${x},${y},${z}`);
  if (r >= 4) v.glow = litOf(v, [p.G, p.core], (x, y, z) => z >= 5 && y >= 4);
  return v;
};

// A pair of pauldrons: a broad block over each shoulder with a white plate hanging down the arm.
const mechaPauldrons = (set, r, side = null) => {
  const p = mechaPalette(set, r), v = new Vox();
  for (const [ox, flip] of pairOf([[0, false], [8, true]], side)) {
    const s = frame(v, ox, flip, 4);
    s.box(-1, 3, -1, 3, 6, 4, p.P).box(-1, 6, -1, 3, 6, 4, p.L); // the block, lit on top
    s.box(-2, 1, -1, -2, 6, 4, p.W).box(-2, 1, -1, -2, 1, 4, p.WD); // the outer plate
    s.box(-1, 2, -1, 3, 2, 4, p.J); // the joint beneath
    if (r >= 1) s.box(-2, 4, -1, -2, 4, 4, p.T); // a stripe along the outer plate
    if (r >= 2) vent(s, 0, 4, 2, 5, 5, p); // intakes in front
    if (r >= 3) s.box(0, 7, 0, 2, 7, 3, p.W); // a second plate on top
    if (r >= 4) s.box(-3, 3, 1, -3, 4, 2, p.J).set(-4, 3, 1, p.G).set(-4, 4, 2, p.G); // a thruster on the outer side
    if (r >= 5) s.box(-1, 7, -1, -1, 9, -1, p.T).set(-1, 10, -1, p.G); // a fin standing up behind
    if (r === 6) s.box(1, 8, -1, 1, 9, -1, p.T).set(1, 10, -1, p.G);
    if (r === 7) s.box(-2, 7, 1, -2, 10, 2, p.T).set(-2, 11, 1, p.G); // a spike
    if (r === 8 && !p.style) wing(s, -2, 6, -1, 'small', p, true);
    STYLES[p.style]?.pauldron?.(s, p, flip);
  }
  return v;
};

// A pair of vambraces: a white forearm under a coloured plate, from a dark elbow joint (below) to a
// dark mechanical hand.
const mechaVambraces = (set, r, side = null) => {
  const p = mechaPalette(set, r), v = new Vox();
  for (const [ox, flip] of pairOf([[0, false], [7, true]], side)) {
    const a = frame(v, ox, flip, 4);
    tube(a, 0, 3, 0, 1, 0, 3, () => p.J); // the elbow
    tube(a, 0, 3, 2, 6, 0, 3, (x, y, z) => (z === 3 && x === 1 ? p.WD : p.W)); // the forearm
    a.box(0, 2, 4, 3, 6, 4, p.P).box(0, 6, 4, 3, 6, 4, p.L); // its plate
    if (r >= 1) a.paint(0, 4, 4, 3, 4, 4, p.T);
    if (r >= 3) tube(a, -1, 4, 5, 6, -1, 4, (x, y) => (y === 6 ? p.T : p.P)); // a cuff flaring at the wrist
    hand(a, 7, p.J, (x, k) => (k % 2 ? p.JD : p.J), p.WD);
    a.box(0, 9, 3, 3, 10, 3, p.W).box(0, 10, 3, 3, 10, 3, r >= 3 ? p.T : p.WD); // knuckle plates
    if (r >= 2) a.set(1, 3, 5, p.G).set(2, 3, 5, p.G); // a lit stud
    if (r >= 4) {
      // a blade down the outer side, longer with rank
      const top = r >= 6 ? 7 : 5;
      a.box(-1, 1, 1, -1, top, 2, p.T).set(-1, top + 1, 1, p.G);
    }
    if (r === 7) a.box(-2, 2, 1, -2, 4, 1, p.T);
    if (r === 8 && !p.style) {
      wing(a, -1, 5, 1, 'medium', p, true);
      ring(v, ox + 2, 3, 2, side ? 2.9 : 3.4, WHITE, HALO);
    }
    STYLES[p.style]?.vambrace?.(a, p, flip);
  }
  return v;
};

// Greaves: a skirt at the waist over two legs, white at the thigh and coloured at the shin and knee.
// side: 'waist' only the skirt, 'L'/'R' only that leg.
const mechaSkirt = (v, p, r) => {
  const halves = [frame(v, 0, false, 10), frame(v, 0, true, 10)];
  v.box(0, 10, 0, 9, 11, 3, p.J); // the waist
  for (const h of halves) {
    h.box(0, 8, 4, 3, 11, 4, p.W).box(0, 8, 4, 3, 8, 4, p.P).box(0, 11, 4, 3, 11, 4, p.L); // a front skirt plate
    if (r >= 2) h.box(-1, 8, 0, -1, 11, 3, p.W).box(-1, 8, 0, -1, 8, 3, p.P); // a side skirt
    if (r >= 5) h.paint(1, 9, 4, 2, 10, 4, p.T);
  }
  v.box(4, 9, 4, 5, 11, 4, p.P);
  if (r >= 4) v.box(4, 10, 5, 5, 10, 5, p.G);
  STYLES[p.style]?.skirt?.(v, p, halves);
};
const mechaLeg = (h, p, r) => {
  tube(h, 0, 3, 0, 0, 0, 3, () => p.J); // the ankle
  tube(h, 0, 3, 1, 9, 0, 3, (x, y, z) => (z === 3 && x === 1 && y >= 6 ? p.WD : p.W)); // shin and thigh
  h.box(0, 1, 4, 3, 4, 4, p.P).box(0, 1, 4, 3, 1, 4, p.D); // the shin plate
  h.box(0, 5, 4, 3, 6, 5, p.P).box(0, 6, 4, 3, 6, 5, p.L); // knee armour, standing forward
  if (r >= 1) h.box(1, 7, 4, 2, 8, 4, p.T); // a trim on the thigh
  if (r >= 2) h.box(0, 1, -1, 3, 4, -1, p.W); // the calf
  if (r >= 3) h.set(1, 2, -2, p.G).set(2, 2, -2, p.G).set(1, 3, -2, p.J).set(2, 3, -2, p.J); // calf thrusters
  if (r >= 4) h.box(1, 6, 6, 2, 7, 6, p.T); // a spike on the knee
  if (r >= 6) h.paint(0, 2, 4, 3, 2, 4, p.T);
  if (r >= 7) h.paint(0, 1, 3, 0, 9, 3, p.G); // a lit seam
  if (r === 8 && !p.style) wing(h, -1, 6, 1, 'medium', p, true);
  STYLES[p.style]?.leg?.(h, p);
};
const mechaGreaves = (set, r, side = null) => {
  const p = mechaPalette(set, r), v = new Vox();
  if (side === null || side === 'waist') mechaSkirt(v, p, r);
  const legs = side === 'waist' ? [] : side === 'L' ? [frame(v, 0, false, 10)] : side === 'R' ? [frame(v, 0, true, 10)] : [frame(v, 0, false, 10), frame(v, 0, true, 10)];
  for (const h of legs) mechaLeg(h, p, r);
  return v;
};

// A pair of sabatons, toes toward the viewer: a white foot with a coloured toe cap and heel, a
// coloured ankle and a guard over the instep.
const mechaSabatons = (set, r, side = null) => {
  const p = mechaPalette(set, r), v = new Vox();
  const top = r >= 4 ? 7 : 6;
  for (const [ox, flip] of pairOf([[0, false], [6, true]], side)) {
    const b = frame(v, ox, flip, 4);
    b.box(0, 0, -1, 3, 0, 7, p.J).box(1, 0, 8, 2, 0, 8, p.J); // the sole
    b.box(0, 1, 0, 3, 2, 5, p.W); // the foot
    b.box(0, 1, 6, 3, 2, 7, p.P).box(1, 1, 8, 2, 1, 8, p.P); // the toe cap, pointed
    b.box(0, 1, -1, 3, 2, -1, p.P); // the heel
    tube(b, 0, 3, 3, top, 0, 3, (x, y, z) => (z === 3 && x === 1 ? p.L : p.P)); // the ankle
    b.box(0, 3, 4, 3, 5, 4, p.W).box(0, 5, 4, 3, 5, 4, p.WD); // a guard over the instep
    if (r >= 1) b.box(1, 3, 5, 2, 3, 5, p.T);
    if (r >= 3) tube(b, -1, 4, top, top, -1, 4, () => p.T); // a flared cuff
    if (r >= 4) b.set(1, 1, -2, p.G).set(2, 1, -2, p.G); // a lit spur at the heel
    if (r >= 6) b.paint(0, 2, 0, 3, 2, 5, p.T);
    if (r === 7) b.box(-1, 3, 2, -1, 5, 2, p.T);
    if (r === 8 && !p.style) {
      wing(b, -1, 4, 0, 'medium', p, true);
      ring(v, ox + 2, 5, 2, side ? 2.9 : 3.4, WHITE, HALO);
    }
    STYLES[p.style]?.sabaton?.(b, p);
  }
  return v;
};

// ---------- the styled frames ----------
// Each adds to the mecha pieces above, in the same frames: helm(v, p, halves), cuirass(v, p, halves),
// pauldron(s, p, flip), vambrace(a, p, flip), skirt(v, p, halves), leg(h, p) and sabaton(b, p).
// flip: the right-hand piece of a pair, the one the left arm wears (render/characters.js).
const STYLES = {
  // Aegis Prime: a guardian. A gold crest fin runs over the crown, wing binders spread from the back,
  // broad shield pauldrons, a tower shield on the left forearm and heavy knee plates.
  aegis: {
    helm(v, p, halves) {
      v.box(3, 9, 1, 4, 11, 7, p.T).box(3, 12, 2, 4, 12, 6, p.TL).box(3, 12, 7, 4, 13, 7, p.G); // the crest fin
      for (const h of halves) h.box(-1, 1, 2, -1, 6, 6, p.P).box(-1, 6, 2, -1, 6, 6, p.T); // broad ear plates
      ring(v, 4, 14, 4, 4.4, p.G, p.T);
    },
    cuirass(v, p, halves) {
      for (const h of halves) {
        h.set(1, 9, 5, p.T).set(2, 8, 5, p.T); // a gold chevron over the chest
        h.box(0, 10, 4, 1, 11, 4, p.T); // gold collar plates
      }
      v.box(2, 5, -3, 5, 10, -3, p.P).box(2, 10, -3, 5, 10, -3, p.T); // a slab of armour on the backpack
      for (const h of halves) {
        // a wing binder: a broad white plate spreading out and up from the backpack, a stripe of blue
        // down its back cut by gold chevrons, panel seams across it, gold along its top edge, vernier
        // thrusters under it, a lit point at its tip and a thruster at its root
        h.box(1, 6, -3, 1, 8, -3, p.J);
        for (let i = 0; i <= 7; i++) {
          const x = 1 - i, y0 = 5 + (i >> 1), y1 = 9 + Math.round(i * 0.6), mid = Math.round((y0 + y1) / 2);
          h.box(x, y0, -4, x, y1 - 1, -4, i === 7 ? p.T : p.W).set(x, y1, -4, p.T);
          if (i >= 1 && i <= 6) h.box(x, mid - 1, -5, x, mid, -5, p.P);
          if (i === 2 || i === 5) h.box(x, y0, -4, x, mid - 2, -4, p.WD); // a panel seam
          if (i === 3 || i === 6) h.set(x, mid + 1, -5, p.T); // a chevron on the stripe
          if (i === 3 || i === 6) h.set(x, y0 - 1, -4, p.J).set(x, y0 - 2, -4, p.G); // a vernier thruster
        }
        h.set(-7, 13, -4, p.G); // the lit point at the tip
        h.box(0, 4, -5, 1, 5, -5, p.J).set(0, 3, -5, p.G).set(1, 3, -5, p.G);
      }
    },
    pauldron(s, p) {
      s.box(-3, 0, -2, -3, 8, 5, p.P); // a shield over the shoulder
      s.box(-3, 8, -2, -3, 8, 5, p.T).box(-3, 0, -2, -3, 0, 5, p.T).box(-3, 1, -2, -3, 7, -2, p.T).box(-3, 1, 5, -3, 7, 5, p.T);
      s.box(-4, 3, 1, -4, 5, 2, p.T).set(-4, 4, 1, p.G).set(-4, 4, 2, p.G); // its boss
    },
    vambrace(a, p, flip) {
      if (!flip) {
        a.box(-1, 2, 0, -1, 5, 3, p.P);
        return;
      }
      // the tower shield, on the left arm
      a.box(-2, -1, -2, -2, 10, 5, p.P);
      a.box(-2, -1, -2, -2, -1, 5, p.T).box(-2, 10, -2, -2, 10, 5, p.T).box(-2, 0, -2, -2, 9, -2, p.T).box(-2, 0, 5, -2, 9, 5, p.T);
      a.box(-3, 3, 1, -3, 6, 2, p.T).box(-3, 4, 1, -3, 5, 2, p.G);
    },
    leg(h, p) {
      h.box(-1, 4, 4, 4, 7, 6, p.P).box(-1, 7, 4, 4, 7, 6, p.T).box(1, 5, 7, 2, 6, 7, p.G); // heavy knee plates
    },
    sabaton(b, p) {
      b.box(-1, 2, 0, -1, 6, 4, p.P).box(-1, 6, 0, -1, 6, 4, p.T);
    },
  },
  // Eclipse Reaver: a hunter in gunmetal and blood red. Horns sweep back from the temples under a
  // dark eclipse ring, bat wings spread from the back, spikes rise from the shoulders, a spiked
  // shield rides the left arm and claws reach past the fingers.
  eclipse: {
    helm(v, p, halves) {
      for (const h of halves) {
        // a horn from each temple, out, back and up
        [[-1, 6, 4], [-2, 7, 3], [-3, 8, 3], [-3, 9, 2], [-4, 10, 1], [-4, 11, 0], [-4, 12, -1]].forEach(([x, y, z], i) => {
          h.set(x, y, z, i >= 5 ? p.G : i >= 3 ? p.T : p.W);
          if (i < 5) h.set(x, y, z + 1, i >= 3 ? p.TD : p.WD);
        });
        h.set(0, 1, 9, p.T); // fangs at the jaw
      }
      ring(v, 4, 14, 4, 4.2, p.J, p.G);
    },
    cuirass(v, p, halves) {
      for (const h of halves) {
        h.set(1, 12, 1, p.T).set(1, 13, 1, p.G).set(2, 12, 2, p.T); // spines at the collar
        for (let y = 3; y <= 4; y++) h.set(1, y, 4, p.P); // red ribs down the abdomen
        // a bat wing: a gunmetal arm reaching out and up, a red membrane under it cut into claws, a
        // finger bone running down behind the membrane to each claw, dark veins between the fingers,
        // and a lit thumb claw at the bend
        const arm = [9, 10, 10, 11, 11, 12, 12, 13, 13], hem = [6, 5, 7, 4, 6, 3, 6, 5, 9];
        h.box(1, 8, -2, 2, 9, -2, p.W);
        arm.forEach((top, i) => {
          const x = 1 - i;
          h.box(x, hem[i], -3, x, top - 1, -3, p.P).box(x, top, -4, x, top, -3, p.W);
          if (hem[i] < hem[i - 1] && hem[i] < (hem[i + 1] ?? 99)) {
            h.set(x, hem[i], -3, p.T);
            h.box(x, hem[i] + 1, -4, x, top - 1, -4, p.WD); // the finger bone
          } else if (top - hem[i] >= 4) h.set(x, Math.round((hem[i] + top) / 2), -3, p.D); // a vein
        });
        h.set(-8, 14, -3, p.G);
        h.set(-4, 12, -4, p.T).set(-4, 13, -4, p.G); // the thumb claw
      }
    },
    pauldron(s, p) {
      for (const z of [0, 2, 4]) {
        const top = z === 2 ? 11 : 9;
        s.box(-2, 7, z, -2, top - 1, z, p.T).set(-2, top, z, p.G);
      }
    },
    vambrace(a, p, flip) {
      if (flip) {
        // a spiked crimson shield rimmed in gunmetal, pointed toward the hand, with a red eye
        a.box(-2, 0, -1, -2, 9, 4, p.P);
        a.box(-2, 0, -1, -2, 0, 4, p.W).box(-2, 9, -1, -2, 9, 4, p.W).box(-2, 1, -1, -2, 8, -1, p.W).box(-2, 1, 4, -2, 8, 4, p.W);
        a.box(-2, 10, 0, -2, 10, 3, p.W).box(-2, 11, 1, -2, 11, 2, p.T);
        a.set(-2, -1, -1, p.T).set(-2, -2, -2, p.G).set(-2, -1, 4, p.T).set(-2, -2, 5, p.G);
        a.box(-3, 4, 1, -3, 5, 2, p.G);
      }
      for (const x of [0, 3]) a.box(x, 11, 3, x, 13, 3, p.T).set(x, 14, 3, p.G); // claws past the fingers
      a.box(-1, -2, 1, -1, -1, 2, p.T).set(-1, -3, 1, p.G); // a spike at the elbow
    },
    leg(h, p) {
      h.box(1, 6, 6, 2, 7, 7, p.T).box(1, 7, 8, 2, 7, 8, p.G); // a long spike from the knee
    },
    sabaton(b, p) {
      b.box(1, 1, 9, 2, 1, 10, p.T).set(1, 1, 11, p.G); // a claw at the toe
    },
  },
  // Tempest Zero: speed. Long antennae swept back from the head, angel wings of long feathers spread
  // wide, a slim shield on the left arm, thrusters on everything.
  tempest: {
    helm(v, p, halves) {
      for (const h of halves) for (let i = 0; i <= 6; i++) h.set(-1, 6 + (i >> 1), 3 - i, i === 6 ? p.G : p.T); // antennae
    },
    cuirass(v, p, halves) {
      for (const h of halves) {
        wing(h, 0, 5, -3, 'large', p); // angel wings spread wide, of long feathers
        wing(h, 0, 1, -3, 'medium', p);
        h.box(1, 2, -3, 2, 4, -3, p.J).set(1, 1, -3, p.G).set(2, 1, -3, p.G); // twin thrusters
      }
    },
    pauldron(s, p) {
      s.box(0, 7, -2, 2, 8, -1, p.J).set(1, 9, -2, p.G); // a thruster pointing up
      s.box(-2, 6, -4, -2, 7, -1, p.T).set(-2, 8, -4, p.G); // a fin swept back
    },
    vambrace(a, p, flip) {
      if (!flip) {
        a.box(-2, 1, 0, -2, 6, 3, p.W).box(-2, 0, 1, -2, 0, 2, p.G); // a thruster pod
        return;
      }
      // a long slim shield, white with an emerald stripe, pointed toward the hand
      a.box(-2, -2, 0, -2, 9, 3, p.W).box(-2, -2, 1, -2, 9, 2, p.P);
      a.box(-2, 10, 1, -2, 11, 2, p.W).set(-2, 12, 1, p.T).set(-2, 12, 2, p.T);
      a.box(-2, -3, 0, -2, -3, 3, p.T);
    },
    leg(h, p) {
      h.box(0, 1, -2, 3, 5, -2, p.J).set(1, 0, -2, p.G).set(2, 0, -2, p.G); // big calf thrusters
      h.box(-1, 3, 0, -1, 8, 0, p.T); // a fin down the outside
    },
    sabaton(b, p) {
      b.box(0, 1, -3, 3, 3, -2, p.J).set(1, 1, -4, p.G).set(2, 1, -4, p.G); // heel thrusters
    },
  },
  // Poseidon: sea-glass plate, gold trident, and swept fins shaped by the deep current.
  poseidon: {
    helm(v, p, halves) {
      v.box(3, 9, 9, 4, 14, 9, p.T).box(0, 12, 9, 1, 13, 9, p.G).box(6, 12, 9, 7, 13, 9, p.G);
      v.box(1, 10, 9, 1, 12, 9, p.T).box(6, 10, 9, 6, 12, 9, p.T).set(3, 15, 9, p.G).set(4, 15, 9, p.G);
      for (const h of halves) h.box(-1, 2, 2, -1, 5, 6, p.T).set(-1, 6, 4, p.G);
      ring(v, 4, 15, 4, 4.2, p.G, p.T);
    },
    cuirass(v, p, halves) {
      // Three gold prongs over a sea-glass chest medallion.
      v.box(3, 5, 9, 4, 9, 9, p.G).box(1, 9, 9, 6, 9, 9, p.T);
      v.box(1, 10, 9, 1, 12, 9, p.T).box(6, 10, 9, 6, 12, 9, p.T);
      v.box(2, 6, 9, 5, 8, 9, p.P).set(3, 7, 10, p.G).set(4, 7, 10, p.G);
      for (const h of halves) {
        h.box(0, 9, 4, 1, 10, 4, p.G);
        h.box(1, 6, -3, 1, 9, -3, p.T).box(0, 8, -4, 1, 10, -4, p.P).set(0, 11, -4, p.G);
      }
    },
    pauldron(s, p) {
      s.box(-2, 6, -1, -2, 9, 3, p.T).set(-2, 10, 1, p.G);
      s.box(-3, 2, 0, -3, 5, 2, p.P);
    },
    vambrace(a, p) {
      a.paint(0, 5, 4, 3, 5, 4, p.G).paint(0, 3, 5, 3, 3, 5, p.T);
      a.set(1, 7, 4, p.G).set(2, 7, 4, p.G);
    },
    skirt(v, p, halves) {
      for (const h of halves) h.paint(0, 7, 4, 3, 7, 4, p.T).set(1, 6, 5, p.G);
    },
    leg(h, p) {
      h.box(-1, 3, -2, -1, 6, -2, p.T).set(-1, 7, -2, p.G);
    },
    sabaton(b, p) {
      b.box(0, 3, 5, 3, 3, 7, p.T).set(1, 3, 8, p.G).set(2, 3, 8, p.G);
    },
  },
  // Sol, Velaris's Sovereign's Absolution, after its design sheet: ivory plate over dark joints, a
  // gold crown crest, a sun burning in the chest, gold blades reaching out from the shoulders, round
  // lit joints, a long gold sword hanging at the front, and dusky mauve shins.
  sol: {
    helm(v, p, halves) {
      for (const h of halves) {
        // crown blades rising and flaring from the temples
        [[0, 6, 7], [-1, 7, 7], [-1, 8, 6], [-2, 9, 6], [-2, 10, 5]].forEach(([x, y, z], i) => h.set(x, y, z, i === 4 ? p.G : p.T));
      }
      ring(v, 4, 15, 4, 4.8, HALO, p.G);
    },
    cuirass(v, p) {
      // the sun: a burning ring with a white heart, over the cockpit
      for (let y = 5; y <= 10; y++) {
        for (let x = 1; x <= 6; x++) {
          const d = Math.hypot(x + 0.5 - 4, y + 0.5 - 7.5);
          if (d < 1.2) v.set(x, y, 6, p.core);
          else if (d < 2.4) v.set(x, y, 5, d > 1.8 ? p.G : p.T);
        }
      }
      v.box(3, 0, 5, 4, 4, 5, p.T).box(3, 4, 5, 4, 4, 5, p.TL); // the gold tabard down the front
    },
    pauldron(s, p) {
      // a gold blade reaching straight out from the shoulder, burning to a point
      for (let i = 0; i < 8; i++) {
        const x = -3 - i, y0 = i < 5 ? 4 : 5, y1 = i < 3 ? 6 : 5, c = i >= 6 ? p.G : i >= 4 ? p.TL : p.T;
        s.box(x, y0, 1, x, y1, 2, c);
      }
      s.box(0, 7, 1, 0, 9, 2, p.T).set(0, 10, 1, p.G); // a spike rising beside the head
      s.box(0, 3, 5, 2, 4, 5, p.G).set(1, 3, 5, p.core); // the round lit joint in front
    },
    vambrace(a, p) {
      a.box(-1, 0, 1, -1, 1, 2, p.G); // a lit elbow joint
      for (const x of [0, 2]) a.set(x, 11, 3, p.T); // gold rings on the claws
    },
    skirt(v, p) {
      // the long gold sword hanging at the front: a guard at the waist, a blade with a lit line down it
      v.box(2, 11, 5, 7, 11, 5, p.T).box(4, 12, 5, 5, 12, 5, p.G);
      for (let y = 1; y <= 10; y++) v.box(3, y, 5, 6, y, 5, y % 3 === 0 ? p.TL : p.T).box(4, y, 6, 5, y, 6, y > 2 ? p.G : p.T);
      v.box(4, -1, 5, 5, 0, 5, p.T).box(4, -2, 5, 5, -2, 5, p.G);
    },
    leg(h, p) {
      h.box(0, 1, 4, 3, 4, 4, p.S).box(0, 5, 4, 3, 6, 5, p.S); // dusky shins and knees
      h.box(1, 5, 6, 2, 6, 6, p.G); // a lit knee joint
    },
    sabaton(b, p) {
      b.box(0, 1, 6, 3, 2, 7, p.S).box(1, 1, 8, 2, 1, 9, p.S); // pointed mauve toes
      tube(b, 0, 3, 3, 6, 0, 3, () => p.S);
      b.set(1, 3, -1, p.T).set(1, 4, -2, p.T).set(1, 5, -3, p.G); // a spur swept up from the heel
    },
  },
  // Ember Vigil: the last warden's suit (Oswin Lastlight, docs/world-lore.md), never made at a bench.
  // Soot-black plate edged in old gold: a crown of gold tines round a crest of flame, a hearth burning
  // behind a gold grille where the others carry a cockpit, a brazier carried on the back, gold-edged
  // lames stepping down the shoulders, a tabard at the waist and a lantern-shield on the left arm.
  vigil: {
    helm(v, p, halves) {
      v.box(0, 6, 0, 7, 6, 7, p.T); // an old-gold band round the brow
      for (const h of halves) {
        // crown tines on the crown's edge, tallest at the back, each tipped in ember
        for (const [z, tall] of [[1, 3], [4, 2], [6, 1]]) h.box(1, 8, z, 1, 7 + tall, z, p.T).set(1, 8 + tall, z, p.G);
        h.box(-1, 5, 1, -1, 6, 6, p.TD); // gold rims over the ears
      }
      // the crest: a flame licking up from the crown in three tongues, white at its heart
      v.box(3, 9, 2, 4, 12, 4, p.G).box(3, 13, 3, 4, 14, 3, p.core).set(3, 15, 3, p.G);
      v.box(3, 9, 5, 3, 10, 5, p.G).box(4, 9, 1, 4, 11, 1, p.G);
    },
    cuirass(v, p, halves) {
      // the hearth: a fire behind a gold grille in the chest
      v.box(2, 5, 5, 5, 9, 5, p.T); // the grille's frame
      v.box(3, 6, 5, 4, 8, 5, p.G).box(3, 7, 5, 4, 7, 5, p.core); // the fire, white at its heart
      for (const x of [2, 5]) v.box(x, 6, 6, x, 8, 6, p.TD); // the grille's bars, standing proud
      v.box(2, 9, 6, 5, 9, 6, p.TD); // and its lintel
      for (const h of halves) {
        h.box(0, 11, 0, 1, 13, 3, p.W).box(0, 13, 0, 1, 13, 3, p.T); // a high collar, rimmed in gold
        h.paint(0, 5, 4, 0, 9, 4, p.T); // gold edges down the chest
      }
      // the brazier on its back: a gold bowl on the backpack, a fire always burning in it
      v.box(1, 10, -4, 6, 10, -2, p.T).box(2, 9, -3, 5, 9, -3, p.TD); // the bowl and its foot
      v.box(2, 11, -4, 5, 12, -2, p.G).box(3, 13, -3, 4, 14, -3, p.G).set(3, 15, -3, p.core).set(4, 14, -4, p.core); // the flames
    },
    pauldron(s, p) {
      s.box(-3, 2, -1, -3, 5, 4, p.W).box(-3, 2, -1, -3, 2, 4, p.T); // a second lame over the outer plate, gold-edged
      s.box(-4, 1, 0, -4, 3, 3, p.W).box(-4, 1, 0, -4, 1, 3, p.T); // and a third, lower
      s.box(0, 7, 0, 2, 7, 3, p.T).set(1, 8, 1, p.G).set(1, 8, 2, p.G); // gold over the top plate, an ember stud
    },
    vambrace(a, p, flip) {
      if (flip) {
        // the warden's lantern-shield: a tall soot plate rimmed in gold, a hearth-light behind two bars
        a.box(-2, 0, -1, -2, 10, 4, p.W);
        a.box(-2, 0, -1, -2, 0, 4, p.T).box(-2, 10, -1, -2, 10, 4, p.T).box(-2, 1, -1, -2, 9, -1, p.T).box(-2, 1, 4, -2, 9, 4, p.T);
        a.box(-3, 4, 1, -3, 6, 2, p.G).box(-3, 5, 1, -3, 5, 2, p.core); // the light
        a.box(-4, 4, 1, -4, 4, 2, p.TD).box(-4, 6, 1, -4, 6, 2, p.TD); // its bars
      }
      a.paint(0, 2, 4, 3, 2, 4, p.T); // a gold band at the elbow
    },
    skirt(v, p) {
      // a tabard hanging before the legs, edged in gold, an ember flame on it
      v.box(3, 5, 5, 6, 11, 5, p.P).box(3, 5, 5, 6, 5, 5, p.T).box(3, 6, 5, 3, 11, 5, p.T).box(6, 6, 5, 6, 11, 5, p.T);
      v.box(4, 8, 6, 5, 9, 6, p.G).set(4, 10, 6, p.G);
    },
    leg(h, p) {
      h.box(0, 6, 4, 3, 6, 5, p.T); // gold over the knee
      h.box(0, 1, 4, 3, 1, 4, p.T); // and round the shin's hem
    },
    sabaton(b, p) {
      b.box(0, 1, 6, 3, 2, 7, p.T).box(1, 1, 8, 2, 1, 8, p.T); // gold toe caps
    },
  },
};

export const MECHA_BUILDERS = Object.freeze({
  helm: mechaHelm, pauldrons: mechaPauldrons, cuirass: mechaCuirass, vambraces: mechaVambraces, greaves: mechaGreaves, sabatons: mechaSabatons,
});
