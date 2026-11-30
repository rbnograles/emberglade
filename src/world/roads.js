import { hash2 } from '../core/noise.js';

// Highways: cobbled roads three tiles wide that join every village to its nearest neighbours. Each
// village links to the two nearest within LINK_REACH; a road runs between the ends of their streets,
// picking its way round water and up the gentlest slopes, with a lantern every so often. Everything is
// worked out from the seed and nothing is saved. A road is found once, the first time any tile near it
// is asked about, and drawn into buckets of BUCKET tiles so that asking about a tile stays cheap.
export const LINK_REACH = 600;
const LINKS = 2;
const BUCKET = 64;
const STEP = 6; // the grid a road's way is found on, in tiles
const MARGIN = 48; // how far beside the straight line a road may wander
const STREET = 20; // a village's streets end this far from its middle
const LANTERN_EVERY = 28;

// What stands on one tile of road: nothing (kept clear of trees and rocks), or a lantern at its side.
const LANTERN = { t: 'lantern', placed: true };

export class Roads {
  // villageFor(cellX, cellZ): the village planned for one square of the settlement grid, or null.
  // cell: the size of that grid. natural(x, z): the land as nature made it.
  constructor(villageFor, cell, natural) {
    this.villageFor = villageFor;
    this.cell = cell;
    this.natural = natural;
    this.links = new Map(); // village key -> the villages it reaches for
    this.found = new Map(); // "a|b" -> true once that road is drawn
    this.buckets = new Map(); // "bx,bz" -> Map("x,z" -> null or a lantern) of road tiles
    this.ready = new Set(); // buckets every road through which has been drawn
  }

  // Every village whose middle is within `radius` tiles of (x, z).
  villagesNear(x, z, radius) {
    const out = [], c = this.cell;
    for (let cz = Math.floor((z - radius) / c); cz <= Math.floor((z + radius) / c); cz++) {
      for (let cx = Math.floor((x - radius) / c); cx <= Math.floor((x + radius) / c); cx++) {
        const v = this.villageFor(cx, cz);
        if (v && Math.hypot(v.x - x, v.z - z) <= radius) out.push(v);
      }
    }
    return out;
  }

  // The villages this one reaches for: its nearest two within LINK_REACH.
  linksOf(v) {
    let out = this.links.get(v.key);
    if (!out) {
      out = this.villagesNear(v.x, v.z, LINK_REACH).filter((o) => o !== v)
        .sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z)).slice(0, LINKS);
      this.links.set(v.key, out);
    }
    return out;
  }

  // The road on this tile: undefined when there is none, else what stands there (null, or a lantern).
  at(x, z) {
    const bx = Math.floor(x / BUCKET), bz = Math.floor(z / BUCKET);
    this.prepare(bx, bz);
    const tiles = this.buckets.get(bx + ',' + bz);
    if (!tiles) return undefined;
    const here = tiles.get(x + ',' + z);
    return here === undefined ? undefined : here;
  }

  // Draw every road that could cross this bucket. A road no longer than LINK_REACH that crosses it
  // has both ends within LINK_REACH of it.
  prepare(bx, bz) {
    const key = bx + ',' + bz;
    if (this.ready.has(key)) return;
    this.ready.add(key);
    const x0 = bx * BUCKET, z0 = bz * BUCKET, x1 = x0 + BUCKET, z1 = z0 + BUCKET;
    for (const v of this.villagesNear(x0 + BUCKET / 2, z0 + BUCKET / 2, LINK_REACH + BUCKET)) {
      for (const o of this.linksOf(v)) {
        // the road's box, with room to wander: does it touch this bucket?
        const lx = Math.min(v.x, o.x) - MARGIN - STREET, hx = Math.max(v.x, o.x) + MARGIN + STREET;
        const lz = Math.min(v.z, o.z) - MARGIN - STREET, hz = Math.max(v.z, o.z) + MARGIN + STREET;
        if (hx < x0 || lx > x1 || hz < z0 || lz > z1) continue;
        const pair = v.key < o.key ? v.key + '|' + o.key : o.key + '|' + v.key;
        if (this.found.has(pair)) continue;
        this.found.set(pair, true);
        this.draw(v, o);
      }
    }
  }

  // Where a village's street leaves it toward (x, z).
  static streetEnd(v, x, z) {
    const dx = x - v.x, dz = z - v.z;
    return Math.abs(dx) >= Math.abs(dz) ? [v.x + Math.sign(dx) * STREET, v.z] : [v.x, v.z + Math.sign(dz) * STREET];
  }

  // Find the way from one village to the other and lay it.
  draw(a, b) {
    const [sx, sz] = Roads.streetEnd(a, b.x, b.z), [ex, ez] = Roads.streetEnd(b, a.x, a.z);
    const way = this.route(sx, sz, ex, ez);
    if (way) this.lay(way, a.key + b.key);
  }

  // The cheapest way across the land on a grid of STEP tiles, inside the box round the two ends: a
  // step costs its length, more for climbing, and water and lava cannot be crossed. null if there is
  // no way over land.
  route(sx, sz, ex, ez) {
    const ox = Math.min(sx, ex) - MARGIN, oz = Math.min(sz, ez) - MARGIN;
    const w = Math.ceil((Math.max(sx, ex) + MARGIN - ox) / STEP) + 1, d = Math.ceil((Math.max(sz, ez) + MARGIN - oz) / STEP) + 1;
    const height = new Float32Array(w * d).fill(NaN);
    const land = (i) => {
      if (Number.isNaN(height[i])) {
        const t = this.natural(ox + (i % w) * STEP, oz + Math.floor(i / w) * STEP);
        height[i] = t.water || t.lava || t.ice ? -1e9 : t.h;
      }
      return height[i] > -1e8;
    };
    const node = (x, z) => Math.max(0, Math.min(w - 1, Math.round((x - ox) / STEP))) + Math.max(0, Math.min(d - 1, Math.round((z - oz) / STEP))) * w;
    const start = node(sx, sz), goal = node(ex, ez);
    const gx = goal % w, gz = Math.floor(goal / w);
    const cost = new Float64Array(w * d).fill(Infinity), from = new Int32Array(w * d).fill(-1);
    const open = [[0, start]];
    cost[start] = 0;
    const push = (f, i) => {
      open.push([f, i]);
      for (let k = open.length - 1; k > 0;) {
        const p = (k - 1) >> 1;
        if (open[p][0] <= open[k][0]) break;
        [open[p], open[k]] = [open[k], open[p]];
        k = p;
      }
    };
    const pop = () => {
      const top = open[0], last = open.pop();
      if (open.length) {
        open[0] = last;
        for (let k = 0; ;) {
          const l = k * 2 + 1, r = l + 1;
          let m = k;
          if (l < open.length && open[l][0] < open[m][0]) m = l;
          if (r < open.length && open[r][0] < open[m][0]) m = r;
          if (m === k) break;
          [open[m], open[k]] = [open[k], open[m]];
          k = m;
        }
      }
      return top;
    };
    const ends = new Set([start, goal]);
    while (open.length) {
      const [, i] = pop();
      if (i === goal) break;
      const x = i % w, z = Math.floor(i / w);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= w || nz >= d) continue;
        const j = nx + nz * w;
        if (!ends.has(j) && !land(j)) continue;
        if (!land(i) && !ends.has(i)) continue;
        const run = Math.hypot(dx, dz) * STEP, rise = Math.abs((height[j] || 0) - (height[i] || 0));
        const c = cost[i] + run * (1 + rise * 1.2) + (rise > 3 ? 400 : 0);
        if (c < cost[j]) {
          cost[j] = c;
          from[j] = i;
          push(c + Math.hypot(nx - gx, nz - gz) * STEP, j);
        }
      }
    }
    if (!Number.isFinite(cost[goal])) return null;
    const way = [[ex, ez]];
    for (let i = from[goal]; i !== -1 && i !== start; i = from[i]) way.push([ox + (i % w) * STEP, oz + Math.floor(i / w) * STEP]);
    way.push([sx, sz]);
    return way.reverse();
  }

  // Lay a way three tiles wide along its points, rounding each corner, a lantern beside it now and then.
  lay(way, salt) {
    let walked = 0, next = LANTERN_EVERY * (0.5 + hash2(way.length, way[0][0], 711));
    // ease the corners: each point moves halfway toward the middle of its neighbours
    const pts = way.map((p, i) => (i === 0 || i === way.length - 1 ? p : [(way[i - 1][0] + p[0] * 2 + way[i + 1][0]) / 4, (way[i - 1][1] + p[1] * 2 + way[i + 1][1]) / 4]));
    for (let k = 1; k < pts.length; k++) {
      const [ax, az] = pts[k - 1], [bx, bz] = pts[k], len = Math.hypot(bx - ax, bz - az) || 1;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      for (let t = 0; t <= len; t += 0.5) {
        const px = ax + ux * t, pz = az + uz * t;
        for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
          const x = Math.floor(px + ox * 0.75), z = Math.floor(pz + oz * 0.75);
          this.mark(x, z, null);
        }
        walked += 0.5;
        if (walked >= next) {
          next += LANTERN_EVERY;
          // beside the road, on the side the hash picks
          const side = hash2(Math.floor(px), Math.floor(pz), salt.length) < 0.5 ? -1 : 1;
          this.mark(Math.floor(px - uz * 2.5 * side), Math.floor(pz + ux * 2.5 * side), LANTERN, true);
        }
      }
    }
  }

  // Put a tile into its bucket. Road always wins: a lantern only stands where no road runs.
  mark(x, z, what, beside = false) {
    const t = this.natural(x, z);
    if (t.water || t.lava || t.ice || t.slabs || t.land) return; // not through water, nor under or up the rock
    const key = Math.floor(x / BUCKET) + ',' + Math.floor(z / BUCKET);
    let tiles = this.buckets.get(key);
    if (!tiles) this.buckets.set(key, (tiles = new Map()));
    const k = x + ',' + z;
    if (!beside) tiles.set(k, null);
    else if (!tiles.has(k)) tiles.set(k, what);
  }
}
