// Hero Descent's own effects (see Actives.cast_hero_descent and PlayerModel.poseHeroDive):
//  - while the giant hero hangs above the aim, a blazing aura: a pulsing halo, flame spikes flaring out
//    round the body, tilted rings spinning about it, lightning crackling off it, shockwaves pulsing
//    out, embers streaming away, and a beam of light locked on the impact zone below;
//  - when the slam lands in water, the sea splits: two walls of water heave up and slide apart, leaving
//    a trench of wet seabed between them, a geyser bursts from the middle and the spray rains down, then
//    the walls crash back together.
// Everything here only reads the game (game.actives.descent, game.gen) and its 'herodescent' event.
import * as THREE from 'three';

const GOLD = 0xffd24a, CRIMSON = 0xff3a2a, WHITE = 0xfff6d8, EMBER = 0xff8a1a;
const SEA = 0x2a86d0, SEA_DEEP = 0x1a5a9a, FOAM = 0xeaf8ff, SEABED = 0x6e5f42, SEABED_WET = 0x4f4430;

const additive = (hex, opacity) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const easeBack = (k) => { const t = Math.min(1, Math.max(0, k)) - 1; return 1 + 2.2 * t ** 3 + 1.2 * t ** 2; };

const haloGeometry = new THREE.SphereGeometry(1, 24, 16);
const ringGeometry = new THREE.RingGeometry(0.9, 1, 64);
const flatRingGeometry = new THREE.RingGeometry(0.82, 1, 64).rotateX(-Math.PI / 2);
const discGeometry = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
const beamGeometry = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0);
const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);
// one flame spike: a long thin triangle lying flat, from the centre out along +x
const spikeGeometry = new THREE.BufferGeometry();
spikeGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.5, 0, 0, 0.5, 1, 0, 0], 3));
const SPIKES = 18, BOLTS = 5, BOLT_STEPS = 7, EMBERS = 70, SPRAY = 140, MARKS = 24;
const pinGeometry = new THREE.OctahedronGeometry(1, 0).scale(0.7, 1.3, 0.7);
const markRingGeometry = new THREE.RingGeometry(0.62, 1, 40).rotateX(-Math.PI / 2);

export class HeroDescentFx {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.time = 0;
    this.buildAura();
    this.buildBeam();
    this.buildMarks();
    this.cubes = Array.from({ length: EMBERS + SPRAY }, () => {
      const mesh = new THREE.Mesh(cubeGeometry, new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, depthWrite: false, fog: false }));
      mesh.visible = false;
      mesh.renderOrder = 7;
      scene.add(mesh);
      return { mesh, life: 0, span: 1, v: new THREE.Vector3(), gravity: 0, size: 1, fade: true };
    });
    this.nextCube = 0;
    this.splits = []; // seas parted by a landing, still under way
    this.wetAtPlunge = null; // whether the impact zone was water as the plunge began (the crater then fills it in)
    game.on((type, d) => { if (type === 'herodescent') this.landed(d); });
  }

  // Creatures inside the range, marked so they show from high above: a red ring round each and a
  // diamond bobbing over it, larger for a great creature.
  buildMarks() {
    this.marks = Array.from({ length: MARKS }, () => {
      const group = new THREE.Group();
      const ring = new THREE.Mesh(markRingGeometry, new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.95, fog: false }));
      const fill = new THREE.Mesh(discGeometry, new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.22, fog: false }));
      const pin = new THREE.Mesh(pinGeometry, new THREE.MeshBasicMaterial({ color: 0xff2a3a, fog: false }));
      const pinRim = new THREE.Mesh(pinGeometry, new THREE.MeshBasicMaterial({ color: 0x3a0008, side: THREE.BackSide, fog: false }));
      pinRim.scale.setScalar(1.25);
      pin.add(pinRim);
      group.add(ring, fill, pin);
      // drawn over everything (the giant, its aura), so no creature in reach is ever hidden
      for (const o of [ring, fill, pin, pinRim]) {
        o.renderOrder = o === pinRim ? 8 : 9; // the dark rim first, the pin over it
        o.material.depthTest = false;
      }
      group.visible = false;
      group.userData = { ring, fill, pin };
      this.scene.add(group);
      return group;
    });
  }

  updateMarks(t, d, p, k) {
    const reach = (d.range ?? 120) * 1.1;
    let n = 0;
    for (const e of this.game.enemies ?? []) {
      if (n >= MARKS) break;
      if (!(e.hp > 0) || !Number.isFinite(e.x) || Math.hypot(e.x - p.x, e.z - p.z) > reach) continue;
      const m = this.marks[n++], { ring, fill, pin } = m.userData, big = e.great || e.boss || e.mythic;
      const size = (big ? 16 : 9) * (0.6 + 0.4 * k), y = Number.isFinite(e.y) ? e.y : this.game.standY(e.x, e.z);
      m.visible = true;
      m.position.set(e.x, y + 0.3, e.z);
      ring.scale.setScalar(size * (1 + Math.sin(t * 6 + n) * 0.08));
      fill.scale.setScalar(size * 0.95);
      pin.position.y = size * 1.2 + Math.sin(t * 4 + n) * size * 0.12;
      pin.scale.setScalar(size * 0.42);
      pin.rotation.y = t * 2;
    }
    for (let i = n; i < MARKS; i++) this.marks[i].visible = false;
  }

  // The aura, built at life size round a hero 1.9 tall and scaled with the giant.
  buildAura() {
    const g = (this.auraGroup = new THREE.Group());
    g.visible = false;
    this.halo = new THREE.Mesh(haloGeometry, additive(GOLD, 0.05));
    this.core = new THREE.Mesh(haloGeometry, additive(WHITE, 0.06));
    this.core.scale.setScalar(0.42);
    g.add(this.halo, this.core);
    this.spikes = Array.from({ length: SPIKES }, (_, i) => {
      const mesh = new THREE.Mesh(spikeGeometry, additive(i % 3 === 0 ? WHITE : i % 2 ? CRIMSON : GOLD, 0.4));
      mesh.userData.angle = (i / SPIKES) * Math.PI * 2;
      mesh.userData.seed = Math.random() * 10;
      g.add(mesh);
      return mesh;
    });
    this.rings = [[GOLD, 0.62, 2.4], [CRIMSON, 0.76, -1.8], [WHITE, 0.92, 3.1]].map(([hex, r, spin], i) => {
      const mesh = new THREE.Mesh(ringGeometry, additive(hex, 0.5));
      mesh.scale.setScalar(r);
      mesh.userData = { spin, tilt: 0.5 + i * 0.35, phase: i * 2.1 };
      g.add(mesh);
      return mesh;
    });
    this.pulses = Array.from({ length: 4 }, () => {
      const mesh = new THREE.Mesh(flatRingGeometry, additive(GOLD, 0));
      mesh.userData.age = 9;
      g.add(mesh);
      return mesh;
    });
    this.pulseTimer = 0;
    this.bolts = Array.from({ length: BOLTS }, () => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(BOLT_STEPS * 3), 3));
      const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: WHITE, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      line.userData.timer = 0;
      g.add(line);
      return line;
    });
    for (const o of g.children) o.renderOrder = 7;
    this.scene.add(g);
  }

  // A beam of light from the hero to the impact zone, and a burning ring where it will land.
  buildBeam() {
    this.beam = new THREE.Group();
    this.beam.visible = false;
    this.beamCore = new THREE.Mesh(beamGeometry, additive(WHITE, 0.55));
    this.beamGlow = new THREE.Mesh(beamGeometry, additive(GOLD, 0.2));
    this.beam.add(this.beamCore, this.beamGlow);
    this.lockRing = new THREE.Mesh(flatRingGeometry, additive(CRIMSON, 0.75));
    this.lockInner = new THREE.Mesh(flatRingGeometry, additive(GOLD, 0.8));
    this.lockGlow = new THREE.Mesh(discGeometry, additive(EMBER, 0.18));
    this.lock = new THREE.Group();
    this.lock.visible = false;
    this.lock.add(this.lockRing, this.lockInner, this.lockGlow);
    // how far the slam can reach: a bright ring round the spot under the hero, so the whole choice shows
    this.range = new THREE.Group();
    this.range.visible = false;
    // solid, not additive, with a dark rim either side, so it reads over bright sand and sea alike
    const solid = (hex, opacity) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.968, 1, 160).rotateX(-Math.PI / 2), solid(GOLD, 0.9));
    this.rangeEdge = new THREE.Mesh(new THREE.RingGeometry(0.958, 1.01, 160).rotateX(-Math.PI / 2), solid(0x3a1a06, 0.5));
    this.rangeEdge.position.y = -0.05;
    this.rangeSweep = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 96, 1, 0, Math.PI / 3).rotateX(-Math.PI / 2), additive(WHITE, 0.35));
    this.range.add(this.rangeRing, this.rangeEdge, this.rangeSweep);
    for (const o of this.range.children) o.renderOrder = 7;
    this.scene.add(this.range);
    for (const o of [this.beamCore, this.beamGlow, this.lockRing, this.lockInner, this.lockGlow]) o.renderOrder = 7;
    this.scene.add(this.beam, this.lock);
  }

  cube(x, y, z, hex, { vx = 0, vy = 0, vz = 0, life = 1, size = 1, gravity = 0, spray = false } = {}) {
    // embers take the first slots, spray the rest, so a big splash never steals the aura's embers
    const base = spray ? EMBERS : 0, span = spray ? SPRAY : EMBERS;
    const slot = base + (this.nextCube++ % span);
    const it = this.cubes[slot];
    it.mesh.material.color.setHex(hex);
    it.mesh.material.opacity = 1;
    it.mesh.position.set(x, y, z);
    it.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    it.mesh.scale.setScalar(size);
    it.mesh.visible = true;
    it.v.set(vx, vy, vz);
    it.life = it.span = life;
    it.size = size;
    it.gravity = gravity;
  }

  /**
   * Advances the aura, the beam and any parting seas.
   *
   * @param {number} dt - Frame delta time in seconds.
   * @param {{ frame: THREE.Object3D, group: THREE.Object3D, heroGrow?: number }} model - The player's figure.
   */
  update(dt, model) {
    this.time += dt;
    const t = this.time, d = this.game.actives?.descent, p = this.game.player;
    // how far the hero has grown into the giant: the aura grows and fades with it
    const scale = model?.frame?.scale?.y ?? 1, grow = model?.heroGrow ?? 1;
    const k = d ? Math.min(1, Math.max(0, (grow - 1) / 6)) : 0;
    const shown = !!d && k > 0.02;
    this.auraGroup.visible = shown;
    this.beam.visible = this.lock.visible = this.range.visible = shown && d.phase !== 'plunge';
    if (shown && d.phase !== 'plunge') this.updateMarks(t, d, p, k);
    else if (this.marks[0].visible || this.marks.some((m) => m.visible)) for (const m of this.marks) m.visible = false;
    // read the water where it will land before the crater fills it in
    if (d?.phase === 'plunge' && this.wetAtPlunge?.d !== d) this.wetAtPlunge = { d, ...this.wetness(d.tx, d.tz, d.radius ?? 12) };
    if (shown) this.updateAura(dt, t, d, p, model, scale, k);
    for (const it of this.cubes) {
      if (it.life <= 0) continue;
      it.life -= dt;
      if (it.life <= 0) { it.mesh.visible = false; continue; }
      it.v.y -= it.gravity * dt;
      it.mesh.position.addScaledVector(it.v, dt);
      it.mesh.rotation.x += dt * 4;
      it.mesh.rotation.y += dt * 3;
      const life = it.life / it.span;
      it.mesh.material.opacity = Math.min(1, life * 2);
      it.mesh.scale.setScalar(it.size * (0.4 + 0.6 * life));
    }
    for (let i = this.splits.length - 1; i >= 0; i--) {
      const s = this.splits[i];
      s.age += dt;
      if (s.age >= s.life) {
        this.scene.remove(s.group);
        s.dispose();
        this.splits.splice(i, 1);
      } else s.update(s.age, dt);
    }
  }

  updateAura(dt, t, d, p, model, scale, k) {
    // the giant's middle: the figure pivots there (see PlayerModel.poseHeroDive)
    const cy = model.group.position.y;
    this.auraGroup.position.set(p.x, cy, p.z);
    const s = scale * k * (d.phase === 'plunge' ? 0.8 : 1);
    this.auraGroup.scale.setScalar(s);
    const beat = 1 + Math.sin(t * 9) * 0.06 + Math.sin(t * 23) * 0.03;
    this.halo.scale.setScalar(0.55 * beat);
    this.halo.material.opacity = 0.04 + Math.sin(t * 6) * 0.02;
    this.core.material.opacity = 0.05 + Math.sin(t * 13) * 0.02;
    // flame spikes flare out round the body, each flickering on its own
    for (const m of this.spikes) {
      const { angle, seed } = m.userData, a = angle + t * 0.6;
      const len = 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(t * 11 + seed * 3)) + 0.18 * Math.sin(t * 27 + seed);
      m.position.set(Math.cos(a) * 0.4, Math.sin(t * 5 + seed) * 0.08, Math.sin(a) * 0.4);
      m.rotation.set(0, -a, 0);
      m.scale.set(len, 1, 0.1 + 0.05 * Math.sin(t * 17 + seed));
      m.material.opacity = 0.25 + 0.25 * Math.abs(Math.sin(t * 8 + seed));
    }
    // tilted rings spinning round the hero, their tilt rolling
    for (const r of this.rings) {
      const u = r.userData;
      r.rotation.set(Math.PI / 2 + Math.sin(t * 1.3 + u.phase) * u.tilt, t * u.spin, Math.cos(t * 1.1 + u.phase) * u.tilt);
      r.material.opacity = 0.35 + 0.2 * Math.sin(t * 7 + u.phase);
    }
    // a shockwave pulses out every half second
    this.pulseTimer -= dt;
    if (this.pulseTimer <= 0) {
      this.pulseTimer = 0.45;
      const free = this.pulses.find((m) => m.userData.age >= 0.75) ?? this.pulses[0];
      free.userData.age = 0;
      free.material.color.setHex(Math.random() < 0.5 ? GOLD : CRIMSON);
    }
    for (const m of this.pulses) {
      m.userData.age += dt;
      const a = m.userData.age / 0.75;
      m.visible = a < 1;
      m.scale.setScalar(0.45 + ease(a) * 0.85);
      m.material.opacity = 0.45 * (1 - a);
    }
    // lightning crackling off the body, redrawn in fits and starts
    for (const bolt of this.bolts) {
      bolt.userData.timer -= dt;
      if (bolt.userData.timer > 0) continue;
      bolt.userData.timer = 0.05 + Math.random() * 0.12;
      bolt.visible = Math.random() < 0.7;
      const pos = bolt.geometry.getAttribute('position'), a = Math.random() * Math.PI * 2, reach = 0.6 + Math.random() * 0.7;
      for (let i = 0; i < BOLT_STEPS; i++) {
        const f = i / (BOLT_STEPS - 1), r = 0.3 + f * reach, jag = i && i < BOLT_STEPS - 1 ? 0.12 : 0;
        pos.setXYZ(i, Math.cos(a) * r + (Math.random() - 0.5) * jag, (Math.random() - 0.5) * jag, Math.sin(a) * r + (Math.random() - 0.5) * jag);
      }
      pos.needsUpdate = true;
      bolt.material.color.setHex(Math.random() < 0.6 ? WHITE : GOLD);
    }
    // embers stream away from the body
    if (d.phase !== 'plunge') {
      for (let n = Math.floor(dt * 60 + Math.random()); n > 0; n--) {
        const a = Math.random() * Math.PI * 2, r = 0.4 * scale, out = (2 + Math.random() * 3) * scale * 0.25;
        this.cube(p.x + Math.cos(a) * r, this.auraGroup.position.y + (Math.random() - 0.3) * scale * 0.4, p.z + Math.sin(a) * r,
          [GOLD, CRIMSON, WHITE, EMBER][(Math.random() * 4) | 0],
          { vx: Math.cos(a) * out, vy: (1 + Math.random() * 2) * scale * 0.2, vz: Math.sin(a) * out, life: 0.6 + Math.random() * 0.5, size: scale * (0.03 + Math.random() * 0.03) });
      }
    }
    // the beam locked on the impact zone, and the zone burning below
    if (d.phase !== 'plunge' && Number.isFinite(d.tx)) {
      const ty = d.ty ?? this.game.standY(d.tx, d.tz), from = new THREE.Vector3(p.x, cy, p.z), to = new THREE.Vector3(d.tx, ty, d.tz);
      const len = from.distanceTo(to);
      this.beam.position.copy(to);
      this.beam.quaternion.setFromUnitVectors(UP, from.sub(to).normalize());
      const w = 1 + Math.sin(t * 15) * 0.25;
      this.beamCore.scale.set(0.9 * w * k, len, 0.9 * w * k);
      this.beamGlow.scale.set(3.2 * w * k, len, 3.2 * w * k);
      this.beamCore.material.opacity = 0.4 + 0.2 * Math.sin(t * 21);
      const r = d.radius ?? 12;
      this.lock.position.set(d.tx, ty + 0.3, d.tz);
      this.lockRing.scale.setScalar(r * (1 + Math.sin(t * 6) * 0.04));
      this.lockRing.rotation.y = t * 1.5;
      this.lockInner.scale.setScalar(r * (0.25 + 0.75 * ((t * 1.4) % 1)));
      this.lockInner.material.opacity = 0.8 * (1 - ((t * 1.4) % 1));
      this.lockGlow.scale.setScalar(r * 0.9);
      const reach = d.range ?? 120;
      this.range.position.set(p.x, this.game.standY(p.x, p.z) + 0.4, p.z);
      this.range.scale.setScalar(reach * (0.9 + 0.1 * k));
      this.rangeRing.material.opacity = (0.6 + 0.25 * Math.sin(t * 5)) * k;
      this.rangeEdge.material.opacity = 0.5 * k;
      this.rangeSweep.rotation.y = -t * 1.2;
      this.rangeSweep.material.opacity = 0.3 * k;
    }
  }

  // The slam has landed: if it came down in water, part the sea.
  landed(d) {
    const r = d.radius ?? 12;
    if (!this.game.gen?.tile) return;
    // the crater has already been dug by now, so go by the water seen as the plunge began
    const seen = this.wetAtPlunge && Math.hypot(this.wetAtPlunge.x - d.x, this.wetAtPlunge.z - d.z) < 1 ? this.wetAtPlunge : this.wetness(d.x, d.z, r);
    this.wetAtPlunge = null;
    if (seen.wet) this.splits.push(this.partSea(d.x, seen.surface, d.z, r));
  }

  // Is the spot water: the tile itself, or most of the ground round it? And where is its surface?
  wetness(x, z, r) {
    const g = this.game;
    let wet = 0, n = 0, surface = -Infinity;
    for (let a = 0; a < 8; a++) {
      for (const f of [0.3, 0.6]) {
        n++;
        const t = g.gen.tile(Math.floor(x + Math.cos(a * 0.785) * r * f), Math.floor(z + Math.sin(a * 0.785) * r * f));
        if (t.water) { wet++; surface = Math.max(surface, t.h); }
      }
    }
    const centre = g.gen.tile(Math.floor(x), Math.floor(z));
    if (centre.water) surface = centre.h;
    return { x, z, wet: centre.water || wet >= n * 0.5, surface: Number.isFinite(surface) ? surface : g.waterAt(x, z) };
  }

  /**
   * Two walls of water heave up either side of the impact and slide apart along the line the camera
   * looks, a trench of wet seabed between them, then crash back together.
   */
  partSea(x, y, z, r) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    // the trench runs away from the camera (up the screen), so the walls stand left and right
    const fwd = new THREE.Vector3();
    (this.camera ?? null)?.getWorldDirection(fwd);
    group.rotation.y = Math.atan2(fwd.x || 0, fwd.z || 1);
    this.scene.add(group);
    const length = r * 3.4, height = Math.max(8, r * 0.75), gap = r * 0.55, seg = 2;
    const mats = [];
    const lambert = (hex, opacity) => {
      const m = new THREE.MeshLambertMaterial({ color: hex, transparent: true, opacity, flatShading: true });
      mats.push(m);
      return m;
    };
    const seaMat = lambert(SEA, 0.86), deepMat = lambert(SEA_DEEP, 0.9), foamMat = lambert(FOAM, 0.95);
    const bedMat = lambert(SEABED, 1), wetMat = lambert(SEABED_WET, 1);
    // the seabed laid bare between the walls (drawn just over the water so it hides it)
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1, 0.2, length * 0.92), bedMat);
    bed.position.y = 0.12;
    group.add(bed);
    const puddles = Array.from({ length: 10 }, () => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.5 + Math.random() * 2, 0.22, 1.5 + Math.random() * 3), wetMat);
      m.userData.u = Math.random() - 0.5;
      m.userData.v = (Math.random() - 0.5) * length * 0.85;
      group.add(m);
      return m;
    });
    // each wall: blocks of water side by side, their tops jagged and heaving, a foam crest on each
    const walls = [-1, 1].map((side) => {
      const wall = new THREE.Group();
      const columns = [];
      for (let i = 0; i * seg < length; i++) {
        const v = -length / 2 + seg * (i + 0.5), u = Math.abs(v) / (length / 2);
        const body = new THREE.Mesh(cubeGeometry, i % 3 ? seaMat : deepMat);
        const crest = new THREE.Mesh(cubeGeometry, foamMat);
        body.userData = { v, profile: (1 - u * u) * (0.75 + Math.random() * 0.35), seed: Math.random() * 6 };
        wall.add(body, crest);
        columns.push([body, crest]);
      }
      group.add(wall);
      return { wall, side, columns };
    });
    const geyser = new THREE.Mesh(beamGeometry, additive(0xd8f2ff, 0.5));
    const ringA = new THREE.Mesh(flatRingGeometry, additive(FOAM, 0.8));
    const ringB = new THREE.Mesh(flatRingGeometry, additive(0x8fd8ff, 0.6));
    for (const m of [geyser, ringA, ringB]) { m.renderOrder = 7; group.add(m); }
    const toWorld = (u, h, v) => new THREE.Vector3(u, h, v).applyEuler(group.rotation).add(group.position);
    let crashed = false;
    const fx = this;
    // the first burst of spray
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, f = 6 + Math.random() * 14;
      fx.cube(x, y + 1, z, Math.random() < 0.6 ? FOAM : 0x8fd8ff, { vx: Math.cos(a) * f, vy: 14 + Math.random() * 22, vz: Math.sin(a) * f, life: 1.2 + Math.random() * 0.8, size: 0.6 + Math.random() * 0.9, gravity: 28, spray: true });
    }
    const OPEN = 0.45, HOLD = 2.1, CLOSE = 0.75, LIFE = HOLD + CLOSE + 0.9;
    return {
      group, age: 0, life: LIFE,
      update(age, dt) {
        const open = easeBack(age / OPEN), close = age > HOLD ? ease((age - HOLD) / CLOSE) : 0;
        const spread = gap * open * (1 - close), rise = height * Math.min(1, open) * (1 - close);
        bed.visible = spread > 1;
        bed.scale.x = Math.max(0.01, spread * 2 - 2);
        for (const m of puddles) {
          m.visible = bed.visible;
          m.position.set(m.userData.u * Math.max(0, spread * 2 - 3), 0.14, m.userData.v);
        }
        for (const { side, columns } of walls) {
          for (const [body, crest] of columns) {
            const { v, profile, seed } = body.userData;
            const h = Math.max(0.05, rise * profile * (1 + Math.sin(age * 5 + seed + v * 0.3) * 0.08));
            body.position.set(side * (spread + 1.5), h / 2, v);
            body.scale.set(3, h, seg * 1.02);
            crest.position.set(side * (spread + 1.4), h + 0.35, v);
            crest.scale.set(3.4, 0.7, seg * 1.04);
            crest.visible = h > 0.6;
            // foam blown off the crests
            if (h > 2 && Math.random() < dt * 1.5) {
              const at = toWorld(side * (spread + 1.5), h + 0.5, v);
              fx.cube(at.x, at.y, at.z, FOAM, { vx: (Math.random() - 0.5) * 4, vy: 3 + Math.random() * 4, vz: (Math.random() - 0.5) * 4, life: 0.8, size: 0.35 + Math.random() * 0.3, gravity: 16, spray: true });
            }
          }
        }
        // a geyser out of the middle, and rings racing over the water
        const gk = Math.min(1, age / 0.3) * (1 - ease((age - 0.4) / 1.2));
        geyser.visible = gk > 0.01;
        geyser.scale.set(2.2 * gk + 0.4, Math.max(0.01, 34 * gk), 2.2 * gk + 0.4);
        geyser.material.opacity = 0.55 * gk;
        const ra = Math.min(1, age / 1.4), rb = Math.min(1, Math.max(0, age - 0.25) / 1.6);
        ringA.scale.setScalar(r * (0.6 + ra * 2.6));
        ringA.material.opacity = 0.8 * (1 - ra);
        ringB.scale.setScalar(r * (0.4 + rb * 3.2));
        ringB.material.opacity = 0.6 * (1 - rb);
        ringA.position.y = ringB.position.y = 0.2;
        // the walls meet again with a crash of spray down the whole trench
        if (!crashed && close >= 0.95) {
          crashed = true;
          for (let i = 0; i < 60; i++) {
            const at = toWorld((Math.random() - 0.5) * 3, 1, (Math.random() - 0.5) * length * 0.9);
            fx.cube(at.x, at.y, at.z, Math.random() < 0.7 ? FOAM : 0x8fd8ff, { vx: (Math.random() - 0.5) * 8, vy: 10 + Math.random() * 14, vz: (Math.random() - 0.5) * 8, life: 1 + Math.random() * 0.6, size: 0.5 + Math.random() * 0.7, gravity: 26, spray: true });
          }
          fx.game.emit?.('tremor', { source: 'sea_split', x, z, intensity: 0.35 });
        }
        if (age > HOLD + CLOSE) {
          const f = 1 - (age - HOLD - CLOSE) / 0.9;
          for (const m of mats) m.opacity = Math.min(m.opacity, Math.max(0, f));
        }
      },
      dispose() {
        group.traverse((o) => { if (o.geometry && o.geometry !== cubeGeometry && o.geometry !== beamGeometry && o.geometry !== flatRingGeometry) o.geometry.dispose(); });
        for (const m of mats) m.dispose();
        geyser.material.dispose();
        ringA.material.dispose();
        ringB.material.dispose();
      },
    };
  }
}

const UP = new THREE.Vector3(0, 1, 0);
