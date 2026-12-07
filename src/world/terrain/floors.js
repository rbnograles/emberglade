// The floors a body can stand on, for everything that moves: creatures, animals, villagers, mounts.
// One rule for all of them. A tile is a column with floors in it (its surface, the floors of dug
// hollows, the tops of rock over open space); a body whose feet are at some height steps to the
// floor nearest that height, within how far it can climb up and drop down, with room to stand.
import { surfaces, surfaceBelow, ceilingAbove } from './columns.js';
import { rockAt } from './caveview.js';

// The floor of this tile that a body with its feet at `y` can step to, or null when there is none:
// every floor is a cliff too high or too far down to step to, or has no room over it.
//   up      the ledge it can climb
//   down    the drop it will step down
//   height  the clear space it needs over its head
export function floorFor(tile, y, { up = 0.55, down = 0.55, height = 1.5 } = {}) {
  let best = null;
  for (const s of surfaces(tile)) {
    if (s > y + up + 1e-6 || s < y - down - 1e-6) continue;
    if (ceilingAbove(tile, s + 0.01) - s < height - 1e-6) continue;
    if (best === null || Math.abs(s - y) < Math.abs(best - y)) best = s;
  }
  return best;
}

// The floor a body falls or stays on when it has no step to judge by: the highest floor at or below
// its feet (a little more for a step), else the surface.
export function floorBelow(tile, y, up = 0.55) {
  const s = surfaceBelow(tile, y + up);
  return s > -Infinity ? s : tile.h;
}

// Is there open air all the way along the line from one point to another? Rock in the way (the
// roof of a cave, a cliff, the floor of the ledge above) stops it. Points are tile coordinates and
// heights; it is sampled every `step` tiles.
export function lineOpen(gen, x0, y0, z0, x1, y1, z1, step = 0.4) {
  const d = Math.hypot(x1 - x0, z1 - z0);
  for (let t = step; t < d - 0.15; t += step) {
    const k = t / d;
    if (rockAt(gen.tile(Math.floor(x0 + (x1 - x0) * k), Math.floor(z0 + (z1 - z0) * k)), y0 + (y1 - y0) * k)) return false;
  }
  return true;
}
