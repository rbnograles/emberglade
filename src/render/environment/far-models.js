// Stand-ins for the distant ring: a wall block, a stair or a door seen from a hundred tiles away is a
// box. The detail of a brick or a plank is smaller than a pixel there, but it costs hundreds of
// triangles a piece, and a town has thousands of pieces.

import { OBJECTS } from '../../world/features/objects.js';

// Is this piece drawn as a box when far? Walls, stairs and doors are; see-through pieces (glass, bars)
// keep their shape, so what is behind them still shows.
export function boxable(t) {
  const od = OBJECTS[t];
  return !!(od?.block || od?.stairs || od?.door || t === 'door') && od?.material !== 'glass' && !od?.bars;
}

// The six ways a face can look: +x, -x, +y, -y, +z, -z.
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const made = new WeakMap();

// -> the box that holds the model, each face in the average colour of the model's faces that look
// the same way (by area). A model with no faces some way takes the average of all of them there.
export function boxModel(m) {
  let box = made.get(m);
  if (box) return box;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < m.nv; k++) {
    for (let a = 0; a < 3; a++) {
      const v = m.pos[k * 3 + a];
      if (v < lo[a]) lo[a] = v;
      if (v > hi[a]) hi[a] = v;
    }
  }
  const sum = DIRS.map(() => [0, 0, 0, 0]), all = [0, 0, 0, 0];
  for (let q = 0; q + 3 < m.nv; q += 4) {
    const s = q * 3;
    // the area of a quad: half the cross of its diagonals
    const d1 = [0, 1, 2].map((a) => m.pos[s + 6 + a] - m.pos[s + a]);
    const d2 = [0, 1, 2].map((a) => m.pos[s + 9 + a] - m.pos[s + 3 + a]);
    const area = Math.hypot(d1[1] * d2[2] - d1[2] * d2[1], d1[2] * d2[0] - d1[0] * d2[2], d1[0] * d2[1] - d1[1] * d2[0]) / 2;
    const n = [m.norm[s], m.norm[s + 1], m.norm[s + 2]];
    const axis = Math.abs(n[0]) > 0.5 ? 0 : Math.abs(n[1]) > 0.5 ? 1 : 2;
    const dir = axis * 2 + (n[axis] > 0 ? 0 : 1);
    for (const acc of [sum[dir], all]) {
      for (let a = 0; a < 3; a++) acc[a] += m.col[s + a] * area;
      acc[3] += area;
    }
  }
  const colourOf = (acc) => {
    const a = acc[3] > 0 ? acc : all;
    return a[3] > 0 ? [a[0] / a[3], a[1] / a[3], a[2] / a[3]] : [1, 1, 1];
  };
  const pos = [], norm = [], col = [], idx = [];
  DIRS.forEach((n, d) => {
    const axis = d >> 1, at = n[axis] > 0 ? hi[axis] : lo[axis];
    const [u, v] = [0, 1, 2].filter((a) => a !== axis);
    const corner = (cu, cv) => {
      const p = [0, 0, 0];
      p[axis] = at;
      p[u] = cu ? hi[u] : lo[u];
      p[v] = cv ? hi[v] : lo[v];
      return p;
    };
    // wound so the face looks outward
    const ring = (n[axis] > 0) === (axis !== 1) ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [0, 1], [1, 1], [1, 0]];
    const base = pos.length / 3, c = colourOf(sum[d]);
    for (const [cu, cv] of ring) {
      pos.push(...corner(cu, cv));
      norm.push(...n);
      col.push(...c);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  box = { pos: new Float32Array(pos), norm: new Float32Array(norm), col: new Float32Array(col), idx: new Uint32Array(idx), nv: 24, top: hi[1] };
  made.set(m, box);
  return box;
}
