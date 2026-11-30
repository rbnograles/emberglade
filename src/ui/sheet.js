import { ITEMS } from '../game/items.js';
import { OUTFITS, RARITIES } from '../game/outfits.js';
import { setView } from './set-view.js';
import { badgeURL } from './set-badges.js';
import { STATS, MAX_LEVEL, xpToNext } from '../game/progress.js';
import { BRANCHES, NODES, NODE, EX_ARTS, EX_BRANCH, TIER_NAMES, SKILL_SLOTS, tierLevel, tierCost, describe, activeCost } from '../game/skilltree.js';
import { armourBlock } from '../game/items.js';
import { skillIcon, SKILL_KEYS } from './skillbar.js';
import { settings, keyName } from '../settings.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null && text !== '') e.textContent = text;
  return e;
};
const pct = (x) => Math.round(x * 100) + '%';
const big = (n) => Math.round(n).toLocaleString('en-GB');

// A stat's heading: the permanent points, with what worn gear adds kept apart.
export const statLine = (name, base, gear, outfit = 0, set = 0) => `${name} ${base}` + (gear ? ` (+${gear} gear)` : '') + (outfit ? ` (+${outfit} outfit)` : '') + (set ? ` (+${set} set)` : '');

// The three parts of a stat and their sum, which is what Game.effectiveStats reports.
export const statParts = (base, gear, outfit, set = 0) => ({ base, gear, outfit, set, total: base + gear + outfit + set });

// The one line the sheet gives the physical outfit.
export function outfitSummary(slot) {
  const outfit = slot && OUTFITS[slot.id];
  if (!outfit) return 'Outfit: none worn';
  return `Outfit: ${ITEMS[slot.id].name} · ${RARITIES[outfit.rarity].label} · +${outfit.value} ${STATS[outfit.stat].name}`;
}

// The character sheet: level and experience, then two pages: the stats to spend points on, and the
// skill tree with its eight branches and the six keys of the skill bar.
export class Sheet {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('sheet');
    this.tab = 'stats';
    this.branch = 'survivor';
    this.pick = 0; // the key of the skill bar the next active chosen goes on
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

  show() {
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
    const close = el('button', 'chip', 'Close (K)');
    close.addEventListener('click', () => this.hide());
    head.append(title, xp, el('span', 'xp-text', top ? 'Highest level' : `${big(pr.xp)} / ${big(xpToNext(pr.level))} experience`), close);
    card.append(head);

    const tabs = el('nav', 'sheet-tabs');
    for (const [id, label, points] of [['stats', 'Stats', pr.statPoints], ['skills', 'Skill tree', pr.skillPoints]]) {
      const b = el('button', 'sheet-tab' + (this.tab === id ? ' on' : ''), label);
      if (points > 0) b.append(el('em', '', String(points)));
      b.addEventListener('click', () => {
        this.tab = id;
        this.render();
      });
      tabs.append(b);
    }
    card.append(tabs);

    const body = el('div', 'sheet-body ' + (this.tab === 'stats' ? 'stats-page' : 'skills-page'));
    if (this.tab === 'stats') this.renderStats(body);
    else this.renderSkills(body);
    card.append(body);
    card.append(el('p', 'note', 'Experience comes from gathering, crafting, building, farming, hunting, sleeping, goals and keepers, and above all from bringing down great creatures. The highest level is ' + MAX_LEVEL + '.'));
    const scroll = this.root.querySelector('.sheet-body')?.scrollTop ?? 0;
    this.root.replaceChildren(card);
    card.querySelector('.sheet-body').scrollTop = scroll;
  }

  // ---- the stats page ----
  renderStats(body) {
    const g = this.game, pr = g.progress;
    const stats = el('section', 'stats');
    stats.append(el('h3', '', 'Stats'), el('p', 'points' + (pr.statPoints ? ' have' : ''), `${pr.statPoints} point${pr.statPoints === 1 ? '' : 's'} to spend · one per level · Shift-click for 10`));
    const gear = g.gearStats, outfit = g.outfitStats, set = g.setStats, eff = g.effectiveStats;
    const now = {
      vitality: `${big(g.maxHealth)} health`, endurance: `${big(g.maxStamina)} energy`,
      hardiness: `${Math.round((1 - g.needsScale) * 100)}% slower`, strength: `+${Math.round(eff.strength * 4)}% damage`,
      agility: `+${Math.round((g.speedScale - 1) * 100)}% speed`, fortitude: `${Math.round(Math.min(0.4, eff.fortitude * 0.002) * 100)}% less damage`,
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
      const pips = el('div', 'pips');
      const bar = el('span');
      bar.style.width = (pr.stats[id] / cap) * 100 + '%';
      pips.append(bar);
      text.append(name, pips, el('small', '', `${stat.text} · now ${now[id]}`));
      const plus = el('button', 'plus', '+');
      plus.disabled = pr.statPoints < 1 || pr.stats[id] >= cap;
      plus.dataset.tip = 'Spend one point on ' + stat.name + ' (Shift: ten)';
      plus.addEventListener('click', (e) => {
        for (let i = 0; i < (e.shiftKey ? 10 : 1); i++) if (!g.raiseStat(id)) break;
      });
      row.append(text, plus);
      stats.append(row);
    }
    body.append(stats);

    // what it all comes to
    const sum = el('section', 'stat-sum');
    sum.append(el('h3', '', 'In a fight'));
    const lines = [
      ['Health', `${big(g.player.health)} / ${big(g.maxHealth)}`],
      ['Mana', `${big(g.player.mana ?? 0)} / ${big(g.maxMana)}`],
      ['Blow', big(g.attackPower * 10) / 10 + ` (${pct(g.damageScale)} of the weapon)`],
      ['Skill power', big(g.skillPower)],
      ['Critical hits', `${(g.critChance * 100).toFixed(1)}% for ×${(2 + g.mod('critDamage')).toFixed(2)}`],
      ['Armor', `${g.defense} (turns aside ${pct(armourBlock(g.defense))})`],
      ['Take less damage', pct(g.mod('guard'))],
      ['Dodge', pct(g.mod('dodge'))],
      ['Guild rank', `${g.guild.rank} · +${Math.round(g.guild.xpBonus * 100)}% experience`],
      ['Against great creatures', `+${pct(g.mod('great'))} damage, ${pct(g.mod('greatGuard'))} less taken`],
    ];
    for (const [k, v] of lines) {
      const row = el('div', 'sum-line');
      row.append(el('span', '', k), el('b', '', v));
      sum.append(row);
    }
    sum.append(el('p', 'outfit-line', outfitSummary(g.outfit)));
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

  // ---- the skill tree page ----
  renderSkills(body) {
    const g = this.game, pr = g.progress;
    const top = el('section', 'tree-top');
    const info = el('div', 'tree-info');
    info.append(el('h3', '', 'Skill tree'), el('p', 'points' + (pr.skillPoints ? ' have' : ''), `${pr.skillPoints} skill point${pr.skillPoints === 1 ? '' : 's'} · one every level`));
    const reset = el('button', 'chip reset', `Reset skills · ${g.resetCost} coins`);
    reset.disabled = !pr.ranks.size;
    reset.dataset.tip = 'Forget every skill and get all your skill points back';
    reset.addEventListener('click', () => g.resetSkills());
    info.append(reset);
    top.append(info);

    // the six keys of the skill bar
    const bar = el('div', 'loadout');
    for (let i = 0; i < SKILL_SLOTS; i++) {
      const id = pr.bar[i];
      const slot = el('button', 'loadout-slot' + (this.pick === i ? ' pick' : '') + (id ? '' : ' empty'));
      slot.innerHTML = id ? skillIcon(id) : '';
      slot.append(el('em', 'key', keyName(settings.keys[SKILL_KEYS[i]] ?? '')));
      slot.dataset.tip = id ? `${describe(NODE[id], pr.rank(id))}. Click to choose this key, then a skill` : 'Click, then choose an active skill below to put on this key';
      slot.addEventListener('click', () => {
        this.pick = i;
        this.render();
      });
      if (id) {
        const clear = el('b', 'clear', '×');
        clear.dataset.tip = 'Take it off the bar';
        clear.addEventListener('click', (e) => {
          e.stopPropagation();
          g.assignSkill(i, null);
        });
        slot.append(clear);
      }
      bar.append(slot);
    }
    top.append(bar);
    body.append(top);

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
        this.render();
      });
      branches.append(tab);
    }
    // the EX arts: not learned, but granted with the guild's highest rank
    const exTab = el('button', 'branch-tab ex' + (this.branch === 'ex' ? ' on' : ''));
    exTab.style.setProperty('--branch', EX_BRANCH.colour);
    exTab.append(el('b', '', EX_BRANCH.name), el('small', '', pr.arts ? 'Granted' : 'Guild rank EX'));
    exTab.dataset.tip = EX_BRANCH.text;
    exTab.addEventListener('click', () => {
      this.branch = 'ex';
      this.render();
    });
    branches.append(exTab);
    body.append(branches);

    if (this.branch === 'ex') {
      const arts = el('section', 'ladder ex-arts');
      arts.style.setProperty('--branch', EX_BRANCH.colour);
      const row = el('div', 'tier' + (pr.arts ? '' : ' shut'));
      const label = el('div', 'tier-label');
      label.append(el('b', '', 'EX'), el('small', '', 'Rank'), el('small', '', 'Free'));
      row.append(label);
      for (const node of EX_ARTS) row.append(this.nodeCard(node));
      arts.append(row);
      body.append(arts);
      return;
    }

    const ladder = el('section', 'ladder');
    ladder.style.setProperty('--branch', BRANCHES[this.branch].colour);
    for (let tier = 0; tier < 8; tier++) {
      const level = tierLevel(this.branch, tier), open = pr.level >= level;
      const row = el('div', 'tier' + (open ? '' : ' shut'));
      const label = el('div', 'tier-label');
      label.append(el('b', '', TIER_NAMES[tier]), el('small', '', `Lv ${level}`), el('small', '', `${tierCost(this.branch, tier)} pt${tierCost(this.branch, tier) === 1 ? '' : 's'}`));
      row.append(label);
      for (const node of NODES.filter((n) => n.branch === this.branch && n.tier === tier)) row.append(this.nodeCard(node));
      ladder.append(row);
    }
    body.append(ladder);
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
    card.append(el('small', 'kind', node.active ? 'Active' : 'Passive · always on'));
    card.append(el('p', 'what', describe(node, Math.max(1, rank))));
    if (rank && rank < node.ranks) card.append(el('p', 'next', 'Next rank: ' + describe(node, rank + 1)));
    if (node.active) card.append(el('small', 'cost', activeCost(node, Math.max(1, rank))));
    const foot = el('div', 'skill-foot');
    const learn = el('button', 'learn', node.granted ? (rank ? 'Granted by rank EX' : 'Rise to guild rank EX') : rank >= node.ranks ? 'Mastered' : why || `${rank ? 'Raise' : 'Learn'} · ${node.cost} pt${node.cost === 1 ? '' : 's'}`);
    learn.disabled = !!why;
    learn.addEventListener('click', () => g.learnSkill(node.id));
    foot.append(learn);
    if (node.active && rank) {
      const on = pr.bar.indexOf(node.id);
      const equip = el('button', 'equip', on >= 0 ? `On ${keyName(settings.keys[SKILL_KEYS[on]] ?? '')}` : `Put on ${keyName(settings.keys[SKILL_KEYS[this.pick]] ?? '')}`);
      equip.dataset.tip = `Put it on the chosen key of the skill bar (${keyName(settings.keys[SKILL_KEYS[this.pick]] ?? '')})`;
      equip.addEventListener('click', () => {
        g.assignSkill(this.pick, node.id);
        this.pick = (this.pick + 1) % SKILL_SLOTS;
        this.render();
      });
      foot.append(equip);
    }
    card.append(foot);
    return card;
  }
}
