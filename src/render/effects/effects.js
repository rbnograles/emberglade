import * as THREE from 'three';

const dummy = new THREE.Object3D();

// by the first word of the object's id: wood for trees, grey for stone, leaf green, earth, brick red, coral
const HIT_COLORS = { tree: 0x8a5a34, rock: 0x9a9fa6, boulder: 0x9a9fa6, pebble: 0x9a9fa6, stone: 0x9a9fa6, slate: 0x6f7c8c, soil: 0x8f633f, dirt: 0x8f633f, bush: 0x6cc257, tallgrass: 0x6cc257, flower: 0x6cc257, brick: 0xb86e50, tile: 0xc9603f, coral: 0xf0728a };

// Pure presentation choice shared by the renderer and tests.
export function hitEffect(object = '', destroyed = false) {
  const family = object.split('_')[0];
  return {
    color: HIT_COLORS[family] ?? 0xa8743c,
    cubes: destroyed ? 16 : 6,
    sparks: destroyed ? 10 : 4,
  };
}

// Little cubes that burst out when something is hit or picked.
export class Particles {
  constructor(scene, count = 96) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshLambertMaterial(), count);
    this.mesh.frustumCulled = false;
    this.items = Array.from({ length: count }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() }));
    this.next = 0;
    this.color = new THREE.Color();
    for (let i = 0; i < count; i++) this.mesh.setColorAt(i, this.color);
    scene.add(this.mesh);
  }

  burst(x, y, z, hex, n = 8) {
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.items.length;
      const it = this.items[i];
      it.life = 0.5 + Math.random() * 0.3;
      it.p.set(x + (Math.random() - 0.5) * 0.5, y + Math.random() * 0.6, z + (Math.random() - 0.5) * 0.5);
      it.v.set((Math.random() - 0.5) * 3, 2 + Math.random() * 2.5, (Math.random() - 0.5) * 3);
      this.mesh.setColorAt(i, this.color.setHex(hex));
    }
    this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt) {
    this.items.forEach((it, i) => {
      if (it.life > 0) {
        it.life -= dt;
        it.v.y -= 12 * dt;
        it.p.addScaledVector(it.v, dt);
      }
      dummy.position.copy(it.p);
      dummy.scale.setScalar(it.life > 0 ? Math.min(1, it.life * 4) : 0);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const LIGHTS = 3, VILLAGE_LIGHTS = 9, FLAMES = 8;

// Flickering flames on campfires, with point lights on the nearest few.
export class Fires {
  constructor(scene) {
    this.lights = [];
    for (let i = 0; i < LIGHTS + VILLAGE_LIGHTS; i++) {
      const l = new THREE.PointLight(0xff8a3a, 0, 14, 1.4);
      l.visible = i < LIGHTS;
      scene.add(l);
      this.lights.push(l);
    }
    this.flames = [];
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < FLAMES; i++) {
      const g = new THREE.Group();
      const outer = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff8a2a }));
      const inner = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffe27a }));
      g.add(outer, inner);
      g.visible = false;
      scene.add(g);
      this.flames.push({ g, outer, inner });
    }
  }

  update(fires, px, pz, t, night) {
    fires.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
    const lit = fires.slice(0, LIGHTS);
    // Light the entrances and pier first, then fill the gaps along the streets.
    for (const landmarks of [true, false]) {
      for (const fire of fires) {
        if (lit.length === this.lights.length) break;
        if (!fire.warm || !fire.post || !!fire.landmark !== landmarks || Math.hypot(fire.x - px, fire.z - pz) > 62) continue;
        if (lit.some(l => Math.hypot(l.x - fire.x, l.z - fire.z) < 9 && Math.abs(l.y - fire.y) < 4)) continue;
        lit.push(fire);
      }
    }
    this.flames.forEach((f, i) => {
      const fire = fires[i];
      f.g.visible = !!fire && !fire.lantern; // lanterns glow without a flame
      if (!fire || fire.lantern) return;
      const flick = Math.sin(t * 11 + i * 2) * 0.5 + Math.sin(t * 17 + i) * 0.5;
      f.g.position.set(fire.x, fire.y + 0.3, fire.z);
      f.outer.scale.set(0.3, 0.45 + flick * 0.08, 0.3);
      f.outer.position.y = 0.2 + flick * 0.04;
      f.inner.scale.set(0.16, 0.3 + flick * 0.1, 0.16);
      f.inner.position.y = 0.16;
      f.g.rotation.y = t * 1.5 + i;
    });
    this.lights.forEach((l, i) => {
      const fire = lit[i];
      if (i >= LIGHTS) l.visible = !!fire;
      if (!fire) {
        l.intensity = 0;
        return;
      }
      l.position.set(fire.x, fire.y + 1.1, fire.z);
      l.color.setHex(fire.warm ? 0xffa047 : fire.lantern ? 0xbfefff : 0xff8a3a);
      l.intensity = (fire.warm ? (fire.post ? 3.2 : 1.8) : fire.lantern ? 0.8 : 1)
        * (night ? 11 : 3) * (1 + Math.sin(t * 13 + i * 3) * 0.08);
    });
  }
}

const SQUARE_URL = new URL('../../../assets/kenney_voxel-pack/PNG/Particles/square_white.png', import.meta.url).href;
const SWIRL_URL = new URL('../../../assets/kenney_voxel-pack/PNG/Particles/swirl_white.png', import.meta.url).href;
const AURA_FLAME_URL = new URL('../../../assets/aura/aura_flame.png', import.meta.url).href;
const AURA_FIRE_URL = new URL('../../../assets/aura/aura_flame_fire.png', import.meta.url).href;
const AURA_WISP_URL = new URL('../../../assets/aura/aura_wisp.png', import.meta.url).href;

// Flat pixel sprites that always face the camera: square sparks that fly out and fall, swirls
// that drift upward turning, and smooth anime-style rising flames and glowing wisps for player
// auras. They mark the moments that matter on top of the little cubes used for everyday hits.
export class Sparks {
  /**
   * Creates a pooled camera-facing sprite particle system for hit sparks, world swirls, and player auras.
   *
   * How: Preloads crisp pixel textures (`square`, `swirl` with `NearestFilter`) and smooth aura
   * textures (`auraFlame`, `auraWisp` with `LinearFilter`), then allocates a fixed ring buffer of
   * `THREE.Sprite` instances added once to the scene.
   * Why: Pooling avoids per-frame GPU buffer/material allocations and stays within pre-warmed
   * shader budgets while supporting both blocky voxel sparks and sleek rising aura flames.
   * Benefits:
   * - Zero runtime garbage collection when spawning aura flames and wisps every frame.
   * - Respects `this.limit` automatically for quality scaling on weaker devices.
   * - Preserves crisp nearest-neighbor filtering on existing pixel sparks and world swirls.
   *
   * @param {THREE.Scene} scene - The Three.js scene that owns the pooled sprites.
   * @param {number} [count=160] - Maximum pooled sprite count.
   */
  constructor(scene, count = 160) {
    const load = (url, smooth = false) => {
      const t = new THREE.TextureLoader().load(url);
      t.magFilter = t.minFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    this.maps = {
      square: load(SQUARE_URL, false),
      swirl: load(SWIRL_URL, false),
      auraFlame: load(AURA_FLAME_URL, true),
      auraFire: load(AURA_FIRE_URL, true),
      auraWisp: load(AURA_WISP_URL, true),
    };
    this.items = Array.from({ length: count }, () => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.maps.square, transparent: true, depthWrite: false, fog: false }));
      sprite.visible = false;
      sprite.renderOrder = 6;
      scene.add(sprite);
      return {
        sprite,
        life: 0,
        span: 1,
        v: new THREE.Vector3(),
        gravity: 0,
        spin: 0,
        size: 0.2,
        aspect: 1,
        opacity: 1,
        growY: 0,
      };
    });
    this.next = 0;
    this.limit = count;
  }

  /**
   * Emits one pooled sprite particle from the ring buffer.
   *
   * How: Configures the next pooled `THREE.Sprite` with the selected texture map, tint color,
   * blending mode, initial orientation, velocity, scale ratio, and lifetime envelope.
   * Why: Centralizes all sprite spawning through one zero-allocation path so both legacy pixel
   * effects and rising anime-style player aura particles share the same pool and quality cap.
   * Benefits:
   * - Supports slender vertical flames (`aspect`, `growY`, controlled `rotation`) without
   *   changing default behavior for existing `square` and `swirl` callers.
   * - Lets luminous accent wisps use additive blending while normal blending keeps aura colors
   *   vivid against bright daylight terrain.
   *
   * @param {'square'|'swirl'|'auraFlame'|'auraWisp'} kind - Texture key in `this.maps`.
   * @param {number} x - World X position.
   * @param {number} y - World Y position.
   * @param {number} z - World Z position.
   * @param {number} hex - RGB hex tint color (`0xRRGGBB`).
   * @param {object} [opts] - Particle motion and appearance overrides.
   * @param {number} [opts.vx=0] - X velocity in tiles/s.
   * @param {number} [opts.vy=0] - Y velocity in tiles/s.
   * @param {number} [opts.vz=0] - Z velocity in tiles/s.
   * @param {number} [opts.life=0.7] - Particle lifetime in seconds.
   * @param {number} [opts.size=0.22] - Base vertical scale in world units.
   * @param {number} [opts.gravity=0] - Downward acceleration in tiles/s^2.
   * @param {number} [opts.spin=0] - Angular velocity in rad/s.
   * @param {number} [opts.aspect=1] - Width-to-height ratio applied to `scale.x`.
   * @param {number} [opts.rotation] - Initial Z rotation in radians (defaults to random full turn).
   * @param {number} [opts.opacity=1] - Peak opacity multiplier (0..1).
   * @param {boolean} [opts.additive=false] - True to render with `THREE.AdditiveBlending`.
   * @param {number} [opts.growY=0] - Extra vertical stretch factor over the particle's lifetime.
   * @returns {void}
   */
  one(kind, x, y, z, hex, {
    vx = 0,
    vy = 0,
    vz = 0,
    life = 0.7,
    size = 0.22,
    gravity = 0,
    spin = 0,
    aspect = 1,
    rotation = Math.random() * Math.PI * 2,
    opacity = 1,
    additive = false,
    growY = 0,
  } = {}) {
    const it = this.items[this.next];
    // limit: how many of the sprites are used (the quality level may draw fewer)
    this.next = (this.next + 1) % Math.min(this.limit, this.items.length);
    const mat = it.sprite.material;
    mat.map = this.maps[kind] ?? this.maps.square;
    mat.color.setHex(hex);
    mat.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    mat.rotation = rotation;
    it.sprite.position.set(x, y, z);
    it.sprite.visible = true;
    it.v.set(vx, vy, vz);
    it.life = it.span = life;
    it.size = size;
    it.gravity = gravity;
    it.spin = spin;
    it.aspect = aspect;
    it.opacity = opacity;
    it.growY = growY;
  }

  // Square sparks thrown outward from a point, falling back down: a blow landing.
  burst(x, y, z, hex, n = 10, force = 3.2) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, f = force * (0.4 + Math.random() * 0.6);
      this.one('square', x, y, z, hex, { vx: Math.cos(a) * f, vy: 1.5 + Math.random() * 3, vz: Math.sin(a) * f, life: 0.45 + Math.random() * 0.3, size: 0.14 + Math.random() * 0.12, gravity: 11, spin: (Math.random() - 0.5) * 10 });
    }
  }

  // Swirls rising in a ring around a point: something good has happened here.
  rise(x, y, z, hex, n = 14, radius = 0.7, height = 2.2) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, r = radius * (0.7 + Math.random() * 0.5);
      this.one('swirl', x + Math.cos(a) * r, y + Math.random() * 0.5, z + Math.sin(a) * r, hex, {
        vx: -Math.sin(a) * 0.9, vy: height * (0.5 + Math.random() * 0.5), vz: Math.cos(a) * 0.9,
        life: 0.9 + Math.random() * 0.6, size: 0.26 + Math.random() * 0.16, spin: 3 + Math.random() * 3,
      });
    }
  }

  // A single slow mote drifting up: a beacon, or a keeper gathering itself.
  mote(x, y, z, hex, spread = 0.4) {
    this.one('swirl', x + (Math.random() - 0.5) * spread * 2, y, z + (Math.random() - 0.5) * spread * 2, hex, {
      vy: 0.9 + Math.random() * 0.8, life: 1.1 + Math.random() * 0.7, size: 0.2 + Math.random() * 0.12, spin: 2.5,
    });
  }

  /**
   * Emits one rising anime-style energy flame or glowing ember wisp around a character.
   *
   * How: Places the particle on a hollow circular ring (`radius * 0.65..1.15`) around `(x, z)`
   * rather than directly over the character's face, then selects either a slender upright
   * `auraFlame` (62% chance, normal blending for rich daylight saturation) or a luminous
   * `auraWisp` spark (38% chance, additive blending for crisp highlight glints) with gentle
   * upward drift and subtle inward-swirling motion.
   * Why: Replaces chunky square `swirl_white.png` potion spirals on player Presence / Fear Auras
   * and buff auras with sleek rising energy flames that frame the character without blocking the
   * camera or obscuring armor details.
   * Benefits:
   * - Keeps the character's face and silhouette readable from close third-person angles.
   * - Supports dual-tone aura palettes (`hex` + `accent`) like `repel_rare` purple and gold.
   * - Leaves world beacons, keepers, and skill swirl particles untouched.
   *
   * @param {number} x - Character world X coordinate.
   * @param {number} y - Base world Y coordinate near the character's feet/legs.
   * @param {number} z - Character world Z coordinate.
   * @param {number} hex - Primary aura hex color (`0xRRGGBB`).
   * @param {object} [opts] - Aura emission parameters.
   * @param {number} [opts.accent] - Optional secondary hex color for accent wisps and mixed flames.
   * @param {number} [opts.radius=0.52] - Ring radius around the character in world units.
   * @param {number} [opts.intensity=1] - Visual intensity scalar (e.g. 0.65..1.2 from `auraVisual`).
   * @param {boolean} [opts.fire=false] - True to render pre-shaded multi-tone anime fire plumes (`auraFire`).
   * @returns {void}
   */
  aura(x, y, z, hex, { accent = null, radius = 0.52, intensity = 1, fire = false } = {}) {
    const angle = Math.random() * Math.PI * 2;
    const r = radius * (0.68 + Math.random() * 0.52);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const scaleBoost = 0.9 + Math.min(0.38, Math.max(0, intensity - 0.65) * 0.5);
    const isFlame = Math.random() < (fire ? 0.58 : 0.62);
    const tint = accent != null && Math.random() < (isFlame ? 0.34 : 0.68) ? accent : hex;

    if (isFlame) {
      // Rising stylized anime flame tongue: stays upright with subtle curl and soaring stretch.
      const tilt = (Math.random() - 0.5) * 0.34;
      const kind = fire ? 'auraFire' : 'auraFlame';
      const flameColor = fire ? 0xffffff : tint;
      this.one(kind, x + cos * r, y + Math.random() * 0.45, z + sin * r, flameColor, {
        vx: -cos * 0.16 - sin * 0.28,
        vy: (fire ? 1.35 : 1.15) + Math.random() * 0.9,
        vz: -sin * 0.16 + cos * 0.28,
        life: 0.62 + Math.random() * 0.42,
        size: ((fire ? 0.56 : 0.44) + Math.random() * (fire ? 0.32 : 0.24)) * scaleBoost,
        aspect: (fire ? 0.72 : 0.66) + Math.random() * 0.16,
        rotation: tilt,
        spin: -tilt * 0.75 + (Math.random() - 0.5) * 0.4,
        opacity: fire ? 0.9 : 0.82,
        additive: false,
        growY: fire ? 0.38 : 0.32,
      });
      return;
    }

    // Crisp snapping ember spark: darts upward and outward from the blazing aura flames.
    const wispR = r * (1.02 + Math.random() * 0.32);
    this.one('auraWisp', x + cos * wispR, y + 0.18 + Math.random() * 0.85, z + sin * wispR, tint, {
      vx: cos * 0.24 - sin * 0.42 + (Math.random() - 0.5) * 0.18,
      vy: 1.55 + Math.random() * 1.1,
      vz: sin * 0.24 + cos * 0.42 + (Math.random() - 0.5) * 0.18,
      life: 0.68 + Math.random() * 0.52,
      size: (0.16 + Math.random() * 0.14) * scaleBoost,
      aspect: 0.84,
      rotation: (Math.random() - 0.5) * 0.25,
      spin: (Math.random() - 0.5) * 0.45,
      opacity: 0.96,
      additive: true,
      growY: 0.16,
    });
  }

  /**
   * Advances all active sprites by `dt` seconds, updating motion, rotation, scale, and fade.
   *
   * How: Integrates velocity and gravity, eases scale in quickly and tapers out cleanly, and
   * applies per-particle `aspect`, `growY`, and `opacity` multipliers.
   * Why: Gives rising aura flames a smooth upward stretch-and-dissolve silhouette while keeping
   * square burst sparks and world swirls identical to before.
   * Benefits:
   * - Single tight loop with zero allocations per frame.
   * - Smooth fade-in prevents abrupt sprite popping right beside the player.
   *
   * @param {number} dt - Frame delta time in seconds.
   * @returns {void}
   */
  update(dt) {
    for (const it of this.items) {
      if (it.life <= 0) continue;
      it.life -= dt;
      if (it.life <= 0) {
        it.sprite.visible = false;
        continue;
      }
      it.v.y -= it.gravity * dt;
      it.sprite.position.addScaledVector(it.v, dt);
      it.sprite.material.rotation += it.spin * dt;
      const k = it.life / it.span; // 1 -> 0
      const ageFrac = 1 - k; // 0 -> 1
      // pop in quickly, then shrink and fade away
      const fadeIn = Math.min(1, ageFrac * 7);
      const s = it.size * fadeIn * (0.45 + 0.55 * k);
      const sy = s * (1 + it.growY * ageFrac);
      it.sprite.scale.set(s * it.aspect, sy, 1);
      it.sprite.material.opacity = Math.min(1, k * 2.2) * fadeIn * it.opacity;
    }
  }
}
