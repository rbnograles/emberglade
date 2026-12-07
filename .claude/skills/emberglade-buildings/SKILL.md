---
name: emberglade-buildings
description: How a single Emberglade building (house, inn, barn, chapel, guild hall, shop, farmhouse, windmill, lighthouse, watchtower) is designed to read as polished, how its rooms are furnished, and how it is built from Plan pieces in src/world/settlements/structures.js. Use when adding or changing a building builder (timberHouse, chapel, inn, barn, guildHall), adding a building piece (wall, window, frame post, trim, chimney, flower box, lantern, furniture), furnishing interiors, giving a region or season its own house style, or when the user sends Minecraft house or interior references ("ganito yung bahay", "make it cozy", "like this house").
---

# Emberglade buildings

The bar is the set of Minecraft builds the user taught from (listed at the end): half-timbered
houses on stone bases, a snow-trimmed winter house, and a room-by-room interior collage. A
polished building reads as a frame with depth, layers and a front that says who lives there. For
the village a building stands in, see `emberglade-villages`. For walls and towers, see
`emberglade-castles`.

**Where it stands (first remake, 2026-12-04).** Every `timberHouse` now has a proud timber frame,
framed windows with shutters whose panes glow after dusk, a flower box under every street window,
a roof that overhangs on all four sides, a lantern either side of the door and a short path out,
and, where the caller asks, a jettied upper storey. Phase 1 (the house kit) added bargeboard trim
on both gable ends (`gable_l`, `gable_r`, `ridge_end` roof shapes, laid by `roofOver(..., trim)`),
dormers on the street slope of wide two-storey houses, a corbelled `chimney_cap` on every stack,
`timber_wall_jetty` brackets under jettied timber storeys, and a `wall_lantern` every fourth tile
of the upper street wall. Phase 2 (`src/world/settlements/houses.js`) added the house types: `cottage`
(cross gable, red windows, brick stack), `towerHouse` (grain silo with a `hoist_beam`),
`windmill` (stone and timber tower, tight cap, turning `windmill_sails` drawn by
`render/environment/windmills.js`), `manor` (stone hall, castle roof, square corner turrets and a gate tower),
`logCottage` (pine), `stuccoHouse` (sand, flat roof terrace), `shop` (striped awnings) and
`stable` (open front, hay and troughs). `pickHouseType` keeps neighbours apart and `styleFor`
dresses each biome. Still missing: chimney smoke, the snow roof (Phase 9), the inner-quarter
houses, and the interior room sets. The phased plan for all of it is
`docs/superpowers/plans/2026-12-04-world-remake-roadmap.md`.

## What makes a building read as polished (do all of these)

1. **Base, body and crown in three materials.** The ground storey is stone, the body above is
   timber and plaster or planks, and the roof is a third material. Heavy materials go at the
   bottom and light ones at the top, never the other way round. `VILLAGE_STYLES` already pairs a
   stone `base` with a timber `upper`. Keep that order in every new style.
2. **A frame that stands proud of the wall.** Dark corner posts, posts between bays, and a beam
   or ledge at every floor line stand in front of the wall. The infill sits back between them.
   `timber_wall` does this: its posts and beams are flush with the tile face and the plaster
   panels sit an eighth of a tile back. It is cut 8 voxels across and 6 high (`ysize` 0.25) to
   stay light; a finer grid quadruples the quads on every village wall.
3. **The upper storey juts out.** On the street side the upper floor overhangs the lower one,
   carried on brackets (a jetty). It throws a shadow line across the front, and that shadow is
   most of what makes the timber houses read as old. `timberHouse({ jetty: true })` stands every
   storey above the ground one row further out (`frontRow(l)`); the porch roof is dropped, since
   the jetty shelters the door. Roll it per house from `hash2`, never from the village `rand`.
   Brackets under it are still missing.
4. **Steep roofs that overhang and are broken up.** The pitch is steep, and the roof runs past
   the walls on every side. `timberHouse` lays the roof one tile past every wall, eaves and gable
   ends alike; a chimney clears its own cell so the stack comes up through the overhang.
   - Gable ends get a trim (bargeboard) in a contrasting colour that runs past the eave and flicks
     up at the tip. In the winter house it is a thick white outline of snow.
   - Break every long roof with at least one cross gable or dormer. One unbroken ridge reads as a
     barn.
   - Big buildings are made of several masses, each with its own roof at a different height. The
     farmhouse is a main block, a lower wing and a windmill tower. Lay each mass with its own
     `roofOver` call, the wing's ridge turned across the main one.
5. **Windows are framed, never holes.** Every window has a surround in the accent colour (dark
   wood or red brick), a sill and often shutters. The street-facing windows get a flower box
   (`planter`).
   - Arrange windows in bays, symmetrical about the door or the gable.
   - The top gable window is the focal point: round, arched or larger than the rest.
   - The `window` model carries its own frame, a jutting sill, a lintel and green shutters folded
     onto the wall either side (they overhang the neighbouring tiles). `timberHouse` puts a
     `planter` under every street-facing window on every storey; the planter model sits against
     the back of its tile, so it hugs the wall it faces away from.
6. **The door is an event.** The door is recessed or porched, with its own small roof, a frame in
   the accent colour, a lantern on each side and a path that leads up to it. The `porch` flag
   gives the roof; `timberHouse` adds the two lanterns and up to three tiles of paving for every
   building that is not `hollow` (the chapel adds its own lanterns).
7. **A stone chimney** rises above the ridge with a cap, on a gable end or straddling the ridge,
   and smokes when someone is home. Every lived-in house has one; barns and chapels don't.
8. **Light it for the night.** The strongest reference image is the winter house at night: warm
   amber light against cool blue dark.
   - Put lanterns on brackets beside the door and between the upper windows.
   - Windows glow from inside after dusk. Their panes are a separate model, `window_glass`, that
     `render/environment/chunks.js` merges into a mesh of its own per chunk and storey, drawn with
     `chunks.glassMat`; `main.js` passes the sky's star level to `chunks.setGlow` each frame, so
     the glow rises with the stars. A new window-like piece gets the same pane treatment there.
   - `lantern` and `lamp` add a fire light in `render/environment/chunks.js`. Fire lights are pooled near the
     player, so never use them for windows.
9. **Region and season change the palette, not the shapes.** Keep one set of rules for how a
   house is put together, and change its materials and trim by region:
   - winter: snow on every ledge, sill and roof edge, red brick window frames and red planters;
   - desert: white cubic houses with flat roofs and outside stairs;
   - harbour or marsh: houses on stilts over water;
   - blossom: pink trees in front, and roofs with a curved edge.
   Extend `VILLAGE_STYLES` by biome. Don't fork the builder.
10. **Every house type has one idea you can name from across the street.** A village is a mix of
    types, not one box rolled many times:
    - **cottage**: wide and low, symmetric front, a cross gable over the door, two dormers, red
      frames and flower boxes (the Cozy Winter House);
    - **tower house or grain silo**: about 5 × 5 and four storeys, a stone base, white plaster in a
      dark frame with diagonal braces in the top storey, and a working detail at the gable: a hoist
      beam with a chain and a hanging lantern;
    - **windmill farmhouse**: a timber mill tower with sails over a lower farmhouse wing;
    - **fortified manor**: a stone hall with a steep roof and dormers, crenellated square turrets at
      the corners and an entrance tower, standing on its own terrace;
    - **log cottage**, **stucco house** with an outside stair, **shop** under a striped awning and
      **stable**, for their regions and quarters.
    A tall, narrow building earns its height with that gable detail and a lit top. Never place two
    of the same type facing the same way side by side.
11. **Plant it in the ground.** Give the house a plinth, plants along the foot of the walls, a path
    to the door and a lantern on a post at the path's end. A house never sits on a bare flat
    square. `emberglade-villages` covers the ground around it.

## Interiors: every room has a job and a focal point

The collage is the standard: hallway, living room, landing, attic, kitchen, bathroom, bedrooms and
dining room. Each room is recognisable at a glance.

| room | what names it | focal point |
|---|---|---|
| hallway | the staircase as a feature, a rug, books stored under the stair | the stair |
| living room | two seats facing across a low table with candles, a plant by the window | the window |
| landing | a railing, candles on it, a painting | the painting |
| attic | bookshelves down both sides, a ladder, an armour stand | a round window and a hanging lantern |
| kitchen | a counter with cabinets above, a stove, a sink | a chequered stone floor |
| bathroom | a tub, a shelf with candles | a picture over the tub |
| bedroom | a bed with a headboard, a bedside table with candles, plants by the window | the bed |
| dining room | a long table with chairs down both sides, candles and plates | the table |

Rules:
- **Group furniture into sets**, such as seat, table and seat, or bed and bedside table. Never
  scatter single pieces round the edge.
- **Keep a clear walking line** from the door to the stairs. Villagers path through these rooms
  (`game/settlements/routines.js`), so a blocked line strands them.
- **Every room has its own light** and one thing hung on the wall.
- **The floor changes with the room:** wood in living rooms, stone tiles in the kitchen and
  bath, a rug in the hall.
- **Furniture is also villager behaviour.** `routines.js` reads the plan's objects: `bed` is
  where they sleep, `chair` is a seat, and `table`, `shelf`, `cabinet` and `chest` are furniture.
  A new furniture piece must be added to `KINDS` there, or villagers will ignore it.

Pieces the interiors need but that don't exist yet: sofa or bench, rug, painting, counter, stove,
tub, hanging lantern, barrel, crate, potted plant and candles. `shelf`, `cabinet`, `table`,
`chair`, `bed`, `chest`, `lamp` and `lantern` exist already.

## Translating a Minecraft build

- **Plan block for tile.** Copy the footprint one Minecraft block to one tile.
- **Count floors, not blocks, for height.** A Minecraft floor (usually 4 to 5 blocks with its
  ceiling) is one Emberglade storey. The building kit expands each room storey into two one-block layers.
- **Details smaller than a block become voxels inside a piece.** Stair blocks used as sills,
  trapdoors as shutters, fences as railings and buttons as studs can't be placed as pieces. They
  are carved into a piece's own `Vox` model: the window model carries its frame, sill and
  shutters. If the detail must be placeable on its own, make it a thin new piece.
- **A palette becomes a colour function.** A Minecraft wall of mixed stone, mossy stone and cracked
  stone becomes a `Vox` colour function `(x, y, z) => hex` over three or four tones, stable by
  position. `GRAYS[(x + y * 2 + z) % 3]` in `models.js` and `brick()` in `homestead.js` are
  examples. Never use one flat colour per piece.

## The code

- Extend `StructureGenerator` for a new site. Give the site its own file and implement `layout(plan, ...args)`.
  Use `generate()` from the site descriptor so the compiler checks pieces and layer limits.
- Use `timberHouse()` from `building-kit.js` for an occupied building. It applies `InteriorDesigner` and reserves stair space.
  Choose the room's purpose with the `interior` option. For an authored room, place fixtures clear of every entrance and landing.
- Use `StairLayout.outdoor()` for broad approach stairs. Match each terrain rise to the stair piece.
  Test ascent and descent in the game. Include a path along the seam between two lanes.

- **`Plan`** (`world/settlements/structures.js`) holds cells keyed `"x,z"`. Each cell is `{ obj, floor, roof,
  up }`, and `up[level]` holds the storeys above the ground.
  - `plan.put(x, z, level, obj, floor, roof)` sets one cell;
  - `plan.level(x, z, l)` returns any storey's cell;
  - `placed(t, extra)` makes a built object, `{ t, placed: true, rotation? }`;
  - rotation is 0 for +x, 1 for +z, 2 for -x and 3 for -z (`facing(dx, dz)`).
- **`timberHouse(plan, { x0, x1, z0, z1, front, storeys, style, gableFront, furnish, chimney,
  porch, hollow, jetty })`** returns `{ door, cell(u, v, l), at, dirV, w, d }`.
  - Local `u` runs across the front and `v` from the back wall (0) to the front wall (`d - 1`), so
    one builder serves all four facings.
  - `chapel`, `guildHall`, `inn` and `barn` are built on top of it. New building types should be
    too.
- **`roofOver(plan, x0, x1, z0, z1, level, mat, ridge)`** lays roof courses: slope, corner, ridge
  and peak pieces.
  - The materials are `castle` (slate), `clay` and `shingle` (`world/settlements/castle-roofs.js`).
  - Each tier rises one tile, and `ROOF_TOP` (5) caps a roof at an 11-tile span.
- **Pieces fill the tile they stand on.** `FILLS_TILE` in `render/environment/chunks.js` lists the wall
  pieces: wood, stone, brick, timber and coral walls, and the battlement.
  - Walls are `Vox` models of 4 × 6 × 4 voxels at size 0.25 (`render/engine/models.js` and
    `render/environment/homestead.js`).
  - Fittings (window, door, planter, lamp and furniture) use 8 voxels a tile and 12 a storey, at
    size 0.125.
- **A new piece touches up to six places:**
  1. the `OBJECTS` entry in `world/features/objects.js` (name, `solid`, `hp`, `tool`, `item`, `block`,
     `stairs`);
  2. its model, `m.set` or `add` in `render/engine/models.js` or `render/environment/homestead.js`;
  3. if it can be crafted, its item in `game/equipment/items.js` and its recipe in `game/equipment/crafting.js`;
  4. its villager meaning in `game/settlements/routines.js` (`KINDS`);
  5. how it looks from far away in `render/environment/distant.js`;
  6. its build outline in `render/engine/piece-outline.js`, when its outline is not a plain box.
  Search an existing piece (`planter` is a good one) across `src` and match every hit.
- **Saves and ids.** Generated settlements are rebuilt from the seed, but a piece the player has
  placed is saved by its id. Never rename an existing piece id. Add a new one, like the roof
  courses kept their old `castle_` ids.

## Verify, every time

1. **It builds in Node.** Plan the settlement and count its cells for the building you changed.
   `planSettlement(seed, cellX, cellZ, natural)` is exported from `world/settlements/structures.js`.
2. **Look at it in the game.** Start `dev-second` (port 5183) and open a never-used
   `*.localhost` name (see the dev-page memories). `?play` skips the menu, and
   `window.__emberglade` exposes `game`, `camera` and `setView`. Walk or teleport to a village,
   and look at the building:
   - from the street at a 3/4 view;
   - from the close follow camera, the way a player sees it;
   - at **night**;
   - inside, through each room.
   Read the console for errors.
3. **Run the tests** from PowerShell at `D:\`, never Git Bash `/d/`. The suites that read plans
   are `homestead`, `castle-gate`, `castle-defences`, `settled-memo`, `roads`, `guild`, `garrison`,
   `attack-villagers` and `npc-dialogue`. Some flake under load; rerun those alone before blaming
   the change.
4. **The working tree is shared.** Make surgical edits, keep line endings and never stage early.
   The same rules as the other Emberglade skills.

## Taught from (the user's references, December 2026)

- The winter house exterior, and the hallway, living room, landing, attic, kitchen, bathroom,
  bedroom and dining room collage (screenshots the user shared).
- wheaten_minecraft "Castle Village" days 2 and 9: the hillside timber house on a retaining wall,
  and the windmill farmhouse with a pergola and a stepped garden wall.
  https://www.instagram.com/p/DdW4V2aI2ss/ and https://www.instagram.com/p/DgAt8Mky3ov/
- glowberrynights, the lighthouse: a stone base with a lit doorway, and night lighting.
  https://www.instagram.com/p/DgZ0w0IvVd2/
- A second creator grid (screenshot, 2026-12-04):
  - the Cozy Winter House front: gold planks, red window frames and flower boxes, white snow
    bargeboards, two dormers and a capped chimney;
  - a "Grain Silo" tower house: stone base, white plaster in a dark braced frame, and a hoist beam
    with a chain and hanging lantern at the gable;
  - a fortified stone manor with crenellated corner turrets on terraced hills.
- The creator grid the user shared: a stable under blossom trees, a shop with a striped awning, a
  stucco house with an outside stair, a log cottage with two chimneys, a red stilt house over
  water, and a blossom shrine.
