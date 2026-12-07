// Vines that hang down the cliffs of the rugged country. A pure function of the seed, the same for the
// drawing and for the climbing; nothing is saved. A vine hangs the whole height of its face, from the
// lip to the foot, so that it can be climbed from the ground.
import { hash2 } from '../../core/noise.js';

export const VINE_MIN = 3, VINE_MAX = 16; // the height of a face that takes a vine
export const VINE_CHANCE = 1 / 6; // of such faces
// toward the neighbour: 0 +x, 1 -x, 2 +z, 3 -z
export const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Has the cliff face of tile (x, z) toward its neighbour in direction `dir` a vine? null or
// { top, foot, len, dir }: the height of the lip and of the ground below it.
export function vineAt(gen, x, z, dir) {
  const t = gen.tile(x, z);
  // rock country only, and none where it has been cut: a tile the player has changed, or beside one
  if (!t.land || t.water || t.slabs || t.hollows || t.put || t.h0 !== undefined || t.settled || t.path) return null;
  const [dx, dz] = SIDES[dir], n = gen.tile(x + dx, z + dz);
  if (n.water || n.slabs || n.hollows || n.put || n.h0 !== undefined || n.path) return null;
  const drop = t.h - n.h;
  if (drop < VINE_MIN || drop > VINE_MAX) return null;
  if (hash2(x, z, (gen.seed ?? 0) + 510 + dir) >= VINE_CHANCE) return null;
  return { top: t.h, foot: n.h, len: drop, dir };
}
