// Emberglade key art: the hero on a mossy block, eight skill vignettes round him and the world behind, all voxels.
// Shown behind the front door (ui/frontdoor.js) and on its own at /keyart.html. Builds in slices so the page stays
// responsive; createKeyArt(host, { maxDpr, reducedMotion, freeLook }) resolves to a controller (start, stop, setInset, dispose).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const tick = () => new Promise((r) => setTimeout(r, 0));

export async function createKeyArt(host, opts = {}) {
// ---------- noise + voxel container
const hash = (x, y, z = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi, 7), b = hash(xi + 1, zi, 7), c = hash(xi, zi + 1, 7), d = hash(xi + 1, zi + 1, 7); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const fbm = (x, z, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s; };
const life = (i, t, sp) => (t * sp + hash(i, 11)) % 1;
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
const matSolid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
const matGlow = new THREE.MeshBasicMaterial({ vertexColors: true });
function vmesh(gs, size = 1, { mat = matSolid, gmat = matGlow, shadow = true, receive = true } = {}) {
  const grp = new THREE.Group();
  if (gs.solid) { const m = new THREE.Mesh(gs.solid, mat); m.castShadow = shadow; m.receiveShadow = receive; grp.add(m); }
  if (gs.glow) grp.add(new THREE.Mesh(gs.glow, gmat));
  grp.scale.setScalar(size); return grp;
}
const vm = (v, size, o) => vmesh(geo(v, o), size, o);

// ---------- palette
const C = { skin: 0xc58b60, skinD: 0xa06a44, lip: 0x8a4b3a, blush: 0xd28a6c, eyeW: 0xefe9dc, eye: 0x47a356, eyeD: 0x1e3a22, hair: 0x2a1b12, hairL: 0x4a3221,
  tunic: 0x4d6a2d, tunicL: 0x6c8b39, tunicD: 0x37501f, cloak: 0x3a5526, cloakL: 0x87a23f, cloakD: 0x26391a, cloakE: 0xb3c06e,
  leather: 0x6e4524, leatherD: 0x4a2d16, leatherL: 0x8c5d33, pants: 0x4a3628, boot: 0x5f3c22, sole: 0x2a1b11, gold: 0xd8a53b, goldL: 0xf2cf6a,
  band: 0xddd3b3, bandD: 0xb3a886, steel: 0xc7d0da, steelD: 0x8a96a5, steelL: 0xf3f6fa, wood: 0x8c5b2c, woodD: 0x5c3a1b, white: 0xf1ece0,
  stone: 0x8f8c88, stoneD: 0x6a6763, stoneL: 0xb0ada7, moss: 0x6f8f33, mossL: 0x97b246, grass: 0x6a9a3a, grassL: 0x8fbf4a, dirt: 0x6b4a2e };

// ---------- hero parts (voxel units, pivots at the joints)
function headV() {
  const v = new V(), H = (x, y, z) => (hash(x, y, z) > 0.76 ? C.hairL : C.hair);
  v.box(-4, 0, -4, 4, 8, 4, C.skin).box(-4, 0, -4, 4, 0, 4, C.skinD);
  for (const s of [-1, 1]) { v.set(3 * s, 3, 4, C.eyeW).set(3 * s, 4, 4, C.eyeW).set(2 * s, 3, 4, C.eyeD).set(2 * s, 4, 4, C.eye); v.box(Math.min(2 * s, 3 * s), 5, 4, Math.max(2 * s, 3 * s), 5, 4, C.hair); v.set(3 * s, 2, 4, C.blush); v.set(2 * s, 2, 4, C.lip); }
  v.set(0, 2, 5, C.skinD).set(0, 3, 5, C.skin).box(-1, 1, 4, 1, 1, 4, C.lip);
  v.box(-5, 8, -5, 5, 9, 5, H).box(-4, 10, -4, 4, 10, 4, H).box(-5, 1, -5, 5, 8, -5, H).box(-4, -2, -5, 4, 0, -5, H);
  v.box(-5, 3, -4, -5, 8, 3, H).box(5, 3, -4, 5, 8, 3, H).box(-5, 0, -4, -5, 2, -1, H).box(5, 0, -4, 5, 2, -1, H);
  for (let x = -5; x <= 5; x++) { v.set(x, 7, 5, H).set(x, 8, 5, H); if (hash(x, 3, 1) > 0.35) v.set(x, 6, 5, H); if (x === -4 || x === -1 || x === 4 || x === 1) v.set(x, 5, 5, H); }
  for (let i = 0; i < 30; i++) { const x = Math.floor(hash(i, 1) * 11) - 5, z = Math.floor(hash(i, 2) * 11) - 5, h = 1 + Math.floor(hash(i, 3) * 3); for (let k = 0; k < Math.min(h, 2); k++) v.set(x, 10 + k, z, H); }
  for (let i = 0; i < 14; i++) { const s = hash(i, 5) > 0.5 ? 1 : -1, y = 2 + Math.floor(hash(i, 6) * 7), z = -5 + Math.floor(hash(i, 7) * 8); v.set(6 * s, y, z, H); }
  for (let i = 0; i < 10; i++) v.set(-4 + Math.floor(hash(i, 8) * 9), -1 + Math.floor(hash(i, 9) * 9), -6, H);
  return v;
}
function torsoV() {
  const v = new V(), T = (x, y, z) => (vnoise(x * 0.6 + 3, y * 0.6 + z * 0.4) > 0.6 ? C.tunicL : C.tunic);
  v.box(-4, 0, -2, 4, 10, 2, T).box(-5, 1, -3, 5, 2, 3, C.leather).box(-1, 1, 4, 1, 2, 4, C.gold).set(0, 1, 4, C.leatherD);
  for (let t = 0; t <= 9; t++) { const x = Math.round(-3.5 + t * 0.8), y = 10 - t; v.set(x, y, 3, t % 3 === 1 ? C.gold : C.leatherD).set(x, y, -3, C.leatherD); }
  v.box(-4, 9, -3, 4, 10, 3, C.cloak).box(-3, 11, -2, 3, 11, 2, C.cloakL).box(-4, 9, -4, 4, 12, -3, C.cloakD).box(-3, 13, -4, 3, 13, -3, C.cloakD);
  for (let x = -4; x <= 4; x++) for (let z = -2; z <= 2; z++) { if (Math.abs(x) < 4 && Math.abs(z) < 2) continue; const len = 3 + Math.floor(hash(x, 9, z) * 3);
    for (let y = -len; y <= 0; y++) v.set(x, y, z, y <= -len + 1 ? C.tunicD : T); }
  v.box(4, -2, 1, 6, 0, 3, C.leatherL).set(5, 0, 4, C.gold);
  for (let x = -6; x <= 2; x++) for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) { if (dy * dy + dz * dz > 5) continue;
    const end = x === -6 || x === 2, ring = Math.round(Math.hypot(dy, dz)) % 2; v.set(x, 12 + dy, -5 + dz, x === -4 || x === 0 ? C.leatherD : end ? (ring ? 0xc49a62 : 0x7a5a34) : 0x9a7448); }
  v.box(-8, 0, 0, -6, 0, 2, 0x3a2a1a).box(-8, -3, 0, -6, -3, 2, 0x3a2a1a).set(-7, 1, 1, 0x3a2a1a);
  for (let x = -8; x <= -6; x++) for (let z = 0; z <= 2; z++) for (let y = -2; y <= -1; y++) v.set(x, y, z, (x !== -7 && z !== 1) ? 0x3a2a1a : 0xffc860, (x !== -7 && z !== 1) ? 0 : 3);
  return v;
}
function cloakV() {
  const v = new V();
  for (let x = -6; x <= 6; x++) { const len = 18 + Math.floor(hash(x, 4) * 4) - (Math.abs(x) > 4 ? 2 : 0), zc = Math.round((x / 6) ** 2 * 2);
    for (let y = -len; y <= 0; y++) { const edge = y < -len + 2 || Math.abs(x) === 6, patch = vnoise(x * 0.45 + 10, y * 0.35) > 0.56;
      const c = edge ? C.cloakD : patch ? (hash(x, y) > 0.7 ? C.cloakE : C.cloakL) : C.cloak, z = zc - Math.floor(-y * 0.12);
      v.set(x, y, z, c); if (y > -5) v.set(x, y, z - 1, C.cloakD); } }
  for (const s of [-1, 1]) { v.box(5 * s > 0 ? 5 : -7, -3, 0, 5 * s > 0 ? 7 : -5, 1, 5, (x, y) => (y === -3 ? C.cloakD : vnoise(x, y * 0.7) > 0.6 ? C.cloakL : C.cloak)); }
  v.box(-6, 0, 0, 6, 1, 1, C.cloak);
  return v;
}
function armV() {
  const v = new V();
  v.box(-2, -3, -2, 2, 0, 2, (x, y) => (y === -3 ? C.tunicD : C.tunic)).box(-1, -6, -1, 1, -4, 1, C.tunic).box(-1, -10, -1, 1, -7, 1, (x, y) => (y % 2 ? C.band : C.bandD));
  v.box(-2, -10, -2, 2, -10, 2, C.leatherL).box(-1, -12, -1, 1, -11, 1, C.leather).box(-1, -13, 0, 1, -13, 1, C.leatherD);
  return v;
}
function legV() {
  const v = new V();
  v.box(-1, -6, -1, 1, 0, 1, C.pants).box(-1, -5, 2, 1, -4, 2, C.leather).box(-1, -11, -1, 1, -7, 1, C.boot).box(-2, -7, -2, 2, -6, 2, C.leatherL);
  v.box(-1, -12, -1, 1, -12, 2, C.sole).box(-1, -11, 2, 1, -11, 2, C.boot).box(-1, -9, 2, 1, -9, 2, C.leatherD).set(0, -9, 2, C.gold);
  return v;
}
function quiverV() {
  const v = new V(); v.box(-1, -7, -1, 1, 2, 1, (x, y) => (y % 4 === 0 ? C.leatherD : C.leather));
  for (const [x, z] of [[-1, 0], [0, 1], [1, -1]]) { v.box(x, 3, z, x, 4, z, C.wood).set(x, 5, z, C.white).set(x, 6, z, x === 0 ? 0xc23b3b : C.white); }
  return v;
}
function swordV(len = 22) {
  const v = new V(); v.box(0, -3, 0, 0, 1, 0, (x, y) => (y % 2 ? C.leather : C.leatherD)).box(-1, -5, -1, 1, -4, 1, C.gold);
  v.box(-4, 2, -1, 4, 3, 1, C.gold).box(-5, 3, 0, -5, 4, 0, C.goldL).box(5, 3, 0, 5, 4, 0, C.goldL).set(0, 3, 2, 0x5fd2ff, 2.5).set(0, 3, -2, 0x5fd2ff, 2.5);
  for (let y = 4; y <= 4 + len; y++) { const w = y >= 3 + len ? 0 : 1; for (let x = -w; x <= w; x++) v.set(x, y, 0, x === 0 && y < 2 + len ? C.steelD : (y + x) % 3 ? C.steel : C.steelL); }
  return v;
}
function bowV(drawn) {
  const v = new V(), R = 13;
  for (let y = -R; y <= R; y++) v.set(0, y, -Math.round((y / R) ** 2 * 4), Math.abs(y) > R - 2 ? C.woodD : C.wood);
  v.set(0, R + 1, -3, C.goldL).set(0, -R - 1, -3, C.goldL).box(-1, -2, -1, 1, 2, 1, C.leatherD);
  if (drawn) { v.line([0, R, -4], [0, 0, -11], 0xf3ecd8).line([0, -R, -4], [0, 0, -11], 0xf3ecd8); } else v.line([0, R, -4], [0, -R, -4], 0xf3ecd8);
  return v;
}
function spearV(glow) {
  const v = new V(); for (let y = -16; y <= 20; y++) v.set(0, y, 0, y % 6 === 0 ? C.leatherD : C.wood);
  v.box(-1, 21, -1, 1, 21, 1, C.gold);
  const hc = glow ? 0xffb050 : C.steel, hg = glow ? 3 : 0;
  v.box(-1, 22, 0, 1, 25, 0, hc, hg).box(0, 26, 0, 0, 28, 0, glow ? 0xfff0b0 : C.steelL, hg);
  return v;
}
function shieldV() {
  const v = new V();
  for (let x = -6; x <= 6; x++) for (let y = -7; y <= 7; y++) { const d = (x / 6.6) ** 2 + (y / 7.6) ** 2; if (d > 1) continue;
    v.set(x, y, 0, C.woodD).set(x, y, 1, (Math.floor(x / 3) + Math.floor(y / 2)) % 2 ? C.stone : C.stoneL); if (d > 0.72) v.set(x, y, 2, C.stoneD); }
  v.box(-1, -4, 2, 1, 4, 2, 0xe6f4ff, 1.4).box(-3, -1, 2, 3, 1, 2, 0xe6f4ff, 1.4);
  return v;
}
function arrowV(glow) {
  const v = new V(), c = glow ? 0xffd970 : C.wood, g = glow ? 3 : 0;
  v.box(0, 0, 0, 0, 12, 0, c, g).box(-1, 13, 0, 1, 13, 0, glow ? 0xfff4c0 : C.steel, g).set(0, 14, 0, glow ? 0xffffff : C.steelL, g);
  v.box(-1, 0, 0, -1, 2, 0, C.white, g ? 2 : 0).box(1, 0, 0, 1, 2, 0, C.white, g ? 2 : 0);
  return v;
}
let PG;
const parts = () => PG || (PG = { head: geo(headV()), torso: geo(torsoV()), cloak: geo(cloakV()), arm: geo(armV()), leg: geo(legV()), quiver: geo(quiverV()),
  sword: geo(swordV()), bow: geo(bowV(false)), bowD: geo(bowV(true)), spear: geo(spearV(false)), shield: geo(shieldV()) });

function hero(p = {}, o = {}) {
  const P = parts(), mk = (gs) => vmesh(gs, 1, o.ghost ? { mat: o.ghost, gmat: o.ghost, shadow: false, receive: false } : {});
  const R = (r) => r || [0, 0, 0];
  const g = new THREE.Group(), hips = new THREE.Group(); hips.position.y = 12 + (p.drop || 0); g.add(hips);
  const torso = new THREE.Group(); torso.rotation.set(p.lean || 0, p.twist || 0, p.tilt || 0); hips.add(torso); torso.add(mk(P.torso));
  const cloak = new THREE.Group(); cloak.position.set(0, 10, -3); cloak.rotation.x = p.cloak ?? 0.12; cloak.add(mk(P.cloak)); torso.add(cloak);
  const q = mk(P.quiver); q.position.set(3, 6, -5); q.rotation.z = -0.45; torso.add(q);
  const head = new THREE.Group(); head.position.set(0, 11, 0); head.rotation.set(...R(p.head)); head.add(mk(P.head)); torso.add(head);
  const arm = (side, r) => { const a = new THREE.Group(); a.position.set(6 * side, 9, 0); a.rotation.set(...R(r)); a.add(mk(P.arm));
    const h = new THREE.Group(); h.position.set(0, -12, 0); a.add(h); torso.add(a); return [a, h]; };
  const [armR, handR] = arm(-1, p.armR), [armL, handL] = arm(1, p.armL);
  const leg = (side, r) => { const l = new THREE.Group(); l.position.set(2 * side, 0, 0); l.rotation.set(...R(r)); l.add(mk(P.leg)); hips.add(l); return l; };
  const legR = leg(-1, p.legR), legL = leg(1, p.legL);
  const hold = (hand, key, rot, pos) => { if (!key) return null; const w = mk(P[key]); w.rotation.set(...R(rot)); if (pos) w.position.set(...pos); hand.add(w); return w; };
  return { g, hips, torso, cloak, head, armR, armL, legR, legL, handR, handL, wR: hold(handR, p.right, p.rightRot, p.rightPos), wL: hold(handL, p.left, p.leftRot, p.leftPos) };
}

// ---------- renderer, scene, camera
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, opts.maxDpr ?? 1.5));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
host.append(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc493c8, 110, 950);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2600);
const target = new THREE.Vector3(0, 5.2, -4), camBase = new THREE.Vector3(0, 1.8, 28);

scene.add(new THREE.HemisphereLight(0xd8c8ff, 0x5a5a36, 0.95));
const key = new THREE.DirectionalLight(0xffeeda, 2.6); key.position.set(-24, 38, 30); key.target.position.set(0, 0, -6);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -34, right: 34, top: 32, bottom: -22, near: 1, far: 140 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
scene.add(key, key.target);
const rim = new THREE.DirectionalLight(0xff9ccc, 1.6); rim.position.set(12, 18, -40); scene.add(rim);

// sky dome + sun glow
scene.add(new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vp; void main(){vp=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 vp; void main(){float h=vp.y; vec3 top=vec3(.035,.02,.16), mid=vec3(.36,.13,.42), hor=vec3(1.,.5,.36);
    vec3 c=h>.1?mix(mid,top,smoothstep(.08,.42,h)):mix(hor,mid,smoothstep(-.06,.1,h));
    float s=max(dot(vp,normalize(vec3(0.,.06,-1.))),0.); c+=vec3(1.,.72,.45)*(pow(s,40.)*.9+pow(s,6.)*.18); gl_FragColor=vec4(c,1.);}` })));
const canvasTex = (draw, s = 128) => { const c = document.createElement('canvas'); c.width = c.height = s; draw(c.getContext('2d'), s); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const haloTex = canvasTex((x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); });
const starTex = canvasTex((x, s) => { const c = s / 2; x.translate(c, c); const g = x.createRadialGradient(0, 0, 0, 0, 0, c); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; for (let i = 0; i < 4; i++) { x.rotate(Math.PI / 2); x.beginPath(); x.moveTo(0, -c); x.lineTo(c * 0.09, 0); x.lineTo(0, c); x.lineTo(-c * 0.09, 0); x.fill(); }
  x.beginPath(); x.arc(0, 0, c * 0.16, 0, 7); x.fill(); }, 256);
const sprite = (tex, color, k, scale, opacity = 1, fog = true) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity, fog }));
  s.scale.setScalar(scale); return s; };
const sun = sprite(haloTex, 0xffc890, 1.1, 520, 0.85, false); sun.position.set(0, 40, -1200); scene.add(sun);

// ---------- instanced sparks
const boxG = new THREE.BoxGeometry(1, 1, 1);
const crossG = (() => { const g = geo(new V().set(0, 0, 0, 0xffffff, 1).set(1, 0, 0, 0xffffff, 1).set(-1, 0, 0, 0xffffff, 1).set(0, 1, 0, 0xffffff, 1).set(0, -1, 0, 0xffffff, 1)).glow; g.deleteAttribute('color'); return g; })();
function sparks(parent, n, color, k, size, fn, geom = boxG, mat) {
  const m = new THREE.InstancedMesh(geom, mat || new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }), n); m.frustumCulled = false; parent.add(m);
  const d = new THREE.Object3D(), p = new THREE.Vector3();
  return (t) => { for (let i = 0; i < n; i++) { const s = fn(i, t, p); d.position.copy(p); d.scale.setScalar(Math.max(1e-4, size * s)); d.rotation.set(t * 1.3 + i, t * 0.9 + i * 2, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); } m.instanceMatrix.needsUpdate = true; };
}
function ringV(r, col, { g = 3, arc = Math.PI * 2, start = 0, th = 1, fade = false, ticks = 0 } = {}) {
  const v = new V(), n = Math.ceil(r * arc * 1.3);
  for (let i = 0; i <= n; i++) { const a = start + (arc * i) / n, gi = fade ? 0.4 + g * (i / n) : g;
    for (let k = 0; k < th; k++) v.set(Math.cos(a) * (r + k), 0, Math.sin(a) * (r + k), col, gi);
    if (ticks && i % ticks === 0) v.set(Math.cos(a) * (r + th), 0, Math.sin(a) * (r + th), col, gi).set(Math.cos(a) * (r - 1), 0, Math.sin(a) * (r - 1), col, gi); }
  return v;
}
const updates = [];

await tick();
// ---------- foreground meadow (voxel 0.5)
const hM = (x, z) => Math.max(-16, -2.3 - 0.0035 * x * x + (z > 0 ? -Math.min(z, 20) * 0.17 - Math.max(0, z - 20) * 0.06 : z * 0.3) + (fbm(x * 0.08 + 3, z * 0.08) - 0.5) * 2.4);
function field(v, i0, i1, k0, k1, step, hf, col) {
  const W = i1 - i0 + 1, D = k1 - k0 + 1, T = new Int16Array(W * D);
  for (let i = 0; i < W; i++) for (let k = 0; k < D; k++) T[i * D + k] = Math.round(hf((i + i0) * step, (k + k0) * step) / step);
  for (let i = 0; i < W; i++) for (let k = 0; k < D; k++) { const t = T[i * D + k]; let lo = t - 1;
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = k + dk; lo = (a < 0 || b < 0 || a >= W || b >= D) ? Math.min(lo, t - 16) : Math.min(lo, T[a * D + b]); }
    for (let y = lo; y <= t; y++) v.set(i + i0, y, k + k0, col(i + i0, y, k + k0, t)); }
  return (x, z) => { const i = Math.round(x / step) - i0, k = Math.round(z / step) - k0; return (T[Math.max(0, Math.min(W - 1, i)) * D + Math.max(0, Math.min(D - 1, k))] + 0.5) * step; };
}
const meadow = new V();
const topM = field(meadow, -130, 130, -124, 120, 0.5, hM, (x, y, z, t) => y === t ? (vnoise(x * 0.15, z * 0.15) > 0.62 ? C.grassL : hash(x, z) > 0.93 ? 0x7da843 : C.grass) : y > t - 3 ? C.dirt : C.stoneD);
// mossy blocks, arches and a framing tree, all at the meadow's 0.5 grain
function mossBlock(v, x0, y0, z0, w, h, d, seed) {
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) {
    const edge = (x === 0 || x === w - 1) + (y === h - 1) + (z === 0 || z === d - 1) >= 2; if (edge && hash(x + seed, y, z) > 0.55) continue;
    const top = y === h - 1 || (y >= h - 3 && hash(x, z, seed) > 0.6 && (x === 0 || z === 0 || x === w - 1 || z === d - 1));
    v.set(x0 + x, y0 + y, z0 + z, top ? (hash(x, z + seed) > 0.6 ? C.mossL : C.moss) : (y % 4 === 0 || (x + Math.floor(y / 4) * 3) % 6 === 0) ? C.stoneD : hash(x, y, z + seed) > 0.8 ? C.stoneL : C.stone); }
}
const iy = (x, z) => Math.round(topM(x, z) / 0.5);
for (const [x, z, w, h, d] of [[-7, 5, 4, 3, 4], [6.5, 7, 3, 3, 3], [-12, 1, 3, 4, 3], [13, -6, 4, 5, 3], [-4, 10, 2, 2, 3]]) mossBlock(meadow, Math.round(x / 0.5), iy(x, z), Math.round(z / 0.5), w, h, d, x * 7);
function arch(v, cx, cz, rot) {
  const by = iy(cx * 0.5, cz * 0.5), P = (x, y, z) => rot ? [cx + z, by + y, cz + x] : [cx + x, by + y, cz + z];
  for (const s of [-1, 1]) for (let y = 0; y < 14; y++) for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) { if (s > 0 && y > 9 && hash(x, y, z) > 0.4) continue; v.set(...P(s * 6 + x - 1, y, z - 1), y > 11 ? C.moss : y % 3 === 0 ? C.stoneD : C.stone); }
  for (let a = 0; a <= 20; a++) { const t = Math.PI * a / 20, x = -Math.cos(t) * 6, y = 13 + Math.sin(t) * 4; if (a > 15) continue; for (let z = -1; z <= 1; z++) v.set(...P(x, y, z), a % 4 ? C.stone : C.stoneD).set(...P(x, y + 1, z), C.moss); }
}
arch(meadow, -54, -50, false); arch(meadow, 62, -60, true);
function bigTree(v, cx, cz) {
  const by = iy(cx * 0.5, cz * 0.5);
  for (let y = -2; y < 26; y++) { const ox = Math.round(Math.sin(y * 0.18) * 1.5 + y * 0.12); v.box(cx - 2 + ox, by + y, cz - 2, cx + 1 + ox, by + y, cz + 1, (x, yy, z) => (hash(x, yy, z) > 0.75 ? C.woodD : 0x6b4526)); }
  for (const [dx, dy, dz, r] of [[4, 30, 0, 9], [-5, 27, 3, 7], [11, 25, -2, 7], [2, 36, -2, 6], [-9, 32, -3, 6]]) v.ball(cx + dx, by + dy, cz + dz, r, r * 0.75, r, (x, y, z) => (y > by + dy + 2 ? (hash(x, y, z) > 0.5 ? 0x7cb04c : 0x5e9a40) : hash(x, y, z) > 0.6 ? 0x4c8a3a : 0x3c6e30), 0, 0.5, dx);
}
bigTree(meadow, -86, -16);
function pine(v, x, by, z, h, s = 1) {
  for (let y = 0; y < 3 * s; y++) v.set(x, by + y, z, C.woodD);
  for (let l = 0; l < h; l++) { const r = Math.round((h - l) * 0.5 * s); for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.abs(dx) + Math.abs(dz) <= r) v.set(x + dx, by + 2 * s + l, z + dz, l % 2 ? 0x34603a : 0x2a5232); }
  v.set(x, by + 2 * s + h, z, 0x34603a);
}
for (const [x, z, h] of [[48, -30, 14], [60, -42, 16], [42, -50, 12], [-70, -40, 15], [-80, -60, 18], [70, -20, 13], [-40, -95, 16], [-60, -110, 18], [-24, -112, 14], [30, -100, 15], [52, -115, 18], [80, -90, 14], [-90, -100, 17], [12, -118, 13]]) pine(meadow, x, iy(x * 0.5, z * 0.5) + 1, z, h);
scene.add(vm(meadow, 0.5));

await tick();
// flowers and tufts (voxel 0.25), sitting on the meadow surface
const flowers = new V();
for (let i = 0; i < 300; i++) {
  const x = (hash(i, 21) - 0.5) * 60, z = -10 + hash(i, 22) ** 0.6 * 26;
  if (Math.abs(x) < 3.5 && z > -3 && z < 4) continue;
  const fx = Math.round(x / 0.25), fz = Math.round(z / 0.25), fy = Math.round(topM(x, z) / 0.25), kind = hash(i, 23);
  if (kind < 0.18) { const h = 3 + Math.floor(hash(i, 24) * 3); flowers.set(fx, fy, fz, 0x4f8a35); for (let k = 1; k <= h; k++) flowers.set(fx, fy + k, fz, k % 2 ? 0x8a5fd0 : 0xa982ea); flowers.set(fx + 1, fy + h - 1, fz, 0x9a70de).set(fx - 1, fy + h - 2, fz, 0x7c52c4); }
  else if (kind < 0.5) { flowers.box(fx, fy, fz, fx, fy + 1, fz, 0x4f8a35); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) flowers.set(fx + a, fy + 2, fz + b, 0xf6f2ea); flowers.set(fx, fy + 2, fz, 0xf2c94a); }
  else if (kind < 0.62) { flowers.box(fx, fy, fz, fx, fy + 1, fz, 0x4f8a35); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) flowers.set(fx + a, fy + 2, fz + b, 0xf08ac0); flowers.set(fx, fy + 2, fz, 0xffe08a); }
  else if (kind < 0.7) flowers.box(fx, fy, fz, fx, fy + 1, fz, 0x4f8a35).set(fx, fy + 2, fz, 0xf6d34a);
  else for (let k = 0; k < 3; k++) { const ox = Math.round((hash(i, k) - 0.5) * 3), oz = Math.round((hash(i, k + 5) - 0.5) * 3); flowers.box(fx + ox, fy, fz + oz, fx + ox, fy + (k % 2) + 1, fz + oz, k ? 0x86b84a : 0x6ea03c); }
}
const fl = vm(flowers, 0.25, { shadow: false }); fl.position.y = 0.125; scene.add(fl);

await tick();
// ---------- the hero's pedestal (voxel 0.25) and the hero
const ped = new V(); mossBlock(ped, -9, -12, -8, 18, 12, 16, 3); mossBlock(ped, -6, -14, 7, 12, 6, 6, 9);
for (let i = 0; i < 40; i++) { const x = -9 + Math.floor(hash(i, 31) * 18), z = hash(i, 32) > 0.5 ? -8 : 7, d = 1 + Math.floor(hash(i, 33) * 4); for (let k = 1; k <= d; k++) ped.set(x, -1 - k, z, k === d ? 0x5c8a30 : C.moss); }
const pedM = vm(ped, 0.25); pedM.position.y = 0.125; scene.add(pedM);
const main = hero({ armR: [-0.42, 0, -0.22], right: 'sword', rightRot: [2.5, 0, 0.64], armL: [0.08, 0, 0.14], left: 'bow', leftRot: [0, -1.35, 0.1], leftPos: [1.8, 0, 1.6], head: [-0.14, -0.22, 0], cloak: 0.18 });
main.g.scale.setScalar(0.24); main.g.rotation.y = 0.14; main.g.position.set(0, 0.1, 0.4); scene.add(main.g);
const lantern = new THREE.PointLight(0xffb85a, 6, 5, 2); lantern.position.set(-1.6, 2.6, 1.4); scene.add(lantern);
updates.push((t) => { main.cloak.rotation.x = 0.18 + Math.sin(t * 1.4) * 0.05; main.torso.rotation.x = Math.sin(t * 1.1) * 0.012; main.head.rotation.y = -0.22 + Math.sin(t * 0.45) * 0.06; });

await tick();
// ---------- background world (voxel 2.5)
const SB = 2.5, WATER = -15.5;
const hB = (x, z) => { const d = -z, near = Math.min(1, Math.max(0, (d - 40) / 70));
  let h = -16.5 + (fbm(x * 0.013, z * 0.013) - 0.42) * 10 * near;
  const m = Math.max(0, (d - 150) / 220) * (0.18 + 0.82 * Math.min(1, Math.max(0, (Math.abs(x + 30) - 30) / 120)));
  const ridge = 1 - Math.abs(fbm(x * 0.0065 + 7, z * 0.0065 + 2, 5) * 2 - 1); h += ridge * ridge * m * 115;
  if (x > -92 && x < -50 && z < -60 && z > -100) h = Math.max(h, 12 + (fbm(x * 0.05, z * 0.05) - 0.5) * 4);
  return h; };
const bg = new V();
const topB = field(bg, -150, 150, -180, -24, SB, hB, (x, y, z, t) => { const wy = y * SB, steep = t - y > 2;
  if (y === t) return wy > 44 + vnoise(x * 0.3, z * 0.3) * 14 ? 0xf4f0ff : wy > 24 || steep ? (hash(x, z) > 0.5 ? 0x8a8296 : 0x7a7388) : wy < WATER + 1.5 ? 0xc9b48a : vnoise(x * 0.2, z * 0.2) > 0.55 ? 0x4f7f38 : 0x5f9140;
  return wy > 20 ? 0x77708a : y > t - 2 ? 0x6b4a2e : 0x6c6670; });
for (let i = -150; i <= 150; i++) for (let k = -180; k <= -24; k++) { const t = Math.round(hB(i * SB, k * SB) / SB), w = Math.round(WATER / SB);
  for (let y = t + 1; y <= w; y++) bg.set(i, y, k, hash(i, k) > 0.8 ? 0x9fd6f0 : 0x6fb4dc, 1.0);
  const wy = t * SB; if (false && wy > WATER + 2 && wy < 16 && fbm(i * 0.07 + 5, k * 0.07) > 0.52 && hash(i, k, 3) > 0.72) pine(bg, i, t + 1, k, 4 + Math.floor(hash(i, k, 4) * 3), 1); }
for (let y = Math.round(WATER / SB); y <= Math.round(12 / SB) + 1; y++) for (let i = -24; i <= -21; i++) bg.set(i, y, -24, (y + i) % 3 ? 0xd6f1ff : 0x9fd6f0, 0.8).set(i, y, -23, 0xbfe8ff, 0.75);
scene.add(vm(bg, SB, { shadow: false }));
const fallMist = sprite(haloTex, 0xe8f6ff, 0.35, 30, 0.4); fallMist.position.set(-56, -12, -55); scene.add(fallMist);
updates.push(sparks(scene, 40, 0xe6f8ff, 1.0, 0.9, (i, t, p) => { const L = life(i, t, 0.5); p.set(-58 + hash(i, 1) * 9, 14 - L * 30, -57 + hash(i, 2) * 2); return 1 - L * 0.5; }));

await tick();
// glowing great tree on the right
const gt = new V();
for (let y = -4; y < 26; y++) { const r = y < 3 ? 4 - y * 0.6 : 2.2; for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) { if (x * x + z * z > r * r) continue;
  const vein = Math.abs(vnoise(x * 0.9 + y * 0.3, z * 0.9 + y * 0.2) - 0.5) < 0.05; gt.set(x + Math.round(Math.sin(y * 0.2) * 1.2), y, z, vein ? 0xffa040 : hash(x, y, z) > 0.6 ? 0x5a3a26 : 0x4a2e1e, vein ? 3 : 0); } }
for (const [dx, dy, dz, r] of [[0, 30, 0, 12], [-10, 26, 3, 8], [10, 27, -2, 9], [3, 37, -3, 8], [-6, 34, -4, 7]]) gt.ball(dx, dy, dz, r, r * 0.7, r, (x, y, z) => (y > dy + 3 ? 0xd6bdf4 : hash(x, y, z) > 0.55 ? 0xb698e2 : 0x9478c8), 0, 0.6, dy);
for (let i = 0; i < 90; i++) { const a = hash(i, 41) * 6.28, r = 4 + hash(i, 42) * 11; gt.set(Math.cos(a) * r, 22 + hash(i, 43) * 14, Math.sin(a) * r, 0xffb84d, 2.6); }
const gtm = vm(gt, 1.3, { shadow: false }); gtm.position.set(64, topB(64, -100) + 4, -100); scene.add(gtm);
const gtGlow = sprite(haloTex, 0xffa860, 1.2, 70, 0.55); gtGlow.position.set(64, topB(64, -100) + 24, -98); scene.add(gtGlow);

await tick();
// stone colossus in the haze, top right
const gol = new V(), GS = (x, y, z) => (vnoise(x * 0.4 + y * 0.2, z * 0.4 + y * 0.3) > 0.62 ? 0x5e7040 : hash(x, y, z) > 0.6 ? 0x5d5463 : 0x4a4250);
gol.box(-8, 0, -3, -3, 12, 3, GS).box(3, 0, -3, 8, 12, 3, GS).box(-11, 12, -5, 11, 30, 5, GS).ball(-12, 29, 0, 6, 5, 6, GS).ball(12, 29, 0, 6, 5, 6, GS);
gol.box(-18, 6, -3, -13, 27, 3, GS).box(13, 6, -3, 18, 27, 3, GS).box(-19, 1, -4, -12, 7, 4, GS).box(12, 1, -4, 19, 7, 4, GS);
gol.box(-5, 30, -2, 5, 38, 6, GS).box(-6, 36, -3, 6, 37, 7, 0x3e3746);
for (const s of [-1, 1]) gol.box(s * 2 - 1, 33, 7, s * 2 + 1, 34, 7, 0xff7a2a, 4);
gol.box(-2, 31, 7, 2, 31, 7, 0xff5a1a, 3);
for (let i = 0; i < 26; i++) { const x = -10 + Math.floor(hash(i, 51) * 21), y = 13 + Math.floor(hash(i, 52) * 17); gol.set(x, y, 6, 0xff7a3a, 1.6); if (hash(i, 53) > 0.5) gol.set(x + 1, y - 1, 6, 0xff7a3a, 1.6); }
for (let i = 0; i < 6; i++) pine(gol, -14 + i * 5, 34, -2 + (i % 2) * 3, 3, 1);
const golGlow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
const golM = vm(gol, 2.3, { shadow: false, gmat: golGlow }); golM.position.set(128, topB(128, -300) - 6, -300); golM.rotation.y = -0.45; scene.add(golM);
updates.push((t) => { golGlow.color.setScalar(0.75 + Math.sin(t * 1.7) * 0.25); });

await tick();
// clouds
const cl = new V();
for (let i = 0; i < 26; i++) { const x = (hash(i, 61) - 0.5) * 210, y = 10 + hash(i, 62) * 26, z = -hash(i, 63) * 14, r = 5 + hash(i, 64) * 7;
  cl.ball(x, y, z, r * 1.7, r * 0.7, r, (xx, yy) => (yy > y ? 0xfde8f4 : hash(xx, yy) > 0.5 ? 0xeac6e2 : 0xdcb4d6), 0, 0.4, i); }
const clm = vmesh(geo(cl, { jitter: 0.02 }), 7, { mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, fog: false, emissive: 0x3a2040 }), shadow: false, receive: false }); clm.position.set(0, -40, -820); scene.add(clm);

// ---------- vignette islands
function islandV(R, o = {}) {
  const v = new V(), depth = o.depth || R * 0.85;
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) { const d = Math.hypot(x, z) / R + (vnoise(x * 0.3 + 4, z * 0.3) - 0.5) * 0.28; if (d > 1) continue;
    const h = Math.round(depth * (1 - d) ** 0.8 * (0.7 + 0.6 * vnoise(x * 0.2 + 5, z * 0.2))) + 1, b = Math.round(vnoise(x * 0.25 + 9, z * 0.25 + 3) * 1.2);
    for (let y = -h; y <= b; y++) { let c = y === b ? (hash(x, z) > 0.7 ? (o.topL || C.grassL) : (o.top || C.grass)) : y >= b - 1 ? (o.side || C.dirt) : hash(x, y, z) > 0.75 ? C.stoneD : (o.rock || C.stone), g = 0;
      if (y === b && o.deco) [c, g] = o.deco(x, z, c, d); v.set(x, y, z, c, g); }
    if (d > 0.85 && hash(x, z, 2) > 0.8) for (let k = 1; k <= 1 + Math.floor(hash(x, z, 3) * 3); k++) v.set(x, b - 1 - k, z, 0x5c8a30); }
  return v;
}
const ELL = { cx: 0, cy: 6, rx: 22.5, ry: 11.6, z: -11 };
const vig = (ang, col, island, build) => {
  const a = (ang * Math.PI) / 180, W = new THREE.Group();
  W.position.set(ELL.cx + Math.cos(a) * ELL.rx, ELL.cy + Math.sin(a) * ELL.ry - 1.8, ELL.z); W.lookAt(camBase.x, W.position.y, camBase.z); scene.add(W);
  const halo = sprite(haloTex, col, 0.55, 12.5, 0.5); halo.position.set(0, 2, -3); W.add(halo);
  const rimM = new THREE.Mesh(new THREE.TorusGeometry(5.7, 0.05, 6, 120), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2.2), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  rimM.position.set(0, 2, -3.1); W.add(rimM);
  const L = new THREE.PointLight(col, 14, 11, 2); L.position.set(0, 2.6, 2); W.add(L);
  if (island) { const im = vm(islandV(17, island), 0.25); im.position.y = -0.38; W.add(im); }
  const P = new THREE.Group(); P.scale.setScalar(0.1); W.add(P);
  const up = build(W, P, col) || (() => {}); const ph = ang * 0.1;
  updates.push((t) => { P.position.y = Math.sin(t * 1.2 + ph) * 0.06; halo.material.opacity = 0.44 + Math.sin(t * 1.6 + ph) * 0.06; up(t); });
};
const crack = (cA, cB) => (x, z, c) => (Math.abs(vnoise(x * 0.35, z * 0.35) - 0.5) < 0.045 ? [cA, 3] : hash(x, z, 9) > 0.97 ? [cB, 2.4] : [c, 0]);
const glowMat = (col, k = 1.6, op = 0.4) => new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false });
const handIn = (h, P) => { const w = new THREE.Vector3(); P.updateMatrixWorld(true); h.handR.getWorldPosition(w); return P.worldToLocal(w); };

await tick();
// 1 herb lore
vig(141, 0x7dff6a, { deco: (x, z, c) => (hash(x, z, 5) > 0.93 ? [hash(x, z) > 0.5 ? 0xf6f2ea : 0xf08ac0, 0] : [c, 0]) }, (W, P, col) => {
  const h = hero({ drop: -4, legR: [0.84, 0, 0], legL: [-0.84, 0, 0], lean: 0.4, armR: [-0.95, 0, -0.08], armL: [-1.0, 0, 0.08], head: [0.35, 0, 0], cloak: 0.25 });
  h.g.rotation.y = 0.85; h.g.position.set(-8, 0, -2); P.add(h.g);
  const pl = new V().ball(0, 4, 0, 6, 4.5, 6, (x, y, z) => (hash(x, y, z) > 0.55 ? 0x5fa03f : 0x3f7a30), 0, 0.5);
  for (let i = 0; i < 26; i++) { const a = hash(i, 71) * 6.28, e = hash(i, 72) * 1.4; pl.set(Math.cos(a) * 6 * Math.cos(e - 0.7), 4 + Math.sin(e) * 4.6, Math.sin(a) * 6 * Math.cos(e - 0.7), hash(i, 73) > 0.5 ? 0xd8ff7a : 0x9dffb0, 2.4); }
  const plm = vm(pl, 1); plm.position.set(9, 0, 6); P.add(plm);
  const bk = new V(); for (let y = 0; y <= 4; y++) for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) { const d = Math.hypot(x, z); if (d < 3.5 && y > 0) continue; if (d <= 4.3) bk.set(x, y, z, (x + y + z) % 2 ? 0xb08a50 : 0x8a6a3a); }
  bk.ball(0, 5, 0, 3.5, 2, 3.5, (x, y, z) => (hash(x, y, z) > 0.5 ? 0x6fb04a : 0x4c8a3a)).set(-1, 7, 0, 0xf08ac0).set(1, 7, 1, 0xfff1a0); bk.box(-4, 5, 0, -4, 8, 0, 0x8a6a3a).box(4, 5, 0, 4, 8, 0, 0x8a6a3a).box(-3, 9, 0, 3, 9, 0, 0x8a6a3a);
  const bkm = vm(bk, 1); bkm.position.set(-20, 0, 10); P.add(bkm);
  for (const [x, z, s] of [[-5, 16, 1], [1, 18, 0.8]]) { const b = new V().box(-2, 0, -2, 2, 4, 2, 0x6dff8a, 1.7).box(-1, 5, -1, 1, 6, 1, 0xd6ffe0, 1.2).box(-1, 7, -1, 1, 7, 1, 0x8a6a3a); const bm = vm(b, s); bm.position.set(x, 0, z); P.add(bm); }
  const vine = new V(); for (let i = 0; i < 70; i++) { const a = i * 0.32, y = i * 0.42, r = 8 + Math.sin(i * 0.2) * 2; vine.set(Math.cos(a) * r, y, Math.sin(a) * r, 0x5fd04a, 1.6); if (i % 5 === 0) vine.set(Math.cos(a) * (r + 1), y + 1, Math.sin(a) * (r + 1), 0xb6ff8a, 2.4); }
  const vn = vm(vine, 1); vn.position.set(9, 2, 6); P.add(vn);
  const sp = sparks(P, 16, col, 3.2, 1.3, (i, t, p) => { const L = life(i, t, 0.22), a = hash(i, 3) * 6.28, r = 3 + hash(i, 4) * 11; p.set(9 + Math.cos(a) * r, 3 + L * 30, 6 + Math.sin(a) * r * 0.6); return Math.sin(L * Math.PI); }, crossG);
  return (t) => { vn.rotation.y = t * 0.5; sp(t); };
});
await tick();
// 2 ascension
vig(90, 0xffd24a, null, (W, P, col) => {
  const cloud = new V(); for (let i = 0; i < 7; i++) cloud.ball((hash(i, 81) - 0.5) * 24, hash(i, 82) * 3, (hash(i, 83) - 0.5) * 14, 6 + hash(i, 84) * 4, 3.5, 5, (x, y) => (y > 2 ? 0xfff4fb : 0xf0d4ea), 0, 0.4, i);
  const cm = vm(cloud, 0.25, { shadow: false }); cm.position.y = -1.2; W.add(cm);
  const st = new V(); for (let k = 0; k < 15; k++) { const a = k * 0.5 - 1.2, y = k * 2; for (let r = 9; r <= 13; r++) for (let aa = -0.2; aa <= 0.2; aa += 0.055) st.set(Math.cos(a + aa) * r, y, Math.sin(a + aa) * r, (r === 9 || r === 13) ? 0xffe9a0 : 0xffc84a, 2.2); }
  P.add(vm(st, 1));
  const h = hero({ armR: [0.1, 0, -1.05], armL: [0.1, 0, 1.05], head: [-0.5, 0, 0], legL: [-0.15, 0, 0.06], legR: [0.22, 0, -0.06], cloak: 0.55 });
  h.g.position.set(0, 28, 0); P.add(h.g);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.4, 16, 28, 1, true), glowMat(col, 1.3, 0.22)); beam.position.y = 5.6; W.add(beam);
  const star = sprite(starTex, 0xfff2c0, 2.2, 3.6, 0.95); star.position.set(0, 6.9, 0.2); W.add(star);
  const r1 = vm(ringV(12, 0xffe080, { ticks: 6 }), 1), r2 = vm(ringV(17, 0xffc84a, { arc: 4.6, fade: true }), 1); r1.position.y = 40; r2.position.y = 27; P.add(r1, r2);
  const sp = sparks(P, 26, col, 3, 0.9, (i, t, p) => { const L = life(i, t, 0.3), a = hash(i, 5) * 6.28 + t * 0.6, r = 5 + hash(i, 6) * 9; p.set(Math.cos(a) * r, L * 60 - 4, Math.sin(a) * r); return Math.sin(L * Math.PI); });
  return (t) => { h.g.position.y = 28 + Math.sin(t * 1.3) * 1.2; h.cloak.rotation.x = 0.55 + Math.sin(t * 2) * 0.08; r1.rotation.y = t * 0.8; r2.rotation.y = -t * 0.6; star.material.rotation = t * 0.3; star.scale.setScalar(3.4 + Math.sin(t * 3) * 0.3); sp(t); };
});
await tick();
// 3 spear cast
vig(48, 0xff8a2a, { top: 0x7d8a52, topL: 0x9aa060, deco: crack(0xff7a2a, 0xffc060) }, (W, P, col) => {
  const h = hero({ drop: -2, legL: [-0.8, 0, 0], legR: [0.75, 0, 0], lean: 0.32, armR: [-1.85, 0, -0.1], armL: [0.7, 0, 0.35], cloak: 0.6 });
  h.g.rotation.y = Math.PI / 2 - 0.35; h.g.position.set(-16, 0, 0); P.add(h.g);
  const spr = vmesh(geo(spearV(true)), 1); spr.rotation.z = -Math.PI / 2 + 0.14; P.add(spr);
  const deb = new THREE.InstancedMesh(boxG, new THREE.MeshStandardMaterial({ color: 0x8a8076, roughness: 1 }), 14); deb.castShadow = true; P.add(deb);
  const d = new THREE.Object3D();
  const sp = sparks(P, 34, col, 3.2, 1.4, (i, t, p) => { const L = life(i, t, 1.1); p.set(spr.position.x - 14 - L * 28, spr.position.y - 1 + (hash(i, 1) - 0.5) * 6 * L, (hash(i, 2) - 0.5) * 6 * L); return 1 - L; });
  return (t) => { spr.position.set(14 + Math.sin(t * 2) * 1.5, 22 + Math.sin(t * 2.4) * 0.8, 0); sp(t);
    for (let i = 0; i < 14; i++) { const L = life(i, t, 0.35); d.position.set(-4 + hash(i, 7) * 22, L * 22, (hash(i, 8) - 0.5) * 12); d.rotation.set(t * 2 + i, t + i, 0); d.scale.setScalar(2.4 * (1 - L * 0.6)); d.updateMatrix(); deb.setMatrixAt(i, d.matrix); }
    deb.instanceMatrix.needsUpdate = true; };
});
await tick();
// 4 archery
vig(10, 0xffc64a, {}, (W, P, col) => {
  const h = hero({ armL: [-1.57, 0, 0.05], left: 'bowD', leftRot: [Math.PI / 2, 0, 0], armR: [-1.35, 0, -0.32], head: [0, 0.12, 0], legL: [-0.32, 0, 0], legR: [0.3, 0, 0] });
  h.g.rotation.y = Math.PI / 2 - 0.3; h.g.position.set(-16, 0, 0); P.add(h.g);
  const tg = new V(); tg.box(0, 0, -5, 0, 10, -5, C.woodD).box(0, 0, 5, 0, 10, 5, C.woodD);
  for (let y = -8; y <= 8; y++) for (let z = -8; z <= 8; z++) { const r = Math.hypot(y, z); if (r > 7.6) continue;
    const ring = r < 1.6 ? [0xffe27a, 2.6] : r < 3.3 ? [0xd23c3c, 0] : r < 5 ? [0xf3ece0, 0] : r < 6.6 ? [0xd23c3c, 0] : [C.wood, 0]; tg.set(-1, 16 + y, z, ring[0], ring[1]).set(0, 16 + y, z, C.wood); }
  const tm = vm(tg, 1); tm.position.set(25, 0, -2); P.add(tm);
  const ar = vmesh(geo(arrowV(true)), 1); ar.rotation.z = -Math.PI / 2; P.add(ar);
  const flash = sprite(starTex, col, 2, 2.2, 0.9); flash.position.set(2.35, 1.6, -0.2); W.add(flash);
  let ax = 0, ay = 0;
  const sp = sparks(P, 24, col, 3, 0.8, (i, t, p) => { const L = life(i, t, 1.6); p.set(ax - 4 - L * 16, ay + (hash(i, 1) - 0.5) * 2, (hash(i, 2) - 0.5) * 2); return 1 - L; });
  return (t) => { const k = (t * 0.7) % 1; ax = -6 + k * 26; ay = 20 - k * 4.5; ar.position.set(ax, ay, 0); ar.visible = k < 0.96;
    flash.material.opacity = k > 0.9 ? (1 - k) * 9 : 0.08; flash.scale.setScalar(1.6 + (k > 0.9 ? (k - 0.9) * 20 : 0)); sp(t); };
});
await tick();
// 5 arcane trio: fire, lightning, ice
vig(-24, 0xb06cff, { top: 0x5a5470, topL: 0x6e6888, side: 0x4a4458, deco: (x, z, c) => (hash(x, z, 6) > 0.95 ? [0xc08aff, 2.2] : [c, 0]) }, (W, P, col) => {
  const h = hero({ armR: [-2.65, 0, -0.2], armL: [-1.1, 0, 0.55], head: [-0.28, 0.1, 0], legL: [-0.2, 0, 0.12], legR: [0.18, 0, -0.12], cloak: 0.3 });
  h.g.rotation.y = -0.35; P.add(h.g);
  const hp = handIn(h, P);
  const rg = new THREE.Group(); rg.position.set(hp.x, hp.y + 9, hp.z + 1); P.add(rg);
  const r1 = vm(ringV(9, 0xc89aff, { ticks: 5 }), 1), r2 = vm(ringV(5, 0xe2c8ff, { arc: 5.2 }), 1); r1.rotation.x = r2.rotation.x = Math.PI / 2; rg.add(r1, r2);
  const core = vm(new V().box(-1, -1, -1, 1, 1, 1, 0xf2e2ff, 3.2), 1); rg.add(core);
  const fb = new V(); for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) for (let z = -5; z <= 5; z++) { const r = Math.hypot(x, y, z) + (hash(x, y, z) - 0.5) * 1.4; if (r < 5) fb.set(x, y, z, r < 2.2 ? 0xfff1a0 : r < 3.7 ? 0xffa83a : 0xff5a2a, 3); }
  const fbm_ = vm(fb, 1); fbm_.position.set(-15, 16, 5); P.add(fbm_);
  const cr = new V(); for (const [x, z, hh, s] of [[0, 0, 12, 2], [4, 2, 8, 1], [-3, 3, 7, 1], [2, -3, 6, 1], [6, -1, 5, 1]]) for (let y = 0; y <= hh; y++) { const w = Math.max(0, Math.round(s * (1 - y / hh) + 0.4)); cr.box(x - w, y, z - w, x + w, y, z + w, y > hh - 3 ? 0xe2f8ff : 0x8ad8ff, 1.7); }
  const crm = vm(cr, 1); crm.position.set(12, 0, 9); crm.rotation.z = -0.1; P.add(crm);
  const BOLT = 40, bm = new THREE.InstancedMesh(boxG, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe0c4ff).multiplyScalar(4) }), BOLT); bm.frustumCulled = false; P.add(bm);
  const d = new THREE.Object3D(); let last = -1;
  const fl = sparks(P, 18, 0xff9a3a, 3, 1, (i, t, p) => { const L = life(i, t, 0.9); p.set(-15 + (hash(i, 1) - 0.5) * 6, 18 + L * 12, 5 + (hash(i, 2) - 0.5) * 6); return 1 - L; });
  const sp = sparks(P, 20, col, 3, 0.8, (i, t, p) => { const a = hash(i, 9) * 6.28 + t * 0.9, r = 12 + hash(i, 8) * 8; p.set(Math.cos(a) * r, 6 + hash(i, 7) * 26 + Math.sin(t + i) * 2, Math.sin(a) * r * 0.5); return 0.6 + 0.4 * Math.sin(t * 3 + i); });
  return (t) => { rg.rotation.z = t * 0.7; r2.rotation.y = -t * 1.4; core.rotation.set(t, t * 1.3, 0); fbm_.rotation.set(t * 0.8, t * 1.1, 0); fbm_.scale.setScalar(1 + Math.sin(t * 6) * 0.06); fl(t); sp(t);
    const step = Math.floor(t * 11); if (step !== last) { last = step; let x = 15, y = 34, z = 3;
      for (let i = 0; i < BOLT; i++) { const nx = 15 + (hash(step, i) - 0.5) * 8, ny = 34 - (i + 1) * 0.82; const k = i % 2 ? 0.5 : 1; x = x + (nx - x) * 0.45; y = ny; z = 3 + (hash(i, step, 2) - 0.5) * 2; d.position.set(x, y, z); d.scale.setScalar(k * 1.1); d.rotation.set(0, 0, 0); d.updateMatrix(); bm.setMatrixAt(i, d.matrix); }
      bm.instanceMatrix.needsUpdate = true; bm.visible = hash(step, 5) > 0.25; } };
});
await tick();
// 6 stone ward
vig(230, 0x8ad0ff, { top: 0x8f9a7a, topL: 0xa6ae8c, deco: (x, z, c) => ((Math.abs(x) % 5 === 0 || Math.abs(z) % 5 === 0) && Math.hypot(x, z) < 12 ? [C.stoneD, 0] : Math.hypot(x, z) < 12 ? [hash(x, z) > 0.5 ? C.stone : C.stoneL, 0] : [c, 0]) }, (W, P, col) => {
  const h = hero({ drop: -2, legL: [-0.3, 0, 0.28], legR: [0.25, 0, -0.28], lean: 0.25, armL: [-1.35, 0, 0.15], left: 'shield', leftRot: [Math.PI / 2, 0, 0], leftPos: [0, -1, 1], armR: [-0.4, 0, -0.32], right: 'sword', rightRot: [2.5, 0, 0], cloak: 0.3 });
  h.g.rotation.y = -0.35; P.add(h.g);
  const ru = new V(); for (const [x, z, hh] of [[-15, -7, 14], [14, -9, 9], [-11, 8, 6]]) for (let y = 0; y < hh; y++) ru.box(x - 2, y, z - 2, x + 1, y, z + 1, (xx, yy, zz) => (y > hh - 3 && hash(xx, yy, zz) > 0.5 ? C.moss : y % 3 === 0 ? C.stoneD : C.stone));
  P.add(vm(ru, 1));
  const domeG = new THREE.SphereGeometry(3.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const dome = new THREE.Mesh(domeG, new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(0.5), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(domeG, 1), new THREE.LineBasicMaterial({ color: new THREE.Color(0xbfe8ff).multiplyScalar(2.6), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  dome.position.y = edges.position.y = 0.02; W.add(dome, edges);
  const orb = new THREE.InstancedMesh(boxG, new THREE.MeshStandardMaterial({ color: 0xa8a49c, roughness: 1 }), 8); orb.castShadow = true; P.add(orb); const d = new THREE.Object3D();
  const sp = sparks(P, 22, col, 3, 0.7, (i, t, p) => { const a = hash(i, 4) * 6.28, e = hash(i, 5) * 1.5, r = 31; p.set(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); return 0.5 + 0.5 * Math.sin(t * 4 + i * 2); });
  return (t) => { edges.material.opacity = 0.65 + Math.sin(t * 2.2) * 0.2; dome.rotation.y = edges.rotation.y = t * 0.15; sp(t);
    for (let i = 0; i < 8; i++) { const a = i * 0.785 + t * 0.5, r = 38 + (i % 2) * 5; d.position.set(Math.cos(a) * r, 8 + (i % 3) * 8 + Math.sin(t + i) * 2, Math.sin(a) * r * 0.6); d.rotation.set(t + i, t * 0.7, i); d.scale.setScalar(3.5 + (i % 3)); d.updateMatrix(); orb.setMatrixAt(i, d.matrix); }
    orb.instanceMatrix.needsUpdate = true; };
});
await tick();
// 7 crimson whirl
vig(205, 0xff3b4a, { top: 0x5a4a44, topL: 0x6e5a50, side: 0x4a3a34, deco: crack(0xff5a2a, 0xff9a40) }, (W, P, col) => {
  const pivot = new THREE.Group(); P.add(pivot);
  const h = hero({ drop: -2, legL: [-0.2, 0, 0.38], legR: [0.25, 0, -0.38], lean: 0.18, tilt: 0.12, armR: [-0.15, 0, -1.48], right: 'sword', rightRot: [Math.PI, 0, 0], armL: [0.35, 0, 0.95], cloak: 0.7 });
  pivot.add(h.g);
  const r1 = vm(ringV(21, 0xff4a5a, { arc: 5.2, fade: true, th: 2 }), 1), r2 = vm(ringV(26, 0xff8a6a, { arc: 3.6, fade: true }), 1); r1.position.y = 15; r2.position.y = 10; r2.rotation.z = 0.12; P.add(r1, r2);
  const deb = new THREE.InstancedMesh(boxG, new THREE.MeshStandardMaterial({ color: 0x6e5a50, roughness: 1 }), 10); P.add(deb); const d = new THREE.Object3D();
  const sp = sparks(P, 26, col, 3.2, 0.8, (i, t, p) => { const a = hash(i, 4) * 6.28 + t * 3, r = 18 + hash(i, 5) * 10; p.set(Math.cos(a) * r, 6 + hash(i, 6) * 16, Math.sin(a) * r); return 0.4 + hash(i, 7); });
  return (t) => { pivot.rotation.y = t * 2.2; r1.rotation.y = t * 2.2 + 0.4; r2.rotation.y = t * 2.2 + 1.6; sp(t);
    for (let i = 0; i < 10; i++) { const L = life(i, t, 0.3), a = hash(i, 8) * 6.28; d.position.set(Math.cos(a) * (10 + L * 16), L * 18, Math.sin(a) * (10 + L * 16)); d.rotation.set(t * 3 + i, t * 2, 0); d.scale.setScalar(2.6 * (1 - L * 0.5)); d.updateMatrix(); deb.setMatrixAt(i, d.matrix); }
    deb.instanceMatrix.needsUpdate = true; };
});
await tick();
// 8 wind dash
vig(172, 0x5ff2ff, { deco: (x, z, c, d) => (d < 0.55 ? [hash(x, z) > 0.8 ? 0xbfeaff : 0x5fb6e6, 1.05] : [c, 0]) }, (W, P, col) => {
  const pose = { lean: 0.75, legL: [-1.05, 0, 0], legR: [0.95, 0, 0], armR: [1.05, 0, -0.2], armL: [0.95, 0, 0.2], head: [-0.55, 0, 0], cloak: 1.0 };
  const h = hero(pose); h.g.rotation.y = Math.PI / 2 - 0.25; h.g.position.set(12, 9, 0); P.add(h.g);
  const ghosts = [0.32, 0.2, 0.11].map((op, i) => { const gh = hero(pose, { ghost: glowMat(col, 1.4, op) }); gh.g.rotation.y = Math.PI / 2 - 0.25; gh.g.position.set(1 - i * 11, 9 - i * 0.5, 0); P.add(gh.g); return gh; });
  const sw = []; for (const [r, y, a] of [[16, 18, 2.4], [22, 10, 2.0]]) { const m = vm(ringV(r, 0x9ff8ff, { arc: a, fade: true }), 1); m.position.set(-6, y, 0); m.rotation.z = Math.PI / 2; P.add(m); sw.push(m); }
  const speed = sparks(P, 26, col, 3, 1, (i, t, p) => { const L = life(i, t, 1.4); p.set(16 - L * 46, 6 + hash(i, 1) * 20, (hash(i, 2) - 0.5) * 14); return (1 - L) * 0.9; });
  const splash = sparks(P, 30, 0xd8f6ff, 2, 0.9, (i, t, p) => { const L = life(i, t, 0.8), a = hash(i, 3) * 6.28, v = 6 + hash(i, 4) * 8; p.set(-14 + Math.cos(a) * v * L * 1.4, 1 + v * L * 2.2 - 22 * L * L, Math.sin(a) * v * L); return 1 - L; });
  return (t) => { const k = Math.sin(t * 2.2); h.g.position.x = 12 + k * 1.2; ghosts.forEach((g, i) => (g.g.position.x = 1 - i * 11 + k * (0.8 - i * 0.2))); sw.forEach((m, i) => (m.rotation.x = t * (1.6 + i * 0.4))); speed(t); splash(t); };
});

// ---------- post, layout, loop
const rt = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.8, 0.5, 0.95); composer.addPass(bloom);
composer.addPass(new OutputPass());
const controls = opts.freeLook ? new OrbitControls(camera, renderer.domElement) : null;
if (controls) { controls.enabled = false; controls.enableDamping = true; controls.target.copy(target); controls.minDistance = 8; controls.maxDistance = 120; controls.maxPolarAngle = Math.PI * 0.55; }
// inset: pixels on the left covered by a menu, so the picture centres in the space beside it
let dist = 1, inset = 0;
const layout = () => { const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h;
  dist = Math.min(1.6, Math.max(1, 1.78 / (Math.max(1, w - inset) / h)) ** 0.85);
  if (inset > 0) camera.setViewOffset(w, h, -inset / 2, 0, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix(); };
const ro = new ResizeObserver(layout); ro.observe(host); layout();
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
const onMove = (e) => { mouse.tx = e.clientX / innerWidth - 0.5; mouse.ty = e.clientY / innerHeight - 0.5; };
addEventListener('pointermove', onMove);
let paused = !!opts.reducedMotion, t = 0, last = performance.now(), raf = 0, running = false;
const camPos = new THREE.Vector3();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!paused) t += dt;
  for (const u of updates) u(t);
  if (controls?.enabled) controls.update();
  else { mouse.x += (mouse.tx - mouse.x) * 0.05; mouse.y += (mouse.ty - mouse.y) * 0.05;
    camPos.copy(camBase).sub(target).multiplyScalar(dist).add(target); camPos.x += mouse.x * 5 + Math.sin(t * 0.12) * 0.8; camPos.y += -mouse.y * 2.5 + Math.sin(t * 0.17) * 0.3;
    camera.position.copy(camPos); camera.lookAt(target); }
  composer.render(); if (running) raf = requestAnimationFrame(frame);
}
return {
  scene, camera, canvas: renderer.domElement,
  start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
  stop() { running = false; cancelAnimationFrame(raf); },
  get paused() { return paused; },
  setPaused(v) { paused = !!v; },
  setFreeLook(v) { if (!controls) return; controls.enabled = !!v; if (!v) controls.target.copy(target); },
  setInset(px) { if (px === inset) return; inset = px; layout(); },
  dispose() {
    this.stop(); ro.disconnect(); removeEventListener('pointermove', onMove); controls?.dispose();
    scene.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); } });
    rt.dispose(); composer.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
  },
};
}
