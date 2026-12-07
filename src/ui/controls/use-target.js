// What Use acts on: of everything at hand, the thing in front of the character. Something the
// character stands on is in front of them; otherwise it is the nearest, with things off to the side
// or behind counted as further away. Pure, so the Use button's word and the key always agree.

const TURN = 1.4; // tiles further away a thing beside the character counts; one behind, twice that

// How far a point is from a tile's square: 0 standing on the tile.
export const tileGap = (x, z, px, pz) => Math.hypot(Math.max(x - px, 0, px - x - 1), Math.max(z - pz, 0, pz - z - 1));

// candidates: [{ x, z, gap }], (x, z) the thing's middle and gap how far the character is from its
// edge (0 on or in it). facing: the character's heading, 0 toward +z. Returns the one in front, or null.
export function inFront(candidates, px, pz, facing) {
  const fx = Math.sin(facing), fz = Math.cos(facing);
  let best = null, bestScore = Infinity;
  for (const c of candidates) {
    const dx = c.x - px, dz = c.z - pz, d = Math.hypot(dx, dz);
    // underfoot comes first (of two, the nearer middle); then the gap plus how far round it is
    const score = c.gap <= 0 ? d * 1e-3 - 1 : c.gap + (1 - (d ? (dx * fx + dz * fz) / d : 1)) * TURN;
    if (score < bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}
