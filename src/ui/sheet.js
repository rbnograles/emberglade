import { ITEMS } from '../game/items.js';
import { OUTFITS, RARITIES } from '../game/outfits.js';
import { setView } from './set-view.js';
import { badgeURL } from './set-badges.js';
import { STATS, STAT_CAP, SKILLS, BRANCHES, MAX_LEVEL, xpToNext } from '../game/progress.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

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

// The character sheet: level and experience, stat points to spend, and the skill tree.
export class Sheet {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('sheet');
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
    head.append(title, xp, el('span', 'xp-text', top ? 'Highest level' : `${pr.xp} / ${xpToNext(pr.level)} experience`), close);
    card.append(head);

    const body = el('div', 'sheet-body');

    // ---- stats ----
    const stats = el('section', 'stats');
    stats.append(el('h3', '', 'Stats'), el('p', 'points' + (pr.statPoints ? ' have' : ''), `${pr.statPoints} point${pr.statPoints === 1 ? '' : 's'} to spend · one per level`));
    const gear = g.gearStats, outfit = g.outfitStats, set = g.setStats, eff = g.effectiveStats;
    const now = {
      vitality: `${g.maxHealth} health`, endurance: `${g.maxStamina} energy`,
      hardiness: `${Math.round((1 - g.needsScale) * 100)}% slower`, strength: `+${Math.round(eff.strength * 4)}% damage`,
      agility: `+${eff.agility}% speed`,
    };
    for (const [id, stat] of Object.entries(STATS)) {
      const row = el('div', 'stat');
      const text = el('div', 'text');
      const name = el('b', '', statLine(stat.name, pr.stats[id], 0));
      name.append(el('em', '', `/${STAT_CAP}`));
      if (gear[id]) name.append(el('i', 'gear-bonus', ` (+${gear[id]} gear)`));
      if (outfit[id]) name.append(el('i', 'outfit-bonus', ` (+${outfit[id]} outfit)`));
      if (set[id]) name.append(el('i', 'set-bonus', ` (+${set[id]} set)`));
      const pips = el('div', 'pips');
      const bar = el('span');
      bar.style.width = (pr.stats[id] / STAT_CAP) * 100 + '%';
      pips.append(bar);
      text.append(name, pips, el('small', '', `${stat.text} · now ${now[id]}`));
      const plus = el('button', 'plus', '+');
      plus.disabled = pr.statPoints < 1 || pr.stats[id] >= STAT_CAP;
      plus.dataset.tip ='Spend one point on ' + stat.name;
      plus.addEventListener('click', () => g.raiseStat(id));
      row.append(text, plus);
      stats.append(row);
    }
    stats.append(el('p', 'outfit-line', outfitSummary(g.outfit)));
    // armor sets being worn, with the bonuses in force ticked
    const sets = setView(g.setProgress);
    const setBox = el('div', 'set-sheet');
    if (!sets.length) setBox.append(el('p', 'outfit-line', 'Armor set: none worn. Wear the head, body and feet of one family together.'));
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
    stats.append(setBox);
    body.append(stats);

    // ---- skill tree ----
    const tree = el('section', 'tree');
    tree.append(el('h3', '', 'Skill tree'), el('p', 'points' + (pr.skillPoints ? ' have' : ''), `${pr.skillPoints} skill point${pr.skillPoints === 1 ? '' : 's'} · one every third level`));
    const branches = el('div', 'branches');
    for (const [branch, label] of Object.entries(BRANCHES)) {
      const col = el('div', 'branch');
      col.append(el('h4', '', label));
      for (const skill of SKILLS.filter((s) => s.branch === branch)) {
        const have = pr.has(skill.id), can = pr.canLearn(skill.id), before = pr.needs(skill.id);
        const node = el('button', 'node' + (have ? ' have' : can ? ' can' : ''));
        node.disabled = !can;
        node.append(el('b', '', skill.name), el('small', '', skill.text));
        const locked = before && !pr.has(before.id);
        node.append(el('em', '', have ? 'Learned' : locked ? `Needs ${before.name}` : `${skill.cost} point${skill.cost === 1 ? '' : 's'}`));
        node.addEventListener('click', () => g.learnSkill(skill.id));
        col.append(node);
      }
      branches.append(col);
    }
    tree.append(branches);
    body.append(tree);
    card.append(body);
    card.append(el('p', 'note', 'Experience comes from gathering, crafting, building, farming, hunting, fighting, sleeping, finishing goals and restoring keepers. The highest level is ' + MAX_LEVEL + '.'));
    const scroll = this.root.querySelector('.sheet-body')?.scrollTop ?? 0;
    this.root.replaceChildren(card);
    card.querySelector('.sheet-body').scrollTop = scroll;
  }
}
