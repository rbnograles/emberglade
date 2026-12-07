/**
 * @fileoverview Compact HUD Command Bar for King (NPC Royal Retinue) and Hero (Mercenary &
 * Adventurer Warband) tactical orders.
 *
 * ## How
 * - Mounts a lightweight `<aside id="command-bar">` inside `#hud` (or `document.body` fallback).
 * - Automatically stays hidden when the player has neither King nor Hero authority equipped.
 * - Renders a **👑 Royal Retinue** control row when `game.command.canCommandNpcs` is true
 *   (`Rally`, `Follow`, `Guard`, `Attack`, `Dismiss`) and an **⚔ Hero Warband** control row when
 *   `game.command.canCommandAllies` is true (`+ Mercenary`, `+ Adventurer`, `Follow`, `Guard`,
 *   `Attack`, `Dismiss`).
 * - Uses signature caching so DOM nodes are only rebuilt when counts, caps, authority, or active
 *   orders change.
 *
 * ## Why
 * - Gives players instant one-click tactical control over commanded NPCs, Mercenaries, and
 *   Adventurers right from the live game HUD without opening nested menus.
 *
 * ## Benefits
 * - Zero overhead when neither King nor Hero authority is equipped.
 * - Keeps mouse/key events isolated so clicking buttons never triggers accidental sword swings.
 *
 * @module ui/command-bar
 */

const mk = (tag, cls = '', text = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
};

/**
 * Renders and updates the HUD Command Bar for King & Hero leadership powers.
 */
export class CommandBar {
  /**
   * @param {Object} game - Live `Game` instance.
   * @param {HTMLElement|null} [host] - Container element to mount inside (defaults to `#hud` or `document.body`).
   */
  constructor(game, host = null) {
    this.game = game;
    this.root = mk('aside', 'command-bar hidden');
    this.root.id = 'command-bar';
    this.root.setAttribute('aria-label', 'Royal and Heroic Command Bar');
    for (const evt of ['mousedown', 'mouseup', 'click']) {
      this.root.addEventListener(evt, (e) => e.stopPropagation());
    }
    const parent = host ?? (typeof document !== 'undefined' ? (document.getElementById('hotbar-stack') ?? document.getElementById('bottom') ?? document.getElementById('hud') ?? document.body) : null);
    if (parent) {
      const skillRow = parent.querySelector?.('#skillbar-row') ?? parent.querySelector?.('#hotbar-row');
      if (skillRow) parent.insertBefore(this.root, skillRow);
      else parent.append(this.root);
    }
    this.sig = '';
    this.refresh();
  }

  /**
   * Synchronizes the Command Bar DOM with the player's current King/Hero authority, retinue counts,
   * and active tactical orders.
   */
  refresh() {
    const cmd = this.game?.command;
    if (!cmd) {
      this.root.classList.add('hidden');
      return;
    }
    const isKing = cmd.canCommandNpcs;
    const isHero = cmd.canCommandAllies;
    if (!isKing && !isHero) {
      if (this.sig !== 'off') {
        this.sig = 'off';
        this.root.classList.add('hidden');
        this.root.replaceChildren();
      }
      return;
    }

    const npcCount = cmd.commandedNpcs.length;
    const npcCap = cmd.npcCap;
    const allyCount = cmd.allies.length;
    const allyCap = cmd.allyCap;
    const nextSig = `${isKing}|${isHero}|${npcCount}/${npcCap}:${cmd.npcOrder}|${allyCount}/${allyCap}:${cmd.allyOrder}`;
    if (this.sig === nextSig) return;
    this.sig = nextSig;

    this.root.classList.remove('hidden');
    this.root.replaceChildren();

    // On a touch screen the bar folds down to this chip (hud.css) so it does not cover the field; a tap opens the orders
    const chip = mk('button', 'cmd-chip', [isKing ? `👑 ${npcCount}/${npcCap}` : '', isHero ? `⚔ ${allyCount}/${allyCap}` : ''].filter(Boolean).join('  ·  ') + (this.root.classList.contains('open') ? '  ▾' : '  ▸'));
    chip.type = 'button';
    chip.setAttribute('aria-expanded', String(this.root.classList.contains('open')));
    chip.setAttribute('aria-label', 'Show or hide retinue and warband orders');
    chip.addEventListener('click', () => {
      this.root.classList.toggle('open');
      this.sig = '';
      this.refresh();
    });
    this.root.append(chip);

    if (isKing) {
      const row = mk('div', 'cmd-row king');
      row.append(mk('span', 'cmd-label', `👑 NPCs ${npcCount}/${npcCap}`));
      const btns = mk('div', 'cmd-btns');
      const addBtn = (label, active, onClick, title = '') => {
        const b = mk('button', 'cmd-btn' + (active ? ' on' : ''), label);
        b.type = 'button';
        if (title) b.title = title;
        b.addEventListener('click', () => {
          onClick();
          this.refresh();
        });
        btns.append(b);
      };
      addBtn('Rally', false, () => cmd.rallyNearbyNpcs(), 'Rally nearby settlement NPCs into your Royal Retinue');
      addBtn('Follow', cmd.npcOrder === 'follow' && npcCount > 0, () => cmd.orderNpcs('follow'), 'Order NPCs to follow you');
      addBtn('Guard', cmd.npcOrder === 'guard' && npcCount > 0, () => cmd.orderNpcs('guard'), 'Order NPCs to hold and guard this spot');
      addBtn('Attack', cmd.npcOrder === 'attack' && npcCount > 0, () => cmd.orderNpcs('attack'), 'Order NPCs to charge nearby enemies');
      if (npcCount > 0) addBtn('✕', false, () => cmd.dismissAllNpcs(), 'Dismiss Royal Retinue');
      row.append(btns);
      this.root.append(row);
    }

    if (isHero) {
      const row = mk('div', 'cmd-row hero');
      row.append(mk('span', 'cmd-label', `⚔ Warband ${allyCount}/${allyCap}`));
      const btns = mk('div', 'cmd-btns');
      const addBtn = (label, active, onClick, title = '') => {
        const b = mk('button', 'cmd-btn' + (active ? ' on' : ''), label);
        b.type = 'button';
        if (title) b.title = title;
        b.addEventListener('click', () => {
          onClick();
          this.refresh();
        });
        btns.append(b);
      };
      addBtn('+Merc', false, () => cmd.summonAlly('mercenary'), 'Summon a Free-Company Mercenary');
      addBtn('+Adv', false, () => cmd.summonAlly('guild'), 'Summon an Adventurers\' Guild companion');
      addBtn('Follow', cmd.allyOrder === 'follow' && allyCount > 0, () => cmd.orderAllies('follow'), 'Order Warband to follow you');
      addBtn('Guard', cmd.allyOrder === 'guard' && allyCount > 0, () => cmd.orderAllies('guard'), 'Order Warband to guard this spot');
      addBtn('Attack', cmd.allyOrder === 'attack' && allyCount > 0, () => cmd.orderAllies('attack'), 'Order Warband to attack nearby enemies');
      if (allyCount > 0) addBtn('✕', false, () => cmd.dismissAllAllies(), 'Disband Hero Warband');
      row.append(btns);
      this.root.append(row);
    }
  }
}
