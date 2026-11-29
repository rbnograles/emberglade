import { PLAYER_HEIGHT, ceilingAbove, floorOf, solids } from './columns.js';

// Being underground, for the camera and the light: when the character counts as under a roof, how
// far from daylight a spot is, and how far back a camera may sit before it meets rock.
export const ROOF_REACH = 6; // a roof higher than this above the head is sky as far as the camera cares

// Is there rock close overhead for someone whose feet are at this height on this tile?
export function roofed(tile, feet) {
  return ceilingAbove(tile, feet) - (feet + PLAYER_HEIGHT) <= ROOF_REACH;
}

// Is this height on the tile inside rock? Water is not rock; its bed is.
export function rockAt(tile, y) {
  if (!tile.hollows && !tile.slabs) return y < floorOf(tile);
  for (const [lo, hi] of solids(tile)) if (lo < y && y < hi) return true;
  return false;
}

// How far from daylight a spot is: 0 under open sky, a quarter more for each tile to the nearest
// spot in a straight line that is, up to 1 at four tiles or more.
export function gloomAt(gen, x, z, feet) {
  const open = (tx, tz) => ceilingAbove(gen.tile(tx, tz), feet) === Infinity;
  if (open(x, z)) return 0;
  let best = 4;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let n = 1; n < best; n++) {
      const tx = x + dx * n, tz = z + dz * n;
      if (rockAt(gen.tile(tx, tz), feet + 0.25)) break; // a wall: no daylight this way
      if (open(tx, tz)) {
        best = n;
        break;
      }
    }
  }
  return best / 4;
}

// How far back from a point a camera may sit along a direction before it meets rock: a quarter
// tile short of the first rock on the way, up to `want`, and never nearer than `min`.
// from: { x, y, z }. dir: a unit vector { x, y, z }.
export function cameraReach(gen, from, dir, want, min = 0.4) {
  for (let d = 0.25; d <= want + 1e-9; d += 0.25) {
    const x = from.x + dir.x * d, y = from.y + dir.y * d, z = from.z + dir.z * d;
    if (rockAt(gen.tile(Math.floor(x), Math.floor(z)), y)) return Math.max(min, d - 0.25);
  }
  return want;
}
