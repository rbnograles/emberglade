import { Vox } from '../engine/voxel.js';
import { EYE, BONE, WHITE, coat, pair, part } from '../characters/animals.js';

// Shared builders for beasts, giants, birds, and serpents.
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
