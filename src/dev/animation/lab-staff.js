import * as THREE from 'three';

// Ranged magic for the motion lab's staff: the cast pose (third and first person), the soft fog at
// the staff tip, and the magic bolt with its fog trail. A staff never swings and never cuts.

/** Cast timing, as a share of one cast. The bolt leaves at `release`; a press after `cancel` chains. */
export const CAST = Object.freeze({ time: 0.75, wind: 0.36, release: 0.4, thrust: 0.5, cancel: 0.85 });
const BOLT_SPEED = 18; // world units a second: slower than the game's lance, so the trail reads in the lab
const FOG_PURPLE = new THREE.Color(0x9f78f2), FOG_WHITE = new THREE.Color(0xf6f0ff);

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const u = clamp01(t); return u * u * (3 - 2 * u); };
const easeOut = (t) => 1 - (1 - clamp01(t)) ** 3;

/** True when the held item casts: a magic weapon held as a staff. */
export const isCaster = (def, hero) => !!def?.magic && hero.heldStyle === 'staff';

/**
 * Where the cast is at time t (0..1; 1 and over is idle).
 * w: how far the arm has left the idle pose for the aim. push: -1 pulled back (wind-up) to +1
 * thrust forward (release). charge: tip glow and fog density, 0 to 1.
 */
export function castPhase(t) {
  if (t >= 1) return { w: 0, push: 0, charge: 0 };
  if (t < CAST.wind) return { w: smooth(t / 0.2), push: -smooth(t / CAST.wind), charge: smooth(t / CAST.wind) };
  if (t < CAST.thrust) {
    const k = (t - CAST.wind) / (CAST.thrust - CAST.wind);
    return { w: 1, push: -1 + 2 * easeOut(k), charge: t < CAST.release ? 1 : 1 - (t - CAST.release) / 0.2 };
  }
  const k = smooth((t - CAST.thrust) / (1 - CAST.thrust));
  return { w: 1 - k, push: 1 - k, charge: Math.max(0, 1 - (t - CAST.release) / 0.2) };
}

// Third person, in the body's space (+z ahead). Arm: rotation x, y, z and elbow bend.
const ARM = { aim: [-1.4, 0, 0.08, 0.15], back: [-1.12, 0.06, 0.14, 0.8], thrust: [-1.58, -0.03, 0.04, 0] };
const TIP = { aim: new THREE.Vector3(0, 0.32, 1).normalize(), back: new THREE.Vector3(0, 0.85, 0.55).normalize(), thrust: new THREE.Vector3(0, 0.1, 1).normalize() };
const Y = new THREE.Vector3(0, 1, 0);
const armEuler = new THREE.Euler(), armQ = new THREE.Quaternion(), chain = new THREE.Quaternion();
const staffQ = new THREE.Quaternion(), tipQ = new THREE.Quaternion(), dir = new THREE.Vector3();
const lerp = (a, b, k) => a + (b - a) * k;

/** The turn from `node` up to (not including) `top`. */
function turnTo(node, top, out) {
  out.identity();
  for (let n = node; n !== top; n = n.parent) out.premultiply(n.quaternion);
  return out;
}

/**
 * Raises the staff arm forward so the tip points along the aim, then pulls back, thrusts and
 * returns. Blends from the pose the model already has, so idle and walking carry on beneath it.
 */
export function poseStaffHero(hero, t) {
  const { w, push } = castPhase(t);
  if (w <= 0) return;
  const to = push < 0 ? 'back' : 'thrust', k = Math.abs(push);
  // The staff's turn in the body's space before the arm moves: where the blend starts.
  turnTo(hero.held, hero.frame, staffQ);
  const a = ARM.aim, b = ARM[to];
  armQ.setFromEuler(armEuler.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)));
  hero.armR.quaternion.slerp(armQ, w);
  const elbow = hero.splitJoints()[1]; // standing still the arm is whole: split it to bend the elbow
  elbow.rotation.x = lerp(elbow.rotation.x, -lerp(a[3], b[3], k), w);
  dir.copy(TIP.aim).lerp(TIP[to], k).normalize();
  staffQ.slerp(tipQ.setFromUnitVectors(Y, dir), w);
  turnTo(hero.held.parent, hero.frame, chain);
  hero.held.quaternion.copy(chain.invert()).multiply(staffQ);
  hero.frame.rotation.x += 0.05 * push * w; // lean back on the wind-up, into the thrust
}

// First person, in the viewmodel group's space (-z ahead): the tip toward the reticle.
const FP = {
  aim: { pos: [0.15, -0.18, -0.28], rot: [-1.12, 0.1, 0.08] },
  back: { pos: [0.18, -0.2, -0.17], rot: [-0.92, 0.14, 0.12] },
  thrust: { pos: [0.12, -0.15, -0.4], rot: [-1.28, 0.06, 0.05] },
};

/** Moves the first-person staff for the cast. Blends from the rest pose `fp.update` placed. */
export function poseStaffFP(fp, t) {
  const { w, push } = castPhase(t);
  if (w <= 0) return;
  const a = FP.aim, b = FP[push < 0 ? 'back' : 'thrust'], k = Math.abs(push);
  const m = fp.mesh;
  m.position.set(lerp(m.position.x, lerp(a.pos[0], b.pos[0], k), w), lerp(m.position.y, lerp(a.pos[1], b.pos[1], k), w),
    lerp(m.position.z, lerp(a.pos[2], b.pos[2], k), w));
  m.rotation.set(lerp(m.rotation.x, lerp(a.rot[0], b.rot[0], k), w), lerp(m.rotation.y, lerp(a.rot[1], b.rot[1], k), w),
    lerp(m.rotation.z, lerp(a.rot[2], b.rot[2], k), w));
}

const MAX_FOG = 480;
const VERTEX = `
attribute float size;
attribute float alpha;
attribute vec3 tint;
uniform float pixelScale;
varying float vAlpha;
varying vec3 vTint;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = size * pixelScale / max(0.01, -view.z);
  vAlpha = alpha;
  vTint = tint;
}`;
const FRAGMENT = `
varying float vAlpha;
varying vec3 vTint;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  float soft = (exp(-d * 3.0) - 0.0498) / 0.9502;
  gl_FragColor = vec4(vTint, vAlpha * soft);
}`;

/**
 * Soft fog puffs in one draw. A puff anchored to the tip moves with it (it stays attached while the
 * hero walks); a free puff stays where it was made (bolt trails, bursts). Each puff fades in, rises
 * and spreads, and its opacity falls to zero before it is removed.
 */
export class FogPuffs {
  constructor(scene) {
    this.puffs = [];
    this.carry = 0;
    this.anchor = new THREE.Vector3();
    const geometry = new THREE.BufferGeometry();
    const attr = (n) => new THREE.BufferAttribute(new Float32Array(MAX_FOG * n), n).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', attr(3));
    geometry.setAttribute('size', attr(1));
    geometry.setAttribute('alpha', attr(1));
    geometry.setAttribute('tint', attr(3));
    geometry.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { pixelScale: { value: 600 } },
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 110;
    scene.add(this.points);
  }

  /** Point sizes are in world units: match them to the camera and the canvas. */
  setView(camera, renderer) {
    const height = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
    this.material.uniforms.pixelScale.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  }

  /** Adds one puff. at: world position, or an offset from the anchor when `anchored`. */
  add({ at, velocity, life, size, grow, alpha, anchored = false }) {
    if (this.puffs.length >= MAX_FOG) this.puffs.shift();
    const tint = FOG_PURPLE.clone().lerp(FOG_WHITE, Math.random() * 0.55);
    this.puffs.push({ at: at.clone(), velocity: velocity.clone(), age: 0, life, size, grow, alpha, anchored, tint });
  }

  /** Steady fog off the staff tip. rate: puffs a second. scale: 1 in third person, smaller up close. */
  emitTip(dt, tip, rate, scale) {
    this.anchor.copy(tip);
    this.carry += rate * dt;
    while (this.carry >= 1) {
      this.carry -= 1;
      const a = Math.random() * Math.PI * 2, out = (0.04 + Math.random() * 0.07) * scale;
      this.add({
        at: new THREE.Vector3(Math.cos(a) * 0.03 * scale, 0, Math.sin(a) * 0.03 * scale),
        velocity: new THREE.Vector3(Math.cos(a) * out, (0.12 + Math.random() * 0.12) * scale, Math.sin(a) * out),
        life: 1.4 + Math.random() * 0.8, size: 0.14 * scale, grow: 0.34 * scale, alpha: 0.3 + Math.random() * 0.12, anchored: true,
      });
    }
  }

  /** A puff of fog thrown out from `at` (world). */
  burst(at, count, scale, { speed = 0.9, life = 0.9, size = 0.16, alpha = 0.4 } = {}) {
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 1.4 - 0.4, Math.random() * 2 - 1).normalize();
      this.add({
        at, velocity: v.multiplyScalar(speed * scale * (0.4 + Math.random() * 0.6)),
        life: life * (0.7 + Math.random() * 0.6), size: size * scale, grow: size * 1.6 * scale, alpha,
      });
    }
  }

  update(dt) {
    const geometry = this.points.geometry;
    const pos = geometry.attributes.position.array, size = geometry.attributes.size.array;
    const alpha = geometry.attributes.alpha.array, tint = geometry.attributes.tint.array;
    const drag = Math.exp(-1.6 * dt);
    let n = 0;
    for (const p of this.puffs) {
      p.age += dt;
      if (p.age >= p.life) continue;
      p.velocity.multiplyScalar(drag);
      p.velocity.y += 0.06 * dt; // fog keeps drifting up after it slows
      p.at.addScaledVector(p.velocity, dt);
      const k = p.age / p.life;
      const fade = Math.min(1, k / 0.15) * (1 - k) ** 1.5; // in fast, out slowly, zero at the end
      const x = p.at.x + (p.anchored ? this.anchor.x : 0), y = p.at.y + (p.anchored ? this.anchor.y : 0), z = p.at.z + (p.anchored ? this.anchor.z : 0);
      pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z;
      size[n] = p.size + p.grow * k;
      alpha[n] = p.alpha * fade;
      tint[n * 3] = p.tint.r; tint[n * 3 + 1] = p.tint.g; tint[n * 3 + 2] = p.tint.b;
      n++;
    }
    this.puffs = this.puffs.filter((p) => p.age < p.life);
    for (const name of ['position', 'size', 'alpha', 'tint']) geometry.attributes[name].needsUpdate = true;
    geometry.setDrawRange(0, n);
  }
}

let glowTexture = null;
function glowMap() {
  if (glowTexture) return glowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  glowTexture = new THREE.CanvasTexture(canvas);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}
const glowSprite = (color, opacity, additive = true) => {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(), color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
  sprite.renderOrder = 111;
  return sprite;
};

/** The soft purple glow on the staff tip, with a light so it tints what is near. */
export class TipGlow {
  constructor(scene) {
    this.sprite = glowSprite(0xb48cff, 0.4);
    this.halo = glowSprite(0x8f5cf0, 0.3, false); // a purple haze that still reads on a bright ground
    this.light = new THREE.PointLight(0xa77bff, 0, 3.5, 2);
    this.flash = 0;
    scene.add(this.halo, this.sprite, this.light);
  }

  /** charge: 0 idle to 1 full wind-up. scale: as for the fog. */
  update(dt, tip, charge, scale, visible) {
    this.flash = Math.max(0, this.flash - dt * 5);
    this.sprite.visible = this.halo.visible = visible;
    this.light.intensity = visible ? 0.5 + 2.5 * charge + 3 * this.flash : 0;
    if (!visible) return;
    const pulse = 1 + Math.sin(performance.now() / 260) * 0.06;
    this.sprite.position.copy(tip);
    this.light.position.copy(tip);
    this.sprite.scale.setScalar((0.34 + 0.3 * charge + 0.35 * this.flash) * scale * pulse);
    this.sprite.material.opacity = Math.min(1, 0.35 + 0.45 * charge + 0.5 * this.flash);
    this.halo.position.copy(tip);
    this.halo.scale.setScalar((0.6 + 0.45 * charge + 0.5 * this.flash) * scale * pulse);
    this.halo.material.opacity = Math.min(0.75, 0.28 + 0.3 * charge + 0.3 * this.flash);
  }
}

const ray = new THREE.Ray(), hit = new THREE.Vector3();

/**
 * Magic bolts: each flies in a straight line from the staff tip along the aim, trails soft fog, and on
 * a target or an obstacle calls `onHit` and bursts into fog. A bolt that reaches `range` is removed.
 */
export class MagicBolts {
  constructor(scene, fog) {
    this.scene = scene;
    this.fog = fog;
    this.bolts = [];
    this.core = new THREE.IcosahedronGeometry(0.07, 1);
  }

  /** targets: [{ box: THREE.Box3, target: boolean }]. onHit(point, target) applies the damage. */
  fire(from, direction, { range, targets, onHit }) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(this.core, new THREE.MeshBasicMaterial({ color: 0xf6eeff, toneMapped: false }));
    group.add(core, glowSprite(0xa978ff, 0.9), glowSprite(0x8f5cf0, 0.45, false));
    group.children[2].scale.setScalar(0.7);
    group.children[1].scale.setScalar(0.55);
    group.position.copy(from);
    this.scene.add(group);
    this.bolts.push({ group, dir: direction.clone().normalize(), travelled: 0, range, targets, onHit, carry: 0 });
  }

  update(dt) {
    for (const bolt of this.bolts) {
      const step = BOLT_SPEED * dt, at = bolt.group.position;
      ray.set(at, bolt.dir);
      let nearest = Infinity, struck = null;
      for (const t of bolt.targets) {
        if (!ray.intersectBox(t.box, hit)) continue;
        const d = hit.distanceTo(at);
        if (d <= step && d < nearest) { nearest = d; struck = t; }
      }
      if (bolt.dir.y < 0) {
        const d = -at.y / bolt.dir.y; // the ground is at y 0
        if (d <= step && d < nearest) { nearest = d; struck = { target: false }; }
      }
      // The trail: free puffs left along the path, so they hang in the air behind the bolt.
      bolt.carry += 110 * dt;
      const moved = Math.min(step, nearest);
      while (bolt.carry >= 1) {
        bolt.carry -= 1;
        const back = Math.random() * moved;
        this.fog.add({
          at: at.clone().addScaledVector(bolt.dir, back), velocity: new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.1, (Math.random() - 0.5) * 0.2),
          life: 0.6 + Math.random() * 0.4, size: 0.16, grow: 0.3, alpha: 0.48,
        });
      }
      if (struck) {
        at.addScaledVector(bolt.dir, nearest);
        bolt.onHit(at.clone(), struck.target);
        this.fog.burst(at, 30, 1, { speed: 1.4, life: 1, size: 0.22, alpha: 0.42 });
        bolt.done = true;
        continue;
      }
      at.addScaledVector(bolt.dir, step);
      bolt.travelled += step;
      bolt.group.children[1].material.rotation += dt * 3;
      if (bolt.travelled >= bolt.range) {
        this.fog.burst(at, 8, 1, { speed: 0.5, life: 0.6, size: 0.14, alpha: 0.3 });
        bolt.done = true;
      }
    }
    for (const bolt of this.bolts.filter((b) => b.done)) {
      this.scene.remove(bolt.group);
      bolt.group.traverse((o) => o.material?.dispose());
    }
    this.bolts = this.bolts.filter((b) => !b.done);
  }
}
