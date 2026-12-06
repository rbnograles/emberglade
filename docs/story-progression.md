# Emberglade Story Progression

Emberglade builds its story around one rule: **fire holds back the dusk**. Long before the hearths and keepers existed, a guild of smiths and wardens built the **Unmade Titan** to carry the world's fire. They stopped before they finished it, could not destroy it, and bound it with **twelve seals**. Each seal went to the greatest creature of one country: **the Twelve**.

Now the seals fail and evenings draw in early. **Hesper**, founder of the Seal-Watchers, guides the player from a single campfire in the Green Meadow to the throne of the Unmade Titan. Along the way, **the Unbound Choir** tries to break the remaining seals to wake the Titan.

---

## End-to-End Story Flow

```mermaid
flowchart TD
    Start["Act 0: Arrival and Opening Scene"] --> Mode{"World Start Mode"}
    Mode -->|Story Mode| Camp["Wake 10 tiles south of Hesper's camp"]
    Mode -->|Exploration Mode| Wild["Wake 300 to 700 tiles away and follow rumours or smoke"]
    Camp --> P1["Prologue Day 1: Meet Hesper, place campfire, live until dawn"]
    Wild --> P1
    P1 --> P2["Prologue Day 2: Stone tools, shelter, sleep in bed"]
    P2 --> P3["Prologue Day 3: Reach City of Beginning, speak to a citizen, return to Hesper"]
    P3 --> Reveal["Prologue Finish: 14-beat Titan revelation and map marks"]

    Reveal --> Ch1["Act II: Chapter I - Claim all 12 Seals (Lv 35 to 940)"]
    Reveal --> Chron["Parallel: 180 World Chronicles chapters (12 regions and 3 Mercenary Sagas)"]
    Reveal --> Paths["Parallel: 13 Progression Paths and Guild Ranks F to EX"]
    Reveal --> LowEmber["World Pressure: Low Ember breakouts every 15 days"]

    LowEmber -->|20 unstopped breakouts| Crumble["World Crumble: Game Over in 3 days"]

    Ch1 --> Report12["Report all 12 seals to Hesper"]
    Report12 --> Caldera["Act III: Hesper reveals the Caldera of the Unmade"]
    Caldera --> Oswin["Defeat Oswin Lastlight at the caldera stair (Lv 990, EX Trial)"]
    Oswin --> Titan["Enter the hall and defeat the Unmade Titan (Lv 1000)"]
    Titan --> Bound["Bind the Titan to its throne and report to Hesper"]
    Bound --> Post["Post-Finale: Long dusk lifts and Path of the Last Vigil completes"]
```

---

## Act 0: Arrival and World Start Modes

Source files: [opening.js](../src/game/opening.js), [story.js](../src/game/story.js), [camp.js](../src/world/camp.js).

Every fresh world plays a one-time 4-act opening scene before control starts (`story.introSeen === false`). The text adapts to the player's name, starting class (`forager`, `warrior`, `hunter`, `guardian`, `explorer`, `arcanist`, or `artisan`), and world mode.

| Mode | Starting Position | Opening Hook | How to Find Hesper |
| --- | --- | --- | --- |
| **Story** | 10 tiles (±2) south of Hesper's camp | Hesper drags the player from gloomlings into her firelight | Camp is marked (`seen: true`) from frame 1 |
| **Exploration** | 300 to 700 tiles from Hesper's camp | Player wakes alone in the tall grass of the Green Meadow | Camp smoke appears at 200 tiles; villagers give rumours rounded to 50 tiles; `BigMap` shows an amber `?` |

Hesper's camp stands in the Green Meadow (`7×7` ground with campfire, tent, and chairs). Every new game shares the same fixed map (`WORLD_SEED = 6`, `22,464 × 10,560` tiles).

---

## Act I: Hesper's 3-Day Prologue

Source files: [story.js](../src/game/story.js), [beginning-city.js](../src/world/beginning-city.js).

Each prologue day runs three steps in strict order. Completing a day with `dawn` or `sleep` opens the next day at once. Other completions open the next day at the next dawn.

| Day | Step | Objective | Trigger | Step XP |
| --- | --- | --- | --- | --- |
| **Day 1** | 1 | Speak to Hesper at her camp | `talk:hesper` (1) | 8 XP |
| **Day 1** | 2 | Make a campfire and place it before dark | `place:campfire` (1) | 15 XP |
| **Day 1** | 3 | Live through the night | `dawn` (1) without fainting | 25 XP |
| **Day 2** | 1 | Craft a stone axe and a stone pickaxe | `craft:stone_axe` (1), `craft:stone_pickaxe` (1) | 25 XP |
| **Day 2** | 2 | Build a shelter with 4 walls, a door, and a building block | `place:wall` (4), `place:door` (1), `place:floor` (1) | 35 XP |
| **Day 2** | 3 | Sleep in a bed | `sleep` (1) | 35 XP |
| **Day 3** | 1 | Travel to the City of Beginning (fallback: nearest village) | `reach` within 30 tiles (or radius + 8) | 45 XP |
| **Day 3** | 2 | Speak to anyone in the City of Beginning | `talk:village` (1) | 30 XP |
| **Day 3** | 3 | Go back to Hesper | `talk:hesper` (1) | 0 XP |

> [!IMPORTANT]
> If the player faints during Day 1 Step 3 (`Live through the night`), night survival resets. The player must survive the next night without fainting.

### Prologue Completion Rewards and Unlocks

Returning to Hesper on Day 3 triggers her 14-beat **ENDING** speech. She explains the Unmade Titan, the Twelve Seals, the keeper hearths, and the 15-day Low Ember. She also introduces her Watch, the Unbound Choir, and the Path of the Sovereign.

Completion grants and unlocks the following:

- **Rewards:** 30 glade coins, 75% of a level of XP (`END_SHARE = 0.75`), and title unlock checks (including `Voice of the Crown`).
- **World Map:** Marks all 12 Seal sites across the twelve countries as `? <Country>`.
- **Systems Opened:** Chapter I (**The Twelve**), **World Chronicles**, **Creature Breakouts** (with a 5-day grace period), and the **Seals** and **World Story** tabs in Your Chronicle.

---

## Progressive Early Unlocks and Guided Onboarding

Source files: [unlocks.js](../src/game/unlocks.js), [goals.js](../src/game/goals.js), [guide-story.js](../src/game/guide-story.js).

Core RPG panels and lore notes open step by step so Level 1 stays focused on basic survival.

| Milestone | Unlocks | Chronicle Tabs Opened |
| --- | --- | --- |
| **Level 1** | Field Guide, basic survival, Hesper's Prologue, 33 Guided Goals | None yet |
| **Level 3** (or Prologue done) | **Your Chronicle (`J`)** | `lore` (6 starter notes), `world`, `creatures`, `items` |
| **Level 5** | **Skill Tree (`K`)**, active skills | `skills` |
| **Guild Rank D** (or quest unlock) | **Fear Aura** (100 tiles) | — |
| **Level 7** (or bounty/kill/Prologue done) | **Mercenaries & Bounties** bar and Guild notes | — |
| **Level 8** (or mount/vehicle found) | Mount and vehicle tracking | `vehicles` |
| **Prologue done** (or **Level 15**) | **World Chronicles**, **Creature Breakouts**, **The Twelve** | `worldstory`, `seals` |
| **First Path Unlocked** | Progression Path tracking | `paths` |

Alongside Hesper's Prologue, **33 Guided Goals** (`goals.js`) walk new players through core survival systems. They cover gathering, smelting, farming, combat, armor, housing, sea vehicles, harsh-climate gear, and all 12 Keeper hearths.

---

## Act II: Chapter I — The Twelve Seals

Source files: [twelve.js](../src/game/twelve.js), [mythics.js](../src/game/mythics.js), [regions.js](../src/world/regions.js).

Twelve Mythical guardians hold the twelve seals across Emberglade's twelve countries. Sites sit outward from Hesper's camp, starting with the gentlest land.

### The 12-Country Progression Ladder

| # | Country | Region Level Band | Guardian | Guardian Level | Seal and What It Holds | Keeper Hearth(s) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Green Meadow | 1–35 | Griffin | 35 | Seal of Sight (its eyes) | Briarhart (`Clover Ring`) |
| 2 | Blossom Grove | 36–95 | Kitsune | 95 | Seal of Guile (its cunning) | Petalveil (`Orchid Bower`) |
| 3 | Autumn Woods | 96–160 | Leshy | 160 | Seal of Roots (its walking) | Acornback (`Amber Hollow`) |
| 4 | Pine Forest | 161–230 | Troll | 230 | Seal of Hunger (its appetite) | Conecrest (`Needle Roost`) |
| 5 | Sandy Flats | 231–310 | Sphinx | 310 | Seal of Silence (its voice) | Dunepincer (`Ochre Bowl`) |
| 6 | Canyon Lands | 311–400 | Minotaur | 400 | Seal of Ways (its way out) | None |
| 7 | Mountains | 401–500 | Cyclops | 500 | Seal of Strength (its might) | Cliffbell (`Bellstone Ledge`) |
| 8 | Open Ocean | 501–600 | Kraken | 600 | Seal of the Depths (where it sank) | Brinewheel (`Pearl Basin`), Lampfin (`Lantern Trench`) |
| 9 | Snowy Peaks | 601–700 | Jotun | 700 | Seal of Stillness (its stillness) | None |
| 10 | Frozen Wastes | 701–800 | Elder Mammoth | 800 | Seal of Memory (its memory) | Rimewing (`Rime Perch`), Driftmuzzle (`Snow Lanterns`) |
| 11 | Ashlands | 801–880 | Cerberus | 880 | Seal of the Gate (the way back up) | None |
| 12 | Volcano | 881–940 | Dragon Lord | 940 | Seal of the Heart (its burning heart) | Cindercoil (`Cinder Kiln`), Kilncrown (`Basalt Hearth`) |

### Seal Site Rules and Rewards

1. **Discovery:** Walking within 60 tiles (`TWELVE_REVEAL`) reveals a site even before the Prologue ends.
2. **Waking:** Approaching within 32 tiles (`TWELVE_WAKE`) wakes the guardian. The Kraken only rises when the player floats on salt water, stands on its stone ring, or flies within 32 tiles above `WATER_Y`.
3. **Persistence:** A slain guardian never respawns. Partial wounds heal at dawn (`newDay()`).
4. **Taking the Seal:** The seal stone changes from `lit` to `open` when the guardian dies (or when the world disables enemies). Using the open stone turns it `dark`, records the seal in `twelve.taken`, and pays **35% of a level of XP** (`SEAL_XP_SHARE`).
5. **Reporting to Hesper:** Speak to Hesper after taking seals to hear a unique lore line per seal. Each newly reported seal pays **20% of a level of XP** (`REPORT_SEAL_XP_SHARE`).
6. **Chapter I Close:** Reporting all 12 seals awards **120 glade coins**, **1 full level of XP**, and the `Seal-Bearer` title. Hesper then reveals where the Unmade Titan sleeps.

---

## Parallel Campaign Tracks (Levels 15 to 1000)

Three major systems run beside the Twelve Seals so the player grows from Level 15 to Level 1000 with full narrative context.

### 1. World Chronicles (180 Chapters Across 15 Arcs)

Source file: [world-story.js](../src/game/world-story.js).

Regional arcs unlock in Your Chronicle country by country as the player visits each biome (Green Meadow opens first).

- **12 Regional Main Arcs (144 chapters):** Each country has 12 linked chapters tracing Hesper's Watchers against the Unbound Choir. Each arc visits a Watch cairn, ambushes scouts, briefs an Elder or Guildmaster, and duels 2 sellsword captains. It also storms 4 fortresses (or fills missing slots with a second keeper hearth or Unbound camp). Finally, it restores the country's hearth (or checks a cairn), delves Floor 3+ of the regional dungeon, and claims the Seal.
- **3 Mercenary Sagas (36 chapters):** Claim these in the Mercenaries & Bounties menu.
  - **Saga I — The Iron Company Betrayal (Lv 15–150):** Hunt Free-Company captains who broke Hesper's truce across 6 inner fortresses.
  - **Saga II — Blood & Banner of the Warlords (Lv 160–500):** Break the Warlord coalition across canyons, peaks, and frozen passes, and expose their Unbound masters.
  - **Saga III — Velaris Pact & Hesper's Guard (Lv 520–960):** Unite High Arbiter Morvain of Velaris, Tier 1 Apex Legends, and Hesper's Watchers against the Unbound Citadels.
- **9 Hesper Milestones:** Milestones trigger at 5, 15, 30, 50, 75, 100, 125, 150, and 180 chapters done. Together they pay 120,300 coins, stat and skill points, XP, and titles up to `Eternal Witness of the Watch`.

### 2. The 13 Progression Paths

Source files: [questlines.js](../src/game/questlines.js), [teachers.js](../src/game/teachers.js).

Nine teachers wait in hermitages (or in Velaris for Arch-Confessor Vaelen), and four endgame Paths award the EX armor suits piece by piece.

| Path | Steps | Quest Giver / Teacher | Unlock Gate | Key Progression Rewards |
| --- | --- | --- | --- | --- |
| **Path of the Forge** (`forge`) | 6 | Mistress Orelda Emberforge | Level 20 | 7,640 coins, 17.5 levels XP, 2 arts |
| **Path of the Loom & Rune** (`artisan`) | 6 | Matriarch Sable Threadweaver | Level 36 | 14,570 coins, 20 levels XP, crafting relics |
| **Path of the Beast Hunter** (`hunter`) | 6 | Warden Thorne Greystalk | Level 60 | 12,445 coins, 19.5 levels XP, 2 arts |
| **Path of the Arcanist** (`arcanist`) | 6 | Archmage Ottilie Starweave | Level 96 | 16,220 coins, 20.5 levels XP, 2 arts |
| **Path of the Hearths** (`hearths`) | 6 | Keeper Elowen Mossmantle | Level 100 | 14,810 coins, 20 levels XP, 2 arts |
| **Path of the Kindled Will** (`invocations`) | 10 | Master Kaien Arashi | Level 100 | 182,240 coins, 89 levels XP, Will (Haki) & Invocation arts |
| **Path of the Vanguard** (`vanguard`) | 6 | Commander Rael Ironward | Level 161 | 22,150 coins, 20.5 levels XP, 1 art |
| **Path of the Sovereign & Hero** (`sovereign`) | 6 | Ex-Marshal Caelen Highwall | Level 250 | 14,330 coins, 20.5 levels XP, `Hero` (Step 2) and `King` (Step 4) authority titles |
| **Path of Absolute Pardon** (`pardon`) | 6 | Arch-Confessor Vaelen (Velaris) | Level 350 + clue | 28,400 coins, 22.5 levels XP, 6-piece Sovereign's Absolution set |
| **Path of the Aegis** (`aegis`) | 6 | Guild Master | Guild Rank SSS | 51,000 coins, 22.5 levels XP, 6-piece **Aegis Prime** EX suit |
| **Path of the Eclipse** (`eclipse`) | 6 | Guild Master | Guild Rank SSS | 51,000 coins, 22.5 levels XP, 6-piece **Eclipse Reaver** EX suit |
| **Path of the Tempest** (`tempest`) | 6 | Guild Master | Guild Rank SSS | 51,000 coins, 22.5 levels XP, 6-piece **Tempest Zero** EX suit |
| **Path of the Last Vigil** (`vigil`) | 6 | Oswin Lastlight | Oswin has yielded | 91,000 coins, 14 levels XP, 6-piece **Ember Vigil** EX suit (cannot be crafted) |

### 3. The Adventurers' Guild (Ranks F to EX)

Source file: [guild.js](../src/game/guild.js).

Every rank above F adds `+5%` XP from all sources and unlocks its rank armor set. Wearing all 6 pieces of a rank set from **Rank S** upward grants flight.

| Rank | Min Level | Merit Quests | Mythical Quests | Promotion Fee | Promotion Trial |
| --- | --- | --- | --- | --- | --- |
| **F** | 1 | 0 | 0 | 0 coins | Starting rank |
| **E** | 10 | 8 | 0 | 60 coins | Slay 6 Common creatures |
| **D** | 25 | 10 | 0 | 200 coins | Common lair hunt (or 10 Common) |
| **C** | 50 | 14 | 0 | 500 coins | Rare lair hunt (or 4 Rare) |
| **B** | 100 | 18 | 0 | 1,200 coins | Unique lair hunt (or 10 Rare) |
| **A** | 175 | 22 | 0 | 3,000 coins | Legendary territory hunt (or 1 Legendary) |
| **S** | 300 | 28 | 0 | 8,000 coins | Legendary III hunt (unlocks flight armor & Rank Arts) |
| **SS** | 500 | 34 | 3 | 20,000 coins | Slay 2 Mythical+ creatures |
| **SSS** | 800 | 42 | 6 | 50,000 coins | Slay 4 Mythical+ creatures (opens Aegis, Eclipse, Tempest Paths) |
| **EX** | 1000 | 50 | 10 | 150,000 coins | Beat **Oswin Lastlight** at the Caldera stair (grants EX Arts) |

---

## Act III: Finale — The Caldera of the Unmade

Source files: [finale.js](../src/game/finale.js), [caldera.js](../src/world/caldera.js).

Once all 12 seals sit in the player's keeping, none remains on its stone to hold the Titan down. Hesper delivers a 6-beat speech revealing the **Caldera of the Unmade** in the Volcano and marks it on the map and compass.

### Stage 1: Oswin Lastlight, the Last Warden (Level 990)

- **Location:** Head of the great stair descending into the Caldera of the Unmade.
- **Role:** The last surviving member of the Twelve's wardens (an order Kaien once fought beside). He wears the soot-black and gold **Ember Vigil** EX suit.
- **Outcome:** Oswin never dies. At his last blow he kneels and yields, opening the stair down. Yielding completes the **Guild EX Promotion Trial** and opens the **Path of the Last Vigil**. On that Path, Oswin rekindles a suit of Ember Vigil for the player piece by piece.

### Stage 2: The Unmade Titan (Level 1000)

- **Location:** Seated on its makers' throne at the foot of the caldera stair.
- **Wake Condition:** The Titan stays seated and unharmed until the player enters the hall holding **all 12 seals** AND after **Oswin has yielded**. Without both, the Titan does not stir.
- **Combat:** When both conditions hold, the twelve seals burn. The Titan rises from its throne over `RISE_TIME` for the hardest boss fight in the game.
- **Resolution:** Defeating the Titan binds it back to its throne with the twelve seals (`finale.bound = true`). The player receives **1 full level of XP**, the Titan's drops, and qualifies for `Savior of Emberglade` (`title_world_saver`). The HUD announces: *"The long dusk lifts"*.

### Stage 3: Hesper's Epilogue

Returning to Hesper after binding the Titan triggers her final 7-beat speech. She reveals the last truth of the canon:

- No gods made the Titan. A guild of smiths and wardens built it from the first fire so nobody had to tend a flame again.
- The Titan woke wanting more, so the makers stopped and bound it.
- The keepers lit the twelve hearths from embers of the Titan's own fire.
- **Bound is not ended.** Fragments (such as **The Sundered**) still slip out, so the world remains playable, but the days grow longer instead of shorter.

---

## World Pressure and Fail State: The Low Ember

Source files: [disasters.js](../src/game/disasters.js), [raids.js](../src/game/raids.js).

> [!WARNING]
> Standard 3-day raids never cause World Crumble. Only unstopped **15-day Low Ember breakouts** add to `raids.breaks`.

1. **Every 15 Days (`BREAKOUT_EVERY = 15`):** The sleeping Titan draws a breath. Every hearthward dims for a night called **the Low Ember**.
2. **3-Day Warning (`WARN_DAYS = 3`):** Hesper's Watch reads the tremor charts and warns which great creature will break loose and which castle it will attack.
3. **The March (4 to 6 Days):** At dusk, the creature leaves its pool, wrecks villages on its path, and batters the target castle. Defeating it pays its bounty, clears local castle bounty, and grants King's gold.
4. **World Crumble (`MAX_RAID_BREAKS = 20`):** Leaving a breakout unstopped increments `raids.breaks`. Reaching **20 unstopped breakouts** triggers **World Crumble**: nearby great creatures break loose within 160 tiles and **Game Over** arrives after **3 days** (`CRUMBLE_DAYS = 3`).

---

## Planned Story Expansion

Source files: [quest-registry.md](quest-registry.md), [world-lore.md](world-lore.md).

One major story arc sits in canon design as planned content (`UNB-LEAD`): confronting the three Cantors who lead **the Unbound Choir**:

- **Corwen Dray, the Voice:** Believes finishing the Titan will end the dusk forever without hearths.
- **Morrow Gaunt, the Wall:** Holds the Unbound Citadels and uses Corwen's faith to seize the old Hearthcrown's lordships.
- **Ilse Varrow, the Quiet Hand:** Runs the spies and seal thefts, trusting neither of the other two.
