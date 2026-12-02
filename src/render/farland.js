// The far view: a coarse mesh of the land beyond the chunks that are built, so that a tall cliff or a
// lighthouse is seen from far off. Sampled from the generator every FAR_STEP tiles out to FAR_RADIUS,
// in the colour of each place as the maps show it, with the squares where real chunks stand cut out.
// It has no trees, objects, arches, edits or rivers: those matter only close up.
import * as THREE from 'three';
import { BIOMES, SHORE, WATER_COLORS, LAVA_COLORS, ICE_COLORS, bandOf, WATER_BAND_COLORS } from '../world/biomes.js';
import { rgb } from './voxel.js';
import { CHUNK } from './terrain.js';

export const FAR_STEP = 8; // tiles between samples
export const FAR_RADIUS = 384; // tiles out from the player: past what the fog shows from a plane
const SNAP = 32; // the mesh is built round a point on this grid, and again when the player has moved off it
const ROWS = 6; // rows of samples taken each frame; 17 frames keeps the 97 x 97 rebuild below one snap
const DROP = 0.25; // it lies a little under the real ground where the two meet

const GROUND = Object.fromEntries(Object.entries(BIOMES).map(([k, b]) => [k, rgb(b.ground[0])]));
const WATER_BANDS = WATER_BAND_COLORS.map(rgb);
const POND = rgb(WATER_COLORS[0]), SAND = rgb(SHORE.ground[0]), LAVA = rgb(LAVA_COLORS[0]), ICE = rgb(ICE_COLORS[0]);
const ROCK_TOP = { stacks: rgb(0xb8b4a8), table: rgb(0xa9a08c), canyon: rgb(0xc08a5e) };
const SETTLED = rgb(0x9d8f7a);

// How the land looks at one spot from far away: { y, c: [r, g, b] }.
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
  return { y: t.h - DROP, c };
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
  constructor(scene, gen, built) {
    this.gen = gen;
    this.built = built;
    this.n = Math.round((FAR_RADIUS * 2) / FAR_STEP) + 1;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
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
    const sx = Math.round(px / SNAP) * SNAP, sz = Math.round(pz / SNAP) * SNAP;
    if (!this.work && (sx !== this.cx || sz !== this.cz)) {
      const n = this.n, x0 = sx - FAR_RADIUS, z0 = sz - FAR_RADIUS;
      this.work = { sx, sz, x0, z0, row: 0, pos: new Float32Array(n * n * 3), col: new Float32Array(n * n * 3) };
    }
    const w = this.work;
    if (w) {
      const n = this.n;
      for (let r = 0; r < ROWS && w.row < n; r++, w.row++) {
        for (let i = 0; i < n; i++) {
          const x = w.x0 + i * FAR_STEP, z = w.z0 + w.row * FAR_STEP, { y, c } = farSample(this.gen, x, z), k = (w.row * n + i) * 3;
          w.pos[k] = x;
          w.pos[k + 1] = y;
          w.pos[k + 2] = z;
          w.col.set(c, k);
        }
      }
      if (w.row >= n) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(w.pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(w.col, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(farNormals(w.pos, n), 3));
        // one index buffer, as big as a full cut-less grid, refilled in place when chunks come and go
        g.setIndex(new THREE.BufferAttribute(new Uint32Array((n - 1) * (n - 1) * 6), 1).setUsage(THREE.DynamicDrawUsage));
        g.setDrawRange(0, 0);
        this.mesh.geometry.dispose();
        this.mesh.geometry = g;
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
      const idx = farIndex(this.n, this.x0, this.z0, FAR_STEP, this.built);
      const index = this.mesh.geometry.index;
      index.array.set(idx);
      index.needsUpdate = true;
      this.mesh.geometry.setDrawRange(0, idx.length);
      this.mesh.geometry.computeBoundingSphere();
    }
  }
}
