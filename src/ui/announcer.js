/**
 * Assassin's Creed Odyssey-style UI Console Announcement Banner & Persistent Zone Strip Renderer.
 *
 * How: Manages two HUD layers (`#console-announce` and `#zone-strip`):
 *   1. `ConsoleAnnouncer.push(payload)` accepts structured announcement payloads emitted by
 *      `game/announcements.js`, manages a priority queue with smart deduplication (`id` /
 *      `replaceGroup`) and high-priority victory preemption, renders an ornate SVG crest emblem,
 *      animated filigree divider rules, tracked uppercase eyebrow, sculpted hero title, subtitle,
 *      and reward/danger chips, and plays the associated synthesized Web Audio sting.
 *   2. `ConsoleAnnouncer.setZone(zone)` drives the slim persistent AC Odyssey area status strip
 *      beneath the compass while the player remains inside a Restricted Fortress, Great Creature
 *      Territory, Sacred Seal Site, or the Sanctuary Ward of Velaris.
 * Why: Elevates major victories (Legendary+ creatures, Mercenaries, Guild Enforcers, Keepers) and
 * dramatic location entries (new regions, Restricted Fortresses, boss lairs, Velaris Sanctuary)
 * into a cohesive AAA console HUD experience without cluttering combat or blocking pointer input.
 * Benefits:
 * - Never stacks overlapping popups; queues and replaces stale transitions automatically.
 * - Injectable DOM & timer hooks make queue priority, preemption, and zone strip logic 100%
 *   unit-testable in Vitest without a browser.
 *
 * @module ui/announcer
 */

/** Maximum pending queued announcements beyond the currently visible banner. */
export const MAX_QUEUE = 4;

/** Exit transition duration in milliseconds before presenting the next queued banner. */
export const EXIT_MS = 420;

/** Preemption fade duration when a high-priority victory interrupts a low-priority zone banner. */
export const PREEMPT_MS = 220;

/** Priority threshold at which a victory announcement may cleanly preempt a routine zone banner. */
export const PREEMPT_THRESHOLD = 94;

// Match the landscape phone breakpoint in hud.css and announcer.css.
export const PHONE_HUD_QUERY = '(pointer: coarse) and (max-height: 560px) and (orientation: landscape)';

/**
 * Crisp inline SVG emblems keyed by announcement emblem identifier.
 * Each SVG renders cleanly in `currentColor` so every theme palette tints the crest automatically.
 */
export const EMBLEMS = Object.freeze({
  spartan_helm:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2c-3.8 0-6.8 2.2-7.6 5.6L3 10.5l1.6.9.8-1.4v3.4c0 3.7 2.2 6.8 5.2 8.2V14l-2.6-1.4v-2.2l4 1.6 4-1.6v2.2L13.4 14v7.6c3-1.4 5.2-4.5 5.2-8.2V10l.8 1.4 1.6-.9-1.4-2.9C18.8 4.2 15.8 2 12 2zm0 2.1c2.2 0 4.1 1.1 5 2.9H7c.9-1.8 2.8-2.9 5-2.9z"/></svg>',
  guild_crest:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 2.5l8 3.2v5.8c0 5.1-3.3 8.9-8 10.5-4.7-1.6-8-5.4-8-10.5V5.7l8-3.2z" fill="currentColor" fill-opacity="0.18"/><path d="M12 6.8l1.3 3.2 3.4.3-2.6 2.2.8 3.3L12 14l-2.9 1.8.8-3.3-2.6-2.2 3.4-.3L12 6.8z" fill="currentColor" stroke="none"/></svg>',
  laurel_beast:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 19.5C3.5 16.5 3 11 5.5 6.5M17.5 19.5c3-3 3.5-8.5 1-13"/><path d="M4.5 11.5l2.2.7M4.8 15l2.1.2M19.5 11.5l-2.2.7M19.2 15l-2.1.2"/><path d="M9 9.5l3-4.5 3 4.5-3 7.5-3-7.5z" fill="currentColor" fill-opacity="0.28"/><circle cx="12" cy="10.2" r="1.4" fill="currentColor" stroke="none"/></svg>',
  seal_crown:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3.5 16.5L5.5 7.5l4 4 2.5-6 2.5 6 4-4 2 9h-17z" fill="currentColor" fill-opacity="0.22"/><path d="M5 19.5h14" stroke-linecap="round"/><circle cx="12" cy="4" r="1.2" fill="currentColor" stroke="none"/></svg>',
  skull_laurel:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12.5a6 6 0 1112 0c0 2.4-1.2 4.1-2.5 5v2H8.5v-2C7.2 16.6 6 14.9 6 12.5z" fill="currentColor" fill-opacity="0.2"/><circle cx="9.8" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="14.2" cy="12" r="1.3" fill="currentColor" stroke="none"/><path d="M10.5 19.5v-2M13.5 19.5v-2M5 6.5L7.5 8M19 6.5L16.5 8"/></svg>',
  titan_crest:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2" fill="currentColor" fill-opacity="0.28"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M19.1 4.9l-2.8 2.8M7.7 16.3l-2.8 2.8"/></svg>',
  fortress:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 20V8h3v3h2.5V8h5v3H17V8h3v12H4z" fill="currentColor" fill-opacity="0.22"/><path d="M9.5 20v-4.5a2.5 2.5 0 015 0V20" /><path d="M4 8V5h2.5v3M10.75 8V5h2.5v3M17.5 8V5H20v3"/></svg>',
  fortress_alert:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 20V9h3v2.5h2.5V9h5v2.5H17V9h3v11H4z" fill="currentColor" fill-opacity="0.24"/><path d="M12 2.5l2.5 3.5-2.5 2-2.5-2L12 2.5z" fill="currentColor" stroke="none"/><path d="M9.5 20v-4a2.5 2.5 0 015 0v4"/></svg>',
  beast_lair:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5" stroke-dasharray="3 2.5"/><path d="M8.2 8.2l3.8 7.6 3.8-7.6-3.8 2.2-3.8-2.2z" fill="currentColor" fill-opacity="0.3"/></svg>',
  compass:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5" stroke-opacity="0.6"/><path d="M12 2.8l2.2 7 7 2.2-7 2.2-2.2 7-2.2-7-7-2.2 7-2.2 2.2-7z" fill="currentColor" fill-opacity="0.28"/></svg>',
  sanctuary:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v17M7 20h10M5.5 7.5h13"/><path d="M5.5 7.5L3.5 13h4l-2-5.5zM18.5 7.5L16.5 13h4l-2-5.5z" fill="currentColor" fill-opacity="0.24"/></svg>',
  settlement:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3.5 11.5L12 4.5l8.5 7V20h-17v-8.5z" fill="currentColor" fill-opacity="0.22"/><path d="M9.5 20v-5.5h5V20"/></svg>',
  landmark:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l6.5 9L12 21l-6.5-9L12 3z" fill="currentColor" fill-opacity="0.22"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/></svg>',
});

/**
 * Controller for the Assassin's Creed Odyssey-style Console Announcement Banner (`#console-announce`)
 * and Persistent Zone Status Strip (`#zone-strip`).
 *
 * How: Maintains a priority-sorted `queue`, `active` banner state, and transition timers (`holdTimer`,
 * `exitTimer`). When `push(payload)` is called, deduplicates queued banners, optionally preempts
 * low-priority banners for heroic victories, renders structured DOM nodes into `#console-announce`,
 * and triggers the payload's audio sting via `playSfx`. `setZone(zone)` independently toggles and
 * styles `#zone-strip` so players retain constant awareness while inside Restricted Fortresses,
 * Great Creature Territories, or the Sanctuary Ward of Velaris.
 * Why: Keeps cinematic HUD choreography smooth, readable, and decoupled from simulation logic.
 * Benefits:
 * - Zero overlapping text or visual jarring when defeating a boss while crossing a zone border.
 * - Injectable `setTimer` / `clearTimer` and DOM elements allow full deterministic unit testing.
 */
export class ConsoleAnnouncer {
  /**
   * Creates a `ConsoleAnnouncer` bound to HUD container elements.
   *
   * @param {Object} [opts={}] - Configuration and dependency injection options.
   * @param {HTMLElement|null} [opts.bannerEl] - Target `#console-announce` element.
   * @param {HTMLElement|null} [opts.zoneEl] - Target `#zone-strip` element.
   * @param {(name: string) => void} [opts.playSfx] - Callback to trigger synthesized SFX by name.
   * @param {(fn: Function, ms: number) => any} [opts.setTimer] - Custom timeout scheduler for testing.
   * @param {(id: any) => void} [opts.clearTimer] - Custom timeout canceller for testing.
   */
  constructor({
    bannerEl = typeof document !== 'undefined' ? document.getElementById('console-announce') : null,
    zoneEl = typeof document !== 'undefined' ? document.getElementById('zone-strip') : null,
    playSfx = () => {},
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (id) => clearTimeout(id),
  } = {}) {
    this.bannerEl = bannerEl;
    this.zoneEl = zoneEl;
    this.playSfx = playSfx;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.queue = [];
    this.active = null;
    this.exiting = false;
    this.holdTimer = null;
    this.exitTimer = null;
    this.zone = null;
    this.bossFight = false;
  }

  /**
   * How: Filters exploration banners by viewport and boss fight state.
   * Why: The phone HUD has limited room around a fight.
   * Benefits: First discoveries and combat rewards keep their own timing.
   * @param {Object} item - Announcement payload.
   * @returns {boolean} Whether the banner should appear.
   */
  allows(item) {
    if (!globalThis.matchMedia?.(PHONE_HUD_QUERY).matches) return true;
    if (item.kind === 'territory') return false;
    if (item.kind === 'region') return !this.bossFight && item.theme === 'discover';
    return item.kind !== 'boss_discovery' || !this.bossFight;
  }

  /**
   * How: Drops pending exploration banners and dismisses any active one as the fight starts.
   * Why: Queued arrivals can otherwise appear mid-fight or after leaving the area.
   * Benefits: Unrelated announcements, including victory banners, stay in the queue.
   * @param {boolean} active - Whether the phone is showing a boss health bar.
   * @returns {void}
   */
  setBossFight(active) {
    if (this.bossFight === active) return;
    this.bossFight = active;
    if (!active) return;
    this.queue = this.queue.filter((item) => this.allows(item));
    if (this.active && !this.allows(this.active)) this.advance();
  }

  /**
   * Enqueues or immediately displays an AC Odyssey-style console announcement.
   *
   * How: Deduplicates matching `id` or `replaceGroup` entries already waiting in `this.queue`,
   * preempts a currently active lower-priority banner when a high-priority victory (`>= 94`)
   * arrives, otherwise inserts sorted by descending priority and caps the queue at `MAX_QUEUE`.
   * Why: Guarantees major victories feel instantaneous while rapid region-hopping stays crisp.
   * Benefits:
   * - Never floods the screen with a backlog of stale region names.
   *
   * @param {Object|null} payload - Announcement payload from `game/announcements.js`.
   * @returns {boolean} True if accepted for display or queued.
   */
  push(payload) {
    if (!payload || !payload.title || !this.allows(payload)) return false;
    const item = {
      priority: 50,
      duration: 4200,
      theme: 'region',
      emblem: 'compass',
      eyebrow: '',
      subtitle: '',
      chips: [],
      shimmer: false,
      ...payload,
    };

    // Deduplicate against currently visible identical banner
    if (this.active && !this.exiting && this.active.id && this.active.id === item.id) {
      return false;
    }

    // Replace stale pending item in the same group (e.g., rapid biome crossing) or identical ID
    this.queue = this.queue.filter((q) => {
      if (item.id && q.id === item.id) return false;
      if (item.replaceGroup && q.replaceGroup === item.replaceGroup) return false;
      return true;
    });

    if (!this.active) {
      this.show(item);
      return true;
    }

    // Insert sorted by descending priority (preserving FIFO order for ties)
    let idx = this.queue.findIndex((q) => q.priority < item.priority);
    if (idx < 0) this.queue.push(item);
    else this.queue.splice(idx, 0, item);
    if (this.queue.length > MAX_QUEUE) this.queue.length = MAX_QUEUE;

    // Preempt low-priority zone/region banner immediately when a major victory arrives
    if (
      !this.exiting &&
      ((item.priority >= PREEMPT_THRESHOLD && this.active.priority < PREEMPT_THRESHOLD) ||
        (item.kind === 'boss_discovery' && this.active.kind === 'region'))
    ) {
      this.beginExit(PREEMPT_MS);
    }
    return true;
  }

  /**
   * How: Renders the banner, plays its sting, and schedules the hold and fade.
   * Why: Camp arrivals need less screen time on touch devices.
   * Benefits: Keeps the play area clear while preserving desktop timing.
   *
   * @param {Object} item - Normalized announcement item.
   * @returns {void}
   */
  show(item) {
    this.clearTimers();
    this.active = item;
    this.exiting = false;
    const touchCamp = item.kind === 'camp' && globalThis.matchMedia?.('(pointer: coarse)').matches;
    if (item.sfx) this.playSfx(item.sfx);

    const el = this.bannerEl;
    if (el) {
      el.hidden = false;
      el.dataset.theme = item.theme || 'region';
      el.dataset.kind = item.kind || '';
      el.classList.remove('on', 'out', 'shimmer');
      if (item.shimmer) el.classList.add('shimmer');
      this.renderBannerDom(el, item);
      // Trigger reflow so CSS animations restart cleanly on consecutive banners
      void el.offsetWidth;
      el.classList.add('on');
    }

    const hold = touchCamp ? 1800 : Math.max(1200, item.duration || 4200);
    this.holdTimer = this.setTimer(() => this.beginExit(touchCamp ? 180 : EXIT_MS), hold);
  }

  /**
   * Populates the internal DOM structure of `#console-announce` safely using `textContent` for
   * all dynamic copy and whitelisted static SVGs for the emblem.
   *
   * @param {HTMLElement} el - Root banner element.
   * @param {Object} item - Announcement item.
   */
  renderBannerDom(el, item) {
    if (typeof document === 'undefined' || typeof el.replaceChildren !== 'function') return;
    const shimmer = document.createElement('div');
    shimmer.className = 'ca-shimmer';

    const ornament = document.createElement('div');
    ornament.className = 'ca-ornament';
    const leftRule = document.createElement('span');
    leftRule.className = 'ca-rule left';
    const emblem = document.createElement('span');
    emblem.className = 'ca-emblem';
    emblem.innerHTML = EMBLEMS[item.emblem] ?? EMBLEMS.compass;
    const rightRule = document.createElement('span');
    rightRule.className = 'ca-rule right';
    ornament.append(leftRule, emblem, rightRule);

    const eyebrow = document.createElement('div');
    eyebrow.className = 'ca-eyebrow';
    eyebrow.textContent = item.eyebrow || '';

    const title = document.createElement('div');
    title.className = 'ca-title';
    title.textContent = item.title || '';

    const footRule = document.createElement('span');
    footRule.className = 'ca-foot-rule';

    const subtitle = document.createElement('div');
    subtitle.className = 'ca-subtitle';
    subtitle.textContent = item.subtitle || '';

    const chips = document.createElement('div');
    chips.className = 'ca-chips';
    for (const text of item.chips ?? []) {
      if (!text) continue;
      const chip = document.createElement('span');
      chip.className = 'ca-chip';
      chip.textContent = text;
      chips.append(chip);
    }

    el.replaceChildren(shimmer, ornament, eyebrow, title, footRule, subtitle, chips);
  }

  /**
   * Starts the fade-out exit phase for the active banner and advances to the next queued item.
   *
   * @param {number} [exitDuration=EXIT_MS] - Fade-out duration in milliseconds.
   */
  beginExit(exitDuration = EXIT_MS) {
    if (!this.active || this.exiting) return;
    this.clearTimers();
    this.exiting = true;
    const el = this.bannerEl;
    if (el) {
      el.classList.remove('on');
      el.classList.add('out');
    }
    this.exitTimer = this.setTimer(() => this.advance(), exitDuration);
  }

  /**
   * How: Cancels the current hold or fade and shows the next eligible banner.
   * Why: Both natural expiry and combat can dismiss an active banner.
   * Benefits: No stale timer can interrupt the next banner.
   * @returns {void}
   */
  advance() {
    this.clearTimers();
    this.active = null;
    this.exiting = false;
    const next = this.queue.shift();
    if (next) this.show(next);
    else if (this.bannerEl) {
      this.bannerEl.classList.remove('on', 'out', 'shimmer');
      this.bannerEl.hidden = true;
    }
  }

  /**
   * Updates the persistent AC Odyssey area status strip (`#zone-strip`) beneath the compass.
   *
   * How: When `zone` is non-null (`{ tone, emblem, label, detail }`), unhides `#zone-strip`,
   * applies `data-tone`, populates its emblem/label/detail, and fades it in. When `null`, smoothly
   * clears and hides the strip.
   * Why: Mirrors AC Odyssey's persistent crimson "RESTRICTED AREA" header that stays on screen
   * for as long as you remain inside a fortress, boss territory, or sanctuary ward.
   * Benefits:
   * - Instant, non-intrusive awareness of active fortress hostility or sanctuary protection.
   *
   * @param {{ key: string, tone: string, emblem: string, label: string, detail: string }|null} zone
   */
  setZone(zone) {
    this.zone = zone || null;
    const el = this.zoneEl;
    if (!el) return;
    if (!zone) {
      el.classList.remove('on');
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.dataset.kind = zone.key?.split(':')[0] ?? '';
    el.dataset.tone = zone.tone || 'fortress';
    if (typeof document !== 'undefined' && typeof el.replaceChildren === 'function') {
      const icon = document.createElement('span');
      icon.className = 'zs-icon';
      icon.innerHTML = EMBLEMS[zone.emblem] ?? EMBLEMS.fortress;
      const label = document.createElement('span');
      label.className = 'zs-label';
      label.textContent = zone.label || '';
      const sep = document.createElement('span');
      sep.className = 'zs-sep';
      const detail = document.createElement('span');
      detail.className = 'zs-detail';
      detail.textContent = zone.detail || '';
      el.replaceChildren(icon, label, sep, detail);
    }
    el.classList.add('on');
  }

  /**
   * Clears pending timers without touching DOM state.
   */
  clearTimers() {
    if (this.holdTimer !== null) {
      this.clearTimer(this.holdTimer);
      this.holdTimer = null;
    }
    if (this.exitTimer !== null) {
      this.clearTimer(this.exitTimer);
      this.exitTimer = null;
    }
  }

  /**
   * Immediately dismisses any active banner and empties the announcement queue.
   */
  clear() {
    this.clearTimers();
    this.queue = [];
    this.active = null;
    this.exiting = false;
    if (this.bannerEl) {
      this.bannerEl.classList.remove('on', 'out', 'shimmer');
      this.bannerEl.hidden = true;
    }
  }
}
