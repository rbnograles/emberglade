import { RCELL, RGRID_X, RGRID_Z, WORLD_HALF_X, WORLD_HALF_Z } from '../../world/geography/region-map.js';
import { hash2 } from '../../core/noise.js';

// What the world map draws of the regions: each country a patch of its tier's colour in the region
// grid's own blocky cells, a thin gold line where two countries meet on land, a red outline round the
// countries far above the player, and a glow over the one the mouse is on. Worked out once per world.

const N4 = [[1, 0, 'e'], [-1, 0, 'w'], [0, 1, 's'], [0, -1, 'n']];
const cellX0 = (cx) => cx * RCELL - WORLD_HALF_X;
const cellZ0 = (cz) => cz * RCELL - WORLD_HALF_Z;

// The edge of cell (cx, cz) on side `side`, as a world segment [x1, z1, x2, z2].
function edge(cx, cz, side) {
  const x0 = cellX0(cx), z0 = cellZ0(cz), x1 = x0 + RCELL, z1 = z0 + RCELL;
  if (side === 'n') return [x0, z0, x1, z0];
  if (side === 's') return [x0, z1, x1, z1];
  if (side === 'w') return [x0, z0, x0, z1];
  return [x1, z0, x1, z1];
}

// The regions' shapes in world coordinates, pure numbers (no canvas): for each region its box
// { x0, z0, x1, z1 } over its land, its outline (the edges of its land against other land or sea) and
// its land as runs of cells along each row [x, z, width]; and the inner borders, where land of one
// region meets land of another (each such edge once).
export function regionGeometry(map) {
  const { grid, land, regions } = map;
  const n = regions.length;
  const box = regions.map(() => ({ x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }));
  const outline = regions.map(() => []), runs = regions.map(() => []), inner = [];
  for (let cz = 0; cz < RGRID_Z; cz++) {
    let runRid = -1, runStart = 0;
    const closeRun = (end) => {
      if (runRid >= 0) runs[runRid].push([cellX0(runStart), cellZ0(cz), (end - runStart) * RCELL]);
      runRid = -1;
    };
    for (let cx = 0; cx < RGRID_X; cx++) {
      const i = cz * RGRID_X + cx;
      if (!land[i]) { closeRun(cx); continue; }
      const rid = grid[i];
      if (rid !== runRid) { closeRun(cx); runRid = rid; runStart = cx; }
      const b = box[rid];
      b.x0 = Math.min(b.x0, cellX0(cx)); b.z0 = Math.min(b.z0, cellZ0(cz));
      b.x1 = Math.max(b.x1, cellX0(cx) + RCELL); b.z1 = Math.max(b.z1, cellZ0(cz) + RCELL);
      for (const [dx, dz, side] of N4) {
        const x = cx + dx, z = cz + dz;
        const inside = x >= 0 && z >= 0 && x < RGRID_X && z < RGRID_Z;
        const j = z * RGRID_X + x;
        if (inside && land[j] && grid[j] === rid) continue;
        outline[rid].push(edge(cx, cz, side));
        // a border between two countries' land, counted once (from the east and south sides)
        if (inside && land[j] && (side === 'e' || side === 's')) inner.push(edge(cx, cz, side));
      }
    }
    closeRun(RGRID_X);
  }
  for (let r = 0; r < n; r++) if (box[r].x0 === Infinity) box[r] = null;
  return { box, outline, runs, inner };
}

// The overlay as the map draws it: built from regionGeometry the first time it is drawn (it needs a
// canvas, so only in the page).
export class RegionOverlay {
  constructor(map, colourOf) {
    this.map = map;
    this.geo = regionGeometry(map);
    this.colourOf = colourOf; // tier id -> '#rrggbb'
    this.paths = null;
  }

  build() {
    const { geo, map } = this;
    const segs = (list) => {
      const p = new Path2D();
      for (const [x1, z1, x2, z2] of list) { p.moveTo(x1, z1); p.lineTo(x2, z2); }
      return p;
    };
    const fill = (list) => {
      const p = new Path2D();
      for (const [x, z, w] of list) p.rect(x, z, w, RCELL);
      return p;
    };
    this.paths = {
      inner: segs(geo.inner),
      outline: geo.outline.map(segs),
      fill: geo.runs.map(fill),
    };
    // the patches: one pixel to a cell, each country its tier's colour, a little lighter or darker than
    // its neighbours of the same tier so two of them side by side still read as two
    const canvas = document.createElement('canvas');
    canvas.width = RGRID_X;
    canvas.height = RGRID_Z;
    const c = canvas.getContext('2d'), img = c.createImageData(RGRID_X, RGRID_Z);
    const rgb = map.regions.map((r) => {
      const hex = this.colourOf(r.tier), shade = 0.86 + hash2(r.rid, 3, 77) * 0.28;
      return [1, 3, 5].map((k) => Math.min(255, Math.round(parseInt(hex.slice(k, k + 2), 16) * shade)));
    });
    for (let i = 0; i < map.grid.length; i++) {
      if (!map.land[i]) continue;
      const [r, g, b] = rgb[map.grid[i]], o = i * 4;
      img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 84;
    }
    c.putImageData(img, 0, 0);
    this.patches = canvas;
  }

  // Sets the context to draw in world tiles for view { cx, cz, scale, width, height, dpr }.
  enter(c, v) {
    c.save();
    const k = v.dpr * v.scale;
    c.setTransform(k, 0, 0, k, v.dpr * (v.width / 2 - v.cx * v.scale), v.dpr * (v.height / 2 - v.cz * v.scale));
  }

  // The coloured patches of the countries (under the fog).
  drawPatches(c, v) {
    if (!this.paths) this.build();
    this.enter(c, v);
    c.imageSmoothingEnabled = false;
    c.drawImage(this.patches, -WORLD_HALF_X, -WORLD_HALF_Z, WORLD_HALF_X * 2, WORLD_HALF_Z * 2);
    c.restore();
  }

  // The lines (over the fog): gold borders between countries, red round those in `danger`, and the
  // glow of the `hover` and `selected` countries (region ids, or null).
  drawLines(c, v, { hover = null, selected = null, danger = new Set() } = {}) {
    if (!this.paths) this.build();
    const px = (n) => n / v.scale; // n screen pixels, in world tiles
    this.enter(c, v);
    c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = 'rgba(236, 204, 128, 0.5)';
    c.lineWidth = px(1.1);
    c.stroke(this.paths.inner);
    c.strokeStyle = 'rgba(230, 64, 52, 0.85)';
    c.lineWidth = px(1.8);
    for (const rid of danger) c.stroke(this.paths.outline[rid]);
    for (const [rid, strong] of [[hover, false], [selected, true]]) {
      if (rid === null || rid === undefined || !this.paths.fill[rid]) continue;
      c.fillStyle = strong ? 'rgba(255, 228, 150, 0.2)' : 'rgba(255, 228, 150, 0.13)';
      c.fill(this.paths.fill[rid]);
      c.shadowColor = 'rgba(255, 210, 110, 0.95)';
      c.shadowBlur = strong ? 16 : 11;
      c.strokeStyle = danger.has(rid) ? '#ff7a5c' : '#ffd877';
      c.lineWidth = px(strong ? 2.6 : 2);
      c.stroke(this.paths.outline[rid]);
      c.shadowBlur = 0;
    }
    c.restore();
  }
}
