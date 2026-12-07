---
name: emberglade-villages
description: How an Emberglade village or town is laid out and landscaped so it reads as a lived-in place, not a grid of houses on a flat pad, and how that maps onto VillageGenerator and settlementGround in src/world/settlements/structures.js. Use when changing a village or town layout, its streets, paths, plazas, terraces, retaining walls, ponds, fields and farms, lanterns, trees and hedges, market or harbour quarters, a region's town style (desert, harbour, snow, blossom), how villagers fill it, or when the user sends Minecraft village, farm or landscaping references.
---

# Emberglade villages

The bar is the user's references (listed at the end). The main ones are wheaten_minecraft's
"Castle Village", built day by day on a hillside under a castle, and a farm-district reel in which
every farmer gets a fenced plot of their own. Today `village()` lays a flat, round town: a
square, four straight boulevards, a ring avenue and plots on a 14-tile grid. All of it is level
at `st.h`, unless the shape is `mountain_merge`. It is orderly and walkable, but it reads as a
board game. A polished village follows the land, leads the eye, and is busy. For single
buildings, see `emberglade-buildings`. For the castle above the town and its approach road, see
`emberglade-castles`.

## What makes a village read as polished (do all of these)

1. **Plan it on the map first.** The builder starts every day from an overhead map: a dotted line
   for the route and empty outlines for the plots. Roads come before houses. In code, the
   layout pass (squares, streets and plot rectangles) runs before any building is placed. Keep the
   plan readable on the big map: streets and plot edges should show there.
2. **Build into the land, not onto a pad.** Houses stand on platforms cut into the slope, and
   fields step down the hill in terraces that follow the contour lines. The castle crowns the
   top.
   - Keep the natural slope between platforms.
   - Step terraces by half-tile heights. `mountainTerraceHeight` already quantises to 0.5 tiles.
   - A flattened disc is acceptable only for the central square.
3. **Retaining walls hold every platform.**
   - The wall curves to follow the platform's edge and is never a straight box.
   - It carries buttress piers every two or three tiles, standing forward and varying in height.
   - Its stone is mixed (plain, mossy and cracked), and it is crowned with a low parapet, a hedge
     or flowers.
   - Where the ground falls away, the wall steps down with it.
4. **Paths curve and follow the contours.** Never run a path straight across a slope.
   - Mix the surface (dirt path, gravel, coarse dirt, brick) and leave the edges ragged so they
     fade into the grass.
   - Streets are 2 to 3 tiles wide; footpaths are 1 or 2.
   - Line paths with hedges and flower borders.
   - Where the slope is steep, switch to stairs with landings.
5. **Every road, wall or slope feature takes six passes.** This is the order from Day 6, and it is
   also the order a generator should run in:
   1. **outline**: the line of the route, stairs and landings;
   2. **retaining wall**: the downhill side held up;
   3. **texture**: the wall and paving mixed into several materials;
   4. **smooth**: the terrain blended into the new edges, with no cliffs left;
   5. **light**: lanterns at each landing, junction and bend;
   6. **connect**: the new piece joined to the paths it meets.
   A feature that stops after pass 2 looks like scaffolding.
6. **Light the way.** Put lanterns on posts at every junction, landing and gate, and along streets
   at a steady rhythm.
   - Village streets need them closer together than highways do. `roads.js` spaces highway
     lanterns `LANTERN_EVERY` (28) tiles apart; `village()` puts one every 6 tiles down each
     boulevard on alternate sides, and sixteen round the ring avenue's outer edge where the ground
     is open (`open(x, z)`: no wall, door or window within a tile).
   - At night the lit paths are what draw the town's layout, and the windows glow with them.
   - Flowers (`{ t: 'flower', v }`, natural and pickable) and the odd bush line both edges of the
     boulevards wherever the same `open` test passes. Routines count flowers as `planter` sites.
7. **Water is a feature, not a hole.** The "starter pond" is the model:
   - an irregular outline, dug one tile deep;
   - a rim of low stone coping, and a small wooden dock;
   - reeds and lily pads, and a lantern at the dock.
   A lake gets a tower or lighthouse as its landmark.
8. **Farms are part of the town's shape.**
   - **Terraced fields** run along the contours, each terrace a band of one crop: gold wheat,
     green carrots, potatoes. Flowers line the terrace edges, stairs join one level to the next,
     and fence posts carry lanterns.
   - **The farm district** from the farm reel: a row of fenced plots along a road. Each plot has
     its farmer's bed and work block by its gate, so each villager works a plot of their own.
     Rows face each other across the road.
   - **Garden plots** are small fenced beds with barrels and composters, beside a cottage.
   - **Arches and pergolas** mark the paths into the fields: a trellis arch of vines over the
     path, or a pergola of dark posts with leaves on top and lanterns hanging under.
   - **Mills belong where mills worked.** A windmill stands on an open hilltop or flat open land.
     Lowland and riverside towns get a water mill on the river instead. A viewer of the Day 2 reel
     pointed this out, and it is right.
9. **Landmarks lead the eye.** Every street should frame something tall: a windmill, a chapel
   spire, a grain silo by the fields, a castle tower or a lighthouse. In Day 10 the silo stands
   above the crop terraces with a white flower meadow at its feet and lanterns on posts down the
   path. Compose in depth: the house in front, the path
   climbing in the middle, the tower behind. The best comment on Day 9 praised exactly that: the
   house in front leads the eye up to the castle tower.
10. **Vary everything, from a stable seed.** No two neighbouring houses should match.
    `village()` already rolls storeys, gables, chimneys and porches. Do the same for trees:
    another viewer's tip was to rotate the trees so copies don't stand side by side. Roll the
    species, rotation and size per tile with `hash2`.
11. **Fill it with people.** A comment on an anime-world trailer asked for more NPCs because the
    maps felt empty. Streets, the market, the farms and the square should have people in them at
    the right hours.
    - A villager is only somewhere if the plan gives them a reason. `game/settlements/routines.js` reads the
      plan's objects: `soil` and `tree` for farmers, a `table` under a roof for a stall, the
      `guild_board`, the hearth and the well.
    - Every new district needs objects that give its people work.
12. **Regions get their own towns.** These are the town types the anime trailer showed; each
    comes from the biome's style, never from a copied builder.
    - **Market street:** stalls under awnings and herringbone paving with sand edges.
    - **Harbour:** a stone quay with a ship moored at it.
    - **Desert:** white cubic houses with flat roofs, outside stairs and cacti.
    - **Snow:** snow-trimmed roofs, a log palisade and a lit cathedral on the skyline.

13. **A big town is a river town under its castle.** (featherfamous, "Forever world".)
    - Houses pack tight along a river and its canals, crossed by arched stone bridges.
    - Roof colours vary street by street (teal, orange, red, slate) rather than one palette per
      town, and chimneys smoke.
    - Outside the wall the farmland is a patchwork: irregular field plots, each ringed by a low,
      curving wall of mixed fieldstone (cobble, mossy and plain), with a different crop per plot
      and winding dirt roads between. A spruce treeline closes the view.
    - A manor estate sits among lavender and flower beds, and the harbour quarter gets copper
      and teal roofs over the water.

**Where the river town stands (2026-12-04).** A castle's outer ward (not a mountain castle's) has two
canals, at 68 and -72 tiles from its court, 5 tiles of water sunk 0.75 below the ward between 2-tile
`paving` quays with lanterns. `canalAt(court, shapeSpec, x, z)` decides water, quay or bridge, and
`Worldgen.build` makes the water through `castleWater`. Streets cross on bridges with `stone_rail`.
Every house plot is two back-to-back rows of three townhouses (`townRow`), 5 wide, 3–4 storeys, gable to
the street, each rolling its roof from slate, clay, shingle, `copper` and `terracotta`. Still to do:
patchwork fields outside the wall in `fieldstone_wall`, and a harbour quarter.

## The code

- Give each new settlement type its own module under `src/world/settlements/`. Extend `StructureGenerator` and call `generate()` from its site descriptor. See `village.js` and `blossom-village.js`.
- Use the shared house kit for occupied rooms. Keep furniture clear of entrances and stair landings. For terraces, match the terrain rise to the steps and walk the full approach in both directions.

- **`VillageGenerator.layout(plan, rand, shapeSpec, biome)`** (`world/settlements/village.js`) builds one village plan, out to
  `VILLAGE_R` (57) tiles:
  1. the core square, ±5 tiles of `stone_floor`, with the hearth, well, workbench and tables;
  2. boulevards 3 tiles wide, out to the shaped wall;
  3. a ring avenue at a radius of about 25 to 27 tiles;
  4. four inner quarters: the guild hall, the inn, the chapel and houses;
  5. outer plots on a 14-tile grid from a radius of 28 to 50 tiles (fields, barns, markets,
     groves, houses);
  6. street lanterns;
  7. a shaped town wall with gates and bastion towers.
  The guild board and guild master spots are fixed (`GUILD_BOARD`, `VILLAGE_GUILD_MASTER`), and
  other modules depend on them. Move them only together with those modules.
- **Shapes.** `world/settlements/settlement-shapes.js` provides the shapes: box, circle, octagon, hexagon, star
  and mountain merge. Its helpers are `insideShape`, `shapePerimeter`, `shapeBastions` and
  `shapeAxisRadius`.
- **Ground.** `settlementGround(st, x, z, naturalHeight)` gives the height under a village.
  - It returns the flat `st.h` for every shape except `mountain_merge`, which terraces through
    `mountainTerraceHeight`: flat to 0.28 of the radius, then blending toward the natural slope in
    0.5-tile steps.
  - Terraced villages on ordinary hills (rule 2) means extending this, so other shapes keep some
    slope too.
  - The 3D wall pieces, the terraces and the big map all read the same function, so they stay
    aligned.
- **Fields.** `field(plan, cx, cz, rand, roof)` makes a 7 × 5 fenced plot of `soil` with one gate
  facing the street. `rand` picks the family as it always did (so a village's later rolls are not
  shifted) and the spot picks the crop within it: wheat or corn, turnips or carrots, pumpkins or
  potatoes. Given a roof material, the gate stands under its own little roof and a lantern lights
  the way in.
  - Tomatoes are unused so far. Bands of several crops in one field are still to come.
  - A farm-district plot is a field plus a `bed` and a work piece by its gate.
- **Placement.** `planSettlement(seed, cellX, cellZ, natural)` places settlements on a
  `CELL`-sized (448) grid. `roads.js` joins the towns with highways.
  - `villagersOf(st, seed)` (`game/settlements/villagers.js`) decides who lives in a settlement.
  - `routines.js` gives them their day.
  - The special cities are in their own modules: `beginning-city.js`, `exile-city.js` and
    `landmarks.js`.
- **Determinism.** Everything is rolled from the seed and the cell (`rand`, `hash2`). Never use
  `Math.random` in a plan: a village must rebuild the same on every load. Tests and save memos
  (`settled-memo`) depend on it.

## Verify, every time

1. **It plans in Node.** Call `planSettlement` for a few seeds and cells. Check that every plot
   stays inside the shape (`insideShape`) and that no lantern sits on a door tile. The existing
   lantern guard is `safeLantern`.
2. **Look at it in the game** on `dev-second` (port 5183), on a never-used `*.localhost` name with
   `?play`. Look at the village:
   - from the air, as the big-map plan;
   - from the close follow camera, walking its paths;
   - at night, when the lanterns should draw the street plan;
   - from below the hill, looking up at the castle.
3. **Run the tests** from PowerShell at `D:\`. The suites are `roads`, `settled-memo`,
   `castle-gate`, `castle-defences`, `guild`, `garrison`, `attack-villagers`, `homestead` and
   `npc-dialogue`, plus any suite that names a village spot.

## Taught from (the user's references, December 2026)

- kyunnn210 "Minecraft ep21": the farm district, a fenced plot per farmer with a bed and a work
  block, and the old plot torn out. https://www.instagram.com/reels/DgBgW_9B_Sk/
- wheaten_minecraft "Castle Village":
  - Day 2: the overview plan, the curved retaining wall, contour paths, terraced crop bands and
    the windmill tower. https://www.instagram.com/p/DdW4V2aI2ss/
  - Day 6: the six passes, the starter pond and the lake tower.
    https://www.instagram.com/p/Dee554qtx5w/
  - Day 9: the pergola, the stepped garden wall and the windmill farmhouse.
    https://www.instagram.com/p/DgAt8Mky3ov/
  - Day 8 and Day 10, from a screenshot grid (2026-12-04): the castle and town from above, with
    dirt paths winding through the forest; the grain silo above crop terraces and a white flower
    meadow.
- featherfamous "Forever world day 2376": the river town seen from the castle wall, patchwork
  fields in curving fieldstone walls, a manor among lavender, the harbour roofs. https://www.instagram.com/p/DgUzRtJAg6O/
- The phased plan for every missing village piece is
  `docs/superpowers/plans/2026-12-04-world-remake-roadmap.md`.
- iceenetwork anime-world trailer: the market street, harbour, desert town and farmland, and the
  "add more NPCs" comment. https://www.instagram.com/p/Df_SWDlxPyE/
- glowberrynights winter night: a log palisade, aurora and a lit cathedral on the skyline.
  https://www.instagram.com/p/DgDL6feB576/
