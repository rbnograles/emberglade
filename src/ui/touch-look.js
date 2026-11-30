// Fingers on the world itself (not on a button or the stick). One finger dragged turns the camera,
// two fingers pinch to zoom, and a quick touch that stays put is a tap on that spot.
// Only the fingers handed to it are counted, so a thumb on the stick or on Run changes nothing here.
const SLOP = 10; // pixels a finger may wander before it is a drag and no longer a tap
const TAP_MS = 400;
const YAW = 0.006, PITCH = 0.005; // radians per pixel, the same as dragging with the mouse
const PINCH = 0.035;
// A tap this soon after the one before, close to it, counts on from it: two make a double tap.
export const DOUBLE_TAP_MS = 350;
const DOUBLE_SLOP = 40;

// tap(x, y, taps): taps is how many quick taps in a row this one makes, 1 for a tap on its own.
export function createTouchLook({ orbit, zoom, tap, now = () => performance.now() }) {
  const fingers = new Map(); // id -> {x, y, sx, sy, at, dragging}
  let last = null; // the last tap: {x, y, at, taps}
  return {
    get count() { return fingers.size; },
    down(id, x, y) {
      // a second finger makes it a pinch: neither of the two is a tap after that
      const pinch = fingers.size > 0;
      if (pinch) for (const f of fingers.values()) f.dragging = true;
      fingers.set(id, { x, y, sx: x, sy: y, at: now(), dragging: pinch });
    },
    move(id, x, y) {
      const f = fingers.get(id);
      if (!f) return;
      if (fingers.size >= 2) {
        const other = [...fingers].find(([key]) => key !== id)[1];
        const before = Math.hypot(f.x - other.x, f.y - other.y), after = Math.hypot(x - other.x, y - other.y);
        zoom((before - after) * PINCH);
      } else if (f.dragging) orbit((f.x - x) * YAW, (y - f.y) * PITCH);
      else if (Math.hypot(x - f.sx, y - f.sy) >= SLOP) {
        // the drag starts from where the finger first came down, so the slop is not lost
        f.dragging = true;
        orbit((f.sx - x) * YAW, (y - f.sy) * PITCH);
      } else return; // still inside the slop: leave the last point where it was
      f.x = x;
      f.y = y;
    },
    up(id, x, y) {
      const f = fingers.get(id);
      if (!f) return;
      fingers.delete(id);
      if (f.dragging || now() - f.at >= TAP_MS || Math.hypot(x - f.sx, y - f.sy) >= SLOP) return;
      const at = now(), follows = last && at - last.at <= DOUBLE_TAP_MS && Math.hypot(x - last.x, y - last.y) < DOUBLE_SLOP;
      last = { x, y, at, taps: follows ? last.taps + 1 : 1 };
      tap(x, y, last.taps);
    },
    cancel(id) { fingers.delete(id); },
    clear() { fingers.clear(); last = null; },
  };
}

// The Run button. Held, it runs for as long as the finger stays. Tapped, it stays on until it is
// tapped again, so a thumb is free to turn the camera while the other one walks.
const LATCH_MS = 300;

export function createRunLatch(now = () => performance.now()) {
  let held = false, latched = false, since = 0;
  return {
    get on() { return held || latched; },
    get held() { return held; },
    get latched() { return latched; },
    press() {
      held = true;
      since = now();
    },
    release() {
      if (!held) return;
      held = false;
      latched = now() - since < LATCH_MS ? !latched : false;
    },
    clear() { held = latched = false; },
  };
}

// A finger lifting off a button that has just opened something (the journal, the pack) is followed
// by the browser's own pretend mouse events and click, aimed at whatever now lies under it: often
// the backdrop that closes it again, or a button inside it. This swallows them for a moment.
let swallowUntil = 0;
export function swallowGhostClicks(ms = 500, now = () => performance.now()) {
  swallowUntil = now() + ms;
}
if (typeof addEventListener === 'function') {
  for (const type of ['mousedown', 'mouseup', 'click']) {
    addEventListener(type, (e) => {
      if (performance.now() < swallowUntil) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, true);
  }
}

// A button that acts once per press, for both a mouse and a finger. A mouse acts on its press; a
// finger acts when it lifts on the button (a browser only clicks for the first finger on the screen,
// so a thumb already on the stick would otherwise make it do nothing), then the pretend mouse events
// that follow are swallowed.
export function onPress(el, act) {
  let finger = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      e.stopPropagation();
      act(e);
      return;
    }
    e.preventDefault(); // no pretend mousedown for this touch
    e.stopPropagation();
    finger = e.pointerId;
  });
  el.addEventListener('pointercancel', () => { finger = null; });
  el.addEventListener('pointerup', (e) => {
    if (e.pointerId !== finger) return;
    finger = null;
    const b = el.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) return; // slid off
    swallowGhostClicks();
    act(e);
  });
  el.addEventListener('mousedown', (e) => e.stopPropagation());
}
