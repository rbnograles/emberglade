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

/**
 * Touch drag-and-drop helper for moving or swapping items between `.slot` elements.
 *
 * How: Listens for touch `pointerdown` on non-empty slots, waits for a >= 10px finger movement
 * threshold before entering drag mode (so plain taps pass through untouched), renders a floating
 * `.drag-ghost` clone following the finger, and resolves the drop target via `document.elementFromPoint`
 * on `pointerup` to invoke `onDrop(targetSlot)`.
 * Why: Mobile browsers lack HTML5 drag-and-drop and need a clear slop threshold so tapping an item
 * to inspect or select it never accidentally triggers a slot swap.
 * Benefits:
 * - Separates tap-to-inspect/select from drag-to-move cleanly using pointer events and `touchAction: none`.
 * - Resets cached ghost state on drag end so swapped slots never display stale item icons on later drags.
 * - Leaves mouse interactions completely unaffected.
 *
 * @param {HTMLElement} el - Source `.slot` element to make touch-draggable.
 * @param {(target: HTMLElement) => void} onDrop - Callback invoked with the target `.slot` when dropped.
 */
export function touchDrag(el, onDrop) {
  el.style.touchAction = 'none'; // or the browser would take the drag for a scroll
  el.dataset.dragId = String(nextId++);
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !el.firstChild) return; // nothing in the slot to drag
    const sx = e.clientX, sy = e.clientY;
    let moved = false;
    const move = (m) => {
      if (m.pointerId !== e.pointerId) return;
      if (!moved && Math.hypot(m.clientX - sx, m.clientY - sy) < 10) return;
      moved = true;
      el.classList.add('dragging');
      showGhost(el, m.clientX, m.clientY);
    };
    const end = (u) => {
      if (u.pointerId !== e.pointerId) return;
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      el.classList.remove('dragging');
      if (ghost) {
        ghost.style.display = 'none';
        ghost.dataset.from = '';
      }
      if (!moved || u.type === 'pointercancel') return;
      const target = document.elementFromPoint(u.clientX, u.clientY)?.closest('.slot');
      if (target && target !== el) onDrop(target);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  });
}
