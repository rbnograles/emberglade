import { Vox } from './voxel.js';
import { EYE, BONE, WHITE, coat, pair, part } from './animals.js';

// The mythical creatures (see game/mythics.js), sculpted as rigs like every other creature: a body
// plus parts the view moves on their pivots. All face +x and are symmetric about z = 0.
// Thirty-six of them come from five builders, each a kind of body that a recipe dresses up:
//   beast    four legs: lions, wolves, bears, stags, dragons (with a neck and wings)
//   giant    upright on two legs: trolls, giants, wraiths (robed, with no legs)
//   bird     two legs, wings and a beak
//   serpent  a long low body with a big head
//   and three one-offs: the shark, the kraken and the scorpion.
// As with the common creatures, each is told apart by outline and colour first: one main colour in
// three tones, a dark for the limbs, one accent, and the heads, horns and claws drawn oversized.
export const limb = (kind, phase, pivot, v) => ({ kind, phase, pivot, v });
export const shade = (hex, k) => {
  const f = (s) => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * k)));
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
export const tones = (c, seed) => coat([c, shade(c, 0.88), shade(c, 1.1)], seed);
// a coat with a paler belly at and below height y
export const bellied = (c, seed, under, y) => {
  const top = tones(c, seed);
  return (x, vy, z) => (vy <= y ? under : top(x, vy, z));
};
// a box on one side of the creature: side 0 is +z, side 1 its mirror image
export const sbox = (v, side, x0, y0, z0, x1, y1, z1, c) => (side ? v.box(x0, y0, -1 - z1, x1, y1, -1 - z0, c) : v.box(x0, y0, z0, x1, y1, z1, c));
const glowOf = (c) => shade(c, 0.22);

/**
 * How: Step the wing outward from the shoulder, with overlapping flight feathers on feathered rigs.
 * Why: A bird's spread wings should read clearly during a dive or takeoff.
 * Benefits: Feathers are part of the wing mesh and follow its existing pivot.
 * @param {number} side Which wing to mirror.
 * @param {number} y Shoulder height.
 * @param {number} z0 Shoulder offset.
 * @param {number} span Wing span in voxels.
 * @param {number} c Wing color.
 * @param {number} edge Trailing edge color.
 * @param {boolean} [feathered] Sculpt overlapping flight feathers.
 * @returns {Object} Wing part.
 */
export function wing(side, y, z0, span, c, edge, feathered = false) {
  const v = new Vox();
  for (let i = 0; i < span; i++) {
    const up = y + (i >> 1), back = -3 - (i < span - 2 ? 1 : 0) + (i >> 2), front = 1 - (i >> 1);
    sbox(v, side, back, up, z0 + i, Math.max(back, front), up, z0 + i, c);
    sbox(v, side, back, up, z0 + i, back, up, z0 + i, edge); // the trailing feathers
    if (feathered && i > 1) {
      const length = i === span - 1 ? 1 : i % 2 === 0 ? 3 : 2;
      sbox(v, side, back - length, up, z0 + i, back - 1, up, z0 + i, shade(c, 0.8));
      sbox(v, side, back - length, up, z0 + i, back - length, up, z0 + i, edge);
      sbox(v, side, back + 1, up + 1, z0 + i, back + 1, up + 1, z0 + i, shade(c, 1.14));
    }
  }
  return limb('arm', side ? -1 : 1, [0, y, side ? -z0 : z0], v);
}

// ---- beast: four legs ----
export function beast(o) {
  const { c, seed = 70, rx = 4.4, ry = 2.6, rz = 2.6, leg = 4, neck = 0, size = 0.17 } = o;
  const dark = o.dark ?? shade(c, 0.5), eye = o.eye ?? 0xffd24a, [hl, hh, hw] = o.head ?? [4, 4, 4];
  const cy = leg + ry - 0.4, mid = Math.round(cy), top = Math.floor(cy + ry - 0.5) + 1, fz = Math.floor(rz - 0.5), fx = Math.floor(rx - 0.5);
  const body = new Vox().blob(0, cy, 0, rx, ry, rz, bellied(c, seed, o.belly ?? shade(c, 1.25), leg), 0.15, seed);
  if (o.stripes) for (const x of [-fx + 1, -1, fx - 2]) pair(body, x, mid - 1, fz, x, mid + 1, fz, o.stripes);
  if (o.spikes) [-fx + 1, -1, fx - 3].forEach((x, i) => body.box(x, top, -1, x, top + 1 + (i === 1 ? 1 : 0), 0, o.spikes));
  if (o.hump) body.blob(-1, cy + ry, 0, rx * 0.55, 1.6, rz * 0.8, tones(c, seed + 1), 0.25, seed + 1);
  if (o.second) {
    // a second head growing from the back (the chimera's goat)
    body.box(-1, top, -1, 0, top + 2, 0, o.second).box(1, top + 1, -1, 1, top + 2, 0, o.second);
    pair(body, -1, top + 3, 0, -1, top + 4, 0, BONE);
    pair(body, 1, top + 2, 0, 1, top + 2, 0, EYE);
  }

  // head, on a neck if it has one
  const hx = fx - 1 + Math.ceil(neck / 2), hy = mid - 1 + neck, hz = hw / 2, xf = hx + hl - 1, yT = hy + hh;
  const head = new Vox();
  if (neck) head.box(fx - 2, mid, -1, hx, hy + 1, 0, tones(c, seed + 2));
  if (o.mane) head.box(hx - 1, hy - 1, -hz - 1, hx, yT, hz, o.mane);
  head.box(hx, hy, -hz, xf, yT - 1, hz - 1, tones(o.face ?? c, seed + 3));
  const oneHead = (v, x0, x1, y0, y1, z0, z1) => {
    // eyes on the front corners, then whatever it bites with
    v.box(x1, y1 - 1, z0, x1, y1 - 1, z0, eye).box(x1, y1 - 1, z1, x1, y1 - 1, z1, eye);
    if (o.brow) v.box(x1, y1, z0, x1, y1, z1, o.brow);
    const m0 = Math.ceil((z0 + z1) / 2) - 1, m1 = m0 + 1;
    if (o.beak) v.box(x1 + 1, y0 + 1, m0, x1 + 2, y0 + 2, m1, o.beak).box(x1 + 3, y0 + 1, m0, x1 + 3, y0 + 1, m1, shade(o.beak, 0.8));
    else if (o.snout ?? 2) {
      const n = o.snout ?? 2;
      v.box(x1 + 1, y0, m0, x1 + n, y0 + 1, m1, o.snoutC ?? shade(c, 1.2)).box(x1 + n, y0 + 1, m0, x1 + n, y0 + 1, m1, EYE);
      if (o.fangs) v.box(x1 + 1, y0 - 1, m0, x1 + 1, y0 - 1, m0, WHITE).box(x1 + 1, y0 - 1, m1, x1 + 1, y0 - 1, m1, WHITE);
    }
  };
  oneHead(head, hx, xf, hy, yT - 1, -hz, hz - 1);
  if (o.heads === 3) {
    for (const side of [0, 1]) {
      const z0 = side ? -hz - 4 : hz + 1, z1 = z0 + 2;
      head.box(hx - 1, hy, z0, xf - 1, yT - 2, z1, tones(c, seed + 4 + side));
      oneHead(head, hx - 1, xf - 1, hy, yT - 2, z0, z1);
    }
  }
  if (o.tusks) {
    pair(head, xf, hy, hz, xf + 2, hy, hz, BONE);
    pair(head, xf + 2, hy + 1, hz, xf + 2, hy + 2 + (o.tusks > 1 ? 1 : 0), hz, BONE);
  }
  if (o.trunk) head.box(xf + 1, hy - 3, -1, xf + 1, hy + 1, 0, shade(c, 0.85)).box(xf + 2, hy - 3, -1, xf + 2, hy - 3, 0, shade(c, 0.85));
  const hornC = o.hornC ?? BONE, ez = hz - 1;
  if (o.horns === 'up') pair(head, hx + 1, yT, ez, hx + 1, yT + 2, ez, hornC);
  else if (o.horns === 'bull') {
    pair(head, hx + 1, yT - 1, hz, hx + 1, yT - 1, hz + 1, hornC);
    pair(head, hx + 2, yT, hz + 1, hx + 2, yT + 1, hz + 1, hornC);
  } else if (o.horns === 'antler') {
    pair(head, hx + 1, yT, ez, hx + 1, yT + 3, ez, hornC);
    pair(head, hx + 2, yT + 2, ez, hx + 2, yT + 3, ez, hornC);
    pair(head, hx, yT + 3, hz, hx, yT + 5, hz, hornC);
    pair(head, hx + 1, yT + 5, hz, hx + 1, yT + 5, hz, hornC);
  } else if (o.horns === 'back') {
    pair(head, hx - 1, yT, ez, hx, yT, ez, hornC);
    pair(head, hx - 2, yT + 1, ez, hx - 2, yT + 1, ez, hornC);
  } else pair(head, hx, yT, ez, hx, yT + (o.ears ?? 0), ez, dark); // ears
  if (o.crest) head.box(hx, yT, -1, hx + 1, yT + 1, 0, o.crest).box(hx + 1, yT + 2, -1, hx + 1, yT + 2, 0, o.crest);
  const parts = [part('head', [hx - 0.5, hy + 1, 0], head)];

  // legs: a diagonal pair steps together
  const thick = o.thick ? 1 : 0;
  [-fx + 1, fx - 2 - thick].forEach((x, i) => {
    for (const side of [0, 1]) {
      const v = sbox(new Vox(), side, x, 1, fz - thick, x + thick, leg, fz, dark);
      sbox(v, side, x, 0, fz - thick, x + thick + (o.claws ? 1 : 0), 0, fz, o.foot ?? shade(dark, 0.7));
      parts.push(limb('leg', (i + side) % 2 ? 1 : -1, [x + 0.5, leg + 0.5, side ? -fz : fz], v));
    }
  });
  if (o.wings) for (const side of [0, 1]) parts.push(wing(side, top - 1, fz + 1, o.span ?? 6, o.wings, o.wingEdge ?? shade(o.wings, 0.7), o.feathered));

  // tail
  const tx = -fx, ty = mid, tc = o.tailC ?? c, tail = new Vox(), kind = o.tail ?? 'short';
  if (kind === 'short') tail.box(tx - 2, ty, -1, tx - 1, ty + 1, 0, dark);
  else if (kind === 'bush') tail.blob(tx - 3, ty + 1, 0, 3, 1.7, 1.7, tones(tc, seed + 6), 0.15, seed + 6).blob(tx - 5.6, ty + 1.6, 0, 1.6, 1.4, 1.4, o.tip ?? WHITE, 0.1, seed + 7);
  else if (kind === 'fan') {
    // several brushes spread like a hand of cards
    [[-4, -4], [-2, -2], [-1, 0], [1, 1], [3, 3]].forEach(([z0, z1], k) => {
      const up = ty + 2 - Math.abs(k - 2);
      tail.box(tx - 4, up, z0, tx - 1, up + 1, z1, tc).box(tx - 6, up + 1, z0, tx - 5, up + 2, z1, o.tip ?? WHITE);
    });
  } else {
    tail.box(tx - 3, ty, -1, tx - 1, ty + 1, 0, tc).box(tx - 6, ty - 1, -1, tx - 4, ty, 0, tc);
    if (kind === 'long') tail.box(tx - 8, ty - 1, -1, tx - 7, ty - 1, 0, o.tip ?? dark);
    else if (kind === 'club') tail.box(tx - 9, ty - 2, -2, tx - 7, ty, 1, o.tip ?? BONE);
    else if (kind === 'sting') tail.box(tx - 7, ty, -1, tx - 7, ty + 4, 0, tc).box(tx - 6, ty + 5, -1, tx - 4, ty + 5, 0, tc).box(tx - 3, ty + 4, -1, tx - 3, ty + 5, 0, o.tip ?? 0xffd05a);
    else if (kind === 'snake') {
      tail.box(tx - 8, ty - 1, -1, tx - 7, ty + 2, 0, tc).box(tx - 9, ty + 2, -2, tx - 7, ty + 3, 1, o.tip ?? 0x5a8a3a);
      pair(tail, tx - 9, ty + 3, 1, tx - 9, ty + 3, 1, 0xffe27a);
    }
  }
  parts.push(part('tail', [tx - 0.5, ty + 0.5, 0], tail));
  return { size, gait: 'walk', glow: o.glow ?? glowOf(c), body, parts };
}

// ---- giant: upright on two legs, or robed and drifting with none ----
export function giant(o) {
  const { c, seed = 80, leg = 4, size = 0.2 } = o;
  const dark = o.dark ?? shade(c, 0.55), eye = o.eye ?? 0xffd24a, [th, tw] = o.torso ?? [5, 6], [hh, hw] = o.head ?? [3, 4];
  const y0 = leg, tz = tw / 2, yT = y0 + th, hz = hw / 2;
  const body = new Vox().box(-1, y0, -tz + 1, 1, y0, tz - 2, dark).box(-1, y0 + 1, -tz, 1, yT, tz - 1, tones(c, seed));
  if (o.belly) body.box(1, y0 + 1, -tz + 1, 1, y0 + 3, tz - 2, o.belly);
  if (o.accent) body.box(1, yT - 2, -1, 1, yT - 1, 0, o.accent).box(-1, yT + 1, -tz, 0, yT + 1, -tz + 1, o.accent).box(-1, yT + 1, tz - 2, 1, yT + 1, tz - 1, o.accent);
  if (o.robe) {
    // a ragged skirt in place of legs
    body.box(-1, 2, -tz, 1, y0, tz - 1, tones(c, seed + 1));
    for (let z = -tz; z < tz; z += 2) body.box(-1, 0, z, 1, 1, z, shade(c, 0.8));
  }
  const head = new Vox().box(-1, yT + 1, -hz, 1, yT + hh, hz - 1, tones(o.face ?? c, seed + 2));
  const ey = yT + hh - 1;
  if (o.oneEye) head.box(1, ey - 1, -2, 1, ey, 1, WHITE).box(1, ey - 1, -1, 1, ey, 0, eye).box(1, ey + 1, -hz, 1, ey + 1, hz - 1, dark);
  else {
    pair(head, 1, ey, hw > 4 ? hz - 2 : hz - 1, 1, ey, hz - 1, eye);
    if (o.brow) head.box(1, ey + 1, -hz, 1, ey + 1, hz - 1, o.brow);
  }
  if (o.mouth) head.box(1, yT + 1, -1, 1, yT + 1, 0, o.mouth);
  if (o.beard) head.box(1, yT - 1, -1, 1, yT, 0, o.beard).box(1, yT + 1, -hz, 1, yT + 1, hz - 1, o.beard);
  if (o.snout) head.box(2, yT + 1, -1, 2 + o.snout - 1, yT + 2, 0, o.snoutC ?? shade(c, 1.2));
  const hornC = o.hornC ?? BONE, top = yT + hh;
  if (o.horns === 'bull') {
    pair(head, 0, top - 1, hz, 0, top - 1, hz + 1, hornC);
    pair(head, 0, top, hz + 1, 0, top + 2, hz + 1, hornC);
  } else if (o.horns === 'antler') {
    pair(head, 0, top + 1, hz - 1, 0, top + 4, hz - 1, hornC);
    pair(head, 0, top + 3, hz, 0, top + 3, hz + 1, hornC);
    pair(head, 0, top + 5, hz, 0, top + 6, hz, hornC);
    pair(head, 1, top + 2, hz - 1, 1, top + 2, hz - 1, hornC);
  } else if (o.horns === 'crown') for (let z = -hz; z < hz; z += 2) head.box(-1, top + 1, z, 1, top + 1 + ((z + hz) % 4 ? 0 : 1), z, hornC);
  else if (o.horns === 'flame') head.box(-1, top + 1, -1, 0, top + 2, 0, hornC).box(0, top + 3, -1, 0, top + 4, 0, shade(hornC, 1.2));
  if (o.hair) head.box(-1, top + 1, -hz, 0, top + 1, hz - 1, o.hair).box(-2, yT - 2, -hz, -2, top, hz - 1, o.hair);
  const parts = [part('head', [0, yT + 1, 0], head)];
  for (const side of [0, 1]) {
    const sign = side ? -1 : 1, long = o.arms === 'claw' ? 2 : 0;
    const arm = sbox(new Vox(), side, -1, yT - 4 - long, tz, 0, yT, tz + 1, tones(c, seed + 3 + side));
    if (o.arms === 'claw') {
      sbox(arm, side, 0, yT - 7 - long, tz, 0, yT - 5 - long, tz, o.clawC ?? BONE);
      sbox(arm, side, 1, yT - 6 - long, tz + 1, 1, yT - 5 - long, tz + 1, o.clawC ?? BONE);
    } else sbox(arm, side, -1, yT - 8, tz, 2, yT - 5, tz + 3, o.fist ?? dark); // a fist like a boulder
    if (o.club && !side) sbox(arm, side, 3, yT - 9, tz + 1, 4, yT - 1, tz + 2, o.club); // carried in the right hand
    parts.push(limb('arm', -sign, [0, yT, side ? -tz - 0.5 : tz + 0.5], arm));
    if (o.robe) continue;
    const foot = sbox(sbox(new Vox(), side, -1, 1, 0, 0, leg - 1, 1, dark), side, -1, 0, 0, 1, 0, 1, shade(dark, 0.7));
    parts.push(limb('leg', sign, [0, leg, side ? -1 : 1], foot));
  }
  return { size, gait: o.robe ? 'drift' : 'walk', glow: o.glow ?? glowOf(c), body, parts };
}

// ---- bird: two legs, wings and a beak ----
export function bird(o) {
  const { c, seed = 90, rx = 3.6, ry = 3, rz = 2.8, leg = 3, neck = 2, size = 0.17 } = o;
  const dark = o.dark ?? shade(c, 0.55), eye = o.eye ?? EYE, beak = o.beak ?? 0xf2a43a;
  const cy = leg + ry - 0.4, mid = Math.round(cy), top = Math.floor(cy + ry - 0.5) + 1, fz = Math.floor(rz - 0.5), fx = Math.floor(rx - 0.5);
  const body = new Vox().blob(0, cy, 0, rx, ry, rz, bellied(c, seed, o.belly ?? shade(c, 1.2), leg), 0.1, seed);
  const hx = fx - 1, hy = top - 1 + neck, head = new Vox().box(hx, mid + 1, -1, hx + 1, hy, 0, tones(c, seed + 1));
  head.box(hx, hy + 1, -2, hx + 3, hy + 4, 1, tones(o.face ?? c, seed + 2));
  pair(head, hx + 3, hy + 3, 1, hx + 3, hy + 3, 1, eye);
  head.box(hx + 4, hy + 2, -1, hx + 5, hy + 3, 0, beak).box(hx + 6, hy + 2, -1, hx + 6, hy + 2, 0, shade(beak, 0.8)); // a hooked beak
  if (o.crest) head.box(hx, hy + 5, -1, hx + 2, hy + 5, 0, o.crest).box(hx + 1, hy + 6, -1, hx + 1, hy + 7, 0, o.crest).box(hx + 3, hy + 1, -1, hx + 3, hy + 1, 0, o.crest);
  const parts = [part('head', [hx + 0.5, mid + 1, 0], head)];
  for (const side of [0, 1]) {
    const z = side ? -2 : 1;
    const v = new Vox().box(0, 1, z, 0, leg, z, o.legC ?? beak).box(-1, 0, z, 2, 0, z, o.legC ?? beak).set(3, 0, z, dark); // a taloned foot
    parts.push(limb('leg', side ? -1 : 1, [0.5, leg + 0.5, z + 0.5], v));
    parts.push(wing(side, top - 1, fz + 1, o.span ?? 7, o.wing ?? dark, o.wingEdge ?? shade(o.wing ?? dark, 0.7), o.feathered));
  }
  const tc = o.tailC ?? dark, tail = new Vox();
  for (const [z0, z1] of [[-3, -3], [-1, 0], [2, 2]]) tail.box(-fx - 3 - (z0 === z1 ? 0 : 2), mid + 1, z0, -fx - 1, mid + 1 + (z0 === z1 ? 0 : 1), z1, tc); // a fan of three feathers
  if (o.plume) tail.box(-fx - 7, mid + 2, -1, -fx - 6, mid + 3, 0, o.plume).box(-fx - 9, mid + 3, -1, -fx - 8, mid + 4, 0, shade(o.plume, 1.2));
  if (o.snakeTail) {
    tail.box(-fx - 7, mid - 1, -1, -fx - 4, mid, 0, o.snakeTail).box(-fx - 9, mid, -2, -fx - 8, mid + 1, 1, o.snakeTail);
    pair(tail, -fx - 9, mid + 1, 1, -fx - 9, mid + 1, 1, 0xffe27a);
  }
  parts.push(part('tail', [-fx - 0.5, mid + 1, 0], tail));
  return { size, gait: 'hop', glow: o.glow ?? glowOf(c), body, parts };
}

// ---- serpent: a long low body with a big head ----
export function serpent(o) {
  const { c, seed = 100, len = 9, t = 4, size = 0.19 } = o;
  const dark = o.dark ?? shade(c, 0.6), eye = o.eye ?? 0xffe27a, hz = t / 2, base = o.sea ? 1 : 0;
  const scales = bellied(c, seed, o.belly ?? shade(c, 1.3), base);
  const body = new Vox().box(-len + 4, base, -hz, 3, base + t - 1, hz - 1, scales);
  body.box(-5, base + t, -hz + 1, -1, base + t + 1, hz - 2, tones(c, seed + 1)); // the rise of a coil
  for (let x = -len + 5; x <= 2; x += 3) body.box(x, base + t - 1, -hz, x, base + t - 1, hz - 1, dark); // bands across the back
  if (o.fins) {
    for (const x of [-4, 0]) body.box(x, base + t + (x === -4 ? 2 : 0), -1, x + 1, base + t + 2 + (x === -4 ? 2 : 0), 0, o.fins);
    pair(body, 0, base + 1, hz, 1, base + 1, hz + 1, o.fins);
  }
  if (o.legs) for (const x of [-4, 1]) pair(body, x, 0, hz, x + 1, 1, hz, dark);
  const head = new Vox().box(4, base, -hz - 1, 8, base + t, hz, tones(o.face ?? c, seed + 2));
  pair(head, 7, base + t, hz - 1, 7, base + t, hz, eye);
  if (o.crest) head.box(4, base + t + 1, -1, 6, base + t + 1, 0, o.crest).box(4, base + t + 2, -1, 5, base + t + 3, 0, o.crest);
  const parts = [];
  if (o.ring) {
    // a round mouth ringed with teeth, in place of a face
    head.box(8, base + 1, -hz, 8, base + t - 1, hz - 1, 0x3a1a1a);
    for (let z = -hz; z < hz; z += 2) head.set(8, base + t - 1, z, WHITE).set(8, base + 1, z + 1, WHITE);
    pair(head, 8, base + 2, hz - 1, 8, base + 2, hz - 1, WHITE);
  } else {
    const jaw = new Vox().box(4, base - 1, -hz - 1, 8, base - 1, hz, o.belly ?? shade(c, 1.3)).box(5, base, -hz, 7, base, hz - 1, 0xc2452f);
    for (let z = -hz - 1; z <= hz; z += 2) {
      jaw.set(8, base, z, WHITE);
      head.set(8, base, z + 1, WHITE);
    }
    parts.push(part('jaw', [4, base, 0], jaw));
  }
  parts.unshift(part('head', [4, base + 1, 0], head));
  const tail = new Vox().box(-len + 1, base, -hz + 1, -len + 3, base + t - 2, hz - 2, scales).box(-len - 2, base, -1, -len, base + 1, 0, dark);
  if (o.fins) tail.box(-len - 4, base - 1 + (o.sea ? 0 : 1), -1, -len - 3, base + 3, 0, o.fins);
  if (o.rattle) tail.box(-len - 4, base + 1, -1, -len - 3, base + 2, 0, o.rattle);
  parts.push(part('tail', [-len + 3.5, base + 1, 0], tail));
  return { size, gait: o.sea ? 'swim' : 'crawl', glow: o.glow ?? glowOf(c), body, parts };
}

// megalodon: a great grey shark, white underneath, with a mouth that is mostly teeth
function megalodon() {
  const grey = bellied(0x5f7f9a, 110, 0xe6eef2, 2), dark = 0x3f5a72;
  const body = new Vox().box(-6, 1, -3, 5, 6, 2, grey);
  body.box(-2, 7, -1, 1, 8, 0, dark).box(-2, 9, -1, 0, 10, 0, dark).box(-2, 11, -1, -1, 11, 0, dark); // the fin that shows above the water
  pair(body, 0, 2, 3, 2, 2, 5, dark); // side fins
  pair(body, 3, 4, 3, 3, 5, 3, 0x2f4458); // gills
  const head = new Vox().box(6, 3, -3, 10, 6, 2, tones(0x5f7f9a, 111)).box(11, 4, -2, 12, 5, 1, 0x6f8faa); // a blunt snout
  pair(head, 9, 5, 2, 9, 5, 2, EYE);
  for (let z = -3; z <= 2; z++) head.set(10, 3, z, z % 2 ? WHITE : 0xc9d4da);
  const jaw = new Vox().box(6, 1, -3, 10, 2, 2, 0xe6eef2).box(7, 2, -2, 9, 2, 1, 0xb0352a);
  for (let z = -3; z <= 2; z++) if (z % 2 === 0) jaw.set(10, 2, z, WHITE);
  const tail = new Vox().box(-8, 2, -2, -7, 5, 1, dark).box(-10, 1, -1, -9, 8, 0, dark).box(-11, 7, -1, -11, 10, 0, dark).box(-11, 0, -1, -11, 1, 0, dark);
  return { size: 0.2, gait: 'swim', glow: 0x0c1c28, body, parts: [part('head', [6, 4, 0], head), part('jaw', [6, 2.5, 0], jaw), part('tail', [-6.5, 3.5, 0], tail)] };
}

/**
 * How: Sculpt a ringed mantle and eight individually posed arms with contrasting sucker pads.
 * Why: The mantle and arms need recognizable details from above the water and during a strike.
 * Benefits: Eye spots and rows of pale pads give the Kraken detail in motion.
 * @returns {Object} Kraken voxel rig.
 */
function kraken() {
  const red = 0xb04a5a, skin = bellied(red, 112, 0xf0c8c0, 2), pale = 0xf0c8c0;
  const body = new Vox().blob(-1, 7, 0, 3.6, 5.2, 3.4, skin, 0.12, 112);
  for (const [x, y, z] of [[-2, 10, 2], [-3, 8, -3], [0, 11, -2], [-2, 6, 3]]) body.set(x, y, z, 0xd8707e); // mottling
  pair(body, 3, 5, 1, 3, 7, 2, 0xffe27a); // great lamp eyes
  pair(body, 3, 5, 1, 3, 6, 1, EYE);
  for (const [x, y, z] of [[-3, 8, 2], [-2, 10, 2], [-1, 11, 1], [0, 10, 2], [1, 8, 2]]) {
    pair(body, x, y, z, x, y, z, 0xff9d8f);
  }
  const parts = [];
  for (const side of [0, 1]) {
    const sign = side ? -1 : 1;
    // two arms reach forward to strike, two trail to the sides
    [[2, 'arm', 1], [4, 'arm', 3]].forEach(([z, kind, lift], i) => {
      const v = sbox(new Vox(), side, 2, 1, z, 6, 2, z, tones(red, 113 + i));
      sbox(v, side, 7, 1 + lift - 1, z, 9, 1 + lift, z, red);
      sbox(v, side, 10, lift + 1, z, 11, lift + 3, z, red);
      for (const [x, y] of [[3, 0], [5, 0], [7, lift - 1], [9, lift - 1], [10, lift]]) {
        sbox(v, side, x, y, z, x, y, z, pale);
      }
      parts.push(limb(kind, i ? -sign : sign, [2, 1.5, side ? -z - 0.5 : z + 0.5], v));
    });
    [[-3, 4], [0, 5]].forEach(([x, z], i) => {
      const v = sbox(new Vox(), side, x, 1, z, x + 1, 2, z + 3, tones(red, 115 + i));
      sbox(v, side, x, 2, z + 4, x + 1, 3, z + 6, red);
      for (const dz of [1, 3, 5]) {
        const y = dz < 4 ? 0 : 1;
        sbox(v, side, x, y, z + dz, x + 1, y, z + dz, pale);
      }
      parts.push(limb('leg', (i + side) % 2 ? 1 : -1, [x + 0.5, 1.5, side ? -z : z], v));
    });
  }
  return { size: 0.21, gait: 'swim', glow: 0x2a0c12, body, parts };
}

// dune scorpion: a low armoured body, two claws in front and a sting curled over its back
function scorpion() {
  const shell = 0x8a5a34, plate = tones(shell, 116), dark = 0x4a2e1a, sting = 0xffd05a;
  const body = new Vox().blob(0, 2.6, 0, 4.2, 1.7, 2.8, plate, 0.12, 116);
  for (const x of [-2, 0, 2]) body.box(x, 4, -2, x, 4, 1, dark); // the joints of its armour
  pair(body, 3, 4, 0, 3, 4, 0, 0xff5a3a); // small red eyes
  const tail = new Vox().box(-6, 2, -1, -4, 3, 0, plate).box(-7, 3, -1, -6, 7, 0, plate).box(-6, 8, -1, -3, 9, 0, plate).box(-2, 7, -1, -1, 8, 0, sting).box(0, 6, -1, 0, 6, 0, sting);
  const parts = [part('tail', [-3.5, 2.5, 0], tail)];
  for (const side of [0, 1]) {
    const sign = side ? -1 : 1;
    [-2, 0, 2].forEach((x, i) => {
      const v = sbox(sbox(new Vox(), side, x, 2, 3, x, 2, 4, dark), side, x, 0, 5, x, 1, 5, dark);
      parts.push(limb('leg', (i + side) % 2 ? 1 : -1, [x + 0.5, 2.5, sign * 3], v));
    });
    const claw = sbox(new Vox(), side, 4, 2, 2, 5, 3, 3, plate);
    sbox(claw, side, 6, 1, 1, 8, 4, 4, shade(shell, 1.15));
    sbox(claw, side, 9, 3, 1, 10, 4, 2, sting);
    sbox(claw, side, 9, 1, 3, 10, 2, 4, sting);
    parts.push(limb('arm', sign, [4, 2.5, sign * 2.5], claw));
  }
  return { size: 0.17, gait: 'scuttle', glow: 0x1c1008, body, parts };
}

const CYAN = 0x7ff0ff, HOT = 0xffd05a, FIRE = 0xff7a2a;
/**
 * How: Attach chipped glacier plates to the torso and crystal edges to the moving arms.
 * Why: Jotun's ice armor should be recognizable across an arena.
 * Benefits: The plate silhouette and lighter edges read under flat snow lighting.
 * @returns {Object} Jotun voxel rig.
 */
function jotun() {
  const ice = 0xa7dcf0, edge = 0xe4f8ff, blue = 0x5f8fb0;
  const rig = giant({ c: 0x8fc7e0, seed: 138, beard: WHITE, horns: 'crown', hornC: 0xd8f3fb, accent: 0xd8f3fb, club: 0xbfe6f5, eye: WHITE, torso: [7, 8], head: [4, 6], leg: 5, fist: blue, size: 0.21 });
  pair(rig.body, -1, 11, 3, 1, 13, 4, ice);
  pair(rig.body, 0, 14, 3, 1, 15, 3, edge);
  pair(rig.body, 2, 7, 2, 2, 11, 2, blue);
  pair(rig.body, 2, 10, 1, 2, 12, 1, ice);
  pair(rig.body, 2, 11, 0, 2, 11, 0, edge);
  for (const arm of rig.parts.filter((p) => p.kind === 'arm')) {
    const side = arm.pivot[2] < 0;
    sbox(arm.v, side, -1, 7, 7, 1, 8, 7, ice);
    sbox(arm.v, side, 0, 8, 8, 0, 9, 8, edge);
  }
  return rig;
}

/**
 * How: Add stepped fins, alternating scale plates and pale gill blades.
 * Why: The Leviathan needs details visible where it breaks the surface.
 * Benefits: The gill blades follow the head as the creature turns to bite.
 * @returns {Object} Leviathan voxel rig.
 */
function leviathan() {
  const jade = 0x429f89, pale = 0xb6f5df;
  const rig = serpent({ c: 0x2f8f7a, seed: 152, sea: true, fins: 0x8fe6c8, crest: 0x8fe6c8, belly: 0xe0f0d8, len: 12, t: 4, size: 0.21 });
  for (const [x, y] of [[-7, 5], [-5, 7], [-3, 7], [-1, 7], [1, 5]]) {
    pair(rig.body, x, y - 1, 0, x + 1, y, 0, jade);
    pair(rig.body, x, y + 1, 0, x, y + 1, 0, pale);
  }
  const head = rig.parts[0].v;
  for (const x of [4, 6]) {
    pair(head, x, 2, 3, x, 4, 3, jade);
    pair(head, x - 1, 3, 4, x, 3, 4, pale);
  }
  return rig;
}

export const MYTHIC_RIGS = {
  // Green Meadow
  griffin: beast({ c: 0xd9a441, seed: 120, face: 0xf4efe2, mane: 0xf4efe2, beak: 0xf2a43a, snout: 0, wings: 0xf4efe2, wingEdge: 0x8a6a3a, feathered: true, tail: 'long', tip: 0x8a6a3a, claws: true, eye: 0xff8a2a }),
  manticore: beast({ c: 0xb5452c, seed: 121, mane: 0x5a1f14, fangs: true, wings: 0x5a1f14, span: 5, tail: 'sting', tailC: 0x3a2a2a, tip: HOT, head: [4, 5, 6], claws: true }),
  cockatrice: bird({ c: 0x6fae4a, seed: 122, face: 0xe8d9a0, crest: 0xd8443c, wing: 0x3f7a3a, snakeTail: 0x4f8a3a, eye: 0xd8443c, size: 0.15 }),
  // Autumn Woods
  wendigo: giant({ c: 0x8a8478, seed: 123, face: 0xf3e6cc, horns: 'antler', arms: 'claw', torso: [6, 4], leg: 6, eye: 0xff5a3a, mouth: 0x2a1a1a, dark: 0x4a463e }),
  leshy: giant({ c: 0x6b4a2c, seed: 124, accent: 0x6b8a3a, hair: 0x6b8a3a, beard: 0x8fb04a, horns: 'antler', hornC: 0x4a3420, eye: 0xb8f25a, fist: 0x4a3420, torso: [6, 6] }),
  barghest: beast({ c: 0x2a2630, seed: 125, eye: 0xff5a2a, fangs: true, ears: 1, tail: 'long', tip: 0xff5a2a, spikes: 0x16141a, head: [5, 5, 6], belly: 0x3a3642, snoutC: 0x3a3642 }),
  // Blossom Grove
  kitsune: beast({ c: 0xf2a44a, seed: 126, belly: WHITE, snoutC: WHITE, snout: 3, ears: 2, tail: 'fan', tip: WHITE, eye: 0x7ff0ff, dark: 0x3a2a2a, rx: 3.8, ry: 2.2, rz: 2.2, size: 0.15 }),
  peryton: beast({ c: 0x7fb8a8, seed: 127, horns: 'antler', wings: 0xe8f4f0, wingEdge: 0x4f8f80, belly: 0xe8f4f0, leg: 5, ry: 2.3, rz: 2.2, tail: 'short' }),
  bloomwyrm: beast({ c: 0xe274a2, seed: 128, neck: 3, wings: 0xf7c6d8, wingEdge: 0xb04a7a, horns: 'back', hornC: 0xfff0a0, crest: 0xfff0a0, tail: 'long', tip: 0xfff0a0, belly: 0xf7c6d8, eye: 0x5a8a3a, spikes: 0xb04a7a }),
  // Pine Forest
  troll: giant({ c: 0x5f7a5a, seed: 129, belly: 0x8fa87a, snout: 2, snoutC: 0x7a9a6a, hair: 0x3a4a2a, club: 0x6b4a2c, torso: [6, 8], head: [4, 6], fist: 0x4a5f46 }),
  direbear: beast({ c: 0x5a3d2a, seed: 130, thick: true, hump: true, rx: 5, ry: 3.2, rz: 3.2, head: [4, 5, 6], snoutC: 0xc9a184, ears: 1, claws: true, foot: 0x2a1c14, size: 0.18 }),
  werewolf: beast({ c: 0x6f6a72, seed: 131, eye: 0xffe27a, fangs: true, ears: 2, mane: 0x4a4650, tail: 'bush', tip: 0x4a4650, leg: 5, head: [5, 4, 4], snout: 3, claws: true }),
  // Sandy Flats
  sandworm: serpent({ c: 0xd9b46a, seed: 132, ring: true, len: 11, t: 6, dark: 0xa8823f, size: 0.2 }),
  sphinx: beast({ c: 0xe0c070, seed: 133, face: 0xd9a47a, mane: 0x2f5f9a, snout: 0, wings: 0xf2e4b8, wingEdge: 0x2f5f9a, tail: 'long', tip: 0x8a6a3a, crest: 0xf2c94c, eye: EYE, brow: 0x2f5f9a, head: [3, 5, 4] }),
  dunescorpion: scorpion(),
  // Mountains
  cyclops: giant({ c: 0xc9a184, seed: 134, oneEye: true, eye: 0x3f8fd0, belly: 0x8a6a4a, club: 0x6b4a2c, torso: [6, 8], head: [4, 6], horns: 'bull', hornC: 0xe8dcc4, mouth: 0x5a2a1a }),
  roc: bird({ c: 0x8a6a4a, seed: 135, face: 0xf4efe2, wing: 0x5a4028, span: 9, crest: 0xf4efe2, rx: 4.4, ry: 3.4, rz: 3.2, leg: 4, size: 0.19, eye: 0xffb02e }),
  wyvern: beast({ c: 0x5a7a6a, seed: 136, neck: 4, wings: 0x3f5a4e, span: 8, horns: 'back', tail: 'sting', tip: 0xb8f25a, spikes: 0x3f5a4e, belly: 0xc9d6a8, eye: 0xb8f25a, fangs: true }),
  // Snowy Peaks
  yeti: giant({ c: 0xf2f6fa, seed: 137, face: 0x7f9fb8, eye: CYAN, brow: 0xdfe9f0, mouth: 0x3a4a5a, torso: [6, 8], head: [4, 6], fist: 0xdfe9f0, dark: 0xc6d3dc }),
  jotun: jotun(),
  icedrake: beast({ c: 0xa9d8ec, seed: 139, neck: 4, wings: 0xe8fbff, wingEdge: 0x5f9fc0, span: 8, horns: 'back', hornC: 0xe8fbff, spikes: 0xe8fbff, tail: 'club', tip: 0xe8fbff, belly: WHITE, eye: 0x3f8fd0 }),
  // Frozen Wastes
  mammoth: beast({ c: 0x7a5a45, seed: 140, thick: true, hump: true, rx: 5.2, ry: 3.6, rz: 3.4, leg: 5, head: [4, 6, 6], snout: 0, trunk: true, tusks: 2, ears: 0, foot: 0x3a2a20, size: 0.19 }),
  amarok: beast({ c: 0xdfe9f0, seed: 141, eye: CYAN, fangs: true, ears: 2, mane: 0x9fb8c8, tail: 'bush', tip: 0x9fb8c8, stripes: 0x7f9fb8, head: [5, 5, 6], rx: 4.8, size: 0.18 }),
  icewraith: giant({ c: 0xbfe6f5, seed: 142, robe: true, face: 0x2a3a4a, eye: CYAN, arms: 'claw', clawC: 0xe8fbff, horns: 'crown', hornC: 0xe8fbff, torso: [5, 4], size: 0.18, glow: 0x1c3a4a }),
  // Volcano
  dragon: beast({ c: 0xc2351f, seed: 143, neck: 5, wings: 0x7a1f14, wingEdge: 0xff7a2a, span: 9, horns: 'back', hornC: HOT, spikes: 0x5a1a10, tail: 'club', tip: 0x5a1a10, belly: 0xf2c06a, eye: HOT, fangs: true, thick: true, rx: 5, ry: 3, rz: 3, head: [5, 4, 4], snout: 3, size: 0.19 }),
  phoenix: bird({ c: 0xff8a2a, seed: 144, face: 0xffd05a, wing: 0xd8431f, wingEdge: HOT, feathered: true, crest: HOT, plume: 0xffb02e, belly: HOT, span: 8, eye: WHITE, glow: 0x5a2408 }),
  ifrit: giant({ c: 0x3a2e30, seed: 145, accent: FIRE, belly: FIRE, horns: 'flame', hornC: FIRE, eye: HOT, mouth: FIRE, fist: 0xe0562a, torso: [6, 8], head: [3, 4], glow: 0x4a1a08 }),
  // Ashlands
  cerberus: beast({ c: 0x3a3036, seed: 146, heads: 3, eye: 0xff5a2a, fangs: true, ears: 1, tail: 'snake', tailC: 0x3a3036, tip: 0x5a2a2a, thick: true, rx: 5, rz: 3, belly: 0x5a4a50, snoutC: 0x5a4a50, stripes: FIRE, size: 0.18 }),
  basilisk: serpent({ c: 0x5a7a3a, seed: 147, crest: 0xd8443c, legs: true, rattle: 0xf2c94c, belly: 0xd6e08a, eye: 0xff5a3a, len: 10 }),
  banshee: giant({ c: 0xb8a8c8, seed: 148, robe: true, face: 0xf2efe6, hair: 0x3a3440, eye: EYE, mouth: EYE, arms: 'claw', clawC: 0xf2efe6, torso: [5, 4], size: 0.18, glow: 0x2a2434 }),
  // Canyon Lands
  thunderbird: bird({ c: 0x3f6fb0, seed: 149, face: WHITE, wing: 0x2a4a80, wingEdge: 0xffe27a, crest: 0xffe27a, plume: 0xffe27a, span: 9, rx: 4.2, ry: 3.2, rz: 3, leg: 4, size: 0.19, eye: 0xffe27a }),
  minotaur: giant({ c: 0x7a4a2e, seed: 150, horns: 'bull', snout: 2, snoutC: 0xc9a184, belly: 0x9a6a48, club: 0x9aa1a3, eye: 0xff5a2a, torso: [6, 8], head: [4, 6], dark: 0x3a241a, hair: 0x3a241a }),
  chimera: beast({ c: 0xc98a3a, seed: 151, mane: 0x8a4a1c, fangs: true, second: 0xe8e0d0, tail: 'snake', tailC: 0x5a8a3a, tip: 0x5a8a3a, head: [4, 5, 6], claws: true, thick: true }),
  // Open Ocean
  megalodon: megalodon(),
  kraken: kraken(),
  leviathan: leviathan(),
};

// ---- the wanderers: one to each tier (see WANDER_ROWS in game/mythics.js) ----
// The same builders, dressed so each reads at a glance against the thirty-six: a green hound, a
// black-and-gold bird, a figure of pale crystal, a three-headed swamp beast, a tusked purple hill,
// and a giant in black and gold that nothing else is coloured like.
const GOLD = 0xf2c94c;
/**
 * How: Add cracked bronze plates, a face guard and a bound stone weapon to the giant rig.
 * Why: The Sundered is a fragment of the Titan and shares its bronze and ember palette.
 * Benefits: Its armor and weapon read as distinct shapes even in profile.
 * @returns {Object} Sundered voxel rig.
 */
function sundered() {
  const bronze = 0xb17b32, scorched = 0x493329;
  const rig = giant({ c: 0x2a2630, seed: 165, accent: GOLD, belly: GOLD, horns: 'crown', hornC: GOLD, eye: HOT, mouth: FIRE, brow: GOLD, fist: 0x16141a, club: bronze, torso: [8, 8], head: [4, 6], leg: 6, dark: 0x16141a, glow: 0x3a2a08, size: 0.21 });
  rig.body.box(2, 10, -2, 2, 12, 1, scorched).box(2, 11, -1, 2, 12, 0, FIRE)
    .box(2, 13, -2, 2, 13, 1, bronze).set(2, 12, -2, GOLD).set(2, 11, 1, GOLD)
    .box(-1, 11, 4, 0, 12, 4, bronze).set(0, 12, 4, GOLD);
  rig.parts[0].v.box(2, 15, -2, 2, 16, -2, bronze).box(2, 15, 1, 2, 16, 1, bronze);
  const weapon = rig.parts[1].v;
  weapon.box(3, 10, 4, 4, 13, 7, scorched).box(3, 12, 4, 4, 12, 7, bronze)
    .box(3, 10, 5, 4, 10, 6, GOLD).set(4, 13, 5, FIRE).set(3, 13, 6, HOT);
  return rig;
}

/**
 * How: Layer obsidian plates over the back and frame the tusks with fractured cheek guards.
 * Why: The Behemoth's armor should read in silhouette as well as through its fissures.
 * Benefits: The guards move with the head and each plate has its own chipped edge.
 * @returns {Object} Behemoth voxel rig.
 */
function behemoth() {
  const stone = 0x3a2a4a, edge = 0x786581, ember = 0xe56847;
  const rig = beast({ c: 0x5a4a6a, seed: 164, thick: true, hump: true, rx: 5.6, ry: 3.9, rz: 3.7, leg: 5, head: [5, 6, 6], tusks: 2, horns: 'bull', hornC: BONE, spikes: stone, belly: 0x8a7a9a, snoutC: 0x8a7a9a, foot: 0x2a2030, eye: 0xff5a2a, tail: 'club', tip: BONE, size: 0.2 });
  for (const [x, y, z] of [[-4, 9, 1], [-2, 12, 2], [0, 13, 2], [2, 11, 2]]) {
    pair(rig.body, x, y - 1, z - 1, x + 1, y, z, stone);
    pair(rig.body, x, y + 1, z, x, y + 1, z, edge);
    pair(rig.body, x + 1, y, z, x + 1, y, z, ember);
  }
  const head = rig.parts.find((p) => p.kind === 'head').v;
  pair(head, 4, 9, 3, 6, 10, 3, stone);
  pair(head, 4, 10, 4, 5, 10, 4, edge);
  pair(head, 6, 10, 3, 6, 10, 3, ember);
  return rig;
}

export const WANDERER_RIGS = {
  mosshound: beast({ c: 0x6f8a5a, seed: 160, belly: 0xa8b88a, snoutC: 0xa8b88a, ears: 2, fangs: true, tail: 'bush', tip: 0x4f6a3a, eye: 0xffe27a, stripes: 0x4f6a3a, rx: 4, ry: 2.3, rz: 2.2, size: 0.15 }),
  stormcrow: bird({ c: 0x2f3f5a, seed: 161, face: 0x1f2a40, wing: 0x1a2236, wingEdge: GOLD, crest: GOLD, plume: GOLD, belly: 0x4a5f80, span: 9, eye: 0xffe27a, beak: GOLD, size: 0.17 }),
  glasswalker: giant({ c: 0x9fdcf5, seed: 162, face: 0x2a3a4a, eye: WHITE, arms: 'claw', clawC: 0xe8fbff, horns: 'crown', hornC: 0xe8fbff, accent: WHITE, belly: 0xd6f3ff, torso: [7, 6], leg: 6, dark: 0x5f9fc0, glow: 0x1c3a4a }),
  hydra: beast({ c: 0x3f7a5a, seed: 163, heads: 3, neck: 3, fangs: true, tail: 'long', tip: 0xb8f25a, spikes: 0x2a5a40, belly: 0xc9d6a8, snoutC: 0x5a9a70, eye: 0xff5a2a, thick: true, rx: 5.2, ry: 3, rz: 3.2, head: [5, 4, 4], snout: 3, claws: true, size: 0.19 }),
  behemoth: behemoth(),
  titan: sundered(),
};
