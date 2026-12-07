import { PLAYER_HEIGHT, ceilingAbove, floorOf, solids } from './columns.js';

// Being underground, for the camera and the light: when the character counts as under a roof, how
// far from daylight a spot is, and where a camera may sit without meeting rock.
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

// Between the walls of a canyon or a gorge under open sky: on two opposite sides, rock rising at
// least half as high above the feet as it is far away, and never less than CANYON_RISE, within
// CANYON_REACH tiles. Low banks beside a lane, a cliff on one side only and a broad valley between
// low hills do not count. Asked along the two axes, which also finds a canyon running across them.
export const CANYON_REACH = 32, CANYON_RISE = 4;
export function walledIn(gen, x, z, feet) {
  const wall = (dx, dz) => {
    for (let n = 1; n <= CANYON_REACH; n++) {
      if (rockAt(gen.tile(x + dx * n, z + dz * n), feet + Math.max(CANYON_RISE, n / 2))) return true;
    }
    return false;
  };
  return (wall(1, 0) && wall(-1, 0)) || (wall(0, 1) && wall(0, -1));
}

// Is the tile rock anywhere across the heights a camera at `y` takes up?
const rockAround = (tile, y, clear) => rockAt(tile, y - clear) || rockAt(tile, y) || rockAt(tile, y + clear);

// Is there rock within `clear` of a point, to any side of it or above or below? Only the tiles the box
// reaches into count: one just touching the face of a wall is clear of it, on either side.
function crowded(gen, x, y, z, clear) {
  for (let tx = Math.floor(x - clear); tx < x + clear; tx++) {
    for (let tz = Math.floor(z - clear); tz < z + clear; tz++) if (rockAround(gen.tile(tx, tz), y, clear)) return true;
  }
  return false;
}

// The point the camera turns about: the head, moved the least that gives it `clear` of rock. Someone
// can stand right up against a wall, or in a passage so low that the roof is just over their head,
// and a camera turning about a point that close to rock would have no room to go anywhere.
// head: { x, y, z }, in open space.
export function cameraPivot(gen, head, clear = 0.25) {
  let { x, y, z } = head;
  const tx = Math.floor(x), tz = Math.floor(z);
  y = Math.min(y, ceilingAbove(gen.tile(tx, tz), y) - clear);
  const rock = (ox, oz) => rockAround(gen.tile(tx + ox, tz + oz), y, clear);
  // off a wall to either side
  if (x - tx < clear && rock(-1, 0)) x = tx + clear;
  else if (tx + 1 - x < clear && rock(1, 0)) x = tx + 1 - clear;
  if (z - tz < clear && rock(0, -1)) z = tz + clear;
  else if (tz + 1 - z < clear && rock(0, 1)) z = tz + 1 - clear;
  // off a corner of rock across the diagonal, whichever way is shorter
  const ox = x - tx < clear ? -1 : tx + 1 - x < clear ? 1 : 0, oz = z - tz < clear ? -1 : tz + 1 - z < clear ? 1 : 0;
  if (ox && oz && rock(ox, oz)) {
    const toX = ox < 0 ? tx + clear : tx + 1 - clear, toZ = oz < 0 ? tz + clear : tz + 1 - clear;
    if (Math.abs(toX - x) < Math.abs(toZ - z)) x = toX;
    else z = toZ;
  }
  return { x, y, z };
}

// Where a camera sits behind a point: it backs away along a direction, up to `want`, staying `clear`
// of rock on every side so that no edge of the view cuts into a wall. Rock in the way does not stop
// it outright: like someone backing down a passage, it slides along a wall, the roof or the floor
// and goes on as far as there is room, and stops only when it can go no way at all. Once it has met
// rock across one way it does not turn back that way, so it cannot wander round a corner out of sight.
// It is never pushed into rock to keep a distance.
// from: { x, y, z }, clear of rock (see cameraPivot). dir: a unit vector { x, y, z }.
// Returns { x, y, z, reach }: where it stopped, and how far along the direction it got.
export function cameraSpot(gen, from, dir, want, clear = 0.25) {
  const STEP = 0.125, at = { x: from.x, y: from.y, z: from.z }, way = { x: dir.x, y: dir.y, z: dir.z };
  let reach = 0;
  while (reach < want) {
    const step = Math.min(STEP, want - reach);
    let moved = false;
    for (const k of ['x', 'z', 'y']) {
      if (!way[k]) continue;
      const was = at[k];
      at[k] += way[k] * step;
      if (crowded(gen, at.x, at.y, at.z, clear)) {
        at[k] = was;
        way[k] = 0;
      } else moved = true;
    }
    if (!moved) break;
    reach += step;
  }
  return { ...at, reach };
}
