/**
 * Shared offscreen Three.js 3D voxel figure renderer for the Mercenaries Menu, Roster Grid,
 * and Character/Hunter previews.
 *
 * How:
 * - Maintains a single lazy-initialized offscreen `THREE.WebGLRenderer` (matching `itemicons.js`)
 *   so rendering 5 standing stage slots, interactive 360° turntable rotation, and 100-roster
 *   thumbnails never exhausts browser WebGL contexts.
 * - Instantiates and LRU-caches real `PlayerModel` 3D meshes (`render/characters.js`) outfitted
 *   with exact `look`, 7-slot armor, backpacks (`setBag`), Guild/Tier rank ornaments
 *   (`setRankArmor`), full-set auras (`setAura`), soaring wing tints, and 3D voxel weapons
 *   (`setHeld` via `heldGripKind`).
 * - Renders undiscovered (Fog of War) hunters using their real 3D `PlayerModel` geometry shaded
 *   with an obsidian silhouette material and cool moonlight rim lighting, then layers swirling
 *   mist wisps on the target 2D `<canvas>`.
 * Why:
 * - Replaces flat 2D rectangle placeholders with the authentic 3D Player and Mercenary/Enforcer
 *   meshes seen in-game.
 * Benefits:
 * - Zero WebGL context leaks (1 shared offscreen context + LRU geometry/material disposal).
 * - Instant cached snapshot redraws on page changes plus smooth 360° drag-to-rotate turntable
 *   and idle breathing on the selected slot.
 * - Graceful `false` return in headless/non-WebGL environments so Vitest runs cleanly.
 *
 * @module render/figure-preview
 */
import * as THREE from 'three';
import { PlayerModel, heldGripKind, hunterArmourIds } from './characters.js';
import { ARROW_LOOKS } from '../equipment/bowmodels.js';
import { ARCHETYPES } from '../../game/settlements/mercenaries.js';
import { ITEMS } from '../../game/equipment/items.js';

export const PREVIEW_WIDTH = 296;
export const PREVIEW_HEIGHT = 448;
export const DEFAULT_FIGURE_YAW = -0.36;

const MAX_MODEL_CACHE = 18;
const MAX_SNAPSHOT_CACHE = 120;

let registeredItemModels = null;
let sharedStage = null;

/**
 * Registers the game's built voxel `itemModels` map for 3D weapon and backpack previews.
 *
 * How: Stores the `Map<string, object>` produced by `buildItemModels` + `addDroppedPacks` in
 * `main.js` and clears any stale snapshot cache built before models were registered.
 * Why: Lets UI modules like `ui/bounty.js` render full 3D held weapons and bags without needing
 * `itemModels` threaded through every intermediate dialog opener.
 * Benefits:
 * - Zero breaking changes to existing `openBounty` / `openExilePardon` / `openGuild` signatures.
 *
 * @param {Map<string, object>|null} models - Voxel item models map.
 */
export function setFigureItemModels(models) {
  registeredItemModels = models ?? null;
  if (sharedStage) {
    for (const entry of sharedStage.models.values()) disposePlayerModel(entry);
    sharedStage.models.clear();
    sharedStage.snapshots.clear();
  }
}

/**
 * Returns the currently registered voxel `itemModels` map, if any.
 *
 * @returns {Map<string, object>|null} Registered item models map.
 */
export function getFigureItemModels() {
  return registeredItemModels;
}

/**
 * Disposes all GPU geometries and materials owned by a cached `PlayerModel`.
 *
 * @param {PlayerModel} model - Character model instance to clean up.
 */
function disposePlayerModel(model) {
  if (!model) return;
  model.group.traverse((obj) => {
    if (!obj.isMesh && !obj.isSprite) return;
    obj.geometry?.dispose?.();
    if (Array.isArray(obj.material)) obj.material.forEach((m) => m?.dispose?.());
    else {
      obj.material?.map?.dispose?.();
      obj.material?.dispose?.();
    }
  });
  for (const g of model.heldCache?.values?.() ?? []) g?.dispose?.();
  for (const g of model.bagCache?.values?.() ?? []) g?.dispose?.();
  for (const g of model.heldNockCache?.values?.() ?? []) g?.dispose?.();
}

/**
 * Lazily creates the single shared offscreen WebGL stage (renderer, camera, 3-point lights,
 * stone plinth, glowing faction ring, and LRU caches).
 *
 * @returns {Object|null} Shared WebGL stage state, or `null` when WebGL is unavailable.
 */
function ensureStage() {
  if (sharedStage !== null) return sharedStage || null;
  if (typeof document === 'undefined') {
    sharedStage = false;
    return null;
  }
  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(PREVIEW_WIDTH, PREVIEW_HEIGHT, false);
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, PREVIEW_WIDTH / PREVIEW_HEIGHT, 0.1, 30);
    camera.position.set(0, 1.14, 5.15);
    camera.lookAt(0, 0.9, 0);

    const hemi = new THREE.HemisphereLight(0xfff4e2, 0x243142, 1.18);
    const key = new THREE.DirectionalLight(0xfff1d6, 2.25);
    key.position.set(2.4, 4.4, 3.8);
    const fill = new THREE.DirectionalLight(0x9ec5e8, 0.55);
    fill.position.set(-2.6, 1.6, 2.2);
    const rim = new THREE.DirectionalLight(0x7ac8ff, 1.15);
    rim.position.set(-2.8, 2.5, -3.2);
    scene.add(hemi, key, fill, rim);

    // Sleek octagonal stone plinth beneath the figure's boots (y <= 0)
    const plinth = new THREE.Group();
    const baseMat = new THREE.MeshLambertMaterial({ color: 0x1b2430 });
    const topMat = new THREE.MeshLambertMaterial({ color: 0x2b3646 });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf2c94c, transparent: true, opacity: 0.72 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.74, 0.11, 8), baseMat);
    base.position.y = -0.065;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.57, 0.025, 8), topMat);
    top.position.y = -0.004;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.61, 8), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.rotation.z = Math.PI / 8;
    ring.position.y = 0.011;
    plinth.add(base, top, ring);
    scene.add(plinth);

    const fogMaterial = new THREE.MeshLambertMaterial({
      color: 0x0b121c,
      emissive: 0x0a131f,
      emissiveIntensity: 0.5,
    });

    sharedStage = {
      renderer,
      scene,
      camera,
      hemi,
      key,
      fill,
      rim,
      plinth,
      baseMat,
      topMat,
      ringMat,
      fogMaterial,
      models: new Map(),
      snapshots: new Map(),
    };
    return sharedStage;
  } catch {
    sharedStage = false;
    return null;
  }
}

/**
 * Resolves the held-item grip profile for a player or hunter entry.
 *
 * @param {Object} entry - Player or hunter figure descriptor.
 * @returns {'bow'|'staff'|'arrow'|boolean} Grip profile passed to `PlayerModel.setHeld`.
 */
function resolveGripKind(entry) {
  if (entry.heldKind !== undefined) return entry.heldKind;
  const def = entry.weapon ? ITEMS[entry.weapon] : null;
  const fromItem = heldGripKind(def);
  if (fromItem) return fromItem;
  const archStyle = ARCHETYPES[entry.archetype]?.style;
  return archStyle === 'bow' ? 'bow' : archStyle === 'magic' ? 'staff' : true;
}

/**
 * Computes a stable signature string identifying a figure's visual appearance (independent of
 * turntable yaw/animation time) for LRU model and snapshot caching.
 *
 * @param {Object} entry - Player or hunter figure descriptor.
 * @param {boolean} revealed - Whether the figure is revealed (false = Fog of War silhouette).
 * @param {{ hunting?: boolean, defeated?: boolean }} [flags={}] - Visual aura/state flags.
 * @returns {string} Cache signature key.
 */
export function figureSignature(entry, revealed, flags = {}) {
  const rankKey = entry.rankArmor
    ? Object.entries(entry.rankArmor).map(([k, v]) => `${k}:${v?.id ?? ''}`).join(',')
    : '';
  const lookKey = entry.look ? JSON.stringify(entry.look) : '';
  const armorKey = (entry.armor ?? []).map((c) => (c ?? '')).join(',');
  const effKey = entry.effects ? JSON.stringify(entry.effects) : '';
  return [
    entry.id ?? '',
    entry.isPlayer ? 1 : 0,
    revealed ? 1 : 0,
    flags.hunting ? 1 : 0,
    flags.defeated ? 1 : 0,
    entry.faction ?? '',
    entry.weapon ?? '',
    String(resolveGripKind(entry)),
    entry.bagId ?? '',
    entry.fullSetId ?? '',
    entry.wingsColor ?? '',
    entry.enchantColor ?? '',
    effKey,
    entry.rarityColor ?? '',
    rankKey,
    armorKey,
    (entry.armorIds ?? []).map((c) => (c ?? '')).join(','),
    lookKey,
  ].join('|');
}

/**
 * Builds or retrieves an LRU-cached 3D `PlayerModel` configured identically to the live in-world
 * player (`main.js`) or Mercenary/Guild Enforcer (`MercenaryFigures`).
 *
 * @param {Object} stage - Shared WebGL stage state.
 * @param {Object} entry - Player or hunter figure descriptor.
 * @param {Map<string, object>|null} itemModels - Voxel item models map.
 * @returns {PlayerModel} Configured 3D `PlayerModel`.
 */
function getOrBuildModel(stage, entry, itemModels) {
  const modelKey = [
    entry.id ?? '',
    entry.isPlayer ? 1 : 0,
    entry.weapon ?? '',
    String(resolveGripKind(entry)),
    entry.bagId ?? '',
    entry.fullSetId ?? '',
    entry.wingsColor ?? '',
    entry.enchantColor ?? '',
    entry.effects ? JSON.stringify(entry.effects) : '',
    entry.rankArmor ? Object.entries(entry.rankArmor).map(([k, v]) => `${k}:${v?.id ?? ''}`).join(',') : '',
    (entry.armor ?? []).map((c) => (c ?? '')).join(','),
    (entry.armorIds ?? []).map((c) => (c ?? '')).join(','),
    entry.look ? JSON.stringify(entry.look) : '',
  ].join('|');

  if (stage.models.has(modelKey)) {
    const cached = stage.models.get(modelKey);
    stage.models.delete(modelKey);
    stage.models.set(modelKey, cached);
    return cached;
  }

  const model = new PlayerModel(entry.look, itemModels);
  if (Array.isArray(entry.armor)) model.setArmor(entry.armor);
  if (entry.bagId) model.setBag(entry.bagId);
  if (entry.rankArmor) model.setRankArmor(entry.rankArmor);
  // the armour sculptures they wear in the world: the player's own pieces (the back is the bag), a
  // hunter's crafted look or Guild set (hunterArmourIds)
  const worn = entry.isPlayer
    ? (entry.armorIds ?? []).map((id, i) => (i === 3 ? null : id))
    : entry.faction || entry.armorId ? hunterArmourIds(entry) : null;
  if (worn?.some(Boolean)) model.setWornArmour(worn);
  if (entry.fullSetId) {
    model.setAura(entry.fullSetId);
    if (entry.wingsColor) model.setWings(entry.wingsColor);
  }
  if (entry.effects) model.setClothingEffects(entry.effects);
  if (entry.enchantColor != null) model.setEnchantGlow(entry.enchantColor);

  const weaponId = entry.weapon;
  const grip = resolveGripKind(entry);
  if (weaponId && (itemModels?.has(weaponId) || (grip === 'arrow' && ARROW_LOOKS[weaponId]))) {
    model.setHeld(weaponId, grip);
  }

  stage.models.set(modelKey, model);
  if (stage.models.size > MAX_MODEL_CACHE) {
    const oldestKey = stage.models.keys().next().value;
    const oldest = stage.models.get(oldestKey);
    stage.models.delete(oldestKey);
    disposePlayerModel(oldest);
  }
  return model;
}

/**
 * Parses a CSS `#rrggbb` hex string into a numeric `0xRRGGBB` color.
 *
 * @param {string|number} color - Color string or number.
 * @param {number} fallback - Fallback hex integer.
 * @returns {number} Parsed hex color integer.
 */
function parseHexColor(color, fallback) {
  if (typeof color === 'number') return color & 0xffffff;
  if (typeof color === 'string' && color.startsWith('#')) {
    const n = parseInt(color.slice(1), 16);
    if (Number.isFinite(n)) return n & 0xffffff;
  }
  return fallback;
}

/**
 * Configures stage lighting and plinth accent ring color based on slot faction and state.
 *
 * @param {Object} stage - Shared WebGL stage state.
 * @param {Object} entry - Player or hunter figure descriptor.
 * @param {boolean} revealed - Whether the hunter is discovered.
 * @param {{ hunting?: boolean }} flags - Visual status flags.
 */
function applyStageTheme(stage, entry, revealed, flags) {
  if (!revealed) {
    stage.hemi.intensity = 0.65;
    stage.key.intensity = 0.75;
    stage.fill.intensity = 0.35;
    stage.rim.color.setHex(0x6ea8d6);
    stage.rim.intensity = 1.45;
    stage.baseMat.color.setHex(0x101722);
    stage.topMat.color.setHex(0x182332);
    stage.ringMat.color.setHex(0x4a6b8a);
    stage.ringMat.opacity = 0.38;
    return;
  }

  stage.hemi.intensity = 1.18;
  stage.key.intensity = 2.25;
  stage.fill.intensity = 0.55;
  stage.baseMat.color.setHex(0x1b2430);
  stage.topMat.color.setHex(0x2b3646);

  if (flags.defeated && !flags.hunting) {
    // a beaten hunter kneels in a dimmed spotlight: low cold light, a grey rim and a faded ring
    stage.hemi.intensity = 0.62;
    stage.key.intensity = 0.95;
    stage.fill.intensity = 0.28;
    stage.rim.color.setHex(0x7d8794);
    stage.rim.intensity = 0.55;
    stage.baseMat.color.setHex(0x141a23);
    stage.topMat.color.setHex(0x1d2530);
    stage.ringMat.color.setHex(0x5a6370);
    stage.ringMat.opacity = 0.32;
  } else if (flags.hunting) {
    stage.rim.color.setHex(0xff4a4a);
    stage.rim.intensity = 1.6;
    stage.ringMat.color.setHex(0xff3b3b);
    stage.ringMat.opacity = 0.92;
  } else if (entry.isPlayer) {
    stage.rim.color.setHex(0xf2c94c);
    stage.rim.intensity = 1.35;
    stage.ringMat.color.setHex(0xf2c94c);
    stage.ringMat.opacity = 0.9;
  } else if (entry.faction === 'guild') {
    stage.rim.color.setHex(0x5ea3ff);
    stage.rim.intensity = 1.25;
    stage.ringMat.color.setHex(parseHexColor(entry.rarityColor, 0x5ea3ff));
    stage.ringMat.opacity = 0.85;
  } else {
    const accent = parseHexColor(entry.rarityColor, 0x8fb8d9);
    stage.rim.color.setHex(accent);
    stage.rim.intensity = 1.15;
    stage.ringMat.color.setHex(accent);
    stage.ringMat.opacity = 0.78;
  }
}

// A beaten hunter down on one knee, head and shoulders bowed: the left foot planted ahead, the right
// knee on the ground with its shin behind, a hand resting on the raised knee and the weapon's point
// grounded at their side. Its breathing is slower and heavier than a standing figure's.
function kneel(model, time) {
  const tall = model.lookScale?.[1] ?? 1, breath = Math.sin(time * 1.4) * 0.012;
  model.group.position.y = -0.27 * tall;
  model.group.rotation.x = 0.22 + breath;
  model.frame.position.y = breath * 0.5;
  model.legL.rotation.set(-0.95 - 0.22, 0, -0.06); // forward, against the lean, so the foot stays flat ahead
  model.legR.rotation.set(1.25 - 0.22, 0, 0.04); // back: the knee down, the shin behind
  model.armL.rotation.set(-0.55, 0, 0.12); // a hand on the raised knee
  model.armR.rotation.set(model.heldId ? -0.05 : 0.08, 0, 0.16); // the weapon's point to the ground
}

/**
 * Renders the 3D `PlayerModel` onto an offscreen WebGL buffer and returns a freshly captured
 * 2D snapshot canvas (or draws straight from the renderer when animating live).
 *
 * How: Resets the cached `PlayerModel` transform to the turntable `yaw`, runs `model.update(0, ...)`
 * so equipped weapons adopt their third-person ready guard (`heldReadyArmX`/`heldReadyArmZ`),
 * adds subtle idle breathing on `frame.position.y` and unarmed arms, temporarily swaps materials
 * for Fog of War silhouettes if unrevealed, and restores state cleanly after rendering.
 * Why: Previously `renderWebGLPass` left `armR.rotation.x` at `0` and angled `armR.rotation.z`
 * inward (`-0.05`), causing weapons in the 3D preview to clip into the figure's legs/body.
 * Benefits: Matches the improved in-world 3rd-person weapon holding posture in every UI preview.
 *
 * @param {Object} stage - Shared WebGL stage state.
 * @param {Object} entry - Player or hunter figure descriptor.
 * @param {boolean} revealed - False renders the figure in Fog of War silhouette shading.
 * @param {{ hunting?: boolean, defeated?: boolean }} flags - Status flags.
 * @param {number} yaw - Turntable rotation around Y in radians.
 * @param {number} time - Animation clock in seconds for subtle breathing and aura motes.
 * @param {Map<string, object>|null} itemModels - Voxel item models map.
 * @returns {HTMLCanvasElement} WebGL renderer's DOM element holding the rendered frame.
 */
function renderWebGLPass(stage, entry, revealed, flags, yaw, time, itemModels) {
  const model = getOrBuildModel(stage, entry, itemModels);
  applyStageTheme(stage, entry, revealed, flags);

  model.group.position.set(0, 0, 0);
  // a full set's growth (2x for a suit of rank EX) is undone here, so every figure fits its card
  model.group.scale.setScalar(1 / (model.armourScale ?? 1));
  model.group.rotation.set(0, yaw, 0);
  model.facing = yaw;
  model.update(0, false, 0, false, time, false);
  model.frame.position.y = Math.sin(time * 2.1) * 0.008;
  if (!model.heldId || !model.heldKind) {
    model.armL.rotation.z = -0.05 - Math.sin(time * 2.1) * 0.014;
    model.armR.rotation.z = 0.05 + Math.sin(time * 2.1) * 0.014;
  }
  if (flags.defeated && revealed) kneel(model, time);
  if (model.aura?.visible) {
    model.auraTime = time;
    model.moveAura(0);
  }

  stage.scene.add(model.group);
  const swapped = new Map();
  const auraWasVisible = !!model.aura?.visible;
  if (!revealed) {
    model.group.traverse((obj) => {
      if (!obj.isMesh || obj.parent === model.aura) return;
      swapped.set(obj, obj.material);
      obj.material = stage.fogMaterial;
    });
    if (model.aura) model.aura.visible = false;
  }

  stage.renderer.render(stage.scene, stage.camera);

  if (!revealed) {
    for (const [obj, mat] of swapped) obj.material = mat;
    if (model.aura) model.aura.visible = auraWasVisible;
  }
  stage.scene.remove(model.group);
  return stage.renderer.domElement;
}

/**
 * Composites atmospheric floor aura, the rendered 3D figure, swirling Fog of War mist (when
 * undiscovered), and a crimson defeated slash onto a destination 2D `<canvas>`.
 *
 * @param {HTMLCanvasElement} target - Destination 2D canvas element.
 * @param {HTMLCanvasElement|CanvasImageSource} source - Rendered 3D figure image/canvas.
 * @param {Object} entry - Player or hunter descriptor.
 * @param {boolean} revealed - Whether the hunter is discovered.
 * @param {{ hunting?: boolean, defeated?: boolean }} [flags={}] - Visual aura/state flags.
 */
function compositeFigureCanvas(target, source, entry, revealed, flags = {}) {
  const ctx = target.getContext?.('2d');
  if (!ctx) return;
  const w = target.width || PREVIEW_WIDTH;
  const h = target.height || PREVIEW_HEIGHT;
  ctx.clearRect(0, 0, w, h);

  // Ground ambient radial aura underneath the 3D plinth
  const cx = w * 0.5;
  const cy = h * 0.855;
  const rx = w * 0.4;
  const ry = h * 0.075;
  ctx.save();
  const aura = ctx.createRadialGradient(cx, cy, rx * 0.08, cx, cy, rx);
  if (flags.defeated && revealed && !flags.hunting) {
    aura.addColorStop(0, 'rgba(110, 122, 138, 0.14)'); // the spotlight on a beaten hunter, dimmed
    aura.addColorStop(1, 'rgba(110, 122, 138, 0)');
  } else if (flags.hunting) {
    aura.addColorStop(0, 'rgba(255, 58, 58, 0.56)');
    aura.addColorStop(1, 'rgba(255, 58, 58, 0)');
  } else if (entry.isPlayer) {
    aura.addColorStop(0, 'rgba(242, 201, 76, 0.46)');
    aura.addColorStop(1, 'rgba(242, 201, 76, 0)');
  } else if (!revealed) {
    aura.addColorStop(0, 'rgba(115, 150, 185, 0.28)');
    aura.addColorStop(1, 'rgba(14, 22, 34, 0)');
  } else if (entry.faction === 'guild') {
    aura.addColorStop(0, 'rgba(94, 163, 255, 0.34)');
    aura.addColorStop(1, 'rgba(20, 42, 76, 0)');
  } else {
    aura.addColorStop(0, 'rgba(165, 195, 220, 0.28)');
    aura.addColorStop(1, 'rgba(165, 195, 220, 0)');
  }
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crisp 3D voxel figure + pedestal
  ctx.drawImage(source, 0, 0, w, h);

  // Swirling Fog of War mist overlay for undiscovered hunters
  if (!revealed) {
    ctx.save();
    const mist = ctx.createLinearGradient(0, h * 0.14, 0, h * 0.94);
    mist.addColorStop(0, 'rgba(14, 22, 33, 0.16)');
    mist.addColorStop(0.58, 'rgba(22, 35, 50, 0.44)');
    mist.addColorStop(1, 'rgba(8, 14, 22, 0.84)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, w, h);

    for (const [fx, fy, fr] of [[0.3, 0.64, 0.26], [0.7, 0.7, 0.28], [0.49, 0.5, 0.24], [0.51, 0.82, 0.35]]) {
      const gx = w * fx;
      const gy = h * fy;
      const gr = w * fr;
      const wg = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
      wg.addColorStop(0, 'rgba(155, 188, 218, 0.18)');
      wg.addColorStop(1, 'rgba(12, 19, 29, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // (a defeated hunter is shown kneeling, by kneel(), not struck through)
}

/**
 * Renders an authentic 3D `PlayerModel` (for the player or any Mercenary / Guild Enforcer) into
 * the supplied `<canvas>` element using a single shared offscreen WebGL context and LRU caching.
 *
 * How: Checks whether static snapshot caching applies (`yaw === DEFAULT_FIGURE_YAW && time === 0`),
 * renders the 3D `PlayerModel` via `ensureStage()`, caches the raw WebGL canvas for instant
 * subsequent redraws, and composites floor glow, Fog of War mist, and defeat marks onto `canvas`.
 * Why: Gives the AC Odyssey Mercenaries Stage, Dossier, and 100-Roster Grid genuine 3D character
 * and NPC meshes instead of flat 2D box placeholders.
 * Benefits:
 * - Zero WebGL context limits hit across 100+ hunters.
 * - Supports live 360° turntable dragging and idle breathing without reallocating geometries.
 * - Returns `false` safely in headless environments so UI callers can fall back cleanly.
 *
 * @param {HTMLCanvasElement} canvas - Target 2D `<canvas>` element.
 * @param {Object} entry - Player or hunter figure descriptor.
 * @param {boolean} revealed - Whether the hunter is discovered (`false` = Fog of War silhouette).
 * @param {{ hunting?: boolean, defeated?: boolean }} [flags={}] - Visual aura/state flags.
 * @param {{ yaw?: number, time?: number, itemModels?: Map<string, object>|null }} [opts={}] - Pose & asset options.
 * @returns {boolean} True when 3D WebGL rendering succeeded; false when unavailable.
 */
export function renderFigureToCanvas(canvas, entry, revealed, flags = {}, opts = {}) {
  if (!canvas) return false;
  const stage = ensureStage();
  if (!stage) return false;

  const yaw = opts.yaw ?? DEFAULT_FIGURE_YAW;
  const time = opts.time ?? 0;
  const itemModels = opts.itemModels ?? registeredItemModels;
  const useSnapshotCache = Math.abs(yaw - DEFAULT_FIGURE_YAW) < 1e-4 && time === 0;

  if (useSnapshotCache) {
    const key = `${figureSignature(entry, revealed, flags)}|m:${itemModels ? 1 : 0}`;
    let snap = stage.snapshots.get(key);
    if (!snap) {
      const glCanvas = renderWebGLPass(stage, entry, revealed, flags, yaw, 0, itemModels);
      snap = document.createElement('canvas');
      snap.width = PREVIEW_WIDTH;
      snap.height = PREVIEW_HEIGHT;
      snap.getContext('2d')?.drawImage(glCanvas, 0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
      stage.snapshots.set(key, snap);
      if (stage.snapshots.size > MAX_SNAPSHOT_CACHE) {
        const oldest = stage.snapshots.keys().next().value;
        stage.snapshots.delete(oldest);
      }
    } else {
      stage.snapshots.delete(key);
      stage.snapshots.set(key, snap);
    }
    compositeFigureCanvas(canvas, snap, entry, revealed, flags);
    return true;
  }

  const glCanvas = renderWebGLPass(stage, entry, revealed, flags, yaw, time, itemModels);
  compositeFigureCanvas(canvas, glCanvas, entry, revealed, flags);
  return true;
}
