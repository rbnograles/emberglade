import * as THREE from 'three';
import { Enemies, PlayerModel } from '../render/characters.js';
import { DEFAULT_LOOK } from '../game/looks.js';
import { ENEMY_KINDS } from '../game/game.js';
import { LORE, TIER_NAMES, levelOf } from '../game/mythics.js';
import { BIOMES } from '../world/biomes.js';

// The creature gallery (creatures.html): every hostile creature drawn by the game's own Enemies view,
// one to a card, so a change to a sculpture can be looked at without hunting for the creature in a world.
// ?angle=<radians> holds them all at one angle, ?night starts in the dark and ?far at the game's own
// camera distance, for taking pictures.
const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const kinds = Object.keys(ENEMY_KINDS), APART = 60;
const where = (kind) => LORE[kind].where ?? `${BIOMES[ENEMY_KINDS[kind].biome].name} · ${TIER_NAMES[ENEMY_KINDS[kind].tier]} · Lv ${levelOf(kind, ENEMY_KINDS[kind].tier)}`;

// a stand-in for the game: just the creatures, each on its own patch of ground
const world = {
  projectiles: [], bolts: [],
  enemies: kinds.map((kind, i) => ({ id: i + 1, kind, x: i * APART, y: 0, z: 0, dir: 0.6, hp: ENEMY_KINDS[kind].hp, moving: false, strike: 0, stun: 0 })),
};

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.setScissorTest(true);
const scene = new THREE.Scene();
const hemi = new THREE.HemisphereLight(0xffffff, 0xb59a78, 1), sun = new THREE.DirectionalLight(0xffffff, 2);
scene.add(hemi, sun, sun.target);
const ground = new THREE.MeshLambertMaterial({ color: 0x6f9a4e }), disc = new THREE.CylinderGeometry(1.7, 1.7, 0.2, 40);
const view = new Enemies(scene, world);
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

const cards = world.enemies.map((e) => {
  const k = ENEMY_KINDS[e.kind], card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `<h2>${LORE[e.kind].name}</h2><p>${where(e.kind)} · health ${k.hp} · speed ${k.speed} · damage ${k.damage}${k.ranged ? ` · throws ${k.shot}` : ''}</p>`;
  $('grid').append(card);
  return card;
});

$('night').checked = params.has('night');
$('far').checked = params.has('far');
// Strike: every creature strikes, and those that throw something throw it, slowly enough to look at
$('strike').onclick = () => {
  for (const e of world.enemies) {
    e.strike = 0.35;
    const k = ENEMY_KINDS[e.kind];
    if (!k.ranged) continue;
    const from = 0.6 + Math.max(0, k.size - 1) * 2.2;
    world.projectiles.push({ x: e.x, y: from, z: 0, vx: Math.cos(e.dir) * 2.2, vz: -Math.sin(e.dir) * 2.2, vy: -from * 0.25, life: 2.6, shot: k.shot, big: 1 + Math.max(0, k.size - 1) * 0.6 });
  }
};
const held = params.has('angle') ? Number(params.get('angle')) : null;
if (held !== null) $('turn').checked = false;

let last = performance.now(), clock = 0, spin = held ?? -0.6;
// how big each creature stands, measured once from its figure at rest
view.update(0, 0);
const sizes = world.enemies.map((e) => new THREE.Box3().setFromObject(view.shown.get(e.id).group).getSize(new THREE.Vector3()));
// a traveller stands beside each one, so its size can be judged: every creature is drawn to the
// scale it has in the world, and the camera only steps back as far as it must to fit the pair in
world.enemies.forEach((e, i) => {
  const reach = Math.max(sizes[i].x, sizes[i].z) / 2;
  const who = new PlayerModel(DEFAULT_LOOK, null);
  who.group.position.set(e.x + reach * 0.4, 0, reach + 0.9);
  who.group.rotation.y = 0.5;
  scene.add(who.group);
  const patch = new THREE.Mesh(disc, ground);
  patch.scale.set((reach + 1.6) / 1.7, 1, (reach + 1.6) / 1.7);
  patch.position.set(e.x, -0.1, 0);
  patch.receiveShadow = true;
  scene.add(patch);
  sizes[i].z += 3.4;
  sizes[i].y = Math.max(sizes[i].y, 1.8);
  cards[i].querySelector('p').append(` · ${(sizes[i].y).toFixed(1)} tall, ${sizes[i].x.toFixed(1)} long`);
});
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  if ($('turn').checked) spin += dt * 0.7;
  const night = $('night').checked;
  hemi.intensity = night ? 0.3 : 1;
  hemi.color.set(night ? 0x8fa6d8 : 0xffffff);
  sun.intensity = night ? 0.35 : 2;
  sun.color.set(night ? 0x9fb4ff : 0xffffff);
  ground.color.set(night ? 0x3d5a3a : 0x6f9a4e);
  for (const e of world.enemies) {
    e.dir = spin;
    e.moving = $('walk').checked;
    e.strike = Math.max(0, e.strike - dt);
  }
  for (const s of [...world.projectiles]) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    if ((s.life -= dt) <= 0) world.projectiles.splice(world.projectiles.indexOf(s), 1);
  }
  view.update(dt, clock);

  const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
  if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) renderer.setSize(w, h, false);
  renderer.setScissor(0, 0, w, h);
  renderer.setViewport(0, 0, w, h);
  renderer.setClearColor(0x20262b);
  renderer.clear();
  world.enemies.forEach((e, i) => {
    const r = cards[i].getBoundingClientRect();
    if (r.bottom < 0 || r.top > h) return;
    const top = r.top + 64, height = r.height - 68; // below the card's title
    renderer.setViewport(r.left, h - top - height, r.width, height);
    renderer.setScissor(r.left, h - top - height, r.width, height);
    renderer.setClearColor(night ? 0x141c2c : 0x9fc8e8);
    renderer.clear();
    // stand back far enough to take in the whole creature, whatever its size
    const tall = sizes[i].y, reach = 0.7 + Math.max(sizes[i].x, sizes[i].z, tall) * 1.15;
    camera.aspect = r.width / height;
    camera.updateProjectionMatrix();
    if (document.getElementById('far').checked) {
      // as the game shows it: the same downward look, and a tile the size it is on a full screen
      const away = height / (2 * 78 * Math.tan((camera.fov * Math.PI) / 360));
      camera.position.set(e.x, away * Math.sin(0.96), away * Math.cos(0.96));
      camera.lookAt(e.x, 0.4, 0);
    } else {
      camera.position.set(e.x + reach, tall * 0.5 + reach * 0.45, reach * 1.25);
      camera.lookAt(e.x, tall * 0.45, 0);
    }
    sun.position.set(e.x - 3, 8, 5);
    sun.target.position.set(e.x, 0, 0);
    sun.target.updateMatrixWorld();
    renderer.render(scene, camera);
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
