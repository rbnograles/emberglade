import { hash2 } from '../core/noise.js';

// Highways: cobbled roads three tiles wide that join every village to its nearest neighbours. Each
// village links to the two nearest within LINK_REACH whose way over is mostly dry, passable land; a
// road runs between the ends of their streets in a gentle curve the seed bends, with a lantern every so
// often. Everything is worked out from the seed and nothing is saved. A road is drawn once, the first
// time any tile near it is asked about, into buckets of BUCKET tiles, so asking about a tile is cheap.
// Where it crosses water, rock or a landform the world leaves it out (see Worldgen.tile).
export const LINK_REACH = 1100;
const LINKS = 2;
const BUCKET = 64;
const BEND = 0.12; // how far a road may swing aside, as a share of its length
const MARGIN = 80; // room for that swing in the box round a road
const SAMPLE = 8; // tiles between the samples that judge whether a way is worth a road
const WET = 0.12; // a way more watery than this gets no road
const STEEP = 6; // nor one that climbs more than this between two samples
const STREET = 58; // default 3× village street radius when a village omits `radius`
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

  // Where a village's street leaves it toward (x, z), adapting to its 3× radius.
  static streetEnd(v, x, z) {
    const dx = x - v.x, dz = z - v.z;
    const edge = (v.radius ?? STREET - 1) + 1;
    return Math.abs(dx) >= Math.abs(dz) ? [v.x + Math.sign(dx) * edge, v.z] : [v.x, v.z + Math.sign(dz) * edge];
  }

  // Lay the road from one village to the other, if the way between is good land.
  draw(a, b) {
    const way = this.way(a, b);
    if (this.passable(way)) this.lay(way, a.key + b.key);
  }

  // The way between two villages' street ends: a curve through two points the seed pushes aside,
  // eased twice so it bends rather than turns.
  way(a, b) {
    const [sx, sz] = Roads.streetEnd(a, b.x, b.z), [ex, ez] = Roads.streetEnd(b, a.x, a.z);
    const len = Math.hypot(ex - sx, ez - sz) || 1, px = -(ez - sz) / len, pz = (ex - sx) / len;
    const push = (n) => (hash2(a.x + b.x, a.z + b.z, 721 + n) - 0.5) * 2 * BEND * len;
    let pts = [[sx, sz], ...[1 / 3, 2 / 3].map((t, n) => [sx + (ex - sx) * t + px * push(n), sz + (ez - sz) * t + pz * push(n)]), [ex, ez]];
    for (let k = 0; k < 2; k++) {
      const next = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
        next.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
      }
      next.push(pts[pts.length - 1]);
      pts = next;
    }
    return pts;
  }

  // Is this way worth a road: mostly dry land, with no cliff to climb?
  passable(way) {
    let samples = 0, wet = 0, last = null, walked = 0;
    for (let k = 1; k < way.length; k++) {
      const [ax, az] = way[k - 1], [bx, bz] = way[k], len = Math.hypot(bx - ax, bz - az);
      for (; walked <= len; walked += SAMPLE) {
        const t = this.natural(Math.floor(ax + ((bx - ax) * walked) / len), Math.floor(az + ((bz - az) * walked) / len));
        samples++;
        if (t.water || t.lava || t.ice) wet++;
        else {
          if (last !== null && Math.abs(t.h - last) > STEEP) return false;
          last = t.h;
        }
      }
      walked -= len;
    }
    return samples > 0 && wet / samples <= WET;
  }

  // Lay a way three tiles wide along its points, a lantern beside it now and then.
  lay(way, salt) {
    let walked = 0, next = LANTERN_EVERY * (0.5 + hash2(way.length, way[0][0], 711));
    const pts = way;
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
    const key = Math.floor(x / BUCKET) + ',' + Math.floor(z / BUCKET);
    let tiles = this.buckets.get(key);
    if (!tiles) this.buckets.set(key, (tiles = new Map()));
    const k = x + ',' + z;
    if (!beside) tiles.set(k, null);
    else if (!tiles.has(k)) tiles.set(k, what);
  }
}
