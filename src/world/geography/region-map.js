import { fbm, hash2 } from '../../core/noise.js';
import { REGIONS, REGION_ORDER, subBand } from './regions.js';
import { pickRegionNames } from './region-names.js';

// The world's regions: one finite, wide world of land and sea (x runs twice as far as z, as a map is
// wide), cut into 66 land regions and 6 of open sea. Each tier's band has three sub-bands, and each
// sub-band two regions (`part` 0 and 1). Built once per seed from where the land is, on a grid of
// RCELL-tile cells.
export const RCELL = 48;
export const RGRID_X = 468;
export const RGRID_Z = 220;
export const WORLD_HALF_X = (RGRID_X * RCELL) / 2; // 11,232 tiles from the middle to the east or west rim
export const WORLD_HALF_Z = (RGRID_Z * RCELL) / 2; // 5,280 to the north or south rim
export const PER_BAND = 2; // regions to each sub-band
export const LAND_REGIONS = 66;
export const SEA_REGIONS = 6;
const SEEDS = 90; // land seeds before merging down to LAND_REGIONS
const COAST_REACH = 13; // cells (~620 tiles) of sea that belong to the land region they wash
const NONE = 255;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const LAND_TIERS = REGION_ORDER.filter((t) => t !== 'ocean'); // 11 tiers x 3 sub-bands x 2 = 66
const FAR_TIERS = ['snow', 'winter', 'ash', 'volcano'];
const FAR_EACH = (FAR_TIERS.length * 3 * PER_BAND) / 2; // regions in each of the two far groups

// The cell a tile coordinate falls in, along x or z. (A coordinate that is not a number, as a look-up
// with nothing aimed at can ask, falls in the first cell.)
const cellAlong = (v, half, cells) => {
  const c = Math.floor((v + half) / RCELL);
  return c >= 0 ? (c < cells ? c : cells - 1) : 0;
};
export const cellX = (x) => cellAlong(x, WORLD_HALF_X, RGRID_X);
export const cellZ = (z) => cellAlong(z, WORLD_HALF_Z, RGRID_Z);
export const cellCentreX = (c) => (c + 0.5) * RCELL - WORLD_HALF_X;
export const cellCentreZ = (c) => (c + 0.5) * RCELL - WORLD_HALF_Z;

// Spots over the regions of one tier (all three of them, taken in turn so what is placed spreads out),
// each region's cells shuffled by `salt` and nudged off their middles: candidates for whatever belongs
// in that tier's country (a fortress, a dungeon, a hunter). At most `perRegion` from each region.
export function* tierSpots(map, tier, salt, perRegion = 80) {
  const lists = map.regions.filter((r) => r.tier === tier).sort((a, b) => a.sub - b.sub || a.part - b.part).map((r) => {
    const cells = regionCells(map, r.rid);
    return cells.map((c, i) => [c, hash2(i, r.rid, salt)]).sort((a, b) => a[1] - b[1]).slice(0, perRegion).map(([c]) => c);
  });
  const most = Math.max(0, ...lists.map((l) => l.length));
  for (let k = 0; k < most; k++) {
    for (let j = 0; j < lists.length; j++) {
      const c = lists[j][k];
      if (!c) continue;
      yield [Math.round(c[0] + (hash2(k, j, salt + 1) - 0.5) * 24), Math.round(c[1] + (hash2(k, j, salt + 2) - 0.5) * 24)];
    }
  }
}

// The land region `share` of the way out from the start (0 the start itself, 1 the farthest).
export function regionByShare(map, share) {
  const land = map.regions.filter((r) => !r.sea).sort((a, b) => a.dist - b.dist);
  return land[Math.max(0, Math.min(land.length - 1, Math.round(share * (land.length - 1))))];
}

// The tile centres of a region's cells, in grid order.
export function regionCells(map, rid) {
  const out = [];
  for (let i = 0; i < map.grid.length; i++) if (map.grid[i] === rid) out.push([cellCentreX(i % RGRID_X), cellCentreZ((i / RGRID_X) | 0)]);
  return out;
}

// isLand(x, z): is the tile at the middle of a cell dry land? rough(x, z): is it mountain country (the
// gentle start avoids it)? home: { x, z } on the starter island, whose land then holds both Lv 1–20
// regions (or null: the start is then the gentlest region near the middle of all the land). Returns
// { grid, land, border, regions, start, second }: a region id per cell, 1 per land cell, the cells from
// each cell to the nearest other region, the 72 regions, and the ids of the starter island's meadow 1–10
// and 10–20.
export function buildRegionMap(seed, isLand, rough = () => false, home = null) {
  const GX = RGRID_X, GZ = RGRID_Z, N = GX * GZ;
  const land = new Uint8Array(N), steep = new Uint8Array(N);
  let landCount = 0;
  for (let cz = 0; cz < GZ; cz++) for (let cx = 0; cx < GX; cx++) {
    const x = cellCentreX(cx), z = cellCentreZ(cz);
    if (isLand(x, z)) {
      land[cz * GX + cx] = 1;
      landCount++;
      if (rough(x, z)) steep[cz * GX + cx] = 1;
    }
  }
  if (landCount < LAND_REGIONS * 4) throw new Error(`region map: only ${landCount} land cells`);
  const id = new Uint8Array(N).fill(NONE);
  const X = (i) => i % GX, Z = (i) => (i / GX) | 0;

  // 1. Seeds: Poisson-disc over land cells, in an order shuffled by the seed.
  const order = [];
  for (let i = 0; i < N; i++) if (land[i]) order.push(i);
  order.sort((a, b) => hash2(a, 1, seed + 700) - hash2(b, 1, seed + 700));
  const minD = Math.sqrt(landCount / SEEDS) * 0.85;
  let seeds = [];
  for (const i of order) {
    const x = X(i), z = Z(i);
    if (seeds.every((s) => Math.hypot(s.x - x, s.z - z) >= minD)) seeds.push({ x, z });
  }
  const nearest = (x, z) => {
    let best = 0, bd = Infinity;
    for (let k = 0; k < seeds.length; k++) {
      const d = (seeds[k].x - x) ** 2 + (seeds[k].z - z) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  };
  const snap = (fx, fz, fallback) => {
    const x0 = Math.round(fx), z0 = Math.round(fz);
    for (let r = 0; r < 12; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const x = x0 + dx, z = z0 + dz;
      if (x >= 0 && z >= 0 && x < GX && z < GZ && land[z * GX + x]) return { x, z };
    }
    return fallback;
  };

  // 2. Two Lloyd steps so the regions come out about the same size.
  for (let it = 0; it < 2; it++) {
    const sx = new Float64Array(seeds.length), sz = new Float64Array(seeds.length), n = new Uint32Array(seeds.length);
    for (let i = 0; i < N; i++) if (land[i]) { const k = nearest(X(i), Z(i)); sx[k] += X(i); sz[k] += Z(i); n[k]++; }
    seeds = seeds.map((s, k) => (n[k] ? snap(sx[k] / n[k], sz[k] / n[k], s) : s));
  }

  // 3. Every land cell to its nearest seed by a warped distance, so borders curve.
  for (let i = 0; i < N; i++) {
    if (!land[i]) continue;
    const x = X(i), z = Z(i);
    id[i] = nearest(x + fbm(x / 7, z / 7, seed + 701, 2) * 3, z + fbm(x / 7, z / 7, seed + 702, 2) * 3);
  }

  // 4. Stray fragments join the neighbour they touch most; a fragment that touches no one (an island) stays.
  const pieces = (rid) => {
    const seen = new Uint8Array(N), out = [];
    for (let i = 0; i < N; i++) {
      if (id[i] !== rid || seen[i]) continue;
      const piece = [i];
      seen[i] = 1;
      for (let q = 0; q < piece.length; q++) {
        const c = piece[q];
        for (const [dx, dz] of N4) {
          const x = X(c) + dx, z = Z(c) + dz;
          if (x < 0 || z < 0 || x >= GX || z >= GZ) continue;
          const j = z * GX + x;
          if (!seen[j] && id[j] === rid) { seen[j] = 1; piece.push(j); }
        }
      }
      out.push(piece);
    }
    return out.sort((a, b) => b.length - a.length);
  };
  const touching = (cells, self) => {
    const count = new Map();
    for (const c of cells) for (const [dx, dz] of N4) {
      const x = X(c) + dx, z = Z(c) + dz;
      if (x < 0 || z < 0 || x >= GX || z >= GZ) continue;
      const o = id[z * GX + x];
      if (o !== NONE && o !== self) count.set(o, (count.get(o) ?? 0) + 1);
    }
    return count;
  };
  const live = () => { const s = new Set(); for (let i = 0; i < N; i++) if (id[i] !== NONE) s.add(id[i]); return s; };
  for (const rid of live()) {
    for (const piece of pieces(rid).slice(1)) {
      const t = touching(piece, rid);
      if (!t.size) continue;
      const to = [...t].sort((a, b) => b[1] - a[1])[0][0];
      for (const c of piece) id[c] = to;
    }
  }

  // 5. Exactly LAND_REGIONS: merge the smallest into its longest-border neighbour, or split the largest.
  const cellsOf = (rid) => { const out = []; for (let i = 0; i < N; i++) if (id[i] === rid) out.push(i); return out; };
  const centroid = (cells) => {
    let sx = 0, sz = 0;
    for (const c of cells) { sx += X(c); sz += Z(c); }
    return { x: sx / cells.length, z: sz / cells.length };
  };
  const sizes = () => {
    const s = new Map();
    for (let i = 0; i < N; i++) if (id[i] !== NONE) s.set(id[i], (s.get(id[i]) ?? 0) + 1);
    return s;
  };
  const ids = live();
  // The starter island: its land as one list of cells (empty without a home).
  const homeCells = [];
  const onHome = new Uint8Array(N);
  if (home) {
    let h0 = cellZ(home.z) * GX + cellX(home.x);
    if (!land[h0]) {
      let best = Infinity;
      for (let i = 0; i < N; i++) if (land[i]) { const d = (X(i) - X(h0)) ** 2 + (Z(i) - Z(h0)) ** 2; if (d < best) { best = d; h0 = i; } }
    }
    homeCells.push(h0);
    onHome[h0] = 1;
    for (let q = 0; q < homeCells.length; q++) {
      const c = homeCells[q];
      for (const [dx, dz] of N4) {
        const x = X(c) + dx, z = Z(c) + dz;
        if (x < 0 || z < 0 || x >= GX || z >= GZ) continue;
        const j = z * GX + x;
        if (land[j] && !onHome[j]) { onHome[j] = 1; homeCells.push(j); }
      }
    }
    // the island must hold at least two regions of its own: if it has fewer, its land is cut in two afresh
    if (new Set(homeCells.map((c) => id[c])).size < 2) {
      const pick = (from) => homeCells.reduce((b, c) => ((X(c) - X(from)) ** 2 + (Z(c) - Z(from)) ** 2 > (X(b) - X(from)) ** 2 + (Z(b) - Z(from)) ** 2 ? c : b), homeCells[0]);
      const a0 = pick(homeCells[0]), b0 = pick(a0);
      let A = { x: X(a0), z: Z(a0) }, B = { x: X(b0), z: Z(b0) };
      const freshIds = [];
      for (let f = 0; freshIds.length < 2; f++) if (!ids.has(f)) freshIds.push(f);
      for (let it = 0; it < 5; it++) {
        const inA = [], inB = [];
        for (const c of homeCells) ((X(c) - A.x) ** 2 + (Z(c) - A.z) ** 2 <= (X(c) - B.x) ** 2 + (Z(c) - B.z) ** 2 ? inA : inB).push(c);
        if (inA.length) A = centroid(inA);
        if (inB.length) B = centroid(inB);
        if (it === 4) { for (const c of inA) id[c] = freshIds[0]; for (const c of inB) id[c] = freshIds[1]; }
      }
      ids.clear();
      for (const r of live()) ids.add(r);
    }
  }
  const homeIds = () => new Set(homeCells.map((c) => id[c]));
  while (ids.size > LAND_REGIONS) {
    let small = -1, size = Infinity;
    const keep = homeIds().size <= 2 ? homeIds() : new Set(); // never merge the starter island below two regions
    for (const [rid, n] of sizes()) if (n < size && !keep.has(rid)) { size = n; small = rid; }
    const cells = cellsOf(small), t = touching(cells, small);
    let to;
    if (t.size) to = [...t].sort((a, b) => b[1] - a[1])[0][0];
    else {
      const c = centroid(cells);
      to = [...ids].filter((r) => r !== small).map((r) => {
        const o = centroid(cellsOf(r));
        return { r, d: Math.hypot(o.x - c.x, o.z - c.z) };
      }).sort((a, b) => a.d - b.d)[0].r;
    }
    for (const c of cells) id[c] = to;
    ids.delete(small);
  }
  while (ids.size < LAND_REGIONS) {
    const big = [...sizes()].sort((a, b) => b[1] - a[1])[0][0];
    // (splitting never takes the starter island below two regions: it only adds one)
    const cells = cellsOf(big);
    const d2 = (c, f) => (X(c) - X(f)) ** 2 + (Z(c) - Z(f)) ** 2;
    const far = (from) => cells.reduce((best, c) => (d2(c, from) > d2(best, from) ? c : best), cells[0]);
    const a0 = far(cells[0]), b0 = far(a0);
    let A = { x: X(a0), z: Z(a0) }, B = { x: X(b0), z: Z(b0) };
    let fresh = 0;
    while (ids.has(fresh)) fresh++;
    for (let it = 0; it < 4; it++) {
      const inA = [], inB = [];
      for (const c of cells) ((X(c) - A.x) ** 2 + (Z(c) - A.z) ** 2 <= (X(c) - B.x) ** 2 + (Z(c) - B.z) ** 2 ? inA : inB).push(c);
      if (inA.length) A = centroid(inA);
      if (inB.length) B = centroid(inB);
      if (it === 3) for (const c of inB) id[c] = fresh;
    }
    ids.add(fresh);
  }

  // 6. Compact the ids to 0..32 and gather each region's facts.
  const remap = new Map();
  for (let i = 0; i < N; i++) if (id[i] !== NONE && !remap.has(id[i])) remap.set(id[i], remap.size);
  for (let i = 0; i < N; i++) if (id[i] !== NONE) id[i] = remap.get(id[i]);
  const L = LAND_REGIONS;
  const sum = Array.from({ length: L }, () => ({ x: 0, z: 0, n: 0, steep: 0, coastal: false, nb: new Set() }));
  for (let i = 0; i < N; i++) {
    if (!land[i]) continue;
    const r = sum[id[i]];
    r.x += X(i); r.z += Z(i); r.n++; r.steep += steep[i];
    for (const [dx, dz] of N4) {
      const x = X(i) + dx, z = Z(i) + dz;
      if (x < 0 || z < 0 || x >= GX || z >= GZ) { r.coastal = true; continue; }
      const j = z * GX + x;
      if (!land[j]) r.coastal = true;
      else if (id[j] !== id[i]) r.nb.add(id[j]);
    }
  }
  const cen = sum.map((r) => ({ x: r.x / r.n, z: r.z / r.n }));

  // 7. The start: gentle, low land. With a home, among the starter island's regions; without, among those
  // with at least two neighbours and a fair size. The one that weighs least wins: its share of mountain
  // counts three times its distance from the island's (or all the land's) middle, as a share of the land's breadth.
  let lx = 0, lz = 0;
  const middle = homeCells.length ? homeCells : order;
  for (const i of middle) { lx += X(i); lz += Z(i); }
  lx /= middle.length; lz /= middle.length;
  const median = [...sum.map((r) => r.n)].sort((a, b) => a - b)[L >> 1];
  const breadth = Math.sqrt(landCount);
  const steepShare = (r) => sum[r].steep / sum[r].n;
  const weight = (r) => steepShare(r) * 3 + Math.hypot(cen[r].x - lx, cen[r].z - lz) / breadth;
  const byWeight = [...Array(L).keys()].sort((a, b) => weight(a) - weight(b));
  const islandIds = homeIds();
  const start = homeCells.length
    ? byWeight.find((r) => islandIds.has(r) && [...sum[r].nb].some((n) => islandIds.has(n))) ?? byWeight.find((r) => islandIds.has(r))
    : byWeight.find((r) => sum[r].n >= median * 0.6 && sum[r].nb.size >= 2) ?? byWeight.find((r) => sum[r].nb.size >= 1) ?? byWeight[0];

  // 8. Distance from the start: over land between neighbours, or across the sea (a crossing counts 1.35x).
  const dist = new Array(L).fill(Infinity);
  dist[start] = 0;
  const done = new Set();
  for (let step = 0; step < L; step++) {
    let u = -1;
    for (let r = 0; r < L; r++) if (!done.has(r) && (u < 0 || dist[r] < dist[u])) u = r;
    if (u < 0) break;
    done.add(u);
    for (let v = 0; v < L; v++) {
      if (done.has(v)) continue;
      const d = dist[u] + Math.hypot(cen[u].x - cen[v].x, cen[u].z - cen[v].z) * (sum[u].nb.has(v) ? 1 : 1.35);
      if (d < dist[v]) dist[v] = d;
    }
  }

  // 9. Tiers: the start and its nearest neighbour take meadow 1–10 and 10–20; the ranking hands out the
  // rest of the near tiers; the far twelve split north (snow, winter) and south (ash, volcano).
  const slot = new Array(L); // rid -> { tier } (sub-bands are dealt out at the end, by distance)
  const ranked = [...Array(L).keys()].filter((r) => r !== start).sort((a, b) => dist[a] - dist[b]);
  const nextDoor = [...sum[start].nb].filter((r) => !homeCells.length || islandIds.has(r));
  const second = nextDoor.sort((a, b) => steepShare(a) * 3 * breadth + dist[a] - (steepShare(b) * 3 * breadth + dist[b]))[0] ?? ranked[0];
  slot[start] = { tier: 'meadow' };
  slot[second] = { tier: 'meadow' };
  const near = LAND_TIERS.filter((t) => !FAR_TIERS.includes(t)).flatMap((tier) => Array.from({ length: 3 * PER_BAND }, () => ({ tier }))).slice(2);
  const rest = ranked.filter((r) => r !== second);
  near.forEach((s, k) => { slot[rest[k]] = s; });
  // the far ones fall into two groups, as far apart as can be: the more northern is frozen
  const farOnes = rest.slice(near.length);
  const gap = (a, b) => Math.hypot(cen[a].x - cen[b].x, cen[a].z - cen[b].z);
  const poleA = farOnes.reduce((p, r) => (dist[r] > dist[p] ? r : p), farOnes[0]);
  const poleB = farOnes.reduce((p, r) => (gap(r, poleA) > gap(p, poleA) ? r : p), farOnes[0]);
  const byA = [...farOnes].sort((a, b) => (gap(a, poleA) - gap(a, poleB)) - (gap(b, poleA) - gap(b, poleB)));
  let north = byA.slice(0, FAR_EACH), south = byA.slice(FAR_EACH);
  const meanZ = (rs) => rs.reduce((s, r) => s + cen[r].z, 0) / rs.length;
  if (meanZ(north) > meanZ(south)) [north, south] = [south, north];
  north.sort((a, b) => dist[a] - dist[b]);
  south.sort((a, b) => dist[a] - dist[b]);
  north.forEach((r, k) => { slot[r] = { tier: k < FAR_EACH / 2 ? 'snow' : 'winter' }; });
  south.forEach((r, k) => { slot[r] = { tier: k < FAR_EACH / 2 ? 'ash' : 'volcano' }; });

  // 10. Best effort: no region beside one more than two tiers away. Swap assignments while that lowers
  // the weighted count of such pairs (a pair touching a starting region weighs ten); those two never move.
  const ti = (r) => REGION_ORDER.indexOf(slot[r].tier);
  const fixed = (r) => r === start || r === second;
  const pairBad = (a, b) => (Math.abs(ti(a) - ti(b)) > 2 ? (fixed(a) || fixed(b) ? 10 : 1) : 0);
  const around = (r) => { let n = 0; for (const o of sum[r].nb) n += pairBad(r, o); return n; };
  let now = 0;
  for (let a = 0; a < L; a++) for (const o of sum[a].nb) if (a < o) now += pairBad(a, o);
  for (let it = 0; it < 200 && now > 0; it++) {
    let best = null;
    for (let a = 0; a < L; a++) {
      if (fixed(a) || !around(a)) continue; // only a region with a bad border is worth moving
      for (let b = 0; b < L; b++) {
        if (b === a || fixed(b) || slot[a].tier === slot[b].tier) continue;
        const before = around(a) + around(b) - (sum[a].nb.has(b) ? pairBad(a, b) : 0);
        [slot[a], slot[b]] = [slot[b], slot[a]];
        const after = around(a) + around(b) - (sum[a].nb.has(b) ? pairBad(a, b) : 0);
        [slot[a], slot[b]] = [slot[b], slot[a]];
        if (after < before && (!best || after - before < best.d)) best = { a, b, d: after - before };
      }
    }
    if (!best) break;
    [slot[best.a], slot[best.b]] = [slot[best.b], slot[best.a]];
    now += best.d;
  }
  // inside each tier, the sub-bands climb with distance from the start, two regions to each; the
  // starter island's two keep meadow 1–10 and 10–20
  for (const tier of LAND_TIERS) {
    const rs = [...Array(L).keys()].filter((r) => slot[r].tier === tier && !fixed(r)).sort((a, b) => dist[a] - dist[b]);
    const deal = tier === 'meadow'
      ? [[0, 1], [1, 1], [2, 0], [2, 1]] // start is (0, 0) and second (1, 0)
      : Array.from({ length: 3 * PER_BAND }, (_, k) => [Math.floor(k / PER_BAND), k % PER_BAND]);
    rs.forEach((r, k) => { slot[r] = { tier, sub: deal[k][0], part: deal[k][1] }; });
  }
  slot[start] = { tier: 'meadow', sub: 0, part: 0 };
  slot[second] = { tier: 'meadow', sub: 1, part: 0 };

  // 11. The sea: water within COAST_REACH of land belongs to that land's region; the open sea beyond
  // makes SEA_REGIONS regions of its own.
  let frontier = [];
  const steps = new Uint16Array(N).fill(65535);
  for (let i = 0; i < N; i++) if (land[i]) { frontier.push(i); steps[i] = 0; }
  while (frontier.length) {
    const next = [];
    for (const c of frontier) for (const [dx, dz] of N4) {
      const x = X(c) + dx, z = Z(c) + dz;
      if (x < 0 || z < 0 || x >= GX || z >= GZ) continue;
      const j = z * GX + x;
      if (steps[j] !== 65535 || steps[c] + 1 > COAST_REACH) continue;
      steps[j] = steps[c] + 1;
      id[j] = id[c];
      next.push(j);
    }
    frontier = next;
  }
  const open = [];
  for (let i = 0; i < N; i++) if (id[i] === NONE) open.push(i);
  const sc = cen[start];
  const seaSeeds = [];
  if (open.length) {
    const dS = (c) => Math.hypot(X(c) - sc.x, Z(c) - sc.z);
    seaSeeds.push(open.reduce((b, c) => (dS(c) < dS(b) ? c : b), open[0]));
    while (seaSeeds.length < SEA_REGIONS) {
      const gap = (c) => Math.min(...seaSeeds.map((s) => Math.hypot(X(c) - X(s), Z(c) - Z(s))));
      seaSeeds.push(open.reduce((b, c) => (gap(c) > gap(b) ? c : b), open[0]));
    }
  }
  const seaSum = Array.from({ length: SEA_REGIONS }, () => ({ x: 0, z: 0, n: 0 }));
  for (const c of open) {
    let k = 0, bd = Infinity;
    seaSeeds.forEach((s, j) => { const d = (X(c) - X(s)) ** 2 + (Z(c) - Z(s)) ** 2; if (d < bd) { bd = d; k = j; } });
    id[c] = L + k;
    seaSum[k].x += X(c); seaSum[k].z += Z(c); seaSum[k].n++;
  }
  const seaDist = (k) => (seaSum[k].n ? Math.hypot(seaSum[k].x / seaSum[k].n - sc.x, seaSum[k].z / seaSum[k].n - sc.z) : Infinity);
  const seaOrder = [...Array(SEA_REGIONS).keys()].sort((a, b) => seaDist(a) - seaDist(b));

  // 12. How far each cell lies from the nearest cell of another region (for climate depth and borders).
  const border = new Uint16Array(N).fill(65535);
  frontier = [];
  for (let i = 0; i < N; i++) {
    for (const [dx, dz] of N4) {
      const x = X(i) + dx, z = Z(i) + dz;
      if (x >= 0 && z >= 0 && x < GX && z < GZ && id[z * GX + x] !== id[i]) { border[i] = 0; frontier.push(i); break; }
    }
  }
  while (frontier.length) {
    const next = [];
    for (const c of frontier) for (const [dx, dz] of N4) {
      const x = X(c) + dx, z = Z(c) + dz;
      if (x < 0 || z < 0 || x >= GX || z >= GZ) continue;
      const j = z * GX + x;
      if (border[j] !== 65535) continue;
      border[j] = border[c] + 1;
      next.push(j);
    }
    frontier = next;
  }

  // 13. The regions themselves.
  const tileX = (c) => Math.round((c + 0.5) * RCELL - WORLD_HALF_X), tileZ = (c) => Math.round((c + 0.5) * RCELL - WORLD_HALF_Z);
  const cellCount = new Uint32Array(L + SEA_REGIONS);
  for (let i = 0; i < N; i++) cellCount[id[i]]++;
  const regions = [];
  for (let r = 0; r < L; r++) {
    const { tier, sub, part } = slot[r], [min, cap] = subBand(tier, sub);
    regions.push({
      ...REGIONS[tier], rid: r, tier, sub, part, min, cap, name: '', sea: false, x: tileX(cen[r].x), z: tileZ(cen[r].z),
      cells: cellCount[r], neighbours: [...sum[r].nb].sort((a, b) => a - b), dist: Math.round(dist[r] * RCELL),
    });
  }
  for (let k = 0; k < SEA_REGIONS; k++) {
    const s = seaSum[k], rank = seaOrder.indexOf(k), sub = Math.floor(rank / PER_BAND), [min, cap] = subBand('ocean', sub);
    const x = s.n ? s.x / s.n : 0, z = s.n ? s.z / s.n : 0;
    regions.push({
      ...REGIONS.ocean, rid: L + k, tier: 'ocean', sub, part: rank % PER_BAND, min, cap, name: '', sea: true, x: tileX(x), z: tileZ(z),
      cells: cellCount[L + k], neighbours: [], dist: Math.round(Math.hypot(x - sc.x, z - sc.z) * RCELL),
    });
  }
  pickRegionNames(seed, regions);
  return { grid: id, land, border, regions, start, second };
}
