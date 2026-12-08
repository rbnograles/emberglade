// The far view: a coarse mesh of the land beyond the chunks that are built, so that a tall cliff or a
// lighthouse is seen from far off. Sampled from the generator every FAR_STEP tiles out to FAR_RADIUS,
// in the colour of each place as the maps show it, with the squares where real chunks stand cut out.
// It has no trees, objects, arches, edits or rivers: those matter only close up.
import * as THREE from 'three';
import { BIOMES, SHORE, WATER_COLORS, LAVA_COLORS, ICE_COLORS, bandOf, BED_BAND_COLORS, WATER_BAND_COLORS } from '../../world/terrain/biomes.js';
import { rgb } from '../engine/voxel.js';
import { CHUNK } from './terrain.js';
import { farMaterial } from '../effects/surface-fx.js';

export const FAR_STEP = 8; // tiles between samples
export const FAR_RADIUS = 384; // tiles out from the player: past what the fog shows from a plane
// The outer far land: the same, much coarser, out to where the longest sight (1200 tiles from an
// aircraft, see SIGHT in main.js) has faded fully into the haze. It is cut away wherever the inner
// far land lies, and sits a little lower still so the two never fight where they overlap.
export const OUTER_STEP = 48;
export const OUTER_RADIUS = 2592;
const SNAP = 32; // the mesh is built round a point on this grid, and again when the player has moved off it
const ROWS = 6; // rows of samples taken each frame; 17 frames keeps the 97 x 97 rebuild below one snap
// ...and no more than this many milliseconds of them: where the world has not been worked out yet
// (just after a jump or a fast travel) a sample costs far more, and six rows once took ~30 ms a frame
const MS = 3;
const OUTER = { step: OUTER_STEP, radius: OUTER_RADIUS, snap: 128, rows: 2, drop: 2, ms: 1.5 }; // 109 x 109 over ~57 frames
const DROP = 0.25; // it lies a little under the real ground where the two meet

const GROUND = Object.fromEntries(Object.entries(BIOMES).map(([k, b]) => [k, rgb(b.ground[0])]));
const BED_BANDS = BED_BAND_COLORS.map(rgb);
const WATER_BANDS = WATER_BAND_COLORS.map(rgb);
const POND = rgb(WATER_COLORS[0]), SAND = rgb(SHORE.ground[0]), LAVA = rgb(LAVA_COLORS[0]), ICE = rgb(ICE_COLORS[0]);
const ROCK_TOP = { stacks: rgb(0xb8b4a8), table: rgb(0xa9a08c), canyon: rgb(0xc08a5e) };
const SETTLED = rgb(0x9d8f7a);
// the sea floor as a diver sees it from far off: pale sand in the shallows, darker out in the deep
const SEABED_SHALLOW = rgb(0x8f8a6c), SEABED_DEEP = rgb(0x4f6670);
// How much of the land trees cover, and the colour of their crowns, by biome (from their spawn odds:
// a crown spans a few tiles, so a few percent of tiles with a tree is woodland seen from afar).
const CROWNS = { meadow: [0.18, 0x5e9a3a], autumn: [0.45, 0xd9862e], blossom: [0.4, 0xe59ac4], pine: [0.62, 0x2f6b3a], mountain: [0.16, 0x37613d], snow: [0.08, 0x3d5f48], winter: [0.3, 0x3f6550], ash: [0.12, 0x4a3f3a], canyon: [0.04, 0x7a6a4a] };
const CROWN = Object.fromEntries(Object.entries(CROWNS).map(([k, [cover, hex]]) => [k, [cover, rgb(hex)]]));
const NO_CROWN = [0, [0, 0, 0]];
const COLD = new Set(['mountain', 'snow', 'winter', 'pine']);

// How the land looks at one spot from far away: { y, c: [r, g, b], tree (cover 0..1), treeCol, wet, cold },
// and from under the sea: bedY and bedC, the floor under any water (the same as y and c on land).
export function farSample(gen, x, z) {
  const t = gen.tile(x, z);
  let c;
  if (t.water) c = t.salt ? WATER_BANDS[bandOf(t.h - t.bed)] : POND;
  else if (t.lava) c = LAVA;
  else if (t.ice) c = ICE;
  else if (t.settled) c = SETTLED;
  else if (t.land && t.h >= 6 && ROCK_TOP[t.land]) c = ROCK_TOP[t.land];
  else if (t.shore) c = SAND;
  else c = GROUND[t.biome === 'ocean' ? 'meadow' : t.biome] ?? GROUND.meadow;
  const open = !t.water && !t.lava && !t.settled && !t.shore;
  const [tree, treeCol] = open ? CROWN[t.biome] ?? NO_CROWN : NO_CROWN;
  const deep = t.water ? Math.max(0, Math.min(1, (t.h - t.bed) / 24)) : 0;
  const bedC = t.salt && t.water ? BED_BANDS[bandOf(t.h - t.bed)] : t.water ? SEABED_SHALLOW.map((v, i) => v + (SEABED_DEEP[i] - v) * deep) : c;
  return { y: t.h - DROP, c, tree, treeCol, wet: t.water ? 1 : 0, cold: COLD.has(t.biome) ? 1 : 0, bedY: (t.water ? t.bed : t.h) - DROP, bedC };
}

// The triangles of every cell of an n by n grid (cell (i, j) is the square at x0 + i * step) that no
// built chunk covers. built(cx, cz) says whether the chunk is built.
export function farIndex(n, x0, z0, step, built) {
  const out = [];
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const mx = x0 + (i + 0.5) * step, mz = z0 + (j + 0.5) * step;
      if (built(Math.floor(mx / CHUNK), Math.floor(mz / CHUNK))) continue;
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      out.push(a, c, b, b, c, d);
    }
  }
  return Uint32Array.from(out);
}

// The surface normals of the grid, from the slope between neighbouring heights.
export function farNormals(pos, n, step = FAR_STEP) {
  const out = new Float32Array(n * n * 3);
  const y = (i, j) => pos[(Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))) * 3 + 1];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const nx = (y(i - 1, j) - y(i + 1, j)) / (2 * step), nz = (y(i, j - 1) - y(i, j + 1)) / (2 * step), len = Math.hypot(nx, 1, nz), k = (j * n + i) * 3;
      out[k] = nx / len;
      out[k + 1] = 1 / len;
      out[k + 2] = nz / len;
    }
  }
  return out;
}

export class FarLand {
  // built(cx, cz): is the chunk at that place built (and so drawn by the chunks themselves)?
  // The inner and outer meshes use the same clock as the water in the chunks.
  constructor(scene, gen, built, { step = FAR_STEP, radius = FAR_RADIUS, snap = SNAP, rows = ROWS, drop = 0, ms = MS, waterTime = { value: 0 }, waterOpacity = { value: 0.68 } } = {}) {
    this.gen = gen;
    this.built = built;
    this.step = step;
    this.radius = radius;
    this.snap = snap;
    this.rows = rows;
    this.ms = ms;
    this.drop = drop;
    this.n = Math.round((radius * 2) / step) + 1;
    this.waterTime = waterTime;
    this.waterOpacity = waterOpacity;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), farMaterial(waterTime, waterOpacity));
    this.bedMesh = new THREE.Mesh(this.mesh.geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.bedMesh.frustumCulled = false;
    this.mesh.add(this.bedMesh);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.cx = null; // where the mesh on show is centred
    this.cz = null;
    this.work = null; // a mesh being built, a few rows a frame
    this.version = -1; // which set of built chunks the index was cut for
  }

  // Call each frame. version: changes whenever chunks are built or let go.
  update(px, pz, version) {
    const { step, snap } = this;
    const sx = Math.round(px / snap) * snap, sz = Math.round(pz / snap) * snap;
    // a jump (a fast travel, a teleport): the land on show and any being built belong somewhere else,
    // so let both go rather than show the wrong land, or finish it, while the new is built
    const far = (x, z) => Math.max(Math.abs(x - sx), Math.abs(z - sz)) > this.radius / 2;
    if (this.work && far(this.work.sx, this.work.sz)) this.work = null;
    if (this.cx !== null && far(this.cx, this.cz)) this.cx = this.cz = null;
    if (!this.work && (sx !== this.cx || sz !== this.cz)) {
      const n = this.n, x0 = sx - this.radius, z0 = sz - this.radius;
      const grid = () => new Float32Array(n * n * 3);
      this.work = { sx, sz, x0, z0, row: 0, i: 0, pos: grid(), col: grid(), info: grid(), tree: grid(), bedPos: grid(), bedCol: grid(), bedInfo: grid() };
    }
    const w = this.work;
    if (w) {
      const n = this.n, start = performance.now();
      // up to `rows` rows' worth of samples, until `ms` has passed (a few samples, where a landmark or a
      // town is first worked out, cost several ms each, so the clock is read after every one)
      for (let done = 1; done <= this.rows * n && w.row < n; done++) {
        const i = w.i;
        const x = w.x0 + i * step, z = w.z0 + w.row * step, s = farSample(this.gen, x, z), y = s.y, k = (w.row * n + i) * 3;
        w.pos[k] = x;
        w.pos[k + 1] = y - this.drop;
        w.pos[k + 2] = z;
        w.col.set(s.c, k);
        w.info[k] = s.tree;
        w.info[k + 1] = s.wet;
        w.info[k + 2] = s.cold;
        w.tree.set(s.treeCol, k);
        w.bedPos[k] = x;
        w.bedPos[k + 1] = s.bedY - this.drop;
        w.bedPos[k + 2] = z;
        w.bedCol.set(s.bedC, k);
        w.bedInfo[k] = s.wet ? 0 : s.tree; // no trees and no water shimmer on the sea floor
        w.bedInfo[k + 2] = s.cold;
        if (++w.i === n) {
          w.i = 0;
          w.row++;
        }
        if (performance.now() - start >= this.ms) break;
      }
      if (w.row >= n) {
        // one index buffer, as big as a full cut-less grid, refilled in place when chunks come and go,
        // shared by the surface and the sea-floor meshes (see setSeabed)
        const index = new THREE.BufferAttribute(new Uint32Array((n - 1) * (n - 1) * 6), 1).setUsage(THREE.DynamicDrawUsage);
        const geometry = (pos, col, info) => {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          g.setAttribute('farInfo', new THREE.BufferAttribute(info, 3));
          g.setAttribute('treeCol', new THREE.BufferAttribute(w.tree, 3));
          g.setAttribute('normal', new THREE.BufferAttribute(farNormals(pos, n, step), 3));
          g.setIndex(index);
          g.setDrawRange(0, 0);
          return g;
        };
        this.surfaceGeo?.dispose();
        this.bedGeo?.dispose();
        if (!this.surfaceGeo) this.mesh.geometry.dispose();
        this.surfaceGeo = geometry(w.pos, w.col, w.info);
        this.bedGeo = geometry(w.bedPos, w.bedCol, w.bedInfo);
        this.bedMesh.geometry = this.bedGeo;
        this.mesh.geometry = this.seabed ? this.bedGeo : this.surfaceGeo;
        this.cx = w.sx;
        this.cz = w.sz;
        this.x0 = w.x0;
        this.z0 = w.z0;
        this.work = null;
        this.version = -1;
        this.mesh.visible = true;
      }
    }
    if (this.cx !== null && version !== this.version) {
      this.version = version;
      const idx = farIndex(this.n, this.x0, this.z0, step, this.built);
      const index = this.mesh.geometry.index;
      index.array.set(idx);
      index.needsUpdate = true;
      for (const g of [this.surfaceGeo, this.bedGeo]) {
        g.setDrawRange(0, idx.length);
        g.computeBoundingSphere();
      }
    }
  }

  // Under the sea the far land shows the sea floor instead of the water's surface, so a diver sees
  // the seabed run on into the distance as a walker sees the land. Both are built together, so the
  // switch is instant.
  setSeabed(on) {
    on = !!on;
    if (on === !!this.seabed) return;
    this.seabed = on;
    this.bedMesh.visible = !on;
    if (this.surfaceGeo) this.mesh.geometry = on ? this.bedGeo : this.surfaceGeo;
  }

  // The coarse ring round `inner` (a FarLand): cut away only where a whole cell of it lies inside the
  // inner far land's square, so there is never a gap between them. Pass the inner far land's centre as
  // the version when updating it (see main.js).
  static outer(scene, gen, inner) {
    const half = OUTER_STEP / 2 + CHUNK, edge = () => inner.radius - inner.step;
    return new FarLand(scene, gen, (cx, cz) => inner.cx !== null
      && Math.abs(cx * CHUNK + CHUNK / 2 - inner.cx) + half <= edge()
      && Math.abs(cz * CHUNK + CHUNK / 2 - inner.cz) + half <= edge(), { ...OUTER, waterTime: inner.waterTime, waterOpacity: inner.waterOpacity });
  }
}
