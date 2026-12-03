// What active skills look like: bolts in flight, rings that spread from a burst, the ground glowing
// where a zone will strike, meteors and stars falling, the ground splitting, fire breathed, a
// blizzard's cloud, pillars of light and the world held still, lightning, and an aura while a buff or
// ward lasts. Everything here only reads the game (game.actives) and its events.
import * as THREE from 'three';
import { NODE, branchOf } from '../game/skilltree.js';
import { METEOR_FALL } from '../game/actives.js';
import { Sparks } from './effects.js';
import { hakiPalette } from '../game/haki.js';

import { weaponClassOf } from '../game/weapons.js';

const LOOKS = {
  fire: 0xff6a1a, meteor: 0xff5a1a, meteor_call: 0xff5a1a, frost: 0x9fe0ff, still: 0xd8d0ff, arrows: 0xf0dca8, arrow: 0xfff0c0,
  stars: 0xfff2a8, phoenix: 0xffa040, lightning: 0xbfe4ff, thunder: 0x6ecbff, decree: 0xf6c8ff,
  arcane: 0xb37aff, void: 0x9b4dff, wail: 0x6ee7ff, solar: 0xffb833,
  haki: 0xd92b4b, haki_obs: 0x52e3ff, crush: 0x7c4dff, quake: 0xc9a06a, blizzard: 0xcfefff, giantbane: 0xffc24a,
  space: 0x8a5cff, blackhole: 0xffae42, nature: 0x66c978,
  s_slash: 0xf2c94c, hero_descent: 0xffb347, flash_step: 0xff4d6d, dim_cleave: 0xb83aff, divine: 0xff2d3a,
  ss_nova: 0xff7a3a, sss_judgment: 0xff3a6a,
};
const AURAS = {
  iron_skin: 0xb8c4d0, wind_walk: 0x8fe8ff, unbreakable: 0xffffff, expose_weakness: 0xc890ff, slayers_oath: 0xff5a3a,
  avatar: 0xffd24a, rally: 0x8be06a, bulwark: 0x7fb8ff, phoenix_heart: 0xff9a3a, ex_form: 0xf4d8ff,
  armament_haki: 0x9b2c5e, observation_haki: 0x52e3ff,
};
// Signature color palettes for high-tier melee and ranged weapons so every tier feels unmistakable.
const MELEE_FX_THEMES = {
  cataclysm_greatsword: { primary: 0xff4a1a, accent: 0xffd24a, double: true, quake: true, scale: 1.45 },
  titan_crusher: { primary: 0xffa033, accent: 0xfff0a8, double: true, quake: true, scale: 1.5 },
  titan_eclipse_edge: { primary: 0xff2e63, accent: 0xb83aff, double: true, quake: true, scale: 1.45 },
  ex_blade: { primary: 0xf6c8ff, accent: 0xffd24a, double: true, scale: 1.4 },
  abyss_reaper: { primary: 0x9b4dff, accent: 0x26083b, double: true, scale: 1.35 },
  dawnbreaker_blade: { primary: 0xffc83a, accent: 0xff6a1a, double: true, scale: 1.35 },
  sss_greatsword: { primary: 0xd92b4b, accent: 0x8a3aff, double: true, scale: 1.3 },
  forgemaster_maul: { primary: 0xff8a2a, accent: 0xffe08a, quake: true, scale: 1.28 },
  obsidian_cleaver: { primary: 0xa855f7, accent: 0xff5a3a, scale: 1.22 },
  sealbreaker_lance: { primary: 0xffe08a, accent: 0x7fe9f5, scale: 1.25 },
  ss_glaive: { primary: 0x62d8ff, accent: 0xffffff, scale: 1.2 },
  vanguard_banner_spear: { primary: 0xf2c94c, accent: 0xff6a4a, scale: 1.18 },
  beastbane_cleaver: { primary: 0xff6a3a, accent: 0xffe08a, scale: 1.15 },
  sunforged_claymore: { primary: 0xffd24a, accent: 0xfff6c8, scale: 1.15 },
  volcanic_greataxe: { primary: 0xff5a1a, accent: 0xffb347, scale: 1.18 },
  gilded_executioner: { primary: 0xf2c94c, accent: 0xff9a3a, scale: 1.15 },
  s_halberd: { primary: 0x7fe9f5, accent: 0xf2c94c, scale: 1.15 },
  tidal_trident: { primary: 0x38bdf8, accent: 0xc8f6ff, scale: 1.12 },
  frostbite_halberd: { primary: 0x9fe0ff, accent: 0xffffff, scale: 1.12 },
  harvest_scythe: { primary: 0x8be06a, accent: 0xffe08a, scale: 1.12 },
  starmetal_sword: { primary: 0xa87dff, accent: 0xe6d8ff, scale: 1.08 },
  a_runeblade: { primary: 0x7dd3fc, accent: 0xc084fc, scale: 1.08 },
  diamond_sword: { primary: 0x7fe9f5, accent: 0xffffff, scale: 1.02 },
  silver_reaver: { primary: 0xe2e8f0, accent: 0x93c5fd, scale: 1.02 },
  hesper_emberblade: { primary: 0xff8a2a, accent: 0xffd24a, scale: 1.0 },
  ember_pike: { primary: 0xff6a1a, accent: 0xffc040, scale: 1.0 },
};
const BOW_FX_THEMES = {
  starfall_bow: { color: 0xfff0a0, accent: 0xff9ae8, radius: 2.2 },
  dreadvault_crossbow: { color: 0xff4d6d, accent: 0xb83aff, radius: 1.9 },
  arbalest: { color: 0xffb347, accent: 0xfff0c0, radius: 1.6 },
  thunder_javelin_bow: { color: 0x6ecbff, accent: 0xffffff, radius: 1.7 },
  moonvault_bow: { color: 0xc8e6ff, accent: 0xe2e8f0, radius: 1.3 },
  watcher_longbow: { color: 0xffa040, accent: 0xffe08a, radius: 1.2 },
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
const wideRingGeometry = new THREE.RingGeometry(0.42, 1, 48);
wideRingGeometry.rotateX(-Math.PI / 2);
const outerRingGeometry = new THREE.RingGeometry(0.72, 1.0, 48);
outerRingGeometry.rotateX(-Math.PI / 2);
const verticalRingGeometry = new THREE.RingGeometry(0.74, 1.0, 48);
const slashArcGeometry = new THREE.RingGeometry(0.55, 1.0, 24, 1, -Math.PI * 0.42, Math.PI * 0.84);
slashArcGeometry.rotateX(-Math.PI / 2);
const ballGeometry = new THREE.SphereGeometry(0.28, 12, 8);
const dartGeometry = new THREE.BoxGeometry(0.08, 0.08, 1.1);
const lanceGeometry = new THREE.ConeGeometry(0.18, 1.45, 6).rotateX(Math.PI / 2);
const crystalGeometry = new THREE.OctahedronGeometry(0.32, 0);
crystalGeometry.scale(0.65, 0.65, 2.2);
const starBladeGeometry = new THREE.BoxGeometry(0.95, 0.12, 0.22);
const sonicArcGeometry = new THREE.RingGeometry(0.55, 0.92, 24, 1, -Math.PI * 0.35, Math.PI * 0.7);
const FWD = new THREE.Vector3(0, 0, 1);
const BOLT_DIR = new THREE.Vector3();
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
const FX_MAX = 48; // passing effects alive at once at full quality
// the sword arts (see Actives.cast_blade_art): Dimensional Cleave's black cloak of torn space with a
// violet edge, and Divine Departure's crimson Haki-coated cut with a white-hot core and a gold blast
const BLADE_LOOKS = {
  // flare: the glow round the X and the star; dome: the energy dome of the finale; bolt, boltCore: its lightning
  dim_cleave: { dark: 0x07030c, edge: 0xb83aff, core: 0xf0dcff, accent: 0x5b1a8f, ink: true, flare: 0x7a2cff, dome: 0xb48cff, bolt: 0xb040ff, boltCore: 0xf3e0ff },
  divine: { dark: 0x4a0010, edge: 0xff2d3a, core: 0xfff1c8, accent: 0xffb347, rings: [0xff2d3a, 0x9b3aff, 0xffb347], flare: 0xff2a3a, dome: 0xff5a5a, bolt: 0xff1f2e, boltCore: 0xffe0c0 },
};
const dimGeometry = new THREE.PlaneGeometry(2, 2);
const ZAP_MATS = new Map(); // lightning beam materials, one per colour, shared by every bolt
// one ray of a starburst: a long thin spike from the centre out along +Y, in the XY plane
const spikeGeometry = new THREE.BufferGeometry();
spikeGeometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0], 3));
const flareDiscGeometry = new THREE.CircleGeometry(1, 28);
// one anime blade stroke, from tip (y 0) to tip (y 1): widest in the middle, needle-sharp at both ends,
// bowed sideways by `bow` (1 or -1) like a real cut; unit width, scaled per layer. Made once per bow.
const STROKES = new Map();
const bladeStrokeGeometry = (bow) => {
  if (STROKES.has(bow)) return STROKES.get(bow);
  const n = 24, left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const y = i / n, t = y * 2 - 1;
    const half = 0.5 * Math.pow(1 - t * t, 0.7) * (1 - 0.25 * y); // the start tip a little fuller than the end
    const curve = bow * 0.06 * (1 - t * t);
    left.push(new THREE.Vector2(curve - half, y));
    right.push(new THREE.Vector2(curve + half, y));
  }
  const geometry = new THREE.ShapeGeometry(new THREE.Shape([...left, ...right.reverse()]));
  STROKES.set(bow, geometry);
  return geometry;
};
const additive = (hex, opacity) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const crescentGeometry = new THREE.RingGeometry(0.62, 1, 32, 1, -Math.PI * 0.42, Math.PI * 0.84);
const sheetGeometry = new THREE.BoxGeometry(1, 1, 1);
const easeOutBack = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

export class SkillFx {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.sparks = new Sparks(scene, 520);
    this.fx = []; // passing effects: { age, life, update(age, dt), dispose() }
    this.maxFx = FX_MAX; // passing effects alive at once: past this the oldest ends early (see setEffects)
    this.rings = []; // spreading rings: { mesh, life, span, size }
    this.bolts = new Map(); // skill shot -> its mesh
    this.marks = new Map(); // zone -> its ring on the ground (and a falling meteor)
    this.quakeMarks = new Map(); // a great creature's slam or roar to come -> { ring, fill } on the ground
    this.flashes = []; // lightning: { line, life }
    this.zaps = []; // jagged lightning bolts (see zap): { parts, life }
    this.aura = new THREE.Mesh(ringGeometry, glow(0xffffff, 0.6));
    this.aura.visible = false;
    this.aura.renderOrder = 5;
    scene.add(this.aura);
    this.auraWard = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), glow(0x7fb8ff, 0.16));
    this.auraWard.visible = false;
    scene.add(this.auraWard);
    game.on((type, data) => this.event(type, data));
  }

  y(x, z) { return this.game.topAt ? this.game.topAt(x, z) : this.game.ground(x, z); }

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

  // share: how much of the full show is drawn, from the quality level (1 all of it). A crowded fight
  // on a weak device keeps fewer passing effects and fewer sparks (each spark is a draw of its own).
  setEffects(share) {
    this.maxFx = Math.max(8, Math.round(FX_MAX * share));
    this.sparks.limit = Math.max(60, Math.round(this.sparks.items.length * share));
  }

  // An effect that lasts `life` seconds: update(age, dt) each frame, then dispose().
  play(life, update, dispose = () => {}) {
    while (this.fx.length >= this.maxFx) this.fx.shift().dispose(); // the oldest ends early
    const entry = { age: 0, life, update, dispose };
    this.fx.push(entry);
    return entry;
  }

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
    } else if (zone.look === 'blackhole') {
      // Pic 2 Gargantua-style Black Hole: pitch-black event horizon, luminous cream-white photon ring,
      // wide tilted golden-amber & cream equatorial accretion disk, crimson-magenta outer nebula flare,
      // vertical Einstein gravitational-lensing arches (upper & lower halo), and orbiting voxel debris!
      const fullR = zone.maxR ?? zone.r;
      const coreR = Math.max(0.95, fullR * 0.28);
      m.bhGroup = new THREE.Group();
      this.scene.add(m.bhGroup);
      m.meshes.push(m.bhGroup);
      const addPart = (geo, mat) => {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = 7;
        m.bhGroup.add(mesh);
        m.materials.push(mat);
        return mesh;
      };
      m.bhCore = addPart(puffGeometry, new THREE.MeshBasicMaterial({ color: 0x090414, fog: false }));
      m.bhCore.scale.setScalar(coreR);
      // Horizontal blazing accretion disk (cream-white core -> bright gold -> magenta-crimson outer flare)
      m.bhDiskCream = addPart(wideRingGeometry, glow(0xfff7dc, 0.95));
      m.bhDiskCream.scale.set(coreR * 2.55, 1, coreR * 1.45);
      m.bhDiskGold = addPart(wideRingGeometry, glow(0xffc94a, 0.88));
      m.bhDiskGold.scale.set(coreR * 3.1, 1, coreR * 1.75);
      m.bhDiskCrimson = addPart(outerRingGeometry, glow(0xd93870, 0.78));
      m.bhDiskCrimson.scale.set(coreR * 3.5, 1, coreR * 2.05);
      // Twin crossed vertical gravitational-lensing Einstein arches wrapping above & below the black sphere
      m.bhLensA = addPart(verticalRingGeometry, glow(0xfff3c8, 0.92));
      m.bhLensA.scale.setScalar(coreR * 1.38);
      m.bhLensB = addPart(verticalRingGeometry, glow(0xd93870, 0.72));
      m.bhLensB.scale.setScalar(coreR * 1.62);
      m.bhLensC = addPart(verticalRingGeometry, glow(0xffc94a, 0.8));
      m.bhLensC.rotation.y = Math.PI / 2;
      m.bhLensC.scale.setScalar(coreR * 1.45);
      // Orbiting voxel dust chunks circling the outer accretion halo
      m.bhDebris = new THREE.Group();
      m.bhGroup.add(m.bhDebris);
      const debrisMatA = glow(0xfff4cc, 0.9), debrisMatB = glow(0xd93870, 0.85), debrisMatC = glow(0xffb84d, 0.88);
      m.materials.push(debrisMatA, debrisMatB, debrisMatC);
      const mats = [debrisMatA, debrisMatB, debrisMatC];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rad = coreR * (1.7 + (i % 3) * 0.48);
        const bit = new THREE.Mesh(cubeGeometry, mats[i % 3]);
        bit.position.set(Math.cos(a) * rad, ((i % 5) - 2) * 0.16, Math.sin(a) * rad);
        bit.scale.setScalar(0.12 + (i % 3) * 0.06);
        bit.renderOrder = 7;
        m.bhDebris.add(bit);
      }
      m.bhShadow = keep(this.mesh(discGeometry, markOf(0x090414, 0.72)));
      m.bhShadow.scale.setScalar(zone.r * 0.85);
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
    } else if (zone.look === 'thunder') {
      this.attachThunderCloud(m, zone);
    }
    this.marks.set(zone, m);
    return m;
  }

  /**
   * Attaches a dark crackling thunderhead cloud, internal lightning core, ground shadow, and
   * static charge ring to a `'thunder'` zone marker (`storm_staff`, `thunder_call`, `quest_tempest_barrage`).
   *
   * How: Builds a `THREE.Group` of dark storm-slate puffs paired with glowing electric-cyan core
   * nodes, registers meshes/materials onto `m` for automatic disposal, and adds a ground static ring.
   * Why: Gives Stormcaller staff strikes and storm skills an unmistakable swirling storm cloud
   * overhead rather than just flat ground sparkles.
   * Benefits: Clean WebGL resource tracking through `m.meshes`/`m.materials` and zero leak on cleanup.
   *
   * @param {Object} m - Zone marker bucket from `markZone`.
   * @param {Object} zone - Live zone state from `game.actives.zones`.
   * @returns {void}
   */
  attachThunderCloud(m, zone) {
    const darkCloud = stoneOf(0x273144);
    darkCloud.opacity = 0.92;
    const coreMat = glow(0x7be4ff, 0.7);
    m.stormCloud = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const puff = new THREE.Mesh(puffGeometry, darkCloud);
      const a = (i / 10) * Math.PI * 2;
      const rad = i ? 2.2 + (i % 3) * 0.95 : 0;
      puff.position.set(Math.cos(a) * rad, ((i % 3) - 1) * 0.45, Math.sin(a) * rad);
      puff.scale.set(2.1 + (i % 2) * 0.8, 1.05 + (i % 3) * 0.25, 2.1 + (i % 2) * 0.8);
      m.stormCloud.add(puff);
    }
    for (let i = 0; i < 3; i++) {
      const spark = new THREE.Mesh(puffGeometry, coreMat);
      const a = (i / 3) * Math.PI * 2;
      spark.position.set(Math.cos(a) * 1.1, -0.35, Math.sin(a) * 1.1);
      spark.scale.set(0.9, 0.55, 0.9);
      m.stormCloud.add(spark);
    }
    this.scene.add(m.stormCloud);
    m.meshes.push(m.stormCloud);
    m.materials.push(darkCloud, coreMat);
    m.stormCoreMat = coreMat;
    const keepPart = (geo, mat) => {
      const mesh = this.mesh(geo, mat);
      m.meshes.push(mesh);
      m.materials.push(mesh.material);
      return mesh;
    };
    m.stormShadow = keepPart(discGeometry, markOf(0x0c1324, 0.36));
    m.stormGlow = keepPart(ringGeometry, glow(0xbfe4ff, 0.65));
  }

  /**
   * Builds a weapon-archetype 3D projectile group for a magic shot so every rod and staff matches
   * its weapon description instead of rendering as a generic small sphere.
   *
   * How: Constructs a `THREE.Group` + tracked material list (`{ group, materials, spinParts }`)
   * tailored to `shot.look`: spinning seismic boulders (`quake`), crystalline ice spears (`frost`),
   * crackling electric lances (`lightning`), obsidian-violet rift spears (`void`), spectral sonic
   * shriek crescents (`wail`), emerald gale-thorn lances (`nature`), 4-point celestial star-lances
   * (`stars`), blazing sun orbs (`solar`), miniature Pic-2 Singularity orbs (`blackhole`), radiant
   * golden titan-javelins (`giantbane`), imperial rune spears (`decree`), and cosmic nebula lances.
   * Why: Previously every magic weapon reused a single 0.28-radius `ballGeometry`, making all rods
   * and staves look like identical small fireballs regardless of their lore or mechanics.
   * Benefits:
   * - Every staff and rod looks true to its weapon description in flight.
   * - Clean material tracking guarantees zero WebGL resource leaks on projectile removal.
   *
   * @param {Object} shot - Live shot record from `game.actives.shots`.
   * @param {number} hex - Primary color hex for the shot.
   * @returns {{ group: THREE.Group, materials: THREE.Material[], spinParts: THREE.Object3D[] }}
   */
  buildShotFx(shot, hex) {
    const group = new THREE.Group();
    const materials = [];
    const spinParts = [];
    const add = (geo, mat, { pos, rot, scale, spin } = {}) => {
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = 6;
      if (pos) m.position.set(...pos);
      if (rot) m.rotation.set(...rot);
      if (scale) Array.isArray(scale) ? m.scale.set(...scale) : m.scale.setScalar(scale);
      group.add(m);
      materials.push(mat);
      if (spin) spinParts.push(m);
      return m;
    };
    const look = shot.look;
    if (look === 'arrow') {
      add(dartGeometry, glow(hex, 0.95));
    } else if (look === 'blackhole') {
      // Miniature Pic-2 Singularity orb streaking toward the target before blooming into a full Black Hole
      add(puffGeometry, new THREE.MeshBasicMaterial({ color: 0x090414, fog: false }), { scale: 0.42 });
      add(wideRingGeometry, glow(0xfff6d6, 0.95), { rot: [0.22, 0, 0.15], scale: [1.15, 1, 0.7], spin: true });
      add(outerRingGeometry, glow(0xd93870, 0.85), { rot: [0.22, 0, 0.15], scale: [1.45, 1, 0.9], spin: true });
      add(verticalRingGeometry, glow(0xffc94a, 0.88), { scale: 0.62 });
    } else if (look === 'quake') {
      // Spinning seismic volcanic boulder with glowing molten cracks
      add(rockGeometry, stoneOf(0x5c4a3c, 0x7a2a0a), { scale: 0.52, spin: true });
      add(ringGeometry, glow(0xff9a3a, 0.7), { rot: [Math.PI / 2, 0, 0], scale: 0.72, spin: true });
    } else if (look === 'frost') {
      // Sharp crystalline glacial ice spear + orbiting frost diamond halo
      add(crystalGeometry, glow(0xd8f6ff, 0.95), { scale: [0.95, 0.95, 1.05] });
      add(crystalGeometry, glow(0x5cd6ff, 0.55), { scale: [1.35, 1.35, 0.85], spin: true });
      add(ringGeometry, glow(0xffffff, 0.8), { rot: [Math.PI / 2, 0, 0], scale: 0.48, spin: true });
    } else if (look === 'lightning') {
      // Crackling high-voltage thunder spear + crossed plasma arcs
      add(lanceGeometry, glow(0xffffff, 0.98), { scale: [0.85, 0.85, 1.35] });
      add(lanceGeometry, glow(0x6ecbff, 0.65), { scale: [1.5, 1.5, 1.1] });
      add(ringGeometry, glow(0xbfe4ff, 0.9), { rot: [Math.PI / 2, 0.4, 0], scale: 0.56, spin: true });
      add(ringGeometry, glow(0x52e3ff, 0.8), { rot: [Math.PI / 2, -0.4, 0], scale: 0.72, spin: true });
    } else if (look === 'wail') {
      // Concentric ghostly spectral shriek crescents surging forward
      add(sonicArcGeometry, glow(0x6ee7ff, 0.92), { pos: [0, 0, 0.45], scale: 0.9 });
      add(sonicArcGeometry, glow(0xb37aff, 0.75), { pos: [0, 0, 0.0], scale: 1.25 });
      add(sonicArcGeometry, glow(0xd8f6ff, 0.52), { pos: [0, 0, -0.45], scale: 1.55 });
    } else if (look === 'void') {
      // Obsidian-core dimensional void lance wrapped in neon-violet rift blades
      add(crystalGeometry, new THREE.MeshBasicMaterial({ color: 0x10051f, fog: false }), { scale: [0.8, 0.8, 1.3] });
      add(lanceGeometry, glow(0xa855f7, 0.78), { scale: [1.3, 1.3, 1.25] });
      add(ringGeometry, glow(0xd946ef, 0.88), { rot: [Math.PI / 2, 0, 0], scale: 0.62, spin: true });
    } else if (look === 'nature') {
      // Whirling emerald gale-thorn spear + spiraling wind-ribbon rings
      add(lanceGeometry, glow(0x4ade80, 0.95), { scale: [1.05, 1.05, 1.25] });
      add(ringGeometry, glow(0xa3e635, 0.85), { pos: [0, 0, -0.15], rot: [Math.PI / 2, 0.35, 0], scale: 0.65, spin: true });
      add(ringGeometry, glow(0x22c55e, 0.7), { pos: [0, 0, -0.45], rot: [Math.PI / 2, -0.35, 0], scale: 0.85, spin: true });
    } else if (look === 'giantbane') {
      // Massive radiant golden-white titan-slayer javelin with sacred halo rings
      add(lanceGeometry, glow(0xfff8d6, 0.98), { scale: [1.2, 1.2, 1.8] });
      add(lanceGeometry, glow(0xffc24a, 0.58), { scale: [1.9, 1.9, 1.45] });
      add(ringGeometry, glow(0xffd24a, 0.92), { pos: [0, 0, -0.2], rot: [Math.PI / 2, 0, 0], scale: 0.75, spin: true });
      add(ringGeometry, glow(0xffffff, 0.75), { pos: [0, 0, -0.7], rot: [Math.PI / 2, 0, 0], scale: 0.55, spin: true });
    } else if (look === 'stars') {
      // Brilliant 4-pointed golden celestial star-lance
      add(puffGeometry, glow(0xffffff, 0.98), { scale: 0.32 });
      add(starBladeGeometry, glow(0xfff2a8, 0.92), { scale: [1.25, 1.25, 1.3], spin: true });
      add(starBladeGeometry, glow(0xffc94a, 0.92), { rot: [0, 0, Math.PI / 2], scale: [1.25, 1.25, 1.3], spin: true });
      add(ringGeometry, glow(0xffe08a, 0.78), { rot: [Math.PI / 2, 0, 0], scale: 0.82, spin: true });
    } else if (look === 'space') {
      // Cosmic nebula star-rift orb with tilted magenta-indigo orbital rings
      add(puffGeometry, glow(0xf5d0fe, 0.96), { scale: 0.38 });
      add(wideRingGeometry, glow(0x8a5cff, 0.85), { rot: [0.45, 0, 0.25], scale: 0.95, spin: true });
      add(ringGeometry, glow(0xff77c8, 0.88), { rot: [-0.45, 0, -0.25], scale: 1.15, spin: true });
    } else if (look === 'solar') {
      // Miniature blazing sun with glowing golden prominence rings
      add(puffGeometry, glow(0xfff8cc, 0.98), { scale: 0.44 });
      add(puffGeometry, glow(0xff8c1a, 0.52), { scale: 0.68 });
      add(ringGeometry, glow(0xffd24a, 0.9), { rot: [0.4, 0, 0], scale: 0.95, spin: true });
      add(ringGeometry, glow(0xff5a1a, 0.8), { rot: [-0.4, Math.PI / 2, 0], scale: 1.05, spin: true });
    } else if (look === 'decree') {
      // Sovereign Decree imperial spear crowned by twin violet-gold rune rings
      add(lanceGeometry, glow(0xfff4d6, 0.98), { scale: [1.3, 1.3, 1.85] });
      add(lanceGeometry, glow(0xf6c8ff, 0.62), { scale: [2.0, 2.0, 1.5] });
      add(ringGeometry, glow(0xffd24a, 0.95), { pos: [0, 0, -0.15], rot: [Math.PI / 2, 0, 0], scale: 0.92, spin: true });
      add(ringGeometry, glow(0xd946ef, 0.82), { pos: [0, 0, -0.65], rot: [Math.PI / 2, 0, 0], scale: 0.7, spin: true });
    } else if (look === 'fire') {
      // Blazing volcanic magma orb / runic fireburst core with rotating flame ring
      add(rockGeometry, stoneOf(0xff6a1a, 0xffaa2a), { scale: 0.36, spin: true });
      add(puffGeometry, glow(0xffe08a, 0.55), { scale: 0.52 });
      add(ringGeometry, glow(0xff4a10, 0.85), { rot: [Math.PI / 2, 0.3, 0], scale: 0.72, spin: true });
    } else {
      // Default arcane lance (Arcane staff, Aether staff, etc.): glowing crystal spear + rune halo
      add(lanceGeometry, glow(hex, 0.95), { scale: [0.95, 0.95, 1.25] });
      add(ringGeometry, glow(0xffffff, 0.75), { rot: [Math.PI / 2, 0, 0], scale: 0.5, spin: true });
    }
    this.scene.add(group);
    return { group, materials, spinParts };
  }

  /**
   * Renders rich elemental / cosmic explosion VFX when a magic shot or zone detonates (`skillburst`).
   *
   * How: Dispatches by `d.look` to play bespoke 3D effects (icy crystal spikes for `frost`, flying
   * rock chunks + tremor for `quake`, Pic-2 cream-gold-magenta gravity flash for `blackhole`, sun
   * corona + scorch for `solar`/`fire`, vertical golden-violet pillar for `decree`/`giantbane`,
   * multi-ring starburst for `stars`/`space`, obsidian tear for `void`, triple sonic rings for `wail`).
   * Why: Replaces the generic single ring + spark puff so every staff impact feels dramatic and true
   * to its weapon description.
   * Benefits:
   * - Visually distinct high-tier combat feedback with zero extra rules coupling.
   *
   * @param {Object} d - `skillburst` event payload `{ x, z, r, look }`.
   * @returns {void}
   */
  burstFx(d) {
    const s = this.sparks, y = this.y(d.x, d.z), r = Math.max(1.2, d.r ?? 2.5);
    if (d.look === 'haki') {
      const palette = hakiPalette(d.rank, d.ex);
      this.ring(d.x, d.z, r, palette.primary, 0.58, y);
      this.ring(d.x, d.z, r * 0.72, palette.core, 0.48, y);
      this.ring(d.x, d.z, r * 1.03, palette.accent, 0.72, y);
      s.burst(d.x, y + 0.6, d.z, palette.primary, 24, Math.min(24, 2 + r * 0.25));
      return;
    }
    if (d.look === 'meteor') return void this.impact(d.x, d.z, r);
    if (d.look === 'blizzard') return void this.frostPuff(d.x, d.z, r);
    if (d.look === 'blackhole') {
      this.ring(d.x, d.z, r * 0.7, 0xfff6d6, 0.38);
      this.ring(d.x, d.z, r * 1.15, 0xffc94a, 0.52);
      this.ring(d.x, d.z, r * 1.45, 0xd93870, 0.68);
      s.burst(d.x, y + 0.9, d.z, 0xffd25a, 18, r * 1.1);
      s.burst(d.x, y + 0.9, d.z, 0xd93870, 14, r * 0.85);
      return;
    }
    if (d.look === 'frost') {
      this.ring(d.x, d.z, r, 0x9fe0ff, 0.45);
      this.ring(d.x, d.z, r * 0.6, 0xffffff, 0.32);
      s.burst(d.x, y + 0.6, d.z, 0xbfefff, 18, 2.5 + r);
      const iceMat = glow(0xc8f4ff, 0.88);
      const spikes = Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2 + Math.random() * 0.3, dist = r * (0.25 + Math.random() * 0.55);
        const m = this.mesh(shardGeometry, iceMat), h = 0.7 + Math.random() * 1.1;
        m.position.set(d.x + Math.cos(a) * dist, y - 0.1, d.z + Math.sin(a) * dist);
        m.rotation.set((Math.random() - 0.5) * 0.45, a, (Math.random() - 0.5) * 0.45);
        m.scale.set(0.24, h, 0.24);
        return { m, h };
      });
      this.play(0.75, (age) => {
        const k = Math.min(1, age / 0.18), fade = age > 0.35 ? Math.max(0, 1 - (age - 0.35) / 0.4) : 1;
        iceMat.opacity = 0.88 * fade;
        for (const sp of spikes) sp.m.scale.y = Math.max(0.05, sp.h * k * (0.4 + 0.6 * fade));
      }, () => this.drop(spikes.map((sp) => sp.m), [iceMat]));
      return;
    }
    if (d.look === 'quake') {
      this.ring(d.x, d.z, r, 0xc9a06a, 0.48);
      this.ring(d.x, d.z, r * 1.3, 0xff8a2a, 0.35);
      s.burst(d.x, y + 0.5, d.z, 0xc9a06a, 20, 3 + r);
      const stone = stoneOf(0x6e5a48, 0x4a1a06);
      const chunks = Array.from({ length: 8 }, () => {
        const m = this.mesh(cubeGeometry, stone), a = Math.random() * Math.PI * 2, f = 2.5 + Math.random() * 4;
        m.scale.setScalar(0.18 + Math.random() * 0.26);
        m.position.set(d.x, y + 0.45, d.z);
        return { m, vx: Math.cos(a) * f, vy: 4 + Math.random() * 4.5, vz: Math.sin(a) * f, spin: (Math.random() - 0.5) * 12 };
      });
      this.play(1.2, (age, dt) => {
        for (const c of chunks) {
          c.vy -= 16 * dt;
          c.m.position.x += c.vx * dt;
          c.m.position.y = Math.max(y + 0.1, c.m.position.y + c.vy * dt);
          c.m.position.z += c.vz * dt;
          c.m.rotation.x += c.spin * dt;
          c.m.rotation.z += c.spin * dt;
        }
        if (age > 0.65) stone.opacity = Math.max(0, 1 - (age - 0.65) / 0.55);
      }, () => this.drop(chunks.map((c) => c.m), [stone]));
      this.game.emit('tremor', { intensity: 0.32, x: d.x, z: d.z, source: 'skill' });
      return;
    }
    if (d.look === 'fire' || d.look === 'solar') {
      const solar = d.look === 'solar';
      this.ring(d.x, d.z, r, solar ? 0xffd24a : 0xff6a1a, 0.45);
      this.ring(d.x, d.z, r * 1.35, solar ? 0xff6a1a : 0xffe08a, 0.62);
      s.burst(d.x, y + 0.6, d.z, solar ? 0xfff0a0 : 0xff8a2a, 24, 3 + r);
      s.rise(d.x, y + 0.2, d.z, solar ? 0xffb833 : 0xff5a1a, 14, r * 0.45, 3.2);
      return;
    }
    if (d.look === 'decree' || d.look === 'giantbane') {
      const col = d.look === 'decree' ? 0xf6c8ff : 0xffd24a;
      this.ring(d.x, d.z, r, col, 0.45);
      this.ring(d.x, d.z, r * 1.35, 0xffe08a, 0.62);
      s.burst(d.x, y + 0.8, d.z, 0xffe08a, 24, 3.5 + r);
      const beamMat = glow(col, 0.72);
      const beam = this.mesh(pillarGeometry, beamMat);
      beam.position.set(d.x, y - 0.1, d.z);
      beam.scale.set(r * 0.35, 22, r * 0.35);
      this.play(0.6, (age) => {
        const k = Math.min(1, age / 0.6);
        beamMat.opacity = 0.72 * (1 - k);
        beam.scale.x = beam.scale.z = r * (0.35 + k * 0.45);
      }, () => this.drop([beam], [beamMat]));
      return;
    }
    if (d.look === 'stars' || d.look === 'space') {
      const isStars = d.look === 'stars';
      this.ring(d.x, d.z, r, isStars ? 0xfff2a8 : 0x8a5cff, 0.42);
      this.ring(d.x, d.z, r * 1.35, isStars ? 0xffa8e8 : 0xff77c8, 0.58);
      s.burst(d.x, y + 0.7, d.z, isStars ? 0xfff2a8 : 0xc084fc, 24, 3 + r);
      s.rise(d.x, y + 0.3, d.z, isStars ? 0xffd24a : 0x62d8ff, 12, r * 0.5, 3.0);
      return;
    }
    if (d.look === 'void') {
      this.ring(d.x, d.z, r, 0x9b4dff, 0.42);
      this.ring(d.x, d.z, r * 0.65, 0x160726, 0.34);
      s.burst(d.x, y + 0.7, d.z, 0xc084fc, 20, 2.8 + r);
      return;
    }
    const hex = colourOf(d.look);
    this.ring(d.x, d.z, r, hex, 0.42);
    s.burst(d.x, y + 0.5, d.z, hex, Math.min(28, 8 + r * 4), 2 + r);
  }

  /**
   * Renders a crisp elemental impact burst when a direct-hit or piercing magic lance strikes a target.
   *
   * How: Emits archetype-specific rings, sparks, or radiant mini-pillars (`giantbane`, `wail`,
   * `void`, `frost`, `nature`, `lightning`, `arcane`) at the struck creature's chest coordinates.
   * Why: Piercing staves previously produced zero spell impact VFX on contact, making them look flat.
   * Benefits: Gives every piercing lance unmistakable elemental punch on impact.
   *
   * @param {Object} d - `magicimpact` event payload `{ x, y, z, look, id }`.
   * @returns {void}
   */
  magicImpactFx(d) {
    const s = this.sparks, hex = colourOf(d.look, d.id);
    const y = Number.isFinite(d.y) ? d.y : this.y(d.x, d.z) + 0.8;
    if (d.look === 'wail') {
      this.ring(d.x, d.z, 2.2, 0x6ee7ff, 0.35, y);
      this.ring(d.x, d.z, 3.1, 0xb37aff, 0.45, y);
      s.burst(d.x, y, d.z, 0x6ee7ff, 14, 4.2);
      return;
    }
    if (d.look === 'giantbane') {
      this.burstFx({ x: d.x, z: d.z, r: 2.2, look: 'giantbane' });
      return;
    }
    if (d.look === 'void') {
      this.ring(d.x, d.z, 1.9, 0xa855f7, 0.34, y);
      this.ring(d.x, d.z, 1.2, 0x10051f, 0.28, y);
      s.burst(d.x, y, d.z, 0xd946ef, 14, 3.6);
      return;
    }
    if (d.look === 'nature') {
      this.ring(d.x, d.z, 1.9, 0x4ade80, 0.36, y);
      s.rise(d.x, y - 0.3, d.z, 0x86efac, 10, 0.8, 2.4);
      return;
    }
    this.ring(d.x, d.z, 1.6, hex, 0.3, y);
    s.burst(d.x, y, d.z, hex, 12, 3.4);
  }

  /**
   * Renders sweeping 3D blade-slash arcs, seismic hammer shockwaves, and elemental polearm thrusts
   * for melee weapons (with dramatic double-waves and tremors on high-tier / apex weapons).
   *
   * How: Resolves weapon class via `weaponClassOf(d.weaponId)` and signature color theme from
   * `MELEE_FX_THEMES`, then spawns a fast sweeping `slashArcGeometry` crescent for swords/axes/daggers,
   * a ground shockwave + flying stone chunks for hammers/mauls, or a piercing elemental thrust beam
   * for spears/lances/halberds/tridents.
   * Why: High-tier melee weapons (`Dawnbreaker`, `Titan-Crusher`, `Eclipse Titanblade`, `Cataclysm
   * Worldbreaker`, `Sovereign's Blade`, etc.) previously only emitted plain brown hit cubes.
   * Benefits:
   * - Makes every high-tier melee weapon feel viscerally powerful and visually distinct.
   * - Automatically respects weapon class and enchantment edge colors.
   *
   * @param {Object} d - `weaponfx` event payload from `Game.attack()`.
   * @returns {void}
   */
  meleeWeaponFx(d) {
    const s = this.sparks;
    const cls = weaponClassOf(d.weaponId ?? '');
    const theme = MELEE_FX_THEMES[d.weaponId] ?? (
      d.power >= 12 ? { primary: 0xe2e8f0, accent: 0xffe08a, scale: 0.98 }
        : d.cleave || d.stun ? { primary: 0xf0e6d2, accent: 0xffc94a, scale: 0.88 }
          : null
    );
    if (!theme) return;
    const p = this.game.player;
    const yaw = Math.atan2(d.dx, d.dz);
    const y = d.y ?? (this.y(d.x, d.z) + 1.0);
    const scale = theme.scale ?? 1;

    if (cls === 'hammer') {
      // Heavy seismic impact slam: twin expanding shockwaves + flying stone chips + golden stun sparks
      const gy = this.y(d.x, d.z);
      this.ring(d.x, d.z, 2.4 * scale, theme.primary, 0.38, gy);
      this.ring(d.x, d.z, 3.3 * scale, theme.accent, 0.5, gy);
      s.burst(d.x, gy + 0.5, d.z, theme.primary, 18, 4.4 * scale);
      s.burst(d.x, gy + 0.7, d.z, theme.accent, 10, 3.2 * scale);
      if (theme.quake) this.game.emit('tremor', { intensity: 0.3, x: d.x, z: d.z, source: 'skill' });
      return;
    }

    if (cls === 'spear') {
      // Piercing elemental lance thrust streak + impact ring
      const mat = glow(theme.primary, 0.92);
      const beam = this.mesh(flatGeometry, mat);
      const len = 3.2 * scale;
      beam.position.set(p.x + d.dx * (len * 0.5), y, p.z + d.dz * (len * 0.5));
      beam.rotation.y = Math.atan2(-d.dz, d.dx);
      beam.scale.set(len, 1, 0.32 * scale);
      this.ring(d.x, d.z, 1.5 * scale, theme.accent, 0.3, y - 0.5);
      s.burst(d.x, y, d.z, theme.primary, 14, 3.8 * scale);
      this.play(0.24, (age) => {
        const k = Math.min(1, age / 0.24);
        mat.opacity = 0.92 * (1 - k);
        beam.scale.z = (0.32 + 0.35 * k) * scale;
      }, () => this.drop([beam], [mat]));
      return;
    }

    // Swords, Greatswords, Axes & Cleavers: sweeping glowing 3D crescent blade-slash arc!
    const matA = glow(theme.primary, 0.92);
    const arcA = this.mesh(slashArcGeometry, matA);
    const startYaw = yaw - 0.65;
    arcA.position.set(p.x + d.dx * 0.55, y, p.z + d.dz * 0.55);
    arcA.rotation.set((Math.random() - 0.5) * 0.28, startYaw, (Math.random() - 0.5) * 0.25);
    arcA.scale.setScalar(2.1 * scale);
    const meshes = [arcA], mats = [matA];
    let arcB = null, matB = null;
    if (theme.double) {
      matB = glow(theme.accent, 0.82);
      arcB = this.mesh(slashArcGeometry, matB);
      arcB.position.set(p.x + d.dx * 0.65, y + 0.14, p.z + d.dz * 0.65);
      arcB.rotation.set(-0.22, startYaw + 0.3, 0.24);
      arcB.scale.setScalar(2.55 * scale);
      meshes.push(arcB);
      mats.push(matB);
    }
    s.burst(d.x, y, d.z, theme.primary, theme.double ? 18 : 11, 3.8 * scale);
    if (theme.double) {
      this.ring(d.x, d.z, 2.2 * scale, theme.accent, 0.34, this.y(d.x, d.z));
      s.burst(d.x, y + 0.2, d.z, theme.accent, 10, 4.4 * scale);
    }
    if (theme.quake) this.game.emit('tremor', { intensity: 0.24, x: d.x, z: d.z, source: 'skill' });
    this.play(0.28, (age) => {
      const k = Math.min(1, age / 0.28);
      arcA.rotation.y = startYaw + k * 1.45;
      arcA.scale.setScalar((2.0 + k * 0.75) * scale);
      matA.opacity = 0.92 * (1 - k);
      if (arcB) {
        arcB.rotation.y = startYaw + 0.3 + k * 1.65;
        arcB.scale.setScalar((2.4 + k * 0.95) * scale);
        matB.opacity = 0.82 * (1 - k);
      }
    }, () => this.drop(meshes, mats));
  }

  /**
   * Renders glowing elemental impact bursts for high-tier bows and crossbows (`arrowhit`).
   *
   * @param {Object} d - `arrowhit` event payload `{ x, y, z, bowId, edge, great }`.
   * @returns {void}
   */
  arrowHitFx(d) {
    const theme = BOW_FX_THEMES[d.bowId];
    if (!theme && !d.edge) return;
    const color = theme?.color ?? (d.edge === 'ember' ? 0xff6a1a : d.edge === 'frost' ? 0x9fe0ff : 0x66c978);
    const accent = theme?.accent ?? 0xffffff;
    const r = theme?.radius ?? 1.2;
    this.ring(d.x, d.z, r, color, 0.32, d.y);
    this.sparks.burst(d.x, d.y, d.z, color, 14, 3.6);
    if (theme) this.sparks.burst(d.x, d.y + 0.15, d.z, accent, 8, 4.2);
  }

  /**
   * Renders a glowing anime slash / Shunpo / Haki shockwave beam along a `skillline` trajectory.
   *
   * How: Creates a glowing beam strip oriented along `(d.dx, d.dz)` for `d.length` and emits
   * high-velocity sparks along the cut, fading smoothly over `0.55s`.
   * Why: Previously all `skillline` events fell through to `fissure()` (earthen cracks), which looked
   * odd for energy slashes like World-Cleaver, Flash Step, Dimensional Cleave, and Divine Departure.
   * Benefits: Distinct visual identity for Haki/anime/blade waves vs Earthsplitter.
   *
   * @param {Object} d - Event payload `{ x, z, dx, dz, length, width, look }`.
   * @returns {void}
   */
  slashWave(d) {
    const hex = colourOf(d.look), y = this.y(d.x, d.z) + 0.9;
    const mat = glow(hex, 0.9), beam = this.mesh(flatGeometry, mat);
    beam.position.set(d.x + d.dx * d.length * 0.5, y, d.z + d.dz * d.length * 0.5);
    beam.rotation.y = Math.atan2(-d.dz, d.dx);
    beam.scale.set(d.length, 1, d.width ?? 2);
    for (let k = 0; k <= d.length; k += 1.4) {
      const sx = d.x + d.dx * k, sz = d.z + d.dz * k;
      this.sparks.burst(sx, this.y(sx, sz) + 0.8, sz, hex, 4, 3.2);
    }
    this.play(0.55, (age) => {
      const k = Math.min(1, age / 0.55);
      mat.opacity = 0.9 * (1 - k);
      beam.scale.z = (d.width ?? 2) * (0.6 + 0.8 * k);
    }, () => this.drop([beam], [mat]));
  }

  /**
   * A sword art's beats (see Actives.cast_blade_art): the stance gathers, the dash streaks, the cut lands.
   *
   * @param {{ phase: string, look: string, air: boolean, x: number, y: number, z: number, ux: number, uz: number, length?: number, tx?: number, ty?: number, tz?: number, width?: number, burst?: number }} d
   */
  bladeArtFx(d) {
    const L = BLADE_LOOKS[d.look] ?? BLADE_LOOKS.divine, s = this.sparks, y = Number.isFinite(d.y) ? d.y : this.y(d.x, d.z);
    if (d.phase === 'pose' || d.phase === 'charge') {
      this.ring(d.x, d.z, 2.2, L.edge, 0.5, d.air ? y + 0.2 : y);
      s.burst(d.x, y + 1, d.z, L.edge, 14, 2.2);
      if (L.ink) for (let i = 0; i < 10; i++) s.one('square', d.x + (Math.random() - 0.5) * 1.4, y + 0.3, d.z + (Math.random() - 0.5) * 1.4, L.dark, { vy: 2 + Math.random() * 2, life: 0.8, size: 0.2, spin: 4 });
      for (let i = 0; i < 4; i++) {
        const ang = Math.random() * Math.PI * 2, from = new THREE.Vector3(d.x, y + 0.6 + Math.random() * 1.2, d.z);
        this.zap(from, from.clone().add(new THREE.Vector3(Math.cos(ang) * 1.8, Math.random() * 1.5 - 0.6, Math.sin(ang) * 1.8)), L.bolt, L.boltCore, { thick: 0.12, life: 0.12 + Math.random() * 0.12 });
      }
      return;
    }
    if (d.phase === 'dash') {
      // an afterimage streak along the dash
      const len = d.length ?? 6, mat = glow(L.edge, 0.7), core = glow(L.core, 0.9);
      const a = new THREE.Vector3(d.x, y + 1, d.z), b = new THREE.Vector3(d.x + d.ux * len, y + 1, d.z + d.uz * len);
      const streak = this.sheet(a, b, 0.5, 0.12, mat), line = this.sheet(a, b, 0.14, 0.06, core);
      // lightning rides the dash: one bolt the length of it, then crackles all along it
      this.zap(a, b, L.bolt, L.boltCore, { thick: 0.28, spread: 0.9, life: 0.28, segs: 9 });
      this.play(0.4, (age, dt) => {
        const k = age / 0.4;
        mat.opacity = 0.7 * (1 - k);
        core.opacity = 0.9 * (1 - k);
        if (age < 0.3 && Math.random() < dt * 50) {
          const q = a.clone().lerp(b, Math.min(1, age / 0.2) * Math.random());
          this.zap(q, q.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 1.6 - 0.8, (Math.random() - 0.5) * 3)), L.bolt, L.boltCore, { thick: 0.16, life: 0.1 + Math.random() * 0.12 });
        }
      }, () => this.drop([streak, line], [mat, core]));
      return;
    }
    if (d.phase === 'cut') this.bladeCut(d, L);
  }

  /**
   * A bolt of lightning from a to b (THREE.Vector3s) that flickers for `life` seconds: a jagged chain of
   * thin beams in `hex` with a pale `coreHex` line inside, kinked by up to `spread` tiles (by default a
   * share of its length). The beams' materials are made once per colour and shared.
   */
  zap(a, b, hex, coreHex, { thick = 0.3, spread = null, life = 0.2, segs = 7 } = {}) {
    while (this.zaps.length > 240) this.dropZap(this.zaps[0]);
    const j = spread ?? a.distanceTo(b) * 0.18, pts = [a];
    for (let i = 1; i < segs; i++) {
      const q = a.clone().lerp(b, i / segs);
      q.x += (Math.random() - 0.5) * j;
      q.y += (Math.random() - 0.5) * j * 0.8;
      q.z += (Math.random() - 0.5) * j;
      pts.push(q);
    }
    pts.push(b);
    const outer = this.zapMat(hex), inner = this.zapMat(coreHex), parts = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const o = this.sheet(pts[i], pts[i + 1], thick, thick, outer), c = this.sheet(pts[i], pts[i + 1], thick * 0.35, thick * 0.35, inner);
      o.renderOrder = 12;
      c.renderOrder = 13;
      parts.push(o, c);
    }
    this.zaps.push({ parts, life });
  }

  zapMat(hex) {
    let m = ZAP_MATS.get(hex);
    if (!m) ZAP_MATS.set(hex, (m = glow(hex, 1)));
    return m;
  }

  dropZap(z) {
    for (const p of z.parts) this.scene.remove(p);
    this.zaps.splice(this.zaps.indexOf(z), 1);
  }

  // A thin box from a to b (THREE.Vector3s), `tall` high and `thick` across: a sheet of light standing along a path.
  sheet(a, b, tall, thick, material) {
    const m = this.mesh(sheetGeometry, material), len = a.distanceTo(b);
    m.position.copy(a).lerp(b, 0.5);
    m.lookAt(b);
    m.scale.set(thick, tall, Math.max(0.01, len));
    return m;
  }

  /**
   * The cut of a sword art. A great crescent flies from the blade to the end of the cut while a sheet of
   * torn space (Dimensional Cleave: black with a violet rim, closing slowly) or of crimson light with a
   * white-hot core (Divine Departure) opens along its whole path; a scar is left on the ground. Divine
   * Departure ends in a blast of concentric red, violet and gold rings; Dimensional Cleave throws black
   * shards of space. From the air the cut slants down from the sky to the cursor and blasts the ground there.
   */
  bladeCut(d, L) {
    const s = this.sparks, b = new THREE.Vector3(d.tx, d.ty, d.tz), a = new THREE.Vector3(d.x, d.y, d.z);
    // start a step ahead of the blade, so the close camera behind the caster is not inside the sheet
    a.lerp(b, Math.min(0.3, 1 / Math.max(1, a.distanceTo(b))));
    const width = d.width ?? 4, len = a.distanceTo(b), slow = L.ink ? 1.1 : 0.7;
    // the sheet along the path: a dark body, a glowing rim and a hot core line
    const darkMat = glow(L.dark, 0.92), rimMat = glow(L.edge, 0.45), coreMat = glow(L.core, 0.95);
    const rim = this.sheet(a, b, 2.1, 0.2, rimMat), body = this.sheet(a, b, 1.5, 0.08, darkMat), core = this.sheet(a, b, 0.1, 0.12, coreMat);
    body.renderOrder = 6;
    core.renderOrder = 7;
    // the flying crescent: a dark (or crimson) blade with a bright edge, slanted like the draw
    const fly = new THREE.Group(), crescentDark = glow(L.ink ? L.dark : L.edge, 0.95), crescentEdge = glow(L.core, 0.9);
    const outer = new THREE.Mesh(crescentGeometry, crescentDark), inner = new THREE.Mesh(crescentGeometry, crescentEdge);
    inner.scale.setScalar(0.82);
    inner.position.z = 0.05;
    outer.renderOrder = 6;
    inner.renderOrder = 7;
    fly.add(outer, inner);
    fly.position.copy(a);
    fly.lookAt(b);
    fly.rotateZ(L.ink ? 0.75 : -0.35);
    fly.scale.setScalar(width * 0.9);
    this.scene.add(fly);
    // the scar left on the ground
    let scar = null, scarMat = null;
    if (!d.air) {
      scarMat = markOf(L.ink ? 0x0a0410 : 0x2a0606, 0.8);
      const ga = new THREE.Vector3(d.x, this.y(d.x, d.z) + 0.06, d.z), gb = new THREE.Vector3(d.tx, this.y(d.tx, d.tz) + 0.06, d.tz);
      scar = this.sheet(ga, gb, 0.02, Math.max(0.6, width * 0.22), scarMat);
    }
    // sparks down the length of it
    for (let k = 0; k <= len; k += 1.2) {
      const q = a.clone().lerp(b, k / Math.max(1, len));
      s.burst(q.x, q.y, q.z, L.edge, 3, 3.4);
      if (L.ink) s.one('square', q.x, q.y + (Math.random() - 0.5) * 2, q.z, L.dark, { vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 3, life: 1, size: 0.16 + Math.random() * 0.2, spin: 6 });
      else if (Math.random() < 0.5) s.one('swirl', q.x, q.y, q.z, L.accent, { vy: 1.5, life: 0.6, size: 0.4, spin: 3 });
    }
    // the end of the cut
    const ey = d.air ? this.y(d.tx, d.tz) : d.ty - 1;
    if (L.rings) {
      L.rings.forEach((hex, i) => this.ring(d.tx, d.tz, (d.burst || 3) * (1 + i * 0.45), hex, 0.45 + i * 0.15, ey));
      s.burst(d.tx, ey + 1, d.tz, L.accent, 30, 6);
      s.burst(d.tx, ey + 1, d.tz, L.core, 16, 4);
    } else {
      this.ring(d.tx, d.tz, d.burst || 3, L.edge, 0.6, ey);
      this.ring(d.tx, d.tz, (d.burst || 3) * 1.4, L.accent, 0.8, ey);
    }
    if (d.air) this.impact(d.tx, d.tz, d.burst || 5);
    const shards = L.ink ? Array.from({ length: 12 }, () => {
      const m = this.mesh(cubeGeometry, darkMat), ang = Math.random() * Math.PI * 2, f = 3 + Math.random() * 5;
      m.scale.set(0.15 + Math.random() * 0.3, 0.5 + Math.random() * 0.9, 0.08);
      m.position.set(d.tx, ey + 1, d.tz);
      return { m, vx: Math.cos(ang) * f, vy: 2 + Math.random() * 5, vz: Math.sin(ang) * f, spin: (Math.random() - 0.5) * 10 };
    }) : [];
    const travel = 0.26, life = travel + slow;
    this.zap(a, b, L.bolt, L.boltCore, { thick: 0.35, spread: width * 0.35, life: 0.35, segs: 10 });
    this.play(life, (age, dt) => {
      const k = Math.min(1, age / travel);
      // lightning crackles off the cut behind the crescent, and out of the end of it once it lands
      if (age < travel + 0.45 && Math.random() < dt * 70) {
        const q = a.clone().lerp(b, Math.random() * Math.max(0.05, 1 - (1 - k) ** 2));
        const off = new THREE.Vector3((Math.random() - 0.5) * width * 1.2, Math.random() * 2.4 - 0.9, (Math.random() - 0.5) * width * 1.2);
        this.zap(q, q.clone().add(off), L.bolt, L.boltCore, { thick: 0.2, life: 0.1 + Math.random() * 0.14 });
      }
      fly.position.copy(a).lerp(b, 1 - (1 - k) ** 2);
      fly.scale.setScalar(width * (0.9 + 0.5 * k));
      const fade = age < travel ? 1 : Math.max(0, 1 - (age - travel) / slow);
      const blink = age < travel ? 1 : Math.max(0, 1 - (age - travel) / 0.15);
      crescentDark.opacity = 0.95 * blink;
      crescentEdge.opacity = 0.9 * blink;
      // the sheet opens out behind the crescent, then (torn space) closes slowly or (light) fades
      const reveal = Math.max(0.02, 1 - (1 - k) ** 2);
      for (const m of [body, rim, core]) {
        m.position.copy(a).lerp(b, reveal / 2);
        m.scale.z = Math.max(0.01, len * reveal);
      }
      body.scale.y = 1.5 * (L.ink ? fade : 1);
      rim.scale.y = 2.1 * (L.ink ? fade : 1 + (1 - fade) * 0.6);
      darkMat.opacity = 0.92 * fade;
      rimMat.opacity = 0.45 * fade;
      coreMat.opacity = 0.95 * fade;
      if (scarMat) scarMat.opacity = 0.8 * Math.min(1, fade * 1.6);
      for (const c of shards) {
        c.vy -= 12 * dt;
        c.m.position.x += c.vx * dt;
        c.m.position.y += c.vy * dt;
        c.m.position.z += c.vz * dt;
        c.m.rotation.x += c.spin * dt;
        c.m.rotation.y += c.spin * dt;
      }
    }, () => {
      this.scene.remove(fly);
      this.drop([body, rim, core, ...(scar ? [scar] : []), ...shards.map((c) => c.m)], [darkMat, rimMat, coreMat, crescentDark, crescentEdge, ...(scarMat ? [scarMat] : [])]);
    });
    if (!d.air) this.game.emit('tremor', { intensity: 0.45, x: d.tx, z: d.tz, source: 'skill' });
    this.bladeX(d, L, travel + 0.08);
  }

  /**
   * The X mark a sword art leaves where its cut ends, drawn anime-style in the art's own colours, like a
   * star flare: two tapered blade strokes (a wide glow of the art's flare colour, its bright edge colour
   * and a white-hot core) are slashed tip to tip, each landing with a white impact frame. A blinding white
   * star then opens at the heart of the X in a soft glow, four thin flares shooting out of it, and the
   * art's lightning crackles over the mark. The whole mark grows, trembles and crackles harder for as long
   * as the mark lives in the game (Actives.bladeMarks, MARK_TIME), drawing sparks in. When the mark cleaves
   * (the 'bladexcleave' event, see bladeXCleave) the strokes stretch out thin as wire and vanish.
   * Always flat to the screen.
   *
   * @param {object} d - The cut's event payload (see Actives.releaseBladeArt); d.mark is the mark's key.
   * @param {object} L - The art's BLADE_LOOKS colours.
   * @param {number} delay - Seconds before the first stroke is drawn.
   */
  bladeX(d, L, delay) {
    const s = this.sparks, size = Math.max(4, (d.width ?? 4) * 1.35), grown = 2.4;
    const cy = (d.air ? this.y(d.tx, d.tz) : d.ty - 1) + size * 0.6;
    const group = new THREE.Group();
    group.position.set(d.tx, cy, d.tz);
    // solid colours, not additive: coloured light added onto a bright daytime sky washes out to white
    const glowMat = glow(L.flare, 0.5), edgeMat = glow(L.edge, 0.95), coreMat = glow(0xffffff, 1);
    const flashMat = additive(0xffffff, 0);
    // the impact frame: a white flash behind the X, for a couple of frames as each stroke lands
    const flash = new THREE.Mesh(flareDiscGeometry, flashMat);
    flash.position.z = -0.15;
    flash.renderOrder = 5;
    group.add(flash);
    // a stroke runs from its start tip (y 0) to its end tip (y 1); it is drawn by growing along y
    const strokes = [[0.82, 1], [-0.82, -1]].map(([turn, bow], i) => {
      const arm = new THREE.Group();
      arm.rotation.z = turn;
      const pivot = new THREE.Group();
      pivot.position.y = -size / 2;
      arm.add(pivot);
      const layers = [[glowMat, 1.5, 0], [edgeMat, 0.75, 0.01], [coreMat, 0.24, 0.02]].map(([mat, w, z], j) => {
        const mesh = new THREE.Mesh(bladeStrokeGeometry(bow), mat);
        mesh.position.z = z;
        mesh.renderOrder = 8 + j;
        mesh.userData.w = w;
        mesh.scale.set(size * 0.2 * w, 0.001, 1);
        pivot.add(mesh);
        return mesh;
      });
      group.add(arm);
      return { arm, pivot, layers, landed: false, i, turn };
    });
    // the star at the heart: a soft glow (three faint stacked discs), four thin flares, a blinding core
    const star = new THREE.Group();
    star.position.z = 0.05;
    star.scale.setScalar(0.001);
    const haloMat = glow(L.flare, 0.22), rayGlowMat = glow(L.flare, 0.6), rayMat = glow(0xffffff, 1), starCoreMat = glow(0xffffff, 1);
    for (const k of [1, 0.65, 0.4]) {
      const h = new THREE.Mesh(flareDiscGeometry, haloMat);
      h.scale.setScalar(k);
      h.renderOrder = 11;
      star.add(h);
    }
    for (const [angle, len] of [[0, 2.4], [Math.PI / 2, 1.6], [Math.PI, 2.1], [-Math.PI / 2, 1.8]]) {
      for (const [m, w, order] of [[rayGlowMat, 0.28, 12], [rayMat, 0.08, 13]]) {
        const ray = new THREE.Mesh(spikeGeometry, m);
        ray.rotation.z = angle;
        ray.scale.set(w, len, 1);
        ray.renderOrder = order;
        star.add(ray);
      }
    }
    const starCore = new THREE.Mesh(flareDiscGeometry, starCoreMat);
    starCore.scale.setScalar(0.22);
    starCore.renderOrder = 14;
    star.add(starCore);
    group.add(star);
    group.visible = false;
    this.scene.add(group);
    const act = this.game.actives;
    const draw = 0.075, gap = 0.05, out = 0.3;
    const drawn = (i) => delay + i * (draw + gap) + draw; // when stroke i is fully drawn
    const side = Math.atan2(d.uz, d.ux) + Math.PI / 2, sx = Math.cos(side), sz = Math.sin(side);
    let entry = null, cleaveAge = -1;
    entry = this.play(delay + (d.markTime ?? 5) + 4, (age, dt) => {
      const t = age - delay;
      if (t < 0) return;
      group.visible = true;
      if (this.camera) group.quaternion.copy(this.camera.quaternion); // flat to the screen, like a mark drawn on the frame
      // how far the mark has grown, read from the game; gone from it means it has cleaved
      const mark = act?.bladeMarks?.find((m) => m.key === d.mark);
      if (!mark && cleaveAge < 0 && age > drawn(1)) {
        cleaveAge = age;
        entry.life = age + out;
      }
      const k = mark ? Math.min(1, mark.t / mark.time) : cleaveAge < 0 ? 0 : 1;
      let flashK = 0;
      for (const st of strokes) {
        const kk = Math.min(1, Math.max(0, (t - st.i * (draw + gap)) / draw));
        const grow = 1 - (1 - kk) ** 4; // a fast slash that eases into its tip
        if (cleaveAge < 0) for (const mesh of st.layers) mesh.scale.y = Math.max(0.001, size * grow);
        if (kk >= 1 && !st.landed) {
          st.landed = true;
          s.burst(d.tx, cy, d.tz, 0xffffff, 16, 5);
          s.burst(d.tx, cy, d.tz, L.edge, 16, 4);
          if (st.i === 1) this.ring(d.tx, d.tz, size * 0.9, L.edge, 0.5, cy - size * 0.6);
        }
        const since = age - drawn(st.i);
        if (since >= 0 && since < 0.07) flashK = Math.max(flashK, 1 - since / 0.07);
      }
      flash.scale.setScalar(size * (0.4 + flashK * 0.3));
      flashMat.opacity = 0.85 * flashK;
      // growing toward the cleave: bigger, and trembling harder
      const scale = 1 + (grown - 1) * (k * k * 0.4 + k * 0.6);
      const shake = cleaveAge < 0 ? (0.03 + k * 0.12) * scale : 0;
      group.position.set(d.tx + (Math.random() - 0.5) * shake, cy + (k * size * 0.4) + (Math.random() - 0.5) * shake, d.tz + (Math.random() - 0.5) * shake);
      group.scale.setScalar(scale);
      // the star opens once the X is drawn, and pulses harder as it grows
      const open = Math.min(1, Math.max(0, (age - drawn(1)) / 0.2));
      if (cleaveAge < 0) star.scale.setScalar(Math.max(0.001, size * 0.3 * open * (1 + 0.15 * Math.sin(age * (8 + k * 14)) * (0.3 + k))));
      star.rotation.z = Math.sin(age * 0.9) * 0.08;
      // the art's lightning crackles over the strokes, more and more as the mark grows
      if (mark && open > 0 && Math.random() < dt * (6 + k * 30)) {
        group.updateMatrixWorld();
        const st = strokes[Math.floor(Math.random() * 2)], along = (Math.random() - 0.5) * size;
        const from = new THREE.Vector3(-Math.sin(st.turn) * along, Math.cos(st.turn) * along, 0.1);
        const ang = Math.random() * Math.PI * 2, r = size * (0.2 + Math.random() * 0.35);
        const to = from.clone().add(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, 0));
        this.zap(group.localToWorld(from), group.localToWorld(to), L.bolt, L.boltCore, { thick: 0.12 + k * 0.12, life: 0.1 + Math.random() * 0.12 });
      }
      // sparks drawn in toward the heart, more and faster as it grows
      if (mark && open > 0 && Math.random() < dt * (12 + k * 50)) {
        const ang = Math.random() * Math.PI * 2, r = size * scale * (0.5 + Math.random() * 0.4);
        const ox = Math.cos(ang) * r, oy = Math.sin(ang) * r * 0.6, life = 0.45;
        s.one(Math.random() < 0.5 ? 'swirl' : 'square', d.tx + ox * sx, cy + k * size * 0.4 + oy, d.tz + ox * sz, [L.edge, L.flare, 0xffffff][Math.floor(Math.random() * 3)], { vx: -ox * sx / life, vy: -oy / life, vz: -ox * sz / life, life, size: 0.2 + Math.random() * 0.25, spin: 6 });
      }
      // the cleave: both strokes stretch out thin as wire, the star collapses, all of it vanishes
      if (cleaveAge >= 0) {
        const o = Math.min(1, (age - cleaveAge) / out), ease = o * o;
        for (const st of strokes) {
          st.pivot.position.y = -size / 2 - size * 0.25 * ease;
          for (const mesh of st.layers) {
            mesh.scale.y = size * (1 + 0.5 * ease);
            mesh.scale.x = size * 0.2 * mesh.userData.w * (1 - ease);
          }
        }
        star.scale.setScalar(Math.max(0.001, size * 0.3 * (1 - o)));
        for (const mat of [glowMat, edgeMat, coreMat, haloMat, rayGlowMat, rayMat, starCoreMat]) mat.opacity = Math.min(mat.opacity, 1 - ease);
      }
    }, () => {
      this.scene.remove(group);
      for (const mat of [glowMat, edgeMat, coreMat, flashMat, haloMat, rayGlowMat, rayMat, starCoreMat]) mat.dispose();
    });
  }

  /**
   * The finale of an X mark's cleave, in four beats, in the art's colours (Dimensional Cleave violet,
   * Divine Departure crimson). The world darkens round the screen; a four-point star flashes at the heart
   * of the X, two long thin crossing flares of white in the art's glow round a blinding core; a great
   * energy dome swells over the impact point with white streaks racing across it and a white ring where
   * it meets the ground; then the art's lightning crackles out over and about it, bolt after bolt, while
   * the dark lifts.
   *
   * @param {object} d - The 'bladexcleave' payload.
   * @param {object} L - The art's BLADE_LOOKS colours.
   * @param {number} cy - Height of the X's heart.
   * @param {number} size - The X's size.
   */
  bladeFinale(d, L, cy, size) {
    const s = this.sparks, R = Math.max(5, d.burst * 1.9), ground = d.ty;
    const mats = [], meshes = [];
    const own = (mesh) => (meshes.push(mesh), mesh);
    const mat = (m) => (mats.push(m), m);
    // beat 1: the dark, a black sheet just in front of the camera (drawn before the effects, after the world)
    const dimMat = mat(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
    const dim = own(new THREE.Mesh(dimGeometry, dimMat));
    dim.renderOrder = 2;
    dim.frustumCulled = false;
    this.scene.add(dim);
    // beat 2: the star, flat to the screen
    const star = new THREE.Group();
    star.position.set(d.tx, cy, d.tz);
    const glowMat = mat(additive(L.flare, 0.9)), lineMat = mat(additive(0xffffff, 1));
    const arms = [];
    for (const [angle, len] of [[0.5, 3.2], [0.5 + Math.PI, 2.6], [-0.95, 2.2], [-0.95 + Math.PI, 2.9]]) {
      for (const [m, w, order] of [[glowMat, 0.55, 11], [lineMat, 0.13, 12]]) {
        const ray = new THREE.Mesh(spikeGeometry, m);
        ray.rotation.z = angle;
        ray.renderOrder = order;
        ray.userData = { len: len * size, w: w * size * 0.12 };
        star.add(ray);
        arms.push(ray);
      }
    }
    // a soft glow faked with three faint stacked discs, then the blinding core
    const haloMat = mat(additive(L.flare, 0.3)), coreMat = mat(additive(0xffffff, 1));
    const halos = [1, 0.62, 0.36].map((k) => {
      const h = new THREE.Mesh(flareDiscGeometry, haloMat);
      h.userData.k = k;
      h.renderOrder = 11;
      star.add(h);
      return h;
    });
    const core = new THREE.Mesh(flareDiscGeometry, coreMat);
    core.renderOrder = 13;
    star.add(core);
    star.visible = false;
    this.scene.add(star);
    meshes.push(star);
    // beat 3: the dome over the impact, with streaks racing over it and a ring where it meets the ground
    const dome = new THREE.Group();
    dome.position.set(d.tx, ground, d.tz);
    const domeMat = mat(glow(L.dome, 0.4)), shellMat = mat(additive(L.dome, 0.3)), baseMat = mat(additive(0xffffff, 0.9));
    const domeMesh = new THREE.Mesh(domeGeometry, domeMat), shell = new THREE.Mesh(domeGeometry, shellMat);
    shell.scale.setScalar(1.06);
    const base = new THREE.Mesh(wideRingGeometry, baseMat);
    base.position.y = 0.15;
    domeMesh.renderOrder = shell.renderOrder = 9;
    base.renderOrder = 10;
    const streakMat = mat(additive(0xffffff, 0.8));
    const streaks = Array.from({ length: 16 }, () => {
      const st = new THREE.Mesh(sheetGeometry, streakMat);
      const ang = Math.random() * Math.PI * 2, up = 0.15 + Math.random() * 0.75;
      st.userData = { ang, up, spin: (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 1.6), len: 0.5 + Math.random() * 0.6 };
      st.renderOrder = 10;
      dome.add(st);
      return st;
    });
    dome.add(domeMesh, shell, base);
    dome.visible = false;
    this.scene.add(dome);
    meshes.push(dome);
    // beat 4: the art's lightning, bolt after bolt (see zap)
    const T = { dimIn: 0.15, star: 0.02, starEnd: 0.75, dome: 0.3, domeGrow: 0.45, domeEnd: 1.9, bolts: 0.55, boltsEnd: 2.3, dimOut: 2.0, end: 2.6 };
    let flared = false, domed = false, boltClock = 0;
    this.play(T.end, (age, dt) => {
      const cam = this.camera;
      // the dark
      const dark = age < T.dimIn ? age / T.dimIn : age < T.dimOut ? 1 : Math.max(0, 1 - (age - T.dimOut) / (T.end - T.dimOut));
      dimMat.opacity = 0.85 * dark;
      if (cam) {
        dim.position.copy(cam.position).add(cam.getWorldDirection(dim.userData.dir ??= new THREE.Vector3()).multiplyScalar(0.7));
        dim.quaternion.copy(cam.quaternion);
        star.quaternion.copy(cam.quaternion);
      }
      // the star
      if (age >= T.star && age < T.starEnd) {
        star.visible = true;
        if (!flared) {
          flared = true;
          s.burst(d.tx, cy, d.tz, 0xffffff, 30, 10);
          s.burst(d.tx, cy, d.tz, L.flare, 30, 8);
        }
        const k = Math.min(1, (age - T.star) / 0.07), out = Math.max(0, (age - 0.35) / (T.starEnd - 0.35));
        const shoot = 1 - (1 - k) ** 3;
        for (const r of arms) {
          r.scale.set(r.userData.w * (1 - out * 0.9), r.userData.len * shoot * (1 + out * 0.3), 1);
        }
        star.rotateZ(dt * 0.25);
        for (const h of halos) h.scale.setScalar(size * h.userData.k * (0.3 + 0.25 * shoot) * (1 - out * 0.6));
        core.scale.setScalar(size * (0.08 + 0.06 * shoot) * (1 - out * 0.8));
        glowMat.opacity = 0.9 * (1 - out);
        lineMat.opacity = 1 - out;
        haloMat.opacity = 0.3 * (1 - out);
        coreMat.opacity = 1 - out * out;
      } else star.visible = false;
      // the dome
      if (age >= T.dome && age < T.domeEnd) {
        dome.visible = true;
        if (!domed) {
          domed = true;
          this.ring(d.tx, d.tz, R * 1.3, L.dome, 0.7, ground);
          s.burst(d.tx, ground + 1, d.tz, L.dome, 40, R * 1.2);
        }
        const k = Math.min(1, (age - T.dome) / T.domeGrow), out = Math.max(0, (age - (T.domeEnd - 0.55)) / 0.55);
        const r = R * (1 - (1 - k) ** 3) * (1 + out * 0.15);
        dome.scale.setScalar(Math.max(0.01, r));
        domeMat.opacity = 0.4 * (1 - out) * (0.85 + 0.15 * Math.sin(age * 40));
        shellMat.opacity = 0.3 * (1 - out);
        baseMat.opacity = 0.9 * (1 - out);
        streakMat.opacity = 0.8 * (1 - out);
        for (const st of streaks) {
          // a streak runs round the dome at its own height, laid along the surface
          st.userData.ang += st.userData.spin * dt;
          const { ang, up, len } = st.userData, h = up, rr = Math.sqrt(Math.max(0, 1 - h * h));
          st.position.set(Math.cos(ang) * rr, h, Math.sin(ang) * rr);
          st.rotation.set(0, -ang, 0.6 * Math.sign(st.userData.spin));
          st.scale.set(0.02, 0.02, len);
        }
      } else dome.visible = false;
      // the lightning
      if (age >= T.bolts && age < T.boltsEnd) {
        boltClock -= dt;
        while (boltClock <= 0) {
          boltClock += 0.015 + Math.random() * 0.03;
          const a1 = Math.random() * Math.PI * 2, a2 = a1 + (Math.random() - 0.5) * 2.4;
          const h1 = Math.random() * 0.8;
          const rr = R * Math.sqrt(1 - h1 * h1);
          const from = new THREE.Vector3(d.tx + Math.cos(a1) * rr, ground + R * h1, d.tz + Math.sin(a1) * rr);
          const far = R * (1.1 + Math.random() * 1.2);
          const to = new THREE.Vector3(d.tx + Math.cos(a2) * far, ground + Math.random() * R * 0.4, d.tz + Math.sin(a2) * far);
          this.zap(from, to, L.bolt, L.boltCore, { thick: 0.5, spread: R * 0.22, life: 0.22 + Math.random() * 0.18 });
          s.burst(to.x, to.y, to.z, L.bolt, 4, 3);
        }
      }
    }, () => {
      for (const m of meshes) this.scene.remove(m);
      for (const m of mats) m.dispose();
    });
    this.game.emit('tremor', { intensity: 1, x: d.tx, z: d.tz, source: 'skill' });
  }

  /**
   * An X mark cleaves (see Actives.cleaveBladeMark): the finale (bladeFinale) at the heart of the X, a sheet
   * of the art's dark with its bright rim and a white core torn along the whole path with lightning
   * crackling off it, rings and a crater blast at the impact point.
   */
  bladeXCleave(d) {
    const s = this.sparks, L = BLADE_LOOKS[d.look] ?? BLADE_LOOKS.divine, size = Math.max(4, d.burst * 1.35);
    const cy = d.ty + size * 0.6 + size * 0.4;
    this.bladeFinale(d, L, cy, size);
    const a = new THREE.Vector3(d.x, this.y(d.x, d.z) + 1, d.z), b = new THREE.Vector3(d.tx, d.ty + 1, d.tz);
    // the sheet starts a few tiles down the path: the camera sits behind the caster, near its start
    a.lerp(b, Math.min(0.5, 5 / Math.max(1, d.length)));
    const rimMat = glow(L.edge, 0.8), bodyMat = glow(L.dark, 0.95), coreMat = glow(0xffffff, 1);
    const rimSheet = this.sheet(a, b, 1.8, 0.2, rimMat), body = this.sheet(a, b, 1.3, 0.1, bodyMat), core = this.sheet(a, b, 0.12, 0.14, coreMat);
    body.renderOrder = 6;
    core.renderOrder = 7;
    for (let k = 0; k <= d.length; k += 1.2) {
      const q = a.clone().lerp(b, k / Math.max(1, d.length));
      s.burst(q.x, q.y, q.z, k % 2.4 < 1.2 ? L.edge : L.flare, 3, 4);
    }
    [0xffffff, L.flare, L.edge].forEach((hex, i) => this.ring(d.tx, d.tz, d.burst * (1 + i * 0.4), hex, 0.45 + i * 0.15, d.ty));
    this.impact(d.tx, d.tz, d.burst);
    this.play(0.75, (age, dt) => {
      const k = age / 0.75;
      if (age < 0.6 && Math.random() < dt * 45) {
        const q = a.clone().lerp(b, Math.random());
        this.zap(q, q.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3 - 0.8, (Math.random() - 0.5) * 4)), L.bolt, L.boltCore, { thick: 0.25, life: 0.12 + Math.random() * 0.15 });
      }
      rimSheet.scale.y = 1.8 * (1 + k * 0.6);
      body.scale.y = 1.3 * (1 - k);
      rimMat.opacity = 0.8 * (1 - k);
      bodyMat.opacity = 0.95 * (1 - k);
      coreMat.opacity = 1 - k;
    }, () => this.drop([rimSheet, body, core], [rimMat, bodyMat, coreMat]));
  }

  /**
   * While a sword art gathers (the stance on the ground, the charge in the air): Dimensional Cleave
   * wraps the caster in tearing black wisps under a black sun with a violet halo; Divine Departure in
   * crimson and gold sparks, with rings of red Haki turning round them. Grows with the charge.
   */
  updateBladeCharge(dt, clock) {
    const b = this.game.actives?.blade, p = this.game.player;
    const gathering = b && (b.phase === 'pose' || b.phase === 'charge');
    if (this.bladeOrb && (!gathering || this.bladeOrb.look !== b.look)) {
      this.scene.remove(this.bladeOrb.group);
      for (const m of this.bladeOrb.mats) m.dispose();
      this.bladeOrb = null;
    }
    if (!gathering) return;
    const L = BLADE_LOOKS[b.look] ?? BLADE_LOOKS.divine, y = p.y ?? this.y(p.x, p.z);
    const k = b.phase === 'charge' ? Math.min(1, b.t / (b.time ?? 3)) : Math.min(1, b.t / 0.42);
    if (!this.bladeOrb) {
      const group = new THREE.Group(), mats = [];
      if (L.ink) {
        const sunMat = glow(L.dark, 0.95), haloMat = glow(L.edge, 0.6);
        const sun = new THREE.Mesh(puffGeometry, sunMat), halo = new THREE.Mesh(verticalRingGeometry, haloMat);
        sun.renderOrder = 7;
        halo.scale.setScalar(1.25);
        group.add(sun, halo);
        mats.push(sunMat, haloMat);
      } else {
        L.rings.forEach((hex, i) => {
          const mat = glow(hex, 0.6), ringMesh = new THREE.Mesh(verticalRingGeometry, mat);
          ringMesh.userData.spin = (i % 2 ? -1 : 1) * (2 + i);
          ringMesh.scale.setScalar(1 + i * 0.35);
          ringMesh.renderOrder = 6;
          group.add(ringMesh);
          mats.push(mat);
        });
      }
      this.scene.add(group);
      this.bladeOrb = { group, mats, look: b.look };
    }
    const { group } = this.bladeOrb;
    if (L.ink) {
      // the black sun hangs over the caster's head and swells; its halo turns slowly
      group.position.set(p.x, y + 3.2 + k * 0.5, p.z);
      group.scale.setScalar(0.2 + k * (b.air ? 0.6 : 0.35));
      group.children[1].rotation.y = clock * 0.6;
    } else {
      // red Haki rings turn round the caster's body
      group.position.set(p.x, y + 1.1, p.z);
      group.scale.setScalar(0.9 + k * (b.air ? 1.2 : 0.6));
      group.children.forEach((r, i) => {
        r.rotation.y += r.userData.spin * dt;
        r.rotation.x = Math.sin(clock * 1.7 + i) * 0.5;
      });
    }
    // what is thrown off as it gathers
    const s = this.sparks, rate = (b.air ? 40 : 30) * (0.4 + k);
    if (Math.random() < dt * rate) {
      const ang = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 0.8;
      if (L.ink) s.one(Math.random() < 0.6 ? 'square' : 'swirl', p.x + Math.cos(ang) * r, y + 0.2 + Math.random() * 1.8, p.z + Math.sin(ang) * r, Math.random() < 0.75 ? L.dark : L.edge, { vx: Math.cos(ang) * 0.6, vy: 2.5 + Math.random() * 2.5, vz: Math.sin(ang) * 0.6, life: 0.9, size: 0.14 + Math.random() * 0.2, spin: 5 });
      else s.one(Math.random() < 0.5 ? 'swirl' : 'square', p.x + Math.cos(ang) * r, y + 0.2 + Math.random() * 1.8, p.z + Math.sin(ang) * r, Math.random() < 0.6 ? L.edge : L.accent, { vx: -Math.sin(ang) * 2, vy: 1.5 + Math.random() * 2, vz: Math.cos(ang) * 2, life: 0.6, size: 0.25 + Math.random() * 0.3, spin: 8 });
    }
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
      const palette = d.look === 'haki' ? hakiPalette(d.rank, d.ex) : null;
      const hex = palette?.primary ?? colourOf(d.look, d.id), y = (p.y ?? this.y(p.x, p.z));
      if (d.kind === 'burst') {
        this.ring(p.x, p.z, d.r, hex, 0.5, y);
        if (d.look === 'haki') {
          this.ring(p.x, p.z, d.r * 0.65, palette.core, 0.4, y);
          this.ring(p.x, p.z, d.r * 1.1, palette.accent, 0.35, y);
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
    } else if (type === 'herodescentleap') {
      // Hero Descent Part 1 (Leap): shatters launch earth with golden-crimson shockwave rings & stone chunks
      const y = d.y ?? this.y(d.x, d.z), r = d.radius ?? 3.4;
      this.ring(d.x, d.z, r, 0xffd24a, 0.45, y);
      this.ring(d.x, d.z, r * 1.35, 0x8f6e52, 0.65, y);
      s.burst(d.x, y + 0.35, d.z, 0xffd24a, 24, r * 1.5);
      this.impact(d.x, d.z, r * 0.6);
      return;
    } else if (type === 'herodescent') {
      // Hero Descent S-Rank impact: colossal golden-crimson shockwave dome, triple aura rings, and flying stone chunks
      const y = d.y ?? this.y(d.x, d.z), r = d.radius ?? 12;
      this.ring(d.x, d.z, r, 0xffd24a, 0.55, y);
      this.ring(d.x, d.z, r * 1.3, 0xff5a3a, 0.75, y);
      this.ring(d.x, d.z, r * 1.65, 0xffffff, 0.9, y);
      s.burst(d.x, y + 0.5, d.z, 0xffd24a, 42, r * 1.8);
      this.impact(d.x, d.z, r * 0.85);
      return;
    } else if (type === 'sonicboom') {
      // Mid-air supersonic sonic boom ring + Mach wind sparks around the flyer
      const y = (d.y ?? this.y(d.x, d.z)) + 0.8;
      const hex = d.fire ? 0xffb347 : 0xc8f6ff;
      this.ring(d.x, d.z, d.radius ?? 4.2, hex, 0.35, y);
      this.ring(d.x, d.z, (d.radius ?? 4.2) * 1.4, 0xffffff, 0.48, y);
      s.burst(d.x, y, d.z, hex, 26, 5.5);
      // A Double Burst also throws Mach discs across the line of flight: one as it lights, then two
      // (the second further back and wider) as its second shockwave kicks the flyer forward, with a
      // wake of gusts torn back behind them.
      if (d.burst && Number.isFinite(d.heading)) {
        const R = d.radius ?? 4.5, fx = Math.sin(d.heading), fz = Math.cos(d.heading);
        const discs = d.burst === 2 ? [[0, R * 0.35, 0xffffff, 0.4], [-1.8, R * 0.6, hex, 0.62]] : [[0.4, R * 0.32, hex, 0.34]];
        for (const [ahead, r, c, life] of discs) {
          this.ring(d.x + fx * ahead, d.z + fz * ahead, r, c, life, y - 0.12);
          this.rings[this.rings.length - 1].mesh.rotation.set(Math.PI / 2, d.heading, 0, 'YXZ');
        }
        for (let i = 0, n = d.burst === 2 ? 18 : 8; i < n; i++) {
          const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * R * 0.3, push = 7 + Math.random() * 7;
          s.one('swirl', d.x + Math.cos(a) * r * fz, y + Math.sin(a) * r, d.z - Math.cos(a) * r * fx, i % 3 ? hex : 0xffffff, {
            vx: -fx * push, vy: Math.sin(a) * 1.2, vz: -fz * push, life: 0.35 + Math.random() * 0.25, size: 0.3 + Math.random() * 0.3, spin: 8,
          });
        }
      }
      return;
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
      return void this.burstFx(d);
    } else if (type === 'magicimpact') {
      return void this.magicImpactFx(d);
    } else if (type === 'weaponfx') {
      return void this.meleeWeaponFx(d);
    } else if (type === 'arrowhit') {
      return void this.arrowHitFx(d);
    } else if (type === 'skillstruck') {
      if (d.look === 'decree') this.decree(d);
      else if (d.look === 'still') this.stillness(d);
    } else if (type === 'bladeart') {
      return void this.bladeArtFx(d);
    } else if (type === 'bladexcleave') {
      return void this.bladeXCleave(d);
    } else if (type === 'skillline') {
      if (!d.look || d.look === 'quake') this.fissure(d);
      else this.slashWave(d);
    }
    else if (type === 'skillcone') this.breath(d);
    else if (type === 'lightning') {
      const arcHex = d.look === 'stars' ? 0xfff2a8 : d.look === 'space' ? 0xd946ef : d.look === 'decree' ? 0xf6c8ff : LOOKS.lightning;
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
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(jag), new THREE.LineBasicMaterial({ color: arcHex, transparent: true, fog: false }));
      line.renderOrder = 6;
      this.scene.add(line);
      this.flashes.push({ line, life: 0.34 });
      for (const q of pts.slice(1)) s.burst(q.x, q.y, q.z, arcHex, 8, 2.6);
    } else if (type === 'dodge') s.burst(p.x, (p.y ?? 0) + 1, p.z, 0xffffff, 6, 1.6);
    else if (type === 'hit' && data_crit(d)) s.burst(d.at.x, d.at.y, d.at.z, 0xffd24a, 10, 3.2);
  }

  update(dt, clock) {
    const g = this.game, act = g.actives, p = g.player;
    this.sparks.update(dt);
    this.updateBladeCharge(dt, clock);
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
    for (const z of [...this.zaps]) {
      z.life -= dt;
      if (z.life <= 0) this.dropZap(z);
      else for (const p of z.parts) p.visible = Math.random() > 0.12;
    }
    // bolts in flight (archetype-specific 3D projectiles oriented along full 3D velocity)
    for (const [shot, entry] of this.bolts) if (!act.shots.includes(shot)) {
      this.scene.remove(entry.group);
      for (const mat of entry.materials) mat.dispose();
      this.bolts.delete(shot);
    }
    for (const shot of act.shots) {
      let entry = this.bolts.get(shot);
      const hex = colourOf(shot.look, shot.id);
      if (!entry) {
        entry = this.buildShotFx(shot, hex);
        this.bolts.set(shot, entry);
      }
      entry.group.position.set(shot.x, shot.y, shot.z);
      BOLT_DIR.set(shot.vx, shot.vy ?? 0, shot.vz);
      if (BOLT_DIR.lengthSq() > 1e-6) {
        BOLT_DIR.normalize();
        entry.group.quaternion.setFromUnitVectors(FWD, BOLT_DIR);
      }
      for (let i = 0; i < entry.spinParts.length; i++) {
        const sp = entry.spinParts[i];
        if (shot.look === 'quake') {
          sp.rotation.x += dt * 7;
          sp.rotation.y += dt * 5;
        } else {
          sp.rotation.z += dt * (i % 2 ? -9 : 9);
          sp.rotation.y += dt * (i % 2 ? 6 : -6);
        }
      }
      if (shot.look === 'blackhole') {
        const col = Math.random() < 0.45 ? 0xfff6d6 : Math.random() < 0.7 ? 0xffc94a : 0xd93870;
        this.sparks.one('square', shot.x + (Math.random() - 0.5) * 0.6, shot.y + (Math.random() - 0.5) * 0.4, shot.z + (Math.random() - 0.5) * 0.6, col, { vy: 0.2, life: 0.32, size: 0.2, spin: 8 });
      } else if (shot.look === 'frost') {
        this.sparks.one('square', shot.x, shot.y, shot.z, Math.random() < 0.4 ? 0xffffff : 0x9fe0ff, { vy: -0.3, life: 0.34, size: 0.18, spin: 6 });
      } else if (shot.look === 'lightning') {
        this.sparks.one('square', shot.x + (Math.random() - 0.5) * 0.4, shot.y + (Math.random() - 0.5) * 0.4, shot.z + (Math.random() - 0.5) * 0.4, Math.random() < 0.5 ? 0xffffff : 0x6ecbff, { vy: 0.5, life: 0.22, size: 0.18, spin: 12 });
      } else if (shot.look === 'quake') {
        this.sparks.one('square', shot.x, shot.y, shot.z, Math.random() < 0.5 ? 0x8a725c : 0xff8a2a, { vy: 0.8, life: 0.4, size: 0.22, gravity: 8, spin: 6 });
      } else if (shot.look === 'wail') {
        this.sparks.one('swirl', shot.x, shot.y, shot.z, Math.random() < 0.5 ? 0x6ee7ff : 0xb37aff, { vy: 0.3, life: 0.35, size: 0.34, spin: 10 });
      } else if (shot.look === 'void') {
        this.sparks.one('swirl', shot.x, shot.y, shot.z, Math.random() < 0.35 ? 0x1a082b : 0xc084fc, { vy: 0.2, life: 0.36, size: 0.28, spin: 8 });
      } else if (shot.look === 'stars' || shot.look === 'space' || shot.look === 'decree' || shot.look === 'giantbane') {
        const starCol = shot.look === 'space' ? (Math.random() < 0.5 ? 0xff77c8 : 0x8a5cff) : Math.random() < 0.5 ? 0xfff6d6 : hex;
        this.sparks.one('square', shot.x + (Math.random() - 0.5) * 0.4, shot.y + (Math.random() - 0.5) * 0.4, shot.z + (Math.random() - 0.5) * 0.4, starCol, { vy: 0.35, life: 0.38, size: 0.22, spin: 8 });
      } else {
        this.sparks.one('swirl', shot.x, shot.y, shot.z, hex, { vy: 0.4, life: 0.35, size: 0.26, spin: 4 });
      }
    }
    // Glowing trails on high-tier bows and enchanted arrows in flight
    for (const a of g.arrows) {
      const theme = BOW_FX_THEMES[a.bowId];
      if (!theme && !a.edge) continue;
      const col = theme?.color ?? (a.edge === 'ember' ? 0xff6a1a : a.edge === 'frost' ? 0x9fe0ff : 0x66c978);
      if (Math.random() < 0.85) {
        this.sparks.one(theme ? 'square' : 'swirl', a.x, a.y, a.z, col, { vy: 0.15, life: 0.28, size: theme ? 0.18 : 0.14, spin: 8 });
      }
    }
    // zones: a ring where they strike, and what falls into them
    for (const [zone, m] of this.marks) if (!act.zones.includes(zone)) {
      this.drop([...m.meshes, ...(m.falling?.values() ?? [])], m.materials);
      this.marks.delete(zone);
    }
    for (const zone of act.zones) {
      const haki = zone.look === 'haki' ? hakiPalette(zone.hakiStage, zone.hakiEx) : null;
      const hex = haki?.primary ?? colourOf(zone.look, zone.id);
      let m = this.marks.get(zone);
      if (!m) m = this.markZone(zone, hex);
      const y = zone.self
        ? (p.y ?? this.y(p.x, p.z))
        : (Number.isFinite(zone.startY) ? Math.min(zone.startY, zone.y ?? zone.startY) : Number.isFinite(zone.y) ? zone.y : this.y(zone.x, zone.z));
      m.ring.position.set(zone.x, y + 0.12, zone.z);
      const visR = zone.r;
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
      if (zone.look === 'thunder') {
        if (m.stormCloud) {
          m.stormCloud.position.set(zone.x, y + 8.5, zone.z);
          m.stormCloud.rotation.y = clock * 0.55;
          m.stormCloud.scale.setScalar(Math.max(0.72, zone.r / 5.2));
          if (m.stormCoreMat) {
            m.stormCoreMat.opacity = 0.38 + (Math.random() < 0.22 ? 0.58 : Math.abs(Math.sin(clock * 14)) * 0.35);
          }
          m.stormShadow.position.set(zone.x, y + 0.05, zone.z);
          m.stormShadow.scale.setScalar(zone.r * 0.92);
          m.stormGlow.position.set(zone.x, y + 0.16, zone.z);
          m.stormGlow.scale.setScalar(zone.r * (0.45 + Math.abs(Math.sin(clock * 9)) * 0.52));
        }
        // Slanted driving storm rain streaks beneath the thunderhead + rising static charge
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
          this.sparks.one('square', zone.x + Math.cos(a) * r - 1.2, y + 8.0, zone.z + Math.sin(a) * r, Math.random() < 0.35 ? 0x8be2ff : 0x627ea3, { vx: 2.2, vy: -14, life: 0.55, size: 0.12 });
        }
        if (Math.random() < 0.65) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
          this.sparks.one('square', zone.x + Math.cos(a) * r, y + 0.45, zone.z + Math.sin(a) * r, Math.random() < 0.3 ? 0xfff2a8 : 0x6ecbff, { vy: 2.8, life: 0.25, size: 0.2 });
        }
      }
      if (zone.look === 'haki' && Math.random() < 0.75) {
        const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 4;
        const color = Math.random() < 0.2 ? haki.core : Math.random() < 0.55 ? haki.primary : haki.accent;
        this.sparks.one('swirl', zone.x + Math.cos(a) * r, y + 0.6, zone.z + Math.sin(a) * r, color, { vx: Math.cos(a) * 6, vy: 1.5, vz: Math.sin(a) * 6, life: 0.4, size: 0.35, spin: 8 });
      }
      if (zone.look === 'blackhole' && m.bhGroup) {
        // Two-stage Black Hole visuals:
        // 1) Floats above impact (`zone.y = floatY`) while expanding small -> big.
        // 2) Once large, descends downward into the ground (`zone.y = floatY - sink`) and collapses to vanish at expire.
        m.age = (m.age ?? 0) + dt;
        const fullR = zone.maxR ?? zone.r;
        const gScale = zone.growth ?? Math.min(1, 0.24 + 0.76 * (m.age / (zone.maxLife || 3.5)));
        const fadeOut = zone.t < 0.35 ? Math.max(0.05, zone.t / 0.35) : 1;
        const pulse = 1 + Math.sin(clock * 8) * 0.05;
        const surfaceY = Number.isFinite(zone.startY) ? zone.startY : y;
        const centerY = Number.isFinite(zone.y) ? zone.y : surfaceY + Math.max(1.2, fullR * 0.24);
        m.bhGroup.position.set(zone.x, centerY, zone.z);
        m.bhGroup.rotation.set(0.18, 0, -0.14);
        m.bhGroup.scale.setScalar((0.28 + 0.92 * gScale) * fadeOut * pulse);
        m.bhCore.scale.setScalar(Math.max(0.95, fullR * 0.28) * pulse);
        m.bhDiskCream.rotation.y = clock * 4.5;
        m.bhDiskGold.rotation.y = clock * 3.2;
        m.bhDiskCrimson.rotation.y = -clock * 2.1;
        m.bhLensA.rotation.y = clock * 0.7;
        m.bhLensB.rotation.y = -clock * 0.9;
        m.bhLensC.rotation.y = clock * 0.7 + Math.PI / 2;
        m.bhDebris.rotation.y = clock * 2.8;
        m.bhDebris.rotation.z = Math.sin(clock * 2) * 0.18;
        m.bhShadow.position.set(zone.x, Math.min(surfaceY, centerY) + 0.05, zone.z);
        m.bhShadow.scale.setScalar(Math.max(0.8, zone.r * 0.9) * fadeOut);
        // Spiraling Pic-2 palette cosmic debris and sunken earth chunks plunged down into the center
        const sparkCount = gScale > 0.6 ? 3 : 2;
        for (let k = 0; k < sparkCount; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.max(1.0, zone.r) * (0.45 + Math.random() * 0.7);
          const sx = zone.x + Math.cos(a) * r, sz = zone.z + Math.sin(a) * r;
          const sy = centerY + 0.4 + Math.random() * (1.2 + gScale * 1.2);
          const col = k === 2 ? 0x6b5340 : Math.random() < 0.35 ? 0xfff6d6 : Math.random() < 0.7 ? 0xffc94a : 0xd93870;
          const tangX = -Math.sin(a) * 3.6 - Math.cos(a) * 7.5;
          const tangZ = Math.cos(a) * 3.6 - Math.sin(a) * 7.5;
          this.sparks.one(k === 0 ? 'square' : 'swirl', sx, sy, sz, col, {
            vx: tangX, vy: (centerY - sy) * 2.8 - 1.4, vz: tangZ, life: 0.42, size: (k === 0 ? 0.2 : 0.32) * (0.65 + 0.55 * gScale) * fadeOut, spin: 11,
          });
        }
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
    if (act.dash) this.sparks.one('square', p.x, py + 0.75, p.z, 0xdff6ff, { vy: 0.25, life: 0.18, size: 0.12 });
  }
}

const data_crit = (d) => !!d?.crit && !!d.at;
