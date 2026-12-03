# Single World Map — Design

Date: 2026-12-02
Status: approved in chat, awaiting spec review

## Goal

Replace the endless, biome-scattered world with **one finite world** split into **named regions** with
clear borders and one level band each. Every player starts in a Lv 1–20 region. A real road network
joins the regions, and the big map is rebuilt in the style of an Odyssey-era RPG world map: calm,
legible, and smooth.

Only the *style* is borrowed (region borders, level badges, red outline on dangerous regions, a quiet
HUD). All names, art and content stay original to Emberglade.

## Decisions taken

| Question | Decision |
|---|---|
| World / Rules steps in new game | Both removed |
| World extent | Finite, ~10,240 × 10,240 tiles, ocean at the edge |
| Level range | Keep Lv 1–940; each region gets a narrow sub-band |
| Old saves | Migrate the character into a new world; buildings and world progress are lost |

## Phases

The work ships in four phases. Each gets its own implementation plan and is playable on its own.

1. **World & regions**: new-game flow, finite world, region partition, levels, start area, old-save migration
2. **Roads**: region-to-region road network
3. **Map HUD**: Odyssey-style big map, region names and badges, legend, icons
4. **Smoothness**: big-map redraw-on-change, worker-side region raster, main-thread sampling removed

Migration is in phase 1, not phase 4. A v2 world can't load a v1 save, so the two must ship together.

---

## 1. New-game flow

- Steps become **Mode → Character → Difficulty → Begin**. `worldStep()` and `rulesStep()` are removed
  from `src/ui/frontdoor.js`, along with their step-bar entries.
- Rules come from `rulesFor(difficulty)` (`src/game/rules.js`). `RULE_FIELDS` stays because the in-game
  menu (`src/ui/menu.js`) still reads the rules; only the new-game sliders go.
- The seed box moves to the Begin step, behind a small **Advanced** disclosure. It is empty by default
  (random seed).
- `worldType` is no longer chosen. New saves record `worldVersion: 2`. `WORLD_TYPES` shrinks to the one
  `CLASSIC` parameter set that the v2 generator reads (deleting the other seven is fine).
- `src/world/preview.js` (the world-type preview maps) is removed if nothing else uses it.

## 2. Finite world

- Bounds: tiles `x, z ∈ [-5120, 5120)`. `WORLD_HALF = 5120` is exported from `worldgen.js`.
- Land shape (revised 2026-12-02 at the user's request): an original **Aegean-style sea world**.
  AC Odyssey is a style reference only; its map is not copied. Each seed lays out:
  - a **mainland** along one side, pushed out in 3–5 peninsulas with gulfs between them
  - up to 11 **big islands** in the inner sea, each a stretched dome with a ragged coast, most of
    them a country (region) of their own
  - the **starter island** (radius ~1250 tiles), kept apart from the mainland by a channel of sea
  - **islets** strewn in the open water
  
  Everything past ~78% of `WORLD_HALF` sinks under sea. The layout comes from `layLands(seed)` in
  `worldgen.js`.
- Past the bounds is deep ocean. The player, boats and flying mounts are stopped at the edge by a
  soft wall: speed is clamped, with a short "The sea grows too wild to go on" toast. No visible
  geometry.
- Frost and heat centres are no longer separate noise climates. They come out of the region levels
  (§4): the late tiers go to the far north and far south.

## 3. Region partition

Built once per seed, inside the `Worldgen` constructor. It is deterministic and pure, so the map worker
builds the same thing on its own.

- **Cell grid.** The world is sampled on a 32-tile cell grid (320 × 320 = 102,400 cells). Each cell
  records land/sea and a region id (`Uint8Array`).
- **Seeds.** About 45 land seeds are placed by seeded Poisson-disc sampling, kept only on land. They
  are relaxed with 2 Lloyd iterations so regions come out about the same size. Each land cell goes to
  its nearest seed by a **noise-warped distance**, so borders curve naturally instead of running
  straight.
- **Clean-up.** Each region must be one connected piece: stray fragments join the neighbour they touch
  most. Islands too far from any seed join the nearest coastal region, so a region may hold a coast
  plus its offshore islands.
- **Exactly 33 land regions.** After clean-up, the smallest region merges into the neighbour it shares
  the longest border with. This repeats until 33 remain. If a seed's land is so small that fewer than
  33 regions exist, the largest region is split in two (2-means on its cells) until there are 33. The
  count is always exact, which the tier table in §4 depends on.
- **Sea regions.** Sea cells within ~600 tiles of land belong to the coastal land region next to them,
  and share its level. Open water beyond that is split into **3 open-sea regions**, which make up the
  ocean tier.
- **Tile lookup.** `regionAt(x, z)` reads the cell grid, with a warped sub-cell lookup near borders so
  the borders are smooth at tile scale. This is O(1) and replaces `tileRegionId()`.

Data per region: `{ id, name, tier, min, cap, biome, centroid, cells, neighbours[], capital }`.

## 4. Levels and biomes

**36 regions = 12 tiers × 3 regions.** Each tier keeps its existing band from `REGIONS`
(`src/world/regions.js`), split into three sub-bands:

| Tier (biome) | Band | Regions get |
|---|---|---|
| meadow | 1–35 | **1–10**, **10–20**, 20–35 |
| blossom | 36–95 | 36–55, 55–75, 75–95 |
| autumn | 96–160 | … thirds … |
| … | … | … |
| volcano | 881–940 | 881–900, 900–920, 920–940 |

Sub-bands touch at their edges (10/10, 20/20) on purpose, so stepping from one region into the next
feels continuous. Odd thirds round to whole levels; the exact table lives in `regions.js` as data.

**Assignment.**

1. Pick the **start region**: the land region nearest the continent's land centroid with no sea region
   next to it (fall back to the nearest one at all). It gets meadow 1–10.
2. Run a Dijkstra pass over the region adjacency graph, with edge weight = centroid distance, to rank
   every other land region by distance from the start.
3. Walk that ranking and hand out land tiers in order: meadow (the two remaining meadow slots go to the
   start region's nearest neighbours, so **both Lv 1–20 regions touch each other**), then blossom,
   autumn, pine, sand, canyon, mountain.
4. The last 12 land slots are snow, winter, ash, volcano. Of the remaining far regions, the
   **northern** ones (lower z) get snow then winter, and the **southern** ones get ash then volcano.
   This gives the frozen north / burning south layout.
5. The ocean tier goes to the 3 open-sea regions, nearest the start first.

Neighbour rule: the generator swaps tier assignments while that reduces the number of
neighbouring pairs more than **2 tiers** apart. This is best effort for the world as a whole, but
**guaranteed** for the two Lv 1–20 regions, which are never moved and never border anything above
autumn. A Lv 15 region therefore never borders a Lv 600 one; two far-off mid regions may
occasionally differ by 3 tiers.

**Biome.** A region's tier sets its **base biome**. Local terrain can still override it: mountains
rise above the snow line, canyon landforms, volcano cones inside volcano regions, beaches, rivers. These
replace the global `frost` / `heat` climate fields and the temp/wet biome noise in `worldgen.js:845-871`.
Small inner variety (a blossom grove inside a meadow region) comes from a weak noise that may only pick
the **same or the previous** tier's biome. That never changes the region's level.

**Creature levels.** Levels come from the **region**, not the biome:

- `wildSpawnLevel(biome, kind, playerLevel)` becomes `wildSpawnLevel(region, kind, playerLevel)`.
  Its clamping logic stays the same but reads `region.min` / `region.cap`. All 8 call sites in
  `game.js` and the one in `raids.js` pass `gen.regionAt(x, z)`.
- `regionOf(biome)` stays for content that is keyed by biome (mythics, keepers, weapons).
- Each Twelve guardian lives in its tier's **top** region (the highest third) and keeps its level cap.

## 5. Start area

- `friendlyGround()` / `wildSpawn()` / `storySpawn()` / `exploreSpawn()` all limit spawning to the
  **start region (Lv 1–10)**. They search out from its centroid for dry, flat ground. They never fall
  back to (0,0) or to another region.
- The start region and the Lv 10–20 region both lie on the **starter island**. Its land is always cut
  into at least two regions, and the start is the gentlest of them.
- Hesper's camp (`planCamp`) is in the start region. The City of Beginning (`planBeginningCity`) is in
  the **Lv 10–20** region, on open meadow, so it is on the starter island as well.
- Mountains sink to hills toward the heart of meadow and blossom regions, and keep their full height at
  region borders. Ranges therefore tend to divide regions, and the start stays gentle.
- **Velaris** (the Great Exile Pardon City) stands in high country: the Lv 401–500 mountain regions
  first, nearest the start first, then canyon, then sand.
- Guarantee checked by tests over 8 seeds and every mode: spawn tile ∈ start region, and start
  region band = 1–10.

## 6. Region names

Each tier has a curated pool of about 8 original, short, easy-to-say names. Each world picks 3 per tier
by seed, with no repeats. Names are one or two words, with an optional "The".

| Tier | Example pool |
|---|---|
| meadow | Greenhollow, Willowmere, Brightvale, Clovershire, Meadowmoot, Sunfold, Dewhaven, Larkfield |
| blossom | Petalwick, Rosehearth, Bloomvale, Honeymere, Silkglade, Lilyreach, Fairbough, Soft Hills |
| autumn | Amberwood, Foxglen, Emberleaf, Rustvale, Copperfall, Harvest Reach, Ochre Downs, Hearthwood |
| pine | Duskpine, Thornreach, Needlemoor, Darkbough, Wolfwood, Mossmarch, Timberdeep, Grey Pines |
| sand | Goldsands, Dunehold, Sunscar, The Dry Sea, Sandmere, Mirage Flats, Scorchway, Saltpan |
| canyon | Redspire, The Sunken Steps, Clayfang, Gorgehold, Rustcliff, Broken Mesa, Hollowgate, Dustvein |
| mountain | Stoneholm, Highcrag, Iron Peaks, Cloudhorn, Eaglerest, Granitefold, The Teeth, Skyreach |
| ocean | The Shattered Sea, Stormdeep, The Drowned Reach, Whalesong, Grey Expanse, Tidewild |
| snow | Frostmarch, Whitepeak, Rimeholt, Snowveil, Icefang, Coldharbour, Silent White, Hoarvale |
| winter | Everfrost, The Pale Wastes, Glacierheart, Deepwinter, Frozen Crown, Shiverfen |
| ash | Cinderfall, Ashveil, Smokemoor, The Grey Burn, Soot Hollows, Charwood, Embermarch |
| volcano | Cindermaw, Firecrown, The Molten Heart, Dragonsrest, Blazepeak, Ashen Throne |

`src/ui/map-tiers.js` `REGION_LORE` / `regionPlaceName()` are replaced by these pools, which live in
`src/world/region-names.js`. The current place names of villages, castles and dungeons
(`placenames.js`) stay as they are.

## 7. Roads (phase 2)

- Each land region has a **capital**: the settlement nearest its centroid. If none exists, a village is
  forced there.
- **Graph.** Join capitals of neighbouring regions with a minimum spanning tree, then add the shortest
  ~30% of the remaining neighbour edges so the network has a few loops.
- **Routing.** A* on a 16-tile cost grid, limited to the two regions' bounding box plus a margin.
  - Cost goes up with slope.
  - High peaks are not allowed.
  - Water is not allowed, except in straight runs of ≤ 24 tiles, which become **bridges**.
  - Existing roads cost less, so routes merge into trunk roads.
  - The path is smoothed with the existing Chaikin pass in `roads.js`.
- **Village spurs.** Every other village gets a spur to the nearest road point within 600 tiles.
- **When it's built.** The whole network is computed once per seed, in a worker at world start, and
  cached in memory (it isn't saved). It replaces the nearest-2-villages linking in `roads.js`. Road
  rendering (3 wide, lanterns every 28) is unchanged.
- Sea regions have no roads.

## 8. Big map HUD (phase 3)

The goal is less on screen and more legible.

**What is shown at each zoom.**

| Zoom | Shown |
|---|---|
| Far (whole world) | Terrain colours, region borders, **region names in large serif capitals with a level badge** (e.g. `WILLOWMERE ⛨ 10–20`), the player, quest markers |
| Mid | Same, with the names smaller; capitals, cities and dungeon icons fade in |
| Near | Names hidden; every icon category that's switched on, with labels on hover only |

**Borders.**

- Thin gold borders around every region.
- Regions whose `min` is more than 10 levels above the player get a **red** border and a red badge.
- Hovering a region makes it **glow**: its whole area is highlighted (brighter fill and a glowing border),
  so the player sees exactly what land it covers.

**Fog.** Undiscovered regions are a dark, hatched veil. The name shows, but the badge reads `??`.

**Icons.**

- One consistent icon set, drawn from `src/ui/icons.js`.
- Icons are spaced on screen so none overlap. Overlapping icons of the same category merge into one
  icon with a count.
- Text labels are removed from the default view; they appear on hover only.

**Controls.**

- The six filter buttons (Tiers/Fog/Quests/Sites/Dungeons/Towns) and the 12-row level-tier list are
  removed.
- A single **Legend** button (key `L`) opens a panel listing the icon categories with toggles. The
  toggle states are kept in settings.
- A **region card** sits in the bottom right on hover or click: region name, tier, level band,
  discovered-sites count `7 / 12`, and the guardian if one has been found.
- A thin bottom row of key hints: `Drag Pan · Scroll Zoom · L Legend · M Mark · C Center · Esc Close`.
- A small compass sits in the top right. The scale bar and the `3,840 × 1,834 tiles` readout are
  removed.

**Frame.** The map stays full-screen. Pan stops at the world bounds plus a margin. The furthest zoom
fits the whole world on screen.

## 9. Smoothness (phase 4)

- The map redraws only when something changes: pan, zoom, hover, a marker update, or the player moving
  more than 1 screen pixel. The 250 ms idle redraw (`bigmap.js:331`) is removed.
- The worker renders the **whole-world base image** once per seed (terrain colour plus region fill) at
  1 px = 32 tiles, and keeps it. Far zooms draw this image straight away. Nearer zooms use the existing
  chunk pipeline.
- Region borders come from the worker as a single vector `Path2D` (cell edges traced and smoothed) and
  are stroked each frame. No per-pixel border canvases.
- The fog mask is one offscreen canvas at cell resolution, updated as cells are discovered, instead of
  being rebuilt cell by cell each frame (`drawFog`).
- These main-thread samplers are deleted, now that region data answers them: `anchorForCell`,
  `regionBoundsAround`, `buildRegionHighlightPixels`.
- Target: the open map holds 60 fps while panning on the dev machine, and is idle (no redraws) when
  untouched.

## 10. Old-save migration (phase 1)

A save without `worldVersion: 2` is v1. When it loads:

1. A one-time dialog: *"The world has changed. Your hero travels to a new land, keeping level, skills,
   gear and pack. Buildings, map progress and quests in progress stay behind."* It has one button,
   **Travel**. There is no cancel, because v1 worlds can't be loaded any more.
2. **Kept:** level, xp, skills, stats, inventory, hotbar, equipped gear, wardrobe, gold, guild rank,
   titles, questlines, main story progress, journal, the Twelve's seals taken, vehicles owned
   (re-placed beside the spawn; known limit: boats land on dry ground), and mercenaries (re-placed
   beside the spawn).
3. **Reset:** seed (a new random one), fog, map marks, placed blocks and buildings, Hesper's camp and
   the cities (re-planned), territory, raid, disaster and wanted state, villager jobs, world-story
   quests, encounters, and the spawn point.
4. The save is rewritten as v2 straight away, so the dialog never shows again.
5. Cloud sync: `cloud-sync.js` compares `seed`. A migrated save looks like a new seed, so the migrated
   copy must win over the old cloud copy. The fix is to compare `worldVersion` first.

The exact kept/reset field list is pinned in the phase-1 plan, against `game.js:806`'s save shape.

## 11. Testing

Unit tests (Vitest, run from PowerShell at `D:\`):

- **Partition, over several seeds** (5–8 per test, to keep the suite fast):
  - Deterministic.
  - Every in-bounds land cell has a region.
  - Each region is connected.
  - 33 land + 3 sea regions.
  - No region is under the size floor.
- **Levels:**
  - The start region is 1–10.
  - Its neighbour is 10–20, and the two touch.
  - Bands are monotone along the Dijkstra ranking.
  - The ≤ 2-tier neighbour rule holds for the two starting regions.
  - The union of bands covers 1–940.
- **Spawn:** spawn ∈ start region for every mode, over 8 seeds.
- **Creatures:** `wildSpawnLevel` stays inside `[region.min, region.cap]`.
- **Roads:**
  - Every land capital reachable from the start capital, by land or by bridges, except island
    regions.
  - No route over the slope limit.
- **Migration:** a v1 fixture save becomes v2 with the kept fields the same.
- **Front door:** steps = Mode, Character, Difficulty, Begin. Rules equal `rulesFor(difficulty)`.

Visual check in the Browser pane, on a never-used `*.localhost` name:

- Fresh world: the whole map is legible, start is in Lv 1–10, and red borders show on far regions.
- Panning is smooth.
- An old save migrates.

## Out of scope

- Region-specific quests or story rewrites beyond moving the existing prologue anchors.
- Hand-painted map art. The map stays generated, with the same colour palette, a cleaner frame and
  borders.
- Rebalancing creatures and gear. The 1–940 ladder is kept.
- Multiplayer and shared-world concerns.
