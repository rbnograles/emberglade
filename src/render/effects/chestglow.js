import * as THREE from 'three';
import { toGeometry } from '../environment/chunks.js';
import { CHEST_TIERS } from '../../world/features/chests.js';

// Treasure chests nearby wear a faint white sheen over their own shape, so a find in the grass is
// noticed without being shouted about. For a character with an eye for treasure (a Hunter or a
// Forager, or one trained in the Hunter branch) the sheen takes the colour of the chest's tier, a
// halo glows round it, and both reach much further.
const SHOWN = 14; // chests picked out at once, nearest first
const NEAR = 36, FAR = 72; // tiles: how far the sheen reaches, plainly and with an eye for treasure

function haloTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class ChestGlow {
  constructor(scene, models) {
    this.models = models;
    this.geometry = new Map();
    this.picked = [];
    this.timer = 0;
    const halo = haloTexture();
    this.slots = Array.from({ length: SHOWN }, () => {
      const shell = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      shell.renderOrder = 3;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: 0xffffff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      glow.renderOrder = 3;
      shell.visible = glow.visible = false;
      scene.add(shell, glow);
      return { shell, glow };
    });
  }

  shape(model) {
    if (!this.geometry.has(model)) this.geometry.set(model, this.models.has(model) ? toGeometry(this.models.get(model)) : null);
    return this.geometry.get(model);
  }

  // chests: Chunks.chests(), or a function giving it (asked only when the nearest are picked again).
  // keen: the character has an eye for treasure.
  update(dt, clock, chests, px, pz, keen) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.4;
      const reach = keen ? FAR : NEAR, list = typeof chests === 'function' ? chests() : chests;
      this.picked = list.map((c) => ({ c, d: Math.hypot(c.x - px, c.z - pz) })).filter((e) => e.d < reach)
        .sort((a, b) => a.d - b.d).slice(0, SHOWN).map((e) => e.c);
    }
    this.slots.forEach(({ shell, glow }, i) => {
      const c = this.picked[i], geo = c && this.shape(c.model);
      shell.visible = glow.visible = false;
      if (!geo) return;
      const tier = CHEST_TIERS[c.tier] ?? CHEST_TIERS[0], pulse = 0.5 + 0.5 * Math.sin(clock * 2.2 + i * 1.7);
      shell.geometry = geo;
      shell.position.set(c.x, c.y, c.z);
      shell.rotation.y = (c.rot ?? 0) * Math.PI / 2;
      shell.scale.setScalar((c.scale ?? 1) * 1.04);
      shell.material.color.setHex(keen ? tier.colour : 0xffffff);
      shell.material.opacity = (keen ? 0.32 : 0.14) + pulse * (keen ? 0.18 : 0.08);
      shell.visible = true;
      if (!keen) return;
      glow.position.set(c.x, c.y + 0.45, c.z);
      glow.scale.setScalar(1.7 + c.tier * 0.28 + pulse * 0.35);
      glow.material.color.setHex(tier.colour);
      glow.material.opacity = 0.35 + pulse * 0.25;
      glow.visible = true;
    });
  }
}
