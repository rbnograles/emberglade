// What active skills look like: bolts in flight, rings that spread from a burst, the ground glowing
// where a zone will strike, meteors and stars falling, the ground splitting, fire breathed, a
// blizzard's cloud, pillars of light and the world held still, lightning, and an aura while a buff or
// ward lasts. Everything here only reads the game (game.actives) and its events.
import * as THREE from 'three';
import { NODE, branchOf } from '../game/skilltree.js';
import { METEOR_FALL } from '../game/actives.js';
import { Sparks } from './effects.js';

const LOOKS = {
  fire: 0xff6a1a, meteor: 0xff5a1a, meteor_call: 0xff5a1a, frost: 0x9fe0ff, still: 0xd8d0ff, arrows: 0xf0dca8, arrow: 0xfff0c0,
  stars: 0xfff2a8, phoenix: 0xffa040, lightning: 0xbfe4ff, thunder: 0x6ecbff, decree: 0xf6c8ff,
  arcane: 0xb37aff, haki: 0xd92b4b, crush: 0x7c4dff, quake: 0xc9a06a, blizzard: 0xcfefff, giantbane: 0xffc24a,
  s_slash: 0xf2c94c, ss_nova: 0xff7a3a, sss_judgment: 0xff3a6a,
};
const AURAS = {
  iron_skin: 0xb8c4d0, wind_walk: 0x8fe8ff, unbreakable: 0xffffff, expose_weakness: 0xc890ff, slayers_oath: 0xff5a3a,
  avatar: 0xffd24a, rally: 0x8be06a, bulwark: 0x7fb8ff, phoenix_heart: 0xff9a3a, ex_form: 0xf4d8ff,
  armament_haki: 0x9b2c5e,
};
// a great creature's blows to come (see bossfight.js): a slam round itself, a barrage where the player
// stands, a roar's shockwave
const QUAKE_LOOKS = {
  slam: 0xff4a2a,
  barrage: 0xff9a2a,
  roar: 0xd92b4b,
  charge: 0xff7733,
  line: 0x62d8ff,
  nova: 0xc266ff,
  cataclysm: 0xff2e63,
};
const colourOf = (look, id) => LOOKS[look] ?? LOOKS[id] ?? (NODE[id] ? Number('0x' + branchOf(NODE[id]).colour.slice(1)) : 0xffffff);

const ringGeometry = new THREE.RingGeometry(0.86, 1, 48);
ringGeometry.rotateX(-Math.PI / 2);
const ballGeometry = new THREE.SphereGeometry(0.28, 12, 8);
const dartGeometry = new THREE.BoxGeometry(0.08, 0.08, 1.1);
const glow = (hex, opacity = 0.85) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false });
// shapes for the bigger effects, each made once
const flatGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // a unit square on the ground, centred
const discGeometry = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const shardGeometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); // a block standing on its foot
const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);
const rockGeometry = new THREE.IcosahedronGeometry(1, 0);
const pillarGeometry = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true).translate(0, 0.5, 0);
const domeGeometry = new THREE.SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2);
const puffGeometry = new THREE.SphereGeometry(1, 10, 8);
// stone: lit, flat-faced like the voxel world; ember: how hot it glows from inside
const stoneOf = (hex, ember = 0) => new THREE.MeshLambertMaterial({ color: hex, emissive: ember, emissiveIntensity: ember ? 1 : 0, flatShading: true, transparent: true });
// a dark mark laid on the ground (a crack, a scorch), drawn over it without fighting it for depth
const markOf = (hex, opacity) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false });
const easeOutBack = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

export class SkillFx {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.sparks = new Sparks(scene, 520);
    this.fx = []; // passing effects: { age, life, update(age, dt), dispose() }
    this.rings = []; // spreading rings: { mesh, life, span, size }
    this.bolts = new Map(); // skill shot -> its mesh
    this.marks = new Map(); // zone -> its ring on the ground (and a falling meteor)
    this.quakeMarks = new Map(); // a great creature's slam or roar to come -> { ring, fill } on the ground
    this.flashes = []; // lightning: { line, life }
    this.aura = new THREE.Mesh(ringGeometry, glow(0xffffff, 0.6));
    this.aura.visible = false;
    this.aura.renderOrder = 5;
    scene.add(this.aura);
    this.auraWard = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), glow(0x7fb8ff, 0.16));
    this.auraWard.visible = false;
    scene.add(this.auraWard);
    game.on((type, data) => this.event(type, data));
  }

  y(x, z) { return this.game.ground(x, z); }

  ring(x, z, r, hex, life = 0.45, y = null) {
    const mesh = new THREE.Mesh(ringGeometry, glow(hex));
    mesh.position.set(x, (y ?? this.y(x, z)) + 0.12, z);
    mesh.renderOrder = 5;
    this.scene.add(mesh);
    this.rings.push({ mesh, life, span: life, size: Math.max(0.6, r) });
  }

  // ---- passing effects ----
  mesh(geometry, material) {
    const m = new THREE.Mesh(geometry, material);
    m.renderOrder = 5;
    this.scene.add(m);
    return m;
  }

  drop(meshes, materials) {
    for (const m of meshes) this.scene.remove(m);
    for (const mat of materials) mat.dispose();
  }

  // An effect that lasts `life` seconds: update(age, dt) each frame, then dispose().
  play(life, update, dispose = () => {}) { this.fx.push({ age: 0, life, update, dispose }); }

  // Earthsplitter: a jagged crack runs out from the caster's feet along the line, glowing in its depths,
  // rock heaves up in shards along both lips, dust is thrown up and the ground shakes. It closes again.
  fissure(d) {
    const s = this.sparks, sx = -d.dz, sz = d.dx, segs = Math.max(5, Math.round(d.length / 0.6)), pts = [];
    let off = 0;
    for (let i = 0; i <= segs; i++) {
      off = Math.max(-0.45, Math.min(0.45, off + (Math.random() - 0.5) * 0.6));
      const along = (i / segs) * d.length, sway = i ? off * d.width * 0.45 : 0;
      const x = d.x + d.dx * along + sx * sway, z = d.z + d.dz * along + sz * sway;
      pts.push({ along, x, z, y: this.y(x, z) });
    }
    const dark = markOf(0x140c07, 0.95), seam = glow(0xff8a2a, 0.95), stone = stoneOf(0x8a8073);
    const lips = [], shards = [];
    for (let i = 0; i < segs; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z) + 0.14;
      const crack = this.mesh(flatGeometry, dark), core = this.mesh(flatGeometry, seam);
      for (const m of [crack, core]) {
        m.position.set((a.x + b.x) / 2, Math.max(a.y, b.y) + 0.05, (a.z + b.z) / 2);
        m.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
        m.scale.set(len, 1, 0.001);
      }
      core.position.y += 0.012;
      lips.push({ at: a.along, crack, core, w: (0.75 + Math.random() * 0.55) * Math.min(1.6, d.width / 2) * (i ? 1 : 0.4), t0: -1 });
    }
    for (let k = 1; k < d.length; k += 0.9 + Math.random() * 0.6) {
      const sway = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.45) * d.width * 0.5;
      const x = d.x + d.dx * k + sx * sway, z = d.z + d.dz * k + sz * sway, h = 0.6 + Math.random() * 1.2, base = this.y(x, z);
      const m = this.mesh(shardGeometry, stone);
      m.rotation.set((Math.random() - 0.5) * 0.8, Math.random() * Math.PI, (Math.random() - 0.5) * 0.8);
      m.scale.set(0.45 + Math.random() * 0.45, h, 0.45 + Math.random() * 0.45);
      m.position.set(x, base - h, z);
      shards.push({ m, at: k, h, base, t0: -1 });
    }
    const RUN = 0.42; // seconds for the crack to run its full length
    this.play(2.8, (age) => {
      const front = (age / RUN) * d.length;
      for (const l of lips) {
        if (front < l.at) continue;
        if (l.t0 < 0) {
          l.t0 = age;
          s.one('square', l.crack.position.x, l.crack.position.y + 0.2, l.crack.position.z, 0x8a6a4a, { vx: (Math.random() - 0.5) * 3, vy: 3 + Math.random() * 3, vz: (Math.random() - 0.5) * 3, life: 0.7, size: 0.3, gravity: 12, spin: 6 });
          s.one('swirl', l.crack.position.x, l.crack.position.y + 0.3, l.crack.position.z, 0xb8a890, { vy: 1.2, life: 1.2, size: 0.8, spin: 1 });
        }
        const open = Math.min(1, (age - l.t0) / 0.18), shut = age > 2.1 ? Math.max(0, 1 - (age - 2.1) / 0.6) : 1;
        l.crack.scale.z = Math.max(0.001, l.w * open * shut);
        l.core.scale.z = Math.max(0.001, l.w * 0.4 * open * shut);
      }
      for (const sh of shards) {
        if (front < sh.at) continue;
        if (sh.t0 < 0) {
          sh.t0 = age;
          s.burst(sh.m.position.x, sh.base + 0.3, sh.m.position.z, 0x7a6048, 5, 3.4);
        }
        const rise = easeOutBack(Math.min(1, (age - sh.t0) / 0.22)), sink = age > 2.1 ? Math.min(1, (age - 2.1) / 0.6) : 0;
        sh.m.position.y = sh.base - sh.h + sh.h * 0.85 * rise - sh.h * sink;
      }
      seam.opacity = 0.65 + Math.random() * 0.3;
    }, () => this.drop([...lips.flatMap((l) => [l.crack, l.core]), ...shards.map((sh) => sh.m)], [dark, seam, stone]));
    this.game.emit('tremor', { intensity: 0.45, x: d.x, z: d.z, source: 'skill' });
  }

  // Dragon's Breath: a jet of fire roaring out across the cone for a moment, and the ground left scorched.
  breath(d) {
    const s = this.sparks, half = (d.arc * Math.PI) / 360, base = Math.atan2(d.dz, d.dx), fire = d.look !== 'frost';
    const hues = fire ? [0xfff2a0, 0xffc040, 0xff8a1a, 0xff4a10] : [0xffffff, 0xdff6ff, 0x9fe0ff, 0x6ec0ff];
    const scorch = markOf(fire ? 0x1c120c : 0xe6f8ff, 0), marks = [];
    for (let i = 0; i < 7; i++) {
      const a = base + (Math.random() * 2 - 1) * half * 0.85, r = d.range * (0.3 + Math.random() * 0.65);
      const x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r, m = this.mesh(discGeometry, scorch);
      m.position.set(x, this.y(x, z) + 0.05, z);
      m.scale.setScalar(0.5 + Math.random() * 0.9);
      marks.push(m);
    }
    const BLOW = 0.6;
    this.play(3.4, (age, dt) => {
      const p = this.game.player, mouth = (p.y ?? this.y(p.x, p.z)) + 1.3;
      if (age < BLOW) {
        for (let i = Math.ceil(dt * 280); i > 0; i--) {
          const a = base + (Math.random() * 2 - 1) * half, v = d.range * (2.1 + Math.random() * 1.3);
          s.one(Math.random() < 0.75 ? 'swirl' : 'square', p.x + Math.cos(base) * 0.6, mouth, p.z + Math.sin(base) * 0.6, hues[(Math.random() * hues.length) | 0],
            { vx: Math.cos(a) * v, vy: (Math.random() - 0.35) * 1.6, vz: Math.sin(a) * v, life: 0.3 + Math.random() * 0.16, size: 0.4 + Math.random() * 0.5, spin: 9 });
        }
      }
      scorch.opacity = Math.min(0.6, age * 2) * (age > 2.4 ? Math.max(0, 1 - (age - 2.4)) : 1);
      if (fire && age > 0.3 && age < 2.4 && Math.random() < dt * 14) {
        const m = marks[(Math.random() * marks.length) | 0];
        s.one('swirl', m.position.x, m.position.y + 0.2, m.position.z, 0x5a4a44, { vy: 1.1, life: 1.1, size: 0.6, spin: 1 });
      }
    }, () => this.drop(marks, [scorch]));
  }

  // A meteor lands: a flash, shockwaves, rock flung out, fire, a smoking crater, and for a big one the
  // ground shakes. r: how far the blast reaches.
  impact(x, z, r) {
    const s = this.sparks, y = this.y(x, z), big = r >= 5;
    this.ring(x, z, r, 0xff7a2a, 0.45);
    this.ring(x, z, r * 1.35, 0x5a4636, 0.7);
    if (big) this.ring(x, z, r * 1.8, 0xffd24a, 0.9);
    s.burst(x, y + 0.6, z, 0xffa040, Math.min(30, 10 + r * 3), 3 + r);
    for (let i = 0; i < (big ? 12 : 5); i++) s.one('swirl', x + (Math.random() - 0.5) * r, y + 0.4, z + (Math.random() - 0.5) * r, 0x5a4a44, { vy: 1.5 + Math.random() * 2.5, life: 1.6, size: 0.9 + Math.random() * 0.8, spin: 1 });
    const flash = glow(0xffd28a, 0.9), crater = markOf(0x1a110b, 0.75), stone = stoneOf(0x4a3a2e, 0x3a1004);
    const light = this.mesh(discGeometry, flash), pit = this.mesh(discGeometry, crater);
    light.position.set(x, y + 0.15, z);
    pit.position.set(x, y + 0.05, z);
    pit.scale.setScalar(r * 0.55);
    const chunks = Array.from({ length: big ? 14 : 6 }, () => {
      const m = this.mesh(cubeGeometry, stone), a = Math.random() * Math.PI * 2, f = (2 + Math.random() * 4) * (big ? 1.4 : 1);
      m.scale.setScalar(0.18 + Math.random() * (big ? 0.4 : 0.22));
      m.position.set(x, y + 0.4, z);
      return { m, vx: Math.cos(a) * f, vy: 4 + Math.random() * (big ? 7 : 4), vz: Math.sin(a) * f, spin: (Math.random() - 0.5) * 12 };
    });
    this.play(big ? 4 : 2.4, (age, dt) => {
      light.scale.setScalar(r * (0.6 + age * 3));
      flash.opacity = Math.max(0, 0.9 - age * 3);
      crater.opacity = 0.75 * Math.min(1, Math.max(0, (big ? 4 : 2.4) - age));
      for (const c of chunks) {
        if (c.m.position.y < y - 0.6) continue;
        c.vy -= 16 * dt;
        c.m.position.x += c.vx * dt;
        c.m.position.y += c.vy * dt;
        c.m.position.z += c.vz * dt;
        c.m.rotation.x += c.spin * dt;
        c.m.rotation.z += c.spin * dt;
        if (c.m.position.y < y + 0.1 && c.vy < 0) c.vy = c.vx = c.vz = c.spin = 0; // it comes to rest
      }
      if (age > 1.6) stone.opacity = Math.max(0, 1 - (age - 1.6) / 0.8);
      if (age < 2 && Math.random() < dt * (big ? 10 : 4)) s.one('swirl', x + (Math.random() - 0.5) * r * 0.6, y + 0.3, z + (Math.random() - 0.5) * r * 0.6, 0x4a403a, { vy: 1.4, life: 1.4, size: 0.7, spin: 1 });
    }, () => this.drop([light, pit, ...chunks.map((c) => c.m)], [flash, crater, stone]));
    if (big) this.game.emit('tremor', { intensity: Math.min(1, r / 8), x, z, source: 'skill' });
  }

  // A gust of the blizzard: snow and ice thrown up here and there, no ring.
  frostPuff(x, z, r) {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      this.sparks.one(i % 2 ? 'swirl' : 'square', px, this.y(px, pz) + 0.4, pz, i % 3 ? 0xffffff : 0xbfe8ff, { vx: 2.5, vy: 1.2, life: 0.7, size: 0.35, spin: 4 });
    }
  }

  // The Decree of ending: a golden circle of runes spreads from the caster to its full reach, and a pillar
  // of light comes down on every creature it strikes.
  decree(d) {
    const gold = glow(0xffe08a, 0.9), beam = glow(0xfff2c8, 0.55), py = this.y(d.x, d.z);
    const rim = this.mesh(ringGeometry, gold), inner = this.mesh(ringGeometry, gold);
    const spokes = Array.from({ length: 12 }, (_, i) => {
      const m = this.mesh(flatGeometry, gold);
      m.userData.a = (i / 12) * Math.PI * 2;
      return m;
    });
    for (const m of [rim, inner]) m.position.set(d.x, py + 0.15, d.z);
    const pillars = d.at.slice(0, 30).map((b) => {
      const m = this.mesh(pillarGeometry, beam);
      m.position.set(b.x, (b.y ?? this.y(b.x, b.z)) - 0.2, b.z);
      m.scale.set(0.9, 40, 0.9);
      this.sparks.burst(b.x, (b.y ?? 0) + 1, b.z, 0xffe08a, 10, 4);
      return m;
    });
    this.play(1.8, (age) => {
      const k = Math.min(1, age / 0.55), r = d.r * (0.2 + 0.8 * (1 - (1 - k) ** 3)), fade = age > 1.1 ? Math.max(0, 1 - (age - 1.1) / 0.7) : 1;
      rim.scale.setScalar(r);
      inner.scale.setScalar(r * 0.62);
      inner.rotation.y = -age * 0.8;
      spokes.forEach((m) => {
        const a = m.userData.a + age * 0.5;
        m.position.set(d.x + Math.cos(a) * r * 0.81, py + 0.15, d.z + Math.sin(a) * r * 0.81);
        m.rotation.y = -a;
        m.scale.set(r * 0.36, 1, 0.12);
      });
      gold.opacity = 0.9 * fade;
      beam.opacity = 0.6 * Math.max(0, 1 - age / 1.2);
      for (const m of pillars) m.scale.x = m.scale.z = 0.9 + age * 0.6;
    }, () => this.drop([rim, inner, ...spokes, ...pillars], [gold, beam]));
  }

  // The world stands still (and Stillness): a pale dome spreads over everything in reach, a clock face
  // turns on the ground, and over every creature held, a slow mote hangs.
  stillness(d) {
    const tint = glow(0xd8d0ff, 0.16), edge = glow(0xd8d0ff, 0.8), py = this.y(d.x, d.z);
    tint.side = THREE.DoubleSide;
    const dome = this.mesh(domeGeometry, tint), face = this.mesh(ringGeometry, edge);
    dome.position.set(d.x, py, d.z);
    face.position.set(d.x, py + 0.12, d.z);
    const ticks = Array.from({ length: 12 }, (_, i) => {
      const m = this.mesh(flatGeometry, edge);
      m.userData.a = (i / 12) * Math.PI * 2;
      return m;
    });
    const held = d.at.slice(0, 40);
    this.play(2.6, (age, dt) => {
      const k = Math.min(1, age / 0.7), r = d.r * (1 - (1 - k) ** 3), fade = age > 1.8 ? Math.max(0, 1 - (age - 1.8) / 0.8) : 1;
      dome.scale.set(r, r * 0.45, r);
      face.scale.setScalar(Math.max(0.5, r * 0.25));
      tint.opacity = 0.16 * fade;
      edge.opacity = 0.8 * fade;
      ticks.forEach((m) => {
        const a = m.userData.a;
        m.position.set(d.x + Math.cos(a) * r * 0.22, py + 0.12, d.z + Math.sin(a) * r * 0.22);
        m.rotation.y = -a;
        m.scale.set(Math.max(0.3, r * 0.05), 1, 0.12);
      });
      for (const b of held) if (Math.random() < dt * 3) this.sparks.one('swirl', b.x, (b.y ?? 0) + (b.h ?? 1) + 0.6, b.z, 0xd8d0ff, { vy: 0.15, life: 1.4, size: 0.45, spin: 0.5 });
    }, () => this.drop([dome, face, ...ticks], [tint, edge]));
  }

  // Sovereign form: a column of light comes down on the caster and lifts away again.
  ascend() {
    const p = this.game.player, y = p.y ?? this.y(p.x, p.z), beam = glow(0xf4d8ff, 0.7);
    const column = this.mesh(pillarGeometry, beam);
    column.position.set(p.x, y - 0.2, p.z);
    column.scale.set(1.4, 30, 1.4);
    this.ring(p.x, p.z, 5, 0xf4d8ff, 0.6, y);
    this.ring(p.x, p.z, 8, 0xffe08a, 0.8, y);
    this.sparks.rise(p.x, y + 0.2, p.z, 0xffe08a, 26, 1.4, 4);
    this.play(1.2, (age) => {
      column.position.set(this.game.player.x, y - 0.2, this.game.player.z);
      column.scale.x = column.scale.z = 1.4 * (1 - age / 1.2) + 0.1;
      beam.opacity = 0.7 * (1 - age / 1.2);
    }, () => this.drop([column], [beam]));
  }

  // What a zone shows while it lasts: always a ring on the ground; for a great meteor, the burning rock,
  // its glow, a ring closing on where it lands and its shadow; for Meteor Call, a vortex overhead and
  // the meteors falling out of it; for a blizzard, its cloud and the frost beneath.
  markZone(zone, hex) {
    const m = { ring: this.mesh(ringGeometry, glow(hex, 0.5)), meshes: [], materials: [] };
    m.meshes.push(m.ring);
    m.materials.push(m.ring.material);
    const keep = (mesh) => (m.meshes.push(mesh), m.materials.push(mesh.material), mesh);
    if (zone.look === 'meteor') {
      // the rock is as big as the blast it makes: a rod's is small, Meteor Fall's is colossal
      m.rock = keep(this.mesh(rockGeometry, stoneOf(0x4a3428, 0x8a2a08)));
      m.rock.scale.setScalar(Math.max(0.6, zone.r / 3.2));
      m.halo = keep(this.mesh(puffGeometry, glow(0xff7a2a, 0.35)));
      m.countdown = keep(this.mesh(ringGeometry, glow(0xffd24a, 0.85)));
      m.shadow = keep(this.mesh(discGeometry, markOf(0x140c07, 0)));
      m.wait = zone.wait;
    } else if (zone.look === 'meteor_call') {
      m.falling = new Map();
      m.stone = stoneOf(0x4a3428, 0x8a2a08);
      m.materials.push(m.stone);
      m.vortex = keep(this.mesh(ringGeometry, glow(0x8a1a10, 0.7)));
      const inner = this.mesh(ringGeometry, glow(0x2a0a08, 0.8));
      inner.scale.setScalar(0.55);
      m.vortex.add(inner);
      m.materials.push(inner.material);
    } else if (zone.look === 'blizzard') {
      const cloudStuff = stoneOf(0xdfe6ee);
      cloudStuff.opacity = 0.88;
      m.cloud = new THREE.Group();
      for (let i = 0; i < 9; i++) {
        const puff = new THREE.Mesh(puffGeometry, cloudStuff), a = (i / 9) * Math.PI * 2, r = i ? 2.6 + Math.random() * 1.6 : 0;
        puff.position.set(Math.cos(a) * r, (Math.random() - 0.5) * 0.8, Math.sin(a) * r);
        puff.scale.set(2 + Math.random(), 1 + Math.random() * 0.5, 2 + Math.random());
        m.cloud.add(puff);
      }
      this.scene.add(m.cloud);
      m.meshes.push(m.cloud);
      m.materials.push(cloudStuff);
      m.frost = keep(this.mesh(discGeometry, glow(0xe6f8ff, 0.22)));
    }
    this.marks.set(zone, m);
    return m;
  }

  event(type, d) {
    const g = this.game, p = g.player, s = this.sparks;
    if (type === 'quake') {
      // a great creature's slam, charge, nova, cataclysm, barrage or roar lands: the ground bursts across the ring
      const hex = d.color ?? QUAKE_LOOKS[d.look] ?? QUAKE_LOOKS.slam;
      this.ring(d.x, d.z, d.r, hex, 0.5, d.y);
      if (d.innerR > 0) this.ring(d.x, d.z, d.innerR, 0x9ef0ff, 0.45, d.y);
      this.ring(d.x, d.z, d.r * 1.25, 0x5a4636, 0.75, d.y);
      s.burst(d.x, d.y + 0.5, d.z, hex, Math.min(40, 12 + d.r * 2), 3 + d.r * 0.6);
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2, r = (d.innerR ?? 0) + Math.random() * Math.max(0.5, d.r - (d.innerR ?? 0));
        s.one('swirl', d.x + Math.cos(a) * r, d.y + 0.3, d.z + Math.sin(a) * r, 0x6a5a4c, { vy: 1.5 + Math.random() * 2, life: 1.2, size: 0.8 + Math.random() * 0.6, spin: 1 });
      }
      return;
    }
    if (type === 'bossrally') {
      // it reaches a gate: a red flare round it, and embers thrown up as it gathers itself
      const y = d.y ?? this.y(d.x, d.z);
      this.ring(d.x, d.z, 3, QUAKE_LOOKS.roar, 0.6, y);
      s.burst(d.x, y + 1.5, d.z, d.last ? 0xffd24a : QUAKE_LOOKS.roar, 30, 4.5);
      return;
    }
    if (type === 'skill') {
      const hex = colourOf(d.look, d.id), y = (p.y ?? this.y(p.x, p.z));
      if (d.kind === 'burst') {
        this.ring(p.x, p.z, d.r, hex, 0.5, y);
        if (d.look === 'haki') {
          this.ring(p.x, p.z, d.r * 0.65, 0x2a0814, 0.4, y);
          this.ring(p.x, p.z, d.r * 1.1, 0xffd24a, 0.35, y);
        }
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2;
          s.one(i % 2 ? 'swirl' : 'square', p.x + Math.cos(a) * 0.6, y + 0.5, p.z + Math.sin(a) * 0.6, hex, { vx: Math.cos(a) * d.r * 2.4, vy: 1.2, vz: Math.sin(a) * d.r * 2.4, life: 0.45, size: 0.3, spin: 6 });
        }
      } else if (d.kind === 'heal' || d.kind === 'phoenix') s.rise(p.x, y + 0.1, p.z, hex, 24, 0.9, 3);
      else if (d.kind === 'buff' || d.kind === 'ward') {
        s.rise(p.x, y + 0.1, p.z, AURAS[d.id] ?? hex, 18, 1.1, 2.6);
        this.ring(p.x, p.z, 1.6, AURAS[d.id] ?? hex, 0.5, y);
        if (d.id === 'ex_form') this.ascend();
      } else if (d.kind === 'dash' || d.kind === 'blink') s.burst(p.x, y + 0.8, p.z, hex, 14, 2.6);
      else if (d.kind === 'mark') s.burst(d.tx, this.y(d.tx, d.tz) + 1.5, d.tz, 0xff5a3a, 12, 1.8);
      else if (d.kind === 'strike') {
        const tx = p.x + (d.tx - p.x) * 0.25, tz = p.z + (d.tz - p.z) * 0.25;
        s.burst(tx, y + 1, tz, hex ?? 0xffe08a, 26, 5);
        this.ring(tx, tz, 2.2, hex ?? 0xffe08a, 0.35, y);
      }
    } else if (type === 'soarimpact') {
      // Soaring takeoff boost or sky-dive slam: twin expanding shockwave rings, earth/fire sparks, and swirling dust.
      const y = d.y ?? this.y(d.x, d.z);
      const hex = d.wet ? 0x52e3ff : d.fire ? 0xff9234 : 0xffe08a;
      const outerHex = d.wet ? 0xb8f4ff : d.fire ? 0xffd24a : 0x8f6e52;
      this.ring(d.x, d.z, d.radius ?? 3, hex, 0.45, y);
      this.ring(d.x, d.z, (d.radius ?? 3) * 1.35, outerHex, 0.65, y);
      s.burst(d.x, y + 0.35, d.z, hex, d.phase === 'land' ? 32 : 22, (d.radius ?? 3) * 1.45);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = (d.radius ?? 3) * 0.65;
        s.one('swirl', d.x + Math.cos(a) * r, y + 0.2, d.z + Math.sin(a) * r, outerHex, {
          vx: Math.cos(a) * 2.4, vy: 1.4 + Math.random() * 1.6, vz: Math.sin(a) * 2.4,
          life: 0.75, size: 0.55 + Math.random() * 0.35, spin: 4,
        });
      }
      return;
    } else if (type === 'skillburst') {
      // a meteor's landing and a blizzard's gusts have looks of their own; the rest, a ring and sparks
      if (d.look === 'meteor') return void this.impact(d.x, d.z, d.r);
      if (d.look === 'blizzard') return void this.frostPuff(d.x, d.z, d.r);
      const hex = colourOf(d.look), y = this.y(d.x, d.z);
      this.ring(d.x, d.z, d.r, hex, 0.4);
      s.burst(d.x, y + 0.5, d.z, hex, Math.min(28, 8 + d.r * 4), 2 + d.r);
    } else if (type === 'skillstruck') {
      if (d.look === 'decree') this.decree(d);
      else if (d.look === 'still') this.stillness(d);
    } else if (type === 'skillline') this.fissure(d);
    else if (type === 'skillcone') this.breath(d);
    else if (type === 'lightning') {
      const pts = d.path.map((q, i) => new THREE.Vector3(q.x, Number.isFinite(q.y) ? q.y : this.y(q.x, q.z) + (i ? 1 : 1.4), q.z));
      // a jagged line between each pair of points
      const jag = [];
      for (let i = 0; i < pts.length - 1; i++) {
        for (let k = 0; k < 4; k++) {
          const t = k / 4, v = pts[i].clone().lerp(pts[i + 1], t);
          if (k) v.add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6));
          jag.push(v);
        }
      }
      jag.push(pts[pts.length - 1]);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(jag), new THREE.LineBasicMaterial({ color: LOOKS.lightning, transparent: true, fog: false }));
      line.renderOrder = 6;
      this.scene.add(line);
      this.flashes.push({ line, life: 0.3 });
      for (const q of pts.slice(1)) s.burst(q.x, q.y, q.z, LOOKS.lightning, 6, 2);
    } else if (type === 'dodge') s.burst(p.x, (p.y ?? 0) + 1, p.z, 0xffffff, 6, 1.6);
    else if (type === 'hit' && data_crit(d)) s.burst(d.at.x, d.at.y, d.at.z, 0xffd24a, 10, 3.2);
  }

  update(dt, clock) {
    const g = this.game, act = g.actives, p = g.player;
    this.sparks.update(dt);
    for (const f of [...this.fx]) {
      f.age += dt;
      if (f.age < f.life) f.update(f.age, dt);
      else {
        f.dispose();
        this.fx.splice(this.fx.indexOf(f), 1);
      }
    }
    for (const r of [...this.rings]) {
      r.life -= dt;
      const k = 1 - r.life / r.span;
      r.mesh.scale.setScalar(r.size * (0.25 + 0.75 * k));
      r.mesh.material.opacity = 0.85 * (1 - k);
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.material.dispose();
        this.rings.splice(this.rings.indexOf(r), 1);
      }
    }
    for (const f of [...this.flashes]) {
      f.life -= dt;
      f.line.material.opacity = Math.max(0, f.life / 0.3) * (0.6 + Math.random() * 0.4);
      if (f.life <= 0) {
        this.scene.remove(f.line);
        f.line.geometry.dispose();
        f.line.material.dispose();
        this.flashes.splice(this.flashes.indexOf(f), 1);
      }
    }
    // bolts in flight
    for (const [shot, mesh] of this.bolts) if (!act.shots.includes(shot)) {
      this.scene.remove(mesh);
      mesh.material.dispose();
      this.bolts.delete(shot);
    }
    for (const shot of act.shots) {
      let mesh = this.bolts.get(shot);
      const hex = colourOf(shot.look, shot.id);
      if (!mesh) {
        mesh = new THREE.Mesh(shot.look === 'arrow' ? dartGeometry : ballGeometry, glow(hex, 0.95));
        mesh.renderOrder = 6;
        this.scene.add(mesh);
        this.bolts.set(shot, mesh);
      }
      mesh.position.set(shot.x, shot.y, shot.z);
      mesh.rotation.y = Math.atan2(shot.vx, shot.vz);
      if (shot.look !== 'arrow') mesh.scale.setScalar(1 + Math.sin(clock * 30) * 0.15);
      this.sparks.one('swirl', shot.x, shot.y, shot.z, hex, { vy: 0.4, life: 0.35, size: 0.26, spin: 4 });
    }
    // zones: a ring where they strike, and what falls into them
    for (const [zone, m] of this.marks) if (!act.zones.includes(zone)) {
      this.drop([...m.meshes, ...(m.falling?.values() ?? [])], m.materials);
      this.marks.delete(zone);
    }
    for (const zone of act.zones) {
      const hex = colourOf(zone.look, zone.id);
      let m = this.marks.get(zone);
      if (!m) m = this.markZone(zone, hex);
      const y = zone.self ? (p.y ?? this.y(p.x, p.z)) : this.y(zone.x, zone.z);
      m.ring.position.set(zone.x, y + 0.12, zone.z);
      const visR = zone.look === 'haki' ? Math.min(zone.r, 18) : zone.r;
      m.ring.scale.setScalar(visR * (0.94 + Math.sin(clock * 6) * 0.06));
      m.ring.material.opacity = 0.35 + Math.sin(clock * 8) * 0.15;
      if (m.rock) {
        // one great burning rock, coming down slowly, while a ring closes on where it will land
        const h = Math.max(0, zone.wait) * 22, size = m.rock.scale.x;
        m.rock.position.set(zone.x + h * 0.45, y + size + h, zone.z + h * 0.2);
        m.rock.rotation.x += dt * 2.2;
        m.rock.rotation.y += dt * 1.4;
        m.halo.position.copy(m.rock.position);
        m.halo.scale.setScalar(size * (1.35 + Math.sin(clock * 20) * 0.08));
        const left = Math.min(1, Math.max(0, zone.wait) / (m.wait || 1));
        m.countdown.position.set(zone.x, y + 0.14, zone.z);
        m.countdown.scale.setScalar(Math.max(0.3, zone.r * left));
        m.shadow.position.set(zone.x, y + 0.06, zone.z);
        m.shadow.scale.setScalar(zone.r * (1 - left * 0.7));
        m.shadow.material.opacity = 0.45 * (1 - left * 0.6);
        for (let i = 0; i < 3; i++) {
          const k = Math.random();
          this.sparks.one('swirl', m.rock.position.x + size * 0.6 * k, m.rock.position.y + size * 0.9 * k, m.rock.position.z + size * 0.2 * k, i ? 0xff9a3a : 0xffe08a, { vx: 2, vy: 3, life: 0.5, size: size * 0.9, spin: 3 });
        }
        if (Math.random() < 0.5) this.sparks.one('swirl', m.rock.position.x + size, m.rock.position.y + size * 1.4, m.rock.position.z, 0x4a403a, { vx: 1.5, vy: 2, life: 1.2, size: size * 1.2, spin: 1 });
      }
      if (m.falling) {
        // Meteor Call: a dark vortex turns overhead, and each meteor is seen streaking down to its mark
        m.vortex.position.set(zone.x, y + 15, zone.z);
        m.vortex.rotation.y = clock * 1.6;
        m.vortex.scale.setScalar(zone.r * 0.9);
        const live = new Set(zone.falling ?? []);
        for (const [strike, rock] of m.falling) if (!live.has(strike)) {
          this.scene.remove(rock);
          m.falling.delete(strike);
        }
        for (const strike of live) {
          let rock = m.falling.get(strike);
          if (!rock) {
            rock = this.mesh(rockGeometry, m.stone);
            rock.scale.setScalar(0.45 + Math.random() * 0.2);
            m.falling.set(strike, rock);
          }
          const k = Math.max(0, strike.t / METEOR_FALL), gy = this.y(strike.x, strike.z);
          rock.position.set(strike.x + 9 * k, gy + 0.4 + 15 * k, strike.z + 3 * k);
          rock.rotation.x += dt * 6;
          this.sparks.one('swirl', rock.position.x, rock.position.y, rock.position.z, Math.random() < 0.5 ? 0xffc040 : 0xff6a1a, { vx: 3, vy: 4, life: 0.3, size: 0.55, spin: 5 });
        }
      }
      if (m.cloud) {
        // the blizzard's cloud hangs overhead and the frost spreads on the ground beneath it
        m.cloud.position.set(zone.x, y + 7, zone.z);
        m.cloud.rotation.y = clock * 0.4;
        m.cloud.scale.setScalar(zone.r / 6);
        m.frost.position.set(zone.x, y + 0.07, zone.z);
        m.frost.scale.setScalar(zone.r * Math.min(1, (m.age = (m.age ?? 0) + dt) * 2));
      }
      if (zone.look === 'arrows' && Math.random() < 0.8) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
        this.sparks.one('square', zone.x + Math.cos(a) * r, y + 5, zone.z + Math.sin(a) * r, hex, { vy: -18, life: 0.28, size: 0.12 });
      }
      if (zone.look === 'stars' && Math.random() < 0.6) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
        this.sparks.one('swirl', zone.x + Math.cos(a) * r, y + 9, zone.z + Math.sin(a) * r, hex, { vy: -22, life: 0.4, size: 0.45, spin: 8 });
      }
      if (zone.look === 'blizzard') {
        // snow driven slantwise by the wind, under the cloud
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
          this.sparks.one('square', zone.x + Math.cos(a) * r - 3, y + 6.5, zone.z + Math.sin(a) * r, Math.random() < 0.3 ? 0x9fe0ff : 0xffffff, { vx: 5 + Math.random() * 2, vy: -6.5, life: 0.95, size: 0.14 + Math.random() * 0.08, spin: 6 });
        }
      }
      if (zone.look === 'thunder' && Math.random() < 0.5) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
        this.sparks.one('square', zone.x + Math.cos(a) * r, y + 0.4, zone.z + Math.sin(a) * r, 0x6ecbff, { vy: 2.5, life: 0.25, size: 0.2 });
      }
      if (zone.look === 'haki' && Math.random() < 0.75) {
        const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 4;
        this.sparks.one('swirl', zone.x + Math.cos(a) * r, y + 0.6, zone.z + Math.sin(a) * r, Math.random() < 0.3 ? 0xffd24a : 0xd92b4b, { vx: Math.cos(a) * 6, vy: 1.5, vz: Math.sin(a) * 6, life: 0.4, size: 0.35, spin: 8 });
      }
      if (zone.look === 'sss_judgment' && Math.random() < 0.65) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
        this.sparks.one('swirl', zone.x + Math.cos(a) * r, y + 12, zone.z + Math.sin(a) * r, 0xff3a6a, { vy: -24, life: 0.4, size: 0.5, spin: 10 });
      }
    }
    // A great creature's telegraphed boss skills (slam, charge/line, donut nova, cataclysm, roar):
    // draws an outer danger ring (plus an inner safe-zone ring when `q.innerR > 0`) and a filling disc.
    const quakes = g.quakes ?? [];
    for (const [q, m] of this.quakeMarks) if (!quakes.includes(q)) {
      const meshes = m.inner ? [m.ring, m.fill, m.inner] : [m.ring, m.fill];
      const mats = meshes.map((o) => o.material);
      this.drop(meshes, mats);
      this.quakeMarks.delete(q);
    }
    for (const q of quakes) {
      let m = this.quakeMarks.get(q);
      if (!m) {
        const hex = q.color ?? QUAKE_LOOKS[q.look] ?? QUAKE_LOOKS.slam;
        m = { ring: this.mesh(ringGeometry, glow(hex, 0.9)), fill: this.mesh(discGeometry, glow(hex, 0.2)), inner: null };
        m.ring.material.depthTest = false;
        m.ring.renderOrder = 7;
        if (q.innerR > 0) {
          m.inner = this.mesh(ringGeometry, glow(0x9ef0ff, 0.85));
          m.inner.material.depthTest = false;
          m.inner.renderOrder = 8;
        }
        this.quakeMarks.set(q, m);
      }
      const k = 1 - Math.max(0, q.wait) / (q.span || 1);
      m.ring.position.set(q.x, q.y + 0.16, q.z);
      m.ring.scale.setScalar(q.r);
      m.ring.material.opacity = 0.55 + 0.4 * Math.abs(Math.sin(clock * (7 + k * 16)));
      m.fill.position.set(q.x, q.y + 0.12, q.z);
      const innerR = q.innerR ?? 0;
      m.fill.scale.setScalar(Math.max(0.05, innerR + (q.r - innerR) * k));
      m.fill.material.opacity = 0.16 + 0.3 * k;
      if (m.inner) {
        m.inner.position.set(q.x, q.y + 0.18, q.z);
        m.inner.scale.setScalar(innerR);
        m.inner.material.opacity = 0.65 + 0.25 * Math.abs(Math.sin(clock * 6));
      }
    }
    // an aura round the character while a buff or ward lasts
    const buff = act.buffs[act.buffs.length - 1], py = p.y ?? this.y(p.x, p.z);
    const auraHex = buff ? AURAS[buff.id] : act.phoenix ? AURAS.phoenix_heart : null;
    this.aura.visible = !!auraHex;
    if (auraHex) {
      this.aura.material.color.setHex(auraHex);
      this.aura.position.set(p.x, py + 0.1, p.z);
      this.aura.scale.setScalar(1.1 + Math.sin(clock * 5) * 0.08);
      this.aura.rotation.y = clock;
      if (Math.random() < dt * 14) this.sparks.mote(p.x, py + 0.2, p.z, auraHex, 0.6);
    } else {
      const presence = this.game.fear?.auraVisual?.();
      if (presence?.active && Math.random() < dt * 7 * (presence.intensity ?? 0.8)) {
        this.sparks.mote(p.x, py + 0.22, p.z, Math.random() < 0.5 ? presence.color : presence.accent, 0.55);
      }
    }
    this.auraWard.visible = !!act.ward;
    if (act.ward) this.auraWard.position.set(p.x, py + 1, p.z), this.auraWard.scale.setScalar(1.3);
    if (act.dash) this.sparks.one('swirl', p.x, py + 0.8, p.z, 0xffffff, { life: 0.3, size: 0.35, spin: 3 });
  }
}

const data_crit = (d) => !!d?.crit && !!d.at;
