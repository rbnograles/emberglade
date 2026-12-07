// The touch skill wheel: the nine skill-bar slots set round a ring, with a knob in the middle.
// Drag the knob out towards a slice and let go to cast that skill at whatever the game is aiming at;
// or press a slice itself to hold the skill ready and drag to aim it, as the old skill pad did.
import { NODE } from '../../game/progression/skilltree.js';

const INNER = 0.34; // the knob's radius, as a share of the wheel's
const SLOT_AT = 0.67; // where a slot's icon sits between the knob and the rim

// Which slice of an n-slice wheel a point lies in. Slice 0 is straight up and they go round clockwise;
// dx, dy are from the middle in screen pixels (y down).
export function wheelSlice(dx, dy, n) {
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return ((Math.round(deg / (360 / n)) % n) + n) % n;
}

// The path of one slice of the ring, in a -100..100 box, with a small gap either side.
function slicePath(i, n, inner = INNER * 100, outer = 98, gap = 1.6) {
  const step = 360 / n, a0 = ((i - 0.5) * step + gap) * (Math.PI / 180), a1 = ((i + 0.5) * step - gap) * (Math.PI / 180);
  const pt = (r, a) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`;
  return `M${pt(outer, a0)}A${outer} ${outer} 0 0 1 ${pt(outer, a1)}L${pt(inner + 3, a1)}A${inner + 3} ${inner + 3} 0 0 0 ${pt(inner + 3, a0)}Z`;
}

/**
 * Turns a SkillBar's slots into a wheel and handles its touches.
 * @param {HTMLElement} root - the `#touch-skills` element holding the bar's slot buttons
 * @param {import('./skillbar.js').SkillBar} bar - built with `press: false`, so the wheel owns the input
 * @param {{ aim: (slot: number, e: PointerEvent) => void, cast: (slot: number) => void }} actions -
 *   aim holds a pressed slice ready (it casts when that finger lifts); cast fires a slot at once
 */
export function installSkillWheel(root, bar, { aim, cast }) {
  const n = bar.slots.length;
  const ring = root.querySelector('.wheel-ring');
  const core = root.querySelector('.wheel-core');
  const pickName = root.querySelector('.wheel-pick');
  ring.innerHTML = Array.from({ length: n }, (_, i) => `<path class="wheel-slice" data-i="${i}" d="${slicePath(i, n)}"/>`).join('')
    + `<circle class="wheel-hub" r="${INNER * 100}"/>`;
  const slices = [...ring.querySelectorAll('.wheel-slice')];
  bar.slots.forEach((s, i) => {
    const a = (i * 2 * Math.PI) / n;
    s.b.style.left = `${50 + Math.sin(a) * SLOT_AT * 50}%`;
    s.b.style.top = `${50 - Math.cos(a) * SLOT_AT * 50}%`;
    s.b.tabIndex = -1;
  });

  let drag = null, picked = -1;
  const select = (i) => {
    if (i === picked) return;
    picked = i;
    slices.forEach((p, j) => p.classList.toggle('picked', j === i));
    bar.slots.forEach((s, j) => s.b.classList.toggle('picked', j === i));
    const id = i >= 0 ? bar.game.progress.bar[i] : null;
    pickName.textContent = i < 0 ? '' : id ? NODE[id].name : 'Empty';
    root.classList.toggle('has-pick', i >= 0);
    if (i >= 0) navigator.vibrate?.(8);
  };
  const local = (e) => {
    const b = root.getBoundingClientRect(), half = b.width / 2;
    const dx = e.clientX - b.left - half, dy = e.clientY - b.top - half;
    return { dx, dy, r: Math.hypot(dx, dy) / half, half };
  };
  const end = (castIt) => {
    if (!drag) return;
    const i = picked;
    drag = null;
    root.classList.remove('dragging');
    core.style.removeProperty('--kx');
    core.style.removeProperty('--ky');
    select(-1);
    if (castIt && i >= 0) cast(i);
  };

  root.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const { dx, dy, r } = local(e);
    if (!(r <= 1.02)) return; // the square's corners are not the wheel (and a hidden wheel has no size)
    e.preventDefault();
    e.stopPropagation();
    if (r < INNER) {
      if (drag) return;
      drag = { id: e.pointerId };
      try { root.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
      root.classList.add('dragging');
      return;
    }
    aim(wheelSlice(dx, dy, n), e);
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { dx, dy, r, half } = local(e);
    // the knob follows the finger as far as the rim of the hub, then the slice under it lights
    const k = Math.min(1, (INNER * 0.8) / Math.max(r, 1e-6));
    core.style.setProperty('--kx', `${dx * k}px`);
    core.style.setProperty('--ky', `${dy * k}px`);
    select(r * half > Math.max(18, INNER * half * 0.75) ? wheelSlice(dx, dy, n) : -1);
  });
  root.addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.id) end(true); });
  root.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) end(false); });
  root.addEventListener('lostpointercapture', (e) => { if (drag && e.pointerId === drag.id) end(false); });
  root.addEventListener('mousedown', (e) => e.stopPropagation());
  root.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
}
