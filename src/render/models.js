import { ROOF_COURSES, SPIRES } from '../world/castle-roofs.js';
import { HOUSE_BLOCKS } from '../world/house-pieces.js';
import { BUILDING_BLOCKS, LEGACY_FLOOR_BLOCKS } from '../world/blocks.js';
import { homesteadModels, stairModel } from './homestead.js';
import { addFieldModels, addFieldItemModels } from './fieldmodels.js';
import { addBowModels } from './bowmodels.js';
import { addVehicleModels } from './vehiclemodels.js';
import { addMountModels } from './mounts.js';
import { addArmourModels } from './armour-models.js';
import { KEEPERS, carvingId } from '../game/keepers.js';
import { keeperModel } from './keeper-models.js';
import { Vox } from './voxel.js';
import { hash2 } from '../core/noise.js';
import { OUTFIT_LIST, RARITIES } from '../game/outfits.js';
import { ITEMS } from '../game/items.js';
import { MC_PX } from '../world/materials.js';

const TRUNK = 0x6b4b2a, TRUNK_DARK = 0x563a20, TRUNK_LIGHT = 0x7e5a36, TRUNK_RING = 0xc89e64;
const BIRCH_BARK = 0xe8e4d8, BIRCH_FLECK = 0x44423e;
const SPRUCE_BARK = 0x3f2a1a, SPRUCE_DARK = 0x312014;
const CHERRY_BARK = 0x4c3035, CHERRY_DARK = 0x392327;
const WOOD = 0xa8743c, WOOD_DARK = 0x8a5a2c, WOOD_LIGHT = 0xd9a066;
const GREENS = [0x5fb04a, 0x6cc257, 0x4f9c3f];
const GRAYS = [0x8f949b, 0x9fa4ab, 0x7d8289];
const DEEPSLATE = [0x4c4f57, 0x585c65, 0x40434a];

// Colour function: mostly a random pick from `palette`, sometimes `accent`.
const mix = (palette, seed, accent = null, chance = 0) => (x, y, z) => {
  if (accent !== null && hash2(x * 3 + y, z * 5 - y, seed + 5) < chance) return accent;
  return palette[(hash2(x * 7 + y * 3, z * 5 + y, seed) * palette.length) | 0];
};

/**
 * Stamps one full `1 × 1 × 1` Minecraft block (4×4×4 sub-voxels at `size = 0.25`) centered on the
 * tile grid so block `(0, 0, 0)` spans `[-0.5, +0.5]` in X/Z and `[0, 1]` in Y.
 *
 * How: Fills `[bx * 4 - 2 .. bx * 4 + 1]` in X/Z and `[by * 4 .. by * 4 + 3]` in Y inside `v`.
 * Why: Multi-block Minecraft trees need exact integer block coordinates (`1.0` per block) with
 * rich sub-voxel pixel texture detail while keeping mesh vertex counts lightweight in dense forests.
 * Benefits: Every trunk aligns 1:1 with the tile grid even when asymmetric branches are added.
 *
 * @param {Vox} v - Target voxel builder.
 * @param {number} bx - Block X offset (`0` = tile center).
 * @param {number} by - Block Y level (`0` = ground level).
 * @param {number} bz - Block Z offset (`0` = tile center).
 * @param {number|Function} color - Hex color or `(x, y, z) => hex` shader.
 * @returns {Vox} The mutated `Vox` builder.
 */
function mcBlock(v, bx, by, bz, color) {
  return v.box(bx * 4 - 2, by * 4, bz * 4 - 2, bx * 4 + 1, by * 4 + 3, bz * 4 + 1, color);
}

/**
 * Creates a Minecraft-style log bark color sampler for oak, birch, spruce, cherry, or charred trunks.
 *
 * How: Evaluates sub-voxel `(x, y, z)` coordinates to render vertical oak/spruce/cherry bark grain,
 * horizontal dark flecks on birch, and pale end-grain rings on cut horizontal tops/bottoms.
 * Why: Differentiates regional tree species with recognizable Minecraft log block textures.
 * Benefits: Pure procedural palette function with zero texture-atlas overhead.
 *
 * @param {'oak'|'birch'|'spruce'|'cherry'|'dead'} kind - Bark style.
 * @param {number} seed - Deterministic hash seed.
 * @returns {(x: number, y: number, z: number) => number} Color function.
 */
function barkPaint(kind, seed) {
  if (kind === 'birch') {
    return (x, y, z) => {
      if ((y & 3) === 3 && (x & 3) >= -1 && (x & 3) <= 0 && (z & 3) >= -1 && (z & 3) <= 0) return TRUNK_RING;
      return hash2(x * 5 + z * 3, y * 11, seed + 2) < 0.22 ? BIRCH_FLECK : (x + z) & 1 ? BIRCH_BARK : 0xd9d2c3;
    };
  }
  if (kind === 'spruce') {
    return (x, y, z) => ((x + z) & 1 ? SPRUCE_BARK : hash2(x * 3, y * 2 + z, seed) < 0.4 ? SPRUCE_DARK : 0x523823);
  }
  if (kind === 'cherry') {
    return (x, y, z) => (hash2(x * 5 + z, y * 3, seed) < 0.38 ? CHERRY_DARK : (x + y) & 1 ? CHERRY_BARK : 0x5e3b42);
  }
  if (kind === 'dead') {
    return (x, y, z) => (hash2(x * 7 + y, z * 5, seed) < 0.38 ? 0x241f23 : (x + z) & 1 ? 0x3a3236 : 0x483f44);
  }
  return (x, y, z) => {
    const stripe = Math.abs(x * 3 + z * 5) % 4;
    if (stripe === 0) return TRUNK_DARK;
    return hash2(x * 3 + z, y * 2, seed) < 0.34 ? TRUNK_LIGHT : TRUNK;
  };
}

/**
 * Builds a Minecraft-structured deciduous tree (`1 × 1` full-block log trunk + tiered block canopy).
 *
 * How: Assembles exact `1 × 1 × 1` log and leaf blocks via `mcBlock()` at `size = 0.25`:
 * - Shape 0 (Classic Oak/Birch, 7 blocks tall): 5-block trunk + `5×5×2` lower canopy (notched
 *   corners) + `3×3` upper canopy + `+` cross crown.
 * - Shape 1 (Tall Oak/Birch, 9 blocks tall): 7-block trunk + `5×5×2` lower canopy + `3×3` + `+` crown.
 * - Shape 2 (Branching Big Oak/Blossom, 8 blocks tall): 5-block trunk + two diagonal `1×1` log
 *   branches carrying clustered `3×3` block crowns under the main canopy.
 * Why: Replaces blobby non-grid trees (`TREE_SIZE = 0.3`) with true Minecraft block proportions so
 * trunks are `1 × 1` tiles wide and players walk cleanly beneath the 3-block canopy clearance.
 * Benefits: Crisp Minecraft forest silhouettes aligned 1:1 with the world block grid.
 *
 * @param {number[]} leaves - Leaf hex palette.
 * @param {number} seed - Deterministic hash seed.
 * @param {number|null} [accent=null] - Optional fruit/blossom accent color.
 * @param {number} [shape=0] - Structural variant (`0`, `1`, or `2`).
 * @param {'oak'|'birch'|'cherry'} [bark='oak'] - Log bark style.
 * @returns {ReturnType<Vox['build']>} Built tree mesh.
 */
function tree(leaves, seed, accent = null, shape = 0, bark = 'oak') {
  // 4-tone dithered Minecraft pixel foliage: sunlit crown highlights + midtone + interior leaf shadow crevices
  const leaf = (x, y, z) => {
    if (accent !== null && hash2(x * 3 + y, z * 5 - y, seed + 5) < 0.055) return accent;
    const r = hash2(x * 7 + y * 3, z * 5 + y, seed + shape * 31);
    if (r < 0.18 && (x + y + z) % 2 === 0) return tone(leaves[0], 0.72); // deep leaf pocket shadow
    if (r > 0.84 && (y & 3) === 3) return tone(leaves[1] ?? leaves[0], 1.15); // sunlit top leaf pixel
    return leaves[(r * leaves.length) | 0];
  };
  const log = barkPaint(bark, seed + shape * 17);
  const v = new Vox();
  const putLeafLayer = (by, r, dropCorners = false, skipChance = 0) => {
    for (let bz = -r; bz <= r; bz++) for (let bx = -r; bx <= r; bx++) {
      const corner = Math.abs(bx) === r && Math.abs(bz) === r;
      if (corner && (dropCorners || (skipChance > 0 && hash2(bx + 7, bz + by * 13, seed + shape) < skipChance))) continue;
      mcBlock(v, bx, by, bz, leaf);
    }
  };
  const putCross = (by, cx = 0, cz = 0) => {
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) mcBlock(v, cx + dx, by, cz + dz, leaf);
  };

  if (shape === 1) {
    // Tall Minecraft Birch / Maple (9 blocks tall, 1x1 trunk up to y=6)
    putLeafLayer(5, 2, false, 0.35);
    putLeafLayer(6, 2, true);
    putLeafLayer(7, 1, false, 0.25);
    putCross(8);
    for (let by = 0; by <= 6; by++) mcBlock(v, 0, by, 0, log);
  } else if (shape === 2) {
    // Branching Big Oak / Cherry Blossom (8 blocks tall, 1x1 trunk with blocky branches)
    for (let bz = -1; bz <= 1; bz++) for (let bx = -1; bx <= 1; bx++) {
      if (Math.abs(bx) + Math.abs(bz) <= 1) mcBlock(v, -2 + bx, 5, bz, leaf);
      if (Math.abs(bx) + Math.abs(bz) <= 1) mcBlock(v, 2 + bx, 4, 1 + bz, leaf);
    }
    putLeafLayer(4, 2, true);
    putLeafLayer(5, 2, false, 0.3);
    putLeafLayer(6, 1, false, 0.2);
    putCross(7);
    for (let by = 0; by <= 4; by++) mcBlock(v, 0, by, 0, log);
    mcBlock(v, -1, 3, 0, log);
    mcBlock(v, -2, 4, 0, log);
    mcBlock(v, 1, 3, 0, log);
    mcBlock(v, 2, 3, 1, log);
  } else {
    // Classic Minecraft Oak (7 blocks tall, 1x1 trunk, 3-block clearance beneath canopy)
    putLeafLayer(3, 2, false, 0.35);
    putLeafLayer(4, 2, true);
    putLeafLayer(5, 1, false, 0.25);
    putCross(6);
    for (let by = 0; by <= 4; by++) mcBlock(v, 0, by, 0, log);
  }
  return v.build(0.25, { center: false });
}

/**
 * Builds a Minecraft Taiga Spruce / Snowy Spruce tree (`1 × 1` spruce trunk + tiered needle rings).
 *
 * How: Stacks alternating diamond/cross Minecraft spruce leaf layers (`5×5` notched, `3×3`, `1×1`
 * spire) around a `1 × 1` dark spruce log column. When `snowy` is true, adds a `4/16` (`1`-subvoxel)
 * white Minecraft snow cap on top of every leaf block exposed to the sky.
 * Why: Gives pine and snowy-pine forests true Minecraft Taiga structure and block-aligned snow caps.
 * Benefits: Matches exact `1 × 1` trunk scale with distinct standard (`9` blocks) and tall (`11` blocks) forms.
 *
 * @param {boolean} [snowy=false] - Whether to cap exposed leaves with snow layers.
 * @param {boolean} [slim=false] - Tall slender Taiga spruce variant.
 * @returns {ReturnType<Vox['build']>} Built spruce mesh.
 */
function pine(snowy = false, slim = false) {
  const v = new Vox();
  const green = mix([0x2d6e42, 0x367d4c, 0x255e37], 3);
  const snow = mix([0xf4f8fb, 0xe6eff5], 5);
  const log = barkPaint('spruce', slim ? 29 : 19);
  const leafSet = new Set();
  const key = (x, y, z) => `${x},${y},${z}`;
  const addLeaf = (bx, by, bz) => {
    leafSet.add(key(bx, by, bz));
    mcBlock(v, bx, by, bz, green);
  };
  const ring = (by, r, crossOnly = false) => {
    for (let bz = -r; bz <= r; bz++) for (let bx = -r; bx <= r; bx++) {
      if (crossOnly && Math.abs(bx) + Math.abs(bz) > r) continue;
      if (r >= 2 && Math.abs(bx) === r && Math.abs(bz) === r) continue;
      addLeaf(bx, by, bz);
    }
  };
  const layers = slim
    ? [[3, 2, false], [4, 1, false], [5, 2, true], [6, 1, false], [7, 1, true], [8, 1, false], [9, 1, true], [10, 0, false]]
    : [[2, 2, false], [3, 1, false], [4, 2, false], [5, 1, false], [6, 1, true], [7, 1, false], [8, 0, false]];
  for (const [by, r, cross] of layers) ring(by, r, cross);
  const topLog = slim ? 8 : 6;
  for (let by = 0; by <= topLog; by++) mcBlock(v, 0, by, 0, log);
  if (snowy) {
    for (const k of leafSet) {
      const [bx, by, bz] = k.split(',').map(Number);
      if (!leafSet.has(key(bx, by + 1, bz))) {
        v.box(bx * 4 - 2, (by + 1) * 4, bz * 4 - 2, bx * 4 + 1, (by + 1) * 4, bz * 4 + 1, snow);
      }
    }
  }
  return v.build(0.25, { center: false });
}

/**
 * Builds a Minecraft Sweet Berry Bush (`14/16 × 14/16 × 14/16` crossed-leaf shrub on the `1/16` grid).
 *
 * How: Sculpted on `MC_PX = 1/16` (`-7..6` in X/Z, `0..13` in Y) as intersecting vertical foliage
 * planes with notched silhouettes and bright berry clusters when `berries` is true.
 * Why: Replaces round voxel blobs with authentic Minecraft bush proportions and pixel readability.
 * Benefits: Matches `MC_DIMENSIONS.bush` (`14×14×14 px`) and preserves clear visual feedback between
 * ripe and picked bushes.
 *
 * @param {boolean} berries - Whether ripe red berries are visible.
 * @returns {ReturnType<Vox['build']>} Built bush mesh.
 */
function bush(berries) {
  const v = new Vox();
  const leaf = mix([0x3b7a38, 0x4c9444, 0x2f682d], 9, berries ? 0xd92b4b : null, 0.14);
  for (let y = 0; y < 14; y++) {
    const reach = y === 0 ? 5 : y <= 10 ? 6 : 5;
    for (let i = -reach - 1; i <= reach; i++) {
      if (y >= 12 && Math.abs(i) >= 5) continue;
      v.set(i, y, -1, leaf).set(i, y, 0, leaf);
      v.set(-1, y, i, leaf).set(0, y, i, leaf);
      if (y >= 2 && y <= 11 && Math.abs(i) <= 5) {
        v.set(i, y, i, leaf).set(i, y, -1 - i, leaf);
      }
    }
  }
  return v.build(MC_PX, { center: false });
}

/**
 * Builds a Minecraft-style glowing mushroom cluster (`10/16 × 9/16 × 10/16` on the `1/16` grid).
 *
 * How: Places a central pale stalk with an overhanging stepped cyan-glow cap plus a smaller side
 * mushroom on exact `MC_PX = 1/16` coordinates.
 * Why: Matches Minecraft's pixelated mushroom geometry while keeping Emberglade's cave glowcap look.
 * Benefits: Clean `10×9×10 px` footprint aligned to `MC_DIMENSIONS.glowcap`.
 *
 * @returns {ReturnType<Vox['build']>} Built glowcap mesh.
 */
function glowcap() {
  const v = new Vox();
  const stem = 0xe8e3d2;
  const cap = mix([0x4de8c2, 0x38cfa9, 0x7affdc], 41, 0xc8fff2, 0.2);
  v.box(-1, 0, -1, 0, 4, 0, stem)
    .box(-4, 5, -4, 3, 6, 3, cap)
    .box(-3, 7, -3, 2, 8, 2, cap);
  // Smaller companion cap inside the 10x9x10 footprint
  v.box(3, 0, 2, 3, 2, 2, stem).box(2, 3, 1, 4, 4, 3, cap);
  v.box(-5, 0, 2, -5, 1, 2, stem).box(-5, 2, 1, -4, 3, 3, cap);
  return v.build(MC_PX, { center: false });
}

/**
 * Builds a Minecraft clinging vine sheet (`16/16` wide × `3` blocks tall × `1/16` thick).
 *
 * How: Lays a `1 px` thin vertical leaf lattice (`x ∈ [-8..7]`, `y ∈ [0..47]`, `z = 0`) at `MC_PX`
 * with natural vine gaps and hanging tendrils.
 * Why: Matches Minecraft's flat `1/16`-thick vine blocks clinging cleanly to vertical rock cliffs.
 * Benefits: Crisp 16px pixel pattern across the full 3-block drop (`48 px`).
 *
 * @returns {ReturnType<Vox['build']>} Built vine mesh.
 */
function vine() {
  const v = new Vox();
  const leaf = mix([0x448f35, 0x56a844, 0x37782c], 55);
  for (let y = 0; y < 48; y++) {
    for (let x = -8; x <= 7; x++) {
      const strand = Math.abs(x + Math.round(Math.sin(y * 0.35))) % 5 === 0;
      const cluster = hash2(x + 11, y * 3 + 7, 57) < (y > 4 ? 0.42 : 0.22);
      if (strand || cluster) v.set(x, y, 0, leaf);
    }
  }
  return v.build(MC_PX, { center: false });
}

/**
 * Builds a Minecraft pixel-grid flower (`8/16 × 12/16 × 8/16` on `MC_PX = 1/16`).
 *
 * How: Sculpts distinct Minecraft silhouettes by petal color (Poppy, Oxeye Daisy, Allium, Dandelion)
 * with leafy stems and crossed pixel blossoms centered in `[-4..3] × [0..11] × [-4..3]`.
 * Why: Upgrades generic cross flowers to recognizable Minecraft botanical pixel structures.
 * Benefits: Exact `8×12×8 px` footprint matching `MC_DIMENSIONS.flower`.
 *
 * @param {number} color - Petal hex color.
 * @param {number} [kind=0] - Flower variant (`0` poppy, `1` daisy, `2` allium, `3` dandelion).
 * @returns {ReturnType<Vox['build']>} Built flower mesh.
 */
function flower(color, kind = 0) {
  const v = new Vox();
  const stem = 0x458f37, leaf = 0x5eb84c;
  if (kind === 2) {
    // Allium: tall stem + blocky spherical blossom
    v.box(-1, 0, -1, 0, 7, 0, stem).set(1, 2, 0, leaf).set(-2, 4, 0, leaf);
    v.box(-3, 7, -3, 2, 10, 2, mix([color, 0xc39bf0, 0x9164cc], 14))
      .box(-2, 11, -2, 1, 11, 1, 0xd8beff);
  } else if (kind === 1) {
    // Oxeye Daisy: straight stem + white petal ring + yellow center
    v.box(-1, 0, -1, 0, 8, 0, stem).box(1, 2, 0, 2, 3, 0, leaf).box(-3, 4, 0, -2, 5, 0, leaf);
    v.box(-1, 9, -1, 0, 10, 0, 0xf7d94c)
      .box(-4, 9, -1, -2, 10, 0, color).box(1, 9, -1, 3, 10, 0, color)
      .box(-1, 9, -4, 0, 10, -2, color).box(-1, 9, 1, 0, 10, 3, color)
      .box(-2, 11, -2, 1, 11, 1, color);
  } else if (kind === 3) {
    // Dandelion: compact stem + bright golden pixel cluster
    v.box(-1, 0, -1, 0, 6, 0, stem).box(-2, 2, 0, -2, 3, 0, leaf).box(1, 3, 0, 1, 4, 0, leaf);
    v.box(-3, 7, -3, 2, 9, 2, mix([color, 0xf7db54, 0xe8b82e], 19))
      .box(-2, 10, -2, 1, 11, 1, 0xffe875);
  } else {
    // Poppy: slight curve stem + cupped crimson petals + dark seed center
    v.box(-1, 0, -1, 0, 6, 0, stem).box(1, 3, 0, 2, 4, 0, leaf).box(-3, 2, 0, -2, 3, 0, leaf);
    v.box(-3, 7, -3, 2, 9, 2, color).box(-4, 8, -2, 3, 10, 1, color).box(-2, 8, -4, 1, 10, 3, color)
      .box(-1, 10, -1, 0, 11, 0, 0x2b1e22);
  }
  return v.build(MC_PX, { center: false });
}

/**
 * Builds a Minecraft crossed `×` tall grass tuft (`14/16 × 13/16 × 14/16` on `MC_PX = 1/16`).
 *
 * How: Constructs two intersecting diagonal pixel blade sheets across `[-7..6] × [0..12] × [-7..6]`
 * with jagged natural blade heights like Minecraft's short/tall grass block.
 * Why: Replaces sparse thin sticks with Minecraft's iconic lush crossed-blade grass silhouette.
 * Benefits: Matches `MC_DIMENSIONS.tallgrass` (`14×13×14 px`) and sways smoothly in the wind shader.
 *
 * @returns {ReturnType<Vox['build']>} Built tallgrass mesh.
 */
function tallgrass() {
  const v = new Vox();
  const c = mix([0x59b047, 0x6fc458, 0x489c39], 4);
  const profile = [4, 7, 10, 8, 12, 9, 13, 11, 7, 12, 9, 10, 6, 4];
  for (let i = 0; i < 14; i++) {
    const k = i - 7, h = profile[i];
    for (let y = 0; y < h; y++) {
      if (y > 6 && (i + y) % 4 === 0) continue;
      v.set(k, y, k, c);
      v.set(k, y, -1 - k, c);
    }
  }
  return v.build(MC_PX, { center: false });
}

/**
 * Builds a `1 × 1 × 1` Minecraft cubic cobblestone or ore block (`8×8×8` at `size = 0.125`).
 *
 * How: Fills exact block bounds `[-4..3] × [0..7] × [-4..3]` (`1.0 × 1.0 × 1.0`) with speckled
 * Minecraft stone or deepslate and optional diagonal/clustered ore veins (`accent`, `accent2`)
 * across all exposed faces.
 * Why: Aligns surface boulders and ore nodes (`boulder`, `rock_coal`, `rock_copper`, `rock_iron`,
 * `rock_silver`, `rock_gold`) to true Minecraft `1 × 1 × 1` block sizes and recognizable ore patterns.
 * Benefits: Shared by `models.js` and `fieldmodels.js` so every surface and cave ore block shares
 * exact cubic Minecraft geometry.
 *
 * @param {number|null} accent - Primary ore vein hex color (or `null` for mossy cobblestone boulder).
 * @param {{ base?: number[], accent2?: number|null, seed?: number, mossy?: boolean }} [opts] - Palette options.
 * @returns {ReturnType<Vox['build']>} Built `1 × 1 × 1` cubic rock/ore mesh.
 */
export function minecraftOreCube(accent, { base = GRAYS, accent2 = null, seed = 6, mossy = false } = {}) {
  const v = new Vox();
  const stoneMix = mix(base, seed);
  // Crisp Minecraft-style ore cluster pockets distributed deterministically across every face
  const isVein = (x, y, z) => {
    const u = (x + 4) & 7, w = (z + 4) & 7, h = y & 7;
    const p1 = (u === 1 || u === 2) && (h === 5 || h === 6) && (w <= 2 || w >= 6);
    const p2 = (u === 5 || u === 6) && (h === 2 || h === 3) && (w >= 4 || w <= 1);
    const p3 = (w === 2 || w === 3) && (h === 1 || h === 2) && (u >= 3 && u <= 6);
    const p4 = (w === 5 || w === 6) && (h === 5 || h === 6) && (u <= 3);
    const p5 = h === 7 && ((u === 2 && w === 2) || (u === 3 && w === 2) || (u === 5 && w === 5) || (u === 5 && w === 6));
    return p1 || p2 || p3 || p4 || p5;
  };
  v.box(-4, 0, -4, 3, 7, 3, (x, y, z) => {
    if (accent !== null && isVein(x, y, z)) {
      if (accent2 !== null && hash2(x * 7 + y, z * 5, seed + 13) < 0.35) return accent2;
      return accent;
    }
    if (mossy) {
      // Cobblestone mortar lines + moss patches
      const crack = (y % 2 === 0 && (x + z) % 3 === 0) || (x === -4 && y === 3) || (z === 3 && y === 5);
      if (crack) return 0x666a70;
      if (hash2(x * 5 + y * 3, z * 7, seed + 3) < 0.22) return 0x5c8040;
    }
    return stoneMix(x, y, z);
  });
  return v.build(0.125, { center: false, bottom: true });
}

/**
 * Builds a Minecraft Campfire (`16/16 × 7/16 × 16/16` on `MC_PX = 1/16`).
 *
 * How: Stacks four notched `4×4×16` oak logs in two crosswise courses (`y = 0..3` and `y = 3..6`)
 * around a charcoal/stone firepit bed with glowing embers when `lit` is true.
 * Why: Matches Minecraft's exact `16×7×16 px` campfire block size and crossed-log structure.
 * Benefits: Shared by active `campfire` and unlit `ruin_hearth` so both sit flush on a `1 × 1` tile.
 *
 * @param {boolean} [lit=true] - Whether glowing coals and embers burn inside.
 * @returns {ReturnType<Vox['build']>} Built campfire mesh.
 */
function campfire(lit = true) {
  const v = new Vox();
  const log = lit ? barkPaint('oak', 2) : barkPaint('dead', 4);
  const bed = mix([0x3c3a3e, 0x4b494e, 0x2b292d], 8);
  // Ash / charcoal base inside the square log crib
  v.box(-5, 0, -5, 4, 1, 4, bed);
  // Bottom log pair running along X (full 16px length, 4px tall)
  v.box(-8, 0, -7, 7, 3, -4, log).box(-8, 0, 3, 7, 3, 6, log);
  // Top log pair running along Z (full 16px length, y = 3..6 -> total 7px tall)
  v.box(-7, 3, -8, -4, 6, 7, log).box(3, 3, -8, 6, 6, 7, log);
  // Pale cut log end-grain on all 4 protruding ends
  if (lit) {
    for (const z of [-6, -5, 4, 5]) v.box(-8, 1, z, -8, 2, z, TRUNK_RING).box(7, 1, z, 7, 2, z, TRUNK_RING);
    for (const x of [-6, -5, 4, 5]) v.box(x, 4, -8, x, 5, -8, TRUNK_RING).box(x, 4, 7, x, 5, 7, TRUNK_RING);
    v.box(-3, 2, -3, 2, 2, 2, mix([0xff6a1a, 0xff9a2e, 0xd93a1a], 12));
    v.box(-2, 3, -2, 1, 4, 1, 0xffb83a).set(-1, 5, 0, 0xffe27a).set(0, 5, -1, 0xffe27a);
  }
  return v.build(MC_PX, { center: false });
}

/**
 * Builds a Minecraft Pointed Dripstone stalagmite (`cave_spire`) on the `1/16` pixel grid.
 *
 * How: Stacks stepped square dripstone collars tapering from `12/16` at the base to a `2/16` tip
 * (`24 px = 1.5` blocks short, `32 px = 2.0` blocks tall) in warm cave travertine/stone tones.
 * Why: Aligns cavern spires to Minecraft's 16px dripstone geometry.
 * Benefits: Clean geometric silhouette in caves with exact pixel alignment.
 *
 * @param {boolean} tall - Tall (`2.0` blocks) vs standard (`1.5` blocks) variant.
 * @returns {ReturnType<Vox['build']>} Built dripstone spire mesh.
 */
function caveSpire(tall) {
  const v = new Vox();
  const stone = mix([0x7a6f67, 0x6c625b, 0x8a7f76], tall ? 13 : 7);
  const tiers = tall
    ? [[0, 7, 6], [8, 15, 5], [16, 21, 4], [22, 26, 3], [27, 29, 2], [30, 31, 1]]
    : [[0, 5, 6], [6, 11, 4], [12, 17, 3], [18, 21, 2], [22, 23, 1]];
  for (const [y0, y1, half] of tiers) v.box(-half, y0, -half, half - 1, y1, half - 1, stone);
  return v.build(MC_PX, { center: false });
}

// Cold hearth shares Minecraft campfire crib geometry with charred logs and ash.
const coldHearth = () => campfire(false);

/**
 * Builds a `1 × 1 × 1` Minecraft Crafting Table (`workbench`, `16 × 16 × 16 px` on `MC_PX = 1/16`).
 *
 * How: Full cubic oak block `[-8..7] × [0..15] × [-8..7]` featuring the iconic dark-framed 3×3
 * crafting grid on top (`y = 15`), vertical plank walls, and hanging iron saw/hammer/plier details
 * on the four sides.
 * Why: Adopts Minecraft's full-block crafting table size and signature visual structure.
 * Benefits: Exact `1.0 × 1.0 × 1.0` footprint matching `MC_DIMENSIONS.workbench` and flush with walls.
 *
 * @returns {ReturnType<Vox['build']>} Built crafting table mesh.
 */
function workbench() {
  const v = new Vox();
  const plank = (x, y, z) => ((y & 3) === 0 ? WOOD_DARK : ((x + z + (y >> 2)) % 3 ? WOOD : WOOD_LIGHT));
  v.box(-8, 0, -8, 7, 14, 7, plank);
  // Dark corner framing and lower band
  for (const x of [-8, 7]) for (const z of [-8, 7]) v.box(x, 0, z, x, 14, z, WOOD_DARK);
  // Top crafting surface: dark outer rim + 3x3 Minecraft crafting grid
  v.box(-8, 15, -8, 7, 15, 7, (x, y, z) => {
    const border = x === -8 || x === 7 || z === -8 || z === 7;
    const grid = x === -3 || x === 2 || z === -3 || z === 2;
    return border || grid ? 0x5c3820 : (x + z) & 1 ? 0xd9a86c : 0xcf9b5e;
  });
  // Hanging tool silhouettes on front/back (+z/-z) and sides (+x/-x)
  for (const z of [-8, 7]) {
    v.box(-6, 10, z, -5, 13, z, 0x525760).box(-6, 6, z, -5, 9, z, 0x9aa2ad); // saw
    v.box(3, 7, z, 4, 12, z, 0x5c3820).box(2, 11, z, 5, 13, z, 0x7c838d);    // hammer
  }
  for (const x of [-8, 7]) {
    v.box(x, 8, -4, x, 13, -3, 0x8c949f).box(x, 7, 2, x, 12, 3, 0x6e7580);   // shears & wrench
  }
  return v.build(MC_PX, { center: false, bottom: true });
}

/**
 * Builds a Minecraft Bed (`16/16 × 9/16 × 16/16` on `MC_PX = 1/16`).
 *
 * How: Places four `3×3×3` wooden corner legs (`y = 0..2`), an oak mattress frame (`y = 3..4`),
 * a white pillow (`z = -8..-3`), a folded white sheet stripe (`z = -2`), and a classic red wool
 * blanket (`z = -1..7`) reaching `y = 8` (`9 px = 0.5625` tall).
 * Why: Matches Minecraft's exact `16×9×16 px` bed proportions on a single tile.
 * Benefits: Exact `1.0 × 0.5625 × 1.0` bounds matching `MC_DIMENSIONS.bed`.
 *
 * @returns {ReturnType<Vox['build']>} Built bed mesh.
 */
function bed() {
  const v = new Vox();
  for (const [x0, z0] of [[-8, -8], [5, -8], [-8, 5], [5, 5]]) v.box(x0, 0, z0, x0 + 2, 2, z0 + 2, WOOD_DARK);
  v.box(-8, 3, -8, 7, 4, 7, WOOD)
    .box(-8, 5, -8, 7, 8, -3, (x, y, z) => ((x + z) % 4 === 0 ? 0xe6e2d8 : 0xf7f5ef))
    .box(-8, 5, -2, 7, 8, -1, 0xebe7de)
    .box(-8, 5, 0, 7, 8, 7, (x, y, z) => (y === 5 || z === 7 ? 0xb83530 : 0xd6453f));
  return v.build(MC_PX, { center: false });
}

/**
 * Builds a Minecraft Chest (`14/16 × 14/16 × 14/16` on `MC_PX = 1/16`).
 *
 * How: Centers a `14×14×14` oak cube `[-7..6] × [0..13] × [-7..6]` with dark iron/wood corner framing,
 * lid split seam at `y = 9`, and gold front latch centered at `x ∈ [-1..0], y ∈ [7..10], z = 6`.
 * Why: Adopts Minecraft's exact `14/16` chest size (`0.875 × 0.875 × 0.875`).
 * Benefits: Crisp Minecraft chest silhouette matching `MC_DIMENSIONS.chest`.
 *
 * @returns {ReturnType<Vox['build']>} Built chest mesh.
 */
function chest() {
  const v = new Vox();
  v.box(-7, 0, -7, 6, 13, 6, (x, y, z) => {
    const rim = x === -7 || x === 6 || z === -7 || z === 6;
    const edge = (x === -7 || x === 6) && (z === -7 || z === 6);
    if (edge || y === 0 || y === 13 || y === 9) return 0x4f351e;
    if (rim && (y === 1 || y === 12)) return 0x6a4728;
    return (y % 3 === 0) ? 0x9b6b34 : 0xb37f42;
  });
  // Flush front latch with dark iron bezel so the chest remains exactly 14x14x14 px
  v.box(-2, 6, 6, 1, 11, 6, 0x3b3d42).box(-1, 7, 6, 0, 10, 6, 0xf2c94c);
  return v.build(MC_PX, { center: false, bottom: true });
}

/**
 * Builds a Minecraft Farmland surface slab (`16/16 × 1/16 × 16/16` with tilled furrow bands).
 *
 * How: Covers the full `16 × 16` tile (`[-8..7] × [0..0] × [-8..7]`) at `MC_PX = 1/16` with
 * alternating dry or irrigated dark furrow stripes.
 * Why: Eliminates gaps between adjacent farmland tiles like Minecraft's full-width tilled soil.
 * Benefits: Exact `1.0 × 0.0625 × 1.0` tile coverage matching `MC_DIMENSIONS.soil`.
 *
 * @param {number} a - Primary furrow color.
 * @param {number} b - Alternate furrow color.
 * @returns {ReturnType<Vox['build']>} Built soil mesh.
 */
const soil = (a, b, pebble) => new Vox().box(-8, 0, -8, 7, 0, 7, (x, y, z) => {
  const furrow = (x + 8) % 4 === 0;
  if (furrow) return b;
  const h = hash2(x * 7 + 13, z * 11 + 5, 91);
  if (h < 0.14) return pebble;
  return h > 0.65 ? tone(a, 1.1) : a;
}).build(MC_PX, { center: false, jitter: 0.04 });

function crop(stage) {
  const v = new Vox();
  const spots = [[-3, -3], [3, -3], [-3, 3], [3, 3], [0, 0]];
  const heights = [1, 3, 5, 6];
  for (const [x, z] of spots) {
    for (let y = 0; y < heights[stage]; y++) {
      const gold = stage === 3 && y >= 3;
      v.set(x, y, z, gold ? 0xe9c545 : 0x7fc84f);
      if (gold && y < 5) v.set(x + 1, y, z, 0xf2d86a);
    }
    if (stage === 2) v.set(x + 1, 3, z, 0x8fd65a);
  }
  return v.build(0.1);
}

function deer() {
  const body = 0xa8703f, dark = 0x7a4b2c;
  const v = new Vox().box(0, 4, 0, 6, 6, 2, body).box(1, 4, 1, 5, 4, 1, 0xd9b48a);
  for (const [x, z] of [[0, 0], [0, 2], [6, 0], [6, 2]]) v.box(x, 0, z, x, 3, z, dark);
  v.box(6, 7, 0, 7, 8, 2, body).box(7, 9, 0, 8, 10, 2, body).set(9, 9, 1, 0x2b2b33).set(-1, 6, 1, 0xffffff);
  v.set(7, 11, 0, WOOD_LIGHT).set(7, 11, 2, WOOD_LIGHT).set(7, 12, 0, WOOD_LIGHT).set(7, 12, 2, WOOD_LIGHT);
  return v.build(0.14);
}

// Every model the chunk builder can place, by key.
export function buildModels() {
  const m = new Map();
  // Each kind of tree comes in three integer-block Minecraft shapes (standard, tall, branching).
  for (const [id, leaves, seed, accent, bark] of [
    ['tree_oak', [0x58a844, 0x6ac053, 0x468e36], 11, 0xd94545, 'oak'],
    ['tree_orange', [0xe87824, 0xf29d35, 0xd94e24, 0xc93b22], 12, 0xffbe42, 'oak'],
    ['tree_red', [0xd94328, 0xe8642e, 0xb82e22, 0xf08c32], 13, 0xffb03a, 'oak'],
    ['tree_yellow', [0xe8bf2c, 0xf5d648, 0xd49e22], 14, 0xffe875, 'birch'],
    ['tree_pink', [0xf08cb4, 0xf7a6c6, 0xe274a2], 15, 0xfff0f5, 'cherry'],
    ['tree_purple', [0x9a6fd6, 0xad85e2, 0x8558c4], 16, 0xf2e6ff, 'cherry'],
  ]) {
    m.set(id, tree(leaves, seed, accent, 0, bark));
    m.set(id + '#1', tree(leaves, seed, accent, 1, bark));
    m.set(id + '#2', tree(leaves, seed, accent, 2, bark));
  }
  m.set('tree_pine', pine());
  m.set('tree_pine#1', pine(false, true));
  m.set('tree_snowpine', pine(true));
  m.set('tree_snowpine#1', pine(true, true));
  // Charred tree: 1x1 charred Minecraft log column (5 blocks tall) with blocky horizontal branch stubs
  {
    const dead = new Vox(), charred = barkPaint('dead', 23);
    for (let by = 0; by <= 4; by++) mcBlock(dead, 0, by, 0, charred);
    mcBlock(dead, 1, 3, 0, charred);
    mcBlock(dead, -1, 4, 0, charred);
    m.set('tree_dead', dead.build(0.25, { center: false }));
  }
  m.set('bush', bush(true));
  m.set('bush_bare', bush(false));
  [0xe8444f, 0xffffff, 0xa77be0, 0xf7c93d].forEach((c, i) => m.set('flower' + i, flower(c, i)));
  m.set('tallgrass', tallgrass());
  m.set('glowcap', glowcap());
  m.set('vine', vine());
  m.set('stick', new Vox().box(-5, 0, -1, 4, 0, -1, WOOD_DARK).box(1, 0, 0, 3, 0, 1, WOOD).set(4, 0, 2, WOOD_DARK).build(MC_PX, { center: false }));
  m.set('pebble', new Vox().box(-3, 0, -3, 2, 1, 2, mix(GRAYS, 5)).box(-2, 2, -2, 1, 2, 1, mix(GRAYS, 6)).build(MC_PX, { center: false }));
  m.set('boulder', minecraftOreCube(null, { seed: 6, mossy: true }));
  m.set('rock_coal', minecraftOreCube(0x25262e, { seed: 11 }));
  m.set('rock_copper', minecraftOreCube(0xe07e3c, { accent2: 0x5ca38f, seed: 12 }));
  m.set('campfire', campfire(true));
  m.set('ruin_hearth', coldHearth());
  m.set('cave_spire', caveSpire(true));
  m.set('cave_spire#1', caveSpire(false));
  m.set('workbench', workbench());
  // Minecraft fence: 4/16 x 16/16 x 4/16 post + two 2/16 x 3/16 rails connecting cleanly to tile edges
  m.set('fence_post', new Vox().box(-2, 0, -2, 1, 15, 1, (x, y, z) => ((x + z) & 1 ? 0x9a6a3c : 0x8a5a2c)).build(MC_PX, { center: false }));
  m.set('fence_arm', new Vox().box(2, 6, -1, 7, 8, 0, WOOD).box(2, 12, -1, 7, 14, 0, WOOD).build(MC_PX, { center: false }));
  m.set('bed', bed());
  m.set('chest', chest());
  // Minecraft Plank Wall (8x12x8 at 0.125: horizontal board seams + staggered vertical joints)
  m.set('wood_wall', new Vox().box(0, 0, 0, 7, 11, 7, (x, y, z) => {
    if (y % 3 === 0) return 0x7c5228;
    const joint = ((x + z + Math.floor(y / 3) * 3) % 6 === 0);
    return joint ? 0x885b2e : (y >> 1) & 1 ? 0xb9834a : 0xa8743c;
  }).build(0.125, { jitter: 0.05, bottom: true }));
  // Minecraft Stone Brick Wall (8x12x8 at 0.125: staggered ashlar courses + mortar + weathered moss flecks)
  m.set('stone_wall', new Vox().box(0, 0, 0, 7, 11, 7, (x, y, z) => {
    if (y % 3 === 0 || ((x + z + Math.floor(y / 3) * 4) % 4 === 0)) return 0x6a6f77;
    if (hash2(x * 7 + y, z * 5, 29) < 0.1) return 0x698055;
    return GRAYS[Math.abs(x + y * 2 + z) % 3];
  }).build(0.125, { jitter: 0.05, bottom: true }));
  // Minecraft Spruce Plank Door: 3/16 leaf inside 16px frame, vertical grooves, cross-battens & iron ring handle
  const doorFrame = () => new Vox()
    .box(-8, 0, -2, -8, 23, 1, 0x4b311c).box(7, 0, -2, 7, 23, 1, 0x4b311c)
    .box(-7, 23, -2, 6, 23, 1, 0x4b311c);
  const sprucePlank = (x, y, z) => {
    if (y === 0 || y === 10 || y === 11 || y === 22) return 0x563820; // heavy cross-battens
    if ((x + 8) % 3 === 0) return 0x5e3e24;                           // vertical spruce board groove
    return ((x + z) & 1) ? 0x825834 : 0x734d2c;
  };
  const doorClosed = doorFrame().box(-7, 0, -1, 6, 22, 0, sprucePlank)
    .box(-7, 4, -2, -6, 5, 1, 0x3b3f47).box(-7, 18, -2, -6, 19, 1, 0x3b3f47) // iron strap hinges
    .box(3, 10, -2, 4, 12, -2, 0x3b3f47).box(3, 10, 1, 4, 12, 1, 0x3b3f47)   // iron ring latch
    .set(4, 11, -2, 0xd4a448).set(4, 11, 1, 0xd4a448)
    .build(MC_PX, { center: false });
  const doorOpen = doorFrame().box(-7, 0, -1, -6, 22, 7, (x, y, z) => {
    if (y === 0 || y === 10 || y === 11 || y === 22) return 0x563820;
    if (z % 3 === 0) return 0x5e3e24;
    return ((x + z) & 1) ? 0x825834 : 0x734d2c;
  })
    .box(-5, 10, 5, -5, 12, 6, 0x3b3f47).set(-5, 11, 6, 0xd4a448)
    .build(MC_PX, { center: false });
  m.set('door_closed', doorClosed);
  m.set('door_open', doorOpen);
  m.set('door', doorClosed); // inventory icon and old callers
  m.set('wood_floor', new Vox().box(0, 0, 0, 7, 0, 7, (x, y, z) => (z % 2 === 0 ? 0xa3713c : ((x + (z >> 1) * 3) % 6 === 0 ? 0x8a5b2c : 0xc69258))).build(0.125, { ysize: 0.06, jitter: 0.04, bottom: true }));
  m.set('stone_floor', new Vox().box(0, 0, 0, 7, 0, 7, (x, y, z) => ((x % 4 === 0 || z % 4 === 0) ? 0x767b82 : GRAYS[(x + z) % 3])).build(0.125, { ysize: 0.06, jitter: 0.04, bottom: true }));
  for (const [id, { paint }] of Object.entries(BUILDING_BLOCKS)) {
    if (id === 'plank_block' || id === 'brick_block' || id === 'dressed_stone' || id === 'rime_slab') continue;
    m.set(id + '_surface', new Vox().box(0, 0, 0, 7, 0, 7, (x, y, z) => (z % 2 === 0 ? tone(paint, 0.86) : ((x + (z >> 1) * 3) % 6 === 0 ? tone(paint, 0.72) : tone(paint, 1.08)))).build(0.125, { ysize: 0.06, jitter: 0.04, bottom: true }));
  }
  // a pack dropped with no bag worn (or before packs took the look of the bag): a plain canvas one.
  // With a bag on, the pack is that bag's own model ('lostbag@<bag>', see addDroppedPacks).
  m.set('lostbag', scaled(bag(0xc9a56a, 0), PACK_SCALE));
  m.set('soil', soil(0x7a5233, 0x593a22, 0x8f887d));
  m.set('soil_wet', soil(0x4a2e1b, 0x331e11, 0x635b52));
  for (let s = 0; s < 4; s++) m.set('crop' + s, crop(s));
  // ---- sea floor ----
  {
    const kelp = new Vox();
    const green = mix([0x3f8f5a, 0x4fa56a, 0x357a4c], 41);
    for (const [x, z, h] of [[0, 0, 13], [2, 1, 9], [-2, -1, 11], [1, -2, 7]]) {
      for (let y = 0; y < h; y++) kelp.set(x + ((y >> 1) & 1), y, z, green); // strands that sway side to side
    }
    m.set('kelp', kelp.build(0.11));
    m.set('clam', new Vox().blob(0, 0.8, 0, 2.0, 1.2, 1.7, mix([0xf2e6d8, 0xe8d4c4, 0xf7efe6], 42), 0.2, 42).box(-1, 1, 1, 0, 1, 1, 0xe8a0b4).build(0.11));
    const coral = new Vox();
    const pink = mix([0xf0728a, 0xf78fa3, 0xf2a03d], 43);
    coral.box(0, 0, 0, 0, 4, 0, pink).box(-2, 2, 0, -1, 2, 0, pink).box(-2, 3, 0, -2, 6, 0, pink).box(1, 3, 0, 2, 3, 0, pink)
      .box(2, 4, 0, 2, 7, 0, pink).box(0, 2, 1, 0, 2, 2, pink).box(0, 3, 2, 0, 5, 2, pink).box(0, 5, 0, 0, 6, 0, pink);
    m.set('coral', coral.build(0.13));
    m.set('rock_iron', minecraftOreCube(0xc99c7c, { accent2: 0x8a523e, seed: 13 }));
    // snapper: a long dark fish facing +x with a pale jaw
    m.set('snapper', new Vox()
      .box(0, 1, 0, 8, 3, 2, mix([0x2f5f6a, 0x386e7a, 0x28525c], 44)).box(7, 1, 0, 9, 1, 2, 0xe6ecef)
      .box(-2, 1, 1, -1, 3, 1, 0x28525c).box(3, 4, 1, 5, 4, 1, 0x28525c).set(8, 3, 0, 0xfff27a).set(8, 3, 2, 0xfff27a)
      .build(0.16));
    m.set('fish', new Vox()
      .box(0, 0, 0, 3, 1, 0, mix([0xf2a03d, 0xf7b85c, 0xe88a2a], 45)).set(-1, 0, 0, 0xe88a2a).set(-1, 1, 0, 0xe88a2a).set(3, 1, 0, 0x2b2b33)
      .build(0.12));
  }
  // ---- vehicles (facing +x) ----
  m.set('boat', new Vox()
    .box(0, 0, 1, 8, 0, 4, WOOD_DARK).box(0, 1, 0, 8, 1, 0, WOOD).box(0, 1, 5, 8, 1, 5, WOOD)
    .box(0, 1, 1, 0, 1, 4, WOOD).box(8, 1, 1, 8, 1, 4, WOOD).box(9, 1, 2, 9, 1, 3, WOOD_LIGHT).box(3, 1, 1, 3, 1, 4, WOOD_LIGHT)
    .build(0.2));
  {
    const hull = mix([0xe8b83a, 0xf2c94c, 0xd9a82a], 51);
    m.set('submarine', new Vox()
      .box(1, 1, 0, 9, 4, 3, hull).box(0, 2, 1, 0, 3, 2, hull).box(10, 2, 1, 10, 3, 2, hull)
      .box(4, 5, 1, 6, 6, 2, hull).box(5, 7, 1, 5, 8, 1, 0x6b7078)
      .box(8, 2, 0, 9, 3, 0, 0x9fdcf5).box(8, 2, 3, 9, 3, 3, 0x9fdcf5).box(10, 2, 1, 10, 3, 2, 0x9fdcf5)
      .box(1, 0, 1, 9, 0, 2, 0xd9803a).box(-1, 1, 1, -1, 4, 2, 0x6b7078)
      .build(0.2));
  }
  // ---- newer creatures and mountain things ----
  m.set('golem', new Vox()
    .box(0, 0, 0, 1, 2, 1, 0x7d8387).box(4, 0, 0, 5, 2, 1, 0x7d8387).box(0, 3, 0, 5, 7, 2, mix(GRAYS, 61))
    .box(-2, 3, 0, -1, 6, 1, 0x8b9098).box(6, 3, 0, 7, 6, 1, 0x8b9098).box(1, 8, 0, 4, 10, 2, mix(GRAYS, 62))
    .set(2, 9, 3, 0x7ff0ff).set(4, 9, 3, 0x7ff0ff).box(2, 5, 3, 3, 5, 3, 0x7ff0ff)
    .build(0.2));
  m.set('spitter', new Vox()
    .blob(0, 2, 0, 2.2, 2.4, 2.2, mix([0x4f7a3a, 0x5c8a44, 0x436a30], 63), 0.25, 63)
    .set(2, 3, -1, 0xffe27a).set(2, 3, 0, 0xffe27a).box(2, 1, -1, 2, 1, 0, 0xb8f25a)
    .build(0.16));
  // Minecraft Budding Crystal Block (1x1x1 stone/calcite cube + faceted crystal cluster shards = 16x22x16 px)
  {
    const crystal = new Vox();
    crystal.box(-4, 0, -4, 3, 7, 3, (x, y, z) => (hash2(x * 7 + y, z * 5, 64) < 0.22 ? 0x7fd4f2 : GRAYS[Math.abs(x + y + z) % 3]))
      .box(-1, 8, -1, 0, 10, 0, 0x9fe8ff).box(-3, 8, -2, -2, 9, -1, 0x7fd4f2).box(1, 8, 1, 2, 9, 2, 0xc8f4ff);
    m.set('rock_crystal', crystal.build(0.125, { center: false, bottom: true }));
  }
  // Minecraft Torch: exact 2/16 x 10/16 x 2/16 (0.125 x 0.625 x 0.125) on MC_PX = 1/16
  m.set('torch_placed', new Vox()
    .box(-1, 0, -1, 0, 7, 0, 0x7a4b2c)
    .box(-1, 8, -1, 0, 8, 0, 0xff9a2e)
    .box(-1, 9, -1, 0, 9, 0, 0xffe875)
    .build(MC_PX, { center: false }));
  // Minecraft Lantern: exact 6/16 x 9/16 x 6/16 (0.375 x 0.5625 x 0.375) on MC_PX = 1/16
  m.set('lantern', new Vox()
    .box(-3, 0, -3, 2, 0, 2, 0x4b525c).box(-3, 6, -3, 2, 6, 2, 0x4b525c)
    .box(-3, 1, -3, -3, 5, -3, 0x4b525c).box(2, 1, -3, 2, 5, -3, 0x4b525c)
    .box(-3, 1, 2, -3, 5, 2, 0x4b525c).box(2, 1, 2, 2, 5, 2, 0x4b525c)
    .box(-2, 1, -2, 1, 5, 1, 0xffd27a).box(-1, 2, -1, 0, 4, 0, 0xfff2b0)
    .box(-2, 7, -2, 1, 7, 1, 0x5c6470).box(-1, 8, -1, 0, 8, 0, 0x6b7280)
    .build(MC_PX, { center: false }));
  m.set('coral_wall', new Vox().box(0, 0, 0, 3, 5, 3, (x, y, z) => [0xf0728a, 0xf78fa3, 0xf2a03d][(x * 3 + y * 5 + z * 7) % 3]).build(0.25, { jitter: 0.07 }));
  m.set('deer', deer());
  // gloomling: a dark blob facing +x with two bright eyes
  m.set('gloomling', new Vox()
    .blob(0, 2, 0, 2.6, 2.3, 2.6, mix([0x3a2a5a, 0x46336b, 0x2f2249], 21), 0.25, 21)
    .set(2, 2, -2, 0xfff27a).set(2, 2, 1, 0xfff27a).set(2, 3, -2, 0xfff27a).set(2, 3, 1, 0xfff27a)
    .build(0.16));
  homesteadModels(m);
  for (const [old, block] of Object.entries(LEGACY_FLOOR_BLOCKS)) m.set(block + '_surface', m.get(old));
  for (const k of KEEPERS) m.set(carvingId(k), keeperModel(k, true));
  addFieldModels(m);
  addVehicleModels(m); // the vehicles at every step of their build, their parts, and treasure chests
  addMountModels(m); // horses and their kin, wild and under saddle
  return m;
}

// ---------- item models, for inventory and crafting icons ----------
// One small voxel sculpture per item, so every icon shares the look of the world itself.
// Things that exist in the world reuse their world model.
const STONE = 0x9aa0a8, COPPER = 0xd9803a, IRON = 0xdfe6ee, STRAW = 0xd9c27a, FUR = 0xb08a5a, CRYSTAL = 0x9fdcf5;
const HANDLE = 0x8a5a34;

// A lighter or darker shade of a colour, for edges that catch the light and the shadowed side of a head.
const tone = (hex, k) => {
  const f = (s) => Math.min(255, Math.round(((hex >> s) & 255) * k));
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
// A folded outfit on a small display board. Every design shares the sculpture language while its
// three catalogue colours and rarity edging make the inventory icon identifiable.
export const outfitItemModel = (outfit) => {
  const rank = RARITIES[outfit.rarity].value;
  const v = new Vox()
    .box(0, 0, 0, 7, 1, 5, tone(outfit.primary, 0.7))
    .box(1, 2, 1, 6, 5, 4, outfit.primary)
    .box(2, 5, 1, 5, 6, 4, outfit.secondary)
    .box(0, 3, 2, 1, 5, 3, outfit.secondary)
    .box(6, 3, 2, 7, 5, 3, outfit.secondary)
    .box(1, 3, 5, 6, 3, 5, outfit.accent)
    .set(3, 4, 5, tone(outfit.accent, 1.2));
  if (rank >= 2) v.box(0, 2, 0, 0, 6, 5, outfit.accent);
  if (rank >= 3) v.box(7, 2, 0, 7, 6, 5, outfit.accent);
  if (rank >= 4) v.box(1, 6, 0, 6, 6, 0, tone(outfit.accent, 1.25));
  if (rank >= 5) v.set(0, 7, 0, outfit.accent).set(7, 7, 0, outfit.accent);
  if (rank >= 6) v.set(3, 7, 2, 0xffffff).set(4, 7, 3, tone(outfit.accent, 1.3));
  return v.build(0.1);
};
const WRAP = 0x5c3a20, GOLD = 0xf2c94c;
// The shaft every tool shares: a capped end, a bound grip, and pale wood toward the head.
// The grip is the lowest part, which is where the hand closes round a held tool.
const handle = (v, top = 11) => v.box(0, 0, 0, 0, top, 0, HANDLE).set(0, 0, 0, WRAP).box(0, 2, 0, 0, 3, 0, WRAP).box(0, top - 4, 0, 0, top, 0, tone(HANDLE, 1.14));
// axe: a bearded head with a bright cutting edge, a dark socket and a poll behind the shaft
const axe = (c) => handle(new Vox())
  .box(1, 7, 0, 3, 10, 0, c)
  .box(1, 7, 0, 1, 10, 0, tone(c, 0.72))
  .box(2, 5, 0, 3, 6, 0, c)
  .set(3, 11, 0, c)
  .box(4, 5, 0, 4, 11, 0, tone(c, 1.22))
  .set(4, 4, 0, tone(c, 1.22))
  .box(-1, 8, 0, -1, 9, 0, tone(c, 0.72))
  .set(0, 9, 0, WRAP)
  .build(0.1);
// pickaxe: a curved head, thick at the eye and drawn out to two bright points
const pickaxe = (c) => handle(new Vox())
  .box(-3, 11, 0, 3, 11, 0, c).box(-1, 12, 0, 1, 12, 0, tone(c, 1.15)).box(-1, 10, 0, 1, 10, 0, tone(c, 0.72)).set(0, 11, 0, tone(c, 0.72))
  .box(-5, 10, 0, -4, 10, 0, c).box(4, 10, 0, 5, 10, 0, c).set(-6, 9, 0, tone(c, 1.25)).set(6, 9, 0, tone(c, 1.25)).set(-6, 8, 0, tone(c, 1.25)).set(6, 8, 0, tone(c, 1.25))
  .build(0.1);
// sword: a gold pommel, a bound grip, a cross-guard, and a blade with a pale fuller down the middle
const sword = (c) => new Vox()
  .set(0, 0, 0, GOLD).box(0, 1, 0, 0, 2, 0, WRAP).box(-2, 3, 0, 2, 3, 0, 0x6b7078).set(-2, 3, 0, GOLD).set(2, 3, 0, GOLD)
  .box(-1, 4, 0, 1, 10, 0, tone(c, 0.86)).box(0, 4, 0, 0, 11, 0, tone(c, 1.2)).set(-1, 11, 0, tone(c, 0.86)).set(0, 12, 0, tone(c, 1.2))
  .build(0.1);
const hoe = (c) => handle(new Vox()).box(1, 11, 0, 3, 11, 0, tone(c, 0.72)).box(3, 9, 0, 3, 10, 0, c).box(2, 8, 0, 4, 8, 0, tone(c, 1.2)).set(0, 10, 0, WRAP).build(0.1);
const shovel = (c) => handle(new Vox(), 8)
  .box(-1, 9, 0, 1, 9, 0, tone(c, 0.72)).box(-2, 10, 0, 2, 13, 0, c).box(0, 10, 0, 0, 13, 0, tone(c, 1.2)).box(-1, 14, 0, 1, 14, 0, c).set(0, 15, 0, tone(c, 1.2))
  .build(0.1);
// ---- things to wear. Each piece is cut to its material: `kind` picks the details. ----
// Every one has a shadow tone below, a light tone where it catches the sun, and one accent.
const hat = (c, kind = 'cap') => {
  const d = tone(c, 0.72), l = tone(c, 1.22);
  const v = new Vox().box(1, 1, 1, 6, 3, 6, c).box(2, 4, 2, 5, 4, 5, l).box(1, 1, 1, 6, 1, 6, d); // crown, top, band
  if (kind === 'brim') v.box(-1, 0, -1, 8, 0, 8, c).box(-1, 0, -1, 8, 0, -1, l).box(-1, 0, 8, 8, 0, 8, l).box(1, 1, 1, 6, 1, 6, 0xb8433a); // a wide straw brim and a red ribbon
  else if (kind === 'fur') v.box(0, 1, 0, 7, 1, 7, l).box(2, 0, 0, 5, 0, 0, l).box(2, 0, 7, 5, 0, 7, l).box(1, 0, 1, 6, 0, 6, d).set(3, 5, 3, l); // trimmed, with ear flaps
  else if (kind === 'helm') v.box(1, 0, 1, 6, 0, 6, d).box(7, 0, 3, 7, 2, 4, d).box(1, 5, 3, 6, 5, 4, 0xb8433a).box(2, 6, 3, 5, 6, 4, 0xd9534f).box(1, 0, 0, 2, 1, 0, l).box(1, 0, 7, 2, 1, 7, l); // nose guard, crest, cheek plates
  else if (kind === 'hood') v.box(1, 0, 1, 6, 0, 6, d).box(7, 1, 2, 7, 2, 5, 0xd6f3ff).box(0, 0, 1, 0, 2, 6, d).set(3, 4, 3, 0xffffff); // a visor and a cape at the neck
  else v.box(1, 0, 1, 6, 0, 6, d).box(7, 0, 2, 8, 0, 5, d).set(3, 5, 3, d); // a leather cap with a peak
  return v.build(0.1);
};
const tunic = (c, kind = 'cloth') => {
  // Seen from the front and a little above: a tall body with the sleeves hanging, all detail on the front face.
  const d = tone(c, 0.72), l = tone(c, 1.22);
  const v = new Vox().box(1, 0, 0, 6, 8, 2, c).box(-1, 3, 0, 0, 8, 2, c).box(7, 3, 0, 8, 8, 2, c); // body and sleeves
  v.box(1, 0, 0, 6, 0, 2, d).box(-1, 3, 0, 0, 3, 2, d).box(7, 3, 0, 8, 3, 2, d); // hem and cuffs
  v.box(1, 3, 0, 6, 3, 2, WRAP).box(3, 3, 2, 4, 3, 2, GOLD); // a belt and its buckle
  v.box(-1, 8, 0, 8, 8, 2, l).box(3, 8, 0, 4, 8, 2, 0x2b2b33).box(3, 7, 2, 4, 7, 2, 0x2b2b33); // shoulders in the light, and the neck
  if (kind === 'fur') v.box(1, 8, 0, 2, 9, 2, l).box(5, 8, 0, 6, 9, 2, l).box(2, 7, 2, 2, 7, 2, l).box(5, 7, 2, 5, 7, 2, l).box(-1, 3, 0, 0, 4, 2, l).box(7, 3, 0, 8, 4, 2, l).box(1, 0, 0, 6, 1, 2, l); // fleece at collar, cuffs and hem
  else if (kind === 'plate') v.box(-2, 8, 0, 1, 9, 2, l).box(6, 8, 0, 9, 9, 2, l).box(2, 5, 2, 5, 6, 2, l).box(3, 4, 2, 4, 4, 2, l).set(1, 1, 2, d).set(6, 1, 2, d); // pauldrons and a breastplate
  else if (kind === 'crystal') v.box(3, 5, 2, 4, 6, 2, 0xffffff).box(2, 4, 2, 5, 4, 2, l).box(1, 1, 2, 6, 1, 2, l); // a lit stone at the heart
  else if (kind === 'leather') v.box(2, 4, 2, 2, 7, 2, d).box(5, 4, 2, 5, 7, 2, d).set(2, 5, 2, GOLD).set(5, 5, 2, GOLD); // stitched straps with studs
  else v.box(3, 4, 2, 4, 6, 2, l); // a pale panel down the front of plain cloth
  return v.build(0.1);
};
const boots = (c, kind = 'cloth') => {
  // A pair, toes toward the viewer: tall shafts so they read as boots and not as shoes.
  const d = tone(c, 0.72), l = tone(c, 1.22), sole = kind === 'plate' ? tone(c, 0.5) : 0x3a2a1c;
  const v = new Vox();
  for (const x of [0, 4]) {
    v.box(x, 0, 0, x + 2, 0, 4, sole).box(x, 1, 0, x + 2, 6, 2, c).box(x, 1, 3, x + 2, 2, 4, c); // sole, shaft, foot
    v.box(x, 6, 0, x + 2, 6, 2, kind === 'fur' ? l : d).box(x, 1, 4, x + 2, 1, 4, d).box(x, 2, 3, x + 2, 2, 4, l); // cuff, toe cap, the light on the instep
    if (kind === 'fur') v.box(x, 7, 0, x + 2, 7, 2, l).box(x, 5, 2, x + 2, 5, 2, l);
    if (kind === 'plate') v.box(x, 3, 2, x + 2, 5, 2, l).set(x + 1, 6, 2, l); // a shin plate
    if (kind === 'crystal') v.box(x + 1, 4, 2, x + 1, 5, 2, 0xffffff);
    if (kind === 'leather') v.box(x, 4, 2, x + 2, 4, 2, WRAP).set(x + 1, 4, 2, GOLD); // a strap and its buckle
  }
  return v.build(0.1);
};
// A pack. tier 0..4: side pockets, then a bedroll, then a second roll and a lamp, then a lit gem.
const bag = (c, tier = 0) => {
  const d = tone(c, 0.72), l = tone(c, 1.22);
  const v = new Vox().box(0, 0, 0, 5, 5, 3, c).box(0, 0, 0, 5, 0, 3, d).box(0, 5, 0, 5, 5, 3, l); // body, base, top
  v.box(0, 3, 4, 5, 5, 4, d).box(2, 2, 4, 3, 3, 4, GOLD); // the flap and its buckle
  v.box(1, 0, -1, 1, 5, -1, WRAP).box(4, 0, -1, 4, 5, -1, WRAP); // shoulder straps
  if (tier >= 1) v.box(-1, 0, 1, -1, 2, 2, d).box(6, 0, 1, 6, 2, 2, d);
  if (tier >= 2) v.box(0, 6, 1, 5, 6, 2, 0xe9dcc4).set(1, 6, 1, WRAP).set(4, 6, 1, WRAP).set(1, 6, 2, WRAP).set(4, 6, 2, WRAP);
  if (tier >= 3) v.box(0, 0, 5, 5, 1, 5, 0xe9dcc4).box(6, 3, 1, 6, 4, 1, GOLD).set(6, 2, 1, 0xfff27a);
  if (tier >= 4) v.box(2, 3, 4, 3, 4, 4, 0xfff27a).set(2, 5, 4, 0xffffff).set(3, 2, 4, 0xffffff).box(0, 5, 0, 5, 5, 3, 0xd9c2ff);
  return v.build(0.1);
};
// How big a bag is on the character's back, and as a pack dropped on the ground, against its inventory model.
export const PACK_SCALE = 0.7;
const scaled = (model, k) => ({
  pos: model.pos.map((v) => v * k), norm: model.norm, col: model.col, idx: model.idx, nv: model.nv,
  ...(model.src && { src: { ...model.src, size: model.src.size * k } }), // for the export script
});
// A pack left where you fainted is the bag you were wearing (see Game.dropPack): every bag's own
// model, the one the inventory shows (a sculpted one included), becomes 'lostbag@<bag>' in the world.
export function addDroppedPacks(world, items) {
  for (const [id, def] of Object.entries(ITEMS)) if (def.bag && items.has(id)) world.set('lostbag@' + id, scaled(items.get(id), PACK_SCALE));
}
const lump = (palette, seed, accent = null) => new Vox().blob(0, 1.5, 0, 2.6, 1.9, 2.3, mix(palette, seed, accent, 0.3), 0.35, seed).build(0.1);
const ingot = (c, light) => new Vox().box(0, 0, 0, 5, 0, 2, c).box(0, 1, 0, 5, 1, 2, c).box(1, 2, 0, 4, 2, 2, light).build(0.1);
const fishy = (palette) => new Vox().box(0, 0, 0, 5, 2, 1, mix(palette, 72)).box(-2, 0, 0, -1, 2, 1, palette[0]).set(5, 2, 1, 0x2b2b33).box(1, 3, 0, 3, 3, 1, palette[0]).build(0.1);
const haunch = (meat, bone) => new Vox().blob(0, 2, 0, 2.6, 2.2, 1.8, mix([meat], 73), 0.2, 73).box(2, 1, 0, 4, 1, 0, bone).box(4, 0, 0, 5, 2, 0, bone).build(0.1);

export function buildItemModels(world) {
  const m = new Map();
  const use = (id, key = id) => m.set(id, world.get(key));
  for (const [id, { paint, slab }] of Object.entries(BUILDING_BLOCKS)) {
    const topY = slab ? 3 : 7;
    const texture = (x, y, z) => {
      if (id.endsWith('_planks') || id.endsWith('_slab') && /(oak|spruce|birch|blossom|acacia)_slab/.test(id) || id === 'plank_block') {
        return y % 2 === 0 ? tone(paint, 0.82) : (x + z) % 4 === 0 ? tone(paint, 1.12) : paint;
      }
      if (id.startsWith('cut_') || id.endsWith('_block') && id !== 'brick_block') {
        const edge = x === 0 || x === 7 || z === 0 || z === 7 || y === 0 || y === topY;
        const seam = id.startsWith('cut_') && (x === 3 || x === 4 || z === 3 || z === 4 || y === 3 || y === 4);
        if (edge || seam) return tone(paint, 0.74);
        return (x + y + z) % 5 === 0 ? tone(paint, 1.18) : paint;
      }
      if (id === 'cobblestone' || id === 'cobblestone_slab') {
        const n = hash2(x * 7 + y, z * 5, 37);
        return n < 0.25 ? tone(paint, 0.75) : n > 0.72 ? tone(paint, 1.16) : paint;
      }
      if (id === 'stone_bricks' || id === 'stone_brick_slab' || id === 'deepslate' || id === 'deepslate_slab') {
        if (y % 2 === 0 || (x + z + (y >> 1) * 2) % 4 === 0) return tone(paint, 0.72);
        return (x + y + z) % 3 === 0 ? tone(paint, 1.1) : paint;
      }
      if (id === 'sandstone' || id === 'sandstone_slab') {
        if (y === 0 || y === topY) return tone(paint, 0.8);
        return (x + z + y) % 4 === 0 ? tone(paint, 1.08) : paint;
      }
      if (id === 'brick_block' || id === 'brick_slab') return y % 2 === 0 || (x + z + (y >> 1) * 2) % 4 === 0 ? 0xcfc7bb : paint;
      if (id === 'dressed_stone') return x === 0 || x === 7 || z === 0 || z === 7 || y === topY ? 0xbec3c3 : paint;
      return (x + y + z) % 3 === 0 ? 0xe8f5f9 : paint;
    };
    m.set(id, new Vox().box(0, 0, 0, 7, topY, 7, texture).build(0.125, { bottom: true }));
  }
  for (const id of ['glass_block', 'glass_pane']) use(id);
  for (const id of [...Object.keys(HOUSE_BLOCKS), 'snow_floor']) use(id);
  for (const k of KEEPERS) use(carvingId(k));
  for (const { id } of ROOF_COURSES) use(id);
  for (const { id } of SPIRES) use(id);
  for (const id of ['stone_arch', 'stone_pier', 'slit_window', 'chart_table', 'camp_flag', 'fortress_banner']) use(id);
  // straight from the world
  for (const id of ['campfire', 'workbench', 'bed', 'chest', 'wood_wall', 'stone_wall', 'timber_wall', 'log_wall', 'stucco_wall', 'fieldstone_wall', 'stone_rail', 'coral_wall', 'door', 'wood_floor', 'stone_floor', 'paving', 'hay_bale',
    'lantern', 'kelp', 'clam', 'coral']) use(id);
  // 1x1x1 cubic Minecraft L-stair icons for inventory and crafting slots across all woods, stones, and metals
  for (const [id, cols] of [
    ['stairs', [0xa16a42, 0xd8a467, 0x624332]],
    ['stone_stairs', [0x9a9fa6, 0xa8adb4, 0x767b82]],
    ['brick_stairs', [0xb55942, 0xc4674e, 0x8e4230]],
    ...Object.entries(HOUSE_BLOCKS).filter(([, spec]) => spec.stairs).map(([id, spec]) => [id, spec.colors]),
  ]) {
    m.set(id, stairModel(id, cols, 1));
  }
  m.set('dark_oak_log', new Vox().box(0, 0, 0, 7, 7, 7, (x, y, z) => {
    if ((y === 0 || y === 7) && x >= 1 && x <= 6 && z >= 1 && z <= 6) {
      return (x === 1 || x === 6 || z === 1 || z === 6) ? 0x6e4a2c : 0x9c7248;
    }
    return (x + z) % 2 === 0 ? 0x3b2615 : 0x2d1c0f;
  }).build(0.125, { bottom: true }));
  // a vehicle in the hand is a small copy of the one in the world
  for (const id of ['boat', 'cutter', 'galleon', 'submarine', 'trail_cart', 'motorbike', 'car', 'tractor', 'tank', 'plane', 'jetski', 'helicopter', 'rowboat', 'bicycle', 'wood_car']) use(id, id + '#item');
  for (const id of ['slate_roof', 'tile_roof', 'battlement', 'pitch_ridge',
    'pitch_n0', 'pitch_n1', 'pitch_n2', 'pitch_s0', 'pitch_s1', 'pitch_s2']) use(id);
  for (const id of ['roof', 'window', 'brick_floor', 'brick_wall', 'table', 'chair', 'shelf', 'cabinet',
    'lamp', 'planter', 'gate', 'irrigator', 'turnip', 'pumpkin', 'turnip_seeds', 'pumpkin_seeds',
    'parcel', 'treasure_map', 'saddle', 'horse_armor', 'carrot', 'potato', 'corn', 'tomato', 'carrot_seeds', 'potato_seeds', 'corn_seeds', 'tomato_seeds', 'roasted_corn', 'baked_potato', 'vegetable_stew',
    'hull', 'oar', 'pressure_hull', 'propeller', 'axle', 'chassis', 'wheel', 'engine', 'steering_wheel', 'seat', 'sail', 'rudder',
    'ballast_tank', 'viewport', 'bike_frame', 'car_frame', 'tractor_frame', 'tank_hull', 'handlebars', 'car_body', 'big_wheel', 'tracks',
    'armor_plate', 'turret', 'cannon', 'airframe', 'landing_gear', 'wing', 'flight_controls', 'fuel_tank',
    'cutter_hull', 'galleon_hull', 'jetski_hull', 'heli_frame', 'rotor', 'landing_skids',
    'rowboat_hull', 'bicycle_frame', 'wood_car_frame', 'wooden_wheel']) use(id);
  use('fence', 'fence_post');
  use('flower', 'flower0');
  use('fiber', 'tallgrass');
  use('glowcap');
  use('wheat', 'crop3');
  // Minecraft-style cubic stone and half-height stone slab item icons (8x8x8 and 8x4x8 at 0.125)
  m.set('stone', new Vox().box(0, 0, 0, 7, 7, 7, mix(GRAYS, 95)).build(0.125, { bottom: true }));
  m.set('stone_slab', new Vox().box(0, 0, 0, 7, 3, 7, (x, y, z) => (y === 3 ? 0xb2b7be : mix(GRAYS, 97)(x, y, z))).build(0.125, { bottom: true }));
  use('raw_fish', 'fish');

  // Minecraft Wood Log item: miniature 8x8x8 Oak Log block with vertical bark sides & concentric top rings
  m.set('stick', new Vox().box(0, 0, 0, 1, 9, 0, (x, y) => ((x + y) & 1 ? HANDLE : WOOD_DARK)).build(0.08));
  m.set('wood', new Vox().box(0, 0, 0, 7, 7, 7, (x, y, z) => {
    if ((y === 0 || y === 7) && x >= 1 && x <= 6 && z >= 1 && z <= 6) {
      return (x === 1 || x === 6 || z === 1 || z === 6) ? 0xb58650 : 0xdcb47e;
    }
    return ((x + z) % 3 === 0) ? TRUNK_DARK : TRUNK;
  }).build(0.09, { bottom: true }));
  m.set('seeds', new Vox().set(0, 0, 0, 0xd9a066).set(2, 0, 1, 0xcf9459).set(1, 0, 3, 0xd9a066).set(3, 0, 3, 0xb9834a).set(4, 0, 0, 0xcf9459).set(2, 1, 2, 0x7ac74f).build(0.1));
  m.set('coal', lump([0x2b2b33, 0x3a3a44, 0x1f1f26], 75));
  m.set('copper_ore', lump(GRAYS, 76, COPPER));
  m.set('iron_ore', lump(GRAYS, 77, 0x8a3f2c));
  m.set('copper_bar', ingot(COPPER, 0xf0a05a));
  m.set('iron_bar', ingot(0xb8c0c8, IRON));
  m.set('hide', new Vox().box(0, 0, 0, 6, 0, 5, mix([FUR, 0xa07a4c], 78)).set(-1, 0, 0, FUR).set(7, 0, 0, FUR).set(-1, 0, 5, FUR).set(7, 0, 5, FUR).build(0.1));
  m.set('pearl', new Vox().blob(0, 1.5, 0, 1.6, 1.6, 1.6, mix([0xffffff, 0xf2eef7, 0xe6f2ff], 79), 0.05, 79).build(0.1));
  m.set('crystal', new Vox().box(0, 0, 0, 0, 6, 0, 0x9fe8ff).box(-1, 0, -1, -1, 4, -1, 0x7fd4f2).box(1, 0, 1, 1, 5, 1, 0xc8f4ff).box(-2, 0, 1, -2, 2, 1, 0x9fe8ff).build(0.1));

  // food
  m.set('roasted_glowcap', new Vox().box(0, 0, 0, 0, 2, 0, 0xe8e3d2).blob(0, 3, 0, 2.2, 1.3, 2.2, mix([0xb8844a, 0x9a6a3a, 0xc9955a], 44), 0.15, 44).build(0.12));
  m.set('berries', new Vox().blob(-1.2, 1.3, 0, 1.4, 1.4, 1.4, mix([0xd9304f, 0xe8556a], 80), 0.05, 80).blob(1.4, 1.3, 0.6, 1.4, 1.4, 1.4, mix([0xd9304f, 0xc22841], 81), 0.05, 81)
    .blob(0.2, 3, -0.3, 1.3, 1.3, 1.3, mix([0xe8556a, 0xd9304f], 82), 0.05, 82).set(0, 4, 0, 0x4f9c3f).set(1, 5, 0, 0x4f9c3f).build(0.1));
  const apple = (c) => new Vox().blob(0, 2.4, 0, 2.5, 2.4, 2.5, mix(c, 83), 0.08, 83).set(0, 5, 0, 0x5c3a20).set(1, 5, 0, 0x5cb850).build(0.1);
  m.set('apple', apple([0xd94f4f, 0xe86a5a]));
  m.set('roasted_apple', apple([0xb86a2a, 0x9a5220]));
  m.set('bread', new Vox().blob(0, 1.6, 0, 3.4, 1.9, 2.0, mix([0xd9a066, 0xcf9459], 84), 0.08, 84).set(-2, 3, 0, 0xf2d6a0).set(0, 3, 0, 0xf2d6a0).set(2, 3, 0, 0xf2d6a0).build(0.1));
  m.set('raw_meat', haunch(0xd9606a, 0xf2efe6));
  m.set('cooked_meat', haunch(0x9a5a2c, 0xf2efe6));
  m.set('cooked_fish', fishy([0xb9834a, 0xa8743c]));

  // tools and weapons, one shape per kind across all 8 Minecraft tiers (wood through starmetal)
  for (const [tier, c] of [['wooden', 0xb7834e], ['stone', STONE], ['copper', COPPER], ['iron', IRON], ['silver', 0xdfe6ee], ['gold', 0xf2c94c], ['diamond', 0x7fe9f5], ['starmetal', 0x9a7cf0]]) {
    m.set(tier + '_axe', axe(c));
    m.set(tier + '_pickaxe', pickaxe(c));
    m.set(tier + '_sword', sword(c));
    m.set(tier + '_shovel', shovel(c));
    m.set(tier + '_hoe', hoe(c));
  }
  m.set('hoe', hoe(STONE));
  m.set('shovel', shovel(STONE));
  // Minecraft Grass/Dirt block icon (8x8x8 at 0.125: dirt body + green grass top cap)
  m.set('dirt', new Vox().box(0, 0, 0, 7, 7, 7, (x, y, z) => (y >= 6 ? mix(GREENS, 96)(x, y, z) : mix([0x8f633f, 0x7a5233, 0x9a6f48], 96)(x, y, z))).build(0.125, { bottom: true }));
  m.set('torch', new Vox().box(0, 0, 0, 0, 5, 0, HANDLE).box(-1, 6, -1, 1, 7, 1, 0xff8a2a).box(0, 8, 0, 0, 9, 0, 0xffe27a).build(0.1));
  // a jerrycan: empty in bare iron, full in red with a yellow band; and a satchel of tools
  const canister = (body, band) => new Vox().box(0, 0, 0, 4, 5, 2, body).box(0, 0, 0, 4, 0, 2, tone(body, 0.72)).box(0, 3, 0, 4, 3, 2, band)
    .box(0, 6, 0, 2, 6, 2, tone(body, 0.72)).box(3, 6, 1, 4, 7, 1, 0x3a3f46).set(1, 7, 1, tone(body, 1.2)).build(0.1);
  m.set('empty_canister', canister(0xb8c0c8, 0x8b9098));
  m.set('fuel_canister', canister(0xc8443a, 0xf2c94c));
  m.set('repair_kit', new Vox().box(0, 0, 0, 5, 3, 3, 0x8a5a34).box(0, 3, 0, 5, 3, 3, tone(0x8a5a34, 1.2)).box(2, 4, 1, 3, 4, 2, 0x5c3a20)
    .box(0, 1, 0, 5, 1, 0, 0x5c3a20).set(2, 2, 0, 0xf2c94c).box(1, 4, 1, 1, 6, 1, 0xdfe6ee).box(4, 4, 2, 4, 5, 2, 0xb8c0c8).set(4, 6, 2, 0xd9803a).build(0.1));
  // 5 tiers of water flasks: simple glass/water flask -> stitched leather -> copper canteen -> iron & pearl -> magical infinite cask
  m.set('flask', new Vox().box(0, 0, 0, 3, 4, 2, 0x6fc3e8).box(0, 3, 0, 3, 4, 2, 0xa9dcf5).box(1, 5, 0, 2, 6, 2, 0x6fc3e8).box(1, 7, 1, 2, 7, 1, 0x8a5a34).build(0.1));
  m.set('leather_flask', new Vox().box(0, 0, 0, 4, 4, 2, 0x8a5a34).box(0, 2, 0, 4, 2, 2, 0x5ab8f0).box(1, 5, 0, 3, 6, 2, 0x6b4226).box(1, 7, 1, 3, 7, 1, 0xd9c27a).build(0.1));
  m.set('copper_flask', new Vox().box(0, 0, 0, 4, 5, 3, COPPER).box(0, 1, 0, 4, 1, 3, 0x8a5a34).box(0, 3, 0, 4, 3, 3, 0x6fc3e8).box(1, 6, 1, 3, 7, 2, tone(COPPER, 1.2)).box(1, 8, 1, 3, 8, 2, 0xf2c94c).build(0.1));
  m.set('iron_flask', new Vox().box(0, 0, 0, 4, 5, 3, IRON).box(0, 2, 0, 4, 3, 3, 0x7fe9f5).box(0, 0, 0, 4, 0, 3, 0x7c8690).box(1, 6, 1, 3, 7, 2, 0xdfe6ee).box(1, 8, 1, 3, 8, 2, 0x7fe9f5).build(0.1));
  m.set('infinite_cask', new Vox()
    .box(0, 0, 0, 5, 6, 4, 0x5c3a8a)
    .box(0, 1, 0, 5, 1, 4, 0xf2c94c)
    .box(0, 5, 0, 5, 5, 4, 0xf2c94c)
    .box(1, 2, 0, 4, 4, 4, 0x7fe9f5)
    .box(2, 7, 1, 3, 8, 2, 0x8a5ad9)
    .box(2, 9, 1, 3, 9, 2, 0xc8b4ff)
    .set(6, 2, 2, 0xf2c94c)
    .set(7, 2, 2, 0x7fe9f5)
    .build(0.1));
  m.set('watering_can', new Vox().box(0, 0, 0, 4, 4, 3, mix([COPPER, 0xc9722f], 85)).box(5, 2, 1, 7, 2, 2, COPPER).box(8, 3, 1, 8, 4, 2, COPPER).box(-2, 1, 1, -1, 1, 2, 0x8a5a34)
    .box(-2, 2, 1, -2, 4, 2, 0x8a5a34).box(-1, 4, 1, -1, 4, 2, 0x8a5a34).build(0.1));
  const bucket = (inside) => new Vox().box(0, 0, 0, 4, 0, 4, tone(COPPER, 0.8)).box(0, 1, 0, 0, 4, 4, COPPER).box(4, 1, 0, 4, 4, 4, COPPER).box(1, 1, 0, 3, 4, 0, COPPER).box(1, 1, 4, 3, 4, 4, COPPER)
    .box(1, 1, 1, 3, inside ? 3 : 1, 3, inside ?? tone(COPPER, 0.6)).box(0, 5, 2, 0, 6, 2, 0x6b4226).box(4, 5, 2, 4, 6, 2, 0x6b4226).box(1, 7, 2, 3, 7, 2, 0x6b4226);
  m.set('bucket', bucket(null).build(0.1));
  m.set('water_bucket', bucket(0x4fa8e0).build(0.1));
  m.set('glider', new Vox().box(-6, 4, 0, 6, 4, 3, mix([0xf2efe6, 0xe6e0d0], 86)).box(-2, 0, 1, -2, 3, 1, HANDLE).box(2, 0, 1, 2, 3, 1, HANDLE).box(-2, 0, 1, 2, 0, 1, HANDLE).build(0.1));

  // things to wear
  for (const outfit of OUTFIT_LIST) m.set(outfit.id, outfitItemModel(outfit));
  m.set('woven_hat', hat(STRAW, 'brim'));
  m.set('woven_tunic', tunic(STRAW));
  m.set('woven_boots', boots(STRAW));
  m.set('fur_hat', hat(FUR, 'fur'));
  m.set('fur_coat', tunic(FUR, 'fur'));
  m.set('fur_boots', boots(FUR, 'fur'));
  // running gear: a toothed wheel in its metal; plating: a studded plate
  for (const [id, c] of [['silver_drive', 0xdfe6ee], ['gold_drive', 0xf2c94c], ['starmetal_drive', 0x9a7cf0]]) {
    m.set(id, new Vox().box(1, 0, 0, 3, 4, 0, c).box(0, 1, 0, 4, 3, 0, c).set(2, 2, 0, 0x2b2b33).set(2, 5, 0, c).set(2, -1, 0, c).set(-1, 2, 0, c).set(5, 2, 0, c).build(0.1));
  }
  m.set('diamond_plating', new Vox().box(0, 0, 0, 5, 4, 0, 0x8d949c).set(1, 1, 1, 0x7fe9f5).set(4, 1, 1, 0x7fe9f5).set(1, 3, 1, 0x7fe9f5).set(4, 3, 1, 0x7fe9f5).build(0.1));
  // the deep ores, their bars, and a plate suit in each metal
  m.set('silver_ore', lump(GRAYS, 78, 0xdfe6ee));
  m.set('gold_ore', lump(GRAYS, 79, 0xf2c94c));
  m.set('starmetal_ore', lump(GRAYS, 80, 0x9a7cf0));
  m.set('silver_bar', ingot(0xdfe6ee, 0xffffff));
  m.set('gold_bar', ingot(0xf2c94c, 0xffe27a));
  m.set('starmetal_bar', ingot(0x9a7cf0, 0xc9b6ff));
  m.set('diamond', new Vox().box(0, 1, 0, 2, 2, 2, 0x7fe9f5).box(1, 0, 1, 1, 0, 1, 0x5fcfe0).box(0, 3, 0, 2, 3, 2, 0xc8f8ff).set(1, 4, 1, 0xffffff).build(0.1));
  for (const [tier, c] of [['iron', 0xb8c0c8], ['silver', 0xdfe6ee], ['gold', 0xf2c94c], ['diamond', 0x7fe9f5], ['starmetal', 0x9a7cf0]]) {
    m.set(tier + '_helmet', hat(c, 'helm'));
    m.set(tier + '_chestplate', tunic(c, 'plate'));
    m.set(tier + '_boots', boots(c, 'plate'));
  }
  m.set('copper_helmet', hat(COPPER, 'helm'));
  m.set('copper_chestplate', tunic(COPPER, 'plate'));
  m.set('copper_boots', boots(COPPER, 'plate'));
  m.set('heat_hood', hat(CRYSTAL, 'hood'));
  m.set('heat_suit', tunic(CRYSTAL, 'crystal'));
  m.set('heat_boots', boots(CRYSTAL, 'crystal'));
  addArmourModels(m);
  m.set('woven_bag', bag(STRAW, 0));
  m.set('trail_pack', bag(0x8a5a34, 1));
  m.set('large_bag', bag(0x5f7a4a, 2));
  m.set('huge_bag', bag(0x4a5f8a, 3));
  m.set('infinite_bag', bag(0x8a5ad9, 4));
  addFieldItemModels(m);
  addBowModels(m);
  // Magic staves and scepters: sculpted shafts with multi-tone collars, pronged cradles, floating cores & aura crystals
  const ornateStaffVox = (shaft, guard, orb, tip, style = 'prong') => {
    const sDark = tone(shaft, 0.72), sLight = tone(shaft, 1.18), gLight = tone(guard, 1.22);
    const v = new Vox()
      .set(1, 0, 1, guard)
      .box(1, 1, 1, 1, 13, 1, (x, y) => (y % 4 === 0 ? sDark : y === 2 || y === 3 ? WRAP : shaft))
      .box(0, 13, 0, 2, 14, 2, guard)
      .set(1, 13, 0, gLight).set(1, 13, 2, gLight);
    if (style === 'crescent') {
      v.box(-1, 14, 1, -1, 17, 1, guard).box(3, 14, 1, 3, 17, 1, guard)
        .set(-1, 18, 1, gLight).set(3, 18, 1, gLight)
        .box(0, 15, 0, 2, 16, 2, orb).set(1, 17, 1, tip).set(1, 19, 1, tip);
    } else if (style === 'crown') {
      v.box(-1, 14, 0, 3, 14, 2, guard)
        .box(-1, 15, 1, -1, 17, 1, gLight).box(3, 15, 1, 3, 17, 1, gLight)
        .box(1, 15, -1, 1, 17, -1, gLight).box(1, 15, 3, 1, 17, 3, gLight)
        .box(0, 15, 0, 2, 17, 2, orb).set(1, 16, 1, tip).set(1, 18, 1, tip).set(1, 20, 1, tip);
    } else if (style === 'ring') {
      v.box(-1, 15, 1, -1, 18, 1, gLight).box(3, 15, 1, 3, 18, 1, gLight)
        .box(0, 19, 1, 2, 19, 1, guard).set(1, 20, 1, tip)
        .box(0, 16, 0, 2, 17, 2, orb).set(1, 16, 1, tip).set(1, 17, 1, tip);
    } else {
      v.box(0, 15, 1, 0, 17, 1, gLight).box(2, 15, 1, 2, 17, 1, gLight)
        .box(0, 15, 0, 2, 17, 2, orb).set(1, 18, 1, tip).set(1, 19, 1, tip);
    }
    return v.box(1, 6, 1, 1, 7, 1, sLight).build(0.1);
  };

  // Sculpted blades (pommel, bound grip, winged crossguard, beveled multi-tone blade + fuller)
  const bladeVox = (hilt, guard, blade, tip, wide = false) => {
    const bDark = tone(blade, 0.78), bLight = tone(blade, 1.24), gLight = tone(guard, 1.2);
    const v = new Vox()
      .set(1, 0, 1, guard)
      .box(1, 1, 1, 1, 3, 1, hilt)
      .box(-1, 4, 1, 3, 4, 1, guard)
      .set(-1, 5, 1, gLight).set(3, 5, 1, gLight);
    if (wide) {
      v.box(-2, 4, 1, 4, 4, 1, gLight).set(-2, 5, 1, guard).set(4, 5, 1, guard)
        .box(0, 5, 1, 2, 15, 1, bDark)
        .box(1, 5, 1, 1, 16, 1, blade)
        .box(1, 6, 2, 1, 14, 2, bLight)
        .set(0, 16, 1, blade).set(2, 16, 1, blade).set(1, 17, 1, tip).set(1, 18, 1, tip);
    } else {
      v.box(1, 5, 1, 1, 15, 1, blade)
        .box(0, 5, 1, 0, 13, 1, bDark)
        .box(1, 6, 2, 1, 13, 2, bLight)
        .set(1, 16, 1, tip).set(1, 17, 1, tip);
    }
    return v.build(0.1);
  };

  // Standard craftable elemental staffs
  m.set('arcane_staff', ornateStaffVox(HANDLE, IRON, 0x9a6fe0, 0xe4c6ff, 'prong'));
  m.set('frost_scepter', ornateStaffVox(0xdfe6ee, 0x90d4e8, 0x7fe9f5, 0xeafcff, 'crown'));
  m.set('storm_staff', ornateStaffVox(0x5c3a20, 0xf2c94c, 0x6ecbff, 0xffffff, 'crescent'));
  m.set('ember_staff', ornateStaffVox(0x4a2a1a, 0x8a5a34, 0xff6a1a, 0xffd24a, 'prong'));
  m.set('void_staff', ornateStaffVox(0x2a1e3d, 0x9a6fe0, 0x46336b, 0xe4c6ff, 'ring'));

  // New Elemental & Space staffs (including Singularity Blackhole staff)
  m.set('earthshaker_staff', new Vox()
    .set(1, 0, 1, 0xf2c94c)
    .box(1, 1, 1, 1, 13, 1, 0x5c3a20)
    .box(0, 13, 0, 2, 14, 2, 0x8a6a4a)
    .box(-1, 14, 0, 3, 17, 2, 0x7a6048)
    .box(0, 15, -1, 2, 17, 3, 0x9a8068)
    .set(-1, 16, 1, 0xffb02e).set(3, 16, 1, 0xffb02e).set(1, 18, 1, 0xffd24a)
    .build(0.1));
  m.set('verdant_staff', ornateStaffVox(0x4a6b38, 0xc9a06a, 0x66c978, 0xd8ffb0, 'crescent'));
  m.set('nebula_staff', ornateStaffVox(0x241a3d, 0x7fe9f5, 0x8a5cff, 0xf4d8ff, 'ring'));
  m.set('cosmos_staff', ornateStaffVox(0x1b1530, 0xf2c94c, 0x6a3fd9, 0x7fe9f5, 'crown'));
  m.set('blackhole_staff', new Vox()
    .set(1, 0, 1, 0x9a5cff)
    .box(1, 1, 1, 1, 13, 1, (x, y) => (y % 3 === 0 ? 0x3b2466 : 0x161024))
    .box(0, 13, 0, 2, 14, 2, 0xf2c94c)
    .box(-1, 15, 1, -1, 18, 1, 0x7fe9f5)
    .box(3, 15, 1, 3, 18, 1, 0x7fe9f5)
    .box(-1, 16, 0, 3, 16, 2, 0x9a5cff) // glowing accretion ring
    .box(0, 15, 0, 2, 17, 2, 0x05030a) // dark event-horizon core
    .set(1, 19, 1, 0x52e3ff).set(1, 20, 1, 0xffffff)
    .build(0.1));

  // Giant-slaying weapons: sculpted iron-shod lance-staff and caged molten meteor rod
  m.set('giantbane_staff', new Vox()
    .set(1, 0, 1, 0xf2c94c)
    .box(1, 1, 1, 1, 14, 1, 0x3a3f46)
    .box(0, 14, 0, 2, 14, 2, IRON)
    .box(-1, 15, 1, 3, 15, 1, 0xf2c94c)
    .box(0, 15, 0, 2, 17, 2, 0xffc24a)
    .box(1, 18, 1, 1, 20, 1, 0xffe08a)
    .set(1, 21, 1, 0xff5a3a)
    .build(0.1));
  m.set('meteor_rod', new Vox()
    .set(1, 0, 1, 0xff7a2a)
    .box(1, 1, 1, 1, 12, 1, 0x4a2a1a)
    .box(0, 12, 0, 2, 12, 2, 0x3a3f46)
    .box(0, 13, 0, 0, 16, 0, 0x3a3f46).box(2, 13, 0, 2, 16, 0, 0x3a3f46)
    .box(0, 13, 2, 0, 16, 2, 0x3a3f46).box(2, 13, 2, 2, 16, 2, 0x3a3f46)
    .box(0, 13, 0, 2, 15, 2, 0x5a3a2a)
    .set(0, 14, 1, 0xff7a2a).set(2, 13, 1, 0xffd24a).set(1, 15, 0, 0xff7a2a).set(1, 13, 2, 0xff5a1a).set(1, 17, 1, 0xffd24a)
    .build(0.1));

  // Guild-exclusive weapons & staves (unique+ sculpted silhouettes)
  m.set('b_greatsword', bladeVox(0x5c3a20, 0xb8c0c8, 0x9a6fe0, 0xdfe6ee, true));
  m.set('a_runeblade', bladeVox(0x5c3a20, 0xf2c94c, 0xe0a040, 0xfff0a0, true));
  m.set('a_aether_staff', ornateStaffVox(0x5c3a20, 0xe0a040, 0x9a6fe0, 0xf4d8ff, 'crescent'));
  m.set('s_halberd', new Vox()
    .set(1, 0, 1, 0xf2c94c).box(1, 1, 1, 1, 14, 1, 0x5c3a20).box(0, 13, 0, 2, 13, 2, 0xf2c94c)
    .box(2, 11, 1, 5, 15, 1, 0xf2c94c).box(5, 10, 1, 6, 16, 1, 0xfff2a8)
    .box(-1, 12, 1, 0, 14, 1, 0xe0a040).box(1, 14, 1, 1, 19, 1, 0xffffff)
    .build(0.1));
  m.set('s_solar_staff', ornateStaffVox(0x6b3f22, 0xf2c94c, 0xff7a3a, 0xfff2a8, 'crown'));
  m.set('ss_glaive', new Vox()
    .set(1, 0, 1, 0xff7a3a).box(1, 1, 1, 1, 12, 1, 0x3a3f46).box(0, 12, 0, 2, 12, 2, 0xff7a3a)
    .box(1, 13, 1, 2, 18, 1, 0x6ecbff).box(2, 14, 1, 3, 17, 1, 0xbfefff).set(1, 19, 1, 0xffffff)
    .build(0.1));
  m.set('ss_astral_staff', ornateStaffVox(0x3a3f46, 0xff7a3a, 0x6ecbff, 0xeafcff, 'ring'));
  m.set('sss_greatsword', bladeVox(0x2a0814, 0xff3a6a, 0xd92b4b, 0xffd24a, true));
  m.set('sss_celestial_staff', ornateStaffVox(0x2a0814, 0xff3a6a, 0xfff2a8, 0xffffff, 'crown'));
  m.set('ex_blade', bladeVox(0xf2c94c, 0xf4d8ff, 0xf4d8ff, 0xffffff, true));
  m.set('ex_staff', ornateStaffVox(0xf2c94c, 0xf4d8ff, 0xc890ff, 0xffffff, 'crown'));
  /**
   * 3D voxel models for all 12 Dungeon-Exclusive Weapons (Tiers I–VI).
   *
   * How: Constructs distinct blade, wand/scepter/staff, recurve bow, and heavy arbalest silhouettes
   * in tier-matched palettes (iron/ember, silver/moonlight, gilded gold, obsidian crimson, abyssal
   * violet, and cataclysmic starlight-gold).
   * Why: Every item in `ITEMS` needs a voxel model for 3D held rendering and automatic HUD/inventory icons.
   * Benefits:
   * - Visually distinguishes dungeon clear trophies from standard craftable or guild-rank gear.
   */
  m.set('delver_fang', new Vox().set(1, 0, 1, 0x9aa1a8).box(1, 1, 1, 1, 3, 1, 0x4a3220).box(-1, 4, 1, 3, 4, 1, 0x9aa1a8).box(1, 5, 1, 1, 12, 1, 0xcfd7e0).set(2, 9, 1, 0x7fe9f5).set(1, 13, 1, 0x7fe9f5).build(0.1));
  m.set('crypt_wand', ornateStaffVox(0x3b2c2a, 0x6b7078, 0xd9642c, 0xffe27a, 'prong'));
  m.set('silver_reaver', bladeVox(0x2f343d, 0xdfe6ee, 0xc6d8ea, 0xffffff, true));
  m.set('moonvault_bow', new Vox().box(0, 2, 0, 0, 12, 0, 0xdfe6ee).box(1, 1, 0, 2, 2, 0, 0x7a8ca8).box(2, 3, 0, 3, 5, 0, 0xb8d4f0).box(3, 6, 0, 3, 8, 0, 0xf2c94c).box(2, 9, 0, 3, 11, 0, 0xb8d4f0).box(1, 12, 0, 2, 13, 0, 0x7a8ca8).set(3, 7, 1, 0xffffff).build(0.1));
  m.set('gilded_executioner', bladeVox(0x4a2a1a, 0xf2c94c, 0xe8b83a, 0xffffff, true));
  m.set('aurelia_scepter', ornateStaffVox(0x5c3a20, 0xf2c94c, 0xffe27a, 0xffffff, 'crescent'));
  m.set('obsidian_cleaver', new Vox().set(1, 0, 1, 0xd93a4a).box(1, 1, 1, 1, 4, 1, 0x2b2430).box(-2, 4, 1, 4, 5, 1, 0xd93a4a).box(0, 6, 1, 2, 15, 1, 0x26202e).box(2, 7, 1, 3, 14, 1, 0xff5a3a).set(1, 16, 1, 0xffb02e).set(1, 17, 1, 0xffffff).build(0.1));
  m.set('dreadvault_crossbow', new Vox().box(1, 0, 1, 1, 11, 1, 0x2a2430).box(-3, 9, 1, 5, 10, 1, 0x5c5068).box(-4, 8, 1, -3, 9, 1, 0xd93a4a).box(5, 8, 1, 6, 9, 1, 0xd93a4a).box(1, 6, 2, 1, 12, 2, 0xff8a3a).build(0.1));
  m.set('abyss_reaper', new Vox().set(1, 0, 1, 0xf2c94c).box(1, 1, 1, 1, 13, 1, 0x221633).box(1, 13, 1, 6, 14, 1, 0x6a3fd9).box(5, 10, 1, 7, 13, 1, 0x9a6fe0).set(7, 9, 1, 0xf4d8ff).box(0, 12, 0, 2, 13, 2, 0xf2c94c).set(1, 15, 1, 0xe4c6ff).build(0.1));
  m.set('voidheart_grimoire', openBookVox(0x1f1430, 0xd9ccef, 0x5a28b8, 0xe4c6ff, 0x9a6fe0));
  m.set('cataclysm_greatsword', bladeVox(0x2a1428, 0xf2c94c, 0xff3a6a, 0xffffff, true));
  m.set('chronicle_staff', ornateStaffVox(0x2a1428, 0xf2c94c, 0xff3a6a, 0xffffff, 'crown'));
  // Craftable OP Relic Tools & Mythic Apex Weapons
  m.set('vein_breaker', new Vox().set(1, 0, 1, 0xf2c94c).box(1, 1, 1, 1, 11, 1, 0x4a2a1a).box(-3, 11, 1, 5, 12, 1, 0x7fe9f5).box(-4, 10, 1, -3, 11, 1, 0xff8a3a).box(5, 10, 1, 6, 11, 1, 0xff8a3a).box(0, 11, 0, 2, 13, 2, 0xf2c94c).set(1, 14, 1, 0xffffff).build(0.1));
  m.set('world_feller', new Vox().set(1, 0, 1, 0xf2c94c).box(1, 1, 1, 1, 12, 1, 0x4a2a1a).box(2, 9, 1, 5, 13, 1, 0xff7a2a).box(5, 8, 1, 6, 14, 1, 0xffd24a).box(-2, 10, 1, 0, 12, 1, 0xf2c94c).box(0, 10, 0, 2, 12, 2, 0x3a3f46).build(0.1));
  m.set('harvest_scythe', new Vox().set(1, 0, 1, 0xf2c94c).box(1, 1, 1, 1, 13, 1, 0x5c3a20).box(1, 13, 1, 6, 14, 1, 0xdfe6ee).box(5, 11, 1, 7, 13, 1, 0x7fe9f5).set(7, 10, 1, 0xffffff).box(0, 12, 0, 2, 13, 2, 0xf2c94c).build(0.1));
  m.set('dawnbreaker_blade', bladeVox(0x4a2a1a, 0xf2c94c, 0xff8a3a, 0xffffff, true));
  // The katanas: a bound grip, a round guard, and a thin blade (back and pale edge) that curves back
  // toward the tip. The edge carries the blade's lightning colour every few voxels.
  const katanaVox = (wrap, cord, guard, back, edge, spark) => {
    const v = new Vox().set(0, 0, 0, guard);
    for (let y = 1; y <= 5; y++) v.set(0, y, 0, y % 2 ? wrap : cord);
    v.box(-1, 6, -1, 1, 6, 1, guard).set(0, 7, 0, 0xc9a24a);
    for (let y = 8; y <= 24; y++) {
      const bend = -Math.round(((y - 8) / 16) ** 2 * 1.4);
      v.set(bend, y, 0, back);
      if (y < 24) v.set(bend + 1, y, 0, y % 4 === 1 ? spark : edge);
    }
    return v.build(0.1);
  };
  m.set('sparkreed_katana', katanaVox(0x26344a, 0xd8d0bc, 0x3a3a40, 0xa8b2bc, 0xe8eef3, 0x8fd8ff));
  m.set('stormline_katana', katanaVox(0x1c2c5a, 0x6ecbff, 0x2a2e3a, 0x8a96a6, 0xdcecff, 0x6ecbff));
  m.set('nightbolt_katana', katanaVox(0x160a12, 0xe0182d, 0x0e0a10, 0x2a2430, 0xb8b0c8, 0x9b8cff));
  m.set('astral_weaver_staff', ornateStaffVox(0x2a1e3d, 0x7fe9f5, 0x9a7cf0, 0xffffff, 'crown'));
  m.set('starfall_bow', new Vox().box(0, 2, 0, 0, 12, 0, 0xdfe6ee).box(1, 1, 0, 2, 2, 0, 0x9a7cf0).box(2, 3, 0, 3, 5, 0, 0x7fe9f5).box(3, 6, 0, 3, 8, 0, 0xf2c94c).box(2, 9, 0, 3, 11, 0, 0x7fe9f5).box(1, 12, 0, 2, 13, 0, 0x9a7cf0).set(3, 7, 1, 0xffffff).set(1, 0, 0, 0xf2c94c).set(1, 14, 0, 0xf2c94c).build(0.1));
  m.set('titan_crusher', new Vox().set(1, 0, 1, 0xf2c94c).box(1, 1, 1, 1, 11, 1, 0x3a3f46).box(-2, 11, 0, 4, 15, 2, 0x9a7cf0).box(-3, 12, 0, -2, 14, 2, 0xf2c94c).box(4, 12, 0, 5, 14, 2, 0xf2c94c).box(0, 12, -1, 2, 14, 3, 0x7fe9f5).set(1, 16, 1, 0xffffff).build(0.1));
  /**
   * 3D voxel models for all 25 expanded craftable, droppable, and story/quest-unlocked weapons.
   *
   * How: Constructs distinct voxel silhouettes for daggers, spears/lances/tridents, warhammers/mauls,
   * battleaxes/greataxes, rapiers/claymores, recurve/war/storm bows, wands, grimoires, and staves.
   * Why: Guarantees every new weapon in `WEAPON_ITEMS` renders accurately in-hand, in 3D world
   * displays, and in auto-rendered HUD/Crafting icons (`models.test.js`).
   * Benefits:
   * - Instant silhouette differentiation across weapon archetypes and progression tiers.
   */
  const bowVox = (limb, grip, tip, string = 0xdfe6ee) => new Vox()
    .box(0, 2, 0, 0, 11, 0, string)
    .box(1, 1, 0, 2, 2, 0, tip)
    .box(2, 3, 0, 3, 5, 0, limb)
    .box(3, 6, 0, 3, 7, 0, grip)
    .box(2, 8, 0, 3, 10, 0, limb)
    .box(1, 11, 0, 2, 12, 0, tip)
    .build(0.1);
  const spearVox = (shaft, collar, blade, tip) => new Vox()
    .set(1, 0, 1, collar)
    .box(1, 1, 1, 1, 12, 1, shaft)
    .box(0, 12, 1, 2, 12, 1, collar)
    .box(1, 13, 1, 1, 17, 1, blade)
    .set(0, 14, 1, tone(blade, 0.82)).set(2, 14, 1, tone(blade, 0.82))
    .set(1, 18, 1, tip)
    .build(0.1);
  const hammerVox = (shaft, head, trim) => new Vox()
    .set(1, 0, 1, trim)
    .box(1, 1, 1, 1, 11, 1, shaft)
    .box(-2, 11, 0, 4, 14, 2, head)
    .box(-3, 12, 0, -2, 13, 2, trim)
    .box(4, 12, 0, 5, 13, 2, trim)
    .set(1, 15, 1, trim)
    .build(0.1);
  const axeVox = (shaft, blade, edge) => new Vox()
    .set(1, 0, 1, edge)
    .box(1, 1, 1, 1, 12, 1, shaft)
    .box(2, 9, 1, 5, 13, 1, blade)
    .box(5, 8, 1, 6, 14, 1, edge)
    .box(-1, 10, 1, 0, 12, 1, blade)
    .build(0.1);
  m.set('flint_dagger', new Vox().box(1, 0, 1, 1, 3, 1, 0x6b4a2b).box(0, 4, 1, 2, 4, 1, 0x8a7d72).box(1, 5, 1, 1, 9, 1, 0x9aa1a8).set(1, 10, 1, 0xd8dee6).build(0.1));
  m.set('copper_spear', spearVox(HANDLE, 0x8a5a34, COPPER, 0xffc68a));
  m.set('iron_warhammer', hammerVox(HANDLE, IRON, 0xdfe6ee));
  m.set('iron_battleaxe', axeVox(HANDLE, IRON, 0xdfe6ee));
  m.set('recurve_bow', bowVox(0x8a5a34, 0x4a2a1a, 0xd9a86c));
  m.set('bone_bow', bowVox(0xe3dcc8, 0x6b4a2b, 0xf2c94c));
  m.set('silver_rapier', new Vox().set(1, 0, 1, 0xf2c94c).box(1, 1, 1, 1, 3, 1, 0x5c3a20).box(0, 3, 0, 2, 4, 2, 0xf2c94c).box(1, 5, 1, 1, 15, 1, 0xdfe6ee).set(1, 16, 1, 0xffffff).build(0.1));
  m.set('venom_fang_dagger', new Vox().set(1, 0, 1, 0x8be06a).box(1, 1, 1, 1, 3, 1, 0x3b4d2b).box(0, 4, 1, 2, 4, 1, 0x6aa84f).box(1, 5, 1, 1, 10, 1, 0x8be06a).set(2, 8, 1, 0x5a9440).set(1, 11, 1, 0xd8ffb0).build(0.1));
  m.set('frostbite_halberd', axeVox(0xdfe6ee, 0x7fe9f5, 0xeafcff));
  m.set('volcanic_greataxe', axeVox(0x3a2420, 0xd93a2a, 0xffa83a));
  m.set('thunder_javelin_bow', bowVox(0x4b6a8f, 0xf2c94c, 0x7fd8ff, 0xfff2a8));
  m.set('tidal_trident', new Vox().set(1, 0, 1, 0x7fe9f5).box(1, 1, 1, 1, 12, 1, 0x2f8f7a).box(-1, 12, 1, 3, 13, 1, 0xdfe6ee).box(-1, 14, 1, -1, 17, 1, 0x7fe9f5).box(1, 14, 1, 1, 18, 1, 0xffffff).box(3, 14, 1, 3, 17, 1, 0x7fe9f5).build(0.1));
  m.set('sunforged_claymore', bladeVox(0x5c3a20, 0xf2c94c, 0xffe08a, 0xffffff, true));
  m.set('glacier_wand', ornateStaffVox(0xdfe6ee, 0x90d4e8, 0x7fe9f5, 0xffffff, 'prong'));
  m.set('cinder_grimoire', openBookVox(0x8f2929, 0xf3e3c0, 0xd2551f, 0xffd36a, 0xf2c94c));
  m.set('rimeglass_grimoire', openBookVox(0x2f5f8f, 0xeaf6ff, 0x5aaee0, 0xbff4ff, 0xdfe6ee));
  m.set('stormcall_grimoire', openBookVox(0x2c3550, 0xeef0f6, 0x4b78c8, 0xfff27a, 0xf2c94c));
  m.set('thornleaf_grimoire', openBookVox(0x3b5a2a, 0xeef3dc, 0x4f9a3a, 0xc8ff8a, 0x8a6a3a));
  m.set('sunlit_grimoire', openBookVox(0xd9a83a, 0xfff8e6, 0xe08a2a, 0xffffff, 0xfff2a8));
  m.set('gloomwrit_grimoire', openBookVox(0x241c2c, 0xcfc4d6, 0x4a3a5c, 0x9a6fe0, 0x5c4a70));
  m.set('banshee_lute_staff', ornateStaffVox(0x3a2c4a, 0xb8a8c8, 0x9a6fe0, 0xf4d8ff, 'ring'));
  // Story & Quest-Unlocked Weapons
  m.set('hesper_emberblade', bladeVox(0x4a2a1a, 0xd96b27, 0xff9a3a, 0xfff2a8, false));
  m.set('watcher_longbow', bowVox(0x6b3f22, 0xd96b27, 0xffc24a));
  m.set('sealbreaker_lance', spearVox(0x382c66, 0xf2c94c, 0x9a7cf0, 0xffffff));
  m.set('hearthkeeper_staff', ornateStaffVox(0x5c3a20, 0xf2c94c, 0xff7a2a, 0xfff2a8, 'crown'));
  m.set('beastbane_cleaver', axeVox(0x5a3d2a, 0xc9a184, 0xff6a4a));
  m.set('forgemaster_maul', hammerVox(0x4a2a1a, 0xf2c94c, 0xff7a2a));
  m.set('arcanist_scepter', ornateStaffVox(0x2a1e3d, 0x7fe9f5, 0xa87dff, 0xffffff, 'crescent'));
  m.set('vanguard_banner_spear', spearVox(0x3a62b8, 0xf2c94c, 0xdfe6ee, 0x7fe9f5));
  m.set('titan_eclipse_edge', bladeVox(0x221b30, 0xffd24a, 0x9a7cf0, 0xffffff, true));
  m.set('rime_pickaxe', pickaxe(0x90d7e8));
  m.set('coin', gladeCoin());
  // animal goods and what creatures drop
  m.set('feather', new Vox().box(0, 0, 0, 0, 2, 0, 0xd9c9a8).box(-1, 3, 0, 1, 8, 0, 0xfff6e3).box(0, 9, 0, 0, 10, 0, 0xfff6e3).set(-2, 5, 0, 0xe9dcc4).set(2, 6, 0, 0xe9dcc4).build(0.1));
  m.set('bone', new Vox().box(0, 1, 0, 6, 1, 0, 0xf3e6cc).box(-1, 0, 0, -1, 2, 0, 0xf3e6cc).box(7, 0, 0, 7, 2, 0, 0xf3e6cc).set(-2, 0, 0, 0xe4d4b4).set(-2, 2, 0, 0xe4d4b4).set(8, 0, 0, 0xe4d4b4).set(8, 2, 0, 0xe4d4b4).build(0.1));
  m.set('leather', new Vox().box(0, 0, 0, 6, 0, 5, mix([0x8a5a34, 0x7a4b2c, 0x9a6a40], 90)).box(1, 1, 1, 5, 1, 4, 0x9a6a40).build(0.1));
  m.set('leather_cap', hat(0x8a5a34, 'cap'));
  m.set('leather_tunic', tunic(0x8a5a34, 'leather'));
  m.set('leather_boots', boots(0x8a5a34, 'leather'));
  m.set('gloom_shard', new Vox().box(0, 0, 0, 1, 2, 1, 0x46336b).box(0, 3, 0, 0, 6, 0, 0x9a6fd6).box(1, 3, 1, 1, 4, 1, 0x6a4fa0).set(0, 7, 0, 0xd9c2ff).build(0.1));
  m.set('brute_tusk', new Vox().box(0, 0, 0, 1, 1, 1, 0x634857).box(0, 2, 0, 1, 4, 0, 0xf3e6cc).box(1, 5, 0, 1, 7, 0, 0xf3e6cc).set(2, 8, 0, 0xfff6e3).build(0.1));
  m.set('venom_sac', new Vox().blob(0, 2, 0, 2.3, 2.4, 2.1, mix([0x6aa84f, 0x8be06a, 0x5a9440], 91), 0.1, 91).box(0, 4, 0, 0, 5, 0, 0x436a30).set(-1, 1, 2, 0xd8ffb0).build(0.1));
  m.set('golem_core', new Vox().blob(0, 2.2, 0, 2.4, 2.2, 2.4, mix([0x8b9098, 0x9a9fa6], 92), 0.1, 92).box(-1, 2, 2, 0, 3, 2, 0x7ff0ff).set(0, 4, 0, 0x7ff0ff).build(0.1));
  // Mythic relic: faceted royal-violet crystal bound in gold rings, dropped by Mythical quests
  m.set('mythic_relic', new Vox()
    .box(-1, 1, -1, 1, 5, 1, 0x8a5ad9)
    .box(0, 0, 0, 0, 6, 0, 0xd8b4ff)
    .box(-2, 2, 0, 2, 4, 0, 0xf2c94c)
    .box(0, 2, -2, 0, 4, 2, 0xf2c94c)
    .set(0, 3, 2, 0xfff3c4).set(0, 3, -2, 0xfff3c4).set(2, 3, 0, 0xfff3c4).set(-2, 3, 0, 0xfff3c4)
    .build(0.1));
  /**
   * Voxel item models for the 8 specialty tailoring & enchantment materials.
   *
   * How: Builds distinct compact silhouettes for `silk_thread` (silver-lavender spool),
   * `sunweave_cloth` (gold-edged folded bolt), `tide_pearl` (glowing aqua sphere), `ember_heart`
   * (molten core), `frost_heart` (glacial crystal), `gale_feather` (cyan-gold storm plume),
   * `rune_vellum` (wax-sealed scroll), and `astral_thread` (starlit violet-gold skein).
   * Why: Every registered item in `ITEMS` requires a voxel mesh for HUD/inventory/crafting icons.
   * Benefits: Immediate visual recognition across crafting grids, drops, and reward tooltips.
   */
  m.set('silk_thread', new Vox()
    .box(1, 0, 1, 3, 0, 3, 0x8a5a34).box(1, 5, 1, 3, 5, 3, 0x8a5a34)
    .box(1, 1, 1, 3, 4, 3, 0xe8e0ff).box(2, 2, 0, 2, 3, 4, 0xc8b4ff).set(0, 2, 2, 0xffffff)
    .build(0.1));
  m.set('sunweave_cloth', new Vox()
    .box(0, 0, 0, 6, 2, 4, 0xf2c94c).box(1, 1, 0, 5, 3, 4, 0xfff2c0)
    .box(0, 1, 1, 6, 1, 3, 0xd99038).set(3, 3, 2, 0xffffff)
    .build(0.1));
  m.set('tide_pearl', new Vox()
    .blob(0, 2, 0, 2.2, 2.2, 2.2, mix([0x38d9e8, 0x7ff5ff, 0x269cb0], 93), 0.1, 93)
    .set(0, 4, 0, 0xffffff).set(2, 2, 1, 0xeafcff)
    .build(0.1));
  m.set('ember_heart', new Vox()
    .blob(0, 2, 0, 2.2, 2.2, 2.2, mix([0xd93822, 0xff7a2a, 0x3a2024], 94), 0.15, 94)
    .box(-1, 2, 1, 1, 3, 2, 0xffd24a).set(0, 4, 0, 0xfff2a8)
    .build(0.1));
  m.set('frost_heart', new Vox()
    .box(0, 0, 0, 2, 5, 2, 0x7fe9f5).box(-1, 1, 1, 3, 3, 1, 0xbfefff)
    .box(1, 1, -1, 1, 4, 3, 0xd9f8ff).set(1, 6, 1, 0xffffff)
    .build(0.1));
  m.set('gale_feather', new Vox()
    .box(0, 0, 0, 0, 2, 0, 0xf2c94c).box(-1, 3, 0, 1, 8, 0, 0xbfefff)
    .box(0, 9, 0, 0, 11, 0, 0xffffff).set(-2, 5, 0, 0x7fd8ff).set(2, 7, 0, 0x7fd8ff)
    .build(0.1));
  m.set('rune_vellum', new Vox()
    .box(0, 0, 0, 5, 4, 1, 0xf2e6c9).box(0, 0, 0, 5, 0, 2, 0xd9c28f).box(0, 4, 0, 5, 4, 2, 0xd9c28f)
    .box(2, 1, 2, 3, 3, 2, 0x9a6fe0).set(2, 2, 2, 0x7fe9f5).set(4, 2, 2, 0xd93a4a)
    .build(0.1));
  m.set('astral_thread', new Vox()
    .box(1, 0, 1, 3, 0, 3, 0xf2c94c).box(1, 5, 1, 3, 5, 3, 0xf2c94c)
    .box(1, 1, 1, 3, 4, 3, 0x9a6fe0).box(0, 2, 2, 4, 3, 2, 0x7fe9f5).set(2, 6, 2, 0xffffff)
    .build(0.1));
  m.set('snapper_fang', new Vox().box(0, 0, 0, 2, 1, 1, 0x2f5f6a).box(0, 2, 0, 1, 4, 0, 0xe6ecef).box(0, 5, 0, 0, 7, 0, 0xffffff).build(0.1));
  m.set('ember_axe', axe(0xff9845));
  m.set('diving_mask', new Vox().box(0, 0, 0, 6, 3, 0, 0x2b2b33).box(1, 1, 0, 2, 2, 0, 0x6fc3e8).box(4, 1, 0, 5, 2, 0, 0x6fc3e8).box(-1, 1, 1, -1, 2, 3, 0x2b2b33).box(7, 1, 1, 7, 2, 3, 0x2b2b33).build(0.1));
  return m;
}

// The Glade coin: an upright gold disc, thin enough that icons show it face on, with a rim that
// catches the light at the top left and a raised four-pointed star struck on its face.
// A grimoire, lying open: two pages spread in a shallow V over the cover, the spine down the middle,
// runes on both pages and a glowing sigil where the spell sits. Faces +z, so it is read from the front.
function openBookVox(cover, page, rune, glow, trim = cover) {
  const v = new Vox();
  const lift = (a) => (a < 2 ? 0 : a < 5 ? 1 : 2); // how far a column of the spread rises from the spine
  for (let x = -6; x <= 6; x++) {
    const a = Math.abs(x), z = lift(a);
    v.box(x, 0, z, x, 8, z, a === 6 ? trim : cover);
    if (a >= 1 && a <= 5) v.box(x, 1, z + 1, x, 7, z + 1, page);
  }
  v.box(0, 0, 0, 0, 8, 0, trim).box(0, 1, 1, 0, 7, 1, rune); // the spine and the gutter
  for (const s of [-1, 1]) {
    // a few lines of runes on each page, and a sigil glowing in the middle of the right-hand one
    v.set(s * 2, 6, 2, rune).set(s * 3, 6, 2, rune).set(s * 4, 6, 2, rune);
    v.set(s * 2, 4, 2, rune).set(s * 4, 4, 2, rune);
    v.set(s * 2, 2, 2, rune).set(s * 3, 2, 2, rune);
  }
  v.set(3, 4, 2, glow).set(-3, 4, 2, glow).set(5, 4, 3, glow);
  return v.build(0.1);
}

function gladeCoin() {
  const v = new Vox(), R = 6.6, cy = 6.5;
  for (let y = 0; y <= 13; y++) {
    for (let x = -7; x <= 6; x++) {
      const dx = x + 0.5, dy = y - cy, d = Math.hypot(dx, dy);
      if (d > R) continue;
      const light = dy - dx; // > 0 toward the top left
      const rim = d > R - 1.4;
      const face = rim ? (light > 2 ? 0xffe7a0 : light < -2 ? 0xb07f22 : 0xdcab3c) : d > R - 2.2 ? 0xb8862a : 0xf0c445;
      v.set(x, y, 0, rim ? face : 0xd6a334).set(x, y, 1, face);
      const ax = Math.abs(dx), ay = Math.abs(dy);
      if (ax + ay <= 2.5 || (ax < 1 && ay <= 3.6) || (ay < 1 && ax <= 3.6)) v.set(x, y, 2, light > 0 ? 0xfff2c0 : 0xffd866);
    }
  }
  return v.build(0.045, { jitter: 0 });
}
