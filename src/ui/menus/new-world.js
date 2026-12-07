import { navigatePanel } from '../controls/controllers.js';

// Shown once, before an old world loads: the land has changed for good, and the hero travels to a new one.
export function confirmNewWorld() {
  const dialog = document.createElement('dialog');
  dialog.className = 'relocation';
  dialog.innerHTML = `<h1>The world has changed</h1>
    <p>Your hero travels to a new land, keeping level, skills, gear and pack. Buildings, map progress and quests in progress stay behind.</p>
    <div class="row-buttons"><button data-travel>Travel</button></div>`;
  document.body.append(dialog);
  dialog.addEventListener('cancel', (e) => e.preventDefault());
  dialog.showModal();
  const go = dialog.querySelector('[data-travel]');
  go.focus();
  let frame, previous = [];
  const poll = () => {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard');
    const pressed = pad?.buttons.map((b) => b.pressed) ?? [];
    if (pressed[0] && !previous[0]) navigatePanel(dialog, 0, 0, true);
    previous = pressed;
    frame = requestAnimationFrame(poll);
  };
  frame = requestAnimationFrame(poll);
  return new Promise((resolve) => {
    go.onclick = () => {
      cancelAnimationFrame(frame);
      dialog.close();
      dialog.remove();
      resolve();
    };
  });
}
