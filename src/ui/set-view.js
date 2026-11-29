import { SETS } from '../game/sets.js';
import { STATS } from '../game/progress.js';

export const hexOf = (n) => '#' + n.toString(16).padStart(6, '0');

// The two bonus lines of a set; `tier` (0, 2 or 3) says which are in force.
export function setLines(set, tier = 0) {
  return [
    { text: `2 pieces: +${set.two.value} ${STATS[set.two.stat].name}`, active: tier >= 2 },
    { text: `3 pieces: +${set.full.value} ${STATS[set.full.stat].name} · ${set.full.passiveText}`, active: tier >= 3 },
  ];
}

// What the inventory and the character sheet say about the sets being worn.
//   progress: from setProgress(); one entry per set with a piece on
export function setView(progress) {
  return progress.map((p) => {
    const set = SETS[p.id];
    return {
      id: p.id, name: set.name, count: p.count, total: p.total, tier: p.tier, complete: p.tier === 3,
      colour: hexOf(set.colour), status: `${p.count}/${p.total}`, text: set.text, lines: setLines(set, p.tier),
    };
  });
}

// The block of an item card for a piece that belongs to a set.
export function setTip(id) {
  const set = Object.values(SETS).find((s) => s.pieces.includes(id));
  if (!set) return null;
  return { id: set.id, name: set.name + ' set', colour: hexOf(set.colour), text: set.text, lines: setLines(set, 0).map((l) => l.text) };
}
