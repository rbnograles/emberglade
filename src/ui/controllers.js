import { createTouchLook, createRunLatch, swallowGhostClicks } from './touch-look.js';

const clamp = value => Math.max(-1, Math.min(1, value));
const axis = value => Math.abs(value ?? 0) > 0.18 ? value : 0;

// The D-pad follows the same tab order as the keyboard. Left/right adjust the focused setting.
export function navigatePanel(root, delta, adjust, accept) {
  const controls = [...root.querySelectorAll('button:not(:disabled), input:not(:disabled), select, .slot')]
    .filter(el => el.getClientRects().length);
  if (!controls.length) return;
  let index = controls.indexOf(document.activeElement);
  if (delta || index < 0) {
    index = index < 0 ? 0 : (index + delta + controls.length) % controls.length;
    const el = controls[index];
    if (el.matches('.slot')) el.tabIndex = -1;
    el.focus();
    el.scrollIntoView({ block: 'nearest' });
  }
  const el = controls[index];
  if (el.tagName === 'SELECT' && (adjust || accept)) {
    el.selectedIndex = (el.selectedIndex + (adjust || 1) + el.length) % el.length;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  } else if (el.type === 'range' && adjust) {
    if (adjust > 0) el.stepUp(); else el.stepDown();
    el.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (accept) {
    if (el.matches('.slot')) el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    else el.click();
    if (!el.isConnected) {
      const fresh = [...root.querySelectorAll('button:not(:disabled), input:not(:disabled), select, .slot')]
        .filter(node => node.getClientRects().length)[index];
      if (fresh) { fresh.tabIndex = -1; fresh.focus(); }
    }
  }
}

// buttons that act for as long as a finger rests on them
const HELD = ['jump', 'dive', 'strike', 'secondary', 'camLeft', 'camRight', 'zoomIn', 'zoomOut'];

export function installControllers(canvas, actions) {
  const controls = document.querySelector('#touch-controls');
  const stick = document.querySelector('#walk-stick');
  const held = new Set();
  const tapped = new Set(); // held buttons pressed since the last poll, so a tap quicker than a frame still counts
  const run = createRunLatch();
  let walkX = 0, walkY = 0, stickId = null, previous = [], previousPad = null, lbHeld = 0;
  let strikeDrag = null; // { id, sx, sy, dx, dy } while a finger holds/drags the Attack button
  const state = {
    x: 0, y: 0, jump: false, sprint: false, dive: false, strike: false, place: false, turn: 0, zoom: 0,
    strikeAim: { active: false, dragging: false, dx: 0, dy: 0 },
  };
  const resetStick = () => {
    stickId = null;
    walkX = walkY = 0;
    stick.style.setProperty('--sx', '0px'); stick.style.setProperty('--sy', '0px');
  };
  const moveStick = e => {
    if (e.pointerId !== stickId) return;
    const b = stick.getBoundingClientRect();
    const x = (e.clientX - b.left - b.width / 2) / (b.width * 0.35);
    const y = (e.clientY - b.top - b.height / 2) / (b.height * 0.35);
    const len = Math.max(1, Math.hypot(x, y));
    walkX = axis(x / len); walkY = axis(y / len);
    const travel = b.width * 0.19; // the knob's throw, as big as the ring is drawn
    stick.style.setProperty('--sx', walkX * travel + 'px'); stick.style.setProperty('--sy', walkY * travel + 'px');
  };
  stick.addEventListener('pointerdown', e => {
    if (stickId !== null) return;
    stickId = e.pointerId; stick.setPointerCapture(stickId); moveStick(e);
  });
  stick.addEventListener('pointermove', moveStick);
  stick.addEventListener('lostpointercapture', e => { if (e.pointerId === stickId) resetStick(); });
  for (const button of controls.querySelectorAll('[data-action]')) {
    const name = button.dataset.action;
    if (HELD.includes(name)) {
      button.addEventListener('pointerdown', e => {
        try { button.setPointerCapture(e.pointerId); } catch { /* the finger is already gone: the release below still fires */ }
        held.add(name);
        tapped.add(name);
        if (name === 'strike') {
          strikeDrag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0 };
        }
        if (name === 'strike' || name === 'secondary') actions.command(name); // act at once, then keep going while held
      });
      if (name === 'strike') {
        // Track thumb drag on the Attack button so mobile 3rd-person staves can steer manual aim smoothly.
        button.addEventListener('pointermove', e => {
          if (!strikeDrag || e.pointerId !== strikeDrag.id) return;
          strikeDrag.dx = e.clientX - strikeDrag.sx;
          strikeDrag.dy = e.clientY - strikeDrag.sy;
        });
      }
      for (const end of ['lostpointercapture', 'pointerup', 'pointercancel']) {
        button.addEventListener(end, e => {
          held.delete(name);
          if (name === 'strike' && strikeDrag && e.pointerId === strikeDrag.id) strikeDrag = null;
        });
      }
    } else if (name === 'sprint') {
      // held it runs; tapped it stays on, so no third finger is needed to run and look about
      const show = () => button.classList.toggle('on', run.latched);
      button.addEventListener('pointerdown', e => {
        try { button.setPointerCapture(e.pointerId); } catch { /* as above */ }
        run.press();
      });
      for (const end of ['lostpointercapture', 'pointerup', 'pointercancel']) button.addEventListener(end, () => { run.release(); show(); });
    } else {
      // A browser only sends a click for the first finger on the screen. With a thumb already on the
      // stick, a second finger on Use would do nothing, so a touch is acted on when it lifts.
      let finger = null, touched = 0;
      button.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') finger = e.pointerId; });
      button.addEventListener('pointercancel', () => { finger = null; });
      button.addEventListener('pointerup', e => {
        if (e.pointerId !== finger) return;
        finger = null;
        const b = button.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) return; // slid off: changed their mind
        touched = performance.now();
        swallowGhostClicks(); // what this opens must not be closed again by the click that follows
        actions.command(name);
      });
      button.addEventListener('click', () => { if (performance.now() - touched > 600) actions.command(name); }); // not twice for the one touch
    }
  }
  // Fingers on the world: one turns the camera, two pinch to zoom, a quick touch is a tap.
  // Each finger is followed by its own id, so the stick and the buttons can be in use at the same time.
  const look = createTouchLook({ orbit: actions.orbit, zoom: actions.zoom, tap: actions.tap });
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
    look.down(e.pointerId, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', e => look.move(e.pointerId, e.clientX, e.clientY));
  canvas.addEventListener('pointerup', e => look.up(e.pointerId, e.clientX, e.clientY));
  canvas.addEventListener('pointercancel', e => look.cancel(e.pointerId));
  canvas.addEventListener('lostpointercapture', e => look.cancel(e.pointerId));
  addEventListener('blur', () => { resetStick(); held.clear(); strikeDrag = null; look.clear(); run.clear(); controls.querySelector('[data-action=sprint]')?.classList.remove('on'); });
  return {
    state,
    // a Run latched on foot must not carry into flight as a Sonic Boost, or into a vehicle as a dive
    releaseRun() {
      run.clear();
      controls.querySelector('[data-action=sprint]')?.classList.remove('on');
    },
    poll(dt, panel) {
      const pad = [...(navigator.getGamepads?.() ?? [])].find(p => p?.connected && p.mapping === 'standard');
      if (previousPad !== pad?.index) { previous = []; lbHeld = 0; }
      previousPad = pad?.index;
      const pressed = pad?.buttons.map(b => b.pressed) ?? [];
      const edge = i => pressed[i] && !previous[i];
      const lbWasPressed = !!previous[4];
      if (!panel && pressed[4]) lbHeld += dt;
      else {
        if (!panel && lbWasPressed && lbHeld < 0.22) actions.command('previous');
        lbHeld = 0;
      }
      if (panel) {
        if (edge(1) || edge(9)) actions.command('back');
        else if ([0, 12, 13, 14, 15].some(edge)) {
          navigatePanel(panel, Number(!!edge(13)) - Number(!!edge(12)), Number(!!edge(15)) - Number(!!edge(14)), edge(0));
        }
      } else {
        const commands = { 1: 'secondary', 2: 'interact', 3: 'inventory', 5: 'next', 7: 'strike', 8: 'map', 9: 'back', 12: 'eat', 13: 'drink', 14: 'layerDown', 15: 'layerUp' };
        for (const [i, action] of Object.entries(commands)) if (edge(i)) actions.command(action);
        if (pressed[11]) actions.orbit(-axis(pad.axes[2]) * dt * 2, axis(pad.axes[3]) * dt);
        else if (pad) actions.nudgeAim(axis(pad.axes[2]) * dt, axis(pad.axes[3]) * dt);
      }
      state.x = panel ? 0 : clamp(walkX + axis(pad?.axes[0]));
      state.y = panel ? 0 : clamp(walkY + axis(pad?.axes[1]));
      state.jump = !panel && (held.has('jump') || tapped.has('jump') || pressed[0]);
      state.sprint = !panel && (run.on || pressed[6]);
      // Dive is its own held input; sprint never pulls a water walker under.
      state.dive = !panel && (held.has('dive') || (pressed[4] && lbHeld >= 0.22));
      state.strike = !panel && (held.has('strike') || pressed[7]);
      const dragActive = !panel && !!strikeDrag && held.has('strike');
      state.strikeAim.active = dragActive;
      state.strikeAim.dx = dragActive ? strikeDrag.dx : 0;
      state.strikeAim.dy = dragActive ? strikeDrag.dy : 0;
      state.strikeAim.dragging = dragActive && Math.hypot(state.strikeAim.dx, state.strikeAim.dy) > 14;
      state.place = !panel && held.has('secondary');
      // held camera buttons: turn the view and zoom while a finger stays down
      state.turn = panel ? 0 : Number(held.has('camLeft')) - Number(held.has('camRight'));
      state.zoom = panel ? 0 : Number(held.has('zoomOut')) - Number(held.has('zoomIn'));
      previous = pressed;
      tapped.clear();
    },
  };
}
