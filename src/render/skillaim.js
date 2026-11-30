import * as THREE from 'three';

// While an active skill is held ready (its key or button down), where it will go is drawn in the
// world: a reticle on the spot it lands, its area as a ring, and in third person a dotted flight path
// from the hand to the reticle. Let go and it is cast there.

// How a kind of active is aimed, for the guide: 'self' (round the caster), 'line' (straight out
// along the ground), 'bolt' (a straight flight at chest height), 'target' (lobbed onto a spot).
export function skillShape(active, pick = (v) => v) {
  if (!active) return { mode: 'self', radius: 1 };
  switch (active.kind) {
    case 'burst': return { mode: 'self', radius: active.radius ?? 2 };
    case 'zone': return active.self ? { mode: 'self', radius: active.radius ?? 2 } : { mode: 'target', radius: active.radius ?? 1.5 };
    case 'dash': return { mode: 'line', length: pick(active.dist) ?? 6 };
    case 'strike': return { mode: 'line', length: active.range ?? 4 };
    case 'bolt': return { mode: 'bolt', length: active.range ?? 20, radius: active.radius ?? 0 };
    case 'volley': return { mode: 'target', radius: 0 };
    case 'blink': return { mode: 'target', radius: 0, straight: true };
    case 'chain': case 'mark': return { mode: 'target', radius: 0 };
    default: return { mode: 'self', radius: 1 };
  }
}

const DOTS = 28;
const flat = (geo) => geo.rotateX(-Math.PI / 2);

export class SkillAim {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.group.renderOrder = 12;
    scene.add(this.group);
    const mat = () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.material = mat();
    this.soft = mat();
    this.soft.opacity = 0.1;
    // the reticle: a ring with four ticks pointing in and a dot in the middle
    this.reticle = new THREE.Group();
    this.reticle.add(new THREE.Mesh(flat(new THREE.RingGeometry(0.42, 0.52, 40)), this.material));
    this.reticle.add(new THREE.Mesh(flat(new THREE.CircleGeometry(0.08, 16)), this.material));
    for (let i = 0; i < 4; i++) {
      const tick = new THREE.Mesh(flat(new THREE.PlaneGeometry(0.07, 0.22)), this.material);
      const a = (i * Math.PI) / 2;
      tick.position.set(Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3);
      tick.rotation.y = a;
      this.reticle.add(tick);
    }
    // the area it covers: a thin ring scaled to the radius, with a faint fill
    this.area = new THREE.Group();
    this.area.add(new THREE.Mesh(flat(new THREE.RingGeometry(0.95, 1, 64)), this.material));
    this.area.add(new THREE.Mesh(flat(new THREE.CircleGeometry(0.95, 48)), this.soft));
    // the flight path: small cubes strung along it, drifting from the hand toward the mark
    this.dots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), this.material, DOTS);
    this.dots.frustumCulled = false;
    for (const o of [this.reticle, this.area, this.dots]) {
      o.renderOrder = 12;
      o.traverse((c) => (c.renderOrder = 12));
      this.group.add(o);
    }
    this.tmp = new THREE.Object3D();
  }

  hide() { this.group.visible = false; }

  // from: the caster { x, y, z } (feet). to: { x, y, z } on the ground where it lands. ahead: { x, z }
  // unit vector the way it goes. shape: skillShape(). colour: hex. firstPerson: no path is drawn.
  show({ from, to, ahead, shape, colour, firstPerson, clock }) {
    this.group.visible = true;
    this.material.color.setHex(colour);
    this.soft.color.setHex(colour);
    const self = shape.mode === 'self';
    // the reticle sits where it lands; round the caster for one that goes off where they stand
    const mark = self ? { x: from.x, y: from.y + 0.06, z: from.z }
      : shape.mode === 'line' ? { x: from.x + ahead.x * shape.length, y: to.y, z: from.z + ahead.z * shape.length } : to;
    this.reticle.visible = !self;
    this.reticle.position.set(mark.x, mark.y, mark.z);
    this.reticle.rotation.y = clock * 1.4;
    const r = shape.radius ?? 0;
    this.area.visible = r > 0.2;
    if (this.area.visible) {
      this.area.position.set(mark.x, mark.y + 0.01, mark.z);
      this.area.scale.setScalar(r);
    }
    // the path: none in first person (it would run out of the eye), and none round the caster
    const path = !firstPerson && !self;
    this.dots.visible = path;
    if (!path) return;
    const sx = from.x + ahead.x * 0.5, sy = from.y + 1.2, sz = from.z + ahead.z * 0.5;
    const ex = mark.x, ez = mark.z, ey = shape.mode === 'bolt' ? sy : shape.mode === 'line' ? mark.y + 0.15 : mark.y + 0.1;
    const run = Math.hypot(ex - sx, ez - sz);
    // a lobbed skill arcs over; a bolt or a dash goes straight
    const lift = shape.mode === 'target' && !shape.straight ? Math.min(4, Math.max(0.6, run * 0.22)) : 0;
    const drift = (clock * 0.9) % 1;
    for (let i = 0; i < DOTS; i++) {
      const t = (i + drift) / DOTS;
      const y = shape.mode === 'line' ? from.y + 0.15 + (ey - from.y - 0.15) * t : sy + (ey - sy) * t + lift * 4 * t * (1 - t);
      this.tmp.position.set(sx + (ex - sx) * t, y, sz + (ez - sz) * t);
      const s = 0.6 + 0.6 * Math.sin(t * Math.PI);
      this.tmp.scale.setScalar(s);
      this.tmp.updateMatrix();
      this.dots.setMatrixAt(i, this.tmp.matrix);
    }
    this.dots.instanceMatrix.needsUpdate = true;
  }
}
