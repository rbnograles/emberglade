import * as THREE from 'three';

// ---------- noise + voxel container
const hash = (x, y, z = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi, 7), b = hash(xi + 1, zi, 7), c = hash(xi, zi + 1, 7), d = hash(xi + 1, zi + 1, 7); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const K = (x, y, z) => ((x + 1024) * 2048 + (y + 1024)) * 2048 + (z + 1024);
class V {
  constructor() { this.m = new Map(); }
  set(x, y, z, c, g = 0) { x = Math.round(x); y = Math.round(y); z = Math.round(z); this.m.set(K(x, y, z), [x, y, z, typeof c === 'function' ? c(x, y, z) : c, g]); return this; }
  has(x, y, z) { return this.m.has(K(x, y, z)); }
  del(x, y, z) { this.m.delete(K(x, y, z)); return this; }
  box(x0, y0, z0, x1, y1, z1, c, g = 0) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, c, g); return this; }
  ball(cx, cy, cz, rx, ry, rz, c, g = 0, rough = 0, seed = 1) {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let z = Math.floor(cz - rz - 1); z <= Math.ceil(cz + rz + 1); z++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2; if (d < 1 + (hash(x + seed, y, z) - 0.5) * rough) this.set(x, y, z, c, g); }
    return this; }
  line(a, b, c, g = 0) { const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]))) || 1;
    for (let i = 0; i <= n; i++) { const t = i / n; this.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, c, g); } return this; }
}

// ---------- mesher: visible faces only, baked corner occlusion, glow voxels split into an unlit mesh
const tc = new THREE.Color();
function geo(v, { ao = true, jitter = 0.05 } = {}) {
  const S = { p: [], c: [], n: [], i: [] }, G = { p: [], c: [], n: [], i: [] };
  const occ = (q) => (v.m.has(K(q[0], q[1], q[2])) ? 1 : 0);
  for (const [x, y, z, col, g] of v.m.values()) {
    const T = g ? G : S; tc.setHex(col);
    const j = 1 + (hash(x, y, z) - 0.5) * 2 * jitter * (g ? 0.3 : 1), m = j * (g || 1);
    const r = tc.r * m, gg = tc.g * m, b = tc.b * m;
    for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
      const n = [x, y, z]; n[a] += s;
      if (v.m.has(K(n[0], n[1], n[2]))) continue;
      const u = (a + 1) % 3, w = (a + 2) % 3, base = [x - 0.5, y - 0.5, z - 0.5]; if (s > 0) base[a] += 1;
      const i0 = T.p.length / 3, aos = [];
      for (const [cu, cw] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const p = base.slice(); p[u] += cu; p[w] += cw; T.p.push(p[0], p[1], p[2]); T.n.push(a === 0 ? s : 0, a === 1 ? s : 0, a === 2 ? s : 0);
        let k = 1;
        if (ao && !g) { const q1 = n.slice(), q2 = n.slice(); q1[u] += cu ? 1 : -1; q2[w] += cw ? 1 : -1; const q3 = q1.slice(); q3[w] += cw ? 1 : -1;
          const s1 = occ(q1), s2 = occ(q2), c3 = occ(q3); k = [0.48, 0.66, 0.83, 1][s1 && s2 ? 0 : 3 - (s1 + s2 + c3)]; }
        aos.push(k); T.c.push(r * k, gg * k, b * k);
      }
      let tri = aos[0] + aos[2] < aos[1] + aos[3] ? [0, 1, 3, 1, 2, 3] : [0, 1, 2, 0, 2, 3];
      if (s < 0) tri = [tri[0], tri[2], tri[1], tri[3], tri[5], tri[4]];
      for (const t of tri) T.i.push(i0 + t);
    }
  }
  const mk = (T) => { if (!T.i.length) return null; const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(T.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(T.n, 3));
    b.setAttribute('color', new THREE.Float32BufferAttribute(T.c, 3)); b.setIndex(T.i); b.computeBoundingSphere(); return b; };
  return { solid: mk(S), glow: mk(G) };
}
// ---------- palette
const palette = { skin: 0xc58b60, skinD: 0xa06a44, lip: 0x8a4b3a, blush: 0xd28a6c, eyeW: 0xefe9dc, eye: 0x47a356, eyeD: 0x1e3a22, hair: 0x2a1b12, hairL: 0x4a3221,
  tunic: 0x4d6a2d, tunicL: 0x6c8b39, tunicD: 0x37501f, cloak: 0x3a5526, cloakL: 0x87a23f, cloakD: 0x26391a, cloakE: 0xb3c06e,
  leather: 0x6e4524, leatherD: 0x4a2d16, leatherL: 0x8c5d33, pants: 0x4a3628, boot: 0x5f3c22, sole: 0x2a1b11, gold: 0xd8a53b, goldL: 0xf2cf6a,
  band: 0xddd3b3, bandD: 0xb3a886, steel: 0xc7d0da, steelD: 0x8a96a5, steelL: 0xf3f6fa, wood: 0x8c5b2c, woodD: 0x5c3a1b, white: 0xf1ece0,
  stone: 0x8f8c88, stoneD: 0x6a6763, stoneL: 0xb0ada7, moss: 0x6f8f33, mossL: 0x97b246, grass: 0x6a9a3a, grassL: 0x8fbf4a, dirt: 0x6b4a2e };

// ---------- hero parts (voxel units, pivots at the joints)
function headV(C = palette) {
  const v = new V();
  v.box(-4, 0, -4, 4, 8, 4, C.skin).box(-4, 0, -4, 4, 0, 4, C.skinD);
  for (const s of [-1, 1]) { v.set(3 * s, 3, 4, C.eyeW).set(3 * s, 4, 4, C.eyeW).set(2 * s, 3, 4, C.eyeD).set(2 * s, 4, 4, C.eye); v.box(Math.min(2 * s, 3 * s), 5, 4, Math.max(2 * s, 3 * s), 5, 4, C.hair); v.set(3 * s, 2, 4, C.blush); v.set(2 * s, 2, 4, C.lip); }
  v.set(0, 2, 5, C.skinD).set(0, 3, 5, C.skin).box(-1, 1, 4, 1, 1, 4, C.lip);
  return hairV(v, C);
}
function hairV(v, C) {
  const H = (x, y, z) => hash(x, y, z) > 0.76 ? C.hairL : C.hair;
  v.box(-5, 8, -5, 5, 9, 5, H).box(-4, 10, -4, 4, 10, 4, H).box(-5, 1, -5, 5, 8, -5, H).box(-4, -2, -5, 4, 0, -5, H);
  v.box(-5, 3, -4, -5, 8, 3, H).box(5, 3, -4, 5, 8, 3, H).box(-5, 0, -4, -5, 2, -1, H).box(5, 0, -4, 5, 2, -1, H);
  for (let x = -5; x <= 5; x++) { v.set(x, 7, 5, H).set(x, 8, 5, H); if (hash(x, 3, 1) > 0.35) v.set(x, 6, 5, H); if (x === -4 || x === -1 || x === 4 || x === 1) v.set(x, 5, 5, H); }
  for (let i = 0; i < 30; i++) { const x = Math.floor(hash(i, 1) * 11) - 5, z = Math.floor(hash(i, 2) * 11) - 5, h = 1 + Math.floor(hash(i, 3) * 3); for (let k = 0; k < Math.min(h, 2); k++) v.set(x, 10 + k, z, H); }
  for (let i = 0; i < 14; i++) { const s = hash(i, 5) > 0.5 ? 1 : -1, y = 2 + Math.floor(hash(i, 6) * 7), z = -5 + Math.floor(hash(i, 7) * 8); v.set(6 * s, y, z, H); }
  for (let i = 0; i < 10; i++) v.set(-4 + Math.floor(hash(i, 8) * 9), -1 + Math.floor(hash(i, 9) * 9), -6, H);
  return v;
}
function torsoV(C = palette, separateRoll = null) {
  const v = new V(), T = (x, y, z) => (vnoise(x * 0.6 + 3, y * 0.6 + z * 0.4) > 0.6 ? C.tunicL : C.tunic);
  v.box(-4, 0, -2, 4, 10, 2, T).box(-5, 1, -3, 5, 2, 3, C.leather).box(-1, 1, 4, 1, 2, 4, C.gold).set(0, 1, 4, C.leatherD);
  for (let t = 0; t <= 9; t++) { const x = Math.round(-3.5 + t * 0.8), y = 10 - t; v.set(x, y, 3, t % 3 === 1 ? C.gold : C.leatherD).set(x, y, -3, C.leatherD); }
  v.box(-4, 9, -3, 4, 10, 3, C.cloak).box(-3, 11, -2, 3, 11, 2, C.cloakL).box(-4, 9, -4, 4, 12, -3, C.cloakD).box(-3, 13, -4, 3, 13, -3, C.cloakD);
  for (let x = -4; x <= 4; x++) for (let z = -2; z <= 2; z++) { if (Math.abs(x) < 4 && Math.abs(z) < 2) continue; const len = 3 + Math.floor(hash(x, 9, z) * 3);
    for (let y = -len; y <= 0; y++) v.set(x, y, z, y <= -len + 1 ? C.tunicD : T); }
  v.box(4, -2, 1, 6, 0, 3, C.leatherL).set(5, 0, 4, C.gold);
  const roll = separateRoll ?? v;
  for (let x = -6; x <= 2; x++) for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) { if (dy * dy + dz * dz > 5) continue;
    const end = x === -6 || x === 2, ring = Math.round(Math.hypot(dy, dz)) % 2; roll.set(x, 12 + dy, -5 + dz, x === -4 || x === 0 ? C.leatherD : end ? (ring ? 0xc49a62 : 0x7a5a34) : 0x9a7448); }
  v.box(-8, 0, 0, -6, 0, 2, 0x3a2a1a).box(-8, -3, 0, -6, -3, 2, 0x3a2a1a).set(-7, 1, 1, 0x3a2a1a);
  for (let x = -8; x <= -6; x++) for (let z = 0; z <= 2; z++) for (let y = -2; y <= -1; y++) v.set(x, y, z, (x !== -7 && z !== 1) ? 0x3a2a1a : 0xffc860, (x !== -7 && z !== 1) ? 0 : 3);
  return v;
}
function cloakV(C = palette) {
  const v = new V();
  for (let x = -6; x <= 6; x++) { const len = 18 + Math.floor(hash(x, 4) * 4) - (Math.abs(x) > 4 ? 2 : 0), zc = Math.round((x / 6) ** 2 * 2);
    for (let y = -len; y <= 0; y++) { const edge = y < -len + 2 || Math.abs(x) === 6, patch = vnoise(x * 0.45 + 10, y * 0.35) > 0.56;
      const c = edge ? C.cloakD : patch ? (hash(x, y) > 0.7 ? C.cloakE : C.cloakL) : C.cloak, z = zc - Math.floor(-y * 0.12);
      v.set(x, y, z, c); if (y > -5) v.set(x, y, z - 1, C.cloakD); } }
  for (const s of [-1, 1]) { v.box(5 * s > 0 ? 5 : -7, -3, 0, 5 * s > 0 ? 7 : -5, 1, 5, (x, y) => (y === -3 ? C.cloakD : vnoise(x, y * 0.7) > 0.6 ? C.cloakL : C.cloak)); }
  v.box(-6, 0, 0, 6, 1, 1, C.cloak);
  return v;
}
function armV(C = palette) {
  const v = new V();
  v.box(-2, -3, -2, 2, 0, 2, (x, y) => (y === -3 ? C.tunicD : C.tunic)).box(-1, -6, -1, 1, -4, 1, C.tunic).box(-1, -10, -1, 1, -7, 1, (x, y) => (y % 2 ? C.band : C.bandD));
  v.box(-2, -10, -2, 2, -10, 2, C.leatherL).box(-1, -12, -1, 1, -11, 1, C.leather).box(-1, -13, 0, 1, -13, 1, C.leatherD);
  return v;
}
function legV(C = palette) {
  const v = new V();
  v.box(-1, -6, -1, 1, 0, 1, C.pants).box(-1, -5, 2, 1, -4, 2, C.leather).box(-1, -11, -1, 1, -7, 1, C.boot).box(-2, -7, -2, 2, -6, 2, C.leatherL);
  v.box(-1, -12, -1, 1, -12, 2, C.sole).box(-1, -11, 2, 1, -11, 2, C.boot).box(-1, -9, 2, 1, -9, 2, C.leatherD).set(0, -9, 2, C.gold);
  return v;
}
export { hash, vnoise, V, geo, palette as C, headV, torsoV, cloakV, armV, legV, hairV };
