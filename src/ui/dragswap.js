// Lets a finger drag one item slot onto another. A copy of the slot follows the finger; lifting it
// over a different slot calls onDrop(thatSlotElement). A plain tap is left alone, so tapping still
// does whatever it did before. Mouse users are untouched: this only answers touch.
let ghost = null;

function showGhost(from, x, y) {
  if (!ghost) {
    ghost = document.createElement('div');
    ghost.className = 'slot drag-ghost';
    document.body.append(ghost);
  }
  if (ghost.dataset.from !== from.dataset.dragId) {
    ghost.dataset.from = from.dataset.dragId;
    ghost.replaceChildren(...[...from.children].map((c) => c.cloneNode(true)));
  }
  ghost.style.display = '';
  ghost.style.left = x + 'px';
  ghost.style.top = y + 'px';
}

let nextId = 1;
let activeTouch = null;
let touchMoveTarget = null;

/**
 * Registers a single module-level non-passive `touchmove` listener before any touch begins.
 *
 * How: Attaches one `{ passive: false }` `touchmove` listener on `window` that calls
 * `preventDefault()` only while `activeTouch?.armed` is true.
 * Why: Blink and WebKit ignore `{ passive: false }` `touchmove` listeners added dynamically
 * inside `pointerdown` (after `touchstart`), causing vertical drags on scrollable bag slots to
 * be hijacked by native scrolling and aborted with `pointercancel`.
 * Benefits:
 * - Immediate vertical swipes scroll `.inv-scroll` natively with full momentum.
 * - Armed drags (after 150ms hold or horizontal drag) reliably block scrolling in all directions
 *   so items can be dragged straight down to the pinned 9-slot hotbar or up to Discard.
 */
function ensureTouchMoveLock() {
  if (typeof addEventListener !== 'function' || touchMoveTarget === addEventListener) return;
  touchMoveTarget = addEventListener;
  addEventListener('touchmove', (tm) => {
    if (activeTouch?.armed && tm.cancelable !== false) tm.preventDefault();
  }, { passive: false });
}

/**
 * Touch drag-and-drop helper for moving or swapping items between `.slot` elements.
 *
 * How:
 * - For non-scrollable bars (`scrollable: false`, default — e.g. the HUD hotbar and pinned
 *   inventory hotbar row), sets `touchAction: 'none'` and enters drag mode after a >= 10px finger
 *   movement threshold so plain taps pass through untouched.
 * - For slots inside scrollable containers (`scrollable: true`, e.g. bag storage and chest grids),
 *   sets `touchAction: 'pan-y'` and pre-registers a global non-passive `touchmove` lock:
 *   - An immediate vertical swipe (`|dy| >= |dx| * 1.15` before `holdMs`) cancels the drag so
 *     native scrolling runs smoothly anywhere on the bag grid.
 *   - An immediate horizontal drag (`|dx| > |dy| * 1.15`) OR holding steady for `holdMs` (default
 *     150ms) arms drag mode, lifts `.drag-ghost`, and prevents scrolling via the pre-registered
 *     `touchmove` listener so the item can be dragged anywhere (including to the pinned hotbar or
 *     discard slot).
 * Why: Mobile browsers block native scrolling on elements with `touch-action: none`, while
 * dynamically-added `touchmove` listeners are too late to prevent compositor scroll-hijack.
 * Benefits:
 * - Effortless 60fps native touch scrolling anywhere on the bag grid, including on filled or empty slots.
 * - Reliable bag-to-bag, bag-to-hotbar, and bag-to-discard touch dragging without `pointercancel`.
 * - Preserves instant drag on non-scrollable hotbars and leaves mouse interactions completely unaffected.
 *
 * @param {HTMLElement} el - Source `.slot` element to make touch-draggable.
 * @param {(target: HTMLElement) => void} onDrop - Callback invoked with the target `.slot` when dropped.
 * @param {Object} [options] - Optional gesture configuration.
 * @param {boolean} [options.scrollable=false] - Whether `el` lives inside a vertically scrollable container.
 * @param {number} [options.holdMs=150] - Hold duration in ms required to arm vertical drag when `scrollable` is true.
 */
export function touchDrag(el, onDrop, { scrollable = false, holdMs = 150 } = {}) {
  if (scrollable) ensureTouchMoveLock();
  const delay = scrollable ? holdMs : 0;
  el.style.touchAction = scrollable ? 'pan-y' : 'none';
  el.dataset.dragId = String(nextId++);
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !el.firstChild) return; // nothing in the slot to drag
    const sx = e.clientX, sy = e.clientY;
    const state = { armed: delay === 0, moved: false };
    activeTouch = state;
    let timer = 0;
    let hovered = null;

    const setHover = (next) => {
      if (hovered === next) return;
      if (hovered) hovered.classList.remove('drag-over');
      hovered = next && next !== el ? next : null;
      if (hovered) hovered.classList.add('drag-over');
    };

    const arm = (x = sx, y = sy) => {
      state.armed = true;
      state.moved = true;
      el.classList.add('dragging');
      showGhost(el, x, y);
    };

    const move = (m) => {
      if (m.pointerId !== e.pointerId) return;
      const dx = m.clientX - sx, dy = m.clientY - sy;
      const dist = Math.hypot(dx, dy);
      if (!state.armed) {
        if (dist < 10) return;
        if (timer) {
          clearTimeout(timer);
          timer = 0;
        }
        // Predominantly horizontal movement starts dragging right away; vertical swipe scrolls natively.
        if (Math.abs(dx) > Math.abs(dy) * 1.15) {
          arm(m.clientX, m.clientY);
          setHover(document.elementFromPoint(m.clientX, m.clientY)?.closest('.slot'));
        } else {
          cleanup();
        }
        return;
      }
      if (!state.moved && dist < 10) return;
      state.moved = true;
      el.classList.add('dragging');
      showGhost(el, m.clientX, m.clientY);
      setHover(document.elementFromPoint(m.clientX, m.clientY)?.closest('.slot'));
    };

    const cleanup = () => {
      if (timer) {
        clearTimeout(timer);
        timer = 0;
      }
      if (activeTouch === state) activeTouch = null;
      setHover(null);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      el.classList.remove('dragging');
      if (ghost) {
        ghost.style.display = 'none';
        ghost.dataset.from = '';
      }
    };

    const end = (u) => {
      if (u.pointerId !== e.pointerId) return;
      const shouldDrop = state.armed && state.moved && u.type !== 'pointercancel';
      cleanup();
      if (!shouldDrop) return;
      const target = document.elementFromPoint(u.clientX, u.clientY)?.closest('.slot');
      if (target && target !== el) onDrop(target);
    };

    if (delay > 0) timer = setTimeout(() => arm(sx, sy), delay);
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  });
}
