import { DEFAULT_LOOK, normalizeLook } from '../../game/equipment/looks.js';

// Undo and redo for the character creator. Each step is one finished appearance choice (a swatch,
// a style, Randomize or Reset); typing a name is not one. Snapshots are cloned, normalized looks, so
// editing the live look afterwards never rewrites history. A new history starts empty each time the
// creator is pointed at a character.
export function createLookHistory(initialLook) {
  const snapshot = (look) => normalizeLook(look);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let current = snapshot(initialLook);
  const past = [], future = [];

  const history = {
    get current() { return snapshot(current); },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    // Record a finished action; the redo line ends. Returns the stored look.
    push(look) {
      const next = snapshot(look);
      if (same(next, current)) return snapshot(current);
      past.push(current);
      future.length = 0;
      current = next;
      return snapshot(current);
    },
    undo() {
      if (!past.length) return null;
      future.push(current);
      current = past.pop();
      return snapshot(current);
    },
    redo() {
      if (!future.length) return null;
      past.push(current);
      current = future.pop();
      return snapshot(current);
    },
    // Back to the plain default look, as one step that can be undone.
    reset() {
      return history.push(DEFAULT_LOOK);
    },
  };
  return history;
}
