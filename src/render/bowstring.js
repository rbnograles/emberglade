import * as THREE from 'three';

// A bow model has its string baked in: a column of voxels down its -x side, between the tips. A drawn
// bow needs a string that bends back to the hand, so the baked one is cut out once and a string of
// two straight pieces, tip to nock to tip, is drawn in its place.

// The bow's grip in its own space: the middle of the stave's back, half a voxel in from its outer
// face, at mid-height. Every bow model stands in the x-y plane with its back toward +x.
export function bowGrip(geometry, voxel = 0.1) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const pos = geometry.getAttribute('position');
  const cy = (min.y + max.y) / 2, band = Math.max(voxel * 1.5, (max.y - min.y) * 0.06);
  let back = -Infinity;
  for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i) - cy) <= band) back = Math.max(back, pos.getX(i));
  return new THREE.Vector3(Number.isFinite(back) ? back - voxel * 0.5 : (min.x + max.x) / 2, cy, (min.z + max.z) / 2);
}

// Splits a bow's geometry into the bow without its string and the two ends the string ran between.
// Returns null when there is no string column to cut (the geometry is then used as it is).
export function cutBowString(geometry, voxel = 0.1) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const pos = geometry.getAttribute('position'), index = geometry.getIndex();
  if (!index) return null;
  const eps = voxel * 0.01, edge = min.x + voxel + eps, low = min.y + voxel - eps, high = max.y - voxel + eps;
  const onString = (v) => pos.getX(v) <= edge && pos.getY(v) >= low && pos.getY(v) <= high;
  const kept = [];
  let top = -Infinity, bottom = Infinity, z = 0, n = 0;
  for (let i = 0; i + 2 < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    if (!(onString(a) && onString(b) && onString(c))) { kept.push(a, b, c); continue; }
    for (const v of [a, b, c]) {
      top = Math.max(top, pos.getY(v));
      bottom = Math.min(bottom, pos.getY(v));
      z += pos.getZ(v);
      n++;
    }
  }
  if (!n || top - bottom < (max.y - min.y) * 0.5) return null;
  const body = geometry.clone();
  body.setIndex(kept);
  const x = min.x + voxel * 0.5;
  return { body, top: new THREE.Vector3(x, top, z / n), bottom: new THREE.Vector3(x, bottom, z / n) };
}

const PIECE = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); // a unit piece standing on its base
const UP = new THREE.Vector3(0, 1, 0);
const SPAN = new THREE.Vector3();
const NOCK = new THREE.Vector3();

// The drawn string. pose() bends it back to the nock as the bow is drawn; let go, it snaps forward,
// past straight, and quivers still.
export class BowString {
  constructor(material) {
    this.group = new THREE.Group();
    this.upper = new THREE.Mesh(PIECE, material);
    this.lower = new THREE.Mesh(PIECE, material);
    for (const mesh of [this.upper, this.lower]) mesh.frustumCulled = false;
    this.group.add(this.upper, this.lower);
    this.group.visible = false;
    this.top = new THREE.Vector3();
    this.bottom = new THREE.Vector3();
    this.thickness = 0.01;
    this.nockY = 0;
    this.drawLength = 0.2;
    this.pulled = 0;
    this.snap = Infinity; // seconds since the string was let go
    this.nockX = 0; // where the nock is now, along the bow's x
  }

  // Fits the string to a bow: its two ends, how thick, the height of the nock and the full draw.
  fit(top, bottom, thickness, nockY, drawLength) {
    this.top.copy(top);
    this.bottom.copy(bottom);
    this.thickness = thickness;
    this.nockY = nockY;
    this.drawLength = drawLength;
    this.pulled = 0;
    this.snap = Infinity;
    this.group.visible = true;
  }

  // pull: how far the bow is drawn, 0 to 1. dt: seconds since the last pose.
  pose(pull, dt) {
    if (pull <= 0 && this.pulled > 0.15) this.snap = 0;
    this.pulled = pull;
    this.snap += dt;
    const quiver = pull > 0 || this.snap > 0.4 ? 0 : Math.exp(-this.snap * 14) * Math.cos(this.snap * 60) * 0.18;
    this.nockX = this.top.x - (pull - quiver) * this.drawLength;
    NOCK.set(this.nockX, this.nockY, this.top.z);
    this.span(this.upper, this.top);
    this.span(this.lower, this.bottom);
  }

  span(mesh, from) {
    SPAN.subVectors(NOCK, from);
    const length = SPAN.length() || 1e-4;
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(UP, SPAN.divideScalar(length));
    mesh.scale.set(this.thickness, length, this.thickness);
  }
}
