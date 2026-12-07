// The combat playground, on the dev server at ?arena (main.js): a cleared patch of ground near the
// player, a panel to put creatures, bounty hunters and soldiers into it, to change the character's
// level, stats, weapon, armour and skills, to retune creatures and weapons in memory, and to run
// headless fights (dev/sim-worker.js). A meter reads every blow. main.js saves and syncs nothing here.
import './arena.css';
import { ENEMY_KINDS } from '../../game/simulation/game.js';
import { ITEMS, ARMOR_SLOTS } from '../../game/equipment/items.js';
import { isWeaponItem, weaponClassOf, WEAPON_CLASSES } from '../../game/equipment/weapons.js';
import { ENHANCEMENTS } from '../../game/equipment/enhance.js';
import { SET_LIST } from '../../game/equipment/sets.js';
import { ALL_SKILL_NODES, branchOf } from '../../game/progression/skilltree.js';
import { STATS } from '../../game/progression/progress.js';
import { TIER_NAMES } from '../../game/creatures/mythics.js';
import { learnTree, spreadStats, arm } from './fight-bot.js';
import {
  arenaKinds, findArenaSpot, clearArena, spotNear, spawnFoe, spawnMercenary, spawnSoldier, setDummy,
  arenaFighters, removeFighter, ARENA_ARCHETYPES, ARENA_RANKS, ARENA_RADIUS, nameOf,
} from './arena-spawn.js';
import { DamageMeter, SOURCES } from './arena-meter.js';

const MIDDAY = 0.3;
const KINDS = arenaKinds();
const WEAPONS = Object.entries(ITEMS)
  .filter(([, d]) => isWeaponItem(d) && !d.arrow)
  .map(([id, d]) => ({ id, name: d.name, cls: weaponClassOf(id, d), dmg: weaponDamage(d) }))
  .sort((a, b) => a.dmg - b.dmg);
const EDGES = Object.entries(ENHANCEMENTS).filter(([, e]) => e.on === 'weapon' || e.on === 'any');

function weaponDamage(d) {
  return d.weapon ?? d.ranged?.damage ?? d.magic?.damage ?? 0;
}

function fmt(n, digits = 1) {
  if (!Number.isFinite(n)) return '—';
  const a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(1) + 'k';
  if (a >= 100) return Math.round(n).toLocaleString();
  return n.toFixed(digits);
}
const pct = (x) => `${(x * 100).toFixed(1)}%`;

// a small DOM builder: h('button', { class: 'x', onclick }, 'text', child)
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}
const field = (label, input) => h('label', { class: 'ar-field' }, h('span', {}, label), input);
const num = (value, attrs = {}) => h('input', { type: 'number', value, ...attrs });

function kindSelect(attrs = {}) {
  const groups = new Map();
  for (const k of KINDS) {
    if (!groups.has(k.tier)) groups.set(k.tier, h('optgroup', { label: TIER_NAMES[k.tier] ?? k.tier }));
    groups.get(k.tier).append(h('option', { value: k.kind }, `${k.name} · Lv ${k.level}`));
  }
  return h('select', attrs, ...groups.values());
}

function fillWeapons(sel, { auto = false } = {}, { cls = '', q = '' } = {}) {
  const was = sel.value;
  sel.replaceChildren();
  if (auto) sel.append(h('option', { value: '' }, 'Metal sword of the level'));
  for (const c of WEAPON_CLASSES) {
    if (cls && c.id !== cls) continue;
    const list = WEAPONS.filter((w) => w.cls === c.id && (!q || w.name.toLowerCase().includes(q) || w.id.includes(q)));
    if (list.length) sel.append(h('optgroup', { label: c.label }, ...list.map((w) => h('option', { value: w.id }, `${w.name} · ${w.dmg}`))));
  }
  if ([...sel.options].some((o) => o.value === was)) sel.value = was;
  else if (sel.value !== was) sel.dispatchEvent(new Event('change'));
}

function weaponSelect(attrs = {}, opts = {}) {
  const sel = h('select', attrs);
  fillWeapons(sel, opts);
  return sel;
}

// A weapon list with a search box and a class filter over it.
function weaponPicker(attrs = {}, opts = {}) {
  const sel = weaponSelect(attrs, opts);
  const q = h('input', { type: 'search', placeholder: 'Search weapons', 'aria-label': 'Search weapons' });
  const cls = h('select', { 'aria-label': 'Weapon class' }, h('option', { value: '' }, 'All classes'),
    ...WEAPON_CLASSES.filter((c) => WEAPONS.some((w) => w.cls === c.id)).map((c) => h('option', { value: c.id }, `${c.label} (${WEAPONS.filter((w) => w.cls === c.id).length})`)));
  const apply = () => fillWeapons(sel, opts, { cls: cls.value, q: q.value.trim().toLowerCase() });
  q.addEventListener('input', apply);
  cls.addEventListener('change', apply);
  return { sel, bar: h('div', { class: 'ar-filter' }, q, cls) };
}

export function installArena(game, { preload = () => {}, refresh = () => {} } = {}) {
  const p = game.player;
  // the fights happen on the Sunken Colosseum's floor, north of its pool, when the world has one;
  // otherwise on the nearest open ground
  const pit = game.gen.colosseum;
  const centre = pit ? { x: pit.x + 0.5, z: pit.z + 9.5, found: true, colosseum: true } : findArenaSpot(game, p.x, p.z);
  const state = { godMode: false, freeSkills: false, lockDay: true, tab: 'foes', overrides: { kinds: {}, items: {} }, originals: { kinds: {}, items: {} } };
  const meter = new DamageMeter(game);

  // the ground, and nothing else wandering in
  if (!centre.colosseum) clearArena(game, centre); // the colosseum's floor is clear already
  game.colosseumOpen = !!centre.colosseum; // the creatures put in the pit can stand and move in it
  for (const e of [...game.enemies]) if (!e.arena) game.removeEnemy(e);
  game.spawnTimer = game.golemTimer = game.wanderTimer = game.seaTimer = game.denizenTimer = game.regionalTimer = game.caveTimer = Infinity;
  const toCentre = () => {
    Object.assign(p, { x: centre.x, z: centre.z + 5, vy: 0 });
    p.y = game.ground(p.x, p.z);
    preload(centre.x, centre.z);
  };
  toCentre();
  game.time = MIDDAY;
  game.toast(centre.colosseum ? `Combat arena ready in ${pit.name}. Nothing here is saved.` : centre.found ? 'Combat arena ready. Nothing here is saved.' : 'No open ground nearby: the arena is where you stand. Nothing here is saved.');

  const tick = game.tick.bind(game);
  game.tick = (dt, ...rest) => {
    if (state.lockDay) game.time = MIDDAY;
    p.hunger = p.thirst = 10;
    if (state.freeSkills) {
      game.actives.cool = {};
      p.mana = game.maxMana;
    }
    for (const v of game.villagers.list) if (v.arena) v.angry = 30;
    tick(dt, ...rest);
    meter.advance(dt);
  };
  game.on((type, data) => {
    if (type === 'hit' && data?.foe?.dummy) data.foe.hp = data.foe.maxHp ?? ENEMY_KINDS[data.foe.kind].hp;
    // god mode: the blow is counted, then made good before it can fell anyone
    if (type === 'hurt' && state.godMode) p.health = game.maxHealth;
  });
  const changed = () => {
    game.clampVitals();
    game.emit('inv');
    game.emit('progress');
    refresh();
  };

  // ---------- the panel ----------
  const meterBox = h('div');
  const body = h('div', { class: 'ar-body' });
  const tabs = ['foes', 'npcs', 'you', 'gear', 'skills', 'tune', 'sim'];
  const tabLabels = { foes: 'Foes', npcs: 'NPCs', you: 'You', gear: 'Gear', skills: 'Skills', tune: 'Tune', sim: 'Sim' };
  const nav = h('nav', { class: 'ar-tabs', role: 'tablist' }, ...tabs.map((t) => h('button', { type: 'button', role: 'tab', 'data-tab': t, onclick: () => show(t) }, tabLabels[t])));
  const panel = h('aside', { id: 'arena-panel', 'aria-label': 'Combat arena' },
    h('header', {},
      h('strong', {}, 'Combat arena'),
      h('button', { type: 'button', class: 'ar-ghost', title: 'Back to the arena', onclick: toCentre }, 'Recall'),
      h('button', { type: 'button', class: 'ar-ghost', 'aria-label': 'Collapse panel', onclick: () => panel.classList.toggle('collapsed') }, '–')),
    h('section', { class: 'ar-meter' }, meterBox, h('button', { type: 'button', class: 'ar-ghost ar-reset', onclick: () => { meter.reset(); update(); } }, 'Reset meter')),
    nav, body);
  // nothing is redrawn while a button is held, or the button pressed would be gone before the click
  let pressing = false;
  panel.addEventListener('pointerdown', () => (pressing = true));
  addEventListener('pointerup', () => (pressing = false), true);
  // keys and clicks in the panel stay out of the game
  for (const ev of ['keydown', 'keyup', 'wheel', 'pointerdown', 'mousedown', 'mouseup', 'contextmenu']) panel.addEventListener(ev, (e) => e.stopPropagation());
  document.body.append(panel);

  let live = null; // the part of the open tab redrawn as the fight goes on
  function show(t) {
    state.tab = t;
    for (const b of nav.children) b.setAttribute('aria-selected', String(b.dataset.tab === t));
    live = null;
    body.replaceChildren(...TABS[t]());
    update();
  }

  // ---------- the meter ----------
  function drawMeter() {
    const s = meter.summary(), m = meter, kill = m.kills[0];
    meterBox.replaceChildren(...[
      h('div', { class: 'ar-big' },
        h('div', {}, h('b', {}, fmt(s.dps)), h('small', {}, 'DPS')),
        h('div', {}, h('b', {}, fmt(s.dealt, 0)), h('small', {}, 'dealt')),
        h('div', {}, h('b', {}, fmt(s.taken, 0)), h('small', {}, 'taken')),
        h('div', {}, h('b', {}, fmt(s.t)), h('small', {}, 'seconds'))),
      h('div', { class: 'ar-sources' }, ...SOURCES.filter((src) => m.bySource[src] > 0).map((src) => h('span', { 'data-src': src }, `${src} ${fmt(m.bySource[src], 0)}`))),
      h('div', { class: 'ar-line' },
        `${m.hits} hits · crit ${s.hits ? pct(s.critRate) : '—'} · biggest ${m.biggest ? `${fmt(m.biggest.amount)} (${m.biggest.source})` : '—'}`),
      h('div', { class: 'ar-line' }, `struck ${m.struck}× · worst ${fmt(m.worst)} · dodged ${m.dodges} · ${fmt(s.dtps)} taken/s`),
      kill ? h('div', { class: 'ar-line ar-kill' }, `Last kill: ${kill.name}${kill.level ? ` Lv ${kill.level}` : ''} in ${fmt(kill.t)} s`) : null,
      m.lastFight ? h('div', { class: 'ar-line ar-dim' }, `Previous fight: ${fmt(m.lastFight.dps)} DPS over ${fmt(m.lastFight.t)} s`) : null,
      h('div', { class: 'ar-log' }, ...m.log.map((l) => h('span', { class: l.crit ? 'crit' : '', 'data-src': l.source }, `${fmt(l.amount)} ${l.name}`))),
    ].filter(Boolean));
  }

  // ---------- who is in the arena ----------
  function fighterList() {
    const box = h('div', { class: 'ar-live' });
    live = () => {
      const list = arenaFighters(game);
      box.replaceChildren(
        h('div', { class: 'ar-row ar-head' }, h('span', {}, `In the arena (${list.length})`),
          list.length ? h('button', { type: 'button', class: 'ar-ghost', onclick: () => { for (const f of arenaFighters(game)) removeFighter(game, f); update(); } }, 'Clear all') : null),
        ...list.map((f) => h('div', { class: 'ar-row' },
          h('span', { class: 'ar-name', title: f.name }, `${f.name}${f.level ? ` · Lv ${f.level}` : ''}`),
          h('span', { class: 'ar-hp' }, h('i', { style: `width:${Math.max(0, Math.min(100, (f.hp / f.maxHp) * 100))}%` }), h('em', {}, `${fmt(Math.max(0, f.hp), 0)} / ${fmt(f.maxHp, 0)}`)),
          f.type === 'foe' ? h('button', { type: 'button', class: f.dummy ? 'ar-chip on' : 'ar-chip', title: 'Training dummy: stands still, never strikes, never falls', onclick: () => { setDummy(f.ref, !f.dummy); update(); } }, 'dummy') : null,
          h('button', { type: 'button', class: 'ar-x', 'aria-label': `Remove ${f.name}`, onclick: () => { removeFighter(game, f); update(); } }, '×'))));
    };
    return box;
  }

  // ---------- tabs ----------
  const TABS = {
    foes() {
      const search = h('input', { type: 'search', placeholder: 'Search creatures…' });
      const pick = kindSelect({ size: 9, class: 'ar-list' });
      const level = num(1, { min: 1, max: 1000 }), count = num(1, { min: 1, max: 12 }), dist = num(6, { min: 2, max: ARENA_RADIUS + 4 });
      pick.addEventListener('change', () => (level.value = KINDS.find((k) => k.kind === pick.value)?.level ?? 1));
      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        for (const o of pick.querySelectorAll('option')) o.hidden = !!q && !o.textContent.toLowerCase().includes(q) && !o.value.includes(q);
      });
      const spawn = (dummy) => {
        if (!pick.value) return game.toast('Pick a creature first');
        for (let i = 0; i < +count.value; i++) spawnFoe(game, pick.value, { level: +level.value, at: spotNear(game, centre, +dist.value, i), dummy });
        update();
      };
      return [search, pick,
        h('div', { class: 'ar-grid3' }, field('Level', level), field('Count', count), field('Distance', dist)),
        h('div', { class: 'ar-buttons' },
          h('button', { type: 'button', onclick: () => spawn(false) }, 'Spawn'),
          h('button', { type: 'button', class: 'ar-alt', onclick: () => spawn(true) }, 'Spawn as dummy')),
        h('p', { class: 'ar-note' }, 'Spawned creatures hunt at any hour and never wander off or burn in daylight. A dummy stands still, never strikes and never falls, for clean damage readings.'),
        fighterList()];
    },

    npcs() {
      const arch = h('select', {}, ...ARENA_ARCHETYPES.map((a) => h('option', { value: a.id }, a.label)));
      const mLevel = num(20, { min: 1, max: 1000 });
      const rank = h('select', {}, ...ARENA_RANKS.map((r) => h('option', { value: r.id }, `${r.label} (Lv ${r.band[0]}–${r.band[1]})`)));
      const sLevel = num(20, { min: 1, max: 1000 });
      rank.addEventListener('change', () => {
        const band = ARENA_RANKS.find((r) => r.id === rank.value)?.band;
        if (band) sLevel.value = Math.round((band[0] + band[1]) / 2);
      });
      return [
        h('h4', {}, 'Mercenary / bounty hunter'),
        h('div', { class: 'ar-grid2' }, field('Archetype', arch), field('Level', mLevel)),
        h('button', { type: 'button', onclick: () => { spawnMercenary(game, { archetype: arch.value, level: +mLevel.value, at: spotNear(game, centre, 8), centre }); update(); } }, 'Spawn hunter'),
        h('p', { class: 'ar-note' }, 'Stats of a real bounty hunter of that level, with its archetype\'s skills. It fights without a bounty.'),
        h('h4', {}, 'Soldier'),
        h('div', { class: 'ar-grid2' }, field('Rank', rank), field('Level', sLevel)),
        h('button', { type: 'button', onclick: () => { spawnSoldier(game, { rank: rank.value, level: +sLevel.value, at: spotNear(game, centre, 6), centre }); update(); } }, 'Spawn soldier'),
        h('p', { class: 'ar-note' }, 'A castle soldier of that rank and level who has turned on you.'),
        fighterList()];
    },

    you() {
      const pr = game.progress;
      const level = num(pr.level, { min: 1, max: 1000 });
      const gear = h('input', { type: 'checkbox', checked: true });
      const stats = Object.entries(STATS).map(([id, s]) => {
        const input = num(pr.stats[id], { min: 0, max: pr.cap(id), title: s.text });
        input.addEventListener('change', () => {
          pr.stats[id] = Math.max(0, Math.min(pr.cap(id), Math.round(+input.value || 0)));
          input.value = pr.stats[id];
          changed();
        });
        return field(s.name, input);
      });
      const toggle = (key, label, hint) => {
        const box = h('input', { type: 'checkbox', checked: state[key], onchange: () => (state[key] = box.checked) });
        return h('label', { class: 'ar-check', title: hint }, box, label);
      };
      const enemyDamage = num(game.rules.enemyDamage, { min: 0, max: 10, step: 0.25 });
      enemyDamage.addEventListener('change', () => (game.rules.enemyDamage = Math.max(0, +enemyDamage.value || 0)));
      const readout = h('div', { class: 'ar-readout' });
      live = () => readout.replaceChildren(
        ...[['Health', `${fmt(p.health, 0)} / ${fmt(game.maxHealth, 0)}`], ['Mana', `${fmt(p.mana, 0)} / ${fmt(game.maxMana, 0)}`],
          ['Attack power', fmt(game.attackPower)], ['Swing', `${game.swingTime.toFixed(2)} s`], ['Swing DPS', fmt(game.attackPower / game.swingTime)],
          ['Skill power', fmt(game.skillPower)], ['Crit', pct(game.critChance)], ['Dodge', pct(game.dodgeChance)], ['Armour', fmt(game.defense)],
          ['Stat points', pr.statPoints], ['Skill points', pr.skillPoints]]
          .map(([k, v]) => h('div', {}, h('span', {}, k), h('b', {}, String(v)))));
      return [
        h('div', { class: 'ar-grid2' }, field('Level', level), h('label', { class: 'ar-check' }, gear, 'with metal gear')),
        h('div', { class: 'ar-buttons' },
          h('button', { type: 'button', onclick: () => { pr.level = Math.max(1, Math.min(1000, Math.round(+level.value || 1))); changed(); show('you'); } }, 'Set level'),
          h('button', { type: 'button', class: 'ar-alt', title: 'The Sim\'s build: every node the level allows, stats 30% Vitality, 30% Strength, 15% Fortitude, 10% Precision, 15% Spirit', onclick: () => {
            pr.level = Math.max(1, Math.min(1000, Math.round(+level.value || 1)));
            for (const id of Object.keys(pr.stats)) pr.stats[id] = 0;
            pr.reset();
            learnTree(pr);
            spreadStats(pr);
            if (gear.checked) arm(game, pr.level);
            changed();
            p.health = game.maxHealth;
            p.mana = game.maxMana;
            show('you');
          } }, 'Auto build')),
        readout,
        h('h4', {}, 'Stats'), h('div', { class: 'ar-grid2' }, ...stats),
        h('h4', {}, 'Rules'),
        toggle('godMode', 'God mode (damage still counted)', 'Your health is made good after every blow, so the meter still shows what you took'),
        toggle('freeSkills', 'No cooldowns, endless mana'),
        toggle('lockDay', 'Hold the clock at midday'),
        field('Creature damage ×', enemyDamage),
        h('div', { class: 'ar-buttons' },
          h('button', { type: 'button', onclick: () => { p.health = game.maxHealth; p.mana = game.maxMana; } }, 'Heal'),
          h('button', { type: 'button', class: 'ar-alt', onclick: toCentre }, 'Back to the arena'))];
    },

    gear() {
      const { sel: weapon, bar: weaponFilter } = weaponPicker({ size: 9, class: 'ar-list' });
      const edge = h('select', {}, h('option', { value: '' }, 'No edge'), ...EDGES.map(([id, e]) => h('option', { value: id, title: e.text }, e.name)));
      const set = h('select', {}, ...SET_LIST.map((s) => h('option', { value: s.id }, s.name)));
      const equip = () => {
        if (!weapon.value) return game.toast('Pick a weapon first');
        game.inv.slots[game.selected] = { id: weapon.value, n: 1, ...(edge.value ? { e: edge.value } : {}) };
        if (ITEMS[weapon.value].ranged && !game.inv.count('arrow')) game.inv.add('arrow', 99);
        changed();
      };
      const held = h('div', { class: 'ar-readout' });
      live = () => {
        const it = game.held, def = it ? ITEMS[it.id] : null;
        held.replaceChildren(
          h('div', {}, h('span', {}, 'In hand'), h('b', {}, def ? `${def.name}${it.e ? ` (${ENHANCEMENTS[it.e]?.name ?? it.e})` : ''}` : 'nothing')),
          h('div', {}, h('span', {}, 'Attack power'), h('b', {}, fmt(game.attackPower))),
          h('div', {}, h('span', {}, 'Swing'), h('b', {}, `${game.swingTime.toFixed(2)} s`)),
          h('div', {}, h('span', {}, 'Swing DPS'), h('b', {}, fmt(game.attackPower / game.swingTime))),
          h('div', {}, h('span', {}, 'Armour'), h('b', {}, fmt(game.defense))));
      };
      return [
        h('p', { class: 'ar-note' }, 'Equips into the selected hotbar slot. Bows get arrows.'),
        weaponFilter,
        weapon,
        field('Edge', edge),
        h('div', { class: 'ar-buttons' },
          h('button', { type: 'button', onclick: equip }, 'Equip'),
          h('button', { type: 'button', class: 'ar-alt', onclick: () => { const it = game.held; if (!it) return; if (edge.value) it.e = edge.value; else delete it.e; changed(); } }, 'Edge on held')),
        held,
        h('h4', {}, 'Armour'),
        set,
        h('div', { class: 'ar-buttons' },
          h('button', { type: 'button', onclick: () => { game.equipSet(set.value); changed(); } }, 'Wear set'),
          h('button', { type: 'button', class: 'ar-alt', onclick: () => { const back = ARMOR_SLOTS.indexOf('back'); game.armor.slots.forEach((_, i) => { if (i !== back) game.armor.slots[i] = null; }); changed(); } }, 'Take armour off'))];
    },

    skills() {
      const pr = game.progress;
      const search = h('input', { type: 'search', placeholder: 'Search skills…' });
      const list = h('div', { class: 'ar-skills' });
      const grant = (n) => {
        pr.master(n.id);
        if (n.active && !pr.bar.includes(n.id)) pr.toBar(n.id);
      };
      const draw = () => {
        const q = search.value.trim().toLowerCase();
        list.replaceChildren(...ALL_SKILL_NODES.filter((n) => !q || n.name.toLowerCase().includes(q) || branchOf(n)?.name?.toLowerCase().includes(q)).map((n) => {
          const on = pr.rank(n.id) >= (n.ranks ?? 1), barred = pr.bar.includes(n.id);
          const label = n.active ? (barred ? 'on bar' : on ? 'to bar' : 'grant') : on ? 'granted' : 'grant';
          return h('div', { class: 'ar-row' },
            h('span', { class: 'ar-name', title: n.text ?? '' }, n.name, h('small', {}, ` ${branchOf(n)?.name ?? ''}${n.active ? '' : ' · passive'}`)),
            h('button', { type: 'button', class: barred || (!n.active && on) ? 'ar-chip on' : 'ar-chip', onclick: () => {
              grant(n);
              if (n.active && !pr.bar.includes(n.id)) game.toast('The skill bar is full: clear it first');
              changed();
              draw();
            } }, label));
        }));
      };
      search.addEventListener('input', draw);
      draw();
      return [
        h('p', { class: 'ar-note' }, 'Grant puts a skill at its top rank, whatever the level or whatever unlocks it (questline, guild rank, Haki training), and an active onto the skill bar.'),
        search,
        h('div', { class: 'ar-buttons' },
          h('button', { type: 'button', onclick: () => { for (const n of ALL_SKILL_NODES) pr.master(n.id); changed(); draw(); game.toast(`Granted all ${ALL_SKILL_NODES.length} skills`); } }, 'Grant every skill'),
          h('button', { type: 'button', class: 'ar-alt', onclick: () => { game.clearSkillBar(); draw(); } }, 'Clear skill bar')),
        list];
    },

    tune() {
      const kind = kindSelect();
      const hp = num(0, { min: 0, step: 'any' }), damage = num(0, { min: 0, step: 'any' }), speed = num(0, { min: 0, step: 'any' });
      const loadKind = () => {
        const s = ENEMY_KINDS[kind.value];
        hp.value = s.hp;
        damage.value = s.damage;
        speed.value = s.speed;
      };
      kind.addEventListener('change', loadKind);
      loadKind();
      const { sel: weapon, bar: weaponFilter } = weaponPicker();
      const wDamage = num(0, { min: 0, step: 'any' }), cleave = num(0, { min: 0, step: 'any' }), stun = num(0, { min: 0, step: 'any' });
      const loadWeapon = () => {
        const d = ITEMS[weapon.value];
        wDamage.value = weaponDamage(d);
        cleave.value = d.cleave ?? 0;
        stun.value = d.stun ?? 0;
      };
      weapon.addEventListener('change', loadWeapon);
      loadWeapon();
      const out = h('textarea', { readOnly: true, rows: 6, class: 'ar-json' });
      const showChanges = () => (out.value = JSON.stringify(state.overrides, null, 2));
      showChanges();
      const keep = (table, key, source, keys) => (state.originals[table][key] ??= Object.fromEntries(keys.map((k) => [k, source[k]])));
      const applyKind = () => {
        const s = ENEMY_KINDS[kind.value], patch = { hp: +hp.value, damage: +damage.value, speed: +speed.value };
        keep('kinds', kind.value, s, Object.keys(patch));
        Object.assign(s, patch);
        state.overrides.kinds[kind.value] = patch;
        showChanges();
        game.toast(`${nameOf(kind.value)} retuned (health applies to new spawns)`);
      };
      const applyWeapon = () => {
        const d = ITEMS[weapon.value], v = +wDamage.value;
        const patch = d.ranged ? { ranged: { ...d.ranged, damage: v } } : d.magic ? { magic: { ...d.magic, damage: v } } : { weapon: v, cleave: +cleave.value, stun: +stun.value };
        keep('items', weapon.value, d, ['weapon', 'cleave', 'stun', 'ranged', 'magic'].filter((k) => k in d || k in patch));
        Object.assign(d, patch);
        state.overrides.items[weapon.value] = patch;
        showChanges();
        game.toast(`${d.name} retuned`);
      };
      const undo = (table, key, target) => {
        const was = state.originals[table][key];
        if (!was) return;
        for (const [k, v] of Object.entries(was)) if (v === undefined) delete target[k]; else target[k] = v;
        delete state.originals[table][key];
        delete state.overrides[table][key];
        showChanges();
      };
      return [
        h('p', { class: 'ar-note' }, 'Changes live in memory only: a reload puts every number back. The Sim runs with them too.'),
        h('h4', {}, 'Creature'), kind,
        h('div', { class: 'ar-grid3' }, field('Health', hp), field('Damage', damage), field('Speed', speed)),
        h('div', { class: 'ar-buttons' },
          h('button', { type: 'button', onclick: applyKind }, 'Apply'),
          h('button', { type: 'button', class: 'ar-alt', onclick: () => { undo('kinds', kind.value, ENEMY_KINDS[kind.value]); loadKind(); } }, 'Undo')),
        h('h4', {}, 'Weapon'), weaponFilter, weapon,
        h('div', { class: 'ar-grid3' }, field('Damage', wDamage), field('Cleave', cleave), field('Stun', stun)),
        h('div', { class: 'ar-buttons' },
          h('button', { type: 'button', onclick: applyWeapon }, 'Apply'),
          h('button', { type: 'button', class: 'ar-alt', onclick: () => { undo('items', weapon.value, ITEMS[weapon.value]); loadWeapon(); } }, 'Undo')),
        h('h4', {}, 'Changes'), out,
        h('div', { class: 'ar-buttons' },
          h('button', { type: 'button', onclick: async () => {
            try {
              await navigator.clipboard.writeText(out.value);
              game.toast('Changes copied');
            } catch {
              out.select();
            }
          } }, 'Copy changes'),
          h('button', { type: 'button', class: 'ar-alt', onclick: () => {
            for (const k of Object.keys(state.originals.kinds)) undo('kinds', k, ENEMY_KINDS[k]);
            for (const k of Object.keys(state.originals.items)) undo('items', k, ITEMS[k]);
            loadKind();
            loadWeapon();
          } }, 'Undo all'))];
    },

    sim() {
      const kinds = kindSelect({ multiple: true, size: 8, class: 'ar-list' });
      const levels = h('input', { type: 'text', placeholder: 'blank: each creature\'s own level' });
      const actives = h('input', { type: 'checkbox', checked: true });
      const weapon = weaponSelect({}, { auto: true });
      const seed = num(7, { min: 1 });
      const table = h('tbody');
      const status = h('p', { class: 'ar-note' }, 'Each fight builds its own world first (about 3 s), so a long list takes a while.');
      let worker = null;
      const stop = () => {
        worker?.terminate();
        worker = null;
        run.disabled = false;
        halt.disabled = true;
      };
      const run = h('button', { type: 'button', onclick: () => {
        const picked = [...kinds.selectedOptions].map((o) => o.value);
        if (!picked.length) return game.toast('Pick one or more creatures (Ctrl-click for several)');
        const lv = levels.value.split(/[\s,]+/).map(Number).filter((n) => n >= 1 && n <= 1000);
        const jobs = picked.flatMap((kind) => (lv.length ? lv : [KINDS.find((k) => k.kind === kind)?.level ?? 1]).map((level) => ({ kind, level, actives: actives.checked, weapon: weapon.value, seed: +seed.value || 7 })));
        table.replaceChildren();
        stop();
        let done = 0;
        status.textContent = `Running ${jobs.length} fight${jobs.length > 1 ? 's' : ''}…`;
        run.disabled = true;
        halt.disabled = false;
        worker = new Worker(new URL('./sim-worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }) => {
          if (data.type === 'done') {
            status.textContent = `Done: ${jobs.length} fight${jobs.length > 1 ? 's' : ''}.`;
            return stop();
          }
          done++;
          const { job } = data, r = data.result;
          status.textContent = `Running… ${done} / ${jobs.length}`;
          table.append(r
            ? h('tr', { class: r.won ? 'won' : 'lost' },
              h('td', {}, nameOf(job.kind)), h('td', {}, job.level), h('td', {}, r.won ? 'won' : r.t >= 240 ? 'time' : 'lost'),
              h('td', {}, fmt(r.t)), h('td', {}, fmt(r.dps)), h('td', {}, fmt(r.dealt, 0)), h('td', {}, fmt(r.taken, 0)),
              h('td', {}, r.won ? pct(r.healthLeft) : `foe ${pct(r.foeLeft)}`))
            : h('tr', {}, h('td', { colSpan: 8 }, `${nameOf(job.kind)} Lv ${job.level}: ${data.message}`)));
        };
        worker.onerror = (e) => {
          status.textContent = `The worker failed: ${e.message}`;
          stop();
        };
        worker.postMessage({ jobs, overrides: state.overrides });
      } }, 'Run');
      const halt = h('button', { type: 'button', class: 'ar-alt', disabled: true, onclick: () => { stop(); status.textContent = 'Stopped.'; } }, 'Stop');
      return [
        h('p', { class: 'ar-note' }, 'Headless fights on the real game loop: the Sim\'s build of each level (full tree, balanced stats, metal armour) against each creature, closing in, swinging and casting as a player would.'),
        kinds,
        field('Levels', levels),
        h('div', { class: 'ar-grid2' }, field('Weapon', weapon), field('Seed', seed)),
        h('label', { class: 'ar-check' }, actives, 'Cast actives'),
        h('div', { class: 'ar-buttons' }, run, halt),
        status,
        h('table', { class: 'ar-table' },
          h('thead', {}, h('tr', {}, ...['Creature', 'Lv', '', 'Time', 'DPS', 'Dealt', 'Taken', 'Left'].map((t) => h('th', {}, t)))),
          table)];
    },
  };

  function update() {
    drawMeter();
    live?.();
  }
  show('foes');
  setInterval(() => {
    if (!pressing && !panel.classList.contains('collapsed')) update();
  }, 250);
  window.__arena = { game, centre, state, meter, spawnFoe: (kind, opts = {}) => spawnFoe(game, kind, { at: spotNear(game, centre, 6), ...opts }) };
  return window.__arena;
}
