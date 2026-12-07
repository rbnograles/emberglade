import * as THREE from 'three';
import { Vox } from '../engine/voxel.js';
import { toGeometry } from './chunks.js';
import { singleArrow } from '../equipment/bowmodels.js';

// A castle's defences, drawn: the weapon on each tower top (game.defences), turning to face what it
// has in its sights, and the arrows and cannon balls in flight (game.bolts; the towers' ballista bolts
// are drawn with the creatures' shots in characters.js). A ballista's arms snap forward as it looses
// and are wound back while it reloads; a cannon's barrel kicks back and runs out again.

const S = 1 / 16; // the voxel size of the weapons: sixteen to a tile
const LIFT = 32; // parts are sculpted this high off the ground, so none loses its underside (Vox.build leaves y = 0 open)
const OAK = 0x8a5a34, DARK = 0x5c3a22, GROOVE = 0xc98f5a, IRON = 0x4a5058, BLACK = 0x1c1e22;
const UP = new THREE.Vector3(0, 1, 0), FORWARD = new THREE.Vector3(0, 0, 1);
const ARM = 13.5; // a ballista arm's length, in voxels

// One moving part, sculpted around its pivot at (0, 0, 0).
class Part {
  constructor() { this.v = new Vox(); }
  box(x0, y0, z0, x1, y1, z1, c) {
    this.v.box(x0, y0 + LIFT, z0, x1, y1 + LIFT, z1, c);
    return this;
  }
  set(x, y, z, c) {
    this.v.set(x, y + LIFT, z, c);
    return this;
  }
  geometry() { return toGeometry(this.v.build(S, { center: false, jitter: 0.04 })).translate(0, -LIFT * S, 0); }
}

// A round wheel standing on its edge across x (x0..x1), centred at (cy, cz).
function wheel(p, x0, x1, cy, cz, r) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) {
    const d = Math.hypot(y + 0.5 - cy, z + 0.5 - cz);
    if (d <= r) p.box(x0, y, z, x1, y, z, d > r - 1 ? IRON : DARK);
  }
}

function ballistaParts() {
  // the turntable and the two cheeks that hold the head
  const yoke = new Part().box(-4, 0, -4, 3, 0, 3, DARK).box(-4, 1, -1, -3, 5, 0, OAK).box(2, 1, -1, 3, 5, 0, OAK).box(-4, 5, -1, 3, 5, 0, IRON);
  // the head, pitched on the cheeks: a long stock with a groove, the bow block at the front, the winch at the back
  const head = new Part().box(-1, -2, -10, 0, 0, 12, OAK).box(-1, 1, -10, 0, 1, 12, GROOVE)
    .box(-3, -2, 9, 2, 2, 12, DARK).box(-3, -2, 10, 2, 2, 10, IRON)
    .box(-4, -2, -10, 3, -1, -9, DARK).box(-5, -3, -10, -5, 0, -9, IRON).box(4, -3, -10, 4, 0, -9, IRON).set(0, -3, -6, IRON);
  // the arms reach out from the bow block, pivoting at their roots; the left one is the right one turned round
  const arm = (side) => {
    const p = new Part();
    for (let x = 0; x <= 12; x++) {
      const thick = x < 4 ? 1 : 0;
      const [a, b] = side > 0 ? [x, x] : [-x - 1, -x - 1];
      p.box(a, -1, -1, b, thick, 0, x === 12 ? IRON : DARK);
    }
    return p.geometry();
  };
  // the bolt it has ready, lying in the groove
  const bolt = new Part().box(0, 2, -6, 0, 2, 13, 0xe8d9b0).box(0, 2, 14, 0, 2, 15, IRON).set(-1, 2, -6, 0xd9432f).set(1, 2, -6, 0xd9432f);
  return { yoke: yoke.geometry(), head: head.geometry(), right: arm(1), left: arm(-1), bolt: bolt.geometry() };
}

function cannonParts() {
  // the carriage: two stepped cheeks on a bed, an axle at each end and four iron-shod wheels
  const carriage = new Part().box(-5, 0, -7, -4, 3, 0, DARK).box(-5, 0, 1, -4, 5, 8, DARK).box(3, 0, -7, 4, 3, 0, DARK).box(3, 0, 1, 4, 5, 8, DARK)
    .box(-3, 1, -7, 2, 2, 8, OAK).box(-7, 1, 5, 6, 2, 6, IRON).box(-7, 1, -5, 6, 2, -4, IRON);
  wheel(carriage, -8, -7, 2.5, 5.5, 3);
  wheel(carriage, 6, 7, 2.5, 5.5, 3);
  wheel(carriage, -8, -7, 2, -4.5, 2.5);
  wheel(carriage, 6, 7, 2, -4.5, 2.5);
  // the barrel, round in section and tapering to a swelled muzzle, with its trunnions and the knob at the breech
  const barrel = new Part();
  for (let z = -8; z <= 13; z++) {
    const ring = z === -2 || z === 4;
    const r = (z >= 11 ? 2.9 : 3.1 - (z + 8) * 0.045) + (ring ? 0.4 : 0);
    for (let y = -4; y <= 3; y++) for (let x = -4; x <= 3; x++) {
      const d = Math.hypot(x + 0.5, y + 0.5);
      if (d > r) continue;
      const bore = z === 13 && d <= 1.3;
      barrel.set(x, y, z, bore ? BLACK : ring ? 0x5d646e : y >= r - 1.6 ? 0x4b525b : 0x3b4047);
    }
  }
  barrel.box(-5, -1, 1, 4, 0, 2, IRON).box(-1, -1, -10, 0, 0, -9, IRON);
  return { carriage: carriage.geometry(), barrel: barrel.geometry() };
}

export class Defences {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.stringMaterial = new THREE.MeshBasicMaterial({ color: 0xe8dcc0 });
    this.ballista = ballistaParts();
    this.cannon = cannonParts();
    this.string = new THREE.BoxGeometry(0.025, 0.025, 1).translate(0, 0, 0.5);
    this.shown = new Map(); // tower key -> what is drawn for its weapon
    // shots in flight
    const arrow = toGeometry(singleArrow('arrow'));
    arrow.computeBoundingBox();
    this.arrowShape = arrow.translate(0, -arrow.boundingBox.max.y, 0); // its tip at the origin, pointing up
    this.ballShape = toGeometry(new Vox().blob(0, 3, 0, 3, 3, 3, 0x2b2e33, 0.1, 5).build(S)).translate(0, -3 * S, 0);
    this.arrows = [];
    this.balls = [];
    this.tip = new THREE.Vector3();
    this.nock = new THREE.Vector3();
  }

  mesh(geometry, parent, material = this.material) {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  add(w) {
    const root = new THREE.Group(), entry = { root, kind: w.kind };
    if (w.kind === 'cannon') {
      entry.carriage = this.mesh(this.cannon.carriage, root);
      entry.barrel = this.mesh(this.cannon.barrel, root);
      entry.barrel.position.set(0, 6.5 * S, 2 * S);
    } else {
      this.mesh(this.ballista.yoke, root);
      const head = (entry.head = new THREE.Group());
      head.position.set(0, 6 * S, 0);
      root.add(head);
      this.mesh(this.ballista.head, head);
      entry.right = this.mesh(this.ballista.right, head);
      entry.left = this.mesh(this.ballista.left, head);
      entry.right.position.set(3 * S, 0, 11 * S);
      entry.left.position.set(-3 * S, 0, 11 * S);
      entry.bolt = this.mesh(this.ballista.bolt, head);
      entry.strings = [this.mesh(this.string, head, this.stringMaterial), this.mesh(this.string, head, this.stringMaterial)];
    }
    this.scene.add(root);
    this.shown.set(w.key, entry);
    return entry;
  }

  // A ballista's arms, string and ready bolt for how far it is wound (0: just loosed, 1: ready).
  wind(entry, draw) {
    const sweep = 0.08 + 0.42 * draw;
    entry.right.rotation.y = sweep;
    entry.left.rotation.y = -sweep;
    entry.bolt.visible = draw >= 0.999;
    const tipX = (3 + ARM * Math.cos(sweep)) * S, tipZ = (11 - ARM * Math.sin(sweep)) * S;
    this.nock.set(0, 0.5 * S, tipZ + (-6 * S - tipZ) * draw);
    entry.strings.forEach((m, i) => {
      this.tip.set(i ? -tipX : tipX, -0.5 * S, tipZ);
      const span = this.tip.distanceTo(this.nock);
      m.position.copy(this.tip);
      m.scale.set(1, 1, Math.max(0.01, span));
      m.quaternion.setFromUnitVectors(FORWARD, this.nock.clone().sub(this.tip).normalize());
    });
  }

  update(dt, clock) {
    const g = this.game, seen = new Set();
    for (const w of g.defences?.values() ?? []) {
      seen.add(w.key);
      const entry = this.shown.get(w.key) ?? this.add(w);
      entry.root.visible = !w.ruined; // a broken tower has lost its weapon
      if (w.ruined) continue;
      entry.root.position.set(w.x, w.y, w.z);
      entry.root.rotation.y = w.yaw;
      const reload = w.kind === 'cannon' ? 4 : 1.5, t = w.shot;
      if (w.kind === 'cannon') {
        // the barrel kicks back as it fires and is run out again while it is reloaded
        const kick = !Number.isFinite(t) ? 0 : t < 0.05 ? t / 0.05 : Math.max(0, 1 - (t - 0.05) / (reload * 0.4)) ** 2;
        entry.barrel.position.z = 2 * S - kick * 0.24;
        entry.carriage.position.z = -kick * 0.06;
        entry.barrel.rotation.x = Math.max(-0.3, Math.min(0.5, w.pitch));
      } else {
        entry.head.rotation.x = Math.max(-0.35, Math.min(0.6, w.pitch));
        const draw = !Number.isFinite(t) ? 1 : t < 0.1 ? 1 - t / 0.1 : Math.min(1, (t - 0.1) / (reload * 0.75));
        this.wind(entry, draw);
      }
    }
    for (const [key, entry] of this.shown) {
      if (seen.has(key)) continue;
      this.scene.remove(entry.root);
      this.shown.delete(key);
    }
    this.flying(clock);
  }

  // The archers' arrows and the cannon balls in the air.
  flying(clock) {
    const shots = this.game.bolts ?? [];
    let arrows = 0, balls = 0;
    const take = (pool, shape, n) => {
      let m = pool[n];
      if (!m) {
        m = new THREE.Mesh(shape, this.material);
        this.scene.add(m);
        pool.push(m);
      }
      m.visible = true;
      return m;
    };
    for (const b of shots) {
      if (b.kind === 'arrow') {
        const m = take(this.arrows, this.arrowShape, arrows++);
        m.position.set(b.x, b.y + (b.lift ?? 0), b.z);
        this.tip.set(b.vx, b.vy ?? 0, b.vz);
        if (this.tip.lengthSq() > 0) m.quaternion.setFromUnitVectors(UP, this.tip.normalize());
      } else if (b.kind === 'ball') {
        const m = take(this.balls, this.ballShape, balls++);
        m.position.set(b.x, b.y + (b.lift ?? 0), b.z);
        m.rotation.set(clock * 7, clock * 5, 0);
      }
    }
    for (let i = arrows; i < this.arrows.length; i++) this.arrows[i].visible = false;
    for (let i = balls; i < this.balls.length; i++) this.balls[i].visible = false;
  }
}
