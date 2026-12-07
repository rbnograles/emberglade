import { fbm, hash2 } from '../../core/noise.js';
import { WORLD_HALF_X, WORLD_HALF_Z } from './region-map.js';

// The shape of Emberglade's lands: a crowded sea world, laid out anew by every seed and filling a wide
// map. A great mainland wanders across one side in a chain of broad countries and a second, smaller
// continent across the other, each with capes and fingers of land thrust out from it; between and around
// them lie some twenty islands of fair size (a few of them long), two dozen small ones, and islets strewn
// between. The starter island is placed first, in open sea.
// Shapes are kept in units of WORLD_HALF_Z (x east, z south), so they are not stretched by the map's width:
//   e: an ellipse at (x, z) with radii (a, b), turned by t
//   c: a capsule from (x1, z1) to (x2, z2), w wide on each side
const ASPECT = WORLD_HALF_X / WORLD_HALF_Z; // how much farther the world runs east and west than north and south
const REACH_Z = 0.8; // no land is laid farther north or south than this (in WORLD_HALF_Z)
const REACH_X = ASPECT - 0.2; // nor farther east or west than this
const MAINLAND = 20; // countries in the great mainland's chain
const CONTINENT = 13; // countries in the smaller continent's chain
const FINGERS = 12; // capes and peninsulas thrust out from them
const MEDIUM = 26; // islands of fair size, besides the starter island
const LONG = 5; // of those, the long ones
const SMALL = 26; // small islands
const HOME = 0.18; // the starter island's radius: room for the Lv 1–10 and Lv 10–20 regions

// How far a point lies from a shape, in shape-radii: under 1 is inside it.
export function shapeDistance(sh, px, pz) {
  if (sh.k === 'e') {
    const dx = px - sh.x, dz = pz - sh.z, c = sh.cos ?? Math.cos(sh.t), s = sh.sin ?? Math.sin(sh.t);
    return Math.hypot((dx * c + dz * s) / sh.a, (-dx * s + dz * c) / sh.b);
  }
  const vx = sh.x2 - sh.x1, vz = sh.z2 - sh.z1;
  const t = Math.max(0, Math.min(1, ((px - sh.x1) * vx + (pz - sh.z1) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(px - (sh.x1 + vx * t), pz - (sh.z1 + vz * t)) / sh.w;
}

// How much open water lies between a circle at (x, z) of radius r and a shape (roughly; below 0 overlaps).
function clearance(sh, x, z, r) {
  if (sh.k === 'e') return Math.hypot(x - sh.x, z - sh.z) - Math.max(sh.a, sh.b) - r;
  return shapeDistance(sh, x, z) * sh.w - sh.w - r;
}

// The lands of one seed. `home` is the starter island's middle in tiles, with its radius `r` (`long` 1).
export function layLands(seed) {
  let n = 0;
  const rnd = () => hash2(n++, 7, seed + 1830);
  const inside = (x, z, r) => Math.abs(x) + r < REACH_X && Math.abs(z) + r < REACH_Z;
  const shapes = [];

  // islands, each kept apart from every land already laid by `gap` of open sea
  const place = (r, gap, make, near = null) => {
    for (let tries = 0; tries < 400; tries++) {
      const cx = near ? near.x + (rnd() * 2 - 1) * near.r : (rnd() * 2 - 1) * REACH_X;
      const cz = near ? near.z + (rnd() * 2 - 1) * near.r : (rnd() * 2 - 1) * REACH_Z;
      if (!inside(cx, cz, r) || shapes.some((sh) => clearance(sh, cx, cz, r) < gap)) continue;
      const sh = make(cx, cz);
      shapes.push(sh);
      return sh;
    }
    return null;
  };

  // the starter island comes first, toward the middle of the world, so the lands grow up around it
  const home = place(HOME, 0, (cx, cz) => ({ k: 'e', x: cx, z: cz, a: HOME, b: HOME * (0.8 + rnd() * 0.2), t: rnd() * Math.PI, home: true }), { x: 0, z: 0, r: 0.5 })
    ?? (shapes.push({ k: 'e', x: 0, z: 0, a: HOME, b: HOME, t: 0, home: true }), shapes[shapes.length - 1]);
  const keepClear = 0.16; // open sea always left round the starter island

  // a chain of broad countries wandering from (x, z) the way it heads, turning as it goes
  const chain = (x, z, heading, count) => {
    const laid = [];
    for (let i = 0; i < count; i++) {
      const a = 0.17 + rnd() * 0.1, b = 0.13 + rnd() * 0.07, r = Math.max(a, b);
      if (inside(x, z, r * 0.8) && clearance(home, x, z, r) > keepClear) {
        const e = { k: 'e', x, z, a, b, t: heading + (rnd() - 0.5) * 0.8, main: true };
        shapes.push(e);
        laid.push(e);
      }
      heading += (rnd() - 0.5) * 2;
      x += Math.cos(heading) * 0.19;
      z += Math.sin(heading) * 0.19;
      if (!inside(x, z, 0.12)) heading += Math.PI * 0.6; // turn back from the rim
    }
    return laid;
  };
  // the great mainland on one side, the smaller continent on the other
  const side = rnd() < 0.5 ? -1 : 1;
  const great = chain(side * (ASPECT - 0.6), (rnd() - 0.5) * 0.6, side > 0 ? Math.PI : 0, MAINLAND);
  const lesser = chain(-side * (ASPECT - 0.55), (rnd() - 0.5) * 0.8, side > 0 ? 0 : Math.PI, CONTINENT);
  // capes and peninsulas: fingers of land thrust out from their countries
  const countries = [...great, ...lesser];
  for (let i = 0; i < FINGERS && countries.length; i++) {
    const from = countries[Math.floor(rnd() * countries.length)], ang = rnd() * Math.PI * 2, len = 0.24 + rnd() * 0.18;
    const x2 = from.x + Math.cos(ang) * len, z2 = from.z + Math.sin(ang) * len, w = 0.045 + rnd() * 0.03;
    if (inside(x2, z2, w) && clearance(home, x2, z2, w) > keepClear) shapes.push({ k: 'c', x1: from.x, z1: from.z, x2, z2, w, main: true });
  }

  for (let i = 0; i < LONG; i++) {
    const len = 0.3 + rnd() * 0.2, w = 0.055 + rnd() * 0.025, ang = rnd() * Math.PI;
    place(len / 2 + w, 0.05, (cx, cz) => ({
      k: 'c', x1: cx - Math.cos(ang) * len / 2, z1: cz - Math.sin(ang) * len / 2, x2: cx + Math.cos(ang) * len / 2, z2: cz + Math.sin(ang) * len / 2, w,
    }));
  }
  for (let i = 0; i < MEDIUM - LONG; i++) {
    const r = 0.07 + rnd() * 0.09;
    place(r, 0.045, (cx, cz) => ({ k: 'e', x: cx, z: cz, a: r, b: r * (0.6 + rnd() * 0.4), t: rnd() * Math.PI }));
  }
  for (let i = 0; i < SMALL; i++) {
    const r = 0.025 + rnd() * 0.025;
    place(r, 0.025, (cx, cz) => ({ k: 'e', x: cx, z: cz, a: r, b: r * (0.6 + rnd() * 0.4), t: rnd() * Math.PI }));
  }

  // what every look-up needs, worked out once: each shape's turn, and the box beyond which it is far sea
  for (const sh of shapes) {
    if (sh.k === 'e') {
      sh.cos = Math.cos(sh.t);
      sh.sin = Math.sin(sh.t);
      const r = Math.max(sh.a, sh.b) * 1.6;
      Object.assign(sh, { x0: sh.x - r, x1b: sh.x + r, z0: sh.z - r, z1b: sh.z + r });
    } else {
      const r = sh.w * 1.6;
      Object.assign(sh, { x0: Math.min(sh.x1, sh.x2) - r, x1b: Math.max(sh.x1, sh.x2) + r, z0: Math.min(sh.z1, sh.z2) - r, z1b: Math.max(sh.z1, sh.z2) + r });
    }
  }
  return {
    shapes,
    home: { x: Math.round(home.x * WORLD_HALF_Z), z: Math.round(home.z * WORLD_HALF_Z), r: Math.max(home.a, home.b) * WORLD_HALF_Z, long: 1 },
  };
}

// How far inland (x, z) lies: above 0 is land, about 0.9 at a shape's heart, and below 0 out at sea.
// The coasts wander (the ground is warped) and are cut into coves and capes.
export function landAt(L, x, z, seed) {
  const wx = x + fbm(x / 700, z / 700, seed + 27, 1) * 240, wz = z + fbm(x / 700, z / 700, seed + 28, 1) * 240;
  const px = wx / WORLD_HALF_Z, pz = wz / WORLD_HALF_Z;
  let land = -1, wave = null;
  for (const sh of L.shapes) {
    if (px < sh.x0 || px > sh.x1b || pz < sh.z0 || pz > sh.z1b) continue;
    const d = shapeDistance(sh, px, pz);
    if (d > 1.6) continue;
    wave ??= fbm(x / 380, z / 380, seed + 24, 2) * 0.35;
    land = Math.max(land, (1 - d * (1 - wave)) * 0.9);
  }
  // islets: specks of land in the open water between
  if (land < 0.05) {
    const speck = fbm(x / 240, z / 240, seed + 26, 2);
    if (speck > 0.52) land = Math.max(land, (speck - 0.52) * 1.6 - 0.05);
  }
  return land;
}
