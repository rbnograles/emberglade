import { ROOF_COURSES, SPIRES } from '../../world/settlements/castle-roofs.js';
// tool/power: what it harvests. food: hunger restored. place: object id it becomes. stack: max per slot.
import { KEEPERS, carvingId, carvingName } from '../settlements/keepers.js';
import { OUTFIT_LIST } from './outfits.js';
import { ARMOUR_ITEMS } from './armour.js';
import { WEAPON_ITEMS } from './weapons.js';
import { KATANA_ITEMS } from './katanas.js';
import { HOUSE_BLOCKS, SETTLEMENT_FITTINGS } from '../../world/settlements/house-pieces.js';
import { OBJECTS } from '../../world/features/objects.js';
import { BUILDING_BLOCKS, FLOOR_PANELS } from '../../world/terrain/blocks.js';

export const ITEMS = {
  camp_flag: { name: 'Watcher flag', questItem: true, place: 'camp_flag', hint: 'A pennant from Hesper’s camp. RMB: plant it. F: take it back' },
  fortress_banner: { name: 'Fortress war banner', questItem: true, place: 'fortress_banner', hint: 'A standard taken from a liberated fortress. RMB: plant it. F: take it back' },
  dewhaven_totem: { name: 'Dewhaven ward totem', questItem: true, stack: 5, place: 'dewhaven_totem', hint: 'A ward totem won from Dewhaven raiders. Carry it to the marked ward pedestal and press F or RMB to place and light it.' },
  ...Object.fromEntries(Object.entries(BUILDING_BLOCKS).map(([id, { name }]) => [
    id, { name, lay: true, buildingBlock: true, hint: 'RMB: place against a block face' },
  ])),
  ...Object.fromEntries(Object.entries(FLOOR_PANELS).map(([id, [, name]]) => [id, { name, floor: true }])),
  glass_block: { name: 'Glass block', place: 'glass_block', hint: 'RMB: place clear glass' },
  glass_pane: { name: 'Glass pane', place: 'glass_pane', hint: 'RMB: place. T: rotate' },
  ...Object.fromEntries(Object.entries(HOUSE_BLOCKS).map(([id, { name }]) => [id, { name, place: id }])),
  ...Object.fromEntries(Object.keys(SETTLEMENT_FITTINGS).map(id => [id, { name: OBJECTS[id].name, place: id }])),
  snow_floor: { name: 'Rime slab', floor: true },
  ...ARMOUR_ITEMS, // arm and leg pieces for every family, and the guild's rank sets
  ...WEAPON_ITEMS, // expanded melee, ranged, magic, and story/quest-unlocked weapons
  ...KATANA_ITEMS, // the three lightning katanas (katanas.js)
  ...Object.fromEntries(KEEPERS.map(k => [carvingId(k), { name: carvingName(k), place: carvingId(k), hint: 'RMB: place your keeper carving' }])),
  ...Object.fromEntries(OUTFIT_LIST.map((outfit) => [outfit.id, {
    name: outfit.name, outfit: outfit.id, stat: outfit.stat, outfitValue: outfit.value,
    rarity: outfit.rarity, stack: 1, color: outfit.primary,
    ...(outfit.effects ? { effects: outfit.effects, effectText: outfit.effectText } : {}),
    ...(outfit.questUnlock ? { questUnlock: outfit.questUnlock } : {}),
    hint: `RMB: wear (+${outfit.value} ${outfit.stat}${outfit.effectText ? '; ' + outfit.effectText : ''}). Crafting permanently unlocks its appearance.`,
  }])),
  ...Object.fromEntries(ROOF_COURSES.map(({ id, name, shape }) => [id, {
    name, roof: true, turnRoof: shape !== 'peak',
    hint: 'Build inward from eave to middle to upper. Slopes form rows, corners turn them, ridges and peaks finish the centre.',
  }])),
  stone_arch: { name: 'Dressed stone arch', place: 'stone_arch', hint: 'Walk through the arch or build a floor across its crown' },
  stone_pier: { name: 'Stone pier', place: 'stone_pier', hint: 'Stack piers to support galleries and bridges' },
  slit_window: { name: 'Arrow loop', place: 'slit_window', hint: 'A narrow opening in a solid tower wall' },
  chart_table: { name: 'Chart table', place: 'chart_table', hint: 'Survey the route to the nearest other settlement' },
  roof: { name: 'Shingle roof', roof: true, hint: 'RMB: cover tile. Hold a roof and click to lift it' },
  slate_roof: { name: 'Slate roof', roof: true, hint: 'RMB: cover tile. Hold a roof and click to lift it' },
  tile_roof: { name: 'Clay tile roof', roof: true, hint: 'RMB: cover tile. Hold a roof and click to lift it' },
  brick_floor: { name: 'Brick floor', floor: true },
  trail_cart: { name: 'Trail buggy', vehicle: 'trail_cart', stack: 1, hint: 'RMB on land: park. F: board' },
  turnip: { name: 'Turnip', food: 3, water: 1 },
  pumpkin: { name: 'Pumpkin', food: 5, water: 2 },
  turnip_seeds: { name: 'Turnip seeds', plant: 'turnip', hint: 'Plant on soil. Two watered mornings to harvest' },
  pumpkin_seeds: { name: 'Pumpkin seeds', plant: 'pumpkin', hint: 'Plant on soil. Five watered mornings to harvest' },
  carrot: { name: 'Carrot', food: 2, water: 0.5, hint: 'C or right click: eat. Goes into a stew' },
  potato: { name: 'Potato', food: 2, hint: 'C: eat (far better baked at a campfire)' },
  corn: { name: 'Corn', food: 3, hint: 'C: eat (better roasted at a campfire)' },
  tomato: { name: 'Tomato', food: 2, water: 1, hint: 'C or right click: eat. Goes into a stew' },
  carrot_seeds: { name: 'Carrot seeds', plant: 'carrot', hint: 'Plant on soil. Three watered mornings to harvest' },
  potato_seeds: { name: 'Seed potatoes', plant: 'potato', hint: 'Plant on soil. Three watered mornings to harvest' },
  corn_seeds: { name: 'Corn seeds', plant: 'corn', hint: 'Plant on soil. Four watered mornings to harvest' },
  tomato_seeds: { name: 'Tomato seeds', plant: 'tomato', hint: 'Plant on soil. Four watered mornings to harvest' },
  glowcap: { name: 'Glowcap', food: 2, hint: 'C or right click: eat. A mushroom that glows in the dark' },
  roasted_glowcap: { name: 'Roasted glowcap', food: 5, hint: 'C or right click: eat' },
  roasted_corn: { name: 'Roasted corn', food: 6, hint: 'C or right click: eat' },
  baked_potato: { name: 'Baked potato', food: 6, hint: 'C or right click: eat' },
  vegetable_stew: { name: 'Vegetable stew', food: 9, water: 2, hint: 'C or right click: eat. Fills you and wets the throat' },
  // A vehicle is built where it will stand: its frame goes down first (frame: true), then each part
  // is fitted to it in turn (see VEHICLES in game.js).
  chassis: { name: 'Buggy chassis', vehicle: 'trail_cart', frame: true, stack: 1, hint: 'RMB on land: set it down, then fit the parts with F' },
  hull: { name: 'Planked hull', vehicle: 'boat', frame: true, stack: 1, hint: 'RMB on water: float it, then fit the parts with F' },
  pressure_hull: { name: 'Pressure hull', vehicle: 'submarine', frame: true, stack: 1, hint: 'RMB on deep water: float it, then fit the parts with F' },
  bike_frame: { name: 'Motorbike frame', vehicle: 'motorbike', frame: true, stack: 1, hint: 'RMB on land: stand it up, then fit the parts with F' },
  car_frame: { name: 'Car chassis', vehicle: 'car', frame: true, stack: 1, hint: 'RMB on land: set it down, then fit the parts with F' },
  tractor_frame: { name: 'Tractor frame', vehicle: 'tractor', frame: true, stack: 1, hint: 'RMB on land: set it down, then fit the parts with F' },
  tank_hull: { name: 'Tank hull', vehicle: 'tank', frame: true, stack: 1, hint: 'RMB on land: set it down, then fit the parts with F' },
  airframe: { name: 'Airframe', vehicle: 'plane', frame: true, stack: 1, hint: 'RMB on a wide, clear field: set it down, then fit the parts with F' },
  plane: { name: 'Light aircraft', vehicle: 'plane', stack: 1, hint: 'RMB on a wide, clear field: park. F: get in. Space climbs, Shift sinks, F lands' },
  landing_gear: { name: 'Landing gear', stack: 1, hint: 'Three wheels on sprung legs for an aircraft' },
  wing: { name: 'Wing', stack: 1, hint: 'Spars and stretched canvas. An aircraft needs two' },
  flight_controls: { name: 'Flight controls', hint: 'A yoke, pedals and the cables that work the tail' },
  fuel_tank: { name: 'Fuel tank', stack: 1, hint: 'Holds the fuel in the wings of an aircraft' },
  motorbike: { name: 'Motorbike', vehicle: 'motorbike', stack: 1, hint: 'RMB on land: park. F: ride. The fastest thing on wheels' },
  car: { name: 'Motor car', vehicle: 'car', stack: 1, hint: 'RMB on land: park. F: drive' },
  tractor: { name: 'Tractor', vehicle: 'tractor', stack: 1, hint: 'RMB on land: park. F: drive. Slow, but it climbs ledges a car cannot' },
  tank: { name: 'Tank', vehicle: 'tank', stack: 1, hint: 'RMB on land: park. F: get in. Crushes trees, grinds its way up mountains, and a click fires its cannon. Its armor takes most of a blow' },
  cutter_hull: { name: 'Cutter hull', vehicle: 'cutter', frame: true, stack: 1, hint: 'RMB on water: float it, then fit the parts with F' },
  galleon_hull: { name: 'Galleon hull', vehicle: 'galleon', frame: true, stack: 1, hint: 'RMB on water: float it, then fit the parts with F' },
  cutter: { name: 'Cutter', vehicle: 'cutter', stack: 1, hint: 'RMB on water: launch. F next to it: get on. Holds twelve crates' },
  galleon: { name: 'Galleon', vehicle: 'galleon', stack: 1, hint: 'RMB on water: launch. F next to it: get on. Two cannons, and holds twenty-four crates' },
  jetski_hull: { name: 'Jet ski hull', vehicle: 'jetski', frame: true, stack: 1, hint: 'RMB on water: float it, then fit the parts with F' },
  jetski: { name: 'Jet ski', vehicle: 'jetski', stack: 1, hint: 'RMB on water: launch. F: ride. The fastest thing on the water' },
  heli_frame: { name: 'Helicopter frame', vehicle: 'helicopter', frame: true, stack: 1, hint: 'RMB on clear ground: set it down, then fit the parts with F' },
  helicopter: { name: 'Helicopter', vehicle: 'helicopter', stack: 1, hint: 'RMB on clear ground: park. F: get in. Space lifts off and climbs, Shift sinks, F lands. Needs far less room than an aircraft' },
  // the wooden ones: no metal, no fuel
  rowboat_hull: { name: 'Rowboat hull', vehicle: 'rowboat', frame: true, stack: 1, hint: 'RMB on water: float it, then fit two oars with F' },
  rowboat: { name: 'Rowboat', vehicle: 'rowboat', stack: 1, hint: 'RMB on water: launch. F next to it: get in. Rowed, so it needs no fuel' },
  bicycle_frame: { name: 'Wooden bicycle frame', vehicle: 'bicycle', frame: true, stack: 1, hint: 'RMB on land: stand it up, then fit two wooden wheels with F' },
  bicycle: { name: 'Wooden bicycle', vehicle: 'bicycle', stack: 1, hint: 'RMB on land: park. F: ride. Pedalled, so it needs no fuel' },
  wood_car_frame: { name: 'Wooden car frame', vehicle: 'wood_car', frame: true, stack: 1, hint: 'RMB on land: set it down, then fit four wooden wheels with F' },
  wood_car: { name: 'Wooden car', vehicle: 'wood_car', stack: 1, hint: 'RMB on land: park. F: drive. Pedalled, so it needs no fuel' },
  wooden_wheel: { name: 'Wooden wheel', hint: 'A bicycle takes two, a wooden car four' },
  rotor: { name: 'Rotor', stack: 1, hint: 'Four long blades on a hub: what lifts a helicopter' },
  landing_skids: { name: 'Landing skids', stack: 1, hint: 'Two runners on struts for a helicopter to stand on' },
  // what keeps a vehicle going: fuel for anything with an engine, and a kit to mend what gets broken
  empty_canister: { name: 'Empty canister', hint: 'Fill it with three coal at a campfire' },
  fuel_canister: { name: 'Fuel canister', hint: 'Hold it beside a vehicle and press F: a quarter of a tank' },
  repair_kit: { name: 'Repair kit', hint: 'Hold it beside a damaged vehicle and press F: mends a quarter of it' },
  handlebars: { name: 'Handlebars', hint: 'Steers a motorbike' },
  car_body: { name: 'Coachwork', stack: 1, hint: 'Painted panels, wings and a windscreen for a motor car' },
  big_wheel: { name: 'Tractor wheel', hint: 'The tall rear wheels of a tractor. It needs two' },
  tracks: { name: 'Caterpillar track', stack: 1, hint: 'A tank runs on two' },
  armor_plate: { name: 'Armor plate', hint: 'A tank is clad in four' },
  turret: { name: 'Turret', stack: 1, hint: 'Sits on top of a tank' },
  cannon: { name: 'Cannon', stack: 1, hint: 'The gun of a tank, or a galleon' },
  saddle: { name: 'Saddle', stack: 1, hint: 'Use it on a tame horse, camel, unicorn or pegasus to make a mount of it' },
  horse_armor: { name: 'Horse armor', stack: 1, hint: 'Hold it beside a saddled horse or war horse and press F: it takes more of every blow for its rider' },
  treasure_map: { name: 'Treasure map', map: true, stack: 8, color: 0xd9c27a, hint: 'RMB: find the nearest buried treasure. The world map opens on it, and a gold beam marks it' },
  parcel: { name: 'Sealed parcel', stack: 1, hint: 'A villager\'s parcel for another settlement. Speak to anyone who lives there' },
  wheel: { name: 'Spoked wheel', hint: 'Two on an iron bar make a wheeled axle' },
  axle: { name: 'Wheeled axle', hint: 'A buggy runs on two' },
  engine: { name: 'Steam engine', stack: 1, hint: 'Drives anything with a motor, from a buggy to an aircraft' },
  steering_wheel: { name: 'Steering wheel', hint: 'Steers a buggy' },
  seat: { name: 'Leather seat', hint: 'Somewhere to sit in a buggy or a boat' },
  sail: { name: 'Mast and sail', stack: 1, hint: 'Catches the wind for a boat' },
  rudder: { name: 'Rudder and tiller', hint: 'Steers a boat or a submarine' },
  oar: { name: 'Oar', hint: 'A boat carries two' },
  ballast_tank: { name: 'Ballast tank', hint: 'Lets a submarine sink and rise. It needs two' },
  viewport: { name: 'Crystal viewport', hint: 'A window for a submarine' },
  propeller: { name: 'Propeller', hint: 'Drives a submarine, a jet ski or an aircraft, and steadies a helicopter\'s tail' },
battlement: { name: 'Battlement', place: 'battlement', hint: 'RMB: place. A toothed parapet for the top of a wall' },
  ...Object.fromEntries(SPIRES.map(({ id, colour, radius }) => [id, {
    name: ['', 'Great ', 'Grand '][radius - 1] + { '': 'slate', _red: 'tiled', _teal: 'verdigris' }[colour] + ' spire', roof: true,
    hint: `RMB: cap a tower ${radius * 2 + 1} tiles across. It covers the tiles around it too`,
  }])),
  ...Object.fromEntries(['n0', 'n1', 'n2', 's0', 's1', 's2'].map((k) => ['pitch_' + k, { name: 'Slate roof slope', roof: true, hint: 'RMB: cover tile. One course of a tall pitched roof' }])),
  pitch_ridge: { name: 'Slate roof ridge', roof: true, hint: 'RMB: cover tile. The top of a tall pitched roof' },
  stairs: { name: 'Timber stairs', place: 'stairs', hint: 'RMB: place. They climb the way you face, up one storey' },
  stone_stairs: { name: 'Stone stairs', place: 'stone_stairs', hint: 'RMB: place. They climb the way you face, up one storey' },
  brick_stairs: { name: 'Brick stairs', place: 'brick_stairs', hint: 'RMB: place. They climb the way you face, up one storey' },
  window: { name: 'Lattice window', place: 'window', hint: 'RMB: place' },
  brick_wall: { name: 'Brick wall', place: 'brick_wall', hint: 'RMB: place' },
  table: { name: 'Kitchen table', place: 'table', hint: 'RMB: place' },
  chair: { name: 'Oak chair', place: 'chair', hint: 'RMB: place' },
  shelf: { name: 'Bookcase', place: 'shelf', hint: 'RMB: place' },
  cabinet: { name: 'Pantry cabinet', place: 'cabinet', hint: 'Interact to open storage' },
  lamp: { name: 'Amber lamp', place: 'lamp', hint: 'RMB: place' },
  planter: { name: 'Flower box', place: 'planter', hint: 'RMB: place' },
  hay_bale: { name: 'Hay bale', place: 'hay_bale', hint: 'RMB: stack a golden Minecraft hay bale' },
  gate: { name: 'Pasture gate', place: 'gate', hint: 'Interact to open or close' },
  irrigator: { name: 'Irrigation cistern', place: 'irrigator', hint: 'Waters the four adjoining crop tiles each morning' },

  shovel: { name: 'Shovel', tool: 'shovel', power: 1, uses: 150, stack: 1, hint: 'LMB: dig earth and turf in a single blow' },
  dirt: { name: 'Dirt', lay: true, hint: 'RMB: lay a block of earth' },
  stick: { name: 'Stick' },
  stone: { name: 'Stone', lay: true, hint: 'RMB: lay a block of stone' },
  stone_slab: { name: 'Stone Slab', lay: true, hint: 'RMB: lay a half-height stone slab' },
  wood: { name: 'Wood' },
  fiber: { name: 'Fiber' },
  seeds: { name: 'Wheat seeds', plant: 'wheat', hint: 'Plant on soil. Three watered mornings to harvest' },
  wheat: { name: 'Wheat', hint: 'Lead farm animals with wheat. Feed a pair in a closed pen to breed.' },
  egg: { name: 'Farm egg', food: 2, hint: 'Cook at a campfire for a filling meal' },
  omelet: { name: 'Skillet omelet', food: 7 },
  fleece: { name: 'Wool', hint: 'From rams. Spin into fiber by hand, or use in warm gear' },
  coin: { name: 'Glade coin', stack: 99, hint: 'Currency. Kept in your purse, it takes no bag space' },
  feather: { name: 'Feather', hint: 'From hens and grouse. Balances a tool so it swings faster' },
  bone: { name: 'Bone', hint: 'From larger animals. Used in enhancements' },
  leather: { name: 'Leather', hint: 'Hide cured at a campfire. For armor and grips' },
  leather_cap: { name: 'Leather cap', armor: 'head', stat: 'agility', tier: 2, def: 1, uses: 240, color: 0x8a5a34, stack: 1, hint: 'RMB: wear' },
  leather_tunic: { name: 'Leather tunic', armor: 'body', stat: 'vitality', tier: 2, def: 2, uses: 240, color: 0x8a5a34, stack: 1, hint: 'RMB: wear' },
  leather_boots: { name: 'Leather boots', armor: 'feet', stat: 'agility', tier: 2, def: 1, uses: 240, color: 0x8a5a34, stack: 1, hint: 'RMB: wear' },
  // what creatures leave behind, for enhancing tools and weapons
  gloom_shard: { name: 'Gloom shard', hint: 'From gloomlings. Three make a blade that heals its wielder' },
  brute_tusk: { name: 'Brute tusk', hint: 'From brutes. Adds weight to a weapon' },
  venom_sac: { name: 'Venom sac', hint: 'From spitters. Poisons a blade' },
  golem_core: { name: 'Golem core', hint: 'Rare, from golems. Makes a tool wear out half as fast' },
  snapper_fang: { name: 'Snapper fang', hint: 'From snappers. Sharpens a blade' },
  rimeglass: { name: 'Rimeglass', hint: 'From the Frozen Wastes. Weave into an insulated pack.' },
  emberglass: { name: 'Emberglass', hint: 'From the Ashlands and the Volcano. Forge into an ember pike.' },
  mythic_relic: { name: 'Mythic relic', hint: 'Dropped by Mythical quests (Guild Mythical contracts and great Mythical hunts). Required to craft the Infinite bag.' },
  /**
   * Specialty weaving & enchantment materials dropped by creatures, chests, Keepers, Guild quests, and Dungeons.
   *
   * How: Eight material items spanning early Moonwoven Silk through Sunweave Bolts, elemental essences
   * (`tide_pearl`, `ember_heart`, `frost_heart`, `gale_feather`), Runed Vellum, and Starlight Thread.
   * Why: Makes high-tier clothing and enchantments genuinely earned through exploration, crafting chains,
   * monster hunting, and quest clears rather than trivial fiber recipes.
   * Benefits:
   * - Connects Tailoring, Harbourmaster runs, Keepers, Guild boards, and Dungeons to clothing & enchanting.
   */
  silk_thread: { name: 'Moonwoven silk', hint: 'Spun from moths, spiders, and banshees, or earned from Tailor jobs. Woven into fine clothing and Runed Vellum' },
  sunweave_cloth: { name: 'Sunweave bolt', hint: 'Fine cloth woven from Moonwoven silk, fiber, and gold at a workbench. Needed for Rare and higher clothing' },
  tide_pearl: { name: 'Tideheart essence', hint: 'Luminous sea-core from deep-water beasts, sunken chests, and Harbourmaster cargo runs. Powers Water Walking' },
  ember_heart: { name: 'Cinder core', hint: 'Molten core from volcanic beasts and restored hearths. Powers Fire Walking and heat-warding enchantments' },
  frost_heart: { name: 'Permafrost core', hint: 'Crystalline heart from frost creatures and frozen wastes. Powers cold wards and chilling enchantments' },
  gale_feather: { name: 'Tempest plume', hint: 'Charged wing-feather from stormcrows, rocs, and sky beasts. Powers windstep and soaring clothing' },
  rune_vellum: { name: 'Runed vellum', hint: 'Inscribed enchantment scroll crafted at a workbench or won from Guild and Tailor work. Required for advanced enchantments' },
  astral_thread: { name: 'Starlight thread', hint: 'Rare astral filament won by clearing Dungeons, Guild Rank B+ contracts, Great Hunts, and the Twelve' },
  rime_pack: { name: 'Rimeglass pack', armor: 'back', bag: 18, warm: 1, color: 0x90d4e8, stack: 1, hint: 'Wear for warmth and 18 storage slots' },
  rime_pickaxe: { name: 'Rimeglass pickaxe', tool: 'pickaxe', power: 4, uses: 1200, stack: 1, hint: 'LMB: mine rocks. The hardest pick there is' },
  ember_axe: { name: 'Emberglass axe', tool: 'axe', power: 4, uses: 1200, stack: 1, hint: 'LMB: chop trees. Fells one in a couple of blows' },
  ember_pike: { name: 'Ember pike', weapon: 9, uses: 550, stack: 1, hint: 'Attack with a forged emberglass tip' },
  // Ranged weapons (see archery.js). ranged.damage: a fully drawn shot, before the arrow adds its
  // own; speed: tiles a second at full draw; draw: seconds to draw a bow fully; reload: seconds the
  // crossbow takes between shots. Each shot wears it by one use.
  hunting_bow: { name: 'Hunting bow', ranged: { damage: 4, speed: 20, draw: 0.8 }, uses: 150, stack: 1, hint: 'Hold LMB to draw, let go to shoot. Needs arrows' },
  longbow: { name: 'Longbow', ranged: { damage: 7, speed: 28, draw: 1.1 }, uses: 400, stack: 1, hint: 'Hold LMB to draw, let go to shoot. Slower to draw, hits harder and further' },
  crossbow: { name: 'Crossbow', ranged: { damage: 11, speed: 34, reload: 1.3 }, uses: 800, stack: 1, hint: 'LMB: shoot. It reloads itself between shots. Needs arrows' },
  // great: what a shot is multiplied by against a Legendary, Mythical or Absolute creature
  arbalest: { name: 'Siege arbalest', ranged: { damage: 26, speed: 42, reload: 2.0, great: 2 }, uses: 1000, stack: 1, hint: 'LMB: a heavy bolt that hits great creatures twice as hard. Slow to reload. Needs arrows' },
  // Long-range magic weapons (cast with LMB using mana; scale with Spirit and skill power).
  arcane_staff: { name: 'Arcane staff', magic: { damage: 11, mana: 4, cd: 0.42, speed: 34, range: 38, pierce: true, look: 'arcane' }, uses: 400, stack: 1, hint: 'LMB: cast a piercing arcane lance at long range (4 mana)' },
  frost_scepter: { name: 'Frost scepter', magic: { damage: 15, mana: 6, cd: 0.46, speed: 34, range: 38, radius: 2.5, slow: 3.5, look: 'frost' }, uses: 650, stack: 1, hint: 'LMB: launch a glacial crystal lance that shatters and chills enemies in an area (6 mana)' },
  storm_staff: { name: 'Stormcaller staff', magic: { damage: 20, mana: 7, cd: 0.5, speed: 44, range: 44, chain: 3, leap: 6, stun: 0.45, storm: { radius: 4.8, time: 3.0, every: 0.4, powerMul: 0.65, stun: 0.55 }, look: 'lightning' }, uses: 900, stack: 1, hint: 'LMB: hurl a crackling thunder lance that chains lightning and summons a raging storm over targets (7 mana)' },
  ember_staff: { name: 'Emberglass staff', magic: { damage: 18, mana: 6, cd: 0.48, speed: 30, range: 40, radius: 3.0, burn: 4.5, look: 'fire' }, uses: 700, stack: 1, hint: 'LMB: launch a blazing volcanic orb that explodes and burns foes (6 mana)' },
  void_staff: { name: 'Void staff', magic: { damage: 22, mana: 7, cd: 0.42, speed: 38, range: 46, pierce: true, look: 'void' }, uses: 950, stack: 1, hint: 'LMB: fire a piercing obsidian void lance at extreme range (7 mana)' },
  earthshaker_staff: { name: 'Earthshaker staff', magic: { damage: 26, mana: 7, cd: 0.52, speed: 32, range: 46, radius: 3.5, stun: 1.0, great: 1.4, look: 'quake' }, uses: 1800, stack: 1, hint: 'LMB: hurl a spinning seismic boulder that shatters in a stunning earth shockwave (7 mana)' },
  verdant_staff: { name: 'Verdant gale staff', magic: { damage: 22, mana: 5, cd: 0.34, speed: 46, range: 50, pierce: true, slow: 3, edge: 'venom', great: 1.35, look: 'nature' }, uses: 1500, stack: 1, hint: 'LMB: loose a whirling emerald gale-thorn spear that slows and poisons foes (5 mana)' },
  nebula_staff: { name: 'Nebula Horizon staff', magic: { damage: 36, mana: 6, cd: 0.34, speed: 48, range: 56, radius: 2.4, pierce: true, slow: 3, stun: 0.5, great: 1.5, look: 'space' }, uses: 3400, stack: 1, hint: 'Space staff. LMB: fire a piercing cosmic nebula lance that warps and bursts through foes (6 mana)' },
  cosmos_staff: { name: 'Astral Rift staff', magic: { damage: 46, mana: 8, cd: 0.36, speed: 48, range: 60, radius: 4.0, pull: true, chain: 3, leap: 7, great: 1.8, look: 'space' }, uses: 6500, relic: true, stack: 1, hint: 'Space relic staff. LMB: launch a star-rift orb that pulls foes inward and chains cosmic arcs (8 mana)' },
  blackhole_staff: { name: 'Singularity Blackhole staff', magic: { damage: 56, mana: 11, cd: 0.85, speed: 44, range: 58, radius: 5.2, blackhole: true, time: 3.2, every: 0.35, pull: true, devour: true, stun: 0.8, great: 2.1, look: 'blackhole' }, uses: 8500, relic: true, stack: 1, hint: 'Space relic staff. LMB: fire a Singularity that blooms into a blazing Black Hole, pulling enemies in, devouring surroundings, and crushing foes (11 mana)' },
  // Made for the great creatures. great: as for the arbalest; fall: the blow comes down from the sky
  // on the spot aimed at, `delay` seconds later, instead of flying there.
  giantbane_staff: { name: 'Giantbane staff', magic: { damage: 22, mana: 8, cd: 0.55, speed: 44, range: 58, pierce: true, great: 2.5, stun: 0.6, look: 'giantbane' }, uses: 1100, stack: 1, hint: 'LMB: a radiant piercing titan-lance that hits great creatures 2.5 times as hard, from very far off (8 mana)' },
  meteor_rod: { name: 'Meteor rod', magic: { damage: 38, mana: 14, cd: 1.25, range: 52, radius: 4.0, burn: 5, great: 1.8, fall: true, delay: 0.65, look: 'meteor' }, uses: 800, stack: 1, hint: 'LMB: call a blazing meteor down onto the cursor. Bursts 4 tiles across, burns, and hits great creatures 1.8x (14 mana)' },
  // Craftable OP Relic Tools (multi-tile AoE harvesting/mining/chopping with massive durability)
  vein_breaker: { name: 'Vein-Breaker pickaxe', tool: 'pickaxe', power: 12, aoe: 2, uses: 8000, relic: true, stack: 1, hint: 'Relic tool. LMB: shatters target rock and nearby ore veins within 2 tiles in a single blow' },
  world_feller: { name: 'World-Feller axe', tool: 'axe', power: 12, aoe: 2, uses: 8000, relic: true, stack: 1, hint: 'Relic tool. LMB: fells target tree and sweeps surrounding trees and brush within 2 tiles' },
  harvest_scythe: { name: 'Harvester scythe', tool: 'hoe', weapon: 22, cleave: 0.6, aoe: 1, uses: 6000, relic: true, stack: 1, hint: 'Relic tool & blade. LMB: tills, harvests crops, or gathers plants in a 3x3 sweep, and cleaves foes' },
  // Craftable Mythic Apex Weapons (forged from deep alloys & boss drops, rivaling Guild S–EX weapons)
  dawnbreaker_blade: { name: 'Dawnbreaker greatsword', weapon: 44, great: 1.75, cleave: 0.5, uses: 7500, relic: true, stack: 1, stance: 'great', hint: 'Mythic weapon. Unleashes solar blade arcs that cleave nearby foes and deal 1.75x melee damage to great creatures' },
  astral_weaver_staff: { name: 'Astral Weaver staff', magic: { damage: 54, mana: 7, cd: 0.32, speed: 52, range: 64, radius: 4.0, chain: 4, leap: 9, great: 1.9, look: 'stars' }, uses: 7500, relic: true, stack: 1, hint: 'Mythic staff. LMB: explosive chaining star-lance dealing 1.9x power to great creatures (7 mana)' },
  starfall_bow: { name: 'Starfall longbow', ranged: { damage: 48, speed: 48, draw: 0.52, great: 2.2 }, uses: 7500, relic: true, stack: 1, hint: 'Mythic bow. Rapid-draw starlight arrows dealing 2.2x damage to great creatures' },
  titan_crusher: { name: 'Titan-Crusher warhammer', weapon: 64, great: 2.4, stun: 1.3, cleave: 0.55, uses: 10000, relic: true, stack: 1, hint: 'Apex craftable weapon. Seismic shockwave slams that stun foes for 1.3s, cleave, and deal 2.4x to great creatures' },
  // Exclusive Adventurers' Guild rank reward weapons & staves (non-craftable)
  b_greatsword: { name: 'Knight\'s claymore', weapon: 14, cleave: 0.3, uses: 1100, stack: 1, hint: 'Exclusive Rank B Guild reward' },
  a_runeblade: { name: 'Runeblade', weapon: 18, cleave: 0.35, uses: 1500, stack: 1, stance: 'low', hint: 'Exclusive Rank A Guild reward' },
  a_aether_staff: { name: 'Aether staff', magic: { damage: 22, mana: 6, cd: 0.42, speed: 38, range: 44, pierce: true, look: 'arcane' }, uses: 1400, stack: 1, hint: 'Exclusive Rank A Guild reward. LMB: piercing aether lance (6 mana)' },
  s_halberd: { name: 'Vanguard\'s halberd', weapon: 24, cleave: 0.4, great: 1.25, uses: 2400, stack: 1, hint: 'Exclusive Rank S Guild reward' },
  s_solar_staff: { name: 'Solar staff', magic: { damage: 30, mana: 8, cd: 0.42, speed: 40, range: 50, radius: 3.6, burn: 5, great: 1.4, look: 'solar' }, uses: 2400, stack: 1, hint: 'Exclusive Rank S Guild reward. LMB: blazing solar flare orb that detonates in a sun corona (8 mana)' },
  ss_glaive: { name: 'Tempest glaive', weapon: 32, cleave: 0.45, great: 1.4, uses: 3600, stack: 1, hint: 'Exclusive Rank SS Guild reward' },
  ss_astral_staff: { name: 'Astral staff', magic: { damage: 38, mana: 9, cd: 0.38, speed: 46, range: 56, chain: 3, leap: 8, great: 1.6, look: 'lightning' }, uses: 3600, stack: 1, hint: 'Exclusive Rank SS Guild reward. LMB: astral chain lightning lance (9 mana)' },
  sss_greatsword: { name: 'Abyssal greatsword', weapon: 42, cleave: 0.5, stun: 0.6, great: 1.7, uses: 5500, stack: 1, hint: 'Exclusive Rank SSS Guild reward' },
  sss_celestial_staff: { name: 'Celestial staff', magic: { damage: 48, mana: 10, cd: 0.34, speed: 50, range: 62, radius: 4.0, chain: 4, leap: 9, great: 1.9, look: 'stars' }, uses: 5500, stack: 1, hint: 'Exclusive Rank SSS Guild reward. LMB: celestial starburst & starlight chain (10 mana)' },
  ex_blade: { name: 'Sovereign\'s blade', weapon: 58, cleave: 0.6, stun: 1.0, great: 2.2, uses: 9000, stack: 1, stance: 'great', hint: 'Exclusive Rank EX Guild reward. Unleashes royal sovereign slash waves' },
  ex_staff: { name: 'Sovereign\'s staff', magic: { damage: 68, mana: 10, cd: 0.3, speed: 56, range: 70, radius: 4.6, pierce: true, chain: 5, leap: 11, great: 2.2, look: 'decree' }, uses: 9000, stack: 1, hint: 'Exclusive Rank EX Guild reward. LMB: piercing sovereign decree nova with chaining light pillars (10 mana)' },
  /**
   * Dungeon-exclusive weapons awarded only for clearing multi-floor dungeons (Tiers I–VI, 10–100 floors).
   *
   * How: Non-craftable melee, ranged, and magic weapons tagged with `dungeonExclusive: true` and
   * `dungeonTier: 1..6`, scaling smoothly from Tier I (10–25F Iron Delve) up to Tier VI (80–100F Sovereign Spire).
   * Why: Gives players high-impact, unique chase weapons that cannot be crafted on a workbench and
   * reward conquering deeper, higher-tier dungeons.
   * Benefits:
   * - Supports all three combat styles (melee with cleave/stun/great, ranged bows/crossbows, and magic staves).
   * - Integrates natively with `melee.js`, `archery.js`, `game.js` magic casting, and voxel icon rendering.
   */
  delver_fang: { name: 'Delver\'s fang', weapon: 11, uses: 900, stack: 1, stance: 'low', dungeonExclusive: true, dungeonTier: 1, hint: 'Dungeon-exclusive Tier I weapon. Forged in the depths of an Iron Delve' },
  crypt_wand: { name: 'Cryptfire wand', magic: { damage: 15, mana: 4, cd: 0.38, speed: 36, range: 38, burn: 3.5, look: 'fire' }, uses: 750, stack: 1, dungeonExclusive: true, dungeonTier: 1, hint: 'Dungeon-exclusive Tier I weapon. LMB: searing cryptfire bolt (4 mana)' },
  silver_reaver: { name: 'Silvermane reaver', weapon: 16, cleave: 0.35, uses: 1400, stack: 1, dungeonExclusive: true, dungeonTier: 2, hint: 'Dungeon-exclusive Tier II weapon. Cleaves nearby foes in a silver arc' },
  moonvault_bow: { name: 'Moonvault recurve', ranged: { damage: 18, speed: 36, draw: 0.68 }, uses: 1200, stack: 1, dungeonExclusive: true, dungeonTier: 2, hint: 'Dungeon-exclusive Tier II bow. Fast-draw silvered recurve from a Silver Crypt' },
  gilded_executioner: { name: 'Gilded executioner', weapon: 24, cleave: 0.4, great: 1.35, uses: 2200, stack: 1, dungeonExclusive: true, dungeonTier: 3, hint: 'Dungeon-exclusive Tier III weapon. Cleaves foes and deals 1.35x to great creatures' },
  aurelia_scepter: { name: 'Scepter of Ambrel', magic: { damage: 28, mana: 6, cd: 0.4, speed: 42, range: 48, chain: 3, leap: 7, great: 1.35, look: 'lightning' }, uses: 2000, stack: 1, dungeonExclusive: true, dungeonTier: 3, hint: 'Dungeon-exclusive Tier III weapon. LMB: gilded arc lightning lance (6 mana)' },
  obsidian_cleaver: { name: 'Obsidian cleaver', weapon: 34, cleave: 0.45, stun: 0.7, great: 1.5, uses: 3600, stack: 1, dungeonExclusive: true, dungeonTier: 4, hint: 'Dungeon-exclusive Tier IV weapon. Stuns foes for 0.7s, cleaves, and deals 1.5x to great creatures' },
  dreadvault_crossbow: { name: 'Dreadvault arbalest', ranged: { damage: 36, speed: 44, reload: 1.35, great: 1.9 }, uses: 3200, stack: 1, dungeonExclusive: true, dungeonTier: 4, hint: 'Dungeon-exclusive Tier IV crossbow. Heavy vault-bolts dealing 1.9x to great creatures' },
  abyss_reaper: { name: 'Abyssal reaper', weapon: 48, cleave: 0.55, great: 1.9, uses: 6000, stack: 1, dungeonExclusive: true, dungeonTier: 5, hint: 'Dungeon-exclusive Tier V weapon. Wide abyssal cleave dealing 1.9x to great creatures' },
  voidheart_grimoire: { name: 'Voidheart conduit', magic: { damage: 50, mana: 8, cd: 0.34, speed: 50, range: 60, radius: 3.8, pierce: true, slow: 3.5, great: 1.8, look: 'void' }, uses: 6000, stack: 1, dungeonExclusive: true, dungeonTier: 5, hint: 'Dungeon-exclusive Tier V weapon. LMB: piercing chilling void rift blast (8 mana)' },
  cataclysm_greatsword: { name: 'Cataclysm worldbreaker', weapon: 74, cleave: 0.65, stun: 1.4, great: 2.6, uses: 11000, stack: 1, dungeonExclusive: true, dungeonTier: 6, hint: 'Dungeon-exclusive Tier VI apex weapon (80–100F). Molten worldbreaker shockwaves that stun, cleave, and deal 2.6x to great creatures' },
  chronicle_staff: { name: 'Sovereign\'s abyssal staff', magic: { damage: 72, mana: 9, cd: 0.28, speed: 58, range: 72, radius: 4.8, pierce: true, chain: 5, leap: 11, great: 2.4, look: 'decree' }, uses: 11000, stack: 1, dungeonExclusive: true, dungeonTier: 6, hint: 'Dungeon-exclusive Tier VI apex weapon (80–100F). LMB: piercing chaining sovereign nova with decree pillars (9 mana)' },
  // arrow: shot from a bow or the crossbow. edge: the weapon enhancement whose mark it leaves.
  arrow: { name: 'Arrow', arrow: true, hint: 'Shot from a bow or crossbow. One that misses can be picked up again' },
  fire_arrow: { name: 'Fire arrow', arrow: true, edge: 'ember', hint: '+2 damage, and the wound burns for 2 seconds more' },
  frost_arrow: { name: 'Frost arrow', arrow: true, edge: 'frost', hint: 'Chills what it hits to half speed for 3 seconds' },
  venom_arrow: { name: 'Venom arrow', arrow: true, edge: 'venom', hint: 'Poisons what it hits: 1 damage a second for 4 seconds' },
  coal: { name: 'Coal' },
  copper_ore: { name: 'Copper ore' },
  copper_bar: { name: 'Copper bar' },
  berries: { name: 'Berries', food: 1, water: 0.5, hint: 'C or right click: eat' },
  apple: { name: 'Apple', food: 2, water: 1, hint: 'C or right click: eat' },
  raw_meat: { name: 'Raw meat', food: 2, hint: 'C: eat (better cooked at a campfire)' },
  cooked_meat: { name: 'Cooked meat', food: 7, hint: 'C or right click: eat' },
  hide: { name: 'Hide' },
  // from the sea
  kelp: { name: 'Kelp', food: 1, water: 0.5, hint: 'C or right click: eat' },
  clam: { name: 'Clam', food: 2, hint: 'C or right click: eat' },
  raw_fish: { name: 'Raw fish', food: 2, hint: 'C: eat (better cooked at a campfire)' },
  cooked_fish: { name: 'Cooked fish', food: 6, hint: 'C or right click: eat' },
  pearl: { name: 'Pearl' },
  coral: { name: 'Coral' },
  iron_ore: { name: 'Iron ore' },
  iron_bar: { name: 'Iron bar' },
  iron_axe: { name: 'Iron axe', tool: 'axe', power: 3, uses: 500, stack: 1, hint: 'LMB: chop trees' },
  iron_pickaxe: { name: 'Iron pickaxe', tool: 'pickaxe', power: 3, uses: 500, stack: 1, hint: 'LMB: mine rocks' },
  iron_sword: { name: 'Iron sword', weapon: 7, uses: 500, stack: 1, hint: 'LMB: attack' },
  diving_mask: { name: 'Diving mask', armor: 'head', stat: 'endurance', tier: 2, def: 0, air: 2, color: 0x6fc3e8, stack: 1, hint: 'RMB: wear (air lasts twice as long)' },
  torch: { name: 'Torch', light: true, hint: 'Hold it to light your way. RMB: set it on the ground or a wall' },
  roasted_apple: { name: 'Roasted apple', food: 4, hint: 'C or right click: eat' },
  bread: { name: 'Bread', food: 6, hint: 'C or right click: eat' },
  flower: { name: 'Flower', place: 'flower', hint: 'RMB: place' },
  stone_axe: { name: 'Stone axe', tool: 'axe', power: 1, uses: 90, stack: 1, hint: 'LMB: chop trees' },
  copper_axe: { name: 'Copper axe', tool: 'axe', power: 2, uses: 200, stack: 1, hint: 'LMB: chop trees' },
  stone_pickaxe: { name: 'Stone pickaxe', tool: 'pickaxe', power: 1, uses: 90, stack: 1, hint: 'LMB: mine rocks' },
  copper_pickaxe: { name: 'Copper pickaxe', tool: 'pickaxe', power: 2, uses: 200, stack: 1, hint: 'LMB: mine rocks' },
  stone_sword: { name: 'Stone sword', weapon: 3, uses: 80, stack: 1, hint: 'LMB: attack' },
  copper_sword: { name: 'Copper sword', weapon: 5, uses: 240, stack: 1, hint: 'LMB: attack' },
  hoe: { name: 'Hoe', tool: 'hoe', power: 1, uses: 80, stack: 1, hint: 'LMB: till grass into soil' },
  wooden_axe: { name: 'Wooden axe', tool: 'axe', power: 1, uses: 60, stack: 1, hint: 'LMB: chop trees' },
  wooden_pickaxe: { name: 'Wooden pickaxe', tool: 'pickaxe', power: 1, uses: 60, stack: 1, hint: 'LMB: mine rocks' },
  wooden_sword: { name: 'Wooden sword', weapon: 2, uses: 60, stack: 1, hint: 'LMB: attack' },
  wooden_shovel: { name: 'Wooden shovel', tool: 'shovel', power: 1, uses: 60, stack: 1, hint: 'LMB: dig earth and turf' },
  wooden_hoe: { name: 'Wooden hoe', tool: 'hoe', power: 1, uses: 60, stack: 1, hint: 'LMB: till grass into soil' },
  copper_shovel: { name: 'Copper shovel', tool: 'shovel', power: 2, uses: 200, stack: 1, hint: 'LMB: dig earth and turf' },
  copper_hoe: { name: 'Copper hoe', tool: 'hoe', power: 2, uses: 200, stack: 1, hint: 'LMB: till grass into soil' },
  iron_shovel: { name: 'Iron shovel', tool: 'shovel', power: 3, uses: 500, stack: 1, hint: 'LMB: dig earth and turf' },
  iron_hoe: { name: 'Iron hoe', tool: 'hoe', power: 3, uses: 500, stack: 1, hint: 'LMB: till grass into soil' },
  silver_shovel: { name: 'Silver shovel', tool: 'shovel', power: 3, uses: 800, stack: 1, hint: 'LMB: dig earth and turf' },
  silver_hoe: { name: 'Silver hoe', tool: 'hoe', power: 3, uses: 800, stack: 1, hint: 'LMB: till grass into soil' },
  gold_shovel: { name: 'Gold shovel', tool: 'shovel', power: 4, uses: 600, stack: 1, hint: 'LMB: dig earth and turf' },
  gold_hoe: { name: 'Gold hoe', tool: 'hoe', power: 4, uses: 600, stack: 1, hint: 'LMB: till grass into soil' },
  diamond_shovel: { name: 'Diamond shovel', tool: 'shovel', power: 5, uses: 2000, stack: 1, hint: 'LMB: dig earth and turf' },
  diamond_hoe: { name: 'Diamond hoe', tool: 'hoe', power: 5, uses: 2000, stack: 1, hint: 'LMB: till grass into soil' },
  starmetal_shovel: { name: 'Starmetal shovel', tool: 'shovel', power: 6, uses: 3500, stack: 1, hint: 'LMB: dig earth and turf' },
  starmetal_hoe: { name: 'Starmetal hoe', tool: 'hoe', power: 6, uses: 3500, stack: 1, hint: 'LMB: till grass into soil' },
  watering_can: { name: 'Watering can', tool: 'can', stack: 1, hint: 'RMB: water crops, refill at a pond' },
  bucket: { name: 'Bucket', tool: 'bucket', stack: 1, hint: 'RMB: fill at a pond or the sea' },
  water_bucket: { name: 'Water bucket', tool: 'bucket', full: true, stack: 1, hint: 'RMB: pour into a hole to fill it with water' },
  campfire: { name: 'Campfire', place: 'campfire', hint: 'RMB: place' },
  workbench: { name: 'Workbench', place: 'workbench', hint: 'RMB: place' },
  fence: { name: 'Fence', place: 'fence', hint: 'RMB: place' },
  bed: { name: 'Bed', place: 'bed', hint: 'RMB: place' },
  chest: { name: 'Chest', place: 'chest', hint: 'RMB: place' },
  // base building. floor: laid under a tile (things can stand on it) and counts as shelter.
  wood_wall: { name: 'Wood wall', place: 'wood_wall', hint: 'RMB: place' },
  stone_wall: { name: 'Stone wall', place: 'stone_wall', hint: 'RMB: place' },
  timber_wall: { name: 'Timber-framed wall', place: 'timber_wall', hint: 'RMB: place. Plaster between oak beams, for the upper storeys of a house' },
  log_wall: { name: 'Log wall', place: 'log_wall', hint: 'RMB: place. Round logs laid crosswise, for a pine-country cottage' },
  fieldstone_wall: { name: 'Fieldstone wall', place: 'fieldstone_wall', hint: 'RMB: place. Mossy cobbles, for field edges and quays' },
  stone_rail: { name: 'Stone rail', place: 'stone_rail', hint: 'RMB: place. A coped parapet for a bridge or quay' },
  paving: { name: 'Paving', floor: true, hint: 'RMB: lay floor. Pale dressed slabs' },
  stucco_wall: { name: 'Stucco wall', place: 'stucco_wall', hint: 'RMB: place. Whitewashed plaster, cool in the sun' },
  door: { name: 'Door', place: 'door', hint: 'RMB: place. Use to open or close' },
  wood_floor: { name: 'Wood floor', floor: true, hint: 'RMB: lay floor (shelter from the cold)' },
  stone_floor: { name: 'Stone floor', floor: true, hint: 'RMB: lay floor (shelter from the cold)' },
  // 5 tiers of water flasks, from a simple hand-crafted flask up to the magical infinite water cask.
  flask: { name: 'Water flask', flask: true, drinks: 3, stack: 1, hint: 'X: drink. Refills when you drink at a pond (3 drinks)' },
  leather_flask: { name: 'Leather flask', flask: true, drinks: 6, stack: 1, hint: 'X: drink. Refills when you drink at a pond (6 drinks)' },
  copper_flask: { name: 'Copper flask', flask: true, drinks: 10, stack: 1, hint: 'X: drink. Refills when you drink at a pond (10 drinks)' },
  iron_flask: { name: 'Iron flask', flask: true, drinks: 16, stack: 1, hint: 'X: drink. Refills when you drink at a pond (16 drinks)' },
  infinite_cask: { name: 'Infinite water cask', flask: true, drinks: Infinity, stack: 1, hint: 'X: drink. A magical cask that never runs dry' },
  // bags are worn on the back and add inventory slots. Each is made from the one before it.
  woven_bag: { name: 'Small bag', armor: 'back', bag: 9, color: 0xd9c27a, stack: 1, hint: 'RMB: wear (+9 slots)' },
  trail_pack: { name: 'Medium bag', armor: 'back', bag: 18, color: 0x8a5a34, stack: 1, hint: 'RMB: wear (+18 slots)' },
  large_bag: { name: 'Large bag', armor: 'back', bag: 27, color: 0x5f7a4a, stack: 1, hint: 'RMB: wear (+27 slots)' },
  huge_bag: { name: 'Huge bag', armor: 'back', bag: 45, color: 0x4a5f8a, stack: 1, hint: 'RMB: wear (+45 slots)' },
  infinite_bag: { name: 'Infinite bag', armor: 'back', bag: Infinity, color: 0x8a5ad9, stack: 1, hint: 'RMB: wear. It never fills up' },
  crystal: { name: 'Crystal' },
  lantern: { name: 'Crystal lantern', place: 'lantern', hint: 'RMB: place (lights the area, no fuel needed)' },
  coral_wall: { name: 'Coral wall', place: 'coral_wall', hint: 'RMB: place' },
  glider: { name: 'Glider', glide: true, stack: 1, hint: 'Hold it, jump from a height and hold Space to glide' },
  boat: { name: 'Boat', vehicle: 'boat', stack: 1, hint: 'RMB on water: launch. F next to it: get on' },
  submarine: { name: 'Submarine', vehicle: 'submarine', stack: 1, hint: 'RMB on deep water: launch. F next to it: get in' },
  // armor: which body slot it goes on, its armor points, durability (`uses`), and the colour shown on the character.
  // stat/tier: the one stat the piece adds to while worn, and how much (see gear.js). Bags have none.
  woven_hat: { name: 'Woven hat', armor: 'head', stat: 'agility', tier: 1, def: 1, uses: 120, color: 0xd9c27a, stack: 1, hint: 'RMB: wear' },
  woven_tunic: { name: 'Woven tunic', armor: 'body', stat: 'agility', tier: 1, def: 1, uses: 120, color: 0xd9c27a, stack: 1, hint: 'RMB: wear' },
  woven_boots: { name: 'Woven boots', armor: 'feet', stat: 'agility', tier: 1, def: 1, uses: 120, color: 0xd9c27a, stack: 1, hint: 'RMB: wear' },
  // gear for the harsh regions: warm pieces for the frozen wastes, cool pieces for the volcanic lands
  fur_hat: { name: 'Fur hat', armor: 'head', stat: 'hardiness', tier: 2, def: 1, uses: 240, warm: 1, color: 0xb08a5a, stack: 1, hint: 'RMB: wear (keeps out the freezing cold)' },
  fur_coat: { name: 'Fur coat', armor: 'body', stat: 'hardiness', tier: 2, def: 1, uses: 240, warm: 1, color: 0xb08a5a, stack: 1, hint: 'RMB: wear (keeps out the freezing cold)' },
  fur_boots: { name: 'Fur boots', armor: 'feet', stat: 'hardiness', tier: 2, def: 1, uses: 240, warm: 1, color: 0xb08a5a, stack: 1, hint: 'RMB: wear (keeps out the freezing cold)' },
  heat_hood: { name: 'Crystal hood', armor: 'head', stat: 'endurance', tier: 3, def: 1, uses: 360, cool: 1, color: 0x9fdcf5, stack: 1, hint: 'RMB: wear (keeps out the scorching heat)' },
  heat_suit: { name: 'Crystal suit', armor: 'body', stat: 'endurance', tier: 3, def: 1, uses: 360, cool: 1, color: 0x9fdcf5, stack: 1, hint: 'RMB: wear (keeps out the scorching heat)' },
  heat_boots: { name: 'Crystal boots', armor: 'feet', stat: 'endurance', tier: 3, def: 1, uses: 360, cool: 1, color: 0x9fdcf5, stack: 1, hint: 'RMB: wear (keeps out the scorching heat)' },
  copper_helmet: { name: 'Copper helmet', armor: 'head', stat: 'strength', tier: 3, def: 2, uses: 360, color: 0xd9803a, stack: 1, hint: 'RMB: wear' },
  copper_chestplate: { name: 'Copper chestplate', armor: 'body', stat: 'vitality', tier: 3, def: 2, uses: 360, color: 0xd9803a, stack: 1, hint: 'RMB: wear' },
  copper_boots: { name: 'Copper boots', armor: 'feet', stat: 'strength', tier: 3, def: 2, uses: 360, color: 0xd9803a, stack: 1, hint: 'RMB: wear' },
  // Fitted to a finished vehicle: hold one and press the Use key beside it.
  silver_drive: { name: 'Silver running gear', upgrade: true, stack: 1, hint: 'Hold it and press F by a finished vehicle: 15% faster' },
  gold_drive: { name: 'Gold running gear', upgrade: true, stack: 1, hint: 'Hold it and press F by a finished vehicle: 30% faster' },
  starmetal_drive: { name: 'Starmetal running gear', upgrade: true, stack: 1, hint: 'Hold it and press F by a finished vehicle: half as fast again' },
  diamond_plating: { name: 'Diamond plating', upgrade: true, stack: 1, hint: 'Hold it and press F by a finished vehicle: it takes more of every blow for you' },
  // Deep ores, and the gear made from them. Each tier has a pickaxe, an axe, a sword and a suit of
  // armour; iron, which had only tools, has its armour here too.
  silver_ore: { name: 'Silver ore' },
  silver_bar: { name: 'Silver bar' },
  gold_ore: { name: 'Gold ore' },
  gold_bar: { name: 'Gold bar' },
  diamond: { name: 'Diamond', hint: 'From deep in the rock. Makes the hardest edges short of starmetal' },
  starmetal_ore: { name: 'Starmetal ore', hint: 'From just above the bedrock' },
  starmetal_bar: { name: 'Starmetal bar' },
  silver_axe: { name: 'Silver axe', tool: 'axe', power: 3, uses: 800, stack: 1, hint: 'LMB: chop trees' },
  silver_pickaxe: { name: 'Silver pickaxe', tool: 'pickaxe', power: 3, uses: 800, stack: 1, hint: 'LMB: mine rocks' },
  silver_sword: { name: 'Silver sword', weapon: 8, uses: 800, stack: 1, hint: 'LMB: attack' },
  gold_axe: { name: 'Gold axe', tool: 'axe', power: 4, uses: 600, stack: 1, hint: 'LMB: chop trees' },
  gold_pickaxe: { name: 'Gold pickaxe', tool: 'pickaxe', power: 4, uses: 600, stack: 1, hint: 'LMB: mine rocks' },
  gold_sword: { name: 'Gold sword', weapon: 9, uses: 600, stack: 1, hint: 'LMB: attack' },
  diamond_axe: { name: 'Diamond axe', tool: 'axe', power: 5, uses: 2000, stack: 1, hint: 'LMB: chop trees' },
  diamond_pickaxe: { name: 'Diamond pickaxe', tool: 'pickaxe', power: 5, uses: 2000, stack: 1, hint: 'LMB: mine rocks' },
  diamond_sword: { name: 'Diamond sword', weapon: 14, uses: 2000, stack: 1, hint: 'LMB: attack' },
  starmetal_axe: { name: 'Starmetal axe', tool: 'axe', power: 6, uses: 3500, stack: 1, hint: 'LMB: chop trees' },
  starmetal_pickaxe: { name: 'Starmetal pickaxe', tool: 'pickaxe', power: 6, uses: 3500, stack: 1, hint: 'LMB: mine rocks' },
  starmetal_sword: { name: 'Starmetal sword', weapon: 18, cleave: 0.25, uses: 3500, stack: 1, hint: 'LMB: attack' },
  iron_helmet: { name: 'Iron helmet', armor: 'head', stat: 'strength', tier: 4, def: 3, uses: 600, color: 0xb8c0c8, stack: 1, hint: 'RMB: wear' },
  iron_chestplate: { name: 'Iron chestplate', armor: 'body', stat: 'vitality', tier: 4, def: 3, uses: 600, color: 0xb8c0c8, stack: 1, hint: 'RMB: wear' },
  iron_boots: { name: 'Iron boots', armor: 'feet', stat: 'strength', tier: 4, def: 3, uses: 600, color: 0xb8c0c8, stack: 1, hint: 'RMB: wear' },
  silver_helmet: { name: 'Silver helmet', armor: 'head', stat: 'strength', tier: 4, def: 3, uses: 800, color: 0xdfe6ee, stack: 1, hint: 'RMB: wear' },
  silver_chestplate: { name: 'Silver chestplate', armor: 'body', stat: 'vitality', tier: 4, def: 3, uses: 800, color: 0xdfe6ee, stack: 1, hint: 'RMB: wear' },
  silver_boots: { name: 'Silver boots', armor: 'feet', stat: 'strength', tier: 4, def: 3, uses: 800, color: 0xdfe6ee, stack: 1, hint: 'RMB: wear' },
  gold_helmet: { name: 'Gold helmet', armor: 'head', stat: 'strength', tier: 5, def: 4, uses: 700, color: 0xf2c94c, stack: 1, hint: 'RMB: wear' },
  gold_chestplate: { name: 'Gold chestplate', armor: 'body', stat: 'vitality', tier: 5, def: 4, uses: 700, color: 0xf2c94c, stack: 1, hint: 'RMB: wear' },
  gold_boots: { name: 'Gold boots', armor: 'feet', stat: 'strength', tier: 5, def: 4, uses: 700, color: 0xf2c94c, stack: 1, hint: 'RMB: wear' },
  diamond_helmet: { name: 'Diamond helmet', armor: 'head', stat: 'strength', tier: 6, def: 5, uses: 1800, color: 0x7fe9f5, stack: 1, hint: 'RMB: wear' },
  diamond_chestplate: { name: 'Diamond chestplate', armor: 'body', stat: 'vitality', tier: 6, def: 5, uses: 1800, color: 0x7fe9f5, stack: 1, hint: 'RMB: wear' },
  diamond_boots: { name: 'Diamond boots', armor: 'feet', stat: 'strength', tier: 6, def: 5, uses: 1800, color: 0x7fe9f5, stack: 1, hint: 'RMB: wear' },
  starmetal_helmet: { name: 'Starmetal helmet', armor: 'head', stat: 'strength', tier: 7, def: 6, uses: 3200, color: 0x9a7cf0, stack: 1, hint: 'RMB: wear' },
  starmetal_chestplate: { name: 'Starmetal chestplate', armor: 'body', stat: 'vitality', tier: 7, def: 6, uses: 3200, color: 0x9a7cf0, stack: 1, hint: 'RMB: wear' },
  starmetal_boots: { name: 'Starmetal boots', armor: 'feet', stat: 'strength', tier: 7, def: 6, uses: 3200, color: 0x9a7cf0, stack: 1, hint: 'RMB: wear' },
};

/**
 * Ordered internal slot keys for worn gear (`this.armor.slots`).
 *
 * How: New slots (`arms`, `legs`, `shoulders`) are appended after `back` so saves from earlier
 * versions preserve exact array indices for previously equipped items.
 * Why: Prevents save corruption or misplaced gear when loading saves created before shoulders existed.
 * Benefits:
 * - Backward-compatible save deserialization across versions.
 */
export const ARMOR_SLOTS = ['head', 'body', 'feet', 'back', 'arms', 'legs', 'shoulders'];
// The order the slots are shown in, head to toe and the bag last: indices into ARMOR_SLOTS.
export const ARMOR_SHOWN = ['head', 'shoulders', 'body', 'arms', 'legs', 'feet', 'back'].map((s) => ARMOR_SLOTS.indexOf(s));
export const BASE_STORAGE = 9; // storage slots without a bag (the hotbar is extra)
export const FLASK_DRINKS = 3;
export const MAX_DEFENSE = 6;
// The share of a blow that armour stops: defense / (defense + ARMOUR_HALF), so ARMOUR_HALF points stop
// half and every point adds the same toughness (a twelfth more of your health, in effect). Never more
// than ARMOUR_MOST. The old curve stopped 60% at 6 points, so the first cloth suit stopped 60%, iron
// 74% and the best suit in the game only 85%; now that runs from a third, through 57% to 85%.
export const ARMOUR_HALF = 12, ARMOUR_MOST = 0.9;
export const armourBlock = (defense) => Math.min(ARMOUR_MOST, Math.max(0, defense) / (Math.max(0, defense) + ARMOUR_HALF));

export const stackSize = (id) => ITEMS[id].stack ?? 99;
