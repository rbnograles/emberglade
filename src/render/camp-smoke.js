import * as THREE from 'three';
import { CAMP_WARD_HEIGHT } from '../world/camp.js';

// The smoke over Hesper's campfire: a column of soft puffs, drawn apart from the chunks so it shows
// from far beyond them. Gone when the fire is. The puffs ignore the fog, which would hide the column
// at the range it is first seen from, and fade by hand: full to FADE_FROM tiles away, gone by FADE_TO.
const FADE_FROM = 200, FADE_TO = 290;
const PUFFS = 30, RISE = 44, DRIFT = 7, CYCLE = 40; // tiles tall, tiles of lean at the top, seconds for a puff to climb

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'), glow = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  glow.addColorStop(0, 'rgba(255,255,255,0.9)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = glow;
  x.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export class CampSmoke {
  constructor(scene, game) {
    this.game = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    const map = puffTexture();
    this.puffs = Array.from({ length: PUFFS }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xcfcac2, transparent: true, depthWrite: false, fog: false }));
      s.userData.offset = i / PUFFS;
      this.group.add(s);
      return s;
    });
    scene.add(this.group);
    this.ward = new THREE.Group();
    this.ward.visible = false;
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
        uniforms: { time: { value: 0 } },
        vertexShader: `
          varying vec3 vNormal, vView;
          varying float vHeight;
          void main() {
            vec4 view = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vView = -view.xyz;
            vHeight = position.y;
            gl_Position = projectionMatrix * view;
          }`,
        fragmentShader: `
          uniform float time;
          varying vec3 vNormal, vView;
          varying float vHeight;
          void main() {
            float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 4.0);
            float wave = pow(0.5 + 0.5 * cos(20.0 * vHeight - time * 1.5), 14.0);
            float base = exp(-vHeight * 16.0);
            gl_FragColor = vec4(0.32, 0.87, 0.80, 0.045 + 0.19 * rim + 0.04 * wave + 0.14 * base);
          }`,
      }),
    );
    this.ward.add(shell);
    this.shell = shell;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.991, 1.009, 80).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x78f1ce, transparent: true, opacity: 0.66, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.position.y = 0.09;
    this.ward.add(ring);
    const glow = new THREE.PointLight(0x66e4c7, 16, 7);
    glow.position.y = 2.7;
    this.ward.add(glow);
    scene.add(this.ward);
    this.clock = 0;
  }

  update(dt) {
    const g = this.game, camp = g.gen.camp;
    this.clock += dt;
    this.ward.visible = !!camp && g.isNight && Math.hypot(g.player.x - camp.x, g.player.z - camp.z) < 100;
    if (this.ward.visible) {
      this.ward.position.set(camp.x + 0.5, camp.h, camp.z + 0.5);
      this.ward.scale.set(camp.radius, 1, camp.radius);
      this.shell.scale.y = CAMP_WARD_HEIGHT;
      this.shell.material.uniforms.time.value = this.clock;
    }
    const fire = camp?.fire;
    const lit = !!fire && g.world.get(fire.x, fire.z)?.t === 'campfire';
    this.group.visible = lit;
    if (!lit) return;
    this.group.position.set(fire.x + 0.5, camp.h, fire.z + 0.5);
    const p = g.player;
    for (const s of this.puffs) {
      const o = s.userData.offset, k = (o + this.clock / CYCLE) % 1, size = 0.6 + k * 6;
      s.position.set(Math.sin(k * 5 + o * 9) * k * 1.5 + k * k * DRIFT, 0.8 + k * RISE, Math.cos(k * 4 + o * 7) * k * 1.2);
      s.scale.set(size, size, 1);
      const d = Math.hypot(this.group.position.x + s.position.x - p.x, this.group.position.y + s.position.y - (p.y + 1.6), this.group.position.z + s.position.z - p.z);
      const near = Math.min(1, Math.max(0, (FADE_TO - d) / (FADE_TO - FADE_FROM)));
      s.material.opacity = 0.55 * Math.min(1, k * 8) * (1 - k) * near;
    }
  }
}
