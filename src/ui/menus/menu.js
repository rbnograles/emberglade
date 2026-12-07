import { settings, saveSettings, DEFAULT_KEYS, KEY_LABELS, keyName } from '../../core/settings.js';
import { applyVolume, sfx, unlockAudio } from '../../core/audio.js';
import { DIFFICULTIES, RULE_FIELDS, difficultyName } from '../../game/simulation/rules.js';
import { writeRaw, SLOTS, currentSlot, setSlot, slotInfo, exportSave, importSave } from '../../game/persistence/save.js';
import { CLASSES } from '../../game/progression/classes.js';
import { WORLD_TYPES } from '../../world/geography/worldtypes.js';
import { cloud, syncWorld, fetchWorld, signOut } from '../../core/cloud.js';
import { cloudTimestamp, applyPreferences } from '../../game/persistence/cloud-sync.js';
import { ask } from './dialog.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
// The pause menu: world slots, character look, settings and controls, as tabs.
// hooks.beforeLeave(discard): called before the page reloads into another world.
// hooks.onTab(name): called when a tab is opened.
// hooks.save(): store the world now.
export function buildMenu(game, hooks) {
  // ---- tabs ----
  const tabs = [...document.querySelectorAll('#menu nav button')];
  const show = (name) => {
    for (const b of tabs) b.classList.toggle('active', b.dataset.tab === name);
    for (const s of document.querySelectorAll('#menu main > section')) s.classList.toggle('hidden', s.id !== 'tab-' + name);
    if (name === 'controls') paintControls();
    hooks.onTab?.(name);
  };
  for (const b of tabs) {
    b.addEventListener('click', () => {
      show(b.dataset.tab);
      sfx('ui');
    });
  }

  // ---- controls: keyboard, touch or gamepad, opening on the one in use; keys show what is bound now ----
  const ctlButtons = [...document.querySelectorAll('#tab-controls .ctl-switch button')];
  const showControls = (kind) => {
    for (const b of ctlButtons) b.setAttribute('aria-selected', String(b.dataset.ctl === kind));
    for (const pane of document.querySelectorAll('#tab-controls [data-ctl-pane]')) pane.hidden = pane.dataset.ctlPane !== kind;
  };
  for (const b of ctlButtons) {
    b.addEventListener('click', () => {
      showControls(b.dataset.ctl);
      sfx('ui');
    });
  }
  let ctlChosen = false;
  function paintControls() {
    for (const k of document.querySelectorAll('#tab-controls kbd[data-key]')) k.textContent = keyName(settings.keys[k.dataset.key]);
    if (ctlChosen) return;
    ctlChosen = true;
    showControls(navigator.getGamepads?.().some(Boolean) ? 'gamepad' : matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard');
  }
  $('btn-change-keys').addEventListener('click', () => {
    show('settings');
    sfx('ui');
  });

  // ---- worlds ----
  const worlds = $('worlds');
  for (let n = 1; n <= SLOTS; n++) {
    const current = n === currentSlot(), info = slotInfo(n);
    const card = el('button', 'world' + (current ? ' current' : '') + (info ? '' : ' empty'));
    const text = el('div', 'wtext');
    if (info) {
      const cls = CLASSES[info.cls]?.name;
      text.append(
        el('b', '', info.name ?? `World ${n}`),
        el('span', '', [cls, 'Day ' + info.day, 'Level ' + info.level].filter(Boolean).join(' · ')),
        el('small', '', `${WORLD_TYPES[info.worldType]?.name ?? 'Classic Continents'} · ${difficultyName(info.difficulty)}`),
      );
    } else text.append(el('b', '', 'Empty slot'), el('span', '', 'Room for a new adventure'));
    card.append(el('span', 'wnum', String(n)), text, el('span', 'wtag', current ? 'Playing now' : info?.newer ? 'Needs an update' : info ? 'Switch →' : 'New game →'));
    if (info?.newer) card.title = 'Saved by a newer version of Emberglade. Reload the page to update the game.';
    card.setAttribute('aria-label', `World ${n}: ` + (info ? `${info.name ?? ''} day ${info.day}, level ${info.level}` : 'empty') + (current ? ', playing now' : ''));
    if (current) card.setAttribute('aria-current', 'true');
    card.addEventListener('click', () => {
      if (current || info?.newer) return;
      hooks.beforeLeave(false);
      setSlot(n);
      location.reload();
    });
    worlds.append(card);
  }
  // The world's difficulty. A world made with its own rules shows as Custom until a preset is chosen.
  const difficulty = $('difficulty');
  for (const [id, preset] of Object.entries(DIFFICULTIES)) difficulty.add(new Option(preset.name, id));
  const describeDifficulty = () => {
    const custom = game.difficulty === 'custom';
    if (custom && !difficulty.querySelector('[value=custom]')) difficulty.add(new Option('Custom', 'custom'));
    if (!custom) difficulty.querySelector('[value=custom]')?.remove();
    difficulty.value = game.difficulty;
    const r = game.rules, crowd = RULE_FIELDS.find((f) => f.key === 'enemies').choices.find(([v]) => v === r.enemies)?.[1] ?? r.enemies + '×';
    $('difficulty-help').textContent = (custom ? 'This world has its own rules. ' : DIFFICULTIES[game.difficulty].text + ' ')
      + `Needs ${r.drain}×, creatures: ${r.enemies ? `${crowd.toLowerCase()} at ${r.enemyDamage}× damage` : 'none'}, ${r.keepPack ? 'pack kept' : 'pack dropped'} on fainting.`;
  };
  describeDifficulty();
  difficulty.addEventListener('change', () => {
    game.setDifficulty(difficulty.value);
    describeDifficulty();
    hooks.save();
  });
  $('btn-export').addEventListener('click', () => exportSave(game));
  const file = el('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.hidden = true;
  document.body.append(file);
  $('btn-import').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    if (!file.files[0]) return;
    if (!await ask({ title: 'Replace this world?', text: 'The imported file will take the place of the world in this slot.', yes: 'Replace', no: 'Cancel', danger: true })) return;
    if (await importSave(file.files[0])) {
      hooks.beforeLeave(true);
      location.reload();
    } else ask({ title: 'Could not import', text: 'That file is not an Emberglade world, or it was saved by a newer version of the game.' });
  });

  // ---- cloud ----
  // the status as a short pill; the full words stay in its tooltip
  const paintCloud = () => {
    const s = cloud.status ?? '', pill = $('cloud-status');
    const [text, tone] = /^Saved to the cloud at /.test(s) ? ['Saved ' + s.replace('Saved to the cloud at ', ''), 'ok']
      : /^Saving/.test(s) ? ['Saving…', 'busy']
      : /^Signed in/.test(s) ? ['Synced', 'ok']
      : /could not|failed/i.test(s) ? ['Not synced', 'bad']
      : [s, ''];
    pill.textContent = text;
    pill.title = s;
    pill.dataset.tone = tone;
    for (const id of ['btn-cloud-up', 'btn-cloud-down']) $(id).hidden = !cloud.enabled;
  };
  cloud.onChange = paintCloud;
  paintCloud();

  // ---- account: signing in and up happen on the first screen of the game; here it only shows who is playing ----
  const paintAccount = () => {
    $('signed-in').hidden = !cloud.enabled;
    $('acct-who').textContent = cloud.account ?? 'Not signed in';
    $('acct-who').title = cloud.account ?? '';
    $('acct-avatar').textContent = (cloud.account ?? '?').charAt(0).toUpperCase();
    $('acct-sub').textContent = cloud.account ? 'Your worlds save to your account as you play.' : 'Log in from the main menu to keep your worlds on every device.';
    $('btn-signout').hidden = !cloud.account;
    $('worlds-lead').textContent = cloud.account
      ? 'Three worlds, each with its own character. They follow you to every device you log in on.'
      : 'Three worlds, each with its own character and progress, saved in this browser.';
  };
  const basePaint = cloud.onChange;
  cloud.onChange = () => {
    basePaint();
    paintAccount();
  };
  paintAccount();
  /**
   * Signs out from the pause menu after uploading the active world to Supabase, then clears cached
   * local worlds and reloads back to the account screen.
   *
   * How: Disables the button to stop duplicate clicks, awaits `syncWorld()` when signed in and
   * invited, calls `hooks.beforeLeave(true)` so `beforeunload` cannot rewrite local saves after
   * sign-out clears them, awaits `signOut()`, and reloads the page.
   * Why: Previously `hooks.beforeLeave(false)` triggered an unawaited flush and left the outgoing
   * account's worlds in `localStorage` for the next user who signed in on this browser.
   * Benefits:
   * - Protects outgoing player progress before ending the session.
   * - Guarantees a clean login screen with no leftover Continue worlds for the next account.
   */
  $('btn-signout').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    if (cloud.account && cloud.invited) await syncWorld(game, currentSlot(), true);
    hooks.beforeLeave(true);
    await signOut();
    location.reload();
  });
  $('btn-cloud-up').addEventListener('click', () => syncWorld(game, currentSlot()));
  $('btn-cloud-down').addEventListener('click', async () => {
    const row = await fetchWorld(currentSlot());
    if (!row) return void ask({ title: 'Nothing in the cloud', text: 'No copy of this world slot has been saved to the cloud yet.' });
    const when = new Date(row.updated_at).toLocaleString();
    if (!await ask({ title: 'Load the cloud copy?', text: `It is from day ${row.day}, level ${row.level}, saved ${when}. It will replace the world in this slot on this device.`, yes: 'Replace', no: 'Cancel', danger: true })) return;
    if (writeRaw(row.data, currentSlot(), cloudTimestamp(row))) {
      applyPreferences(row.data, settings, saveSettings);
      hooks.beforeLeave(true);
      location.reload();
    } else ask({ title: 'Could not load', text: 'The cloud copy could not be read.' });
  });
  // ---- settings: sound and keys ----
  const root = $('settings');
  const slider = (label, key) => {
    const row = el('label', 'row');
    const input = el('input');
    input.type = 'range';
    input.min = 0;
    input.max = 1;
    input.step = 0.05;
    input.value = settings[key];
    input.addEventListener('input', () => {
      settings[key] = Number(input.value);
      unlockAudio();
      applyVolume();
      saveSettings();
      if (key === 'sfx') sfx('pick');
    });
    row.append(el('span', '', label), input);
    return row;
  };
  const graphics = el('label', 'row');
  const preset = el('select');
  preset.id = 'graphics';
  for (const [key, name] of [['low', 'Low · ¾ resolution, no shadows'], ['balanced', 'Balanced · native resolution'], ['high', 'High · high-density resolution']]) {
    preset.add(new Option(name, key));
  }
  preset.value = settings.graphics;
  preset.addEventListener('change', () => {
    settings.graphics = preset.value;
    hooks.onGraphics();
    saveSettings();
  });
  graphics.append(el('span', '', 'Scene quality'), preset);
  const full = el('button', 'small', 'Full screen on / off');
  full.addEventListener('click', () => hooks.onFullscreen());
  root.append(el('h4', '', 'Graphics'), graphics, full);
  root.append(el('h4', '', 'Sound'), slider('Effects', 'sfx'), slider('Music', 'music'));
  // comfort: how hard blows shake the view, softer flashes, and a still camera (see render/feel.js)
  const shakeRow = el('label', 'row');
  const shakeInput = el('input');
  const shakeValue = el('span', 'value');
  Object.assign(shakeInput, { type: 'range', min: 0, max: 100, step: 5, value: Math.round(settings.shake * 100) });
  shakeInput.setAttribute('aria-label', 'Screen shake strength');
  shakeValue.textContent = `${shakeInput.value}%`;
  shakeInput.addEventListener('input', () => {
    settings.shake = Number(shakeInput.value) / 100;
    shakeValue.textContent = `${shakeInput.value}%`;
    saveSettings();
  });
  shakeRow.append(el('span', '', 'Screen shake'), shakeInput, shakeValue);
  const toggle = (label, key) => {
    const row = el('label', 'row');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = !!settings[key];
    box.addEventListener('change', () => {
      settings[key] = box.checked;
      saveSettings();
    });
    row.append(el('span', '', label), box);
    return row;
  };
  root.append(el('h4', '', 'Comfort'), shakeRow, toggle('Reduce flashing', 'reduceFlash'), toggle('Reduce motion (no shake or camera lunges)', 'reduceMotion'));

  root.append(el('h4', '', 'Keys: click one, then press the new key'));
  const keys = el('div', 'keys');
  let waiting = null; // the action being rebound
  const paint = () => {
    for (const b of keys.querySelectorAll('button')) {
      b.textContent = waiting === b.dataset.action ? 'press a key…' : keyName(settings.keys[b.dataset.action]);
      b.classList.toggle('waiting', waiting === b.dataset.action);
    }
  };
  for (const action of Object.keys(DEFAULT_KEYS)) {
    const row = el('div', 'row');
    const b = el('button');
    b.dataset.action = action;
    b.addEventListener('click', () => {
      waiting = action;
      paint();
    });
    row.append(el('span', '', KEY_LABELS[action]), b);
    keys.append(row);
  }
  addEventListener('keydown', (e) => {
    if (!waiting) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.code !== 'Escape') {
      // a key can only do one thing: whatever had it before takes the old key
      const other = Object.keys(settings.keys).find((a) => settings.keys[a] === e.code);
      if (other) settings.keys[other] = settings.keys[waiting];
      settings.keys[waiting] = e.code;
      saveSettings();
    }
    waiting = null;
    paint();
  }, true);
  const reset = el('button', 'small', 'Reset keys');
  reset.addEventListener('click', () => {
    Object.assign(settings.keys, DEFAULT_KEYS);
    saveSettings();
    paint();
  });
  root.append(keys, reset);
  paint();
  return { show };
}
