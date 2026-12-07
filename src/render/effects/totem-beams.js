// Draw the pillars over lit totems. CampSmoke draws Hesper's pillar at night.
import * as THREE from 'three';
import { TOTEM_TOP } from '../environment/homestead.js';

// Start the pillar inside the crystal so there is no gap.
export const PILLAR_START = TOTEM_TOP - 0.15;
const PILLAR_HEIGHT = 26;
const CORE_COLOR = 0xc8fbff;
const HALO_COLOR = 0x55eaff;
const FADE_FROM = 0.55;

// Use the same base as both chunk renderers.
export function totemFloor(game, x, z) {
  const tile = game.gen.tile(x, z);
  return tile.water ? tile.bed : tile.h;
}

export function fogFade(dist, fog) {
  if (!fog || !(fog.far > fog.near)) return 1;
  const t = Math.min(1, Math.max(0, (dist - fog.near) / (fog.far - fog.near)));
  return 1 - t * t * (3 - 2 * t);
}

// A cylinder whose vertex colours fade from full at the bottom to black at the top.
function pillarGeometry(radiusTop, radiusBottom) {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, PILLAR_HEIGHT, 12, 6, true);
  geometry.translate(0, PILLAR_START + PILLAR_HEIGHT / 2, 0);
  const pos = geometry.attributes.position, colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = (pos.getY(i) - PILLAR_START) / PILLAR_HEIGHT;
    const fade = k <= FADE_FROM ? 1 : Math.max(0, 1 - (k - FADE_FROM) / (1 - FADE_FROM));
    colors.set([fade, fade, fade], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

const glowMaterial = (color, opacity) => new THREE.MeshBasicMaterial({
  color, vertexColors: true, transparent: true, opacity, depthWrite: false, fog: false,
  side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
});

/**
 * Draws and updates the light pillars over every lit ward totem.
 */
export class TotemBeams {
  /**
   * How: Builds the shared pillar and glow geometries once. Pillars are made on demand in `update`.
   * Why: Only lit totems carry a pillar, and lighting a totem at run time must add one at once.
   * Benefits: One draw call set per lit totem (5 at most) and zero cost before any totem is lit.
   *
   * @param {THREE.Scene} scene - Scene that receives the pillars.
   * @param {Object} game - Game state.
   * @param {Function} isStreamed - Checks if a renderer has built the totem chunk.
   */
  constructor(scene, game, isStreamed = () => true) {
    this.scene = scene;
    this.game = game;
    this.isStreamed = isStreamed;
    this.coreGeometry = pillarGeometry(0.08, 0.1);
    this.haloGeometry = pillarGeometry(0.3, 0.2);
    this.glowGeometry = new THREE.SphereGeometry(0.26, 12, 8);
    this.flareGeometry = new THREE.SphereGeometry(0.5, 12, 8);
    for (const g of [this.glowGeometry, this.flareGeometry]) {
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    }
    this.pillars = new Map(); // "x,z" -> { group, core, halo, glow, flare }
    this.clock = 0;
  }

  litTotems() {
    const g = this.game, out = [];
    const totem = g.gen.camp?.totem;
    if (totem && !g.isNight && g.world.get(totem.x, totem.z)?.t === 'ward_totem') out.push(totem);
    for (const t of g.gen.dewhavenTotems ?? []) {
      const obj = g.world.get(t.x, t.z);
      if (obj?.t === 'dewhaven_totem' && obj.lit) out.push(t);
    }
    return out.filter(({ x, z }) => this.isStreamed(x, z)).map((t) => ({ ...t, key: `${t.x},${t.z}` }));
  }

  // One pillar: core, halo, the glow ball at the crystal tip and a soft flare round it.
  make() {
    const group = new THREE.Group();
    const core = new THREE.Mesh(this.coreGeometry, glowMaterial(CORE_COLOR, 0.9));
    const halo = new THREE.Mesh(this.haloGeometry, glowMaterial(HALO_COLOR, 0.32));
    const glow = new THREE.Mesh(this.glowGeometry, glowMaterial(CORE_COLOR, 0.95));
    const flare = new THREE.Mesh(this.flareGeometry, glowMaterial(HALO_COLOR, 0.35));
    glow.position.y = flare.position.y = TOTEM_TOP;
    for (const m of [core, halo, glow, flare]) {
      m.frustumCulled = false;
      m.renderOrder = 8;
    }
    group.add(core, halo, glow, flare);
    this.scene.add(group);
    return { group, core, halo, glow, flare };
  }

  /**
   * Places, pulses and fades every pillar, and removes the pillars of totems that are not lit.
   *
   * How: Anchors each pillar at the totem tile centre and its rendered floor, pulses the
   * opacity, and multiplies it by `fogFade` of the player's distance.
   * Why: The light must start at the crystal tip, and must leave with the totem into the fog.
   * Benefits: A totem lit at run time gets its pillar in the same frame.
   *
   * @param {number} dt - Elapsed frame time in seconds.
   * @returns {void}
   */
  update(dt) {
    const g = this.game, p = g.player, fog = this.scene.fog;
    this.clock += dt;
    const want = this.litTotems(), keys = new Set(want.map((t) => t.key));
    for (const [key, pillar] of this.pillars) {
      if (keys.has(key)) continue;
      this.scene.remove(pillar.group);
      for (const m of [pillar.core, pillar.halo, pillar.glow, pillar.flare]) m.material.dispose();
      this.pillars.delete(key);
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.6);
    for (const t of want) {
      const pillar = this.pillars.get(t.key) ?? this.make();
      this.pillars.set(t.key, pillar);
      const x = t.x + 0.5, z = t.z + 0.5;
      pillar.group.position.set(x, totemFloor(g, t.x, t.z), z);
      const seen = p ? fogFade(Math.hypot(x - p.x, z - p.z), fog) : 1;
      pillar.group.visible = seen > 0.01;
      pillar.core.material.opacity = (0.8 + 0.15 * pulse) * seen;
      pillar.halo.material.opacity = (0.26 + 0.1 * pulse) * seen;
      pillar.glow.material.opacity = (0.85 + 0.15 * pulse) * seen;
      pillar.flare.material.opacity = (0.28 + 0.14 * pulse) * seen;
      pillar.flare.scale.setScalar(0.9 + 0.2 * pulse);
    }
  }
}
