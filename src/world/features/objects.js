// solid: collision radius. hp + tool: needs hits with that tool ('axe' | 'pickaxe' | null = anything).
// pick: taken instantly by hand. drops: [item, min, max]. regrow: days until it returns.
// item: placed object that is returned to the inventory when broken. pickR: cursor pick radius.
import { KEEPERS, carvingId, carvingName } from '../../game/settlements/keepers.js';
import { HOUSE_BLOCKS } from '../settlements/house-pieces.js';
import {
  MC_FENCE_COLLISION_HEIGHT,
  materialClassKey,
  materialClassOf,
  materialDimensionsOf,
} from '../terrain/materials.js';

const tree = (name, extra = []) => ({
  name, solid: 0.42, squareCollision: true, hp: 4, tool: 'axe', drops: [['wood', 3, 4], ['stick', 0, 1], ...extra], regrow: 5, pickR: 1.1,
});
const rock = (name, drops) => ({ name, solid: 0.44, hp: 4, tool: 'pickaxe', drops, regrow: 6, pickR: 0.7 });
const placed = (name, solid = 0.42) => ({ name, solid, hp: 2, tool: null, pickR: 0.55 });

const RAW_OBJECTS = {
  glass_block: { ...placed('Glass block'), block: true, item: 'glass_block' },
  glass_pane: { ...placed('Glass pane'), block: true, turns: true, item: 'glass_pane' },
  ...Object.fromEntries(Object.entries(HOUSE_BLOCKS).map(([id, { name, stairs, turns, nonBlocking, door, fence, gate, trapdoor, bars, lantern }]) => [
    id, {
      // Doors rely on isSquareBlocker(obj, od) when closed; keeping solid at 0 lets opened door variants stay passable.
      ...placed(name, fence ? 0.38 : lantern ? 0.22 : 0),
      item: id,
      ...(stairs ? { stairs: true }
        : door ? { door: true, top: 2 }
        : fence ? { fence: true, top: MC_FENCE_COLLISION_HEIGHT, hp: 1 }
        : gate ? { gate: true }
        : nonBlocking ? {}
        : { block: true }),
      ...(trapdoor ? { trapdoor: true } : {}),
      ...(bars ? { bars: true } : {}),
      ...(lantern ? { lantern: true } : {}),
      turns,
    },
  ])),
  ward_totem: { ...placed('Hesper’s ward totem', 0.46), hp: Infinity, pickR: 0.9 },
  dewhaven_totem: { ...placed('Dewhaven ward pedestal', 0.46), hp: Infinity, pickR: 0.9 },
  camp_flag: { ...placed('Watcher flag', 0.3), pickR: 0.85 },
  ...Object.fromEntries(KEEPERS.map(k => [carvingId(k), { ...placed(carvingName(k), 0.22), item: carvingId(k) }])),
  rock_rime: { ...rock('Rimeglass seam', [['rimeglass', 2, 3]]), minPower: 2 },
  rock_ember: { ...rock('Emberglass vein', [['emberglass', 2, 3]]), minPower: 2 },
  weather_cairn: { name: 'Wayfarer cairn (use for rimeglass)', solid: 0.48, pickR: 0.75, cache: 'rimeglass' },
  kiln_ruin: { name: 'Abandoned kiln (use for emberglass)', solid: 0.5, pickR: 0.75, cache: 'emberglass' },
  // one-time treasures deep in the harsh regions (F to open)
  royal_hoard: { name: 'Castle hoard', solid: 0.45, pickR: 0.7, hoard: [['coin', 12, 20], ['iron_bar', 4, 6], ['crystal', 2, 3], ['pearl', 1, 2], ['golem_core', 1, 1, 0.5]] },
  // the turning mounts on a castle tower's open top; the weapon on each is drawn on its own (render/defences.js)
  ballista_mount: { name: 'Tower ballista', solid: 0.45, pickR: 0.7 },
  cannon_mount: { name: 'Tower cannon', solid: 0.45, pickR: 0.7 },
  frost_hoard: { name: 'Frozen hoard', solid: 0.45, pickR: 0.7, hoard: [['rimeglass', 5, 7], ['iron_bar', 2, 4], ['crystal', 1, 2], ['pearl', 1, 1, 0.5]] },
  ember_hoard: { name: 'Ember hoard', solid: 0.45, pickR: 0.7, hoard: [['emberglass', 5, 7], ['iron_bar', 2, 4], ['crystal', 2, 3], ['coal', 3, 6]] },
  // treasure anyone might stumble on: rare, opened once (F), and the empty chest stays where it lay
  treasure_chest: { name: 'Treasure chest', solid: 0.45, pickR: 0.7, opens: 'treasure_open',
    hoard: [['coin', 6, 12], ['copper_bar', 2, 4], ['iron_bar', 1, 2, 0.5], ['crystal', 1, 1, 0.4], ['pearl', 1, 1, 0.2], ['woven_bag', 1, 1, 0.15], ['treasure_map', 1, 1, 0.5]] },
  sunken_chest: { name: 'Sunken chest', solid: 0.45, pickR: 0.7, opens: 'treasure_open',
    hoard: [['coin', 8, 14], ['pearl', 2, 3], ['iron_bar', 2, 4], ['coral', 2, 4], ['crystal', 1, 2, 0.5], ['trail_pack', 1, 1, 0.1], ['treasure_map', 1, 1, 0.5]] },
  treasure_open: { name: 'Opened treasure chest', solid: 0.45, hp: 2, tool: null, drops: [['wood', 1, 2]], pickR: 0.7 },
  // stairs: climbed, not walked round. They rise one whole storey across their tile.
  stairs: { ...placed('Timber stairs', 0), item: 'stairs', stairs: true },
  stone_stairs: { ...placed('Stone stairs', 0), item: 'stone_stairs', stairs: true, hp: 3 },
  brick_stairs: { ...placed('Brick stairs', 0), item: 'brick_stairs', stairs: true, hp: 3 },
  // the broad, easy steps of a castle approach: half a storey across their tile (rise: how far they climb)
  stone_steps: { ...placed('Stone steps', 0), item: 'stone_stairs', stairs: true, rise: 0.75, hp: 3 },
  stone_steps_half: { ...placed('Stone steps', 0), item: 'stone_stairs', stairs: true, rise: 0.5, hp: 3 },
  stone_steps_quarter: { ...placed('Stone steps', 0), item: 'stone_stairs', stairs: true, rise: 0.25, hp: 3 },
  window: { ...placed('Lattice window', 0.35), item: 'window', block: true },
  brick_wall: { ...placed('Brick wall', 0.35), item: 'brick_wall', block: true },
  stone_arch: { ...placed('Dressed stone arch', 0), item: 'stone_arch', hp: 3 },
  stone_pier: { ...placed('Stone pier', 0.32), item: 'stone_pier', hp: 3 },
  slit_window: { ...placed('Arrow loop'), item: 'slit_window', block: true, turns: true, hp: 3 },
  // the great gate of a castle's outer ward: laid by the world, never crafted, and each comes apart
  // into what it is made of. The arch and the raised portcullis hang overhead and stop no one.
  ...Object.fromEntries(['great_arch_l', 'great_arch', 'great_arch_r'].map((id) => [id, { ...placed('Great arch', 0), item: 'stone_arch', hp: 4 }])),
  ...Object.fromEntries(['portcullis_l', 'portcullis', 'portcullis_r'].map((id) => [id, { ...placed('Raised portcullis', 0), item: 'stone_arch', hp: 4 }])),
  arch_pilaster: { name: 'Carved pillar', block: true, hp: 3, tool: null, pickR: 0.75, item: 'stone_wall' },
  arch_pilaster_top: { name: 'Gate lantern', block: true, hp: 3, tool: null, pickR: 0.75, item: 'stone_wall' },
  corbel_wall: { name: 'Corbelled wall', block: true, hp: 3, tool: null, pickR: 0.75, item: 'stone_wall' },
  chimney_cap: { name: 'Chimney cap', block: true, hp: 3, tool: null, pickR: 0.75, item: 'stone_wall' },
  // the house types' own pieces (world/houses.js)
  window_red: { ...placed('Red-framed window', 0.35), item: 'window', block: true },
  timber_wall_brace: { name: 'Braced timber wall', block: true, hp: 2, tool: null, pickR: 0.75, item: 'timber_wall' },
  log_wall: { name: 'Log wall', block: true, hp: 2, tool: null, pickR: 0.75, item: 'log_wall' },
  fieldstone_wall: { name: 'Fieldstone wall', block: true, top: 1, hp: 3, tool: null, pickR: 0.75, item: 'fieldstone_wall' },
  // the weathered stone bricks of a ruined house (world/landmarks.js): laid by the world, never crafted.
  // A broken wall has lost bricks from its top course; a broken stub is one block high.
  cracked_brick_wall: { name: 'Cracked stone bricks', block: true, hp: 3, tool: 'pickaxe', pickR: 0.75, item: 'stone_brick_wall' },
  ruin_wall: { name: 'Broken stone bricks', block: true, hp: 3, tool: 'pickaxe', pickR: 0.75, item: 'stone_brick_wall' },
  ruin_stub: { name: 'Broken stone bricks', block: true, top: 1, hp: 2, tool: 'pickaxe', pickR: 0.75, item: 'stone_bricks' },
  stone_rail: { name: 'Stone rail', block: true, top: 0.9, hp: 3, tool: null, pickR: 0.75, item: 'stone_rail' },
  stucco_wall: { name: 'Stucco wall', block: true, hp: 2, tool: null, pickR: 0.75, item: 'stucco_wall' },
  hoist_beam: { ...placed('Hoist beam', 0), item: 'lantern' },
  windmill_sails: { ...placed('Windmill sails', 0), drops: [['sail', 1, 1]] },
  awning_red: { ...placed('Market stall', 0.4), item: 'table' },
  awning_green: { ...placed('Market stall', 0.4), item: 'table' },
  hay_bale: { ...placed('Hay bale', 0.46), item: 'hay_bale', drops: [['wheat', 2, 4]] },
  trough: { ...placed('Trough', 0.4), drops: [['wood', 1, 2]] },
  banner_wall: { name: 'Bannered wall', block: true, hp: 3, tool: null, pickR: 0.75, item: 'stone_wall' },
  banner_wall_blue: { name: 'Bannered wall', block: true, hp: 3, tool: null, pickR: 0.75, item: 'stone_wall' },
  crest_wall: { name: 'Castle crest', block: true, hp: 3, tool: null, pickR: 0.75, item: 'stone_wall' },
  rose_window: { name: 'Rose window', block: true, hp: 3, tool: null, pickR: 0.75, item: 'window' },
  chart_table: { ...placed('Chart table', 0.35), item: 'chart_table' },
  // the Adventurers' Guild's notice board (see game/guild.js): laid by the world and never broken
  guild_board: { ...placed('Guild board', 0.35), hp: Infinity, guild: true },
  /**
   * Physical 3D dungeon architecture objects for walkable overworld dungeon halls and underground cave floors.
   *
   * How:
   * - `dungeon_gate`: Sunken stone stairwell inside an overworld 3D dungeon structure (`solid: 0` so
   *   walking onto it or pressing `F` descends into Floor 1).
   * - `dungeon_stairs_down`: Underground floor stairwell descending to `Floor + 1` once floor guardians fall.
   * - `dungeon_stairs_up`: Underground stairwell ascending to `Floor - 1` (or back to the overworld hall from Floor 1).
   * - `dungeon_exit`: Glowing return brazier returning the player straight to the overworld dungeon hall.
   * - `dungeon_waystone`: Checkpoint obelisk inside the overworld hall allowing fast descent to unlocked 10-floor checkpoints.
   * Why: Makes dungeons real, walkable 3D places entered like caves and descended floor-by-floor in real time.
   * Benefits:
   * - Indestructible (`hp: Infinity`) so AoE weapons and giant slams never break stairs or exits.
   */
  dungeon_gate: { name: 'Dungeon descent stairs', solid: 0, hp: Infinity, tool: null, pickR: 0.85, dungeon: true },
  dungeon_stairs_down: { name: 'Stairs down (deeper floor)', solid: 0, hp: Infinity, tool: null, pickR: 0.85, dungeon: true },
  dungeon_stairs_up: { name: 'Stairs up (previous floor)', solid: 0.38, hp: Infinity, tool: null, pickR: 0.85, dungeon: true },
  dungeon_exit: { name: 'Surface return brazier', solid: 0.38, hp: Infinity, tool: null, pickR: 0.8, dungeon: true },
  dungeon_waystone: { name: 'Dungeon checkpoint waystone', solid: 0.42, hp: Infinity, tool: null, pickR: 0.8, dungeon: true },
  /**
   * Walkable Fortress War Banner & Watcher Chronicle Cairn objects for World Story & Mercenary Raids.
   *
   * How: Indestructible (`hp: Infinity`) focal objects placed inside 3D Fortresses (`fortress_banner`)
   * and Watcher Outposts (`watcher_cairn`) so players interact (`F`) to liberate strongholds or
   * record Hesper dispatches.
   * Why: Grounds World Story and Mercenary Fortress Raids in real 3D physical objects.
   * Benefits: Immune to accidental destruction by AoE skills or giant slams.
   */
  fortress_banner: { name: 'Fortress war banner', solid: 0.42, hp: Infinity, tool: null, pickR: 0.85, fortress: true },
  arena_gong: { name: 'Arena gong', solid: 0.45, hp: Infinity, tool: null, pickR: 0.85, colosseum: true },
  watcher_cairn: { name: 'Watcher chronicle cairn', solid: 0.42, hp: Infinity, tool: null, pickR: 0.8, story: true },
  camp_tent: { name: "Hesper's tent", solid: 0.6, hp: Infinity, tool: null, pickR: 0.8 },
  // a seal of the Twelve (see world/twelve.js) and the stones that mark its ground: never broken
  seal_stone: { name: 'Seal stone', solid: 0.6, hp: Infinity, tool: null, pickR: 0.7 },
  standing_stone: { name: 'Standing stone', solid: 0.45, hp: Infinity, tool: null, pickR: 0.5 },
  table: { ...placed('Kitchen table', 0.35), item: 'table' },
  chair: { ...placed('Oak chair', 0.35), item: 'chair' },
  shelf: { ...placed('Bookcase', 0.35), item: 'shelf' },
  cabinet: { ...placed('Pantry cabinet', 0.35), item: 'cabinet' },
  lamp: { ...placed('Amber lamp', 0.35), item: 'lamp' },
  planter: { ...placed('Flower box', 0.35), item: 'planter' },
  gate: { ...placed('Pasture gate', 0), item: 'gate' },
  irrigator: { ...placed('Irrigation cistern', 0.35), item: 'irrigator' },

  tree_oak: tree('Oak tree', [['apple', 0, 2]]),
  tree_orange: tree('Maple tree'),
  tree_red: tree('Red maple'),
  tree_yellow: tree('Golden birch'),
  tree_pink: tree('Blossom tree'),
  tree_purple: tree('Wisteria tree'),
  tree_pine: tree('Pine tree'),
  tree_snowpine: tree('Snowy pine'),
  tree_dead: { name: 'Charred tree', solid: 0.4, squareCollision: true, hp: 3, tool: 'axe', drops: [['wood', 1, 2], ['coal', 1, 1]], regrow: 8, pickR: 0.8 },
  bush: { name: 'Berry bush', solid: 0.3, pick: true, hp: 2, tool: 'axe', drops: [['berries', 2, 3]], becomes: 'bush_bare', regrow: 2, pickR: 0.6 },
  bush_bare: { name: 'Bush (picked)', solid: 0.3, hp: 2, tool: 'axe', pickR: 0.6 },
  flower: { name: 'Flower', pick: true, drops: [['flower', 1, 1]], regrow: 3 },
  tallgrass: { name: 'Tall grass', pick: true, drops: [['fiber', 1, 1], ['seeds', 0, 1], ['turnip_seeds', 1, 1, 0.16], ['pumpkin_seeds', 1, 1, 0.08],
    ['carrot_seeds', 1, 1, 0.1], ['potato_seeds', 1, 1, 0.08], ['corn_seeds', 1, 1, 0.07], ['tomato_seeds', 1, 1, 0.06]], regrow: 3 },
  // a mushroom of the dark: picked by hand, grows back, and glows like a torch (see worldstate.js)
  glowcap: { name: 'Glowcap', solid: 0.2, pick: true, drops: [['glowcap', 1, 2]], regrow: 6, pickR: 0.5 },
  stick: { name: 'Stick', pick: true, drops: [['stick', 1, 1]], regrow: 3 },
  pebble: { name: 'Loose stone', pick: true, drops: [['stone', 1, 1]], regrow: 3 },
  boulder: rock('Boulder', [['stone', 2, 3]]),
  rock_coal: rock('Coal rock', [['coal', 2, 3], ['stone', 1, 1]]),
  rock_copper: rock('Copper rock', [['copper_ore', 2, 3], ['stone', 1, 1]]),
  // high mountains only; needs a copper pickaxe or better
  rock_crystal: { ...rock('Crystal rock', [['crystal', 1, 2], ['stone', 1, 1]]), minPower: 2 },
  lantern: { ...placed('Crystal lantern', 0.22), item: 'lantern' },
  wall_lantern: { ...placed('Wall lantern', 0.3), item: 'lantern' },
  coral_wall: { name: 'Coral wall', block: true, hp: 2, tool: null, pickR: 0.75, item: 'coral_wall' },
  // sea floor
  tube_sponge: { name: 'Violet tube sponge' },
  kelp: { name: 'Kelp', pick: true, drops: [['kelp', 1, 2]], regrow: 3, pickR: 0.5 },
  clam: { name: 'Clam', pick: true, drops: [['clam', 1, 1], ['pearl', 1, 1, 0.3]], regrow: 5 },
  coral: { name: 'Coral', pick: true, drops: [['coral', 1, 1]], regrow: 6, pickR: 0.55 },
  rock_iron: { ...rock('Iron rock', [['iron_ore', 2, 3], ['stone', 1, 1]]), minPower: 2 },
  /**
   * Cave- and dungeon-exclusive Silver and Gold ore rock formations.
   *
   * How: Standard pickaxe-mined ore nodes (`rock_silver` requires copper+ pickaxe, `rock_gold`
   * requires iron/silver+ pickaxe) that drop raw `silver_ore` / `gold_ore` and a little stone.
   * Why: Keeps precious silver and gold ore veins exclusive to caves (`CAVE`/`CHAMBER`) and
   * dungeon delves rather than cluttering overworld surface biomes.
   * Benefits:
   * - Gives caving and dungeon crawling a dedicated, high-value mining loop.
   * - Integrates seamlessly with existing pickaxe `minPower` and smelting recipes.
   */
  rock_silver: { ...rock('Silver ore rock', [['silver_ore', 2, 3], ['stone', 1, 1]]), minPower: 2 },
  rock_gold: { ...rock('Gold ore rock', [['gold_ore', 2, 3], ['stone', 1, 1]]), minPower: 3 },
  // a spire of rock rising from the floor of a cave's chamber: it blocks the way, and breaks into stone
  cave_spire: { name: 'Rock spire', solid: 0.42, hp: 5, tool: 'pickaxe', drops: [['stone', 2, 3]], pickR: 0.6 },
  campfire: { ...placed('Campfire'), item: 'campfire' },
  // the cold hearth of a ruined tower: stone and wood, and a light, bring the tower back (see Game.restoreRuin)
  ruin_hearth: { name: 'Cold hearth', solid: 0.42, pickR: 0.55 },
  workbench: { ...placed('Workbench', 0.46), item: 'workbench' },
  fence: { ...placed('Fence', 0.38), top: MC_FENCE_COLLISION_HEIGHT, hp: 1, item: 'fence' },
  bed: { ...placed('Bed', 0.45), item: 'bed' },
  chest: { ...placed('Chest', 0.43), item: 'chest' },
  // block: fills the whole tile (square collision). A closed door blocks the tile until used.
  wood_wall: { name: 'Wood wall', block: true, hp: 2, tool: null, pickR: 0.75, item: 'wood_wall' },
  stone_wall: { name: 'Stone wall', block: true, hp: 3, tool: null, pickR: 0.75, item: 'stone_wall' },
  timber_wall: { name: 'Timber-framed wall', block: true, hp: 2, tool: null, pickR: 0.75, item: 'timber_wall' },
  timber_wall_jetty: { name: 'Jettied timber wall', block: true, hp: 2, tool: null, pickR: 0.75, item: 'timber_wall' },
  battlement: { name: 'Battlement', block: true, top: 1, hp: 3, tool: null, pickR: 0.75, item: 'battlement' },
  door: { name: 'Door', door: true, top: 2, hp: 2, tool: null, pickR: 0.6, item: 'door' },
  // what you were carrying when you fainted; opens like a chest and vanishes once emptied
  lostbag: { name: 'Your dropped pack', hp: 1, tool: null, pickR: 0.55 },
  soil: { name: 'Soil' },
};

/**
 * Enriches every world object entry with its canonical Minecraft material class, dynamics, and
 * 16px block dimensions.
 *
 * How: Attaches `material` (class key), `dynamics` (frozen `MC_MATERIAL_CLASSES` entry), and
 * `dimensions` (pixel-aligned bounding size) to every object definition in `RAW_OBJECTS`.
 * Why: Allows building placement, skylight transmission, flammability, and render verification to
 * inspect uniform Minecraft material properties directly on `OBJECTS[id]`.
 * Benefits: Zero runtime overhead and 100% backwards compatibility with all existing object fields.
 */
export const OBJECTS = Object.fromEntries(
  Object.entries(RAW_OBJECTS).map(([id, def]) => [
    id,
    {
      ...def,
      material: materialClassKey(id),
      dynamics: materialClassOf(id),
      dimensions: materialDimensionsOf(id),
    },
  ]),
);

// A hoard opened with no room in the inventory keeps what did not fit: the opened chest it became,
// or the hoard itself when it has no opened form. It opens like a chest until emptied.
const OPENED = new Set(Object.values(OBJECTS).map((d) => d.opens).filter(Boolean));
export const keepsLeftovers = (obj) => !!obj?.items && (!!OBJECTS[obj.t]?.hoard || OPENED.has(obj.t));

export const CROP_RIPE = 3;
