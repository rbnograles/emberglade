---
name: emberglade-castles
description: How Emberglade castles, towers, curtain walls, gatehouses, castle approach roads, keeps, great halls, lighthouses and watchtowers are designed to read as polished, how a castle grows from a single tower to a crowned citadel, and how that maps onto CastleCityGenerator, roundTower, curtain and the fortress tiers (src/world/settlements/castle-city.js, src/world/settlements/fortresses.js). Use when building or changing a castle, fortress, keep, tower, wall, gate, spire, battlement, lighthouse or castle road, when sizing a fortress tier, when laying out what raids attack, or when the user sends Minecraft castle references ("bigger castle", "ganito yung castle").
---

# Emberglade castles

The bar is the user's castle references (listed at the end). The main ones are:
- wheaten_minecraft's "Bigger and Bigger Castle" series, in which a castle grows from one tower
  to a crowded citadel;
- the castle that crowns the Castle Village;
- an anime-world castle approach between high walls and twin red-capped towers.

`castle()` builds a square inner curtain with six round towers (radius 2), one of three keeps,
and a shaped outer ward. A polished castle has a skyline, deep walls and an approach that makes
you look up.

**Where it stands (first remake, 2026-12-04).** The inner towers now differ: the twin towers at the
inner gate stand `INNER_TOWER + 1`, one rear corner `+ 2`, and one corner is crowned (open
battlements with a brazier, `roundTower({ crown: true })`) at `- 1`. The tower at (12, 12) stays at
`INNER_TOWER` with its spire, because a homestead test reads it. Every curtain's top storey is a
`corbel_wall` band under the battlements, and lanterns stand every fifth step up the approach.
The river town (part 1, `docs/superpowers/plans/2026-12-04-castle-river-town.md`) raised the citadel:
`INNER_WALL` 9, `INNER_TOWER` 14, `KEEP` 10, `GREAT_TOWER` 18. 18 is `TOP_LEVEL` (`worldstate.js`), the
highest storey the world keeps, so nothing may go higher without raising that cap. Wall walks are
`paving`, and `castleWallPosts` accepts either floor. The outer ward is a canal town: see
`canalAt`, `castleWater` and `townRow` in `castle-city.js`.
- **Draw distance:** past about 60 tiles the game draws only the far-land terrain, so a castle does not
  yet show on the skyline from the town or the road. A distant silhouette is a follow-up.

Still missing: buttress ribs, wall bases, cross loops, taller flared spires, the switchback approach,
the lake tower, the stage ladder, and the mine under the castle. The phased plan is
`docs/superpowers/plans/2026-12-04-world-remake-roadmap.md`. For the town below, see
`emberglade-villages`. For single buildings inside the walls, see `emberglade-buildings`.

## What makes a castle read as polished (do all of these)

1. **It grows in stages, and each stage is a complete castle.** The "bigger and bigger" series
   is a ladder, and it is the natural size ladder for regions and fortress tiers:

   | stage | what stands | fortress tier it fits |
   |---|---|---|
   | 1 | one square tower house, crenellated, 3 to 4 storeys | Outpost Palisade (1) |
   | 2 | a second tower and a gatehouse, joined by a wall | Watchtower Keep (2) |
   | 3 | a walled bailey with round drum towers at the corners and a gatehouse | Iron Bastion (3) |
   | 4 | a keep in the court | Obsidian Redoubt (4) |
   | 5 | a great tower, the tallest thing for miles, with a fire on top | Warlord Stronghold (5) |
   | 6 | a crowded crown: turrets on turrets, an inner ring and a second curtain | Unbound Citadel (6) |

   A low-level region gets a stage 1 or 2 castle. A high-level capital gets stage 5 or 6.
2. **Lay the footprint on the ground first.** "Smite Castle" begins as paved lines joining the
   points where the towers will stand. The towers go up first, then the walls between them. The
   generator follows the same order:
   1. the shape's perimeter and bastion points (`shapePerimeter`, `shapeBastions`);
   2. the towers;
   3. the curtains;
   4. the gate;
   5. the inner buildings;
   6. the dressing.
3. **One dominant tower and a varied skyline.**
   - Vary tower heights and radii, and make the keep or great tower the tallest by a clear margin.
   - Spires are steep and tall, about two to three times the tower's radius in height, and flare
     at the eave. They are the castle's signature from the village and from the far view
     (`render/environment/distant.js`).
   - Leave a few towers flat-topped with battlements, for contrast. `crown: true` gives one, with
     a campfire as its brazier (a real fire light at night).
   - Never six identical spires in a row.
4. **Walls are never flat.**
   - Run vertical buttress ribs every two or three tiles, the full height of the wall.
   - Give the wall a base: sloping, or arcaded with blind arches.
   - Put a band of corbels (machicolations) under the parapet, and battlements on top.
   - Pierce it with arrow loops; the Castle Village uses cross-shaped ones.
   - Run a wall walk behind the parapet, and let vines and moss climb the lower courses.
   - Pieces that exist: `battlement`, `slit_window`, `corbel_wall`, `arch_pilaster`,
     `banner_wall`, `crest_wall`, `rose_window`, `stone_arch` and `stone_pier`.
   - `curtain` and `shapedCurtain` lay `corbel_wall` (turned outward, arrow loops between) as the
     top course of every curtain, the village town wall included. It is a 0.125-voxel piece and
     costs about four times a plain wall's quads, so keep it to one course.
   - Pieces that are missing: a buttress rib, a cross loop and a blind arch.
5. **One palette per castle, in mixed tones.** Each castle has one stone in three or four tones,
   one roof colour shared by every spire, and one window glow. The references show three:
   - blue-grey stone with dark brown spires: the Castle Village and Stark;
   - near-black stone with red spires and red-glowing windows: Smite;
   - pale stone with red caps: the anime castle.
   `CASTLE_STYLES` pairs the wall, spire colour and roof. Add palettes there by region, and give
   wall pieces a mixed colour function, not one flat grey.
6. **Windows have depth and glow.**
   - Windows sit deep, with stone surrounds and mullions.
   - Keeps get tall pointed windows in bays.
   - At night the windows glow, the great tower burns braziers at its top, and the lantern room
     of a lighthouse shines.
7. **The approach is part of the castle.** The castle stands on the hill above the town.
   - The road up is a switchback stair with landings, held by stepped retaining walls on the
     downhill side, with battlemented parapets and lanterns at each landing. Build it with the six
     passes in `emberglade-villages`.
   - The gate is flanked by twin towers.
   - The final run is straight, between high walls, toward a tall round tower, so the player
     walks in looking up.
8. **The inside is walkable and has rooms worth reaching.**
   - Wall walks are corridors with lanterns, and tower stairs reach every level
     (`walkDoorsShaped` opens doors from towers onto wall walks).
   - The gatehouse has a passage under its rooms.
   - The great hall is a room, not an empty box. The anime trailer's round library hall is the
     model: tiers of shelves ringing a central dais, candles and a crowd. That shape also fits
     throne rooms and, later, dungeon halls.
9. **Towers and lighthouses are landmarks.**
   - **Lake tower:** corner buttresses that widen at the base, wooden shuttered windows, a
     corbelled gallery under battlements, a glowing lantern room and a steep slate pyramid roof
     with a finial.
   - **Sea lighthouse:** a tapering round tower in spiral red and white bands, a gallery ring, a
     glass lantern room under a dark dome, standing on a rocky islet. Its stone plinth has a lit
     doorway.
10. **Seen at dusk.** Most of the references end on a sunset or night shot: dark stone against an
    orange sky, with fire on the towers. Check every castle at dusk, which is also when raids
    come.
11. **The castle and its town are one composition.** (featherfamous, "Forever world".) From the
    castle's wall walk the eye falls straight onto the town below:
    - The castle sits on the high ground at the town's edge, and its wall walk is a wide paved
      promenade between towers, each tower under its own conical spire, reached by wooden stairs.
    - The town below is packed tight along a river, with canals and arched bridges. Its roofs
      mix colours (teal, orange, red, slate), and chimney smoke rises over it.
    - Beyond the town wall, fields spread out in a patchwork of irregular plots, each ringed by a
      low curving fieldstone wall, crossed by winding dirt roads. Far off, another castle stands
      on the skyline, so the realm reads as many such towns.
    - **What lies under the castle:** a timber doorway in the castle's undercroft, with chests
      beside it, opens into a mine: a crystal cavern (amethyst clusters that glow) and a deep
      shaft with timber walkways, hanging chains and lanterns. Carry this into dungeons: the way
      down starts inside the castle.

## The code

- Extend `StructureGenerator` for new castle types. Use `building-kit.js` for towers, curtain walls and roof courses. Check the wall-to-roof join from below.
- Use `StairLayout.outdoor()` for the approach. Test walking up and down along a tile seam. Inside towers, keep the turn and landing free of fixtures, then climb consecutive flights with normal movement.

- **`CastleCityGenerator.layout()`** (`world/settlements/castle-city.js`) builds, in order:
  1. the inner yard, its curtain (`curtain`, `INNER_WALL` = 7 storeys) and the gate block;
  2. six round towers (`INNER_TOWER`);
  3. the keep, from `KEEPS.palace`, `KEEPS.donjon` or `KEEPS.hall`, chosen by `castleDesign`;
  4. two town houses, the guild board, a pen and a well;
  5. the shaped outer ward (`outerWard`: outer curtain, bastions, `grandGate`, ward plots).
  Its heights are constants in storeys: `OUTER_WALL`, `OUTER_TOWER`, `GATE`, `GATE_TOWER`,
  `INNER_WALL`, `INNER_TOWER`, `KEEP`, `KEEP_TURRET` and `GREAT_TOWER`.
- **`roundTower(plan, cx, cz, r, top, { wall, spire, doors, fight, square, roof })`** draws a round
  or square tower.
  - Only the cardinal faces are pierced: a window on each at the top storey and arrow loops every
    third storey below. A stair spirals up inside. On top goes a spire, a hip roof (square
    towers) or a `ballista_mount` or `cannon_mount`.
  - The spires are `spireId(colour, radius)` from `world/settlements/castle-roofs.js`: colours `''`, `'_red'`
    and `'_teal'`, radius 1 to 3.
  - A taller or flared spire is a new model and a new id. Keep the old ids, because saves and
    tests name them.
- **Fixed anchors.** `CASTLE_LOOKOUT`, `GUILD_BOARD.castle`, the royal hoard spot and the
  `castleTowers` and `castleWallPosts` outputs are read by other modules: lookouts, defences, the
  garrison and the guild. Move them only together with those modules.
  - `render/environment/defences.js` draws the tower weapons.
  - `castleGround` gives the hill under the castle, the cliff apron out to `CASTLE_CLIFF_EDGE`.
- **Fortresses.** `world/settlements/fortresses.js` places 48 named fortresses in six `FORTRESS_TIERS`, from
  Outpost Palisade (Lv 12, radius 21) to Unbound Citadel (Lv 650+, radius 33).
  `buildFortressStructure` reuses `Plan`, `roundTower` and `roofOver`. Grow its layouts by the
  stage table above. Bump `FORTRESS_LAYOUT_VERSION` when the layout changes.
- **Raids.** `game/simulation/raids.js` sends creature raids at dusk (`RAID_DUSK`) every `RAID_EVERY` days.
  Raiders spawn `RAID_SPAWN_RADIUS` tiles from the target. A raid that breaks through counts toward
  `MAX_RAID_BREAKS`, and past that the world crumbles. So walls, gates and wall walks are
  gameplay, not scenery:
  - gates make choke points;
  - wall walks are where defenders stand;
  - lantern lines show the player where the walls are in the dark.

## Fortresses, raid areas and dungeons: what carries forward

The user is teaching these next. Each will get its own skill when its references arrive. Until
then:
- **A fortress is a castle at a stage** (rule 1), dressed by its region's palette.
- **A raid area is the approach and the walls seen as a fight:** where raiders come from, where
  they are slowed, and where the defender stands.
- **A dungeon hall borrows the great hall** (rule 8). Dungeon floors are laid out in
  `world/features/dungeons.js` (`buildDungeonStructure`, `buildCaveFloorLayout`).

## Verify, every time

1. **It plans in Node.** Plan castles for a few seeds:
   - check that the towers stay inside the shape and that every tower door meets a floor;
   - check that the anchor spots (`CASTLE_LOOKOUT`, `GUILD_BOARD.castle`) are still open floor.
2. **Look at it in the game** on `dev-second` (port 5183), on a never-used `*.localhost` name with
   `?play`:
   - from the village below and from far off, for the skyline;
   - from the close follow camera, walking the approach, the gate and the wall walk;
   - at dusk and at night.
3. **Run the tests** from PowerShell at `D:\`. The suites are `castle-gate`, `castle-defences`,
   `garrison`, `guild`, `settled-memo` and `raids`, plus the fortress and dungeon suites when
   those change.

## Taught from (the user's references, December 2026)

- wheaten_minecraft "Bigger and Bigger Castle":
  - Day 7, Stark Castle: a tower house, then a gatehouse, then a bailey with drum towers, then
    the keep, then a great tower with braziers. Ribbed walls, deep windows and a wall-walk
    corridor. https://www.instagram.com/p/DXM9T4PjbAh/
  - Day 11, Smite Castle: the footprint first, and black stone with red spires. Only the first
    16 seconds could be watched. https://www.instagram.com/p/DadkyJANAUa/
- wheaten_minecraft "Castle Village":
  - Day 6: the switchback approach in six passes, the lake tower and the castle seen from above.
    https://www.instagram.com/p/Dee554qtx5w/
  - Day 9: blue-grey walls with cross loops and brown spires.
    https://www.instagram.com/p/DgAt8Mky3ov/
  - Day 8, from above (screenshot grid, 2026-12-04): the inner court ringed by round towers, every
    one under a tall dark-brown spire, so the castle reads as a crown from the air.
- featherfamous "Forever world day 2376": the castle wall walk over a packed river town,
  patchwork fields in curving stone walls, and the crystal mine under the castle. https://www.instagram.com/p/DgUzRtJAg6O/
- A fortified stone manor with crenellated square corner turrets on terraced hills (same grid):
  the stage 1–2 castle, and a village's manor house.
- iceenetwork Black Clover mod: the walled approach with twin red-capped towers and a tall round
  tower at the end, plus the round library hall. https://www.instagram.com/p/DgNY2mixZTg/ and
  https://www.instagram.com/p/Df_SWDlxPyE/
- glowberrynights: the spiral-banded sea lighthouse. https://www.instagram.com/p/DgZ0w0IvVd2/
