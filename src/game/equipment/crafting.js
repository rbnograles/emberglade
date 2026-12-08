import { FLOOR_PANELS } from '../../world/terrain/blocks.js';
import { ROOF_COURSES, ROOF_MATERIALS, SPIRES } from '../../world/settlements/castle-roofs.js';
// Grid crafting. The grid is always 3x3 cells (row-major); by hand only the top-left 2x2 is usable.
// pattern: rows of legend characters, '.' = empty. Shaped recipes may sit anywhere in the grid and may be mirrored.
// shapeless: list of items, any arrangement. station: null, 'workbench' or 'campfire' (must be standing near one).
import { KEEPERS, carvingId } from '../settlements/keepers.js';
import { OUTFIT_LIST } from './outfits.js';
import { RANK_ARMOR_RECIPES, EX_SUIT_RECIPES } from './armour.js';
import { WEAPON_RECIPES } from './weapons.js';
import { KATANA_RECIPES } from './katanas.js';
import { HOUSE_BLOCKS, SETTLEMENT_FITTINGS, WOOD_FAMILIES, STONE_FAMILIES, METAL_FAMILIES } from '../../world/settlements/house-pieces.js';

export const GRID = 3;
/**
 * Single-character ingredient legend for shaped 3x3 crafting patterns.
 *
 * How: Maps symbolic pattern characters to canonical `ITEMS` ids, including Guild rank armor
 * crest/trim materials (`A` feather, `B` bone, `N` gloom shard, `E` emberglass, `U` golem core).
 * Why: Keeps shaped recipe declarations compact and guarantees every Guild rank armor blueprint
 * resolves through `patternRows()` and `matchRecipe()` identically to standard craftable armor.
 * Benefits:
 * - Zero custom matcher branches needed for Guild rank armor recrafting.
 * - Single source of truth for shaped grid ingredients across UI tooltips, journal facts, and tests.
 */
const LEGEND = {
  '#': 'stone', '|': 'stick', W: 'wood', C: 'copper_bar', F: 'fiber', K: 'coal', H: 'hide',
  I: 'iron_bar', P: 'pearl', X: 'crystal', O: 'coral', S: 'silver_bar', G: 'gold_bar',
  D: 'diamond', M: 'starmetal_bar', L: 'leather',
  A: 'feather', B: 'bone', N: 'gloom_shard', E: 'emberglass', U: 'golem_core',
};

// The last ingredients of each roof course, different for every shape so no two recipes match.
const ROOF_EXTRA = {
  slope: ['stick'], corner: ['wood'], ridge: ['stone'], peak: ['coal'],
  gable_l: ['stick', 'stick'], gable_r: ['stick', 'wood'], ridge_end: ['stone', 'stick'], dormer: ['stick', 'coal'],
};

export const RECIPES = [
  ...Object.entries(SETTLEMENT_FITTINGS).map(([out, shapeless]) => ({ out, n: 1, shapeless, station: 'workbench' })),
  ...SPIRES.map(({ id, colour, radius }) => ({
    out: id, n: 1, station: 'workbench',
    shapeless: [...Array(radius).fill(({ '': 'deepslate_stairs', _red: 'brick_stairs', _teal: 'verdigris_stairs' })[colour]), 'stone_pier'],
  })),
  ...Object.entries(FLOOR_PANELS).map(([out, [material]]) => ({
    out, n: 1, shapeless: [material, 'fiber'], station: 'workbench',
  })),
  ...Object.entries(HOUSE_BLOCKS).map(([out, { materials, n = 4, pattern, legend }]) => (
    pattern ? { out, n, pattern, legend, station: 'workbench' } : { out, n, shapeless: materials, station: 'workbench' }
  )),
  { out: 'rime_slab', n: 4, shapeless: ['rimeglass', 'stone'], station: 'workbench' },
  { out: 'glass_block', n: 4, shapeless: ['crystal', 'stone', 'coal'], station: 'workbench' },
  { out: 'glass_pane', n: 6, shapeless: ['glass_block', 'glass_block'], station: 'workbench' },
  ...OUTFIT_LIST.map((outfit) => ({
    out: outfit.id,
    n: 1,
    shapeless: [...outfit.ingredients],
    station: outfit.station,
    ...(outfit.questUnlock ? { questUnlock: outfit.questUnlock } : {}),
  })),
  { out: 'sunweave_cloth', n: 1, shapeless: ['silk_thread', 'silk_thread', 'fiber', 'fiber', 'gold_bar'], station: 'workbench' },
  { out: 'rune_vellum', n: 1, shapeless: ['silk_thread', 'crystal', 'gloom_shard', 'gold_bar'], station: 'workbench' },
  ...RANK_ARMOR_RECIPES,
  ...EX_SUIT_RECIPES,
  ...WEAPON_RECIPES,
  ...KATANA_RECIPES,
  ...ROOF_COURSES.map(({ id, shape, tier, material }) => ({
    out: id, n: 4, station: 'workbench',
    shapeless: (({ block, extra = [] }) => [...Array(tier + 1).fill(block), 'fiber', ...extra, ...ROOF_EXTRA[shape]])(ROOF_MATERIALS.find((m) => m.key === material)),
  })),
  { out: 'stone_arch', n: 4, station: 'workbench', pattern: ['###', '#.#', '#.#'] },
  { out: 'stone_pier', n: 4, station: 'workbench', pattern: ['#', '#', '#'] },
  { out: 'slit_window', n: 4, station: 'workbench', pattern: ['###', '#|#', '###'] },
  { out: 'chart_table', n: 1, station: 'workbench', shapeless: ['table', 'fiber', 'coal'] },
  ...KEEPERS.map(k => ({ out: carvingId(k), n: 1, station: 'workbench', keeper: k.id, shapeless: ['stone', 'wood', 'wood', k.medium] })),
  { out: 'fiber', n: 4, shapeless: ['fleece'], station: null },
  { out: 'leather', n: 1, shapeless: ['hide'], station: 'campfire' },
  { out: 'leather_cap', n: 1, shapeless: ['leather', 'leather'], station: 'workbench' },
  { out: 'leather_tunic', n: 1, shapeless: ['leather', 'leather', 'leather', 'fiber'], station: 'workbench' },
  { out: 'leather_boots', n: 1, shapeless: ['leather', 'leather', 'fiber'], station: 'workbench' },
  { out: 'omelet', n: 1, shapeless: ['egg', 'egg'], station: 'campfire' },
  { out: 'rime_pack', n: 1, shapeless: ['trail_pack', 'fleece', 'rimeglass', 'rimeglass'], station: 'workbench' },
  { out: 'rime_pickaxe', n: 1, shapeless: ['iron_pickaxe', 'rimeglass', 'rimeglass', 'rimeglass'], station: 'workbench' },
  { out: 'ember_axe', n: 1, shapeless: ['iron_axe', 'emberglass', 'emberglass', 'emberglass'], station: 'workbench' },
  { out: 'ember_pike', n: 1, shapeless: ['iron_bar', 'emberglass', 'emberglass', 'stick'], station: 'workbench' },
  // bows are a curved stave with the string down one side; the crossbow is a stock with a metal bow across it
  { out: 'hunting_bow', n: 1, pattern: ['.|F', '|.F', '.|F'], station: 'workbench' },
  { out: 'longbow', n: 1, pattern: ['.WF', 'L.F', '.WF'], station: 'workbench' },
  { out: 'crossbow', n: 1, pattern: ['WSW', 'FIF', '.W.'], station: 'workbench' },
  { out: 'arcane_staff', n: 1, pattern: ['X', '|', 'I'], station: 'workbench' },
  { out: 'frost_scepter', n: 1, shapeless: ['rimeglass', 'rimeglass', 'silver_bar', 'stick'], station: 'workbench' },
  { out: 'storm_staff', n: 1, shapeless: ['crystal', 'pearl', 'gold_bar', 'stick'], station: 'workbench' },
  { out: 'ember_staff', n: 1, shapeless: ['emberglass', 'emberglass', 'crystal', 'stick'], station: 'workbench' },
  { out: 'void_staff', n: 1, shapeless: ['gloom_shard', 'gloom_shard', 'crystal', 'silver_bar', 'stick'], station: 'workbench' },
  { out: 'earthshaker_staff', n: 1, shapeless: ['stone', 'stone', 'golem_core', 'iron_bar', 'stick'], station: 'workbench' },
  { out: 'verdant_staff', n: 1, shapeless: ['wood', 'venom_sac', 'venom_sac', 'crystal', 'stick'], station: 'workbench' },
  { out: 'nebula_staff', n: 1, shapeless: ['void_staff', 'pearl', 'diamond', 'crystal'], station: 'workbench' },
  { out: 'cosmos_staff', n: 1, shapeless: ['nebula_staff', 'starmetal_bar', 'pearl', 'golem_core', 'crystal'], station: 'workbench' },
  { out: 'blackhole_staff', n: 1, shapeless: ['void_staff', 'starmetal_bar', 'starmetal_bar', 'gloom_shard', 'golem_core', 'diamond'], station: 'workbench' },
  // weapons for the great creatures
  { out: 'giantbane_staff', n: 1, shapeless: ['golem_core', 'silver_bar', 'crystal', 'crystal', 'stick'], station: 'workbench' },
  { out: 'meteor_rod', n: 1, shapeless: ['emberglass', 'emberglass', 'gold_bar', 'crystal', 'stick'], station: 'workbench' },
  { out: 'arbalest', n: 1, shapeless: ['crossbow', 'iron_bar', 'iron_bar', 'brute_tusk'], station: 'workbench' },
  // craftable OP Relic Tools & Mythic Apex Weapons
  { out: 'vein_breaker', n: 1, shapeless: ['diamond_pickaxe', 'golem_core', 'crystal', 'emberglass', 'rimeglass'], station: 'workbench' },
  { out: 'world_feller', n: 1, shapeless: ['ember_axe', 'golem_core', 'gold_bar', 'crystal', 'emberglass'], station: 'workbench' },
  { out: 'harvest_scythe', n: 1, shapeless: ['hoe', 'silver_bar', 'gold_bar', 'crystal', 'golem_core'], station: 'workbench' },
  { out: 'dawnbreaker_blade', n: 1, shapeless: ['starmetal_sword', 'emberglass', 'emberglass', 'diamond', 'golem_core'], station: 'workbench' },
  { out: 'astral_weaver_staff', n: 1, shapeless: ['giantbane_staff', 'starmetal_bar', 'diamond', 'pearl', 'rimeglass'], station: 'workbench' },
  { out: 'starfall_bow', n: 1, shapeless: ['arbalest', 'starmetal_bar', 'diamond', 'crystal', 'feather'], station: 'workbench' },
  { out: 'titan_crusher', n: 1, shapeless: ['dawnbreaker_blade', 'starmetal_bar', 'starmetal_bar', 'golem_core', 'golem_core'], station: 'workbench' },
  { out: 'arrow', n: 4, shapeless: ['stone', 'stick', 'feather'], station: null },
  { out: 'fire_arrow', n: 4, shapeless: ['arrow', 'arrow', 'arrow', 'arrow', 'emberglass'], station: 'workbench' },
  { out: 'frost_arrow', n: 4, shapeless: ['arrow', 'arrow', 'arrow', 'arrow', 'rimeglass'], station: 'workbench' },
  { out: 'venom_arrow', n: 4, shapeless: ['arrow', 'arrow', 'arrow', 'arrow', 'venom_sac'], station: 'workbench' },
  { out: 'stick', n: 2, shapeless: ['wood'], station: null },
  { out: 'stone_axe', n: 1, pattern: ['##', '#|'], station: null },
  { out: 'stone_pickaxe', n: 1, pattern: ['##', '||'], station: null },
  { out: 'hoe', n: 1, pattern: ['#', '|'], station: null },
  { out: 'shovel', n: 1, pattern: ['#', '|', '|'], station: 'workbench' },
  { out: 'campfire', n: 1, pattern: ['WW', '##'], station: null },
  { out: 'flask', n: 1, pattern: ['F', 'W'], station: null },
  { out: 'leather_flask', n: 1, shapeless: ['flask', 'leather', 'leather', 'fiber'], station: 'workbench' },
  { out: 'copper_flask', n: 1, shapeless: ['leather_flask', 'copper_bar', 'copper_bar', 'leather'], station: 'workbench' },
  { out: 'iron_flask', n: 1, shapeless: ['copper_flask', 'iron_bar', 'iron_bar', 'pearl'], station: 'workbench' },
  { out: 'infinite_cask', n: 1, shapeless: ['iron_flask', 'crystal', 'crystal', 'pearl', 'rimeglass', 'emberglass'], station: 'workbench' },
  { out: 'torch', n: 2, pattern: ['K', '|'], station: null },
  { out: 'workbench', n: 1, pattern: ['WW', 'WW'], station: null },
  { out: 'watering_can', n: 1, pattern: ['C.C', '.W.'], station: 'workbench' },
  { out: 'bucket', n: 1, pattern: ['C.C', '.C.'], station: 'workbench' },
  { out: 'fence', n: 4, pattern: ['W|W', 'W|W'], station: 'workbench' },
  { out: 'bed', n: 1, pattern: ['FFF', 'WWW'], station: 'workbench' },
  { out: 'chest', n: 1, pattern: ['WWW', 'W.W', 'WWW'], station: 'workbench' },
  { out: 'copper_axe', n: 1, pattern: ['CC', 'C|', '.|'], station: 'workbench' },
  { out: 'copper_pickaxe', n: 1, pattern: ['CCC', '.|.', '.|.'], station: 'workbench' },
  { out: 'stone_sword', n: 1, pattern: ['#', '#', '|'], station: 'workbench' },
  { out: 'copper_sword', n: 1, pattern: ['C', 'C', '|'], station: 'workbench' },
  { out: 'wood_wall', n: 4, pattern: ['WWW', 'WWW'], station: 'workbench' },
  { out: 'stone_wall', n: 4, pattern: ['###', '###'], station: 'workbench' },
  { out: 'stone_slab', n: 2, shapeless: ['stone'], station: null },
  { out: 'timber_wall', n: 4, pattern: ['W|W', 'WFW'], station: 'workbench' },
  { out: 'log_wall', n: 4, pattern: ['WWW', '|||'], station: 'workbench' },
  { out: 'fieldstone_wall', n: 4, shapeless: ['stone', 'stone', 'stone', 'fiber', 'fiber'], station: 'workbench' },
  { out: 'stone_rail', n: 4, pattern: ['###', '#.#'], station: 'workbench' },
  { out: 'dressed_stone', n: 4, pattern: ['##', '##'], station: 'workbench' },
  { out: 'stucco_wall', n: 4, pattern: ['#F#', '###'], station: 'workbench' },
  { out: 'battlement', n: 4, pattern: ['#.#', '###'], station: 'workbench' },
  { out: 'plank_block', n: 4, pattern: ['WWW'], station: 'workbench' },
  { out: 'spruce_planks', n: 4, shapeless: ['wood', 'wood', 'wood', 'stick'], station: 'workbench' },
  { out: 'birch_planks', n: 4, shapeless: ['wood', 'wood', 'wood', 'flower'], station: 'workbench' },
  { out: 'blossom_planks', n: 4, shapeless: ['wood', 'wood', 'flower', 'flower'], station: 'workbench' },
  { out: 'acacia_planks', n: 4, shapeless: ['wood', 'wood', 'wood', 'coal'], station: 'workbench' },
  { out: 'dark_oak_planks', n: 4, shapeless: ['dark_oak_log'], station: null },
  ...WOOD_FAMILIES.map(({ key, plank }) => ({
    out: `${key}_slab`, n: 6, pattern: ['PPP'], legend: { P: plank }, station: 'workbench',
  })),
  { out: 'cobblestone', n: 2, pattern: ['#', '#'], station: null },
  { out: 'stone_bricks', n: 4, pattern: ['BB', 'BB'], legend: { B: 'cobblestone' }, station: 'workbench' },
  { out: 'deepslate', n: 4, pattern: ['KK', '##'], station: 'workbench' },
  { out: 'sandstone', n: 4, pattern: ['#F', '#F'], station: 'workbench' },
  ...[
    ['cobblestone', 'cobblestone_slab'],
    ['stone_bricks', 'stone_brick_slab'],
    ['deepslate', 'deepslate_slab'],
    ['brick_block', 'brick_slab'],
    ['sandstone', 'sandstone_slab'],
  ].map(([block, slab]) => ({
    out: slab, n: 6, pattern: ['BBB'], legend: { B: block }, station: 'workbench',
  })),
  // Full Minecraft tool parity across Wooden, Stone, Copper, Iron, Silver, Gold, Diamond, Starmetal
  { out: 'wooden_axe', n: 1, pattern: ['PP', 'P|', '.|'], legend: { P: 'plank_block' }, station: null },
  { out: 'wooden_pickaxe', n: 1, pattern: ['PPP', '.|.', '.|.'], legend: { P: 'plank_block' }, station: 'workbench' },
  { out: 'wooden_sword', n: 1, pattern: ['P', 'P', '|'], legend: { P: 'plank_block' }, station: 'workbench' },
  { out: 'wooden_shovel', n: 1, pattern: ['P', '|', '|'], legend: { P: 'plank_block' }, station: 'workbench' },
  { out: 'wooden_hoe', n: 1, pattern: ['PP', '.|', '.|'], legend: { P: 'plank_block' }, station: 'workbench' },
  ...[['copper', 'C'], ['iron', 'I'], ['silver', 'S'], ['gold', 'G'], ['diamond', 'D'], ['starmetal', 'M']].flatMap(([tier, k]) => [
    { out: `${tier}_shovel`, n: 1, pattern: [k, '|', '|'], station: 'workbench' },
    { out: `${tier}_hoe`, n: 1, pattern: [`${k}${k}`, '.|', '.|'], station: 'workbench' },
  ]),
  // Metal storage blocks (3x3 -> 1 block), reversible bars/gems (1 block -> 9), cut metal blocks & slabs
  ...METAL_FAMILIES.flatMap(({ key, bar, cutBlock }) => {
    const ch = key[0].toUpperCase();
    const block = `${key}_block`;
    return [
      { out: block, n: 1, pattern: [ch + ch + ch, ch + ch + ch, ch + ch + ch], station: 'workbench' },
      { out: bar, n: 9, shapeless: [block], station: null },
      { out: cutBlock, n: 4, pattern: ['BB', 'BB'], legend: { B: block }, station: 'workbench' },
      { out: `${cutBlock}_slab`, n: 6, pattern: ['CCC'], legend: { C: cutBlock }, station: 'workbench' },
    ];
  }),
  { out: 'diamond_block', n: 1, pattern: ['DDD', 'DDD', 'DDD'], station: 'workbench' },
  { out: 'diamond', n: 9, shapeless: ['diamond_block'], station: null },
  { out: 'hay_bale', n: 1, shapeless: ['wheat', 'wheat', 'wheat', 'fiber'], station: 'workbench' },
  { out: 'door', n: 1, pattern: ['WW', 'WW', 'WW'], station: 'workbench' },
  { out: 'woven_bag', n: 1, pattern: ['F.F', 'FFF'], station: 'workbench' },
  { out: 'trail_pack', n: 1, pattern: ['F|F', 'FHF', 'FFF'], station: 'workbench' },
  { out: 'large_bag', n: 1, shapeless: ['trail_pack', 'leather', 'leather', 'fiber', 'copper_bar'], station: 'workbench' },
  { out: 'huge_bag', n: 1, shapeless: ['large_bag', 'leather', 'leather', 'iron_bar', 'iron_bar', 'pearl'], station: 'workbench' },
  /**
   * Infinite bag crafting recipe gated by a Mythical quest drop (`mythic_relic`).
   *
   * How: Requires `huge_bag`, `mythic_relic` (dropped by Mythical Guild quests and Mythical/Abomination
   * Great Hunts), and endgame biome materials (`crystal`, `pearl`, `rimeglass`, `emberglass`, `golem_core`)
   * in an 8-slot shapeless workbench recipe.
   * Why: Elevates the endless-capacity bag into a true Mythical-tier milestone without altering the
   * `infinite_bag` item id or save schema, so players who already own or wear one keep it untouched.
   * Benefits:
   * - Meaningful Mythical quest progression gate for new Infinite bag crafts.
   * - 100% backwards compatible with existing saves holding or wearing `infinite_bag`.
   */
  { out: 'infinite_bag', n: 1, shapeless: ['huge_bag', 'mythic_relic', 'crystal', 'crystal', 'pearl', 'rimeglass', 'emberglass', 'golem_core'], station: 'workbench' },
  { out: 'fur_hat', n: 1, pattern: ['FHF', 'F.F'], station: 'workbench' },
  { out: 'fur_coat', n: 1, pattern: ['H.H', 'FHF', 'FFF'], station: 'workbench' },
  { out: 'fur_boots', n: 1, pattern: ['H.H', 'F.F'], station: 'workbench' },
  { out: 'heat_hood', n: 1, pattern: ['FXF', 'F.F'], station: 'workbench' },
  { out: 'heat_suit', n: 1, pattern: ['X.X', 'FXF', 'FFF'], station: 'workbench' },
  { out: 'heat_boots', n: 1, pattern: ['X.X', 'F.F'], station: 'workbench' },
  { out: 'woven_hat', n: 1, pattern: ['FFF', 'F.F'], station: 'workbench' },
  { out: 'woven_tunic', n: 1, pattern: ['F.F', 'FFF', 'FFF'], station: 'workbench' },
  { out: 'woven_boots', n: 1, pattern: ['F.F', 'F.F'], station: 'workbench' },
  { out: 'silver_bar', n: 1, shapeless: ['silver_ore', 'coal'], station: 'campfire' },
  { out: 'silver_drive', n: 1, shapeless: ['silver_bar', 'silver_bar', 'silver_bar', 'copper_bar'], station: 'workbench' },
  { out: 'gold_drive', n: 1, shapeless: ['gold_bar', 'gold_bar', 'gold_bar', 'iron_bar'], station: 'workbench' },
  { out: 'starmetal_drive', n: 1, shapeless: ['starmetal_bar', 'starmetal_bar', 'starmetal_bar', 'crystal'], station: 'workbench' },
  { out: 'diamond_plating', n: 1, shapeless: ['diamond', 'diamond', 'diamond', 'iron_bar', 'iron_bar'], station: 'workbench' },
  { out: 'gold_bar', n: 1, shapeless: ['gold_ore', 'coal'], station: 'campfire' },
  { out: 'starmetal_bar', n: 1, shapeless: ['starmetal_ore', 'coal', 'coal'], station: 'campfire' },
  { out: 'silver_axe', n: 1, pattern: ['SS', 'S|', '.|'], station: 'workbench' },
  { out: 'silver_pickaxe', n: 1, pattern: ['SSS', '.|.', '.|.'], station: 'workbench' },
  { out: 'silver_sword', n: 1, pattern: ['S', 'S', '|'], station: 'workbench' },
  { out: 'gold_axe', n: 1, pattern: ['GG', 'G|', '.|'], station: 'workbench' },
  { out: 'gold_pickaxe', n: 1, pattern: ['GGG', '.|.', '.|.'], station: 'workbench' },
  { out: 'gold_sword', n: 1, pattern: ['G', 'G', '|'], station: 'workbench' },
  { out: 'diamond_axe', n: 1, pattern: ['DD', 'D|', '.|'], station: 'workbench' },
  { out: 'diamond_pickaxe', n: 1, pattern: ['DDD', '.|.', '.|.'], station: 'workbench' },
  { out: 'diamond_sword', n: 1, pattern: ['D', 'D', '|'], station: 'workbench' },
  { out: 'starmetal_axe', n: 1, pattern: ['MM', 'M|', '.|'], station: 'workbench' },
  { out: 'starmetal_pickaxe', n: 1, pattern: ['MMM', '.|.', '.|.'], station: 'workbench' },
  { out: 'starmetal_sword', n: 1, pattern: ['M', 'M', '|'], station: 'workbench' },
  { out: 'iron_helmet', n: 1, pattern: ['III', 'I.I'], station: 'workbench' },
  { out: 'iron_chestplate', n: 1, pattern: ['I.I', 'III', 'III'], station: 'workbench' },
  { out: 'iron_boots', n: 1, pattern: ['I.I', 'I.I'], station: 'workbench' },
  { out: 'silver_helmet', n: 1, pattern: ['SSS', 'S.S'], station: 'workbench' },
  { out: 'silver_chestplate', n: 1, pattern: ['S.S', 'SSS', 'SSS'], station: 'workbench' },
  { out: 'silver_boots', n: 1, pattern: ['S.S', 'S.S'], station: 'workbench' },
  { out: 'gold_helmet', n: 1, pattern: ['GGG', 'G.G'], station: 'workbench' },
  { out: 'gold_chestplate', n: 1, pattern: ['G.G', 'GGG', 'GGG'], station: 'workbench' },
  { out: 'gold_boots', n: 1, pattern: ['G.G', 'G.G'], station: 'workbench' },
  { out: 'diamond_helmet', n: 1, pattern: ['DDD', 'D.D'], station: 'workbench' },
  { out: 'diamond_chestplate', n: 1, pattern: ['D.D', 'DDD', 'DDD'], station: 'workbench' },
  { out: 'diamond_boots', n: 1, pattern: ['D.D', 'D.D'], station: 'workbench' },
  { out: 'starmetal_helmet', n: 1, pattern: ['MMM', 'M.M'], station: 'workbench' },
  { out: 'starmetal_chestplate', n: 1, pattern: ['M.M', 'MMM', 'MMM'], station: 'workbench' },
  { out: 'starmetal_boots', n: 1, pattern: ['M.M', 'M.M'], station: 'workbench' },
  { out: 'copper_helmet', n: 1, pattern: ['CCC', 'C.C'], station: 'workbench' },
  { out: 'copper_chestplate', n: 1, pattern: ['C.C', 'CCC', 'CCC'], station: 'workbench' },
  { out: 'copper_boots', n: 1, pattern: ['C.C', 'C.C'], station: 'workbench' },
  // arm, leg, and shoulder pieces: gauntlets are two bars over leather, greaves seven bars, shoulder plates three bars over leather
  ...[['copper', 'C'], ['iron', 'I'], ['silver', 'S'], ['gold', 'G'], ['diamond', 'D'], ['starmetal', 'M']].flatMap(([metal, k]) => [
    { out: metal + '_gauntlets', n: 1, pattern: [`${k}.${k}`, 'L.L'], station: 'workbench' },
    { out: metal + '_greaves', n: 1, pattern: [k + k + k, `${k}.${k}`, `${k}.${k}`], station: 'workbench' },
    { out: metal + '_shoulders', n: 1, pattern: [`L${k}L`, `${k}.${k}`], station: 'workbench' },
  ]),
  { out: 'woven_gloves', n: 1, pattern: ['FF', 'FF'], station: 'workbench' },
  { out: 'woven_trousers', n: 1, pattern: ['FFF', 'F.F', 'F.F'], station: 'workbench' },
  { out: 'woven_shoulders', n: 1, pattern: ['F|F', 'F.F'], station: 'workbench' },
  { out: 'leather_gloves', n: 1, shapeless: ['leather', 'fiber', 'fiber'], station: 'workbench' },
  { out: 'leather_trousers', n: 1, shapeless: ['leather', 'leather', 'leather', 'leather'], station: 'workbench' },
  { out: 'leather_shoulders', n: 1, shapeless: ['leather', 'leather', 'leather', 'fiber', 'fiber'], station: 'workbench' },
  { out: 'fur_mittens', n: 1, pattern: ['H.H', 'H.H'], station: 'workbench' },
  { out: 'fur_leggings', n: 1, pattern: ['HHH', 'H.H', 'F.F'], station: 'workbench' },
  { out: 'fur_shoulders', n: 1, pattern: ['H.H', 'FHF'], station: 'workbench' },
  { out: 'heat_gloves', n: 1, pattern: ['X.X', 'X.X'], station: 'workbench' },
  { out: 'heat_leggings', n: 1, pattern: ['FXF', 'F.F', 'F.F'], station: 'workbench' },
  { out: 'heat_shoulders', n: 1, pattern: ['X.X', 'FXF'], station: 'workbench' },
  { out: 'glider', n: 1, pattern: ['FFF', '|H|'], station: 'workbench' },
  { out: 'lantern', n: 1, pattern: ['I', 'X', 'I'], station: 'workbench' },
  { out: 'coral_wall', n: 4, pattern: ['OO', 'OO'], station: 'workbench' },
  { out: 'stairs', n: 1, shapeless: ['wood', 'wood', 'stick'], station: 'workbench' },
  { out: 'stone_stairs', n: 1, shapeless: ['stone', 'stone', 'stone', 'stick'], station: 'workbench' },
  { out: 'brick_stairs', n: 1, shapeless: ['stone', 'stone', 'coal', 'stick'], station: 'workbench' },
  { out: 'window', n: 1, shapeless: ['stick', 'stick', 'stick', 'wood'], station: 'workbench' },
  { out: 'brick_wall', n: 4, shapeless: ['stone', 'stone', 'coal', 'stone', 'stone'], station: 'workbench' },
  { out: 'brick_block', n: 4, shapeless: ['stone', 'coal', 'stone'], station: 'workbench' },
  { out: 'table', n: 1, shapeless: ['wood', 'wood', 'stick', 'stick'], station: 'workbench' },
  { out: 'chair', n: 1, shapeless: ['wood', 'stick', 'stick'], station: 'workbench' },
  { out: 'shelf', n: 1, shapeless: ['wood', 'wood', 'wood', 'stick', 'stick'], station: 'workbench' },
  { out: 'cabinet', n: 1, shapeless: ['chest', 'wood', 'stick'], station: 'workbench' },
  { out: 'lamp', n: 1, shapeless: ['torch', 'copper_bar', 'stick'], station: 'workbench' },
  { out: 'planter', n: 1, shapeless: ['wood', 'flower', 'flower'], station: 'workbench' },
  { out: 'gate', n: 1, shapeless: ['fence', 'stick'], station: 'workbench' },
  { out: 'irrigator', n: 1, shapeless: ['watering_can', 'stone', 'stone', 'copper_bar'], station: 'workbench' },
  // Vehicles are not made at the bench in one go. The bench makes a frame and the parts; the frame is
  // set down in the world and the parts are fitted to it one after another (VEHICLES in game.js).
  { out: 'chassis', n: 1, pattern: ['I.I', 'WWW', 'I.I'], station: 'workbench' },
  { out: 'hull', n: 1, pattern: ['W.W', 'W.W', 'WWW'], station: 'workbench' },
  { out: 'cutter_hull', n: 1, pattern: ['IWI', 'WIW', 'WWW'], station: 'workbench' },
  { out: 'galleon_hull', n: 1, pattern: ['GIG', 'IWI', 'WWW'], station: 'workbench' },
  { out: 'pressure_hull', n: 1, pattern: ['III', 'IPI', 'III'], station: 'workbench' },
  { out: 'bike_frame', n: 1, pattern: ['I.I', 'III'], station: 'workbench' },
  { out: 'car_frame', n: 1, pattern: ['III', 'W.W', 'III'], station: 'workbench' },
  { out: 'tractor_frame', n: 1, pattern: ['II.', 'III', 'I.I'], station: 'workbench' },
  { out: 'tank_hull', n: 1, pattern: ['III', 'I.I', 'III'], station: 'workbench' },
  { out: 'empty_canister', n: 1, shapeless: ['iron_bar', 'iron_bar'], station: 'workbench' },
  { out: 'fuel_canister', n: 1, shapeless: ['empty_canister', 'coal', 'coal', 'coal'], station: 'campfire' },
  { out: 'repair_kit', n: 1, shapeless: ['iron_bar', 'wood', 'fiber', 'fiber'], station: 'workbench' },
  { out: 'airframe', n: 1, pattern: ['IWI', 'WCW', 'IWI'], station: 'workbench' },
  { out: 'landing_gear', n: 1, shapeless: ['wheel', 'wheel', 'wheel', 'iron_bar', 'iron_bar'], station: 'workbench' },
  { out: 'wing', n: 1, pattern: ['FFF', 'WIW', 'FFF'], station: 'workbench' },
  { out: 'flight_controls', n: 1, shapeless: ['steering_wheel', 'copper_bar', 'fiber', 'fiber', 'stick'], station: 'workbench' },
  { out: 'fuel_tank', n: 1, shapeless: ['empty_canister', 'empty_canister', 'copper_bar', 'iron_bar'], station: 'workbench' },
  { out: 'jetski_hull', n: 1, pattern: ['I.I', 'IWI', 'III'], station: 'workbench' },
  // the wooden vehicles: wood and sticks only
  { out: 'rowboat_hull', n: 1, pattern: ['W.W', 'WWW'], station: 'workbench' },
  { out: 'bicycle_frame', n: 1, pattern: ['W|W', 'W.W'], station: 'workbench' },
  { out: 'wood_car_frame', n: 1, pattern: ['W|W', 'WWW', '|.|'], station: 'workbench' },
  { out: 'wooden_wheel', n: 1, pattern: ['.|.', '|W|', '.|.'], station: 'workbench' },
  { out: 'heli_frame', n: 1, pattern: ['IWI', 'ICI', 'I.I'], station: 'workbench' },
  { out: 'rotor', n: 1, pattern: ['I.I', '.C.', 'I.I'], station: 'workbench' },
  { out: 'landing_skids', n: 1, shapeless: ['iron_bar', 'iron_bar', 'iron_bar', 'iron_bar', 'stick', 'stick'], station: 'workbench' },
  { out: 'handlebars', n: 1, pattern: ['|C|', '.|.'], station: 'workbench' },
  { out: 'car_body', n: 1, shapeless: ['iron_bar', 'iron_bar', 'iron_bar', 'iron_bar', 'copper_bar', 'crystal', 'crystal'], station: 'workbench' },
  { out: 'big_wheel', n: 1, pattern: ['WIW', 'I.I', 'WIW'], station: 'workbench' },
  { out: 'tracks', n: 1, pattern: ['III', '#.#', 'III'], station: 'workbench' },
  { out: 'armor_plate', n: 2, pattern: ['II', 'II'], station: 'workbench' },
  { out: 'turret', n: 1, pattern: ['III', 'ICI'], station: 'workbench' },
  { out: 'cannon', n: 1, shapeless: ['iron_bar', 'iron_bar', 'iron_bar', 'copper_bar', 'coal'], station: 'workbench' },
  { out: 'wheel', n: 1, pattern: ['.W.', 'WIW', '.W.'], station: 'workbench' },
  { out: 'axle', n: 1, shapeless: ['wheel', 'wheel', 'iron_bar'], station: 'workbench' },
  { out: 'engine', n: 1, pattern: ['ICI', 'IKI', 'ICI'], station: 'workbench' },
  { out: 'steering_wheel', n: 1, pattern: ['.|.', '|C|', '.|.'], station: 'workbench' },
  { out: 'seat', n: 1, shapeless: ['wood', 'leather', 'leather', 'fiber'], station: 'workbench' },
  { out: 'sail', n: 1, pattern: ['FF|', 'FF|', 'FFW'], station: 'workbench' },
  { out: 'rudder', n: 1, shapeless: ['wood', 'wood', 'stick', 'copper_bar'], station: 'workbench' },
  { out: 'oar', n: 1, shapeless: ['wood', 'fiber', 'stick'], station: 'workbench' },
  { out: 'ballast_tank', n: 1, pattern: ['ICI', 'I.I', 'ICI'], station: 'workbench' },
  { out: 'viewport', n: 1, shapeless: ['crystal', 'crystal', 'iron_bar', 'copper_bar'], station: 'workbench' },
  { out: 'propeller', n: 1, shapeless: ['copper_bar', 'copper_bar', 'copper_bar', 'iron_bar'], station: 'workbench' },
  { out: 'iron_axe', n: 1, pattern: ['II', 'I|', '.|'], station: 'workbench' },
  { out: 'iron_pickaxe', n: 1, pattern: ['III', '.|.', '.|.'], station: 'workbench' },
  { out: 'iron_sword', n: 1, pattern: ['I', 'I', '|'], station: 'workbench' },
  { out: 'diving_mask', n: 1, pattern: ['FPF'], station: 'workbench' },
  { out: 'iron_bar', n: 1, shapeless: ['iron_ore', 'coal'], station: 'campfire' },
  { out: 'cooked_fish', n: 1, shapeless: ['raw_fish'], station: 'campfire' },
  { out: 'copper_bar', n: 1, shapeless: ['copper_ore', 'coal'], station: 'campfire' },
  { out: 'roasted_apple', n: 1, shapeless: ['apple'], station: 'campfire' },
  { out: 'cooked_meat', n: 1, shapeless: ['raw_meat'], station: 'campfire' },
  { out: 'bread', n: 1, shapeless: ['wheat', 'wheat', 'wheat'], station: 'campfire' },
  { out: 'saddle', n: 1, shapeless: ['leather', 'leather', 'leather', 'fiber', 'iron_bar'], station: 'workbench' },
  { out: 'horse_armor', n: 1, shapeless: ['iron_bar', 'iron_bar', 'iron_bar', 'iron_bar', 'leather', 'leather', 'fiber'], station: 'workbench' },
  { out: 'roasted_corn', n: 1, shapeless: ['corn'], station: 'campfire' },
  { out: 'roasted_glowcap', n: 1, shapeless: ['glowcap'], station: 'campfire' },
  { out: 'baked_potato', n: 1, shapeless: ['potato'], station: 'campfire' },
  { out: 'vegetable_stew', n: 1, shapeless: ['carrot', 'potato', 'tomato'], station: 'campfire' },
];

// Pattern as rows of item ids (null = empty), resolving recipe-local legend overrides first.
export const patternRows = (r) => r.pattern.map((row) => [...row].map((ch) => (r.legend?.[ch] ?? LEGEND[ch]) ?? null));

/** Canonical wood variants accepted by generic wood crafting recipes (`workbench`, `chest`, `bed`, `stick`, `wooden_*`). */
export const WOOD_TAG_ITEMS = new Set([
  'wood', 'dark_oak_log', 'plank_block', 'spruce_planks', 'birch_planks', 'blossom_planks', 'acacia_planks', 'dark_oak_planks',
]);

/** Canonical stone variants accepted by generic stone crafting recipes (`stone_axe`, `stone_pickaxe`, `stone_sword`, `hoe`, `shovel`, `campfire`, `arrow`). */
export const STONE_TAG_ITEMS = new Set([
  'stone', 'cobblestone', 'stone_bricks', 'deepslate', 'sandstone', 'dressed_stone',
]);

/** Generic recipes eligible for Minecraft material tag substitution after exact matching fails. */
const GENERIC_WOOD_OUTS = new Set([
  'stick', 'workbench', 'chest', 'bed', 'campfire', 'table', 'chair', 'shelf', 'cabinet',
  'fence', 'gate', 'door', 'wood_wall', 'stairs',
  'wooden_axe', 'wooden_pickaxe', 'wooden_sword', 'wooden_shovel', 'wooden_hoe',
]);
const GENERIC_STONE_OUTS = new Set([
  'stone_axe', 'stone_pickaxe', 'stone_sword', 'hoe', 'shovel', 'campfire', 'arrow', 'stone_wall',
]);

// Where a recipe's ingredients go in the 3x3 grid: array of 9 ids/null.
export function layout(r) {
  const cells = Array(GRID * GRID).fill(null);
  if (r.shapeless) r.shapeless.forEach((id, i) => (cells[i] = id));
  else patternRows(r).forEach((row, y) => row.forEach((id, x) => (cells[y * GRID + x] = id)));
  return cells;
}

// Ingredient totals: {id: count}
export function ingredients(r) {
  const need = {};
  for (const id of layout(r)) if (id) need[id] = (need[id] ?? 0) + 1;
  return need;
}

// Crops the grid to the bounding box of its filled cells -> rows of ids, or null when empty.
function trim(cells) {
  let x0 = GRID, x1 = -1, y0 = GRID, y1 = -1;
  cells.forEach((id, i) => {
    if (!id) return;
    const x = i % GRID, y = (i / GRID) | 0;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  });
  if (x1 < 0) return null;
  const rows = [];
  for (let y = y0; y <= y1; y++) rows.push(cells.slice(y * GRID + x0, y * GRID + x1 + 1).map((id) => id ?? null));
  return rows;
}

const same = (a, b) => a.length === b.length && a.every((row, y) => row.length === b[y].length && row.every((id, x) => id === b[y][x]));

// cells: 9 item ids or null. Returns the recipe the grid currently makes, or null.
export function matchRecipe(cells, stations) {
  const tryMatch = (gridCells, filter = null) => {
    const rows = trim(gridCells);
    if (!rows) return null;
    const flat = gridCells.filter(Boolean).sort().join(',');
    const mirrored = rows.map((row) => [...row].reverse());
    for (const r of RECIPES) {
      if (r.shapeless || (filter && !filter(r))) continue;
      if (r.station && !stations.has(r.station)) continue;
      const want = patternRows(r);
      if (same(rows, want) || same(mirrored, want)) return r;
    }
    for (const r of RECIPES) {
      if (!r.shapeless || (filter && !filter(r))) continue;
      if (r.station && !stations.has(r.station)) continue;
      if ([...r.shapeless].sort().join(',') === flat) return r;
    }
    return null;
  };
  const exact = tryMatch(cells);
  if (exact) return exact;
  // Pass 2: Minecraft material-tag fallback for any wood planks/logs or any cobblestone/deepslate/stone
  if (cells.some((id) => WOOD_TAG_ITEMS.has(id) || STONE_TAG_ITEMS.has(id))) {
    const normalizedPlanks = cells.map((id) => (WOOD_TAG_ITEMS.has(id) ? 'plank_block' : STONE_TAG_ITEMS.has(id) ? 'stone' : id));
    const toolMatch = tryMatch(normalizedPlanks, (r) => GENERIC_WOOD_OUTS.has(r.out) || GENERIC_STONE_OUTS.has(r.out));
    if (toolMatch) return toolMatch;
    const normalizedWood = cells.map((id) => (WOOD_TAG_ITEMS.has(id) ? 'wood' : STONE_TAG_ITEMS.has(id) ? 'stone' : id));
    return tryMatch(normalizedWood, (r) => GENERIC_WOOD_OUTS.has(r.out) || GENERIC_STONE_OUTS.has(r.out));
  }
  return null;
}
