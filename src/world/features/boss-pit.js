// A great creature's arena on land is a pit (game/territories.js): a flat floor sunk deeper than the
// creature stands tall, walled by sheer rock, so the fight happens down there and whoever comes for it
// drops in. A raised rim keeps the wall at full height where the land is low, and a narrow stair cut
// outward through the rim is the way back up. The stair lies outside the arena circle, so the creature,
// which never leaves its arena, cannot climb it.
export const PIT_HEADROOM = 2; // tiles of wall above the creature's head
export const PIT_RIM = 4; // tiles of rim at full wall height round the pit
export const PIT_EASE = 10; // tiles over which the rim slopes back down to the land
export const PIT_STAIR_HALF = 1; // the stair is three tiles wide
// the stair's rise for each tile out: under 1 / sqrt(2), so even a diagonal step is one block at most
export const PIT_STAIR_RISE = 0.7;
export const PIT_BASE_REACH = PIT_RIM + PIT_EASE;

// How far past the arena's edge a pit of this depth changes the land: the rim, and the stair to its top.
export const pitReach = (depth) => Math.max(PIT_BASE_REACH, Math.ceil(depth / PIT_STAIR_RISE) + 2);

/**
 * Shapes one tile of a boss pit.
 *
 * @param {object} t - The tile being built (changed in place).
 * @param {{ radius: number, floor: number, depth: number, dist: number, along: number, across: number }} pit
 *   radius: the arena's radius. floor: the floor's height. depth: rim over floor. dist: tiles from the
 *   middle. along / across: the tile's offset on the stair's axis.
 * @returns {object} The same tile.
 */
export function pitGround(t, pit) {
  const { radius: R, floor, depth, dist, along, across } = pit;
  const top = floor + depth;
  if (dist <= R) {
    return Object.assign(t, { h: floor, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, slabs: undefined, land: undefined, path: undefined, cave: undefined, road: false, pit: true });
  }
  if (dist <= R + PIT_RIM) {
    Object.assign(t, { h: t.water ? top : Math.max(t.h, top), bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, slabs: undefined, land: undefined, path: undefined, cave: undefined });
  } else if (dist <= R + PIT_BASE_REACH && !t.water && !t.lava && !t.slabs && !t.land && t.h < top) {
    const k = (dist - R - PIT_RIM) / PIT_EASE;
    t.h += (top - t.h) * (1 - k) * (1 - k);
  }
  // the stair: PIT_STAIR_RISE up for each tile out, cut down through the rim until it meets the ground
  // (past the rim it leaves rugged rock alone: a long stair can reach the next territory's square,
  // whose site is chosen by what its tiles are)
  if (Math.abs(across) <= PIT_STAIR_HALF + 0.5 && along > R && !t.water && !t.lava && !t.land && !t.slabs) {
    const step = floor + Math.ceil((along - R) * PIT_STAIR_RISE);
    if (step <= t.h + 1) t.stair = true; // kept clear of trees and rocks (worldgen.js)
    if (step < t.h) t.h = step;
  }
  return t;
}
