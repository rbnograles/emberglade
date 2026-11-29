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

// Down a pit under open sky: is there rock rising over the head within two tiles on at least three
// of the four sides? A lane between two banks is not a pit, and neither is a dip to step out of.
export function sunk(gen, x, z, feet) {
  const y = feet + PLAYER_HEIGHT + 0.25;
  let walls = 0;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let n = 1; n <= 2; n++) {
      if (rockAt(gen.tile(x + dx * n, z + dz * n), y)) {
        walls++;
        break;
      }
    }
  }
  return walls >= 3;
}

// Is there rock within `clear` of a point, to any side of it or above or below?
function crowded(gen, x, y, z, clear) {
  for (const ox of [-clear, clear]) {
    for (const oz of [-clear, clear]) {
      const tile = gen.tile(Math.floor(x + ox), Math.floor(z + oz));
      if (rockAt(tile, y - clear) || rockAt(tile, y) || rockAt(tile, y + clear)) return true;
    }
  }
  return false;
}

// How far back from a point a camera may sit along a direction: as far as it can go, up to `want`,
// while staying `clear` of rock on every side, so that no edge of the view cuts into a wall. It is
// 0 when there is no room at all; the camera is never pushed into rock to keep a distance.
// from: { x, y, z }. dir: a unit vector { x, y, z }.
export function cameraReach(gen, from, dir, want, clear = 0.25) {
  const STEP = 0.125;
  let reach = 0;
  for (let i = 0; ; i++) {
    const d = Math.min(want, i * STEP);
    if (crowded(gen, from.x + dir.x * d, from.y + dir.y * d, from.z + dir.z * d, clear)) return reach;
    reach = d;
    if (d >= want) return want;
  }
}
