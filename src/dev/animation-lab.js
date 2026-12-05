import * as THREE from 'three';
import { FirstPersonItem, placeFirstPersonCamera } from '../render/firstperson.js';
import { PlayerModel, heldGripKind } from '../render/characters.js';
import { buildModels, buildItemModels } from '../render/models.js';
import { DEFAULT_LOOK } from '../game/looks.js';
import { ITEMS } from '../game/items.js';
import { MOTION_DEFAULTS, createLabMotion } from './lab-motion.js';
import { applyLabPose } from './lab-poses.js';
import './animation-lab.css';

// Throwaway animation spike: deliberately never imports main, Game, cloud or save.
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
        <label>Weapon<select id="weapon"><option value="iron_sword">Iron sword</option><option value="stone_axe">Stone axe</option><option value="stone_pickaxe">Stone pickaxe</option><option value="arcane_staff">Arcane staff</option><option value="">Bare hand</option></select></label>
        <div class="row"><button id="first" aria-pressed="false">First person</button><button id="third" aria-pressed="true">Third person</button></div>
        <label>Presentation<select id="presentation"><option value="fluid">Fluid prototype</option><option value="current">Current game</option></select></label>
        <p class="note">Full-body wind-up, cuts and recovery in third person. Visible grip and spring motion in first person. Drag to orbit the character.</p>
      </section>
      <section><h2>Try the motion</h2>
        <label>Locomotion<select id="locomotion"><option value="0">Idle / manual movement</option><option value="3">Walk in place</option><option value="6">Run in place</option></select></label>
        <div class="row"><button id="swing" class="primary">Swing / F</button><button id="jump">Jump</button><button id="inspect" aria-pressed="false">Inspect</button></div>
        <div class="row"><button id="loop" aria-pressed="false">Loop swings</button><button id="pause" aria-pressed="false">Pause</button></div>
        <label>Playback speed<select id="timeScale"><option value="1">1× normal</option><option value="0.5">0.5× slow</option><option value="0.25">0.25× slow</option></select></label>
      </section>
      <section><h2>Full-body feel</h2><div id="body-sliders"></div></section>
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
const tuning = { ...MOTION_DEFAULTS };
let motion = createLabMotion(tuning);
const state = { weapon: 'iron_sword', third: true, fluid: true, paused: false, loop: false, inspect: false, speed: 0, yaw: 0, orbit: 2.88, pitch: 0, clock: 0, height: 0, verticalSpeed: 0, attacks: 0, stroke: 1, combo: -1 };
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
function box(size, at, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
  mesh.position.set(...at);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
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
const fp = new FirstPersonItem(camera, itemModels, DEFAULT_LOOK);
const hero = new PlayerModel(DEFAULT_LOOK, itemModels);
scene.add(hero.group);
const handOffset = new THREE.Vector3();
const wrist = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.45, 0, 0));

/**
 * How: Resets active strokes before equipping both existing presentation rigs.
 * Why: Mid-swing swaps should not carry a sword pose into a tool or empty hand.
 * Benefits: Consistent side-by-side view comparisons.
 * @returns {void}
 */
function equip() {
  state.weapon = $('weapon').value;
  fp.swing = hero.swing = 0;
  state.stroke = 1;
  state.combo = -1;
  fp.lastAttack = -Infinity;
  const kind = heldGripKind(ITEMS[state.weapon]);
  fp.setHeld(state.weapon || null, kind);
  hero.setHeld(state.weapon || null, kind);
}

/**
 * How: Starts the existing action-specific clips on both rigs, rejecting overlapping strokes.
 * Why: This is a pose preview, not an alternative damage or combat simulation.
 * Benefits: Tool mining arcs remain distinguishable from the sword combo.
 * @returns {void}
 */
function attack() {
  const busy = state.third ? (state.fluid && state.weapon ? state.stroke < 1 : hero.swing > 0) : fp.swing > 0;
  if (state.paused || busy) return;
  fp.startSwing(ITEMS[state.weapon]?.tool ? 'mine' : 'attack', 0.64);
  hero.startSwing();
  state.stroke = 0;
  state.combo = (state.combo + 1) % 3;
  state.attacks++;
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
sliders('body-sliders', [['attackTime', 'Stroke duration', 0.4, 1.2, 0.02], ['bodyWeight', 'Body twist', 0.3, 1.5, 0.05], ['guard', 'Guard elbow bend', -0.3, 0.4, 0.02]]);
sliders('motion-sliders', [['response', 'Responsiveness', 4, 24, 1], ['sway', 'Look sway', 0, 2, 0.05], ['bob', 'Stride weight', 0, 2, 0.05], ['breath', 'Breathing', 0, 2, 0.05]]);
sliders('grip-sliders', [['x', 'Horizontal offset', -0.4, 0.2, 0.01], ['y', 'Vertical offset', -0.2, 0.3, 0.01], ['z', 'Depth offset', -0.3, 0.1, 0.01], ['tilt', 'Weapon cant', -0.6, 0.6, 0.01]]);
$('weapon').addEventListener('change', equip);
$('swing').addEventListener('click', attack);
$('jump').addEventListener('click', jump);
for (const id of ['inspect', 'loop', 'pause']) $(id).addEventListener('click', () => {
  const key = id === 'pause' ? 'paused' : id;
  state[key] = !state[key];
  $(id).setAttribute('aria-pressed', String(state[key]));
  if (id === 'pause') $(id).textContent = state.paused ? 'Resume' : 'Pause';
});
for (const id of ['first', 'third']) $(id).addEventListener('click', () => {
  state.third = id === 'third';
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
  else state.yaw -= dx * 0.004;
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
window.__motionLab = { state, tuning, fp, hero, position };
let previous = performance.now();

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
  const dt = state.paused ? 0 : realDt * tuning.timeScale;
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
    loopClock += dt;
    if (state.loop && loopClock >= 0.85) { attack(); loopClock = 0; }
    state.stroke = Math.min(1, state.stroke + dt / tuning.attackTime);
    inspectBlend += ((state.inspect ? 1 : 0) - inspectBlend) * (1 - Math.exp(-10 * dt));
  }
  // Re-evaluate poses even at dt=0 so paused grip adjustments and A/B comparisons stay live.
  fp.update(dt);
  hero.frame.position.set(0, 0, 0);
  hero.update(dt, state.speed > 0.02, state.speed, false, state.clock);
  if (state.fluid && state.weapon) applyLabPose(hero, state.stroke, ITEMS[state.weapon]?.tool ? 2 : state.combo, state.clock, state.speed, tuning);
  if (state.fluid) {
    fp.group.position.x += tuning.x + motionOffset.x;
    fp.group.position.y += tuning.y + motionOffset.y;
    fp.group.position.z += tuning.z;
    fp.group.rotation.z += motionOffset.roll;
    fp.mesh.rotation.z += tuning.tilt;
    fp.group.position.x -= inspectBlend * 0.2;
    fp.group.rotation.y += inspectBlend * 0.35;
    fp.group.rotation.z += inspectBlend * 0.25;
    if (state.weapon) {
      // Match the forearm's fist at +0.34 to the normalized weapon grip origin.
      fp.hand.visible = true;
      fp.hand.quaternion.copy(fp.mesh.quaternion).multiply(wrist);
      handOffset.set(0, 0.34, 0).applyQuaternion(fp.hand.quaternion);
      fp.hand.position.copy(fp.mesh.position).sub(handOffset);
    }
  } else {
    fp.hand.visible = !state.weapon;
  }
  hero.group.visible = state.third;
  fp.group.visible = !state.third;
  hero.group.position.set(position.x, state.height, position.z);
  hero.facing = state.yaw + Math.PI;
  if (state.third) {
    const distance = 2.8;
    camera.position.set(position.x + Math.sin(state.yaw + state.orbit) * distance, 2 + state.pitch * 1.3, position.z + Math.cos(state.yaw + state.orbit) * distance);
    camera.lookAt(position.x, 0.9 + state.height * 0.5, position.z);
  } else placeFirstPersonCamera(camera, { x: position.x, y: state.height, z: position.z }, state.yaw, state.pitch);
  const action = state.paused ? 'PAUSED' : state.stroke < 1 ? 'SWING' : state.height > 0 ? 'AIRBORNE' : state.speed > 0.1 ? state.speed > 4 ? 'RUN' : 'WALK' : state.inspect && state.fluid ? 'INSPECT' : 'IDLE';
  status.textContent = `${state.third ? state.fluid ? 'FLUID BODY' : 'CURRENT BODY' : state.fluid ? 'FLUID GRIP' : 'CURRENT GAME'} / ${action} / ${tuning.timeScale}×`;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
