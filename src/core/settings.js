// Player preferences, kept in the browser separately from the saved worlds.
const KEY = 'emberglade-settings';

export const DEFAULT_KEYS = {
  up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', sprint: 'ShiftLeft', jump: 'Space', descend: 'AltLeft',
  inventory: 'Tab', eat: 'KeyC', drink: 'KeyX', use: 'KeyF', camLeft: 'KeyQ', camRight: 'KeyE', camReset: 'KeyR', map: 'KeyM', sheet: 'KeyK', journal: 'KeyJ', jobs: 'KeyL', rotate: 'KeyT',
  stance: 'Digit0', // a katana's next stance (the middle mouse button does the same)
  // the nine keys of the skill bar
  skill1: 'KeyZ', skill2: 'KeyG', skill3: 'KeyH', skill4: 'KeyB', skill5: 'KeyN', skill6: 'KeyY', skill7: 'KeyU', skill8: 'KeyI', skill9: 'KeyO',
};

import { DEFAULT_LOOK, normalizeLook } from '../game/equipment/looks.js';
export { DEFAULT_LOOK };

export const KEY_LABELS = {
  up: 'Move up', down: 'Move down', left: 'Move left', right: 'Move right', sprint: 'Sprint / Sonic Boost', jump: 'Jump / Climb', descend: 'Dive / graceful descent (flight)',
  inventory: 'Inventory / craft', eat: 'Eat', drink: 'Drink', use: 'Use (bed, chest...)',
  camLeft: 'Turn view left', camRight: 'Turn view right', camReset: 'Reset view', map: 'World map', sheet: 'Character sheet', journal: 'Your Chronicle', jobs: 'Jobs', rotate: 'Turn what you are placing', stance: 'Katana: next stance',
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

// Sword motion saved from the Motion lab (animation.html): the stance and weapon placement the
// third-person hero uses with a sword. Null: every sword plays its own attack pattern with the lab's
// default timing; { off: true }: the game's own swing.
const SWORD_NUMBERS = { attackTime: [0.25, 1.2], bodyWeight: [0, 1.5], guard: [-0.5, 0.8], tilt: [-0.6, 0.6], tpLength: [0.5, 2.2], tpSlide: [-0.3, 0.3], tpPitch: [-1, 1], tpHeading: [-1.2, 1.2], tpRoll: [-1.2, 1.2] };
export function normalizeSwordMotion(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.off === true) return { off: true };
  const out = { stance: ['drawn', 'low', 'great', 'iai', 'middle', 'high', 'sheathed'].includes(raw.stance) ? raw.stance : 'drawn' };
  for (const [key, [lo, hi]] of Object.entries(SWORD_NUMBERS)) {
    if (Number.isFinite(raw[key])) out[key] = Math.max(lo, Math.min(hi, raw[key]));
  }
  return out;
}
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
  swordMotion: normalizeSwordMotion(saved.swordMotion),
};

export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // storage unavailable: settings last for this session only
  }
}

/**
 * Stores the sword motion (or null for the game's own swing) on top of what is stored now, so a lab
 * tab never writes back the other settings it loaded earlier.
 */
export function saveSwordMotion(value) {
  settings.swordMotion = normalizeSwordMotion(value);
  try {
    const stored = load();
    stored.swordMotion = settings.swordMotion;
    localStorage.setItem(KEY, JSON.stringify(stored));
  } catch {
    // storage unavailable: kept for this session only
  }
}

// A save from the lab in another tab reaches an open game at once, and the game's next
// saveSettings() keeps it instead of writing its old copy back.
try {
  globalThis.addEventListener?.('storage', (event) => {
    if (event.key === KEY) settings.swordMotion = normalizeSwordMotion(load().swordMotion);
  });
} catch {
  // no window (tests)
}

// "KeyW" -> "W", "ShiftLeft" -> "Shift L", "Digit1" -> "1"
export const keyName = (code) =>
  code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, 'Arrow ').replace(/Left$/, ' L').replace(/Right$/, ' R').trim();
