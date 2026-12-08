/**
 * Surface biome definitions and balanced overworld resource spawn tables.
 *
 * How: Defines ground color palettes and per-tile natural spawn chances `[objectId, probability]`
 * for every overworld biome. Surface rocks (`boulder`, `rock_*`), loose stones (`pebble`), and
 * `stick` densities are intentionally reduced (~45–55% lower than early prototypes) so open
 * terrain feels cleaner and gathering/mining progression feels meaningful. Green Meadow (`meadow`)
 * includes light surface `rock_coal` and `rock_copper` outcrops (`0.003` each, ~4–5× sparser than
 * Sandy Flats or Mountains) so new players can complete the opening coal/copper mining goal on the
 * surface while richer mid-game biomes remain more rewarding. Precious ore veins (`rock_silver`,
 * `rock_gold`) are deliberately omitted from all surface biomes and spawn ONLY inside natural
 * caves (`worldgen.js`) and dungeons (`game/dungeons.js`).
 * Why: Prevents overworld clutter from excessive loose rocks/sticks, lets early players gather
 * starter coal and copper on the surface without straying into Lv 230+ countries, and rewards
 * players for venturing into caves and multi-floor dungeons for high-value metals.
 * Benefits:
 * - Cleaner overworld landscapes with less visual and collision clutter.
 * - Smooth opening tutorial progression for the mine coal & copper goal right in Green Meadow.
 * - Preserves mining progression toward Sandy Flats, Mountains, Canyons, caves, and dungeons.
 */
export const BIOMES = {
  meadow: {
    name: 'Green Meadow', ground: [0x9bd66f, 0x8dcb62],
    spawn: [['tree_oak', 0.03], ['bush', 0.025], ['flower', 0.05], ['tallgrass', 0.06], ['stick', 0.01], ['pebble', 0.009], ['boulder', 0.003], ['rock_coal', 0.003], ['rock_copper', 0.003]],
  },
  autumn: {
    name: 'Autumn Woods', ground: [0xd6cf6e, 0xc9c05e],
    spawn: [['tree_orange', 0.03], ['tree_red', 0.025], ['tree_yellow', 0.03], ['bush', 0.03], ['stick', 0.015], ['tallgrass', 0.04], ['pebble', 0.006], ['flower', 0.02]],
  },
  blossom: {
    name: 'Blossom Grove', ground: [0xa9e092, 0x9bd583],
    spawn: [['tree_pink', 0.035], ['tree_purple', 0.035], ['flower', 0.09], ['bush', 0.02], ['tallgrass', 0.03], ['stick', 0.008], ['pebble', 0.005]],
  },
  pine: {
    name: 'Pine Forest', ground: [0x7fc06e, 0x73b463],
    spawn: [['tree_pine', 0.09], ['tree_oak', 0.015], ['bush', 0.02], ['stick', 0.015], ['boulder', 0.005], ['pebble', 0.008], ['tallgrass', 0.03], ['rock_coal', 0.002]],
  },
  sand: {
    name: 'Sandy Flats', ground: [0xf2e4b8, 0xead9a8],
    spawn: [['boulder', 0.01], ['rock_coal', 0.012], ['rock_copper', 0.011], ['pebble', 0.015], ['stick', 0.004]],
  },
};

BIOMES.mountain = {
  name: 'Mountains', ground: [0x9aa1a3, 0x8d9496],
  spawn: [['boulder', 0.024], ['rock_coal', 0.016], ['rock_copper', 0.014], ['rock_crystal', 0.005], ['tree_pine', 0.03], ['pebble', 0.014], ['stick', 0.005]],
};
BIOMES.snow = {
  name: 'Snowy Peaks', ground: [0xf4f8fb, 0xe4edf3],
  spawn: [['boulder', 0.012], ['rock_crystal', 0.018], ['tree_pine', 0.012], ['rock_coal', 0.007]],
};
BIOMES.volcano = {
  name: 'Volcano', ground: [0x4d4549, 0x443c40],
  spawn: [['rock_coal', 0.014], ['boulder', 0.01], ['rock_iron', 0.007], ['rock_crystal', 0.004], ['pebble', 0.006]],
};
BIOMES.ash = {
  name: 'Ashlands', ground: [0x5a5054, 0x4f464a],
  spawn: [['tree_dead', 0.03], ['boulder', 0.01], ['rock_coal', 0.011], ['rock_iron', 0.005], ['pebble', 0.007], ['stick', 0.005]],
};
BIOMES.winter = {
  name: 'Frozen Wastes', ground: [0xeef4f8, 0xdfe9f0],
  spawn: [['tree_snowpine', 0.05], ['boulder', 0.006], ['stick', 0.01], ['pebble', 0.008], ['rock_coal', 0.004]],
};
BIOMES.winter.spawn.push(['rock_rime', 0.012], ['weather_cairn', 0.0009], ['frost_hoard', 0.0007]);
BIOMES.ash.spawn.push(['rock_ember', 0.012], ['kiln_ruin', 0.0009], ['ember_hoard', 0.0007]);
BIOMES.volcano.spawn.push(['rock_ember', 0.012], ['kiln_ruin', 0.0009], ['ember_hoard', 0.0007]);
BIOMES.canyon = {
  name: 'Canyon Lands', ground: [0xd9a066, 0xcf9459],
  spawn: [['tree_dead', 0.012], ['boulder', 0.015], ['pebble', 0.014], ['rock_copper', 0.012], ['rock_coal', 0.009], ['stick', 0.005]],
};
// sea tiles; ground is only used by the minimap
BIOMES.ocean = { name: 'Open Ocean', ground: [0x4f9fd6, 0x4a98cf], spawn: [] };

export const SHORE = { ground: BIOMES.sand.ground, spawn: [['pebble', 0.022], ['stick', 0.01]] };
// what grows and lies on the sea floor, by depth
export const SEABED = {
  shallow: [['kelp', 0.05], ['clam', 0.035], ['pebble', 0.01]],
  mid: [['kelp', 0.045], ['coral', 0.04], ['clam', 0.025], ['rock_iron', 0.006]],
  deep: [['rock_iron', 0.025], ['coral', 0.025], ['boulder', 0.01], ['clam', 0.01]],
};
// treasure: rare on ordinary land, a little less so on the seabed where fewer people look
// treasure is a find, not furniture: about one chest to every 8,000 tiles of land
for (const biome of ['meadow', 'autumn', 'blossom', 'pine', 'sand', 'mountain', 'canyon']) BIOMES[biome].spawn.push(['treasure_chest', 0.00012]);
SEABED.mid.push(['sunken_chest', 0.00025]);
SEABED.deep.push(['sunken_chest', 0.0004]);
SEABED.mid.push(['tube_sponge', 0.026]);
SEABED.deep.push(['tube_sponge', 0.018]);
export const WATER_COLORS = [0x82cbec, 0x74c0e6];
export const LAVA_COLORS = [0xff7a1a, 0xffb02e];
export const ICE_COLORS = [0xbfe6f5, 0xa9d8ee];
export const SEABED_COLORS = { shallow: 0xeadfae, deep: 0x4f8fb5 }; // sand near the surface, blue-grey far below

// The three kinds of rugged country, by the `land` of a tile: the name shown on screen, and the
// colours of the layers in their cliffs.
export const LAND_NAMES = { stacks: 'Stack Coast', table: 'Tablelands', canyon: 'Canyon Lands' };
export const ROCK_COLORS = {
  stacks: [0xb8b4a8, 0xa39f94, 0xc6c2b5, 0x8f8c84], // grey limestone
  table: [0x8a6a4a, 0x7a5c40, 0x9a7854, 0x6b5038], // brown earth
  canyon: [0xd08f58, 0xb9743f, 0xe0a56a, 0xa5633a], // sandstone
};

// What to call the place a tile is in: its rugged country if it is in one, else its biome.
export const placeName = (t) => LAND_NAMES[t.land] ?? BIOMES[t.biome].name;
// The colour of a tile on a map when rock covers it (an arch, an overhang, a cave roof), else null:
// the grass or sand on top of the rock, as the ground there is drawn. Rock over the sea is grassed
// over like any rock risen from it.
export const roofColour = (t) => (t.slabs ? BIOMES[t.biome === 'ocean' ? 'meadow' : t.biome].ground[0] : null);

// The sea in bands of depth (surface to bed), the colour changing at each band's edge: the wading
// shallows, then four bands of swimming water. Each has a water tone and the tone of the bed under it.
export const BAND_EDGES = [0.7, 1.2, 2.2, 4.2]; // depth where one band ends
export const bandOf = (depth) => {
  const i = BAND_EDGES.findIndex((e) => depth < e);
  return i < 0 ? BAND_EDGES.length : i;
};
export const WATER_BAND_COLORS = [0xa6e8ee, 0x86d6ee, 0x64b8e6, 0x4b98d6, 0x3b78bd];
export const BED_BAND_COLORS = [0xf0e6b8, 0xd6e2bc, 0xa8c8c4, 0x7aa6c2, 0x5189b0];
