// Player preferences, kept in the browser separately from the saved worlds.
const KEY = 'emberglade-settings';

export const DEFAULT_KEYS = {
  up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', sprint: 'ShiftLeft', jump: 'Space', descend: 'AltLeft',
  inventory: 'Tab', eat: 'KeyC', drink: 'KeyX', use: 'KeyF', camLeft: 'KeyQ', camRight: 'KeyE', camReset: 'KeyR', map: 'KeyM', sheet: 'KeyK', journal: 'KeyJ', jobs: 'KeyL', rotate: 'KeyT',
  // the nine keys of the skill bar
  skill1: 'KeyZ', skill2: 'KeyG', skill3: 'KeyH', skill4: 'KeyB', skill5: 'KeyN', skill6: 'KeyY', skill7: 'KeyU', skill8: 'KeyI', skill9: 'KeyO',
};

import { DEFAULT_LOOK, normalizeLook } from './game/looks.js';
export { DEFAULT_LOOK };

export const KEY_LABELS = {
  up: 'Move up', down: 'Move down', left: 'Move left', right: 'Move right', sprint: 'Sprint / Sonic Boost', jump: 'Jump / Climb', descend: 'Dive / graceful descent (flight)',
  inventory: 'Inventory / craft', eat: 'Eat', drink: 'Drink', use: 'Use (bed, chest...)',
  camLeft: 'Turn view left', camRight: 'Turn view right', camReset: 'Reset view', map: 'World map', sheet: 'Character sheet', journal: 'Your Chronicle', jobs: 'Jobs', rotate: 'Turn what you are placing',
  skill1: 'Skill 1', skill2: 'Skill 2', skill3: 'Skill 3', skill4: 'Skill 4', skill5: 'Skill 5', skill6: 'Skill 6', skill7: 'Skill 7', skill8: 'Skill 8', skill9: 'Skill 9',
};

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

const saved = load();
// A device that asks for less motion starts with no screen shake, flashes turned down and the
// camera lunges off; the player can change each in the settings.
const prefersReducedMotion = (() => {
  try {
    return typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
})();
const unit = (n, fallback) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback);
export const settings = {
  sfx: saved.sfx ?? 0.6,
  music: saved.music ?? 0.3,
  graphics: ['low', 'balanced', 'high'].includes(saved.graphics) ? saved.graphics : 'high',
  keys: { ...DEFAULT_KEYS, ...(saved.keys ?? {}) },
  // the skills cast with 1 to 9 (and the hotbar picked with Alt + 1 to 9): the toggle on the skill bar
  skillDigits: saved.skillDigits === true,
  // how the Titles tab of the character sheet was last left: its filter and its search
  titleView: { filter: typeof saved.titleView?.filter === 'string' ? saved.titleView.filter : 'all', search: typeof saved.titleView?.search === 'string' ? saved.titleView.search : '' },
  look: normalizeLook(saved.look), // the look a new character starts from: the last one made on this device
  // comfort: how hard blows shake the screen (0 to 1), softer flashes, and no camera shake or lunges
  shake: unit(saved.shake, prefersReducedMotion ? 0 : 0.7),
  reduceFlash: typeof saved.reduceFlash === 'boolean' ? saved.reduceFlash : prefersReducedMotion,
  reduceMotion: typeof saved.reduceMotion === 'boolean' ? saved.reduceMotion : prefersReducedMotion,
};

export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // storage unavailable: settings last for this session only
  }
}

// "KeyW" -> "W", "ShiftLeft" -> "Shift L", "Digit1" -> "1"
export const keyName = (code) =>
  code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, 'Arrow ').replace(/Left$/, ' L').replace(/Right$/, ' R').trim();
