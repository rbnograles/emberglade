import * as THREE from 'three';
import { CAMP_WARD_HEIGHT } from '../../world/features/camp.js';
import { TOTEM_TOP } from '../environment/homestead.js';
import { PILLAR_START, fogFade, totemFloor } from './totem-beams.js';

// The smoke over Hesper's campfire: a column of soft puffs, drawn apart from the chunks so it shows
// from far beyond them. Gone when the fire is. The puffs ignore the fog, which would hide the column
// at the range it is first seen from, and fade by hand: full to FADE_FROM tiles away, gone by FADE_TO.
const FADE_FROM = 200, FADE_TO = 290;
const PUFFS = 30, RISE = 44, DRIFT = 7, CYCLE = 40; // tiles tall, tiles of lean at the top, seconds for a puff to climb
const WARD_COLOR = 0x55eaff;
const WARD_CORE_COLOR = 0xc8fbff;
const BEAM_SECONDS = 2.5, BEAM_HEIGHT = 60;
const WARD_BEAM_HEIGHT = CAMP_WARD_HEIGHT - PILLAR_START;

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
    this.scene = scene;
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
        uniforms: { time: { value: 0 }, color: { value: new THREE.Color(WARD_COLOR) } },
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
          uniform vec3 color;
          varying vec3 vNormal, vView;
          varying float vHeight;
          void main() {
            float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 4.0);
            float wave = pow(0.5 + 0.5 * cos(20.0 * vHeight - time * 1.5), 14.0);
            float base = exp(-vHeight * 16.0);
            gl_FragColor = vec4(color, 0.045 + 0.19 * rim + 0.04 * wave + 0.14 * base);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.ward.add(shell);
    this.shell = shell;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.991, 1.009, 80).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: WARD_COLOR, transparent: true, opacity: 0.66, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    );
    ring.position.y = 0.09;
    this.ward.add(ring);
    this.ring = ring;
    const glow = new THREE.PointLight(WARD_COLOR, 18, 9);
    glow.position.y = TOTEM_TOP;
    this.ward.add(glow);
    this.wardGlow = glow;

    // Continuous vertical light pillar rising from the centered totem crystal straight to the dome apex.
    this.wardBeamCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, WARD_BEAM_HEIGHT, 12, 1, true).translate(0, PILLAR_START + WARD_BEAM_HEIGHT / 2, 0),
      new THREE.MeshBasicMaterial({
        color: WARD_CORE_COLOR, transparent: true, opacity: 0.85, depthWrite: false, fog: false,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      }),
    );
    this.wardBeamHalo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.22, WARD_BEAM_HEIGHT, 12, 1, true).translate(0, PILLAR_START + WARD_BEAM_HEIGHT / 2, 0),
      new THREE.MeshBasicMaterial({
        color: WARD_COLOR, transparent: true, opacity: 0.3, depthWrite: false, fog: false,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      }),
    );
    this.wardApex = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 1.15, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: WARD_COLOR, transparent: true, opacity: 0.55, depthWrite: false, fog: false,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      }),
    );
    this.wardApexCore = new THREE.Mesh(
      new THREE.CircleGeometry(0.38, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: WARD_CORE_COLOR, transparent: true, opacity: 0.8, depthWrite: false, fog: false,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      }),
    );
    this.ward.add(this.wardBeamCore, this.wardBeamHalo, this.wardApex, this.wardApexCore);
    scene.add(this.ward);

    this.beam = new THREE.Group();
    this.beam.visible = false;
    for (const radius of [0.07, 0.2]) {
      const geometry = new THREE.CylinderGeometry(radius * 0.6, radius, BEAM_HEIGHT, 8, 1, true);
      geometry.translate(0, BEAM_HEIGHT / 2, 0);
      const material = new THREE.MeshBasicMaterial({
        color: WARD_COLOR, transparent: true, depthWrite: false, fog: false,
        blending: THREE.AdditiveBlending, toneMapped: false,
      });
      this.beam.add(new THREE.Mesh(geometry, material));
    }
    this.beamLight = new THREE.PointLight(WARD_COLOR, 0, 8);
    this.beam.add(this.beamLight);
    scene.add(this.beam);
    this.clock = 0;
    this.beamUntil = 0;
    game.on((type, data) => {
      if (type !== 'wardbeam') return;
      this.beam.position.set(data.x, totemFloor(game, Math.floor(data.x), Math.floor(data.z)) + PILLAR_START, data.z);
      this.beamUntil = this.clock + BEAM_SECONDS;
    });
  }

  /**
   * Updates Hesper's campfire smoke, interactive totem beam surge, and nighttime ward dome.
   *
   * How: Keeps `this.ward` at unit scale centered on `(camp.x + 0.5, camp.h, camp.z + 0.5)` so
   * `this.shell` and `this.ring` scale independently to `camp.radius` and `CAMP_WARD_HEIGHT`,
   * while the continuous vertical totem light pillar (`wardBeamCore`, `wardBeamHalo`, `wardApex`)
   * rises unstretched from the crystal tip (`TOTEM_TOP`) straight to the dome apex with a gentle
   * energy pulse.
   * Why: Visually connects the centered ward totem to the top of the protective barrier dome all
   * night long instead of leaving the totem unlit between manual interactions.
   * Benefits:
   * - Makes the ward source unmistakable from inside and outside the clearing.
   * - Shows the separate 60-tile `wardbeam` pulse when players use a lit totem.
   *
   * @param {number} dt - Elapsed frame time in seconds.
   * @returns {void}
   */
  update(dt) {
    const g = this.game, camp = g.gen.camp;
    this.clock += dt;
    const beamRemaining = this.beamUntil - this.clock;
    this.beam.visible = beamRemaining > 0;
    this.beamLight.visible = this.beam.visible;
    if (this.beam.visible) {
      const fade = Math.min(1, beamRemaining / 0.65);
      this.beam.children[0].material.opacity = 0.9 * fade;
      this.beam.children[1].material.opacity = 0.24 * fade;
      this.beamLight.intensity = 26 * fade;
    }
    this.ward.visible = !!camp && g.isNight && Math.hypot(g.player.x - camp.x, g.player.z - camp.z) < 100 + (camp.wardRadius ?? 0);
    if (this.ward.visible) {
      const base = camp.wardBase ?? camp.h;
      const height = camp.wardHeight ?? CAMP_WARD_HEIGHT;
      this.ward.position.set(camp.x + 0.5, base, camp.z + 0.5);
      const radius = camp.wardRadius ?? camp.radius;
      this.shell.scale.set(radius, height, radius);
      this.ring.scale.set(radius, 1, radius);
      this.shell.material.uniforms.time.value = this.clock;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.6);
      const totem = camp.totem;
      const hasTotem = totem && g.world.get(totem.x, totem.z)?.t === 'ward_totem';
      if (hasTotem) {
        const start = totemFloor(g, totem.x, totem.z) - base + PILLAR_START;
        const scale = Math.max(0, height - start) / WARD_BEAM_HEIGHT;
        const seen = fogFade(Math.hypot(g.player.x - totem.x - 0.5, g.player.z - totem.z - 0.5), this.scene.fog);
        for (const beam of [this.wardBeamCore, this.wardBeamHalo]) {
          beam.scale.y = scale;
          beam.position.set(totem.x - camp.x, start - PILLAR_START * scale, totem.z - camp.z);
          beam.visible = scale > 0 && seen > 0.01;
        }
        this.wardBeamCore.material.opacity = (0.78 + 0.14 * pulse) * seen;
        this.wardBeamHalo.material.opacity = (0.24 + 0.1 * pulse) * seen;
        this.wardGlow.position.set(totem.x - camp.x, start + TOTEM_TOP - PILLAR_START, totem.z - camp.z);
      } else {
        this.wardBeamCore.visible = this.wardBeamHalo.visible = false;
      }
      this.wardGlow.visible = !!hasTotem;
      this.wardApex.position.y = height - 0.08;
      this.wardApex.material.opacity = 0.42 + 0.2 * pulse;
      this.wardApex.scale.setScalar(0.92 + 0.14 * pulse);
      this.wardApexCore.position.y = height - 0.06;
      this.wardApexCore.material.opacity = 0.72 + 0.18 * pulse;
      this.wardGlow.intensity = 16 + 4 * pulse;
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
