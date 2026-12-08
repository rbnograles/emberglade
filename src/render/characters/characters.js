import { dressTraveller } from './traveller.js';
import { dressPainted } from './painted-traveller.js';
import { poseStance, poseWaist } from './stance.js';
import { VEHICLES } from '../../game/simulation/vehicle-rules.js';
import { mountLook } from './mounts.js';
import * as THREE from 'three';
import { toGeometry } from '../environment/chunks.js';
import { PACK_SCALE } from '../engine/models.js';
import { ENEMY_KINDS, SONIC_BURST, sonicBurstEnvelope } from '../../game/simulation/game.js';
import { tossHeight } from '../../game/combat/katana-stances.js';
import { CHARGE_STEPS, CHARGE_STEP_TIME } from '../../game/combat/bossfight.js';
import { isGreat } from '../../game/creatures/mythics.js';
import { ANIMAL_RIGS } from './animals.js';
import { ENEMY_RIGS } from '../creature-rigs/creatures.js';
import { WATER_Y } from '../../world/generation/worldgen.js';
import { fishRange } from '../../world/features/fish.js';
import { DEFAULT_LOOK } from '../../game/equipment/looks.js';
import { OUTFITS } from '../../game/equipment/outfits.js';
import { SETS } from '../../game/equipment/sets.js';
import { RANK_SETS } from '../../game/equipment/armour.js';
import { wornArmourParts } from '../equipment/armour-models.js';
import { paintedArmourPart } from '../equipment/painted-armour.js';
import { TITLE_RARITY } from '../../game/progression/titles.js';
import { ITEMS } from '../../game/equipment/items.js';
import { singleArrow, ARROW_LOOKS, isCrossbow } from '../equipment/bowmodels.js';
import { BowString, bowGrip, cutBowString } from '../equipment/bowstring.js';
import { createHoverMarker, updateHoverMarker } from '../engine/hover-target.js';
import { POP_TIME, popScale } from '../effects/feel.js';
import { Gusts, flapWings } from '../effects/gusts.js';
import { BoatWake } from '../effects/boat-wake.js';
import { TitanMotion, TITAN_PART, TITAN_EYES, poseTitan } from '../creature-rigs/special/titan-rig.js';
import { Instances, flashMaterial, warmCreatureProgram } from '../creature-rigs/creature-batch.js';
import { FigureSkin } from './figure-skin.js';

function primaryGeometryColour(geometry) {
  const colors = geometry?.getAttribute('color');
  if (!colors?.count) return null;
  const stride = Math.max(1, Math.floor(colors.count / 256));
  const counts = new Map();
  for (let i = 0; i < colors.count; i += stride) {
    const r = colors.getX(i), g = colors.getY(i), b = colors.getZ(i);
    const key = `${Math.round(r * 15)},${Math.round(g * 15)},${Math.round(b * 15)}`;
    const entry = counts.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    entry.count++;
    entry.r += r;
    entry.g += g;
    entry.b += b;
    counts.set(key, entry);
  }
  let dominant = null;
  for (const entry of counts.values()) if (!dominant || entry.count > dominant.count) dominant = entry;
  return dominant ? new THREE.Color().setRGB(dominant.r / dominant.count, dominant.g / dominant.count, dominant.b / dominant.count) : null;
}

/**
 * Classifies an item definition into its held-item grip profile for both third-person and
 * first-person rendering.
 *
 * How: Inspects `def` flags in priority order (`ranged` -> `'bow'`, `magic` -> `'staff'`,
 * `arrow` -> `'arrow'`, `tool || weapon` -> `true`, otherwise `false`).
 * Why: Magic staves and loose arrows previously lacked `tool`/`weapon`/`ranged` flags, causing
 * both renderers to hold them as tiny palm-carried items instead of properly gripped equipment.
 * Benefits: Single source of truth shared across `PlayerModel`, `FirstPersonItem`, and `main.js`,
 * ensuring consistent orientation, scale, and animations across all camera modes.
 *
 * @param {object|null|undefined} def - Item definition from `ITEMS`.
 * @returns {'bow'|'staff'|'arrow'|boolean} Grip profile tag passed to `setHeld()`.
 */
export const heldGripKind = (def) => (
  def?.ranged ? 'bow'
    : def?.magic ? 'staff'
      : def?.arrow ? 'arrow'
        : def && (def.tool || def.weapon) ? true
          : false
);

const STAFF_AURA_PALETTE = {
  blackhole_staff: { color: 0xb43cff, accent: 0xffe066, voidCore: true, scale: 1.28 },
  cosmos_staff: { color: 0x9b72ff, accent: 0xe6d8ff, voidCore: false, scale: 1.16 },
  nebula_staff: { color: 0xc86bff, accent: 0x7ae8ff, voidCore: false, scale: 1.06 },
  starlight_staff: { color: 0xffe875, accent: 0xffffff, voidCore: false, scale: 1.02 },
  lightning_staff: { color: 0x7ee8ff, accent: 0xfff078, voidCore: false, scale: 1.02 },
  ember_staff: { color: 0xff6b28, accent: 0xffd066, voidCore: false, scale: 0.96 },
  frost_staff: { color: 0x62e6ff, accent: 0xe2f9ff, voidCore: false, scale: 0.96 },
  earthshaker_staff: { color: 0xe09638, accent: 0xffe07d, voidCore: false, scale: 1.0 },
  verdant_staff: { color: 0x56e37a, accent: 0xc2ffd2, voidCore: false, scale: 0.96 },
  cinder_grimoire: { color: 0xff6228, accent: 0xffc048, voidCore: false, scale: 0.78 },
  rimeglass_grimoire: { color: 0x7fe0ff, accent: 0xeafcff, voidCore: false, scale: 0.78 },
  stormcall_grimoire: { color: 0x7fb8ff, accent: 0xfff27a, voidCore: false, scale: 0.78 },
  thornleaf_grimoire: { color: 0x66c978, accent: 0xc8ff8a, voidCore: false, scale: 0.78 },
  sunlit_grimoire: { color: 0xffc23a, accent: 0xffffff, voidCore: false, scale: 0.82 },
  gloomwrit_grimoire: { color: 0x7a4fc8, accent: 0xcfb8ff, voidCore: true, scale: 0.78 },
  voidheart_grimoire: { color: 0x9a5cff, accent: 0xe4c6ff, voidCore: true, scale: 0.9 },
};

// A grimoire is not gripped: the book floats beside its reader and the spell it holds hovers over the
// open right hand as an orb of its element (a fireball for a fire grimoire).
export const isGrimoire = (id) => typeof id === 'string' && id.endsWith('_grimoire');
export const grimoireElement = (id) => ITEMS[id]?.magic?.look ?? 'arcane';

// A spell orb over an open hand is drawn solid, so a fireball stays orange on a bright day instead of
// washing out to white the way an additive staff glow does; a staff tip keeps its additive glow.
export function setOrbSolid(parts, solid) {
  for (const part of parts) {
    const blending = solid ? THREE.NormalBlending : THREE.AdditiveBlending;
    if (part.material.blending === blending) continue;
    part.material.blending = blending;
    part.material.needsUpdate = true;
  }
}

/**
 * Resolves the tip-aura color, accent highlight, black-hole singularity core flag, and scale for a magic staff.
 *
 * How: Looks up curated elemental/space/blackhole palette entries by item id, falling back to `def.magic`
 * properties scaled gently by rarity (`unique` through `divine`).
 * Why: Both third-person `PlayerModel` and first-person `FirstPersonItem` render live elemental/space auras
 * on magic staves and must stay visually consistent without duplicating color tables.
 * Benefits: Shared single source of truth across views with special event-horizon visuals for `blackhole_staff`.
 *
 * @param {string|null} id - Equipped item id from `ITEMS`.
 * @returns {{ color: number, accent: number, voidCore: boolean, scale: number }|null} Aura descriptor or null.
 */
export function staffAuraSpec(id) {
  const def = id ? ITEMS[id] : null;
  if (!def?.magic) return null;
  if (STAFF_AURA_PALETTE[id]) return STAFF_AURA_PALETTE[id];
  const tierScale = def.rarity === 'divine' ? 1.22 : def.rarity === 'mythic' ? 1.14 : def.rarity === 'legendary' ? 1.08 : def.rarity === 'unique' ? 1.02 : 0.94;
  return {
    color: def.color ?? 0xc084fc,
    accent: 0xffffff,
    voidCore: !!def.magic.blackhole,
    scale: tierScale,
  };
}

// How a bow is carried and drawn in third person, as a left-handed archer: gripped at its middle in
// the right hand (armR; the frame is mirrored, so armR is the right hand) and drawn with the left.
// carry: the upper arm a little forward (arm) and out from the body (out), the forearm bent up level
// at the hip (elbow), the bow out clear of the body with its top leaning forward (pitch).
// aim: the body turned side-on toward the draw hand (turn), the bow arm straight out at shoulder
// height toward the target, swung a little out past the aim line (reach) so the big head does not hide
// the bow from behind; the bow still points at the target, its top tilted in (cant); the draw arm raised with its elbow up
// level with the shoulder (drawArm, as armL's x, y, z turn) and the hand bent back to the cheek
// (drawElbow). size: tip to tip, about head to knee. Angles in radians.
const BOW_PARENT = new THREE.Quaternion(), BOW_FACE = new THREE.Quaternion(), BOW_TURN = new THREE.Quaternion(), BOW_TILT = new THREE.Quaternion();
const BOW_AXIS_X = new THREE.Vector3(1, 0, 0), BOW_AXIS_Y = new THREE.Vector3(0, 1, 0), BOW_AXIS_Z = new THREE.Vector3(0, 0, 1);
export const BOW_STANCE = {
  size: 1.05,
  arrow: 0.7, // the nocked arrow, as a share of the bow
  carry: { arm: -0.35, out: 0.42, elbow: 1.2, pitch: 0.45 },
  aim: { turn: 0.7, reach: 0.35, cant: 0.22, drawArm: [-1.45, 0, 0.9], drawElbow: 1.9 },
};

/**
 * Resolves the third-person grip, scale, hand offset, resting rotation, and ready-arm poise for
 * an equipped item in `PlayerModel`.
 *
 * How: Classifies the item using `isTool` (`'bow'`, `'staff'`, `'arrow'`, `true`, or `false`)
 * combined with the weapon's id and `ITEMS[id]` metadata (crossbows, grimoires, polearms,
 * greatswords, heavy warhammers/greataxes, daggers, swords, and tools).
 * Why: Previously bows sat bolt-vertical and staves tilted backward into the character's shoulder
 * during idle and soaring flight due to `'XYZ'` Euler ordering and negative net pitch.
 * Benefits: Seats bows and staves squarely in the right fist with natural forward-and-outward cant
 * across standing, ready-guard, aiming, and soaring poses without shoulder or head clipping.
 *
 * @param {string|null} id - Item identifier from `ITEMS`.
 * @param {'bow'|'staff'|'arrow'|boolean} isTool - Grip profile returned by `heldGripKind()`.
 * @returns {object} Normalized grip configuration (`style`, `targetSize`, `gripFraction`, `pos`, `rot`, `order`, `readyArmX`, `readyArmZ`).
 */
export function thirdPersonGripProfile(id, isTool) {
  if (isTool === 'bow') {
    if (isCrossbow(id)) {
      return {
        style: 'crossbow',
        targetSize: id === 'arbalest' || id === 'dreadvault_crossbow' ? 1.02 : 0.9,
        gripFraction: 0.5,
        pos: [0.02, -0.44, 0.05],
        rot: [-0.22, -Math.PI / 2, -0.18],
        order: 'YXZ',
        readyArmX: -0.52,
        readyArmZ: 0.16,
      };
    }
    return {
      style: 'bow',
      targetSize: BOW_STANCE.size,
      gripFraction: 0.5,
      pos: [0.04, -0.44, 0.02],
      rot: [0.34, -Math.PI / 2, 0.48], // in the hand, when swimming, flying or riding (see poseBow)
      order: 'YXZ',
      readyArmX: BOW_STANCE.carry.arm,
      readyArmZ: BOW_STANCE.carry.out,
    };
  }
  if (isTool === 'staff') {
    if (isGrimoire(id)) {
      return {
        style: 'grimoire',
        targetSize: 0.62,
        gripFraction: 0.38,
        pos: [0.02, -0.44, 0.07],
        rot: [0.85, -0.35, 0],
        order: 'YXZ',
        readyArmX: -0.62,
        readyArmZ: 0.14,
      };
    }
    return {
      style: 'staff',
      targetSize: 1.46,
      gripFraction: 0.4,
      pos: [0.02, -0.43, 0.04],
      rot: [0.96, 0, -0.28],
      order: 'YXZ',
      readyArmX: -0.4,
      readyArmZ: 0.2,
    };
  }
  if (isTool === 'arrow') {
    return {
      style: 'arrow',
      targetSize: 0.82,
      gripFraction: 0.38,
      pos: [0.01, -0.43, 0.05],
      rot: [1.18, 0, 0],
      readyArmX: -0.32,
      readyArmZ: 0.12,
    };
  }
  if (isTool) {
    const key = id ?? '';
    if (/(?:spear|lance|halberd|glaive|trident|pike|scythe)/.test(key)) {
      return {
        style: 'polearm',
        targetSize: 1.44,
        gripFraction: 0.28,
        pos: [0.03, -0.44, 0.06],
        rot: [0.68, -Math.PI / 2, 0.04],
        readyArmX: -0.42,
        readyArmZ: 0.16,
      };
    }
    if (/(?:greatsword|claymore|executioner|cleaver|titanblade|eclipse_edge|reaver|dawnbreaker|ex_blade)/.test(key)) {
      return {
        style: 'greatsword',
        targetSize: 1.28,
        gripFraction: 0.15,
        pos: [0.03, -0.44, 0.06],
        rot: [0.85, -Math.PI / 2, 0.08],
        readyArmX: -0.52,
        readyArmZ: 0.18,
      };
    }
    if (/(?:warhammer|maul|crusher|greataxe|battleaxe|world_feller|vein_breaker)/.test(key)) {
      return {
        style: 'heavy',
        targetSize: 1.12,
        gripFraction: 0.18,
        pos: [0.03, -0.44, 0.06],
        rot: [0.88, -Math.PI / 2, 0.06],
        readyArmX: -0.52,
        readyArmZ: 0.18,
      };
    }
    if (/dagger/.test(key)) {
      return {
        style: 'dagger',
        targetSize: 0.72,
        gripFraction: 0.18,
        pos: [0.02, -0.44, 0.05],
        rot: [1.05, -Math.PI / 2, 0.04],
        readyArmX: -0.4,
        readyArmZ: 0.14,
      };
    }
    if (/(?:sword|rapier|emberblade|runeblade|fang|katana)/.test(key)) {
      return {
        style: 'sword',
        targetSize: 0.98,
        gripFraction: 0.16,
        pos: [0.02, -0.44, 0.06],
        rot: [0.9, -Math.PI / 2, 0.06],
        readyArmX: -0.46,
        readyArmZ: 0.16,
      };
    }
    return {
      style: 'tool',
      targetSize: 0.86,
      gripFraction: 0.16,
      pos: [0.02, -0.44, 0.05],
      rot: [0.95, -Math.PI / 2, 0.04],
      readyArmX: -0.38,
      readyArmZ: 0.14,
    };
  }
  return {
    style: 'item',
    targetSize: 0.6,
    gripFraction: 0,
    pos: [0, -0.56, 0.2],
    rot: [0, -Math.PI / 4, 0],
    readyArmX: 0,
    readyArmZ: 0,
  };
}

const HALO_GOLD = 0xffcf4a, EX_TRIM = 0xfff3c4; // as on the EX set's icons (render/armour-models.js)

// How each part of a set piece's own sculpture (render/armour-models.js wornArmourParts) is worn.
// on: the body part it rides ('body', or a limb, which it then swings with); model: the part of the
// sculpture ('whole', 'L', 'R', 'waist'); at: the voxel it is held by; size: one voxel's x, y, z in
// metres; pos: where that voxel sits on the body part; flip: turned end over end (a vambrace's hand
// hangs at the wrist, its back still facing forward). The left limbs (-x) wear the parts whose outer
// edge is at -x: L, or R turned over.
const WORN_FIT = {
  // each core plate sits a hair outside the body part it covers (head 0.46 x 0.42 x 0.42, body
  // 0.5 x 0.5 x 0.3, arm 0.16 x 0.22, leg 0.22 x 0.26, boot 0.24 x 0.27), so the armour hugs the figure
  helm: [{ on: 'body', model: 'whole', at: [4, 0, 4], size: [0.062, 0.062, 0.058], pos: [0, 0.985, 0] }], // its inset dome starts just over the head
  cuirass: [{ on: 'body', model: 'whole', at: [4, 3, 2], size: [0.064, 0.064, 0.08], pos: [0, 0.49, 0] }],
  pauldrons: [
    { on: 'armL', model: 'L', at: [2, 3, 2], size: [0.052, 0.055, 0.062], pos: [-0.01, -0.06, 0] },
    { on: 'armR', model: 'R', at: [2, 3, 2], size: [0.052, 0.055, 0.062], pos: [0.01, -0.06, 0] },
  ],
  vambraces: [
    { on: 'armL', model: 'R', at: [2, 0, 2], size: [0.048, 0.036, 0.06], pos: [0, -0.02, 0], flip: true },
    { on: 'armR', model: 'L', at: [2, 0, 2], size: [0.048, 0.036, 0.06], pos: [0, -0.02, 0], flip: true },
  ],
  greaves: [
    { on: 'body', model: 'waist', at: [5, 10, 2], size: [0.054, 0.05, 0.085], pos: [0, 0.43, 0] },
    { on: 'legL', model: 'L', at: [2, 0, 2], size: [0.06, 0.046, 0.068], pos: [0, -0.42, 0] },
    { on: 'legR', model: 'R', at: [8, 0, 2], size: [0.06, 0.046, 0.068], pos: [0, -0.42, 0] },
  ],
  sabatons: [
    { on: 'legL', model: 'L', at: [2, 0, 3.5], size: [0.062, 0.034, 0.04], pos: [0, -0.505, 0.02] },
    { on: 'legR', model: 'R', at: [2, 0, 3.5], size: [0.062, 0.034, 0.04], pos: [0, -0.505, 0.02] },
  ],
};
// A worn part's geometry, made once per piece and part and shared by every figure wearing it, with
// its outline: a line along every edge where the plate turns a corner (not between two voxels lying
// flat side by side), so each block of the armour reads sharp and distinct.
const wornGeometry = new Map();
const WORN_EDGE = new THREE.LineBasicMaterial({ color: 0x1a1426, transparent: true, opacity: 0.55 });
// The lit voxels of a part (a closed helm's eyes, a cuirass's core) are drawn again over it unlit and
// brighter than white, so they read as light, each with a soft halo of its own colour about it.
const WORN_GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.5, 1.5), toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
let glowHaloMap = null;
const glowHalos = new Map();
function glowHalo(colour) {
  const key = colour.getHexString();
  if (!glowHalos.has(key)) {
    if (!glowHaloMap && typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d'), grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, 'rgba(255,255,255,0.7)');
      grad.addColorStop(0.3, 'rgba(255,255,255,0.25)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = grad;
      x.fillRect(0, 0, 64, 64);
      glowHaloMap = new THREE.CanvasTexture(c);
    }
    glowHalos.set(key, new THREE.SpriteMaterial({ map: glowHaloMap, color: colour, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  }
  return glowHalos.get(key);
}

const PRESENCE_MANTLE_URL = new URL('../../../assets/aura/aura_flame_mantle.png', import.meta.url).href;
const PRESENCE_FIRE_URL = new URL('../../../assets/aura/aura_flame_fire.png', import.meta.url).href;
let presenceFlameMaps = null;

/**
 * Lazily loads shared smooth-filtered anime flame textures for `PlayerModel.presenceAura`.
 *
 * How: Creates two `THREE.Texture` instances (`aura_flame_mantle.png` and `aura_flame_fire.png`)
 * once on first browser render and caches them across all character models, returning `null` in
 * headless Node tests where `document` is absent.
 * Why: Allows the player's Conqueror's Will / Aura Armor Set flame cloak to display crisp,
 * multi-tone stylized anime fire without breaking server-side or Vitest unit tests.
 * Benefits:
 * - Zero duplicate texture uploads across character instances.
 * - Safe no-op fallback in headless Vitest environments.
 *
 * @returns {{ mantle: THREE.Texture, fire: THREE.Texture } | null} Cached texture pair or `null`.
 */
function getPresenceFlameMaps() {
  if (presenceFlameMaps) return presenceFlameMaps;
  if (typeof document === 'undefined') return null;
  const loader = new THREE.TextureLoader();
  const load = (url) => {
    const t = loader.load(url);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  presenceFlameMaps = {
    mantle: load(PRESENCE_MANTLE_URL),
    fire: load(PRESENCE_FIRE_URL),
  };
  return presenceFlameMaps;
}
// where the halos of a lit part go: one at the middle of each cluster of its lit voxels (an eye, a
// sensor, a core), in the colour they average to
function glowSpots(g) {
  const pos = g.attributes.position, col = g.attributes.color, n = pos.count, parent = [...Array(n).keys()];
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (Math.hypot(pos.getX(i) - pos.getX(j), pos.getY(i) - pos.getY(j), pos.getZ(i) - pos.getZ(j)) < 0.02) parent[find(i)] = find(j);
    }
  }
  const spots = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i), s = spots.get(r) ?? { p: new THREE.Vector3(), c: new THREE.Color(0, 0, 0), n: 0 };
    s.p.x += pos.getX(i); s.p.y += pos.getY(i); s.p.z += pos.getZ(i);
    s.c.r += col.getX(i); s.c.g += col.getY(i); s.c.b += col.getZ(i);
    s.n++;
    spots.set(r, s);
  }
  return [...spots.values()].map((s) => ({ at: s.p.divideScalar(s.n), colour: s.c.multiplyScalar(1 / s.n) }));
}
function wornPartGeometry(id, model, fit) {
  const key = `${id}|${fit.on}`;
  if (!wornGeometry.has(key)) {
    const g = fitWorn(toGeometry(model).clone(), fit);
    wornGeometry.set(key, { g, edges: new THREE.EdgesGeometry(g, 30) });
  }
  return wornGeometry.get(key);
}
// A part built at 0.1 a voxel, moved and sized to where it is worn.
function fitWorn(g, fit) {
  const [ax, ay, az] = fit.at, [sx, sy, sz] = fit.size;
  g.translate(-ax * 0.1, -ay * 0.1, -az * 0.1);
  if (fit.flip) g.rotateZ(Math.PI);
  g.scale(sx / 0.1, sy / 0.1, sz / 0.1);
  g.translate(...fit.pos);
  g.computeBoundingSphere();
  return g;
}
// The same part as a few painted boxes (painted-armour.js), for the painted figures: no outline of
// lines, its plate edges are in the paint.
function wornPaintGeometry(id, part, fit) {
  const key = `${id}|${fit.on}|paint`;
  if (!wornGeometry.has(key)) {
    const baked = paintedArmourPart(id, part);
    wornGeometry.set(key, baked && { g: fitWorn(baked.g.clone(), fit), texture: baked.texture, primary: baked.primary });
  }
  return wornGeometry.get(key);
}
import { RANK_ARMOR } from '../../game/settlements/villagers.js';
import { RANKS } from '../../game/settlements/garrison.js';
import { ARCHETYPES } from '../../game/settlements/mercenaries.js';
import { ARMOR_THEMES } from '../../game/settlements/mercenaries-data.js';
import { rankSetPieces, wardenSuitPieces } from '../../game/equipment/armour.js';
import { npcArmourIds, registerArmourLook } from '../equipment/armour-models.js';
import { NPC_LOOKS } from '../equipment/crafted-armour.js';

// What a hunter wears (in ARMOR_SLOTS order, for setWornArmour): a Guild enforcer their rank's own
// set; a mercenary their theme's colours as crafted armour of the kind its name says, finer the
// higher their tier (9, the lowest, to 1).
const THEME_OF = Object.fromEntries(ARMOR_THEMES.map((t) => [t.id, t]));
const kindOfTheme = (name) => (/fur/i.test(name) ? 'fur'
  : /leather|hide/i.test(name) ? 'leather'
    : /silk|weave|garb|coat|cloak|robe|vestment/i.test(name) ? 'cloth'
      : /crystal|glass(?!.*obsidian)/i.test(name) ? 'crystal' : 'plate');
export function hunterArmourIds(h) {
  if (h.suit === 'vigil') {
    const p = wardenSuitPieces(); // head, shoulders, body, arms, legs, feet
    return [p[0], p[2], p[5], null, p[3], p[4], p[1]];
  }
  if (h.faction === 'guild' && h.guildRank) {
    const p = rankSetPieces(h.guildRank); // head, shoulders, body, arms, legs, feet
    if (p.length) return [p[0], p[2], p[5], null, p[3], p[4], p[1]];
  }
  const colors = h.armor;
  if (!colors?.[1]) return null;
  const theme = THEME_OF[h.armorId], tier = Math.max(0, Math.min(7, 9 - (h.tier ?? 9)));
  const key = `merc.${h.armorId ?? 'plain'}.${tier}`;
  registerArmourLook(key, { kind: kindOfTheme(theme?.name ?? ''), tier, P: colors[1], T: colors[3] ?? colors[2], A: colors[6] ?? 0xc9a86a, F: colors[3] ?? 0xe0d2b4, G: colors[6] ?? 0x7fe9f5 });
  return npcArmourIds(key);
}

// Two 0xRRGGBB colours blended: k = 0 gives a, 1 gives b.
const mix = (a, b, k) => {
  const ch = (shift) => Math.round(((a >> shift) & 255) * (1 - k) + ((b >> shift) & 255) * k) << shift;
  return ch(16) | ch(8) | ch(0);
};
const AURA_MOTES = 12;
const PRESENCE_MOTES = 10;
const EAT_TIME = 1.1, EAT_BITES = 4;
// how many times life size the hero grows while hanging above a Hero Descent target (see poseHeroDive)
const HERO_DIVE_SIZE = 16;
// seconds: tipping the can over the soil, filling it at the water, and filling the flask then drinking
export const POUR_TIME = 1.0, FILL_TIME = 1.6, FLASK_FILL_TIME = 2.0;
const between = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const HURT_RED = new THREE.Color(0xff2a2a), HURT_GLOW = new THREE.Color(0x8a0f0f);

const STARTER_VISUALS = {
  trail: [], layered: ['layered_panel', 'collar'], apron: ['apron', 'rolled_sleeves'],
  coat: ['coat_tails', 'collar'], wrapped: ['sash'], vest: ['vest', 'utility_belt'],
};

// Pure presentation lookup: ownership is enforced by Game, while the renderer safely falls back.
export function outfitVisual(id, cut = 'trail') {
  const outfit = OUTFITS[id];
  if (outfit) return { id: outfit.id, outfit: true, details: outfit.details, primary: outfit.primary, secondary: outfit.secondary, accent: outfit.accent };
  const starter = Object.hasOwn(STARTER_VISUALS, cut) ? cut : 'trail';
  return { id: starter, outfit: false, details: STARTER_VISUALS[starter], primary: null, secondary: null, accent: null };
}

// A trial: with ?painted the hero is a few painted boxes (painted-traveller.js), not voxels.
export const HERO_FIGURE = { painted: typeof location !== 'undefined' && new URLSearchParams(location.search).has('painted') };
const ARMAMENT_BLACK = new THREE.Color(0x140306); // Armament Will's hardening: black, warmed with crimson
const part = (w, h, d, color, x, y, z) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
};

// A limb that swings from its top end.
const limb = (w, h, d, color, x, y) => {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  pivot.add(part(w, h, d, color, 0, -h / 2, 0));
  return pivot;
};

// Elbows and knees, for poses that need them (PlayerModel.poseHeroDive). A limb is one piece that swings
// from its top; splitLimb cuts it at `at` (a height down the limb) into the part above, which stays,
// and a hinge below, which then bends. Whatever hangs wholly below the joint (boots, cuffs, the held
// weapon) moves onto the hinge; whatever spans it (the bare limb, a sleeve, a vambrace) is cut in two
// along its faces, the lower half drawn on the hinge with the same material, so colour, hurt flash
// and enchant glow carry over. joinLimb puts everything back exactly as it was.
const limbHalves = new WeakMap(); // geometry -> Map(cut key -> [upper, lower]), shared by every figure
const LIMB_MATRIX = new THREE.Matrix4();
function cutGeometry(geometry, m, at, per) {
  let cuts = limbHalves.get(geometry);
  if (!cuts) limbHalves.set(geometry, (cuts = new Map()));
  const e = m.elements, key = `${at}|${per}|${[e[1], e[5], e[9], e[13]].map((v) => v.toFixed(4)).join()}`;
  if (cuts.has(key)) return cuts.get(key);
  let pair;
  const box = geometry.type === 'BoxGeometry' && per === 3 && Math.abs(e[1]) < 1e-6 && Math.abs(e[9]) < 1e-6 && e[5] > 0;
  if (box) {
    // a plain upright box becomes two closed boxes meeting at the joint
    const { width, height, depth } = geometry.parameters, cut = (at - e[13]) / e[5];
    const piece = (from, to) => new THREE.BoxGeometry(width, Math.max(0.001, to - from), depth).translate(0, (from + to) / 2, 0);
    pair = [piece(cut, height / 2), piece(-height / 2, cut)];
  } else pair = sliceGeometry(geometry.index ? geometry.toNonIndexed() : geometry, e, at, per);
  cuts.set(key, pair);
  return pair;
}
// Every triangle (per 3) or segment (per 2) sliced by the plane y = at in limb space, attributes
// carried across the cut, into the part above and the part below.
function sliceGeometry(src, e, at, per) {
  const names = Object.keys(src.attributes), attrs = names.map((n) => src.getAttribute(n));
  const pos = src.getAttribute('position');
  const out = [names.map(() => []), names.map(() => [])];
  const vertex = (v) => attrs.map((a) => Array.from({ length: a.itemSize }, (_, c) => a.array[v * a.itemSize + c]));
  const lerp = (a, b, t) => a.map((arr, i) => arr.map((x, c) => x + (b[i][c] - x) * t));
  const emit = (side, verts) => {
    // a polygon fanned into triangles (or a segment kept as one)
    const list = per === 2 ? verts : verts.slice(1, -1).flatMap((v, i) => [verts[0], v, verts[i + 2]]);
    for (const v of list) v.forEach((vals, i) => out[side][i].push(...vals));
  };
  for (let i = 0; i + per <= pos.count; i += per) {
    const vs = [], ds = [];
    for (let v = i; v < i + per; v++) {
      vs.push(vertex(v));
      ds.push(e[1] * pos.getX(v) + e[5] * pos.getY(v) + e[9] * pos.getZ(v) + e[13] - at);
    }
    if (ds.every((d) => d >= 0)) { emit(0, vs); continue; }
    if (ds.every((d) => d <= 0)) { emit(1, vs); continue; }
    if (per === 2) {
      // a segment crossing the cut: [above end, cut point] and [below end, cut point]
      const x = lerp(vs[0], vs[1], ds[0] / (ds[0] - ds[1]));
      emit(0, [ds[0] > 0 ? vs[0] : vs[1], x]);
      emit(1, [ds[0] < 0 ? vs[0] : vs[1], x]);
      continue;
    }
    const up = [], down = [];
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3;
      if (ds[a] >= 0) up.push(vs[a]);
      if (ds[a] <= 0) down.push(vs[a]);
      if ((ds[a] > 0 && ds[b] < 0) || (ds[a] < 0 && ds[b] > 0)) {
        const x = lerp(vs[a], vs[b], ds[a] / (ds[a] - ds[b]));
        up.push(x);
        down.push(x);
      }
    }
    emit(0, up);
    emit(1, down);
  }
  return out.map((lists) => {
    const g = new THREE.BufferGeometry();
    attrs.forEach((a, i) => g.setAttribute(names[i], new THREE.BufferAttribute(new a.array.constructor(lists[i]), a.itemSize, a.normalized)));
    g.computeBoundingSphere();
    return g;
  });
}
const cuttable = (o) => (o.isMesh || o.isLineSegments) && !!o.geometry?.getAttribute('position') && !Array.isArray(o.material)
  && Object.values(o.geometry.attributes).every((a) => !a.isInterleavedBufferAttribute);
// Cut `obj` (whose transform to limb space is `toLimb`) in two, swapping its geometry for the upper
// half and returning a twin holding the lower half; its children are cut, or carried, in turn.
function cutObject(obj, toLimb, at, record) {
  const [upper, lower] = cutGeometry(obj.geometry, toLimb, at, obj.isLineSegments ? 2 : 3);
  record.swaps.push([obj, obj.geometry]);
  obj.geometry = upper;
  const twin = obj.isLineSegments ? new THREE.LineSegments(lower, obj.material) : new THREE.Mesh(lower, obj.material);
  twin.castShadow = obj.castShadow;
  twin.renderOrder = obj.renderOrder;
  twin.position.copy(obj.position);
  twin.quaternion.copy(obj.quaternion);
  twin.scale.copy(obj.scale);
  record.twins.push([twin, obj]);
  for (const child of [...obj.children]) {
    const m = new THREE.Matrix4().multiplyMatrices(toLimb, child.matrix);
    if (cuttable(child)) twin.add(cutObject(child, m, at, record));
    else if (m.elements[13] < at) {
      record.moves.push([child, obj, child.position.y, child.position.y]);
      twin.add(child);
    }
  }
  return twin;
}
function splitLimb(limb, at, keepWhole) {
  const hinge = new THREE.Group();
  hinge.position.set(0, at, 0);
  const record = { limb, hinge, at, swaps: [], twins: [], moves: [] };
  for (const child of [...limb.children]) {
    child.updateMatrix();
    let low = child.position.y, high = child.position.y;
    if (cuttable(child) && !keepWhole.includes(child)) {
      if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
      const { min, max } = child.geometry.boundingBox, e = child.matrix.elements;
      low = Infinity;
      high = -Infinity;
      for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
        const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
        low = Math.min(low, wy);
        high = Math.max(high, wy);
      }
    }
    if (high <= at + 0.005) {
      record.moves.push([child, limb, child.position.y, child.position.y - at]);
      child.position.y -= at;
      hinge.add(child);
    } else if (low < at - 0.005 && cuttable(child) && !keepWhole.includes(child)) {
      const twin = cutObject(child, LIMB_MATRIX.copy(child.matrix), at, record);
      twin.position.y -= at;
      hinge.add(twin);
    }
  }
  limb.add(hinge);
  return record;
}
function joinLimb(record) {
  for (const [twin] of record.twins) twin.removeFromParent();
  for (const [obj, geometry] of record.swaps) obj.geometry = geometry;
  for (const [obj, home, was, moved] of record.moves) {
    // a piece put back where it was; one re-placed meanwhile (a new weapon in hand) keeps its new place
    if (obj.position.y === moved) obj.position.y = was;
    if (obj.parent) home.add(obj);
  }
  record.hinge.removeFromParent();
}

const SOVEREIGN_WINGS = 0xa45cff; // Sovereign form's wings: a transcendental violet
// The wings of light a flyer spreads from the shoulders (PlayerModel.wings): a jointed arm and hand
// with a lit leading edge, coverts along both, four secondaries under the arm and five long primaries
// from the hand, each feather with a pale shaft and a lit tip, and streaks of wind that trail off the
// feathers while boosting. One `open` (PlayerModel.spreadWings) drives every joint, so a wing blooms
// open: the arm swings out and up, the hand unfolds from along the arm, and the feathers fan out from
// lying along their bones.
// How each piece takes the wing's colour (setWings): [how far toward white (below 0: toward dark), glow]
// Each piece glows in its own shade, so a pale (white) wing still shows its feathers apart.
const WING_SHADES = {
  bone: [0.3, 0.3], edge: [0.85, 0.9], joint: [-0.45, 0.15], covert: [0.12, 0.3],
  a: [-0.06, 0.22], b: [-0.28, 0.16], shaft: [0.6, 0.5], tip: [0.75, 1.0],
};
const SECONDARIES = [0.62, 0.66, 0.7, 0.74], PRIMARIES = [0.74, 0.86, 0.98, 1.1, 1.2]; // feather lengths, root outward
const lightWing = (s) => {
  const piece = (parent, w, h, d, x, y, z, shade) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.4 }));
    mesh.position.set(x, y, z);
    mesh.userData.wingShade = shade;
    mesh.userData.fx = true; // light keeps its glow through a damage flash
    parent.add(mesh);
    return mesh;
  };
  const gusts = [];
  // a feather hanging from its quill's root: the vane, a pale shaft down it, a lit tip, and maybe a
  // streak of wind running back off the tip
  const feather = (parent, x, len, shade, gust) => {
    const quill = new THREE.Group();
    quill.position.set(x, -0.05, 0);
    piece(quill, 0.19, len, 0.03, 0, -len / 2, 0, shade);
    piece(quill, 0.035, len * 0.88, 0.045, 0, -len * 0.47, 0, 'shaft');
    piece(quill, 0.17, 0.12, 0.04, 0, -len + 0.06, 0, 'tip');
    if (gust) {
      const streak = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      streak.userData.fx = true;
      streak.userData.from = -len;
      streak.userData.phase = Math.random();
      streak.visible = false;
      streak.renderOrder = 6;
      quill.add(streak);
      gusts.push(streak);
    }
    parent.add(quill);
    return quill;
  };
  const hinge = new THREE.Group();
  const arm = new THREE.Group();
  arm.position.x = s * 0.08;
  hinge.add(arm);
  piece(arm, 0.2, 0.2, 0.15, 0, 0, 0, 'joint'); // the shoulder joint
  piece(arm, 0.88, 0.1, 0.09, s * 0.44, 0, 0, 'bone');
  piece(arm, 0.88, 0.04, 0.1, s * 0.44, 0.065, 0, 'edge'); // the lit leading edge
  for (const [x, h] of [[0.2, 0.22], [0.46, 0.2], [0.72, 0.18]]) piece(arm, 0.28, h, 0.05, s * x, -0.13, -0.012, 'covert').rotation.z = -s * 0.14;
  const secondaries = SECONDARIES.map((len, i) => feather(arm, s * (0.14 + i * 0.22), len, i % 2 ? 'b' : 'a', i % 2 === 1));
  const wrist = new THREE.Group();
  wrist.position.x = s * 0.88;
  arm.add(wrist);
  piece(wrist, 0.16, 0.16, 0.13, 0, 0, 0, 'joint'); // the wrist
  piece(wrist, 0.08, 0.08, 0.15, 0, 0.03, 0, 'tip'); // a lit stud on it
  piece(wrist, 0.76, 0.09, 0.08, s * 0.38, 0, 0, 'bone');
  piece(wrist, 0.76, 0.04, 0.09, s * 0.38, 0.06, 0, 'edge');
  for (const x of [0.2, 0.48]) piece(wrist, 0.26, 0.16, 0.05, s * x, -0.11, -0.012, 'covert').rotation.z = -s * 0.1;
  const primaries = PRIMARIES.map((len, i) => feather(wrist, s * (0.06 + i * 0.16), len, i % 2 ? 'a' : 'b', i >= 1));
  // where gusts tear away (see wingTips): the tip of the longest primary
  const tip = new THREE.Object3D();
  tip.position.y = -PRIMARIES[PRIMARIES.length - 1];
  primaries[primaries.length - 1].add(tip);
  hinge.userData = { side: s, arm, wrist, secondaries, primaries, gusts, tip };
  return hinge;
};
// How tightly a Double Burst squeezes the ring at the feet `t` seconds in (null: no burst): drawn in as
// the first shockwave goes off, tightest as the second fires, held through the surge, let out as it fades.
const burstSqueezeAt = (t) => (t == null ? 0 : Math.max(sonicBurstEnvelope(t), t < SONIC_BURST.gap ? t / SONIC_BURST.gap : 0));

// Blocky character facing +z. update() animates walking and tool swings.
export class PlayerModel {
  // look: the colours and features of the character, as the creator makes them (see game/looks.js).
  // A look with parts missing (a villager's, or one saved before the creator grew) gets the defaults.
  constructor(look, itemModels, detailed = true) {
    this.itemModels = itemModels;
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ'; // so leaning forward or back follows the way the character faces
    // Iron skin: an outline of iron round the figure
    this.ironMarker = createHoverMarker({ color: 0xc9d6e2, opacity: 0.9 });
    this.group.add(this.ironMarker);
    // Everything is built inside a frame that carries the character's build and height, which leaves
    // the group itself free for the turn, lean and flinch animations.
    const g = (this.frame = new THREE.Group());
    this.group.add(g);
    const { skin, shirt, pants, hair, eyes, boots, accent } = DEFAULT_LOOK;
    // the parts whose colour the player can choose, by what they are
    this.lookParts = { skin: [], hair: [], shirt: [], pants: [], eyes: [], boots: [], accent: [] };
    // parts that are only there for some looks: each knows whether it is `on`, and what hides it
    this.optional = [];
    const some = (mesh, under = '') => {
      mesh.userData.on = false;
      mesh.userData.under = under;
      this.optional.push(mesh);
      g.add(mesh);
      return mesh;
    };
    const body = part(0.5, 0.5, 0.3, shirt, 0, 0.75, 0), head = part(0.46, 0.42, 0.42, skin, 0, 1.21, 0);
    g.add(body, head);
    // Hair pieces; which ones show depends on the style. Every piece hides under a helmet, and
    // crown pieces also hide under a cosmetic hat.
    this.hairPieces = {
      top: some(part(0.5, 0.16, 0.46, hair, 0, 1.46, 0), 'helmet'),
      back: some(part(0.5, 0.3, 0.12, hair, 0, 1.3, -0.19), 'helmet'),
      long: some(part(0.52, 0.5, 0.12, hair, 0, 1.02, -0.2), 'helmet'),
      sides: some(part(0.54, 0.34, 0.2, hair, 0, 1.22, -0.08), 'helmet'),
      tuft: some(part(0.2, 0.2, 0.3, hair, 0, 1.55, 0.02), 'helmet hat'),
      fringe: some(part(0.48, 0.1, 0.05, hair, 0, 1.385, 0.215), 'helmet'),
      tail: some(part(0.14, 0.42, 0.12, hair, 0, 1.1, -0.31), 'helmet'),
      bun: some(part(0.22, 0.2, 0.2, hair, 0, 1.52, -0.15), 'helmet hat'),
      hawk: some(part(0.12, 0.24, 0.5, hair, 0, 1.5, -0.01), 'helmet hat'),
      spikeA: some(part(0.13, 0.17, 0.13, hair, -0.14, 1.6, 0.06), 'helmet hat'),
      spikeB: some(part(0.13, 0.2, 0.13, hair, 0.02, 1.62, -0.08), 'helmet hat'),
      spikeC: some(part(0.13, 0.16, 0.13, hair, 0.15, 1.6, 0.05), 'helmet hat'),
      braidL: some(part(0.1, 0.46, 0.1, hair, -0.27, 1.06, 0.1), 'helmet'),
      braidR: some(part(0.1, 0.46, 0.1, hair, 0.27, 1.06, 0.1), 'helmet'),
    };
    this.lookParts.shirt.push(body);
    this.lookParts.skin.push(head);
    this.lookParts.hair.push(...Object.values(this.hairPieces));
    // the face: eyes, brows, and whatever beard and marks the look has
    const eyeL = part(0.07, 0.07, 0.02, eyes, -0.11, 1.22, 0.215), eyeR = part(0.07, 0.07, 0.02, eyes, 0.11, 1.22, 0.215);
    g.add(eyeL, eyeR);
    this.lookParts.eyes.push(eyeL, eyeR);
    this.eyes = [eyeL, eyeR];
    this.brows = [some(part(0.1, 0.03, 0.02, hair, -0.11, 1.285, 0.216)), some(part(0.1, 0.03, 0.02, hair, 0.11, 1.285, 0.216))];
    this.beardPieces = {
      stubble: some(part(0.4, 0.13, 0.012, hair, 0, 1.065, 0.212)),
      moustache: some(part(0.2, 0.05, 0.04, hair, 0, 1.115, 0.225)),
      goatee: some(part(0.14, 0.13, 0.05, hair, 0, 1.04, 0.225)),
      full: some(part(0.48, 0.15, 0.08, hair, 0, 1.04, 0.2)),
    };
    this.lookParts.hair.push(...this.brows, this.beardPieces.moustache, this.beardPieces.goatee, this.beardPieces.full);
    const scar = some(part(0.03, 0.2, 0.012, skin, 0.13, 1.2, 0.214));
    scar.rotation.z = 0.35;
    this.markPieces = {
      freckles: [[-0.14, 1.16], [-0.08, 1.14], [0.08, 1.14], [0.14, 1.16]].map(([x, y]) => some(part(0.03, 0.03, 0.01, skin, x, y, 0.213))),
      blush: [some(part(0.08, 0.05, 0.01, skin, -0.15, 1.14, 0.213)), some(part(0.08, 0.05, 0.01, skin, 0.15, 1.14, 0.213))],
      scar: [scar],
      vitiligo: [some(part(0.12, 0.09, 0.012, skin, -0.14, 1.13, 0.214)), some(part(0.07, 0.12, 0.012, skin, 0.15, 1.25, 0.214))],
      beauty: [some(part(0.035, 0.035, 0.014, hair, 0.15, 1.13, 0.216))],
      undereye: [some(part(0.13, 0.025, 0.012, accent, -0.11, 1.165, 0.216)), some(part(0.13, 0.025, 0.012, accent, 0.11, 1.165, 0.216))],
      paint: [some(part(0.12, 0.035, 0.012, accent, -0.12, 1.165, 0.214)), some(part(0.12, 0.035, 0.012, accent, 0.12, 1.165, 0.214))],
    };
    this.lookParts.accent.push(...this.markPieces.paint, ...this.markPieces.undereye);
    // something extra to wear
    const lens = (x) => {
      const mesh = part(0.13, 0.1, 0.012, 0xcfe8f5, x, 1.22, 0.236);
      mesh.material.transparent = true;
      mesh.material.opacity = 0.4;
      mesh.castShadow = false;
      return some(mesh);
    };
    this.accessoryPieces = {
      scarf: [some(part(0.54, 0.1, 0.38, accent, 0, 1.0, 0)), some(part(0.12, 0.26, 0.05, accent, 0.14, 0.87, 0.17))],
      cape: [some(part(0.5, 0.72, 0.04, accent, 0, 0.66, -0.2))],
      headband: [some(part(0.5, 0.07, 0.5, accent, 0, 1.345, 0), 'helmet')],
      glasses: [some(part(0.42, 0.025, 0.02, accent, 0, 1.268, 0.236)), lens(-0.11), lens(0.11)],
      hat: [some(part(0.74, 0.05, 0.7, accent, 0, 1.47, 0), 'helmet'), some(part(0.52, 0.22, 0.48, accent, 0, 1.59, 0), 'helmet')],
    };
    for (const pieces of Object.values(this.accessoryPieces)) {
      this.lookParts.accent.push(...pieces.filter((mesh) => !mesh.material.transparent));
    }
    this.legL = limb(0.22, 0.5, 0.26, pants, -0.13, 0.5);
    this.legR = limb(0.22, 0.5, 0.26, pants, 0.13, 0.5);
    this.armL = limb(0.16, 0.48, 0.22, skin, -0.34, 0.98);
    this.armR = limb(0.16, 0.48, 0.22, skin, 0.34, 0.98);
    g.add(this.legL, this.legR, this.armL, this.armR);
    this.lookParts.pants.push(this.legL.children[0], this.legR.children[0]);
    this.lookParts.skin.push(this.armL.children[0], this.armR.children[0]);
    for (const leg of [this.legL, this.legR]) {
      const boot = part(0.24, 0.15, 0.27, boots, 0, -0.425, 0.01);
      leg.add(boot);
      this.lookParts.boots.push(boot);
    }
    // Crowds retain the lightweight rig. In the painted trial they get a painted skin too.
    this.crowd = !detailed;
    if (detailed || HERO_FIGURE.painted) this.dress = (HERO_FIGURE.painted ? dressPainted : dressTraveller)(this, body, part, some);
    // Reusable cloth layers combine into all starter cuts and craftable designs. They sit outside
    // the base clothes and inside protective armor, so cosmetics never replace survival gear.
    // Every colour comes as a shadow, a mid and a light tone (primary, primaryDark, primaryLight and so on),
    // so a flat panel reads as cloth with depth rather than one slab, and each piece stays visible against
    // the body it sits on.
    const outfitPart = (mesh, channel = 'primary', under = '') => {
      mesh.userData.outfitChannel = channel;
      return some(mesh, under);
    };
    const tilt = (mesh, x = 0, y = 0, z = 0) => {
      mesh.rotation.set(x, y, z);
      return mesh;
    };
    // pieces that swing with a limb rather than stand still on the body
    const onLimb = (limbPivot, mesh) => {
      limbPivot.add(mesh);
      return mesh;
    };
    const collar = outfitPart(part(0.59, 0.095, 0.41, shirt, 0, 1.015, 0), 'secondaryLight');
    const highCollar = outfitPart(part(0.61, 0.2, 0.43, shirt, 0, 1.08, -0.01), 'secondaryLight');
    const ruff = outfitPart(part(0.74, 0.13, 0.54, shirt, 0, 1.04, 0), 'secondaryLight');
    const panel = outfitPart(part(0.34, 0.4, 0.04, shirt, 0, 0.78, 0.205), 'secondary');
    const vestL = outfitPart(part(0.21, 0.48, 0.045, shirt, -0.14, 0.76, 0.205), 'primaryDark');
    const vestR = outfitPart(part(0.21, 0.48, 0.045, shirt, 0.14, 0.76, 0.205), 'primaryDark');
    const sash = tilt(outfitPart(part(0.64, 0.1, 0.045, accent, 0, 0.73, 0.215), 'accentLight'), 0, 0, -0.34);
    const belt = outfitPart(part(0.59, 0.095, 0.4, accent, 0, 0.57, 0), 'accentDark');
    const apron = outfitPart(part(0.48, 0.55, 0.045, shirt, 0, 0.57, 0.208), 'secondary');
    const tailL = outfitPart(part(0.24, 0.5, 0.06, shirt, -0.13, 0.34, -0.205), 'primaryDark');
    const tailR = outfitPart(part(0.24, 0.5, 0.06, shirt, 0.13, 0.34, -0.205), 'primaryDark');
    const cape = outfitPart(part(0.6, 0.66, 0.05, shirt, 0, 0.67, -0.235), 'secondary');
    // the cape widens toward its hem, so the figure has a bell shape from behind
    const capeLow = outfitPart(part(0.82, 0.3, 0.05, shirt, 0, 0.34, -0.265), 'secondaryDark');
    const shoulderL = outfitPart(part(0.28, 0.14, 0.36, accent, -0.35, 0.99, 0), 'accent');
    const shoulderR = outfitPart(part(0.28, 0.14, 0.36, accent, 0.35, 0.99, 0), 'accent');
    // a second, higher tier of shoulder guard
    const padL = outfitPart(part(0.32, 0.1, 0.4, accent, -0.37, 1.09, 0), 'accentDark');
    const padR = outfitPart(part(0.32, 0.1, 0.4, accent, 0.37, 1.09, 0), 'accentDark');
    // blooms turned on their corners
    const bloomL = tilt(outfitPart(part(0.2, 0.2, 0.2, shirt, -0.4, 1.1, 0.02), 'secondaryLight'), 0.5, 0.8, 0.5);
    const bloomR = tilt(outfitPart(part(0.2, 0.2, 0.2, shirt, 0.4, 1.1, 0.02), 'secondaryLight'), 0.5, 0.8, 0.5);
    const cuffL = outfitPart(part(0.24, 0.12, 0.305, shirt, -0.34, 0.58, 0), 'secondaryLight');
    const cuffR = outfitPart(part(0.24, 0.12, 0.305, shirt, 0.34, 0.58, 0), 'secondaryLight');
    // fins flare out from the cuffs
    const finL = tilt(outfitPart(part(0.09, 0.2, 0.32, accent, -0.47, 0.56, 0.02), 'accentLight'), 0, 0, 0.45);
    const finR = tilt(outfitPart(part(0.09, 0.2, 0.32, accent, 0.47, 0.56, 0.02), 'accentLight'), 0, 0, -0.45);
    const trimL = outfitPart(part(0.05, 0.5, 0.025, accent, -0.24, 0.76, 0.222), 'accentLight');
    const trimR = outfitPart(part(0.05, 0.5, 0.025, accent, 0.24, 0.76, 0.222), 'accentLight');
    const ribs = [0.66, 0.76, 0.86].map((y) => outfitPart(part(0.46, 0.04, 0.02, accent, 0, y, 0.224), 'accentLight'));
    const pocketL = outfitPart(part(0.13, 0.14, 0.035, accent, -0.14, 0.58, 0.224), 'accentDark');
    const pocketR = outfitPart(part(0.13, 0.14, 0.035, accent, 0.14, 0.58, 0.224), 'accentDark');
    const brooch = outfitPart(part(0.11, 0.11, 0.07, accent, 0, 0.98, 0.232), 'accentLight');
    const hood = outfitPart(part(0.56, 0.24, 0.48, shirt, 0, 1.42, -0.04), 'secondaryDark', 'helmet');
    const crown = outfitPart(part(0.5, 0.08, 0.46, accent, 0, 1.49, 0), 'accentLight', 'helmet');
    const spikes = [-0.17, 0, 0.17].map((x, i) => outfitPart(part(0.07, i === 1 ? 0.2 : 0.13, 0.07, accent, x, i === 1 ? 1.62 : 1.585, 0), 'accentLight', 'helmet'));
    // rays behind the head, fanned like a sunburst
    const rays = [-0.9, -0.45, 0, 0.45, 0.9].map((a) => tilt(outfitPart(part(0.07, 0.26, 0.05, accent, Math.sin(a) * 0.42, 1.3 + Math.cos(a) * 0.3, -0.27), 'accentLight'), 0, 0, -a));
    // wings behind the shoulders: a broad root and a swept tip seen from the side and, behind them, a
    // clasp at each shoulder blade, an arm rising outward with coverts and a lit leading edge, and three
    // flight feathers in two tones fanned down from it, each with a pale tip
    const WING_ARM = 0.416; // the arm's rise, from (0.3, 1.1) out to (0.82, 1.33)
    const wings = [-1, 1].flatMap((s) => [
      tilt(outfitPart(part(0.1, 0.7, 0.34, shirt, s * 0.4, 1.0, -0.32), 'secondaryDark'), 0, 0, -s * 0.5),
      tilt(outfitPart(part(0.08, 0.42, 0.26, accent, s * 0.68, 1.2, -0.33), 'accentLight'), 0, 0, -s * 0.9),
      outfitPart(part(0.15, 0.15, 0.08, accent, s * 0.17, 0.98, -0.27), 'accentDark'),
      tilt(outfitPart(part(0.57, 0.14, 0.05, shirt, s * 0.56, 1.2, -0.54), 'secondaryLight'), 0, 0, s * WING_ARM),
      tilt(outfitPart(part(0.6, 0.05, 0.06, accent, s * 0.53, 1.275, -0.54), 'accentLight'), 0, 0, s * WING_ARM),
      // a panel of under-coverts closing the gaps between the feathers' roots
      tilt(outfitPart(part(0.56, 0.26, 0.04, shirt, s * 0.625, 1.054, -0.52), 'secondaryDark'), 0, 0, s * WING_ARM),
      ...[[0.2, 0.46, 0.06], [0.55, 0.58, 0.22], [0.9, 0.52, 0.42]].flatMap(([u, h, a], i) => {
        const tx = 0.3 + 0.52 * u, ty = 1.04 + 0.23 * u, dx = Math.sin(a), dy = -Math.cos(a);
        return [
          tilt(outfitPart(part(0.16, h, 0.04, shirt, s * (tx + dx * h * 0.5), ty + dy * h * 0.5, -0.5), i % 2 ? 'secondary' : 'primaryDark'), 0, 0, s * a),
          tilt(outfitPart(part(0.17, 0.08, 0.05, accent, s * (tx + dx * (h - 0.04)), ty + dy * (h - 0.04), -0.5), 'accentLight'), 0, 0, s * a),
        ];
      }),
    ]);
    // leaves at the collarbone
    const leafL = tilt(outfitPart(part(0.18, 0.08, 0.22, accent, -0.28, 1.05, 0.12), 'accentLight'), 0.2, 0.4, 0.5);
    const leafR = tilt(outfitPart(part(0.18, 0.08, 0.22, accent, 0.28, 1.05, 0.12), 'accentLight'), 0.2, -0.4, -0.5);
    // petals flaring at the hips
    const petalL = tilt(outfitPart(part(0.16, 0.28, 0.05, shirt, -0.3, 0.42, 0.14), 'secondaryLight'), 0, 0, 0.35);
    const petalR = tilt(outfitPart(part(0.16, 0.28, 0.05, shirt, 0.3, 0.42, 0.14), 'secondaryLight'), 0, 0, -0.35);
    // sleeves ride the arms; a flared skirt rides the legs, so both swing as the character walks
    const sleeves = [onLimb(this.armL, outfitPart(part(0.24, 0.3, 0.3, shirt, 0, -0.15, 0), 'primaryDark')), onLimb(this.armR, outfitPart(part(0.24, 0.3, 0.3, shirt, 0, -0.15, 0), 'primaryDark'))];
    const flares = [onLimb(this.legL, outfitPart(part(0.28, 0.2, 0.35, shirt, 0, -0.1, 0), 'primaryDark')), onLimb(this.legR, outfitPart(part(0.28, 0.2, 0.35, shirt, 0, -0.1, 0), 'primaryDark'))];
    const robes = [onLimb(this.legL, outfitPart(part(0.3, 0.32, 0.38, shirt, 0, -0.16, 0), 'secondaryDark')), onLimb(this.legR, outfitPart(part(0.3, 0.32, 0.38, shirt, 0, -0.16, 0), 'secondaryDark'))];
    const crystal = outfitPart(part(0.13, 0.21, 0.09, 0xffffff, 0, 0.83, 0.245), 'glow');
    crystal.material.emissive.setHex(0xffffff);
    crystal.material.emissiveIntensity = 0.5;
    this.outfitPieces = {
      layered_panel: [panel], collar: [collar], apron: [apron], reinforced_apron: [apron, trimL, trimR, padL, padR], rolled_sleeves: [cuffL, cuffR],
      sash: [sash], split_sash: [sash, tailL, tailR, flares[0], flares[1]], bright_sash: [sash], waist_wraps: [sash, belt, flares[0], flares[1]], vest: [vestL, vestR],
      utility_belt: [belt], pockets: [pocketL, pocketR], reed_collar: [collar, ruff], tied_cuffs: [cuffL, cuffR],
      capelet: [cape], mantle: [cape, shoulderL, robes[0], robes[1]], fur_mantle: [cape, capeLow, highCollar, ruff, sleeves[0], sleeves[1]],
      shoulder_veil: [cape, capeLow, shoulderL], half_cape: [cape, capeLow],
      star_cape: [cape, capeLow, crystal], winged_mantle: [cape, shoulderL, shoulderR, ...wings], leaf_trim: [trimL, trimR, leafL, leafR, shoulderL, shoulderR], ember_trim: [trimL, trimR],
      crystal_trim: [trimL, trimR, crystal, padL, padR], vine_trim: [trimL, trimR, sleeves[0], sleeves[1]], coat_tails: [tailL, tailR],
      battle_coat: [tailL, tailR, belt, flares[0], flares[1]],
      fasteners: [brooch, belt], wave_shoulders: [shoulderL, shoulderR, finL, finR], high_collar: [highCollar], bracers: [cuffL, cuffR],
      hood: [hood], gloves: [cuffL, cuffR], buckles: [brooch, belt], petal_panels: [vestL, vestR, tailL, tailR, petalL, petalR, flares[0], flares[1]],
      broad_shoulders: [shoulderL, shoulderR, padL, padR], ribbed_panels: [panel, trimL, trimR, ...ribs], fin_cuffs: [cuffL, cuffR, finL, finR],
      sun_collar: [highCollar, shoulderL, shoulderR, ...rays], layered_panels: [panel, tailL, tailR, flares[0], flares[1]],
      bloom_shoulders: [shoulderL, shoulderR, bloomL, bloomR, brooch],
      brooch: [brooch], heart_crystal: [crystal], soft_glow: [crystal], crown_trim: [crown, ...spikes], ember_glow: [crystal],
    };
    this.outfitMeshes = [...new Set(Object.values(this.outfitPieces).flat())];
    // Armor pieces sit just outside the body parts and are shown when worn: one entry per armor slot
    // (head, body, feet, back, arms, legs, shoulders; see ARMOR_SLOTS).
    this.armorParts = [
      [part(0.52, 0.24, 0.48, 0xffffff, 0, 1.44, 0)],
      [part(0.56, 0.54, 0.36, 0xffffff, 0, 0.75, 0)],
      [part(0.26, 0.22, 0.3, 0xffffff, 0, -0.39, 0), part(0.26, 0.22, 0.3, 0xffffff, 0, -0.39, 0)],
      [part(0.4, 0.44, 0.2, 0xffffff, 0, 0.78, -0.27)], // bag on the back
      [part(0.23, 0.26, 0.29, 0xffffff, 0, -0.33, 0), part(0.23, 0.26, 0.29, 0xffffff, 0, -0.33, 0)], // vambraces on the forearms
      [part(0.26, 0.26, 0.3, 0xffffff, 0, -0.17, 0), part(0.26, 0.26, 0.3, 0xffffff, 0, -0.17, 0)], // greaves from thigh to knee
      [part(0.26, 0.16, 0.32, 0xffffff, -0.02, -0.02, 0), part(0.26, 0.16, 0.32, 0xffffff, 0.02, -0.02, 0)], // shoulder plates atop each arm
    ];
    g.add(this.armorParts[0][0], this.armorParts[1][0], this.armorParts[3][0]);
    this.legL.add(this.armorParts[2][0], this.armorParts[5][0]);
    this.legR.add(this.armorParts[2][1], this.armorParts[5][1]);
    this.armL.add(this.armorParts[4][0], this.armorParts[6][0]);
    this.armR.add(this.armorParts[4][1], this.armorParts[6][1]);
    // the player's own bag is its inventory model, straps against the back (see setBag)
    this.bag = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.bag.castShadow = true;
    this.bag.position.set(0, 0.56, -0.15);
    this.bag.visible = false;
    this.bagId = null;
    this.bagCache = new Map();
    g.add(this.bag);
    // motes that circle, rise or fall around the character while a full armor set is worn
    this.aura = new THREE.Group();
    this.aura.visible = false;
    this.auraMotes = [];
    for (let i = 0; i < AURA_MOTES; i++) {
      const mote = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.8 }));
      this.aura.add(mote);
      this.auraMotes.push(mote);
    }
    // and a circle of the set's light on the ground, wider and brighter the higher the set's tier
    const ringGeo = new THREE.RingGeometry(0.86, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = (opacity) => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    this.auraRing = new THREE.Mesh(ringGeo, ringMat(0.5));
    this.auraRing.position.y = 0.05;
    this.auraRing.renderOrder = 5;
    const discGeo = new THREE.CircleGeometry(0.86, 48);
    discGeo.rotateX(-Math.PI / 2);
    this.auraDisc = new THREE.Mesh(discGeo, ringMat(0.15));
    this.auraDisc.position.y = 0.04;
    this.auraDisc.renderOrder = 4;
    this.aura.add(this.auraRing, this.auraDisc);
    this.auraMotion = 'orbit';
    this.auraTime = 0;
    this.auraRadius = 0.62;
    g.add(this.aura);
    // The aura keeps its trigger and state; the figure shows no outline for it.
    this.presenceAura = new THREE.Group();
    this.presenceAura.visible = false;
    this.presenceKey = 'none';
    this.presenceTime = 0;
    this.presenceIntensity = 0.75;
    this.presenceColor = 0xffffff;
    this.primaryArmorColor = null;
    const glowMat = (opacity) => new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const innerRingGeo = new THREE.RingGeometry(0.55, 0.85, 36);
    innerRingGeo.rotateX(-Math.PI / 2);
    this.presenceInnerRing = new THREE.Mesh(innerRingGeo, glowMat(0.42));
    this.presenceInnerRing.visible = true;
    this.presenceInnerRing.position.y = 0.06;
    this.presenceInnerRing.renderOrder = 5;
    const outerRingGeo = new THREE.RingGeometry(0.88, 1.04, 36);
    outerRingGeo.rotateX(-Math.PI / 2);
    this.presenceOuterRing = new THREE.Mesh(outerRingGeo, glowMat(0.24));
    this.presenceOuterRing.visible = true;
    this.presenceOuterRing.position.y = 0.05;
    this.presenceOuterRing.renderOrder = 5;
    // The old tapered cylinder floated around the block figure instead of following its silhouette.
    // Per-part glow meshes are replaced by a stylized anime body-wrapping flame mantle (back, flanks,
    // and lower legs) so the face and armor stay crisp while roaring fire wraps the figure.
    this.presenceShell = null;
    this.presenceMotes = [];
    const wispGeo = new THREE.OctahedronGeometry(0.065, 0);
    for (let i = 0; i < PRESENCE_MOTES; i++) {
      const wisp = new THREE.Mesh(wispGeo, glowMat(0.9));
      wisp.visible = false;
      wisp.renderOrder = 6;
      this.presenceMotes.push(wisp);
      this.presenceAura.add(wisp);
    }
    this.presenceFlames = [];
    const flameMaps = getPresenceFlameMaps();
    const flameSpecs = [
      // Roaring back mantle soaring past the shoulders and head
      { kind: 'mantle', w: 1.85, h: 2.55, x: 0, y: 1.18, z: -0.34, rotY: 0, opacity: 0.92, phase: 0.0 },
      // Left and right billowing shoulder/flank flame veils
      { kind: 'mantle', w: 1.38, h: 2.22, x: -0.44, y: 1.06, z: -0.04, rotY: Math.PI * 0.34, opacity: 0.84, phase: 1.7 },
      { kind: 'mantle', w: 1.38, h: 2.22, x: 0.44, y: 1.06, z: -0.04, rotY: -Math.PI * 0.34, opacity: 0.84, phase: 3.1 },
      // Lower curling flame licks wrapping around the boots and knees
      { kind: 'fire', w: 0.88, h: 1.48, x: -0.36, y: 0.68, z: 0.24, rotY: -Math.PI * 0.22, opacity: 0.82, phase: 4.5 },
      { kind: 'fire', w: 0.88, h: 1.48, x: 0.36, y: 0.68, z: 0.24, rotY: Math.PI * 0.22, opacity: 0.82, phase: 5.8 },
    ];
    for (const spec of flameSpecs) {
      const mat = new THREE.MeshBasicMaterial({
        map: flameMaps?.[spec.kind] ?? null,
        color: 0xffffff,
        transparent: true,
        opacity: spec.opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h), mat);
      plane.position.set(spec.x, spec.y, spec.z);
      plane.rotation.y = spec.rotY;
      plane.renderOrder = 6;
      plane.userData.fx = true;
      plane.userData.noCoat = true;
      this.presenceAura.add(plane);
      this.presenceFlames.push({ mesh: plane, baseY: spec.y, baseOpacity: spec.opacity, phase: spec.phase });
    }
    this.presenceAura.add(this.presenceInnerRing, this.presenceOuterRing);
    g.add(this.presenceAura);
    // the glider's wing, shown overhead while gliding
    this.wing = part(2.2, 0.06, 0.9, 0xf2efe6, 0, 1.95, 0.05);
    this.wing.visible = false;
    g.add(this.wing);
    // wings of light that bloom open from the shoulders while soaring (lightWing; setWings gives them a colour)
    this.wings = new THREE.Group();
    this.wings.position.set(0, 1.08, -0.24);
    for (const side of [-1, 1]) this.wings.add(lightWing(side));
    this.wings.visible = false;
    this.wingOpen = 0;
    this.spreadWings(0);
    g.add(this.wings);
    // The ring a Double Burst squeezes at the feet, for any flyer, set or no set: an outer band drawn in
    // from wide around the feet, three spinning arcs inside it, and a core that brightens as it tightens.
    this.burstRing = new THREE.Group();
    this.burstRing.visible = false;
    this.burstRing.position.y = 0.06;
    const burstBand = (parent, inner, outer, opacity, start = 0, length = Math.PI * 2) => {
      const geo = new THREE.RingGeometry(inner, outer, 40, 1, start, length);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, ringMat(opacity));
      m.userData.fx = true;
      m.userData.opacity = opacity;
      m.renderOrder = 6;
      parent.add(m);
    };
    const outerBand = new THREE.Group(), arcs = new THREE.Group(), core = new THREE.Group();
    burstBand(outerBand, 0.9, 1, 0.85);
    for (let i = 0; i < 3; i++) burstBand(arcs, 0.6, 0.72, 0.75, (i / 3) * Math.PI * 2, Math.PI * 0.42);
    burstBand(core, 0.26, 0.34, 0.7);
    burstBand(core, 0, 0.26, 0.22);
    this.burstRing.add(outerBand, arcs, core);
    g.add(this.burstRing);
    // A rank set's own touches over the plain plate (see setRankArmor): trim bands on every piece, a lit
    // gem on helm and chest, a collar from D, pauldrons and a crest from B, small wings on the helm at S
    // and SS, horns at SSS and a halo at EX. from and to: the rank sets (0 = E ... 8 = EX) that show it.
    this.rankBits = [];
    const bit = (slot, parent, mesh, role, from = 0, to = 8) => {
      mesh.visible = false;
      parent.add(mesh);
      this.rankBits.push({ slot, mesh, role, from, to });
    };
    bit('head', g, part(0.54, 0.05, 0.5, 0xffffff, 0, 1.33, 0), 'trim');
    bit('head', g, part(0.09, 0.09, 0.03, 0xffffff, 0, 1.43, 0.25), 'glow', 2);
    bit('head', g, part(0.06, 0.15, 0.38, 0xffffff, 0, 1.63, -0.02), 'trim', 3, 4);
    for (const side of [-1, 1]) {
      bit('head', g, part(0.04, 0.18, 0.22, 0xffffff, side * 0.28, 1.52, -0.04), 'glow', 5, 6);
      bit('head', g, part(0.07, 0.22, 0.07, 0xffffff, side * 0.19, 1.66, 0.04), 'trim', 7, 7);
      bit('head', g, part(0.04, 0.04, 0.5, 0xffffff, side * 0.25, 1.86, 0), 'halo', 8);
      bit('head', g, part(0.5, 0.04, 0.04, 0xffffff, 0, 1.86, side * 0.25), 'halo', 8);
      bit('shoulders', side < 0 ? this.armL : this.armR, part(0.28, 0.05, 0.34, 0xffffff, side * 0.02, -0.08, 0), 'trim', 1);
    }
    bit('body', g, part(0.58, 0.06, 0.38, 0xffffff, 0, 0.52, 0), 'trim');
    bit('body', g, part(0.58, 0.05, 0.38, 0xffffff, 0, 1.0, 0), 'trim', 1);
    bit('body', g, part(0.1, 0.1, 0.03, 0xffffff, 0, 0.82, 0.19), 'glow', 2);
    for (const arm of [this.armL, this.armR]) bit('arms', arm, part(0.25, 0.05, 0.31, 0xffffff, 0, -0.45, 0), 'trim');
    for (const leg of [this.legL, this.legR]) {
      bit('legs', leg, part(0.28, 0.05, 0.32, 0xffffff, 0, -0.28, 0), 'trim');
      bit('feet', leg, part(0.28, 0.04, 0.32, 0xffffff, 0, -0.31, 0.005), 'trim');
    }
    this.setArmor([null, null, null, null, null, null, null]);
    // Remember every part's own colour so a damage flash can tint it red and fade back.
    this.hurt = 0;
    this.tinted = [];
    const inAuraGroup = (obj) => {
      for (let p = obj.parent; p; p = p.parent) {
        if (p === this.aura || p === this.presenceAura) return true;
      }
      return false;
    };
    g.traverse((o) => {
      if (!o.isMesh || inAuraGroup(o) || o.userData.fx) return; // auras, wings of light and the burst ring keep their own glow when hurt
      o.userData.base = o.material.color.clone();
      this.tinted.push(o);
    });
    // The equipped item, carried in the right hand: the item's icon as a thin voxel sprite.
    this.held = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.held.castShadow = true;
    this.held.rotation.y = -Math.PI / 4; // angled forward and outward so it reads from the front and the side
    this.held.visible = false;
    // The wrist travels below the elbow. The inverse offset preserves every existing
    // grip profile in shoulder coordinates, including item swaps during a bent pose.
    const wrist = new THREE.Group();
    wrist.position.y = -0.43;
    this.grip = new THREE.Group();
    this.grip.position.y = 0.43;
    this.armR.add(wrist);
    wrist.add(this.grip);
    this.grip.add(this.held);
    // Third-person nocked arrow riding the bow while drawn, cached by arrow id.
    this.heldNock = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.heldNock.castShadow = true;
    this.heldNock.visible = false;
    this.held.add(this.heldNock);
    this.heldNockCache = new Map();
    // the bow's own string, cut from its model so it can bend back with the draw (bowstring.js)
    this.bowFits = new Map();
    this.bowString = new BowString(new THREE.MeshLambertMaterial({ color: 0xf2efe6 }));
    for (const piece of [this.bowString.upper, this.bowString.lower]) piece.castShadow = true;
    this.held.add(this.bowString.group);
    // Glowing elemental / space aura riding the tip of held magic staves.
    const staffMat = (color, opacity = 0.78) => new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.staffAuraGroup = new THREE.Group();
    this.staffAuraGroup.visible = false;
    this.staffAuraCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), staffMat(0xffffff, 0.85));
    this.staffAuraHalo = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), staffMat(0xffffff, 0.32));
    this.staffAuraRing = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 24), staffMat(0xffffff, 0.68));
    this.staffAuraVoid = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), new THREE.MeshBasicMaterial({ color: 0x05020a, fog: false }));
    this.staffAuraVoid.visible = false;
    this.staffAuraCore.renderOrder = 6;
    this.staffAuraHalo.renderOrder = 6;
    this.staffAuraRing.renderOrder = 6;
    this.staffAuraVoid.renderOrder = 7;
    this.staffAuraMotes = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), staffMat(0xffffff, 0.88));
      m.renderOrder = 6;
      this.staffAuraGroup.add(m);
      return m;
    });
    this.staffAuraGroup.add(this.staffAuraCore, this.staffAuraHalo, this.staffAuraRing, this.staffAuraVoid);
    this.held.add(this.staffAuraGroup);
    this.staffAuraSpec = null;
    // a held grimoire's book, floating at the left shoulder
    this.grimoireBook = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.grimoireBook.castShadow = true;
    this.grimoireBook.visible = false;
    g.add(this.grimoireBook);
    this.grimoireCache = new Map();
    this.heldPop = 0;
    this.heldTipCache = new Map();
    this.heldOrder = 'XYZ';
    this.heldId = null;
    this.heldKind = false;
    this.heldStyle = 'item';
    this.heldReadyArmX = 0;
    this.heldReadyArmZ = 0;
    this.heldRestRot = [0, -Math.PI / 4, 0];
    this.heldCache = new Map();
    this.phase = 0;
    this.swing = 0;
    this.draw = 0; // how far a held bow is drawn, 0 to 1 (third-person aiming pose)
    this.facing = 0;
    this.swimBlend = 0;
    this.submergedBlend = 0;
    this.flyBlend = 0;
    this.glideBlend = 0;
    this.prone = 0;
    this.titleSprite = null;
    this.titleKey = null;
    // Live clothing & rune effect visuals (constructed once so applyLook child counts stay invariant).
    const fxMat = (color, opacity = 0.72) => new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.effectFx = new THREE.Group();
    this.group.add(this.effectFx);
    this.waterFxGroup = new THREE.Group();
    this.waterFxGroup.visible = false;
    const wRingIn = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 28).rotateX(-Math.PI / 2), fxMat(0x52e3ff, 0.72));
    wRingIn.position.y = 0.05;
    wRingIn.renderOrder = 6;
    const wRingOut = new THREE.Mesh(new THREE.RingGeometry(0.70, 0.84, 28).rotateX(-Math.PI / 2), fxMat(0xb0f3ff, 0.42));
    wRingOut.position.y = 0.04;
    wRingOut.renderOrder = 6;
    this.waterDrops = Array.from({ length: 4 }, () => {
      const drop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), fxMat(0x7ef0ff, 0.85));
      drop.renderOrder = 6;
      this.waterFxGroup.add(drop);
      return drop;
    });
    this.waterFxGroup.add(wRingIn, wRingOut);
    this.effectFx.add(this.waterFxGroup);

    this.fireFxGroup = new THREE.Group();
    this.fireFxGroup.visible = false;
    const fRing = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.58, 28).rotateX(-Math.PI / 2), fxMat(0xff7728, 0.75));
    fRing.position.y = 0.07;
    fRing.renderOrder = 6;
    this.fireFxGroup.add(fRing);
    this.fireEmbers = Array.from({ length: 6 }, () => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.07), fxMat(0xffb347, 0.9));
      m.renderOrder = 6;
      this.fireFxGroup.add(m);
      return m;
    });
    this.effectFx.add(this.fireFxGroup);

    this.frostFxGroup = new THREE.Group();
    this.frostFxGroup.visible = false;
    const shardGeo = new THREE.OctahedronGeometry(0.075, 0);
    this.frostShards = Array.from({ length: 6 }, () => {
      const shard = new THREE.Mesh(shardGeo, fxMat(0x9beeff, 0.88));
      shard.renderOrder = 6;
      this.frostFxGroup.add(shard);
      return shard;
    });
    this.effectFx.add(this.frostFxGroup);

    this.lightFxGroup = new THREE.Group();
    this.lightFxGroup.visible = false;
    const lightCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), fxMat(0xfff6b8, 0.95));
    const lightHalo = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), fxMat(0xffcf4a, 0.38));
    this.lightFxGroup.add(lightCore, lightHalo);
    this.effectFx.add(this.lightFxGroup);

    this.enchantFxGroup = new THREE.Group();
    this.enchantFxGroup.visible = false;
    this.enchantRingMat = fxMat(0xffffff, 0.45);
    this.enchantRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.55, 24).rotateX(-Math.PI / 2), this.enchantRingMat);
    this.enchantRing.position.y = 0.78;
    this.enchantRing.renderOrder = 6;
    this.enchantFxGroup.add(this.enchantRing);
    this.enchantMotes = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), fxMat(0xffffff, 0.85));
      m.renderOrder = 6;
      this.enchantFxGroup.add(m);
      return m;
    });
    this.effectFx.add(this.enchantFxGroup);

    this.clothingFx = {};
    this.enchantColor = null;
    this.sonicBoosting = false;
    this.soarDropping = false;
    this.soarDive = false; // head-first through a sky dive, until the ground is near (then the drop stance)
    this.soarLaunching = false;
    this.gracefulDescending = false;
    this.effectTime = 0;
    this.applyLook(look ?? DEFAULT_LOOK);
  }

  // Recolour the body, and show the hair, beard, marks and accessory this look has.
  applyLook(raw) {
    this.joinJoints();
    const look = { ...DEFAULT_LOOK, ...raw };
    const visual = outfitVisual(look.outfit, look.cut);
    const shown = visual.outfit ? { ...look, shirt: visual.primary, pants: visual.secondary, boots: visual.accent, accent: visual.accent } : look;
    const palette = {
      primary: visual.primary ?? look.shirt,
      secondary: visual.secondary ?? mix(look.shirt, look.pants, 0.35),
      accent: visual.accent ?? look.accent,
      glow: visual.accent ?? 0xffffff,
    };
    // shadow and light tones of each colour: the shadow reads as cloth in fold, the light as a lit edge
    for (const name of ['primary', 'secondary', 'accent']) {
      palette[name + 'Dark'] = mix(palette[name], 0x000000, 0.28);
      palette[name + 'Light'] = mix(palette[name], 0xffffff, 0.24);
    }
    const paint = (mesh, colour) => {
      mesh.material.color.setHex(colour);
      mesh.userData.base?.setHex(colour); // so the damage flash fades back to the new colour
    };
    for (const [key, meshes] of Object.entries(this.lookParts)) {
      for (const mesh of meshes) paint(mesh, shown[key]);
    }
    for (const mesh of this.outfitMeshes) paint(mesh, palette[mesh.userData.outfitChannel]);
    this.dress?.(shown, visual.id === 'trail', paint, raw);
    // colours worked out from the chosen ones
    paint(this.beardPieces.stubble, mix(look.skin, look.hair, 0.4));
    for (const mesh of this.markPieces.freckles) paint(mesh, mix(look.skin, 0x5a2f1a, 0.4));
    for (const mesh of this.markPieces.blush) paint(mesh, mix(look.skin, 0xe8606e, 0.5));
    paint(this.markPieces.scar[0], mix(look.skin, 0x9a3038, 0.55));
    for (const mesh of this.markPieces.vitiligo) paint(mesh, mix(look.skin, 0xf8eee7, 0.65));
    paint(this.markPieces.beauty[0], mix(look.skin, 0x3b241b, 0.7));
    for (const mesh of this.optional) mesh.userData.on = false;
    const on = (meshes) => {
      for (const mesh of meshes ?? []) mesh.userData.on = true;
    };
    const HAIR = {
      windswept: ['top', 'back', 'tuft'], sideswept: ['top', 'back', 'sides', 'fringe'], pixie: ['top', 'fringe'], hime: ['top', 'back', 'long', 'sides', 'fringe'],
      curls: ['top', 'back', 'sides'], afro: ['top', 'back', 'sides', 'tuft'], topknot: ['top', 'bun'],
      short: ['top', 'back'], long: ['top', 'back', 'long', 'sides'], bob: ['top', 'back', 'sides', 'fringe'],
      waves: ['top', 'back', 'long', 'sides', 'fringe'], ponytail: ['top', 'back', 'tail'], bun: ['top', 'back', 'bun'],
      braids: ['top', 'back', 'braidL', 'braidR'], twinbraids: ['top', 'back', 'braidL', 'braidR'],
      locs: ['top', 'back', 'long', 'braidL', 'braidR'], undercut: ['top', 'fringe'],
      tuft: ['top', 'tuft'], spiky: ['top', 'spikeA', 'spikeB', 'spikeC'], mohawk: ['hawk'], bald: [],
    };
    on((HAIR[look.style] ?? HAIR.short).map((name) => this.hairPieces[name]));
    const BEARD = { stubble: ['stubble'], moustache: ['moustache'], goatee: ['goatee', 'moustache'], full: ['full', 'moustache'] };
    on((BEARD[look.beard] ?? []).map((name) => this.beardPieces[name]));
    if (look.brows !== 'none') on(this.brows);
    for (const brow of this.brows) brow.scale.y = look.brows === 'bold' ? 2 : 1;
    on(this.markPieces[look.mark]);
    on(this.accessoryPieces[look.accessory]);
    for (const detail of [...visual.details, ...(look.extra ?? [])]) on(this.outfitPieces[detail]); // extra: pieces worn over it (a king's crown)
    this.hat = look.accessory === 'hat';
    const wide = { slim: 0.9, stocky: 1.12, broad: 1.2, soft: 1.06 }[look.build] ?? 1, tall = { short: 0.93, tall: 1.07 }[look.height] ?? 1;
    this.lookScale = [wide, tall];
    this.applyFrameScale();
    this.showHair();
  }

  // The figure's size: its build and height, times how much a worn full armour set makes it grow
  // (armourScale, set by setAura).
  applyFrameScale() {
    const [wide, tall] = this.lookScale ?? [1, 1], k = (this.armourScale ?? 1) * (this.heroGrow ?? 1);
    // Mirrored across x: the figure faces +z, so the rig's armR (+x) would otherwise be its left hand,
    // and the held item would sit on the opposite side to the first-person view.
    this.frame.scale.set(-wide * k, tall * k, wide * k);
  }

  /**
   * Updates visibility for optional character meshes (hair, hats, headbands, hoods, and crowns)
   * based on active headwear.
   *
   * How: Detects helmet wear from `this.armorParts[0][0].visible || !!this.wornHelm`, hides every
   * optional mesh whose `userData.under` includes `'helmet'` (all hair pieces, cosmetic hats,
   * headbands, and outfit hoods/crowns), and delegates to `this.fitTravelGear?.()` to hide or
   * restore the detailed voxel hair mesh. Crowns leave `this.wornHelm` false so hair stays shown.
   * Why: Previously lower hair pieces (`back`, `long`, `sides`, `tail`, `braidL`, `braidR`) stayed
   * visible and clipped through helmets on both detailed and crowd rigs.
   * Benefits:
   * - Consistent hair hiding under helmets for both the player and armoured NPCs.
   * - Preserves cosmetic hat flattening and king crown hair visibility.
   *
   * @returns {void}
   */
  showHair() {
    const helmet = this.armorParts[0][0].visible || !!this.wornHelm, hat = !!this.hat && !helmet;
    for (const mesh of this.optional) {
      const under = mesh.userData.under;
      mesh.visible = mesh.userData.on && !(helmet && under.includes('helmet')) && !(hat && under.includes('hat'));
    }
    this.fitTravelGear?.();
  }

  /**
   * Toggles visible 3D world-space visual markers on the character for active clothing and rune effects.
   *
   * How: Maps `effects` flags (`waterWalk`, `fireWalk`/`fireResist`, `frostShield`/`chillAura`, `light`)
   * to the pre-built groups inside `this.effectFx` without mutating torso/limb hierarchy.
   * Why: Makes gameplay powers like Water Walking, Fire Walking, Permafrost Chill, and Starlight Aura
   * unmistakably visible directly on the 3D avatar and character sheet previews.
   * Benefits:
   * - Zero geometry allocations or mesh additions/removals on equip changes.
   *
   * @param {Record<string, number|boolean>} [effects={}] - Aggregated active effects map.
   */
  setClothingEffects(effects = {}) {
    this.clothingFx = effects ?? {};
    this.waterFxGroup.visible = !!this.clothingFx.waterWalk;
    this.fireFxGroup.visible = !!(this.clothingFx.fireWalk || (this.clothingFx.fireResist ?? 0) >= 0.5);
    this.frostFxGroup.visible = !!(this.clothingFx.chillAura || (this.clothingFx.frostShield ?? 0) > 0);
    this.lightFxGroup.visible = !!this.clothingFx.light;
    this.updateEffectFx(0, this.effectTime);
  }

  /**
   * Tints and toggles the enchanted chest sigil ring and orbiting rune motes around the character.
   *
   * @param {number|null} [color=null] - Hex color (`0xRRGGBB`) of the active wearable enchantment, or `null`.
   */
  setEnchantGlow(color = null) {
    this.enchantColor = Number.isFinite(color) ? color : null;
    this.enchantFxGroup.visible = this.enchantColor !== null;
    if (this.enchantColor === null) return;
    this.enchantRingMat.color.setHex(this.enchantColor);
    for (const m of this.enchantMotes) m.material.color.setHex(this.enchantColor);
    this.updateEffectFx(0, this.effectTime);
  }

  /**
   * Animates water-walk rings, rising embers, frost shards, starlight orb, and enchantment sigils.
   *
   * @param {number} dt - Frame delta seconds.
   * @param {number} [clock=0] - Elapsed time seconds.
   */
  updateEffectFx(dt, clock = 0) {
    this.effectTime += dt;
    const t = clock || this.effectTime;
    if (this.waterFxGroup.visible) {
      const pulse = 1 + Math.sin(t * 4.2) * 0.08;
      this.waterFxGroup.children[4].scale.setScalar(pulse);
      this.waterFxGroup.children[5].scale.setScalar(1 + Math.cos(t * 4.2) * 0.1);
      this.waterDrops.forEach((d, i) => {
        const a = t * 2.4 + (i * Math.PI) / 2;
        d.position.set(Math.cos(a) * 0.52, 0.11 + Math.abs(Math.sin(t * 3 + i)) * 0.1, Math.sin(a) * 0.52);
        d.rotation.y = a;
      });
    }
    if (this.fireFxGroup.visible) {
      this.fireEmbers.forEach((m, i) => {
        const phase = (t * 0.9 + i / this.fireEmbers.length) % 1;
        const a = t * 2.1 + i * 1.1;
        m.position.set(Math.cos(a) * 0.46, 0.08 + phase * 0.9, Math.sin(a) * 0.46);
        m.scale.setScalar(0.5 + Math.sin(phase * Math.PI) * 0.7);
      });
    }
    if (this.frostFxGroup.visible) {
      this.frostShards.forEach((s, i) => {
        const a = t * 1.6 + (i * Math.PI * 2) / this.frostShards.length;
        s.position.set(Math.cos(a) * 0.55, 0.85 + Math.sin(t * 2.2 + i) * 0.28, Math.sin(a) * 0.55);
        s.rotation.set(t + i, a, t * 0.8);
      });
    }
    if (this.lightFxGroup.visible) {
      this.lightFxGroup.position.set(0.45, 1.58 + Math.sin(t * 2.8) * 0.1, 0.16);
      this.lightFxGroup.rotation.y = t * 1.9;
    }
    if (this.enchantFxGroup.visible) {
      this.enchantRing.rotation.z = t * 0.9;
      this.enchantMotes.forEach((m, i) => {
        const a = -t * 2.2 + (i * Math.PI) / 2;
        m.position.set(Math.cos(a) * 0.5, 0.78 + Math.sin(t * 3 + i) * 0.14, Math.sin(a) * 0.5);
        m.rotation.y = a;
      });
    }
    if (this.grimoireBook.visible) {
      // open in front of the player at waist height, its pages tipped up and turned toward them to read
      this.grimoireBook.position.set(0, 1.05 + Math.sin(t * 2.2) * 0.05, 0.85);
      this.grimoireBook.rotation.set(1.15 + Math.sin(t * 1.7) * 0.05, Math.PI + Math.sin(t * 0.9) * 0.08, Math.sin(t * 1.3) * 0.04);
    }
    if (this.staffAuraGroup?.visible) {
      const pulse = 1 + Math.sin(t * 5.2) * 0.14;
      const specScale = this.staffAuraSpec?.scale ?? 1;
      this.staffAuraGroup.scale.setScalar(specScale);
      this.staffAuraCore.rotation.set(t * 1.4, t * 2.1, t * 0.8);
      this.staffAuraCore.scale.setScalar(pulse);
      this.staffAuraHalo.rotation.y = -t * 1.3;
      this.staffAuraHalo.scale.setScalar(0.95 + Math.cos(t * 3.8) * 0.15);
      this.staffAuraRing.rotation.x = Math.PI / 2 + Math.sin(t * 1.9) * 0.32;
      this.staffAuraRing.rotation.z = t * (this.staffAuraSpec?.voidCore ? 2.8 : 1.5);
      this.staffAuraMotes.forEach((m, i) => {
        const a = t * (this.staffAuraSpec?.voidCore ? -3.2 : 2.3) + (i * Math.PI) / 2;
        const r = this.staffAuraSpec?.voidCore ? 0.24 : 0.2;
        m.position.set(Math.cos(a) * r, Math.sin(t * 3.5 + i * 1.4) * 0.08, Math.sin(a) * r);
        m.rotation.y = a;
      });
      if (this.heldStyle === 'grimoire') this.flameMotes(t, -1);
    }
  }

  // A fireball's flames lick upward off the orb and shrink as they go; other elements keep their orbit.
  // dir: which way is up in the orb's own space (the arm hangs down, so its up is -y).
  flameMotes(t, dir = 1) {
    if (grimoireElement(this.heldId) !== 'fire') return;
    this.staffAuraMotes.forEach((m, i) => {
      const k = (t * 1.8 + i / this.staffAuraMotes.length) % 1, a = i * 2.4 + t;
      m.position.set(Math.cos(a) * 0.08 * (1 - k), dir * (0.06 + k * 0.32), Math.sin(a) * 0.08 * (1 - k));
      m.scale.setScalar(1.4 * (1 - k) + 0.2);
    });
  }

  // Show the aura of a full armor set (an id from game/sets.js), or none for null. The higher the set's
  // tier (its pieces' tier: 1 for woven up to 13 for Transcendent), the wider its circle, the bigger its
  // motes and the deeper and brighter its colour.
  setAura(setId) {
    const set = SETS[setId];
    this.aura.visible = !!set;
    const power = set ? Math.max(0, Math.min(1, ((ITEMS[set.pieces[0]]?.tier ?? 1) - 1) / 12)) : 0;
    // a full set makes its wearer bigger: by 5% for the lowest tier, up to 20% at the highest,
    // and a suit of rank EX, or Velaris's Sovereign's Absolution, makes them twice their size
    this.armourScale = !set ? 1 : set.rank === 'EX' || set.questSet ? 2 : 1.05 + 0.15 * power;
    this.applyFrameScale();
    if (!set) return;
    this.auraMotion = set.motion;
    this.auraPower = power;
    this.auraRadius = 0.55 + 0.65 * power;
    // a pale plate colour is deepened toward its own hue, more so the higher the tier
    const hsl = new THREE.Color(set.colour).getHSL({});
    const strong = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s + 0.5 * power), Math.max(0.42, Math.min(0.7, hsl.l - 0.35 * power))).getHex();
    const base = mix(set.colour, strong, power);
    this.auraMotes.forEach((mote, i) => {
      const colour = mix(base, 0xffffff, (i % 2 ? 0.5 : 0.1) * (1 - 0.6 * power));
      mote.material.color.setHex(colour);
      mote.material.emissive.setHex(colour);
      mote.material.emissiveIntensity = 0.6 + 1.2 * power;
    });
    for (const m of [this.auraRing, this.auraDisc]) {
      m.material.color.setHex(base);
      m.scale.setScalar(this.auraRadius + 0.15);
    }
    this.auraRingOpacity = 0.25 + 0.6 * power;
    this.auraDiscOpacity = 0.06 + 0.2 * power;
    this.auraRing.material.opacity = this.auraRingOpacity;
    this.auraDisc.material.opacity = this.auraDiscOpacity;
    this.moveAura(0);
  }

  moveAura(dt) {
    if (!this.aura.visible) return;
    // A Double Burst (burstSqueeze, set in update) draws the circle and its motes in tight around the
    // feet, brighter and spinning faster, and lets them out again as the surge fades.
    const squeeze = this.burstSqueeze ?? 0, tight = 1 - 0.62 * squeeze;
    this.auraTime += dt * (1 + 4 * squeeze);
    const n = this.auraMotes.length, t = this.auraTime, power = this.auraPower ?? 0;
    // the circle on the ground breathes, faster and deeper for a stronger set
    const pulse = 1 + Math.sin(t * (2 + 2 * power)) * (0.03 + 0.05 * power);
    for (const m of [this.auraRing, this.auraDisc]) m.scale.setScalar((this.auraRadius + 0.15) * pulse * tight);
    this.auraRing.material.opacity = Math.min(1, (this.auraRingOpacity ?? 0.5) * (1 + 1.2 * squeeze));
    this.auraDisc.material.opacity = Math.min(0.6, (this.auraDiscOpacity ?? 0.15) * (1 + 2 * squeeze));
    this.auraRing.rotation.y = t * 0.4;
    this.auraMotes.forEach((mote, i) => {
      const k = i / n, turn = (this.auraMotion === 'orbit' ? t * 1.3 : t * 0.5) + k * Math.PI * 2;
      const r = (this.auraMotion === 'orbit' ? this.auraRadius : this.auraRadius * (0.8 + 0.13 * Math.sin(i * 2.1))) * tight;
      const phase = (t * (this.auraMotion === 'snow' ? 0.25 : 0.45) + k * 3.1) % 1;
      let y = 0.95 + Math.sin(t * 1.6 + i) * 0.5;
      if (this.auraMotion === 'rise') y = 0.1 + phase * 1.7;
      else if (this.auraMotion === 'snow') y = 1.8 - phase * 1.8;
      else if (this.auraMotion === 'drift') y = 0.9 + Math.sin(t * 0.8 + i * 1.7) * 0.7;
      mote.position.set(Math.cos(turn) * r, y, Math.sin(turn) * r);
      mote.rotation.y = turn;
      // rising and falling motes shrink away at the ends of their path
      const fade = this.auraMotion === 'rise' || this.auraMotion === 'snow' ? Math.sin(phase * Math.PI) : 1;
      mote.scale.setScalar(((0.4 + 0.9 * fade) * (0.85 + 0.45 * power)) / Math.sqrt(this.armourScale ?? 1)); // on a giant, motes no bigger than a fist
    });
  }

  /**
   * Updates the passive Presence / Fear Aura roaring flame cloak on the player character.
   *
   * How: Reads the pure descriptor from `game.fear.auraVisual()` (`{ active, tier, color, accent, intensity }`),
   * caches the state key so material updates only happen on tier/color transitions, and toggles the
   * body-wrapping stylized anime flame mantle and glowing ember ground rings.
   * Why: Gives players unmistakable visual feedback when Conqueror's Will or a qualifying Aura Armor Set
   * activates the monster-repelling Presence Aura.
   * Benefits:
   * - Zero per-frame allocations; dirty-key check avoids redundant material updates.
   * - Keeps the face and chest armor clear while roaring flames wrap the back, flanks, and legs.
   *
   * @param {{ active?: boolean, tier?: string, color?: number, accent?: number, intensity?: number }|null} visual
   * @returns {void}
   */
  setPresenceAura(visual) {
    const key = visual?.active ? `${visual.tier}:${visual.color}:${visual.accent}:${visual.intensity}` : 'none';
    if (key === this.presenceKey) return;
    this.presenceKey = key;
    this.presenceAura.visible = !!visual?.active;
    if (!visual?.active) return;
    const primary = visual.color ?? 0xff6b1a;
    const accent = visual.accent ?? 0xffd24a;
    this.presenceIntensity = visual.intensity ?? 1.0;
    this.presenceColor = primary;
    this.presenceInnerRing.material.color.setHex(primary);
    this.presenceOuterRing.material.color.setHex(accent);
    this.presenceMotes.forEach((wisp, i) => {
      wisp.material.color.setHex(i % 2 === 0 ? primary : accent);
    });
    this.movePresenceAura(0);
  }

  /**
   * Animates the body-wrapping anime flame mantle and ground ember rings each frame while active.
   *
   * How: Advances `this.presenceTime` and drives layered multi-harmonic flickering across each
   * flame plume's width, height, vertical surge, gentle sway tilt, and opacity, while pulsing the
   * ground ember rings under the feet.
   * Why: Makes the static flame veil planes read as roaring, living anime fire that moves with the
   * character without lagging behind sprints or jumps.
   * Benefits:
   * - Pure transform/opacity updates with zero allocations per frame.
   * - Scales cleanly with `this.presenceIntensity` for Sovereign vs base aura tiers.
   *
   * @param {number} dt - Frame delta time in seconds.
   * @returns {void}
   */
  movePresenceAura(dt) {
    if (!this.presenceAura.visible) return;
    this.presenceTime += dt;
    const t = this.presenceTime;
    const boost = 0.92 + Math.min(0.32, Math.max(0, (this.presenceIntensity ?? 1) - 0.8) * 0.55);
    const ringPulse = 1 + Math.sin(t * 5.2) * 0.06;
    this.presenceInnerRing.scale.setScalar(ringPulse * boost);
    this.presenceOuterRing.scale.setScalar((1 + Math.sin(t * 3.8 + 1.2) * 0.08) * boost);
    this.presenceInnerRing.rotation.y = t * 0.85;
    this.presenceOuterRing.rotation.y = -t * 0.55;
    for (const f of this.presenceFlames ?? []) {
      const p = f.phase;
      const surge = 1 + Math.sin(t * 7.8 + p) * 0.09 + Math.sin(t * 14.3 + p * 1.9) * 0.045;
      const breath = 1 + Math.cos(t * 6.1 + p * 1.3) * 0.07;
      f.mesh.scale.set(breath * boost, surge * boost, 1);
      f.mesh.position.y = f.baseY + (surge - 1) * 0.35;
      f.mesh.rotation.z = Math.sin(t * 4.4 + p) * 0.06;
      f.mesh.material.opacity = Math.min(1, f.baseOpacity * (0.86 + 0.14 * Math.sin(t * 11.5 + p * 2.1)));
    }
  }

  /**
   * Builds Poseidon's merfolk tail, once, the first time it is needed: four scaled segments hung from
   * the hips, each a pivot inside the last so a kick ripples down to the flukes, banded in gold, with
   * two broad flukes splayed out to the sides at the end.
   *
   * @returns {THREE.Group} The tail root (hidden until the wearer is in the sea).
   */
  buildTail() {
    if (this.tail) return this.tail;
    const SCALE = 0x147e9a, SHEEN = 0x1fa7c4, GOLD = 0xe7c95b, FIN = 0x73efff;
    const root = new THREE.Group();
    root.position.set(0, 0.5, 0); // the hips, where the legs hang from
    const dims = [[0.5, 0.32, 0.3], [0.42, 0.28, 0.26], [0.32, 0.24, 0.2], [0.21, 0.19, 0.15]];
    this.tailSegs = [];
    let parent = root;
    dims.forEach(([w, h, d], i) => {
      const seg = new THREE.Group();
      if (i > 0) seg.position.y = -dims[i - 1][1];
      seg.add(part(w, h, d, i % 2 ? SHEEN : SCALE, 0, -h / 2, 0));
      seg.add(part(w + 0.02, 0.045, d + 0.02, GOLD, 0, -h + 0.03, 0)); // a gold band of scales
      seg.add(part(w * 0.5, h * 0.55, 0.02, SHEEN, 0, -h / 2, d / 2 + 0.005)); // the paler belly
      parent.add(seg);
      this.tailSegs.push(seg);
      parent = seg;
    });
    const flukes = new THREE.Group();
    flukes.position.y = -dims[3][1];
    for (const side of [-1, 1]) {
      const fin = part(0.44, 0.2, 0.05, FIN, side * 0.2, -0.1, 0);
      fin.rotation.z = side * 0.5;
      fin.material.emissive = new THREE.Color(FIN).multiplyScalar(0.35);
      const edge = part(0.44, 0.04, 0.06, GOLD, side * 0.24, -0.19, 0);
      edge.rotation.z = side * 0.5;
      flukes.add(fin, edge);
    }
    parent.add(flukes);
    this.tailSegs.push(flukes);
    root.visible = false;
    this.frame.add(root);
    this.tail = root;
    return root;
  }

  /**
   * Shows the merfolk tail in place of the legs while `on`, and ripples it: a slow sway when treading
   * water, a steady kick when swimming, and a fast, deep dolphin kick when surfing.
   *
   * @param {boolean} on - Wearing the Poseidon set in the sea.
   * @param {boolean} surfing - Surfing at speed.
   * @param {boolean} moving - Swimming somewhere.
   * @param {number} clock - World animation clock.
   */
  poseTail(on, surfing, moving, clock) {
    if (!on && !this.tail?.visible) return;
    const tail = this.buildTail();
    tail.visible = on;
    this.legL.visible = this.legR.visible = !on;
    if (!on) return;
    const pace = surfing ? 11 : moving ? 6 : 2.4, amp = surfing ? 0.34 : moving ? 0.24 : 0.12;
    this.tailSegs.forEach((seg, i) => {
      seg.rotation.x = Math.sin(clock * pace - i * 0.75) * amp * (0.6 + i * 0.25);
    });
  }

  startSwing() { this.swing = 1; }

  /**
   * Hero Descent's giant aerial pose (see Actives.cast_hero_descent): while the hero rises and hangs
   * above the target the figure grows to HERO_DIVE_SIZE and strikes a flying-lunge pose, then shrinks
   * back to life size during the plunge.
   *
   * The pose: one fist thrust up and out, the sword held across the chest with its blade slanting
   * up past the shoulder, the leading knee drawn up and the other leg swept back, the body twisted and
   * laid back so its front faces the camera looking down from above.
   *
   * @param {number} dt - Frame delta time in seconds.
   * @param {number} clock - World animation clock.
   * @returns {{ pitch: number, yaw: number, roll: number }|null} Body lean and twist, or null when not posing.
   */
  // Cut the arms and legs at elbow and knee (see splitLimb); returns the four hinges, left elbow,
  // right elbow, left knee, right knee. The halves of a cut piece follow whether it is shown.
  splitJoints() {
    this.joints ??= [[this.armL, -0.24], [this.armR, -0.24], [this.legL, -0.25], [this.legR, -0.25]]
      .map(([l, at]) => splitLimb(l, at, [this.held]));
    for (const j of this.joints) for (const [twin, of] of j.twins) twin.visible = of.visible;
    return this.joints.map((j) => j.hinge);
  }

  /**
   * How: Bend the four local hinges after posing shoulders and hips. Angles are
   * radians, positive for flexion. Omitted joints straighten on each sample.
   * Why: Action clips can share one rig without knowing its mirrored axes.
   * Benefits: Hands, cuffs, boots and equipped armour follow the same animation.
   * @param {{elbowL?:number, elbowR?:number, kneeL?:number, kneeR?:number}} pose
   * @returns {void}
   */
  bendJoints({ elbowL = 0, elbowR = 0, kneeL = 0, kneeR = 0 } = {}) {
    const [leftArm, rightArm, leftLeg, rightLeg] = this.splitJoints();
    leftArm.rotation.set(-elbowL, 0, 0);
    rightArm.rotation.set(-elbowR, 0, 0);
    leftLeg.rotation.set(kneeL, 0, 0);
    rightLeg.rotation.set(kneeR, 0, 0);
  }

  // Starfall's yellow glow in the eyes: a bright core over each eye and a soft halo and streak round it,
  // made on first use. k: 0 (off) to 1.
  glowEyes(k, clock) {
    if (!k && !this.eyeGlow) return;
    if (!this.eyeGlow) {
      const core = new THREE.MeshBasicMaterial({ color: 0xfff6b0, transparent: true, depthWrite: false, fog: false });
      const halo = new THREE.MeshBasicMaterial({ color: 0xffc83a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const box = new THREE.BoxGeometry(1, 1, 1);
      this.eyeGlow = { core, halo, parts: [] };
      for (const eye of this.eyes ?? []) {
        const c = new THREE.Mesh(box, core), h = new THREE.Mesh(box, halo), streak = new THREE.Mesh(box, halo);
        c.scale.set(0.08, 0.08, 0.02);
        c.position.z = 0.012;
        h.scale.set(0.19, 0.15, 0.01);
        h.position.z = 0.014;
        streak.scale.set(0.3, 0.028, 0.01);
        streak.position.set(eye.position.x < 0 ? -0.1 : 0.1, 0, 0.016); // drawn out to the side, as a glare
        for (const part of [c, h, streak]) part.renderOrder = 14;
        eye.add(c, h, streak);
        this.eyeGlow.parts.push(c, h, streak);
      }
    }
    const on = k > 0.01;
    for (const part of this.eyeGlow.parts) part.visible = on;
    if (!on) return;
    this.eyeGlow.core.opacity = Math.min(1, k * 1.2);
    this.eyeGlow.halo.opacity = k * (0.55 + Math.sin(clock * 9) * 0.12);
  }

  joinJoints() {
    if (!this.joints) return;
    this.joints.forEach(joinLimb);
    this.joints = null;
  }

  poseHeroDive(dt, clock) {
    const phase = this.heroDive?.phase;
    const big = phase === 'leap' || phase === 'hover';
    const goal = big ? HERO_DIVE_SIZE / (this.armourScale ?? 1) : 1;
    const grow = this.heroGrow ?? 1;
    // grows over the leap, shrinks fast on the plunge so it lands life-size
    const next = Math.abs(goal - grow) < 0.01 ? goal : grow + (goal - grow) * Math.min(1, dt * (big ? 3.2 : 14));
    if (next !== grow) {
      this.heroGrow = next;
      this.applyFrameScale();
    }
    // how far grown, 0 (life size) to 1 (full giant); the body pivots about its middle as it grows,
    // so the giant hangs centred over the aim instead of swinging away from it on its feet
    const full = HERO_DIVE_SIZE / (this.armourScale ?? 1);
    const k = Math.min(1, Math.max(0, (next - 1) / Math.max(0.001, full - 1)));
    if (this.heroGrow !== undefined) this.frame.position.y = -0.95 * this.frame.scale.y * k; // previews keep their own breathing offset
    if (!big) {
      if (this.heroSplit) this.joinJoints();
      this.heroSplit = false;
      return null;
    }
    const [elbowL, elbowR, kneeL, kneeR] = this.splitJoints();
    this.heroSplit = true;
    const sway = Math.sin(clock * 2.2) * 0.05;
    this.armL.rotation.set(-2.45 * k + sway, 0, -0.7 * k); // fist thrust up and out,
    elbowL.rotation.set(-0.75 * k, 0, 0); // the elbow a little bent
    this.armR.rotation.set(-0.55 * k - sway, 0, 0.3 * k); // sword arm out from the side,
    elbowR.rotation.set(-1.75 * k, 0, 0); // forearm folded across the chest
    // Seen from above, a knee bent forward would point at the camera and vanish, so the thighs are
    // turned a quarter round: the knees bend across the screen, where the bend shows.
    this.legL.rotation.set(sway, 1.57 * k, -0.5 * k); // leading leg out to the side,
    kneeL.rotation.set(1.0 * k, 0, 0); // sharply bent at the knee
    this.legR.rotation.set(-sway, -1.57 * k, 0.22 * k); // trailing leg reaching down,
    kneeR.rotation.set(0.25 * k, 0, 0); // nearly straight
    const [rx, ry, rz] = this.heldRestRot ?? [0, 0, 0];
    this.held.rotation.set(rx + 1.1 * k, ry + 0.7 * k, rz + 0.5 * k); // blade slants up past the shoulder
    return { pitch: -1.12 * k, yaw: 0.32 * k + sway * 0.5, roll: 0.22 * k };
  }

  /**
   * Poses a sword art (Dimensional Cleave, Divine Departure; see Actives.cast_blade_art).
   *
   * pose: a low iaido stance, front knee bent, sword hand drawn back at the hip, the other hand
   * forward on the scabbard. dash: flattened forward, blade trailing. cut: the arm sweeps across in one
   * great draw and follows through. charge (in the air): both hands raise the sword high overhead, knees
   * tucked, the body trembling with the gathered strike.
   *
   * @param {{ phase: string, t: number, air: boolean, time?: number }} b - The sword art under way.
   * @param {number} clock - World animation clock.
   * @returns {{ lift: number, yaw: number, pitch: number }} Body lift, frame twist and forward lean.
   */
  poseBladeArt(b, clock) {
    const [rx, ry, rz] = this.heldRestRot ?? [0, 0, 0];
    // the blade's tilt on top of how the weapon normally sits in the hand
    const tilt = (x, z) => this.held.rotation.set(rx + x, ry, rz + z);
    const ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
    if (b.phase === 'pose') {
      const k = ease(b.t / 0.18);
      this.legL.rotation.set(-0.85 * k, 0, -0.12 * k); // front knee forward and bent
      this.legR.rotation.set(0.7 * k, 0, 0.1 * k); // back leg braced behind
      this.armR.rotation.set(0.55 * k, 0, 0.38 * k); // sword hand drawn back at the hip
      this.armL.rotation.set(-0.95 * k, 0, 0.55 * k); // other hand across, on the scabbard
      tilt(1.9 * k, 0.2);
      return { lift: -0.2 * k, yaw: 0.55 * k, pitch: 0.28 * k };
    }
    if (b.phase === 'dash') {
      this.legL.rotation.set(-1.0, 0, -0.1);
      this.legR.rotation.set(0.95, 0, 0.1);
      this.armR.rotation.set(0.9, 0, 0.45); // blade trailing behind
      this.armL.rotation.set(-1.3, 0, 0.2);
      tilt(2.1, 0.2);
      return { lift: -0.28, yaw: 0.6, pitch: 0.55 };
    }
    if (b.phase === 'charge') {
      const k = ease(b.t / 0.35), shake = Math.min(1, b.t / (b.time ?? 3)) * Math.sin(clock * 47) * 0.04;
      this.legL.rotation.set(-0.9 * k, 0, -0.1);
      this.legR.rotation.set(-0.2 * k, 0, 0.1);
      this.armR.rotation.set(-2.9 * k + shake, 0, -0.18 * k); // both hands raise the sword overhead
      this.armL.rotation.set(-2.9 * k - shake, 0, 0.18 * k);
      tilt(0.25 * k, 0);
      return { lift: 0, yaw: shake, pitch: -0.12 * k };
    }
    if (b.phase === 'bat') {
      // the bat: from the cut's follow-through, low and across, the sword comes back up and over on the
      // sword side, the body uncoiling and rising onto its toes, batting what it struck into the burst
      const k = ease(b.t / 0.16);
      if (b.air) {
        this.legL.rotation.set(-0.7 + 0.3 * k, 0, -0.1);
        this.legR.rotation.set(0.3 + 0.2 * k, 0, 0.1);
        this.armR.rotation.set(0.5 - 3.2 * k, 0, 0.32 + 0.35 * k);
        this.armL.rotation.set(0.3 - 2.4 * k, 0, 0.18 - 0.4 * k);
        tilt(1.15 - 0.95 * k, 0.4 * k);
        return { lift: 0, yaw: -0.5 * k, pitch: 0.45 - 0.65 * k };
      }
      this.legL.rotation.set(-0.9 + 0.5 * k, 0, -0.12);
      this.legR.rotation.set(0.8 - 0.2 * k, 0, 0.12);
      this.armR.rotation.set(-1.6 - 1.25 * k, 0, -1.15 + 1.75 * k); // low across the body, then high out on the sword side
      this.armL.rotation.set(-0.4 - 1.9 * k, 0, -0.5 + 0.2 * k);
      tilt(-0.5 + 0.85 * k, -0.4 + 0.8 * k);
      return { lift: -0.22 + 0.32 * k, yaw: -0.8 + 1.3 * k, pitch: 0.25 - 0.45 * k };
    }
    // the cut: one wide draw across the body, then the follow-through held a moment
    const k = ease(b.t / 0.12);
    if (b.air) {
      this.legL.rotation.set(-0.7, 0, -0.1);
      this.legR.rotation.set(0.3, 0, 0.1);
      this.armR.rotation.set(-2.9 + 3.4 * k, 0, -0.18 + 0.5 * k); // overhead to low and forward
      this.armL.rotation.set(-2.9 + 3.2 * k, 0, 0.18);
      tilt(0.25 + 0.9 * k, 0);
      return { lift: 0, yaw: 0, pitch: 0.45 * k };
    }
    this.legL.rotation.set(-0.9, 0, -0.12);
    this.legR.rotation.set(0.8, 0, 0.12);
    this.armR.rotation.set(0.9 - 2.5 * k, 0, 0.45 - 1.6 * k); // from behind the hip, across and out
    this.armL.rotation.set(-1.3 + 0.9 * k, 0, 0.2 - 0.7 * k);
    tilt(2.1 - 2.6 * k, 0.2 - 0.6 * k);
    return { lift: -0.22, yaw: 0.6 - 1.4 * k, pitch: 0.4 - 0.15 * k };
  }

  /**
   * The rites' poses (Actives.tickRite), by beat.
   * decree: the key art's ascend (poses.md pose 2), arms opening wide and up as the hero rises, flung wider
   * as the decree strikes, easing back as they come down. cleave: the sword held out ahead in both hands
   * (poise), raised high overhead as it grows, trembling (raise), brought down ahead in a lunge (strike),
   * the follow-through held (wave). nova: crouched over the circle, arms spread low toward the ground,
   * trembling as it gathers. judgment: one hand raised to the sky (open), then swept down at the point (fall).
   *
   * @param {{ kind: string, phase: string, t: number }} r - The rite under way.
   * @param {number} clock - World animation clock.
   * @returns {{ lift: number, yaw: number, pitch: number }} Body lift, frame twist and forward lean.
   */
  poseRite(r, clock) {
    const ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
    const [rx, ry, rz] = this.heldRestRot ?? [0, 0, 0];
    const tilt = (x, z = 0) => this.held.rotation.set(rx + x, ry, rz + z);
    if (r.kind === 'decree') {
      const w = r.phase === 'rise' ? ease(r.t / 0.5) : r.phase === 'descend' ? 1 - ease(r.t / 0.6) : 1;
      const fling = r.phase === 'release' ? ease(r.t / 0.12) : 0, bob = Math.sin(clock * 1.3 * Math.PI * 2) * 0.05;
      this.armR.rotation.set((-0.3 - 0.5 * fling) * w, 0, (1.15 + 0.5 * fling) * w);
      this.armL.rotation.set((-0.3 - 0.5 * fling) * w, 0, (-1.15 - 0.5 * fling) * w);
      this.legL.rotation.set(-0.15 * w, 0, -0.06 * w);
      this.legR.rotation.set(0.22 * w, 0, 0.06 * w);
      return { lift: bob * w, yaw: 0, pitch: -0.12 * w };
    }
    if (r.kind === 'cleave') {
      if (r.phase === 'poise') {
        const k = ease(r.t / 0.25);
        this.armR.rotation.set(-1.45 * k, 0, 0.08 * k);
        this.armL.rotation.set(-1.4 * k, 0, -0.2 * k);
        this.legL.rotation.set(-0.45 * k, 0, -0.1 * k);
        this.legR.rotation.set(0.4 * k, 0, 0.1 * k);
        tilt(0.25 * k);
        return { lift: -0.08 * k, yaw: 0, pitch: 0.05 * k };
      }
      if (r.phase === 'raise') {
        const k = ease(r.t / 0.6), grow = Math.min(1, r.t / 1.1), shake = grow * Math.sin(clock * 45) * 0.04;
        this.armR.rotation.set(-1.45 - 1.45 * k + shake, 0, 0.08 - 0.26 * k);
        this.armL.rotation.set(-1.4 - 1.5 * k - shake, 0, -0.2 + 0.38 * k);
        this.legL.rotation.set(-0.55, 0, -0.12);
        this.legR.rotation.set(0.5, 0, 0.12);
        tilt(0.25);
        this.held.scale.setScalar((this.heldBaseScale ?? 1) * (1 + 1.6 * grow));
        this.riteGrown = true;
        return { lift: -0.06, yaw: shake, pitch: -0.12 * k };
      }
      const k = r.phase === 'strike' ? ease(r.t / 0.14) : 1;
      this.armR.rotation.set(-2.9 + 2.3 * k, 0, -0.18 + 0.26 * k);
      this.armL.rotation.set(-2.9 + 2.2 * k, 0, 0.18 - 0.3 * k);
      this.legL.rotation.set(-0.55 - 0.4 * k, 0, -0.12);
      this.legR.rotation.set(0.5 + 0.35 * k, 0, 0.12);
      tilt(0.25 + 0.9 * k);
      this.held.scale.setScalar((this.heldBaseScale ?? 1) * (r.phase === 'strike' ? 2.6 : 1));
      this.riteGrown = r.phase === 'strike';
      return { lift: -0.22 * k, yaw: 0, pitch: 0.45 * k };
    }
    if (r.kind === 'nova') {
      const k = ease(r.t / 0.3), shake = Math.min(1, r.t / 0.9) * Math.sin(clock * 41) * 0.04;
      this.armR.rotation.set(-0.5 * k + shake, 0, 0.75 * k);
      this.armL.rotation.set(-0.5 * k - shake, 0, -0.75 * k);
      this.legL.rotation.set(-0.5 * k, 0, -0.15 * k);
      this.legR.rotation.set(0.35 * k, 0, 0.15 * k);
      return { lift: -0.18 * k, yaw: shake, pitch: 0.18 * k };
    }
    if (r.kind === 'slam') {
      // the leap: crouched and sprung up, the sword going up over the head in both hands; at the top,
      // knees tucked; down, the legs reaching for the ground; and the blow, driven down in a deep crouch
      if (r.phase === 'leap' || r.phase === 'hang') {
        const k = r.phase === 'leap' ? ease(r.t / 0.35) : 1, tuck = r.phase === 'hang' ? ease(r.t / 0.15) : 0;
        this.armR.rotation.set(-2.9 * k, 0, -0.12 * k);
        this.armL.rotation.set(-2.8 * k, 0, 0.12 * k);
        this.legL.rotation.set(-0.3 * k - 0.6 * tuck, 0, -0.08);
        this.legR.rotation.set(0.2 * k - 0.5 * tuck, 0, 0.08);
        tilt(-0.3 * k);
        return { lift: 0.15 * tuck, yaw: 0, pitch: -0.1 * k };
      }
      if (r.phase === 'fall') {
        const k = ease(r.t / 0.3);
        this.armR.rotation.set(-2.9 + 0.4 * k, 0, -0.12);
        this.armL.rotation.set(-2.8 + 0.4 * k, 0, 0.12);
        this.legL.rotation.set(-0.9 + 0.7 * k, 0, -0.1);
        this.legR.rotation.set(-0.7 + 0.6 * k, 0, 0.1);
        tilt(-0.3);
        return { lift: 0, yaw: 0, pitch: 0.1 * k };
      }
      const k = ease(r.t / 0.08);
      this.armR.rotation.set(-2.5 + 1.6 * k, 0, 0.1);
      this.armL.rotation.set(-2.4 + 1.5 * k, 0, -0.1);
      this.legL.rotation.set(-0.7 * k, 0, -0.3 * k);
      this.legR.rotation.set(0.6 * k, 0, 0.3 * k);
      tilt(-0.3 + 1.2 * k);
      return { lift: -0.32 * k, yaw: 0, pitch: 0.4 * k };
    }
    if (r.kind === 'judgment') {
      if (r.phase === 'open') {
        const k = ease(r.t / 0.35), shake = Math.min(1, r.t / 1.4) * Math.sin(clock * 43) * 0.04;
        this.armR.rotation.set(-2.9 * k + shake, 0, 0.15 * k);
        this.armL.rotation.set(-1.1 * k, 0, -0.55 * k);
        this.legL.rotation.set(-0.2 * k, 0, -0.1 * k);
        this.legR.rotation.set(0.2 * k, 0, 0.1 * k);
        return { lift: 0, yaw: 0.3 * k, pitch: -0.12 * k };
      }
      const k = ease(r.t / 0.12);
      this.armR.rotation.set(-2.9 + 1.4 * k, 0, 0.15);
      this.armL.rotation.set(-1.1 + 1.6 * k, 0, -0.55 + 0.2 * k);
      this.legL.rotation.set(-0.2 - 0.5 * k, 0, -0.1);
      this.legR.rotation.set(0.2 + 0.4 * k, 0, 0.1);
      return { lift: -0.1 * k, yaw: 0.3 - 0.2 * k, pitch: 0.25 * k };
    }
    return { lift: 0, yaw: 0, pitch: 0 };
  }

  // Armament Will: the whole body and what it holds hardened black, with a crimson sheen that pulses. Each
  // part wears its own copy of its material while it lasts (so no one else sharing it turns black), made
  // again when the part's own changes (armour put on, a weapon taken up), and given back when it ends.
  coatArmament(on, clock) {
    if (!on && !this.coated) return;
    this.coated = on;
    const heat = 0.5 + 0.5 * Math.sin(clock * 6);
    this.frame.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || o.userData.noCoat) return;
      const u = o.userData;
      if (!on) {
        if (u.hakiMat && o.material === u.hakiMat) o.material = u.hakiBase;
        return;
      }
      if (o.material !== u.hakiMat) {
        const base = o.material;
        if (base.transparent || base.blending !== THREE.NormalBlending || !base.color) return; // glows and auras keep their own light
        u.hakiMat?.dispose();
        u.hakiBase = base;
        u.hakiMat = base.clone();
        u.hakiMat.color.lerp(ARMAMENT_BLACK, 0.92);
        o.material = u.hakiMat;
      }
      if (u.hakiMat.emissive) u.hakiMat.emissive.setRGB(0.07 + 0.07 * heat, 0, 0.012);
    });
  }

  // The meteor cast, from the key art's overhead cast (references/poses.md, pose 5). channel: the casting
  // hand raised high over the head, the other out ahead steadying it, elbows a little bent, knees soft,
  // the body turned so the raised arm shows, trembling more as the circle grows. release: the casting
  // hand flung down at the ground ahead, a lunge onto the front knee, the other arm thrown back.
  poseMeteorCast(m, clock) {
    const ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
    const [elbowL, elbowR, kneeL, kneeR] = this.splitJoints();
    this.meteorSplit = true;
    if (m.star) {
      // Starfall: reaching up as if taking the stars down out of the sky, leaning back to look up at them,
      // legs hanging loose under the body as it rises; in the shower the raised hand pulls down in time with
      // the stars, the other open overhead. On the way down it all eases back to standing.
      const w = m.phase === 'channel' ? ease(m.t / 0.35) : m.phase === 'descend' ? 1 - ease(m.t / 0.9) : 1;
      const shower = m.phase === 'channel' ? 0 : 1, pull = Math.sin(clock * 5) * 0.22 * shower, sway = Math.sin(clock * 1.7) * 0.06;
      this.armR.rotation.set((-3.0 + pull + 0.35 * shower) * w, 0, (0.15 + 0.2 * shower) * w);
      elbowR.rotation.set((-0.15 - Math.max(0, pull)) * w, 0, 0);
      this.armL.rotation.set((-2.6 + 0.2 * shower - sway) * w, 0, (-0.35 - 0.55 * shower) * w);
      elbowL.rotation.set(-0.35 * w, 0, 0);
      this.legL.rotation.set((0.12 + sway) * w, 0, -0.06 * w);
      kneeL.rotation.set(0.4 * w, 0, 0);
      this.legR.rotation.set((0.32 - sway) * w, 0, 0.06 * w);
      kneeR.rotation.set(0.65 * w, 0, 0);
      return { lift: 0, yaw: (0.3 + sway) * w, pitch: -0.14 * w };
    }
    if (m.phase === 'channel') {
      const k = ease(m.t / 0.35), grow = Math.min(1, m.t / (m.time || 2)), shake = grow * Math.sin(clock * 43) * 0.05;
      this.armR.rotation.set(-2.9 * k + shake, 0, 0.12 * k);
      elbowR.rotation.set(-0.3 * k * (1 - grow * 0.6), 0, 0); // straightens as the power gathers
      this.armL.rotation.set(-1.1 * k - shake, 0, -0.55 * k);
      elbowL.rotation.set(-0.6 * k, 0, 0);
      this.legL.rotation.set(-0.2 * k, 0, -0.12 * k);
      kneeL.rotation.set(0.15 * k, 0, 0);
      this.legR.rotation.set(0.18 * k, 0, 0.12 * k);
      kneeR.rotation.set(0.1 * k, 0, 0);
      return { lift: -0.03 * k, yaw: 0.35 * k + shake * 0.5, pitch: -0.06 * k };
    }
    const k = ease(m.t / 0.1);
    this.armR.rotation.set(-2.9 + 2.1 * k, 0, 0.12 + 0.03 * k); // overhead, then flung down at the ground ahead
    elbowR.rotation.set(0, 0, 0);
    this.armL.rotation.set(-1.1 + 1.75 * k, 0, -0.55 + 0.15 * k); // swung back to balance
    elbowL.rotation.set(-0.6 + 0.3 * k, 0, 0);
    this.legL.rotation.set(-0.2 - 0.55 * k, 0, -0.12); // a lunge onto the front knee
    kneeL.rotation.set(0.15 + 0.5 * k, 0, 0);
    this.legR.rotation.set(0.18 + 0.45 * k, 0, 0.12);
    kneeR.rotation.set(0.1 + 0.25 * k, 0, 0);
    return { lift: -0.14 * k, yaw: 0.35 - 0.15 * k, pitch: 0.32 * k };
  }

  /**
   * Updates third-person bow draw progress and displays the nocked arrow along the bow's shooting axis.
   *
   * How: Clamps `share` to `[0, 1]` and, when holding a bow with `draw > 0` and an active `arrowId`,
   * caches a single-arrow geometry oriented along `+x` (matching bowmodels.js) and slides it back
   * along the bowstring as `draw` increases.
   * Why: Gives third-person archers visible arrow-nocking feedback matching first-person mode.
   * Benefits: Zero per-frame geometry allocations and accurate alignment with the drawn bow stave.
   *
   * @param {number} share - Bow draw fraction from `0` (rest) to `1` (full draw).
   * @param {string|null} [arrowId=null] - Equipped arrow item id (e.g. `'arrow'`, `'fire_arrow'`).
   * @returns {void}
   */
  setDraw(share, arrowId = null) {
    this.draw = Math.max(0, Math.min(1, share || 0));
    const show = !!(this.heldIsBow && this.draw > 0 && arrowId && ARROW_LOOKS[arrowId]);
    this.heldNock.visible = show;
    if (!show) return;
    if (!this.heldNockCache.has(arrowId)) {
      const g = toGeometry(singleArrow(arrowId, 0.1)).clone();
      g.computeBoundingBox();
      // Point tip along +x (bow shoot axis) with the tip at the origin so sliding along -x draws it back.
      const length = (g.boundingBox.max.y - g.boundingBox.min.y) || 1, s = BOW_STANCE.size * BOW_STANCE.arrow / length;
      g.translate(0, -g.boundingBox.max.y, 0);
      g.scale(s, s, s);
      g.rotateZ(-Math.PI / 2);
      this.heldNockCache.set(arrowId, g);
    }
    this.heldNock.geometry = this.heldNockCache.get(arrowId);
    this.poseBowString(0);
  }

  // The string bends back with the draw and snaps forward on release; the arrow rides on its nock.
  poseBowString(dt) {
    if (!this.bowString.group.visible) return;
    this.bowString.pose(this.draw, dt);
    this.heldNock.position.set(this.bowString.nockX + BOW_STANCE.size * BOW_STANCE.arrow, this.bowString.nockY, this.bowString.top.z);
  }

  // Turns the bow in hand to face the same way in the body's frame, whatever the arm is doing. Drawn:
  // at the target (straight ahead of the figure, which is turned `frameYaw` away) with its top tilted
  // in toward the face. Carried: upright with its top leaning forward, swinging a little with the arm.
  // The frame is mirrored in x, so a turn about y or z is the other way round in it.
  poseBow(aiming, frameYaw) {
    const parent = BOW_PARENT.identity();
    for (let o = this.held.parent; o && o !== this.frame; o = o.parent) parent.premultiply(o.quaternion);
    BOW_FACE.setFromAxisAngle(BOW_AXIS_Y, -Math.PI / 2); // the bow's back, +x, toward +z
    if (aiming) {
      BOW_TURN.setFromAxisAngle(BOW_AXIS_Z, BOW_STANCE.aim.cant).premultiply(BOW_TILT.setFromAxisAngle(BOW_AXIS_Y, frameYaw));
    } else {
      BOW_TURN.setFromAxisAngle(BOW_AXIS_X, BOW_STANCE.carry.pitch + (this.armR.rotation.x - this.heldReadyArmX) * 0.6);
    }
    this.held.quaternion.copy(parent.invert()).multiply(BOW_TURN).multiply(BOW_FACE);
  }

  // Eat animation: the food appears in the hand, is lifted to the mouth and bitten down to nothing.
  startEat(id) {
    this.eating = 0;
    this.setHeld(id, false);
    this.heldId = null; // so the real held item is restored afterwards
    this.consume = 'eat';
    this.eating = this.eatSpan = EAT_TIME;
  }

  // Drink animation. 'flask': tip the held flask/cask tier up at the mouth. 'pond': kneel and scoop water with both hands.
  startDrink(source, item = 'flask') {
    this.eating = 0;
    this.setHeld(source === 'flask' ? item : null, false);
    this.heldId = undefined; // force the real held item back afterwards
    this.consume = source;
    this.eating = this.eatSpan = EAT_TIME;
  }

  // Watering: the can held out over the soil and tipped, spout down, while the water runs.
  startPour(item = 'watering_can') { this.startWaterWork('pour', item, POUR_TIME); }

  // Filling at the water's edge: kneel, push the can or flask in on its side until it is full and lift it out
  // dripping. The flask is dipped the same way, then drunk from. item: 'watering_can' or any flask tier ID.
  startFill(item) {
    if (ITEMS[item]?.flask) this.startWaterWork('fill-flask', item, FLASK_FILL_TIME);
    else this.startWaterWork('fill-can', item === 'bucket' ? 'bucket' : 'watering_can', FILL_TIME);
  }

  startWaterWork(kind, item, span) {
    this.eating = 0;
    this.heldId = undefined; // the can is held by its handle as a tool; here it is carried upright
    this.setHeld(item, false);
    this.heldId = undefined; // force the real held item back afterwards
    this.consume = kind;
    this.eating = this.eatSpan = span;
  }

  // The pose for startPour and startFill at t (0 -> 1). Leaves this.waterFx saying what the water is
  // doing, for the effects: { pour, dip, drip }.
  poseWaterWork(t, lift) {
    const flask = this.consume === 'fill-flask';
    let lean, arm, tilt, sip = 0;
    if (this.consume === 'pour') {
      // held out over the row, then tipped spout down while it pours, then righted
      const tip = between(t, 0.12, 0.3) * (1 - between(t, 0.8, 0.94));
      lean = 0.12 * lift;
      arm = -1.1 * lift;
      tilt = 1.0 * tip;
      this.waterFx = { pour: tip > 0.6, dip: false, drip: false };
    } else {
      // kneel at the edge, reach out over the water, and push it under, on its side, to fill
      const out = flask ? 0.56 : 0.74;
      const dip = between(t, 0.2, 0.36) * (1 - between(t, out, out + 0.12));
      sip = flask ? between(t, 0.66, 0.78) * (1 - between(t, 0.93, 1)) : 0;
      const kneel = lift * (1 - sip);
      lean = 0.7 * kneel - 0.18 * sip;
      arm = -(1.25 - 0.4 * dip) * kneel - 1.95 * sip;
      tilt = (flask ? 1.9 : 1.2) * dip;
      this.group.position.y -= 0.24 * kneel;
      this.legL.rotation.x = this.legR.rotation.x = -0.6 * kneel;
      this.armL.rotation.x = -0.8 * kneel; // the other hand braced on the bank
      this.armL.rotation.z = 0.3 * kneel;
      this.waterFx = { pour: false, dip: dip > 0.8, drip: t > out + 0.08 && t < out + 0.3 && sip < 0.3 };
    }
    this.group.rotation.x = lean;
    this.armR.rotation.x = arm;
    this.armR.rotation.z = -0.55 * sip;
    this.held.scale.setScalar(flask ? 0.7 : 1.15);
    this.held.position.set(0.02 * sip, -0.52 + 0.02 * sip, 0.08 + 0.02 * sip);
    // turned against the arm and the lean, so it stays upright until it is tipped on purpose
    this.held.rotation.set((tilt - lean - arm) * (1 - sip), flask ? -Math.PI / 4 : -Math.PI / 2, 1.9 * sip);
  }

  // World positions of the held can's spout (or the flask's neck) and of its middle, into `spout`
  // and `body`. The spout is its far end along +x, high up, where the voxel can's spout is.
  waterPoints(spout, body) {
    const box = this.held.geometry.boundingBox;
    this.held.updateWorldMatrix(true, false);
    if (!box) return void spout.copy(body.setFromMatrixPosition(this.held.matrixWorld));
    const midX = (box.min.x + box.max.x) / 2, midZ = (box.min.z + box.max.z) / 2, h = box.max.y - box.min.y;
    this.held.localToWorld(body.set(midX, box.min.y + h * 0.4, midZ));
    if (this.consume === 'fill-flask') this.held.localToWorld(spout.set(midX, box.max.y, midZ));
    else this.held.localToWorld(spout.set(box.max.x, box.min.y + h * 0.8, midZ));
  }

  // Took damage: flash red and flinch.
  flash() { this.hurt = 1; }

  /**
   * Updates 3D ornamental armor accents (trim, gems, horns, wings, halo) worn on the player avatar
   * for both Adventurers' Guild rank sets and Creature Tier drop armor sets.
   *
   * How: Resolves each slot's ornament tier `r` from `set.visualRank` (creature-tier drop sets) or
   * `RANK_SETS.indexOf(set)` (Guild rank sets), toggles visibility against each bit's `[from, to]`
   * range, and tints its mesh using the set's `trim` and `glow` colors.
   * Why: Allows special dropped armor sets (Common Prowler through Absolute Unmade) to display rich
   * 3D progression silhouettes on the character model matching Guild rank armor.
   * Benefits:
   * - Single unified ornament system with zero extra draw calls or duplicate meshes.
   *
   * @param {Record<string, Object|null>} bySlot - Map from armor slot name to set metadata or null.
   */
  setRankArmor(bySlot) {
    for (const b of this.rankBits) {
      const set = bySlot[b.slot];
      const r = set ? (typeof set.visualRank === 'number' ? set.visualRank : RANK_SETS.indexOf(set)) : -1;
      b.mesh.visible = r >= b.from && r <= b.to;
      if (!b.mesh.visible) continue;
      const colour = b.role === 'halo' ? HALO_GOLD : b.role === 'glow' ? set.glow : set.rank === 'EX' ? EX_TRIM : set.trim;
      b.mesh.material.color.setHex(colour);
      b.mesh.userData.base?.setHex(colour);
      if (b.role !== 'trim') {
        b.mesh.material.emissive.setHex(colour);
        b.mesh.material.emissiveIntensity = 0.6;
      }
    }
  }

  /**
   * Wears a rank, drop or quest set piece as the very model its crafting icon shows.
   *
   * How: For each slot whose item has a sculpture (`wornArmourParts`), hides that slot's plain plate
   * and rank ornaments and hangs the sculpture's parts on the body and limbs as `WORN_FIT` places them.
   * Call it after `setArmor` and `setRankArmor`, which it overrides for those slots.
   *
   * @param {Array<string|null>} ids - Worn item id (or null) per armor slot, in ARMOR_SLOTS order.
   */
  setWornArmour(ids) {
    this.joinJoints();
    const previousPrimary = this.primaryArmorColor;
    let firstWornPrimary = null, bodyWornPrimary = null;
    for (const mesh of this.wornMeshes ?? []) {
      mesh.removeFromParent();
      mesh.material.dispose();
    }
    if (this.wornMeshes?.length) this.tinted = this.tinted.filter((o) => !this.wornMeshes.includes(o));
    this.wornMeshes = [];
    this.wornHelm = this.wornBody = this.wornBack = false;
    this.crownMesh = null;
    // a sleeve or leg of plate is the limb, so the bare limb inside it goes (or its corners show)
    for (const l of [this.armL, this.armR, this.legL, this.legR]) l.children[0].visible = true;
    ['head', 'body', 'feet', 'back', 'arms', 'legs', 'shoulders'].forEach((slot, i) => {
      const id = ids[i] ?? null, worn = id && wornArmourParts(id);
      if (!worn || !this.armorParts[i]) return;
      for (const mesh of this.armorParts[i]) mesh.visible = false;
      for (const b of this.rankBits) if (b.slot === slot) b.mesh.visible = false;
      for (const fit of WORN_FIT[worn.end]) {
        const model = worn.parts[fit.model];
        if (!model) continue;
        const paint = HERO_FIGURE.painted ? wornPaintGeometry(id, fit.model, fit) : null;
        const { g, edges } = paint ?? wornPartGeometry(id, model, fit);
        const meshPrimary = paint ? new THREE.Color(paint.primary) : primaryGeometryColour(g);
        firstWornPrimary ??= meshPrimary;
        if (slot === 'body') bodyWornPrimary ??= meshPrimary;
        // pushed back a hair in depth, so the outline lying on its faces always draws over them
        const mesh = new THREE.Mesh(g, paint
          ? new THREE.MeshLambertMaterial({ map: paint.texture, alphaTest: 0.5, side: THREE.DoubleSide })
          : new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
        mesh.castShadow = true;
        if (!paint) mesh.add(new THREE.LineSegments(edges, WORN_EDGE));
        const lit = worn.glow?.[fit.model];
        if (lit) {
          const glow = wornPartGeometry(`${id}*`, lit, fit);
          glow.spots ??= glowSpots(glow.g);
          mesh.add(new THREE.Mesh(glow.g, WORN_GLOW));
          for (const spot of glow.spots) {
            const halo = new THREE.Sprite(glowHalo(spot.colour));
            halo.position.copy(spot.at);
            halo.position.z += 0.015;
            halo.scale.setScalar(0.075);
            mesh.add(halo);
          }
        }
        mesh.userData.base = new THREE.Color(0xffffff); // so a damage flash fades back to the model's own colours
        (fit.on === 'body' ? this.frame : this[fit.on]).add(mesh);
        this.wornMeshes.push(mesh);
        this.tinted?.push(mesh);
        if (slot === 'body') this.wornBody = true;
        if (slot === 'back') this.wornBack = true;
        if (paint && slot === 'head') {
          // the painted head is as tall as the helm's shell: a helm stands a hair taller, and a crown
          // is widened to go round the hair (painted-traveller.js fitTravelGear)
          if (worn.crown) this.crownMesh = mesh;
          else mesh.scale.y = 1.035;
        }
        if (slot === 'head' && !worn.crown) this.wornHelm = true; // a crown leaves the hair showing
        if (slot === 'arms' || (slot === 'legs' && fit.on !== 'body')) this[fit.on].children[0].visible = false;
      }
    });
    this.primaryArmorColor = bodyWornPrimary ?? firstWornPrimary ?? previousPrimary;
    if (this.hairPieces) this.showHair();
  }

  // The colour of the wings shown while soaring (the worn rank set's glow), shaded piece by piece
  // (WING_SHADES): pale bones and lit edges and tips over feathers in two tones. The wind streaks and
  // the burst ring at the feet take a paler light of it.
  setWings(colour, { keep = false } = {}) {
    if (!keep) this.wingColour = colour; // what the worn set gives, to go back to after Sovereign form
    const c = colour ?? 0xc8f4ff;
    this.wings.traverse((o) => {
      if (!o.isMesh) return;
      if (!o.userData.wingShade) {
        o.material.color.setHex(mix(c, 0xffffff, 0.6)); // a wind streak
        return;
      }
      const [toward, glow] = WING_SHADES[o.userData.wingShade];
      const hex = toward >= 0 ? mix(c, 0xffffff, toward) : mix(c, 0x000000, -toward);
      o.material.color.setHex(hex);
      o.material.emissive.setHex(hex);
      o.material.emissiveIntensity = glow;
    });
    this.burstRing.traverse((o) => o.isMesh && o.material.color.setHex(mix(c, 0xffffff, 0.35)));
  }

  /**
   * Folds or spreads the wings of light (see lightWing). Every joint follows one `open`: the arm swings
   * out and up from lying back along the body, the hand unfolds from along the arm, and the feathers
   * fan out from lying along their bones, so the wing blooms open. Past 1 the wing flares wider still.
   * @param {number} open - 0 folded, 1 spread, up to ~1.2 flared.
   * @returns {void}
   */
  spreadWings(open) {
    const o = Math.max(0, open), c = Math.min(1, o);
    for (const hinge of this.wings.children) {
      const { side: s, arm, wrist, secondaries, primaries } = hinge.userData;
      arm.rotation.set(0, s * 0.95 * (1 - c), s * (-1.15 + 1.5 * o));
      wrist.rotation.set(0, 0, s * (-2.4 + 2.62 * o));
      secondaries.forEach((f, i) => { f.rotation.z = s * (1.45 + (0.04 + i * 0.07 - 1.45) * o); });
      primaries.forEach((f, i) => { f.rotation.z = s * (1.5 + (0.15 + i * 0.24 - 1.5) * o); });
      hinge.scale.setScalar(0.5 + 0.5 * c);
    }
  }

  /**
   * Streaks of wind running back off the wing feathers: none at rest, a few while boosting, a gale
   * through a Double Burst. Each runs back from its feather's tip, stretching and fading, then starts over.
   * @param {number} dt - Frame delta time in seconds.
   * @param {number} strength - 0 (none) to 1 (a gale).
   * @returns {void}
   */
  moveGusts(dt, strength) {
    for (const hinge of this.wings.children) {
      for (const streak of hinge.userData.gusts) {
        streak.visible = strength > 0.01;
        if (!streak.visible) continue;
        const u = (streak.userData.phase = (streak.userData.phase + dt * (1.6 + 2.8 * strength)) % 1);
        const h = (0.5 + 1.4 * strength) * (0.45 + 0.55 * u);
        streak.scale.y = h;
        streak.position.y = streak.userData.from - 0.05 - h / 2 - u * 0.7;
        streak.material.opacity = Math.sin(u * Math.PI) * (0.25 + 0.6 * strength);
      }
    }
  }

  /**
   * The ring a Double Burst squeezes at the feet (burstRing): wide and faint as the burst lights, drawn
   * in to a tight bright nozzle with its arcs spinning up, then let out and faded as the surge ends.
   * @param {number} dt - Frame delta time in seconds.
   * @returns {void}
   */
  moveBurstRing(dt) {
    const sq = this.burstSqueeze ?? 0;
    this.burstRing.visible = sq > 0.01;
    if (!this.burstRing.visible) return;
    const [outerBand, arcs, core] = this.burstRing.children;
    this.burstRingSpin = (this.burstRingSpin ?? 0) + dt * (3 + 16 * sq);
    outerBand.scale.setScalar(2.5 - 1.8 * sq);
    arcs.scale.setScalar(2 - 1.3 * sq);
    arcs.rotation.y = this.burstRingSpin;
    core.scale.setScalar(0.6 + 0.9 * sq);
    core.rotation.y = -this.burstRingSpin * 0.5;
    const fade = Math.min(1, sq * 1.8);
    this.burstRing.traverse((m) => {
      if (m.isMesh) m.material.opacity = m.userData.opacity * fade;
    });
  }

  /**
   * Where the tips of the soaring wings are in the world (main.js tears gusts off them).
   * @param {THREE.Vector3[]} out - Two vectors to write into.
   * @returns {THREE.Vector3[]} `out`.
   */
  wingTips(out) {
    this.wings.children.forEach((hinge, i) => hinge.userData.tip.getWorldPosition(out[i]));
    return out;
  }

  /**
   * Displays or updates the floating title banner rendered above the character's head.
   *
   * ## How
   * - Checks whether the requested title matches the current `this.titleKey`.
   * - If title is null or cleared, hides `this.titleSprite`.
   * - In a browser environment, renders a 2D canvas texture with a rounded pill background,
   *   rarity border glow, and crisp contrasting text.
   * - Attaches a camera-facing `THREE.Sprite` to `this.frame` at `y = 2.05`.
   *
   * ## Why
   * - Fulfills the player request to showcase their chosen/top title above the character's head
   *   in the 3D game world.
   *
   * ## Benefits
   * - Provides immediate visual prestige on the player's 3D avatar.
   * - Automatic camera-facing billboard behaviour in third-person view.
   * - Gracefully no-ops in headless test environments without canvas support.
   * - O(1) cached redraw avoidance prevents per-frame texture rebuilding.
   *
   * @param {Object|null} title - Title object with `name`, `rarity`, etc., or null.
   */
  setTitle(title) {
    if (!title || !title.name) {
      if (this.titleSprite) this.titleSprite.visible = false;
      this.titleKey = null;
      return;
    }
    const key = title.subtitle ? `${title.name}:${title.rarity}:${title.subtitle}` : `${title.name}:${title.rarity}`;
    if (this.titleKey === key && this.titleSprite) {
      this.titleSprite.visible = true;
      return;
    }
    this.titleKey = key;

    const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const hasSub = !!title.subtitle;
    canvas.width = 512;
    canvas.height = hasSub ? 156 : 128;

    const rarity = TITLE_RARITY[title.rarity] ?? TITLE_RARITY.common;
    const text = `« ${title.name} »`;
    ctx.font = hasSub ? 'bold 30px Nunito, sans-serif' : 'bold 36px Nunito, sans-serif';
    const mainW = ctx.measureText ? ctx.measureText(text).width : 220;
    let subW = 0;
    if (hasSub) {
      ctx.font = 'bold 22px Nunito, sans-serif';
      subW = ctx.measureText ? ctx.measureText(title.subtitle).width : 180;
    }
    const pillWidth = Math.min(492, Math.max(220, Math.max(mainW, subW) + 48));
    const pillHeight = hasSub ? 88 : 56;
    const pillX = (canvas.width - pillWidth) / 2;
    const pillY = (canvas.height - pillHeight) / 2;
    const radius = 16;

    // Translucent dark background pill
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(pillX, pillY, pillWidth, pillHeight, radius);
    } else {
      ctx.rect(pillX, pillY, pillWidth, pillHeight);
    }
    ctx.fillStyle = 'rgba(18, 14, 12, 0.86)';
    ctx.fill();

    // Rarity border and glow
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = rarity.color;
    ctx.shadowColor = rarity.glow;
    ctx.shadowBlur = 10;
    ctx.stroke();

    // Main title line in rarity color
    ctx.font = hasSub ? 'bold 30px Nunito, sans-serif' : 'bold 36px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#120f0e';
    const mainY = hasSub ? canvas.height / 2 - 16 : canvas.height / 2;
    ctx.strokeText(text, canvas.width / 2, mainY);

    ctx.fillStyle = rarity.color;
    ctx.shadowColor = rarity.glow;
    ctx.shadowBlur = 8;
    ctx.fillText(text, canvas.width / 2, mainY);

    // Optional subtitle line (Mercenary / Guild Enforcer name, tier/rank & level)
    if (hasSub) {
      ctx.font = 'bold 22px Nunito, sans-serif';
      ctx.lineWidth = 5;
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#120f0e';
      ctx.strokeText(title.subtitle, canvas.width / 2, canvas.height / 2 + 20);
      ctx.fillStyle = '#fff3df';
      ctx.fillText(title.subtitle, canvas.width / 2, canvas.height / 2 + 20);
    }
    ctx.restore();

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    if (!this.titleSprite) {
      const mat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        fog: false,
      });
      this.titleSprite = new THREE.Sprite(mat);
      this.titleSprite.renderOrder = 8;
      this.titleSprite.scale.set(hasSub ? 2.15 : 1.7, hasSub ? 0.65 : 0.42, 1);
      this.titleSprite.position.set(0, hasSub ? 2.18 : 2.05, 0);
      this.frame.add(this.titleSprite);
    } else {
      if (this.titleSprite.material.map) this.titleSprite.material.map.dispose();
      this.titleSprite.material.map = texture;
      this.titleSprite.material.needsUpdate = true;
      this.titleSprite.scale.set(hasSub ? 2.15 : 1.7, hasSub ? 0.65 : 0.42, 1);
      this.titleSprite.position.set(0, hasSub ? 2.18 : 2.05, 0);
      this.titleSprite.visible = true;
    }
  }

  /**
   * Updates visible worn armor meshes on the character model by slot color.
   *
   * How: Iterates across all `this.armorParts` slots (`head`, `body`, `feet`, `back`, `arms`, `legs`, `shoulders`),
   * defaulting omitted trailing entries to `null`, toggling mesh visibility and syncing both `material.color`
   * and `userData.base` (so damage-flash tinting restores the equipped color).
   * Why: Supports both 7-slot player armor and legacy/shorter `RANK_ARMOR` arrays for village guards.
   * Benefits:
   * - Renders newly added shoulder plates on `armL`/`armR` without breaking guard rigs or existing tests.
   *
   * @param {Array<number|null>} colors - Hex colors (`0xRRGGBB`) or `null` per slot index.
   */
  setArmor(colors) {
    const primary = colors[1] ?? colors.find((color) => color !== null && color !== undefined) ?? null;
    this.primaryArmorColor = primary === null ? null : new THREE.Color(primary);
    for (let i = 0; i < this.armorParts.length; i++) {
      const color = colors[i] ?? null;
      for (const mesh of this.armorParts[i]) {
        mesh.visible = color !== null;
        if (color !== null) {
          mesh.material.color.setHex(color);
          mesh.userData.base?.setHex(color);
        }
      }
    }
    if (this.hairPieces) this.showHair();
  }

  // Wear bag `id` (or none) as its own model: the very one a pack dropped on fainting is made from,
  // at the same size (PACK_SCALE), so the pack on the ground is recognisably the bag from your back.
  setBag(id) {
    if (id === this.bagId) return;
    this.bagId = id;
    const model = id && this.itemModels?.get(id);
    this.bag.visible = !!model;
    this.showHair();
    if (!model) return;
    if (!this.bagCache.has(id)) {
      const geometry = toGeometry(model).clone();
      geometry.rotateY(Math.PI); // the straps (the model's back, -z) toward the body
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox;
      geometry.translate(-(min.x + max.x) / 2, -min.y, -max.z);
      geometry.scale(PACK_SCALE, PACK_SCALE, PACK_SCALE);
      this.bagCache.set(id, geometry);
    }
    this.bag.geometry = this.bagCache.get(id);
  }

  /**
   * Equips and positions an item in the character's right hand for third-person rendering.
   *
   * How: Resolves an archetype-specific profile via `thirdPersonGripProfile(id, isTool)`, caches a
   * normalized, grip-pivoted geometry per `(id, tag, style)`, aligns upright crossbows (`dreadvault_crossbow`)
   * along the forward `+x` stock axis, substitutes `singleArrow` for arrow bundles, and applies
   * archetype-tailored scale, fist offset, resting rotation (`heldRestRot`), and ready-arm angles.
   * Why: Previously all melee weapons shared a tiny `0.6 * 1.25` scale and stiff vertical grip,
   * making greatswords, mauls, and spears look small and clip into the torso/legs.
   * Benefits: Distinct heroic proportions for swords, greatswords, heavy mauls/axes, polearms,
   * daggers, staves, grimoires, bows, and crossbows with zero per-frame allocations.
   *
   * @param {string|null} id - Item identifier from `ITEMS`, or `null` to clear the hand.
   * @param {'bow'|'staff'|'arrow'|boolean} [isTool=false] - Grip profile from `heldGripKind()`.
   * @returns {void}
   */
  setHeld(id, isTool = false) {
    if (this.eating > 0) return; // the hand is busy eating or drinking
    if (id === this.heldId && isTool === this.heldKind) return;
    this.heldPop = 1; // the new thing comes up into the hand
    this.heldId = id;
    this.heldKind = isTool;
    this.heldIsBow = isTool === 'bow';
    this.heldIsStaff = isTool === 'staff';
    this.heldIsArrow = isTool === 'arrow';
    this.held.visible = !!id;
    if (!this.heldIsBow) this.heldNock.visible = false;
    this.bowString.group.visible = false;
    this.staffAuraSpec = this.heldIsStaff ? staffAuraSpec(id) : null;
    this.staffAuraGroup.visible = !!(id && this.staffAuraSpec);
    this.grimoireBook.visible = false;
    if (this.staffAuraGroup.parent !== this.held) this.held.add(this.staffAuraGroup);
    if (!id) {
      this.heldStyle = 'item';
      this.heldOrder = 'XYZ';
      this.heldReadyArmX = 0;
      this.heldReadyArmZ = 0;
      return;
    }
    const profile = thirdPersonGripProfile(id, isTool);
    this.heldStyle = profile.style;
    this.heldOrder = profile.order ?? 'XYZ';
    this.heldReadyArmX = profile.readyArmX;
    this.heldReadyArmZ = profile.readyArmZ;
    const tag = this.heldIsBow ? 'bow' : this.heldIsStaff ? 'staff' : this.heldIsArrow ? 'arrow' : isTool ? 'grip' : 'item';
    const key = `${id}:${tag}:${profile.style}`;
    if (!this.heldCache.has(key)) {
      const source = this.heldIsArrow && ARROW_LOOKS[id] ? singleArrow(id, 0.1) : this.itemModels?.get(id);
      if (!source) {
        this.held.visible = false;
        this.staffAuraGroup.visible = false;
        return;
      }
      let geometry = toGeometry(source).clone();
      const cut = profile.style === 'bow' ? cutBowString(geometry) : null;
      if (cut) geometry = cut.body;
      if (id === 'dreadvault_crossbow') {
        // Upright voxel arbalest model: lay stock onto +x with bolt rail facing +y and prod across z.
        geometry.rotateX(-Math.PI / 2);
        geometry.rotateY(-Math.PI / 2);
      }
      geometry.computeBoundingBox();
      const bounds = geometry.boundingBox;
      const size = bounds.getSize(new THREE.Vector3());
      const centre = bounds.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = profile.targetSize / maxDim;
      const grip = profile.style === 'bow' ? bowGrip(geometry) : null;
      if (grip) {
        geometry.translate(-grip.x, -grip.y, -grip.z); // a bow is held by its grip, mid-stave
        if (cut) {
          const voxel = 0.1 * scale, top = cut.top.sub(grip).multiplyScalar(scale), bottom = cut.bottom.sub(grip).multiplyScalar(scale);
          // drawn, the nock comes back until the arrow's tip rests on the grip
          this.bowFits.set(key, { top, bottom, thickness: voxel * 0.5, nockY: voxel, drawLength: Math.max(0.05, BOW_STANCE.size * BOW_STANCE.arrow + top.x - voxel) });
        }
      } else if (this.heldIsBow) {
        geometry.translate(-centre.x, -centre.y, -centre.z); // gripped at its middle
      } else if (this.heldIsStaff) {
        // Gripped along the shaft/spine so the crystal orb or tome face displays cleanly ahead of the fist.
        geometry.translate(-centre.x, -(bounds.min.y + size.y * profile.gripFraction), -centre.z);
      } else if (this.heldIsArrow) {
        // Gripped by the shaft just ahead of the fletching so the arrowhead extends cleanly forward.
        geometry.translate(-centre.x, -(bounds.min.y + size.y * profile.gripFraction), -centre.z);
      } else if (isTool) {
        // A tool/weapon is gripped on its handle/shaft (centered on the lowest 12% pommel/butt).
        const pos = geometry.getAttribute('position');
        let hx = 0, hz = 0, n = 0;
        for (let i = 0; i < pos.count; i++) {
          if (pos.getY(i) > bounds.min.y + size.y * 0.12) continue;
          hx += pos.getX(i);
          hz += pos.getZ(i);
          n++;
        }
        geometry.translate(-hx / (n || 1), -(bounds.min.y + size.y * profile.gripFraction), -hz / (n || 1));
      } else {
        geometry.translate(-centre.x, -bounds.min.y, -centre.z);
      }
      geometry.scale(scale, scale, scale);
      geometry.computeBoundingBox();
      const tipY = profile.style === 'grimoire' ? geometry.boundingBox.max.y * 0.55 : geometry.boundingBox.max.y * 0.86;
      this.heldTipCache.set(key, tipY);
      this.heldCache.set(key, geometry);
    }
    this.held.geometry = this.heldCache.get(key);
    const fit = this.bowFits.get(key);
    if (fit) {
      this.bowString.fit(fit.top, fit.bottom, fit.thickness, fit.nockY, fit.drawLength);
      this.poseBowString(0);
    }
    this.heldBaseScale = profile.style === 'item' ? 0.55 : 1;
    this.held.scale.setScalar(this.heldBaseScale);
    if (profile.style === 'grimoire') this.floatGrimoire(id);
    this.held.position.set(...profile.pos);
    this.heldRestRot = [...profile.rot];
    this.held.rotation.order = this.heldOrder;
    this.held.rotation.set(...this.heldRestRot);
    if (this.staffAuraSpec) {
      const aura = this.staffAuraSpec;
      this.staffAuraGroup.position.set(0, this.heldTipCache.get(key) ?? 0.65, 0);
      this.staffAuraCore.material.color.setHex(aura.color);
      this.staffAuraHalo.material.color.setHex(aura.color);
      this.staffAuraRing.material.color.setHex(aura.accent);
      this.staffAuraRing.visible = profile.style !== 'grimoire'; // an orb in the hand, no halo ring
      setOrbSolid([this.staffAuraCore, this.staffAuraHalo, ...this.staffAuraMotes], profile.style === 'grimoire');
      this.staffAuraVoid.visible = !!aura.voidCore;
      this.staffAuraMotes.forEach((m, i) => { m.material.color.setHex(i % 2 ? aura.accent : aura.color); m.scale.setScalar(1); });
      this.updateEffectFx(0, this.effectTime);
    }
    if (profile.style === 'grimoire') this.staffAuraGroup.position.set(0, -0.66, 0.1);
  }

  // The book leaves the hand to float at the left shoulder; the hand keeps only the element's orb.
  floatGrimoire(id) {
    if (!this.grimoireCache.has(id)) {
      const geometry = toGeometry(this.itemModels.get(id)).clone();
      geometry.computeBoundingBox();
      const size = geometry.boundingBox.getSize(new THREE.Vector3()), centre = geometry.boundingBox.getCenter(new THREE.Vector3());
      geometry.translate(-centre.x, -centre.y, -centre.z);
      geometry.scale(...Array(3).fill(0.5 / (Math.max(size.x, size.y, size.z) || 1)));
      this.grimoireCache.set(id, geometry);
    }
    this.grimoireBook.geometry = this.grimoireCache.get(id);
    this.grimoireBook.visible = true;
    this.held.visible = false;
    this.grip.add(this.staffAuraGroup);
    this.staffAuraGroup.position.set(0, -0.66, 0.1);
  }

  /**
   * Advances third-person character animations for walking, armed ready stances, swings,
   * bow drawing, swimming (surface and submerged), gliding, soaring flight, mounting, and hurt flashes.
   *
   * How: Eases continuous posture blends (`swimBlend`, `submergedBlend`, `flyBlend`, `glideBlend`),
   * computes body pitch (`basePitch`) with vertical pivot compensation (`liftY`) so surface swimmers
   * stay afloat and flyers stay centered, applies armed ready-guard poise on land, forces full
   * swimming strokes whenever `swimming` is active, and pitches soaring flyers into a streamlined
   * leaning-forward flight posture with trailing legs, swept arms, banking turns, and 3D wing beats.
   * Why: Previously surface swimmers stood upright, submerged swimmer arms pointed downward, soaring
   * flyers air-walked vertically, and melee weapons hung stiffly inside the leg/torso.
   * Benefits: Natural combat silhouettes, unmistakable horizontal swimming posture in all water
   * depths, and dramatic leaning-forward aerial flight.
   *
   * @param {number} dt - Frame delta time in seconds.
   * @param {boolean} moving - Whether the character is actively translating horizontally.
   * @param {number} speed - Current movement speed in tiles/second.
   * @param {boolean} [swimming=false] - Whether the character is in deep swimmable water.
   * @param {number} [clock=0] - Elapsed world animation clock in seconds.
   * @param {boolean} [submerged=false] - Whether the character is diving beneath the water surface.
   * @returns {void}
   */
  update(dt, moving, speed, swimming = false, clock = 0, submerged = false, swordSwing = false) {
    const blendRate = Math.min(1, dt * 8);
    this.swimBlend = (this.swimBlend ?? 0) + ((swimming ? 1 : 0) - (this.swimBlend ?? 0)) * blendRate;
    this.submergedBlend = (this.submergedBlend ?? 0) + ((submerged ? 1 : 0) - (this.submergedBlend ?? 0)) * blendRate;
    this.flyBlend = (this.flyBlend ?? 0) + ((this.soaring ? 1 : 0) - (this.flyBlend ?? 0)) * blendRate;
    this.glideBlend = (this.glideBlend ?? 0) + ((this.gliding ? 1 : 0) - (this.glideBlend ?? 0)) * blendRate;
    // Only a surface swimmer lies flat and strokes. Below the surface the hero treads water upright
    // in a fighting stance, so weapons, bows and arts work as on land against sea creatures.
    const paddling = swimming && !submerged;
    this.prone = this.swimBlend * (1 - this.submergedBlend);
    // Poseidon's surf (this.surfing, set by main.js): laid out flat along the way it goes, like flight
    const surfing = swimming && !!this.surfing;
    this.surfBlend = (this.surfBlend ?? 0) + ((surfing ? 1 : 0) - (this.surfBlend ?? 0)) * blendRate;

    // a Double Burst (sonicBurstT, its seconds so far, set by main.js) squeezes the ring at the feet
    const burstT = this.heroDive ? null : this.sonicBurstT ?? null;
    this.burstSqueeze = (this.burstSqueeze ?? 0) + (burstSqueezeAt(burstT) - (this.burstSqueeze ?? 0)) * Math.min(1, dt * 14);
    this.moveAura(dt);
    this.movePresenceAura(dt);
    this.moveBurstRing(dt);
    this.phase = moving || swimming ? this.phase + dt * (swimming ? (moving ? 8.5 : 4.2) : speed * 2.4) : 0;
    const s = Math.sin(this.phase) * 0.7;

    let d = this.facing - this.group.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));

    const descending = !!(this.soarDropping || this.descending);
    const graceful = !!(this.soaring && this.gracefulDescending && !descending);
    const surfacePitch = moving ? 1.15 : 0.86, treadPitch = moving ? 0.2 : 0;
    const wadePitch = surfacePitch + (treadPitch - surfacePitch) * this.submergedBlend;
    const swimTargetPitch = wadePitch + (1.42 - wadePitch) * this.surfBlend;
    const flyTargetPitch = this.soarDive ? 2.45 : descending ? 0.2 : graceful ? 0.14 : this.sonicBoosting ? 1.32 : moving ? 1.14 : 0.42;
    const swimPitch = swimTargetPitch * this.swimBlend;
    const flyPitch = flyTargetPitch * this.flyBlend;
    const glidePitch = 0.28 * this.glideBlend;
    const dropPitch = !this.soaring && descending ? 0.18 : 0;
    const basePitch = swimPitch + flyPitch + glidePitch + dropPitch;

    let liftY = 0;
    if (this.swimBlend > 0.001) {
      liftY += (1 - Math.cos(swimPitch)) * (submerged ? 0.5 : 0.72);
    }
    if (this.flyBlend > 0.001) {
      liftY += (1 - Math.cos(flyPitch)) * 0.56;
      if (!moving) liftY += Math.sin(clock * 2.6) * 0.06 * this.flyBlend;
    }

    let frameYaw = 0;
    let frameRoll = 0;
    if (this.surfBlend > 0.001) {
      frameRoll = Math.max(-0.32, Math.min(0.32, -d * 0.4)) * this.surfBlend; // banks into a turn
    }
    if (this.flyBlend > 0.001) {
      frameRoll = Math.max(-0.28, Math.min(0.28, -d * 0.35)) * this.flyBlend * (moving ? 1 : 0.3);
    }

    // Wings bloom open as flight begins and fold away on landing (spreadWings), beat in 3D while soaring,
    // flare upward into a V during drop-slam or glide wide on graceful descent. A Double Burst draws them
    // in tight as its first shockwave goes off, then flings them wide open as the second kicks.
    const charging = burstT !== null && burstT < SONIC_BURST.gap;
    const surge = burstT === null ? 0 : sonicBurstEnvelope(burstT);
    // Sovereign form floats on violet wings spread wide (see the float below)
    if (!!this.sovereign !== !!this.wasSovereign) {
      this.wasSovereign = !!this.sovereign;
      this.setWings(this.sovereign ? SOVEREIGN_WINGS : this.wingColour, { keep: true });
    }
    const wingGoal = !this.soaring ? (this.sovereign && !swimming ? 1.05 : 0) : charging ? 0.5 : burstT !== null ? 1 + 0.2 * surge : this.soarLaunching ? 1.1 : 1;
    const wingRate = charging ? 18 : burstT !== null ? 10 : this.soaring ? 5 : 7;
    this.wingOpen += (wingGoal - this.wingOpen) * Math.min(1, dt * wingRate);
    this.wings.visible = this.wingOpen > 0.04;
    if (this.wings.visible) {
      this.spreadWings(this.wingOpen);
      this.wingBeat = (this.wingBeat ?? 0) + dt * (this.soarLaunching ? 18 : descending ? 12 : graceful ? 4.4 : this.sonicBoosting ? 14 : moving ? 7.5 : 3.8);
      const flap = Math.sin(this.wingBeat) * Math.min(1, this.wingOpen); // folded wings hardly beat
      for (const hinge of this.wings.children) {
        if (descending) {
          hinge.rotation.y = hinge.userData.side * (0.58 + flap * 0.08);
          hinge.rotation.z = hinge.userData.side * (0.48 + flap * 0.06);
        } else if (graceful) {
          hinge.rotation.y = hinge.userData.side * (0.52 + flap * 0.14);
          hinge.rotation.z = hinge.userData.side * (0.22 + flap * 0.08);
        } else if (burstT !== null) {
          // tucked back for the first shockwave, flung wide for the second, swept back again as it fades
          hinge.rotation.y = hinge.userData.side * ((charging ? 1 : 0.25 + 0.3 * (1 - surge)) + flap * 0.18);
          hinge.rotation.z = hinge.userData.side * ((charging ? 0.5 : 0.08 - 0.12 * surge) + flap * 0.16);
        } else {
          hinge.rotation.y = hinge.userData.side * ((this.sonicBoosting ? 0.55 : 0.35) + flap * 0.35);
          hinge.rotation.z = hinge.userData.side * (0.08 + flap * 0.24);
        }
      }
      this.moveGusts(dt, !this.sonicBoosting ? (descending ? 0.3 : 0) : 0.4 + 0.6 * surge);
    }
    this.wing.visible = !!this.gliding;

    this.swing = Math.max(0, this.swing - dt * 4);
    const swinging = !swordSwing && this.swing > 0;
    const swingProgress = 1 - this.swing;
    const castArc = swinging ? Math.sin(this.swing * Math.PI) : 0;

    // Default land pose: natural gait, or poised combat-ready guard when holding a weapon/tool.
    const armed = !!(this.heldId && this.heldKind && !this.eating);
    const breath = moving ? 0 : Math.sin(clock * 2.3) * 0.025;
    this.legL.rotation.set(s, 0, 0);
    this.legR.rotation.set(-s, 0, 0);
    if (armed && this.heldStyle === 'bow') {
      // the bow carried in the right hand, the left swinging free; a rig with no elbows (crowds)
      // lifts the whole arm instead, to keep the lower tip off the ground
      const lift = this.dress ? 0 : BOW_STANCE.carry.elbow * 0.5;
      this.armR.rotation.set(this.heldReadyArmX - lift + s * 0.34 + breath, 0, this.heldReadyArmZ);
      this.armL.rotation.set(moving ? -s * 0.85 : -0.16 - breath, 0, -0.07);
    } else if (armed) {
      this.armL.rotation.set(moving ? -s * 0.85 : -0.16 - breath, 0, -0.07);
      this.armR.rotation.set(this.heldReadyArmX + s * 0.34 + breath, 0, this.heldReadyArmZ);
    } else {
      this.armL.rotation.set(-s, 0, 0);
      this.armR.rotation.set(s, 0, 0);
    }

    // Soaring flight & descending poses: superhero drop-slam stance or serene angel float-down on graceful descent.
    if (this.soarLaunching && this.soaring && !swimming && !this.gliding) {
      const beat = Math.sin(clock * 24) * 0.12;
      this.legL.rotation.set(-0.75 + beat, 0, -0.12);
      this.legR.rotation.set(-0.95 - beat, 0, 0.12);
      this.armL.rotation.set(-0.95 - beat, 0, -0.52);
      if (!swinging) this.armR.rotation.set(armed ? -0.8 + beat : -0.95 + beat, 0, armed ? 0.48 : 0.52);
    } else if (descending && !swimming && !this.gliding) {
      const brace = Math.sin(clock * 14) * 0.04;
      this.legL.rotation.set(-0.62 + brace, 0, -0.08); // left knee raised for three-point landing
      this.legR.rotation.set(0.28 - brace, 0, 0.08);   // right leg extended down cleanly
      this.armL.rotation.set(0.42 + brace, 0, -0.78);  // left arm braced outward
      if (!swinging) {
        this.armR.rotation.set(armed ? -0.65 : -0.85, 0, 0.52); // right arm cocked ready for impact slam
      }
    } else if (graceful && !swimming && !this.gliding) {
      const sway = Math.sin(clock * 3.2) * 0.05;
      this.legL.rotation.set(0.14 + sway, 0, -0.04);
      this.legR.rotation.set(0.24 - sway, 0, 0.04);
      this.armL.rotation.set(-0.08 + sway, 0, -0.44);
      if (!swinging) {
        this.armR.rotation.set(armed ? -0.18 : -0.08 - sway, 0, armed ? 0.32 : 0.44);
      }
    } else if (this.soaring) {
      const trail = moving ? 0.24 : 0.36;
      const flutter = Math.sin(clock * (moving ? 5.2 : 2.6)) * (moving ? 0.06 : 0.04);
      this.legL.rotation.set(trail + flutter, 0, -0.04);
      this.legR.rotation.set(trail + 0.1 - flutter, 0, 0.04);
      this.armL.rotation.set(moving ? 0.58 : 0.28, 0, -(moving ? 0.26 : 0.18));
      if (!swinging) {
        if (armed) this.armR.rotation.set(moving ? -0.15 : -0.22, 0, moving ? 0.28 : 0.18);
        else this.armR.rotation.set(moving ? 0.58 : 0.28, 0, moving ? 0.26 : 0.18);
      }
    }

    // Gliding: arms raised overhead gripping the glider bar, legs trailing gently.
    if (this.gliding) {
      this.armL.rotation.set(-3, 0, -0.08);
      if (!swinging) this.armR.rotation.set(-3, 0, 0.08);
      this.legL.rotation.set(0.25, 0, 0);
      this.legR.rotation.set(0.32, 0, 0);
    }

    // Surface swimming enforces true swimming position (forward-reaching strokes & flutter kicks),
    // even while carrying a weapon. Under the surface: upright treading, guard kept up.
    if (swimming && !paddling) {
      const tread = Math.sin(clock * 3.1) * (moving ? 0.34 : 0.2);
      this.legL.rotation.set(0.1 + tread, 0, -0.1);
      this.legR.rotation.set(0.1 - tread, 0, 0.1);
      if (!armed) {
        const scull = Math.sin(clock * 3.1) * 0.12;
        this.armL.rotation.set(-0.35 + scull, 0, -0.55);
        if (!swinging) this.armR.rotation.set(-0.35 - scull, 0, 0.55);
      }
      liftY += Math.sin(clock * 1.8) * 0.05;
    } else if (swimming) {
      const activeTilt = Math.max(swimPitch, 0.86);
      const armReach = -1.35 - activeTilt * 0.95;
      const stroke = Math.sin(this.phase);
      const amp = moving ? 0.58 : 0.28;
      const kick = Math.sin(this.phase * 1.4) * (moving ? 0.44 : 0.22);
      this.armL.rotation.set(armReach + stroke * amp, 0, -0.24 - Math.max(0, -stroke) * 0.18);
      if (!swinging) this.armR.rotation.set(armReach - stroke * amp, 0, 0.24 + Math.max(0, stroke) * 0.18);
      this.legL.rotation.set(0.24 + kick, 0, -0.04);
      this.legR.rotation.set(0.24 - kick, 0, 0.04);
      if (!submerged) liftY += Math.sin(clock * 2.6) * 0.04;
    }
    // Surfing: streamlined like a diving bird, the free hand swept out ahead and the weapon hand
    // (or both hands, when empty) laid back along the side, ready to strike as it passes.
    if (surfing) {
      const glide = Math.sin(clock * 5.5) * 0.06;
      this.armL.rotation.set(-2.95 + glide, 0, -0.14);
      if (!swinging) this.armR.rotation.set(armed ? 0.45 : -2.95 - glide, 0, armed ? 0.22 : 0.14);
    }
    this.poseTail(swimming && !!this.mermaid, surfing, moving, clock);

    // Astride a mount: seated in the saddle with legs round its barrel and hands on the reins.
    if (this.seated) {
      this.legL.rotation.set(-0.35, 0, -0.5);
      this.legR.rotation.set(-0.35, 0, 0.5);
      this.armL.rotation.x = -0.55;
      if (!swinging && !armed) this.armR.rotation.x = -0.55;
      liftY -= 0.5 * this.frame.scale.y;
    }

    // Active swing / cast / recoil animation (overrides right arm during the strike window).
    const aiming = this.draw > 0 && !this.gliding && !paddling;
    let swingFollow = 0;
    if (swinging && !aiming && !this.eating) {
      if (this.heldIsStaff) {
        this.armR.rotation.set(-1.5 * castArc, 0, 0.06);
        if (!paddling && !this.gliding) this.armL.rotation.x = Math.min(this.armL.rotation.x, -0.45 * castArc);
      } else if (this.heldStyle === 'crossbow') {
        this.armR.rotation.set(-1.42 - 0.24 * castArc, 0, 0.08);
      } else {
        const restX = armed ? this.heldReadyArmX : 0;
        const restZ = armed ? this.heldReadyArmZ : 0;
        if (swingProgress < 0.22) {
          const u = swingProgress / 0.22;
          this.armR.rotation.set(restX + (-2.05 - restX) * u, 0, restZ + (0.42 - restZ) * u);
          frameYaw = -0.18 * u;
        } else if (swingProgress < 0.65) {
          const u = (swingProgress - 0.22) / 0.43;
          this.armR.rotation.set(-2.05 + 1.83 * u, 0, 0.42 - 0.74 * u);
          frameYaw = -0.18 + 0.42 * u;
          swingFollow = Math.sin(u * Math.PI) * 0.42;
        } else {
          const u = (swingProgress - 0.65) / 0.35;
          this.armR.rotation.set(-0.22 + (restX + 0.22) * u, 0, -0.32 + (restZ + 0.32) * u);
          frameYaw = 0.24 * (1 - u);
        }
      }
    }

    // Drawing a bow: bow arm levels forward with a natural slight cant and draw hand pulls back to the cheek.
    if (aiming) {
      const k = this.draw, tremble = k >= 1 ? Math.sin(clock * 41) * 0.012 : 0;
      if (this.heldStyle === 'bow') {
        // side-on to the target: the bow arm straight out at it, the draw elbow up level with the
        // shoulder and the hand back at the cheek (poseBow turns the bow itself)
        const { turn, reach, drawArm } = BOW_STANCE.aim;
        frameYaw = turn;
        this.armR.rotation.set(-Math.PI / 2 + tremble, 0, turn + reach);
        this.armL.rotation.set(drawArm[0] + tremble, drawArm[1], drawArm[2]);
      } else {
        this.armR.rotation.set(-1.5 - k * 0.12 + tremble, 0.08, 0.1); // bow arm out with hand canted
        this.armL.rotation.x = -1.3 - k * 0.55 + tremble; // draw hand up to the cheek
        this.armL.rotation.z = 0.65 * k; // and tucked in toward the face
        // Cancel armR's forward pitch and rotate +x to +z so the crossbow aims straight ahead.
        this.held.rotation.order = 'XYZ';
        this.held.rotation.set(-this.armR.rotation.x, -Math.PI / 2, 0);
      }
    } else if (!this.eating) {
      const [rx, ry, rz] = this.heldRestRot;
      const castTilt = this.heldIsStaff ? castArc * 0.45 : swingFollow;
      const swimTuck = paddling && this.heldKind && !this.heldIsBow ? (this.heldIsStaff ? 0.15 : -0.35) : 0;
      const flySweep = this.soaring && moving && this.heldKind && !this.heldIsBow ? (this.heldIsStaff ? 0.22 : -0.55) : 0;
      this.held.rotation.order = this.heldOrder ?? 'XYZ';
      this.held.rotation.set(rx + castTilt + swimTuck + flySweep, ry, rz + (paddling && this.heldKind ? 0.12 : 0));
    }

    let bladePitch = 0;
    if (this.bladeArt && !paddling) {
      const pose = this.poseBladeArt(this.bladeArt, clock);
      liftY += pose.lift;
      frameYaw = pose.yaw;
      bladePitch = pose.pitch;
    } else if (this.meteorCast && !paddling) {
      const pose = this.poseMeteorCast(this.meteorCast, clock);
      liftY += pose.lift;
      frameYaw = pose.yaw;
      bladePitch = pose.pitch;
    } else if (this.spin && !paddling) {
      // Blossom sword spin (references/poses.md pose 7): the sword arm straight out from the side, the
      // other flung back, legs wide, and the whole body turning twice round
      this.spin.t += dt;
      const k = Math.min(1, this.spin.t / this.spin.time), open = Math.min(1, this.spin.t / 0.08, (1 - k) / 0.12 + 0.02);
      this.armR.rotation.set(-0.15 * open, 0, 1.48 * open);
      this.armL.rotation.set(0.35 * open, 0, -0.95 * open);
      this.legL.rotation.set(-0.2 * open, 0, -0.38 * open);
      this.legR.rotation.set(0.25 * open, 0, 0.38 * open);
      frameYaw = -Math.PI * 4 * (1 - (1 - k) ** 2);
      frameRoll = 0.12 * open;
      liftY -= 0.08 * open;
      if (k >= 1) this.spin = null;
    } else if (this.rite && !paddling) {
      const pose = this.poseRite(this.rite, clock);
      liftY += pose.lift;
      frameYaw = pose.yaw;
      bladePitch = pose.pitch;
    } else if (this.meteorSplit) {
      this.meteorSplit = false;
      this.joinJoints();
    }
    // Heaven cleave grows the sword in hand as it rises (poseRite); back to its size once the blow is over
    if (this.riteGrown && this.rite?.kind !== 'cleave') {
      this.riteGrown = false;
      this.held.scale.setScalar(this.heldBaseScale ?? 1);
    }
    this.glowEyes(this.meteorCast?.star && !paddling ? (this.meteorCast.phase === 'descend' ? 1 - this.meteorCast.t / 0.9 : Math.min(1, this.meteorCast.t / 0.3)) : 0, clock);
    const heroPose = this.poseHeroDive(dt, clock);
    if (heroPose) {
      frameYaw = heroPose.yaw;
      frameRoll = heroPose.roll;
      this.wings.visible = false; // the giant pose reads cleaner without the light-wings
    }

    // Special poses own their hinges. Ordinary movement bends the recovering leg
    // as it passes under the hips and extends the forearm through a sword swing.
    let stance = null; // a rig with a waist (stance.js) stands and runs on bent joints
    if (this.dress && !heroPose && !(this.meteorCast && !paddling)) {
      const grounded = !swimming && !this.soaring && !this.gliding && !this.seated && !this.eating && !this.bladeArt;
      const slash = swinging && !aiming && ['sword', 'greatsword', 'dagger'].includes(this.heldStyle);
      const bowCarry = grounded && this.heldStyle === 'bow' && !aiming ? BOW_STANCE.carry.elbow : 0;
      const bowDraw = grounded && this.heldStyle === 'bow' && aiming ? BOW_STANCE.aim.drawElbow : 0;
      const posed = !!this.hips && grounded && !descending && !this.rite && !this.spin && !this.sovereign;
      if (posed) stance = { moving, speed, s, armed, aiming, swinging, style: this.heldStyle, yielding: !!swordSwing };
      if (grounded && (moving || slash || bowCarry || bowDraw || posed)) {
        const stride = moving ? Math.min(1, speed / 7) : 0;
        const recovery = Math.cos(this.phase);
        const kneeL = stride * Math.max(0, -recovery);
        const kneeR = stride * Math.max(0, recovery);
        this.legL.rotation.x -= kneeL * 0.5;
        this.legR.rotation.x -= kneeR * 0.5;
        const pump = !aiming && !swinging ? stride : 0;
        const windup = slash ? Math.max(0, Math.min(swingProgress / .22, (.65 - swingProgress) / .43)) : 0;
        this.armR.rotation.x += windup * .42;
        // a bow is carried on a bent right arm and drawn by the left; nothing else bends an archer's elbows
        const bow = this.heldStyle === 'bow';
        this.bendJoints({
          kneeL, kneeR,
          elbowL: bow ? bowDraw : pump * (.45 + .22 * s) + windup * .35,
          elbowR: bow ? bowCarry : armed ? windup * .85 : pump * (.45 - .22 * s),
        });
      } else if (swordSwing) {
        this.bendJoints({});
      } else this.joinJoints();
    }
    const waist = this.hips ? poseStance(this, dt, stance) : null;
    if (waist) {
      liftY -= waist.drop;
      // a blow turns the body at the waist, so the feet stay where they are
      if (stance && swinging && !aiming && this.heldStyle !== 'bow') {
        waist.yaw += frameYaw;
        frameYaw = 0;
      }
    }

    // Sovereign form: floating on spread wings, the legs hang loose, one knee a little forward, and the
    // body bobs slowly (the key art's ascend, references/poses.md pose 2), instead of a stride
    if (this.sovereign && !this.rite && !this.bladeArt && !this.meteorCast && !swimming && !this.soaring && !heroPose) {
      const sway = Math.sin(clock * 1.3 * Math.PI * 2);
      this.legL.rotation.set(-0.15 + sway * 0.04 + (moving ? 0.25 : 0), 0, -0.06);
      this.legR.rotation.set(0.22 - sway * 0.04 + (moving ? 0.3 : 0), 0, 0.06);
      liftY += sway * 0.05;
    }

    const freeArms = !heroPose && !this.bladeArt && !this.meteorCast && !this.spin && !this.rite && !this.eating;
    const carrying = !swimming && !this.soaring && !this.gliding && !this.seated && !paddling;
    if (this.heldStyle === 'bow' && this.held.visible && freeArms && (aiming || carrying)) this.poseBow(aiming, frameYaw);
    this.poseBowString(dt);

    this.group.position.y += liftY;
    this.frame.rotation.set(0, frameYaw, frameRoll);
    if (waist) poseWaist(this, waist.yaw, waist.pitch, aiming && this.heldStyle === 'bow' ? frameYaw : 0);
    if (!(this.hurt > 0) && !(this.eating > 0)) this.group.rotation.x = heroPose ? heroPose.pitch : (this.bladeArt || this.meteorCast || this.rite) && !paddling ? bladePitch : basePitch;

    this.waterFx = null;
    if (this.eating > 0) {
      this.eating = Math.max(0, this.eating - dt);
      const t = 1 - this.eating / (this.eatSpan ?? EAT_TIME); // 0 -> 1 over the animation
      const lift = Math.min(1, t / 0.18) * Math.min(1, (1 - t) / 0.12); // raise, hold, lower
      const bite = Math.sin(t * Math.PI * 2 * EAT_BITES); // chomps / gulps while held up
      if (this.consume === 'pour' || this.consume === 'fill-can' || this.consume === 'fill-flask') this.poseWaterWork(t, lift);
      else if (this.consume === 'pond') {
        // kneel forward over the water and scoop it up with both hands
        this.group.rotation.x = 0.75 * lift;
        this.group.position.y -= 0.22 * lift;
        this.armR.rotation.x = this.armL.rotation.x = -1.3 * lift + bite * 0.25 * lift;
        this.armR.rotation.z = -0.3 * lift;
        this.armL.rotation.z = 0.3 * lift;
        this.legL.rotation.x = this.legR.rotation.x = -0.6 * lift;
      } else {
        this.armR.rotation.x = -1.95 * lift + bite * 0.12 * lift;
        this.armR.rotation.z = -0.55 * lift; // swing the hand in toward the mouth
        this.held.position.set(0.02, -0.5, 0.1);
        if (this.consume === 'flask') {
          // tip the flask up and lean the head back a little
          this.held.rotation.z = 1.9 * lift;
          this.group.rotation.x = -0.18 * lift;
        } else {
          this.held.scale.setScalar(0.65 * (1 - 0.75 * t)); // the food gets smaller with every bite
          this.group.position.y += Math.max(0, bite) * 0.03 * lift; // little chewing bob
        }
      }
      if (this.eating === 0) {
        this.held.visible = false;
        this.held.rotation.z = 0;
        this.group.rotation.x = basePitch;
        this.armL.rotation.z = 0;
      }
    }
    if (this.hurt > 0 || this.wasHurt) {
      this.hurt = Math.max(0, this.hurt - dt * 2.6);
      const k = Math.min(1, this.hurt * 1.6);
      for (const o of this.tinted) {
        o.material.color.copy(o.userData.base).lerp(HURT_RED, k);
        o.material.emissive.copy(HURT_GLOW).multiplyScalar(k);
      }
      // squash and tip back relative to current swim/flight pitch, then spring up again
      const flinch = Math.sin(Math.min(1, this.hurt) * Math.PI);
      this.group.scale.set(1 + flinch * 0.12, 1 - flinch * 0.14, 1 + flinch * 0.12);
      this.group.rotation.x = basePitch - flinch * 0.25;
      this.wasHurt = this.hurt > 0;
    }
    if (this.heldPop > 0) {
      this.heldPop = Math.max(0, this.heldPop - dt * 5);
      const k = 1 - this.heldPop;
      if (!this.eating) this.held.scale.setScalar((this.heldBaseScale ?? 1) * (0.25 + 0.75 * k * (2 - k)));
      if (!(this.draw > 0) && !(this.swing > 0)) this.armR.rotation.x += 0.7 * Math.sin(this.heldPop * Math.PI); // the arm dips to take it
    }
    // Turn smoothly toward the facing angle and animate active clothing/enchantment visuals.
    this.updateEffectFx(dt, clock);
    this.group.rotation.y += d * Math.min(1, dt * 14);
    this.coatArmament(!!this.armament, clock);
    if (this.ironSkin) {
      updateHoverMarker(this.ironMarker, this.frame, 0.09);
      this.ironMarker.visible = true;
      this.ironMarker.userData.material.opacity = 0.65 + 0.25 * Math.sin(clock * 5);
    } else this.ironMarker.visible = false;
  }
}

// The mark over an Elder or a guild master: '!' when they have something to give (a story not yet
// taken; the guild's work), '?' when something is ready for them, '' while a story is under way.
export function questMark(game, v) {
  if (v.role === 'wanderer') return game.story.mark();
  const qs = game.quests;
  if (v.role === 'elder') {
    const q = qs.active.get('chain:' + v.id);
    return !q ? '!' : q.type === 'fetch' && qs.ready(q) ? '?' : '';
  }
  const trial = game.guild.trial;
  return (trial && qs.ready(trial)) || qs.list.some((q) => q.guild && !q.trial && qs.ready(q)) ? '?' : '!';
}

// A gold '!' or '?' drawn once onto a little canvas, for the sprite that floats over a quest giver.
const MARKS = {};
function markMaterial(text) {
  if (MARKS[text]) return MARKS[text];
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.font = '900 54px Nunito, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineWidth = 8;
  x.strokeStyle = text === '⚔' ? '#2c080a' : text === '⚖' ? '#0b2b33' : '#3b2a12';
  x.strokeText(text, 32, 34);
  x.fillStyle = text === '?' ? '#8be06a' : text === '⚔' ? '#ff3b3b' : text === '⚖' ? '#5ce1e6' : '#f2c94c';
  x.fillText(text, 32, 34);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return (MARKS[text] = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
}

// Villagers: one figure per entry in game.villagers.list, built like the player in that villager's own colours.
const FIGURE_REACH = 110; // tiles: villagers further from the player than this are not drawn
const MAKE_MS = 4; // ms a frame spent making the figures of villagers come into reach (see VillagerFigures)
// Past SHADOW_REACH a figure casts no shadow (the sun's shadow reaches about 36 tiles round the
// player, and each figure is a dozen and more parts, every one drawn again for it). A crowded town was
// most of its draws in villagers and their shadows.
const SHADOW_REACH = 34;
// Past FAR_FIGURE a figure is drawn as one merged mesh of its parts, as they stood when it was merged:
// one draw instead of fifteen or more. Hiding a city's 34 figures took its frame from 15 to 9 ms.
const FAR_FIGURE = 26;
const farFigureMat = new THREE.MeshLambertMaterial({ vertexColors: true });
// a stand-in with painted parts is drawn with their texture (one material a texture, shared by all figures)
const farPaintMats = new WeakMap();
const farPaintMat = (map) => {
  if (!farPaintMats.has(map)) farPaintMats.set(map, new THREE.MeshLambertMaterial({ vertexColors: true, map, alphaTest: 0.5, side: THREE.DoubleSide }));
  return farPaintMats.get(map);
};
const _inv = new THREE.Matrix4(), _m = new THREE.Matrix4(), _c = new THREE.Color();

// One geometry of every solid part of a figure, in the figure's own space, each in its colour.
function mergeFigure(group) {
  group.updateMatrixWorld(true);
  _inv.copy(group.matrixWorld).invert();
  const parts = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.userData.farFigure) return;
    for (let p = o; p && p !== group; p = p.parent) if (!p.visible) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!mat || mat.transparent || !o.geometry?.attributes?.position) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(_m.multiplyMatrices(_inv, o.matrixWorld));
    if (!g.attributes.normal) g.computeVertexNormals();
    _c.copy(mat.color ?? _c.setRGB(1, 1, 1));
    const n = g.attributes.position.count, col = new Float32Array(n * 3), vc = mat.vertexColors ? g.attributes.color : null;
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r * (vc ? vc.getX(i) : 1);
      col[i * 3 + 1] = _c.g * (vc ? vc.getY(i) : 1);
      col[i * 3 + 2] = _c.b * (vc ? vc.getZ(i) : 1);
    }
    const tex = mat.map?.isDataTexture && g.attributes.uv ? mat.map : null;
    parts.push({ pos: g.attributes.position.array, norm: g.attributes.normal.array, col, tex, uv: tex ? g.attributes.uv.array : null });
    if (g !== o.geometry) g.dispose();
  });
  // painted parts go by their texture; plain parts ride with the first texture that has a white pixel
  const host = parts.find((p) => p.tex?.userData.white)?.tex ?? null;
  const home = (p) => p.tex ?? host;
  const order = [...new Set(parts.map(home))];
  parts.sort((a, b) => order.indexOf(home(a)) - order.indexOf(home(b)));
  const total = parts.reduce((t, p) => t + p.pos.length, 0);
  const pos = new Float32Array(total), norm = new Float32Array(total), col = new Float32Array(total);
  const uv = host || order.some(Boolean) ? new Float32Array(total / 3 * 2) : null;
  const g = new THREE.BufferGeometry();
  let at = 0;
  for (const tex of order) {
    const from = at;
    for (const p of parts) {
      if (home(p) !== tex) continue;
      pos.set(p.pos, at);
      norm.set(p.norm, at);
      col.set(p.col, at);
      if (p.uv) uv.set(p.uv, at / 3 * 2);
      else if (tex) for (let i = at / 3; i < (at + p.pos.length) / 3; i++) uv.set(tex.userData.white, i * 2);
      at += p.pos.length;
    }
    g.addGroup(from / 3, (at - from) / 3, order.indexOf(tex));
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // what to draw it with: one material for each of its textures
  g.userData.materials = order.some(Boolean) ? order.map((tex) => (tex ? farPaintMat(tex) : farFigureMat)) : farFigureMat;
  if (!Array.isArray(g.userData.materials)) g.clearGroups();
  g.computeBoundingSphere();
  return g;
}

// Show a figure whole (near) or as its merged stand-in (far). Near, the merged mesh still casts the
// figure's shadow (drawn into the shadow only), so the shadow is one draw and not fifteen; its limbs
// keep the pose they had when merged, which at a villager's size goes unnoticed. `look` names what it
// wears and carries, so it is merged again when that changes.
const shadowOnlyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
function farFigure(model, far, look) {
  if (!model.farMesh || model.farLook !== look) {
    if (!model.farMesh) {
      model.farMesh = new THREE.Mesh(new THREE.BufferGeometry(), farFigureMat);
      model.farMesh.userData.farFigure = true;
      model.group.add(model.farMesh);
    }
    if (model.farHidden) for (const c of model.farHidden) c.visible = true; // merged from the parts on show
    model.farHidden = null;
    model.farMesh.geometry.dispose();
    model.farMesh.geometry = mergeFigure(model.group);
    model.farLook = look;
  }
  if (far && !model.farHidden) {
    model.farHidden = model.group.children.filter((c) => c !== model.farMesh && c.visible && !c.isSprite);
    for (const c of model.farHidden) c.visible = false;
  } else if (!far && model.farHidden) {
    for (const c of model.farHidden) c.visible = true;
    model.farHidden = null;
  }
  model.farMesh.material = far ? model.farMesh.geometry.userData.materials ?? farFigureMat : shadowOnlyMat;
  model.farMesh.visible = true;
}
// Turn a figure's shadows off, remembering which parts cast one, or back on as they were.
const shadeFigure = (model, on) => {
  if (on === !model.unshaded) return;
  if (on) {
    for (const m of model.unshaded) m.castShadow = true;
    model.unshaded = null;
  } else {
    model.unshaded = [];
    model.group.traverse((o) => {
      if (o.castShadow) {
        o.castShadow = false;
        model.unshaded.push(o);
      }
    });
  }
};
// The armour that guards of every rank and the wardens wear (crafted-armour.js NPC_LOOKS), made
// ahead: the first figure to wear a set once spent ~60 ms making it. -> one step per piece, for
// main.js to run in idle time.
export function npcArmourWarmups() {
  const steps = [];
  for (const key of Object.keys(NPC_LOOKS)) {
    for (const id of npcArmourIds(key)) {
      if (!id) continue;
      steps.push(() => {
        const worn = wornArmourParts(id);
        for (const fit of worn ? WORN_FIT[worn.end] : []) {
          if (!worn.parts[fit.model]) continue;
          if (HERO_FIGURE.painted) wornPaintGeometry(id, fit.model, fit);
          else wornPartGeometry(id, worn.parts[fit.model], fit);
        }
      });
    }
  }
  return steps;
}

export class VillagerFigures {
  constructor(scene, game, itemModels = null) {
    this.scene = scene;
    this.game = game;
    this.itemModels = itemModels;
    this.shown = new Map(); // villager id -> PlayerModel
    this.skins = true; // near figures drawn as one skinned mesh each; off with ?noskin on the dev server
  }

  // Float a '!' or '?' over a figure (bobbing gently), or take it away for ''.
  mark(model, text) {
    if (!model.markSprite) {
      model.markSprite = new THREE.Sprite(markMaterial('!'));
      model.markSprite.scale.set(0.7, 0.7, 1);
      model.markSprite.renderOrder = 7;
      model.group.add(model.markSprite);
    }
    const s = model.markSprite;
    s.visible = !!text;
    if (!text) return;
    if (s.material !== markMaterial(text)) s.material = markMaterial(text);
    s.position.y = 2.35 + Math.sin(performance.now() / 300) * 0.08;
  }

  // A figure for one villager: their look, and a guard's or warden's armour and arms.
  make(v) {
    const model = new PlayerModel(v.look, this.itemModels, false);
    if (v.guard) {
      // a guard wears armour of their rank and carries its sword; an archer on the walls, a longbow
      model.setArmor(RANK_ARMOR[v.rank] ?? RANK_ARMOR.soldier);
      // over it, crafted armour of that rank (crafted-armour.js); the king's is royal, with a crown
      model.setWornArmour(npcArmourIds(NPC_LOOKS[v.rank] ? v.rank : 'soldier'));
      if (this.itemModels) model.setHeld(v.archer ? 'longbow' : RANKS[v.rank]?.weapon ?? 'iron_sword', v.archer ? 'bow' : true);
    } else if (v.role === 'exile_warden') {
      // Gilded teal-and-gold Sanctuary Gate Wardens of the Great Exile Pardon City of Velaris
      model.setArmor([0x2b6e7f, 0x26586c, 0x1b3746, 0x1b3f52, 0x2d687b, 0x1f3f4f, 0xf2c94c]);
      model.setWornArmour(npcArmourIds('warden'));
      if (this.itemModels) {
        const polearm = this.itemModels.get('s_halberd') ? 's_halberd' : 'iron_sword';
        model.setHeld(polearm, true);
      }
    }
    model.group.rotation.y = v.dir;
    this.scene.add(model.group);
    this.shown.set(v.id, model);
    return model;
  }

  update(dt) {
    const g = this.game, p = g.player, alive = new Set();
    // Figures are made only for villagers near enough to be drawn, nearest first, and only for
    // MAKE_MS a frame (at least one): arriving in a city once made all of its folk in one frame,
    // ~300 ms. Those still waiting are simply not drawn yet.
    const waiting = [];
    for (const v of g.villagers.list) {
      alive.add(v.id);
      const far = Math.hypot(v.x - p.x, v.z - p.z);
      if (!this.shown.has(v.id) && far < FIGURE_REACH) waiting.push([far, v]);
    }
    if (waiting.length) {
      waiting.sort((a, b) => a[0] - b[0]);
      const start = performance.now();
      for (const [, v] of waiting) {
        this.make(v);
        if (performance.now() - start >= MAKE_MS) break;
      }
    }
    for (const v of g.villagers.list) {
      const model = this.shown.get(v.id);
      if (!model) continue;
      // a castle's garrison is large: those far off are not drawn until you come nearer
      const far = Math.hypot(v.x - p.x, v.z - p.z);
      model.group.visible = far < FIGURE_REACH;
      if (!model.group.visible) {
        if (model.skin?.mesh) model.skin.mesh.visible = false;
        continue;
      }
      const distant = far > FAR_FIGURE;
      model.group.position.set(v.x, v.y ?? g.ground(v.x, v.z), v.z);
      model.facing = v.dir;
      if (v.archer) model.setDraw(v.draw);
      // a villager at their trade carries its tool: a hoe, an axe, a hammer, a bow (Wardens keep their ceremonial halberd)
      if (!v.guard && v.role !== 'exile_warden' && this.itemModels) {
        const tool = v.tool && this.itemModels.get(v.tool) ? v.tool : null;
        model.setHeld(tool, tool === 'hunting_bow' ? 'bow' : true);
      }
      // after what it carries is settled, so the stand-in is merged with it
      farFigure(model, distant, (v.tool ?? '') + '|' + (v.guard ? v.rank : '') + '|' + (v.archer ? v.draw > 0 : ''));
      shadeFigure(model, false); // the parts cast none: the merged mesh or the skin casts the figure's shadow
      model.farMesh.castShadow = far < SHADOW_REACH;
      if (v.swing > 0.25 && model.swing <= 0) model.startSwing();
      // the stand-in does not move its limbs: it only turns the way the villager faces
      if (distant) model.group.rotation.y = v.dir;
      else model.update(dt, v.moving, v.guard && v.moving ? 3.2 : 2);
      // near, the figure is one skinned mesh (render/figure-skin.js), drawn pose for pose, and its
      // shadow moves with it; the merged stand-in is only for far off
      if (this.skins && !distant) {
        (model.skin ??= new FigureSkin(this.scene, model)).sync();
        if (model.skin.mesh) model.skin.mesh.castShadow = far < SHADOW_REACH;
        model.farMesh.visible = !model.skin.mesh; // casts the shadow until the skin is made
      } else if (model.skin?.mesh) model.skin.mesh.visible = false;
      if (v.role === 'elder' || v.role === 'guildmaster' || v.role === 'wanderer') this.mark(model, questMark(g, v));
      else if (v.role === 'exile_broker') this.mark(model, '⚖');
      else if (v.role === 'exile_questgiver') this.mark(model, '✦');
      else if (v.role === 'teacher') this.mark(model, '☯');
    }
    for (const [id, model] of this.shown) {
      if (alive.has(id)) continue;
      model.skin?.dispose();
      this.scene.remove(model.group);
      this.shown.delete(id);
    }
  }
}

/**
 * Renders active Mercenaries and Adventurers' Guild Enforcers hunting the player in the 3D scene.
 *
 * How: Instantiates one `PlayerModel` per active hunter in `game.mercenaries.active`, outfits them
 * with their 7-piece faction/tier armor palette and archetype voxel weapon (sword, axe, halberd,
 * bow, or staff), attaches a floating crimson bounty badge (`⚔`) and nameplate (`setTitle`), and
 * animates walking, bow draw, weapon swings, and red damage flashes each frame.
 * Why: Keeps roaming bounty hunters visually distinct from peaceful villagers and local guards,
 * allowing players to recognize Mercenaries and Guild Enforcers immediately on approach.
 * Benefits:
 * - Full silhouette compatibility with `hover-target.js` raycasting and outlines.
 * - Automatic cleanup when hunters are defeated, called off, or paid off.
 */
export class MercenaryFigures {
  constructor(scene, game, itemModels = null) {
    this.scene = scene;
    this.game = game;
    this.itemModels = itemModels;
    this.shown = new Map(); // hunter id -> { model, struck, skin }
    this.skins = true; // drawn as one skinned mesh each (render/figure-skin.js); off with ?noskin on the dev server
  }

  /**
   * Synchronizes 3D hunter figures with `game.mercenaries.active` every animation frame.
   *
   * How: Spawns missing `PlayerModel` instances, updates transforms/animations/hurt flashes for
   * active hunters within `FIGURE_REACH`, and removes figures for hunters no longer active.
   * Why: Keeps rendering purely reactive to `game.mercenaries` state with zero gameplay logic.
   * Benefits:
   * - Smooth animations and immediate visual feedback on every hit, draw, and swing.
   *
   * @param {number} dt - Frame delta time in seconds.
   */
  update(dt) {
    const g = this.game, p = g.player, alive = new Set();
    const activeList = g.mercenaries?.active ?? [];
    const roamerList = (g.mercenaries?.nearbyRoamers?.(FIGURE_REACH) ?? []).map((r) => ({ ...r, roaming: true }));
    const figures = [...activeList, ...(g.command?.allies ?? []), ...roamerList];
    for (const h of figures) {
      const figKey = h.ally ? `ally:${h.id}` : h.roaming ? `roam:${h.id}` : h.id;
      alive.add(figKey);
      let entry = this.shown.get(figKey);
      if (!entry) {
        const model = new PlayerModel(h.look, this.itemModels, false);
        model.setArmor(h.armor);
        const wear = hunterArmourIds(h);
        if (wear) model.setWornArmour(wear);
        if (h.suit) { model.armourScale = 2; model.applyFrameScale(); } // an EX suit: twice life size, as on the player
        const arch = ARCHETYPES[h.archetype];
        const grip = arch?.style === 'bow' ? 'bow' : arch?.style === 'magic' ? 'staff' : true;
        if (this.itemModels && h.weapon) model.setHeld(h.weapon, grip);
        const tag = h.ally
          ? (h.faction === 'guild' ? `Ally Adventurer · ${h.guildRank}` : `Ally Mercenary · T${h.tier}`)
          : (h.faction === 'guild' ? `Guild ${h.guildRank}` : h.faction === 'warden' ? 'Last Warden' : `Tier ${h.tier}`);
        model.setTitle({
          name: h.title ?? h.epithet ?? tag,
          rarity: h.ally ? 'legendary' : (h.rarity ?? (h.faction === 'guild' ? 'legendary' : 'epic')),
          subtitle: `${h.shortName} · ${tag} · Lv ${h.lv}`,
        });
        const mark = new THREE.Sprite(markMaterial(h.ally ? '★' : h.roaming ? '⚑' : '⚔'));
        mark.scale.set(0.75, 0.75, 1);
        mark.renderOrder = 9;
        model.group.add(mark);
        model.bountySprite = mark;
        model.group.rotation.y = h.dir;
        this.scene.add(model.group);
        entry = { model, struck: h.struck ?? 0 };
        this.shown.set(figKey, entry);
      }
      const { model } = entry;
      model.group.visible = Math.hypot(h.x - p.x, h.z - p.z) < FIGURE_REACH;
      if (!model.group.visible) continue;
      model.group.position.set(h.x, h.y ?? g.ground(h.x, h.z), h.z);
      model.facing = h.dir;
      if (ARCHETYPES[h.archetype]?.style === 'bow') model.setDraw(h.draw ?? 0);
      if ((h.struck ?? 0) !== entry.struck) {
        entry.struck = h.struck ?? 0;
        model.hurt = 0.6;
      }
      if ((h.swing ?? 0) > 0.25 && model.swing <= 0) model.startSwing();
      if (model.bountySprite) model.bountySprite.position.y = 2.82 + Math.sin(performance.now() / 260) * 0.08;
      model.update(dt, h.moving, h.moving ? 3.5 : 2);
      // drawn as one skinned mesh, pose for pose, not ~28 parts and their ~28 shadows (render/figure-skin.js)
      if (this.skins) (entry.skin ??= new FigureSkin(this.scene, model)).sync();
    }
    for (const [id, entry] of this.shown) {
      if (alive.has(id)) {
        if (entry.skin && !entry.model.group.visible) entry.skin.sync(); // out of reach: its skin hides too
        continue;
      }
      entry.skin?.dispose();
      this.scene.remove(entry.model.group);
      this.shown.delete(id);
    }
  }
}
// Animals: one jointed figure per entry in game.wildlife.list. Legs step in diagonal pairs, heads nod
// down to graze or peck, tails wag, hares hop and newts wriggle. The young are smaller, tame ones
// show a soft glow, and a struck animal flinches.
export class Animals {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    // per kind: the body geometry, and each part's geometry moved so its pivot is the origin
    this.kinds = Object.fromEntries(Object.entries(ANIMAL_RIGS).map(([kind, rig]) => [kind, {
      gait: rig.gait,
      body: toGeometry(rig.body),
      parts: rig.parts.map((p) => ({ ...p, geometry: toGeometry(p.model).translate(-p.pivot[0], -p.pivot[1], -p.pivot[2]) })),
    }]));
    this.shown = new Map(); // animal id -> { group, legs, head, tail, step, graze }
  }

  add(a) {
    const kind = this.kinds[a.kind], group = new THREE.Group();
    const entry = { group, legs: [], head: null, tail: null, step: 0, graze: 0, gait: kind.gait, material: new THREE.MeshLambertMaterial({ vertexColors: true }) };
    const mesh = (geometry) => {
      const m = new THREE.Mesh(geometry, entry.material);
      m.castShadow = true;
      group.add(m);
      return m;
    };
    mesh(kind.body);
    for (const p of kind.parts) {
      const m = mesh(p.geometry);
      m.position.set(...p.pivot);
      if (p.kind === 'leg') entry.legs.push({ mesh: m, phase: p.phase });
      else entry[p.kind] = m;
    }
    group.rotation.y = a.dir;
    this.scene.add(group);
    this.shown.set(a.id, entry);
    return entry;
  }

  update(dt, clock) {
    const g = this.game, alive = new Set();
    for (const a of g.wildlife.list) {
      alive.add(a.id);
      const e = this.shown.get(a.id) ?? this.add(a);
      // tame animals keep a soft glow; a struck one flashes red over its coat, fading as the timer runs out
      const flash = Math.min(1, (a.hit ?? 0) * 4);
      e.material.emissive.setHex(flash > 0 ? 0xd23a2a : a.tame ? 0x3a2a12 : 0x000000);
      e.material.emissiveIntensity = flash > 0 ? 0.6 + flash * 0.9 : 1;
      const t = clock + a.id * 1.7, running = a.flee > 0;
      // ease in and out of the walk, so legs never snap to rest
      e.step += ((a.moving ? 1 : 0) - e.step) * Math.min(1, dt * 8);
      const pace = running ? 15 : 9, stride = Math.sin(t * pace) * e.step;
      for (const leg of e.legs) leg.mesh.rotation.z = stride * leg.phase * (e.gait === 'crawl' ? 0.5 : running ? 0.85 : 0.6);

      // standing still: grazers lower their heads for a while, birds peck in quick dips
      const wants = !a.moving && e.gait !== 'crawl' && Math.sin(t * 0.45) > 0.25 ? 1 : 0;
      e.graze += (wants - e.graze) * Math.min(1, dt * 3);
      let nod = Math.sin(t * 1.6) * 0.04; // breathing
      if (e.gait === 'peck') nod -= e.graze * (0.35 + Math.max(0, Math.sin(t * 7)) ** 3 * 0.75);
      else if (e.gait === 'hop') nod -= e.graze * 0.35;
      else nod -= e.graze * 0.85;
      if (e.head) {
        e.head.rotation.z = nod + stride * 0.06;
        e.head.rotation.y = e.gait === 'crawl' ? Math.sin(t * pace * 0.5) * 0.25 * e.step : 0;
      }
      if (e.tail) {
        e.tail.rotation.y = Math.sin(t * (running ? 14 : 5)) * (e.gait === 'crawl' ? 0.5 * e.step + 0.08 : 0.35);
        e.tail.rotation.z = running ? 0.5 : 0;
      }

      // the whole body: hares bound, newts wriggle, the rest bob gently with each step
      let lift = Math.abs(stride) * 0.04, pitch = 0, wriggle = 0;
      if (e.gait === 'hop') {
        const bound = Math.max(0, Math.sin(t * (running ? 13 : 8))) * e.step;
        lift = bound * 0.3;
        pitch = (bound - 0.4) * 0.35 * e.step;
      } else if (e.gait === 'crawl') wriggle = Math.sin(t * pace * 0.5) * 0.18 * e.step;
      const young = (a.grownDay ?? 0) > g.day;
      const flinch = a.flee > 2.7 ? 1.2 : 1;
      const s = (young ? 0.6 : 1) * flinch;
      e.group.scale.set(s, s / (flinch * flinch), s);
      e.group.position.set(a.x, (a.y ?? g.ground(a.x, a.z)) + lift, a.z);
      let turn = a.dir - (e.heading ?? a.dir);
      turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
      e.heading = (e.heading ?? a.dir) + turn * Math.min(1, dt * 10);
      e.group.rotation.set(0, e.heading + wriggle, pitch);
    }
    for (const [id, e] of this.shown) {
      if (!alive.has(id)) {
        this.scene.remove(e.group);
        this.shown.delete(id);
      }
    }
  }
}
// pace: steps per second. hop: how high a step lifts the body. sway: side-to-side roll while moving.
const GAITS = {
  gloomling: { pace: 9, hop: 0.3, sway: 0 }, brute: { pace: 5, hop: 0.1, sway: 0.08 },
  golem: { pace: 3.5, hop: 0.06, sway: 0.1 }, spitter: { pace: 7, hop: 0.18, sway: 0.05 },
  frostprowler: { pace: 12, hop: 0.06, sway: 0.04 }, kilncrab: { pace: 14, hop: 0.03, sway: 0.05 },
  snapper: { pace: 6, hop: 0, sway: 0 },
  cockatrice: { pace: 11, hop: 0.14, sway: 0.045 },
  petalhopper: { pace: 7, hop: 0, sway: 0 }, // hops on both hind legs: see the frog's pose in Enemies.update
};
// for the kinds with no gait of their own (the mythical ones), by how their rig says they move
const RIG_GAITS = {
  walk: { pace: 5, hop: 0.08, sway: 0.07 }, hop: { pace: 7, hop: 0.22, sway: 0.04 }, swim: { pace: 5, hop: 0, sway: 0 },
  crawl: { pace: 6, hop: 0.02, sway: 0.12 }, scuttle: { pace: 13, hop: 0.03, sway: 0.05 }, drift: { pace: 3, hop: 0.12, sway: 0.1 },
};

const BOSS_GAZE = new THREE.Vector3();

// How each kind of shot is drawn. size: [across, up, along its flight]. tumble: it turns over and over
// (otherwise it points the way it flies). trail: pieces strung out behind it, shrinking, in the
// `tail` colour. flicker: how much it swells and shrinks. jag: how far each piece jumps sideways
// from frame to frame (lightning). grow: it widens as it travels (a wail).
const SHOT_LOOKS = {
  spit: { color: 0xb8f25a, size: [0.22, 0.22, 0.22], tumble: true },
  pollen: { color: 0xf58fbd, tail: 0xfff0a0, size: [0.2, 0.2, 0.2], tumble: true, trail: 3, gap: 0.22 },
  venom: { color: 0x8a4fc0, tail: 0x6fae4a, size: [0.26, 0.26, 0.26], tumble: true, trail: 2, gap: 0.26 },
  fire: { color: 0xffd05a, tail: 0xff4a1a, size: [0.4, 0.4, 0.4], tumble: true, trail: 5, gap: 0.3, flicker: 0.35 },
  foxfire: { color: 0xc8fbff, tail: 0x3f8fd0, size: [0.3, 0.3, 0.3], tumble: true, trail: 4, gap: 0.26, flicker: 0.4 },
  ice: { color: 0xeafcff, tail: 0x8fd0f0, size: [0.14, 0.14, 0.75], trail: 2, gap: 0.5 },
  barb: { color: 0xf3e6cc, tail: 0x5a1f14, size: [0.08, 0.08, 0.7], trail: 1, gap: 0.45 },
  bolt: { color: 0xffffff, tail: 0xfff27a, size: [0.11, 0.11, 0.8], trail: 5, gap: 0.7, jag: 0.3, flicker: 0.5 },
  wail: { color: 0xe6dcf8, tail: 0xb8a8c8, size: [0.7, 0.45, 0.07], trail: 2, gap: 0.5, grow: 1.4 },
  boulder: { color: 0x8a8f96, tail: 0x5c6066, size: [0.42, 0.38, 0.42], tumble: true, trail: 2, gap: 0.35 },
  gale: { color: 0xeaf8ff, tail: 0x9fd8f5, size: [0.48, 0.14, 0.55], trail: 3, gap: 0.42 },
  brine: { color: 0x45c4e6, tail: 0x1b6ca8, size: [0.34, 0.34, 0.52], tumble: true, trail: 3, gap: 0.32 },
};

// A struck creature flashes red over its whole body, giants as much as the smallest, fading in a quarter second.
const STRUCK_RED = new THREE.Color(0xff2a14);
const STRUCK_FADE = 4; // per second: 1 / the flash's length

// Creatures: one jointed figure per entry in game.enemies. Legs step, arms swing and are thrown
// forward to strike, heads lunge, jaws drop open to bite and tails lash. Each kind keeps its own
// pace, sways while idle, lunges as it strikes and squashes when hit.
export class Enemies {
  // batched: draw crowds of the smaller kinds in instanced batches (render/creature-batch.js). The
  // bestiary turns it off, since it moves the creatures' meshes itself after update().
  constructor(scene, game, _models = null, { batched = true } = {}) {
    this.scene = scene;
    this.game = game;
    this.batched = batched;
    this.batches = new Set(); // kinds that have a batch: emptied and filled again every frame
    // per kind: its own faint glow, exact unscaled topY (for sea boss submersion), body geometry, and parts
    const rigTopY = (rig) => {
      let maxY = 0;
      const scan = (mesh) => {
        const pos = mesh?.pos;
        if (!pos) return;
        for (let i = 1; i < pos.length; i += 3) if (pos[i] > maxY) maxY = pos[i];
      };
      scan(rig.body);
      for (const p of rig.parts) scan(p.model);
      return maxY;
    };
    this.kinds = Object.fromEntries(Object.entries(ENEMY_RIGS).map(([kind, rig]) => [kind, {
      material: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: rig.glow }),
      gait: rig.gait,
      topY: rigTopY(rig),
      headIndex: rig.parts.findIndex((p) => p.kind === 'head'),
      body: toGeometry(rig.body),
      parts: rig.parts.map((p) => ({ ...p, geometry: toGeometry({ ...p.model, pos: p.model.pos.slice() }).translate(-p.pivot[0], -p.pivot[1], -p.pivot[2]) })),
      winged: rig.parts.some((p) => p.kind === 'wing'), // jointed wings that fold and beat (the dragons)
      titan: rig.parts.some((p) => p.kind === 'hips'), // posed joint by joint by its own motion (the Unmade Titan)
    }]));
    // Past FAR_FIGURE a creature is drawn as one merged mesh of its parts at rest, in its kind's own
    // material (so it keeps its glow and still flashes red when struck): one draw and one shadow
    // instead of seven of each. Big, winged and titan creatures are seen moving from far off, so they
    // keep every part. One geometry per kind, shared by every creature of it.
    for (const [id, k] of Object.entries(this.kinds)) k.stands = !k.winged && !k.titan && (ENEMY_KINDS[id]?.size ?? 1) <= 2.5;
    if (batched) this.warmMesh = warmCreatureProgram(scene, Object.values(this.kinds)[0].material);
    this.gusts = new Gusts(scene); // the wind their wings make
    // whatever they throw, in flight: unit cubes, stretched and coloured to suit each kind of shot
    this.shotGeo = new THREE.BoxGeometry(1, 1, 1);
    this.shotMats = new Map(); // colour -> material
    this.spits = [];
    // castle tower bolts in flight
    this.boltGeo = new THREE.BoxGeometry(0.09, 0.09, 0.8);
    this.boltMat = new THREE.MeshBasicMaterial({ color: 0xfff1c2 });
    this.boltMeshes = [];
    this.shown = new Map(); // enemy id -> { group, parts: [{ mesh, kind, phase }], step }
  }

  add(e) {
    const kind = this.kinds[e.kind], group = new THREE.Group();
    const boss = e.dungeon?.isBoss || isGreat(ENEMY_KINDS[e.kind]?.tier);
    const entry = { group, parts: [], step: 0, struck: e.struck ?? 0, flash: 0, hurtMat: null, kindId: e.kind };
    const mesh = (geometry) => {
      const m = new THREE.Mesh(geometry, kind.material);
      m.castShadow = true;
      group.add(m);
      return m;
    };
    mesh(kind.body);
    for (const p of kind.parts) {
      const m = mesh(p.geometry);
      m.position.set(...p.pivot);
      if (p.kind === 'head' && !kind.titan) m.rotation.order = 'YZX';
      const parent = p.parent ?? (boss && p.kind === 'jaw' ? kind.headIndex : -1);
      if (parent >= 0 && entry.parts[parent]) {
        // carried on another part, and moving with it: a wing's hand on its arm, a jaw on its head
        const up = kind.parts[parent];
        entry.parts[parent].mesh.add(m);
        m.position.set(p.pivot[0] - up.pivot[0], p.pivot[1] - up.pivot[1], p.pivot[2] - up.pivot[2]);
      }
      entry.parts.push({ mesh: m, kind: p.kind, phase: p.phase });
    }
    if (kind.stands && this.batched) {
      kind.farGeometry ??= mergeFigure(group); // the parts still stand at rest: nothing has posed them yet
      // its own meshes are posed and picked as ever, but the kind's batch draws them
      group.traverse((o) => {
        if (!o.isMesh) return;
        o.visible = false;
        o.userData.batched = true; // the hover outline still traces it (render/hover-target.js)
      });
      entry.batched = true;
      if (!kind.batch) {
        const mat = flashMaterial(kind.material);
        kind.batch = {
          parts: [kind.body, ...kind.parts.map((p) => p.geometry)].map((g) => new Instances(this.scene, g, mat, true)),
          far: new Instances(this.scene, kind.farGeometry, mat, true), // the merged stand-in, within the sun's shadow
          farDim: new Instances(this.scene, kind.farGeometry, mat, false), // and past it
        };
        this.batches.add(kind);
      }
    } else if (kind.stands) {
      kind.farGeometry ??= mergeFigure(group); // the parts still stand at rest: nothing has posed them yet
      entry.far = new THREE.Mesh(kind.farGeometry, kind.material);
      entry.far.userData.farFigure = true;
      entry.far.castShadow = true;
      entry.far.visible = false;
      group.add(entry.far);
    }
    this.scene.add(group);
    this.shown.set(e.id, entry);
    return entry;
  }

  // Near: every part drawn and moving. Far: the merged stand-in, and a shadow only within the sun's reach.
  standIn(v, e) {
    const p = this.game.player, far = p ? Math.hypot(e.x - p.x, e.z - p.z) : 0, distant = far > FAR_FIGURE;
    if (distant !== !!v.distant) {
      v.distant = distant;
      for (const c of v.group.children) c.visible = c === v.far ? distant : !distant;
    }
    v.far.castShadow = far < SHADOW_REACH;
    return distant;
  }

  // A batched creature: how far it is from the player, and whether that makes it a stand-in.
  away(v, e) {
    const p = this.game.player;
    v.away = p ? Math.hypot(e.x - p.x, e.z - p.z) : 0;
    return (v.distant = v.away > FAR_FIGURE);
  }

  // A batched creature's red flash: the same count of blows and the same fade as flashStruck, carried
  // to the batch as a number instead of a red copy of the material.
  fadeFlash(e, v, dt) {
    if ((e.struck ?? 0) !== v.struck) {
      v.struck = e.struck ?? 0;
      v.flash = 1;
    }
    v.flash = Math.max(0, v.flash - dt * STRUCK_FADE);
  }

  // Copy every batched creature into its kind's batch: part by part near, its stand-in far.
  fillBatches() {
    for (const kind of this.batches) {
      kind.batch.parts.forEach((b) => b.begin());
      kind.batch.far.begin();
      kind.batch.farDim.begin();
    }
    for (const [id, v] of this.shown) {
      if (!v.batched) continue;
      const batch = this.kinds[v.kindId].batch;
      v.group.updateMatrixWorld(true);
      if (v.distant) (v.away < SHADOW_REACH ? batch.far : batch.farDim).push(v.group.matrixWorld, v.flash);
      else {
        batch.parts[0].push(v.group.children[0].matrixWorld, v.flash);
        for (let j = 0; j < v.parts.length; j++) batch.parts[j + 1].push(v.parts[j].mesh.matrixWorld, v.flash);
      }
    }
    for (const kind of this.batches) {
      kind.batch.parts.forEach((b) => b.end());
      kind.batch.far.end();
      kind.batch.farDim.end();
    }
  }

  // The Unmade Titan (render/creature-rigs/special/titan-rig.js) is posed whole by its own motion, not part by part: seated
  // on its throne, rising from it, striding, gathering itself for a blow, and following the player with
  // its head. It turns slowly, never squashes when struck (it flinches instead) and is drawn at its full
  // size whatever its health, and each footfall raises dust.
  poseTitan(e, v, kind, dt, clock) {
    const rig = this.kinds[e.kind], dir = e.dir ?? 0;
    const m = (v.titan ??= { motion: new TitanMotion(), x: e.x, z: e.z, heading: dir, at: new THREE.Vector3() });
    const speed = dt > 0 ? Math.min(12, Math.hypot(e.x - m.x, e.z - m.z) / dt) : 0;
    m.x = e.x;
    m.z = e.z;
    if (e.seated || e.rise != null || !(dt > 0)) m.heading = dir; // on its throne it faces just as the throne does
    else {
      let turn = dir - m.heading;
      turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
      m.heading += turn * Math.min(1, dt * 2.2);
    }
    const p = this.game.player;
    const look = p ? { yaw: Math.atan2(-(p.z - e.z), p.x - e.x) - m.heading, pitch: Math.atan2((p.y ?? e.y) + 1.5 - (e.y + TITAN_EYES), Math.hypot(p.x - e.x, p.z - e.z)) } : null;
    const J = m.motion.update(e, dt, { time: clock + e.id, speed, look, kindSpeed: kind.speed });
    poseTitan(v.parts.map((q) => q.mesh), rig.parts.map((q) => q.pivot), J);
    v.group.position.set(e.x, e.y, e.z);
    v.group.rotation.set(0, m.heading, 0);
    v.group.scale.setScalar(kind.size);
    for (const s of m.motion.steps) {
      v.parts[TITAN_PART.foot[s]].mesh.getWorldPosition(m.at);
      this.gusts.blow(m.at.x, e.y, m.at.z, e.y, 3.5, 0.35, 0x4a4440);
    }
    this.flashStruck(e, v, dt);
  }

  /**
   * How: Aims each +X-facing head in its parent joint's space, over its existing attack nod.
   * Why: A boss guarding a spot should follow the hero with its eyes between attacks.
   * Benefits: The body can stay planted and head motion remains smooth on touch and desktop.
   * @param {Object} visual - Creature's animated mesh and parts.
   * @param {Object|null} player - Target position, or null to ease back to the idle pose.
   * @param {number} dt - Elapsed seconds.
   * @param {boolean} sea - Whether upward tilt is restricted by the waterline.
   * @returns {void}
   */
  poseBossHeads(visual, player, dt, sea) {
    const blend = 1 - Math.exp(-9 * dt);
    visual.gazing = !!player;
    for (const part of visual.parts) {
      if (part.kind !== 'head') continue;
      const head = part.mesh;
      let yaw = 0, pitch = 0;
      if (player) {
        BOSS_GAZE.set(player.x, player.y + 1.2, player.z);
        head.parent.worldToLocal(BOSS_GAZE).sub(head.position);
        yaw = THREE.MathUtils.clamp(Math.atan2(-BOSS_GAZE.z, BOSS_GAZE.x), -0.95, 0.95);
        pitch = THREE.MathUtils.clamp(Math.atan2(BOSS_GAZE.y, Math.hypot(BOSS_GAZE.x, BOSS_GAZE.z)), -0.6, sea ? 0 : 0.5);
      }
      head.rotation.y += (yaw - head.rotation.y) * blend;
      part.gazePitch = THREE.MathUtils.lerp(part.gazePitch ?? 0, pitch, blend);
      head.rotation.z += part.gazePitch;
      visual.gazing ||= Math.abs(head.rotation.y) + Math.abs(part.gazePitch) > 0.005;
    }
  }

  // Red over the whole creature while a blow, an arrow, a spell or a guard's strike lands (e.struck
  // counts them). The kind's material is shared, so a struck one wears its own red copy until it fades.
  flashStruck(e, v, dt) {
    if ((e.struck ?? 0) !== v.struck) {
      v.struck = e.struck ?? 0;
      v.flash = 1;
    }
    if (v.flash <= 0) return;
    const shared = this.kinds[e.kind].material;
    if (!v.hurtMat) {
      v.hurtMat = shared.clone();
      v.group.traverse((o) => { if (o.material === shared) o.material = v.hurtMat; });
    }
    v.flash = Math.max(0, v.flash - dt * STRUCK_FADE);
    const k = v.flash;
    v.hurtMat.color.setRGB(1, 1 - 0.6 * k, 1 - 0.6 * k);
    v.hurtMat.emissive.copy(shared.emissive).lerp(STRUCK_RED, k);
    v.hurtMat.emissiveIntensity = 1 + 0.5 * k;
    if (k > 0) return;
    v.group.traverse((o) => { if (o.material === v.hurtMat) o.material = shared; });
    v.hurtMat.dispose();
    v.hurtMat = null;
  }

  update(dt, clock) {
    const alive = new Set();
    for (const e of this.game.enemies) {
      alive.add(e.id);
      const v = this.shown.get(e.id) ?? this.add(e);
      if (this.kinds[e.kind].titan) {
        this.poseTitan(e, v, ENEMY_KINDS[e.kind], dt, clock);
        continue;
      }
      const rig = this.kinds[e.kind];
      const kind = ENEMY_KINDS[e.kind], gait = GAITS[e.kind] ?? RIG_GAITS[rig.gait] ?? GAITS.gloomling, t = clock + e.id;
      // ease in and out of the walk, so limbs never snap to rest
      v.step += ((e.moving ? 1 : 0) - v.step) * Math.min(1, dt * 8);
      const cockatrice = e.kind === 'cockatrice', manticore = e.kind === 'manticore', stormmare = e.kind === 'stormmare', hopper = e.kind === 'petalhopper';
      const skill = (cockatrice || manticore || stormmare) && e.skillShow > 0 ? e.activeSkill?.id : null;
      const windup = e.windup ?? 0;
      const skillPose = windup > 0 || (e.skillShow > 0.55 && e.strike > 0);
      const slamming = (skill === 'slam' || skill === 'barrage') && skillPose;
      const plague = skill === 'nova' && skillPose;
      const chargeTime = (CHARGE_STEPS - 1) * CHARGE_STEP_TIME - windup;
      const bounding = skill === 'charge' && windup > 0 && chargeTime >= -CHARGE_STEP_TIME;
      const boundBeat = bounding ? Math.sin(chargeTime * Math.PI / CHARGE_STEP_TIME) : 0;
      const stride = bounding ? boundBeat : slamming ? 0 : Math.sin(t * gait.pace) * v.step;
      const idle = Math.sin(t * 1.8);
      // striking: 0 -> 1 -> 0 over a third of a second
      const strikeTime = Math.min(1, (e.strike ?? 0) / 0.35);
      const strike = Math.sin(strikeTime * Math.PI);
      const player = this.game.player;
      const near = player ? Math.hypot(e.x - player.x, e.z - player.z) : Infinity;
      const chasing = e.moving && (((manticore || stormmare) && e.engaged > 0 && near > 8 && near < Infinity) || (hopper && near > 3 && near < 14));
      const sprint = !e.flying && !windup && !strikeTime && (e.previewSprint || chasing);
      const settled = !e.flying && !e.moving && !sprint && !strikeTime && !windup;
      const tuck = settled && (((cockatrice || manticore || stormmare) && (e.previewRest || (e.home && !e.disaster && !e.unleashed && !(e.engaged > 0)))) ||
        (hopper && (e.previewRest || (e.previewRest === undefined && !(e.engaged > 0))))); // a frog sits down whenever nothing is after it
      const mix = THREE.MathUtils.lerp;
      const rest = v.rest = mix(v.rest ?? 0, tuck ? 1 : 0, Math.min(1, dt * (tuck ? 4 : 12)));
      const gallop = Math.sin(t * (cockatrice ? 17 : 11));
      const slashing = strikeTime > 0 && (((manticore || stormmare) && e.clawStrike) || (cockatrice && !skill));
      const u = 1 - strikeTime;
      const wind = slashing ? THREE.MathUtils.smoothstep(u, 0, 0.35) : 0;
      const cleave = slashing ? THREE.MathUtils.smoothstep(u, 0.35, 0.6) : 0;
      const recover = slashing ? 1 - THREE.MathUtils.smoothstep(u, 0.6, 1) : 0;
      const slash = (wind - 1.48 * cleave) * recover;
      if (cockatrice) v.brace = mix(v.brace ?? 0, slamming ? 0.12 : 0, Math.min(1, dt * 10));
      // the Stormmare rears through the Thunderburst wind-up and comes down as it lands
      const rear = v.rear = mix(v.rear ?? 0, stormmare && slamming ? 0.38 * (1 - strike) : 0, Math.min(1, dt * 6));
      // the frog: each hop is its airborne half-beat (both hind legs kick together); its strike is a
      // crouch, a leap with the mouth wide, and a landing
      const beat = hopper ? Math.max(0, Math.sin(t * (sprint ? 9 : gait.pace))) * (sprint ? 1 : v.step) : 0;
      const crouch = hopper && strikeTime > 0 ? THREE.MathUtils.smoothstep(u, 0, 0.3) * (1 - THREE.MathUtils.smoothstep(u, 0.3, 0.45)) : 0;
      const leap = hopper && strikeTime > 0 ? THREE.MathUtils.smoothstep(u, 0.3, 0.5) * (1 - THREE.MathUtils.smoothstep(u, 0.65, 1)) : 0;
      const kick = Math.max(beat, leap);
      const distant = v.batched ? this.away(v, e) : v.far ? this.standIn(v, e) : false;
      const wing = rig.winged ? flapWings(v, e, kind.size, dt, strike, slamming || plague || ((manticore || stormmare) && slashing), bounding) : null;
      const downstroke = slamming && strike >= 0.55;
      const slashImpact = slashing && u >= 0.55;
      const gust = (downstroke && !v.slamDownstroke) || (slashImpact && !v.slashImpact) ? 1 : wing?.gust;
      v.slamDownstroke = downstroke;
      v.slashImpact = slashImpact;
      if (gust) {
        const reach = cockatrice ? 3 : 3.2 * v.group.scale.x; // half the wingspan, in tiles
        this.gusts.blow(v.group.position.x, e.y, v.group.position.z, this.game.ground?.(e.x, e.z) ?? 0, reach, gust);
      }
      // a far stand-in does not move its limbs: only where it stands, faces and squashes
      if (!distant) for (const p of v.parts) {
        const r = p.mesh.rotation;
        if (p.kind === 'leg') {
          r.z = stride * p.phase * (cockatrice ? 0.56 : manticore ? 0.4 : stormmare ? 0.48 : 0.65);
        }
        else if (p.kind === 'hock') r.z = -Math.max(0, stride * p.phase) * 0.68;
        else if (p.kind === 'arm') r.z = stride * p.phase * 0.5 + idle * 0.05 + strike * 2.1; // thrown up and forward
        else if (cockatrice && p.kind === 'head') r.z = plague ? Math.PI * 35 / 180 : idle * 0.035 - Math.abs(stride) * 0.14 - strike * 0.5;
        else if (cockatrice && p.kind === 'jaw') r.z = -(bounding ? 0 : Math.PI / 180 * (6 + 32 * (plague ? 1 : strike)));
        else if (manticore && p.kind === 'head') r.z = plague ? 0.48 : skill === 'line' && skillPose ? -0.2 : idle * 0.035 - Math.abs(stride) * 0.06 + strike * 0.2;
        else if (manticore && p.kind === 'jaw') r.z = -(Math.PI * 8 / 180 + (plague || slamming ? 0.56 : strike * 0.42));
        else if (stormmare && p.kind === 'head') r.z = plague ? 0.2 : slamming ? 0.22 * (1 - strike) : skill === 'line' && skillPose ? -0.34 : idle * 0.035 - Math.abs(stride) * 0.08 + strike * 0.3;
        else if (stormmare && p.kind === 'jaw') r.z = -(0.04 + (plague || slamming ? 0.32 : strike * 0.28));
        else if (p.kind === 'head') r.z = idle * 0.05 + stride * 0.05 + (kind.ranged ? strike * 0.55 : -strike * 0.5); // spitters rear back, biters snap down
        else if (p.kind === 'jaw') r.z = -(0.12 + idle * 0.06 + strike * 0.9);
        else if (p.kind === 'wing') r.set(-p.phase * wing.up, -p.phase * wing.sweep, 0); // raised about the body's length, swept back
        else if (p.kind === 'wingtip') r.set(-p.phase * wing.tip, -p.phase * wing.tipSweep, 0);
        else if (p.kind === 'tail') {
          r.y = cockatrice ? Math.sin(t * 5) * 0.36 - stride * 0.12 : Math.sin(t * (kind.sea ? 7 : 4)) * (kind.sea ? 0.55 : 0.3) * (kind.sea ? 0.4 + v.step * 0.6 : 1);
          r.z = cockatrice ? -0.82 * (slamming ? 1 - strike * 0.65 : strike) : stormmare ? -(plague || slamming ? 0.32 : strike * 0.25) : manticore && slamming ? -0.42 + strike * 0.6 : strike * 0.4;
        } else if (p.kind === 'tailtip') {
          r.y = Math.sin((t - 0.15) * 5) * 0.26;
          r.z = (manticore ? -0.85 : stormmare ? -0.4 : -0.52) * (slamming ? 1 - strike : strike);
        }
        if (manticore || cockatrice || stormmare) {
          const side = Math.sign(p.mesh.position.z);
          if (p.kind === 'leg') {
            const front = p.mesh.position.x > 0;
            if (sprint) r.z = gallop * (cockatrice ? p.phase * 0.74 : front ? (stormmare ? 0.78 : 0.95) : stormmare ? -0.82 : -1.05);
            if (slashing) r.z = cockatrice ? p.phase * slash * 0.16 : stormmare && front ? slash * (side > 0 ? 1.1 : 0.8) : front && side > 0 ? slash * 1.35 : -strike * 0.2;
            if (stormmare) r.z += front ? rear * 1.37 : -rear; // forehooves up, hind hooves kept planted
            r.z = mix(r.z, cockatrice ? 1.6 : front ? (stormmare ? 1.25 : 1.35) : stormmare ? -1.15 : -1.4, rest);
            const splay = cockatrice ? -p.phase * v.brace : -slash * 0.3 * Number(front && side > 0);
            r.x = mix(splay, side * (front ? 0.22 : 0.28), rest);
          } else if (p.kind === 'hock') {
            r.z = mix(sprint ? -Math.max(0, gallop * p.phase) : r.z, -1.45, rest);
          } else if (p.kind === 'head') {
            r.z = mix(sprint ? (cockatrice ? -0.24 : stormmare ? -0.18 : 0.16) + gallop * 0.05 : r.z + slash * 0.25, -0.25 + Math.sin(t * 5) * 0.03, rest);
          } else if (p.kind === 'jaw') {
            r.z = mix(sprint ? (cockatrice ? 0 : stormmare ? -0.1 : -0.22) : (manticore || stormmare) && slashing ? -mix(stormmare ? 0.04 : 0.14, stormmare ? 0.32 : 0.58, wind * (1 - cleave)) : r.z, 0, rest);
          } else if (p.kind === 'wing' || p.kind === 'wingtip') {
            if (sprint) r.x += p.phase * gallop * (p.kind === 'wing' ? 0.25 : 0.15);
            if (slashing && p.phase > 0) r.y -= slash * 0.48;
            r.x = mix(r.x, -p.phase * (p.kind === 'wing' ? 0.9 : -0.75), rest);
            r.y = mix(r.y, -p.phase * (p.kind === 'wing' ? 0.68 : 0.4), rest);
          } else if (p.kind === 'tail') {
            r.y = mix(sprint ? gallop * 0.18 : r.y, 0.4, rest);
            r.z = mix(sprint ? (cockatrice ? 0.12 : stormmare ? -0.45 : 0.55) : r.z - slash * 0.3, stormmare ? -0.1 : 0.2, rest);
          } else if (p.kind === 'tailtip' && sprint) r.z = stormmare ? -0.15 : -0.35;
        }
        if (hopper) {
          const side = Math.sign(p.mesh.position.z), front = p.mesh.position.x > 0;
          if (p.kind === 'leg' && front) {
            r.z = mix(0.6 * kick - 0.2 * crouch, 0.7, rest);
            r.x = side * 0.25 * rest;
          } else if (p.kind === 'leg') r.z = mix(-1.9 * kick + 0.2 * crouch, 0.22, rest); // in the air the legs trail straight back
          else if (p.kind === 'hock') r.z = mix(1.9 * kick - 0.1 * crouch, -0.22, rest);
          else if (p.kind === 'head') r.z = mix(idle * 0.02 + 0.12 * beat + 0.25 * leap - 0.12 * crouch, -0.05, rest);
          else if (p.kind === 'jaw') r.z = -(0.95 * leap + 0.025 * (1 + Math.sin(t * Math.PI * 1.6)) * (1 - kick)); // the throat pulses
        }
      }
      const tracksHero = !e.dummy && (e.dungeon?.isBoss || (e.engaged > 0 && isGreat(kind.tier)));
      let dir = e.dir ?? 0;
      // The Kraken and scorpion carry their eyes on the body, so the whole rig turns.
      if (tracksHero && player && rig.headIndex < 0) {
        const yaw = v.group.rotation.y, turn = Math.atan2(e.z - player.z, player.x - e.x) - yaw;
        dir = yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-9 * dt));
      }
      const lunge = hopper ? leap * 0.8 : strike * 0.45;
      const lift = hopper ? beat * (sprint ? 0.45 : 0.28) + leap * 0.25 : sprint ? Math.abs(gallop) * 0.35 : bounding ? Math.abs(boundBeat) * 0.35 : kind.sea ? Math.sin(t * 5) * 0.05 : Math.abs(stride) * gait.hop + (1 - v.step) * idle * 0.03;
      // shrink as daylight burns it away; squash flat at each blow and spring back past round in
      // POP_TIME, settling at exactly its own size (popScale), rather than holding squashed all its stun
      const s = kind.size * Math.min(1, Math.max(0.3, e.hp / (kind.hp / 2)));
      if ((e.struck ?? 0) !== v.struck) v.pop = 0; // a fresh blow (flashStruck below counts it)
      else v.pop = Math.min(POP_TIME, (v.pop ?? POP_TIME) + dt);
      const [wide, tall] = popScale(v.pop);
      // Keep every sea creature (snappers and giant sea bosses) submerged just beneath WATER_Y
      // so nothing protrudes into open air while keeping their full mesh near the surface and visible.
      const meshTop = rig.topY * s;
      const seaCap = kind.sea ? WATER_Y - 0.2 - meshTop : Infinity;
      const drawY = Math.min(e.y + lift + tossHeight(e) - s * rest ** 2 * (cockatrice ? 0.29 : stormmare ? 0.56 : hopper ? 0.08 : 0.35) + s * Math.sin(rear) * 0.6, seaCap);
      v.group.position.set(e.x + Math.cos(dir) * lunge, drawY, e.z - Math.sin(dir) * lunge);
      v.group.rotation.set(stride * gait.sway, dir + slash * 0.45,
        hopper ? (0.22 * beat - 0.12 * crouch + 0.18 * leap) * (1 - rest) : (sprint ? -0.14 : -lunge * 0.35 + slash * 0.18) * (1 - rest) - rest * 0.06 + rear);
      v.group.scale.set(s * wide, s * tall, s * wide);
      if (!distant && rig.headIndex >= 0 && (tracksHero || v.gazing)) this.poseBossHeads(v, tracksHero && !plague ? player : null, dt, kind.sea);
      if (v.batched) this.fadeFlash(e, v, dt);
      else this.flashStruck(e, v, dt);
    }
    this.gusts.update(dt);
    for (const [id, v] of this.shown) {
      if (!alive.has(id)) {
        v.hurtMat?.dispose();
        this.scene.remove(v.group);
        this.shown.delete(id);
      }
    }
    this.fillBatches();
    // Shots in flight: a head piece and a trail behind it, by the look of its kind. Fire is a fat
    // tumbling ember with a long red tail, ice a pale shard, lightning a jagged white streak.
    let used = 0;
    const piece = (color) => {
      let m = this.spits[used++];
      if (!m) {
        m = new THREE.Mesh(this.shotGeo);
        this.scene.add(m);
        this.spits.push(m);
      }
      if (!this.shotMats.has(color)) this.shotMats.set(color, new THREE.MeshBasicMaterial({ color }));
      m.material = this.shotMats.get(color);
      m.visible = true;
      return m;
    };
    for (const s of this.game.projectiles) {
      const look = SHOT_LOOKS[s.shot] ?? SHOT_LOOKS.spit, big = s.big ?? 1, [w, h, l] = look.size.map((n) => n * big); // a big creature throws a big shot
      const speed = Math.hypot(s.vx, s.vy ?? 0, s.vz) || 1, ux = s.vx / speed, uy = (s.vy ?? 0) / speed, uz = s.vz / speed;
      const age = clock * 30 + s.x * 7; // so two shots do not flicker in step
      const swell = 1 + (look.flicker ?? 0) * Math.sin(age) + (look.grow ? look.grow * Math.max(0, 1 - s.life / 1.8) : 0);
      for (let k = 0; k <= (look.trail ?? 0); k++) {
        const m = piece(k ? look.tail : look.color), back = k * (look.gap ?? 0.3) * big, fade = 1 - k / ((look.trail ?? 0) + 1.5);
        // lightning jumps about; everything else follows the line of flight
        const jx = look.jag && k ? (Math.sin(age * 1.7 + k * 5.1) + Math.sin(age * 3.1 + k)) * look.jag * 0.5 : 0;
        const jy = look.jag && k ? Math.cos(age * 2.3 + k * 3.7) * look.jag * 0.6 : 0;
        m.position.set(s.x - ux * back - uz * jx, s.y - uy * back + jy, s.z - uz * back + ux * jx);
        m.scale.set(w * swell * fade, h * swell * fade, l * (look.tumble ? swell * fade : 1));
        if (look.tumble) m.rotation.set(clock * 9 + k, clock * 7 + k * 2, 0);
        else m.lookAt(m.position.x + ux, m.position.y + uy, m.position.z + uz);
      }
    }
    for (let i = used; i < this.spits.length; i++) this.spits[i].visible = false;
    // one pale shaft per ballista bolt, pointing the way it flies (arrows and cannon balls: render/defences.js)
    const bolts = (this.game.bolts ?? []).filter((b) => (b.kind ?? 'bolt') === 'bolt');
    while (this.boltMeshes.length < bolts.length) {
      const m = new THREE.Mesh(this.boltGeo, this.boltMat);
      this.scene.add(m);
      this.boltMeshes.push(m);
    }
    this.boltMeshes.forEach((m, i) => {
      m.visible = i < bolts.length;
      if (!m.visible) return;
      const b = bolts[i];
      m.position.set(b.x, b.y, b.z);
      m.lookAt(b.x + b.vx, b.y + b.vy, b.z + b.vz);
    });
  }
}

// Schools of small fish in the sea. Harmless, quick to dart away, and good eating if you can catch one.
export class Fish {
  constructor(scene, game, model) {
    this.scene = scene;
    this.game = game;
    this.geometry = toGeometry(model);
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.list = [];
  }

  // a spot in open sea, or deep enough river or lake water, near (x, z), or null
  seaSpot(x, z) {
    const range = fishRange(this.game.gen.tile(Math.floor(x), Math.floor(z)));
    return range ? { x, z, y: range[0] + Math.random() * (range[1] - range[0]) } : null;
  }

  hit(f) {
    this.scene.remove(f.mesh);
    this.list.splice(this.list.indexOf(f), 1);
  }

  update(dt, px, py, pz) {
    if (this.list.length < 10 && Math.random() < dt * 2) {
      const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 16;
      const spot = this.seaSpot(px + Math.cos(a) * r, pz + Math.sin(a) * r);
      if (spot) {
        const mesh = new THREE.Mesh(this.geometry, this.material);
        this.scene.add(mesh);
        this.list.push({ mesh, ...spot, tx: spot.x, ty: spot.y, tz: spot.z, t: Math.random() * 10 });
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      const away = Math.hypot(f.x - px, f.z - pz);
      if (away > 40) {
        this.scene.remove(f.mesh);
        this.list.splice(i, 1);
        continue;
      }
      const near = Math.hypot(away, f.y - py - 0.6) < 2.2;
      const dx = f.tx - f.x, dy = f.ty - f.y, dz = f.tz - f.z, dist = Math.hypot(dx, dy, dz);
      if (near || dist < 0.3) {
        // pick somewhere new to swim to: away from the player if they are close
        const a = near ? Math.atan2(f.z - pz, f.x - px) + (Math.random() - 0.5) : Math.random() * Math.PI * 2;
        const spot = this.seaSpot(f.x + Math.cos(a) * (3 + Math.random() * 4), f.z + Math.sin(a) * (3 + Math.random() * 4));
        if (spot) Object.assign(f, { tx: spot.x, ty: spot.y, tz: spot.z });
      } else {
        const speed = (near ? 4.5 : 1.6) * dt / dist;
        f.x += dx * speed;
        f.y += dy * speed;
        f.z += dz * speed;
        f.mesh.rotation.y = Math.atan2(-dz, dx);
      }
      f.t += dt * 9;
      f.mesh.position.set(f.x, f.y + Math.sin(f.t) * 0.03, f.z);
    }
  }
}
// Vehicles: one figure per entry in game.vehicles, its body and whatever on it moves (the `rig` its
// sculpture carries, see vehiclemodels.js). Propellers and rotors spin up while the engine runs and
// wind down when it stops; wheels roll with the ground covered; a boat's oars sweep as it goes.
// What floats rocks on the water, and a jet ski lifts its nose as it gets up to speed.
const TURN = Math.PI * 2;
export class Vehicles {
  constructor(scene, game, models) {
    this.scene = scene;
    this.game = game;
    this.models = models; // the world's sculptures: 'boat' whole, 'boat@2' with two steps of its build done
    this.looks = new Map(); // sculpture -> { body, parts: [{ geometry about its own pivot, kind, axis, pivot, ... }] }
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.meshes = new Map(); // vehicle id -> the root of its figure, for anything picking vehicles under the pointer
    this.shown = new Map(); // vehicle id -> { key, group, parts, x, z, speed, power, stroke, row, pitch }
    this.last = null;
  }

  look(key, kind) {
    let found = this.looks.get(key);
    if (!found) {
      const model = this.models.get(key) ?? this.models.get(kind);
      found = {
        body: toGeometry(model.rigBody ?? model),
        // each part about its own pivot; a tread is a geometry for every frame of it
        parts: (model.rig ?? []).map((p) => {
          const about = (m) => toGeometry(m).translate(-p.pivot[0], -p.pivot[1], -p.pivot[2]);
          return { ...p, geometry: p.frames ? null : about(p.model), frames: p.frames?.map(about) };
        }),
      };
      this.looks.set(key, found);
    }
    return found;
  }

  // The figure for one vehicle, built again when a part is fitted. What was turning keeps turning.
  show(v, key, old) {
    if (old) this.scene.remove(old.group);
    const look = this.look(key, v.kind), group = new THREE.Group();
    const mesh = (geometry) => {
      const m = new THREE.Mesh(geometry, this.material);
      m.castShadow = true;
      group.add(m);
      return m;
    };
    mesh(look.body);
    const parts = look.parts.map((spec) => {
      const frames = (spec.frames ?? [spec.geometry]).map((geometry, i) => {
        const m = mesh(geometry);
        m.position.set(...spec.pivot);
        m.visible = i === 0;
        return m;
      });
      return { mesh: frames[0], frames, spec };
    });
    this.scene.add(group);
    const entry = { key, group, parts, x: v.x, z: v.z, speed: old?.speed ?? 0, power: old?.power ?? 0, stroke: 0, row: 0, pitch: 0, tread: old?.tread ?? 0, wake: old?.wake };
    this.shown.set(v.id, entry);
    this.meshes.set(v.id, group);
    return entry;
  }

  // Is its engine running? Only with someone aboard, and fuel in a sound vehicle.
  running(v, spec) {
    if (this.game.player.riding !== v.id || spec.mount || v.stage !== undefined) return false;
    const state = this.game.vehicleStatus(v);
    return !state.disabled && !state.empty;
  }

  update(clock) {
    const dt = this.last === null ? 0 : Math.max(0, Math.min(0.1, clock - this.last));
    this.last = clock;
    const seen = new Set();
    for (const v of this.game.vehicles) {
      seen.add(v.id);
      const spec = VEHICLES[v.kind];
      const key = v.stage !== undefined ? v.kind + '@' + v.stage : spec?.mount ? mountLook(v) : v.kind;
      let e = this.shown.get(v.id);
      if (!e || e.key !== key) e = this.show(v, key, e);
      // how far it came since the last frame along the way it points (a vehicle set down somewhere
      // else has not driven there)
      const dir = v.dir ?? 0, dx = v.x - e.x, dz = v.z - e.z;
      const distance = Math.hypot(dx, dz);
      const ahead = distance < 8 ? dx * Math.cos(dir) - dz * Math.sin(dir) : 0;
      if ((v.kind === 'boat' || v.kind === 'rowboat') && v.stage === undefined &&
          dt > 0 && distance > 0.2 * dt && distance < 8) {
        if (!e.wake) {
          e.wake = new BoatWake();
          this.scene.add(e.wake.mesh);
        }
        e.wake.emit(clock, v, spec, dx / distance, dz / distance, distance / dt, this.game.gen);
      }
      e.wake?.update(clock);
      e.x = v.x;
      e.z = v.z;
      if (dt > 0) e.speed += (Math.abs(ahead) / dt - e.speed) * Math.min(1, dt * 6);
      // the engine idles while it stands and runs flat out under way or in the air; a propeller
      // spins up quickly and runs down slowly
      const want = this.running(v, spec) ? (v.air || e.speed > 0.5 ? 1 : 0.45) : 0;
      e.power += (want - e.power) * Math.min(1, dt * (want > e.power ? 1.5 : 0.6));
      const going = Math.min(1, e.speed / 1.5);
      e.row += (going - e.row) * Math.min(1, dt * 3);
      e.stroke = (e.stroke + Math.abs(ahead) * (spec.mount ? 2 : 1.4)) % TURN;
      const stride = Math.sin(e.stroke) * e.row;
      for (const { mesh, frames, spec: p } of e.parts) {
        if (p.kind === 'tread') {
          // the links come round one cell for every step of ground covered, forward or back
          e.tread = (e.tread + ahead / p.step) % frames.length;
          const shown = ((Math.floor(e.tread) % frames.length) + frames.length) % frames.length;
          frames.forEach((m, i) => (m.visible = i === shown));
        } else if (p.kind === 'aim') {
          // the turret swings round, the short way, to face where the gun is aimed
          const off = (v.aim ?? dir) - dir - mesh.rotation[p.axis];
          mesh.rotation[p.axis] += (Math.atan2(Math.sin(off), Math.cos(off))) * Math.min(1, dt * 8);
        } else if (p.kind === 'spin') mesh.rotation[p.axis] = (mesh.rotation[p.axis] + p.rate * e.power * dt) % TURN;
        else if (p.kind === 'roll') mesh.rotation[p.axis] = (mesh.rotation[p.axis] - ahead / p.radius) % TURN;
        else if (p.kind === 'row') {
          // swept fore and aft from the rowlock, the blade lifting on the way back
          mesh.rotation[p.axis] = Math.sin(e.stroke) * 0.45 * e.row * p.side;
          mesh.rotation.z = Math.cos(e.stroke) * 0.12 * e.row;
        } else if (spec.mount) {
          if (p.kind === 'leg') mesh.rotation.z = v.air ? p.phase * 0.2 : stride * p.phase * 0.65;
          else if (p.kind === 'head') mesh.rotation.z = Math.sin(clock * 2 + v.id) * 0.045 + stride * 0.1;
          else if (p.kind === 'tail') mesh.rotation.y = Math.sin(clock * 4 + v.id) * (0.12 + e.row * 0.22);
          else if (p.kind === 'arm') mesh.rotation.x = p.phase * (v.air ? Math.sin(clock * 9) * 0.65 : -0.35);
        }
      }
      // what floats rocks on the water; a jet ski at speed lifts its nose and skims, and a
      // helicopter under way dips its nose into the way it is going
      const afloat = !spec.land && !spec.dive;
      const quick = Math.min(1, e.speed / spec.speed);
      const lean = v.kind === 'jetski' ? quick * 0.09 : v.kind === 'helicopter' && v.air ? -quick * 0.12 : 0;
      e.pitch += (lean - e.pitch) * Math.min(1, dt * 3);
      const bob = spec.mount && !v.air ? Math.abs(stride) * spec.seat * 0.055
        : afloat ? Math.sin(clock * 2 + v.id) * 0.04 * (1 - quick * 0.6) : 0;
      e.group.position.set(v.x, v.y + bob + (v.kind === 'jetski' ? quick * 0.05 : 0), v.z);
      e.group.rotation.y = dir;
      e.group.rotation.z = (afloat ? Math.sin(clock * 1.6 + v.id) * 0.03 * (1 - quick * 0.6) : 0) + e.pitch;
    }
    for (const [id, e] of this.shown) {
      if (!seen.has(id)) {
        e.wake?.dispose();
        this.scene.remove(e.group);
        this.shown.delete(id);
        this.meshes.delete(id);
      }
    }
  }
}
