import { LORE_NOTES as NOTES } from './lore-notes.js';
import { WORLD_LORE as PLACES } from './world-lore.js';
import { ENEMY_KINDS } from '../../game/simulation/game.js';
import { LORE, MYTHICS, TWELVE, MYTHICS_OF, DENIZENS_OF, isGreat, levelOf, tierName } from '../../game/creatures/mythics.js';
import { BUILDABLE, VEHICLE_PIECES, vehicleFacts, madeFrom, placeFacts, mountFacts, underground, rockUnder, creatureSections, creatureWhere } from './chronicle-facts.js';
import { ENHANCEMENTS, LOOT } from '../../game/equipment/enhance.js';
import { ITEMS } from '../../game/equipment/items.js';
import { BIOMES } from '../../world/terrain/biomes.js';
import { regionOf, regionBandText } from '../../world/geography/regions.js';
import { WILDLIFE } from '../../game/creatures/wildlife.js';
import { iconURL } from '../menus/icons.js';
import { blowText } from '../hud/creature-tip.js';
import { ALL_SKILL_NODES } from '../../game/progression/skilltree.js';
import { chronicleSkills, SKILL_FAMILIES } from './chronicle-skills.js';
// Stories records the regional narrative; contract and raid entries live outside this chapter.
// (those are claimed in the Mercenaries & Bounties menu: see claimedInMercMenu)
const isMainStory = q => !claimedInMercMenu(q);
import { claimedInMercMenu } from '../../game/story/world-story.js';
import { ARENA_RANKS } from '../../game/simulation/colosseum.js';
import { COLOSSEUM_NAME } from '../../world/features/colosseum.js';
import { chapterReader, PATH_ART, CHAPTER_ART, STORY_ART, STORY_ART_FALLBACKS } from './chronicle-reader.js';
import { visibleChronicleTabs, isLoreNoteUnlocked, isWorldStoryArcVisible } from '../../game/progression/unlocks.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

// What the journal says of each animal.
const ANIMALS = {
  deer: 'Grazes in the open and bolts at the first sound. Good meat and hide, if you can get close.',
  hen: 'Scratches about the meadows and takes little notice of you. Penned and fed, it lays an egg most mornings.',
  ram: 'A woolly, stubborn thing of the hills. Penned and fed, it gives a fleece to shear.',
  hare: 'All ears and hind legs. Gone before you have finished noticing it.',
  ptarmigan: 'A white bird of the snow, hard to see until it moves. It lays in a pen like a hen does.',
  fox: 'Clever and wary, with a fine red coat. It will not be led and it will not be caught napping.',
  boar: 'Heavy, bristled and not easily frightened. The best meat in the woods comes on four short legs.',
  wild_horse: 'Runs in small herds on open ground and keeps its distance. Offer it a carrot, and once it is tame a saddle makes a mount of it.',
  wild_camel: 'Unhurried, and not much bothered by you or by anything. It likes wheat. Saddled, it is slow but walks up ledges a horse cannot.',
  wild_unicorn: 'White, shy and seldom seen, among the blossom trees. It will come to a flower held out. There is nothing faster to ride.',
  black_war_horse: 'Half as big again as any other horse, coal black, and in no hurry to be caught. A carrot wins it over in the end. Nothing on four legs is faster to ride but the unicorn, or harder to bring down.',
  white_war_horse: 'The white kind, seen on the snow and in the blossom woods. As big, as fast and as strong as the black, and just as rare.',
  wild_pegasus: 'A winged horse of the high rock and the snow. It can be won over with an apple. Saddled, it flies.',
  salamander: 'A little lizard with coals down its back. It lives where nothing else can, and carries emberglass.',
};
// How the world works, for a traveller new to it.


const bulk = (size) => (size < 1 ? 'Small' : size < 2 ? 'Large' : size < 4 ? 'Huge' : size < 7 ? 'Colossal' : 'Titanic');
const THROWS = { spit: 'spit', pollen: 'stinging pollen', venom: 'venom', fire: 'fire', foxfire: 'fox-fire', ice: 'shards of ice', barb: 'barbs', bolt: 'lightning', wail: 'a wail' };
const pace = (speed) => (speed < 2 ? 'Slow' : speed < 2.8 ? 'Steady' : speed < 3.2 ? 'Fast' : 'Very fast');
const GROUPS = ['Weapons', 'Tools', 'Gear', 'Food and drink', 'Farming', 'Building', 'Vehicles', 'Vehicle parts', 'Materials'];
// The bookmarks down the side of the book: each holds a few chapters, and the tabs show only those.
const SVG = (paths) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths + '</svg>';
const BOOKMARKS = [
  { id: 'story', label: 'Story', short: 'Story', tabs: ['paths', 'worldstory', 'seals', 'lore'],
    icon: SVG('<path d="M5 4.5h11a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8.5h6"/>') },
  { id: 'world', label: 'World and creatures', short: 'World', tabs: ['world', 'creatures'],
    icon: SVG('<path d="M4 20V9l3-2 3 2v11M10 20v-7h4v7M14 20V9l3-2 3 2v11M3 20h18"/><path d="M4 9V6m3 1V4m3 5V6m4 3V6m3 1V4m3 5V6"/>') },
  { id: 'arsenal', label: 'Skills and gear', short: 'Gear', tabs: ['skills', 'vehicles', 'items'],
    icon: SVG('<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2M3.5 12.5h17M10.5 12.5v2h3v-2"/>') },
];
const bookmarkOf = (tab) => BOOKMARKS.find((m) => m.tabs.includes(tab)) ?? BOOKMARKS[0];
const groupOf = (def, id) => (VEHICLE_PIECES.has(id) ? 'Vehicle parts' : def.weapon || def.ranged || def.magic ? 'Weapons' : def.tool ? 'Tools' : def.armor ? 'Gear' : def.food || def.water || def.flask ? 'Food and drink'
  : def.plant ? 'Farming' : def.place || def.floor || def.roof || def.fill ? 'Building' : def.vehicle ? 'Vehicles' : 'Materials');

// Your Chronicle records paths, stories, skills, creatures, things, and places.
// Discovery pages stay blank until found; the skill catalog always shows unlock requirements.
//   all: true opens every page from the start (the dev server does this).
//   portrait(kind): a picture of a creature, as a data URL.
export class Chronicle {
  constructor(game, { all = false, portrait }) {
    this.game = game;
    this.all = all;
    this.portrait = portrait;
    this.tab = 'lore';
    this.lastTab = {};
    this.chapterSelection = {};
    this.wsFilter = 'all';
    this.wsArc = 'all';
    this.skillFilters = { search: '', branch: 'all', type: 'all', status: 'all' };
    this.root = document.getElementById('chronicle');
    // Clicks inside the Chronicle never reach the world behind it.
    for (const type of ['mousedown', 'mouseup', 'wheel', 'contextmenu']) this.root.addEventListener(type, (e) => e.stopPropagation());
    this.root.addEventListener('mousedown', (e) => {
      if (e.target === this.root) this.hide();
    });
    // which creatures leave each thing behind
    this.droppedBy = {};
    for (const [kind, drops] of Object.entries(LOOT)) for (const [item] of drops) (this.droppedBy[item] ??= []).push(kind);
  }

  get open() { return !this.root.classList.contains('hidden'); }

  toggle() {
    if (this.open) this.hide();
    else this.show();
  }

  /**
   * Opens the Chronicle modal, optionally switching directly to a specific tab (e.g., `'paths'`).
   *
   * How: Updates `this.tab` when `tab` is provided, refreshes held-item records via `noteItems()`,
   * unhides the modal root, and triggers `render()`.
   * Why: Allows HUD Progression Path clicks to jump straight to the Paths tab without extra clicks.
   * Benefits:
   * - Single-click navigation from HUD tracker into the Paths hub.
   *
   * @param {string|null} [tab=null] - Optional tab id to activate.
   */
  show(tab = null) {
    if (tab) this.tab = tab;
    this.game.noteItems();
    this.root.classList.remove('hidden');
    this.render();
  }

  hide() { this.root.classList.add('hidden'); }

  met(kind) { return this.all || this.game.journal.seen.has(kind); }
  held(id) { return this.all || this.game.journal.items.has(id); }
  walked(biome) { return this.all || this.game.journal.places.has(biome); }

  /**
   * Renders the Chronicle modal with strictly progressive tab, bookmark, and entry visibility.
   *
   * How: Queries `visibleChronicleTabs(this.game, { all: this.all })` to hide locked chapters
   * (`Paths`, `Chronicle`/World Story, `Seals`, `Skills`, `Vehicles`) until earned, falls back
   * `this.tab` to the first unlocked chapter when needed, and renders only discovered entries inside
   * each open chapter.
   * Why: Prevents early-game players from seeing endgame Progression Paths, World Story spoilers,
   * the Twelve Seals, and hundreds of undiscovered items all at once when Your Chronicle opens at Lv 3.
   * Benefits:
   * - Every tab and journal entry unlocks one by one as the player explores, crafts, and levels up.
   * - Preserves full catalog view automatically in `?arena` mode (`this.all === true`).
   *
   * @returns {void}
   */
  render() {
    if (!this.open) return;
    const j = this.game.journal, card = el('div', 'chronicle-card');
    const kinds = [...Object.keys(WILDLIFE), ...Object.keys(ENEMY_KINDS)], items = Object.keys(ITEMS), places = Object.keys(PLACES);
    const built = (kind) => this.held(kind) || this.held(vehicleFacts(kind).frame && Object.keys(ITEMS).find((id) => ITEMS[id].frame && ITEMS[id].vehicle === kind));
    const count = (list, known) => `${list.filter(known).length} / ${list.length}`;
    const openTabs = visibleChronicleTabs(this.game, { all: this.all });
    if (!openTabs.includes(this.tab)) {
      const sameMark = bookmarkOf(this.tab).tabs.find((t) => openTabs.includes(t));
      this.tab = sameMark ?? openTabs[0] ?? 'lore';
    }

    const head = el('header');
    const brand = el('div', 'chronicle-brand');
    brand.append(el('h2', '', 'Your Chronicle'), el('p', '', 'The paths you walk. The stories you uncover.'));
    head.append(brand);
    const back = el('button', 'chronicle-back chronicle-close', '← Back');
    back.type = 'button';
    back.append(el('kbd', '', 'J'));
    back.addEventListener('click', () => this.hide());
    head.append(back);
    const unlockedPathRows = (this.game.questlines?.journalRows?.() ?? []).filter((r) => this.all || !r.hidden);
    const pathDone = unlockedPathRows.reduce((acc, r) => acc + (r.stage ?? 0), 0);
    const pathTotal = unlockedPathRows.reduce((acc, r) => acc + (r.total ?? 0), 0);
    const mainStories = this.game.worldStory?.quests.filter(isMainStory) ?? [];
    const visibleArcIds = new Set(
      (this.game.worldStory?.arcs ?? [])
        .filter((arc) => isWorldStoryArcVisible(arc, this.game, { all: this.all }))
        .map((arc) => arc.id),
    );
    const visibleMainStories = mainStories.filter((q) => visibleArcIds.has(q.arcId));
    const wsDone = visibleMainStories.filter(q => this.game.worldStory.completed.has(q.id)).length;
    const wsTotal = visibleMainStories.length;
    const unlockedLoreCount = NOTES.filter(([title]) => isLoreNoteUnlocked(title, this.game, { all: this.all })).length;
    const mark = bookmarkOf(this.tab);
    this.lastTab[mark.id] = this.tab;
    const tabs = el('nav');
    tabs.setAttribute('aria-label', 'Chronicle chapters');
    for (const [id, label, tally] of [
      ['paths', 'Paths', `${pathDone} / ${pathTotal}`],
      ['worldstory', 'Chronicle', `${wsDone} / ${wsTotal}`],
      ['skills', 'Skills', count(ALL_SKILL_NODES, node => this.game.progress.has(node.id))],
      ['seals', 'Seals', `${this.game.twelve.taken.length} / 12`],
      ['world', 'World', count([...places, ...(this.game.colosseum?.site ? ['arena'] : [])], (b) => (b === 'arena' ? this.all || !!this.game.colosseum?.seen : this.walked(b)))],
      ['lore', 'Lore', `${unlockedLoreCount} / ${NOTES.length}`],
      ['creatures', 'Creatures', count(kinds, (k) => this.met(k))],
      ['vehicles', 'Vehicles', count(BUILDABLE, built)],
      ['items', 'Things', count(items, (i) => this.held(i))],
    ].filter(([id]) => mark.tabs.includes(id) && openTabs.includes(id))) {
      const b = el('button', 'tab' + (this.tab === id ? ' on' : ''), label);
      b.setAttribute('aria-pressed', String(this.tab === id));
      b.append(el('small', '', tally));
      b.addEventListener('click', () => {
        this.tab = id;
        this.render();
        this.root.querySelector('.chronicle-body').scrollTop = 0;
      });
      tabs.append(b);
    }
    head.append(tabs);
    card.append(head);

    const body = el('div', 'chronicle-body');
    if (this.tab === 'creatures') this.creatures(body, j);
    else if (this.tab === 'vehicles') this.vehicles(body, built);
    else if (this.tab === 'items') this.items(body);
    else if (this.tab === 'paths') this.paths(body);
    else if (this.tab === 'skills') this.skills(body);
    else if (this.tab === 'worldstory') this.worldStoryTab(body);
    else if (this.tab === 'seals') this.seals(body);
    else if (this.tab === 'lore') this.lore(body);
    else this.world(body);
    if (['paths', 'worldstory', 'seals', 'world', 'lore'].includes(this.tab)) {
      chapterReader(body, this.chapterSelection[this.tab], key => { this.chapterSelection[this.tab] = key; });
    }
    // the bookmarks on the book's edge, beside its pages
    const marks = el('nav', 'chronicle-marks');
    marks.setAttribute('aria-label', 'Chronicle sections');
    for (const m of BOOKMARKS) {
      const mOpen = m.tabs.filter((t) => openTabs.includes(t));
      if (!mOpen.length) continue;
      const b = el('button', 'chronicle-mark' + (m === mark ? ' on' : ''));
      b.type = 'button';
      b.innerHTML = m.icon;
      b.setAttribute('aria-label', m.label);
      b.setAttribute('aria-pressed', String(m === mark));
      b.dataset.tip = m.label;
      b.append(el('span', '', m.short));
      b.addEventListener('click', () => {
        if (m === mark) return;
        const remembered = this.lastTab[m.id];
        this.tab = remembered && mOpen.includes(remembered) ? remembered : mOpen[0];
        this.render();
        this.root.querySelector('.chronicle-body').scrollTop = 0;
      });
      marks.append(b);
    }
    const spread = el('div', 'chronicle-spread');
    spread.append(marks, body);
    card.append(spread);
    // The foot of the book explains how pages are written.
    const foot = el('footer', 'chronicle-foot');
    card.append(foot);
    foot.append(el('p', 'note', this.tab === 'skills'
      ? 'Browse every skill here. Learn skills and arrange your skill bar in Character → Skill tree (K).'
      : this.all
      ? 'Arena mode: every page is open from the start. In regular worlds each tab and entry unlocks as you discover it.'
      : 'Pages and chapters unlock one by one as you level up, gather items, meet creatures, and explore Emberglade.'));
    const scroll = this.root.querySelector('.chronicle-body')?.scrollTop ?? 0;
    this.root.replaceChildren(card);
    card.querySelector('.chronicle-body').scrollTop = scroll;
  }

  /**
   * How: Filters a catalog of all skills and opens each entry in the illustrated reader.
   * Why: Makes active and passive skills, art, effects, and unlock routes available in one chapter.
   * Benefits: Search stays focused while results update, and browsing never spends skill points.
   * @param {HTMLElement} body - Chronicle content container.
   * @returns {void}
   */
  skills(body) {
    body.classList.add('chronicle-skills');
    body.append(el('h3', '', 'Skills & arts'));
    body.append(el('p', 'note', 'Explore every skill family, from your first survival lessons to sovereign arts. Locked skills show their first-rank effects.'));
    const toolbar = el('div', 'chronicle-skill-filters');
    const searchLabel = el('label', '', 'Search skills');
    const search = el('input');
    search.type = 'search';
    search.placeholder = 'Name, effect or element';
    search.value = this.skillFilters.search;
    searchLabel.append(search);
    toolbar.append(searchLabel);
    const results = el('div', 'chronicle-skill-results');
    const back = el('button', 'chronicle-back chronicle-skill-return', '← Back to skills');
    back.type = 'button';
    let openedEntry;
    let browseScroll = 0;
    results.addEventListener('click', event => {
      const entry = event.target.closest('.chronicle-entry');
      const page = results.querySelector('.chronicle-page');
      if (!entry || !page || page.getClientRects().length) return;
      openedEntry = entry;
      browseScroll = body.scrollTop;
      body.classList.add('chronicle-skill-reading');
      body.scrollTop = 0;
      back.focus({ preventScroll: true });
    });
    back.addEventListener('click', () => {
      body.classList.remove('chronicle-skill-reading');
      body.scrollTop = browseScroll;
      openedEntry?.focus({ preventScroll: true });
    });
    const tally = el('p', 'note');
    tally.setAttribute('role', 'status');
    const renderEntries = () => {
      body.classList.remove('chronicle-skill-reading');
      const entries = chronicleSkills(this.game.progress, this.skillFilters);
      tally.textContent = `${entries.length} skill${entries.length === 1 ? '' : 's'} · ${entries.filter(entry => entry.learned).length} learned`;
      const grid = el('div', 'grid');
      for (const entry of entries) {
        const { node, rank, family, element } = entry;
        const card = el('article', 'place');
        card.dataset.entryId = node.id;
        card.dataset.entrySubtitle = `${family.name} · ${entry.state}`;
        if (node.active) card.dataset.skillId = node.id;
        else card.dataset.art = PATH_ART[node.branch] ?? '/chronicle/character-skills-showcase.png';
        const text = el('div', 'text');
        text.append(el('h4', '', node.name));
        text.append(el('p', 'fact', `${family.name} · ${node.active ? 'Active' : 'Passive · always on'} · ${element.name}`));
        text.append(el('p', 'quest-instruction', `${entry.state} · Rank ${rank} / ${node.ranks}`));
        text.append(el('p', 'lore', entry.description));
        if (!rank) text.append(el('p', 'where', 'Preview of rank 1.'));
        if (entry.casting) text.append(el('p', 'fact', `Base casting cost: ${entry.casting}`));
        text.append(el('p', 'fact', entry.requirement));
        if (entry.blocker) text.append(el('p', 'where', entry.blocker));
        card.append(text);
        grid.append(card);
      }
      results.replaceChildren(entries.length ? grid : el('p', 'note', 'No skills match these filters. Try another name or skill family.'));
      chapterReader(results, this.chapterSelection.skills, key => { this.chapterSelection.skills = key; });
      if (entries.length) results.prepend(back);
    };
    search.addEventListener('input', () => { this.skillFilters.search = search.value; renderEntries(); });
    for (const [key, label, options] of [
      ['branch', 'Skill family', [['all', 'All families'], ...SKILL_FAMILIES.map(family => [family.id, family.name])]],
      ['type', 'Skill type', [['all', 'All types'], ['active', 'Active'], ['passive', 'Passive']]],
      ['status', 'Learned status', [['all', 'All skills'], ['learned', 'Learned'], ['unlearned', 'Not learned']]],
    ]) {
      const field = el('label', '', label), select = el('select');
      for (const [value, name] of options) {
        const option = el('option', '', name);
        option.value = value;
        select.append(option);
      }
      select.value = this.skillFilters[key];
      select.addEventListener('change', () => { this.skillFilters[key] = select.value; renderEntries(); });
      field.append(select);
      toolbar.append(field);
    }
    body.append(toolbar, tally, results);
    renderEntries();
  }

  // ---- the creature logbook ----
  creatures(body, j) {
    const page = (kind) => {
      const spec = ENEMY_KINDS[kind], lore = LORE[kind], known = this.met(kind);
      const where = creatureWhere(spec, lore, known, kind);
      const p = el('article', 'creature' + (known ? '' : ' blank') + (isGreat(spec.tier) ? ' mythic' : ''));
      const img = el('img');
      img.src = this.portrait(kind);
      img.alt = '';
      const text = el('div', 'text');
      const title = el('h4', '', known ? lore.name : '???');
      // the tier is known even of a creature not yet met: it is what the stories all agree on
      if (spec.tier) title.append(el('i', 'tier tier-' + spec.tier, `${tierName(kind, spec.tier)} · Lv ${levelOf(kind, spec.tier)}`));
      text.append(title);
      if (!known) {
        text.append(el('p', 'where', where));
        p.append(img, text);
        return p;
      }
      text.append(el('p', 'where', where));
      const stats = el('div', 'stats');
      for (const [label, value] of [['Health', spec.hp], ['Blow', blowText(kind, this.game.rules)], ['Pace', pace(spec.speed)], ['Size', spec.mythic || spec.wanderer || spec.denizen ? bulk(spec.size) : spec.size > 1.1 ? 'Large' : 'Small'], ['Slain', j.slain[kind] ?? 0]]) {
        const s = el('span');
        s.append(el('b', '', String(value)), el('small', '', label));
        stats.append(s);
      }
      text.append(stats);
      const line = (cls, label, value) => {
        const row = el('p', cls);
        row.append(el('b', '', label + ' '), value);
        text.append(row);
      };
      line('strong', 'Strength:', lore.strong + (spec.ranged ? `. Attacks from a distance with ${THROWS[spec.shot] ?? 'spit'}` : '') + (spec.sea ? '. Only in deep water' : ''));
      if (spec.weak) line('weak', 'Weak to:', `${ENHANCEMENTS[spec.weak].name} (half as much damage again)`);
      if (spec.resist) line('resist', 'Shrugs off:', `${ENHANCEMENTS[spec.resist].name} (half damage)`);
      const drops = (LOOT[kind] ?? []).map(([item]) => ITEMS[item].name);
      if (drops.length) line('drops', 'Leaves:', [...new Set(drops)].join(', '));
      text.append(el('p', 'lore', lore.text));
      p.append(img, text);
      return p;
    };
    const section = (title, kinds) => {
      const knownKinds = kinds.filter((k) => this.met(k));
      if (!knownKinds.length) return false;
      body.append(el('h3', '', `${title} (${knownKinds.length} / ${kinds.length})`));
      const grid = el('div', 'grid');
      grid.append(...knownKinds.map(page));
      body.append(grid);
      return true;
    };
    const totalKinds = Object.keys(WILDLIFE).length + Object.keys(ENEMY_KINDS).length;
    const metTotal = [...Object.keys(WILDLIFE), ...Object.keys(ENEMY_KINDS)].filter((k) => this.met(k)).length;
    body.append(el('p', 'note', `Discovered ${metTotal} of ${totalKinds} creatures — encounter wildlife and foes in the wild to unlock their pages one by one.`));
    let renderedAny = this.animals(body);
    // then one section to each tier, Common to Absolute (only tiers with discovered foes appear)
    for (const s of creatureSections(ENEMY_KINDS)) {
      if (section(s.title, s.kinds)) renderedAny = true;
    }
    if (!renderedAny) {
      body.append(el('p', 'note', 'No creatures recorded yet. Walk closer to wild animals or foes to sketch your first page.'));
    }
  }

  // The animals: harmless, and worth knowing for what they give and which can be kept.
  animals(body) {
    const entries = Object.entries(WILDLIFE).filter(([kind]) => this.met(kind));
    if (!entries.length) return false;
    body.append(el('h3', '', `Animals (${entries.length} / ${Object.keys(WILDLIFE).length})`));
    const grid = el('div', 'grid');
    for (const [kind, a] of entries) {
      const p = el('article', 'creature');
      const img = el('img');
      img.src = this.portrait(kind);
      img.alt = '';
      const text = el('div', 'text');
      text.append(el('h4', '', a.name));
      text.append(el('p', 'where', a.biomes.map((b) => BIOMES[b].name).join(', ')));
      const stats = el('div', 'stats');
      for (const [label, value] of [['Health', a.hp], ['Pace', a.speed < 1 ? 'Slow' : a.speed < 1.5 ? 'Steady' : 'Fast'], ['Temper', a.shy >= 4 ? 'Skittish' : a.shy >= 2 ? 'Wary' : 'Bold'], ['Slain', this.game.journal.slain[kind] ?? 0]]) {
        const s = el('span');
        s.append(el('b', '', String(value)), el('small', '', label));
        stats.append(s);
      }
      text.append(stats);
      const line = (cls, label, value) => {
        const row = el('p', cls);
        row.append(el('b', '', label + ' '), value);
        text.append(row);
      };
      if (a.feed) line('weak', 'Keeping:', `Follows ${ITEMS[a.feed].name.toLowerCase()} in your hand. Feed a pair in a closed pen and they breed` + (a.produce ? `, and it gives ${ITEMS[a.produce].name.toLowerCase()}` : ''));
      else line('resist', 'Keeping:', 'Wild. It cannot be led or penned');
      line('drops', 'Leaves:', [...new Set(a.drops.map(([item]) => ITEMS[item].name))].join(', '));
      text.append(el('p', 'lore', ANIMALS[kind]));
      p.append(img, text);
      grid.append(p);
    }
    body.append(grid);
    return true;
  }

  // ---- vehicles: discovered vehicles and tamed/sighted mounts ----
  vehicles(body, built) {
    const knownVehicles = BUILDABLE.filter((kind) => built(kind));
    const mounts = mountFacts();
    const knownMounts = mounts.filter((m) => this.met(m.wild));
    body.append(el('p', 'note', `Discovered ${knownVehicles.length} / ${BUILDABLE.length} vehicles and ${knownMounts.length} / ${mounts.length} mounts — hold a frame or spot a wild mount to unlock each page.`));
    if (knownVehicles.length) {
      body.append(el('h3', '', `Built from a frame and its parts (${knownVehicles.length} / ${BUILDABLE.length})`));
      const grid = el('div', 'grid');
      for (const kind of knownVehicles) {
        const f = vehicleFacts(kind);
        const p = el('article', 'creature vehicle');
        const img = el('img');
        img.src = iconURL(kind);
        img.alt = '';
        const text = el('div', 'text');
        text.append(el('h4', '', f.name));
        text.append(el('p', 'where', f.goes + (f.climbs ? ' · climbs ledges' : '') + (f.inside ? ' · you ride inside' : '')));
        const stats = el('div', 'stats');
        for (const [label, value] of [['Speed', f.speed], ['Condition', f.condition ?? '-'], ['Shields', f.shields + '%'], ['Tiles', f.size ?? '-'], ['Range', f.range ? f.range : 'No fuel']]) {
          const s = el('span');
          s.append(el('b', '', String(value)), el('small', '', label));
          stats.append(s);
        }
        text.append(stats);
        const line = (cls, label, value) => {
          const row = el('p', cls);
          row.append(el('b', '', label + ' '), value);
          text.append(row);
        };
        line('strong', 'Frame:', f.frame);
        line('drops', 'Parts, in order:', f.parts.join(', '));
        line('weak', 'Runs on:', f.range ? `fuel, about ${f.range} tiles to a full tank` : 'wind and oars: it needs no fuel');
        if (f.shields) line('resist', 'Protection:', `takes ${f.shields} in every hundred of a blow for its rider`);
        text.append(el('p', 'lore', ITEMS[kind].hint ?? ''));
        p.append(img, text);
        grid.append(p);
      }
      body.append(grid);
    }

    // mounts: not built but tamed
    if (knownMounts.length) {
      body.append(el('h3', '', `Mounts: tamed, saddled and ridden (${knownMounts.length} / ${mounts.length})`));
      const stable = el('div', 'grid');
      for (const m of knownMounts) {
        const p = el('article', 'creature vehicle');
        const img = el('img');
        img.src = this.portrait(m.wild);
        img.alt = '';
        const text = el('div', 'text');
        text.append(el('h4', '', m.name));
        text.append(el('p', 'where', m.goes + (m.climbs ? ' · climbs ledges' : '')));
        const stats = el('div', 'stats');
        for (const [label, value] of [['Speed', m.speed], ['Health', m.condition], ['Shields', m.shields + '%'], ['Fuel', 'None']]) {
          const s = el('span');
          s.append(el('b', '', String(value)), el('small', '', label));
          stats.append(s);
        }
        text.append(stats);
        const how = el('p', 'weak');
        how.append(el('b', '', 'How: '), m.how);
        text.append(how);
        p.append(img, text);
        stable.append(p);
      }
      body.append(stable);
    }

    if (!knownVehicles.length && !knownMounts.length) {
      body.append(el('p', 'note', 'No vehicles or mounts discovered yet. Craft a vehicle frame or encounter wild horses, camels, or winged mounts as you explore.'));
    }
  }

  /**
   * Renders the Things (Items & Underground Ores) chapter, revealing items one by one as held.
   *
   * How: Filters every item group and underground ore table to only items where `this.held(id)` is true,
   * omitting empty groups and displaying an overall discovery counter.
   * Why: Showing hundreds of `???` locked item placeholders spoils recipes, endgame weapons, and gear
   * tiers before the player discovers them.
   * Benefits:
   * - Clean, scannable inventory encyclopedia that grows naturally with every item collected or crafted.
   *
   * @param {HTMLElement} body - Chronicle content container.
   * @returns {void}
   */
  items(body) {
    const facts = (def) => {
      const out = [];
      if (def.weapon) out.push(`Weapon: ${def.weapon} damage a blow`);
      if (def.magic) out.push(`Magic weapon: ${def.magic.damage} base power · ${def.magic.mana} mana · ${def.magic.range} tile range`);
      if (def.tool) out.push(`Tool: ${def.tool}`);
      if (def.uses) out.push(`Lasts ${def.uses} uses`);
      if (def.armor) out.push(`Worn on the ${def.armor}` + (def.def ? `: ${def.def} armour` : '') + (def.warm ? ', warm' : '') + (def.cool ? ', cool' : ''));
      if (def.food) out.push(`Restores ${def.food} food`);
      if (def.water) out.push(`Restores ${def.water} water`);
      if (def.place || def.floor || def.roof) out.push('Can be built with');
      if (def.plant) out.push('Planted on tilled soil');
      if (def.bag) out.push(def.bag === Infinity ? 'Carries without limit' : `Adds ${def.bag} slots to carry in`);
      if (def.frame) out.push('The frame a vehicle is built on');
      else if (def.vehicle) out.push('Something to ride');
      return out;
    };
    const allItemIds = Object.keys(ITEMS);
    const heldTotal = allItemIds.filter((id) => this.held(id)).length;
    body.append(el('p', 'note', `Discovered ${heldTotal} of ${allItemIds.length} things — gather, craft, or loot items to unlock their entries one by one.`));
    let shownAnyGroup = false;
    for (const group of GROUPS) {
      const groupIds = allItemIds.filter((id) => groupOf(ITEMS[id], id) === group);
      const knownIds = groupIds.filter((id) => this.held(id)).sort((a, b) => ITEMS[a].name.localeCompare(ITEMS[b].name));
      if (!knownIds.length) continue;
      shownAnyGroup = true;
      body.append(el('h3', '', `${group} (${knownIds.length} / ${groupIds.length})`));
      const grid = el('div', 'grid things');
      for (const id of knownIds) {
        const def = ITEMS[id];
        const p = el('article', 'thing');
        const img = el('img');
        img.src = iconURL(id);
        img.alt = '';
        img.loading = 'lazy';
        const text = el('div', 'text');
        text.append(el('h4', '', def.name));
        for (const f of facts(def)) text.append(el('p', 'fact', f));
        if (def.hint) text.append(el('p', 'lore', def.hint));
        const made = madeFrom(id);
        if (made) text.append(el('p', 'made', `Made ${made.at ? 'at a ' + made.at : 'by hand'}${made.makes > 1 ? ' (' + made.makes + ' at a time)' : ''}: ${made.needs.join(', ')}`));
        const from = (this.droppedBy[id] ?? []).filter((k) => this.met(k)).map((k) => LORE[k].name);
        if (from.length) text.append(el('p', 'drops', 'Left by: ' + from.join(', ')));
        p.append(img, text);
        grid.append(p);
      }
      body.append(grid);
    }
    if (!shownAnyGroup) {
      body.append(el('p', 'note', 'No items recorded yet. Pick up wood, stones, berries, or craft tools to begin filling this chapter.'));
    }

    // what lies in the rock, by depth: reveal each ore only once discovered
    const ores = underground();
    const knownOres = ores.filter((ore) => this.held(ore.item));
    if (knownOres.length) {
      body.append(el('h3', '', `Underground (${knownOres.length} / ${ores.length})`));
      const deep = el('div', 'grid things');
      for (const ore of knownOres) {
        const p = el('article', 'thing');
        const img = el('img');
        img.src = iconURL(ore.item);
        img.alt = '';
        img.loading = 'lazy';
        const t = el('div', 'text');
        t.append(el('h4', '', ore.name));
        t.append(el('p', 'fact', `From ${ore.depth} tiles down` + (ore.region === 'frost' ? ', under the frozen country only' : ore.region === 'heat' ? ', under the volcanic country only' : '')));
        t.append(el('p', 'fact', `${ore.hits} blows by hand; a good pickaxe is far quicker`));
        p.append(img, t);
        deep.append(p);
      }
      body.append(deep);
    }
  }

  // the Sunken Colosseum: written once the player has stood in the pit
  arena(body) {
    const c = this.game.colosseum, site = c?.site;
    if (!c || !site) return;
    const known = this.all || c.seen;
    if (!known) return;
    body.append(el('h3', '', 'Arena'));
    const grid = el('div', 'grid');
    const p = el('article', 'place');
    p.dataset.entryId = 'arena:colosseum';
    p.dataset.art = '/chronicle/chapters/sunken-colosseum.jpg';
    const t = el('div', 'text');
    t.append(el('h4', '', COLOSSEUM_NAME));
    const from = this.game.player;
    t.append(el('p', 'lore', 'A great round pit sunk sixty tiles into the starter lands: ten planted terraces, a two-tier colonnade over a dark gallery, and a pool and a gong on the floor. Strike the gong and the Mercenary and Adventurers’ Guild send fighters down to meet you.'));
    if (from && Math.hypot(site.x - from.x, site.z - from.z) > 90) {
      const dx = site.x - from.x, dz = site.z - from.z, d = Math.round(Math.hypot(dx, dz));
      const dir = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][((Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) % 8) + 8) % 8];
      t.append(el('p', 'fact', `About ${d} tiles ${dir} of you; a stone cutting climbs out of it to the south.`));
    }
    t.append(el('p', 'fact', 'Win bouts to climb the ranks: ' + ARENA_RANKS.map((r) => r.name).join(' → ') + '. Higher ranks bring more challengers and richer purses.'));
    t.append(el('p', 'weak', 'Falling in a bout is a yield, not a death: you keep your pack and only the streak is lost. Walking out of the pit forfeits the bout.'));
    const R = ARENA_RANKS[c.rank];
    t.append(el('p', 'made', `Your record: ${R.name} rank` + (Number.isFinite(R.wins) ? ` (${c.wins} / ${R.wins} wins to ${ARENA_RANKS[c.rank + 1].name})` : '') + ` · ${c.totalWins} won, ${c.losses} lost · best streak ${c.best}`));
    p.append(t);
    grid.append(p);
    body.append(grid);
  }

  /**
   * Renders the Progression Paths tab showing all five parallel questlines, step progress, rewards,
   * and a HUD tracking toggle for each path.
   *
   * How: Reads structured summaries from `this.game.questlines.journalRows()`, renders a card per path
   * with its color accent, completion ratio, pin-to-HUD button, and step checklist (done, active, locked).
   * Why: Gives players an at-a-glance hub for all five progression tracks alongside Hesper's main story.
   * Benefits:
   * - Players can freely choose which progression path to track on their HUD at any moment.
   * - Clearly exposes permanent stat/skill point rewards and Relic Art unlocks ahead of time.
   *
   * @param {HTMLElement} body - Chronicle content container.
   */
  paths(body) {
    const ql = this.game.questlines;
    if (!ql) return;
    const allRows = ql.journalRows();
    const visibleRows = allRows.filter((row) => this.all || !row.hidden);
    const done = visibleRows.reduce((acc, r) => acc + (r.stage ?? 0), 0);
    const total = visibleRows.reduce((acc, r) => acc + (r.total ?? 0), 0);
    const readyCount = ql.readyCount;
    body.append(el('h3', '', `Progression Paths: ${done} of ${total} milestones complete` + (readyCount ? ` · ${readyCount} ready to claim!` : '')));
    body.append(el('p', 'note', 'Paths unlock one by one as you reach their level and meet their teachers across Emberglade.'));
    if (readyCount > 1) {
      const allBtn = el('button', 'chip on', `Claim all ready (${readyCount})`);
      allBtn.addEventListener('click', () => {
        ql.claimAll();
        this.render();
      });
      body.append(allBtn);
    }
    const grid = el('div', 'grid');
    for (const row of visibleRows) {
      const card = el('article', 'place');
      const swatch = el('i', 'swatch');
      swatch.style.background = row.colour;
      card.dataset.entryId = row.id;
      card.dataset.art = PATH_ART[row.id] ?? '/scenes/hesper-camp.jpg';
      const text = el('div', 'text');
      const title = el('h4', '', `${row.name} (${row.stage}/${row.total})`);
      text.append(title, el('p', 'lore', row.summary));
      if (row.hidden) {
        const requirement = row.minLevel ? `Reach level ${row.minLevel} and ` : '';
        const begin = row.teacher ? 'meet this path’s teacher to begin its trials.' : 'follow the clues in Velaris to begin this path.';
        text.append(el('p', 'quest-instruction', row.lockedText ? `◇ Not yet begun — ${row.lockedText}` : `◇ Not yet begun — ${requirement}${begin}`));
        card.append(swatch, text);
        grid.append(card);
        continue;
      }
      if (!row.done) {
        if (row.canClaim) {
          const claim = el('button', 'chip on', '★ Claim Reward');
          claim.addEventListener('click', () => {
            ql.claim(row.id);
            this.render();
          });
          text.append(claim);
        }
        if (row.returnToTeacher) text.append(el('p', 'strong quest-instruction', '☯ Return to your teacher to learn this skill.'));
        if (!row.clueGated) {
          const pin = el('button', 'chip' + (row.pinned ? ' on' : ''), row.pinned ? '◆ Tracking on HUD' : 'Track on HUD');
          pin.addEventListener('click', () => {
            ql.pin(row.id);
            this.render();
          });
          text.append(pin);
        }
      }
      const hiddenCount = row.steps.filter((s) => s.hidden).length;
      for (const s of row.steps) {
        if (s.hidden) continue;
        const mark = s.state === 'done' ? '✓' : s.state === 'ready' ? '★' : s.state === 'active' ? '◆' : '○';
        const prog = (s.state === 'active' || s.state === 'ready') && s.progress[1] > 1 ? ` (${s.progress[0]}/${s.progress[1]})` : '';
        const cls = s.state === 'done' ? 'weak' : s.state === 'ready' || s.state === 'active' ? 'strong' : 'where';
        const instruction = el('p', `${cls} quest-instruction`, `${mark} ${s.title}${prog}: ${s.text}`);
        if (s.rewardText) instruction.append(el('span', 'quest-reward', `Reward: ${s.rewardText}`));
        text.append(instruction);
      }
      if (hiddenCount > 0) {
        text.append(el('p', 'where quest-instruction', `🔒 ${hiddenCount} remaining clue${hiddenCount === 1 ? '' : 's'} hidden — complete the current trial to uncover the next clue.`));
      }
      card.append(swatch, text);
      grid.append(card);
    }
    if (!grid.children.length) body.append(el('p', 'note', 'Your paths are waiting to be discovered. Meet teachers and follow the clues you find across Emberglade to begin a new chapter.'));
    body.append(grid);
  }

  /**
   * Renders the World Story & Mercenary Saga tab inside the Chronicle (`J → Chronicle`).
   *
   * How: Displays aggregate World Chronicle completion (`X / 180`), liberated Fortress count (`Y / 48`),
   * Hesper's Chronicle Milestone claim bar, category/arc filters (All Open, Mercenary Quests, Fortress
   * Raids, Completed, and 15 Story Arcs), plus interactive Track on Map and Claim Reward actions.
   * Why: Gives players a clean, structured RPG chronicle hub to browse and track hundreds of
   * world-scattered main story quests and Mercenary Fortress Raids without UI clutter.
   * Benefits:
   * - Direct one-click tracking on the BigMap + Compass + 3D Waypoint beam.
   * - Clear visibility into Hesper's narrative connections and rewards across every continent.
   *
   * @param {HTMLElement} body - Chronicle content container.
   */
  worldStoryTab(body) {
    const ws = this.game.worldStory;
    if (!ws) return;
    const allMainQuests = ws.quests.filter(isMainStory);
    const storyIds = new Set(allMainQuests.map(q => q.id));
    const allArcs = ws.arcs.filter(arc => arc.questIds.some(id => storyIds.has(id)));
    const arcs = allArcs.filter(arc => isWorldStoryArcVisible(arc, this.game, { all: this.all }));
    const visibleArcIds = new Set(arcs.map(arc => arc.id));
    const quests = allMainQuests.filter(q => visibleArcIds.has(q.arcId));
    const readyQuests = quests.filter(q => ws.completed.has(q.id) && !ws.claimed.has(q.id));
    const ready = readyQuests.length;
    const completed = quests.filter(q => ws.completed.has(q.id)).length;
    if (!['all', 'open', 'ready', 'done'].includes(this.wsFilter)) this.wsFilter = 'all';
    if (this.wsArc !== 'all' && !arcs.some(arc => arc.id === this.wsArc)) this.wsArc = 'all';

    const hiddenArcCount = allArcs.length - arcs.length;
    body.append(el('h3', '', `Hesper's Main Story: ${completed} / ${quests.length} uncovered chapters complete`));
    body.append(el('p', 'note', hiddenArcCount > 0
      ? `Chapters unfold region by region as you explore Emberglade (${hiddenArcCount} uncharted ${hiddenArcCount === 1 ? 'country remains' : 'countries remain'}).`
      : 'Follow the main story across the twelve regions — from Hesper’s first signals to the Seals of the Twelve.'));
    if (ready) {
      const claimAllBtn = el('button', 'chip on', `★ Claim All Ready (${ready})`);
      claimAllBtn.addEventListener('click', () => {
        for (const quest of readyQuests) ws.claim(quest.id);
        this.render();
      });
      body.append(claimAllBtn);
    }
    const filterRow = el('div', 'row-buttons');
    for (const [fId, fLabel] of [
      ['all', `All chapters (${quests.length})`],
      ['open', 'Available'],
      ['ready', `Ready to Claim (${ready})`],
      ['done', 'Completed'],
    ]) {
      const b = el('button', 'chip' + (this.wsFilter === fId ? ' on' : ''), fLabel);
      b.setAttribute('aria-pressed', String(this.wsFilter === fId));
      b.addEventListener('click', () => {
        this.wsFilter = fId;
        this.render();
      });
      filterRow.append(b);
    }
    body.append(filterRow);

    const arcRow = el('div', 'row-buttons');
    const allArcBtn = el('button', 'chip' + (this.wsArc === 'all' ? ' on' : ''), `All ${arcs.length} storylines`);
    allArcBtn.setAttribute('aria-pressed', String(this.wsArc === 'all'));
    allArcBtn.addEventListener('click', () => {
      this.wsArc = 'all';
      this.render();
    });
    arcRow.append(allArcBtn);
    for (const arc of arcs) {
      const chapterIds = arc.questIds.filter(id => storyIds.has(id));
      const arcDone = chapterIds.filter(id => ws.completed.has(id)).length;
      const b = el('button', 'chip' + (this.wsArc === arc.id ? ' on' : ''), `${arc.badge} (${arcDone}/${chapterIds.length})`);
      b.setAttribute('aria-pressed', String(this.wsArc === arc.id));
      b.title = arc.name;
      b.addEventListener('click', () => {
        this.wsArc = arc.id;
        this.render();
      });
      arcRow.append(b);
    }
    body.append(arcRow);

    const filtered = quests.filter((q) => {
      if (this.wsArc !== 'all' && q.arcId !== this.wsArc) return false;
      const isComp = ws.completed.has(q.id);
      const isClaimed = ws.claimed.has(q.id);
      if (this.wsFilter === 'open') return !isComp;
      if (this.wsFilter === 'ready') return isComp && !isClaimed;
      if (this.wsFilter === 'done') return isComp;
      return true;
    });

    const shown = filtered;
    const arcsById = new Map(arcs.map(arc => [arc.id, { ...arc, questIds: arc.questIds.filter(id => storyIds.has(id)) }]));

    const grid = el('div', 'grid');
    const p = this.game.player;
    for (const q of shown) {
      const isComp = ws.completed.has(q.id);
      const isClaimed = ws.claimed.has(q.id);
      const isTracked = ws.trackedId === q.id;
      const card = el('article', 'place');
      const swatch = el('i', 'swatch');
      swatch.style.background = isClaimed ? '#7fe08a' : q.color;
      card.dataset.entryId = q.id;
      card.dataset.art = CHAPTER_ART[q.id] ?? STORY_ART[q.arcId] ?? '/scenes/hesper-camp.jpg';
      const text = el('div', 'text');
      const arc = arcsById.get(q.arcId);
      if (arc) card.dataset.entrySubtitle = `${arc.badge} · ${arc.questIds.indexOf(q.id) + 1}/${arc.questIds.length}`;
      const dist = Math.round(Math.hypot(q.x - p.x, q.z - p.z));
      const tag = q.kind === 'fortress' ? '🏰 Fortress Raid' : q.isMerc ? '⚔ Mercenary Story' : '✦ World Chronicle';
      text.append(el('h4', '', `${isClaimed ? '✓ ' : isComp ? '★ ' : ''}${q.title} · Lv ${q.level}`));
      if (arc) text.append(el('p', 'fact', `${arc.name} · Chapter ${arc.questIds.indexOf(q.id) + 1} of ${arc.questIds.length}`));
      text.append(el('p', 'fact', `${tag} · ${q.regionName} (${dist.toLocaleString()} m)`));
      text.append(el('p', 'lore', q.hesperLink));
      text.append(el('p', 'strong quest-instruction', q.text));
      const r = q.reward ?? {};
      const rParts = [`+${r.coins ?? 0} coins`, `+${r.xpLevels ?? 0} lv XP`];
      if (r.statPoints) rParts.push(`+${r.statPoints} stat pts`);
      if (r.skillPoints) rParts.push(`+${r.skillPoints} skill pts`);
      text.append(el('p', 'quest-reward', `Reward: ${rParts.join(' · ')}`));

      const btns = el('div', 'row-buttons');
      if (isComp && !isClaimed) {
        const claimBtn = el('button', 'chip on', '★ Claim Reward');
        claimBtn.addEventListener('click', () => {
          ws.claim(q.id);
          this.render();
        });
        btns.append(claimBtn);
      } else if (!isClaimed) {
        const trackBtn = el('button', 'chip' + (isTracked ? ' on' : ''), isTracked ? '◆ Tracked on Map' : 'Track & Locate');
        trackBtn.addEventListener('click', () => {
          ws.track(q.id);
          this.hide();
          this.game.emit('showguide', { quest: { id: 'worldstory:tracked' }, follow: true });
        });
        btns.append(trackBtn);
      }
      if (btns.children.length) text.append(btns);
      card.append(swatch, text);
      grid.append(card);
    }
    if (!shown.length) {
      body.append(el('p', 'note', 'No matching quests in this filter. Try another filter or Arc above!'));
    } else {
      body.append(grid);
    }
  }

  // ---- the seals of the Twelve: a tally, then one row to each, in the order of their guardians' levels ----
  seals(body) {
    const t = this.game.twelve, rows = t.journalRows();
    body.append(el('h3', '', `Seals taken: ${t.taken.length} of 12`));
    body.append(el('p', 'note', 'Twelve guardians keep the seals that bind the Unmade Titan. Each holds a part of what it was made to be.'));
    if (!rows.length) return void body.append(el('p', 'note', 'Hesper has not yet told you of the seals.'));
    const grid = el('div', 'grid');
    for (const r of rows) {
      const p = el('article', 'place' + (r.state === 'unknown' ? ' blank' : ''));
      p.dataset.entryId = r.id;
      p.dataset.art = `/chronicle/seals/${r.id}.jpg`;
      const text = el('div', 'text');
      text.append(el('h4', '', r.title));
      if (r.state !== 'unknown') {
        const seal = TWELVE[r.id];
        const region = BIOMES[MYTHICS[r.id].biome].name;
        p.dataset.entrySubtitle = `${region} · ${r.state === 'taken' ? 'Taken' : 'Discovered'}`;
        text.append(el('p', 'fact', `${region} · Guardian level ${seal.level}`));
        text.append(el('p', 'lore', LORE[r.id].text));
        text.append(el('p', 'quest-instruction', `The Titan’s binding: ${seal.holds}.`));
        if (r.state === 'taken') text.append(el('p', 'lore', seal.heard));
      }
      for (const line of r.lines) text.append(el('p', r.state === 'taken' ? 'lore' : 'where quest-instruction', line));
      p.append(text);
      grid.append(p);
    }
    body.append(grid);
  }

  // ---- the world ----
  lore(body) {
    const unlockedNotes = NOTES.filter(([title]) => isLoreNoteUnlocked(title, this.game, { all: this.all }));
    body.append(el('h3', '', `Field notes & lore (${unlockedNotes.length} / ${NOTES.length})`));
    body.append(el('p', 'note', 'Field notes unlock one by one as you level up, meet villagers, learn skills, and uncover Emberglade’s mysteries.'));
    const notes = el('div', 'grid notes');
    for (const [title, text] of unlockedNotes) {
      const n = el('article', 'place');
      const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      n.dataset.entryId = `lore:${id}`;
      n.dataset.art = `/chronicle/lore/${id}.jpg`;
      const t = el('div', 'text');
      t.append(el('h4', '', title), el('p', 'lore', text));
      n.append(t);
      notes.append(n);
    }
    body.append(notes);
  }

  world(body) {
    const entries = Object.entries(PLACES);
    const knownEntries = entries.filter(([biome]) => this.walked(biome));
    body.append(el('h3', '', `Regions & resources (${knownEntries.length} / ${entries.length})`));
    body.append(el('p', 'note', 'Travel across Emberglade to chart each new country and record what lies beneath it.'));
    const grid = el('div', 'grid');
    for (const [biome, text] of knownEntries) {
      const p = el('article', 'place');
      p.dataset.entryId = `region:${biome}`;
      p.dataset.art = STORY_ART[`arc_${biome}`];
      const swatch = el('i', 'swatch');
      swatch.style.background = '#' + BIOMES[biome].ground[0].toString(16).padStart(6, '0');
      const t = el('div', 'text');
      const reg = regionOf(biome);
      t.append(el('h4', '', `${BIOMES[biome].name} · ${regionBandText(biome)} (${reg.tier})`));
      t.append(el('p', 'lore', text));
      const facts = placeFacts(biome);
      if (facts.found.length) t.append(el('p', 'fact', 'Found here: ' + facts.found.join(', ')));
      if (facts.animals.length) t.append(el('p', 'weak', 'Animals: ' + facts.animals.map((k) => (this.met(k) ? WILDLIFE[k].name : '???')).join(', ')));
      const rock = rockUnder(biome);
      if (biome !== 'ocean') t.append(el('p', 'made', 'In the rock: ' + rock.ores.map((o) => o.name).join(', ') + (rock.rich ? ' (rich: nearly twice the ore)' : '')));
      const rare = MYTHICS_OF[biome].map((k) => (this.met(k) ? LORE[k].name : '???'));
      t.append(el('p', 'drops', 'Great creatures: ' + rare.join(', ')));
      const own = (DENIZENS_OF[biome] ?? []).map((k) => (this.met(k) ? LORE[k].name : '???'));
      if (own.length) t.append(el('p', 'drops', 'Denizens: ' + own.join(', ')));
      p.append(swatch, t);
      grid.append(p);
    }
    if (!knownEntries.length) {
      body.append(el('p', 'note', 'Walk outward from Hesper’s watchfire to chart your first region.'));
    } else {
      body.append(grid);
    }
    this.arena(body);
  }
}
