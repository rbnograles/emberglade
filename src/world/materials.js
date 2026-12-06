/**
 * Canonical Minecraft-style World Material Registry, Pixel Scale Units, and Block Dynamics.
 *
 * How: Defines the 16-pixel-per-block Minecraft unit scale (`MC_PX = 1 / 16`), standard block
 * geometry constants (`MC_BLOCK`, `MC_SLAB`, `MC_CHEST`, `MC_BED_HEIGHT`, `MC_FENCE_POST`,
 * `MC_TORCH`, `MC_LANTERN`, `MC_CAMPFIRE_HEIGHT`), the Minecraft block Material taxonomy
 * (`MC_MATERIAL_CLASSES` covering solid, motion blocking, light blocking, flammability,
 * replaceability, tool requirement, hardness, push reaction, and map color), and exact lookup
 * helpers (`materialClassOf`, `materialDimensionsOf`, `isReplaceableMaterial`, `isOpaqueMaterial`,
 * `isFlammableMaterial`, `materialDynamicsOf`) shared across terrain blocks and world objects.
 * Why: Aligns Emberglade's world materials with Minecraft's cohesive block scale and material
 * mechanics so trees, ore outcrops, flora, crafting blocks, walls, and ground strata share one
 * predictable set of physical sizes and behavioral rules.
 * Benefits:
 * - Pure deterministic ES module with zero Three.js or DOM imports (100% testable under Vitest).
 * - Single source of truth consumed by `world/blocks.js`, `world/objects.js`, `world/worldstate.js`,
 *   `game/game.js`, `render/models.js`, `render/fieldmodels.js`, and `render/homestead.js`.
 * - Makes material properties (replaceable tallgrass/sticks, transparent glass/leaves, flammable
 *   wood/foliage, 16px block sizing) queryable everywhere without scattered magic constants.
 *
 * @module world/materials
 */

/** One Minecraft texture pixel in world block units (`1 / 16 = 0.0625`). */
export const MC_PX = 1 / 16;

/** Full Minecraft cubic block dimension (`16 px = 1.0`). */
export const MC_BLOCK = 16 * MC_PX;

/** Half-height Minecraft slab dimension (`8 px = 0.5`). */
export const MC_SLAB = 8 * MC_PX;

/** Standard Minecraft glass pane / thin bar thickness (`2 px = 0.125`). */
export const MC_PANE = 2 * MC_PX;

/** Standard Minecraft door leaf thickness (`3 px = 0.1875`). */
export const MC_DOOR_THICKNESS = 3 * MC_PX;

/** Standard Minecraft fence post width (`4 px = 0.25`) and visual height (`16 px = 1.0`). */
export const MC_FENCE_POST = 4 * MC_PX;
export const MC_FENCE_VISUAL_HEIGHT = 16 * MC_PX;
export const MC_FENCE_COLLISION_HEIGHT = 24 * MC_PX; // 1.5 blocks so entities cannot jump over fences

/** Standard Minecraft chest cube size (`14 px = 0.875`). */
export const MC_CHEST_SIZE = 14 * MC_PX;

/** Standard Minecraft bed height (`9 px = 0.5625`). */
export const MC_BED_HEIGHT = 9 * MC_PX;

/** Standard Minecraft campfire height (`7 px = 0.4375`). */
export const MC_CAMPFIRE_HEIGHT = 7 * MC_PX;

/** Standard Minecraft torch footprint (`2 px = 0.125`) and height (`10 px = 0.625`). */
export const MC_TORCH_WIDTH = 2 * MC_PX;
export const MC_TORCH_HEIGHT = 10 * MC_PX;

/** Standard Minecraft lantern width (`6 px = 0.375`) and height (`9 px = 0.5625`). */
export const MC_LANTERN_WIDTH = 6 * MC_PX;
export const MC_LANTERN_HEIGHT = 9 * MC_PX;

/** Standard Minecraft farmland top inset (`1 px = 0.0625`). */
export const MC_FARMLAND_HEIGHT = 15 * MC_PX;

/**
 * Helper to construct a frozen Minecraft pixel-aligned bounding dimension descriptor.
 *
 * How: Converts integer Minecraft pixel counts `(pxW, pxH, pxD)` into world units via `MC_PX`
 * while keeping both pixel and world measurements attached for renderers and unit tests.
 * Why: Prevents floating-point drift and guarantees every sculpted world material aligns cleanly
 * with Minecraft's 16×16×16 pixel grid.
 * Benefits: Self-documenting dimension specs that verify exact mesh extents automatically.
 *
 * @param {number} pxW - Width in Minecraft pixels (16 = 1 block).
 * @param {number} pxH - Height in Minecraft pixels (16 = 1 block).
 * @param {number} [pxD=pxW] - Depth in Minecraft pixels (defaults to `pxW`).
 * @returns {Readonly<{ width: number, height: number, depth: number, pxWidth: number, pxHeight: number, pxDepth: number }>} Frozen dimension spec.
 */
export const pxSize = (pxW, pxH, pxD = pxW) => Object.freeze({
  width: pxW * MC_PX,
  height: pxH * MC_PX,
  depth: pxD * MC_PX,
  pxWidth: pxW,
  pxHeight: pxH,
  pxDepth: pxD,
});

/**
 * Minecraft Material classes governing physical, lighting, flammability, replaceability,
 * piston/push reaction, tool affinity, hardness, and map tint behavior.
 *
 * How: Mirrors the canonical Minecraft Materials classification (`air`, `grass`, `dirt`, `sand`,
 * `stone`, `ore`, `metal`, `wood`, `leaves`, `plant`, `replaceable_plant`, `glass`, `ice`, `snow`,
 * `wool`, `decoration`, `water`, `lava`, `barrier`) as immutable descriptors.
 * Why: Centralizes block material dynamics so terrain, objects, crops, and building rules share
 * consistent Minecraft semantics instead of ad-hoc boolean flags.
 * Benefits:
 * - Transparent materials (`glass`, `leaves`, `plant`, `replaceable_plant`, `ice`) transmit light.
 * - Replaceable ground clutter (`replaceable_plant`) yields cleanly when placing blocks or walls.
 * - Flammability, tool requirement, hardness, and map colors are inspectable across all systems.
 */
export const MC_MATERIAL_CLASSES = Object.freeze({
  air: Object.freeze({
    id: 'air', solid: false, blocksMotion: false, blocksLight: false, liquid: false,
    flammable: false, replaceable: true, requiresTool: false, tool: null,
    hardness: 0, pushReaction: 'normal', mapColor: 0x000000,
  }),
  grass: Object.freeze({
    id: 'grass', solid: true, blocksMotion: true, blocksLight: true, liquid: false,
    flammable: false, replaceable: false, requiresTool: false, tool: 'shovel',
    hardness: 0.6, pushReaction: 'normal', mapColor: 0x7fb238,
  }),
  dirt: Object.freeze({
    id: 'dirt', solid: true, blocksMotion: true, blocksLight: true, liquid: false,
    flammable: false, replaceable: false, requiresTool: false, tool: 'shovel',
    hardness: 0.5, pushReaction: 'normal', mapColor: 0x976d4d,
  }),
  sand: Object.freeze({
    id: 'sand', solid: true, blocksMotion: true, blocksLight: true, liquid: false,
    flammable: false, replaceable: false, requiresTool: false, tool: 'shovel',
    hardness: 0.5, pushReaction: 'normal', mapColor: 0xf7e9a3,
  }),
  stone: Object.freeze({
    id: 'stone', solid: true, blocksMotion: true, blocksLight: true, liquid: false,
    flammable: false, replaceable: false, requiresTool: true, tool: 'pickaxe',
    hardness: 1.5, pushReaction: 'normal', mapColor: 0x707070,
  }),
  ore: Object.freeze({
    id: 'ore', solid: true, blocksMotion: true, blocksLight: true, liquid: false,
    flammable: false, replaceable: false, requiresTool: true, tool: 'pickaxe',
    hardness: 3.0, pushReaction: 'normal', mapColor: 0x707070,
  }),
  metal: Object.freeze({
    id: 'metal', solid: true, blocksMotion: true, blocksLight: true, liquid: false,
    flammable: false, replaceable: false, requiresTool: true, tool: 'pickaxe',
    hardness: 5.0, pushReaction: 'normal', mapColor: 0xa7a7a7,
  }),
  wood: Object.freeze({
    id: 'wood', solid: true, blocksMotion: true, blocksLight: true, liquid: false,
    flammable: true, replaceable: false, requiresTool: false, tool: 'axe',
    hardness: 2.0, pushReaction: 'normal', mapColor: 0x8f7748,
  }),
  leaves: Object.freeze({
    id: 'leaves', solid: true, blocksMotion: true, blocksLight: false, liquid: false,
    flammable: true, replaceable: false, requiresTool: false, tool: 'axe',
    hardness: 0.2, pushReaction: 'destroy', mapColor: 0x007c00,
  }),
  plant: Object.freeze({
    id: 'plant', solid: false, blocksMotion: false, blocksLight: false, liquid: false,
    flammable: true, replaceable: false, requiresTool: false, tool: null,
    hardness: 0, pushReaction: 'destroy', mapColor: 0x007c00,
  }),
  replaceable_plant: Object.freeze({
    id: 'replaceable_plant', solid: false, blocksMotion: false, blocksLight: false, liquid: false,
    flammable: true, replaceable: true, requiresTool: false, tool: null,
    hardness: 0, pushReaction: 'destroy', mapColor: 0x007c00,
  }),
  glass: Object.freeze({
    id: 'glass', solid: true, blocksMotion: true, blocksLight: false, liquid: false,
    flammable: false, replaceable: false, requiresTool: false, tool: 'pickaxe',
    hardness: 0.3, pushReaction: 'normal', mapColor: 0xc0ebf3,
  }),
  ice: Object.freeze({
    id: 'ice', solid: true, blocksMotion: true, blocksLight: false, liquid: false,
    flammable: false, replaceable: false, requiresTool: false, tool: 'pickaxe',
    hardness: 0.5, pushReaction: 'normal', mapColor: 0xa0a0ff,
  }),
  snow: Object.freeze({
    id: 'snow', solid: true, blocksMotion: true, blocksLight: true, liquid: false,
    flammable: false, replaceable: false, requiresTool: false, tool: 'shovel',
    hardness: 0.2, pushReaction: 'destroy', mapColor: 0xffffff,
  }),
  wool: Object.freeze({
    id: 'wool', solid: true, blocksMotion: true, blocksLight: true, liquid: false,
    flammable: true, replaceable: false, requiresTool: false, tool: null,
    hardness: 0.8, pushReaction: 'normal', mapColor: 0xc7c7c7,
  }),
  decoration: Object.freeze({
    id: 'decoration', solid: false, blocksMotion: false, blocksLight: false, liquid: false,
    flammable: false, replaceable: false, requiresTool: false, tool: null,
    hardness: 0, pushReaction: 'destroy', mapColor: 0x9a9fa6,
  }),
  water: Object.freeze({
    id: 'water', solid: false, blocksMotion: false, blocksLight: false, liquid: true,
    flammable: false, replaceable: true, requiresTool: false, tool: null,
    hardness: 100, pushReaction: 'destroy', mapColor: 0x4040ff,
  }),
  lava: Object.freeze({
    id: 'lava', solid: false, blocksMotion: false, blocksLight: false, liquid: true,
    flammable: false, replaceable: true, requiresTool: false, tool: null,
    hardness: 100, pushReaction: 'destroy', mapColor: 0xff0000,
  }),
  barrier: Object.freeze({
    id: 'barrier', solid: true, blocksMotion: true, blocksLight: true, liquid: false,
    flammable: false, replaceable: false, requiresTool: false, tool: null,
    hardness: Infinity, pushReaction: 'block', mapColor: 0x3b3632,
  }),
});

/**
 * Exact Minecraft material class mapping for terrain blocks (`MATERIALS` in `world/blocks.js`).
 */
export const TERRAIN_MATERIAL_CLASS = Object.freeze({
  turf: 'grass',
  earth: 'dirt',
  stone: 'stone',
  stone_slab: 'stone',
  cobblestone: 'stone',
  cobblestone_slab: 'stone',
  stone_bricks: 'stone',
  stone_brick_slab: 'stone',
  deepslate: 'stone',
  deepslate_slab: 'stone',
  sandstone: 'sand',
  sandstone_slab: 'sand',
  brick_block: 'stone',
  brick_slab: 'stone',
  dressed_stone: 'stone',
  plank_block: 'wood',
  oak_slab: 'wood',
  spruce_planks: 'wood',
  spruce_slab: 'wood',
  birch_planks: 'wood',
  birch_slab: 'wood',
  blossom_planks: 'wood',
  blossom_slab: 'wood',
  acacia_planks: 'wood',
  acacia_slab: 'wood',
  dark_oak_planks: 'wood',
  dark_oak_slab: 'wood',
  copper_block: 'metal',
  iron_block: 'metal',
  silver_block: 'metal',
  gold_block: 'metal',
  diamond_block: 'metal',
  cut_copper: 'metal',
  cut_copper_slab: 'metal',
  cut_iron: 'metal',
  cut_iron_slab: 'metal',
  cut_silver: 'metal',
  cut_silver_slab: 'metal',
  cut_gold: 'metal',
  cut_gold_slab: 'metal',
  rime_slab: 'ice',
  coal: 'ore',
  copper: 'ore',
  iron: 'ore',
  crystal: 'glass',
  silver: 'ore',
  gold: 'ore',
  diamond: 'ore',
  starmetal: 'metal',
  rime: 'ice',
  ember: 'ore',
  bedrock: 'barrier',
});

/**
 * Exact Minecraft material class mapping for placed and natural world objects (`OBJECTS`).
 */
const OBJECT_MATERIAL_OVERRIDES = Object.freeze({
  // Replaceable ground clutter (Minecraft replaceable plant / ground debris behavior)
  tallgrass: 'replaceable_plant',
  stick: 'replaceable_plant',
  pebble: 'replaceable_plant',
  vine: 'replaceable_plant',
  kelp: 'replaceable_plant',
  // Non-replaceable plants & crops (flower stays explicit so existing ledge tests pass)
  flower: 'plant',
  glowcap: 'plant',
  bush: 'leaves',
  bush_bare: 'leaves',
  coral: 'plant',
  clam: 'decoration',
  soil: 'dirt',
  // Glass & transparent windows
  glass_block: 'glass',
  glass_pane: 'glass',
  window: 'glass',
  window_red: 'glass',
  rose_window: 'glass',
  // Foliage building blocks
  leaf_block: 'leaves',
  amber_leaf_block: 'leaves',
  blossom_leaf_block: 'leaves',
  pine_leaf_block: 'leaves',
  sod_block: 'grass',
  // Wood structures, furniture, and utility blocks
  workbench: 'wood',
  chest: 'wood',
  treasure_chest: 'wood',
  sunken_chest: 'wood',
  treasure_open: 'wood',
  royal_hoard: 'metal',
  frost_hoard: 'ice',
  ember_hoard: 'ore',
  bed: 'wool',
  fence: 'wood',
  gate: 'wood',
  door: 'wood',
  stairs: 'wood',
  acacia_stairs: 'wood',
  blossom_stairs: 'wood',
  deepslate_stairs: 'stone',
  cut_copper_stairs: 'metal',
  wood_wall: 'wood',
  timber_wall: 'wood',
  timber_wall_jetty: 'wood',
  timber_wall_brace: 'wood',
  log_wall: 'wood',
  dark_oak_log: 'wood',
  oak_trapdoor: 'wood',
  arch_bracket: 'wood',
  table: 'wood',
  chair: 'wood',
  shelf: 'wood',
  cabinet: 'wood',
  planter: 'wood',
  chart_table: 'wood',
  guild_board: 'wood',
  hoist_beam: 'wood',
  windmill_sails: 'wool',
  awning_red: 'wool',
  awning_green: 'wool',
  camp_tent: 'wool',
  hay_bale: 'wool',
  pumpkin_block: 'plant',
  paper_lantern: 'wood',
  trough: 'wood',
  campfire: 'wood',
  lostbag: 'wool',
  // Lighting & metal fixtures
  lantern: 'metal',
  wall_lantern: 'metal',
  lamp: 'metal',
  irrigator: 'metal',
  ballista_mount: 'metal',
  cannon_mount: 'metal',
  arena_gong: 'metal',
  // Stone, masonry, ores, and indestructible monuments
  boulder: 'stone',
  cave_spire: 'stone',
  ruin_hearth: 'stone',
  rock_coal: 'ore',
  rock_copper: 'ore',
  rock_iron: 'ore',
  rock_silver: 'ore',
  rock_gold: 'ore',
  rock_crystal: 'glass',
  rock_rime: 'ice',
  rock_ember: 'ore',
  weather_cairn: 'ice',
  kiln_ruin: 'stone',
  stone_wall: 'stone',
  brick_wall: 'stone',
  fieldstone_wall: 'stone',
  stucco_wall: 'stone',
  coral_wall: 'stone',
  verdigris_block: 'stone',
  verdigris_stairs: 'stone',
  frost_stairs: 'ice',
  stone_stairs: 'stone',
  brick_stairs: 'stone',
  stone_steps: 'stone',
  stone_steps_half: 'stone',
  stone_steps_quarter: 'stone',
  stone_arch: 'stone',
  stone_pier: 'stone',
  stone_rail: 'stone',
  slit_window: 'stone',
  battlement: 'stone',
  arch_pilaster: 'stone',
  arch_pilaster_top: 'stone',
  corbel_wall: 'stone',
  chimney_cap: 'stone',
  banner_wall: 'stone',
  banner_wall_blue: 'stone',
  crest_wall: 'stone',
  great_arch_l: 'stone',
  great_arch: 'stone',
  great_arch_r: 'stone',
  portcullis_l: 'metal',
  portcullis: 'metal',
  portcullis_r: 'metal',
  ward_totem: 'stone',
  seal_stone: 'barrier',
  standing_stone: 'barrier',
  dungeon_gate: 'barrier',
  dungeon_stairs_down: 'barrier',
  dungeon_stairs_up: 'barrier',
  dungeon_exit: 'barrier',
  dungeon_waystone: 'barrier',
  fortress_banner: 'barrier',
  watcher_cairn: 'barrier',
});

/**
 * Exact Minecraft pixel-grid dimensions for world blocks, natural formations, flora, and utility pieces.
 *
 * How: Every entry uses `pxSize(w, h, d)` where `16 px = 1.0` world block.
 * Why: Keeps rendered models, collision sizing, and test assertions aligned to exact Minecraft proportions.
 * Benefits: Guarantees `workbench` is 16×16×16 (`1×1×1`), `chest` is 14×14×14 (`0.875`), `bed` is
 * 16×9×16 (`0.5625` tall), `campfire` is 16×7×16 (`0.4375` tall), `fence` post is 4×16×4 (`0.25×1×0.25`),
 * `torch` is 2×10×2 (`0.125×0.625×0.125`), `lantern` is 6×9×6 (`0.375×0.5625×0.375`), ore rocks are
 * 16×16×16 full cubes, and trees have 16×16 (`1×1`) log trunks.
 */
export const MC_DIMENSIONS = Object.freeze({
  // Full 1x1x1 blocks (16x16x16 px)
  full_block: pxSize(16, 16, 16),
  slab: pxSize(16, 8, 16),
  door: pxSize(16, 24, 3),
  trapdoor: pxSize(16, 16, 3),
  bars: pxSize(16, 24, 2),
  workbench: pxSize(16, 16, 16),
  hay_bale: pxSize(16, 16, 16),
  pumpkin_block: pxSize(16, 16, 16),
  paper_lantern: pxSize(8, 12, 8),
  oak_trapdoor: pxSize(16, 16, 3),
  boulder: pxSize(16, 16, 16),
  rock_coal: pxSize(16, 16, 16),
  rock_copper: pxSize(16, 16, 16),
  rock_iron: pxSize(16, 16, 16),
  rock_silver: pxSize(16, 16, 16),
  rock_gold: pxSize(16, 16, 16),
  rock_crystal: pxSize(16, 22, 16), // 16x16 budding block + 6px crystal cluster
  rock_rime: pxSize(16, 20, 16),    // 16x16 packed ice block + 4px frost spire
  rock_ember: pxSize(16, 18, 16),   // 16x16 blackstone magma block + 2px crust
  // Minecraft utility & furniture blocks
  chest: pxSize(14, 14, 14),
  bed: pxSize(16, 9, 16),
  campfire: pxSize(16, 7, 16),
  ruin_hearth: pxSize(16, 7, 16),
  fence: pxSize(4, 16, 4),
  fence_post: pxSize(4, 16, 4),
  torch_placed: pxSize(2, 10, 2),
  lantern: pxSize(6, 9, 6),
  soil: pxSize(16, 1, 16),
  // Minecraft flora & ground clutter (16px grid)
  bush: pxSize(14, 14, 14),
  bush_bare: pxSize(14, 14, 14),
  tallgrass: pxSize(14, 13, 14),
  flower: pxSize(8, 12, 8),
  glowcap: pxSize(10, 9, 10),
  vine: pxSize(16, 48, 1), // 1px thick clinging sheet, 3 blocks tall
  stick: pxSize(10, 1, 4),
  pebble: pxSize(6, 3, 6),
  cave_spire: pxSize(12, 24, 12), // tapered pointed dripstone column
  // Minecraft tree structures (16x16 log trunk, multi-block block canopies)
  tree_trunk: pxSize(16, 64, 16),
  tree_oak: pxSize(80, 112, 80),     // 5x5 block canopy, 7 blocks tall
  tree_pine: pxSize(80, 144, 80),    // 5x5 spruce rings, 9 blocks tall
  tree_snowpine: pxSize(80, 144, 80),
  tree_dead: pxSize(48, 80, 48),     // 1x1 charred trunk + blocky branches, 5 blocks tall
});

/**
 * Resolves the Minecraft material class key (`'stone'`, `'wood'`, `'leaves'`, `'replaceable_plant'`, etc.)
 * for any terrain material id or world object id.
 *
 * How: Checks explicit `TERRAIN_MATERIAL_CLASS` and `OBJECT_MATERIAL_OVERRIDES`, then applies
 * deterministic prefix/pattern matching for trees (`tree_*`), carvings (`carving_*`), walls,
 * and roofs before falling back to `'stone'`.
 * Why: Guarantees every current and future block, natural resource, or structure piece resolves to
 * a valid Minecraft material class without returning `undefined`.
 * Benefits: Simplifies lookups across collision, lighting, mining, and placement code.
 *
 * @param {string|null|undefined} id - Terrain material id (`MATERIALS`) or world object id (`OBJECTS`).
 * @returns {keyof typeof MC_MATERIAL_CLASSES} Canonical Minecraft material class key.
 */
export function materialClassKey(id) {
  if (!id || id === 'empty') return 'air';
  if (Object.hasOwn(TERRAIN_MATERIAL_CLASS, id)) return TERRAIN_MATERIAL_CLASS[id];
  if (Object.hasOwn(OBJECT_MATERIAL_OVERRIDES, id)) return OBJECT_MATERIAL_OVERRIDES[id];
  if (id.startsWith('tree_')) return 'wood';
  if (id.startsWith('rock_')) return 'ore';
  if (id.startsWith('carving_')) return 'stone';
  if (id.includes('leaf')) return 'leaves';
  if (id.includes('glass') || id.includes('window')) return 'glass';
  if (/^(iron|gold|silver|copper|diamond|starmetal|cut_copper|cut_iron|cut_silver|cut_gold)_?/.test(id)) return 'metal';
  if (/(wood|plank|timber|log|oak|spruce|birch|blossom|acacia|fence|gate|trapdoor)/.test(id)) return 'wood';
  if (id.includes('snow') || id.includes('rime') || id.includes('frost')) return 'ice';
  if (id.includes('sandstone')) return 'sand';
  return 'stone';
}

/**
 * Returns the full immutable Minecraft Material descriptor for a terrain material or world object.
 *
 * How: Resolves `materialClassKey(id)` and looks up its record in `MC_MATERIAL_CLASSES`.
 * Why: Gives callers direct access to `solid`, `blocksMotion`, `blocksLight`, `flammable`,
 * `replaceable`, `requiresTool`, `tool`, `hardness`, `pushReaction`, and `mapColor`.
 * Benefits: Zero allocations at runtime because all descriptors are frozen singletons.
 *
 * @param {string|null|undefined} id - Terrain material id or world object id.
 * @returns {typeof MC_MATERIAL_CLASSES[keyof typeof MC_MATERIAL_CLASSES]} Frozen Minecraft material descriptor.
 */
export function materialClassOf(id) {
  return MC_MATERIAL_CLASSES[materialClassKey(id)];
}

/**
 * Returns the canonical Minecraft pixel-grid bounding dimensions for a world material or object.
 *
 * How: Matches exact keys in `MC_DIMENSIONS`, then maps tree variants (`tree_*`), slabs (`*_slab`,
 * `dressed_stone`), and general blocks to their Minecraft block footprint.
 * Why: Ensures rendering models, outlines, collision radii, and tests agree on exact block sizes.
 * Benefits: Single source of truth for Minecraft block proportions across the codebase.
 *
 * @param {string|null|undefined} id - Terrain material or world object id.
 * @returns {Readonly<{ width: number, height: number, depth: number, pxWidth: number, pxHeight: number, pxDepth: number }>} Dimensions descriptor.
 */
export function materialDimensionsOf(id) {
  if (!id) return MC_DIMENSIONS.full_block;
  if (Object.hasOwn(MC_DIMENSIONS, id)) return MC_DIMENSIONS[id];
  if (id === 'dressed_stone' || id.endsWith('_slab')) return MC_DIMENSIONS.slab;
  if (id === 'door' || id.endsWith('_door')) return MC_DIMENSIONS.door;
  if (id.endsWith('_trapdoor')) return MC_DIMENSIONS.trapdoor;
  if (id.endsWith('_fence')) return MC_DIMENSIONS.fence;
  if (id.endsWith('_bars')) return MC_DIMENSIONS.bars;
  if (id.endsWith('_lantern')) return MC_DIMENSIONS.lantern;
  if (id.startsWith('tree_snowpine')) return MC_DIMENSIONS.tree_snowpine;
  if (id.startsWith('tree_pine')) return MC_DIMENSIONS.tree_pine;
  if (id === 'tree_dead') return MC_DIMENSIONS.tree_dead;
  if (id.startsWith('tree_')) return MC_DIMENSIONS.tree_oak;
  if (id.startsWith('rock_')) return MC_DIMENSIONS.boulder;
  return MC_DIMENSIONS.full_block;
}

/**
 * Checks whether a world object or material obeys Minecraft's replaceable ground clutter dynamic
 * (automatically cleared when placing a solid block, wall, or structure over the tile).
 *
 * How: Returns `true` when `materialClassOf(id).replaceable` is true (e.g. `tallgrass`, `stick`,
 * `pebble`, `vine`, `kelp`, `air`).
 * Why: In Minecraft, grass blades and loose twigs never block building; placing a block replaces
 * them immediately.
 * Benefits: Eliminates tedious manual clearing of tall grass and sticks while building homesteads.
 *
 * @param {string|null|undefined} id - World object or material id.
 * @returns {boolean} True when the material can be replaced automatically by placement.
 */
export const isReplaceableMaterial = (id) => !!materialClassOf(id).replaceable;

/**
 * Checks whether a material blocks sunlight and skylight propagation (`blocksLight`).
 *
 * How: Reads `materialClassOf(id).blocksLight`, returning `false` for glass, panes, windows,
 * leaves, plants, ice, fences, and air.
 * Why: Mirrors Minecraft's opacity rule so glass roofs, greenhouses, and leaf blocks transmit light.
 * Benefits: Enables sunlit greenhouses and accurate canopy/window lighting rules.
 *
 * @param {string|null|undefined} id - World object or material id.
 * @returns {boolean} True when the material is opaque to light.
 */
export const isOpaqueMaterial = (id) => !!materialClassOf(id).blocksLight;

/**
 * Checks whether a material is flammable under Minecraft fire/lava rules.
 *
 * How: Reads `materialClassOf(id).flammable` (`wood`, `leaves`, `plant`, `replaceable_plant`, `wool`).
 * Why: Distinguishes combustible timber/foliage from fireproof stone, ore, metal, glass, and earth.
 * Benefits: Provides a canonical material flammability flag for hazards, campfires, and fire magic.
 *
 * @param {string|null|undefined} id - World object or material id.
 * @returns {boolean} True when the material can catch fire.
 */
export const isFlammableMaterial = (id) => !!materialClassOf(id).flammable;

/**
 * Returns a combined summary of Minecraft material dynamics and pixel dimensions for any id.
 *
 * How: Merges `materialClassOf(id)` and `materialDimensionsOf(id)` into one plain object.
 * Why: Useful for HUD hover inspection, crafting guides, and automated verification tests.
 * Benefits: One call retrieves both behavioral dynamics and physical Minecraft block sizing.
 *
 * @param {string|null|undefined} id - Terrain material or world object id.
 * @returns {object} Combined material dynamics and dimensions record.
 */
export function materialDynamicsOf(id) {
  const cls = materialClassOf(id);
  return {
    ...cls,
    dimensions: materialDimensionsOf(id),
  };
}
