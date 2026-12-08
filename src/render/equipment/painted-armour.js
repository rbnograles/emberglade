// Armour as a few painted boxes, baked from the voxel sculpture of each piece (armour-models.js),
// so the design, the colours and the icon stay as they are. The large masses of a part become
// solid boxes. Small relief on a box (rivets, trim, a raised plate one voxel high) becomes paint on
// its face. What stands clear of the boxes (a crest, a fin, a plume, crown points) becomes cut-outs:
// one sheet to each layer of its voxels, across its thinnest side, with the empty pixels cut away. Each voxel is two pixels wide, the same grain as the painted
// body (painted-traveller.js), and plate edges get a light top and a dark foot. A trial, on with
// ?painted (see characters.js).
import * as THREE from 'three';
import { Atlas, box } from '../characters/painted-traveller.js';
import { wornArmourVox } from './armour-models.js';

const PAGE = 512; // one page of armour paint, in pixels: about twenty suits
const PX = 2; // pixels to a voxel
const MAX_BOXES = 8, MAX_CARDS = 24;
const LIGHT = [255, 246, 208];

// n: the face's normal; u, v: where the next pixel across and the next pixel down lie
const AXES = {
  f: { n: [0, 0, 1], u: [1, 0, 0], v: [0, -1, 0] },
  b: { n: [0, 0, -1], u: [-1, 0, 0], v: [0, -1, 0] },
  r: { n: [1, 0, 0], u: [0, 0, -1], v: [0, -1, 0] },
  l: { n: [-1, 0, 0], u: [0, 0, 1], v: [0, -1, 0] },
  t: { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  u: { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, -1] },
};
const DIRS = Object.values(AXES).map((a) => a.n);

const scale = (hex, k) => {
  const f = (s) => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * k)));
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
const lit = (hex, t) => {
  const f = (s, to) => Math.round(((hex >> s) & 255) * (1 - t) + to * t);
  return (f(16, LIGHT[0]) << 16) | (f(8, LIGHT[1]) << 8) | f(0, LIGHT[2]);
};

const pages = [];
const newPage = () => {
  const page = new Atlas(PAGE);
  pages.push(page);
  return page;
};

/**
 * How: Cover the sculpture with its largest solid boxes, then paint or cut out what is left.
 * Why: A voxel part is hundreds of triangles; most of them are relief that reads as well in paint.
 * Benefits: A worn part is about ten boxes, and all armour shares a few textures.
 * @param {import('../engine/voxel.js').Vox} vox the part's voxels
 * @param {Atlas} atlas the page the paint goes on
 * @returns {{g: THREE.BufferGeometry, primary: number, boxes: number, cards: number, painted: number, lost: number}} The part at 0.1 a voxel, as the voxel models are built; painted and lost count the voxels that became paint and those left out.
 */
function bake(vox, atlas) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const [x, y, z] of vox.m.values()) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z);
    x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
  }
  const nx = x1 - x0 + 1, ny = y1 - y0 + 1, nz = z1 - z0 + 1, n = nx * ny * nz;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz;
  const at = (x, y, z) => (x * ny + y) * nz + z;
  // col: a cell's colour, -1 for none. own: the box that holds it, or one of the marks below.
  const col = new Int32Array(n).fill(-1), own = new Int16Array(n).fill(-1);
  const FREE = -1, PAINT = -2, DROP = -3, CARD = 1000;
  const tally = new Map();
  for (const [x, y, z, c] of vox.m.values()) {
    col[at(x - x0, y - y0, z - z0)] = c;
    tally.set(c, (tally.get(c) ?? 0) + 1);
  }
  const solid = (x, y, z) => inside(x, y, z) && col[at(x, y, z)] >= 0;
  const ownerOf = (x, y, z) => (inside(x, y, z) && col[at(x, y, z)] >= 0 ? own[at(x, y, z)] : null);

  // --- the largest solid boxes: each takes the most cells no box holds yet ---
  const sx = ny + 1, sz = nz + 1, pat = (x, y, z) => (x * sx + y) * sz + z;
  const sums = (test) => {
    const p = new Int32Array((nx + 1) * sx * sz);
    for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) {
      p[pat(x + 1, y + 1, z + 1)] = (test(at(x, y, z)) ? 1 : 0) + p[pat(x, y + 1, z + 1)] + p[pat(x + 1, y, z + 1)] + p[pat(x + 1, y + 1, z)]
        - p[pat(x, y, z + 1)] - p[pat(x, y + 1, z)] - p[pat(x + 1, y, z)] + p[pat(x, y, z)];
    }
    return (a0, a1, b0, b1, c0, c1) => p[pat(a1, b1, c1)] - p[pat(a0, b1, c1)] - p[pat(a1, b0, c1)] - p[pat(a1, b1, c0)]
      + p[pat(a0, b0, c1)] + p[pat(a0, b1, c0)] + p[pat(a1, b0, c0)] - p[pat(a0, b0, c0)];
  };
  const filled = sums((i) => col[i] >= 0), boxes = [];
  const least = Math.max(4, Math.round(vox.m.size * 0.03));
  while (boxes.length < MAX_BOXES) {
    const free = sums((i) => col[i] >= 0 && own[i] === FREE);
    let best = null, gain = least - 1;
    for (let a0 = 0; a0 < nx; a0++) for (let b0 = 0; b0 < ny; b0++) for (let c0 = 0; c0 < nz; c0++) {
      // no box from this corner can take more than the free cells beyond it: most corners go here
      if (col[at(a0, b0, c0)] < 0 || free(a0, nx, b0, ny, c0, nz) <= gain) continue;
      for (let a1 = a0 + 1; a1 <= nx; a1++) {
        if (filled(a0, a1, b0, b0 + 1, c0, c0 + 1) !== a1 - a0) break;
        if (free(a0, a1, b0, ny, c0, nz) <= gain) continue;
        for (let b1 = b0 + 1; b1 <= ny; b1++) {
          if (filled(a0, a1, b0, b1, c0, c0 + 1) !== (a1 - a0) * (b1 - b0)) break;
          if (free(a0, a1, b0, b1, c0, nz) <= gain) continue;
          for (let c1 = c0 + 1; c1 <= nz; c1++) {
            if (filled(a0, a1, b0, b1, c0, c1) !== (a1 - a0) * (b1 - b0) * (c1 - c0)) break;
            const g = free(a0, a1, b0, b1, c0, c1);
            if (g > gain) { gain = g; best = [a0, b0, c0, a1 - 1, b1 - 1, c1 - 1]; }
          }
        }
      }
    }
    if (!best) break;
    for (let x = best[0]; x <= best[3]; x++) for (let y = best[1]; y <= best[4]; y++) for (let z = best[2]; z <= best[5]; z++) {
      if (own[at(x, y, z)] === FREE) own[at(x, y, z)] = boxes.length;
    }
    boxes.push(best);
  }

  // --- what no box holds: groups of cells that touch, corners too ---
  const seen = new Uint8Array(n), groups = [];
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) {
    const i = at(x, y, z);
    if (col[i] < 0 || own[i] !== FREE || seen[i]) continue;
    const cells = [[x, y, z]];
    seen[i] = 1;
    for (let k = 0; k < cells.length; k++) {
      const [cx, cy, cz] = cells[k];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const px = cx + dx, py = cy + dy, pz = cz + dz;
        if (!inside(px, py, pz)) continue;
        const j = at(px, py, pz);
        if (col[j] < 0 || own[j] !== FREE || seen[j]) continue;
        seen[j] = 1;
        cells.push([px, py, pz]);
      }
    }
    groups.push(cells);
  }
  // a cell lies on a box when the cell behind it, on some side, is in one
  const onBox = ([x, y, z]) => DIRS.some(([dx, dy, dz]) => (ownerOf(x - dx, y - dy, z - dz) ?? -1) >= 0);
  const cards = [];
  const bounds = (cells) => {
    const c = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const cell of cells) for (let k = 0; k < 3; k++) { c[k] = Math.min(c[k], cell[k]); c[k + 3] = Math.max(c[k + 3], cell[k]); }
    return c;
  };
  groups.sort((a, b) => b.length - a.length);
  for (const cells of groups) {
    const flat = cells.every(onBox);
    if (!flat && cards.length < MAX_CARDS) {
      const all = bounds(cells), size = [0, 1, 2].map((k) => all[k + 3] - all[k] + 1), thin = size.indexOf(Math.min(...size));
      // a sheet for each layer across its thinnest side: exact from the front and the back, and the
      // sheets one behind the other read as a solid from the side
      for (let k = 0; k < size[thin]; k++) {
        const layer = cells.filter((cell) => cell[thin] === all[thin] + k);
        if (!layer.length) continue;
        for (const cell of layer) own[at(...cell)] = CARD + cards.length;
        cards.push(bounds(layer));
      }
    } else for (const cell of cells) own[at(...cell)] = onBox(cell) ? PAINT : DROP;
  }

  // --- the paint ---
  // One pixel of a face: its colour and how far it stands toward the eye, or null for nothing there.
  const pos = [], norm = [], uv = [];
  const emit = (b, mine, card) => {
    const dims = [b[3] - b[0] + 1, b[4] - b[1] + 1, b[5] - b[2] + 1];
    // a face is left out when a box or a cut-out covers all of it
    let skip = '';
    for (const [name, { n: [dx, dy, dz] }] of Object.entries(AXES)) {
      let open = false;
      const lo = [dx > 0 ? b[3] : b[0], dy > 0 ? b[4] : b[1], dz > 0 ? b[5] : b[2]];
      const hi = [dx < 0 ? b[0] : b[3], dy < 0 ? b[1] : b[4], dz < 0 ? b[2] : b[5]];
      for (let x = lo[0]; x <= hi[0] && !open; x++) for (let y = lo[1]; y <= hi[1] && !open; y++) for (let z = lo[2]; z <= hi[2] && !open; z++) {
        const o = ownerOf(x + dx, y + dy, z + dz);
        if (o === null || o < 0 || o === mine) open = true;
      }
      if (!open) skip += name;
    }
    if (skip.length === 6) return;
    const made = box(atlas, dims.map((d) => d * PX), { size: dims.map((d) => d * 0.1), at: [0, 1, 2].map((k) => (x0y0z0[k] + b[k] + dims[k] / 2) * 0.1), skip });
    for (const [name, { n: N, u: U, v: V }] of Object.entries(AXES)) {
      if (skip.includes(name)) continue;
      const face = made[name], side = N[1] === 0;
      const origin = [0, 1, 2].map((k) => (N[k] > 0 ? b[k + 3] : N[k] < 0 ? b[k] : U[k] + V[k] > 0 ? b[k] : b[k + 3]));
      const sample = (a, c) => {
        const x = origin[0] + U[0] * a + V[0] * c, y = origin[1] + U[1] * a + V[1] * c, z = origin[2] + U[2] * a + V[2] * c;
        // a cut-out shows its own cells at the face and no deeper: a deeper cell would be drawn far
        // from where it is, as a rim round the sheet's bounds
        if (card) return ownerOf(x, y, z) === mine ? { c: col[at(x, y, z)], h: 0 } : null;
        if (!solid(x, y, z)) return null;
        const over = ownerOf(x + N[0], y + N[1], z + N[2]);
        if (over === PAINT) return { c: col[at(x + N[0], y + N[1], z + N[2])], h: 1 };
        return { c: col[at(x, y, z)], h: over === null || over === DROP ? 0 : 1 };
      };
      face.fill((i, j) => {
        const a = Math.floor(i / PX), c = Math.floor(j / PX), here = sample(a, c);
        if (!here) return null;
        const h = (da, dc) => sample(a + da, c + dc)?.h ?? -99;
        const first = i % PX === 0, top = j % PX === 0, last = i % PX === PX - 1, foot = j % PX === PX - 1;
        let k = 1, light = false;
        if ((first && h(-1, 0) < here.h) || (last && h(1, 0) < here.h)) k *= 0.86;
        if (side) {
          if (top && h(0, -1) < here.h) light = true;
          if (top && h(0, -1) > here.h) k *= 0.8;
          if (foot && h(0, 1) < here.h) k *= 0.72;
        } else if ((top && h(0, -1) < here.h) || (foot && h(0, 1) < here.h)) k *= 0.86;
        return light && k === 1 ? lit(here.c, 0.15) : scale(here.c, k);
      });
    }
    const g = made.geometry;
    pos.push(...g.attributes.position.array);
    norm.push(...g.attributes.normal.array);
    uv.push(...g.attributes.uv.array);
    g.dispose();
  };
  const x0y0z0 = [x0, y0, z0];
  boxes.forEach((b, k) => emit(b, k, false));
  cards.forEach((c, k) => emit(c, CARD + k, true));

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  let primary = 0, most = 0;
  for (const [c, count] of tally) if (count > most) { most = count; primary = c; }
  let painted = 0, lost = 0;
  for (let i = 0; i < n; i++) if (col[i] >= 0) { if (own[i] === PAINT) painted++; else if (own[i] === DROP) lost++; }
  return { g, primary, boxes: boxes.length, cards: cards.length, painted, lost };
}

const cache = new Map();
/**
 * A worn armour part as painted boxes.
 * @param {string} id the armour item, or an NPC look's piece ('look:<key>:<end>')
 * @param {string} part 'whole', 'L', 'R' or 'waist'
 * @returns {{g: THREE.BufferGeometry, texture: THREE.DataTexture, primary: number, boxes: number}|null} The part at 0.1 a voxel, with its paint; null when the piece has no such part.
 */
export function paintedArmourPart(id, part) {
  const key = `${id}|${part}`;
  if (cache.has(key)) return cache.get(key);
  const vox = wornArmourVox(id)?.[part];
  let out = null;
  if (vox?.m.size) {
    let page = pages[pages.length - 1] ?? newPage(), baked;
    try {
      baked = bake(vox, page);
    } catch (error) {
      if (!/texture is full/.test(error.message)) throw error;
      page = newPage(); // what the full page got of this part is never drawn
      baked = bake(vox, page);
    }
    page.texture.needsUpdate = true;
    out = { ...baked, texture: page.texture };
  }
  cache.set(key, out);
  return out;
}
