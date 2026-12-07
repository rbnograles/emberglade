import { hash2 } from '../../core/noise.js';
import { CELL } from '../settlements/structures.js';
import { RCELL, RGRID_X, RGRID_Z, WORLD_HALF_X, WORLD_HALF_Z, cellX, cellZ, cellCentreX, cellCentreZ } from './region-map.js';

// Highways: cobbled roads three tiles wide that join the world's countries. Every land region has a
// capital, the town nearest its middle (or a crossroads where it has none); the capitals of neighbouring
// regions are joined by a spanning tree with a few more links for loops, and every other town reaches
// its own capital by a spur. Each road is routed over the region grid round the steep ground, never over
// the high peaks, and across water only where one cell of it can be bridged by a stone causeway; roads
// already laid are cheaper to follow, so routes merge into trunk roads. The network is worked out once,
// the first time a tile asks; each road is drawn into buckets of BUCKET tiles the first time a tile near
// it is asked about. Nothing is saved.
const BUCKET = 64;
const LANTERN_EVERY = 28;
const PEAK = 24; // tiles of mountain rise above which no road climbs
const CLIMB = 0.18; // the extra cost of each tile of rise, against level ground
const BRIDGE_COST = 6; // a cell of water costs this many cells of level ground
const SHARED = 0.45; // a cell a road already runs through costs this share of its usual
const EXTRA_LINKS = 0.3; // links beyond the spanning tree, as a share of the regions joined
const SEARCH_MARGIN = 40; // cells round a road's ends the route may wander through

// What stands on one tile of road: nothing (kept clear of trees and rocks), a lantern at its side, or
// (over water) a stone causeway.
const LANTERN = { t: 'lantern', placed: true };
const CAUSEWAY = { causeway: true };

// The networks planned so far, one to a world (keyed by its region map, which is itself shared per seed).
const NETWORKS = new WeakMap();

const N8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

// A small binary heap of [priority, value].
class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(p, v) {
    const a = this.a;
    a.push([p, v]);
    for (let i = a.length - 1; i > 0;) {
      const j = (i - 1) >> 1;
      if (a[j][0] <= a[i][0]) break;
      [a[i], a[j]] = [a[j], a[i]];
      i = j;
    }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top[1];
  }
}

// The road network of a world, as pure numbers: { roads: [{ a, b, cells: [i, ...] }], capitals: Map(rid -> { x, z, town }) }.
// `world` gives what it needs: regionMap; towns() -> [{ x, z, key }]; rise(x, z) -> tiles of mountain rise.
export function planNetwork(world) {
  const map = world.regionMap, GX = RGRID_X, GZ = RGRID_Z, N = GX * GZ;
  const X = (i) => i % GX, Z = (i) => (i / GX) | 0;
  const cellAt = (x, z) => cellZ(z) * GX + cellX(x);

  // what a cell costs to cross: Infinity for the peaks, BRIDGE_COST for water, more for steeper land
  // (worked out only for the cells a route looks at)
  const known = new Float32Array(N).fill(-1);
  const cost = (i) => {
    if (known[i] < 0) {
      if (!map.land[i]) known[i] = BRIDGE_COST;
      else {
        const rise = world.rise(cellCentreX(X(i)), cellCentreZ(Z(i)));
        known[i] = rise > PEAK ? Infinity : 1 + rise * CLIMB;
      }
    }
    return known[i];
  };
  const used = new Uint8Array(N);

  // The cheapest way between two cells, as a list of cells, or null. A bridge is one cell of water
  // between two of land: from a water cell the way may only step back onto land.
  const route = (from, to) => {
    if (from === to) return [from];
    const x0 = Math.max(0, Math.min(X(from), X(to)) - SEARCH_MARGIN), x1 = Math.min(GX - 1, Math.max(X(from), X(to)) + SEARCH_MARGIN);
    const z0 = Math.max(0, Math.min(Z(from), Z(to)) - SEARCH_MARGIN), z1 = Math.min(GZ - 1, Math.max(Z(from), Z(to)) + SEARCH_MARGIN);
    const best = new Map([[from, 0]]), back = new Map(), heap = new Heap();
    const h = (i) => Math.hypot(X(i) - X(to), Z(i) - Z(to)) * SHARED;
    heap.push(h(from), from);
    while (heap.size) {
      const i = heap.pop();
      if (i === to) {
        const path = [i];
        for (let k = i; back.has(k);) path.push((k = back.get(k)));
        return path.reverse();
      }
      const g = best.get(i), wet = !map.land[i];
      for (const [dx, dz, step] of N8) {
        const x = X(i) + dx, z = Z(i) + dz;
        if (x < x0 || x > x1 || z < z0 || z > z1) continue;
        const j = z * GX + x;
        if (wet && !map.land[j]) continue; // never two cells of water in a row
        let c = cost(j);
        if (c === Infinity) continue;
        if (used[j]) c *= SHARED;
        const ng = g + step * c;
        if (ng < (best.get(j) ?? Infinity)) {
          best.set(j, ng);
          back.set(j, i);
          heap.push(ng + h(j), j);
        }
      }
    }
    return null;
  };

  // capitals: each land region's town nearest its middle, or its land cell nearest its middle
  const towns = world.towns();
  const byRegion = new Map();
  for (const t of towns) {
    const rid = map.grid[cellAt(t.x, t.z)];
    if (map.regions[rid]?.sea) continue;
    if (!byRegion.has(rid)) byRegion.set(rid, []);
    byRegion.get(rid).push(t);
  }
  const capitals = new Map();
  for (const r of map.regions) {
    if (r.sea) continue;
    const mine = byRegion.get(r.rid) ?? [];
    let best = null;
    for (const t of mine) if (!best || Math.hypot(t.x - r.x, t.z - r.z) < Math.hypot(best.x - r.x, best.z - r.z)) best = t;
    if (!best) {
      let bi = -1, bd = Infinity;
      for (let i = 0; i < N; i++) {
        if (map.grid[i] !== r.rid || !map.land[i]) continue;
        const d = Math.hypot(cellCentreX(X(i)) - r.x, cellCentreZ(Z(i)) - r.z);
        if (d < bd && cost(i) !== Infinity) { bd = d; bi = i; }
      }
      if (bi < 0) continue;
      best = { x: Math.round(cellCentreX(X(bi))), z: Math.round(cellCentreZ(Z(bi))), key: `crossroads:${r.rid}`, crossroads: true };
    }
    capitals.set(r.rid, best);
  }

  // links: the spanning tree over neighbouring regions by distance, then the shortest of the rest
  const edges = [];
  for (const r of map.regions) {
    if (!capitals.has(r.rid)) continue;
    for (const n of r.neighbours) {
      if (n <= r.rid || !capitals.has(n)) continue;
      const a = capitals.get(r.rid), b = capitals.get(n);
      edges.push({ a: r.rid, b: n, d: Math.hypot(a.x - b.x, a.z - b.z) });
    }
  }
  edges.sort((p, q) => p.d - q.d);
  const root = new Map();
  const find = (k) => { while (root.has(k) && root.get(k) !== k) k = root.get(k); return k; };
  const tree = [], rest = [];
  for (const e of edges) {
    const ra = find(e.a), rb = find(e.b);
    if (ra !== rb) { root.set(ra, rb); root.set(rb, rb); tree.push(e); } else rest.push(e);
  }
  const links = [...tree, ...rest.slice(0, Math.round(capitals.size * EXTRA_LINKS))];

  // the roads: links between capitals first (the trunk), then each town's spur to its own capital
  const roads = [];
  const lay = (a, b) => {
    const path = route(cellAt(a.x, a.z), cellAt(b.x, b.z));
    if (!path) return;
    for (const i of path) used[i] = 1;
    roads.push({ a, b, cells: path });
  };
  for (const e of links) lay(capitals.get(e.a), capitals.get(e.b));
  for (const [rid, list] of byRegion) {
    const cap = capitals.get(rid);
    for (const t of list) if (t !== cap) lay(t, cap);
  }
  return { roads, capitals };
}

// The way a road runs, in tiles: from one town's middle through the middles of its cells to the other's,
// eased twice so it bends rather than turns, and nudged aside a little by the seed so it does not run
// ruler-straight. Which stretches are causeways: those over a cell of water.
function wayOf(road, map, seed) {
  const pts = [[road.a.x, road.a.z]];
  for (const i of road.cells.slice(1, -1)) {
    const cx = i % RGRID_X, cz = (i / RGRID_X) | 0;
    const j = (hash2(cx, cz, seed + 731) - 0.5) * RCELL * 0.5, k = (hash2(cx, cz, seed + 732) - 0.5) * RCELL * 0.5;
    pts.push([cellCentreX(cx) + (map.land[i] ? j : 0), cellCentreZ(cz) + (map.land[i] ? k : 0)]);
  }
  pts.push([road.b.x, road.b.z]);
  let way = pts;
  for (let n = 0; n < 2; n++) {
    const next = [way[0]];
    for (let i = 0; i < way.length - 1; i++) {
      const [ax, az] = way[i], [bx, bz] = way[i + 1];
      next.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
    }
    next.push(way[way.length - 1]);
    way = next;
  }
  return way;
}

export class Roads {
  // world: the Worldgen, for its regions, its towns (settlementsNear) and its mountains (mountainRise).
  constructor(world) {
    this.world = world;
    this.net = null;
    this.ways = null; // [{ way, box, salt }] once the network is planned
    this.found = new Set(); // ways already drawn
    this.buckets = new Map(); // "bx,bz" -> Map("x,z" -> null, a lantern, or a causeway) of road tiles
    this.ready = new Set(); // buckets every way through which has been drawn
  }

  // The network, planned the first time anything asks.
  get network() {
    if (!this.net && NETWORKS.has(this.world.regionMap)) ({ net: this.net, ways: this.ways } = NETWORKS.get(this.world.regionMap));
    if (!this.net) {
      const w = this.world;
      this.net = planNetwork({
        regionMap: w.regionMap,
        towns: () => {
          // every town and castle in the world: the settlement squares over its rectangle, no farther
          const out = [];
          for (let cz = Math.floor(-WORLD_HALF_Z / CELL); cz <= Math.floor(WORLD_HALF_Z / CELL); cz++) {
            for (let cx = Math.floor(-WORLD_HALF_X / CELL); cx <= Math.floor(WORLD_HALF_X / CELL); cx++) {
              const st = w.settlementFor(cx, cz);
              if (st) out.push(st);
            }
          }
          return out;
        },
        rise: (x, z) => w.mountainRise(x, z),
      });
      this.ways = this.net.roads.map((r, n) => {
        const way = wayOf(r, w.regionMap, w.seed);
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (const [x, z] of way) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
        return { way, box: [x0 - 4, z0 - 4, x1 + 4, z1 + 4], salt: 'road' + n, cells: r.cells };
      });
      NETWORKS.set(w.regionMap, { net: this.net, ways: this.ways });
    }
    return this.net;
  }

  // The road on this tile: undefined when there is none, else what stands there (null, a lantern, or a causeway).
  at(x, z) {
    const bx = Math.floor(x / BUCKET), bz = Math.floor(z / BUCKET);
    this.prepare(bx, bz);
    return this.buckets.get(bx + ',' + bz)?.get(x + ',' + z);
  }

  // Draw every road that could cross this bucket.
  prepare(bx, bz) {
    const key = bx + ',' + bz;
    if (this.ready.has(key)) return;
    this.ready.add(key);
    this.network;
    const x0 = bx * BUCKET, z0 = bz * BUCKET, x1 = x0 + BUCKET, z1 = z0 + BUCKET;
    for (const w of this.ways) {
      const [lx, lz, hx, hz] = w.box;
      if (hx < x0 || lx > x1 || hz < z0 || lz > z1 || this.found.has(w)) continue;
      this.found.add(w);
      this.lay(w);
    }
  }

  // Lay a way three tiles wide along its points, a lantern beside it now and then; over water, a causeway.
  lay({ way, salt }) {
    const map = this.world.regionMap;
    let walked = 0, next = LANTERN_EVERY * (0.5 + hash2(way.length, Math.floor(way[0][0]), 711));
    for (let k = 1; k < way.length; k++) {
      const [ax, az] = way[k - 1], [bx, bz] = way[k], len = Math.hypot(bx - ax, bz - az) || 1;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      for (let t = 0; t <= len; t += 0.5) {
        const px = ax + ux * t, pz = az + uz * t;
        const wet = !map.land[cellZ(pz) * RGRID_X + cellX(px)];
        for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
          this.mark(Math.floor(px + ox * 0.75), Math.floor(pz + oz * 0.75), wet ? CAUSEWAY : null);
        }
        walked += 0.5;
        if (walked >= next && !wet) {
          next += LANTERN_EVERY;
          // beside the road, on the side the hash picks
          const side = hash2(Math.floor(px), Math.floor(pz), salt.length) < 0.5 ? -1 : 1;
          this.mark(Math.floor(px - uz * 2.5 * side), Math.floor(pz + ux * 2.5 * side), LANTERN, true);
        }
      }
    }
  }

  // Put a tile into its bucket. Road always wins: a lantern only stands where no road runs. A tile laid
  // as causeway stays one, so a road over the water is not broken where a land road crosses it.
  mark(x, z, what, beside = false) {
    const key = Math.floor(x / BUCKET) + ',' + Math.floor(z / BUCKET);
    let tiles = this.buckets.get(key);
    if (!tiles) this.buckets.set(key, (tiles = new Map()));
    const k = x + ',' + z;
    if (beside) { if (!tiles.has(k)) tiles.set(k, what); return; }
    if (what === CAUSEWAY || tiles.get(k) !== CAUSEWAY) tiles.set(k, what);
  }
}
