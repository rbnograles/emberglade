// canLock: whether the pointer may be captured now. Not on a touch screen: a captured pointer stops
// reporting where a finger is, and the drag that turns a first-person view would go dead.
export function createViewMode({ canvas, button, crosshair, documentRef = document, onChange = () => {}, canLock = () => true }) {
  let active = false;
  let blocked = false;

  const sync = () => {
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('active', active);
    crosshair.classList.toggle('hidden', !active || blocked);
  };

  const releasePointerLock = () => {
    if (documentRef.pointerLockElement === canvas) documentRef.exitPointerLock?.();
  };

  const requestPointerLock = () => {
    if (!active || blocked || !canvas.requestPointerLock || !canLock()) return;
    try {
      Promise.resolve(canvas.requestPointerLock()).catch(() => {});
    } catch { /* pointer lock is optional and may be denied by the browser */ }
  };

  const set = (next) => {
    const changed = active !== !!next;
    active = !!next;
    if (!active) releasePointerLock();
    sync();
    if (active) requestPointerLock();
    if (changed) onChange(active);
  };

  sync();
  return {
    get active() { return active; },
    toggle() { set(!active); },
    set,
    requestPointerLock,
    updateBlocked(next) {
      blocked = !!next;
      if (blocked) releasePointerLock();
      sync();
    },
    reset() { set(false); },
  };
}
