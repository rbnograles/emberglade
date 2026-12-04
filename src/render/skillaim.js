import * as THREE from 'three';

// While an active skill is held ready (its key or button down), where it will go is drawn in the
// world: a reticle on the spot it lands, its area as a ring, and in third person a dotted flight path
// from the hand to the reticle. Let go and it is cast there.

// How a kind of active is aimed, for the guide: 'self' (round the caster), 'line' (straight out
// along the ground), 'bolt' (a straight flight at chest height), 'target' (lobbed onto a spot),
// 'strip' (a band of ground from the caster, `width` across) and 'cone' (a wedge `arc` degrees wide).
// pick: the value of a per-rank number at the rank held (an array otherwise).
export function skillShape(active, pick = (v) => v) {
  if (!active) return { mode: 'self', radius: 1 };
  const radius = pick(active.radius);
  switch (active.kind) {
    case 'burst': case 'decree': case 'stillworld': case 'nova': case 'slam': return { mode: 'self', radius: radius ?? 2 };
    case 'heaven_cleave': return { mode: 'strip', length: pick(active.length) ?? 40, width: pick(active.width) ?? 4 };
    case 'judgment': case 'rift': return { mode: 'target', radius: radius ?? 6 };
    case 'zone': return active.self ? { mode: 'self', radius: radius ?? 2 } : { mode: 'target', radius: radius ?? 1.5 };
    case 'dash': return { mode: 'line', length: pick(active.dist) ?? 6 };
    case 'strike': return { mode: 'line', length: pick(active.range) ?? 4 };
    case 'bolt': case 'arrow_shot': return { mode: 'bolt', length: pick(active.range) ?? 20, radius: radius ?? 0 };
    case 'line': return { mode: 'strip', length: pick(active.length) ?? 10, width: pick(active.width) ?? 2 };
    case 'blade_art': return { mode: 'strip', length: (pick(active.dash) ?? 0) + (pick(active.length) ?? 10), width: pick(active.width) ?? 2 };
    case 'cone': return { mode: 'cone', length: pick(active.range) ?? 8, arc: active.arc ?? 60 };
    case 'meteor': case 'starfall': return { mode: 'target', radius: radius ?? 5 };
    case 'volley': return { mode: 'target', radius: 0 };
    case 'blink': return { mode: 'target', radius: 0, straight: true };
    case 'warp':
    case 'flash_step':
    case 'hero_descent': return { mode: 'target', radius: radius ?? 4 };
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
    // a band of ground (a line skill): a faint fill with bright edges, laid along +x from the caster
    const unitBar = () => flat(new THREE.PlaneGeometry(1, 1)).translate(0.5, 0, 0);
    this.strip = new THREE.Group();
    this.stripFill = new THREE.Mesh(unitBar(), this.soft);
    this.stripEdges = [0, 1, 2].map(() => new THREE.Mesh(unitBar(), this.material));
    this.strip.add(this.stripFill, ...this.stripEdges);
    // a wedge (a cone skill): its fill, its rim and its two sides, rebuilt when its width changes
    this.cone = new THREE.Group();
    this.coneArc = null;
    this.coneFill = new THREE.Mesh(new THREE.BufferGeometry(), this.soft);
    this.coneRim = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.coneSides = [0, 1].map(() => new THREE.Mesh(unitBar(), this.material));
    this.cone.add(this.coneFill, this.coneRim, ...this.coneSides);
    // how far a targeted skill can be thrown: a faint circle round the caster
    this.faint = mat();
    this.faint.opacity = 0.35;
    this.range = new THREE.Mesh(flat(new THREE.RingGeometry(0.985, 1, 96)), this.faint);
    for (const o of [this.reticle, this.area, this.dots, this.strip, this.cone, this.range]) {
      o.renderOrder = 12;
      o.traverse((c) => (c.renderOrder = 12));
      this.group.add(o);
    }
    this.tmp = new THREE.Object3D();
  }

  hide() { this.group.visible = false; }

  // The wedge's geometry, for an arc of this many degrees (it changes only with the skill).
  shapeCone(arc) {
    if (this.coneArc === arc) return;
    this.coneArc = arc;
    const half = (arc * Math.PI) / 360;
    this.coneFill.geometry.dispose();
    this.coneRim.geometry.dispose();
    this.coneFill.geometry = flat(new THREE.CircleGeometry(1, 32, -half, half * 2));
    this.coneRim.geometry = flat(new THREE.RingGeometry(0.96, 1, 32, 1, -half, half * 2));
    // rotation.y turns +x toward (cos, -sin): a side at angle a in the circle is a turn of a
    this.coneSides[0].rotation.y = half;
    this.coneSides[1].rotation.y = -half;
  }

  // from: the caster { x, y, z } (feet). to: { x, y, z } on the ground where it lands. ahead: { x, z }
  // unit vector the way it goes. shape: skillShape(). colour: hex. firstPerson: no path is drawn.
  // reach: how far a targeted skill can be thrown, drawn as a circle round the caster. reachY
  // keeps that circle on the ground when the caster is airborne without moving the flight path.
  show({ from, to, ahead, shape, colour, firstPerson, clock, reach = 0, reachY = from.y }) {
    this.group.visible = true;
    this.material.color.setHex(colour);
    this.soft.color.setHex(colour);
    this.faint.color.setHex(colour);
    this.range.visible = shape.mode === 'target' && reach > 1;
    if (this.range.visible) {
      this.range.position.set(from.x, reachY + 0.05, from.z);
      this.range.scale.setScalar(reach);
    }
    // a band or a wedge lies along the ground from the caster's feet toward the aim
    const turn = Math.atan2(-ahead.z, ahead.x);
    this.strip.visible = shape.mode === 'strip';
    this.cone.visible = shape.mode === 'cone';
    if (this.strip.visible || this.cone.visible) {
      this.reticle.visible = this.area.visible = this.dots.visible = false;
      const o = this.strip.visible ? this.strip : this.cone;
      o.position.set(from.x, from.y + 0.08, from.z);
      o.rotation.y = turn;
      const len = shape.length, edge = 0.09;
      if (this.strip.visible) {
        const w = shape.width;
        this.stripFill.scale.set(len, 1, w);
        this.stripFill.position.set(0, 0, 0);
        const [left, right, end] = this.stripEdges;
        left.scale.set(len, 1, edge);
        left.position.set(0, 0, -w / 2);
        right.scale.set(len, 1, edge);
        right.position.set(0, 0, w / 2);
        end.scale.set(edge, 1, w);
        end.position.set(len - edge, 0, 0);
        end.rotation.y = 0;
      } else {
        this.shapeCone(shape.arc);
        this.coneFill.scale.setScalar(len);
        this.coneRim.scale.setScalar(len);
        for (const s of this.coneSides) s.scale.set(len, 1, edge);
      }
      // the soft fill breathes a little, so it reads as live
      this.soft.opacity = 0.12 + Math.sin(clock * 5) * 0.04;
      return;
    }
    this.soft.opacity = 0.1;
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
