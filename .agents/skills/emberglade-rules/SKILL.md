---
name: emberglade-rules
description: >-
  Complete architectural and gameplay rulebook for Emberglade covering story (Hesper's 3-day
  prologue, Chapter I The Twelve, questlines, guided goals, RPG dialogue), continental world
  scatter & BigMap dungeon visibility, character creation, stats, classes, skill trees, gear,
  sets, titles, worldgen, region progression, dungeons, caves, NPCs, garrisons, law/bounties,
  mercenaries, guild, quests, resources, crafting, farming, vehicles, wildlife, combat, bosses,
  raids, and disasters. Activate whenever designing, modifying, debugging, or testing any game
  rule, story beat, worldgen feature, map marker, NPC/law behavior, resource, item, UI panel,
  or combat mechanic in Emberglade.
---

# Emberglade Master Rules & Architecture Guide (All-in-One Skill)

This single skill is the authoritative rulebook for **Emberglade** (`d:\Code\GameDev\survival-craft`). All core rules live right here so an agent loading this one skill remembers every invariant immediately; deep tables and formulas are linked in `./references/*.md`.

> **Companion Skill:** [world-scale-distribution](../world-scale-distribution/SKILL.md) (aligned with the World & Dungeons map scatter rules below).

---

## 1. Engineering & Architectural Invariants

1. **Strict Rules-vs-Rendering Split:** All rules, formulas, and state live in `src/game/` and `src/world/` with **zero** `three` or DOM imports so Vitest runs headless. `src/render/` and `src/ui/` only read state and subscribe to `Game` events (`toast`, `hit`, `swing`, `inv`, `goal`, `hurt`, `eat`, `drink`, `ride`, `newday`, `story`, etc.).
2. **Data-First Extensions:** Define entries in data tables (`ITEMS`, `OBJECTS`, `RECIPES`, `BIOMES`, `MYTHICS`, `ROLES`, `VEHICLES`, `WILDLIFE`) before adding models (`src/render/models.js`) and UI.
3. **Deterministic World & Save Compatibility:** World features, NPCs, guild boards, 100 hunters, and fixed sites derive from `game.seed`. Bump `GEN_VERSION` (`6` in [game.js](../../../src/game/game.js)) on terrain shape changes and `DUNGEON_LAYOUT_VERSION` (`2` in [dungeons.js](../../../src/world/dungeons.js)) on dungeon spread changes. Keep `ARMOR_SLOTS` in [items.js](../../../src/game/items.js) append-only, keep `Progress.stats` strictly for spent permanent points, keep currency in `inventory.coins`, and move `stack === 1` items by reference.
4. **JSDoc & Verification:** Document new/modified JS functions with **How**, **Why**, **Benefits**, `@param`, `@returns`. Before finishing: run `npm test` (Vitest, excluding `.claude/**` in [vitest.config.js](../../../vitest.config.js)), `npm run build`, and visually inspect in a browser (`?play`, `?bounty`, `?boss=<preset>`, `P` dev plane, `window.__emberglade` in [main.js](../../../src/main.js)).

---

## 2. Story, Prologue, Chapter I & RPG Dialogue Rules

Full details: [story-and-narrative.md](./references/story-and-narrative.md)

- **Modes & Hesper's Camp (`story.js`, `world/camp.js`):**
  - `story` spawns `10` (±2) tiles south of Hesper's camp (`seen: true`). `exploration` spawns `300–700` tiles away; camp smoke reveals at `200` tiles, villagers give directional rumours rounded to `50` tiles, and `BigMap` shows an amber `?` until `seen`.
  - 1 camp per world (`SPREAD = 9000`, `7×7` footprint, Hesper `calm: true, still: true` at `[1, 1]`, clear of settlements `60`, landmarks `30`, territories `150`, harsh regions `frost/heat + 800`).
- **3-Day Prologue (`PROLOGUE` in `story.js`):**
  - **Day 1:** Speak to Hesper -> place campfire -> live through the night (`dawn`, `night: true`). **Fainting during the night resets night survival until the next night survived without fainting.**
  - **Day 2:** Craft stone axe & pickaxe -> build shelter (`4 walls, 1 door, 1 floor`) -> sleep in a bed (`sleep`).
  - **Day 3:** Reach nearest village (`<= 30` tiles) -> speak to anyone there -> return to Hesper.
  - Finishing via `dawn` or `sleep` opens the next day immediately (`byDawn`); otherwise opens at `game.day >= opens`.
  - **Prologue Finish:** Awards `30` coins + `0.5` level XP, checks titles/questlines, delivers the 6-beat **ENDING** lore (the **Unmade Titan**, **Twelve Seals**, **the Unbound** choir, **Path of the Sovereign & Hero**), and marks all 12 Seal sites on the World Map.
- **Chapter I: The Twelve (`twelve.js`):**
  - Hidden on `BigMap`/Journal until `story.done` (`told`) or physically discovered within `TWELVE_REVEAL = 60`. Wakes at `TWELVE_WAKE = 32` (`kraken` rises only when afloat on salt water or on its ring).
  - Once `slain`, never respawns; wounds reset at `newDay()`. `seal_stone` transitions `lit` -> `open` -> `dark`. Reporting all 12 seals to Hesper closes Chapter I (`CHAPTER_COINS = 120` + 1 full level XP).
- **Questlines & Guided Goals (`questlines.js`, `goals.js`):**
  - 6 questlines × 6 steps (36 total), manually claimed; `sovereign` unlocks Hero (step 2) and King (step 4) authority titles.
  - 33 sequential `GOALS` grant rewards directly to inventory without triggering `record()`.
- **RPG Dialogue UI (`ui/story.js`, `ui/npc-dialogue.js`):** Hesper opens in `windowed('hesper')` with `/scenes/hesper-camp.jpg`, `/portraits/hesper.jpg`, chapter badge, typewriter beats (`15`ms, `prefers-reduced-motion` instant), Twelve Seals strip, and `hudLine()` objective plaque. All NPCs resolve portraits/backdrops via `portraitForRole()` / `sceneBackdrop()`.

---

## 3. World, Regions & Scattered Dungeons Rules

Full details: [world-and-dungeons.md](./references/world-and-dungeons.md)

- **World Scale & Map Scatter Invariant:**
  - Emberglade spans `~60,000 × 30,000` tiles across continents and oceans (`EXPLORE_CELL = 128`, `DAY_SECONDS = 480`, `STOREY = 1.5`, `TOP_LEVEL = 18`, `BEDROCK = -30`).
  - **NEVER** cluster worlds, dungeons, landmarks, Twelve sites, Keepers, or quests around `(0, 0)` or onto one island. Fixed features MUST be **scattered across the entire continental map**:
    - **4 Known Dungeons** (`known:0..3`, slots `0..3`): 4 compass quadrants (`90°` apart), `minFar` `1200..13200`, `targetSep = 3200`, `15–75` floors.
    - **12 Calamity Dungeons** (`calamity:0..11`, slots `4..15`): 12 compass sectors (`30°` apart), `minFar` `5500..21500` with elliptical stretch (`xStretch = 1.35, zStretch = 0.68`), `targetSep = 4500`, `CALAMITY_MIN_LEVEL = 100`, `50–100` floors.
    - **Regional Dungeons** (slots `16..511`): wide `DCELL = 1600`, `DCHANCE = 0.38`, `GUILD_MANAGED_RATE = 0.7`.
    - **12 Twelve Seal Sites**: `FIRST_FAR = 450`, `STEP_FAR = 360`, `sites: 200` clearance + harsh regions (`frostCentre` / `heatCentre`, `REGION_DISTANCE = 4300`, `> 5600` apart).
- **Showing Scattered Worlds & Dungeons on `BigMap` (`src/ui/bigmap.js`, `src/game/dungeons.js`):**
  - Zoomed-out `BigMap` (`scale < 0.22` / `0.25`) MUST show the **global continental scatter across the entire world**: all **4 Known Dungeons**, all **12 Calamity Dungeons**, all **12 Keepers**, all **12 Twelve Seals** (once `story.done` or found), **Velaris**, **Rimeheart Tundra**, **Caldera of the Unmade**, **Uncharted discovered dungeons**, and **sector-spread (`sectorSize = 4200`) regional `!` contracts**.
  - Dense local grids only reveal on zoom-in (regional Guild dungeons `scale >= 0.22`, local towns/landmarks `scale >= 0.25`), with `reserveLabel()` preventing text collisions. `playerMapSpot()` projects underground delvers back to their overworld entrance `(returnX, returnZ)`.
- **12 Region Progression Tiers (`src/world/regions.js`):** Ordered `meadow` (`Lv 1–50`) through `volcano` (`Lv 860–940`). `allowsTerritoryLevel` caps spawns to `region.cap` (Abomination/Absolute `>= 950` only in `ash`/`volcano`). `regionXpScale` softly tapers regular kill XP above `cap + 25` down to `0.25`.
- **Underground Dungeon Realm (`world/dungeons.js`, `game/dungeons.js`):** `x ∈ [65536, 131072)`, `z ∈ [-6400, 6600)`, `FLOOR_CELL = 128`, 5-chamber cave floors (`h: 0, slabs: [[7, 16]], dungeonRealm: true`), unmineable walls (`'bedrock'`), mineable ore nodes, boss every 5 floors & final floor, `CHECKPOINT_STEP = 10`, descent blocked while `remainingFoes() > 0`.

---

## 4. Character, Stats, Skills, Survival & Gear Rules

Full details: [character-and-gear.md](./references/character-and-gear.md)

- **7 Classes & Looks (`classes.js`, `looks.js`):** Class gives `+3` starter stat points (`CLASS_POINTS`, not a lock); `hunter`/`forager` gain `TREASURE_SIGHT`. Names cap at `16` chars.
- **Leveling, 8 Stats & Skill Tree (`progress.js`, `skilltree.js`, `actives.js`, `fear.js`):**
  - `MAX_LEVEL = 1000`. 8 stats (`vitality`, `endurance`, `hardiness`, `strength`, `agility`, `fortitude`, `spirit`, `precision`) with base caps (`30..300`, raisable `+160` via `limit_break` + `ex_limitless`).
  - 8 branches × 8 tiers × 2 = **128 tree nodes** + **9 Invocations** + **9 Relic Arts** (`QUEST_ARTS`) + **6 Rank Arts** (`S..SSS`) + **8 EX Arts** (`EX`), `SKILL_SLOTS = 9`. `MOD_LIMITS` / `EX_LIMITS` cap defense/crit/dodge/cost mods.
  - Fainting rescue priority: `Phoenix heart` -> `ex_unbroken` (`60`s) -> `deathless` (`300`s). `FearAura` awakens at Lv `5` (`100` tiles), blocking ambient cowed spawns (except Uniques defying or exempt tags).
- **Armor, Sets, Outfits & Titles (`gear.js`, `sets.js`, `armour.js`, `enhance.js`, `outfits.js`, `titles.js`):**
  - **7 Armor Slots** (`ARMOR_SLOTS`); **26 Six-Piece Sets** (bonuses at `3` and `6` pieces; `fly: 1` enables soaring on Guild `S+` and `mythical+` sets); **+3 Gear Ranks**; **13 Enhancements** (`1` per item; `lasting` also fits non-`back` armor); **20 Outfits** (cosmetic `look.outfit` separate from `game.outfit` perk); **619 Titles** (`MAX_EQUIPPED_TITLES = 100` stack additively; King/Hero authority requires **equipped** title).

---

## 5. NPCs, Garrisons, Law, Mercenaries & Guild Rules

Full details: [npcs-law-and-guild.md](./references/npcs-law-and-guild.md)

- **Villagers, Garrisons & Command (`villagers.js`, `garrison.js`, `command.js`):** 8 trades + `guard`, `guildmaster`, `elder`, `harbourmaster`, Hesper (`calm`), Velaris NPCs (`calm`). Castles field 16 garrison posts (`militia`..`king`) scaled by `castleMight`. King/Hero Command Bar issues `follow`/`guard`/`attack` orders; NPCs deal `0.2×` and Command allies `0.45×` to `isGreat` creatures.
- **Law & 100-NPC Pursuers (`law.js`, `mercenaries.js`):** Local heat `0–5`, global bounty `0–8` (`BLOOD OATH` 6 embargo, `CRIMSON PURGE` 7 & `APEX ANATHEMA` 8 lock Guild + disable decay). `payBounty()` / `payExileRansom()` require Velaris (`inExileSanctuary`); `exile_merchant` ignores embargo. 70 Mercenaries + 30 Guild Enforcers respect Velaris peace ward and fire lead-aimed anti-air shots against flyers.
- **Guild & Quests (`guild.js`, `quests.js`):** Ranks `F..EX` (`+5%` XP/rank, `SS`/`SSS`/`EX` gate on Mythic quests). `MAX_QUESTS = 20` (trials excluded); Great Hunts start at `legendary` III.

---

## 6. Resources, Crafting, Vehicles & Wildlife Rules

Full details: [resources-crafting-and-vehicles.md](./references/resources-crafting-and-vehicles.md)

- **Precious Ores Invariant (`biomes.js`, `blocks.js`, `worldgen.js`):** `rock_silver` and `rock_gold` **never** spawn on surface biomes — only in caves (`CAVE`/`CHAMBER`) and dungeons. `BEDROCK` (`y < -30`) and `dungeonRealm` terrain are unmineable.
- **Crops, Chests, Crafting (`crops.js`, `chests.js`, `crafting.js`):** 7 crops (`turnip`..`pumpkin`; indoor crops need light within 3 tiles); 7 chest tiers (`common`..`celestial`); 2×2 hand vs 3×3 `workbench` & `campfire` stations.
- **12 Vehicles, 5 Mounts & 14 Wildlife (`vehicle-rules.js`, `wildlife.js`):** Built from `frame` + `parts` (`F` / Assemble); `submarine` dives & crosses boiling sea; `tank` & `galleon` fire cannons. Tame adult wildlife breed in closed pens (`<= 256` tiles) and saddle into mounts; wildlife never spawns/enters `arenaAt`.

---

## 7. Combat, Weapons, Keepers, Bosses, Raids & Disasters Rules

Full details: [combat-and-bosses.md](./references/combat-and-bosses.md)

- **Melee & Aiming Invariants (`melee.js`, `archery.js`, `weapons.js`):** Calm villagers (`!law.hostile(v)`) are **never** hit by assisted `facing` melee aim (direct crosshair or `<= 0.7` cursor only, penalized below monsters). Staff/bow aim uses priority lock + `leadAimPoint` (`<= 3` tiles).
- **Keepers & Great Bosses (`keepers.js`, `mythics.js`, `bossfight.js`, `giants.js`):** 12 Keepers require tier `toolPower` AND matching climate/diving `gear` to take damage. Great bosses (`legendary`, `mythical`, `abomination`, `absolute`) cap per-hit damage via `HIT_CEILING` (`3%–8%`) and `GATES` (`2/3`, `1/3` HP with `2.5`s rally), cycle 4 telegraphed skills, and Giants smash props (`smashable`) **without** ever carving ground elevation or destroying chests/hoards/lostbags.
- **3-Day Raids vs. 30-Day Breakouts & World Crumble (`raids.js`, `disasters.js`):** Standard 3-day raid `breach()` never adds to `raids.breaks`. **Only** unstopped 30-day Great Creature breakouts (`Disasters.goHome`) increment `breaks`; reaching `20` triggers World Crumble (`unleashed` bosses + `Game Over` in `3` days).
