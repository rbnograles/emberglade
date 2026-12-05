/**
 * The first hit of a ray on chunk meshes, found by walking the tile columns the ray crosses
 * instead of testing every triangle.
 *
 * How: for each geometry, once (kept in a WeakMap, so a rebuilt chunk, which gets a new geometry,
 * gets a new grid), its triangles are put in buckets by the 1x1 columns (local x, z) their bounds
 * cover. A ray is taken into the mesh's own space, walked column by column through the geometry's
 * box (2D DDA), and only the triangles in those columns are tested. The walk stops at the first
 * column that starts past the nearest hit found.
 *
 * Why: in a castle or city the 3x3 chunks round the player hold a great many triangles, and
 * Three's Mesh.raycast tests every one, each frame, for the cursor's tile (pickTarget) — about
 * 5 ms a frame in a dense raid.
 *
 * The hit is the one Mesh.raycast gives: same culling by material side, same near/far, same
 * world-space point and distance, and the face normal in the mesh's own space.
 *
 * @module render/ray-grid
 */
import * as THREE from 'three';

const GRIDS = new WeakMap();
const SMALL = 64; // a geometry with fewer triangles than this is tested whole, as Three does

const inv = new THREE.Matrix4();
const ray = new THREE.Ray();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const local = new THREE.Vector3(), world = new THREE.Vector3();
const box = new THREE.Box3();
const entry = new THREE.Vector3();

/**
 * Buckets a geometry's triangles by the columns they cover.
 *
 * @param {THREE.BufferGeometry} geometry
 * @returns {{ x0: number, z0: number, w: number, d: number, start: Uint32Array, list: Uint32Array, seen: Uint32Array, stamp: number }}
 */
function gridOf(geometry) {
  let grid = GRIDS.get(geometry);
  if (grid) return grid;
  const pos = geometry.attributes.position.array, index = geometry.index?.array;
  const tris = (index ? index.length : pos.length / 3) / 3;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  const x0 = Math.floor(bb.min.x), z0 = Math.floor(bb.min.z);
  const w = Math.floor(bb.max.x) - x0 + 1, d = Math.floor(bb.max.z) - z0 + 1;
  const span = new Int32Array(tris * 4); // the columns each triangle covers: x from, x to, z from, z to
  const count = new Uint32Array(w * d + 1);
  for (let t = 0; t < tris; t++) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let k = 0; k < 3; k++) {
      const v = (index ? index[t * 3 + k] : t * 3 + k) * 3, x = pos[v], z = pos[v + 2];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const ax = Math.floor(minX) - x0, bx = Math.floor(maxX) - x0, az = Math.floor(minZ) - z0, bz = Math.floor(maxZ) - z0;
    span[t * 4] = ax; span[t * 4 + 1] = bx; span[t * 4 + 2] = az; span[t * 4 + 3] = bz;
    for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) count[z * w + x + 1]++;
  }
  for (let i = 1; i <= w * d; i++) count[i] += count[i - 1];
  const start = count.slice(), list = new Uint32Array(count[w * d]), fill = count.slice(0, w * d);
  for (let t = 0; t < tris; t++) {
    for (let z = span[t * 4 + 2]; z <= span[t * 4 + 3]; z++) {
      for (let x = span[t * 4]; x <= span[t * 4 + 1]; x++) list[fill[z * w + x]++] = t;
    }
  }
  grid = { x0, z0, w, d, start, list, seen: new Uint32Array(tris), stamp: 0 };
  GRIDS.set(geometry, grid);
  return grid;
}

/**
 * The nearest hit of `raycaster` on one mesh, or null. Only the columns the ray crosses before
 * `best` are looked at.
 */
function hitMesh(raycaster, mesh, best) {
  const geometry = mesh.geometry, position = geometry?.attributes?.position;
  if (!position) return null;
  const index = geometry.index?.array, tris = (index ? index.length : position.count) / 3;
  if (tris < SMALL) {
    const hits = [];
    THREE.Mesh.prototype.raycast.call(mesh, raycaster, hits);
    const hit = hits.sort((p, q) => p.distance - q.distance)[0];
    return hit && (!best || hit.distance < best.distance) ? hit : null;
  }
  const grid = gridOf(geometry), pos = position.array;
  inv.copy(mesh.matrixWorld).invert();
  ray.copy(raycaster.ray).applyMatrix4(inv);
  box.copy(geometry.boundingBox).expandByScalar(1e-4);
  const inside = box.containsPoint(ray.origin);
  if (!inside && !ray.intersectBox(box, entry)) return null;
  const from = inside ? ray.origin : entry;
  const side = mesh.material.side, cull = side === THREE.FrontSide;
  const stamp = ++grid.stamp;
  if (stamp === 0xffffffff) { grid.seen.fill(0); grid.stamp = 1; }
  // how far along the ray (in its own space) the best hit so far lies
  let bestT = Infinity, found = null;
  if (best) {
    local.copy(best.point).applyMatrix4(inv);
    bestT = local.sub(ray.origin).dot(ray.direction);
  }
  // 2D DDA over the columns, from where the ray meets the box
  const dx = ray.direction.x, dz = ray.direction.z;
  let cx = Math.floor(from.x) - grid.x0, cz = Math.floor(from.z) - grid.z0;
  cx = Math.min(grid.w - 1, Math.max(0, cx)); cz = Math.min(grid.d - 1, Math.max(0, cz));
  const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
  const t0 = from.clone().sub(ray.origin).dot(ray.direction);
  const nextX = (x) => (dx === 0 ? Infinity : (grid.x0 + x + (dx > 0 ? 1 : 0) - ray.origin.x) / dx);
  const nextZ = (z) => (dz === 0 ? Infinity : (grid.z0 + z + (dz > 0 ? 1 : 0) - ray.origin.z) / dz);
  let tx = nextX(cx), tz = nextZ(cz), enter = t0;
  while (cx >= 0 && cx < grid.w && cz >= 0 && cz < grid.d && enter <= bestT) {
    const cell = cz * grid.w + cx;
    for (let i = grid.start[cell], e = grid.start[cell + 1]; i < e; i++) {
      const t = grid.list[i];
      if (grid.seen[t] === stamp) continue;
      grid.seen[t] = stamp;
      const ia = (index ? index[t * 3] : t * 3) * 3, ib = (index ? index[t * 3 + 1] : t * 3 + 1) * 3, ic = (index ? index[t * 3 + 2] : t * 3 + 2) * 3;
      a.set(pos[ia], pos[ia + 1], pos[ia + 2]); b.set(pos[ib], pos[ib + 1], pos[ib + 2]); c.set(pos[ic], pos[ic + 1], pos[ic + 2]);
      const hit = side === THREE.BackSide ? ray.intersectTriangle(c, b, a, true, local) : ray.intersectTriangle(a, b, c, cull, local);
      if (!hit) continue;
      world.copy(local).applyMatrix4(mesh.matrixWorld);
      const distance = raycaster.ray.origin.distanceTo(world);
      if (distance < raycaster.near || distance > raycaster.far) continue;
      const along = local.clone().sub(ray.origin).dot(ray.direction);
      if (along >= bestT) continue;
      bestT = along;
      const normal = new THREE.Vector3();
      THREE.Triangle.getNormal(a, b, c, normal);
      found = {
        distance, point: world.clone(), object: mesh, faceIndex: t,
        face: { a: ia / 3, b: ib / 3, c: ic / 3, normal, materialIndex: 0 },
      };
    }
    if (tx < tz) { enter = tx; cx += stepX; tx = nextX(cx); } else { enter = tz; cz += stepZ; tz = nextZ(cz); }
  }
  return found;
}

/**
 * A Mesh.raycast that adds only the mesh's nearest hit, found through the grid. Set it as a chunk
 * mesh's `raycast`: every caller of Raycaster.intersectObject(s) on chunk meshes takes the first
 * hit only (pickTarget, the follow camera, hover occlusion).
 *
 * @this {THREE.Mesh}
 * @param {THREE.Raycaster} raycaster
 * @param {THREE.Intersection[]} intersects
 */
export function gridRaycast(raycaster, intersects) {
  const position = this.geometry?.attributes?.position;
  if (!position) return;
  const tris = (this.geometry.index ? this.geometry.index.count : position.count) / 3;
  if (tris < SMALL) return THREE.Mesh.prototype.raycast.call(this, raycaster, intersects);
  const hit = hitMesh(raycaster, this, null);
  if (hit) intersects.push(hit);
}

/**
 * The nearest hit of a ray on any of `meshes`, as `raycaster.intersectObjects(meshes, false)[0]`
 * would give it, or undefined.
 *
 * @param {THREE.Raycaster} raycaster - With its ray already set.
 * @param {THREE.Mesh[]} meshes - Chunk meshes (terrain, objects, storeys, water).
 * @returns {THREE.Intersection|undefined}
 */
export function firstHit(raycaster, meshes) {
  let best = null;
  for (const mesh of meshes) {
    if (!mesh?.layers.test(raycaster.layers)) continue;
    const hit = hitMesh(raycaster, mesh, best);
    if (hit && (!best || hit.distance < best.distance)) best = hit;
  }
  return best ?? undefined;
}
