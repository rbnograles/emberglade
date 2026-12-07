// Many still meshes of one material drawn as a few: each geometry goes into a "page" (a
// THREE.BatchedMesh of fixed size), and a page is one draw call for all of its geometries that
// the camera can see (each is still culled by its own bounding sphere).
//
// Why: the distant ring is ~570 chunks of land, water and objects, ~130 of them drawn a frame, each
// its own draw. The renderer's cost is per draw (see the webgpu-trial note), not per vertex.
//
// How:
// - add(geometry) copies the geometry into the newest page with room at its end, or into a new page.
//   The caller drops its geometry after: the page holds the only copy.
// - remove(handle) takes it out. The page's room is not used again until the page is compacted:
//   all at once when it empties, or by optimize() when less than half of what it holds is in use.
//   Compacting a page moves at most its whole buffer (PAGE vertices), so it is kept small.
// - A geometry too big for a page is drawn as a mesh of its own, as before.
// All geometries of one store must have the same index type; a missing attribute is added as zeros.
import * as THREE from 'three';

// How much of a page may be lost to removed geometries before it is compacted
const WASTE = 0.5;

export class BatchPages {
  // off (?nobatch on the dev server): every geometry is a mesh of its own, as before, to compare
  static enabled = true;

  /**
   * @param {THREE.Object3D} scene - Where the pages are drawn.
   * @param {THREE.Material} material - Every page's material.
   * @param {object} size - vertices and indices a page holds, and instances (geometries) at most.
   */
  constructor(scene, material, { vertices, indices = vertices * 1.5, instances = 256 }) {
    this.scene = scene;
    this.material = material;
    this.size = { vertices, indices, instances };
    this.pages = [];
    this.attributes = null; // [name, itemSize] of every page, from the first geometry added
  }

  // Puts a geometry in a page. Returns the handle to remove it by.
  add(geometry) {
    const verts = geometry.attributes.position.count, idx = geometry.index ? geometry.index.count : 0;
    const { vertices, indices, instances } = this.size;
    if (!BatchPages.enabled || verts > vertices || idx > indices) {
      // too big for a page (or pages off): a mesh of its own
      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.castShadow = mesh.receiveShadow = false;
      mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
      return { mesh };
    }
    this.attributes ??= Object.entries(geometry.attributes).map(([name, a]) => [name, a.itemSize]);
    for (const [name, size] of this.attributes) {
      if (!geometry.attributes[name]) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(verts * size), size));
    }
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const fits = (p) => p.tailV + verts <= vertices && p.tailI + idx <= indices && p.live < instances;
    let page = null;
    for (let i = this.pages.length - 1; i >= 0 && !page; i--) if (fits(this.pages[i])) page = this.pages[i];
    if (!page) {
      page = new THREE.BatchedMesh(instances, vertices, indices, this.material);
      page.castShadow = page.receiveShadow = false;
      page.matrixAutoUpdate = false;
      Object.assign(page, { tailV: 0, tailI: 0, live: 0, liveV: 0, liveI: 0 });
      this.pages.push(page);
      this.scene.add(page);
    }
    const geo = page.addGeometry(geometry), inst = page.addInstance(geo);
    page.tailV += verts; page.tailI += idx;
    page.live++; page.liveV += verts; page.liveI += idx;
    page.boundingSphere = null; // worked out again from its geometries, for culling the page whole
    page.boundingBox = null;
    return { page, geo, inst, verts, idx };
  }

  remove(handle) {
    if (handle.mesh) {
      this.scene.remove(handle.mesh);
      handle.mesh.geometry.dispose();
      return;
    }
    const page = handle.page;
    if (!page) return;
    handle.page = null;
    page.deleteGeometry(handle.geo);
    page.live--; page.liveV -= handle.verts; page.liveI -= handle.idx;
    page.boundingSphere = null;
    page.boundingBox = null;
    if (!page.live) {
      // empty: kept for the next geometries if it is the only empty page, else let go
      if (this.pages.some((p) => p !== page && !p.live)) {
        this.scene.remove(page);
        page.dispose();
        this.pages.splice(this.pages.indexOf(page), 1);
      } else this.compact(page);
    } else if (page.liveV < page.tailV * WASTE && page.liveI < page.tailI * WASTE) this.compact(page);
  }

  // Moves a page's geometries to its start, so the room after them can be used again.
  compact(page) {
    page.optimize();
    page.tailV = page.liveV;
    page.tailI = page.liveI;
  }

  dispose() {
    for (const page of this.pages) {
      this.scene.remove(page);
      page.dispose();
    }
    this.pages = [];
  }
}
