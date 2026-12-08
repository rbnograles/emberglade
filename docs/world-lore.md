# World Lore

The canon of Emberglade: what the world is, as the game already says it. Quests, story beats, item text and journal pages are checked against this file before they are written (the `quest-narrative-coherence` skill), and every quest is recorded in [quest-registry.md](quest-registry.md).

**Status: draft, 2026-12-04; decisions from the same day are marked *(decided)*.** Drawn only from the game's own text in the working tree on that date. Nothing below was invented: where the game is silent the file says so, and where two parts of the game disagree the file picks a **provisional** reading and sends the choice to [Open Questions](#open-questions) at the end. A provisional line is marked *(provisional, Qn)*.

How to read it:

- `file:line` points at the line that says it. Text in "quotes" is the game's own wording.
- **[UI]** the player reads it in the game. **[data]** a name or value in game data. **[comment]** a code comment the player never sees. **[doc]** a design doc.
- Gaps the player can perceive carry one of two tags (from the `worldbuilding-and-lore` skill):
  - **HIDDEN_BUT_KNOWABLE**: the canon knows the answer and the player can learn it later.
  - **INTENTIONALLY_OMITTED**: the canon knows the answer and the game will never say it.
  - A gap whose answer nobody has written yet is not a mystery, it is a hole. Those are listed in Open Questions as **backbone to write**, and new content does not lean on them until they are answered.

---

## World Overview

### Setting

**Emberglade** is one fixed world. "every new game is made on this map, the same lands, regions and names each time" (`src/world/geography/worldtypes.js:20`), with `WORLD_SEED = 6` (`src/world/geography/worldtypes.js:21`). The name is the logo's idea: "the ember and the glade in one mark" (`docs/logo/index.html:33`).

It is a sea world 22,464 by 10,560 tiles (`src/world/geography/region-map.js:12-13`):

- a great mainland, a chain of 20 lands (`src/world/geography/lands.js:15`);
- a smaller continent of 13 (`src/world/geography/lands.js:16`);
- 12 capes and peninsulas (`src/world/geography/lands.js:17`);
- 26 islands of fair size, 5 of them long, and 26 small islands (`src/world/geography/lands.js:18-20`);
- the starter island, placed first, in open sea (`src/world/geography/lands.js:8`).

The land is made of **twelve kinds of country**, each with its own level band and its own guardian (`src/world/geography/regions.js:52-63`). They are split into **72 regions** (`src/world/geography/region-map.js:71`), each with its own name and its own slice of the band. Distance is counted in **tiles**, even in speech: "… lies … tiles to the …" (`src/game/story/story.js:51`) [UI]. Money is **glade coins** (`src/ui/story/lore-notes.js:5`) [UI].

### The premise, in Hesper's words

All [UI], from the end of her prologue (`src/game/story/story.js:60-65`):

1. "Before the hearths, before the keepers, something was made and never finished: the Unmade Titan." (`:61`)
2. "Those who made it could not end it, so they bound it with twelve seals." (`:61`)
3. "Each seal was given to a great creature to guard, the greatest of their kind: the Twelve." and "As long as the seals hold, the Titan sleeps." (`:62`)
4. "The seals are failing. That is the dusk you feel." Meanwhile "a choir of fools who call themselves the Unbound" would "break the last of them to see what wakes." (`:63`)
5. "No lone wanderer can hold back what is coming." (`:64`) Hesper is "too old to walk that far. You are not." (`:65`)

So the player sets out to reach the seals before the Unbound do, starting with the gentlest country and working outward.

### Tone

Cozy survival at the edge of something very old and very large. Comfort is small and physical: a fire, a roof, a bed. Dread arrives as the evening coming early. The house voice is plain, dry and understated:

- "Hands are good. Tools are better." (`src/game/story/story.js:43`) [UI]
- "A fire keeps the dark off your face. Walls keep it off your back." (`src/game/story/story.js:44`) [UI]
- "Now you know why it charged rent." (`src/game/creatures/mythics.js:271`) [UI]

The full voice rules are under [Rules and Constraints](#voice).

### Core themes

These themes are read from the text, not added to it:

- **Fire against the dusk.** "The dusk comes earlier every year." (`src/game/story/story.js:36`). "The fire keeps the dusk at bay." (`src/ui/story/story.js:81`). Hearths, campfires and keepers are how people hold the dark back.
- **Keeping.** Keepers guard hearths, the Twelve guard seals, Hesper keeps watch, and a taken seal is "in your keeping" (`src/game/story/twelve.js:139`).
- **The unfinished.** The Titan "was never finished, and it has not forgiven that." (`src/game/creatures/mythics.js:375`) [UI]
- **Memory and loss.** The Elder mammoth "remembers when the wastes were green" (`src/game/creatures/mythics.js:64`). "The ash keeps no record of what it was." (`src/game/creatures/regional-rows.js:115`). A buried king climbs out of the dunes "looking for his kingdom" (`src/game/creatures/regional-rows.js:109`).

### Element X: the hearth against the dusk *(decided, Q2)*

The `worldbuilding-and-lore` skill asks for one idea that runs through every level of the world. The game already has one: **fire is how people hold back the Titan's dusk.** It runs through every level:

| Level | Where fire holds back the dusk |
| --- | --- |
| Name | "the ember and the glade in one mark" (`docs/logo/index.html:33`) |
| Cosmology | The Dragon Lord's seal holds "The fire the Titan was lit with" (`src/game/creatures/mythics.js:287`). Fire made the Titan too: an open thread, see Q7 |
| Land | Restored keeper hearths "stabilize the region's ley lines against Titan erosion" (`src/game/story/world-story.js:287`) |
| Settlements | The City of Beginning is built round "Central Dawn Hearth Plaza" with "an eternal campfire" and a "Chapel of the First Flame" (`src/world/settlements/beginning-city.js:10,14`) |
| People | Hesper's whole first lesson is a fire before dark (`src/game/story/story.js:36`) |
| Mechanic | "Creatures will not step into the light of a campfire you have built" (`src/ui/story/lore-notes.js:3`) |

---

## Factions

How the factions stand toward each other, as far as the text says. A blank cell means the game says nothing.

| | Unbound | Hesper's Watch | Free Companies | Guild | Velaris | Crowns | Villages |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Unbound** | | enemy | paid by them; lead the Warlords | | target of the pact | | |
| **Hesper's Watch** | enemy | | truce, broken by some | trusts Guildmasters | pact (Saga III) | | trusts Elders |
| **Free Companies** | fund and serve them | broke the truce; the honourable join the defence | | | lower their blades at its walls | | |
| **Velaris** | target of the pact | pact | binds the honourable ones | | | defies the royal embargo | |

Sources: `src/game/story/story.js:63`, `src/game/story/world-story.js:71,82,93,256,409,426`, `src/world/settlements/exile-city.js:967,971`.

### The Unbound (the Unbound Choir)

- **What they want:** to break the last seals "to see what wakes" (`src/game/story/story.js:63`) [UI].
- **Who leads them:** nobody named. **HIDDEN_BUT_KNOWABLE**, backbone to write (Q6). The design plans "Leaders of the Unbound, beaten in a raid or a stealth mission" (`docs/superpowers/specs/2026-11-30-the-twelve-design.md:234`) [doc].
- **Where they sit:** the Unbound Citadels, fortress tier 6 at base level 650 (`src/world/settlements/fortresses.js:48`). The last fortress is the "Citadel of the Unbound Choir" (`src/world/settlements/fortresses.js:109`) [data].
- **Allies:** the Warlord coalition ("uncover their Unbound masters", `src/game/story/world-story.js:82`). They are funded with Free-Company bullion (`src/game/story/world-story.js:409`), and their relic thieves hire sellswords as escorts (`src/game/story/world-story.js:267`).
- **Enemies:** Hesper's Watch and the player.
- **Now:** active in every country:
  - scouting bands and coded "Choir dispatches" (`src/game/story/world-story.js:236-237`);
  - sellswords seizing places "to cut off Hesper's lowland couriers" (`src/game/story/world-story.js:247`);
  - a War-Council "threatening Hesper's camp" (`src/game/story/world-story.js:328`).
- The heroic side of the game also uses the word "Unbound". See Q5.

### Hesper's Watch (the Watchers, the Seal-Watchers)

- **What they want:** to watch the seals and track the dusk.
- **Who leads them:** Hesper *(decided, Q4)*. Her role title is "Seal-watcher" (`src/game/settlements/villagers.js:79`) [data].
- **Where they sit:** Hesper's camp. The Watch's other places:
  - the old watch-cairns she "planted … before the prologue began" (`src/game/story/world-story.js:228`);
  - "the ancient Watcher road" (`src/game/story/world-story.js:277`);
  - the Watchfire, the Watch's centre: each arc "binding its skies and roads back to the Watchfire" (`src/game/story/world-story.js:338`).
- **Allies:**
  - Elders and Guildmasters, the only people trusted with "Seal tremor charts" (`src/game/story/world-story.js:256`);
  - Velaris, by pact (`src/game/story/world-story.js:90`);
  - the honourable Free Companies (`src/game/story/world-story.js:426`).
- **Enemies:** the Unbound, and the Free-Company captains who "broke Hesper's truce" (`src/game/story/world-story.js:71`).
- **Now:** stretched thin.
  - "Outer Watchers vanished … while mapping Unbound supply lines." (`src/game/story/world-story.js:307`)
  - A "golden paladin … abandoned the Seal-Watchers" (`src/game/settlements/mercenaries-data.js:340`). **HIDDEN_BUT_KNOWABLE:** the rumour says Hesper speaks of it.

### The Free Companies

- **Who they are:** 70 mercenaries in nine tiers, from "Local Sellswords & Road Bounty Hunters" to "Apex Mercenary Legends of the Realm" (`src/game/settlements/mercenaries-data.js:132-215`) [comment].
- **What they want:** pay. Tiberius "now sells his wrath to the highest lord" (`src/game/settlements/mercenaries-data.js:309`).
- **Who leads them:** no one. Merewyn-Thane, "The First Blade of the Glade", is "First among the Hundred" (`src/game/settlements/mercenaries-data.js`) [data]. Renamed from Kassandra-Vael under Q10.
- **They are split into three:**
  - **The Iron Company:** broke Hesper's truce and fortified the borderlands (Mercenary Saga I, `src/game/story/world-story.js:68-71`). Who they are is never said.
  - **The Warlords:** a coalition across "canyons, peaks, and frozen passes" with Unbound masters (Saga II, `src/game/story/world-story.js:79-82`). Fortress tier 5 is the "Warlord Stronghold" (`src/world/settlements/fortresses.js:47`).
  - **The honourable companies:** Hesper and Morvain "bind" them into "Emberglade's final defense" (Saga III, `src/game/story/world-story.js:426`).
- **The player and the Companies:** a player with the Hero title commands them (`src/game/progression/titles-data.js:6657`).

### The Adventurers' Guild

- **What it is:** ranks F, E, D, C, B, A, S, SS, SSS and EX (`src/game/settlements/guild.js:13`). "Every castle's old barracks is a guild hall, and every village square has a guild board." (`src/ui/story/lore-notes.js:16`) [UI]
- **Who leads it:** Aurelia, "The Guildmistress" (renamed from "The High Arbiter of the Guild" under Q9), rank SSS, who "Commands all thirty Guild Enforcers" (`src/game/settlements/mercenaries-data.js:267,399`) [data]. Castle Guild Masters "answer directly to the SSS-Rank High Arbiter" (`src/game/settlements/mercenaries-data.js:398`). Velaris's leader holds the same title: Q9.
- **Named people:**
  - Solarius, "The Sovereign Enforcer", the lone EX-rank enforcer (`src/game/settlements/mercenaries-data.js:268`);
  - Guildmaster Alistair in the City of Beginning (`src/world/settlements/beginning-city.js:414`).
- **Allies:** Hesper's Watch (`src/game/story/world-story.js:256`).
- **Now:** boards post new quests each morning, sized to the reader's rank (`src/ui/story/lore-notes.js:16`).
- **The EX suits** *(decided 2026-12-04)*: Aegis Prime, Eclipse Reaver and Tempest Zero, beside Transcendent. The guild master offers each to a candidate for EX (rank SSS and up) as a Path in the Chronicle, a piece for every deed the suit was built for: the Aegis for standing between the people and what comes (great creatures on the march, hearths, fortresses, the Behemoth), the Eclipse for the hunt (Legendaries, the Unbound's sellswords, the Ashen archon, the Cinder wyrm, Abominations), the Tempest for speed and reach (every country, the Stormcrow, the Storm giant, the seals). Reaching EX still registers all four for crafting (`src/game/story/questlines.js`: `aegis`, `eclipse`, `tempest`).
- **The EX trial** *(decided)*: beat Oswin Lastlight, the Last Warden, at the stair of the Caldera of the Unmade. It was "slay an Absolute" (`src/game/settlements/guild.js:93`). The Guild sets its highest rank by the last of the Twelve's wardens, so nobody needs to have beaten the Titan to be EX, and EX armour comes before the Titan.

### Velaris (the Neutral Sanctuary)

- **Name:** "Great Exile Pardon City of Velaris" (`src/world/settlements/exile-city.js:45`) [data].
- **What it wants:** peace and absolution. "We of Velaris know strength beyond measure — that is why we cherish peace above all." (`src/world/settlements/exile-city.js:843`) [UI]. "Velaris answers to no crown." (`src/world/settlements/exile-city.js:967`) [UI]
- **Who leads it:** High Arbiter Morvain, level 400 (`src/world/settlements/exile-city.js:797-799`), with Arch-Confessor Vaelen, level 395, who sets the Pardon trials (`src/world/settlements/exile-city.js:837-843`).
- **Founding:** co-founded by the mercenary Leonidas-Rex "to separate honorable warriors from common brigands" (`src/game/settlements/mercenaries-data.js:367`) [data]. That name needs a decision: Q10.
- **Allies:**
  - Hesper, by pact (`src/game/story/world-story.js:90,426`);
  - the honourable Free Companies. "Even the 100 Mercenaries and Guild Enforcers lower their blades at Velaris's star walls" (`src/world/settlements/exile-city.js:971`).
- **Rivals:** the crowns. Its traders "ignore every royal Trade Embargo" (`src/world/settlements/exile-city.js:967`), and it pardons those the Realm has priced.
- **Law:** no fighting inside. The "Peace Ward blocks all combat damage" (`src/game/simulation/game.js:5875`), with the banner "SANCTUARY WARD" (`src/game/progression/announcements.js:471`).

### The castles and their crowns ("the Realm")

- **Ranks:** each castle's garrison runs "Militia", "Soldier", "Elite soldier", "Knight" and "King" (`src/game/settlements/garrison.js:11-15`). Kings wear "a crown, not a helmet" (`src/game/settlements/villagers.js:166`).
- **Law:** the Realm prices heads, from "Clean Slate" to "APEX ANATHEMA" (`src/game/settlements/law.js:43-62`), with a banner that names "The Realm" and says it "Has Placed a Price on Your Head" (`src/game/progression/announcements.js:276`). There is also a royal Trade Embargo (`src/world/settlements/exile-city.js:967`).
- **Who rules:** no kingdom and no ruler is named. Kings take names from the villager pools (`src/game/settlements/villagers.js:234`). Backbone to write: Q13.

### The villages and their Elders

- **Who leads them:** "Every village has an Elder, marked with a gold !." (`src/ui/story/lore-notes.js:20`) [UI]
- **Trade:** villagers trade for glade coins (`src/ui/story/lore-notes.js:5`).
- **Now:** "At night creatures raid villages: the people run, the militia fight, and anyone hurt stays indoors until morning." (`src/ui/story/lore-notes.js:5`) [UI]

### The Twelve

Guardians, not a faction with aims of their own. Each holds one seal and, in it, "one part of what the Titan was meant to be" (`src/game/creatures/mythics.js:262`). The Mythical tier is theirs alone: "There is none of the Mythical tier: that belongs to the Twelve." (`src/game/creatures/mythics.js:359`). They are listed under [Characters](#the-twelve-1).

### The keepers

Twelve creatures, each at one hearth site. Restoring a site teaches a workbench carving (`src/game/settlements/keepers.js:1`). They have no lore text of their own (`src/game/settlements/keepers.js:3-14`). They are listed under [Characters](#the-keepers-1).

### The dragons

"the five dragons of the countries, subjects of the Dragon Lord of the volcano" (`src/game/creatures/mythics.js:433`) [comment]. "Every dragon bows to the Dragon Lord because the Lord kept this." (`src/game/creatures/mythics.js:287`) [UI]

---

## Locations

### The twelve kinds of country

Bands, tiers and guardians: `src/world/geography/regions.js:52-63`. Names: `src/world/terrain/biomes.js`, the one name of each country *(Q8, made real on 2026-12-04: the Chronicles badges, keeper habitats, guide, journal and map use it; the `map-tiers.js` titles are gone)*.

| Country | Band | Stage | Guardian, and its seal | Keepers | Other names in the game |
| --- | --- | --- | --- | --- | --- |
| Green Meadow | 1–35 | Starter | Griffin, Seal of Sight | Briarhart | none |
| Blossom Grove | 36–95 | Early | Kitsune, Seal of Guile | Petalveil | none |
| Autumn Woods | 96–160 | Early-Mid | Leshy, Seal of Roots | Acornback | none |
| Pine Forest | 161–230 | Mid | Troll, Seal of Hunger | Conecrest | none |
| Sandy Flats | 231–310 | Mid | Sphinx, Seal of Silence | Dunepincer | none |
| Canyon Lands | 311–400 | Mid-High | Minotaur, Seal of Ways | none | none |
| Mountains | 401–500 | High | Cyclops, Seal of Strength | Cliffbell | none |
| Open Ocean | 501–600 | High | Kraken, Seal of the Depths | Brinewheel, Lampfin | none |
| Snowy Peaks | 601–700 | Late | Jotun, Seal of Stillness | none | none |
| Frozen Wastes | 701–800 | Late | Elder mammoth, Seal of Memory | Rimewing, Driftmuzzle | Rimeheart Tundra (still in `src/game/settlements/mercenaries-data.js:196,302`) |
| Ashlands | 801–880 | Endgame | Cerberus, Seal of the Gate | none | none |
| Volcano | 881–940 | Endgame | Dragon Lord, Seal of the Heart | Cindercoil, Kilncrown | Volcanic Lands (still in `src/game/settlements/mercenaries-data.js:183,212`). The Caldera of the Unmade is now a place inside it |

- The meadow's three regions are 1–10, 10–20 and 20–35. Every other country is cut into thirds (`src/world/geography/regions.js:75-76`).
- Abominations appear only in the Ashlands and the Volcano (`src/world/geography/regions.js:62-63`).
- Region names come from a pool per country (`src/world/geography/region-names.js:6-17`), "Short, easy to say, and Emberglade's own." (`:3`). The fixed seed decides which of them appear.

### What each country already tells the player

Each country's lines below are sorted by how the skill's three Jenkins modes deliver lore:

- **Evocative:** the journal and map line, which the player reads once they have walked the country (`src/ui/story/world-lore.js`, shown at `src/ui/maps/bigmap.js:947`).
- **Embedded:** a bestiary line that hints at the past.
- **Enacted:** what Hesper says when the player takes that country's seal (`src/game/creatures/mythics.js:264-289`).

| Country | Evocative | Embedded (bestiary) | Enacted (seal) |
| --- | --- | --- | --- |
| Green Meadow | "The gentlest country there is" (`world-lore.js:3`) | Griffin: "takes whatever crosses its shadow" (`mythics.js:15`) | "While that seal holds, it sleeps blind." (`mythics.js:265`) |
| Blossom Grove | "not as empty as it looks" (`world-lore.js:5`) | Peryton "casts the shadow of a man, and nobody knows why" (`mythics.js:31`) | "The fox kept that cleverness, and it shows." (`mythics.js:267`) |
| Autumn Woods | "good hunting under the leaves" (`world-lore.js:4`) | Leshy, "The old keeper of the woods" (`mythics.js:24`) | "the Titan could not take a single step" (`mythics.js:269`) |
| Pine Forest | "poor in clear lines of sight" (`world-lore.js:6`) | Dire bear, "A bear from before the keepers" (`mythics.js:38`) | "paying that hunger off one traveller at a time" (`mythics.js:271`) |
| Sandy Flats | "Dry, flat and bare" (`world-lore.js:7`) | Buried king, "looking for his kingdom" (`regional-rows.js:109`) | "the only answer it ever heard was the Titan's" (`mythics.js:273`) |
| Canyon Lands | "Easy to get lost in" (`world-lore.js:13`) | "The rim people leave it gifts" (`mythics.js:87`) | "a maze it cannot find the end of" (`mythics.js:275`) |
| Mountains | "golems walk by day and night" (`world-lore.js:8`) | Golem: "Mossy stone that got up and walked" (`mythics.js:505`) | "carried it for an age and never once used it" (`mythics.js:277`) |
| Open Ocean | "A boat keeps you safe from what swims in it" (`world-lore.js:14`) | Kraken: "as old as the sea" (`mythics.js:96`) | "sunk before it was bound" (`mythics.js:279`) |
| Snowy Peaks | "for anyone who can stand the cold" (`world-lore.js:9`) | Jotun "left over from the first winter" (`mythics.js:59`) | "The first winter froze the Titan where it lay." (`mythics.js:281`) |
| Frozen Wastes | "Rime rock and old cairns" (`world-lore.js:10`) | Frost warden on "the old wall of the wastes" (`regional-rows.js:77`) | "remembered for it, and grieved" (`mythics.js:283`) |
| Ashlands | "kiln ruins and buried hoards" (`world-lore.js:12`) | Banshee "mourns the land as it was before the ash" (`mythics.js:84`) | "now it is shut from above, by you" (`mythics.js:285`) |
| Volcano | "Lava does not forgive a wrong step" (`world-lore.js:11`) | Starfallen "fell out of the sky into the burning mountain" (`regional-rows.js:117`) | "The fire the Titan was lit with." (`mythics.js:287`) |

### Settlements

**Hesper's camp.** "one to a world, a lone tent and fire out in the wild where the story begins" (`src/world/features/camp.js:5`) [comment]. It is always in the Green Meadow (`src/world/features/camp.js:9`), in the starting region of Dewhaven. Her house holds the first of Dewhaven's **five ward totems** (`ward_totem`); four outlying totems (Northwatch, Eastbrook, Westvale, and Duskhollow) stand across Dewhaven so Hesper can regain control over the region and protect it before the player leaves for the City of Beginning (`src/world/features/camp.js`, `src/game/story/story.js`). Dunstan holds the last totem at Blackthorn Palisade. The five lit totems extend Hesper’s night ward past the outer pedestals. **Duskmaw** (`duskmaw`, Legendary, Lv 65) prowls Duskhollow in a later hunt from Hesper. Once defeated, it never appears in Dewhaven or any other part of the game again (`src/game/creatures/mythics.js`).

**The City of Beginning.** The starter city in the 1–35 meadow (`src/world/settlements/beginning-city.js:2,37`). "every traveller in this country begins their journey within its walls." (`src/game/story/story.js:51`) [UI] Inside (`src/world/settlements/beginning-city.js:10-14`):

- Central Dawn Hearth Plaza, with its eternal campfire;
- the Adventurers' Guild Hall of Beginning;
- the Elder's Watch Hall, where Elder Rowan, "who knows Hesper", sits;
- the Dawnlight Inn;
- the Chapel of the First Flame.

**Velaris.** A five-pointed star citadel (`src/world/settlements/exile-city.js:2`). It stands "far from the start, in high country": the 401–500 Mountains first, then the Canyon Lands or the Sandy Flats (`src/world/settlements/exile-city.js:680`). Its people average level 350 (`src/world/settlements/exile-city.js:43`). Inside (`src/world/settlements/exile-city.js:15-24`):

- the Grand Cathedral of Absolution;
- Morvain's Pardon Dais;
- Vaelen's shrine;
- the Hall of Edicts & Archives;
- the Exile's Hearth Tavern & Inn;
- the Chapel of the Unbound Scales;
- the Crimson Bastion Keep;
- the fourteen-storey Great Spire (`src/world/settlements/exile-city.js:969`).

**Villages and castles.** Each place has one name, made of a root and an ending (`src/world/geography/placenames.js:3`). Castles end in words such as -keep, -hold, -watch and -tor (`src/world/geography/placenames.js:15`). Each castle has a garrison, a guild hall in its old barracks, ballistas, cannons and archers (`src/ui/story/lore-notes.js:4,16`).

**Landmarks.** Ruins, cottages, lighthouses, piers, ports and wrecks (`src/world/geography/landmarks.js:180`). Treasure lies out in the wild or sunk on the seabed (`src/ui/story/lore-notes.js:23`).

### Seal sites and keeper sites

- **Seal sites:** one per guardian, "graded outward from Hesper's camp so that the gentlest lies nearest" (`src/world/features/twelve.js:7-8`). On land each is a levelled square, nine by nine tiles, round the stone. At sea it is "a ring of old stone seven by seven, just above the waves" (`src/world/features/twelve.js:10-11`).
- **A taken site:** "The stone is dark. Its seal is in your keeping." (`src/game/story/twelve.js:139`) [UI]
- **Keeper sites:** twelve fixed hearths, listed with their keepers under [Characters](#the-keepers-1). The banners are "ANCIENT HEARTH RESTORED" and "SANCTUM DISCOVERED" (`src/game/progression/announcements.js:315`).

### The Caldera of the Unmade *(decided)*

- **What it is:** where the Titan sleeps. It is a sunken hall open to the sky, in the Volcano, below the mountain where the Dragon Lord "has slept on" the Seal of the Heart "since the beginning" (`src/game/creatures/mythics.js:288`). (The map once called the whole volcano by this name; since Q8 it names the country "Volcano".)
- **What is there:** a great stair down. At its head the Last Warden keeps vigil. At its foot stands the throne the Titan's makers built for it, with the Titan seated on it.
- **Gap:** HIDDEN_BUT_KNOWABLE. Hesper tells where it is once all twelve seals are in the player's keeping (`src/game/story/twelve.js:22`). Before that a player may find the Warden there without knowing what he guards.

### Fortresses

Four rings of 12, one fortress per sector in each ring (`src/world/settlements/fortresses.js:55-109`). There are six tiers (`src/world/settlements/fortresses.js:43-48`):

| Tier | Name | Base level |
| --- | --- | --- |
| 1 | Outpost Palisade | 12 |
| 2 | Watchtower Keep | 38 |
| 3 | Iron Bastion | 85 |
| 4 | Obsidian Redoubt | 175 |
| 5 | Warlord Stronghold | 350 |
| 6 | Unbound Citadel | 650 |

- Ring 1 is the Inner Midlands, 12–65. Ring 2 is the Middle Continents, 85–185. Ring 3 is the Outer Continents, 220–480. Ring 4 is the Far Horizons & Unbound Citadels, 500–900.
- No fortress stands in the ocean.
- Some fortresses sit far above their country's band (Q11).

### Dungeons

- **Dungeon tiers:** Iron Delve, Silver Crypt, Gilded Sanctum, Obsidian Vault, Abyssal Labyrinth and Sovereign Spire (`src/world/features/dungeons.js:56-126`).
- **The four known dungeons:** Ironhollow Bastion, Silvervein Catacombs, Gilded Sanctum of Ambrel and Obsidian Dreadvault (`src/world/features/dungeons.js:152-155`).
- **The twelve Calamity dungeons:** from level 100, from the Calamity of the Verdant Maw to the "Calamity of the Unmade Sovereign" (`src/world/features/dungeons.js:47,172-183`).
- **What is buried in them:** Hesper believes "fragments of the pre-Seal Titan blueprints" lie in them (`src/game/story/world-story.js:297`) [UI].

---

## Characters / Notable NPCs

### Hesper

- **Role:** the Seal-watcher, and the first person the player meets (`src/game/settlements/villagers.js:79`, `src/game/story/story.js:27`).
- **Faction:** Hesper's Watch *(decided, Q4)*.
- **Personality:** dry, unsentimental and watchful. "I'm Hesper. I watch for things most people would rather not see coming." (`src/game/story/story.js:27`) [UI] "She trades nothing, keeps to her fire, and nothing out there troubles her." (`src/game/settlements/villagers.js:77-78`) [comment]
- **Reputation:** "They'll know my name, though they may not say it kindly." (`src/game/story/story.js:51`) [UI]
- **Status:** alive. Old. Stays at her fire: "I'm too old to walk that far." (`src/game/story/story.js:65`)
- **Location:** Hesper's camp, Green Meadow.
- **Known ties:**
  - Elder Rowan of the City of Beginning knows her (`src/world/settlements/beginning-city.js:13`).
  - The mercenary Elysia "Once stood beside Hesper guarding the first campfire" (`src/game/settlements/mercenaries-data.js:341`).
  - She "knows the Eagle-Bearer" (`src/game/settlements/mercenaries-data.js:390`).

### Oswin Lastlight, the Last Warden *(decided)*

- **Role:** the last of the Twelve's wardens, the old order of heroes who fought beside the Twelve. Kaien "once fought beside the Twelve's wardens" (`src/game/story/teachers.js:17`). He is the Guild's EX trial.
- **Faction:** none now. Once the Twelve's wardens. The Guild respects him and sends its candidates for EX to him.
- **Personality:** old, courteous and immovable. He speaks little, in the same plain voice as Hesper. He tests people rather than hating them.
- **His suit:** Ember Vigil, an EX suit of his own: soot-black plate and old gold, with a fire kept burning in its chest. It cannot be crafted. *(decided 2026-12-04)* His is the only one still worn; the fallen wardens' plate lies cold on the stair, and once he has yielded he rekindles one suit from it for the player, a piece for each step of the **Path of the Last Vigil**, the helm when the Titan is bound and his vigil ends (`src/game/story/questlines.js`, `vigil`). Like every EX suit it makes its wearer twice their size (`src/render/characters/characters.js`, armourScale). In the game: `src/game/equipment/armour.js` WARDEN_SUIT and the `vigil` style in `src/render/equipment/mecha-armour.js`.
- **Status:** alive. Beaten, he yields and never dies, and he lets the winner go down the stair.
- **Location:** the head of the stair into the Caldera of the Unmade, in the Volcano.
- **Strength:** level 990, a hard fight. The Titan, at 1000 and a boss, is harder.

### The Twelve

Seal, what each seal holds and the journal line: `src/game/creatures/mythics.js:264-289`. Levels: `src/game/creatures/mythics.js:243-244`.

**Status:** each is guarding its seal until the player takes it. They are bosses, with twice the health and half again the blow (`src/game/creatures/mythics.js:293,296`).

| # | Guardian | Seal: what it holds back | Country | Lv | Bestiary line |
| --- | --- | --- | --- | --- | --- |
| 1 | Griffin | Sight: "its eyes" | Green Meadow | 35 | "Half eagle, half lion." (`mythics.js:15`) |
| 2 | Kitsune | Guile: "its cunning" | Blossom Grove | 95 | "It would rather trick you than bite you." (`mythics.js:29`) |
| 3 | Leshy | Roots: "its walking" | Autumn Woods | 160 | "Slow to anger and slower to fall." (`mythics.js:24`) |
| 4 | Troll | Hunger: "its appetite" | Pine Forest | 230 | "counts every traveller as rent" (`mythics.js:36`) |
| 5 | Sphinx | Silence: "its voice" | Sandy Flats | 310 | "It has stopped asking riddles." (`mythics.js:45`) |
| 6 | Minotaur | Ways: "its way out" | Canyon Lands | 400 | "knows every turn of the canyons" (`mythics.js:89`) |
| 7 | Cyclops | Strength: "its might" | Mountains | 500 | "herds the rams of the high pastures" (`mythics.js:50`) |
| 8 | Kraken | the Depths: "where it was sunk" | Open Ocean | 600 | "as old as the sea" (`mythics.js:96`) |
| 9 | Jotun | Stillness: "its stillness" | Snowy Peaks | 700 | "left over from the first winter" (`mythics.js:59`) |
| 10 | Elder mammoth | Memory: "its memory" | Frozen Wastes | 800 | "The last of the great herds." (`mythics.js:64`) |
| 11 | Cerberus | the Gate: "the way back up" | Ashlands | 880 | "The hound that guards the way down." (`mythics.js:80`) |
| 12 | Dragon Lord | the Heart: "its burning heart" | Volcano | 940 | "it sleeps on the mountain that burns" (`mythics.js:73`) |

The twelfth is the **Dragon Lord**. The README and the Twelve spec still say "Fire dragon", which in code is a separate Legendary, "the greatest of the Dragon Lord's kin" (`src/game/creatures/mythics.js:435`). See Q12.

### The keepers

Source: `src/game/settlements/keepers.js:3-14`.

**Status:** each waits at its hearth until restored. "To wake …, bring …." (`src/game/creatures/encounters.js:207`) [UI]

| Keeper | Hearth site | Country |
| --- | --- | --- |
| Briarhart | Clover Ring | Green Meadow |
| Acornback | Amber Hollow | Autumn Woods |
| Petalveil | Orchid Bower | Blossom Grove |
| Conecrest | Needle Roost | Pine Forest |
| Dunepincer | Ochre Bowl | Sandy Flats |
| Cliffbell | Bellstone Ledge | Mountains |
| Brinewheel | Pearl Basin | Open Ocean |
| Lampfin | Lantern Trench | Open Ocean |
| Rimewing | Rime Perch | Frozen Wastes |
| Driftmuzzle | Snow Lanterns | Frozen Wastes |
| Cindercoil | Cinder Kiln | Volcano |
| Kilncrown | Basalt Hearth | Volcano |

The Canyon Lands, Snowy Peaks and Ashlands have no keeper. Each World Chronicles arc takes its own country's seal and keeper *(Q3, made real on 2026-12-04, `src/game/story/world-story.js`)*: a keeperless country's seventh chapter is a Watch cairn ("No keeper ever lit a hearth in …"), and the Open Ocean, which has no dungeon, gives its eighth chapter to Lampfin.

### The great creatures

| Name | What it is | Where | Status |
| --- | --- | --- | --- |
| The Unmade Titan | Absolute, level 1000. "Older than the hearths and the keepers both." (`mythics.js:375`) | Sleeps under the seals *(decided, Q1)*. Something called by its name keeps a territory and can be slain | Q1 |
| Behemoth | Abomination, level 980 (`mythics.js:211,372`). "The ground gives warning before it does" (`mythics.js:373`) | Keeps a territory in any country. It crushed a castle garrison (`mercenaries-data.js:309`) | roams |
| Hydra | Legendary, level 150. "Fire is the old answer." (`mythics.js:371`) | Keeps a territory in any country | roams |
| Ashen archon | Abomination, "The lord of the Ashlands" who "burned the country grey" (`mythics.js:450`) | Ashlands | present |
| Storm giant | Abomination, "The tallest thing on the peaks." (`mythics.js:448`) | Mountains | present |
| Cinder wyrm | Abomination, coils "in the vents of the burning mountain" (`mythics.js:446`) | Volcano | present |
| Mosshound, Stormcrow, Glasswalker | The three wanderers of no country (`lore-notes.js:13`). The Glasswalker: "There is only ever said to be the one." (`mythics.js:369`) | anywhere | roam |
| Starfallen | "fell out of the sky into the burning mountain" (`regional-rows.js:117`) | Volcano | what it is "trying to" do: HIDDEN_BUT_KNOWABLE |
| Buried king | "looking for his kingdom" (`regional-rows.js:109`) | Sandy Flats | undead |
| Frost warden | walks "the old wall of the wastes" (`regional-rows.js:77`) | Frozen Wastes | still on watch |
| Winter ghost | "The ghost of the first mammoth to die in the first winter." (`regional-rows.js:113`) | Frozen Wastes | walks the old herd road |

### Path teachers

Source: `src/game/story/teachers.js:14-97`. Every teacher's home is a "Hermitage of the Kindled Will" (`src/game/settlements/villagers.js:193`).

| Teacher | Title | Lv | Path | Background |
| --- | --- | --- | --- | --- |
| Master Kaien Arashi | the Kindled Blade | 1000 | Kindled Will | "once fought beside the Twelve's wardens" |
| Mistress Orelda Emberforge | the Forge-Mother | 320 | Forge | "once stoked the great forges of the realm" |
| Matriarch Sable Threadweaver | the Loom-Mistress | 280 | Loom & Rune | "spun the court silks of a fallen dynasty" |
| Warden Thorne Greystalk | the Beast Warden | 420 | Beast Hunter | "tracked the Thornback Boar to its den" |
| Archmage Ottilie Starweave | the Arcane Master | 520 | Arcanist | "a former court evoker" |
| Commander Rael Ironward | the Vanguard Captain | 620 | Vanguard | "A retired Adventurers' Guild officer" |
| Ex-Marshal Caelen Highwall | the Retired Marshal | 720 | Sovereign & Hero | "earned both the Hero and King titles" |
| Keeper Elowen Mossmantle | the Hearth-Keeper | 820 | Hearths | "walked all twelve regions" |
| Arch-Confessor Vaelen (Velaris) | | 395 | Absolute Pardon | sets "the Six Relics of Sovereign's Absolution" (`exile-city.js:843`) |

The "court" and "realm" the teachers once served are never named: Q13.

### The City of Beginning

Elder Rowan (lv 30), Guildmaster Alistair (lv 35), Smith Torin, Merchant Lyra, Farmer Bram, Scout Tamar, Innkeeper Maren, Builder Owen, Tinker Jasper, Weaver Clara, and the watchmen Gareth, Kara, Aldric and Freya (`src/world/settlements/beginning-city.js:404-538`). Only Rowan and Alistair are named by Hesper: "Elder Rowan, the Guildmaster, or any citizen." (`src/game/story/story.js:52`)

### Velaris

- **Leaders:** High Arbiter Morvain and Arch-Confessor Vaelen.
- **Traders** (`src/world/settlements/exile-city.js:857-911`): Quartermaster Cassia, Master Armorer Korin, Apothecary Selene and Innkeeper Hobb.
- **Wardens** (`src/world/settlements/exile-city.js:931-936`): Thalor, Lyris, Orin, Sera, Bridge-Warden Kael and Bastion-Warden Wystan.
- **Citizens with a line** (`src/world/settlements/exile-city.js:962-973`): Archivist Mirella, Scribe Aldous, Sister Calista, Exiled Duke Corbin, Bard Linnet, Broker Vance, Artisan Perrin, Scholar Ambrose, Lady Rosalind, Chronicler Fen, Exile Captain Garrick and Acolyte Nessa.

Several of these names are also used by other people in the game: Q14.

### Mercenaries and enforcers tied to the story

There are 100 in all (`src/game/settlements/mercenaries-data.js:2`). These have a line that touches the canon:

| Name | Epithet | Tie | Source |
| --- | --- | --- | --- |
| Achilles-Vex | | guarded Clover Ring beside Briarhart; turned sellsword "when the meadow corruption spread" | `mercenaries-data.js:290-291` |
| Hadric-Morn | The Ash-Crowned | "challenging Keeper Cindercoil" | `:335` |
| Elysia | | stood beside Hesper at "the first campfire"; the golden paladin who left the Watch | `:340-341` |
| Tiberius | | survivor of a garrison "crushed by the Behemoth" | `:309` |
| Leonidas-Rex | The Lion of Emberglade | co-founded Velaris. His "true identity" is known to Morvain (HIDDEN_BUT_KNOWABLE) | `:216,366-367` |
| Typhon | The Unbreakable Mountain | "stood before the Unmade Titan and did not kneel" | `:219,384` |
| Merewyn-Thane | The First Blade of the Glade | "First among the Hundred" | `:220,391` |
| Aurelia | The Guildmistress | commands the thirty enforcers | `:267,399` |
| Solarius | The Sovereign Enforcer | "forged after confronting the Unmade Titan" | `:268,404` |

Several of these names come from other games or from real myth: Q10.

---

## History / Timeline

The game gives no dates, years or named ages (none in `src/`). The past is told in its own phrases: "before the hearths", "the first winter", "since the beginning", "for an age". The Era column uses those phrases. The order is the one the text implies; where the text does not fix an order, the row says so.

| Date/Era | Event | Significance today (the trace the player can find) |
| --- | --- | --- |
| "Before the hearths, before the keepers" | Unnamed makers make the Titan and never finish it (`src/game/story/story.js:61`). It was "lit with" fire (`mythics.js:287`) | The Titan exists and has "not forgiven" being unfinished (`mythics.js:375`). Dungeons hold "pre-Seal Titan blueprints" (`world-story.js:297`). The canyons are "Titan-forged" (`map-tiers.js:165`). Who the makers were: backbone to write (Q7) |
| Before the binding (order against the first winter not stated) | The Titan is sunk (`mythics.js:279`) | The Kraken's seal "remembers how far down" |
| "The first winter" | The first winter freezes the Titan "where it lay" (`mythics.js:281`) | The Jotun is "what is left of that winter". The Winter ghost walks the old herd road (`regional-rows.js:113`). The wastes were once green (`mythics.js:64`) |
| The binding | Its makers cannot end it, so they bind it with twelve seals and give each to the greatest of a kind (`src/game/story/story.js:61-62`) | Twelve seal sites. The Mythical tier belongs to the Twelve alone (`mythics.js:359`) |
| "For an age" / "since the beginning" | The Twelve guard their seals and are changed by them: the Troll feeds the hunger on travellers, the Sphinx stops asking riddles, the Dragon Lord sleeps on the heart (`mythics.js:271-288`) | Each guardian's behaviour is its seal's trace |
| After the Titan (who lit them is not stated) | The hearths and their keepers come to be. Both are younger than the Titan (`src/game/story/story.js:61`, `mythics.js:375`), and "Keepers guard the twelve hearths." (`goals.js:116`) | Twelve hearth sites. Restored hearths "stabilize the region's ley lines against Titan erosion" (`world-story.js:287`). Who lit them: Q7 |
| Unplaced | Kingdoms rise and fall | The Frost warden still walks a wall "though the kingdom behind it is long gone" (`regional-rows.js:77`). The Buried king looks for his kingdom (`regional-rows.js:109`). Sable spun silks for "a fallen dynasty" (`teachers.js:39`) |
| Unplaced | The Ashen archon burns the Ashlands grey (`mythics.js:450`) | Grey ash, dead trees, kiln ruins (`world-lore.js:12`). The banshees mourn (`mythics.js:84`). "The ash keeps no record of what it was." (`regional-rows.js:115`) |
| Unplaced | Starfallen falls from the sky into the burning mountain (`regional-rows.js:117`) | It is still there, "trying to" do something: HIDDEN_BUT_KNOWABLE, backbone to write |
| Living memory | Kaien fights "beside the Twelve's wardens"; Caelen earns the Hero and King titles (`teachers.js:17,83`) | Both now teach Paths |
| Living memory *(decided)* | The Twelve's wardens, an order of heroes, fight beside the Twelve, with Kaien among them (`teachers.js:17`). When the seals first begin to fail, the wardens hold the caldera's stair, and all but one fall | Oswin Lastlight still keeps the stair, and the Guild sets its EX rank by him |
| Living memory | Velaris is founded, co-founded by Leonidas-Rex. Before it, a high Blood Decree "meant certain death" (`exile-city.js:965`, `mercenaries-data.js:367`) | Velaris pardons the hunted |
| Living memory | Hesper's watch begins. Elysia stands with her at "the first campfire", then leaves the Seal-Watchers (`mercenaries-data.js:340-341`). Hesper plants watch-cairns (`world-story.js:228`) | Old cairns in the Frozen Wastes (`world-lore.js:10`). The Watcher road (`world-story.js:277`) |
| Recent | "The meadow corruption spread" (`mercenaries-data.js:291`) | One mercenary's backstory only. What it was: backbone to write |
| Recent | Free-Company captains break Hesper's truce (`world-story.js:71`). The Behemoth crushes a castle garrison (`mercenaries-data.js:309`) | Mercenary Saga I. Tiberius |
| Now | "The dusk comes earlier every year." (`src/game/story/story.js:36`) The seals are failing (`src/game/story/story.js:63`) | Longer evenings. The Unbound move. The prologue begins |

---

## Active Conflicts

1. **The failing seals and the dusk.**
   - The seals weaken and the dusk comes earlier (`src/game/story/story.js:36,63`).
   - Restored keeper hearths push it back *(decided, Q2)*.
   - Every fifteen days the hearthward that holds the great creatures weakens, and one breaks loose at dusk to march on a castle (`src/ui/story/lore-notes.js:15`). That field is the hearthward, and the night it weakens is the Low Ember, when the sleeping Titan's breath dims every hearth (see [the three gaps](#the-three-gaps-written-2026-12-04-drafted-by-claude-at-the-users-ask)).
2. **The race for the seals: Hesper's Watch against the Unbound.**
   - The player takes the seals for Hesper. The Unbound want them broken (`src/game/story/story.js:63-65`).
   - The twelve World Chronicles arcs fight this, one country at a time (`src/game/story/world-story.js:50-61`).
3. **The Free Companies' betrayal.** Mercenary Saga I: the Iron Company broke Hesper's truce. Saga II: the Warlord coalition serves Unbound masters (`src/game/story/world-story.js:68-83`).
4. **The Velaris Pact.** Saga III unites Morvain, the Tier 1 legends and Hesper's Watchers "against the Unbound Citadels" (`src/game/story/world-story.js:90-93`).
5. **Velaris against the crowns.** The Realm prices heads, and Velaris pardons them and ignores the royal embargo (`src/game/settlements/law.js:43-62`, `src/world/settlements/exile-city.js:967`).
6. **Night raids.** Creatures raid villages at night, and the militia fight them (`src/ui/story/lore-notes.js:5`).
7. **The Titan wakes** *(decided)*. A seal holds only at its own stone. With all twelve in the player's keeping, none holds there, and the Titan stirs on its throne.
   - Hesper always knew this would come: "No lone wanderer can hold back what is coming." (`src/game/story/story.js:64`) The point was for the seals to be whole, and in the right hands, when it did. The Unbound would have broken them, and a broken seal binds nothing.
   - She sends the player to the Caldera of the Unmade. There the Titan rises from its throne for the hardest fight in the game.
   - Beaten down, it is bound to its throne again with the twelve seals, and the long dusk lifts for good *(decided, Q16)*.

### Open mysteries

Every gap the player can perceive is fenced by at least two facts the canon states.

| Mystery | Tag | Anchors | Backbone answer written? |
| --- | --- | --- | --- |
| Where the Titan sleeps | HIDDEN_BUT_KNOWABLE: Hesper tells at twelve seals (`src/game/story/twelve.js:22`) | the Minotaur's maze (`mythics.js:275`); Cerberus's gate "the way back up" (`mythics.js:285`); the volcano's map line "Caldera of the Unmade" (`map-tiers.js:200`) | No (Q1) |
| Who made the Titan, and why | Q7 | "Those who made it could not end it" (`src/game/story/story.js:61`); "lit with" fire (`mythics.js:287`); "pre-Seal Titan blueprints" (`world-story.js:297`) | No (Q7) |
| Who leads the Unbound | HIDDEN_BUT_KNOWABLE (spec: beaten in raids) | the War-Council (`world-story.js:328`); the Citadel of the Unbound Choir (`fortresses.js:109`) | No (Q6) |
| The Lion of Emberglade's true identity | HIDDEN_BUT_KNOWABLE | Morvain knows it (`mercenaries-data.js:366`); the Lion co-founded Velaris (`:367`) | No |
| The golden paladin who left the Watch | HIDDEN_BUT_KNOWABLE | Hesper speaks of it (`mercenaries-data.js:340`); Elysia stood at the first campfire (`:341`) | Partly: Elysia |
| What the Peryton's shadow is | INTENTIONALLY_OMITTED | "casts the shadow of a man, and nobody knows why" (`mythics.js:31`); the Werewolf, "Once a woodcutter, they say" (`mythics.js:40`) | No (a small one) |

---

## Rules and Constraints

### World invariants

Content must never break these. Each comes from the code.

1. **One world.** The same lands, regions and names in every game (`src/world/geography/worldtypes.js:20`).
2. **Twelve kinds of country**, each with a fixed level band and one guardian (`src/world/geography/regions.js:52-63`). New content in a country fits its band, except where the strongholds rule decides otherwise (Q11).
3. **Twelve seals, twelve guardians, one Titan.** The Mythical tier belongs to the Twelve alone (`src/game/creatures/mythics.js:359`). Absolute is the Titan's tier (`src/game/creatures/mythics.js:374`).
4. **Seal sites grade outward from Hesper's camp**, gentlest nearest (`src/world/features/twelve.js:7-8`).
5. **Fire and floors are safe.** No creature steps into the light of a campfire the player built, or onto a floor the player laid (`src/ui/story/lore-notes.js:3`).
6. **Night creatures come out after dark from the second night on, and daylight burns them away.** Mountain, frozen and volcanic creatures keep no such hours (`src/ui/story/lore-notes.js:2`).
7. **Castle walls hold** against everything hostile except a great creature in a disaster (`src/ui/story/lore-notes.js:4`).
8. **No fighting in Velaris** (`src/game/simulation/game.js:5875`).
9. **Money is glade coins. Distance is tiles.**
10. **No gods.** None appears anywhere in the lore. "God" appears only as praise in title names, such as "God of the Hunt" (`src/game/progression/titles-data.js:4185`). Add none until Q7 is decided.
11. **The Last Warden never dies.** Beaten, he yields.
12. **The true Titan never roams.** It sits on its throne in the Caldera of the Unmade. What roams is a piece of it that slips out as the seals fail (Q1).

### Mechanics and the lore behind them

Each core mechanic gets one sentence on how it plays and one on what it means in the world. Status says whether the two agree:

- **ALIGNED:** they agree.
- **INTENTIONAL_TENSION:** they disagree on purpose.
- **No canon link yet:** a mechanic the lore does not explain.

| Mechanic | How it plays | What it means in the world | Status |
| --- | --- | --- | --- |
| Campfire light | Creatures stay out of the light | Fire holds back the dusk (Element X) | ALIGNED |
| Daylight | Night creatures burn at dawn | The gloomlings are things of the dark (`mythics.js:502`) | ALIGNED |
| Level by country | The bands rise outward from the start | The seals were graded outward from Hesper's camp | ALIGNED |
| Seals | Take all twelve and Hesper is ready to tell where the Titan sleeps (that scene is not built) | The seals hold the Titan's parts | ALIGNED |
| Keeper hearths | Restore one to learn a carving | Hearths steady the land against the Titan | ALIGNED |
| Death | "You fainted and woke at …" (`game.js:7945`) | Fainting, not dying, so the world needs no resurrection | ALIGNED |
| Great creatures come back | A slain one returns after 5, 10 or 20 days (`lore-notes.js:14`) | The ember stays in the ground of its territory and fills the shape again ([the ember in the ground](#the-ember-in-the-ground-why-a-slain-great-creature-comes-back)) | ALIGNED; the Sundered returning after the binding is INTENTIONAL_TENSION |
| Disasters | Every fifteen days one breaks loose (`lore-notes.js:15`) | The Titan's breath dims every hearth for a night, the Low Ember, and the thinnest hearthward lets its creature out ([the hearthward](#the-hearthward-and-the-low-ember-why-disasters-come-every-fifteen-days)) | ALIGNED |
| Guild ranks | F to EX by quests, trials and fees | The guild ranks the people it sends out | ALIGNED |
| EX trial | Beat the Last Warden | The Guild sets its highest rank by the last of the Twelve's wardens | ALIGNED |
| EX suit Paths | Each EX suit and Ember Vigil come a piece per step of a Chronicle Path | The Guild gives a suit to whoever does what it was built for; Oswin rekindles the wardens' plate for whoever carries on the vigil | ALIGNED |
| The Titan's throne | The Titan sits until woken, then rises to fight | It has slept on the throne its makers built since it was bound | ALIGNED |
| Bounties and pardon | Crimes raise a bounty; Velaris clears it | The Realm's law against Velaris's absolution | ALIGNED |
| Hero and King titles | Command mercenaries and the people | Hesper tells the player to earn them (`src/game/story/story.js:64`) | ALIGNED |
| Flight | All six pieces of a rank set from S up give wings (`lore-notes.js:19`) | Each piece holds a kindling lit from a crown-hearth; whole, its heat lifts the wearer ([the kindling](#the-kindling-why-rank-armour-flies)) | ALIGNED |
| Boats | Sea creatures cannot reach you in a boat | "A boat keeps you safe from what swims in it" | ALIGNED |

### Naming

The game's own pattern is plain English compounds from nature and craft words. Examples:

- region names: Greenhollow, Duskpine, Cindermaw (`src/world/geography/region-names.js`);
- keepers: Briarhart, Petalveil, Kilncrown;
- fortresses: Blackthorn Palisade, Rimeheart Bastion;
- places: a root and an ending (`src/world/geography/placenames.js:3`).

Rules:

- New names follow that pattern and stay "Short, easy to say, and Emberglade's own" (`src/world/geography/region-names.js:3`).
- Creature **kinds** may come from world folklore: Griffin, Kitsune, Leshy, Troll, Sphinx, Minotaur, Cyclops, Kraken, Jotun and Cerberus are the backbone. They are kinds of beast, not characters from someone else's story.
- *(provisional, Q10)* Names of gods, of heroes from myth and history, and of characters from other games or anime are not used for people, gear or techniques.
- *(provisional, Q14)* One name, one named person. Random villagers drawn from the name pools may repeat.

### Voice

*(provisional, Q15)* The house voice is the one Hesper, the bestiary, the seals and the journal already use:

- Short, plain sentences. Dry, and understated rather than grand: "Sailors say it is as old as the sea. It has pulled down bigger things than you." (`src/game/creatures/mythics.js:96`)
- A speaker with a point of view, not a wiki: "which explains a good deal about the Kitsune" (`src/game/creatures/mythics.js:268`).
- An unexplained proper noun is fine when the canon knows what it means.
- In-world speech may use what the people of the world would know: tiles, coins, guild ranks, days. Game-system numbers stay out of speech: levels, tiers, bounty levels as numbers, piece counts, roster counts.

The newer systems often break this voice. Examples that would need rewriting:

- "Complete the Mythical Trials of Velaris to forge the 6-piece Sovereign's Absolution armor" (`src/game/story/questlines.js:609`)
- "The undisputed #1 Mercenary of Emberglade" (`src/game/settlements/mercenaries-data.js:391`)
- "a Level 8 Blood Decree meant certain death." (`src/world/settlements/exile-city.js:965`)
- "Even the 100 Mercenaries and Guild Enforcers lower their blades" (`src/world/settlements/exile-city.js:971`)

### Names to change or decide on

Q10 decides these:

| Kind | Names | Where |
| --- | --- | --- |
| Characters from other games | Kassandra-Vael, "The Eagle-Bearer of the Glade"; Kratos-Morn (renamed Merewyn-Thane and Hadric-Morn, 2026-12-04) | `src/game/settlements/mercenaries-data.js:209,220` |
| Gods and heroes of real myth and history | Poseidon armour; Leonidas-Rex "Spartan"; Achilles-Vex, Artemis-Kae, Typhon, Hyperion, Fenrir, Tiberius, Brunhilde, Morgana, Orion | `src/game/equipment/armour.js:539`; `src/game/settlements/mercenaries-data.js:200-219` |
| Anime terms | Observation, Armament and Conqueror's Haki; Shunpo; "Flash Step … Shunpo"; the word "anime" in the skill tree | `src/game/progression/skilltree.js:226-233`; `src/game/story/questlines.js:713`; `src/ui/story/lore-notes.js:11` |
| Japanese words outside folklore | Sakurafell Keep; Kaien Arashi | `src/world/settlements/fortresses.js:86`; `src/game/story/teachers.js:14` |

### Words

- **Kind of country:** one of the twelve kinds of land (meadow, blossom … volcano). The game's text says "country".
- **Region:** one of the 72 named areas, each with its own slice of its country's band.
- **The Twelve:** the twelve guardians. **A seal:** what each guards. **To take a seal:** to win it from its guardian.
- **Keeper:** a creature at a hearth. **Hearth:** a keeper's site. **To restore:** to win a hearth back.
- **The dusk:** the evenings coming earlier as the seals fail.
- **The Watch / Watchers / Seal-Watchers:** Hesper's people. **The Watchfire:** the Watch's centre.
- **Territory / pool:** the ground where the Titan's seeped fire gathers and a great creature lives. **The hearthward:** the ring of hearth warmth that holds a great creature to it.
- **The Low Ember:** the night, every fifteen days, when the Titan's breath dims every hearth and a great creature breaks loose.
- **A kindling:** the chip of crown-hearth ember in each piece of rank armour from S up.

---

## Open Questions

Decisions only you can make. Each lists the conflict, the options and a recommendation. Until a question is answered, the draft's provisional reading stands, and new content avoids leaning on it.

### Decided on 2026-12-04

- **Q1:** (a). The creature that roams is a piece of the Titan that slips out as the seals fail, and it gets its own name (still to choose). The true Titan sleeps on its throne in the Caldera of the Unmade.
- **Q2:** (a). The failing seals cause the dusk. Restored hearths only push it back.
- **Q4:** (a). Hesper began the Seal-Watchers long ago, and her old network still works for her.
- **Q5:** (a). The villains keep "Unbound". The heroic uses get new words (still to choose).
- **The old hero:** a new character, Oswin Lastlight, the Last Warden, in a new EX suit of his own, Ember Vigil. Beating him becomes the Guild's EX trial.
- **The throne:** the Titan sits on a great throne in the Caldera of the Unmade, the finale site. Hesper reveals it once all twelve seals are taken.
- **Q1 name:** the roaming creature is **The Sundered** (id `titan` kept for saves; `src/game/creatures/mythics.js`).
- **Q5 word:** the heroes' uses become **Kindled**: the Path of the Kindled Will, Kaien the Kindled Blade, the Kindled Hermitage, the Kindled Decree, the Crown of the Kindled. The villains keep Unbound. (Chosen by Claude at the user's ask for "a catchy word"; the code text is still to change.)
- **Q3:** fix the World Chronicles arcs to pick each country's own seal and keeper, checking saved arc progress first.
- **Q8:** one name per country: the biome names (`src/world/terrain/biomes.js`). The Chronicles badges, keeper table and journal change to match; the `map-tiers.js` titles become epithets or go.
- **Q9:** Morvain of Velaris keeps "High Arbiter"; Aurelia's Guild office gets another title.
- **Q10:** rename Kassandra-Vael and Kratos-Morn in the house pattern, and replace Haki and Shunpo with words of the world's own. Folklore creature kinds and the anime look of skills stay.
- **Q11:** (b). Fortresses, dungeons and teachers keep their own level and warn before entry; the bands govern the open land (an invariant).
- **Q12:** fix the text to match the code (the table that stood here: EX fee 150,000, six rank pieces, ten tiers, nine Paths, the Dragon Lord as the twelfth guardian, the Griffin at 35, the world's size). `lore-notes.js:13` also still calls the roamer the Unmade Titan.
- **Q14:** rename the named people who share a name; leave the random villager pools.
- **Q15:** the plain, dry voice of Hesper and the bestiary is the house voice; other text moves toward it over time.
- **Q16:** as built: the Titan is fought once, then sits bound on its throne for good. The dusk lifting is told, not a mechanic.

### Made in code (2026-12-04)

- **Q3:** every World Chronicles arc uses its own country's seal and keeper (`src/game/story/world-story.js`, `countryGuardian`, `countryKeepers`). Canyon Lands, Snowy Peaks and Ashlands have no keeper: their chapter 7 is a Watch cairn, "No Hearth in <Country>". The Open Ocean's chapter 8 is Lampfin's hearth. Quest ids are unchanged, so saved progress stands.
- **Q8:** the biome names are the country names everywhere the player reads them (Chronicle badges, keeper habitats, guide, goals, items, map markers). Map tier titles are gone. Rimeheart Bastion, the Rimeheart Abyss and the Caldera of the Unmade stay as place names.
- **Q9:** Aurelia is "The Guildmistress"; Morvain keeps "High Arbiter".
- **Q10:** Kassandra-Vael is Merewyn-Thane, "The First Blade of the Glade"; Kratos-Morn is Hadric-Morn. Haki is **Will** (Observation, Armament and Conqueror's Will, Will Stage, Will Mastery); Shunpo is the **Ember Step**. Skill ids keep `haki`.
- **Q5 word:** the heroes' Unbound is **Kindled** in code (Path of the Kindled Will, Kaien the Kindled Blade, the Hermitage of the Kindled Will, the Kindled Decree, the Crown of the Kindled).
- **The Sundered:** the roamer's slay titles (Sundered Hunter to Apex Sundered Bane), its lore note and its mercenary rumours.
- **Q12:** lore notes (ten tiers, only the Twelve are Mythical, EX trial is Oswin and costs 150,000, six rank pieces), nine Paths, the Blood Decree line (Apex Anathema is level 8), README and Twelve spec (Dragon Lord twelfth, Griffin 35), world size in comments.
- **Q13:** Savior of Emberglade is also earned by binding the Titan (`title_world_saver`, `orBound`).
- **Q14:** clashing named people renamed: mercenaries Brandt, Briony, Bertram, Sloane, Dunstan, Gilda, Ilka, Odile, Elske, Saskia-Vane, enforcers Godwin and Mabel; Velaris's Duke Corbin, Bard Linnet, Innkeeper Hobb, Lady Rosalind, Artisan Perrin, Captain Halvard, Scholar Ambrose, Bastion-Warden Wystan; Scout Tamar; Archmage Ottilie Starweave; the Gilded Sanctum and Scepter of Ambrel.
- **Arcs by country, finished:** an arc storms the fortresses that stand in its own country, gentlest first, and its open-ground chapters (signals, scouts, duels) stand there too, nearest Hesper first. The Snowy Peaks and Ashlands have three fortresses, so their fourth raid is an Unbound war camp in the open; the Frozen Wastes and Volcano fill that slot with their second keeper (Driftmuzzle, Kilncrown). The Open Ocean has no land: its chapters stay at sea and it storms the four fortresses nearest its waters.
- **EX suit Paths:** four Paths in the Chronicle give the EX suits a piece per step: Path of the Aegis, of the Eclipse and of the Tempest (the guild master, rank SSS) and Path of the Last Vigil (Oswin, once he yields), which makes Ember Vigil a wearable set for the first time. Thirteen Paths in all.
- **Left over:** lookalike names (Kael/Kaelith, Lyris, Bramwell and others) were left.

### Still open

None. Every question is decided, above and below.

### Backbone decided on 2026-12-04 *(drafted by Claude, approved by the user)*

**Q6. Who leads the Unbound.** Three Cantors lead the Choir:
- **Corwen Dray, the Voice**: believes the Titan was left unfinished out of fear, and that finishing it would end the dusk for good, with no hearths needed. This is what "to see what wakes" means to the Choir.
- **Morrow Gaunt, the Wall**: holds the Unbound Citadels. Wants the old realm's crowns, and uses Corwen's faith to get them.
- **Ilse Varrow, the Quiet Hand**: runs the spies and the seal thefts. Trusts neither of the others.
- Tags: their names and aims HIDDEN_BUT_KNOWABLE (told in UNB-LEAD); Ilse's doubt INTENTIONALLY_OMITTED until written.

**Q7. Who made the Titan.** No gods: people swear by them, but none answer (INTENTIONALLY_OMITTED: never said outright).
- **The makers** were the people before the hearths, a guild of smiths and wardens who built the Titan to carry the world's fire, so that no one would ever have to keep a flame lit again. They lit it from the first fire, and it woke wanting more. Afraid, they stopped before it was finished, could not unmake it, and bound it with twelve seals, each given to a great creature to keep.
- **The hearths** were lit by the keepers from embers of the Titan's own fire, to hold the dusk while the seals hold the Titan.
- **The wardens** were the makers' last order; Oswin Lastlight is the last of them.
- Tags: the makers HIDDEN_BUT_KNOWABLE (Oswin and Hesper tell a little in the finale); why the Titan woke wanting more INTENTIONALLY_OMITTED.

**Q13. The crowns and the old realm.**
- The castles are the remains of one realm, **the Hearthcrown**, which broke into lordships when the seals first failed. "The Realm", royal embargoes and the "fallen dynasty" are the lords still speaking as if it stood. Tag: HIDDEN_BUT_KNOWABLE.
- "Savior of Emberglade" is also earned by binding the Titan, so the title names what saved the world.

### The three gaps, written 2026-12-04 *(drafted by Claude at the user's ask)*

Three mechanics had no reason in the world: great creatures coming back, monthly disasters and rank-armour flight. All three now hang on the backbone above. **Element X** is fire against the dusk. **Q7** says the hearths were lit from embers of the Titan's own fire. **Q1** says the Sundered is a piece of the Titan. **Q13** names the castles as the Hearthcrown's remains. Nothing below adds a god, a new faction or a new tier.

#### The ember in the ground: why a slain great creature comes back

- **The fact.** The Titan was built to carry the world's fire (Q7). As the seals fail, that fire seeps out along the ley lines (`src/game/story/world-story.js:294`) and pools in a few places. A beast that lives on a pool for an age drinks from it and grows great. That is what a great creature is, and its **territory** is the pool.
- **Why it comes back.** Killing a great creature does not empty its pool. The ember stays in the ground and remembers the shape it filled, and in time it fills that shape again. The deeper the pool, the greater the creature, and the longer the ember takes to gather. That is the 5, 10 or 20 days by tier (`src/ui/story/lore-notes.js:14`).
- **It is the same creature, not an heir.** "There is only ever said to be the one" (`mythics.js:369`) stays true.
- **The Twelve do not come back.** A slain guardian never returns (`src/game/story/twelve.js:12`). When its seal was given to it, its ember was poured into the seal. Once the guardian falls and the seal is taken, there is nothing left in the ground to fill. *(Corrected 2026-12-04: the first draft had them return.)*
- **The Sundered.** It is not a beast on a pool. It is a piece of the Titan, and another piece slips out through the failing seals, which is why it is the slowest to return.
  - After the binding (Q16) it still returns: bound is not ended. The makers "could not end it" (`src/game/story/story.js:61`). Seals that hold still leak a little. This is the one deliberate tension: INTENTIONAL_TENSION.
- **Tags:**
  - The ember pools: HIDDEN_BUT_KNOWABLE (Hesper, keeper and hunt text can say it).
  - What a remade creature remembers of being killed: INTENTIONALLY_OMITTED.
- **Surface lines, house voice, for later use:**
  - "You can kill what sleeps on the ember. You cannot kill the ember." (Hesper)
  - "It came back to a stone with nothing in it, and it guards that too." (a Twelve's bestiary page)

#### The hearthward and the Low Ember: why disasters come every fifteen days

- **The field.** "The field that holds them" (`src/ui/story/lore-notes.js:15`) is the **hearthward**. When the keepers lit the hearths from the Titan's own embers (Q7), the warmth ran out along the ley lines and closed in a ring round each pool. A great creature will not cross that warmth, for the same reason a creature will not step into a player's campfire light (invariant 5). That ring is the fifty-tile circle.
- **The Low Ember.** The Titan sleeps, and a sleeper breathes. Every fifteen days (`BREAKOUT_EVERY`, `src/game/creatures/disasters.js:23`; the old lore note said "once a month") it draws a long breath, and everything lit from its fire leans toward it. Every hearth, and every ward fed by a hearth, burns low for a night. People call that night **the Low Ember**.
- **The disaster.** Where a ward is thinnest, its creature gets out of its pit at dusk *(decided 2026-12-07)*. A winged one flies out. The rest leap the wall (`startVault`, `src/game/creatures/giants.js`). Before the Low Ember, every boss stays on the floor of its pit.
  - It goes for the nearest fire it can smell, then the next nearest, fire to fire: a village hearth, the next village, up to four, until it reaches a castle's crown-hearth, the hearth the Hearthcrown built each castle round (Q13). The castle is the biggest fire, and it stays there (`Disasters.route`, `src/game/creatures/disasters.js`).
  - Breakouts start only after Act I: the twelve Legendary trials, then Hesper's tale of the Twelve, which names the Low Ember and tells how the creatures get out (`ENDING`, `src/game/story/story.js`).
  - When the breath passes, the hearths brighten, the ward pulls tight, and the creature goes home. In play, it batters the castle a while and leaves (`src/ui/story/lore-notes.js:15`).
- **The castle walls.** Walls hold against everything hostile because the crown-hearth's light runs in their stone. A great creature on the Low Ember is the one thing the light does not turn (invariant 7).
- **The three days' warning.** The Watch reads the breath coming in its "Seal tremor charts" (`src/game/story/world-story.js:256`). Hesper's cairns shake before the hearths dim.
- **The link to Q2.** The failing seals bring the dusk. The Titan's breath brings the Low Ember. Restored hearths push both back. The dusk lengthens because each breath draws a little more, and the seals hold it back a little less.
- **Tags:**
  - The Low Ember and the breath: HIDDEN_BUT_KNOWABLE (the warning banner and Watch text can name it).
  - Why the Titan breathes on that rhythm: INTENTIONALLY_OMITTED.
- **Surface lines:**
  - "The Watch says the ground is shaking. The Low Ember comes in three days." (warning)
  - "It is not angry. It is cold, and your castle is the warmest thing for miles." (Hesper)

#### The kindling: why rank armour flies

- **What is in the armour.** The four highest rank sets, Paragon, Exalted, Mythbound and Transcendent (ranks S to EX), are not only plate. Each piece carries **a kindling**, a chip of ember the Guild master lights from the castle's crown-hearth at the promotion. That is why rank armour "cannot be crafted" (`src/ui/story/lore-notes.js:18`): the plate can be beaten at any forge, but only the Guild lights the kindling.
- **Why it lifts you.** Heat rises. With all six pieces worn, the kindlings close a ring round the wearer, the way stones close round a fire. The heat runs whole through the suit and lifts the wearer the way it lifts sparks. The wings are the shape the Guild smiths beat into the back plates to catch it.
- **Why you fall.** Take a piece off and the ring is open. The heat leaks out, and the wearer comes down (`src/ui/story/lore-notes.js:19`).
- **Why only from rank S.** The makers built a thing to carry fire so that nobody would have to keep one, and that is how the Titan began (Q7). The Guild does the opposite. It hands a small fire only to someone it has seen keep one, and the fire works only while it is kept whole. Flight is the Guild saying it trusts you.
- **Status:** ALIGNED. The rule (all six pieces, rank S and up, it fails the moment a piece comes off) is the lore.
- **Tags:**
  - The kindling: HIDDEN_BUT_KNOWABLE (the promotion scene or the Guild master can say it).
  - Who first thought of lighting plate: INTENTIONALLY_OMITTED.
- **Surface lines:**
  - "Keep it whole and it keeps you up." (the Guild master, at the S-rank promotion)
  - "The plate is ordinary. What is in it is not." (item text)

#### In the game (2026-12-04)

- Lore notes (`src/ui/story/lore-notes.js`):
  - **Territories:** the ember stays in the ground.
  - **Disasters:** the hearthward and the Low Ember, every fifteen days.
  - **Rank armour:** the kindling.
  - **Flight:** the ring of heat.
- The disaster warning now opens "The Low Ember is coming. The hearthward round …" (`src/game/creatures/disasters.js`).
- The Territories note now says "5 to 20 days", because Abominations come back in 15 (`RETURN_DAYS`, `src/game/creatures/territories.js:19`).

#### Hooks, not built

These are ideas only, and nothing promises them:

- A restored keeper hearth could thicken the wards near it, so the Low Ember would pass that region by.
- A great creature's pool could leave a mark on the ground while it gathers, such as warm stones or a faint glow.

### The story, lengthened (2026-12-04)

The user found the story too short. Hesper's lines now carry more of the canon. Each new line was checked against this file.

- **Where, in the game:**
  - Her first words and the closes of days one and two (`src/game/story/story.js`, `MEET`, `PROLOGUE`).
  - The prologue's ending tale, which goes from 6 lines to 14 (`ENDING`).
  - Her telling of the caldera, which goes from 3 lines to 6 (`src/game/story/finale.js`, `LINES.reveal`).
  - Her words once the Titan is bound, which go from 1 line to 7 (`LINES.bound`).
  - A third toast when Oswin yields (`LINES.yields`).
- **What the prologue now tells:**
  - No gods made the Titan: people swear by them, and none answer (Q7, said as an observation, not a reveal).
  - The Titan has not forgiven what it is.
  - Each seal holds back a piece of the Titan and changed its guardian.
  - The keepers lit the hearths after the binding.
  - The Low Ember comes every fifteen days.
  - Hesper started the Watch (Q4).
  - The Unbound sing and think the Titan will be grateful.
  - A broken seal binds nothing.
- **What it still keeps back:**
  - Who the makers were.
  - That the hearths came from the Titan's own fire.
- **The finale tells the rest of Q7:**
  - The throne was meant to honour the Titan and now keeps it.
  - The wardens were an order who fought beside the guardians, Kaien among them, and held the stair when the seals first failed.
  - The makers were a guild of smiths and wardens who wanted a fire nobody would have to keep, and lit the Titan from the first fire.
  - Oswin's order was the last of them.
  - The keepers lit the hearths from its embers.
  - Bound is not ended.
- **Still INTENTIONALLY_OMITTED:** why the Titan woke wanting more.
- The Hero and King line keeps both titles and the Path of the Sovereign. It is in the house voice now, without the system words "Mercenaries and Adventurers" and "command".
