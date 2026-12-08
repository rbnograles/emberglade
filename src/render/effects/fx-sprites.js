// Soft sprites for the skill effects (SkillFx.sprite): shapes from Kenney's CC0 Particle Pack and Smoke
// Particles, in assets/kenney_fx (see the License.txt there). The particle shapes are white, their
// brightness turned into alpha, so a material's colour tints them and normal blending keeps that colour
// against a bright sky. The smoke sheets keep their own colours; the puff is white, to be tinted.
import * as THREE from 'three';
import pixelSheets from '../../../assets/skill-fx/sheets.json';

const pixelURLs = import.meta.glob('../../../assets/skill-fx/*.png', { eager: true, query: '?url', import: 'default' });

const URLS = {
  glow: new URL('../../../assets/kenney_fx/glow.png', import.meta.url).href, // a soft round light
  ring: new URL('../../../assets/kenney_fx/ring.png', import.meta.url).href, // a bright soft ring: a shockwave
  halo_ring: new URL('../../../assets/kenney_fx/halo_ring.png', import.meta.url).href, // a wide faint ring: a ripple
  smoke: new URL('../../../assets/kenney_fx/smoke.png', import.meta.url).href, // a soft cloud
  smoke_ring: new URL('../../../assets/kenney_fx/smoke_ring.png', import.meta.url).href, // a ring of dust thrown out over the ground
  debris: new URL('../../../assets/kenney_fx/debris.png', import.meta.url).href, // grit and pebbles
  flame: new URL('../../../assets/kenney_fx/flame.png', import.meta.url).href, // a ragged sheet of flame
  flame_jet: new URL('../../../assets/kenney_fx/flame_jet.png', import.meta.url).href, // a tongue of fire shooting up
  spark: new URL('../../../assets/kenney_fx/spark.png', import.meta.url).href, // a crackle of lightning
  streak: new URL('../../../assets/kenney_fx/streak.png', import.meta.url).href, // a soft upright streak of light
  crescent: new URL('../../../assets/kenney_fx/crescent.png', import.meta.url).href, // a soft crescent
  axe_slash: new URL('../../../assets/kenney_fx/axe_slash.png', import.meta.url).href,
  rune_burst: new URL('../../../assets/kenney_fx/rune_burst.png', import.meta.url).href,
  ward_flash: new URL('../../../assets/kenney_fx/ward_flash.png', import.meta.url).href,
  twirl: new URL('../../../assets/kenney_fx/twirl.png', import.meta.url).href, // a spiral of wind
  glyphs: new URL('../../../assets/casting/glyphs.svg', import.meta.url).href,
  dial: new URL('../../../assets/casting/dial.svg', import.meta.url).href,
  rays: new URL('../../../assets/casting/rays.svg', import.meta.url).href,
  sparkle: new URL('../../../assets/kenney_fx/sparkle.png', import.meta.url).href, // a small four-point twinkle
  explosion: new URL('../../../assets/kenney_fx/explosion_sheet.png', import.meta.url).href, // fire bursting, 9 frames
  puff: new URL('../../../assets/kenney_fx/puff_sheet.png', import.meta.url).href, // a white puff swelling, 25 frames
  darksmoke: new URL('../../../assets/kenney_fx/darksmoke_sheet.png', import.meta.url).href, // black smoke rolling, 25 frames
};

// The sheets: frames laid left to right, then down.
export const SHEETS = Object.freeze({
  explosion: { cols: 3, rows: 3, frames: 9 },
  puff: { cols: 5, rows: 5, frames: 25 },
  darksmoke: { cols: 5, rows: 5, frames: 25 },
  ...Object.fromEntries(Object.entries(pixelSheets).map(([name, sheet]) => [name, { ...sheet, pixel: true }])),
});
export const SPRITE_NAMES = Object.freeze([...Object.keys(URLS), ...Object.keys(pixelSheets)]);

// The image of one sprite. Undefined only for a name that is not a sprite.
export function spriteURL(name) {
  return URLS[name] ?? pixelURLs[`../../../assets/skill-fx/${name}.png`];
}

const textures = new Map();
/**
 * How: Load one shared base texture per sprite and use nearest filtering for pixel sheets.
 * Why: Linear sampling blurs authored pixel edges and can bleed between atlas frames.
 * Benefits: Existing smooth particles and crisp pixel effects share a renderer.
 * @param {string} name
 * @returns {THREE.Texture}
 */
export function fxTexture(name) {
  let t = textures.get(name);
  if (!t) {
    t = new THREE.TextureLoader().load(spriteURL(name));
    t.colorSpace = THREE.SRGBColorSpace;
    if (pixelSheets[name]) {
      t.magFilter = t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
    }
    textures.set(name, t);
  }
  return t;
}
