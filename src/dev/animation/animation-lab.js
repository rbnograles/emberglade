import * as THREE from 'three';
import { FirstPersonItem, placeFirstPersonCamera } from '../../render/cameras/firstperson.js';
import { PlayerModel, heldGripKind } from '../../render/characters/characters.js';
import { buildModels, buildItemModels } from '../../render/engine/models.js';
import { DEFAULT_LOOK } from '../../game/equipment/looks.js';
import { ITEMS } from '../../game/equipment/items.js';
import { MOTION_DEFAULTS, createLabMotion } from './lab-motion.js';
import { applyLabPose, releaseSwordPose, rootAt, strokeInfo, stanceFor, weaponStance } from '../../render/characters/sword-poses.js';
import { settings, saveSwordMotion } from '../../core/settings.js';
import { SlamBurst } from './lab-fx.js';
import { BladeTrail, findTip } from './lab-trail.js';
import { chopKind, placeChop } from '../../render/effects/tool-chop.js';
import { Feel, popScale } from '../../render/effects/feel.js';
import { CAST, FogPuffs, MagicBolts, TipGlow, castPhase, isCaster, poseStaffFP, poseStaffHero } from './lab-staff.js';
import { RingBurst, SPEAR_COMBO, SpearCombo, ThrustTrail, isSpear, poseSpearFP, poseSpearHero, releaseSpearPose, spearRootAt, thrustHits, thrustTrailing } from './lab-spear.js';
import './animation-lab.css';

// Animation spike: never imports main, Game, cloud or save. It reads and writes only the sword
// motion in the game's settings (Save to game).
document.body.innerHTML = `
  <header><div><small>EMBERGLADE / EXPERIMENTS</small><h1>Motion lab</h1></div><a href="/">Back to game ↗</a></header>
  <main>
    <div class="stage">
      <canvas tabindex="0" aria-label="Animation playground. WASD to move, drag to look, Space to jump, F to swing."></canvas>
      <div class="badge">01 / TRAINING GROUND · NO SAVES</div>
      <div class="hint">Click or F to swing · Drag to look · WASD move · Shift run · Space jump</div>
      <div class="crosshair"></div><div class="status" role="status">Preparing models…</div>
    </div>
    <aside aria-label="Animation controls">
      <section><h2>Preview</h2>
        <label>Weapon<select id="weapon"><option value="iron_sword">Iron sword (drawn)</option><option value="silver_rapier">Silver rapier (low guard)</option><option value="b_greatsword">Knight's claymore (two-handed)</option><option value="dawnbreaker_blade">Dawnbreaker greatsword (two-handed)</option><option value="sparkreed_katana">Sparkreed katana (draw)</option><option value="stormline_katana">Stormline katana (draw)</option><option value="nightbolt_katana">Nightbolt katana (draw)</option><option value="stone_axe">Stone axe</option><option value="stone_pickaxe">Stone pickaxe</option><option value="shovel">Shovel</option><option value="hoe">Hoe</option><option value="arcane_staff">Arcane staff</option><option value="hunting_bow">Hunting bow</option><option value="longbow">Longbow</option><option value="copper_spear">Copper spear (two-handed thrust)</option><option value="vanguard_banner_spear">Vanguard banner-spear (two-handed thrust)</option><option value="">Bare hand</option></select></label>
        <div class="row"><button id="first" aria-pressed="false">First person</button><button id="third" aria-pressed="true">Third person</button></div>
        <label>Sword stance<select id="stance"><option value="drawn">Drawn (mid guard)</option><option value="low">Low guard (tip to the ground)</option><option value="great">Two-handed long sword (3rd cut: leap slam)</option><option value="iai">Draw from the sheath (iai)</option><option value="middle">Katana: middle stance</option><option value="high">Katana: high stance</option><option value="sheathed">Katana: sheathed stance (dash, snap)</option></select></label>
        <label>Presentation<select id="presentation"><option value="fluid">Fluid prototype</option><option value="current">Current game</option></select></label>
        <p class="note">Full-body wind-up, cuts and recovery in third person. Visible grip and spring motion in first person. Drag to orbit the character.</p>
      </section>
      <section><h2>Try the motion</h2>
        <label>Locomotion<select id="locomotion"><option value="0">Idle / manual movement</option><option value="3">Walk in place</option><option value="6">Run in place</option></select></label>
        <div class="row"><button id="swing" class="primary">Swing / F</button><button id="jump">Jump</button><button id="inspect" aria-pressed="false">Inspect</button></div>
        <div class="row"><button id="loop" aria-pressed="false">Loop swings</button><button id="pause" aria-pressed="false">Pause</button></div>
        <div class="row"><button id="trail" aria-pressed="true">Blade trail</button><button id="impact" aria-pressed="true">Impact</button></div>
        <p class="note">Press again during the recovery to chain the next cut. Impact adds hit-stop and shake when a cut lands on the dummy.</p>
        <label>Playback speed<select id="timeScale"><option value="1">1× normal</option><option value="0.5">0.5× slow</option><option value="0.25">0.25× slow</option></select></label>
      </section>
      <section><h2>Full-body feel</h2><div id="body-sliders"></div></section>
      <section><h2>Weapon placement</h2><div id="placement-sliders"></div>
        <p class="note">Third person. Tip angle and heading turn the stance's rest guard; the cuts keep their arcs.</p>
      </section>
      <section><h2>In the game</h2>
        <div class="row"><button id="save-game" class="primary">Save to game</button><button id="clear-game">Use the game's swing</button><button id="reset-game">Reset to default</button></div>
        <p class="note" id="game-note" role="status"></p>
      </section>
      <section><h2>First-person feel</h2><div id="motion-sliders"></div>
        <details><summary>Grip placement</summary><div id="grip-sliders"></div><p class="note">The fist stays attached to the weapon's grip throughout each stroke.</p></details>
        <div class="row"><button id="reset">Reset tuning</button><button id="export">Export tuning</button></div>
        <textarea class="export" aria-label="Exported animation tuning" readonly hidden></textarea>
        <p class="note" id="export-note">Tuning lasts for this visit. Export a preset to keep it.</p>
      </section>
    </aside>
  </main>`;

const $ = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas');
const stage = document.querySelector('.stage');
const status = document.querySelector('.status');
const tuning = { ...MOTION_DEFAULTS, ...(settings.swordMotion?.off ? {} : settings.swordMotion ?? {}) }; // start from what the game uses
let motion = createLabMotion(tuning);
const state = { weapon: 'iron_sword', third: true, fluid: true, paused: false, loop: false, inspect: false, trail: true, impact: true, queued: false, rest: 0, speed: 0, yaw: 0, orbit: 2.88, pitch: 0, clock: 0, height: 0, verticalSpeed: 0, attacks: 0, stroke: 1, combo: -1, damage: 0 };
const position = new THREE.Vector3(0, 0, 5);
const keys = new Set();
let lookX = 0, lookY = 0, drag = null, loopClock = 0, inspectBlend = 0;
let motionOffset = { x: 0, y: 0, roll: 0, speed: 0 };
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#b7c8be');
scene.fog = new THREE.Fog('#b7c8be', 22, 65);
const camera = new THREE.PerspectiveCamera(72, 1, 0.03, 100);
scene.add(camera, new THREE.HemisphereLight(0xf3f1d7, 0x536c59, 2.5));
const sun = new THREE.DirectionalLight(0xffedca, 3.2);
sun.position.set(-9, 16, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20 });
sun.shadow.normalBias = 0.025;
scene.add(sun);

/**
 * How: Adds a shaded box to the fixed preview stage.
 * Why: Simple props make scale, movement and weapon silhouettes easy to judge.
 * Benefits: No terrain generation or world/save dependencies.
 * @param {number[]} size Box dimensions.
 * @param {number[]} at Position.
 * @param {number} color Surface color.
 * @returns {THREE.Mesh} Created prop.
 */
const solids = []; // props a magic bolt stops on (the ground slabs are left out: the bolt tests y 0)
function box(size, at, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
  mesh.position.set(...at);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  if (at[1] > 0) solids.push({ box: new THREE.Box3().setFromObject(mesh), target: false });
  return mesh;
}
box([90, 0.2, 90], [0, -0.11, 0], 0x899c79);
box([20, 0.12, 20], [0, -0.06, 0], 0xb2ad91);
const grid = new THREE.GridHelper(20, 20, 0x7c8874, 0x9c9d82);
grid.position.y = 0.007;
scene.add(grid);
for (let i = -2; i <= 2; i++) {
  box([0.22, 1.15, 0.22], [i * 4, 0.57, -10], 0x6d6249);
  if (i < 2) box([4, 0.12, 0.12], [i * 4 + 2, 0.85, -10], 0x8b7b58);
}
for (const x of [-5, 0, 5]) {
  box([0.18, 1.7, 0.18], [x, 0.85, -4], 0x685740);
  box([0.9, 0.85, 0.24], [x, 1.25, -4], 0xb28e62);
  box([0.35, 0.35, 0.04], [x, 1.25, -3.85], 0x784c3b);
  box([1.35, 0.13, 0.17], [x, 1.3, -4], 0x685740);
}
for (let i = 0; i < 12; i++) {
  const a = i * Math.PI / 6;
  const x = Math.cos(a) * 25, z = Math.sin(a) * 25;
  box([0.55, 3.5, 0.55], [x, 1.75, z], 0x76634c);
  box([3.8, 3, 3.8], [x, 4.3, z], i % 2 ? 0x627c5c : 0x72885e);
}

const itemModels = buildItemModels(buildModels());
const itemDef = (id) => ITEMS[id];
const fp = new FirstPersonItem(camera, itemModels, DEFAULT_LOOK);
const hero = new PlayerModel(DEFAULT_LOOK, itemModels);
scene.add(hero.group);
const handOffset = new THREE.Vector3();
// The lab's viewmodel group sits at the game's rest plus the default grip offset; the chop takes that back out.
const chopShift = new THREE.Vector3(-MOTION_DEFAULTS.x, -MOTION_DEFAULTS.y, -MOTION_DEFAULTS.z);
const wrist = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.45, 0, 0));
const trail = new BladeTrail(scene);
const tips = new Map();
const feel = new Feel({ settings: { shake: 0.7, reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches } });
const REACH = 1.75; // how far a cut lands, from the hero's feet to the dummy's post
const slam = new SlamBurst(scene);

// A training dummy just in front of the start, so cuts have something to land on.
const dummy = new THREE.Group();
const dummyFlash = [];
for (const [size, at, color] of [[[0.18, 1.6, 0.18], [0, 0.8, 0], 0x685740], [[0.8, 0.8, 0.34], [0, 1.15, 0], 0xb28e62],
  [[0.42, 0.42, 0.42], [0, 1.78, 0], 0xc9a675], [[1.2, 0.13, 0.17], [0, 1.3, 0], 0x685740]]) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...at);
  mesh.castShadow = mesh.receiveShadow = true;
  dummy.add(mesh);
  dummyFlash.push(material);
}
dummy.position.set(0, 0, 3.4);
scene.add(dummy);
let dummyHit = Infinity;
const dummyBox = new THREE.Box3().setFromObject(dummy);

// The staff: fog and glow at its tip, and the bolts it casts.
const fog = new FogPuffs(scene);
const tipGlow = new TipGlow(scene);
const bolts = new MagicBolts(scene, fog);
const tipAt = new THREE.Vector3(), aim = new THREE.Vector3();
let castReady = false; // the cast passed its release this step: fire once the pose is placed

// The spear: its three-hit combo, a trail for each step, the lunge's ring burst, and the hit each
// step checks at full extension.
const spearCombo = new SpearCombo();
const spearTrails = SPEAR_COMBO.map((step) => new ThrustTrail(scene, step.trail));
const spearRing = new RingBurst(scene);
const spearTip = new THREE.Vector3(), spearAim = new THREE.Vector3();
let thrustReady = -1; // the step that reached full extension this frame: its hit is checked once the pose is placed
let aimYaw = 0; // the spear's aim: it follows the view, and holds still through each step's active phase
let spearTravel = 0; // how far the step under way has carried the body so far
const SHAFT_BACK = 1; // the hit line starts this far back along the shaft from the tip
// The heavy lunge pushes the dummy back; it then slides back to its post.
const dummyHome = dummy.position.clone(), knock = { age: Infinity, dir: new THREE.Vector3(), far: 0 };

// Crossfade from the pose on screen when a cut is cancelled into the next, so it never snaps.
const BLEND_TIME = 0.08;
const blend = { items: [], age: BLEND_TIME };
function snapshotPose() {
  blend.items.length = 0;
  hero.frame.traverse((o) => blend.items.push([o, o.position.clone(), o.quaternion.clone()]));
  blend.age = 0;
}
function applyBlend(dt) {
  if (blend.age >= BLEND_TIME) return;
  blend.age += dt;
  const u = Math.min(1, blend.age / BLEND_TIME), stay = 1 - u * u * (3 - 2 * u);
  for (const [o, p, q] of blend.items) {
    o.position.lerp(p, stay);
    o.quaternion.slerp(q, stay);
  }
}

/** True when the weapon in hand is a staff that casts: no swing, no cut, no melee hit. */
const casting = () => !!state.weapon && isCaster(itemDef(state.weapon), hero);
/** True when the weapon in hand is a spear: it thrusts straight ahead, it never swings. */
const thrusting = () => !!state.weapon && isSpear(state.weapon);
/** Seconds one stroke takes in the presentation now shown. */
const isBow = () => !!itemDef(state.weapon)?.ranged;
/** True when the lab's fluid sword placement drives the weapon (not for a bow, which uses the game's, a casting staff, nor a spear). */
const swordFluid = () => state.fluid && !!state.weapon && !isBow() && !casting() && !thrusting();
const chainsCuts = () => state.third && swordFluid();
/** Seconds a bow takes to draw fully, as in the game. */
const drawTime = () => itemDef(state.weapon)?.ranged?.draw ?? 0.8;
const BOW_HOLD = 0.7; // seconds held at full draw before the lab lets the arrow go
/** Timing of the stroke under way: its hit, cancel point, length and whether it is the leap. */
const stroke = () => strokeInfo(stanceFor(hero, tuning), state.combo);
const strokeTime = () => (casting() ? CAST.time : !state.third ? 0.64 : chainsCuts() ? tuning.attackTime * stroke().time : 0.25);

/** Distance on the ground from the hero to the dummy's post. */
const dummyGap = () => Math.hypot(dummy.position.x - position.x, dummy.position.z - position.z);

/** True when the dummy stands within reach, in front of the hero. */
function inReach(ahead) {
  const gap = dummyGap();
  return gap <= REACH && ((dummy.position.x - position.x) * ahead.x + (dummy.position.z - position.z) * ahead.z) > 0.34 * gap;
}

/** Keeps the hero from walking through the dummy. */
function keepClear() {
  const gap = dummyGap();
  if (gap >= 0.8 || gap === 0) return;
  position.x = dummy.position.x + (position.x - dummy.position.x) / gap * 0.8;
  position.z = dummy.position.z + (position.z - dummy.position.z) / gap * 0.8;
}

/** The held weapon's tip in its own space, measured once per weapon and view. */
function tipOf(object) {
  const key = `${state.weapon}:${object.uuid}`;
  if (!tips.has(key)) tips.set(key, findTip(object));
  return tips.get(key);
}

/**
 * How: Resets active strokes before equipping both existing presentation rigs.
 * Why: Mid-swing swaps should not carry a sword pose into a tool or empty hand.
 * Benefits: Consistent side-by-side view comparisons.
 * @returns {void}
 */
function equip() {
  state.weapon = $('weapon').value;
  releaseSwordPose(hero);
  releaseSpearPose(hero); // the spear's stretched arm and the sword's placement go back to rest
  fp.swing = hero.swing = 0;
  state.stroke = 1;
  state.combo = -1;
  fp.lastAttack = -Infinity;
  state.queued = false;
  state.bow = null;
  blend.age = BLEND_TIME;
  trail.clear();
  for (const t of spearTrails) t.clear();
  spearRing.clear();
  spearCombo.reset();
  spearTravel = 0;
  const kind = heldGripKind(itemDef(state.weapon));
  fp.setHeld(state.weapon || null, kind);
  hero.setHeld(state.weapon || null, kind);
  delete hero.held.userData.labBase; // placement offsets start again from the new weapon's grip
  // each sword shows the attack pattern it has in the game
  if (state.weapon && (hero.heldStyle === 'sword' || hero.heldStyle === 'greatsword')) setStance(weaponStance(itemDef(state.weapon), hero.heldStyle));
  const verb = casting() ? 'cast' : thrusting() ? 'thrust' : 'swing';
  document.querySelector('.hint').textContent = `Click or F to ${verb} · Drag to look · WASD move · Shift run · Space jump`;
  canvas.setAttribute('aria-label', `Animation playground. WASD to move, drag to look, Space to jump, F to ${verb}.`);
  $('swing').textContent = `${verb[0].toUpperCase()}${verb.slice(1)} / F`;
  $('loop').textContent = `Loop ${verb}s`;
}

/**
 * How: Starts the existing action-specific clips on both rigs, rejecting overlapping strokes.
 * Why: This is a pose preview, not an alternative damage or combat simulation.
 * Benefits: Tool mining arcs remain distinguishable from the sword combo.
 * @returns {void}
 */
function attack() {
  if (state.paused) return;
  if (thrusting()) {
    // The spear's combo decides: start step 1, the next step inside the window, or keep the press.
    const before = spearCombo.t;
    if (spearCombo.press()) spearStarted(before);
    return;
  }
  if (isBow()) {
    // a bow draws, holds, then looses; a press while it is drawn waits for the next draw
    if (!state.bow) state.bow = { t: 0 };
    return;
  }
  if (casting()) {
    // A staff casts: a press during the cast is kept for its recovery.
    if (state.stroke < CAST.cancel) {
      if (state.stroke > 0.15) state.queued = true;
      return;
    }
    if (state.stroke < 1) snapshotPose();
    state.queued = false;
    state.rest = 0;
    state.stroke = 0;
    state.attacks++;
    return;
  }
  if (state.third && state.fluid && state.weapon) {
    // Combo: a press during the cut is kept for the recovery; one in the recovery chains at once.
    if (state.stroke < stroke().cancel) {
      if (state.stroke > 0.15) state.queued = true;
      return;
    }
    if (state.stroke < 1) snapshotPose();
  } else if (state.third ? hero.swing > 0 : fp.swing > 0) return;
  state.queued = false;
  if (state.rest > 0.6) state.combo = -1;
  state.rest = 0;
  fp.startSwing(itemDef(state.weapon)?.tool ? 'mine' : 'attack', 0.64);
  hero.startSwing();
  state.stroke = 0;
  state.combo = (state.combo + 1) % 3;
  state.attacks++;
}

/** A spear step has started: crossfade from the pose on screen and take the aim it holds. */
function spearStarted(before) {
  if (before < 1) snapshotPose();
  state.rest = 0;
  state.stroke = 0;
  state.attacks++;
  aimYaw = state.yaw;
  spearTravel = 0;
}

/**
 * How: Launches a local ballistic hop if the preview is grounded.
 * Why: Landing is useful for evaluating secondary weapon motion.
 * Benefits: No physics or player-rule changes in the main game.
 * @returns {void}
 */
function jump() {
  if (!state.paused && state.height === 0) state.verticalSpeed = 4.5;
}

/**
 * How: Creates labelled live range controls from their numeric bounds.
 * Why: Feel and grip transforms need quick iteration without editing source.
 * Benefits: Every control exposes its current value to keyboard and screen-reader users.
 * @param {string} host Container ID.
 * @param {Array} specs Control definitions.
 * @returns {void}
 */
function sliders(host, specs) {
  for (const [key, label, min, max, step] of specs) {
    const row = document.createElement('label');
    row.className = 'slider';
    row.innerHTML = `<span>${label}</span><output id="out-${key}">${tuning[key].toFixed(2)}</output><input id="tune-${key}" aria-label="${label}" type="range" min="${min}" max="${max}" step="${step}" value="${tuning[key]}">`;
    row.querySelector('input').addEventListener('input', (event) => {
      tuning[key] = Number(event.target.value);
      $(`out-${key}`).textContent = tuning[key].toFixed(2);
    });
    $(host).append(row);
  }
}
sliders('body-sliders', [['attackTime', 'Stroke duration', 0.25, 1.2, 0.01], ['bodyWeight', 'Body twist', 0.3, 1.5, 0.05], ['guard', 'Guard elbow bend', -0.3, 0.4, 0.02]]);
sliders('placement-sliders', [['tpLength', 'Blade length', 0.5, 2.2, 0.05], ['tpSlide', 'Grip slide along the hilt', -0.3, 0.3, 0.01],
  ['tpPitch', 'Guard tip angle', -1, 1, 0.02], ['tpHeading', 'Guard heading', -1.2, 1.2, 0.02], ['tpRoll', 'Blade roll', -1.2, 1.2, 0.02]]);
/** Switches the sword stance and starts the combo again from its first cut. */
function setStance(name) {
  tuning.stance = name;
  $('stance').value = name;
  state.stroke = 1;
  state.combo = -1;
  state.queued = false;
  trail.clear();
}
$('stance').addEventListener('change', () => setStance($('stance').value));
$('stance').value = tuning.stance;
/** Says what the game does with a sword now. */
function showGameMotion() {
  const saved = settings.swordMotion;
  $('game-note').textContent = saved?.off
    ? "The game uses its own swing. Save to game or Reset to default to give each sword its attack pattern again."
    : `Each sword uses its own attack pattern in the game: katanas fight in their three stances (middle, high, sheathed), greatswords take the two-handed stance, rapiers and duelists' blades the low guard, other swords the drawn stance. ${saved ? 'The timing and placement saved here apply to all of them.' : 'They use the default timing and placement.'}`;
}
$('save-game').addEventListener('click', () => {
  saveSwordMotion(tuning);
  showGameMotion();
  $('game-note').textContent = 'Saved. ' + $('game-note').textContent;
});
$('clear-game').addEventListener('click', () => { saveSwordMotion({ off: true }); showGameMotion(); });
$('reset-game').addEventListener('click', () => { saveSwordMotion(null); showGameMotion(); });
showGameMotion();
sliders('motion-sliders', [['response', 'Responsiveness', 4, 24, 1], ['sway', 'Look sway', 0, 2, 0.05], ['bob', 'Stride weight', 0, 2, 0.05], ['breath', 'Breathing', 0, 2, 0.05]]);
sliders('grip-sliders', [['x', 'Horizontal offset', -0.4, 0.2, 0.01], ['y', 'Vertical offset', -0.2, 0.3, 0.01], ['z', 'Depth offset', -0.3, 0.1, 0.01], ['tilt', 'Weapon cant', -0.6, 0.6, 0.01]]);
$('weapon').addEventListener('change', equip);
$('swing').addEventListener('click', attack);
$('jump').addEventListener('click', jump);
for (const id of ['inspect', 'loop', 'pause', 'trail', 'impact']) $(id).addEventListener('click', () => {
  const key = id === 'pause' ? 'paused' : id;
  state[key] = !state[key];
  $(id).setAttribute('aria-pressed', String(state[key]));
  if (id === 'pause') $(id).textContent = state.paused ? 'Resume' : 'Pause';
});
for (const id of ['first', 'third']) $(id).addEventListener('click', () => {
  state.third = id === 'third';
  trail.clear();
  $('first').setAttribute('aria-pressed', String(!state.third));
  $('third').setAttribute('aria-pressed', String(state.third));
  document.querySelector('.crosshair').hidden = state.third;
});
$('presentation').addEventListener('change', () => { state.fluid = $('presentation').value === 'fluid'; });
$('timeScale').addEventListener('change', () => { tuning.timeScale = Number($('timeScale').value); });
$('reset').addEventListener('click', () => {
  Object.assign(tuning, MOTION_DEFAULTS);
  motion = createLabMotion(tuning);
  for (const input of document.querySelectorAll('input[type=range]')) {
    const key = input.id.slice(5);
    input.value = tuning[key];
    $(`out-${key}`).textContent = tuning[key].toFixed(2);
  }
  $('timeScale').value = '1';
  setStance(tuning.stance);
});
$('export').addEventListener('click', () => {
  const data = JSON.stringify({ version: 1, experimental: true, weapon: state.weapon, tuning }, null, 2);
  const area = document.querySelector('.export');
  area.hidden = false;
  area.value = data;
  area.select();
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `emberglade-motion-${state.weapon || 'hand'}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $('export-note').textContent = 'Preset exported. You can also copy the JSON above.';
});
canvas.addEventListener('keydown', (event) => {
  if (!['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyF'].includes(event.code)) return;
  event.preventDefault();
  keys.add(event.code);
  if (!event.repeat && event.code === 'Space') jump();
  if (!event.repeat && event.code === 'KeyF') attack();
});
addEventListener('keyup', (event) => keys.delete(event.code));
canvas.addEventListener('blur', () => keys.clear());
addEventListener('blur', () => { keys.clear(); drag = null; lookX = lookY = 0; });
canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  canvas.focus();
  canvas.setPointerCapture(event.pointerId);
  drag = { x: event.clientX, y: event.clientY, distance: 0 };
});
canvas.addEventListener('pointermove', (event) => {
  if (!drag || state.paused) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  drag.distance += Math.hypot(dx, dy);
  drag.x = event.clientX;
  drag.y = event.clientY;
  if (state.third) state.orbit -= dx * 0.004;
  else if (!(thrusting() && spearCombo.aimLocked)) state.yaw -= dx * 0.004; // the spear's aim holds through a thrust
  state.pitch = THREE.MathUtils.clamp(state.pitch + dy * 0.004, -1.1, 1.1);
  lookX += dx / 45;
  lookY += dy / 45;
});
canvas.addEventListener('pointerup', () => {
  if (state.third && drag && drag.distance < 5) attack();
  drag = null;
});
canvas.addEventListener('pointercancel', () => { drag = null; });
canvas.addEventListener('lostpointercapture', () => { drag = null; });

/**
 * How: Matches the canvas backing size and camera to the stage's actual CSS dimensions.
 * Why: Sidebar and responsive layout must not distort the weapon silhouette.
 * Benefits: Crisp, correctly proportioned rendering at both narrow and wide sizes.
 * @returns {void}
 */
function resize() {
  renderer.setSize(stage.clientWidth, stage.clientHeight, false);
  camera.aspect = stage.clientWidth / stage.clientHeight;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
equip();
resize();
document.querySelector('.crosshair').hidden = true;
window.__motionLab = { state, tuning, fp, hero, position, trail, feel, dummy, attack, slam, setStance, fog, bolts, tipGlow, spearCombo, spearTrails, spearRing };
let previous = performance.now();

/**
 * The staff tip's fog and glow, and the bolt the cast releases. Runs after the pose is placed and
 * the world matrices are up to date, so the tip is where the staff is drawn this frame.
 */
function updateStaff(dt, held) {
  const staff = casting();
  const aura = state.third ? hero.staffAuraGroup : fp.staffAuraGroup;
  if (staff) {
    if (aura?.visible) aura.getWorldPosition(tipAt);
    else held.localToWorld(tipAt.copy(tipOf(held)));
  }
  const scale = state.third ? 1 : 0.6; // the staff is full size in first person too, but the fog is close to the eye
  const { charge } = castPhase(state.stroke);
  fog.setView(camera, renderer);
  if (staff && dt > 0) fog.emitTip(dt, tipAt, 12 + 34 * charge, scale);
  if (staff && castReady) {
    const magic = itemDef(state.weapon).magic;
    if (state.third) aim.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    else camera.getWorldDirection(aim);
    fog.burst(tipAt, 14, scale, { speed: 0.6, life: 0.8, size: 0.14, alpha: 0.24 });
    tipGlow.flash = 1;
    bolts.fire(tipAt, aim, {
      range: magic.range, targets: [{ box: dummyBox, target: true }, ...solids],
      onHit: (_, target) => {
        if (!target) return;
        dummyHit = 0;
        state.damage += magic.damage;
        if (state.impact) feel.feedback('medium');
      },
    });
  }
  castReady = false;
  tipGlow.update(dt, tipAt, charge, scale, staff);
  bolts.update(dt);
  fog.update(dt);
}

/**
 * The spear tip's straight trail, and the hit at full reach on a narrow line ahead of the tip. Runs
 * after the pose is placed, so the tip is where the spear is drawn this frame.
 */
function updateSpear(dt, held) {
  const spear = thrusting(), { step, t } = spearCombo;
  if (spear) {
    held.localToWorld(spearTip.copy(tipOf(held)));
    spearAim.set(0, 1, 0).transformDirection(held.matrixWorld); // along the shaft, toward the tip
  }
  spearTrails.forEach((trail, i) => {
    trail.update(dt, spear && state.trail && i === step && thrustTrailing(i, t), spear ? spearTip : null, camera);
    if (!state.trail) trail.mesh.visible = false;
  });
  if (spear && thrustReady >= 0) {
    const move = SPEAR_COMBO[thrustReady];
    if (move.ring) spearRing.trigger(spearTip, spearAim);
    // In first person the spear is drawn near the eye: test from where the third-person tip would
    // be, straight along the view.
    if (!state.third) {
      camera.getWorldDirection(spearAim);
      spearTip.set(position.x, 1.1 + state.height, position.z).addScaledVector(spearAim, 1.75);
    }
    // The line runs back along the shaft too, so a target the tip has gone past still counts.
    // One test a step, so a target takes the step's damage once.
    spearTip.addScaledVector(spearAim, -SHAFT_BACK);
    if (thrustHits(spearTip, spearAim, dummyBox, SHAFT_BACK + move.line)) {
      dummyHit = 0;
      state.damage += Math.round((itemDef(state.weapon).weapon ?? 1) * move.damage);
      if (move.knockback) {
        knock.age = 0;
        knock.far = move.knockback;
        knock.dir.set(spearAim.x, 0, spearAim.z).normalize();
      }
      if (state.impact) {
        feel.feedback(move.knockback ? 'large' : 'medium');
        feel.hitStop(move.knockback ? 0.1 : 0.05);
      }
    }
  }
  thrustReady = -1;
  spearRing.update(dt);
}

/** The dummy's knock-back: out fast, a short pause, then a slow slide back to its post. */
function updateKnock(dt) {
  if (knock.age === Infinity) return;
  knock.age += dt;
  const a = knock.age, out = a < 0.12 ? 1 - (1 - a / 0.12) ** 3 : a < 0.5 ? 1 : Math.max(0, 1 - (a - 0.5) / 0.8);
  dummy.position.copy(dummyHome).addScaledVector(knock.dir, knock.far * out);
  if (out === 0 && a > 0.5) knock.age = Infinity;
}

/**
 * How: Advances a bounded local preview, layers spring offsets after the existing clips,
 * and aligns the fist's endpoint to the weapon pivot in their shared coordinate space.
 * Why: A single authoritative grip transform prevents the hand sliding off during a swing.
 * Benefits: Reversible first-person experimentation with a real third-person reference.
 * @param {number} now Animation-frame timestamp, in milliseconds.
 * @returns {void}
 */
function frame(now) {
  const realDt = Math.min(0.05, (now - previous) / 1000);
  previous = now;
  feel.update(state.paused ? 0 : realDt);
  // A hit-stop slows everything stepped with dt: body, blade, trail and dummy alike.
  const dt = state.paused ? 0 : realDt * tuning.timeScale * feel.timeScale(now);
  if (!(thrusting() && spearCombo.aimLocked)) aimYaw = state.yaw; // between steps the aim turns again
  const faceYaw = thrusting() ? aimYaw : state.yaw;
  const ahead = { x: -Math.sin(faceYaw), z: -Math.cos(faceYaw) };
  state.clock += dt;
  if (dt > 0) {
    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
    const strafe = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    const length = Math.hypot(forward, strafe);
    const pace = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 6 : 3;
    if (length) {
      position.x += (-Math.sin(state.yaw) * forward + Math.cos(state.yaw) * strafe) / length * pace * dt;
      position.z += (-Math.cos(state.yaw) * forward - Math.sin(state.yaw) * strafe) / length * pace * dt;
      position.x = THREE.MathUtils.clamp(position.x, -8, 8);
      position.z = THREE.MathUtils.clamp(position.z, -2, 9);
    }
    keepClear();
    const targetSpeed = length ? pace : Number($('locomotion').value);
    motionOffset = motion.update(dt, { speed: targetSpeed, lookX, lookY });
    state.speed = state.fluid ? motionOffset.speed : targetSpeed;
    lookX *= Math.exp(-14 * dt);
    lookY *= Math.exp(-14 * dt);
    if (state.height > 0 || state.verticalSpeed > 0) {
      state.verticalSpeed -= 12 * dt;
      state.height += state.verticalSpeed * dt;
      if (state.height <= 0) { state.height = state.verticalSpeed = 0; motion.land(); }
    }
    const chaining = chainsCuts();
    const info = stroke();
    loopClock += dt;
    if (state.loop) {
      // Chain the three cuts, then breathe before the next combo.
      if (thrusting()) {
        // Press at the first moment each next step may start; breathe after the lunge.
        if (spearCombo.count === 0 ? loopClock >= 0.45 : spearCombo.canStart()) { attack(); loopClock = 0; }
      } else {
        const wait = isBow() ? drawTime() + BOW_HOLD + 0.9 : casting() ? CAST.time + 0.3 : chaining ? (state.combo === 2 ? strokeTime() + 0.35 : strokeTime() * info.cancel) : 0.85;
        if (loopClock >= wait) { attack(); loopClock = 0; }
      }
    }
    const before = state.stroke;
    if (thrusting()) {
      const event = spearCombo.update(dt);
      if (event.started) spearStarted(event.before);
      if (event.strike >= 0) thrustReady = event.strike;
      state.stroke = spearCombo.t;
      // Root motion along the held aim: the advancing step and the lunge, stopping short of the dummy.
      const travel = spearRootAt(spearCombo.step, spearCombo.t), step = travel - spearTravel;
      spearTravel = travel;
      if (step > 0 && dummyGap() > 1.0) {
        position.x += ahead.x * step;
        position.z += ahead.z * step;
      }
    } else state.stroke = Math.min(1, state.stroke + dt / strokeTime());
    if (state.stroke >= 1) state.rest += dt;
    if (swordFluid()) {
      // Root motion: the body travels with the cut, stopping short of the dummy.
      const step = rootAt(state.stroke, stanceFor(hero, tuning), state.combo).forward - rootAt(before, stanceFor(hero, tuning), state.combo).forward;
      if (step > 0 && dummyGap() > 1.15) {
        position.x += ahead.x * step;
        position.z += ahead.z * step;
      }
    }
    const hitAt = chaining ? info.hit : 0.45;
    const leaping = chaining && info.leap;
    if (casting() && before < CAST.release && state.stroke >= CAST.release) castReady = true;
    if (state.weapon && !casting() && !thrusting() && before < hitAt && state.stroke >= hitAt) {
      if (leaping) {
        // The slam lands on the ground whatever it hits: shockwave, flying earth and a heavy blow.
        slam.trigger(new THREE.Vector3(position.x + ahead.x * 0.85, 0, position.z + ahead.z * 0.85));
        if (state.impact) feel.feedback('large');
      }
      if (inReach(ahead)) {
        dummyHit = 0;
        if (state.impact && !leaping) {
          feel.feedback('medium');
          if (chaining && state.combo === 2) feel.hitStop(0.09); // the finisher lands heavier
        }
      }
    }
    if (state.queued && !thrusting() && state.stroke >= (casting() ? CAST.cancel : info.cancel)) attack();
    inspectBlend += ((state.inspect ? 1 : 0) - inspectBlend) * (1 - Math.exp(-10 * dt));
  }
  dummyHit += dt;
  updateKnock(dt);
  slam.update(dt);
  const [across, up] = popScale(dummyHit);
  const flash = Math.max(0, 1 - dummyHit / 0.22);
  dummy.scale.set(across, up, across);
  dummy.rotation.set(ahead.z * 0.28 * flash, 0, -ahead.x * 0.28 * flash);
  for (const material of dummyFlash) material.emissive.setRGB(0.95 * flash, 0.1 * flash, 0.06 * flash);
  dummyBox.setFromObject(dummy); // the knock-back moves it
  let share = 0;
  if (state.bow) {
    state.bow.t += dt;
    share = Math.min(1, state.bow.t / drawTime());
    if (state.bow.t >= drawTime() + BOW_HOLD) {
      share = 0;
      state.bow = null;
      fp.startShot();
    }
  }
  if (isBow()) {
    fp.setDraw(share, 'arrow', itemModels.get('arrow'));
    hero.setDraw(share, 'arrow');
  }
  // Re-evaluate poses even at dt=0 so paused grip adjustments and A/B comparisons stay live.
  fp.update(dt);
  hero.frame.position.set(0, 0, 0);
  hero.update(dt, state.speed > 0.02, state.speed, false, state.clock);
  // Current game: the weapon sits where the game puts it, without the lab's placement.
  if (casting()) {
    // The staff keeps the game's own idle and walk; the cast pose is laid over it.
    releaseSwordPose(hero);
    poseStaffHero(hero, state.stroke);
  } else if (thrusting()) {
    // The spear has its own two-handed stance in both presentations: no sword pose, no swing.
    poseSpearHero(hero, spearCombo.step, spearCombo.t, state.clock, state.speed);
  } else if (!swordFluid() && hero.held.userData.labBase) releaseSwordPose(hero);
  if (swordFluid()) applyLabPose(hero, state.stroke, itemDef(state.weapon)?.tool ? 2 : state.combo, state.clock, state.speed, tuning);
  applyBlend(dt);
  if (state.fluid && !isBow()) {
    fp.group.position.x += tuning.x + motionOffset.x;
    fp.group.position.y += tuning.y + motionOffset.y;
    fp.group.position.z += tuning.z;
    fp.group.rotation.z += motionOffset.roll;
    fp.mesh.rotation.z += tuning.tilt;
    fp.group.position.x -= inspectBlend * 0.2;
    fp.group.rotation.y += inspectBlend * 0.35;
    fp.group.rotation.z += inspectBlend * 0.25;
    if (chopKind(itemDef(state.weapon))) {
      placeChop(fp, chopKind(itemDef(state.weapon)), state.stroke, tuning.tilt, chopShift); // cant included
    } else if (state.weapon) {
      if (casting()) poseStaffFP(fp, state.stroke);
      if (thrusting()) poseSpearFP(fp, spearCombo.step, spearCombo.t);
      // Match the forearm's fist at +0.34 to the normalized weapon grip origin.
      fp.hand.visible = true;
      fp.hand.quaternion.copy(fp.mesh.quaternion).multiply(wrist);
      handOffset.set(0, 0.34, 0).applyQuaternion(fp.hand.quaternion);
      fp.hand.position.copy(fp.mesh.position).sub(handOffset);
    }
  } else {
    if (casting()) poseStaffFP(fp, state.stroke);
    if (thrusting()) poseSpearFP(fp, spearCombo.step, spearCombo.t);
    if (!chopKind(itemDef(state.weapon))) fp.hand.visible = !state.weapon; // a chopping tool shows the game's own grip
  }
  hero.group.visible = state.third;
  fp.group.visible = !state.third;
  const rise = chainsCuts() ? rootAt(state.stroke, stanceFor(hero, tuning), state.combo).up : 0;
  hero.group.position.set(position.x, state.height + rise, position.z);
  hero.facing = faceYaw + Math.PI;
  if (state.third) {
    const distance = 2.8;
    camera.position.set(position.x + Math.sin(state.yaw + state.orbit) * distance, 2 + state.pitch * 1.3, position.z + Math.cos(state.yaw + state.orbit) * distance);
    camera.lookAt(position.x, 0.9 + state.height * 0.5, position.z);
  } else placeFirstPersonCamera(camera, { x: position.x, y: state.height, z: position.z }, state.yaw, state.pitch);
  scene.updateMatrixWorld();
  const held = state.third ? hero.held : fp.mesh;
  trail.mesh.visible = state.trail;
  trail.minTurn = state.third ? 28 : 14; // the first-person strike peaks near 25 rad/s, its recovery near 11
  // No ribbon while a chained cut crossfades in: that blend is fast, but it is not a cut.
  trail.update(dt, state.trail && !!state.weapon && !casting() && !thrusting() && state.stroke < 1 && blend.age >= BLEND_TIME, held, state.weapon ? tipOf(held) : null);
  updateStaff(dt, held);
  updateSpear(dt, held);
  const action = state.paused ? 'PAUSED' : state.stroke < 1 ? casting() ? 'CAST' : thrusting() ? `THRUST ${spearCombo.step + 1}` : 'SWING' : state.height > 0 ? 'AIRBORNE' : state.speed > 0.1 ? state.speed > 4 ? 'RUN' : 'WALK' : state.inspect && state.fluid ? 'INSPECT' : 'IDLE';
  status.textContent = `${state.third ? state.fluid ? 'FLUID BODY' : 'CURRENT BODY' : state.fluid ? 'FLUID GRIP' : 'CURRENT GAME'} / ${action} / ${tuning.timeScale}×${thrusting() ? ` / COMBO ${spearCombo.count}${spearCombo.window > 0 ? ` (${spearCombo.window.toFixed(1)} s)` : ''}` : ''}${casting() || thrusting() ? ` / DAMAGE ${state.damage}` : ''}`;
  const shaken = feel.shake(camera);
  renderer.render(scene, camera);
  if (shaken) feel.unshake(camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
