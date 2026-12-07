import { SETS, PART_PIECES } from '../../game/equipment/sets.js';
import { STATS } from '../../game/progression/progress.js';

export const hexOf = (n) => '#' + n.toString(16).padStart(6, '0');

// The two bonus lines of a set; `tier` (pieces in force: 0, PART_PIECES or all of them) says which apply.
export function setLines(set, tier = 0) {
  const all = set.pieces.length;
  return [
    { text: `${PART_PIECES} pieces: +${set.part.value} ${STATS[set.part.stat].name}`, active: tier >= PART_PIECES },
    { text: `${all} pieces: +${set.full.value} ${STATS[set.full.stat].name} · ${set.full.passiveText}`, active: tier >= all },
  ];
}

// What the inventory and the character sheet say about the sets being worn.
//   progress: from setProgress(); one entry per set with a piece on
export function setView(progress) {
  return progress.map((p) => {
    const set = SETS[p.id];
    return {
      id: p.id, name: set.name, count: p.count, total: p.total, tier: p.tier, complete: p.complete,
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
