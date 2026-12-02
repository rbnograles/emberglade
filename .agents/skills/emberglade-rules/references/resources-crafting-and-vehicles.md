# Resources, Mining, Farming, Crafting, Vehicles & Wildlife Rules

Source modules: `src/world/` (`biomes.js`, `blocks.js`, `crops.js`, `chests.js`, `fish.js`, `worldgen.js`), `src/game/` (`items.js`, `inventory.js`, `crafting.js`, `vehicle-rules.js`, `tank.js`, `wildlife.js`, `game.js`).

---

## 1. Biomes, Ores & Underground Mining

- **12 Surface Biomes (`biomes.js`):** `meadow`, `autumn`, `blossom`, `pine`, `sand`, `mountain`, `snow`, `volcano`, `ash`, `winter`, `canyon`, `ocean`.
- **Precious Ores Invariant:** `rock_silver` and `rock_gold` **never** spawn on surface `BIOMES`. They spawn exclusively in natural caves (`CAVE`, `CHAMBER` in `worldgen.js`) and multi-floor dungeons (`buildCaveFloorLayout` in `world/dungeons.js`).
- **Surface & Seabed Chests:** Surface `treasure_chest` (`0.00012` ~ 1 per 8,333 tiles in `meadow`, `autumn`, `blossom`, `pine`, `sand`, `mountain`, `canyon`). Seabed `sunken_chest` in `mid` (`2..4` deep, `0.00025`) and `deep` (`>= 4` deep, `0.0004`).
- **Block Mining (`blocks.js`):**
  - `turf`/`earth` (`hits: 2`, `shovel`), `stone` (`hits: 6`, `pickaxe`).
  - Depth-gated ores (`minDepth` below surface): `coal` (2), `copper` (4), `iron` (8), `silver` (12), `crystal` (14), `gold` (16), `diamond` (22), `starmetal` (27); regional `rime` (`6`, `frost > 0`), `ember` (`6`, `heat > 0`).
  - `materialAt()` returns `'bedrock'` (unmineable) when `y < BEDROCK (-30)` **or** `tile.dungeonRealm` is true.
  - Rich biomes (`mountain`, `snow`, `canyon`, `volcano`) apply `1.8×` ore chance.
  - `hitsFor(material, held)`: `Math.max(1, Math.ceil(m.hits / (1 + (held.power ?? 2))))` when `held.tool === m.tool`, else `m.hits`.
  - `PLACEABLE`: `{ dirt: 'earth', stone: 'stone' }` (max height `BUILD_TOP = 64`).

---

## 2. Crops, Chests & Fish

- **7 Crops (`crops.js`):** `turnip` (2d), `wheat` (3d, seed `seeds`), `carrot` (3d), `potato` (3d), `corn` (4d), `tomato` (4d), `pumpkin` (5d). Crops under rock or roofs require a light source (`torch`, `lamp`, `lantern`, `campfire`, `glowcap`) within 3 tiles.
- **7 Chest Tiers (`chests.js`):** `common` (scale `1`), `uncommon` (`1.3`, `copper_bar`), `rare` (`1.7`, `iron_bar`, `crystal`), `epic` (`2.2`, `silver_bar`, `golem_core` 50%), `legendary` (`3`, `gold_bar`, `large_bag` 30%), `mythic` (`4`, `diamond`, `huge_bag` 25%), `celestial` (`5`, `starmetal_bar`, `diamond`).
- **Fish (`fish.js`):** `fishRange(t)` requires `t.water && !t.boiling && !t.lava` and depth `>= 1.2` (saltwater) or `>= 0.9` (freshwater).

---

## 3. Items, Inventory & Crafting

- **Items & Stacks (`items.js`, `inventory.js`):**
  - Default `stackSize(id) = ITEMS[id].stack ?? 99`. Tools, armor, weapons, bags, outfits, flasks, saddles, vehicle frames/vehicles have `stack: 1`.
  - `HOTBAR = 9`, `BASE_STORAGE = 9` (+ bag rows: `9`, `18`, `27`, `45`, or `ENDLESS_ROWS >= 6` with `infinite_bag`).
  - **Currency Rule:** Coins live in `inventory.coins` purse (`CURRENCY = 'coin'`, migrated via `pocketCoins()`), never as item stacks.
  - `moveTo()` transfers `stackSize === 1` objects by reference so durability (`d`), upgrades (`u`), and enhancements (`e`) stay intact.
- **Crafting (`crafting.js`):**
  - `GRID = 3` (hand crafting uses `2×2`; `workbench` unlocks `3×3` + advanced items; `campfire` unlocks smelting & cooking).
  - Shaped `pattern` recipes match trimmed bounding boxes and horizontal mirrors; `shapeless` recipes match sorted ingredient multisets.
  - `infinite_bag` requires `mythic_relic`, `huge_bag`, `crystal`×2, `pearl`, `rimeglass`, `emberglass`, `golem_core`.
  - `RANK_ARMOR_RECIPES` (54) gate on `unlockedRankArmor`; `questUnlock` weapon recipes gate on `isQuestWeaponUnlocked()`.

---

## 4. Vehicles & Mounts (`src/game/vehicle-rules.js`, `src/game/tank.js`, `src/game/game.js`)

- **12 Buildable Vehicles** (place `frame`, attach `parts` sequentially with `F`, or use **Assemble**):
  - **Land:** `trail_cart` (spd 8, hp 45, protect 0.25), `motorbike` (spd 10, hp 30, 0.25), `car` (spd 9, hp 60, 0.4), `tractor` (spd 5.5, climb 1.05, hp 70, 0.25), `tank` (spd 4.5, climb 1.05, bulldoze, cannon, enclosed, hp 160, 0.75).
  - **Air:** `plane` (spd 40, fly, enclosed, hp 80, 0.4), `helicopter` (spd 24, fly, enclosed, hp 70, 0.4).
  - **Water:** `boat` (spd 6.2, hold 6, no fuel), `cutter` (spd 9, hold 12, no fuel), `galleon` (spd 5, hold 24, cannon, ship, no fuel), `jetski` (spd 12, fuel), `submarine` (spd 5, dive, enclosed, crosses boiling sea, fuel).
- **5 Mounts (`mount: true`, no fuel, tamed & saddled from wildlife):** `horse` (8.5, hp 60), `war_horse` (13, climb 1.05, hp 180, protect 0.5), `unicorn` (11.5, hp 70), `camel` (6.5, climb 1.05, hp 80), `pegasus` (16, fly, hp 60).
- **Fuel, Condition, Falls & Upgrades:**
  - `FUEL_PER_CANISTER = 25` (1/4 tank; in `import.meta.env.DEV`, fuel is infinite); `REPAIR_SHARE = 0.25`; `CLIMB_FUEL = 0.01`/m.
  - Land non-flying non-mount falls past `SAFE_DROP = 3` tiles inflict `FALL_WEAR = 2.5`/tile condition loss and `FALL_JOLT = 0.15`/tile rider damage.
  - Upgrades (`UPGRADES` in `game.js`): `silver_drive` (`1.15×` spd), `gold_drive` (`1.3×`), `starmetal_drive` (`1.5×`), `diamond_plating` (`+0.3` rider shield), `horse_armor` (`+0.25` for `horse`/`war_horse`).

---

## 5. Wildlife (`src/game/wildlife.js`)

- **14 Species (`WILDLIFE`):** `deer`, `hen`, `ram`, `hare`, `ptarmigan`, `fox`, `boar`, `wild_horse`, `black_war_horse`, `white_war_horse`, `wild_camel`, `wild_unicorn`, `wild_pegasus`, `salamander`.
- **Spawn & Arena Invariant:** `< 8` untamed cap (`6..22` tiles from player, despawns `> 48`), never spawns inside or enters boss arenas (`arenaAt`).
- **Breeding & Saddling:** Two tame adults of the same `kind`, fed on `g.day`, `< 5` tiles apart, inside a closed pen (`penContains` flood-fill <= 256 tiles enclosed by fences/closed gates/doors/walls) produce a youngster (`grownDay: g.day + 2`). Using `saddle` on a tame adult with `spec.mount` converts it into a `VEHICLES` mount.
