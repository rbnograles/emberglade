import { hash2 } from '../../core/noise.js';
import { BLOCK, CUBE, BEDROCK, solids } from './columns.js';
import { materialClassKey, materialClassOf, materialDimensionsOf } from './materials.js';

/**
 * Data-driven definitions of Minecraft-aligned building blocks and half slabs (`BUILDING_BLOCKS`).
 *
 * How: Groups oak, spruce, birch, blossom, acacia, and dark oak planks and slabs; stone,
 * cobblestone, stone brick, deepslate, brick, sandstone, dressed stone, and rime blocks/slabs;
 * and copper, iron, silver, gold, and diamond storage/cut metal blocks and slabs in one registry.
 * Why: Ensures every wood, stone, and metal family shares identical Minecraft block and slab shapes,
 * tool affinities, and 16px procedural textures across world placement and crafting.
 * Benefits:
 * - Automatically registers every block/slab into `MATERIALS`, `PLACEABLE`, and `ITEMS`.
 * - Zero boilerplate duplication for slab heights (`blockHeight`) and texture generation (`models.js`).
 */
export const BUILDING_BLOCKS = {
  plank_block: { name: 'Plank block', paint: 0xb7834e, hits: 3, tool: 'axe' },
  oak_slab: { name: 'Oak slab', paint: 0xb7834e, hits: 2, tool: 'axe', slab: true },
  spruce_planks: { name: 'Spruce planks', paint: 0x785130, hits: 3, tool: 'axe' },
  spruce_slab: { name: 'Spruce slab', paint: 0x785130, hits: 2, tool: 'axe', slab: true },
  birch_planks: { name: 'Birch planks', paint: 0xd8c89e, hits: 3, tool: 'axe' },
  birch_slab: { name: 'Birch slab', paint: 0xd8c89e, hits: 2, tool: 'axe', slab: true },
  blossom_planks: { name: 'Blossom planks', paint: 0xd99ca6, hits: 3, tool: 'axe' },
  blossom_slab: { name: 'Blossom slab', paint: 0xd99ca6, hits: 2, tool: 'axe', slab: true },
  acacia_planks: { name: 'Acacia planks', paint: 0xba6337, hits: 3, tool: 'axe' },
  acacia_slab: { name: 'Acacia slab', paint: 0xba6337, hits: 2, tool: 'axe', slab: true },
  dark_oak_planks: { name: 'Dark oak planks', paint: 0x4b311c, hits: 3, tool: 'axe' },
  dark_oak_slab: { name: 'Dark oak slab', paint: 0x4b311c, hits: 2, tool: 'axe', slab: true },
  cobblestone: { name: 'Cobblestone', paint: 0x7e8287, hits: 6, tool: 'pickaxe' },
  cobblestone_slab: { name: 'Cobblestone slab', paint: 0x7e8287, hits: 3, tool: 'pickaxe', slab: true },
  stone_bricks: { name: 'Stone bricks', paint: 0x959a9f, hits: 6, tool: 'pickaxe' },
  stone_brick_slab: { name: 'Stone brick slab', paint: 0x959a9f, hits: 3, tool: 'pickaxe', slab: true },
  deepslate: { name: 'Deepslate', paint: 0x474b54, hits: 7, tool: 'pickaxe' },
  deepslate_slab: { name: 'Deepslate slab', paint: 0x474b54, hits: 4, tool: 'pickaxe', slab: true },
  brick_block: { name: 'Brick block', paint: 0xb66149, hits: 5, tool: 'pickaxe' },
  brick_slab: { name: 'Brick slab', paint: 0xb66149, hits: 3, tool: 'pickaxe', slab: true },
  sandstone: { name: 'Sandstone', paint: 0xe3d29b, hits: 5, tool: 'pickaxe' },
  sandstone_slab: { name: 'Sandstone slab', paint: 0xe3d29b, hits: 3, tool: 'pickaxe', slab: true },
  dressed_stone: { name: 'Dressed stone slab', paint: 0xa7acac, hits: 3, tool: 'pickaxe', slab: true },
  rime_slab: { name: 'Rime slab', paint: 0xd5e8ee, hits: 3, tool: 'pickaxe', slab: true },
  copper_block: { name: 'Block of copper', paint: 0xc9734a, hits: 7, tool: 'pickaxe' },
  iron_block: { name: 'Block of iron', paint: 0xd8dfe6, hits: 8, tool: 'pickaxe' },
  silver_block: { name: 'Block of silver', paint: 0xe7edf3, hits: 8, tool: 'pickaxe' },
  gold_block: { name: 'Block of gold', paint: 0xf4cb4b, hits: 7, tool: 'pickaxe' },
  diamond_block: { name: 'Block of diamond', paint: 0x73e7f2, hits: 10, tool: 'pickaxe' },
  cut_copper: { name: 'Cut copper', paint: 0xc26c47, hits: 7, tool: 'pickaxe' },
  cut_copper_slab: { name: 'Cut copper slab', paint: 0xc26c47, hits: 4, tool: 'pickaxe', slab: true },
  cut_iron: { name: 'Cut iron', paint: 0xc6cdd6, hits: 8, tool: 'pickaxe' },
  cut_iron_slab: { name: 'Cut iron slab', paint: 0xc6cdd6, hits: 4, tool: 'pickaxe', slab: true },
  cut_silver: { name: 'Cut silver', paint: 0xdce4ed, hits: 8, tool: 'pickaxe' },
  cut_silver_slab: { name: 'Cut silver slab', paint: 0xdce4ed, hits: 4, tool: 'pickaxe', slab: true },
  cut_gold: { name: 'Cut gold', paint: 0xe8bc3d, hits: 7, tool: 'pickaxe' },
  cut_gold_slab: { name: 'Cut gold slab', paint: 0xe8bc3d, hits: 4, tool: 'pickaxe', slab: true },
};

// Thin decks used in generated lofts and stair landings.
export const FLOOR_PANELS = {
  oak_floor_panel: ['plank_block', 'Oak floor panel'],
  spruce_floor_panel: ['spruce_planks', 'Spruce floor panel'],
  stone_floor_panel: ['stone', 'Stone floor panel'],
  paving_panel: ['dressed_stone', 'Paving panel'],
  brick_floor_panel: ['brick_block', 'Brick floor panel'],
  rime_floor_panel: ['rime_slab', 'Rime floor panel'],
};

export const LEGACY_FLOOR_BLOCKS = {
  wood_floor: 'plank_block', stone_floor: 'stone', brick_floor: 'brick_block',
  paving: 'dressed_stone', snow_floor: 'rime_slab',
};

/**
 * Attaches canonical Minecraft material class dynamics and pixel dimensions to a terrain block spec.
 *
 * How: Resolves `materialClassOf(id)` and `materialDimensionsOf(id)` from `world/materials.js` and
 * spreads `solid`, `blocksMotion`, `blocksLight`, `flammable`, `replaceable`, `requiresTool`,
 * `hardness`, `pushReaction`, `mapColor`, `materialClass`, and `dimensions` onto the block spec
 * while keeping Emberglade's explicit `hits`, `tool`, `item`, `paint`, `color`, and `minDepth`.
 * Why: Every terrain material and crafted block needs uniform Minecraft physical and lighting rules.
 * Benefits: Terrain rendering, skylight checks, mining, and tests query one consistent metadata shape.
 *
 * @param {string} id - Material key in `MATERIALS`.
 * @param {object} spec - Base terrain block definition.
 * @returns {object} Enriched material definition.
 */
const withMaterialDynamics = (id, spec) => {
  const cls = materialClassOf(id);
  return {
    materialClass: materialClassKey(id),
    solid: cls.solid,
    blocksMotion: cls.blocksMotion,
    blocksLight: cls.blocksLight,
    flammable: cls.flammable,
    replaceable: cls.replaceable,
    requiresTool: cls.requiresTool,
    hardness: cls.hardness,
    pushReaction: cls.pushReaction,
    mapColor: spec.paint ?? spec.color ?? cls.mapColor,
    dimensions: materialDimensionsOf(id),
    ...spec,
  };
};

// What the ground is made of. item: what one mined block gives. hits: blows with bare hands.
// tool: the tool that makes short work of it. minDepth: an ore is first met this far down.
// color: the flecks an ore shows in the stone.
const RAW_MATERIALS = {
  ...Object.fromEntries(Object.entries(BUILDING_BLOCKS).map(([item, spec]) => [item, { ...spec, item }])),
  turf: { name: 'Turf', item: 'dirt', hits: 2, tool: 'shovel' },
  earth: { name: 'Earth', item: 'dirt', hits: 2, tool: 'shovel' },
  stone: { name: 'Stone', item: 'stone', hits: 6, tool: 'pickaxe' },
  stone_slab: { name: 'Stone slab', item: 'stone_slab', hits: 3, tool: 'pickaxe', slab: true },
  coal: { name: 'Coal', item: 'coal', hits: 6, tool: 'pickaxe', minDepth: 2, color: 0x2b2b33 },
  copper: { name: 'Copper ore', item: 'copper_ore', hits: 7, tool: 'pickaxe', minDepth: 4, color: 0xd9824a },
  iron: { name: 'Iron ore', item: 'iron_ore', hits: 8, tool: 'pickaxe', minDepth: 8, color: 0x8a3f2c },
  crystal: { name: 'Crystal', item: 'crystal', hits: 9, tool: 'pickaxe', minDepth: 14, color: 0x9fe0ff },
  silver: { name: 'Silver ore', item: 'silver_ore', hits: 9, tool: 'pickaxe', minDepth: 12, color: 0xdfe6ee },
  gold: { name: 'Gold ore', item: 'gold_ore', hits: 10, tool: 'pickaxe', minDepth: 16, color: 0xf2c94c },
  diamond: { name: 'Diamond', item: 'diamond', hits: 12, tool: 'pickaxe', minDepth: 22, color: 0x7fe9f5 },
  starmetal: { name: 'Starmetal ore', item: 'starmetal_ore', hits: 16, tool: 'pickaxe', minDepth: 27, color: 0x9a7cf0 },
  rime: { name: 'Rimeglass', item: 'rimeglass', hits: 9, tool: 'pickaxe', minDepth: 6, color: 0xbfe6f5 },
  ember: { name: 'Emberglass', item: 'emberglass', hits: 9, tool: 'pickaxe', minDepth: 6, color: 0xff7a1a },
  bedrock: { name: 'Bedrock', item: null, hits: Infinity, tool: null },
};

export const MATERIALS = Object.fromEntries(
  Object.entries(RAW_MATERIALS).map(([id, spec]) => [id, withMaterialDynamics(id, spec)]),
);
// the items that can be laid as blocks, and what they become
export const PLACEABLE = {
  dirt: 'earth', stone: 'stone', stone_slab: 'stone_slab',
  ...Object.fromEntries(Object.keys(BUILDING_BLOCKS).map((id) => [id, id])),
};
export const blockHeight = (item) => item === 'stone_slab' || BUILDING_BLOCKS[item]?.slab ? BLOCK : CUBE;
export const isBuildingBlock = (material) => material === 'stone' || material === 'stone_slab' || Object.hasOwn(BUILDING_BLOCKS, material);

/**
 * How: Resolves a sampled height to its cube or crafted slab within a solid column.
 * Why: Mining and face colours need the same boundaries.
 * Benefits: Keeps partial pieces from legacy edits attached to their original heights.
 * @param {object} tile Terrain column with optional placed material and gaps.
 * @param {number} y Height sampled inside the face.
 * @returns {number[]} Lower and upper bounds of the piece.
 */
export function terrainPiece(tile, y) {
  const placed = tile.put?.find(([lo, hi]) => lo <= y && y < hi);
  const size = blockHeight(placed?.[2]);
  const start = placed?.[0] ?? 0;
  const base = start + Math.floor((y - start) / size) * size;
  const solid = solids(tile).find(([lo, hi]) => lo <= y && y < hi);
  const previousPlaced = tile.put?.findLast(([, hi]) => hi <= y);
  const nextPlaced = tile.put?.find(([lo]) => lo > y);
  return [Math.max(base, solid?.[0] ?? base, placed?.[0] ?? previousPlaced?.[1] ?? base),
    Math.min(base + size, solid?.[1] ?? Infinity, placed?.[1] ?? nextPlaced?.[0] ?? Infinity)];
}
// how the ore found in a block is shared out, rarest first; an ore not yet deep enough is passed over
const ORE_SHARE = [['starmetal', 0.02], ['diamond', 0.04], ['gold', 0.06], ['crystal', 0.08], ['silver', 0.12], ['iron', 0.2], ['copper', 0.22], ['coal', 0.26]];

// What the block whose bottom is at height `y` on a tile is made of. The tile is the one the world
// gives (gen.tile): it knows what the player has laid there (put) and where nature left the
// surface and the rock overhead (h0 and slabs0, kept once the ground has been changed).
export function materialAt(seed, tile, x, y, z) {
  if (y < BEDROCK || tile.dungeonRealm) return 'bedrock';
  if (tile.put) for (const [lo, hi, m] of tile.put) if (lo <= y && y < hi) return m;
  // depth below the top of the rock this block is part of: the top nature gave the slab it is in,
  // or the natural surface
  const ground = tile.h0 ?? (tile.water ? tile.bed : tile.h);
  let slab = (tile.slabs0 ?? tile.slabs)?.find((s) => s[0] <= y && y < s[1]);
  // rock above the natural surface that is in no natural slab: measured from the slab it is in now
  if (!slab && y >= ground) slab = tile.slabs?.find((s) => s[0] <= y && y < s[1]);
  const depth = (slab ? slab[1] : ground) - (y + BLOCK);
  // paved ground (the Sunken Colosseum) is stone right to the top
  if (tile.paved && depth < 3 * BLOCK - 1e-9) return 'stone';
  if (depth < BLOCK - 1e-9) return 'turf';
  if (depth < 3 * BLOCK - 1e-9) return 'earth';
  const rich = tile.biome === 'mountain' || tile.biome === 'snow' || tile.biome === 'canyon' || tile.biome === 'volcano';
  const chance = Math.min(0.16, 0.025 + depth * 0.004) * (rich ? 1.8 : 1);
  const step = Math.round(y * 2);
  const roll = hash2(x + step * 7919, z - step * 104729, seed + 700);
  if (roll >= chance) return 'stone';
  // the harsh regions keep their own ore, deep down
  if (tile.frost > 0 && depth >= MATERIALS.rime.minDepth && roll < chance * 0.35) return 'rime';
  if (tile.heat > 0 && depth >= MATERIALS.ember.minDepth && roll < chance * 0.35) return 'ember';
  // the ores that are deep enough share the block between them: the share of one that is still too
  // deep goes to those that are not, so coal and copper stay as common near the top as they always were
  const open = ORE_SHARE.filter(([ore]) => depth >= MATERIALS[ore].minDepth);
  let pick = hash2(x - step * 31, z + step * 17, seed + 701) * open.reduce((sum, [, share]) => sum + share, 0);
  for (const [ore, share] of open) {
    if (pick < share) return ore;
    pick -= share;
  }
  return 'stone';
}

// Blows needed to break a block of this material with what is in the hand (an entry of ITEMS, or
// null for bare hands). The right tool shortens the work; anything else is as good as hands.
export function hitsFor(material, held) {
  const m = MATERIALS[material];
  if (!Number.isFinite(m.hits)) return Infinity;
  if (!held || held.tool !== m.tool) return m.hits;
  return Math.max(1, Math.ceil(m.hits / (1 + (held.power ?? 2))));
}

// The record of what the player has laid on a tile: [[lo, hi, material], ...], lowest first.
// With everything between two heights taken out of it (mined, or about to be laid afresh).
export function cutPut(put, y0, y1) {
  if (!put) return undefined;
  const out = [];
  for (const [lo, hi, m] of put) {
    if (hi <= y0 || lo >= y1) out.push([lo, hi, m]);
    else {
      if (lo < y0) out.push([lo, y0, m]);
      if (hi > y1) out.push([y1, hi, m]);
    }
  }
  return out.length ? out : undefined;
}

// With a newly laid stretch added.
export function addPut(put, y0, y1, material) {
  return [...(cutPut(put, y0, y1) ?? []), [y0, y1, material]].sort((a, b) => a[0] - b[0]);
}
