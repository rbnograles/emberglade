# World Generation, Regions, Landforms, Landmarks & Dungeons Rules

Source modules: `src/world/` (`worldgen.js`, `worldtypes.js`, `regions.js`, `columns.js`, `landforms.js`, `caveview.js`, `landmarks.js`, `structures.js`, `exile-city.js`, `dungeons.js`, `worldstate.js`), `src/game/dungeons.js`, `src/game/game.js`.

> **Also follow:** [world-scale-distribution](../../world-scale-distribution/SKILL.md) for continental spread and `BigMap` visibility rules.

---

## 1. World Scale, Coordinates & Versioning

- **Scale & Heights (`worldgen.js`, `columns.js`, `worldstate.js`, `game.js`):**
  - Overworld spans continents across tens of thousands of tiles (`BigMap` zoomed-out scales ~`61,440 × 29,344`).
  - `BLOCK = 0.5`, `PLAYER_HEIGHT = 1.5`, `HEADROOM = 2`, `BEDROCK = -30`, `STOREY = 1.5`, `TOP_LEVEL = 18` (up to 19 storeys), `BUILD_TOP = 64`.
  - `WATER_Y = -0.3`, `SWIM_DEPTH = 0.8` (depth `> 0.8` swum, shallower waded), `SNOW_LINE = 18` (`5` inside frost region).
  - Mountains cap at `h = 56`; seabed caps at `bed >= -28`; origin `(0, 0)` is lifted and mountain rise fades in from `r = 40..80` so spawns are gentle lowlands.
  - `EXPLORE_CELL = 128` tiles (world-map fog-of-war sector size); `DAY_SECONDS = 480` (8 minutes standard).
- **Harsh Regions (`worldgen.js`):** Exactly one `frostCentre` and one `heatCentre` per world around `REGION_DISTANCE = 4300` (`> 5600` tiles apart, picked for maximum land). `VOLCANO_CELL = 560` (60% chance where land + `heat > 0.12`).
- **8 World Types (`worldtypes.js`):** `continents` (`CLASSIC`), `isles`, `ocean`, `mainland`, `highlands`, `frostbound`, `emberlands`, `wildwood`.
- **Versioning Invariants:**
  - `GEN_VERSION = 6` in `game.js`: bump when terrain/shape changes so `needsRelocation(save)` moves old saves safely.
  - `DUNGEON_LAYOUT_VERSION = 2` in `world/dungeons.js`: bump when fixed dungeon spread changes so old saves re-spread `fixedDungeons` instead of keeping clustered coordinates.
  - `Worldgen.groundVersion` increments on `setGround()` to invalidate `BigMap` tile caches.

---

## 2. Region Progression Ladder (`src/world/regions.js`)

The 12 biomes form an explicit ordered progression (`REGION_ORDER`) with level caps and soft XP tapering:

| Order | Biome ID | Level Band | Tier | Twelve Guardian | Abominations? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `meadow` | `Lv 1–50` | Starter | `griffin` | No |
| 2 | `blossom` | `Lv 40–100` | Early | `kitsune` | No |
| 3 | `autumn` | `Lv 90–160` | Early-Mid | `leshy` | No |
| 4 | `pine` | `Lv 150–230` | Mid | `troll` | No |
| 5 | `sand` | `Lv 220–310` | Mid | `sphinx` | No |
| 6 | `canyon` | `Lv 300–400` | Mid-High | `minotaur` | No |
| 7 | `mountain` | `Lv 390–500` | High | `cyclops` | No |
| 8 | `ocean` | `Lv 480–600` | High | `kraken` | No |
| 9 | `snow` | `Lv 580–700` | Late | `jotun` | No |
| 10 | `winter` | `Lv 680–800` | Late | `mammoth` | No |
| 11 | `ash` | `Lv 780–880` | Endgame | `cerberus` | **Yes** |
| 12 | `volcano` | `Lv 860–940` | Endgame | `dragon` | **Yes** |

- **Territory Cap Rule (`allowsTerritoryLevel(biome, level)`):** Allows `level <= region.cap`, or `level >= 950` **only** where `region.abomination === true` (`ash`, `volcano`).
- **Soft XP Taper (`regionXpScale(playerLevel, biome)`):** Full `1.0×` XP up to `cap + XP_GRACE_LEVELS (25)`, then linearly tapers over `XP_TAPER_SPAN (150)` levels down to `XP_TAPER_FLOOR (0.25)`. Never affects quests or boss milestone XP.

---

## 3. Tile Build Precedence (`Worldgen.build`)

Strict priority order per `(x, z)` column:
1. `natural(x, z)` -> 2. `settlementAt` -> 3. `campAt` (Hesper) -> 4. `exileCityAt` (Velaris) -> 5. `twelveAt` -> 6. `landmarkAt` (unless `noLandmarks`) -> 7. `dungeonAt` -> 8. `roads.at` (only if none of 1–7 occupied, `!noRoads`, dry open ground) -> 9. `seaBasinLookup` (if saltwater & unsettled) -> 10. player `this.ground` overrides (preserving `h0`, `slabs0`).

---

## 4. 3D Landforms, Caves & Cave Camera

- **Landforms (`landforms.js`):** Only outside frost/heat/ice/lava/mountain/snow and `>= 200` tiles from origin (`SKIRT = 6`). 4 non-overlapping layers: `mesa` (`canyon`, cell 500), `plateau` (`table`, cell 380), `island` (`stacks`, cell 170), `stack` (`stacks`, cell 44). `settle()` enforces `HEADROOM = 2`.
- **Natural Caves (`worldgen.js`, `landforms.js`):** Carved where rock overhang has sufficient headroom; `chamber` zones (`CHAMBER_RISE = 5`) vs `passage` (`rise = 2`).
  - Natural caves spawn `CAVE`/`CHAMBER` tables (`glowcap`, `cave_spire`, `rock_crystal`, `rock_silver`, `rock_gold`, `rock_iron`, `rock_coal`).
  - Cave Hearts (`HEART_CELL = 64`, `HEART_CHANCE = 0.5`, `KEEPER_WAKE = 12`) spawn T3/T4 `treasure_chest` guarded by a golem.
- **Cave Visibility & Camera (`caveview.js`):**
  - `roofed` when `ceilingAbove - (feet + PLAYER_HEIGHT) <= ROOF_REACH (6)`.
  - `gloomAt` scales `0..1` by 0.25/tile away from open sky.
  - `cameraPivot` & `cameraSpot` keep `clear = 0.25` from rock in `0.125`-tile steps so rock occlusion never zooms the camera into orbit.

---

## 5. Landmarks, Settlements, Castles & Velaris

- **Landmarks (`landmarks.js`):** `LCELL = 96`, `LMARGIN = 12`, `CHANCE = 0.4`, `NEAR_ORIGIN = 200`, `PORT_CHANCE = 0.16` (on unused coastal cells). Types: `ruin` (`ruin_hearth`, `RUIN_RADIUS = 12` when restored), `cottage`, `lighthouse` (`LIGHT_RADIUS = 28` safe bed), `wreck`, `pier`, `port` (harbourmaster + 2 chests). Each landmark also places 1 buried `treasure_chest` 10–24 tiles away (`tier + 1`).
- **Settlements & Castles (`structures.js`):** `CELL = 192`, `MARGIN = 20`, `NEAR_ORIGIN = 90` (`roll < 0.3` village, `0.3..0.4` castle).
  - Villages (`VILLAGE_R = 19`): 4 quarters (`guildHall`, `chapel`, `inn`, `tower/field/orchard/barn`).
  - Castles: outer cliff `CLIFF_EDGE = 50`, outer curtain `WALL = 45` (`OUTER_WALL = 6`, `OUTER_TOWER = 10` ballistas, `GATE_TOWER = 12` cannons), inner citadel `W = 13`, 3 keeps (`palace`, `donjon`, `hall` up to `GREAT_TOWER = 16`).
- **Great Exile Pardon City of Velaris (`exile-city.js`):**
  - Planned once per world (`> 130` from origin, `>= 70` from camp, `>= 84` from settlements, `>= 42` from landmarks).
  - `EXILE_RADIUS = 18` (37×37 city, 4 corner towers + Grand Pardon Keep). `SANCTUARY_WARD_RADIUS = 21` enforces strict neutrality.

---

## 6. Dungeons, Map Visibility & Continental Scatter Rules

- **Mandatory Global Scatter Across the Whole Map (`world/dungeons.js`, `world/twelve.js`, `ui/bigmap.js`):**
  - **NEVER** cluster fixed dungeons, Twelve sites, Keepers, or regional quests near `(0, 0)` or onto one continent. Every world's features MUST be **scattered across the entire `~60,000 × 30,000` continental map** using distinct compass sectors, elliptical aspect ratio (`xStretch = 1.35`, `zStretch = 0.68–0.72`), and minimum pairwise separation:
    - **4 Known Dungeons** (`known:0..3`, slots `0..3`): 4 quadrants (`90°` apart), `minLevel: 1`, `minFar` `1200..13200`, `targetSep = 3200`, `15/30/50/75` floors, `baseLevel` `10/28/55/85`. Always discovered & visible across the entire World Map.
    - **12 Calamity Dungeons** (`calamity:0..11`, slots `4..15`): 12 sectors (`30°` apart), `CALAMITY_MIN_LEVEL = 100`, `minFar` `5500..21500` (elliptical `xStretch = 1.35, zStretch = 0.68`), `targetSep = 4500`, `50..100` floors, `baseLevel` `100..500`. Always visible across the entire World Map.
    - **Regional Procedural Dungeons** (slots `16..511`): `DCELL = 1600`, `DMARGIN = 160`, `DCHANCE = 0.38`, `NEAR_ORIGIN = 140`, `GUILD_MANAGED_RATE = 0.7`.
    - **12 Twelve Seal Sites** (`world/twelve.js`): `FIRST_FAR = 450`, `STEP_FAR = 360`, `sites: 200` clearance + harsh regions (`snow/winter` in frost, `volcano/ash` in heat).
  - **Showing World & Dungeons Scattered on `BigMap` (`src/ui/bigmap.js`, `src/game/dungeons.js`):**
    - When zoomed out across the whole world (`scale < 0.22` / `0.25`), `BigMap.drawMarkers()` MUST render the global continental spread cleanly across every continent and ocean: all **4 Known Dungeons**, all **12 Calamity Dungeons**, all **12 Keepers**, all **12 Twelve Seal sites** (once `story.done` or discovered), **Velaris**, **Rimeheart Tundra** & **Caldera of the Unmade**, **Uncharted discovered dungeons**, and **sector-spaced (`sectorSize = 4200`, up to 8 visible sectors) regional `!` contracts**.
    - Dense local grids only activate when zoomed in: regional Guild-managed dungeons (`scale >= 0.22`, `dReach <= 3200`), local towns/castles & teal landmarks (`scale >= 0.25`, `LABEL_REACH = 800`), with `reserveLabel()` collision checks preventing overlapping text piles.
    - `BigMap.playerMapSpot()` MUST project underground dungeon delvers (`game.dungeons.inside`) onto `(inside.returnX, inside.returnZ)` so pressing `M` underground never pans into `x >= 65536`.
    - Bump `DUNGEON_LAYOUT_VERSION` (`2`) whenever fixed dungeon scatter changes so existing saves re-spread instead of keeping old clusters.
  - Entrance footprint: `DUNGEON_RADIUS = 5` (`11×11` floor, `9×9` keep, south 3-wide arch, `dungeon_gate`, `dungeon_waystone`).
- **6 Dungeon Tiers (`DUNGEON_TIERS`):** `T1` (`D`, 10–25F) through `T6` (`SSS`, 80–100F, up to `starmetal_ore` & exclusive weapons).
- **Underground Dungeon Realm (`world/dungeons.js`):**
  - Real 3D space at `x ∈ [65536, 131072)`, `z ∈ [-6400, 6600)`, `FLOOR_CELL = 128`.
  - `floorOrigin(slot, floor)`: `ox = 65536 + slot * 128 + 64`, `oz = (floor - 50) * 128 + 64`.
  - Carved rooms have `h: 0, slabs: [[7, 16]], dungeonRealm: true`; walls `h: 16, dungeonRealm: true`. Terrain blocks inside `dungeonRealm` return `'bedrock'` (unmineable), while ore nodes (`rock_silver`, `rock_gold`, `rock_crystal`, `rock_ember`, `rock_rime`) are mineable.
  - **Gameplay (`game/dungeons.js`):** `DUNGEON_DISCOVER_RADIUS = 30`. Boss floors every `5` floors and on `totalFloors`. Descent blocked until `remainingFoes() === 0`. Clearing every `CHECKPOINT_STEP = 10` floors unlocks Waystone checkpoint jump (`11, 21, ...`). Final clear awards unowned exclusive weapon, coins, XP, bars, merit (first clear), and spawns a `treasure_chest` (`tier: min(4, d.tier)`).
