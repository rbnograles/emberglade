import * as THREE from 'three';
import { toGeometry } from '../environment/chunks.js';
import { Vox } from '../engine/voxel.js';
import { singleArrow, ARROW_LOOKS, isCrossbow } from '../equipment/bowmodels.js';
import { BowString, bowGrip, cutBowString } from '../equipment/bowstring.js';
import { staffAuraSpec, isGrimoire, grimoireElement, setOrbSolid, thirdPersonGripProfile } from '../characters/characters.js';
import { DEFAULT_LOOK } from '../../game/equipment/looks.js';
import { OUTFITS } from '../../game/equipment/outfits.js';
import { ITEMS } from '../../game/equipment/items.js';
import { chopKind, placeChop } from '../effects/tool-chop.js';
import { cameraPivot } from '../../world/terrain/caveview.js';

export const FIRST_PERSON_FOV = 72;
export const FIRST_PERSON_EYE = 1.42;
const FIRST_PERSON_NEAR = 0.04;
const NEAR_HALF_HEIGHT = FIRST_PERSON_NEAR * Math.tan(FIRST_PERSON_FOV * Math.PI / 360);
const MAX_PITCH = 1.48;
const CENTER_AIM = new THREE.Vector2(0, 0);
const DIRECTION = new THREE.Vector3();
const LOOK_AT = new THREE.Vector3();

/**
 * Selects normalized device coordinates (NDC) for raycasting based on the active camera view.
 *
 * How: Returns the fixed center-screen vector `(0, 0)` when first-person is active, or passes
 * through the caller's pointer `mouse` vector in third-person mode without mutating it.
 * Why: First-person interactions always target what sits under the centered crosshair regardless
 * of prior mouse coordinates or touch tap positions.
 * Benefits: Prevents touch taps or stale cursor positions from mis-aiming first-person actions.
 *
 * @param {boolean} firstPerson - Whether first-person view mode is currently active.
 * @param {THREE.Vector2} mouse - Current third-person pointer position in NDC space.
 * @returns {THREE.Vector2} Aim coordinates in normalized device space.
 */
export const aimNdc = (firstPerson, mouse) => (firstPerson ? CENTER_AIM : mouse);

/**
 * Computes first-person presentation flags for player body visibility and held viewmodel rendering.
 *
 * How: Hides the third-person character mesh whenever first-person is active or the player rides
 * an enclosed vehicle, and enables the camera-attached first-person item/hand viewmodel in first person.
 * Why: Prevents the character's head or torso from clipping into the near plane of the eye camera.
 * Benefits: Centralizes visibility rules into a pure helper shared by the frame loop and unit tests.
 *
 * @param {boolean} active - Whether first-person mode is enabled.
 * @param {object|null} [vehicleSpec=null] - Specification of the vehicle currently ridden, if any.
 * @returns {{ hidePlayer: boolean, showItem: boolean, eyeLift: number }} Presentation flags.
 */
export const firstPersonPresentation = (active, vehicleSpec = null) => ({
  hidePlayer: !!active || !!vehicleSpec?.enclosed,
  showItem: !!active,
  eyeLift: 0,
});

/**
 * Classifies a first-person primary action into an animation profile (`'attack'`, `'dig'`, or `'mine'`).
 *
 * How: Evaluates whether a target creature is being struck, whether terrain or resource objects are
 * being dug/harvested versus mined/chopped, and falls back to the held item's tool/weapon category
 * when swinging through open air.
 * Why: Attacking enemies, digging soft ground/crops, and mining rock/trees each have distinct physical
 * weight and arc trajectories in first-person view.
 * Benefits: Keeps action classification deterministic, pure, and testable without coupling to Three.js.
 *
 * @param {object} [context={}] - Action context describing the target and equipped item.
 * @param {boolean} [context.foe=false] - True when attacking a creature, wildlife, fish, or keeper.
 * @param {object|null} [context.heldDef=null] - Item definition from `ITEMS` for the equipped slot.
 * @param {boolean} [context.minesGround=false] - True when the swing targets terrain blocks.
 * @param {string|null} [context.blockTool=null] - Preferred tool for the targeted block material (e.g. `'shovel'`, `'pickaxe'`).
 * @param {string|null} [context.objectTool=null] - Preferred tool for the targeted world object, if any.
 * @param {string|null} [context.objectType=null] - Object id on the targeted tile (e.g. `'soil'`, `'bush'`).
 * @returns {'attack'|'dig'|'mine'} The first-person swing animation profile to play.
 */
export function firstPersonSwingKind({
  foe = false,
  heldDef = null,
  minesGround = false,
  blockTool = null,
  objectTool = null,
  objectType = null,
} = {}) {
  if (foe) return 'attack';
  if (minesGround) return blockTool === 'shovel' || heldDef?.tool === 'shovel' ? 'dig' : 'mine';
  if (objectType === 'soil' || objectType === 'tallgrass' || objectType === 'bush' || objectType === 'bush_bare' || objectType === 'flower') {
    return 'dig';
  }
  if (objectTool === 'pickaxe' || objectTool === 'axe') return 'mine';
  if (heldDef?.weapon) return 'attack';
  if (heldDef?.tool === 'pickaxe' || heldDef?.tool === 'axe') return 'mine';
  if (heldDef?.tool === 'shovel' || heldDef?.tool === 'hoe') return 'dig';
  return 'attack';
}

/**
 * Positions and orients the shared scene camera at the player's first-person eye level.
 *
 * How: Starts at eye height, leaves room for the near plane beside rock, and aims along the clamped
 * yaw and pitch.
 * Why: The third-person near plane can cut through a wall when the player looks at it up close.
 * Benefits: Keeps walls visible at arm's length and the eye position steady during a turn.
 *
 * @param {THREE.PerspectiveCamera} camera - The active Three.js scene camera.
 * @param {{ x: number, y: number, z: number }} player - Player world coordinates.
 * @param {number} yaw - Horizontal look angle in radians.
 * @param {number} pitch - Vertical look angle in radians.
 * @param {object} [terrain] - World generator used to query rock around the player.
 * @returns {void}
 */
export function placeFirstPersonCamera(camera, player, yaw, pitch, terrain) {
  const clamped = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch));
  const flat = Math.cos(clamped);
  camera.position.set(player.x, player.y + FIRST_PERSON_EYE, player.z);
  if (terrain) {
    // Clearance covers the corner of the near plane at any look angle.
    const clear = Math.hypot(FIRST_PERSON_NEAR, NEAR_HALF_HEIGHT, NEAR_HALF_HEIGHT * camera.aspect);
    const eye = cameraPivot(terrain, camera.position, clear);
    camera.position.set(eye.x, eye.y, eye.z);
  }
  DIRECTION.set(-Math.sin(yaw) * flat, -Math.sin(clamped), -Math.cos(yaw) * flat);
  LOOK_AT.copy(camera.position).add(DIRECTION);
  camera.lookAt(LOOK_AT);
  if (camera.fov !== FIRST_PERSON_FOV || camera.near !== FIRST_PERSON_NEAR) {
    camera.fov = FIRST_PERSON_FOV;
    camera.near = FIRST_PERSON_NEAR;
    camera.updateProjectionMatrix();
  }
}

// Resting transforms inside `group` (at [0.38, -0.32, -0.7]) so tools, staves, arrows, items, and
// the bare hand sit comfortably in the lower-right corner without encroaching on the crosshair.
// A tool or weapon is shown alone, standing upright at the right edge with its handle running off the
// bottom and the flat of its blade or head toward the eye, a little turned (the user's reference).
const REST_TOOL = { pos: [0.42, -0.14, -0.02], rot: [-0.08, -0.5, -0.05], order: 'YXZ' };
// The sword arts: each attack in a quick run plays the next stroke, as [wind-up, end of the cut] poses.
const SWORD_ARTS = [
  // a diagonal slash from the upper right down to the lower left
  { wind: { pos: [0.4, -0.04, 0.04], rot: [0.12, -0.5, -0.2] }, cut: { pos: [-0.2, -0.18, -0.28], rot: [-0.75, -0.1, 1.85] } },
  // a flat sweep from right to left across the middle
  { wind: { pos: [0.3, -0.1, 0], rot: [-1.35, -0.9, 0.3] }, cut: { pos: [-0.38, -0.1, -0.12], rot: [-1.35, 1.0, 0.3] } },
  // a rising cut from the lower left up to the upper right
  { wind: { pos: [-0.2, -0.4, 0], rot: [-0.6, 0, 2.3] }, cut: { pos: [0.18, 0.06, -0.18], rot: [-0.7, -0.2, -0.45] } },
  // a straight thrust at the crosshair
  { wind: { pos: [0.14, -0.14, 0.12], rot: [-1.5, 0.12, 0] }, cut: { pos: [-0.1, -0.04, -0.42], rot: [-1.5, 0.12, 0] } },
];
const COMBO_WINDOW = 1.2; // seconds between attacks that still carry the run on to the next stroke
const REST_STAFF = { pos: [0.4, -0.58, -0.12], rot: [-0.28, 0.22, 0.18], order: 'YXZ' }; // full length: the shaft rises from below the frame
const REST_ARROW = { pos: [0, 0, 0], rot: [-0.9, -0.7, 0.35], order: 'YXZ' }; // in the fist, head up and in
const REST_ITEM = { pos: [0, -0.02, 0.02], rot: [0.25, -0.6, -0.3], order: 'YXZ' }; // sat on the fist, a face and a side showing
const REST_HAND = { pos: [0.22, -0.17, -0.14], rot: [-0.95, 0.3, 0.15], order: 'YXZ' };
// A tool or weapon is gripped in the fist: the forearm rises from the lower right and the tool sits in
// the hand (grip-local), its head or blade leaning up and in toward the crosshair.
// An arrow or a block is carried lower and further in, on the fist.
const REST_HOLD_HAND = { pos: [0.22, -0.32, -0.04], rot: [-0.45, 0.2, 0.3], order: 'YXZ' };
const FIST = 0.34; // the top of the forearm sculpt, where a held tool sits
// The first-person forearm is 0.15 wide, the third-person arm 0.16: a staff keeps its third-person
// length against the arm, so it looks the same size in both views.
const FP_TO_TP = 0.15 / 0.16;
const OLD_STAFF = 0.62; // the length the first-person staff and its tip aura were first drawn at
// A grimoire's book floats at the lower left; the hand rests open on the right with the orb above it.
const REST_BOOK = { pos: [-0.82, 0.02, -0.04], rot: [0.3, 0.6, 0.08], order: 'YXZ' };
const REST_CASTING_HAND = { pos: [0.22, -0.2, -0.1], rot: [-0.85, 0.25, 0.2], order: 'YXZ' };
const EQUIP_TIME = 0.24; // seconds for a newly selected item to come up into view

// Swing motion envelopes per action profile: fast strike curve peaking early on impact and easing home.
const SWING_PROFILES = {
  attack: {
    tool: { pos: [-0.22, -0.03, -0.22], rot: [0.18, 0.52, -1.08], windY: 0.01, windZ: 0.08 },
    staff: { pos: [-0.08, 0.05, -0.24], rot: [-0.42, 0.1, -0.12], windY: 0.025, windZ: 0.05 },
    arrow: { pos: [-0.14, 0.02, -0.2], rot: [-0.35, 0.22, 0.12], windY: 0.01, windZ: -0.04 },
    item: { pos: [-0.18, -0.04, -0.2], rot: [-0.85, 0.45, 0.35], windY: 0.01, windZ: -0.05 },
    hand: { pos: [-0.2, 0.06, -0.26], rot: [-0.55, 0.38, 0.25], windY: 0.01, windZ: -0.06 },
  },
  dig: {
    tool: { pos: [-0.14, -0.12, -0.2], rot: [0.12, 0.24, -1.18], windY: 0.02, windZ: 0.12 },
    item: { pos: [-0.14, -0.1, -0.18], rot: [-0.95, 0.32, 0.28], windY: 0.02, windZ: -0.08 },
    hand: { pos: [-0.15, -0.08, -0.22], rot: [-0.72, 0.26, 0.2], windY: 0.01, windZ: -0.08 },
  },
  mine: {
    tool: { pos: [-0.15, -0.11, -0.21], rot: [0.14, 0.26, -1.32], windY: 0.045, windZ: 0.24 },
    item: { pos: [-0.15, -0.09, -0.19], rot: [-1.05, 0.34, 0.3], windY: 0.035, windZ: -0.12 },
    hand: { pos: [-0.16, -0.07, -0.24], rot: [-0.82, 0.28, 0.22], windY: 0.04, windZ: -0.14 },
  },
};

// A crossbow is held off to the right, turned to point where the crosshair is. It shows no draw.
const CROSSBOW_REST = { at: [0.2, -0.06, 0], turn: 1.2, cant: 0.32 };
// A bow is gripped at its middle. At rest it sits low in the right of the view, turned in so its curve
// and string show, the top leaning away and in. Drawn, it comes in beside the crosshair, squarer to the
// aim and canted in to open the sight, with the arrow pointing at the crosshair.
// at: the grip, offset in the viewmodel group. yaw: turned in past straight ahead. pitch: the top
// leaning away from the eye. roll: the top leaning in toward the middle. Angles in radians.
// Drawn, the arrow is aimed at the crosshair `converge` ahead (so it is turned in about 12 degrees),
// and the bow is canted round the arrow, its top `cant` toward the middle.
const BOW_REST = { at: [-0.06, 0.08, -0.5], yaw: 0.52, pitch: 0.26, roll: 0.21 };
const BOW_DRAWN = { at: [-0.22, 0.34, -0.3], converge: 1.5, cant: 0.35 };
const BOW_SIZE = 0.62; // tip to tip, in the viewmodel's units
const ARROW_LENGTH = BOW_SIZE * 0.68; // the nocked arrow, nock to tip
const GROUP_REST = [0.38, -0.32, -0.7]; // the viewmodel group in the camera
const BOW_YAW = new THREE.Quaternion(), BOW_ROLL = new THREE.Quaternion(), BOW_PITCH = new THREE.Quaternion();
const AXIS_Y = new THREE.Vector3(0, 1, 0), AXIS_Z = new THREE.Vector3(0, 0, 1);
const smooth = (k) => k * k * (3 - 2 * k);
// The drawn bow's turn: its +x down the arrow to the crosshair, its top up and canted in.
const BOW_AIMED = (() => {
  const at = new THREE.Vector3(...GROUP_REST).add(new THREE.Vector3(...BOW_DRAWN.at)).add(new THREE.Vector3(0, BOW_SIZE * 0.06, 0)); // the arrow rides a voxel above the grip
  const shoot = new THREE.Vector3(0, 0, -BOW_DRAWN.converge).sub(at).normalize();
  const top = AXIS_Y.clone().addScaledVector(shoot, -shoot.y).normalize();
  const side = new THREE.Vector3().crossVectors(shoot, top);
  top.multiplyScalar(Math.cos(BOW_DRAWN.cant)).addScaledVector(side, -Math.sin(BOW_DRAWN.cant));
  side.crossVectors(shoot, top);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(shoot, top, side));
})();

/**
 * Builds the voxel forearm and fist geometry used when the player is empty-handed in first person.
 *
 * How: Sculpts a shaded cuff/sleeve base and forearm/fist box along `+Y` using `Vox` so its vertex
 * colors and crease shading match every other sculpture in the game.
 * Why: Empty-handed attacking, digging, and mining need a visible limb in first-person view so the
 * player receives immediate visual swing feedback even with no tool equipped.
 * Benefits: Reuses the project's `Vox` pipeline, matches the player's customized skin/shirt/outfit
 * colors, and pivots cleanly at the base of the forearm.
 *
 * @param {object} [look=DEFAULT_LOOK] - Normalized player appearance object containing skin/shirt/outfit colors.
 * @returns {THREE.BufferGeometry} Built voxel geometry for the first-person bare hand.
 */
function buildHandGeometry(look = DEFAULT_LOOK) {
  const skin = look?.skin ?? DEFAULT_LOOK.skin;
  const sleeve = (look?.outfit && OUTFITS[look.outfit]?.primary) || look?.shirt || DEFAULT_LOOK.shirt;
  const model = new Vox()
    .box(0, 0, 0, 2, 2, 2, sleeve)
    .box(0, 3, 0, 2, 7, 2, skin)
    .build(0.05, { jitter: 0.02 });
  return toGeometry(model);
}

/** A staff's first-person length: its third-person length, against the first-person arm. */
const staffLength = (id) => thirdPersonGripProfile(id, 'staff').targetSize * FP_TO_TP;

/**
 * Manages the camera-mounted first-person viewmodel (held items, bows/crossbows, and bare hand).
 *
 * How: Attaches a `THREE.Group` to the scene camera with depth-test-disabled meshes rendered last
 * (`renderOrder >= 100`), caches normalized item geometries keyed by `(id, grip kind)`, displays
 * either the held item or the player's bare hand, and drives distinct swing/draw/kick animations.
 * Why: Keeping viewmodel geometry attached to the camera prevents nearby terrain from clipping into
 * held tools while guaranteeing zero world-state side effects.
 * Benefits: Supports smooth attacking, digging, and mining animations for both tools and bare hands,
 * preserves bow drawing mechanics, and avoids per-frame allocations.
 */
export class FirstPersonItem {
  /**
   * Initializes the first-person viewmodel group, meshes, caches, and initial bare-hand look.
   *
   * How: Creates the camera-child group plus separate meshes for the held item, nocked arrow, and
   * bare hand so empty-handed visibility never conflicts with held-item visibility state.
   * Why: Separating `this.mesh` and `this.hand` preserves existing contracts (`mesh.visible === false`
   * when nothing is held) while allowing a visible, animatable bare hand.
   * Benefits: Zero geometry leaks on item switches and clean cleanup on `dispose()`.
   *
   * @param {THREE.Camera} camera - Scene camera to attach the viewmodel group to.
   * @param {Map<string, object>} itemModels - Map of item IDs to built voxel mesh buffers.
   * @param {object} [look=DEFAULT_LOOK] - Initial player appearance colors for the bare hand.
   */
  constructor(camera, itemModels, look = DEFAULT_LOOK) {
    this.itemModels = itemModels;
    this.cache = new Map();
    this.heldKey = null;
    this.isTool = false;
    this.isBow = false;
    this.isStaff = false;
    this.isArrow = false;
    this.swing = 0;
    this.swingDuration = 0.28;
    this.swingKind = 'attack';
    this.draw = 0; // how far the bow is drawn, 0 to 1
    this.aim = 0; // how far the bow has come up from rest to the aim, eased, 0 to 1
    this.kick = 0; // the jolt of a shot, fading
    this.workLeft = 0; // seconds left of watering or filling (see startWaterWork)
    this.clock = 0;
    this.lookKey = null;
    // the arrow on the string while a bow is drawn, one shape per kind of arrow
    this.nockShapes = new Map();
    this.nock = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true }));
    this.nock.renderOrder = 101;
    this.nock.frustumCulled = false;
    this.nock.visible = false;
    this.group = new THREE.Group();
    this.group.userData.viewmodel = this; // reachable from the camera for dev tuning
    this.group.position.set(0.38, -0.32, -0.7);
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({
      vertexColors: true,
      depthTest: false,
      depthWrite: false,
      transparent: true, // opaque meshes draw before the transparent sun and moon sprites, which would then paint over the held item
    }));
    this.mesh.visible = false;
    this.mesh.renderOrder = 100;
    this.mesh.frustumCulled = false;
    this.hand = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({
      vertexColors: true,
      depthTest: false,
      depthWrite: false,
      transparent: true, // opaque meshes draw before the transparent sun and moon sprites, which would then paint over the held item
    }));
    this.hand.renderOrder = 100;
    this.hand.frustumCulled = false;
    this.hand.visible = true;
    this.group.add(this.mesh, this.hand);
    this.grip = new THREE.Group();
    this.grip.position.set(0, FIST, 0);
    this.hand.add(this.grip);
    this.isGrip = false; // a tool or weapon closed in the fist
    this.isGrimoire = false;
    this.equip = 0; // 1 just after the held item changed, easing to 0 as it comes up
    this.groupRest = [...GROUP_REST];
    this.mesh.add(this.nock);
    // the bow's own string, cut from its model so it can bend back to the nock
    this.bowFits = new Map();
    this.bowString = new BowString(new THREE.MeshLambertMaterial({ color: 0xf2efe6, depthTest: false, depthWrite: false, transparent: true }));
    for (const piece of [this.bowString.upper, this.bowString.lower]) piece.renderOrder = 101;
    this.mesh.add(this.bowString.group);
    // Glowing elemental / space tip aura for held magic staves in first-person view.
    const auraMat = (opacity = 0.78) => new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.staffAuraGroup = new THREE.Group();
    this.staffAuraGroup.visible = false;
    this.staffAuraCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), auraMat(0.85));
    this.staffAuraHalo = new THREE.Mesh(new THREE.OctahedronGeometry(0.088, 0), auraMat(0.32));
    this.staffAuraRing = new THREE.Mesh(new THREE.RingGeometry(0.072, 0.105, 22), auraMat(0.68));
    this.staffAuraVoid = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), new THREE.MeshBasicMaterial({ color: 0x05020a, depthTest: false, depthWrite: false }));
    this.staffAuraVoid.visible = false;
    this.staffAuraMotes = Array.from({ length: 3 }, () => {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), auraMat(0.9));
      m.renderOrder = 102;
      m.frustumCulled = false;
      this.staffAuraGroup.add(m);
      return m;
    });
    for (const part of [this.staffAuraCore, this.staffAuraHalo, this.staffAuraRing, this.staffAuraVoid]) {
      part.renderOrder = 102;
      part.frustumCulled = false;
    }
    this.staffAuraGroup.add(this.staffAuraCore, this.staffAuraHalo, this.staffAuraRing, this.staffAuraVoid);
    this.mesh.add(this.staffAuraGroup);
    this.staffTipCache = new Map();
    this.staffAuraSpec = null;
    this.setLook(look);
    this.rest();
    camera.add(this.group);
  }

  /**
   * Updates the bare-hand voxel geometry colors to match the player's current appearance.
   *
   * How: Hashes the resolved skin and sleeve colors into `lookKey`, rebuilding and disposing the old
   * hand geometry only when either color actually changes.
   * Why: Character customization and crafted outfits change skin and sleeve tones mid-session.
   * Benefits: Keeps the first-person arm visually synchronized with the character model without
   * rebuilding geometry every frame.
   *
   * @param {object} [look=DEFAULT_LOOK] - Player appearance configuration.
   * @returns {void}
   */
  setLook(look = DEFAULT_LOOK) {
    const skin = look?.skin ?? DEFAULT_LOOK.skin;
    const sleeve = (look?.outfit && OUTFITS[look.outfit]?.primary) || look?.shirt || DEFAULT_LOOK.shirt;
    const nextKey = `${skin}:${sleeve}`;
    if (nextKey === this.lookKey) return;
    this.lookKey = nextKey;
    const old = this.hand.geometry;
    this.hand.geometry = buildHandGeometry(look);
    old?.dispose();
  }

  /**
   * Resets the active viewmodel (`mesh` and `hand`) to its exact resting position and orientation.
   *
   * How: Delegates to `aimBow()` when holding a bow/crossbow, or applies the exact `REST_TOOL`,
   * `REST_ITEM`, and `REST_HAND` transforms and rotation orders.
   * Why: Guarantees that once a swing finishes (`swing === 0`), the viewmodel snaps to deterministic
   * resting coordinates with zero accumulated floating-point drift.
   * Benefits: Keeps resting alignment crisp and predictable across repeated swings and tests.
   *
   * @returns {void}
   */
  rest() {
    const handPose = this.isGrip ? REST_HOLD_HAND : this.isGrimoire ? REST_CASTING_HAND : REST_HAND;
    this.hand.position.set(...handPose.pos);
    this.hand.rotation.order = handPose.order;
    this.hand.rotation.set(...handPose.rot);
    if (this.isBow) return this.aimBow();
    if (this.chop) return placeChop(this, this.chop, 1);
    const pose = this.isGrimoire ? REST_BOOK : this.isArrow ? REST_ARROW : this.isStaff ? REST_STAFF : this.isTool ? REST_TOOL : REST_ITEM;
    this.mesh.position.set(...pose.pos);
    this.mesh.rotation.order = pose.order;
    this.mesh.rotation.set(...pose.rot);
  }

  // The bow, between resting and fully drawn; a fully drawn bow trembles a little, and a shot kicks.
  aimBow() {
    const shake = this.draw >= 1 ? Math.sin(this.clock * 43) * 0.004 : 0;
    if (this.isCrossbow) {
      const [x, y, z] = CROSSBOW_REST.at;
      this.mesh.position.set(x, y, z + this.kick * 0.09);
      this.mesh.rotation.order = 'ZYX';
      this.mesh.rotation.set(-this.kick * 0.25, CROSSBOW_REST.turn, CROSSBOW_REST.cant);
      return;
    }
    // the bow comes up beside the crosshair early in the draw, then holds there while the string comes back
    const k = smooth(this.aim), lerp = (a, b) => a + (b - a) * k;
    const [x0, y0, z0] = BOW_REST.at, [x1, y1, z1] = BOW_DRAWN.at;
    this.mesh.position.set(lerp(x0, x1) + shake, lerp(y0, y1) + shake * 0.6, lerp(z0, z1) + this.kick * 0.06);
    BOW_YAW.setFromAxisAngle(AXIS_Y, Math.PI / 2 + BOW_REST.yaw);
    BOW_ROLL.setFromAxisAngle(AXIS_Z, BOW_REST.roll);
    BOW_PITCH.setFromAxisAngle(AXIS_Z, -BOW_REST.pitch);
    this.mesh.quaternion.copy(BOW_ROLL).multiply(BOW_YAW).multiply(BOW_PITCH).slerp(BOW_AIMED, k);
    if (this.kick) this.mesh.quaternion.multiply(BOW_PITCH.setFromAxisAngle(AXIS_Z, this.kick * 0.2)); // the shot jolts the top back
  }

  // The string bends back with the draw and snaps forward on release; the arrow rides on its nock.
  poseBowString(dt) {
    if (!this.bowString.group.visible) return;
    this.bowString.pose(this.draw, dt);
    this.nock.position.set(this.bowString.nockX + ARROW_LENGTH, this.bowString.nockY, this.bowString.top.z);
  }

  // How far the bow in hand is drawn (0 to 1), and which arrow is on the string (null: none shown).
  setDraw(share, arrowId = null, arrowShape = null) {
    this.draw = this.isBow && !this.isCrossbow ? Math.max(0, Math.min(1, share)) : 0;
    const show = !!(this.draw > 0 && arrowId && (arrowShape || ARROW_LOOKS[arrowId]));
    this.nock.visible = show;
    if (!show) return;
    if (!this.nockShapes.has(arrowId)) {
      // one arrow, lying along the bow's +x, the way it shoots, with the tip at the origin
      const g = toGeometry(ARROW_LOOKS[arrowId] ? singleArrow(arrowId, 0.1) : arrowShape).clone();
      g.computeBoundingBox();
      const length = (g.boundingBox.max.y - g.boundingBox.min.y) || 1;
      g.translate(0, -g.boundingBox.max.y, 0);
      g.scale(ARROW_LENGTH / length, ARROW_LENGTH / length, ARROW_LENGTH / length);
      g.rotateZ(-Math.PI / 2);
      this.nockShapes.set(arrowId, g);
    }
    this.nock.geometry = this.nockShapes.get(arrowId);
    this.poseBowString(0);
  }

  startShot() {
    if (this.mesh.visible && this.isBow) this.kick = 1;
    this.nock.visible = false;
  }

  // Watering and filling with the thing in hand. 'pour': brought in and tipped forward, spout down.
  // 'fill': lowered out of sight into the water, held there, and lifted back.
  startWaterWork(kind, duration) {
    if (!this.mesh.visible || this.isBow) return;
    this.work = kind;
    this.workSpan = this.workLeft = duration;
  }

  poseWaterWork(dt) {
    this.workLeft = Math.max(0, this.workLeft - dt);
    const t = 1 - this.workLeft / this.workSpan;
    const lift = Math.min(1, t / 0.18) * Math.min(1, (1 - t) / 0.14);
    if (this.work === 'pour') {
      const tip = Math.max(0, Math.min(1, (t - 0.12) / 0.18)) * (1 - Math.max(0, Math.min(1, (t - 0.8) / 0.14)));
      this.mesh.position.x -= 0.1 * lift;
      this.mesh.position.y += 0.04 * lift;
      this.mesh.rotation.z -= 1.0 * tip;
    } else {
      const under = Math.max(0, Math.min(1, (t - 0.12) / 0.2)) * (1 - Math.max(0, Math.min(1, (t - 0.66) / 0.2)));
      this.mesh.position.y -= 0.42 * under;
      this.mesh.position.z += 0.06 * under;
      this.mesh.rotation.z -= 0.9 * under;
      this.mesh.position.x += Math.sin(t * 40) * 0.006 * under; // a slosh while it fills
    }
  }

  /**
   * Synchronizes the first-person viewmodel with the currently equipped hotbar item.
   *
   * How: Hides `mesh` and shows `hand` when `id` is null; otherwise caches a normalized geometry
   * keyed by `(id, kindTag)` supporting `'bow'`, `'staff'`, `'arrow'`, `'tool'`, and `'item'`.
   * Staves pivot at 36% shaft height so the crystal head rises cleanly in view, and arrows render
   * as a single crisp arrow via `singleArrow()` pivoted along the shaft instead of a 3-arrow icon.
   * Why: Switching hotbar slots happens constantly during gameplay, so geometries must be cached
   * and reused without recreating buffers or mis-orienting staves and arrows.
   * Benefits: Zero allocation after first equip, natural grip pivots for staves/arrows/tools, and
   * seamless fallback to the player's bare hand when empty-handed.
   *
   * @param {string|null} id - Item identifier from `ITEMS`, or null for bare hands.
   * @param {'bow'|'staff'|'arrow'|boolean} [isTool=false] - Grip profile from `heldGripKind()`.
   * @returns {void}
   */
  setHeld(id, isTool = false) {
    const nextKey = id ? `${id}:${isTool}` : null;
    if (nextKey !== this.equipKey) {
      if (this.equipKey !== undefined) this.equip = 1; // not on the very first call
      this.equipKey = nextKey;
      this.aim = 0;
    }
    if (!id) {
      this.heldKey = null;
      this.isGrip = false;
      this.isGrimoire = false;
      this.chop = null;
      this.placeMesh();
      this.isTool = false;
      this.isBow = false;
      this.isCrossbow = false;
      this.bowString.group.visible = false;
      this.isStaff = false;
      this.isArrow = false;
      this.staffAuraSpec = null;
      this.staffAuraGroup.visible = false;
      this.mesh.visible = false;
      this.nock.visible = false;
      this.hand.visible = true;
      if (this.swing <= 0) this.rest();
      return;
    }
    const kindTag = isTool === 'bow' ? 'bow' : isTool === 'staff' ? 'staff' : isTool === 'arrow' ? 'arrow' : isTool ? 'tool' : 'item';
    const key = `${id}:${kindTag}`;
    this.isBow = kindTag === 'bow';
    this.isCrossbow = this.isBow && isCrossbow(id);
    const bow = this.isBow && !this.isCrossbow;
    this.isStaff = kindTag === 'staff';
    this.isArrow = kindTag === 'arrow';
    this.isTool = !!isTool;
    this.isGrimoire = this.isStaff && isGrimoire(id);
    this.isGrip = kindTag === 'arrow' || kindTag === 'item'; // an arrow or a block sits on the fist; a tool is shown alone
    // an axe, pickaxe, shovel or hoe is held in the fist and chops across the crosshair (tool-chop.js)
    this.chop = kindTag === 'tool' ? chopKind(ITEMS[id]) : null;
    if (!this.cache.has(key)) {
      const source = this.isArrow && ARROW_LOOKS[id] ? singleArrow(id, 0.1) : this.itemModels.get(id);
      let geometry = toGeometry(source).clone();
      const cut = bow ? cutBowString(geometry) : null;
      if (cut) geometry = cut.body;
      geometry.computeBoundingBox();
      const bounds = geometry.boundingBox;
      const size = bounds.getSize(new THREE.Vector3());
      const centre = bounds.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const targetSize = this.isGrimoire ? 0.24 : this.isBow ? BOW_SIZE : this.isStaff ? staffLength(id) : this.isArrow ? 0.5 : this.isTool ? 0.84 : 0.2;
      const scale = targetSize / maxDim;
      // Tools, staves, and arrows pivot along their shaft/grip so swings and casts arc from the hand.
      let pivotY = this.isGrimoire ? centre.y
        : kindTag === 'staff' ? bounds.min.y + size.y * 0.36
          : kindTag === 'arrow' ? bounds.min.y + size.y * 0.3
            : kindTag === 'tool' ? bounds.min.y + size.y * 0.1
              : bounds.min.y; // an item sits on the fist
      // a tool is held by its handle: centred on the lowest voxels, not the middle of its head
      let px = centre.x, pz = centre.z;
      if (kindTag === 'tool') {
        const pos = geometry.getAttribute('position');
        let hx = 0, hz = 0, n = 0;
        for (let i = 0; i < pos.count; i++) {
          if (pos.getY(i) > bounds.min.y + size.y * 0.12) continue;
          hx += pos.getX(i); hz += pos.getZ(i); n++;
        }
        if (n) { px = hx / n; pz = hz / n; }
      }
      const grip = bow ? bowGrip(geometry) : null; // a bow is held by its grip, mid-stave
      if (grip) ({ x: px, y: pivotY, z: pz } = grip);
      geometry.translate(-px, -pivotY, -pz);
      geometry.scale(scale, scale, scale);
      if (cut) {
        const voxel = 0.1 * scale;
        const top = cut.top.sub(grip).multiplyScalar(scale), bottom = cut.bottom.sub(grip).multiplyScalar(scale);
        // drawn, the nock comes back until the arrow's tip rests on the grip
        this.bowFits.set(key, { top, bottom, thickness: voxel * 0.35, nockY: voxel, drawLength: Math.max(0.05, ARROW_LENGTH + top.x - voxel) });
      }
      geometry.computeBoundingBox();
      this.staffTipCache.set(key, id === 'cinder_grimoire' ? geometry.boundingBox.max.y * 0.55 : geometry.boundingBox.max.y * 0.86);
      this.cache.set(key, geometry);
    }
    this.heldKey = key;
    this.mesh.geometry = this.cache.get(key);
    this.mesh.visible = true;
    this.hand.visible = this.isGrip || this.isGrimoire || !!this.chop;
    this.placeMesh();
    this.mesh.scale.setScalar(this.isCrossbow ? 1.3 : 1);
    if (!bow) this.nock.visible = false;
    const fit = bow && this.bowFits.get(key);
    if (!fit) this.bowString.group.visible = false;
    else if (!this.bowString.group.visible || this.bowString.fitKey !== key) {
      this.bowString.fit(fit.top, fit.bottom, fit.thickness, fit.nockY, fit.drawLength);
      this.bowString.fitKey = key;
      this.poseBowString(0);
    }
    this.staffAuraSpec = this.isStaff ? staffAuraSpec(id) : null;
    this.staffAuraGroup.visible = !!(this.isStaff && this.staffAuraSpec);
    if (this.staffAuraGroup.visible) {
      const aura = this.staffAuraSpec;
      // a grimoire's spell hovers over the open hand, a staff's at its tip
      (this.isGrimoire ? this.grip : this.mesh).add(this.staffAuraGroup);
      if (this.isGrimoire) this.staffAuraGroup.position.set(0, 0.2, 0);
      else this.staffAuraGroup.position.set(0, this.staffTipCache.get(key) ?? 0.28, 0);
      this.staffAuraGroup.scale.setScalar((aura.scale ?? 1) * (this.isGrimoire ? 2.6 : staffLength(id) / OLD_STAFF));
      this.staffAuraCore.material.color.setHex(aura.color);
      this.staffAuraHalo.material.color.setHex(aura.color);
      this.staffAuraRing.material.color.setHex(aura.accent);
      this.staffAuraRing.visible = !this.isGrimoire; // an orb in the hand, no halo ring
      setOrbSolid([this.staffAuraCore, this.staffAuraHalo, ...this.staffAuraMotes], this.isGrimoire);
      this.staffAuraVoid.visible = !!aura.voidCore;
      this.staffAuraMotes.forEach((m, i) => { m.material.color.setHex(i % 2 ? aura.accent : aura.color); m.scale.setScalar(1); });
    }
    if (this.swing <= 0) this.rest();
  }

  // One stroke of the sword arts: wind up, cut through fast, then settle back to the corner.
  swordArt(t) {
    const art = SWORD_ARTS[this.combo ?? 0] ?? SWORD_ARTS[0];
    const rest = REST_TOOL;
    const ease = (k) => k * k * (3 - 2 * k);
    let a, b, k;
    if (t < 0.18) { a = rest; b = art.wind; k = ease(t / 0.18); }
    else if (t < 0.48) { a = art.wind; b = art.cut; k = 1 - Math.pow(1 - (t - 0.18) / 0.3, 2.2); }
    else { a = art.cut; b = rest; k = ease((t - 0.48) / 0.52); }
    const mix = (u, v) => u + (v - u) * k;
    this.mesh.position.set(mix(a.pos[0], b.pos[0]), mix(a.pos[1], b.pos[1]), mix(a.pos[2], b.pos[2]));
    this.mesh.rotation.set(mix(a.rot[0], b.rot[0]), mix(a.rot[1], b.rot[1]), mix(a.rot[2], b.rot[2]));
  }

  // A gripped tool rides in the fist; anything else hangs off the viewmodel group on its own.
  placeMesh() {
    const parent = this.isGrip ? this.grip : this.group;
    if (this.mesh.parent !== parent) parent.add(this.mesh);
  }

  /**
   * Starts a first-person swinging animation for attacking, digging, or mining.
   *
   * How: Activates `swing = 1` whenever either a non-bow item or the bare hand is active, storing
   * the swing profile (`'attack'`, `'dig'`, or `'mine'`) and pacing duration slightly inside `duration`.
   * Why: Keeps continuous swings synced to `game.swingTime` (including swift enhancements) and ensures
   * empty-handed punching/digging/mining animates identically to tool swings.
   * Benefits: Responsive visual feedback across every melee, digging, mining, and air-swing action.
   *
   * @param {'attack'|'dig'|'mine'|string} [kind='attack'] - Swing motion profile to animate.
   * @param {number} [duration=0.28] - Cooldown window in seconds used to pace the swing arc.
   * @returns {void}
   */
  startSwing(kind = 'attack', duration = 0.28) {
    if (this.isBow || (!this.mesh.visible && !this.hand.visible)) return;
    this.swingKind = SWING_PROFILES[kind] ? kind : 'attack';
    if (this.swingKind === 'attack') {
      this.combo = this.clock - (this.lastAttack ?? -Infinity) < COMBO_WINDOW ? ((this.combo ?? -1) + 1) % SWORD_ARTS.length : 0;
      this.lastAttack = this.clock;
    }
    this.swingDuration = Math.max(0.12, (duration || 0.28) * 0.92);
    this.swing = 1;
  }

  /**
   * Advances the active first-person viewmodel animations (swing arc, bow kick, and draw shake).
   *
   * How: Steps `swing` and `kick` timers, resets to the canonical resting pose, and if `swing > 0`
   * applies an asymmetric fast-strike/smooth-return envelope (`sin(t^0.72 * PI)`) plus a brief
   * early wind-up to either the held item or the bare hand according to `swingKind`.
   * Why: Applying offsets on top of `rest()` each frame prevents cumulative drift and cleanly handles
   * mid-swing item swaps or framerate spikes.
   * Benefits: Crisp, weightful motion for attacks, digging, and mining that always returns exactly to rest.
   *
   * @param {number} dt - Frame delta time in seconds.
   * @returns {void}
   */
  update(dt) {
    dt = Math.max(0, dt || 0); // a stalled frame clock can hand back a negative step
    this.clock += dt;
    const step = dt / (this.swingDuration || 0.28);
    this.swing = Math.max(0, this.swing - step);
    this.kick = Math.max(0, this.kick - dt * 5);
    // up to the aim quickly once drawing starts, back down to rest more gently after the shot
    this.aim += ((this.draw > 0 ? 1 : 0) - this.aim) * (1 - Math.exp(-dt * (this.draw > 0 ? 14 : 6)));
    this.rest();
    this.poseBowString(dt);
    if (this.workLeft > 0) {
      if (this.mesh.visible) return void this.poseWaterWork(dt);
      this.workLeft = 0; // the can was put away part-way through
    }
    if (this.swing > 0 && !this.isBow) {
      const t = 1 - this.swing;
      const strike = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const wind = t < 0.22 ? Math.sin((t / 0.22) * Math.PI) : 0;
      const profile = SWING_PROFILES[this.swingKind] ?? SWING_PROFILES.attack;
      if (this.chop && this.mesh.visible) {
        placeChop(this, this.chop, t); // every swing of a chopping tool is the same chop, attacks included
      } else if (this.isTool && !this.isArrow && !this.isStaff && this.mesh.visible && this.swingKind === 'attack') {
        this.swordArt(t);
      } else if (this.isGrip) {
        // the whole forearm swings the tool, and the wrist snaps it through at the strike
        const cfg = this.isTool && !this.isArrow ? profile.tool : profile.hand;
        this.hand.position.x += cfg.pos[0] * strike;
        this.hand.position.y += cfg.pos[1] * strike + cfg.windY * wind;
        this.hand.position.z += cfg.pos[2] * strike;
        this.hand.rotation.x += cfg.rot[0] * strike - 0.5 * strike;
        this.hand.rotation.y += cfg.rot[1] * strike * 0.5;
        this.hand.rotation.z += cfg.rot[2] * strike * 0.45 + cfg.windZ * wind;
        this.mesh.rotation.x += -0.55 * strike + 0.3 * wind;
        this.mesh.rotation.z += cfg.rot[2] * 0.25 * strike;
      } else if (this.isGrimoire) {
        const cfg = profile.hand; // the casting hand thrusts the orb forward; the book stays afloat
        this.hand.position.x += cfg.pos[0] * strike * 0.6;
        this.hand.position.y += cfg.pos[1] * strike + cfg.windY * wind + 0.06 * strike;
        this.hand.position.z += cfg.pos[2] * strike * 1.3;
        this.hand.rotation.x += cfg.rot[0] * strike * 0.5;
      } else if (this.mesh.visible) {
        const cfg = this.isStaff ? (profile.staff ?? profile.tool)
          : this.isArrow ? (profile.arrow ?? profile.item)
            : this.isTool ? profile.tool : profile.item;
        this.mesh.position.x += cfg.pos[0] * strike;
        this.mesh.position.y += cfg.pos[1] * strike + cfg.windY * wind;
        this.mesh.position.z += cfg.pos[2] * strike;
        this.mesh.rotation.x += cfg.rot[0] * strike;
        this.mesh.rotation.y += cfg.rot[1] * strike;
        this.mesh.rotation.z += cfg.rot[2] * strike + cfg.windZ * wind;
      } else if (this.hand.visible) {
        const cfg = profile.hand;
        this.hand.position.x += cfg.pos[0] * strike;
        this.hand.position.y += cfg.pos[1] * strike + cfg.windY * wind;
        this.hand.position.z += cfg.pos[2] * strike;
        this.hand.rotation.x += cfg.rot[0] * strike;
        this.hand.rotation.y += cfg.rot[1] * strike;
        this.hand.rotation.z += cfg.rot[2] * strike + cfg.windZ * wind;
      }
    }
    if (this.isGrimoire && this.mesh.visible) {
      const t = this.clock;
      this.mesh.position.y += Math.sin(t * 2.2) * 0.018;
      this.mesh.rotation.y += Math.sin(t * 0.9) * 0.1;
      this.mesh.rotation.x += Math.sin(t * 1.7) * 0.04;
    }
    this.equip = Math.max(0, this.equip - dt / EQUIP_TIME);
    const e = this.equip * this.equip; // comes up fast and settles
    this.group.position.set(this.groupRest[0], this.groupRest[1] - 0.42 * e, this.groupRest[2]);
    this.group.rotation.set(-0.5 * e, 0, 0);
    if (this.staffAuraGroup.visible) {
      const t = this.clock;
      const pulse = 1 + Math.sin(t * 5.2) * 0.14;
      this.staffAuraCore.rotation.set(t * 1.4, t * 2.1, t * 0.8);
      this.staffAuraCore.scale.setScalar(pulse);
      this.staffAuraHalo.rotation.y = -t * 1.3;
      this.staffAuraHalo.scale.setScalar(0.95 + Math.cos(t * 3.8) * 0.15);
      this.staffAuraRing.rotation.x = Math.PI / 2 + Math.sin(t * 1.9) * 0.32;
      this.staffAuraRing.rotation.z = t * (this.staffAuraSpec?.voidCore ? 2.8 : 1.5);
      this.staffAuraMotes.forEach((m, i) => {
        const a = t * (this.staffAuraSpec?.voidCore ? -3.2 : 2.3) + (i * Math.PI * 2) / 3;
        const r = this.staffAuraSpec?.voidCore ? 0.1 : 0.085;
        m.position.set(Math.cos(a) * r, Math.sin(t * 3.5 + i * 1.6) * 0.032, Math.sin(a) * r);
        m.rotation.y = a;
      });
      if (this.isGrimoire && grimoireElement(this.heldKey?.split(':')[0]) === 'fire') {
        // a fireball: flames lick up off the orb and shrink as they rise
        this.staffAuraMotes.forEach((m, i) => {
          const k = (t * 1.8 + i / this.staffAuraMotes.length) % 1, a = i * 2.4 + t;
          m.position.set(Math.cos(a) * 0.035 * (1 - k), 0.025 + k * 0.13, Math.sin(a) * 0.035 * (1 - k));
          m.scale.setScalar(1.5 * (1 - k) + 0.2);
        });
      }
    }
  }

  /**
   * Disposes all GPU geometries and materials owned by the first-person viewmodel and detaches it.
   *
   * How: Removes `group` from the camera, disposes mesh/hand/nock materials and hand geometry, and
   * clears all cached item and arrow geometries.
   * Why: Prevents WebGL buffer/material leaks when scenes or test harnesses are torn down.
   * Benefits: Clean memory lifecycle verified by unit tests.
   *
   * @returns {void}
   */
  dispose() {
    this.group.removeFromParent();
    this.mesh.material.dispose();
    this.hand.material.dispose();
    this.nock.material.dispose();
    this.bowString.upper.material.dispose();
    this.hand.geometry.dispose();
    for (const part of [this.staffAuraCore, this.staffAuraHalo, this.staffAuraRing, this.staffAuraVoid, ...this.staffAuraMotes]) {
      part.geometry.dispose();
      part.material.dispose();
    }
    for (const geometry of this.cache.values()) geometry.dispose();
    this.cache.clear();
    for (const geometry of this.nockShapes.values()) geometry.dispose();
    this.nockShapes.clear();
  }
}
