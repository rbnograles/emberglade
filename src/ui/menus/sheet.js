import { ITEMS } from '../../game/equipment/items.js';
import { OUTFITS, RARITIES } from '../../game/equipment/outfits.js';
import { ENHANCEMENTS } from '../../game/equipment/enhance.js';
import { setView } from '../equipment/set-view.js';
import { badgeURL } from '../equipment/set-badges.js';
import { STATS, MAX_LEVEL, xpToNext, HEALTH_PER_POINT } from '../../game/progression/progress.js';
import { BRANCHES, NODES, ALL_SKILL_NODES, NODE, EX_ARTS, EX_BRANCH, RANK_ARTS, RANK_BRANCH, QUEST_ARTS, QUEST_BRANCH, INVOCATIONS, INVOCATIONS_BRANCH, ELEMENTALS, ELEMENTAL_BRANCH, TIER_NAMES, SKILL_SLOTS, SKILL_ELEMENTS, skillElement, tierLevel, tierCost, describe, activeCost, branchOf } from '../../game/progression/skilltree.js';
import { armourBlock } from '../../game/equipment/items.js';
import { skillIcon, SKILL_KEYS, skillKeyLabel, shortSkillName } from '../skills/skillbar.js';
import { settings, keyName, saveSettings } from '../../core/settings.js';
import { TITLES, TITLE_RARITY, MAX_EQUIPPED_TITLES, authorityLabel } from '../../game/progression/titles.js';
import { isFeatureUnlocked, FEATURE_UNLOCKS } from '../../game/progression/unlocks.js';
import { cloud } from '../../core/cloud.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null && text !== '') e.textContent = text;
  return e;
};
const pct = (x) => Math.round(x * 100) + '%';
const big = (n) => Math.round(n).toLocaleString('en-GB');
const LOCK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

// A passive skill has no artwork: a plain glyph says what kind of gain it is.
const PASSIVE_GLYPHS = {
  guard: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/>',
  edge: '<path d="M19 4l-9.5 9.5M19 4v4l-8 8-3-3 8-8zM5 19l2.5-2.5"/>',
  stride: '<path d="M5 7l5 5-5 5M12 7l5 5-5 5"/>',
  spark: '<path d="M12 3l2.2 5.6L20 9.3l-4.4 3.9L17 19l-5-3-5 3 1.4-5.8L4 9.3l5.8-.7z"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14zM5 19l8-8"/>',
};
const PASSIVE_KINDS = {
  guard: ['health', 'armor', 'guard', 'greatGuard', 'lowGuard', 'thorns', 'deathless', 'manaShield', 'fall', 'weather', 'unbroken'],
  edge: ['melee', 'damage', 'cleave', 'execute', 'critDamage', 'crit', 'fury', 'swing', 'ranged', 'draw', 'great', 'weakEdge', 'knock', 'leech', 'keeper', 'arrowSave', 'endlessArrows'],
  stride: ['speed', 'sprintCost', 'swim', 'breath', 'dodge', 'energy', 'energyRegen', 'freeSprint'],
  spark: ['mana', 'manaRegen', 'skill', 'manaCost', 'cooldown', 'limitless'],
};
const passiveGlyph = (node) => {
  const mod = Object.keys(node.mods ?? {})[0];
  const kind = Object.keys(PASSIVE_KINDS).find((k) => PASSIVE_KINDS[k].includes(mod)) ?? 'leaf';
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${PASSIVE_GLYPHS[kind]}</svg>`;
};

// A stat's heading: the permanent points, with what worn gear, outfits, sets, and titles add kept apart.
export const statLine = (name, base, gear, outfit = 0, set = 0, title = 0) => `${name} ${base}` + (gear ? ` (+${gear} gear)` : '') + (outfit ? ` (+${outfit} outfit)` : '') + (set ? ` (+${set} set)` : '') + (title ? ` (+${title} title)` : '');

// The four parts of a stat and their sum, which is what Game.effectiveStats reports.
export const statParts = (base, gear, outfit, set = 0, title = 0) => ({ base, gear, outfit, set, title, total: base + gear + outfit + set + title });

/**
 * Formats the Character Sheet's physical outfit summary line.
 *
 * @param {Object|null} slot - Equipped `game.outfit` slot `{ id, n, e? }`.
 * @returns {string} Readable summary string.
 */
export function outfitSummary(slot) {
  const outfit = slot && OUTFITS[slot.id];
  if (!outfit) return 'Outfit: none worn';
  return `Outfit: ${ITEMS[slot.id].name} · ${RARITIES[outfit.rarity].label} · +${outfit.value} ${STATS[outfit.stat].name}`;
}

/**
 * Formats active special powers and enchanted rune details for the equipped physical outfit.
 *
 * @param {Object|null} slot - Equipped `game.outfit` slot `{ id, n, e? }`.
 * @returns {string|null} Effect & rune description line or `null`.
 */
export function outfitEffectLine(slot) {
  const outfit = slot && OUTFITS[slot.id];
  if (!outfit) return null;
  const enh = slot.e && ENHANCEMENTS[slot.e] ? `Rune: ${ENHANCEMENTS[slot.e].name} (${ENHANCEMENTS[slot.e].text})` : '';
  const fx = outfit.effectText || '';
  if (!fx && !enh) return null;
  return [fx, enh].filter(Boolean).join(' · ');
}

// The character sheet: level and experience, then two pages: the stats to spend points on, and the
// skill tree with its eight branches and the nine keys of the skill bar.
export class Sheet {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('sheet');
    this.tab = 'stats';
    this.branch = 'survivor';
    this.pick = 0; // the key of the skill bar currently selected for quick assignment
    this.pickerOpen = false; // whether the unified Quick Skill Picker drawer is expanded
    this.pickerFilter = 'all'; // 'all' | 'unassigned'
    this.pickerSearch = '';
    this.dragFrom = null; // slot index currently being dragged on the loadout bar
    // the Titles tab opens as it was last left, on this device (settings.titleView)
    this.titleFilter = settings.titleView?.filter ?? 'all';
    this.titleTier = settings.titleView?.tier ?? 'all';
    this.titleSearch = settings.titleView?.search ?? '';
    this.titleLimit = 60;
    this.skillElementFilter = 'all'; // 'all' or an element id from SKILL_ELEMENTS
    this.node = null; // the skill selected on the web, shown in the panel beside it
    this.webViews = {}; // where each web was left: { x, y, k } by page
    this.webGlide = false; // the next draw moves the web to the branch in hand
    this.barOpen = false; // a short screen keeps the skill bar editor shut until it is asked for
    // clicks inside the sheet never reach the world behind it
    for (const type of ['mousedown', 'mouseup', 'wheel', 'contextmenu']) this.root.addEventListener(type, (e) => e.stopPropagation());
    this.root.addEventListener('mousedown', (e) => {
      if (e.target === this.root) this.hide();
    });
  }

  get open() { return !this.root.classList.contains('hidden'); }

  toggle() {
    if (this.open) this.hide();
    else this.show();
  }

  show(tab = null) {
    if (tab) this.tab = tab;
    this.root.classList.remove('hidden');
    this.render();
  }

  hide() { this.root.classList.add('hidden'); }

  render() {
    if (!this.open) return;
    const g = this.game, pr = g.progress;
    const card = el('div', 'sheet-card');

    const head = el('header');
    const title = el('div', 'title');
    title.append(el('h2', '', 'Character'), el('b', 'lv', 'Level ' + pr.level));
    const xp = el('div', 'xp');
    const fill = el('span');
    const top = pr.level >= MAX_LEVEL;
    fill.style.width = (top ? 100 : (pr.xp / xpToNext(pr.level)) * 100) + '%';
    xp.append(fill);
    const close = el('button', 'chip sheet-close');
    close.setAttribute('aria-label', 'Close');
    close.append(el('span', '', 'Close (K)'));
    close.addEventListener('click', () => this.hide());
    head.append(title, xp, el('span', 'xp-text', top ? 'Highest level' : `${big(pr.xp)} / ${big(xpToNext(pr.level))} experience`), close);
    card.append(head);

    const tabs = el('nav', 'sheet-tabs');
    const skillsUnlocked = isFeatureUnlocked(g, 'skills');
    const unequippedTitles = g.titles
      ? Math.max(0, Math.min(g.titles.unlocked.size, MAX_EQUIPPED_TITLES) - g.titles.equipped.size)
      : 0;
    for (const [id, label, points, locked] of [
      ['stats', 'Stats', pr.statPoints, false],
      ['skills', skillsUnlocked ? 'Skill tree' : `Skill tree (Lv ${FEATURE_UNLOCKS.skills.minLevel})`, skillsUnlocked ? pr.skillPoints : 0, !skillsUnlocked],
      ['titles', 'Titles', unequippedTitles, false],
    ]) {
      const b = el('button', 'sheet-tab' + (this.tab === id ? ' on' : '') + (locked ? ' locked' : ''), label);
      if (locked) b.insertAdjacentHTML('afterbegin', LOCK_ICON);
      if (points > 0) b.append(el('em', '', String(points)));
      b.addEventListener('click', () => {
        this.tab = id;
        this.render();
      });
      tabs.append(b);
    }
    card.append(tabs);

    const pageClass = this.tab === 'stats' ? 'stats-page' : this.tab === 'skills' ? 'skills-page' : 'titles-page';
    const body = el('div', 'sheet-body ' + pageClass);
    body.dataset.scroll = 'body:' + this.tab;
    if (this.tab === 'stats') this.renderStats(body);
    else if (this.tab === 'skills') {
      if (skillsUnlocked) this.renderSkills(body);
      else this.renderLockedSkills(body);
    } else this.renderTitles(body);
    card.append(body);
    card.append(el('p', 'note', 'Experience comes from gathering, crafting, building, farming, hunting, sleeping, goals and keepers, and above all from bringing down great creatures. The highest level is ' + MAX_LEVEL + '.'));
    // every part that scrolls stays where it was through a redraw
    const kept = new Map();
    for (const n of this.root.querySelectorAll('[data-scroll]')) kept.set(n.dataset.scroll, [n.scrollTop, n.scrollLeft]);
    this.root.replaceChildren(card);
    for (const n of card.querySelectorAll('[data-scroll]')) {
      const at = kept.get(n.dataset.scroll);
      if (at) [n.scrollTop, n.scrollLeft] = at;
    }
    this.placeWeb();
  }

  /**
   * Renders a clear locked-state explanation inside the Character Sheet's Skill Tree tab while the
   * player is below the Skills unlock level (`FEATURE_UNLOCKS.skills.minLevel`).
   *
   * How: Displays the required level, current level progress, and a brief note explaining that
   * skill points already earned are safely banked and ready to spend upon reaching Level 5.
   * Why: Prevents early-game overwhelm from the 128-node skill tree while communicating clearly
   * when and how the system opens.
   * Benefits:
   * - Players immediately understand why Skills are locked and have a motivating Level 5 milestone.
   *
   * @param {HTMLElement} body - Target `.sheet-body` container.
   * @returns {void}
   */
  renderLockedSkills(body) {
    const g = this.game, pr = g.progress, req = FEATURE_UNLOCKS.skills.minLevel;
    const sec = el('section', 'skills-locked');
    sec.innerHTML = `<div class="skills-locked-icon">${LOCK_ICON}</div>`;
    sec.append(
      el('h3', '', `Skill Tree Unlocks at Level ${req}`),
      el('p', '', `You are currently Level ${pr.level}. Keep gathering, crafting, surviving the night, and completing Hesper's lessons to awaken your Skill Tree and active combat arts.`),
      el('p', 'points', `You have ${pr.skillPoints} skill point${pr.skillPoints === 1 ? '' : 's'} banked — ready to invest the moment you hit Level ${req}!`),
    );
    body.append(sec);
  }

  // ---- the stats page ----
  renderStats(body) {
    const g = this.game, pr = g.progress;
    const stats = el('section', 'stats');
    stats.append(el('h3', '', 'Stats'), el('p', 'points' + (pr.statPoints ? ' have' : ''), `${pr.statPoints} point${pr.statPoints === 1 ? '' : 's'} to spend · one per level · +10, +100 or Max to spend many at once`));
    const gear = g.gearStats, outfit = g.outfitStats, set = g.setStats, title = g.titles?.titleStats() ?? {}, eff = g.effectiveStats;
    const now = {
      vitality: `${big(g.maxHealth)} health`, endurance: `${big(g.maxStamina)} energy`,
      hardiness: `${Math.round((1 - g.needsScale) * 100)}% slower`, strength: `+${Math.round(eff.strength * 4)}% damage`,
      agility: `${(g.dodgeChance * 100).toFixed(1)}% dodge`, fortitude: `${Math.round(Math.min(0.4, eff.fortitude * 0.002) * 100)}% less damage`,
      spirit: `${big(g.maxMana)} mana, +${eff.spirit}% skill power`, precision: `${(g.critChance * 100).toFixed(1)}% critical`,
    };
    for (const [id, stat] of Object.entries(STATS)) {
      const cap = pr.cap(id);
      const row = el('div', 'stat');
      const text = el('div', 'text');
      const name = el('b', '', statLine(stat.name, pr.stats[id], 0));
      name.append(el('em', '', `/${cap}`));
      if (gear[id]) name.append(el('i', 'gear-bonus', ` (+${gear[id]} gear)`));
      if (outfit[id]) name.append(el('i', 'outfit-bonus', ` (+${outfit[id]} outfit)`));
      if (set[id]) name.append(el('i', 'set-bonus', ` (+${set[id]} set)`));
      if (title[id]) name.append(el('i', 'title-bonus', ` (+${title[id]} title)`));
      const pips = el('div', 'pips');
      const bar = el('span');
      bar.style.width = (pr.stats[id] / cap) * 100 + '%';
      pips.append(bar);
      const health = id === 'vitality' ? '' : ` · +${HEALTH_PER_POINT} max health`;
      text.append(name, pips, el('small', '', `${stat.text}${health} · now ${now[id]}`));
      // one at a time is slow with hundreds to spend: ten, a hundred, or all it can take at once
      const room = Math.min(pr.statPoints, cap - pr.stats[id]);
      const spend = el('div', 'spend');
      for (const [label, n, tip] of [['+', 1, 'one point (Shift: ten)'], ['+10', 10, 'ten points'], ['+100', 100, 'a hundred points'], ['Max', Infinity, 'every point it can take']]) {
        const b = el('button', n === 1 ? 'plus' : 'plus many', label);
        b.disabled = room < 1;
        b.dataset.tip = `Spend ${tip} on ${stat.name}`;
        b.setAttribute('aria-label', `Spend ${n === Infinity ? 'all available' : n} point${n === 1 ? '' : 's'} on ${stat.name}`);
        b.addEventListener('click', (e) => g.raiseStats(id, n === 1 && e.shiftKey ? 10 : n));
        spend.append(b);
      }
      row.append(text, spend);
      stats.append(row);
    }
    body.append(stats);

    // what it all comes to
    const sum = el('section', 'stat-sum');
    sum.append(el('h3', '', 'In a fight'));
    const strongestTitle = g.titles?.strongest();
    const lines = [
      ['Health', `${big(g.player.health)} / ${big(g.maxHealth)}`],
      ['Mana', `${big(g.player.mana ?? 0)} / ${big(g.maxMana)}`],
      ['Blow', big(g.attackPower * 10) / 10 + ` (${pct(g.damageScale)} of the weapon)`],
      ['Skill power', big(g.skillPower)],
      ['Critical hits', `${(g.critChance * 100).toFixed(1)}% for ×${(2 + g.mod('critDamage')).toFixed(2)}`],
      ['Armor', `${g.defense} (turns aside ${pct(armourBlock(g.defense))})`],
      ['Take less damage', pct(g.mod('guard'))],
      ['Dodge', pct(g.dodgeChance)],
      ['Guild rank', `${g.guild.rank} · +${Math.round(g.guild.xpBonus * 100)}% experience`],
      ['Title', strongestTitle ? `${strongestTitle.name} (${g.titles.equipped.size} equipped)` : 'None equipped'],
      ['Against great creatures', `+${pct(g.mod('great'))} damage, ${pct(g.mod('greatGuard'))} less taken`],
    ];
    for (const [k, v] of lines) {
      const row = el('div', 'sum-line');
      row.append(el('span', '', k), el('b', '', v));
      sum.append(row);
    }
    sum.append(el('p', 'outfit-line', outfitSummary(g.outfit)));
    const fxLine = outfitEffectLine(g.outfit);
    if (fxLine) sum.append(el('p', 'outfit-line outfit-fx-line', fxLine));
    // armor sets being worn, with the bonuses in force ticked
    const sets = setView(g.setProgress);
    const setBox = el('div', 'set-sheet');
    if (!sets.length) setBox.append(el('p', 'outfit-line', 'Armor set: none worn. Wear three or all five pieces of one family together.'));
    for (const s of sets) {
      const entry = el('div', 'set-entry' + (s.complete ? ' full' : ''));
      entry.style.setProperty('--set', s.colour);
      const img = el('img');
      img.src = badgeURL(s.id);
      img.alt = '';
      const text = el('div', 'text');
      text.append(el('b', '', `${s.name} ${s.status}`));
      for (const l of s.lines) text.append(el('small', l.active ? 'on' : '', (l.active ? '✓ ' : '○ ') + l.text));
      entry.append(img, text);
      setBox.append(entry);
    }
    sum.append(setBox);
    body.append(sum);
  }

  /**
   * Builds a compact cloud sync indicator pill shown on the Skill Tree and Titles tabs when
   * cloud storage is enabled.
   *
   * How: Reads `cloud.enabled`, `cloud.account`, and `cloud.status` to render a non-intrusive
   * status chip summarizing whether arrangements auto-sync across devices.
   * Why: Gives players immediate confidence that their skill bar and title arrangements are saved
   * to the database and synced across devices.
   * Benefits:
   * - Clear, honest feedback distinguishing account-synced sessions from local-only play.
   *
   * @returns {HTMLElement|null} Sync badge element, or null when cloud is not configured.
   */
  cloudSyncBadge() {
    if (!cloud.enabled) return null;
    const isSyncing = /saving|syncing|connecting/i.test(cloud.status ?? '');
    const label = cloud.account
      ? (isSyncing ? '☁ Syncing…' : `☁ Auto-sync · ${cloud.account}`)
      : (isSyncing ? '☁ Saving…' : '☁ Cloud ready');
    const badge = el('span', 'sync-pill' + (cloud.account ? ' synced' : '') + (isSyncing ? ' busy' : ''), label);
    badge.dataset.tip = cloud.account
      ? `Skill bar & title arrangements automatically save to the database and sync across devices logged into ${cloud.account}. (${cloud.status})`
      : `Log in to an account from the main menu to auto-sync your skill bar & title arrangements across devices. (${cloud.status})`;
    return badge;
  }

  /**
   * Renders the Skill Tree tab with an enhanced 9-slot Skill Bar Loadout Editor, drag-and-drop
   * reordering, an expandable unified Quick Skill Picker drawer across all branches/arts, and
   * branch/art ladders underneath.
   *
   * How: Builds a dedicated `.loadout-panel` above the branch tabs containing labeled, branch-tinted
   * draggable slot buttons, one-click `Auto-fill` and `Clear Bar` helpers, and an inline picker
   * listing all learned active skills (`progress.learnedActives()`).
   * Why: Previously players had to click a tiny unlabeled icon slot and hunt across 12 separate
   * branch/art tabs to assign skills, with no drag-and-drop or bulk fill controls.
   * Benefits:
   * - Assign any learned active to any slot in 1–2 clicks without leaving the top bar.
   * - Reorder slots effortlessly via drag-and-drop or ◀ / ▶ buttons on both desktop and touch.
   * - Displays accurate keycaps (`1–9` or letter keys) and readable short skill names on every slot.
   *
   * @param {HTMLElement} body - The `.sheet-body` container element.
   */
  renderSkills(body) {
    const g = this.game, pr = g.progress;
    const learned = pr.learnedActives();
    const equippedCount = pr.bar.filter(Boolean).length;
    const hasEmptySlot = equippedCount < SKILL_SLOTS;
    const unassignedCount = learned.filter((n) => !pr.bar.includes(n.id)).length;

    const top = el('section', 'tree-top');
    const info = el('div', 'tree-info');
    const infoHead = el('div', 'tree-info-head');
    infoHead.append(el('h3', '', 'Skill tree'));
    const syncPill = this.cloudSyncBadge();
    if (syncPill) infoHead.append(syncPill);
    info.append(infoHead, el('p', 'points' + (pr.skillPoints ? ' have' : ''), `${pr.skillPoints} skill point${pr.skillPoints === 1 ? '' : 's'} · one every level`));
    const reset = el('button', 'chip reset', `Reset skills · ${g.resetCost} coins`);
    reset.disabled = !pr.ranks.size;
    reset.dataset.tip = 'Forget every skill and get all your skill points back';
    reset.addEventListener('click', () => g.resetSkills());
    // the branches and arts (a rail down the side of a short screen), and beside it the tree itself
    const nav = el('div', 'tree-nav');
    nav.dataset.scroll = 'rail';
    const main = el('div', 'tree-main');
    main.dataset.scroll = 'main';
    body.append(nav, main);
    const barBtn = el('button', 'chip bar-toggle' + (this.barOpen ? ' on' : ''), `Skill bar ${equippedCount}/${SKILL_SLOTS}`);
    barBtn.type = 'button';
    barBtn.addEventListener('click', () => {
      this.barOpen = !this.barOpen;
      if (!this.barOpen) this.pickerOpen = false;
      this.render();
    });
    const tools = el('div', 'tree-tools');
    tools.append(barBtn, reset);
    top.append(info, tools);
    main.append(top);

    // Enhanced 9-slot Skill Bar Loadout Editor
    const panel = el('section', 'loadout-panel' + (this.barOpen || this.pickerOpen ? ' open' : ''));
    const lHead = el('div', 'loadout-head');
    const lTitle = el('div', 'loadout-title');
    lTitle.append(
      el('b', '', 'Skill Bar Loadout'),
      el('span', 'loadout-count', `${equippedCount}/${SKILL_SLOTS}`),
      el('small', 'loadout-hint', 'Click a slot to assign · Drag slots to swap')
    );
    const lActions = el('div', 'loadout-actions');
    const pickBtn = el('button', 'loadout-btn' + (this.pickerOpen ? ' on' : ''), this.pickerOpen ? 'Hide Picker' : 'Assign Skills');
    pickBtn.type = 'button';
    pickBtn.dataset.tip = 'Open the unified picker of all learned active skills across every branch and art';
    pickBtn.addEventListener('click', () => {
      this.pickerOpen = !this.pickerOpen;
      this.render();
    });
    const autoBtn = el('button', 'loadout-btn', 'Auto-fill');
    autoBtn.type = 'button';
    autoBtn.disabled = !hasEmptySlot || unassignedCount === 0;
    autoBtn.dataset.tip = 'Fill empty skill bar slots with your unassigned learned active skills';
    autoBtn.addEventListener('click', () => {
      const filled = g.autoFillSkillBar();
      if (filled > 0) g.toast?.(`Filled ${filled} skill slot${filled === 1 ? '' : 's'}`);
    });
    const clearAllBtn = el('button', 'loadout-btn danger', 'Clear Bar');
    clearAllBtn.type = 'button';
    clearAllBtn.disabled = equippedCount === 0;
    clearAllBtn.dataset.tip = 'Remove all skills from the 9-slot bar';
    clearAllBtn.addEventListener('click', () => {
      const cleared = g.clearSkillBar();
      if (cleared > 0) g.toast?.('Cleared skill bar');
    });
    lActions.append(pickBtn, autoBtn, clearAllBtn);
    lHead.append(lTitle, lActions);
    panel.append(lHead);

    // The nine interactive, draggable slots of the skill bar
    const bar = el('div', 'loadout');
    for (let i = 0; i < SKILL_SLOTS; i++) {
      const id = pr.bar[i];
      const node = id ? NODE[id] : null;
      const keyLabel = skillKeyLabel(i);
      const slot = el('button', 'loadout-slot' + (this.pick === i ? ' pick' : '') + (id ? '' : ' empty'));
      slot.type = 'button';
      slot.draggable = !!id;
      slot.dataset.slot = String(i);
      if (node) slot.style.setProperty('--branch', branchOf(node).colour);

      const iconWrap = el('span', 'loadout-icon');
      iconWrap.innerHTML = id ? skillIcon(id) : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>';
      const nameEl = el('span', 'loadout-name', node ? shortSkillName(node.name) : 'Empty');
      slot.append(iconWrap, nameEl, el('em', 'key', keyLabel));
      slot.setAttribute('aria-label', node ? `Slot ${i + 1} (${keyLabel}): ${node.name}` : `Slot ${i + 1} (${keyLabel}): Empty`);
      slot.dataset.tip = node
        ? `${node.name} [${SKILL_ELEMENTS[skillElement(node)]?.icon ?? ''} ${SKILL_ELEMENTS[skillElement(node)]?.name ?? ''}] (Slot ${i + 1} · ${keyLabel}) — ${describe(node, pr.rank(id))}. Click to change, or drag onto another slot to swap.`
        : `Slot ${i + 1} (${keyLabel}) is empty. Click to assign a learned active skill here.`;

      slot.addEventListener('click', () => {
        if (this.pick === i && this.pickerOpen) {
          this.pickerOpen = false;
        } else {
          this.pick = i;
          this.pickerOpen = true;
        }
        this.render();
      });

      // Desktop drag-and-drop swap across all 9 slots (works onto filled OR empty slots)
      slot.addEventListener('dragstart', (e) => {
        if (!id) {
          e.preventDefault();
          return;
        }
        this.dragFrom = i;
        slot.classList.add('dragging');
        e.dataTransfer?.setData('text/plain', String(i));
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
      });
      slot.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (this.dragFrom !== null && this.dragFrom !== i) slot.classList.add('drag-over');
      });
      slot.addEventListener('dragleave', () => slot.classList.remove('drag-over'));
      slot.addEventListener('drop', (e) => {
        e.preventDefault();
        slot.classList.remove('drag-over');
        const from = this.dragFrom ?? Number(e.dataTransfer?.getData('text/plain'));
        this.dragFrom = null;
        if (Number.isInteger(from) && from !== i) {
          this.pick = i;
          g.swapSkillSlots(from, i);
        }
      });
      slot.addEventListener('dragend', () => {
        this.dragFrom = null;
        slot.classList.remove('dragging');
        for (const s of bar.querySelectorAll('.drag-over')) s.classList.remove('drag-over');
      });

      if (id) {
        const clear = el('b', 'clear', '×');
        clear.dataset.tip = 'Remove from this slot';
        clear.addEventListener('click', (e) => {
          e.stopPropagation();
          g.assignSkill(i, null);
        });
        slot.append(clear);
      }
      bar.append(slot);
    }
    panel.append(bar);

    if (this.pickerOpen) {
      panel.append(this.renderSkillPicker(learned));
    }
    main.append(panel);

    // the branches, and the one being looked at
    const branches = el('nav', 'branch-tabs');
    for (const [id, b] of Object.entries(BRANCHES)) {
      const spent = NODES.filter((n) => n.branch === id).reduce((s, n) => s + pr.rank(n.id) * n.cost, 0);
      const can = NODES.some((n) => n.branch === id && pr.canLearn(n.id));
      const tab = el('button', 'branch-tab' + (this.branch === id ? ' on' : '') + (can ? ' can' : ''));
      tab.style.setProperty('--branch', b.colour);
      tab.append(el('b', '', b.name), el('small', '', spent ? `${spent} pts` : b.name === 'Ascendant' ? 'Lv 300+' : ''));
      tab.dataset.tip = b.text;
      tab.addEventListener('click', () => {
        this.branch = id;
        this.node = null;
        this.webGlide = true;
        this.skillElementFilter = 'all';
        this.render();
      });
      branches.append(tab);
    }
    // the arts: never on a branch's ladder, each a page of its own on a row under the eight branches.
    // Invocations are learned with points; the Rank and EX arts come with the guild's ranks.
    const invSpent = INVOCATIONS.reduce((s, n) => s + Math.max(0, pr.rank(n.id) - (pr.unlockedInvocations?.has?.(n.id) ? 1 : 0)) * n.cost, 0);
    const invUnlocked = INVOCATIONS.filter((n) => pr.has(n.id)).length;
    const invCan = INVOCATIONS.some((n) => pr.canLearn(n.id));
    const elemSpent = ELEMENTALS.reduce((s, n) => s + pr.rank(n.id) * n.cost, 0);
    const elemCan = ELEMENTALS.some((n) => pr.canLearn(n.id));
    const questUnlocked = QUEST_ARTS.filter((n) => pr.has(n.id)).length;
    const artTabs = el('nav', 'art-tabs');
    for (const [id, b, sub, can] of [
      ['invocations', INVOCATIONS_BRANCH, `${invUnlocked} / ${INVOCATIONS.length} · ${invSpent} pts`, invCan],
      ['elementals', ELEMENTAL_BRANCH, elemSpent ? `${elemSpent} pts spent` : 'Learned with points', elemCan],
      ['quest_arts', QUEST_BRANCH, `${questUnlocked} / ${QUEST_ARTS.length} unlocked`, false],
      ['rank_arts', RANK_BRANCH, pr.hasGuildRank('S') ? `Guild rank ${pr.guildRank}` : 'Ranks S · SS · SSS', false],
      ['ex', EX_BRANCH, pr.arts ? 'Granted' : 'Guild rank EX', false],
    ]) {
      const tab = el('button', `art-tab ${id}` + (this.branch === id ? ' on' : '') + (can ? ' can' : ''));
      tab.style.setProperty('--branch', b.colour);
      tab.append(el('b', '', b.name), el('small', '', sub));
      tab.dataset.tip = b.text;
      tab.addEventListener('click', () => {
        this.branch = id;
        this.skillElementFilter = 'all';
        this.render();
      });
      artTabs.append(tab);
    }
    nav.append(branches, artTabs);

    // Elemental filter bar across all branches & arts for organizing boss fights
    const elBar = el('div', 'skill-element-bar');
    elBar.append(el('span', 'skill-el-label', 'Element:'));
    const elCounts = Object.fromEntries(Object.keys(SKILL_ELEMENTS).map((k) => [k, 0]));
    for (const n of ALL_SKILL_NODES) {
      const ek = skillElement(n);
      if (ek in elCounts) elCounts[ek]++;
    }
    const allElBtn = el('button', 'skill-el-btn' + (this.skillElementFilter === 'all' ? ' on' : ''), 'All Elements');
    allElBtn.type = 'button';
    allElBtn.addEventListener('click', () => {
      this.skillElementFilter = 'all';
      this.render();
    });
    elBar.append(allElBtn);
    for (const elem of Object.values(SKILL_ELEMENTS)) {
      const eb = el('button', 'skill-el-btn' + (this.skillElementFilter === elem.id ? ' on' : ''), `${elem.icon} ${elem.name} (${elCounts[elem.id]})`);
      eb.type = 'button';
      eb.style.setProperty('--el-color', elem.color);
      eb.title = `Show all ${elem.name} skills across every branch and art`;
      eb.addEventListener('click', () => {
        this.skillElementFilter = this.skillElementFilter === elem.id ? 'all' : elem.id;
        this.render();
      });
      elBar.append(eb);
    }
    nav.append(elBar);

    if (this.skillElementFilter !== 'all') {
      const elem = SKILL_ELEMENTS[this.skillElementFilter];
      const matching = ALL_SKILL_NODES.filter((n) => skillElement(n) === this.skillElementFilter);
      const actives = matching.filter((n) => n.active);
      const passives = matching.filter((n) => !n.active);
      const groups = [];
      if (actives.length) {
        groups.push({
          title: `${elem.icon} Active ${elem.name} Skills`,
          sub: `${actives.length} active skill${actives.length === 1 ? '' : 's'} — great for boss loadouts`,
          open: true,
          lock: '',
          nodes: actives,
        });
      }
      if (passives.length) {
        groups.push({
          title: `${elem.icon} Passive ${elem.name} Skills`,
          sub: `${passives.length} passive skill${passives.length === 1 ? '' : 's'}`,
          open: true,
          lock: '',
          nodes: passives,
        });
      }
      return void this.artsPage(
        main,
        { name: `${elem.icon} ${elem.name} Skills`, colour: elem.color, text: `All ${elem.name}-aligned skills across every branch, Invocation, Relic Art, Rank Art, and EX Art.` },
        `${matching.length} total`,
        groups
      );
    }

    // a page of arts is a ring: each stage an arm of its own around the hub
    const ring = (branch, stages) => stages.map((stage, i) => ({ id: String(i), name: '', colour: branch.colour, stages: [stage] }));
    if (this.branch === 'invocations') {
      const stages = INVOCATIONS.map((inv, i) => ({
        short: String(i + 1), label: '', title: inv.questPath ?? 'Path of the Kindled Will',
        sub: pr.unlockedInvocations?.has?.(inv.id) ? `Unlocked · ${inv.cost} pt${inv.cost === 1 ? '' : 's'} a rank` : 'Questline unlock',
        open: pr.has(inv.id) || pr.unlockedInvocations?.has?.(inv.id) || g.dev,
        lock: `Complete ${inv.questPath ?? 'Path of the Kindled Will'}`,
        nodes: [inv],
      }));
      return void this.webPage(main, INVOCATIONS_BRANCH, `${invUnlocked} / ${INVOCATIONS.length} awakened · ${invSpent} pts spent`, ring(INVOCATIONS_BRANCH, stages),
        { key: 'invocations', hub: ['Invocations', `${invUnlocked} / ${INVOCATIONS.length}`] });
    }
    if (this.branch === 'elementals') {
      const sorted = [...ELEMENTALS].sort((a, b) => a.level - b.level), stages = [];
      for (let i = 0; i < sorted.length; i += 2) {
        const pair = sorted.slice(i, i + 2);
        const levels = [...new Set(pair.map((n) => n.level))], costs = [...new Set(pair.map((n) => n.cost))];
        const name = TIER_NAMES[i / 2] ?? String(i / 2 + 1);
        stages.push({
          short: name, label: `Lv ${levels[0]}`, title: `Tier ${name}`,
          sub: `Lv ${levels.join('-')} · ${costs.join('-')} pt${costs.length === 1 && costs[0] === 1 ? '' : 's'} a rank`,
          open: pr.level >= pair[0].level, lock: `Opens at level ${pair[0].level}`, nodes: pair,
        });
      }
      return void this.webPage(main, ELEMENTAL_BRANCH, `${elemSpent} point${elemSpent === 1 ? '' : 's'} spent here`, ring(ELEMENTAL_BRANCH, stages),
        { key: 'elementals', hub: ['Elemental', `${elemSpent} pts`] });
    }
    if (this.branch === 'quest_arts') {
      const stages = QUEST_ARTS.map((art, i) => ({
        short: String(i + 1), label: '', title: art.questPath ?? 'Progression Path', sub: 'Free · permanent unlock',
        open: pr.has(art.id), lock: `Complete ${art.questPath ?? 'its Progression Path step'}`, nodes: [art],
      }));
      return void this.webPage(main, QUEST_BRANCH, `${questUnlocked} of ${QUEST_ARTS.length} Relic Arts unlocked`, ring(QUEST_BRANCH, stages),
        { key: 'quest_arts', hub: ['Relic arts', `${questUnlocked} / ${QUEST_ARTS.length}`] });
    }
    if (this.branch === 'rank_arts') {
      const stages = [['S', 300], ['SS', 500], ['SSS', 800]].map(([rank, lv]) => ({
        short: rank, label: `Lv ${lv}`, title: `Rank ${rank}`, sub: `Lv ${lv} · free`,
        open: pr.hasGuildRank(rank), lock: `Rise to guild rank ${rank}`, nodes: RANK_ARTS.filter((n) => n.grantedRank === rank),
      }));
      return void this.webPage(main, RANK_BRANCH, `Your guild rank: ${pr.guildRank}`, ring(RANK_BRANCH, stages),
        { key: 'rank_arts', hub: ['Rank arts', `Rank ${pr.guildRank}`], extra: this.rankLadder() });
    }
    if (this.branch === 'ex') {
      const stages = EX_ARTS.map((art) => ({ short: 'EX', label: '', title: 'Rank EX', sub: 'Free · granted, never learned', open: pr.arts, lock: 'Rise to guild rank EX', nodes: [art] }));
      return void this.webPage(main, EX_BRANCH, pr.arts ? 'Yours for good' : `Your guild rank: ${pr.guildRank}`, ring(EX_BRANCH, stages),
        { key: 'ex', hub: ['EX arts', pr.arts ? 'Granted' : 'Rank EX'], extra: this.rankLadder() });
    }

    // the eight branches, one web: eight tiers of two skills to an arm, each tier opened by a skill of the tier before
    const arms = Object.entries(BRANCHES).map(([id, b]) => {
      const stages = [];
      for (let tier = 0; tier < 8; tier++) {
        const level = tierLevel(id, tier), cost = tierCost(id, tier);
        const nodes = NODES.filter((n) => n.branch === id && n.tier === tier);
        stages.push({
          short: TIER_NAMES[tier], label: `Lv ${level}`, title: `${b.name} · Tier ${TIER_NAMES[tier]}`,
          sub: `Lv ${level} · ${cost} pt${cost === 1 ? '' : 's'} a rank`,
          open: nodes.some((n) => pr.opened(n.id)),
          lock: pr.level < level ? `Opens at level ${level}` : `Learn a skill in tier ${TIER_NAMES[tier - 1]}`,
          nodes,
        });
      }
      return { id, name: b.name, colour: b.colour, stages };
    });
    const spent = NODES.filter((n) => n.branch === this.branch).reduce((sum, n) => sum + pr.rank(n.id) * n.cost, 0);
    this.webPage(main, BRANCHES[this.branch], `${spent} point${spent === 1 ? '' : 's'} spent here`, arms,
      { key: 'tree', wedges: true, hub: [`Lv ${pr.level}`, `${pr.skillPoints} pt${pr.skillPoints === 1 ? '' : 's'}`] });
  }

  /**
   * Draws a web of skills: a hub in the middle, and arms that go out from it. The selected skill is
   * written out in a panel beside the web.
   *
   * Each arm is a trunk with a gate for each stage (a tier, a guild rank or a quest step). A stage's
   * skills fan out from its gate. The trunk lights up in the arm's colour as far as the stages are
   * open, and a skill's link lights up when the skill is learned. The web is larger than its window:
   * `placeWeb` lets the player drag it and zoom it.
   *
   * @param {HTMLElement} host - The element the web goes into.
   * @param {{ name: string, colour: string, text: string }} branch - The branch or arts page in hand, for the banner.
   * @param {string} status - Where the character stands, for the banner.
   * @param {Array<{ id: string, name: string, colour: string, stages: Object[] }>} arms - The arms, clockwise from the top.
   * @param {{ key: string, hub: string[], wedges?: boolean, extra?: HTMLElement }} opts - `key` names the
   *   page (its view is kept under it), `hub` is the two lines in the middle, `wedges` puts a named
   *   wedge for each arm around the hub.
   * @returns {void}
   */
  webPage(host, branch, status, arms, { key, hub, wedges = false, extra = null }) {
    const pr = this.game.progress;
    const page = el('section', 'skill-tree');
    page.style.setProperty('--branch', branch.colour);
    const banner = el('header', 'arts-banner');
    const words = el('div', 'arts-words');
    words.append(el('h4', '', branch.name), el('p', '', branch.text));
    banner.append(words, el('span', 'arts-status', status));
    if (extra) banner.append(extra);
    page.append(banner);

    // nothing selected here yet: the first skill that can be learned, or the last one learned
    const all = arms.flatMap((arm) => arm.stages.flatMap((stage) => stage.nodes));
    if (!all.some((n) => n.id === this.node)) {
      const mine = wedges ? arms.find((arm) => arm.id === this.branch).stages.flatMap((stage) => stage.nodes) : all;
      this.node = (mine.find((n) => pr.canLearn(n.id)) ?? [...mine].reverse().find((n) => pr.rank(n.id)) ?? mine[0])?.id ?? null;
    }

    // the world: the hub at its middle, the first gate R0 out, the next gates DR apart
    const R0 = wedges ? 300 : 150, DR = 110, HUB = wedges ? 176 : 58;
    const deepest = Math.max(...arms.map((arm) => arm.stages.length));
    const half = R0 + (deepest - 1) * DR + 200, size = half * 2;
    const web = el('div', 'web');
    web.dataset.key = key;
    const world = el('div', 'web-world');
    world.style.width = world.style.height = size + 'px';
    const n1 = (v) => Math.round(v * 10) / 10;
    let shapes = '', home = [half, half];
    const nodes = document.createDocumentFragment();
    for (const [i, arm] of arms.entries()) {
      const turn = -Math.PI / 2 + (i / arms.length) * Math.PI * 2;
      // a point r out along the arm, then d away from there at an angle off the arm
      const at = (r, off = 0, d = 0) => [half + Math.cos(turn) * r + Math.cos(turn + off) * d, half + Math.sin(turn) * r + Math.sin(turn + off) * d];
      const link = (a, b, lit, cls = '') => `<line class="${cls}${lit ? ' lit' : ''}" style="--c:${arm.colour}" x1="${n1(a[0])}" y1="${n1(a[1])}" x2="${n1(b[0])}" y2="${n1(b[1])}"/>`;
      if (wedges) {
        const a0 = turn - 0.36, a1 = turn + 0.36, r1 = 86, r2 = HUB;
        const p = (r, a) => `${n1(half + Math.cos(a) * r)} ${n1(half + Math.sin(a) * r)}`;
        shapes += `<path class="wedge${arm.id === this.branch ? ' on' : ''}" data-arm="${arm.id}" style="--c:${arm.colour}" d="M${p(r1, a0)}L${p(r2, a0)}A${r2} ${r2} 0 0 1 ${p(r2, a1)}L${p(r1, a1)}A${r1} ${r1} 0 0 0 ${p(r1, a0)}Z"/>`;
        const name = el('span', 'web-wedge-name' + (arm.id === this.branch ? ' on' : ''), arm.name);
        [name.style.left, name.style.top] = at(131).map((v) => n1(v) + 'px');
        nodes.append(name);
      }
      let from = at(HUB + 3), reach = 0;
      for (const [t, stage] of arm.stages.entries()) {
        const gateAt = at(R0 + t * DR);
        shapes += link(from, gateAt, stage.open, 'trunk');
        from = gateAt;
        if (stage.open) reach = t;
        // a stage's skills stand out to the sides of the trunk; tiers take turns near and far, so names do not meet
        const count = stage.nodes.length, step = count > 1 ? 2.2 / (count - 1) : 0;
        const out = count === 1 ? 80 : t % 2 ? 114 : 86;
        for (const [n, node] of stage.nodes.entries()) {
          const spot = at(R0 + t * DR, (n - (count - 1) / 2) * step, out);
          shapes += link(gateAt, spot, pr.rank(node.id) > 0);
          nodes.append(this.webNode(node, spot, arm.colour));
        }
        const gate = el('span', 'web-gate' + (stage.open ? ' open' : ''));
        gate.style.setProperty('--c', arm.colour);
        [gate.style.left, gate.style.top] = gateAt.map((v) => n1(v) + 'px');
        if (!stage.open) gate.insertAdjacentHTML('beforeend', LOCK_ICON);
        gate.append(el('b', '', stage.short));
        if (!stage.open && stage.label) gate.append(el('small', '', stage.label));
        gate.dataset.tip = stage.open ? `${stage.title} · ${stage.sub}` : `${stage.title} · ${stage.lock}`;
        nodes.append(gate);
      }
      // the web opens on the branch in hand, at the furthest tier it has opened
      if (wedges && arm.id === this.branch) home = at(R0 + reach * DR + 30);
    }
    world.insertAdjacentHTML('afterbegin', `<svg class="web-lines" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${shapes}</svg>`);
    for (const wedge of world.querySelectorAll('.wedge')) {
      wedge.addEventListener('click', () => {
        this.branch = wedge.dataset.arm;
        this.node = null;
        this.webGlide = true;
        this.render();
      });
    }
    const middle = el('div', 'web-hub' + (wedges ? '' : ' plain'));
    middle.style.left = middle.style.top = half + 'px';
    middle.append(el('b', '', hub[0]), el('small', '', hub[1]));
    world.append(nodes, middle);
    web.append(world);

    const tools = el('div', 'web-tools');
    for (const [act, text, label] of [['in', '+', 'Zoom in'], ['out', '−', 'Zoom out'], ['home', '', 'Go to the middle']]) {
      const b = el('button', '', text);
      if (!text) b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>';
      b.type = 'button';
      b.dataset.act = act;
      b.dataset.tip = label;
      b.setAttribute('aria-label', label);
      tools.append(b);
    }
    const legend = el('div', 'web-legend');
    for (const [cls, text] of [['have', 'Learned'], ['can', 'Ready'], ['shut', 'Locked'], ['round', 'Passive'], ['square', 'Active']]) {
      const mark = el('span', 'st-key ' + cls);
      mark.append(el('i'), text);
      legend.append(mark);
    }
    legend.append(el('span', 'web-hint', 'Drag to move. Select a skill to read it.'));
    web.append(tools, legend);
    this.webWorld = { size, home, middle: [half, half], fit: wedges ? 350 : 520 };

    const wrap = el('div', 'web-wrap');
    wrap.append(web);
    const node = NODE[this.node];
    if (node) {
      const stage = arms.flatMap((arm) => arm.stages).find((st) => st.nodes.includes(node));
      const detail = el('section', 'st-detail' + (stage.open ? '' : ' shut'));
      detail.dataset.scroll = 'detail:' + node.id;
      detail.style.setProperty('--branch', branchOf(node).colour);
      const where = el('div', 'st-where');
      where.append(el('b', '', stage.title), el('span', '', stage.sub));
      if (!stage.open) {
        const lock = el('span', 'arts-lock');
        lock.innerHTML = LOCK_ICON;
        lock.append(stage.lock);
        where.append(lock);
      }
      where.append(el('span', 'st-status', status)); // a short screen has no banner: its status goes here
      detail.append(where, this.nodeCard(node));
      wrap.append(detail);
    }
    page.append(wrap);
    host.append(page);
  }

  // One skill on the web: its picture (round for a passive, square for an active), its rank and its name.
  webNode(node, spot, colour) {
    const pr = this.game.progress, rank = pr.rank(node.id), can = pr.canLearn(node.id);
    const state = rank >= node.ranks ? 'mastered' : rank ? `rank ${rank} of ${node.ranks}` : can ? 'ready to learn' : 'locked';
    const btn = el('button', 'web-node' + (node.active ? ' active' : '') + (rank ? ' have' : can ? '' : ' shut') + (can ? ' can' : '') + (rank >= node.ranks ? ' max' : '') + (this.node === node.id ? ' sel' : ''));
    btn.type = 'button';
    btn.style.setProperty('--c', colour);
    [btn.style.left, btn.style.top] = spot.map((v) => Math.round(v * 10) / 10 + 'px');
    btn.setAttribute('aria-pressed', String(this.node === node.id));
    btn.setAttribute('aria-label', `${node.name}: ${state}`);
    const icon = el('span', 'web-icon');
    icon.innerHTML = node.active ? skillIcon(node.id) : passiveGlyph(node);
    btn.append(icon, el('em', 'web-rank', `${rank}/${node.ranks}`), el('span', 'web-name', node.name));
    btn.addEventListener('click', () => {
      this.node = node.id;
      if (BRANCHES[node.branch]) this.branch = node.branch;
      this.render();
    });
    return btn;
  }

  /**
   * Puts the web where it was left, and lets the player move it: drag to pan, the wheel or two
   * fingers to zoom, and three buttons (in, out, the middle). `render` calls this once the web is in
   * the page, because the first view needs the size of the window.
   *
   * @returns {void}
   */
  placeWeb() {
    const web = this.root.querySelector('.web');
    if (!web || !this.webWorld) return;
    const world = web.querySelector('.web-world'), { size, home, middle, fit } = this.webWorld;
    const span = () => [web.clientWidth, web.clientHeight];
    const fitK = () => Math.min(1, Math.max(0.5, Math.min(...span()) / fit));
    const over = (point, k) => ({ k, x: span()[0] / 2 - point[0] * k, y: span()[1] / 2 - point[1] * k });
    const first = !this.webViews[web.dataset.key];
    const view = this.webViews[web.dataset.key] ??= over(home, fitK());
    // the window changed size (a turned phone): the same place stays in the middle
    const [w0, h0] = span();
    if (view.w && (view.w !== w0 || view.h !== h0)) (view.x += (w0 - view.w) / 2), (view.y += (h0 - view.h) / 2);
    [view.w, view.h] = [w0, h0];
    const apply = (glide = false) => {
      // the middle of the window stays over the world
      const [w, h] = span(), s = size * view.k;
      view.x = Math.min(w / 2, Math.max(w / 2 - s, view.x));
      view.y = Math.min(h / 2, Math.max(h / 2 - s, view.y));
      world.classList.toggle('glide', glide);
      world.style.transform = `translate(${Math.round(view.x)}px, ${Math.round(view.y)}px) scale(${view.k})`;
      web.classList.toggle('far', view.k < 0.62);
    };
    apply();
    // to a branch: close enough to read its names
    if (this.webGlide && !first) setTimeout(() => (Object.assign(view, over(home, view.k < 0.62 ? fitK() : view.k)), apply(true)), 30);
    this.webGlide = false;
    const zoom = (px, py, k, glide = false) => {
      k = Math.min(1.5, Math.max(0.35, k));
      const by = k / view.k;
      Object.assign(view, { k, x: px - (px - view.x) * by, y: py - (py - view.y) * by });
      apply(glide);
    };

    web.querySelector('.web-tools').addEventListener('click', (e) => {
      const act = e.target.closest('button')?.dataset.act, [w, h] = span();
      // the middle, from far enough to see the hub and where each arm starts
      if (act === 'home') Object.assign(view, over(middle, Math.min(0.8, Math.max(0.35, Math.min(w, h) / (fit * 2.4))))), apply(true);
      else if (act) zoom(w / 2, h / 2, view.k * (act === 'in' ? 1.3 : 1 / 1.3), true);
    });
    web.addEventListener('wheel', (e) => {
      e.preventDefault();
      const box = web.getBoundingClientRect();
      zoom(e.clientX - box.left, e.clientY - box.top, view.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12));
    }, { passive: false });

    // one pointer drags, two pinch. A drag starts only after a few pixels, so a tap still selects a skill.
    const points = new Map();
    let dragged = false, pinch = 0;
    web.addEventListener('pointerdown', (e) => {
      if (!points.size) dragged = false;
      if (e.target.closest('.web-tools')) return;
      points.set(e.pointerId, [e.clientX, e.clientY, e.clientX, e.clientY]);
      pinch = 0;
    });
    web.addEventListener('pointermove', (e) => {
      const p = points.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      [p[0], p[1]] = [e.clientX, e.clientY];
      if (points.size === 1) {
        if (!dragged && Math.hypot(e.clientX - p[2], e.clientY - p[3]) < 6) return void ([p[0], p[1]] = [p[0] - dx, p[1] - dy]);
        if (!dragged) {
          dragged = true;
          web.classList.add('dragging');
          web.setPointerCapture?.(e.pointerId);
        }
        view.x += dx;
        view.y += dy;
        apply();
      } else if (points.size === 2) {
        const [a, b] = [...points.values()], box = web.getBoundingClientRect();
        const far = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) zoom((a[0] + b[0]) / 2 - box.left, (a[1] + b[1]) / 2 - box.top, view.k * (far / pinch));
        pinch = far;
        dragged = true;
      }
    });
    const lift = (e) => {
      points.delete(e.pointerId);
      pinch = 0;
      web.classList.remove('dragging');
      // a touch drag ends with no click: the mark must not wait for one
      if (dragged && !points.size) setTimeout(() => (dragged = false), 60);
    };
    web.addEventListener('pointerup', lift);
    web.addEventListener('pointercancel', lift);
    // the click that ends a drag selects nothing
    web.addEventListener('click', (e) => {
      if (!dragged) return;
      dragged = false;
      e.stopPropagation();
      e.preventDefault();
    }, true);
  }

  // A page of arts (Invocations, Rank arts, EX arts): a banner saying what they are and where the
  // character stands, then each group of cards under its own heading, in a grid as wide as there is room.
  // groups: [{ title, sub, open, lock (why it is shut), nodes }]. extra: more for the banner.
  artsPage(body, branch, status, groups, extra = null) {
    const page = el('section', 'arts-page');
    page.style.setProperty('--branch', branch.colour);
    const banner = el('header', 'arts-banner');
    const words = el('div', 'arts-words');
    words.append(el('h4', '', branch.name), el('p', '', branch.text));
    banner.append(words, el('span', 'arts-status', status));
    if (extra) banner.append(extra);
    page.append(banner);
    for (const grp of groups) {
      const group = el('div', 'arts-group' + (grp.open ? '' : ' shut'));
      const head = el('div', 'arts-head');
      head.append(el('b', '', grp.title), el('small', '', grp.sub));
      if (!grp.open) {
        const lock = el('span', 'arts-lock');
        lock.innerHTML = LOCK_ICON;
        lock.append(grp.lock);
        head.append(lock);
      }
      const grid = el('div', 'arts-grid');
      for (const node of grp.nodes) grid.append(this.nodeCard(node));
      group.append(head, grid);
      page.append(group);
    }
    body.append(page);
  }

  /**
   * Renders the inline Quick Skill Picker drawer directly below the 9 loadout slots.
   *
   * How: Displays the currently targeted slot with ◀/▶ swap arrows and a Clear button, an
   * All/Unassigned filter and live search input, and a branch-tinted grid of every learned active
   * skill across all branches and arts. Clicking any skill assigns it into `this.pick` and smartly
   * advances to the next empty slot if one exists.
   * Why: Eliminates tedious tab-hopping across 12 skill tree pages when setting up or adjusting
   * combat skill loadouts, and provides touch-friendly ◀/▶ reordering alongside drag-and-drop.
   * Benefits:
   * - Single-screen overview of every active skill the player owns.
   * - Shows current slot badges so players immediately see which skills are already equipped.
   * - Smart auto-advance only jumps to empty slots, preventing accidental overwrites.
   *
   * @param {Array<Object>} learned - All unlocked active skill nodes from `progress.learnedActives()`.
   * @returns {HTMLElement} The `.skill-picker` drawer element.
   */
  renderSkillPicker(learned) {
    const g = this.game, pr = g.progress;
    const slotIdx = this.pick;
    const keyLabel = skillKeyLabel(slotIdx);
    const currentId = pr.bar[slotIdx];
    const currentNode = currentId ? NODE[currentId] : null;

    const drawer = el('div', 'skill-picker');
    const head = el('div', 'skill-picker-head');
    const editing = el('div', 'skill-picker-editing');
    editing.append(
      el('span', 'slot-pill', `Slot ${slotIdx + 1} · ${keyLabel}`),
      el('b', '', currentNode ? currentNode.name : 'Empty — choose a skill below')
    );

    const ctrls = el('div', 'skill-picker-ctrls');
    const moveLeft = el('button', 'loadout-btn', '◀');
    moveLeft.type = 'button';
    moveLeft.disabled = slotIdx <= 0;
    moveLeft.dataset.tip = 'Swap this slot one place left';
    moveLeft.setAttribute('aria-label', 'Move slot left');
    moveLeft.addEventListener('click', () => {
      if (slotIdx <= 0) return;
      const target = slotIdx - 1;
      this.pick = target;
      if (!g.swapSkillSlots(slotIdx, target)) this.render();
    });
    const moveRight = el('button', 'loadout-btn', '▶');
    moveRight.type = 'button';
    moveRight.disabled = slotIdx >= SKILL_SLOTS - 1;
    moveRight.dataset.tip = 'Swap this slot one place right';
    moveRight.setAttribute('aria-label', 'Move slot right');
    moveRight.addEventListener('click', () => {
      if (slotIdx >= SKILL_SLOTS - 1) return;
      const target = slotIdx + 1;
      this.pick = target;
      if (!g.swapSkillSlots(slotIdx, target)) this.render();
    });
    const clearSlot = el('button', 'loadout-btn danger', 'Clear');
    clearSlot.type = 'button';
    clearSlot.disabled = !currentId;
    clearSlot.dataset.tip = 'Clear this slot';
    clearSlot.addEventListener('click', () => g.assignSkill(slotIdx, null));
    const doneBtn = el('button', 'loadout-btn on', 'Done');
    doneBtn.type = 'button';
    doneBtn.addEventListener('click', () => {
      this.pickerOpen = false;
      this.render();
    });
    ctrls.append(moveLeft, moveRight, clearSlot, doneBtn);
    head.append(editing, ctrls);
    drawer.append(head);

    if (learned.length === 0) {
      drawer.append(el('p', 'skill-picker-empty', 'You have not learned any active skills yet. Learn any card marked ACTIVE below (or unlock Guild/Relic arts) to assign it here.'));
      return drawer;
    }

    const unassigned = learned.filter((n) => !pr.bar.includes(n.id));
    const bar = el('div', 'skill-picker-bar');
    const filters = el('div', 'skill-picker-filters');
    for (const [fid, label] of [['all', `All (${learned.length})`], ['unassigned', `Unassigned (${unassigned.length})`]]) {
      const fb = el('button', 'titles-filter-btn' + (this.pickerFilter === fid ? ' on' : ''), label);
      fb.type = 'button';
      fb.addEventListener('click', () => {
        this.pickerFilter = fid;
        this.render();
      });
      filters.append(fb);
    }
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'skill-picker-search';
    search.placeholder = 'Search learned skills...';
    search.value = this.pickerSearch;
    search.addEventListener('input', (e) => {
      this.pickerSearch = e.target.value;
      this.render();
      const next = this.root.querySelector('.skill-picker-search');
      if (next) {
        next.focus();
        next.setSelectionRange(next.value.length, next.value.length);
      }
    });
    for (const kEvt of ['keydown', 'keyup', 'keypress']) {
      search.addEventListener(kEvt, (e) => e.stopPropagation());
    }
    bar.append(filters, search);
    drawer.append(bar);

    const q = this.pickerSearch.trim().toLowerCase();
    const list = learned.filter((n) => {
      if (this.pickerFilter === 'unassigned' && pr.bar.includes(n.id)) return false;
      if (q) {
        const bName = branchOf(n).name.toLowerCase();
        if (!n.name.toLowerCase().includes(q) && !bName.includes(q)) return false;
      }
      return true;
    });

    const grid = el('div', 'skill-picker-grid');
    if (list.length === 0) {
      grid.append(el('p', 'skill-picker-empty', 'No learned skills match that filter.'));
    } else {
      for (const node of list) {
        const b = branchOf(node);
        const onSlot = pr.bar.indexOf(node.id);
        const isHere = onSlot === slotIdx;
        const chip = el('button', 'skill-pick-chip' + (isHere ? ' here' : onSlot >= 0 ? ' assigned' : ''));
        chip.type = 'button';
        chip.style.setProperty('--branch', b.colour);

        const icon = el('span', 'skill-pick-icon');
        icon.innerHTML = skillIcon(node.id);
        const elem = SKILL_ELEMENTS[skillElement(node)];
        const meta = el('div', 'skill-pick-meta');
        meta.append(
          el('b', '', node.name),
          el('small', '', `${elem ? `${elem.icon} ${elem.name} · ` : ''}${b.name} · ${activeCost(node, pr.rank(node.id))}`)
        );
        chip.append(icon, meta);
        if (onSlot >= 0) {
          chip.append(el('em', 'skill-pick-tag', isHere ? `Here (${keyLabel})` : `Slot ${onSlot + 1} (${skillKeyLabel(onSlot)})`));
        }
        chip.dataset.tip = isHere
          ? `${node.name} is on Slot ${slotIdx + 1}. Click to remove it from this slot.`
          : `${describe(node, pr.rank(node.id))}. Click to put on Slot ${slotIdx + 1} (${keyLabel}).`;
        chip.addEventListener('click', () => {
          if (isHere) {
            g.assignSkill(slotIdx, null);
            return;
          }
          g.assignSkill(slotIdx, node.id);
          // Smartly step to the next empty slot (if any) so filling multiple slots is effortless
          const nextEmpty = pr.bar.findIndex((s, idx) => idx > slotIdx && s === null);
          const anyEmpty = nextEmpty >= 0 ? nextEmpty : pr.bar.indexOf(null);
          if (anyEmpty >= 0) {
            this.pick = anyEmpty;
            this.render();
          }
        });
        grid.append(chip);
      }
    }
    drawer.append(grid);
    return drawer;
  }

  // The guild ranks that grant arts, the ones reached lit.
  rankLadder() {
    const row = el('div', 'rank-ladder');
    for (const rank of ['S', 'SS', 'SSS', 'EX']) row.append(el('i', this.game.progress.hasGuildRank(rank) ? 'on' : '', rank));
    return row;
  }

  nodeCard(node) {
    const g = this.game, pr = g.progress, rank = pr.rank(node.id), why = pr.blocker(node.id);
    const card = el('div', 'skill' + (rank ? ' have' : '') + (!why ? ' can' : '') + (node.active ? ' active' : '') + (rank >= node.ranks ? ' max' : ''));
    const head = el('div', 'skill-head');
    if (node.active) {
      const icon = el('span', 'skill-icon');
      icon.innerHTML = skillIcon(node.id);
      head.append(icon);
    }
    const name = el('b', '', node.name);
    head.append(name);
    const pips = el('span', 'ranks');
    for (let r = 1; r <= node.ranks; r++) pips.append(el('i', r <= rank ? 'on' : ''));
    head.append(pips);
    card.append(head);
    const kindRow = el('div', 'skill-kind-row');
    kindRow.append(el('small', 'kind', node.active ? 'Active' : 'Passive · always on'));
    const elem = SKILL_ELEMENTS[skillElement(node)];
    if (elem) {
      const badge = el('span', 'skill-el-badge', `${elem.icon} ${elem.name}`);
      badge.style.setProperty('--el-color', elem.color);
      kindRow.append(badge);
    }
    card.append(kindRow);
    card.append(el('p', 'what', describe(node, Math.max(1, rank))));
    if (rank && rank < node.ranks) card.append(el('p', 'next', 'Next rank: ' + describe(node, rank + 1)));
    if (node.active) card.append(el('small', 'cost', activeCost(node, Math.max(1, rank))));
    const foot = el('div', 'skill-foot');
    const needRank = node.grantedRank ?? 'EX';
    const learnLabel = node.questArt
      ? (rank ? 'Unlocked' : `Complete ${node.questPath ?? 'Path'}`)
      : node.granted
        ? (rank ? `Granted by rank ${needRank}` : `Rise to guild rank ${needRank}`)
        : rank >= node.ranks ? 'Mastered' : why || `${rank ? 'Raise' : 'Learn'} · ${node.cost} pt${node.cost === 1 ? '' : 's'}`;
    const learn = el('button', 'learn', learnLabel);
    learn.disabled = !!why;
    learn.addEventListener('click', () => g.learnSkill(node.id));
    foot.append(learn);
    if (node.active && rank) {
      const on = pr.bar.indexOf(node.id);
      const select = document.createElement('select');
      select.className = 'slot-select' + (on >= 0 ? ' assigned' : '');
      select.setAttribute('aria-label', `Assign ${node.name} to a skill bar slot`);
      select.dataset.tip = on >= 0
        ? `Currently on Slot ${on + 1} (${skillKeyLabel(on)}). Pick any slot to move it, or remove it from the bar.`
        : `Choose which skill bar slot (1–${SKILL_SLOTS}) to assign ${node.name} to.`;
      const noneOpt = new Option(on >= 0 ? '✕ Remove from bar' : 'Assign to slot…', '');
      select.add(noneOpt);
      for (let i = 0; i < SKILL_SLOTS; i++) {
        const occ = pr.bar[i];
        const occText = occ === node.id ? ' ✓' : occ ? ` · ${shortSkillName(NODE[occ].name)}` : ' · Empty';
        select.add(new Option(`Slot ${i + 1} (${skillKeyLabel(i)})${occText}`, String(i)));
      }
      select.value = on >= 0 ? String(on) : '';
      for (const evt of ['mousedown', 'click', 'keydown']) select.addEventListener(evt, (e) => e.stopPropagation());
      select.addEventListener('change', () => {
        if (select.value === '') {
          if (on >= 0) g.assignSkill(on, null);
        } else {
          const target = Number(select.value);
          this.pick = target;
          g.assignSkill(target, node.id);
        }
      });
      foot.append(select);
    }
    card.append(foot);
    return card;
  }

  /**
   * Render the Titles management tab in the character sheet.
   *
   * @param {HTMLElement} body - The container element for the tab's content.
   *
   * ## How
   * - Shows a header displaying the currently active/strongest title and the combined stat bonuses
   *   of all equipped titles.
   * - Lists all unlocked titles sorted by power/rarity with their stat bonuses, lore, and equip status.
   * - Enables toggling equip/unequip on each unlocked title.
   *
   * ## Why
   * Gives players full agency to browse, equip, and unequip any combination of titles,
   * clearly showing that while multiple titles can be equipped for their stacked stats,
   * only the single strongest title's badge and aura represent the character on the HUD.
   *
   * ## Benefits
   * - Clear visual indication of which title is currently the strongest ("★ STRONGEST (DISPLAYED)").
   * - Instant feedback when equipping/unequipping titles (HUD badge and stats update immediately).
   * - Full transparency into stacked stat bonuses.
   */
  // The Titles tab's filter, tier, and search, kept for the next time it opens (and the next page load).
  keepTitleView() {
    settings.titleView = { filter: this.titleFilter, tier: this.titleTier, search: this.titleSearch };
    saveSettings();
  }

  renderTitles(body) {
    const g = this.game, tm = g.titles;
    if (!tm) return;

    // Header section: overview & strongest title indicator
    // on a short screen the summary and the filters stand beside the list; elsewhere they are above it
    const side = el('div', 'titles-side');
    side.dataset.scroll = 'titles-side';
    const main = el('div', 'titles-main');
    main.dataset.scroll = `titles:${this.titleFilter}|${this.titleTier}|${this.titleSearch}`;
    body.append(side, main);

    const header = el('section', 'titles-header');
    const info = el('div', 'titles-header-info');
    const titleHead = el('div', 'tree-info-head');
    titleHead.append(el('h3', '', 'Character Titles'));
    const syncPill = this.cloudSyncBadge();
    if (syncPill) titleHead.append(syncPill);
    info.append(
      titleHead,
      el('p', '', `Equip up to ${MAX_EQUIPPED_TITLES} titles to combine stats. Choose any equipped title to show above your head and on the HUD.`)
    );

    const display = tm.displayTitle ? tm.displayTitle() : tm.strongest();
    const strongestBox = el('div', 'titles-strongest-badge');
    if (display) {
      const rarity = TITLE_RARITY[display.rarity] ?? TITLE_RARITY.common;
      strongestBox.style.setProperty('--t-color', rarity.color);
      strongestBox.style.setProperty('--t-glow', rarity.glow);
      strongestBox.append(
        el('span', 's-label', display.isCustom ? 'Overhead Title (Custom):' : 'Overhead Title (Strongest):'),
        el('b', 's-name', display.name)
      );
      if (display.isCustom) {
        const resetBtn = el('button', 'titles-reset-strong-btn', '↺ Auto Strongest');
        resetBtn.title = 'Revert to auto-displaying your highest-power equipped title';
        resetBtn.addEventListener('click', () => {
          tm.selectDisplayTitle(null);
          g.toast?.('Displaying strongest title');
          g.emit('progress');
          this.render();
        });
        strongestBox.append(resetBtn);
      }
    } else {
      strongestBox.append(el('span', 's-label', 'No Title Equipped'));
    }
    header.append(info, strongestBox);
    side.append(header);

    // Summary of stacked stat bonuses from all equipped titles & bulk action buttons
    const statsSummary = el('div', 'titles-stats-summary');
    const activeStats = tm.titleStats();
    const statEntries = Object.entries(activeStats).filter(([, v]) => v > 0);
    const bonusText = el('div', 'titles-stats-text');
    bonusText.append(
      el('span', 'titles-count-label', `Equipped (${tm.equipped.size}/${MAX_EQUIPPED_TITLES}): `)
    );
    if (statEntries.length > 0) {
      for (const [stat, val] of statEntries) {
        const statName = STATS[stat]?.name ?? stat;
        bonusText.append(el('b', '', `+${val} ${statName}`));
      }
    } else {
      bonusText.append(el('span', 'note', 'No titles equipped. Equip titles below to gain stat bonuses!'));
    }

    const actions = el('div', 'titles-actions');
    const equipAllBtn = el('button', 'titles-action-btn equip-all', `⚡ Equip All (Top ${MAX_EQUIPPED_TITLES})`);
    equipAllBtn.title = `Equip up to ${MAX_EQUIPPED_TITLES} of your strongest unlocked titles, ordered from strongest down to lowest`;
    equipAllBtn.disabled = tm.unlocked.size === 0;
    equipAllBtn.addEventListener('click', () => {
      tm.equipAll(MAX_EQUIPPED_TITLES);
      g.toast?.(`Equipped top titles strongest → lowest (${tm.equipped.size}/${MAX_EQUIPPED_TITLES})`);
      g.emit('progress');
      this.render();
    });

    const unequipAllBtn = el('button', 'titles-action-btn unequip-all', 'Unequip All');
    unequipAllBtn.title = 'Unequip all currently equipped titles';
    unequipAllBtn.disabled = tm.equipped.size === 0;
    unequipAllBtn.addEventListener('click', () => {
      tm.unequipAll();
      g.toast?.('Unequipped all titles');
      g.emit('progress');
      this.render();
    });

    actions.append(equipAllBtn, unequipAllBtn);
    statsSummary.append(bonusText, actions);
    side.append(statsSummary);

    // List of unlocked + locked titles with filters and search
    const allCatalogue = tm.catalogueList();
    const totalCount = allCatalogue.length;
    const unlockedCount = tm.unlocked.size;

    const filters = el('div', 'titles-filters');
    const FILTER_OPTIONS = [
      ['all', `All (${totalCount})`],
      ['unlocked', `Unlocked (${unlockedCount})`],
      ['equipped', `Equipped (${tm.equipped.size}/${MAX_EQUIPPED_TITLES})`],
      ['authority', '👑 Royal & Heroic'],
      ['hunt', 'Slayer & Hunting'],
      ['quest', 'Quests & Story'],
      ['milestone', 'Achievements & Survival'],
    ];

    for (const [fId, fLabel] of FILTER_OPTIONS) {
      const fb = el('button', 'titles-filter-btn' + (this.titleFilter === fId ? ' on' : ''), fLabel);
      fb.addEventListener('click', () => {
        this.titleFilter = fId;
        this.titleLimit = 60;
        this.keepTitleView();
        this.render();
      });
      filters.append(fb);
    }

    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'titles-search';
    search.placeholder = 'Search titles or how to unlock...';
    search.value = this.titleSearch;
    search.addEventListener('input', (e) => {
      this.titleSearch = e.target.value;
      this.titleLimit = 60;
      this.keepTitleView();
      this.render();
      // Keep focus on the search input after re-render
      const nextSearch = this.root.querySelector('.titles-search');
      if (nextSearch) {
        nextSearch.focus();
        nextSearch.setSelectionRange(nextSearch.value.length, nextSearch.value.length);
      }
    });
    // Prevent game hotkeys while typing in the search bar
    for (const kEvt of ['keydown', 'keyup', 'keypress']) {
      search.addEventListener(kEvt, (e) => e.stopPropagation());
    }

    side.append(filters);

    // Rarity Tier filter row (All Tiers + Mythical down to Common)
    const tierRow = el('div', 'titles-tier-filters');
    const tierCounts = Object.fromEntries(Object.keys(TITLE_RARITY).map((r) => [r, 0]));
    for (const t of allCatalogue) {
      if (t.rarity in tierCounts) tierCounts[t.rarity]++;
    }
    const TIER_OPTIONS = [
      ['all', 'All Tiers', null],
      ['mythical', `Mythical (${tierCounts.mythical})`, TITLE_RARITY.mythical],
      ['legendary', `Legendary (${tierCounts.legendary})`, TITLE_RARITY.legendary],
      ['epic', `Epic (${tierCounts.epic})`, TITLE_RARITY.epic],
      ['rare', `Rare (${tierCounts.rare})`, TITLE_RARITY.rare],
      ['uncommon', `Uncommon (${tierCounts.uncommon})`, TITLE_RARITY.uncommon],
      ['common', `Common (${tierCounts.common})`, TITLE_RARITY.common],
    ];
    for (const [tId, tLabel, rMeta] of TIER_OPTIONS) {
      const tb = el('button', 'titles-tier-btn' + (this.titleTier === tId ? ' on' : ''), tLabel);
      tb.type = 'button';
      if (rMeta) tb.style.setProperty('--t-color', rMeta.color);
      tb.addEventListener('click', () => {
        this.titleTier = tId;
        this.titleLimit = 60;
        this.keepTitleView();
        this.render();
      });
      tierRow.append(tb);
    }
    const bar = el('div', 'titles-bar');
    bar.append(tierRow, search);
    main.append(bar);

    const query = this.titleSearch.trim().toLowerCase();
    const filtered = allCatalogue.filter((t) => {
      if (this.titleFilter === 'unlocked' && !t.unlocked) return false;
      if (this.titleFilter === 'equipped' && !t.equipped) return false;
      if (this.titleFilter === 'authority' && !t.authority && t.source !== 'story' && t.source !== 'achievement') return false;
      if (this.titleFilter === 'hunt' && t.source !== 'hunt') return false;
      if (this.titleFilter === 'quest' && t.source !== 'quest' && t.source !== 'guild' && t.source !== 'story') return false;
      if (this.titleFilter === 'milestone' && !['explore', 'survive', 'milestone', 'collection', 'achievement'].includes(t.source)) return false;
      if (this.titleTier !== 'all' && t.rarity !== this.titleTier) return false;
      if (query && !t.name.toLowerCase().includes(query) && !t.text.toLowerCase().includes(query)) return false;
      return true;
    });

    const grid = el('div', 'titles-grid');
    const order = [...tm.equipped]; // the player's own order of what is equipped (tm.move)

    const buildTitleCard = (t) => {
      const isUnlocked = t.unlocked;
      const isEquipped = t.equipped;
      const isDisplayed = display?.id === t.id;
      const isSelected = tm.selectedTitleId === t.id;
      const rarity = TITLE_RARITY[t.rarity] ?? TITLE_RARITY.common;

      const card = el('div', 'title-card' + (isEquipped ? ' equipped' : '') + (isDisplayed ? ' strongest' : '') + (!isUnlocked ? ' locked' : ''));
      card.style.setProperty('--t-color', rarity.color);
      card.style.setProperty('--t-glow', rarity.glow);

      if (isDisplayed) {
        card.append(el('span', 'title-card-strong-tag', isSelected ? '👑 DISPLAYED (CUSTOM)' : '★ STRONGEST (OVERHEAD)'));
      }

      const top = el('div', 'title-card-top');
      top.append(
        el('b', 'title-card-name', t.name),
        el('span', 'title-card-rarity', rarity.name)
      );
      card.append(top);

      const power = el('span', 'title-card-power', `Power rating: ${t.power}`);
      card.append(power);

      const authBadge = authorityLabel(t);
      if (authBadge) {
        card.append(el('span', 'title-card-authority', authBadge));
      }
      if (t.repelRare) {
        card.append(el('span', 'title-card-authority', '✦ Aura Repels Rare & Common Monsters'));
      }

      const statText = Object.entries(t.stats).map(([k, v]) => `+${v} ${STATS[k]?.name ?? k}`).join(', ');
      card.append(el('div', 'title-card-stats', statText || 'No stat bonus'));
      card.append(el('p', 'title-card-text', t.text));

      const foot = el('div', 'title-card-foot');
      if (isUnlocked) {
        const atLimit = !isEquipped && tm.equipped.size >= MAX_EQUIPPED_TITLES;
        const btn = el(
          'button',
          'title-card-btn ' + (isEquipped ? 'unequip' : (atLimit ? 'at-limit' : 'equip')),
          isEquipped ? 'Unequip' : (atLimit ? `Equip (Max ${MAX_EQUIPPED_TITLES})` : 'Equip')
        );
        if (atLimit) {
          btn.title = `Maximum of ${MAX_EQUIPPED_TITLES} titles already equipped. Unequip a title first or use Equip All.`;
        }
        btn.addEventListener('click', () => {
          if (isEquipped) {
            tm.unequip(t.id);
          } else {
            tm.equip(t.id);
          }
          g.emit('progress');
          this.render();
        });
        foot.append(btn);

        if (isEquipped) {
          const showBtn = el(
            'button',
            'title-card-show-btn' + (isDisplayed ? ' on' : ''),
            isDisplayed ? '👑 On Head' : 'Show on Head'
          );
          showBtn.title = isDisplayed
            ? 'This title is currently displayed above your character\'s head and on the HUD badge'
            : 'Choose this title to show above your character\'s head and on the HUD';
          showBtn.addEventListener('click', () => {
            tm.selectDisplayTitle(t.id);
            g.toast?.(`Showing "${t.name}" above head & HUD`);
            g.emit('progress');
            this.render();
          });
          foot.append(showBtn);
          const at = order.indexOf(t.id);
          for (const [by, label, tip] of [[-1, '◀', 'Move earlier'], [1, '▶', 'Move later']]) {
            const mv = el('button', 'title-card-move', label);
            mv.title = tip;
            mv.setAttribute('aria-label', `${tip}: ${t.name}`);
            mv.disabled = by < 0 ? at <= 0 : at >= order.length - 1;
            mv.addEventListener('click', () => {
              if (tm.move(t.id, by)) this.render();
            });
            foot.append(mv);
          }
        }
      } else {
        const btn = el('button', 'title-card-btn locked', 'Locked');
        btn.disabled = true;
        foot.append(btn);
      }
      card.append(foot);
      return card;
    };

    let rendered = 0;
    const footerNote = el('p', 'note titles-scroll-note', '');

    const appendBatch = (count) => {
      const nextEnd = Math.min(filtered.length, rendered + count);
      for (let i = rendered; i < nextEnd; i++) {
        grid.append(buildTitleCard(filtered[i]));
      }
      rendered = nextEnd;
      this.titleLimit = Math.max(this.titleLimit, rendered);
      footerNote.textContent = rendered < filtered.length
        ? `Showing ${rendered} of ${filtered.length} titles — scroll down to load more automatically`
        : filtered.length > 0 ? `Showing all ${filtered.length} titles` : '';
    };

    if (filtered.length === 0) {
      grid.append(el('p', 'note', 'No titles match the current filter.'));
    } else {
      appendBatch(this.titleLimit);
    }

    main.append(grid);
    if (filtered.length > 0) main.append(footerNote);

    // Auto-show more titles on scroll: the whole page scrolls, or on a short screen only the list
    for (const scroller of [body, main]) {
      scroller.addEventListener('scroll', () => {
        if (rendered >= filtered.length) return;
        if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 280) appendBatch(60);
      });
    }
  }
}
