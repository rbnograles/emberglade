# Emberglade Story Progression (Unified Multi-Track Blueprint)

> [!IMPORTANT]
> **Status:** The game uses this blueprint for the Act I trials and the Act II handoff.
> This blueprint weaves **Main Story Acts 0–III** with **every parallel system** from **Level 1 to Level 1000**. It connects Guild Ranks, 13 Paths, 180 Chronicles, 3 Mercenary Sagas, Dungeons, Hearths, Vehicles, Velaris, and Low Ember Breakouts.

Emberglade builds its story around one rule: **fire holds back the dusk**. Long before the hearths and keepers existed, smiths and wardens built the **Unmade Titan** to carry the world's fire. They stopped before they finished it, could not destroy it, and bound it with **twelve seals** guarded by **the Twelve**.

Now the seals fail and evenings draw in early. **Hesper**, founder of the Seal-Watchers, trains the player through 12 quest-driven stages and **12 Legendary bosses** before opening the **12 Mythical Seals** at Level 200. Along the way, every side system feeds gear, travel tools, skills, and army command back into the main campaign.

---

## Interlocking Multi-Track Campaign Flow

```mermaid
flowchart TD
    subgraph P0["Band 0: Arrival and First Fires (Lv 1 to 10)"]
        S0["Act 0 Opening + Act I Stages 1 to 3 (Campfire, Shelter, City of Beginning)"]
        U0["Unlocks: Chronicle (Lv 3), Skills (Lv 5), Mercs and Guild F (Lv 7), Vehicles (Lv 8)"]
        G0["Guided Goals 1 to 18: Tools, Smelting, Farming, Torch, First Night"]
        S0 --> U0
        G0 --> S0
    end

    subgraph P1["Band 1: Early Frontier - Meadow and Blossom (Lv 10 to 95)"]
        S1["Act I Stages 4 to 7: Slay Legendaries 1 to 6 (Cockatrice Lv 24 to Qilin Lv 88)"]
        Gu1["Guild Ranks E (Lv 10), D (Lv 25), C (Lv 50)"]
        Pa1["Paths Open: Forge (Lv 20), Loom (Lv 36), Beast Hunter (Lv 60)"]
        Du1["Known Dungeons 1 and 2 (Ironhollow Lv 10, Silvervein Lv 28) + Hearths 1 and 2"]
        Ch1["World Chronicles (Meadow, Blossom) + Merc Saga I: Iron Company (Lv 15 to 150)"]
        Gu1 --> S1
        Pa1 --> S1
        Du1 --> S1
        Ch1 --> S1
    end

    subgraph P2["Band 2: Midgame Ascent - Autumn and Pine (Lv 96 to 226)"]
        S2["Act I Stages 8 to 11: Slay Legendaries 7 to 12 (Barghest Lv 120 to Webmother Lv 220)"]
        Gu2["Guild Ranks B (Lv 100) and A (Lv 175)"]
        Pa2["Paths Open: Arcanist (Lv 96), Hearths (Lv 100), Kindled Will (Lv 100), Vanguard (Lv 161)"]
        Du2["12 Calamity Dungeons Open (Lv 100+) + Sanctum of Ambrel + Hearths 3 and 4"]
        Ch2["World Chronicles (Autumn, Pine) + Merc Saga II: Warlords Starts (Lv 160 to 500)"]
        S2Gate["Act I Stage 12: Return to Hesper (Lv 200+) - Unlocks Act II Seals and Low Ember"]
        Gu2 --> S2
        Pa2 --> S2
        Du2 --> S2
        Ch2 --> S2
        S2 --> S2Gate
    end

    subgraph P3["Band 3: Early Mythical and Authority (Lv 200 to 500)"]
        S3["Act II Seals 1 to 6: Griffin (Lv 200) to Minotaur (Lv 500)"]
        Gu3["Guild Rank S (Lv 300): Unlocks Paragon 6-Piece Flight Armor and Rank Arts"]
        Pa3["Path of Sovereign (Lv 250): Hero (Lv 300) and King (Lv 400) Army Command"]
        Ve3["Velaris Sanctuary + Path of Absolute Pardon (Lv 350): Clears Bounties"]
        Le3["15-Day Low Ember Breakouts Active (20 Unstopped = World Crumble)"]
        Gu3 --> S3
        Pa3 --> Le3
        Pa3 --> S3
        Ve3 --> S3
    end

    subgraph P4["Band 4: Harsh Frontiers and High Mythical (Lv 500 to 940)"]
        S4["Act II Seals 7 to 12: Cyclops (Lv 570), Kraken (Lv 640) to Dragon Lord (Lv 940)"]
        Tr4["Travel Gates: Boat or Sub (Ocean), Fur Gear (Peaks and Wastes), Crystal Gear (Ash and Volcano)"]
        Gu4["Guild Rank SS (Lv 500) and Rank SSS (Lv 800): Opens Aegis, Eclipse, Tempest EX Paths"]
        Ch4["Merc Saga III: Velaris Pact vs Tier 6 Unbound Citadels (Lv 520 to 960) + All 12 Hearths"]
        S4End["Report 12 Seals to Hesper: Reveals Caldera of the Unmade"]
        Tr4 --> S4
        Gu4 --> S4
        Ch4 --> S4
        S4 --> S4End
    end

    subgraph P5["Band 5: Apex Endgame and Finale (Lv 950 to 1000)"]
        Ab5["Abominations (Lv 950 to 980) + Kindled Will Step 10 (Kaien Lv 1000) + 3 Guild EX Suits"]
        Os5["Oswin Lastlight at Caldera Stair (Lv 990): Yields -> Completes Guild EX Trial + Opens Last Vigil Path"]
        Ti5["Unmade Titan on Throne (Lv 1000): Defeat and Bind with 12 Seals -> Long Dusk Lifts"]
        Ep5["Hesper 7-Beat Epilogue + Oswin Rekindles Ember Vigil Helm"]
        Ab5 --> Os5
        Os5 --> Ti5
        Ti5 --> Ep5
    end

    U0 --> P1
    S1 --> P2
    S2Gate --> P3
    S3 --> P4
    S4End --> P5
```

---

## Master Level-by-Level Synergy Matrix (`Lv 1` to `Lv 1000`)

This table shows what the player does in **every system at the same time** during each progression band, and how side tracks unlock main-story power.

| Band | Main Story (`story.js`, `twelve.js`, `finale.js`) | Guild & Law (`guild.js`, `law.js`) | Progression Paths (`questlines.js`) | Chronicles & Fortresses (`world-story.js`) | Dungeons, Hearths & Travel (`dungeons.js`, `keepers.js`) | How Parallel Tracks Feed Main Story |
| --- | --- | --- | --- | --- | --- | --- |
| **Band 0** (`Lv 1–10`) | Act 0 Opening; Act I Stages 1–3 (Campfire, Shelter, City of Beginning) | Join Guild **Rank F**; first Village Jobs & Elder 4-step chains | None yet (Chronicle `J` opens Lv 3; Skills `K` open Lv 5) | Unlocked at end of Stage 3 | Guided Goals 1–18 (campfire smelting, workbench, farm, flask, torch) | Teaches food, water, firelight safety, and first weapon crafting |
| **Band 1** (`Lv 10–95`) | Act I Stages 4–7: Slay **Legendaries 1–6** across Meadow & Blossom (`Lv 24–88`) | **Rank E** (Lv 10) → **Rank D** (Lv 25) → **Rank C** (Lv 50) | **Forge** (Lv 20), **Loom & Rune** (Lv 36), **Beast Hunter** (Lv 60) | `arc_meadow` & `arc_blossom`; **Merc Saga I** (`Lv 15–150`, Ring 1 Palisades & Keeps) | **Ironhollow** (`Lv 10`, silver) & **Silvervein** (`Lv 28`, gold); Hearths: **Briarhart**, **Petalveil**; Boat & Glider | Dungeons supply silver/gold bars; Forge & Loom unlock enchants; Guild armor boosts defense for Legendaries |
| **Band 2** (`Lv 96–226`) | Act I Stages 8–11: Slay **Legendaries 7–12** across Autumn & Pine (`Lv 120–226`) → **Stage 12 Reveal** | **Rank B** (Lv 100, `b_greatsword`) → **Rank A** (Lv 175, `a_runeblade`) | **Arcanist** (Lv 96), **Hearths** (Lv 100), **Kindled Will** (Lv 100), **Vanguard** (Lv 161) | `arc_autumn` & `arc_pine`; finish **Saga I**; start **Merc Saga II** (`Lv 160–500`, Ring 2 Iron Bastions) | **Sanctum of Ambrel** (`Lv 55`); **12 Calamity Dungeons open at Lv 100**; Hearths: **Acornback**, **Conecrest** | **Kindled Will** awakens Observation, Armament & Conqueror's Will needed for Lv 200+ Mythical boss gates |
| **Band 3** (`Lv 200–500`) | **Act II Opens:** Claim **Seals 1–6** (`Griffin` Lv 200 → `Minotaur` Lv 500) | **Rank S** (Lv 300, **Paragon** flight armor & Rank Arts); **Velaris** clears bounties | **Sovereign & Hero** (Lv 250: `Hero` Lv 300, `King` Lv 400); **Absolute Pardon** (Lv 350) | `arc_sand` & `arc_canyon`; finish **Merc Saga II** across Ring 3 Warlord Strongholds (`Lv 350`) | **Obsidian Dreadvault** (`Lv 85`); Tier 5 Abyssal Labyrinths (`Lv 240`, diamonds); Hearths: **Dunepincer**, **Cliffbell** | **Rank S Flight** speeds continental seal hunts; **`Hero` & `King`** let you command allies in **15-day Low Ember** sieges |
| **Band 4** (`Lv 500–940`) | Claim **Seals 7–12** (`Cyclops` Lv 570 → `Dragon Lord` Lv 940); report all 12 to Hesper | **Rank SS** (Lv 500, 3 Mythic quests) → **Rank SSS** (Lv 800, 6 Mythic quests) | Teacher Paths hit **Step 6 Avatars** (`Lv 600–800`); SSS opens **Aegis, Eclipse, Tempest** Paths | `arc_mountain` through `arc_volcano` (up to 180 chapters); **Merc Saga III: Velaris Pact** (`Lv 520–960`, Tier 6 Unbound Citadels) | Tier 6 Sovereign Spires (`Lv 500`, starmetal); Ocean/Frost/Volcano Hearths (12/12); **Submarine**, **Fur**, **Crystal** gear | Boats/Subs wake **Kraken**; Fur & Crystal gear prevent freezing/burning in Snow, Wastes, Ashlands, and Volcano |
| **Band 5** (`Lv 950–1000`) | **Act III Finale:** Beat **Oswin** (Lv 990) → Wake & bind **Unmade Titan** (Lv 1000) → Epilogue | **Rank EX** (Lv 1000, 10 Mythic quests, 150k fee, Oswin trial → **Transcendent** set + **8 EX Arts**) | Complete **Aegis, Eclipse, Tempest** EX suits; `Kindled Will` Step 10 (`Lv 1000`); **Path of the Last Vigil** (`Ember Vigil`) | **180/180 Chronicles** (`Eternal Witness of the Watch`) | Slay Abominations (`Cinder Wyrm` 950, `Storm Giant` 960, `Ashen Archon` 970, `Behemoth` 980) | **Oswin** serves as both the **Guild EX Trial** and the gatekeeper to the **Unmade Titan**; EX suits + EX Arts carry the Titan fight |

---

## Core Pacing and Tier Rules

1. **Quest-Driven Progression (No Forced Day Waits):** Finishing Stage `N` opens Stage `N + 1` at once. Fast players never stall waiting for calendar days to roll over.
2. **Region Level Bands Stay Fixed (`Lv 1–940`):** All 12 countries keep their non-overlapping regular mob bands from Green Meadow (`Lv 1–35`) to Volcano (`Lv 881–940`). Early exploration stays fair and readable.
3. **Legendary Tier Bridges Act I (`Lv 24–226`):** Act I uses 12 regional Legendary bosses across the first four countries as trial targets. Mythical fights stay locked until all 12 fall.
4. **Mythical Tier Starts at Level 200 (`Lv 200–940`):** All twelve Seal Guardians scale from **Griffin (Lv 200)** up to **Dragon Lord (Lv 940)**. Seal sites stay locked until Act I finishes.

---

## Act 0: Arrival and World Start Modes

Source files: [opening.js](../src/game/story/opening.js), [story.js](../src/game/story/story.js), [camp.js](../src/world/features/camp.js).

Every fresh world plays a one-time 4-act opening scene before control starts (`story.introSeen === false`). The text adapts to the player's name, starting class (`forager`, `warrior`, `hunter`, `guardian`, `explorer`, `arcanist`, or `artisan`), and world mode.

| Mode | Starting Position | Opening Hook | How to Find Hesper |
| --- | --- | --- | --- |
| **Story** | 10 tiles (±2) south of Hesper's camp | Hesper drags the player from gloomlings into her firelight | Camp is marked (`seen: true`) from frame 1 |
| **Exploration** | 300 to 700 tiles from Hesper's camp | Player wakes alone in the tall grass of the Green Meadow | Camp smoke appears at 200 tiles; villagers give rumours rounded to 50 tiles; `BigMap` shows an amber `?` |

---

## Act I: Hesper's Watch and The Twelve Trials (Stages 1 to 12 · Lv 1 to 200)

Source files: [story.js](../src/game/story/story.js), [mythics.js](../src/game/creatures/mythics.js), [beginning-city.js](../src/world/settlements/beginning-city.js).

Act I replaces the old 3-day-only prologue with **12 continuous quest stages**. Each stage hooks directly into the parallel systems that unlock at that level band.

### Part A — First Fires and the Dewhaven Wards (Stages 1 to 6 · Lv 1 to 10)

| Stage | Title | Story Objectives | Parallel Systems Active |
| --- | --- | --- | --- |
| **Stage 1** | First Light | Speak to Hesper; craft and place a campfire; live through one night without fainting | Field Guide; Guided Goals 1–5 (sticks, stones, stone axe, campfire) |
| **Stage 2** | Fire, Roof, and Bed | Craft stone axe and pickaxe; build a shelter (4 walls, 1 door, 1 floor); sleep in a bed | Guided Goals 6–15 (copper smelting, workbench, farming, flask); **Chronicle (`J`) opens at Lv 3** |
| **Stage 3** | The Outer Wards | Restore Northwatch Totem and Eastbrook Totem in Dewhaven (2/5 and 3/5 with Hesper's house totem); repel **Dewhaven Raid I**; report to Hesper | Early combat, campfire safety, and ward exploration inside Dewhaven |
| **Stage 4** | The Gathering Dusk | Restore Westvale Totem in Dewhaven (4/5); repel **Dewhaven Raid II**; report to Hesper | **Skill Tree (`K`) opens at Lv 5**; upgraded copper tools and weapons |
| **Stage 5** | The Fifth Totem | Defeat **Duskmaw** (Lv 10, unique one-time Legendary — permanently removed from the game once defeated); restore Duskhollow Totem (5/5); report to Hesper | Completes Hesper's 5-totem ward over Dewhaven before leaving the starter region |
| **Stage 6** | The City of Beginning | Travel to the City of Beginning; speak to Elder Rowan, the Guildmaster, or a citizen; return to Hesper | **Guild Rank F** & Village Jobs; **Mercenaries bar opens at Lv 7** |

> [!NOTE]
> At the end of Stage 6, Hesper awards 30 glade coins and opens the Adventurers' Guild and World Chronicles. She then assigns **The Twelve Trials** against 12 Legendary beasts first.

### Part B — The Twelve Trials (Stages 4 to 12 · Lv 10 to 200)

Stages 4 through 11 pair each Legendary boss hunt with the exact Guild Rank, Keeper Hearth, Dungeon, Fortress, and Teacher Path of that country.

| Stage | Country & Band | Required Legendary Boss(es) | Interlocking Parallel Milestones |
| --- | --- | --- | --- |
| **Stage 4: Hearth and Steel** | Green Meadow (`Lv 10–25`) | **1. Cockatrice** (Lv 24) | Promote to **Guild Rank E** (Lv 10); restore **Briarhart's Hearth** (`Clover Ring`); start **Path of the Forge** (Lv 20) & **Merc Saga I** (Lv 15) |
| **Stage 5: Beasts of the Meadow** | Green Meadow (`Lv 25–35`) | **2. Manticore** (Lv 28), **3. Stormmare** (Lv 32) | Promote to **Guild Rank D** (Lv 25); delve Floor 3+ of **Ironhollow Bastion** (silver ore); finish `arc_meadow` early chapters |
| **Stage 6: Into the Blossom** | Blossom Grove (`Lv 36–70`) | **4. Peryton** (Lv 65) | Start **Path of the Loom & Rune** (Lv 36); storm a Ring 1 Outpost Palisade; promote to **Guild Rank C** (Lv 50); start **Beast Hunter** (Lv 60) |
| **Stage 7: Petals and Spirit-Fire** | Blossom Grove (`Lv 70–95`) | **5. Bloom Wyrm** (Lv 80), **6. Qilin** (Lv 88) | Restore **Petalveil's Hearth** (`Orchid Bower`); complete 1 Teacher Trial (`trials.js`); build first **Boat** and **Glider** |
| **Stage 8: Shadows of Autumn** | Autumn Woods (`Lv 96–130`) | **7. Barghest** (Lv 120) | Promote to **Guild Rank B** (Lv 100); restore **Acornback's Hearth** (`Amber Hollow`); open **Arcanist** (Lv 96), **Hearths** (Lv 100), **Kindled Will** (Lv 100), & **Calamity Dungeons** (Lv 100) |
| **Stage 9: Hunger Under the Leaves** | Autumn Woods (`Lv 130–160`) | **8. Wendigo** (Lv 140), **9. Harvest Wraith** *(or **Hydra**)* (Lv 150) | Delve **Silvervein Catacombs** (gold ore); liberate a Ring 2 **Iron Bastion** fortress; complete **Mercenary Saga I** (Lv 150) |
| **Stage 10: Deep Timber and Vanguard** | Pine Forest (`Lv 161–190`) | **10. Werewolf** (Lv 185) | Open **Path of the Vanguard** (Lv 161) & **Mercenary Saga II** (Lv 160); promote to **Guild Rank A** (Lv 175); restore **Conecrest's Hearth** (`Needle Roost`) |
| **Stage 11: Terrors of the Pines** | Pine Forest (`Lv 190–226`) | **11. Dire Bear** (Lv 210), **12. Webmother** *(or **Green Dragon**, Lv 226)* | Delve **Gilded Sanctum of Ambrel**; awaken **Armament & Observation Will** with Master Kaien |
| **Stage 12: Ready for the Twelve** | Hesper's Camp (`Lv 200+`) | **12/12 Legendaries Slain** | Hesper delivers the 14-beat Titan reveal, unlocks **Act II: The Twelve Seals**, and starts the **15-day Low Ember** clock |

---

## Act II: The Twelve Seals and Mid-to-Late Synergy (Lv 200 to 940)

Source files: [twelve.js](../src/game/story/twelve.js), [mythics.js](../src/game/creatures/mythics.js), [world-story.js](../src/game/story/world-story.js).

Once Stage 12 finishes, **Mythical Seal Guardians (`Lv 200–940`)** wake across all 12 countries. Notice how each Seal links to the parallel gear, travel, Guild, and Chronicle milestones of its level:

| # | Guardian & Seal | Guardian Lv | Country (Regular Band) | Parallel System Hook at This Step |
| --- | --- | --- | --- | --- |
| 1 | **Griffin** — Seal of Sight | **200** | Green Meadow (1–35) | Return to starter country; finishes `arc_meadow` Chapter 12 |
| 2 | **Kitsune** — Seal of Guile | **260** | Blossom Grove (36–95) | **Path of the Sovereign** opens at Lv 250; Tier 5 Abyssal Labyrinths open at Lv 240 |
| 3 | **Leshy** — Seal of Roots | **320** | Autumn Woods (96–160) | **Guild Rank S** at Lv 300 grants **6-piece Paragon Flight**; `Hero` title at Sovereign Step 2 (Lv 300) |
| 4 | **Troll** — Seal of Hunger | **380** | Pine Forest (161–230) | **Velaris** & **Path of Absolute Pardon** open at Lv 350; Ring 3 Warlord Strongholds (`Lv 350`) |
| 5 | **Sphinx** — Seal of Silence | **440** | Sandy Flats (231–310) | `King` title at Sovereign Step 4 (Lv 400); restore **Dunepincer** (`Ochre Bowl`); Regional Legendaries (`Lv 255–305`) |
| 6 | **Minotaur** — Seal of Ways | **500** | Canyon Lands (311–400) | **Guild Rank SS** at Lv 500 (requires 3 Mythic Guild quests); **Mercenary Saga II** ends at Lv 500 |
| 7 | **Cyclops** — Seal of Strength | **570** | Mountains (401–500) | Restore **Cliffbell** (`Bellstone Ledge`); **Tier 6 Sovereign Spire** dungeons (starmetal); **Merc Saga III** starts (Lv 520) |
| 8 | **Kraken** — Seal of the Depths | **640** | Open Ocean (501–600) | Requires **Boat, Galleon, Submarine**, or **Rank S+ Flight**; Sea Keepers **Brinewheel** & **Lampfin** |
| 9 | **Jotun** — Seal of Stillness | **710** | Snowy Peaks (601–700) | Requires **Fur / Frost Gear**; Teacher Paths hit **Step 6 Avatar Duels** (`Lv 600–700`) |
| 10 | **Elder Mammoth** — Seal of Memory | **790** | Frozen Wastes (701–800) | Frost Keepers **Rimewing** & **Driftmuzzle**; **Guild Rank SSS** at Lv 800 opens **Aegis, Eclipse, Tempest** EX Suit Paths |
| 11 | **Cerberus** — Seal of the Gate | **870** | Ashlands (801–880) | Requires **Crystal / Heat Gear**; Ring 4 **Tier 6 Unbound Citadels** (`Lv 650–900`); Abominations spawn in Ashlands |
| 12 | **Dragon Lord** — Seal of the Heart | **940** | Volcano (881–940) | Volcanic Keepers **Cindercoil** & **Kilncrown** (**12/12 Hearths Restored**); **Merc Saga III** ends at Lv 960 |

Reporting all 12 seals to Hesper pays **120 glade coins**, **1 full level of XP**, and `Seal-Bearer`, then opens Act III.

---

## Act III: Apex Endgame Convergence (Lv 950 to 1000)

Source files: [finale.js](../src/game/story/finale.js), [guild.js](../src/game/settlements/guild.js), [questlines.js](../src/game/story/questlines.js).

Every parallel track converges at the **Caldera of the Unmade** between Level 950 and Level 1000:

1. **Abomination Hunts (`Lv 950–980`):** Slay **Cinder Wyrm** (950), **Storm Giant** (960), **Ashen Archon** (970), and **Behemoth** (980). Those kills advance the **Aegis**, **Eclipse**, and **Tempest** EX Suit Paths and finish **Kindled Will** Step 10 (`Lv 1000`).
2. **Oswin Lastlight, the Last Warden (`Lv 990`):** Guards the caldera stair in **Ember Vigil**. When beaten, he kneels and yields. That single duel does three things at once:
   - Opens the stair down to the Unmade Titan's throne.
   - Completes the **Adventurers' Guild Rank EX Promotion Trial** (allowing promotion to **Rank EX** at Lv 1000 for the **Transcendent** set and **8 EX Arts**).
   - Unlocks Oswin's **Path of the Last Vigil** (`vigil`), rekindling fallen wardens' plate into a wearable **Ember Vigil** EX suit.
3. **The Unmade Titan (`Lv 1000`):** Wakes only when the player enters the hall holding **all 12 seals** after **Oswin has yielded**. Defeating it binds it (`finale.bound = true`), awards `Savior of Emberglade`, and lifts the long dusk. It also triggers **Hesper's 7-beat Epilogue** and finishes **Path of the Last Vigil Step 6**.

---

## World Pressure Across Act II and Act III: The Low Ember

Source files: [disasters.js](../src/game/creatures/disasters.js), [raids.js](../src/game/simulation/raids.js).

> [!WARNING]
> Standard 3-day village raids never cause World Crumble. Only unstopped **15-day Low Ember breakouts** add to `raids.breaks`.

- **Starts After Act I Stage 12:** Low Ember starts 5 days after the 12 Legendary Trials finish. Every **15 days** (`WARN_DAYS = 3`), the sleeping Titan's breath dims every hearthward.
- **Cross-System Defense:** Players use **Rank S+ Flight** or vehicles to intercept the marching Great Creature. They rally garrisons and mercenaries with **`Hero` and `King` Command** (`command.js`). Victory pays bounties, clears castle heat, grants King's gold, and advances **Path of the Aegis**.
- **World Crumble (`MAX_RAID_BREAKS = 20`):** Leaving 20 breakouts unstopped unleashes nearby bosses within 160 tiles and triggers **Game Over** in **3 days**.

---

## Code Implementation

| Module | Code Changes |
| --- | --- |
| [story.js](../src/game/story/story.js) | Define 12 stages in `ACT_I`. Open each stage when the player completes the previous one. Reserve the Titan reveal for Stage 12. |
| [mythics.js](../src/game/creatures/mythics.js) | Rescale `TWELVE` levels to `200, 260, 320, 380, 440, 500, 570, 640, 710, 790, 870, 940`; update `GRADES.mythical` to `[200, 320, 440, 640, 870]` |
| [twelve.js](../src/game/story/twelve.js) | Gate guardian waking and seal taking behind `story.done` (Act I Stage 12 cleared); show a dormant-stone toast if approached early |
| [unlocks.js](../src/game/progression/unlocks.js) | Open `world_story` after Stage 3 (or Lv 15); gate `seals` tab, `the_twelve`, and `breakout` behind Act I Stage 12 completion |
| [world-story.js](../src/game/story/world-story.js) | Keep early regional arc Chapter 12 completable via its existing 12-regional-kills option while Seals wait for Act II |
| [ui/story.js](../src/ui/story/story.js) & [bigmap.js](../src/ui/maps/bigmap.js) | Show `Act I · Stage X/12` badge, 12-Legendary trial tracker strip, and dormant seal marker states |
| `tests/` | Update Prologue, Twelve, Mythics, and Unlocks Vitest suites; add coverage for immediate stage transitions, parallel milestone hooks, and Lv 200 Mythical scaling |

### Trial requirements and saved progress

- Stages 4–11 read the saved kill journal, Guild rank, restored hearths, and dungeon floors. Specific stages also require fortress banners, vehicles, a Teacher Trial, or Will training.
- Hesper points players to the parallel Paths, Chronicles, and Sagas. Players can pursue these tracks alongside the required objectives.
- The Hydra and Harvest Wraith share one trial slot. The Green Dragon and Webmother share another.
- Older saves keep their objectives and seal progress. If a player already took a seal, the save keeps Act II open. Stages that waited for dawn open when the save loads.
- Peaceful worlds waive Legendary kills, Guild promotions, and combat training for Act I.

---

## Planned Future Expansion

Source files: [quest-registry.md](quest-registry.md), [world-lore.md](world-lore.md).

One major story arc remains planned in canon (`UNB-LEAD`): confronting the three Cantors of **the Unbound Choir**. They are **Corwen Dray, the Voice**, **Morrow Gaunt, the Wall**, and **Ilse Varrow, the Quiet Hand**.
