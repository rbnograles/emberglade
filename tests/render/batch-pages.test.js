import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { BatchPages } from '../../src/render/engine/batch-pages.js';

// a box of its own size and place, with a vertex colour and a sway weight
function box(size, x, sway = true) {
  const g = new THREE.BoxGeometry(size, size, size, 2, 2, 2).translate(x, 0, 0);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(x / 100), 3));
  if (sway) g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
  g.deleteAttribute('uv');
  return g;
}

// the triangles a handle draws, as world positions, read from its page's buffers
function drawn(h) {
  const page = h.page, g = page.geometry, range = page.getGeometryRangeAt(h.geo);
  const out = [];
  for (let i = range.start; i < range.start + range.count; i++) {
    out.push(...new THREE.Vector3().fromBufferAttribute(g.attributes.position, g.index.getX(i)).toArray());
  }
  return out;
}
const triangles = (g) => {
  const out = [];
  for (let i = 0; i < g.index.count; i++) out.push(...new THREE.Vector3().fromBufferAttribute(g.attributes.position, g.index.getX(i)).toArray());
  return out;
};

describe('geometries drawn in pages', () => {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });

  it('puts many geometries in one page, each drawn as it was', () => {
    const scene = new THREE.Scene(), pages = new BatchPages(scene, material, { vertices: 4096, instances: 32 });
    const boxes = [1, 2, 3, 4, 5].map((s, i) => box(s, i * 10));
    const want = boxes.map(triangles);
    const handles = boxes.map((g) => pages.add(g));
    expect(pages.pages.length).toBe(1);
    expect(scene.children.length).toBe(1);
    handles.forEach((h, i) => expect(drawn(h)).toEqual(want[i]));
  });

  it('opens a new page when one is full, and gives the room back once it is compacted', () => {
    const scene = new THREE.Scene(), pages = new BatchPages(scene, material, { vertices: 200, indices: 10000, instances: 32 });
    // a 2x2x2-segmented box is 54 vertices (144 indices): three to a page
    const handles = Array.from({ length: 6 }, (_, i) => pages.add(box(1, i * 10))); // both pages full
    expect(pages.pages.length).toBe(2);
    const keep = handles[2], want = drawn(keep);
    // two of the first page's three go: under half of it in use, so it is compacted
    pages.remove(handles[0]);
    pages.remove(handles[1]);
    const first = pages.pages[0];
    expect(first.tailV).toBe(54);
    expect(drawn(keep)).toEqual(want);
    // the room is used again
    const again = pages.add(box(1, 99));
    expect(again.page).toBe(first);
    expect(drawn(keep)).toEqual(want);
  });

  it('keeps only one empty page', () => {
    const scene = new THREE.Scene(), pages = new BatchPages(scene, material, { vertices: 120, indices: 10000, instances: 8 });
    const handles = Array.from({ length: 6 }, (_, i) => pages.add(box(1, i)));
    expect(pages.pages.length).toBe(3);
    for (const h of handles) pages.remove(h);
    expect(pages.pages.length).toBe(1);
    expect(scene.children.length).toBe(1);
    expect(pages.pages[0].tailV).toBe(0);
  });

  it('draws a geometry too big for a page as a mesh of its own', () => {
    const scene = new THREE.Scene(), pages = new BatchPages(scene, material, { vertices: 40 });
    const h = pages.add(box(1, 0));
    expect(h.mesh?.isMesh).toBe(true);
    expect(scene.children).toContain(h.mesh);
    pages.remove(h);
    expect(scene.children.length).toBe(0);
  });

  it('gives a geometry without one of the attributes zeros for it', () => {
    const scene = new THREE.Scene(), pages = new BatchPages(scene, material, { vertices: 4096 });
    pages.add(box(1, 0));
    const h = pages.add(box(1, 5, false));
    const sway = h.page.geometry.attributes.sway, range = h.page.getGeometryRangeAt(h.geo);
    for (let v = range.vertexStart; v < range.vertexStart + range.vertexCount; v++) expect(sway.getX(v)).toBe(0);
  });
});
