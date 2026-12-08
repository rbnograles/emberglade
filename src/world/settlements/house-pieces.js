/**
 * Canonical wood species palettes and source plank IDs for unified Minecraft wood craftables.
 */
export const WOOD_FAMILIES = [
  { key: 'oak', name: 'Oak', plank: 'plank_block', colors: [0xb7834e, 0xd8a467, 0x624332], wallId: 'wood_wall', stairsId: 'stairs', trapdoorId: 'oak_trapdoor', doorId: 'door', fenceId: 'fence', gateId: 'gate' },
  { key: 'spruce', name: 'Spruce', plank: 'spruce_planks', colors: [0x785130, 0x8f623d, 0x52341c] },
  { key: 'birch', name: 'Birch', plank: 'birch_planks', colors: [0xd8c89e, 0xe8dbb8, 0xa8966b] },
  { key: 'blossom', name: 'Blossom', plank: 'blossom_planks', colors: [0xd99ca6, 0xe8b5be, 0x9a525a] },
  { key: 'acacia', name: 'Acacia', plank: 'acacia_planks', colors: [0xba6337, 0xc97244, 0x8c421e] },
  { key: 'dark_oak', name: 'Dark oak', plank: 'dark_oak_planks', colors: [0x4b311c, 0x614126, 0x2d1c0f] },
];

/**
 * Canonical stone masonry families for unified Minecraft walls and 2-step L-stairs.
 */
export const STONE_FAMILIES = [
  { key: 'cobblestone', name: 'Cobblestone', block: 'cobblestone', colors: [0x7e8287, 0x94989e, 0x5d6166] },
  { key: 'stone_brick', name: 'Stone brick', block: 'stone_bricks', colors: [0x959a9f, 0xaab0b6, 0x6c7177] },
  { key: 'deepslate', name: 'Deepslate', block: 'deepslate', colors: [0x3b3e47, 0x4a4e59, 0x2c2f37], noWall: false },
  { key: 'sandstone', name: 'Sandstone', block: 'sandstone', colors: [0xe3d29b, 0xf0e1b1, 0xbca66a] },
];

/**
 * Canonical metal architectural families (`copper`, `iron`, `silver`, `gold`) for cut stairs,
 * vertical grille bars, doors, and trapdoors.
 */
export const METAL_FAMILIES = [
  { key: 'copper', name: 'Copper', bar: 'copper_bar', cutBlock: 'cut_copper', colors: [0xc26c47, 0xe08d65, 0x8f472c], skipStairs: true },
  { key: 'iron', name: 'Iron', bar: 'iron_bar', cutBlock: 'cut_iron', colors: [0xc6cdd6, 0xe4ebf2, 0x7e8691] },
  { key: 'silver', name: 'Silver', bar: 'silver_bar', cutBlock: 'cut_silver', colors: [0xdce4ed, 0xf4f9ff, 0x94a0ad] },
  { key: 'gold', name: 'Gold', bar: 'gold_bar', cutBlock: 'cut_gold', colors: [0xe8bc3d, 0xffe27a, 0xb08022] },
];

const generatedWoodBlocks = Object.fromEntries(
  WOOD_FAMILIES.flatMap(({ key, name, plank, colors, wallId, stairsId, trapdoorId, doorId, fenceId, gateId }) => {
    const out = [];
    if (!wallId) {
      out.push([`${key}_wall`, {
        name: `${name} wood wall`,
        colors,
        woodStyle: true,
        turns: false,
        pattern: ['PPP', 'P|P'],
        legend: { P: plank },
      }]);
    }
    if (!stairsId && key !== 'blossom' && key !== 'acacia') {
      out.push([`${key}_stairs`, {
        name: `${name} stairs`,
        colors,
        stairs: true,
        pattern: ['P..', 'PP.', 'PPP'],
        legend: { P: plank },
      }]);
    }
    if (!trapdoorId) {
      out.push([`${key}_trapdoor`, {
        name: `${name} trapdoor`,
        colors,
        trapdoor: true,
        turns: true,
        nonBlocking: true,
        n: 2,
        pattern: ['PPP', 'PPP'],
        legend: { P: plank },
      }]);
    }
    if (!doorId) {
      out.push([`${key}_door`, {
        name: `${name} door`,
        colors,
        door: true,
        n: 3,
        pattern: ['PP', 'PP', 'PP'],
        legend: { P: plank },
      }]);
    }
    if (!fenceId) {
      out.push([`${key}_fence`, {
        name: `${name} fence`,
        colors,
        fence: true,
        nonBlocking: true,
        n: 3,
        pattern: ['P|P', 'P|P'],
        legend: { P: plank },
      }]);
    }
    if (!gateId) {
      out.push([`${key}_gate`, {
        name: `${name} gate`,
        colors,
        gate: true,
        turns: true,
        nonBlocking: true,
        n: 1,
        pattern: ['|P|', '|P|'],
        legend: { P: plank },
      }]);
    }
    return out;
  }),
);

const generatedStoneBlocks = Object.fromEntries(
  STONE_FAMILIES.flatMap(({ key, name, block, colors }) => {
    const out = [[`${key}_wall`, {
      name: `${name} wall`,
      colors,
      stoneStyle: true,
      n: 6,
      pattern: ['SSS', 'SSS'],
      legend: { S: block },
    }]];
    if (key !== 'deepslate') {
      out.push([`${key}_stairs`, {
        name: `${name} stairs`,
        colors,
        stairs: true,
        pattern: ['S..', 'SS.', 'SSS'],
        legend: { S: block },
      }]);
    }
    return out;
  }),
);

const generatedMetalBlocks = Object.fromEntries(
  METAL_FAMILIES.flatMap(({ key, name, bar, cutBlock, colors, skipStairs }) => {
    const out = [
      [`${key}_bars`, {
        name: `${name} bars`,
        colors,
        bars: true,
        turns: true,
        n: 16,
        pattern: ['MMM', 'MMM'],
        legend: { M: bar },
      }],
      [`${key}_door`, {
        name: `${name} door`,
        colors,
        door: true,
        metalDoor: true,
        n: 3,
        pattern: ['MM', 'MM', 'MM'],
        legend: { M: bar },
      }],
      [`${key}_trapdoor`, {
        name: `${name} trapdoor`,
        colors,
        trapdoor: true,
        metalTrapdoor: true,
        turns: true,
        nonBlocking: true,
        n: 2,
        pattern: ['MMM', '.M.'],
        legend: { M: bar },
      }],
    ];
    if (!skipStairs) {
      out.push([`cut_${key}_stairs`, {
        name: `Cut ${key} stairs`,
        colors,
        stairs: true,
        cutMetal: true,
        pattern: ['C..', 'CC.', 'CCC'],
        legend: { C: cutBlock },
      }]);
    }
    if (key === 'gold' || key === 'silver') {
      out.push([`${key}_lantern`, {
        name: `${name} lantern`,
        colors,
        lantern: true,
        nonBlocking: true,
        n: 1,
        pattern: ['M', 'X', 'M'],
        legend: { M: bar },
      }]);
    }
    return out;
  }),
);

/**
 * Placeable Minecraft-aligned architectural blocks, stairs, doors, trapdoors, fences, gates,
 * metal bars, lanterns, and foliage cubes shared across quest houses, crafting, and models.
 *
 * How: Combines curated architectural entries (including the MC Autumn House kit and wiki stairs)
 * with generated wood, stone, and metal craftable families (`WOOD_FAMILIES`, `STONE_FAMILIES`,
 * `METAL_FAMILIES`) exposing uniform colors, placement flags, and Minecraft crafting patterns.
 * Why: Guarantees every wood species, stone type, and metal (`gold`, `iron`, `silver`, `copper`)
 * crafts the exact same complete set of Minecraft architectural components.
 * Benefits:
 * - Single data-driven registry powering `ITEMS`, `OBJECTS`, `RECIPES`, `homesteadModels()`, and `models.js`.
 * - Zero drift between item names, world collision behavior, recipes, and 16px voxel textures.
 */
export const HOUSE_BLOCKS = {
  arch_bracket: { name: 'Timber arch bracket', materials: ['wood', 'wood', 'stone'], colors: [0x5c3b22, 0x785036, 0x946442], turns: true },
  dark_oak_log: { name: 'Dark oak log', materials: ['wood', 'wood', 'coal'], colors: [0x3b2615, 0x2d1c0f, 0x4b311c] },
  acacia_stairs: { name: 'Acacia stairs', materials: ['acacia_planks', 'acacia_planks', 'stick'], colors: [0xba6337, 0xc97244, 0x9e4e28], stairs: true },
  deepslate_stairs: { name: 'Deepslate stairs', colors: [0x3b3e47, 0x4a4e59, 0x2c2f37], stairs: true, pattern: ['S..', 'SS.', 'SSS'], legend: { S: 'deepslate' } },
  cut_copper_stairs: { name: 'Exposed cut copper stairs', materials: ['copper_bar', 'copper_bar', 'stone'], colors: [0x9e6c55, 0x62967d, 0x845845], stairs: true },
  verdigris_block: { name: 'Verdigris masonry', materials: ['stone', 'copper_bar', 'fiber'], colors: [0x357a72, 0x488f83, 0x27635e] },
  verdigris_stairs: { name: 'Oxidized cut copper stairs', materials: ['stone', 'copper_bar', 'stick'], colors: [0x3b8575, 0x4fa390, 0x2b685c], stairs: true },
  frost_stairs: { name: 'Frosted stone stairs', materials: ['stone', 'rimeglass', 'stick'], colors: [0xa4c0ca, 0xe6f3f6, 0xbad3dc], stairs: true },
  blossom_stairs: { name: 'Rosewood stairs', materials: ['wood', 'flower', 'stick'], colors: [0xb9646e, 0xd7838a, 0x9a525a], stairs: true },
  oak_trapdoor: { name: 'Oak trapdoor', pattern: ['PPP', 'PPP'], legend: { P: 'plank_block' }, n: 2, colors: [0x9e6d3b, 0xb58049, 0x6e4925], trapdoor: true, turns: true, nonBlocking: true },
  paper_lantern: { name: 'Paper lantern', materials: ['torch', 'fiber', 'fiber', 'wood'], colors: [0xfaf2d9, 0xffe59e, 0x3b2615], nonBlocking: true },
  pumpkin_block: { name: 'Carved autumn pumpkin', materials: ['pumpkin', 'stick'], colors: [0xdb7c32, 0xc46824, 0x566e34], turns: true },
  sod_block: { name: 'Turf block', materials: ['fiber', 'fiber', 'stone'], colors: [0x55763e, 0x68894a, 0x765133] },
  leaf_block: { name: 'Green foliage block', materials: ['fiber', 'fiber', 'fiber'], colors: [0x55773b, 0x76954a, 0x456535] },
  amber_leaf_block: { name: 'Orange/red autumn leaves', materials: ['fiber', 'fiber', 'berries'], colors: [0xe37826, 0xd94824, 0xf2a430] },
  blossom_leaf_block: { name: 'Blossom foliage block', materials: ['fiber', 'fiber', 'flower'], colors: [0xc97198, 0xe799ae, 0xaf557c] },
  pine_leaf_block: { name: 'Pine foliage block', materials: ['fiber', 'fiber', 'stick'], colors: [0x405e4e, 0x557a66, 0x38564d] },
  ...generatedWoodBlocks,
  ...generatedStoneBlocks,
  ...generatedMetalBlocks,
};

// Existing settlement models that builders can reproduce at a workbench.
export const SETTLEMENT_FITTINGS = {
  window_red: ['window', 'flower'],
  rose_window: ['window', 'glass_pane', 'flower'],
  chimney_cap: ['stone_wall', 'brick_slab'],
  timber_wall_brace: ['timber_wall', 'stick'],
  timber_wall_jetty: ['timber_wall', 'arch_bracket'],
  hoist_beam: ['dark_oak_log', 'lantern'],
  windmill_sails: ['sail', 'dark_oak_log'],
  wall_lantern: ['lantern', 'arch_bracket'],
  awning_red: ['table', 'fiber', 'flower'],
  awning_green: ['table', 'fiber', 'leaf_block'],
  trough: ['plank_block', 'oak_slab'],
  banner_wall: ['stone_wall', 'fiber', 'flower'],
  banner_wall_blue: ['stone_wall', 'fiber', 'crystal'],
  crest_wall: ['stone_wall', 'silver_bar'],
  corbel_wall: ['stone_wall', 'arch_bracket'],
  cracked_brick_wall: ['stone_brick_wall', 'cobblestone'],
  ruin_wall: ['cracked_brick_wall', 'stone_slab'],
  ruin_stub: ['ruin_wall', 'stone_slab'],
  arch_pilaster: ['stone_pier', 'dressed_stone'],
  arch_pilaster_top: ['stone_pier', 'lantern'],
  great_arch: ['stone_arch', 'stone_bricks'],
  great_arch_l: ['stone_arch', 'stone_pier'],
  great_arch_r: ['stone_arch', 'stone_pier', 'stone_bricks'],
  portcullis: ['stone_arch', 'iron_bars'],
  portcullis_l: ['great_arch_l', 'iron_bars'],
  portcullis_r: ['great_arch_r', 'iron_bars'],
  stone_steps: ['stone_stairs', 'stone_slab'],
  stone_steps_half: ['stone_steps', 'stone_slab'],
  stone_steps_quarter: ['stone_steps_half', 'stone_slab'],
};
