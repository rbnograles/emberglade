import { hash2 } from '../../core/noise.js';

// Who holds a castle, at what rank, and how strong each one is. Everything comes from the world seed,
// so a castle always has the same garrison. Pure rules: villagers.js posts them, law.js sets them on you.

// band: the levels a rank spans, from the weakest castle to the strongest. A soldier is never above
// level 100; the elite, the knights and the king are never above 300. hp, hit: how much tougher and
// harder-hitting the rank is than a soldier of the same level. joins: the stars of wanted (law.js) at
// which they come after the player. speed: tiles a second when running someone down.
export const RANKS = {
  militia: { title: 'Militia', band: [3, 30], hp: 1, hit: 1, joins: Infinity, speed: 2.6, weapon: 'iron_sword' },
  soldier: { title: 'Soldier', band: [5, 100], hp: 1, hit: 1, joins: 1, speed: 2.6, weapon: 'iron_sword' },
  elite: { title: 'Elite soldier', band: [60, 200], hp: 1.6, hit: 1.2, joins: 2, speed: 2.9, weapon: 'silver_sword' },
  knight: { title: 'Knight', band: [120, 260], hp: 2.4, hit: 1.35, joins: 3, speed: 3.2, weapon: 'diamond_sword' },
  king: { title: 'King', band: [180, 300], hp: 4, hit: 1.6, joins: 4, speed: 2.5, weapon: 'gold_sword' },
};
export const SOLDIER_MAX = 100, GARRISON_MAX = 300;
const BASE_HP = 20, BASE_HIT = 2.5; // a soldier of level 10 or under: about a brute

// A level is worth what a creature of that level was worth when soldiers were first matched to the
// creatures, between these marks in a line: [level, hp, hit].
const CURVE = [[1, 1, 1], [10, 1, 1], [60, 5, 5], [150, 16, 14], [300, 35, 30], [1000, 2600, 250]];
export function mightAt(level) {
  let lo = CURVE[0];
  for (const hi of CURVE) {
    if (level <= hi[0]) {
      const k = hi[0] === lo[0] ? 1 : (level - lo[0]) / (hi[0] - lo[0]);
      return { hp: lo[1] + (hi[1] - lo[1]) * k, hit: lo[2] + (hi[2] - lo[2]) * k };
    }
    lo = hi;
  }
  return { hp: lo[1], hit: lo[2] };
}

export const soldierHealth = (rank, level) => Math.round(BASE_HP * mightAt(level).hp * (RANKS[rank]?.hp ?? 1));
export const soldierHit = (rank, level) => Math.round(BASE_HIT * mightAt(level).hit * (RANKS[rank]?.hit ?? 1) * 10) / 10;
/**
 * How: Rounds the soldier payout, then doubles it for a king.
 * Why: Defeating a king is worth more XP than defeating a same-level soldier.
 * Benefits: The multiplier applies to the full payout.
 * @param {string} rank - Garrison rank.
 * @param {number} level - Garrison member level.
 * @returns {number} Base XP for the defeat.
 */
export const soldierXp = (rank, level) => Math.round(8 + level * level * 0.12) * (rank === 'king' ? 2 : 1);

const clamp01 = (v) => Math.min(1, Math.max(0, v));
// How strong a settlement's people are, 0 to 1: the further from where the player first woke (from),
// the stronger, give or take. Past MIGHT_REACH tiles they are as strong as they come.
export const MIGHT_REACH = 3000;
export const castleMight = (st, seed, from = null) =>
  clamp01(Math.min(1, Math.hypot(st.x - (from?.x ?? 0), st.z - (from?.z ?? 0)) / MIGHT_REACH) * 0.75 + hash2(st.x, st.z, seed + 640) * 0.25);

// The level of one of the garrison: where the castle's might falls in the rank's band, nudged a little
// either way for each one (jitter, 0 to 1), and never outside the band.
export function rankLevel(rank, might, jitter = 0.5) {
  const [lo, hi] = RANKS[rank].band;
  return Math.round(lo + (hi - lo) * clamp01(might + (jitter - 0.5) * 0.16));
}

// Where a castle's garrison stands, besides the archers on the walls: [dx, dz] from the castle's
// middle, and the rank. Two knights hold the citadel gate from inside it; the king keeps the hall of
// the keep, before the door of its great tower, with two of the elite at the keep's door; soldiers
// watch the yard, the inner side of the outer gate, and the wards of the outer castle.
// A post with something built on it is left out.
export function garrisonPosts(st) {
  const { dx: cx, dz: cz, gateOffsetZ = 45 } = st.court;
  const gateGuardZ = cz + Math.max(18, gateOffsetZ - 6);
  const wardRing = Math.min(48, Math.max(22, Math.round(gateOffsetZ * 0.45)));
  const posts = [
    [-2, 9, 'knight'], [2, 9, 'knight'], [0, 0, 'elite'], // where the guards have always stood
    [0, -4, 'king'], [-2, -3, 'elite'], [2, -3, 'elite'],
    [-7, 0, 'soldier'], [7, 0, 'soldier'], [-7, 10, 'soldier'], [7, 10, 'soldier'],
    [cx - 2, gateGuardZ, 'soldier'], [cx + 2, gateGuardZ, 'soldier'],
    [cx - wardRing, cz + wardRing, 'soldier'], [cx + wardRing, cz + wardRing, 'soldier'],
    [cx - wardRing, cz - wardRing, 'soldier'], [cx + wardRing, cz - wardRing, 'soldier'],
  ];
  return posts.filter(([dx, dz]) => {
    const c = st.cells.get(dx + ',' + dz);
    return !c?.obj && !c?.up?.[1]?.obj;
  });
}
