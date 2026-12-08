/**
 * @fileoverview Interactive World Leaderboard of Accomplishments modal overlay.
 *
 * ## How
 * - Mounts inside `#leaderboard` and provides three scopes: **Global Players** (Supabase
 *   rankings merged with your live world and local slots), **World Legends** (your hero
 *   ranked against Oswin Lastlight and the living 100-hunter roster of this world), and
 *   **My Accomplishments** (all 18 milestone trophies with live progress bars).
 * - Supports 8 accomplishment category filters, expandable per-player detail drawers, and
 *   one-click cloud sync & refresh.
 *
 * ## Why
 * - Gives players an instant, rewarding way to see how their accomplishments compare across
 *   all Emberglade players and against the legends of their current world.
 * - Matches the exact modal lifecycle of `Sheet` and `Chronicle` (`open`, `toggle`, `show`,
 *   `hide`, `render`) so Escape, backdrop click, touch, and gamepad controls stay unified.
 *
 * ## Benefits
 * - Works smoothly online (Supabase RPC + legacy table fallback) and offline (local slots + Legends).
 * - Strict DOM-safe rendering (`textContent`, never interpolating untrusted player names into HTML).
 *
 * @module ui/leaderboard
 */

import { cloud, fetchLeaderboard, syncWorld } from '../../core/cloud.js';
import { SLOTS, currentSlot, loadSave } from '../../game/persistence/save.js';
import { RANK } from '../../game/settlements/guild.js';
import { CLASSES } from '../../game/progression/classes.js';
import { TITLE_RARITY } from '../../game/progression/titles.js';
import { difficultyName } from '../../game/simulation/rules.js';
import {
  ACCOMPLISHMENT_CATEGORIES,
  ACCOMPLISHMENT_MILESTONES,
  MILESTONE_BY_ID,
  extractAccomplishments,
  extractSaveAccomplishments,
  evaluateMilestones,
  buildWorldLegends,
  mergeGlobalWithLocal,
  rankLeaderboardEntries,
  formatNumber,
} from '../../game/persistence/leaderboard.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null && text !== '') e.textContent = String(text);
  return e;
};

// Ask for every player in one read: the board lists all of them, not a top 50.
const ALL_PLAYERS = 1000;

const TROPHY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/></svg>';

/**
 * Formats an ISO timestamp into a short human-readable relative label.
 *
 * @param {string|null|undefined} iso - ISO timestamp string.
 * @returns {string} Short label like `"Just now"`, `"12m ago"`, or `"3d ago"`.
 */
function timeAgo(iso) {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const mins = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

/**
 * Modal controller for Emberglade's World Leaderboard of Accomplishments.
 *
 * How: Manages scope (`'global' | 'legends' | 'milestones'`), active category, expanded row
 * inspection, and asynchronous Supabase fetching while keeping the current player's live stats
 * fresh on every open.
 * Why: Keeps leaderboard UI rendering and network fetch orchestration cleanly isolated from
 * `src/main.js` and `src/game/persistence/leaderboard.js`.
 * Benefits:
 * - Zero world input leakage while open (blocks pointer, wheel, and contextmenu propagation).
 * - Injectable `deps` option makes the modal cleanly unit-testable in headless environments.
 */
export class Leaderboard {
  /**
   * @param {Object} game - Live `Game` instance.
   * @param {{ root?: HTMLElement|null, button?: HTMLElement|null, fetchFn?: Function, syncFn?: Function, cloudState?: Object }} [opts={}]
   */
  constructor(game, opts = {}) {
    this.game = game;
    this.root = opts.root ?? document.getElementById('leaderboard');
    this.button = opts.button ?? document.getElementById('btn-leaderboard');
    this.fetchFn = opts.fetchFn ?? fetchLeaderboard;
    this.syncFn = opts.syncFn ?? syncWorld;
    this.cloudState = opts.cloudState ?? cloud;

    this.scope = 'global'; // 'global' | 'legends' | 'milestones'
    this.category = 'overall';
    this.milestoneFilter = 'all'; // 'all' | 'earned' | 'todo'
    this.expandedId = null;

    this.loading = false;
    this.syncing = false;
    this.cloudMode = this.cloudState.enabled ? 'idle' : 'offline';
    this.cloudRows = [];
    this.cloudError = null;
    this.requestSeq = 0;

    if (this.root) {
      for (const type of ['mousedown', 'mouseup', 'wheel', 'contextmenu']) {
        this.root.addEventListener(type, (e) => e.stopPropagation());
      }
      this.root.addEventListener('mousedown', (e) => {
        if (e.target === this.root) this.hide();
      });
    }
  }

  /** Whether the World Leaderboard overlay is currently visible. */
  get open() {
    return !!this.root && !this.root.classList.contains('hidden');
  }

  /**
   * Toggles the World Leaderboard overlay open or closed.
   *
   * @returns {void}
   */
  toggle() {
    if (this.open) this.hide();
    else this.show();
  }

  /**
   * Opens the World Leaderboard modal and refreshes live + cloud rankings.
   *
   * How: Removes `.hidden`, updates `#btn-leaderboard` pressed state, renders immediately with
   * live local stats, and triggers an async Supabase fetch when cloud is enabled.
   * Why: Shows instant local standing with zero blank flash while global rows load.
   * Benefits:
   * - Instant visual response on click.
   *
   * @param {string|null} [scope=null] - Optional initial scope (`'global' | 'legends' | 'milestones'`).
   * @returns {void}
   */
  show(scope = null) {
    if (!this.root) return;
    if (scope) this.scope = scope;
    this.root.classList.remove('hidden');
    this.syncButtonState();
    this.render();
    if (this.cloudState.enabled) this.refreshCloud();
  }

  /**
   * Closes the World Leaderboard overlay and clears the HUD button active state.
   *
   * @returns {void}
   */
  hide() {
    if (!this.root) return;
    this.root.classList.add('hidden');
    this.syncButtonState();
  }

  /**
   * Keeps the top-right HUD trophy button's `.active` and `aria-pressed` attributes aligned with modal state.
   *
   * @returns {void}
   */
  syncButtonState() {
    if (!this.button) return;
    this.button.classList.toggle('active', this.open);
    this.button.setAttribute('aria-pressed', String(this.open));
  }

  /**
   * Fetches global rankings from Supabase for the currently selected category.
   *
   * How: Tracks a monotonically increasing `requestSeq` so rapid category switches never allow
   * stale responses to overwrite newer results.
   * Why: Prevents race conditions when clicking quickly between category filter pills.
   * Benefits:
   * - Consistent, flicker-free leaderboard updates.
   *
   * @returns {Promise<void>}
   */
  async refreshCloud() {
    if (!this.cloudState.enabled) {
      this.cloudMode = 'offline';
      this.cloudRows = [];
      this.cloudError = null;
      this.render();
      return;
    }
    const seq = ++this.requestSeq;
    this.loading = true;
    this.cloudError = null;
    this.render();
    const res = await this.fetchFn({ category: this.category, limit: ALL_PLAYERS });
    if (seq !== this.requestSeq) return;
    this.loading = false;
    this.cloudMode = res?.mode ?? 'error';
    this.cloudRows = Array.isArray(res?.rows) ? res.rows : [];
    this.cloudError = res?.error ?? null;
    this.render();
  }

  /**
   * Syncs the active world to Supabase (when online) and reloads the World Leaderboard.
   *
   * @returns {Promise<void>}
   */
  async syncAndRefresh() {
    if (this.syncing) return;
    this.syncing = true;
    this.render();
    try {
      if (this.cloudState.enabled && !this.game.arenaMode) {
        await this.syncFn(this.game, currentSlot(), false);
      }
      await this.refreshCloud();
    } finally {
      this.syncing = false;
      this.render();
    }
  }

  /**
   * Builds the live accomplishment entry for the active world plus local saves in slots 1–3.
   *
   * @returns {{ live: Object, locals: Array<Object> }}
   */
  collectLocal() {
    const activeSlot = currentSlot();
    const live = extractAccomplishments(this.game, {
      userId: this.cloudState.userId,
      username: this.cloudState.account,
      slot: activeSlot,
      isSelf: true,
      isLive: true,
      source: this.cloudState.enabled ? 'cloud' : 'local',
    });
    const locals = [];
    for (let slot = 1; slot <= SLOTS; slot++) {
      if (slot === activeSlot) {
        locals.push(live);
        continue;
      }
      const saved = loadSave(slot);
      const parsed = extractSaveAccomplishments(saved, {
        slot,
        userId: this.cloudState.userId,
        username: this.cloudState.account,
        isSelf: true,
      });
      if (parsed) locals.push(parsed);
    }
    return { live, locals };
  }

  /**
   * Re-renders the entire World Leaderboard modal DOM cleanly from current state.
   *
   * How: Collects live/local entries, merges global cloud rows or builds deterministic World
   * Legends based on `this.scope`, ranks them for `this.category`, and mounts the header,
   * personal standing banner, controls, and active body pane.
   * Why: Keeps rendering declarative and predictable with zero stale DOM nodes.
   * Benefits:
   * - Automatically reflects newly earned accomplishments whenever opened or refreshed.
   *
   * @returns {void}
   */
  render() {
    if (!this.open) return;

    const { live, locals } = this.collectLocal();
    const hasCloud = this.cloudState.enabled && (this.cloudMode === 'rpc' || this.cloudMode === 'legacy');
    const globalEntries = mergeGlobalWithLocal({
      cloudRows: this.cloudRows,
      localEntries: locals,
      liveEntry: live,
      hasCloud,
    });
    const globalRanked = rankLeaderboardEntries(globalEntries, this.category);

    const legendEntries = [live, ...buildWorldLegends(this.game)];
    const legendRanked = rankLeaderboardEntries(legendEntries, this.category);

    const activeRanked = this.scope === 'legends' ? legendRanked : globalRanked;
    const milestones = evaluateMilestones(live);
    const earnedCount = milestones.filter((m) => m.earned).length;

    const card = el('div', 'lb-card');
    card.dataset.scope = this.scope;

    // ---- Header ----
    const head = el('header', 'lb-head');
    const titleGroup = el('div', 'lb-title-group');
    const crest = el('div', 'lb-crest');
    crest.innerHTML = TROPHY_SVG;
    const heading = el('h2', '', 'World Leaderboard');
    const pill = el('span', 'lb-source-pill');
    if (this.scope === 'legends') {
      pill.textContent = `World Legends · ${legendRanked.total}`;
      pill.dataset.tone = 'legend';
    } else if (this.loading || this.syncing) {
      pill.textContent = this.syncing ? 'Syncing…' : 'Loading…';
    } else if (this.cloudError) {
      pill.textContent = 'Cloud unreachable';
      pill.dataset.tone = 'warn';
    } else if (this.cloudMode === 'rpc') {
      pill.textContent = `Global Live · ${globalRanked.total} player${globalRanked.total === 1 ? '' : 's'}`;
      pill.dataset.tone = 'live';
    } else if (this.cloudMode === 'legacy') {
      pill.textContent = `Cloud Basic · ${globalRanked.total} player${globalRanked.total === 1 ? '' : 's'}`;
      pill.dataset.tone = 'live';
    } else {
      pill.textContent = `Local Worlds · ${globalRanked.total}`;
    }
    titleGroup.append(crest, heading, pill);

    const actions = el('div', 'lb-head-actions');
    const refreshBtn = el('button', 'lb-btn lb-sync', this.syncing ? 'Syncing…' : this.cloudState.enabled ? 'Sync & Refresh' : 'Refresh');
    refreshBtn.type = 'button';
    refreshBtn.disabled = this.loading || this.syncing;
    refreshBtn.addEventListener('click', () => this.syncAndRefresh());

    const closeBtn = el('button', 'lb-btn lb-close', 'Close (Esc)');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.addEventListener('click', () => this.hide());

    actions.append(refreshBtn, closeBtn);
    head.append(titleGroup, actions);
    card.append(head);

    // ---- Personal Standing Banner ----
    const banner = el('section', 'lb-banner');
    const bLeft = el('div', 'lb-banner-left');
    const orb = el('div', 'lb-rank-orb');
    const shownRank = this.scope === 'milestones' ? globalRanked.selfRank : activeRanked.selfRank;
    orb.append(el('small', '', this.scope === 'legends' ? 'World' : 'Rank'), el('b', '', shownRank ? `#${shownRank}` : '—'));

    const heroMeta = el('div', 'lb-hero-meta');
    const nameRow = el('div', 'lb-hero-name-row');
    nameRow.append(el('strong', '', live.characterName));
    const gPill = el('span', 'lb-guild-pill', `Rank ${live.guildRank}`);
    gPill.style.setProperty('--rank-color', RANK[live.guildRank]?.colour ?? '#a8a29a');
    nameRow.append(gPill);
    if (live.displayTitle) {
      const tTag = el('span', 'lb-tag', live.displayTitle);
      nameRow.append(tTag);
    }
    if (live.titanBound) {
      nameRow.append(el('span', 'lb-tag titan', 'Titan Binder'));
    }

    const clsLabel = live.characterClass && CLASSES[live.characterClass]?.name ? CLASSES[live.characterClass].name : 'Adventurer';
    const subParts = [
      `${clsLabel} · Lv ${formatNumber(live.level)}`,
      `Day ${formatNumber(live.day)}`,
      `${live.sealsTaken}/12 Seals`,
      `${live.keepersRestored}/12 Keepers`,
      `${formatNumber(live.dungeonsCleared)} Dungeons`,
    ];
    heroMeta.append(nameRow, el('div', 'lb-hero-sub', subParts.join(' · ')));
    bLeft.append(orb, heroMeta);

    const bRight = el('div', 'lb-banner-right');
    const scoreBox = el('div', 'lb-stat-box');
    scoreBox.append(el('small', '', 'Glory Score'), el('b', '', `${formatNumber(live.score)} pts`));
    const mileBox = el('div', 'lb-stat-box');
    mileBox.append(el('small', '', 'Accomplishments'), el('b', '', `${earnedCount} / ${ACCOMPLISHMENT_MILESTONES.length}`));
    // a phone shows a shorter label (see leaderboard.css)
    scoreBox.firstChild.dataset.short = 'Glory';
    mileBox.firstChild.dataset.short = 'Trophies';
    bRight.append(scoreBox, mileBox);

    banner.append(bLeft, bRight);
    card.append(banner);

    // ---- Scope Tabs + Category Filter Strip ----
    const controls = el('div', 'lb-controls');
    const scopes = el('nav', 'lb-scopes');
    scopes.setAttribute('aria-label', 'Leaderboard view');
    const scopeDefs = [
      ['global', 'Global Players', String(globalRanked.total)],
      ['legends', 'World Legends', String(legendRanked.total)],
      ['milestones', 'My Accomplishments', `${earnedCount}/${ACCOMPLISHMENT_MILESTONES.length}`],
    ];
    for (const [id, label, count] of scopeDefs) {
      const btn = el('button', 'lb-scope-btn' + (this.scope === id ? ' active' : ''));
      btn.type = 'button';
      btn.dataset.scope = id;
      btn.append(el('span', '', label), el('small', '', count));
      btn.addEventListener('click', () => {
        if (this.scope === id) return;
        this.scope = id;
        this.expandedId = null;
        this.render();
      });
      scopes.append(btn);
    }
    controls.append(scopes);

    if (this.scope !== 'milestones') {
      const cats = el('div', 'lb-categories');
      cats.setAttribute('role', 'tablist');
      cats.setAttribute('aria-label', 'Accomplishment category');
      for (const cat of ACCOMPLISHMENT_CATEGORIES) {
        const btn = el('button', 'lb-cat-btn' + (this.category === cat.id ? ' active' : ''), cat.label);
        btn.type = 'button';
        btn.dataset.category = cat.id;
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(this.category === cat.id));
        btn.addEventListener('click', () => {
          if (this.category === cat.id) return;
          this.category = cat.id;
          this.render();
          if (this.scope === 'global' && this.cloudState.enabled) this.refreshCloud();
        });
        cats.append(btn);
      }
      controls.append(cats);
    }
    card.append(controls);

    // ---- Main Body ----
    const body = el('div', 'lb-body');
    if (this.scope === 'milestones') {
      this.renderMilestones(body, milestones);
    } else {
      this.renderRankingList(body, activeRanked);
    }
    card.append(body);

    // Keep the place in the list when only a row opens or new rows arrive; a new view starts at the top.
    const viewKey = `${this.scope}|${this.category}|${this.milestoneFilter}`;
    const keep = viewKey === this.viewKey;
    const bodyTop = keep ? this.root.querySelector('.lb-body')?.scrollTop ?? 0 : 0;
    const catsLeft = this.root.querySelector('.lb-categories')?.scrollLeft ?? 0;
    this.viewKey = viewKey;

    this.root.replaceChildren(card);
    body.scrollTop = bodyTop;
    const cats = card.querySelector('.lb-categories');
    if (cats) {
      cats.scrollLeft = catsLeft;
      const on = cats.querySelector('.lb-cat-btn.active');
      if (on) {
        const left = on.offsetLeft - cats.offsetLeft;
        if (left < cats.scrollLeft) cats.scrollLeft = left - 8;
        else if (left + on.offsetWidth > cats.scrollLeft + cats.clientWidth) cats.scrollLeft = left + on.offsetWidth - cats.clientWidth + 8;
      }
    }
  }

  /**
   * Renders the ranked rows list (Global Players or World Legends) with expandable detail drawers.
   *
   * @param {HTMLElement} container - Target scrollable body container.
   * @param {{ category: Object, rows: Array<Object> }} ranked - Output from `rankLeaderboardEntries()`.
   * @returns {void}
   */
  renderRankingList(container, ranked) {
    if (this.scope === 'global') {
      if (this.cloudError) {
        container.append(el('p', 'lb-note warn', `Cloud fetch failed (${this.cloudError}). Showing your local worlds below.`));
      } else if (!this.cloudState.enabled) {
        container.append(el('p', 'lb-note', 'Showing your saved worlds on this device. Connect Supabase to rank against players across all worlds.'));
      } else if (this.cloudMode === 'legacy') {
        container.append(el('p', 'lb-note', 'Names are not set up yet. Run supabase/leaderboard.sql in Supabase to show account names and full stats.'));
      }
    } else {
      container.append(el('p', 'lb-note', 'Compare your hero against Oswin Lastlight and the top Mercenaries and Guild Enforcers of this world.'));
    }

    if (!ranked.rows.length) {
      container.append(el('div', 'lb-empty', 'No worlds ranked yet. Keep playing and save to appear on the board.'));
      return;
    }

    const list = el('div', 'lb-list');
    list.dataset.category = ranked.category?.id ?? this.category;
    for (const row of ranked.rows) {
      const topCls = row.rank <= 3 ? ` top-${row.rank}` : '';
      const selfCls = row.isSelf ? ' self' : '';
      const wrap = el('div', `lb-row-wrap${topCls}${selfCls}`);

      const btn = el('button', 'lb-row');
      btn.type = 'button';
      const isOpen = this.expandedId === row.id;
      btn.setAttribute('aria-expanded', String(isOpen));
      btn.addEventListener('click', () => {
        this.expandedId = isOpen ? null : row.id;
        this.render();
      });

      const pos = el('div', 'lb-pos', `#${row.rank}`);

      const who = el('div', 'lb-who');
      const whoTop = el('div', 'lb-who-top');
      whoTop.append(el('strong', '', row.characterName));
      if (row.isSelf) whoTop.append(el('span', 'lb-tag you', row.isLive ? 'You · Live' : 'You'));
      if (row.titanBound) whoTop.append(el('span', 'lb-tag titan', 'Titan Bound'));
      if (row.defeated) whoTop.append(el('span', 'lb-tag beaten', 'Defeated'));
      if (row.isGuest) whoTop.append(el('span', 'lb-tag', 'Guest'));

      const noWorld = row.hasWorld === false && !row.isLive;
      wrap.classList.toggle('no-world', noWorld);
      const subItems = [];
      if (row.username && row.username !== row.characterName) subItems.push(row.username);
      if (row.displayTitle) subItems.push(row.displayTitle);
      if (noWorld) subItems.push('No world yet');
      else subItems.push(`Lv ${formatNumber(row.level)}`, `Day ${formatNumber(row.day)}`);
      if (row.source === 'local' && !row.isLive) subItems.push(`Slot ${row.slot}`);
      const ago = timeAgo(row.updatedAt);
      if (row.source === 'cloud' && !row.isLive && ago) subItems.push(ago);
      who.append(whoTop, el('div', 'lb-who-sub', subItems.join(' · ')));

      const gPill = el('span', 'lb-guild-pill', `Rank ${row.guildRank}`);
      gPill.style.setProperty('--rank-color', RANK[row.guildRank]?.colour ?? '#a8a29a');

      const metric = el('div', 'lb-metric', row.metricText);

      const score = el('div', 'lb-score');
      score.append(el('b', '', formatNumber(row.score)), el('small', '', `${row.badges.length} trophy${row.badges.length === 1 ? '' : 's'}`.replace('trophys', 'trophies')));

      btn.append(pos, who, gPill, metric, score);
      wrap.append(btn);

      if (isOpen) {
        wrap.append(this.buildRowDetail(row));
      }
      list.append(wrap);
    }
    container.append(list);
  }

  /**
   * Builds the expanded accomplishment breakdown panel for a selected leaderboard row.
   *
   * @param {Object} row - Ranked leaderboard entry.
   * @returns {HTMLElement} Detail drawer element.
   */
  buildRowDetail(row) {
    const detail = el('div', 'lb-detail');
    const grid = el('div', 'lb-detail-grid');
    const stats = [
      ['Level', `Lv ${formatNumber(row.level)}`],
      ['Days Survived', formatNumber(row.day)],
      ['Guild Rank', row.guildRank],
      ['Twelve Seals', `${row.sealsTaken} / 12`],
      ['Keepers Restored', `${row.keepersRestored} / 12`],
      ['Unmade Titan', row.titanBound ? 'Bound ✓' : 'Unbound'],
      ['Dungeons Cleared', formatNumber(row.dungeonsCleared)],
      ['Fortresses Freed', formatNumber(row.fortressesLiberated)],
      ['Quests Completed', formatNumber(row.questsDone)],
      ['Monsters Slain', formatNumber(row.monstersSlain)],
      ['Bosses Defeated', formatNumber(row.bossesSlain)],
      ['Hunters Beaten', formatNumber(row.mercenariesBeaten)],
      ['Colosseum', `${row.colosseumRankName} (${formatNumber(row.colosseumWins)}W)`],
      ['Titles Unlocked', formatNumber(row.titlesUnlocked)],
      ['Regions Found', formatNumber(row.regionsDiscovered)],
      ['Built / Crafted', `${formatNumber(row.itemsBuilt)} / ${formatNumber(row.itemsCrafted)}`],
      ['Difficulty', difficultyName(row.difficulty ?? 'normal')],
    ];
    for (const [label, val] of stats) {
      const box = el('div', 'lb-detail-stat');
      box.append(el('small', '', label), el('b', '', val));
      grid.append(box);
    }
    detail.append(grid);

    if (row.badges?.length) {
      const strip = el('div', 'lb-badge-strip');
      for (const id of row.badges) {
        const def = MILESTONE_BY_ID[id];
        if (!def) continue;
        const chip = el('span', 'lb-badge-chip', `${def.icon} ${def.name}`);
        chip.style.setProperty('--tier-color', TITLE_RARITY[def.tier]?.color ?? '#f2c94c');
        strip.append(chip);
      }
      detail.append(strip);
    }

    return detail;
  }

  /**
   * Renders the "My Accomplishments" trophy grid with Earned / In Progress filter pills.
   *
   * @param {HTMLElement} container - Target scrollable body container.
   * @param {Array<Object>} milestones - Output from `evaluateMilestones(live)`.
   * @returns {void}
   */
  renderMilestones(container, milestones) {
    const earned = milestones.filter((m) => m.earned).length;
    const totalPts = milestones.reduce((s, m) => s + (m.earned ? m.points : 0), 0);
    const maxPts = milestones.reduce((s, m) => s + m.points, 0);

    const bar = el('div', 'lb-milestone-bar');
    const filters = el('div', 'lb-milestone-filters');
    for (const [id, label] of [['all', `All (${milestones.length})`], ['earned', `Earned (${earned})`], ['todo', `In Progress (${milestones.length - earned})`]]) {
      const btn = el('button', 'lb-cat-btn' + (this.milestoneFilter === id ? ' active' : ''), label);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        this.milestoneFilter = id;
        this.render();
      });
      filters.append(btn);
    }
    bar.append(filters, el('span', 'lb-source-pill', `${formatNumber(totalPts)} / ${formatNumber(maxPts)} Trophy Points`));
    container.append(bar);

    const shown = milestones.filter((m) => (
      this.milestoneFilter === 'earned' ? m.earned
        : this.milestoneFilter === 'todo' ? !m.earned
          : true
    ));

    if (!shown.length) {
      container.append(el('div', 'lb-empty', this.milestoneFilter === 'earned' ? 'No trophies earned yet. Finish Hesper’s prologue or restore a Keeper to earn your first.' : 'You earned every trophy in Emberglade!'));
      return;
    }

    const grid = el('div', 'lb-milestones');
    for (const m of shown) {
      const card = el('article', 'lb-milestone' + (m.earned ? ' earned' : ''));
      const tierInfo = TITLE_RARITY[m.tier] ?? TITLE_RARITY.common;
      card.style.setProperty('--tier-color', tierInfo.color);

      const mHead = el('div', 'lb-milestone-head');
      mHead.append(el('div', 'lb-milestone-icon', m.icon));
      const mTitle = el('div', 'lb-milestone-title');
      mTitle.append(el('strong', '', m.name), el('small', '', tierInfo.name));
      mHead.append(mTitle, el('span', 'lb-milestone-pts', `+${formatNumber(m.points)}`));

      const track = el('div', 'lb-prog-track');
      const fill = el('div', 'lb-prog-fill');
      fill.style.width = `${Math.round(m.pct * 100)}%`;
      track.append(fill);

      const foot = el('div', 'lb-prog-foot');
      foot.append(
        el('span', '', `${formatNumber(m.done)} / ${formatNumber(m.total)}`),
        el('b', '', m.earned ? 'Earned ✓' : `${Math.round(m.pct * 100)}%`),
      );

      card.append(mHead, el('p', '', m.description), track, foot);
      grid.append(card);
    }
    container.append(grid);
  }
}
