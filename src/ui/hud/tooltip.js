/**
 * Unified themed tooltip controller for HUD elements and 3D world creature/animal hover cards.
 *
 * How it works:
 * - DOM elements show a card when they carry `el.tip` (item/set/creature descriptor) or `data-tip`
 *   (plain text). Touch screens show the card above a resting finger after a short hold.
 * - When the mouse rests over open 3D world canvas (not over a HUD widget or open modal), an
 *   optional world hover provider registered via `setWorldHover(fn)` supplies live creature or
 *   animal cards, refreshed both on pointer movement and each animation frame via `refreshWorldTip()`.
 *
 * Why this exists:
 * Reusing the single `#tip` overlay prevents overlapping tooltips, keeps edge-flipping and cursor
 * offsets consistent across UI and 3D world inspection, and ensures DOM HUD controls always take
 * priority over 3D entities behind them.
 *
 * Benefits:
 * - Consistent Emberglade visual styling for both inventory items and world creatures/animals.
 * - Live health, status, and disposition updates even while the cursor sits stationary.
 * - Pure `renderTipHtml()` helper exported for deterministic unit testing under Node/Vitest.
 *
 * @module ui/tooltip
 */
import { badgeURL } from '../equipment/set-badges.js';

const MOUSE = (side) => `<svg class="mouse ${side}" viewBox="0 0 14 20" aria-hidden="true"><rect x="1" y="1" width="12" height="18" rx="6"/><path class="btn" d="M7 1.7A5.3 5.3 0 0 0 1.7 7v2H7z"/><path d="M7 1v8M1 9h12"/></svg>`;
export const MOUSE_LEFT = MOUSE('l'), MOUSE_RIGHT = MOUSE('r');

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Text with LMB and RMB drawn as little mice.
export const keyed = (text) => escape(text).replace(/\bLMB\b/g, MOUSE_LEFT).replace(/\bRMB\b/g, MOUSE_RIGHT);

let box = null, anchor = null, shown = '', x = 0, y = 0, down = false, hold = 0;
let hasPointer = false, worldHover = null, worldActive = false, lastTransform = '';
let touchPinned = null;
// A hotbar slot shows its card on touch only after a double tap: one tap only takes the item in hand.
const DOUBLE_TAP_MS = 350;
let lastSlotTap = { el: null, t: 0 };

/**
 * Renders a tooltip descriptor or plain string into sanitized HTML for `#tip`.
 *
 * @param {string|Object} tip - Plain text or structured tip card object.
 * @returns {string} HTML markup for the tooltip body.
 */
export function renderTipHtml(tip) {
  if (typeof tip === 'string') return `<p>${keyed(tip)}</p>`;
  const titleColor = tip.dangerous ? '' : tip.color;
  const title = `<b style="${titleColor ? 'color:' + escape(titleColor) : ''}">${escape(tip.name)}${tip.count > 1 ? ` <i>×${tip.count}</i>` : ''}</b>`;
  const kind = tip.kind ? `<small>${escape(tip.kind)}</small>` : '';
  const badge = tip.badge ? `<span class="tip-badge" style="color:${escape(tip.badge.color)};border-color:${escape(tip.badge.color)}">${escape(tip.badge.text)}</span>` : '';
  let out = '';
  if (tip.icon) {
    out += `<div class="tip-head"><img class="tip-icon${tip.pixel ? ' pixel' : ''}" src="${escape(tip.icon)}" alt=""><div><div class="tip-title">${title}${badge}</div>${kind}</div></div>`;
  } else if (badge) {
    out += `<div class="tip-title">${title}${badge}</div>${kind}`;
  } else {
    out += title + kind;
  }
  if (tip.stats?.length) out += '<dl>' + tip.stats.map(([k, v]) => `<div><dt>${escape(k)}</dt><dd>${escape(v)}</dd></div>`).join('') + '</dl>';
  if (tip.wear !== undefined) {
    const pct = Math.max(0, Math.min(100, Math.round(tip.wear * 100)));
    const bg = tip.wearColor ?? (tip.wear > 0.5 ? '#7ad04f' : tip.wear > 0.2 ? '#f2c94c' : '#e8505b');
    out += `<u><s style="width:${pct}%;background:${bg}"></s></u>`;
  }
  if (tip.traits?.length) {
    out += '<div class="tip-traits">' + tip.traits.map((t) => `<div class="tip-trait ${escape(t.tone ?? '')}"><span>${escape(t.label)}:</span> ${escape(t.text)}</div>`).join('') + '</div>';
  }
  if (tip.enh) out += `<em style="color:${tip.enh.color}">◆ ${escape(tip.enh.name)}<span>${escape(tip.enh.text)}</span></em>`;
  if (tip.set) {
    const setBadge = badgeURL(tip.set.id);
    out += `<em class="set-tip" style="color:${tip.set.colour}">${setBadge ? `<img src="${setBadge}" alt="">` : ''}${escape(tip.set.name)}${tip.set.lines.map((l) => `<span>${escape(l)}</span>`).join('')}</em>`;
  }
  if (tip.note) out += `<p>${keyed(tip.note)}</p>`;
  return out;
}

function hide() {
  anchor = null;
  touchPinned = null;
  worldActive = false;
  if (box) box.classList.remove('on');
}

// A card for something in the world rides this share of its height above the cursor or crosshair,
// beside what it describes rather than hanging below it toward the hotbar.
export const WORLD_LIFT = 0.45;

function place(finger = false, px = x, py = y, world = false) {
  const w = box.offsetWidth, h = box.offsetHeight;
  let left = px + 16, top = world ? py - h * WORLD_LIFT : py + 18;
  if (finger) {
    // above the finger, so the hand does not cover it
    left = Math.min(innerWidth - w - 8, px - w / 2);
    top = py - h - 34;
    if (top < 8) top = py + 40;
    const next = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
    if (next !== lastTransform) box.style.transform = lastTransform = next;
    return;
  }
  if (left + w > innerWidth - 8) left = px - w - 12; // flip to the other side of the cursor at an edge
  if (top + h > innerHeight - 8) top = world ? innerHeight - 8 - h : py - h - 12;
  const next = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
  if (next !== lastTransform) box.style.transform = lastTransform = next;
}

function showCard(tip, px, py, finger = false, isWorld = false) {
  const text = renderTipHtml(tip);
  if (text !== shown) box.innerHTML = shown = text;
  const rich = typeof tip === 'object' && !!(tip.icon || tip.traits || tip.badge);
  box.classList.toggle('tip-creature', rich);
  box.classList.toggle('tip-dangerous', tip.dangerous === true);
  worldActive = isWorld;
  box.classList.add('on');
  place(finger, px, py, isWorld);
}

/**
 * Registers the callback queried when the mouse hovers over the 3D world canvas instead of a
 * DOM tooltip target.
 *
 * @param {Function|null} provider - Function `({ x, y, down, hasPointer }) => ({ tip, x?, y? } | null)`.
 */
export function setWorldHover(provider) {
  worldHover = provider;
}

/**
 * Updates only the 3D world hover tooltip (called per animation frame so moving creatures and
 * changing health bars stay live without interfering with DOM element tooltips).
 */
export function refreshWorldTip() {
  if (!box || !worldHover) return;
  if (!down && hasPointer) {
    const el = document.elementFromPoint(x, y)?.closest?.('.slot, [data-tip], .has-tip');
    if (el && (el.tip ?? el.dataset.tip)) return;
  }
  const world = worldHover({ x, y, down, hasPointer });
  if (world?.tip) {
    anchor = null;
    showCard(world.tip, world.x ?? x, world.y ?? y, false, true);
  } else if (worldActive) {
    hide();
  }
}

// Looks again at what is under the mouse. Call after redrawing a panel, since the element the tip
// belonged to may be gone.
export function refreshTip() {
  if (!box) return;
  const el = !down && hasPointer ? document.elementFromPoint(x, y)?.closest?.('.slot, [data-tip], .has-tip') : null;
  const tip = el && (el.tip ?? el.dataset.tip);
  if (tip) {
    anchor = el;
    showCard(tip, x, y, false, false);
    return;
  }
  const world = worldHover?.({ x, y, down, hasPointer });
  if (world?.tip) {
    anchor = null;
    showCard(world.tip, world.x ?? x, world.y ?? y, false, true);
    return;
  }
  hide();
}

/**
 * Initializes global pointer listeners for desktop hover, touch long-press, and mobile hotbar double-tap-to-inspect.
 *
 * How: Attaches capture-phase pointer, keyboard, wheel, and blur listeners to manage the single `#tip`
 * overlay. On touch devices, a double tap (two taps within DOUBLE_TAP_MS, no drag of 10px or more) on a
 * slot inside `#hotbar` pins the item's detail card above the slot. One tap only selects the slot, and a
 * hold on a hotbar slot shows nothing. A `[data-tap-tip]` element pins its card on one tap. A tap on the
 * pinned slot or anywhere else closes the card. Dragging cancels the tooltip so slot-swapping stays unobstructed.
 * Why: The player taps the hotbar all the time to change what is in hand. A card on every tap covered
 * the game, so the card waits for a double tap.
 * Benefits:
 * - Item details on demand, without a card on every change of item.
 * - Clean toggle-off on re-tap of the same slot or tap outside, and preserves long-press elsewhere.
 */
export function startTooltips() {
  if (box || typeof document === 'undefined') return;
  box = document.createElement('div');
  box.id = 'tip';
  document.body.append(box);
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    hasPointer = true;
    x = e.clientX;
    y = e.clientY;
    refreshTip();
  }, true);
  // while a button is held something is being dragged or clicked: the tip gets out of the way
  addEventListener('pointerdown', (e) => {
    down = true;
    if (e.pointerType === 'mouse') {
      hasPointer = true;
      x = e.clientX;
      y = e.clientY;
    } else {
      hasPointer = false;
    }
    const el = e.target?.closest?.('.slot, [data-tip], .has-tip');
    const wasPinned = e.pointerType === 'touch' && !!el && touchPinned === el && box.classList.contains('on');
    if (!worldActive || e.pointerType !== 'mouse' || e.button !== 0 || el) hide();
    clearTimeout(hold);
    if (e.pointerType !== 'touch') return;
    // a finger resting on something with a tip: show it after a moment, unless the finger moves off (a drag);
    // tapping a hotbar slot without dragging pins its details card until tapped again or dismissed elsewhere
    const tip = el && (el.tip ?? el.dataset?.tip);
    if (!tip) return;
    const inHotbar = !!el.closest?.('#hotbar');
    const isHotbarTap = inHotbar || el.dataset?.tapTip !== undefined;
    const sx = e.clientX, sy = e.clientY;
    let dragMoved = false;
    const moved = (m) => {
      if (m.pointerId !== e.pointerId) return;
      if (Math.hypot(m.clientX - sx, m.clientY - sy) > 10) {
        dragMoved = true;
        cancel();
      }
    };
    const cleanup = () => {
      clearTimeout(hold);
      removeEventListener('pointermove', moved, true);
      removeEventListener('pointerup', up, true);
      removeEventListener('pointercancel', cancel, true);
    };
    const cancel = () => {
      cleanup();
      hide();
    };
    const up = (u) => {
      if (u.pointerId !== e.pointerId) return;
      cleanup();
      // a hotbar slot needs a second tap on it, soon after the first, before its card shows
      let second = true;
      if (inHotbar && !dragMoved) {
        const now = performance.now();
        second = lastSlotTap.el === el && now - lastSlotTap.t <= DOUBLE_TAP_MS;
        lastSlotTap = second ? { el: null, t: 0 } : { el, t: now };
      }
      if (!dragMoved && isHotbarTap && !wasPinned && second) {
        const rect = el.getBoundingClientRect?.();
        const px = rect && rect.width ? rect.left + rect.width / 2 : sx;
        const py = rect && rect.height ? rect.top : sy;
        anchor = el;
        touchPinned = el;
        x = px;
        y = py;
        showCard(tip, px, py, true, false);
        return;
      }
      if (touchPinned !== el) hide();
    };
    addEventListener('pointermove', moved, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', cancel, true);
    if (inHotbar) return; // a hold on a hotbar slot starts a drag to swap: it shows no card
    hold = setTimeout(() => {
      if (dragMoved) return;
      x = sx;
      y = sy;
      showCard(tip, sx, sy, true, false);
    }, 420);
  }, true);
  addEventListener('pointerup', (e) => {
    down = false;
    if (e.pointerType === 'mouse') {
      hasPointer = true;
      x = e.clientX;
      y = e.clientY;
      refreshTip();
    } else if (!touchPinned) hide();
  }, true);
  addEventListener('pointercancel', () => { down = false; hide(); }, true);
  addEventListener('keydown', () => { if (!worldActive) hide(); }, true);
  addEventListener('wheel', () => { if (!worldActive) hide(); }, true);
  addEventListener('blur', () => { hasPointer = false; hide(); });
  document.addEventListener('mouseleave', () => { hasPointer = false; hide(); });
}
