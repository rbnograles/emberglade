// Plans the ruined house and the house after repair.
import { StructureGenerator } from '../settlements/structure-generator.js';
import { placed } from '../settlements/building-kit.js';

// A ruined house: a stone-brick shelter seven tiles square and three storeys high, after the user's
// Minecraft reference. Thick corner piers stand on stair footings. A wide doorway faces the front (+z),
// window holes pierce the back and both sides, and a flat roof covers it, fallen in over the front
// right corner. A buttress of stairs climbs the west wall onto the roof. The loft has fallen in but
// for a beam where a chest still sits, and broken bricks lie in the grass round about. Someone camps
// inside, at a cold hearth under the open sky.
//
// The maps below are the house storey by storey, as seen from above: one row a tile from the back
// (z = -5) to the front (z = 5), one column a tile from x = -5 to x = 5. A storey is two blocks high.
//   B  stone bricks: plain, mossy or cracked     R  broken bricks, the top course partly gone
//   s  broken bricks one block high               > < ^ v  stone-brick stairs, climbing to +x, -x, -z, +z
//   F  (roof map) the stone roof slab
export const RUIN_SPAN = 5; // the maps reach this far from the anchor every way
const RUIN_STOREYS = [
  [ // ground storey
    '...........',
    '..v....vv..',
    '..BBBBBBB<.',
    '..B.....B..',
    '>BB.....B..',
    '..B.....B<.',
    '..B.....B..',
    '..B.....B..',
    '.>BB...BB..',
    '..^^...^...',
    '...........',
  ],
  [ // first storey: the lintel over the doorway, and the window holes at the back and the sides
    '...........',
    '...........',
    '..BBB.BBB..',
    '..B.....B..',
    '.>B.....B..',
    '...........',
    '..B.....R..',
    '..B.....B..',
    '..BBBBBBB..',
    '...........',
    '...........',
  ],
  [ // second storey: the window lintels, the stair onto the roof and the corbels under the east eave
    '...........',
    '...........',
    '..BBBBBBB..',
    '..B.....B<.',
    '..>.....B<.',
    '..B.....B..',
    '..B........',
    '..B.....R..',
    '..BBR..BB..',
    '...........',
    '...........',
  ],
  [ // on the roof: a corner still standing a storey higher, and broken bricks along the edges
    '...........',
    '...........',
    '..Bs....s..',
    '..s........',
    '...........',
    '........s..',
    '...........',
    '..s........',
    '..s........',
    '...........',
    '...........',
  ],
];
const RUIN_ROOF = [ // the roof slab, on top of the second storey
  '...........',
  '...........',
  '..FFFFFFF..',
  '..FFFFFFFF.',
  '...FFFFFFF.', // open over the stair at (-3, -1), for the head of whoever climbs it
  '..FFFFF.F..',
  '..FFF......',
  '..FFF......',
  '..FF.......',
  '...........',
  '...........',
];
const RUIN_ROOF_LEVEL = 6; // 3 two-block room storeys on STOREY = 1
const RUIN_LOFT_LEVEL = 2; // 1 two-block room storey up
const STAIR_TURN = { '>': 0, v: 1, '<': 2, '^': 3 }; // the way each stair climbs (rotation)
const RUIN_LOFT = [[1, -2], [1, -1], [0, -1], [-1, -1], [-2, -1], [-1, -2], [-2, -2], [0, 0], [-1, 0]]; // the beams left
const RUIN_DEBRIS = [[2, 2], [2, 1], [-5, 2], [5, -2], [4, 2], [3, 5]]; // broken bricks fallen from the roof
const RUIN_WEST_STAIRS = [
  [-4, 3, 0, 3], [-4, 2, 1, 3], [-4, 1, 2, 3], [-4, 0, 3, 3],
  [-3, -1, 4, 0], [-2, -1, 5, 0],
]; // walkable 6-step 1x1x1 west buttress climbing 0..6 onto the roof (with landing at (-4, -1, 4))

// Every non-empty mark of one map: [dx, dz, mark].
function* marks(map) {
  for (let r = 0; r < map.length; r++) {
    for (let c = 0; c < map[r].length; c++) if (map[r][c] !== '.') yield [c - RUIN_SPAN, r - RUIN_SPAN, map[r][c]];
  }
}

export class RuinGenerator extends StructureGenerator {
  static layout(plan, rand) {
    const turn = () => Math.floor(rand() * 4); // broken pieces lie any way round, so no two look the same
    const bricks = () => {
      const roll = rand();
      return roll < 0.5 ? 'stone_brick_wall' : roll < 0.75 ? 'cracked_brick_wall' : 'stone_wall';
    };
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) plan.at(dx, dz).floor = 'stone_floor';
    RUIN_STOREYS.forEach((map, s) => {
      const lo = s * 2, hi = lo + 1;
      for (const [dx, dz, mark] of marks(map)) {
        if (mark === 'B') {
          plan.level(dx, dz, lo).obj = placed(bricks());
          plan.level(dx, dz, hi).obj = placed(bricks());
        } else if (mark === 'R') {
          plan.level(dx, dz, lo).obj = placed(bricks());
          plan.level(dx, dz, hi).obj = placed('ruin_wall', { rotation: turn() });
        } else if (mark === 's') {
          plan.level(dx, dz, lo).obj = placed('ruin_stub', { rotation: turn() });
        } else {
          // Skip the old 3-step west buttress so the 6-step 1x1x1 buttress replaces it cleanly
          if ((dx === -5 && dz === -1 && s === 0) || (dx === -4 && dz === -1 && s === 1) || (dx === -3 && dz === -1 && s === 2)) continue;
          plan.level(dx, dz, s === 0 ? lo : hi).obj = placed('stone_brick_stairs', { rotation: STAIR_TURN[mark] });
        }
      }
    });
    for (const [dx, dz] of marks(RUIN_ROOF)) {
      if ((dx === -3 || dx === -2) && dz === -1) continue; // headroom above the west stair top
      plan.up(dx, dz, RUIN_ROOF_LEVEL).floor = 'stone_floor';
    }
    plan.up(-4, -1, 4).floor = 'stone_floor';
    for (const [dx, dz, l, rot] of RUIN_WEST_STAIRS) plan.level(dx, dz, l).obj = placed('stone_brick_stairs', { rotation: rot });
    for (const [x, z] of RUIN_DEBRIS) plan.at(x, z).obj = placed('ruin_stub', { rotation: turn() });
    // a 2-step 1x1x1 stair to the beams left of the loft (layer 2), and the chest on them
    plan.at(1, 0).obj = placed('stone_stairs', { rotation: 3 });
    plan.up(1, -1, 1).obj = placed('stone_stairs', { rotation: 3 });
    for (const [x, z] of RUIN_LOFT) if (!(x === 1 && z === -1)) plan.up(x, z, RUIN_LOFT_LEVEL).floor = 'wood_floor';
    plan.up(0, 0, RUIN_LOFT_LEVEL).obj = placed('treasure_chest', { tier: 1 });
    plan.at(0, 1).obj = placed('ruin_hearth'); // a cold hearth: lit again with stone and wood, it restores the house
    // stones in the grass, off the footings and the way in at the door
    for (let dz = -RUIN_SPAN; dz <= RUIN_SPAN; dz++) for (let dx = -RUIN_SPAN; dx <= RUIN_SPAN; dx++) {
      const out = Math.max(Math.abs(dx), Math.abs(dz)) >= 4, door = Math.abs(dx) <= 1 && dz > 0;
      if (out && !door && !plan.cells.get(dx + ',' + dz)?.obj && rand() < 0.12) plan.at(dx, dz).obj = { t: rand() < 0.5 ? 'boulder' : 'pebble' };
    }
  }
}


// The ruined house as it was before it fell: whole walls of stone brick, glazed windows, a door, a
// loft with a bed, a chest and lanterns, and a flat roof behind a parapet, reached by the stair on the
// west wall. What the player lays down in its place when they restore it (see Game.restoreRuin).
// Cells keyed "dx,dz" as in a plan. A piece of { t: 'empty' } clears what the ruin had there.
export class RestoredRuinGenerator extends StructureGenerator {
  static layout(plan) {
    const wall = () => placed('stone_brick_wall');
    const ring = (dx, dz) => Math.max(Math.abs(dx), Math.abs(dz)) === 3;
    const windows = { '0,-3': 3, '-3,0': 2, '3,0': 0 }; // on the first storey (layers 2..3), facing out
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const key = dx + ',' + dz;
      plan.at(dx, dz).floor = 'stone_floor';
      if (key !== '-3,-1' && key !== '-2,-1') plan.up(dx, dz, RUIN_ROOF_LEVEL).floor = 'stone_floor';
      if (!ring(dx, dz)) continue;
      // Ground storey (layers 0..1): 2-block-tall door at (0, 3) with layer 1 open
      plan.at(dx, dz).obj = key === '0,3' ? placed('door', { rotation: 0 }) : wall();
      plan.up(dx, dz, 1).obj = key === '0,3' ? { t: 'empty' } : wall();
      // Loft storey (layers 2..3): wainscoting at layer 2, glazed window at layer 3
      plan.up(dx, dz, 2).obj = wall();
      plan.up(dx, dz, 3).obj = key in windows ? placed('window', { rotation: windows[key] }) : wall();
      // Upper storey (layers 4..5): west stair climbs through (-3, -1) at layer 4
      plan.up(dx, dz, 4).obj = key === '-3,-1' ? placed('stone_brick_stairs', { rotation: 0 }) : wall();
      plan.up(dx, dz, 5).obj = key === '-3,-1' ? { t: 'empty' } : wall();
      if (key !== '-3,-1') plan.up(dx, dz, RUIN_ROOF_LEVEL).obj = placed('battlement'); // open where the stair comes up
    }
    // the loft (layer 2) over all the house except the 2-tile stairwell (1, 0) -> (1, -1)
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      if (dx === 1 && (dz === 0 || dz === -1)) plan.up(dx, dz, RUIN_LOFT_LEVEL); // listed with no floor: its headroom is cleared
      else plan.up(dx, dz, RUIN_LOFT_LEVEL).floor = 'wood_floor';
    }
    for (const [x, z] of RUIN_DEBRIS) if (!ring(x, z) && Math.max(Math.abs(x), Math.abs(z)) < 3) plan.at(x, z).obj = { t: 'empty' };
    plan.at(1, 0).obj = placed('stone_stairs', { rotation: 3 });
    plan.up(1, -1, 1).obj = placed('stone_stairs', { rotation: 3 });
    plan.up(-2, -1, 5).obj = placed('stone_brick_stairs', { rotation: 0 });
    plan.at(-1, 1).obj = placed('campfire'); // beside the way in from the door, not in it, and off the stair and its foot
    plan.at(-2, -2).obj = placed('table');
    plan.at(2, -2).obj = placed('lantern');
    plan.up(0, 1, RUIN_LOFT_LEVEL).obj = placed('bed'); // off the way from the stair to the beams at the back
    plan.up(1, 1, RUIN_LOFT_LEVEL).obj = placed('chest');
    plan.up(-1, 1, RUIN_LOFT_LEVEL).obj = placed('lantern');
    plan.up(2, -2, RUIN_ROOF_LEVEL).obj = placed('lantern');
  }
}



export const ruinWhole = () => RestoredRuinGenerator.generate().cells;
