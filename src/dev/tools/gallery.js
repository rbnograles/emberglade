import * as THREE from 'three';
import { Enemies, PlayerModel } from '../../render/characters/characters.js';
import { DEFAULT_LOOK } from '../../game/equipment/looks.js';
import { ENEMY_KINDS } from '../../game/simulation/game.js';
import { LORE, TIERS, TIER_NAMES, TWELVE, SHOT_SPEED, THROW_SHOTS, VOLLEYS, isGreat, levelOf, tierName, canFlyKind } from '../../game/creatures/mythics.js';
import { bossSkillsOf, HIT_CEILING, GATES, roarOf, CHARGE_STEP_TIME } from '../../game/combat/bossfight.js';
import { LOOT, ENHANCEMENTS } from '../../game/equipment/enhance.js';
import { ITEMS } from '../../game/equipment/items.js';
import { killXp } from '../../game/progression/progress.js';
import { blowText, formatHealth } from '../../ui/hud/creature-tip.js';
import { creatureSections, creatureWhere } from '../../ui/story/chronicle-facts.js';
import { arenaRadius } from '../../game/creatures/territories.js';
import { THRONE, RISE_TIME } from '../../game/story/throne.js';

// The bestiary (creatures.html): every hostile creature, one at a time, drawn by the game's own Enemies
// view with a traveller beside it for scale, and everything the game knows about it alongside: its
// numbers, where it lives, what hurts it, what it can do and what it drops. Only the creature on show
// is in the scene, so the page stays light however many creatures there are.
// ?kind=<id> opens on that one, ?angle=<radians> holds it at one angle, ?night starts in the dark and
// ?far at the game's own camera distance, for taking pictures.
const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const TIER_COLORS = {
  common: '#c9c2b0', uncommon: '#8fd07a', rare: '#7fb8e0', unique: '#b9e89a', divine: '#ffe27a', secret: '#b48cff',
  legendary: '#f2c94c', mythical: '#e07ad0', abomination: '#9b3ad8', absolute: '#ff5a3a',
};
const colorOf = (tier) => TIER_COLORS[tier] ?? '#c9c2b0';
const SHOT_NAMES = { spit: 'Spit', pollen: 'Pollen', venom: 'Venom', fire: 'Fire', foxfire: 'Fox-fire', wail: 'Wail', ice: 'Ice shards', barb: 'Barbs', bolt: 'Lightning', boulder: 'Boulders', gale: 'Gales', brine: 'Brine' };
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

// every creature, Common to Absolute and by level within a tier, numbered as the journal orders them
const order = creatureSections(ENEMY_KINDS).flatMap((s) => s.kinds);
const number = (kind) => '#' + String(order.indexOf(kind) + 1).padStart(3, '0');
const nameOf = (kind) => LORE[kind]?.name ?? kind;
const might = (k) => k.damage * (k.might ?? 1);
const MAX = {
  hp: Math.max(...order.map((k) => ENEMY_KINDS[k].hp)),
  blow: Math.max(...order.map((k) => might(ENEMY_KINDS[k]))),
  speed: Math.max(...order.map((k) => ENEMY_KINDS[k].speed)),
  size: Math.max(...order.map((k) => ENEMY_KINDS[k].size)),
  xp: Math.max(...order.map((k) => killXp(k, ENEMY_KINDS[k].tier))),
};
const logShare = (v, max) => Math.max(0.03, Math.log10(1 + v) / Math.log10(1 + max));

// ---- what a creature can do ----
function skillsOf(kind, spec) {
  const out = [], blow = blowText(kind);
  const shot = spec.shot, volley = VOLLEYS[kind] ?? 1;
  if (spec.ranged && shot) {
    out.push({ ic: '➶', kind: 'Ranged', name: SHOT_NAMES[shot] ?? shot, c: '#3a8fd8', play: { type: 'shot', shot, volley },
      text: `Keeps its distance and throws ${(SHOT_NAMES[shot] ?? shot).toLowerCase()} for ${blow}${volley > 1 ? ` in a fan of ${volley}` : ''}, flying ${SHOT_SPEED[shot] ?? '?'} tiles a second.` });
  }
  if (!spec.ranged || !shot || kind === 'manticore' || kind === 'stormmare') {
    const claw = kind === 'manticore', hoof = kind === 'stormmare';
    out.push({ ic: '⚔', kind: 'Melee', name: claw ? 'Claw Slash' : hoof ? 'Hoof Strike' : 'Strike', c: '#8a6a4a', play: { type: 'strike' },
      text: claw ? `Slashes at close range for ${blow}.` : hoof ? `Rears and strikes with its forehooves at close range for ${blow}.` : `Closes in and strikes for ${blow} a blow.` });
  }
  const thrown = THROW_SHOTS[kind];
  if (thrown) out.push({ ic: '☄', kind: 'Thrown', name: `Hurl ${(SHOT_NAMES[thrown] ?? thrown).toLowerCase()}`, c: '#c87a3a', play: { type: 'throw', shot: thrown }, text: 'Throws at what it cannot reach: flyers, cliff tops and anything across water.' });
  const breaksOut = isGreat(spec.tier) && !spec.sea && !spec.twelve && !spec.story; // keeps a pit, and breaks loose from it
  if (canFlyKind(kind)) out.push({ ic: '✈', kind: 'Trait', name: 'Flight', c: '#5ab0c8', text: breaksOut ? 'Fights on the floor of its pit. When it breaks loose, it flies out and over walls.' : 'Takes to the air to chase you up cliffs and over walls.' });
  else if (breaksOut) out.push({ ic: '⤒', kind: 'Trait', name: 'Great leap', c: '#a87a4a', text: 'When it breaks loose, it jumps out of its pit and over cliffs.' });
  if (spec.sea) out.push({ ic: '≈', kind: 'Trait', name: 'Deep hunter', c: '#26889a', text: 'Lives in deep salt water and hunts swimmers. It cannot follow you into a boat.' });
  if (spec.hours === 'day') out.push({ ic: '☀', kind: 'Trait', name: 'Daywalker', c: '#d8a020', text: 'Walks only while the sun is up.' });
  if (spec.hours === 'night') out.push({ ic: '☾', kind: 'Trait', name: 'Nightwalker', c: '#6a4ab8', text: 'Comes out only at night.' });
  if (isGreat(spec.tier)) {
    for (const s of bossSkillsOf(kind, spec)) {
      const what = {
        impact: `${s.ranged ? 'A targeted barrage' : 'A heavy slam'} at ${s.blow}× its blow, reach ${s.reach} tiles.`,
        line: `${s.ranged ? 'A piercing line' : 'A charge'} of ${s.steps} steps, ${s.stepDist} tiles each, at ${s.blow}× its blow. Sidestep it.`,
        nova: `A ring from ${s.inner} to ${s.outer} tiles at ${s.blow}× its blow${s.volley ? `, with ${s.volley} shots outward` : ''}. Step inside it.`,
        cataclysm: `${s.count} staggered strikes, ${s.radius} tiles wide, at ${s.blow}× its blow${s.status ? `; they ${s.status}` : ''}.`,
        gaze: `${s.rays} rays of rings swept through ${Math.round((s.arc * 180) / Math.PI)} degrees, ${s.beat}s apart, at ${s.blow}× its blow, once. Get under it, past where it began, or out of reach.`,
        pull: `Drags you in at ${s.pull} tiles a second through the wind-up, then slams ${s.reach} tiles round itself at ${s.blow}× its blow. Sprint against it.`,
        rings: `${s.bands?.length} rings out from it, ${s.delay}s apart, at ${s.blow}× its blow. Stand in a gap between them.`,
        seals: `${s.count - 1} strikes round it, near and far by turns, ${s.stagger}s apart at ${s.blow}× its blow; then its heart bursts ${s.heart} tiles round it at ${s.heartBlow}×. Wait in a pocket between the strikes.`,
      }[s.type];
      out.push({ ic: String(s.slot), kind: `Boss skill · ${s.element}`, name: s.name, c: hex(s.color), play: { type: s.type, skill: s }, text: `${what} ${s.windup}s warning.` });
    }
    out.push({ ic: '✸', kind: 'Boss', name: 'Rally', c: '#b0303a', play: { type: 'roar' },
      text: `At ${GATES.map((g) => Math.round(g * 100) + '%').join(' and ')} health it rallies, roars (${roarOf(kind).reach} tiles, ${roarOf(kind).blow}× its blow) and fights faster${bossSkillsOf(kind, spec).some((s) => s.gate) ? ', with new skills at each' : ''}.` });
    out.push({ ic: '◈', kind: 'Boss', name: 'Unyielding', c: '#6f655c', text: `No single blow takes more than ${Math.round(HIT_CEILING[spec.tier] * 100)}% of its health.` });
  }
  return out;
}

// ---- the list ----
let filter = 'all', search = '', current = order.includes(params.get('kind')) ? params.get('kind') : order[0];
const chips = $('chips');
for (const t of ['all', ...TIERS]) {
  if (t !== 'all' && !order.some((k) => ENEMY_KINDS[k].tier === t)) continue;
  const b = el('button', 'chip' + (t === filter ? ' on' : ''), t === 'all' ? 'All' : TIER_NAMES[t]);
  b.style.setProperty('--c', t === 'all' ? '#e8e2d4' : colorOf(t));
  b.onclick = () => {
    filter = t;
    for (const c of chips.children) c.classList.toggle('on', c === b);
    drawList();
  };
  chips.append(b);
}
const shown = () => order.filter((k) => (filter === 'all' || ENEMY_KINDS[k].tier === filter) && (!search || nameOf(k).toLowerCase().includes(search) || k.includes(search)));
const rows = new Map();
for (const kind of order) {
  const b = el('button', 'entry');
  b.style.setProperty('--c', colorOf(ENEMY_KINDS[kind].tier));
  b.append(el('span', 'no', number(kind)), el('span', 'nm', nameOf(kind)), el('span', 'dot'));
  b.onclick = () => select(kind);
  rows.set(kind, b);
}
function drawList() {
  const list = shown(), box = $('entries');
  box.replaceChildren(...list.map((k) => rows.get(k)));
  $('count').textContent = `${list.length} of ${order.length} creatures`;
}
$('find').oninput = (ev) => {
  search = ev.target.value.trim().toLowerCase();
  drawList();
};
const step = (by) => {
  const list = shown().length ? shown() : order, i = list.indexOf(current);
  select(list[(i + by + list.length) % list.length]);
};
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
addEventListener('keydown', (ev) => {
  if (ev.target.tagName === 'INPUT' && ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
  if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') { step(1); ev.preventDefault(); }
  if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') { step(-1); ev.preventDefault(); }
  if (ev.key === '/') { $('find').focus(); ev.preventDefault(); }
});

// ---- the entry ----
let icon = null; // photographs item sculptures, once the item models are built (see below)
function drawData(kind, measured) {
  const spec = ENEMY_KINDS[kind], lore = LORE[kind] ?? {}, tier = spec.tier, c = colorOf(tier), d = $('data');
  d.style.setProperty('--c', c);
  d.replaceChildren();
  const head = el('div', 'head');
  const badge = el('span', 'badge', tierName(kind, tier));
  head.append(el('span', 'no', number(kind)), el('h2', '', nameOf(kind)), badge);
  d.append(head, el('p', 'where', creatureWhere(spec, lore, true, kind)));
  if (lore.strong) d.append(el('p', 'strong', lore.strong));

  d.append(el('h3', '', 'Stats'));
  const stats = el('div', 'stats');
  const bar = (k, v, share) => {
    const b = el('div', 'bar'), i = el('i');
    i.style.width = (share * 100).toFixed(1) + '%';
    b.append(i);
    stats.append(el('span', 'k', k), el('span', 'v', v), b);
  };
  const xp = killXp(kind, tier);
  bar('Health', formatHealth(spec.hp), logShare(spec.hp, MAX.hp));
  bar('Blow', blowText(kind), logShare(might(spec), MAX.blow));
  bar('Speed', String(spec.speed), spec.speed / MAX.speed);
  bar('Size', measured ? `${measured.y.toFixed(1)} tall` : String(spec.size), spec.size / MAX.size);
  bar('Kill XP', formatHealth(xp), logShare(xp, MAX.xp));
  d.append(stats);

  d.append(el('h3', '', 'Field notes'));
  const facts = el('div', 'facts');
  const fact = (k, v, color) => {
    const f = el('div', 'fact'), b = el('b');
    if (color) {
      const s = el('span', 'swatch');
      s.style.setProperty('--c', color);
      b.append(s);
    }
    b.append(v);
    f.append(el('small', '', k), b);
    facts.append(f);
  };
  fact('Tier', TIER_NAMES[tier] ?? tier, c);
  fact('Level', `Lv ${levelOf(kind, tier)}`);
  if (spec.weak) fact('Weak to', ENHANCEMENTS[spec.weak]?.name ?? spec.weak, hex(ENHANCEMENTS[spec.weak]?.color ?? 0x888888));
  if (spec.resist) fact('Resists', ENHANCEMENTS[spec.resist]?.name ?? spec.resist, hex(ENHANCEMENTS[spec.resist]?.color ?? 0x888888));
  fact('Kind', spec.twelve ? 'One of the Twelve' : spec.mythic ? 'Country creature' : spec.wanderer ? 'Wanderer' : spec.regional ? 'Regional' : spec.denizen ? 'Denizen' : 'Common creature');
  fact('Measured', measured ? `${measured.y.toFixed(1)} tall · ${measured.x.toFixed(1)} long` : '—');
  if (isGreat(tier)) fact('Arena', `${arenaRadius(kind) * 2} tiles across`); // it grows with the creature
  d.append(facts);
  if (spec.twelve && TWELVE[kind]) d.append(el('div', 'seal', `${TWELVE[kind].seal}: holds back ${TWELVE[kind].holds}.`));

  const skills = skillsOf(kind, spec);
  d.append(el('h3', '', `Skills · ${skills.length}`));
  const sk = el('div', 'skills');
  for (const s of skills) {
    const row = el('div', 'skill');
    row.style.setProperty('--c', s.c);
    const name = el('b', '', s.name);
    const k = el('span', 'kind', s.kind);
    const top = el('div');
    top.append(k, name);
    row.append(el('span', 'ic', s.ic), top, el('span', '', s.text));
    if (s.play) {
      row.classList.add('play');
      row.title = 'Play this attack';
      row.onclick = () => play(s.play);
    }
    sk.append(row);
  }
  d.append(sk);

  const drops = LOOT[kind] ?? [];
  if (drops.length) {
    d.append(el('h3', '', 'Drops'));
    const loot = el('div', 'loot');
    for (const [id, min, max, chance = 1] of drops) {
      const row = el('div', 'drop');
      const pic = icon?.(id);
      if (pic) {
        const img = el('img');
        img.src = pic;
        img.alt = '';
        row.append(img);
      } else row.append(el('span', 'ph'));
      const t = el('div', '', ITEMS[id]?.name ?? id);
      t.append(el('small', '', `${min === max ? min : `${min}–${max}`}${chance < 1 ? ` · ${Math.round(chance * 100)}%` : ''}`));
      row.append(t);
      loot.append(row);
    }
    d.append(loot);
  }
  if (lore.text) d.append(el('h3', '', 'Lore'), el('p', 'lore', lore.text));
  if (spec.twelve && TWELVE[kind]) d.append(el('p', 'lore', TWELVE[kind].text));
}

// ---- the screen: one creature, a traveller for scale, and a patch of ground ----
const world = { projectiles: [], bolts: [], enemies: [] };
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
const hemi = new THREE.HemisphereLight(0xffffff, 0xb59a78, 1), sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(-3, 8, 5);
scene.add(hemi, sun, sun.target);
const ground = new THREE.MeshLambertMaterial({ color: 0x6f9a4e });
const patch = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.2, 48), ground);
patch.position.y = -0.1;
patch.receiveShadow = true;
scene.add(patch);
const traveller = new PlayerModel(DEFAULT_LOOK, null);
traveller.group.rotation.y = 0.5;
scene.add(traveller.group);
// unbatched: the sea creatures are lifted onto the patch below, after update(), by moving their own meshes
const view = new Enemies(scene, world, null, { batched: false });
// The Unmade Titan's throne, roughly, from the measurements the hall is built from (game/throne.js): a
// seat, two armrests and a backrest, behind the creature's origin as it faces. Throne: it sits on it,
// and unticking it plays its rise. ?throne starts it seated; ?rise=<0..1> holds it part way up.
const throne = new THREE.Group();
{
  const T = THRONE, mat = new THREE.MeshLambertMaterial({ color: 0x3a3440 }), back = T.frontGap + T.seatDepth, arm = 2;
  const block = (x0, x1, y0, y1, z0, z1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = m.receiveShadow = true;
    throne.add(m);
  };
  block(-back, -T.frontGap, 0, T.seatHeight, -T.seatWidth / 2, T.seatWidth / 2);
  for (const s of [1, -1]) block(-back, -T.frontGap, 0, T.seatHeight + T.armHeight, s > 0 ? T.seatWidth / 2 : -T.seatWidth / 2 - arm, s > 0 ? T.seatWidth / 2 + arm : -T.seatWidth / 2);
  block(-back - 2.5, -back, 0, T.seatHeight + T.backHeight, -T.seatWidth / 2 - arm, T.seatWidth / 2 + arm);
  throne.visible = false;
  scene.add(throne);
}
const holdRise = params.has('rise') ? Math.min(1, Math.max(0, Number(params.get('rise')))) : null;
let rising = null; // seconds into the rise, while it plays
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

let uid = 0, size = new THREE.Vector3(1, 1, 1), zoom = 1, sea = false;
function select(kind) {
  current = kind;
  world.projectiles.length = 0;
  world.enemies = [{ id: ++uid, kind, x: 0, y: 0, z: 0, dir: spin, hp: ENEMY_KINDS[kind].hp, moving: false, strike: 0, stun: 0 }];
  view.game = world;
  const motionPreview = kind === 'cockatrice' || kind === 'manticore' || kind === 'stormmare' || kind === 'petalhopper';
  view.update(0, motionPreview ? -uid : 0); // measure these rigs before their tails start to sway
  $('rest').parentElement.hidden = $('sprint').parentElement.hidden = $('slash').hidden = !motionPreview;
  $('rest').checked = $('sprint').checked = false;
  const shownNow = view.shown.get(uid);
  // measure it at rest, facing the same way every time, so the numbers do not change as it turns
  if (shownNow) {
    const turn = shownNow.group.rotation.y;
    shownNow.group.rotation.y = 0;
    size = new THREE.Box3().setFromObject(shownNow.group).getSize(new THREE.Vector3());
    shownNow.group.rotation.y = turn;
  }
  const reach = Math.max(size.x, size.z) / 2;
  traveller.group.position.set(reach * 0.4, 0, reach + 0.9);
  world.player = { x: reach * 0.4, y: 0, z: reach + 0.9 }; // what a creature that watches you looks at
  rising = null;
  patch.scale.set((reach + 1.6) / 1.7, 1, (reach + 1.6) / 1.7);
  sea = !!ENEMY_KINDS[kind].sea;
  zoom = 1;
  for (const [k, row] of rows) row.classList.toggle('on', k === kind);
  rows.get(kind)?.scrollIntoView({ block: 'nearest' });
  $('tag').textContent = `${number(kind)} · ${nameOf(kind).toUpperCase()}`;
  drawData(kind, { x: size.x, y: Math.max(size.y, 0.1) });
  history.replaceState(null, '', `?${new URLSearchParams({ ...Object.fromEntries(params), kind })}`);
}

$('night').checked = params.has('night');
$('far').checked = params.has('far');
$('throne').checked = params.has('throne') || holdRise !== null;
$('throne').onchange = () => {
  if (!$('throne').checked && view.kinds[current]?.titan) rising = 0; // it rises from the throne
};
// Strike: it strikes, and if it throws something it throws it, slowly enough to look at
$('strike').onclick = () => {
  const k = ENEMY_KINDS[current];
  play(k.ranged && k.shot ? { type: 'shot', shot: k.shot, volley: VOLLEYS[current] ?? 1 } : { type: 'strike' });
};
$('slash').onclick = () => play({ type: 'strike' });
$('rest').onchange = () => { if ($('rest').checked) $('sprint').checked = $('walk').checked = $('fly').checked = false; };
$('sprint').onchange = () => { if ($('sprint').checked) $('rest').checked = $('walk').checked = $('fly').checked = false; };

// Play an attack on the screen, slowly enough to look at: the creature strikes, and whatever it
// throws flies out as the game draws it. Boss skills are shown by their shape: a slam, a line, a
// ring going outward and a salvo falling from above.
const timers = [];
function play(p) {
  const e = world.enemies[0];
  if (!e) return;
  for (const t of timers.splice(0)) clearTimeout(t);
  const k = ENEMY_KINDS[e.kind], dir = e.dir, big = Math.max(1, Math.min(8, size.y * 0.2)), sc = Math.max(1, size.y / 4); // shots and their pace grow with the creature
  const fx = Math.cos(dir), fz = -Math.sin(dir), from = Math.max(0.6, size.y * 0.55), front = Math.max(size.x, size.z) * 0.35;
  // the Titan gathers itself first, as in the game: the wind-up runs, then what it throws flies
  const titan = !!view.kinds[e.kind]?.titan, cockatrice = e.kind === 'cockatrice';
  const timedPose = cockatrice || e.kind === 'manticore' || e.kind === 'stormmare';
  const wait = titan && p.type === 'roar' ? 2 : titan || timedPose ? p.skill?.windup ?? 0 : 0;
  const later = (ms, fn) => timers.push(setTimeout(fn, ms + wait * 1000));
  const chargeTime = cockatrice && p.type === 'line' ? (p.skill.steps - 1) * CHARGE_STEP_TIME : 0;
  e.windup = wait + chargeTime;
  e.activeSkill = wait && p.skill ? { id: p.skill.id, name: p.skill.name, look: p.skill.look } : null;
  e.skillShow = wait ? e.windup + 0.9 : 0;
  const shoot = (shot, angle, speed = 2.6, y = from, vy = -from * 0.25, x = fx * front, z = fz * front, life = 2.6) =>
    world.projectiles.push({ x, y, z, vx: Math.cos(angle) * speed * sc, vz: -Math.sin(angle) * speed * sc, vy: vy * (vy > 0 ? sc : 1), life, shot, big });
  const ring = (a) => [Math.cos(a) * front, -Math.sin(a) * front]; // a point on its edge, facing a
  const shotOf = p.shot ?? p.skill?.shot ?? k.shot ?? 'barb';
  e.strike = wait ? 0 : 0.35;
  e.clawStrike = (e.kind === 'manticore' || e.kind === 'stormmare') && p.type === 'strike';
  if (p.type === 'shot') {
    const n = p.volley ?? 1;
    for (let i = 0; i < n; i++) shoot(shotOf, dir + (n > 1 ? (i - (n - 1) / 2) * 0.25 : 0));
  } else if (p.type === 'throw') {
    shoot(shotOf, dir, 3, from + 0.5, 1.6); // lobbed high, for what is out of reach
  } else if (p.type === 'impact') {
    if (p.skill.ranged) for (let i = 0; i < 3; i++) later(i * 180, () => { e.strike = 0.35; shoot(shotOf, dir + (i - 1) * 0.15); });
    else later(cockatrice ? 0 : 250, () => {
      if (cockatrice) e.strike = 0.35;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; shoot(shotOf, a, 2.2, 0.3, 0, ...ring(a), 0.9); }
    });
  } else if (p.type === 'line') {
    for (let i = 0; i < p.skill.steps; i++) later(i * CHARGE_STEP_TIME * 1000, () => { e.strike = 0.35; shoot(shotOf, dir, 5, from * 0.6, 0); });
  } else if (p.type === 'nova') {
    const n = p.skill.volley || 10;
    later(timedPose ? 0 : 300, () => {
      if (timedPose) e.strike = 0.35;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; shoot(shotOf, a, 3, Math.max(0.4, from * 0.3), 0, ...ring(a), 2); }
    });
  } else if (p.type === 'gaze') {
    for (let i = 0; i < p.skill.rays; i++) later(i * 200, () => { e.strike = 0.35; shoot(shotOf, dir + (i / (p.skill.rays - 1) - 0.5) * p.skill.arc, 4, from * 0.6, -from * 0.1); });
  } else if (p.type === 'pull') {
    later(600, () => { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; shoot(shotOf, a, 2.2, 0.3, 0, ...ring(a), 0.9); } });
  } else if (p.type === 'rings') {
    p.skill.bands.forEach((_, k) => later(300 + k * 400, () => { for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; shoot(shotOf, a, 2 + k, Math.max(0.4, from * 0.3), 0, ...ring(a), 1.4); } }));
  } else if (p.type === 'seals') {
    for (let i = 0; i < p.skill.count; i++) later(i * 200, () => {
      const a = (i / p.skill.count) * Math.PI * 2, r = i === p.skill.count - 1 ? 0 : front + 1 + (i % 2) * (front + 1.5);
      world.projectiles.push({ x: Math.cos(a) * r, y: size.y + 3, z: Math.sin(a) * r, vx: 0, vz: 0, vy: -4, life: (size.y + 3) / 4, shot: shotOf, big });
    });
  } else if (p.type === 'cataclysm') {
    for (let i = 0; i < p.skill.count; i++) later(i * 260, () => {
      const a = Math.random() * Math.PI * 2, r = front + 1 + Math.random() * (front + 1.5);
      world.projectiles.push({ x: Math.cos(a) * r, y: size.y + 3, z: Math.sin(a) * r, vx: 0, vz: 0, vy: -4, life: (size.y + 3) / 4, shot: shotOf, big });
    });
  } else if (p.type === 'roar') {
    for (let i = 0; i < 3; i++) later(i * 160, () => (e.strike = 0.35));
  }
}
const held = params.has('angle') ? Number(params.get('angle')) : null;
if (held !== null) $('turn').checked = false;
let spin = held ?? -0.6;

// drag to turn it, the wheel to step in and out
let drag = null;
const screen = $('screen');
screen.addEventListener('pointerdown', (ev) => {
  drag = { x: ev.clientX, spin };
  screen.setPointerCapture(ev.pointerId);
});
screen.addEventListener('pointermove', (ev) => {
  if (drag) spin = drag.spin + (ev.clientX - drag.x) * 0.01;
});
screen.addEventListener('pointerup', () => (drag = null));
screen.addEventListener('wheel', (ev) => {
  zoom = Math.min(2.5, Math.max(0.4, zoom * (ev.deltaY > 0 ? 1.1 : 0.9)));
  ev.preventDefault();
}, { passive: false });

drawList();
select(current);

let last = performance.now(), clock = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  if ($('turn').checked && !drag) spin += dt * 0.7;
  const night = $('night').checked;
  hemi.intensity = night ? 0.3 : 1;
  hemi.color.set(night ? 0x8fa6d8 : 0xffffff);
  sun.intensity = night ? 0.35 : 2;
  sun.color.set(night ? 0x9fb4ff : 0xffffff);
  ground.color.set(sea ? (night ? 0x1f3a5a : 0x3a7fb8) : night ? 0x3d5a3a : 0x6f9a4e);
  const flying = $('fly').checked;
  for (const e of world.enemies) {
    e.dir = spin;
    e.moving = $('walk').checked;
    e.previewRest = $('rest').checked;
    e.previewSprint = $('sprint').checked;
    if (view.kinds[e.kind]?.titan) {
      // on its throne, rising from it, or standing
      if (rising !== null) {
        rising += dt;
        e.rise = Math.min(1, rising / RISE_TIME);
        if (e.rise >= 1) {
          rising = null;
          delete e.rise;
          delete e.seated;
        }
      } else if ($('throne').checked) {
        e.seated = true;
        if (holdRise !== null) e.rise = holdRise;
      } else {
        delete e.seated;
        delete e.rise;
      }
      if (e.seated || e.rise != null) e.moving = false;
      throne.visible = !!(e.seated || e.rise != null);
      throne.rotation.y = e.dir;
    } else throne.visible = false;
    e.windup = Math.max(0, (e.windup ?? 0) - dt);
    e.skillShow = Math.max(0, (e.skillShow ?? 0) - dt);
    // Fly: it rises off the patch and beats its wings (a dragon's throw gusts across the ground)
    e.flying = flying;
    e.y += ((flying ? Math.max(1, size.y * 0.45) + Math.sin(clock * 1.3) * size.y * 0.04 : 0) - e.y) * Math.min(1, dt * 2);
    e.strike = Math.max(0, e.strike - dt);
  }
  for (const s of [...world.projectiles]) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    if ((s.life -= dt) <= 0) world.projectiles.splice(world.projectiles.indexOf(s), 1);
  }
  view.update(dt, clock);
  // the game keeps sea creatures just under the water line; here they swim on top of the patch,
  // which is drawn as water for them, so they are not hidden under it
  if (sea) for (const e of world.enemies) {
    const v = view.shown.get(e.id);
    if (v) v.group.position.y = 0.1 + Math.sin(clock * 2) * 0.08;
  }

  const w = screen.clientWidth, h = screen.clientHeight;
  if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio()) || renderer.domElement.height !== Math.floor(h * renderer.getPixelRatio())) renderer.setSize(w, h, false);
  renderer.setClearColor(night ? 0x141c2c : 0x9fc8e8);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  const tall = Math.max(size.y, 1.8), reach = (0.9 + Math.max(size.x, size.z + 3.4, tall) * 1.35) * zoom;
  if ($('far').checked) {
    // as the game shows it: the same downward look, and a tile the size it is on a full screen
    const away = (h / (2 * 78 * Math.tan((camera.fov * Math.PI) / 360))) * zoom;
    camera.position.set(0, away * Math.sin(0.96), away * Math.cos(0.96));
    camera.lookAt(0, 0.4, 0);
  } else {
    camera.position.set(reach, tall * 0.5 + reach * 0.45, reach * 1.25);
    camera.lookAt(0, tall * 0.45, 0);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Item pictures for the drops: building every sculpture takes a moment, so it happens after the
// first creature is on screen, and the entry is drawn again with them.
setTimeout(async () => {
  const [{ buildModels, buildItemModels }, { renderItemIcons }] = await Promise.all([import('../../render/engine/models.js'), import('../../render/equipment/itemicons.js')]);
  const items = buildItemModels(buildModels());
  const photo = renderItemIcons(items);
  icon = (id) => (items.has(id) ? photo(id) : null);
  drawData(current, { x: size.x, y: Math.max(size.y, 0.1) });
}, 300);
