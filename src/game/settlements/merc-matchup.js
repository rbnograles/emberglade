// How a hunter measures up against the player, for the Mercenaries menu: how dangerous they are for
// the player's level, and how the player's way of fighting meets their strength and weakness.
// Pure rules, no DOM.
import { STRENGTHS, WEAKNESSES } from './mercenaries-data.js';

// [the most levels above the player, key, label], the first whose limit the gap is within
const DANGER = [
  [-10, 'easy', 'Weaker than you'],
  [5, 'even', 'An even fight'],
  [20, 'hard', 'Tough fight'],
  [60, 'deadly', 'Deadly'],
  [Infinity, 'skull', 'Far beyond you'],
];

/**
 * How dangerous a hunter is for the player: by how many levels they stand above (or below) them.
 *
 * @param {number} theirLv - The hunter's level.
 * @param {number} yourLv - The player's level.
 * @returns {{ key: 'easy'|'even'|'hard'|'deadly'|'skull', label: string, gap: number }}
 */
export function dangerOf(theirLv, yourLv) {
  const gap = Math.round((theirLv ?? 1) - (yourLv ?? 1));
  const [, key, label] = DANGER.find(([most]) => gap <= most);
  return { key, label, gap };
}

/**
 * How the player fights with what they hold: 'ranged' with a bow or crossbow, 'skill' with a staff
 * or other magic, and 'melee' with anything else (bare hands too).
 *
 * @param {Object|null} heldDef - The held item's definition (ITEMS entry), or null.
 * @returns {'melee'|'ranged'|'skill'}
 */
export const attackKindOf = (heldDef) => (heldDef?.ranged ? 'ranged' : heldDef?.magic ? 'skill' : 'melee');

const KIND_WORD = { melee: 'blades', ranged: 'arrows', skill: 'magic' };
const KIND_TOOL = { melee: 'a blade', ranged: 'a bow', skill: 'a staff' };

/**
 * The one line that tells the player how their weapon fares against a hunter, best news first: a
 * weakness they hit, a strength that blunts them, or which weapon would hit the weakness instead.
 *
 * @param {{ strength?: string, weakness?: string }} hunter - The hunter (its strength and weakness ids).
 * @param {'melee'|'ranged'|'skill'} kind - How the player fights (attackKindOf).
 * @returns {{ tone: 'good'|'bad'|'hint'|'none', text: string }}
 */
export function matchupOf(hunter, kind) {
  const wk = WEAKNESSES[hunter?.weakness], str = STRENGTHS[hunter?.strength];
  const pct = (mul) => Math.round(Math.abs(mul - 1) * 100);
  if (wk?.kind === kind) return { tone: 'good', text: `Weak to your ${KIND_WORD[kind]} (+${pct(wk.mul)}%)` };
  if (wk?.allMul && kind !== 'skill') return { tone: 'good', text: `Open guard: your ${KIND_WORD[kind]} hit +${pct(wk.allMul)}%` };
  if (str?.kind === kind) {
    const better = wk?.kind ? ` · try ${KIND_TOOL[wk.kind]}` : '';
    return { tone: 'bad', text: `Resists your ${KIND_WORD[kind]} (−${pct(str.mul)}%)${better}` };
  }
  if (wk?.kind) return { tone: 'hint', text: `Weak to ${KIND_WORD[wk.kind]}: bring ${KIND_TOOL[wk.kind]}` };
  if (wk?.allMul) return { tone: 'hint', text: 'Open guard: blades and arrows hit harder' };
  return { tone: 'none', text: wk ? wk.label : '' };
}
