import { hash2 } from '../../core/noise.js';
import { Vox } from '../engine/voxel.js';
import { STOREY } from '../../world/generation/worldstate.js';
import { CUBE } from '../../world/terrain/columns.js';
import { HOUSE_BLOCKS } from '../../world/settlements/house-pieces.js';

/**
 * Builds true `1 × 1 × 1` cubic world and preview meshes for all solid building walls, logs,
 * foliage cubes, glass blocks, and architectural fittings on Emberglade's `STOREY = 1` grid.
 *
 * How: Sets `CUBES = Math.max(1, Math.round(STOREY / CUBE))` (`1` cube per layer) so every solid wall,
 * log, leaf, and masonry piece renders as a single `8 × 8 × 8` voxel cube at `0.125` (`1 × 1 × 1`).
 * Architectural fittings (`glass_pane`, `*_bars`, `window`, `slit_window`, `arch_bracket`, arches,
 * piers, chimney caps) scale cleanly to `STOREY` (`1.0` tall), while hinged doors (`door`, `*_door`)
 * scale to `DOOR_HEIGHT = 2` blocks so the `1.5`-tall player walks through doorways cleanly.
 * Why: Removes all `1 × 2 × 1` rectangular pillars so every crafted building material matches a true
 * `1 × 1 × 1` Minecraft block in placement previews, inventory icons, and stacked world structures.
 * Benefits:
 * - Zero `1 × 2 × 1` rectangular building blocks anywhere in the game.
 * - Consistent `1 × 1 × 1` stacking across terrain blocks (`lay`) and architectural pieces (`place`).
 * - Doors remain 2-block-tall (`1 × 2 × 0.1875`) Minecraft doorways for natural player headroom.
 */
const CUBES = Math.max(1, Math.round(STOREY / CUBE));
const OLD_STOREY = 1.5; // the legacy height architectural fittings and doors were originally authored for
const DOOR_HEIGHT = 2; // Minecraft 2-block doorway height for the 1.5-tall player

const shade = (hex, k) => {
  const f = (s) => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * k)));
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
const noise = (x, y, z, seed) => hash2(x * 7 + y * 13, z * 11 - y * 5, seed);

// A stack of CUBES blocks; paint(x, y, z, k, top) is asked with y inside its own block (0..7).
function stack(paint, cubes = CUBES, extra = null) {
  const v = new Vox();
  for (let k = 0; k < cubes; k++) {
    v.box(0, k * 8, 0, 7, k * 8 + 7, 7, (x, y, z) => paint(x, y - k * 8, z, k, k === cubes - 1));
  }
  extra?.(v);
  return v.build(0.125, { jitter: 0.04, bottom: true });
}

const planks = ([mid, light, dark]) => (x, y, z) => {
  if (y % 4 === 0) return dark;
  const joint = (x + z + (y >> 2) * 5) % 8 === 0;
  return joint ? dark : (y >> 2) & 1 ? light : mid;
};
const bricks = ([mid, light, mortar], course = 4) => (x, y, z) => {
  if (y % course === 0) return mortar;
  if ((x + z + Math.floor(y / course) * 4) % 8 === 0) return mortar;
  return noise(x, y, z, 29) < 0.3 ? light : mid;
};
const cobbles = ([mid, light, dark], seed) => (x, y, z) => {
  const n = hash2(((x >> 1) * 7 + (y >> 1) * 5), ((z >> 1) * 11 + (y >> 1)), seed);
  if ((x + y + z) % 3 === 0 && n < 0.4) return dark;
  return n > 0.62 ? light : mid;
};
const speckle = (colors, seed) => (x, y, z) => colors[Math.floor(noise(x, y, z, seed) * colors.length) % colors.length];

const STONE_BRICK = [0x9a9fa6, 0xaab0b6, 0x6a6f77];
const BEAM = [0x5b3a24, 0x66432a], PLASTER = [0xeadfc6, 0xe0d3b6, 0xe6d9bd];

// The timber frame of one block: a sill beam, corner posts and plaster between; the top block of
// the storey also carries the head beam.
const timber = (x, y, z, k, top) => {
  const edge = (x === 0 || x === 7) && (z === 0 || z === 7);
  if (y === 0 || (top && y === 7) || edge) return BEAM[(x + y + z) & 1];
  return PLASTER[(x * 3 + y + z * 5) % 3];
};
const brace = (x, y, z, k, top) => {
  const a = k === 0 ? y : 7 - y; // the braces meet in a chevron over the storey
  if ((z === 0 || z === 7) && (x === a || x === 7 - a) && y > 0 && y < 7) return BEAM[0];
  if ((x === 0 || x === 7) && (z === a || z === 7 - a) && y > 0 && y < 7) return BEAM[0];
  return timber(x, y, z, k, top);
};
const logs = (x, y, z) => {
  if (y % 2 === 0 && (x === 0 || x === 7) && (z === 0 || z === 7)) return 0xc89a62; // the cut ends
  return y % 2 ? [0x7a4e2c, 0x6f4628][(x + z) & 1] : [0x6a4226, 0x5e3a21][(x + z) & 1];
};
const stucco = (x, y, z, k) => {
  if (k === 0 && y < 2) return y === 1 && (x + z) % 4 === 0 ? 0x767a82 : [0x9a9fa6, 0x8b9098][(x + z) & 1];
  return [0xf2e6d0, 0xeadbc2, 0xf7efe0][Math.abs(x * 3 + y * 5 + z) % 3];
};
const darkOak = (x, y, z, k, top) => {
  const ring = (top && y === 7) || (k === 0 && y === 0);
  if (ring && x >= 1 && x <= 6 && z >= 1 && z <= 6) return x === 1 || x === 6 || z === 1 || z === 6 ? 0x6e4a2c : 0x9c7248;
  const stripe = (x + z) % 2 === 0;
  return stripe ? 0x3b2615 : noise(x, y, z, 21) < 0.4 ? 0x2d1c0f : 0x4b311c;
};

// Each solid storey piece and the texture of its blocks.
function solidPaints() {
  const out = {
    wood_wall: planks([0xa8743c, 0xb9834a, 0x7c5228]),
    stone_wall: (x, y, z) => (noise(x, y, z, 31) < 0.08 ? 0x698055 : bricks(STONE_BRICK)(x, y, z)),
    brick_wall: bricks([0xb55942, 0xc4674e, 0xd2cabd], 2),
    timber_wall: timber,
    timber_wall_jetty: timber,
    timber_wall_brace: brace,
    log_wall: logs,
    stucco_wall: stucco,
    coral_wall: speckle([0xf0728a, 0xf78fa3, 0xf2a03d], 44),
    dark_oak_log: darkOak,
    glass_block: (x, y, z) => ((x === 0 || x === 7) + (y === 0 || y === 7) + (z === 0 || z === 7) >= 2 ? 0x89b4be : null),
  };
  for (const [id, spec] of Object.entries(HOUSE_BLOCKS)) {
    if (out[id]) continue;
    const { colors, woodStyle, stoneStyle, stairs, door, trapdoor, fence, gate, bars, lantern, nonBlocking, turns } = spec;
    if (stairs || door || trapdoor || fence || gate || bars || lantern || nonBlocking || id === 'arch_bracket' || id === 'pumpkin_block') continue;
    if (turns) continue;
    if (woodStyle) out[id] = planks(colors);
    else if (stoneStyle) {
      if (id === 'cobblestone_wall') out[id] = cobbles(colors, 33);
      else if (id === 'sandstone_wall') out[id] = (x, y, z) => (y % 4 === 0 ? colors[2] : colors[(x + y + z) & 1]);
      else out[id] = bricks([colors[0], colors[1], colors[2]]);
    } else if (id === 'sod_block') out[id] = (x, y, z, k, top) => (top && y >= 6 ? colors[(x + z) & 1] : y === 7 && top ? colors[0] : colors[2]);
    else if (id.endsWith('leaf_block')) out[id] = (x, y, z) => (noise(x, y, z, 61) < 0.18 ? shade(colors[2], 0.85) : colors[(x * 3 + y * 5 + z) % 2]);
    else if (id.startsWith('verdigris_')) {
      out[id] = (x, y, z) => (x === 0 || x === 7 || z === 0 || z === 7 || y === 0 || y === 7 ? colors[2] : colors[(Math.floor(y / 4) + Math.floor((x + z) / 4)) & 1]);
    } else out[id] = speckle(colors, 17);
  }
  return out;
}

// Pieces that fill one 1-block layer (scaled from OLD_STOREY = 1.5 to STOREY = 1).
const STRETCHED = [
  'window', 'window_red', 'window_glass', 'glass_pane', 'glass_pane_clear',
  'slit_window', 'chimney_cap', 'stone_arch', 'stone_pier', 'arch_pilaster', 'arch_pilaster_top', 'corbel_wall',
  'banner_wall', 'banner_wall_blue', 'crest_wall', 'rose_window',
  'great_arch_l', 'great_arch', 'great_arch_r', 'portcullis_l', 'portcullis', 'portcullis_r',
];

// The same model with every height scaled by k.
export function stretchY(model, k) {
  const pos = model.pos.slice();
  for (let i = 1; i < pos.length; i += 3) pos[i] *= k;
  return { ...model, pos };
}

/**
 * Redraws building blocks, walls, fittings, and doors in `m` (after `homesteadModels`) so every
 * block/wall is an exact `1 × 1 × 1` cube, every fitting is `1` block tall, and every door spans `2` blocks.
 *
 * How: Scales 1-block architectural fittings by `STOREY / OLD_STOREY`, scales hinged doors by
 * `DOOR_HEIGHT / OLD_STOREY`, and rebuilds all solid wall/block/log/foliage keys via `stack(paint)`
 * using `CUBES = 1` (`1 × 1 × 1`).
 * Why: Keeps world meshes, placement ghosts, and inventory icons synchronized at true `1 × 1 × 1` scale.
 * Benefits: Eliminates every `1 × 2 × 1` block mismatch without duplicating voxel definitions.
 *
 * @param {Map<string, Object>} m - World voxel model registry populated by `buildModels()`.
 * @returns {void}
 */
export function storeyBlockModels(m) {
  const k = STOREY / OLD_STOREY;
  const doorK = DOOR_HEIGHT / OLD_STOREY;
  const stretch = (id, factor = k) => { if (m.has(id)) m.set(id, stretchY(m.get(id), factor)); };
  for (const id of STRETCHED) stretch(id, k);
  for (const id of ['door', 'door_closed', 'door_open']) stretch(id, doorK);
  for (const [id, spec] of Object.entries(HOUSE_BLOCKS)) {
    if (spec.door) { stretch(id + '_closed', doorK); stretch(id + '_open', doorK); stretch(id, doorK); }
    if (spec.bars) stretch(id, k);
  }
  for (const [id, paint] of Object.entries(solidPaints())) {
    if (id === 'glass_block') {
      const frame = new Vox(), clear = new Vox();
      for (let c = 0; c < CUBES; c++) {
        frame.box(0, c * 8, 0, 7, c * 8 + 7, 7, (x, y, z) => paint(x, y - c * 8, z));
        clear.box(1, c * 8 + 1, 1, 6, c * 8 + 6, 6, 0xc0ebf3);
      }
      for (const [key, cell] of [...frame.m]) if (cell[3] === null) frame.m.delete(key);
      m.set(id, frame.build(0.125, { bottom: true }));
      m.set('glass_block_clear', clear.build(0.125, { jitter: 0 }));
      continue;
    }
    if (id === 'timber_wall_jetty') {
      // the brackets under a jetty reach down and back to the wall below
      m.set(id, stack(paint, CUBES, (v) => {
        for (const x of [0, 7]) v.set(x, -1, 1, BEAM[0]).set(x, -1, 0, BEAM[0]).set(x, -2, 0, BEAM[0]).set(x, -3, 0, BEAM[0]);
      }));
      continue;
    }
    m.set(id, stack(paint));
  }
  // a fieldstone wall is a low wall: one block of cobbles, mossy along its top
  m.set('fieldstone_wall', stack((x, y, z) => {
    if (y === 7) return (x + z) % 3 ? 0x6f8a4a : 0x5f7a3e;
    const n = Math.abs(((x >> 1) * 7 + (y >> 1) * 13 + (z >> 1) * 5) % 9);
    return y % 2 === 0 && x % 2 === 0 ? 0x6e6a62 : n < 2 ? 0x6f8a4a : n < 4 ? 0x8d8a82 : n < 7 ? 0xa29e94 : 0x7d7a72;
  }, 1));
  ruinModels(m);
}

// The stone bricks of a ruined house (world/landmarks.js). Each brick has its own wear: most are
// plain, some are cracked dark across, some are green with moss. Moss also creeps up from the
// ground and sits on every top a brick has lost.
const RUIN_MOSS = [0x6a8150, 0x5b7344, 0x77905a];
const RUIN_CRACK = 0x4f535a;
function ruinBrick(x, y, z, cube, lost = null) {
  const yy = cube * 8 + y; // height in the whole piece, in voxels
  const course = yy >> 2, along = x + z + course * 4; // bricks 8 long, 4 high, laid in a bond
  if (yy % 4 === 0 || along % 8 === 0) return STONE_BRICK[2]; // the mortar
  const brick = Math.floor(along / 8), wear = hash2(brick * 13 + course * 7, (x >> 2) * 5 + (z >> 2) * 3, 83);
  const grain = noise(x, yy, z, 87);
  const top = lost && yy === lost(x, z) - 1; // the top a brick has been left with
  if (top && grain < 0.45) return RUIN_MOSS[Math.floor(grain * 6.6) % 3];
  if (cube === 0 && y < 3 && grain < 0.32 - y * 0.09) return RUIN_MOSS[(x + z) % 3]; // moss from the ground
  if (wear < 0.18) {
    // a cracked brick: darker, a jagged crack running across it
    const crack = (x + z + (yy % 4) * 3 + brick) % 7 === 0 || (grain < 0.12);
    return crack ? RUIN_CRACK : shade(STONE_BRICK[0], 0.88);
  }
  if (wear > 0.86) return grain < 0.55 ? RUIN_MOSS[Math.floor(grain * 5.4) % 3] : STONE_BRICK[0];
  return grain < 0.3 ? STONE_BRICK[1] : STONE_BRICK[0];
}

// A stack of `cubes` ruin bricks. `lost(x, z)`: how many voxels high the piece still stands at each
// column of its top cube (null: none lost).
function ruinStack(cubes, lost = null) {
  const v = new Vox();
  for (let k = 0; k < cubes; k++) {
    for (let y = 0; y < 8; y++) for (let z = 0; z < 8; z++) for (let x = 0; x < 8; x++) {
      if (lost && k * 8 + y >= lost(x, z)) continue;
      v.set(x, k * 8 + y, z, ruinBrick(x, y, z, k, lost));
    }
  }
  return v.build(0.125, { jitter: 0.05, bottom: true });
}

// The top course broken away by bricks: each quarter of the top keeps its height, loses half a
// brick or loses a whole one, with a few chips off the edges.
const brokenTop = (full, quarters, seed) => (x, z) => {
  const drop = quarters[(z >> 2) * 2 + (x >> 2)];
  const edge = x === 0 || x === 7 || z === 0 || z === 7;
  const chip = edge && hash2(x * 3 + z, z * 5 - x, seed) < 0.22 ? 1 : 0;
  return full - Math.min(4, drop + chip);
};

function ruinModels(m) {
  m.set('cracked_brick_wall', ruinStack(CUBES));
  m.set('ruin_wall', ruinStack(CUBES, brokenTop(CUBES * 8, [0, 4, 2, 1], 89)));
  m.set('ruin_stub', ruinStack(1, brokenTop(8, [2, 0, 4, 1], 91)));
}
