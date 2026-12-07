/**
 * 3D world raycasting for hovering over animals, hostile creatures, keepers, fish, mounts and villagers.
 *
 * How it works:
 * 1. Collects the visible Three.js root objects (`Group` or `Mesh`) representing living entities in
 *    the world (excluding any mount the player is currently riding) and maps each root back to its
 *    game entity descriptor `{ kind, entity }`.
 * 2. Casts a Three.js `Raycaster` from the camera through the cursor NDC (or screen centre in
 *    first-person view) against all entity meshes recursively.
 * 3. If the thin voxel geometry misses slightly (e.g., between legs or on a tiny fish/hare),
 *    falls back to a slightly padded world-space bounding box test so small moving critters feel
 *    responsive without triggering far away from their silhouette.
 * 4. Checks solid terrain and world-object meshes along the same ray, ignoring water so sea life
 *    can still be picked.
 *
 * Why this exists:
 * `pickTarget()` in `src/main.js` only raycasts terrain/object chunks, and `bodyOnRay()` in
 * `src/game/combat/archery.js` uses coarse cylinders meant for arrows and excludes tame animals, fish,
 * and mounts. A dedicated hover raycaster uses the actual animated 3D meshes and respects visual
 * occlusion accurately.
 *
 * Benefits:
 * - Pixel-accurate hover over animated rigs (walking legs, nodding heads, flying dragons) with
 *   forgiving small-target fallback.
 * - Blocks hover cards through solid scenery.
 * - Completely pure query against Three.js objects — testable in isolation with Vitest.
 *
 * @module render/hover-target
 */
import * as THREE from 'three';
import { VEHICLES } from '../../game/simulation/vehicle-rules.js';
import { HIDDEN_LAYER } from '../characters/figure-skin.js';

const FALLBACK_PAD = 0.1;
const OCCLUDE_EPSILON = 0.35;
const OUTLINE_INFLATE = 0.025;
const OUTLINE_EDGE_ANGLE = 25;
const FOLK_REACH = 48; // tiles: villagers further off than this are not worth a hover card (a castle holds dozens)

const WORK_BOX = new THREE.Box3();
const WORK_CENTER = new THREE.Vector3();
const WORK_SIZE = new THREE.Vector3();
const WORK_INFLATE = new THREE.Matrix4();
const WORK_OFFSET = new THREE.Matrix4();
const WORK_MARKER_INVERSE = new THREE.Matrix4();
const WORK_HIT = new THREE.Vector3();
const WORK_POS = new THREE.Vector3();
const EDGE_CACHE = new WeakMap();
const REACH = new WeakMap();
const REACH_MS = 1000; // a figure's size is measured again this often: it grows, rears and spreads its wings

/**
 * How far from its origin any part of a figure reaches, with room to spare for limbs that swing
 * between measurements and for the fallback pad. Measured at most once a REACH_MS.
 *
 * @param {THREE.Object3D} root - Hover root.
 * @param {number} now - performance.now() of this pick.
 * @returns {number} World-space radius round the root's origin.
 */
function reachOf(root, now) {
  const known = REACH.get(root);
  if (known && now - known.at < REACH_MS) return known.r;
  root.updateMatrixWorld(true);
  WORK_BOX.setFromObject(root);
  root.getWorldPosition(WORK_POS);
  let r = 1;
  if (!WORK_BOX.isEmpty()) {
    const dx = Math.max(WORK_POS.x - WORK_BOX.min.x, WORK_BOX.max.x - WORK_POS.x);
    const dy = Math.max(WORK_POS.y - WORK_BOX.min.y, WORK_BOX.max.y - WORK_POS.y);
    const dz = Math.max(WORK_POS.z - WORK_BOX.min.z, WORK_BOX.max.z - WORK_POS.z);
    r = Math.hypot(dx, dy, dz) * 1.25 + 0.5 + FALLBACK_PAD;
  }
  REACH.set(root, { r, at: now - Math.random() * REACH_MS / 2 }); // spread out, not all in one frame
  return r;
}

/**
 * Resolves the top-level tracked hover root for any intersected child mesh in a group hierarchy.
 *
 * @param {THREE.Object3D} obj - Hit object returned by `Raycaster.intersectObjects`.
 * @param {Map<THREE.Object3D, Object>} byRoot - Map of tracked root `Object3D`s to descriptors.
 * @returns {THREE.Object3D|null} Matching root object, or `null` if untracked.
 */
function findRoot(obj, byRoot) {
  let cur = obj;
  while (cur) {
    if (byRoot.has(cur)) return cur;
    cur = cur.parent;
  }
  return null;
}

/**
 * Builds the list of hoverable Three.js root objects and their `{ kind, entity }` descriptors.
 *
 * @param {Object} world - Live render/game registries.
 * @param {Object} world.game - Game instance (`wildlife.list`, `enemies`, `encounters`, `vehicles`, `player`).
 * @param {Object} [world.animals] - `Animals` renderer (`shown` map).
 * @param {Object} [world.enemies] - `Enemies` renderer (`shown` map).
 * @param {Object} [world.keeperView] - `KeeperView` renderer (`body` mesh).
 * @param {Object} [world.fish] - `Fish` renderer (`list` entries with `mesh`).
 * @param {Object} [world.vehicles] - `Vehicles` renderer (`meshes` map).
 * @param {Object} [world.folk] - `VillagerFigures` renderer (`shown` map of villager id -> figure).
 * @returns {{ roots: THREE.Object3D[], byRoot: Map<THREE.Object3D, { kind: string, entity: Object }> }}
 */
export function collectHoverRoots({ game, animals, enemies, keeperView, fish, vehicles, folk, mercenaries }) {
  const roots = [];
  const byRoot = new Map();
  const track = (root, kind, entity) => {
    if (!root || !root.visible) return;
    roots.push(root);
    byRoot.set(root, { kind, entity });
  };

  for (const a of game.wildlife?.list ?? []) {
    track(animals?.shown?.get(a.id)?.group, 'animal', a);
  }
  for (const e of game.enemies ?? []) {
    track(enemies?.shown?.get(e.id)?.group, 'enemy', e);
  }
  if (game.encounters?.active && keeperView?.body?.visible) {
    track(keeperView.body, 'keeper', game.encounters.active);
  }
  for (const f of fish?.list ?? []) {
    track(f.mesh, 'fish', f);
  }
  const ridingId = game.player?.riding;
  for (const v of game.vehicles ?? []) {
    if (v.id === ridingId || !VEHICLES[v.kind]?.mount) continue;
    track(vehicles?.meshes?.get(v.id), 'mount', v);
  }
  const p = game.player;
  for (const v of game.villagers?.list ?? []) {
    if (!p || Math.hypot(v.x - p.x, v.z - p.z) < FOLK_REACH) track(folk?.shown?.get(v.id)?.group, 'villager', v);
  }
  for (const h of game.mercenaries?.active ?? []) {
    if (!p || Math.hypot(h.x - p.x, h.z - p.z) < FOLK_REACH) track(mercenaries?.shown?.get(h.id)?.model?.group, 'mercenary', h);
  }
  return { roots, byRoot };
}

/**
 * Picks the nearest unobstructed creature, animal, keeper, fish, or mount under a screen NDC ray.
 *
 * @param {Object} params - Raycast inputs and world context.
 * @param {THREE.Raycaster} params.raycaster - Reusable Three.js raycaster instance.
 * @param {THREE.Camera} params.camera - Active scene camera (world matrices updated).
 * @param {THREE.Vector2} params.ndc - Normalized device coordinates (`-1..1` on X and Y).
 * @param {Object} params.game - Live `Game` state.
 * @param {Object} [params.animals] - `Animals` renderer.
 * @param {Object} [params.enemies] - `Enemies` renderer.
 * @param {Object} [params.keeperView] - `KeeperView` renderer.
 * @param {Object} [params.fish] - `Fish` renderer.
 * @param {Object} [params.vehicles] - `Vehicles` renderer.
 * @param {Object} [params.folk] - `VillagerFigures` renderer.
 * @param {Object} [params.chunks] - `Chunks` renderer used for terrain/wall occlusion checks.
 * @returns {{ kind: string, entity: Object, root: THREE.Object3D, distance: number }|null} Closest visible target or `null`.
 */
export function pickHoverTarget({ raycaster, camera, ndc, game, animals, enemies, keeperView, fish, vehicles, folk, mercenaries, chunks }) {
  const { roots: all, byRoot } = collectHoverRoots({ game, animals, enemies, keeperView, fish, vehicles, folk, mercenaries });
  if (!all.length) return null;

  raycaster.setFromCamera(ndc, camera);
  // Only figures the ray passes near are looked at: each has many parts, and a raid holds dozens of
  // figures. Their reach is measured now and then, not each pick (see reachOf).
  const now = performance.now();
  const roots = all.filter((root) => {
    const r = reachOf(root, now);
    return raycaster.ray.distanceSqToPoint(root.getWorldPosition(WORK_POS)) <= r * r;
  });
  if (!roots.length) return null;

  // 1. Exact voxel mesh intersection (finds closest solid face across all visible creature meshes).
  let hitRoot = null;
  let hitDistance = Infinity;
  // a figure drawn as one skin keeps its parts, unseen, on HIDDEN_LAYER: they are what is aimed at
  const hidden = raycaster.layers.isEnabled(HIDDEN_LAYER);
  raycaster.layers.enable(HIDDEN_LAYER);
  const hits = raycaster.intersectObjects(roots, true);
  if (!hidden) raycaster.layers.disable(HIDDEN_LAYER);
  if (hits.length) {
    const root = findRoot(hits[0].object, byRoot);
    if (root) {
      hitRoot = root;
      hitDistance = hits[0].distance;
    }
  }

  // 2. Forgiving padded AABB fallback when the cursor passes between thin legs or grazes small critters.
  if (!hitRoot) {
    for (const root of roots) {
      root.updateMatrixWorld(true);
      WORK_BOX.setFromObject(root);
      if (WORK_BOX.isEmpty()) continue;
      WORK_BOX.expandByScalar(FALLBACK_PAD);
      const pt = raycaster.ray.intersectBox(WORK_BOX, WORK_HIT);
      if (!pt) continue;
      const d = raycaster.ray.origin.distanceTo(pt);
      if (d < hitDistance) {
        hitRoot = root;
        hitDistance = d;
      }
    }
  }

  if (!hitRoot) return null;
  const target = byRoot.get(hitRoot);

  // 3. Occlusion check against nearby terrain and solid objects (excluding water so sea life works).
  if (chunks) {
    const px = game.player.x, pz = game.player.z;
    const ex = target.entity.x ?? px, ez = target.entity.z ?? pz;
    const occluders = new Set(chunks.nearMeshes(px, pz, false));
    for (const m of chunks.nearMeshes(ex, ez, false)) occluders.add(m);
    if (occluders.size) {
      const [solid] = raycaster.intersectObjects([...occluders], false);
      if (solid && solid.distance < hitDistance - OCCLUDE_EPSILON) return null;
    }
  }

  return { kind: target.kind, entity: target.entity, root: hitRoot, distance: hitDistance };
}

/**
 * Creates a reusable pooled `THREE.Group` that renders white voxel-edge outlines matching the
 * exact 3D shape of whichever creature, animal, keeper, fish, or mount is hovered.
 *
 * @returns {THREE.Group} Hidden marker group ready to be added to the scene.
 */
export function createHoverMarker({ color = 0xffffff, opacity = 0.9, blending = THREE.NormalBlending } = {}) {
  const marker = new THREE.Group();
  marker.visible = false;
  marker.userData.material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending,
    toneMapped: false,
  });
  return marker;
}

/**
 * Returns a cached `EdgesGeometry` for `geometry` so animated voxel parts do not recompute edges.
 *
 * @param {THREE.BufferGeometry} geometry - Source mesh geometry.
 * @returns {THREE.EdgesGeometry} Cached edge geometry.
 */
function edgesFor(geometry) {
  let edges = EDGE_CACHE.get(geometry);
  if (!edges) {
    edges = new THREE.EdgesGeometry(geometry, OUTLINE_EDGE_ANGLE);
    EDGE_CACHE.set(geometry, edges);
  }
  return edges;
}

/**
 * Updates the 3D white selection outline (`createHoverMarker()`) to trace the exact voxel shape
 * of every visible mesh part on the currently hovered creature.
 *
 * How it works:
 * Traverses `root` for visible `THREE.Mesh` parts, retrieves cached `EdgesGeometry` per part
 * geometry, and assigns each part's `matrixWorld` (inflated slightly by `inflate` around its local
 * bounding box center to prevent z-fighting) to a pooled `LineSegments` child inside `marker`.
 *
 * Why this exists:
 * A single bounding box wraps empty air around horns, legs, and wings, while mutating
 * `material.emissive` conflicts with per-frame hurt flashes, tame glows, and keeper windup
 * shaders. Tracing each animated mesh's own edges hugs the exact creature silhouette cleanly.
 *
 * Benefits:
 * - Exact creature/animal/fish/mount silhouette outline that animates in lockstep with limbs.
 * - Zero per-frame `EdgesGeometry` recomputation or material state conflicts.
 * - Pooled `LineSegments` children avoid per-frame allocations.
 *
 * @param {THREE.Group} marker - Group created by `createHoverMarker()`.
 * @param {THREE.Object3D|null} root - Hovered entity root object, or `null` to hide.
 * @param {number} [inflate=0.025] - Outward world-space padding per part to avoid z-fighting.
 * @returns {boolean} `true` if `marker` is visible on a valid target, `false` otherwise.
 */
export function updateHoverMarker(marker, root, inflate = OUTLINE_INFLATE) {
  if (!marker) return false;
  if (!root || !root.visible) {
    marker.visible = false;
    return false;
  }

  root.updateWorldMatrix(true, true);
  marker.updateWorldMatrix(true, false);
  WORK_MARKER_INVERSE.copy(marker.matrixWorld).invert();
  const material = marker.userData.material ?? (marker.userData.material = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  }));

  let used = 0;
  const visit = (obj) => {
    // a creature drawn in its kind's batch (render/creature-batch.js) keeps its own meshes, hidden
    if (!obj.visible && !obj.userData.batched) return;
    if (obj.isMesh && obj.geometry) {
      let line = marker.children[used];
      if (!line) {
        line = new THREE.LineSegments(undefined, material);
        line.matrixAutoUpdate = false;
        marker.add(line);
      }
      const edges = edgesFor(obj.geometry);
      if (line.geometry !== edges) line.geometry = edges;

      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      const box = obj.geometry.boundingBox;
      if (box && !box.isEmpty()) {
        box.getCenter(WORK_CENTER);
        box.getSize(WORK_SIZE);
        const sx = WORK_SIZE.x > 0.001 ? (WORK_SIZE.x + inflate) / WORK_SIZE.x : 1;
        const sy = WORK_SIZE.y > 0.001 ? (WORK_SIZE.y + inflate) / WORK_SIZE.y : 1;
        const sz = WORK_SIZE.z > 0.001 ? (WORK_SIZE.z + inflate) / WORK_SIZE.z : 1;
        WORK_INFLATE.makeScale(sx, sy, sz);
        WORK_OFFSET.makeTranslation(WORK_CENTER.x, WORK_CENTER.y, WORK_CENTER.z);
        WORK_INFLATE.premultiply(WORK_OFFSET);
        WORK_OFFSET.makeTranslation(-WORK_CENTER.x, -WORK_CENTER.y, -WORK_CENTER.z);
        WORK_INFLATE.multiply(WORK_OFFSET);
        line.matrix.copy(WORK_MARKER_INVERSE).multiply(obj.matrixWorld).multiply(WORK_INFLATE);
      } else {
        line.matrix.copy(WORK_MARKER_INVERSE).multiply(obj.matrixWorld);
      }
      line.matrixWorldNeedsUpdate = true;
      line.visible = true;
      used += 1;
    }
    for (const child of obj.children) visit(child);
  };
  visit(root);

  for (let i = used; i < marker.children.length; i += 1) {
    marker.children[i].visible = false;
  }
  marker.visible = used > 0;
  return marker.visible;
}
