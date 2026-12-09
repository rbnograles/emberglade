// What stands inside a building (furniture, inner stairs and floors) or deep in a cave. Nobody outside
// can see it, so the chunks draw it only while the player is indoors or underground near it, and the
// distant ring never draws it.
import { OBJECTS } from '../../world/features/objects.js';
import { TOP_LEVEL } from '../../world/generation/worldstate.js';
import { ceilingAbove } from '../../world/terrain/columns.js';

// How far a room may reach, in tiles, from a spot to its wall. Past that the spot counts as open.
const REACH = 32;
// How far, in tiles, open sky must be from a spot under rock before the spot counts as deep: nearer
// than this, it can be seen from outside through the cave mouth.
const MOUTH = 3;

// The pieces that make a building's shell (walls, blocks, windows, doors, gates, fences): seen from
// outside, so always drawn.
export const shellPiece = (t) => {
  const od = OBJECTS[t];
  return t === 'door' || t === 'gate' || t === 'fence' || !!(od?.block || od?.door || od?.gate || od?.fence);
};

// -> indoors(x, z, level): is this storey of the tile under cover and walled in on all four sides
// (walls, windows or doors, met before the cover ends)? Worked out once a tile and storey.
export function indoorTest(world) {
  const objAt = (x, z, level) => (level ? world.cell(x, z, level)?.obj : world.get(x, z));
  const levelsAt = (x, z) => (world.upperLevelsAt ? world.upperLevelsAt(x, z) : Array.from({ length: TOP_LEVEL }, (_, i) => i + 1));
  const coverMemo = new Map(), wallMemo = new Map(), memo = new Map();
  // a roof over this storey, or a floor or roof on any storey above it
  const covered = (x, z, level) => {
    const key = x + ',' + z + ',' + level;
    let v = coverMemo.get(key);
    if (v === undefined) {
      v = !!world.getRoof?.(x, z, level);
      if (!v) {
        for (const k of levelsAt(x, z)) {
          if (k > level && (world.getFloor?.(x, z, k) || world.getRoof?.(x, z, k))) {
            v = true;
            break;
          }
        }
      }
      coverMemo.set(key, v);
    }
    return v;
  };
  // Walk from the tile toward (dx, dz) under cover until a wall or open ground. Each covered tile on
  // the way gets the same answer (is there a wall past it?), so the whole walk is kept at once.
  const walled = (x, z, level, dx, dz) => {
    const tag = ',' + level + ',' + dx + ',' + dz, run = [];
    let v = false;
    for (let n = 1; n <= REACH; n++) {
      const tx = x + dx * n, tz = z + dz * n, o = objAt(tx, tz, level);
      if (o && shellPiece(o.t)) {
        v = true;
        break;
      }
      if (!covered(tx, tz, level)) break;
      const key = tx + ',' + tz + tag, known = wallMemo.get(key);
      if (known !== undefined) {
        v = known;
        break;
      }
      run.push(key);
    }
    for (const key of run) wallMemo.set(key, v);
    return v;
  };
  return (x, z, level) => {
    const key = x + ',' + z + ',' + level;
    let v = memo.get(key);
    if (v === undefined) {
      v = covered(x, z, level) && walled(x, z, level, 1, 0) && walled(x, z, level, -1, 0)
        && walled(x, z, level, 0, 1) && walled(x, z, level, 0, -1);
      memo.set(key, v);
    }
    return v;
  };
}

// -> deep(x, z, y): is this height on the tile under rock, with no open sky within MOUTH tiles in a
// straight line along x or z? Worked out once a tile and height.
export function deepTest(gen) {
  const memo = new Map();
  const open = (x, z, y) => ceilingAbove(gen.tile(x, z), y) === Infinity;
  return (x, z, y) => {
    const key = x + ',' + z + ',' + y;
    let v = memo.get(key);
    if (v === undefined) {
      const at = y + 0.05;
      v = !open(x, z, at);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        for (let n = 1; v && n <= MOUTH; n++) if (open(x + dx * n, z + dz * n, at)) v = false;
      }
      memo.set(key, v);
    }
    return v;
  };
}
