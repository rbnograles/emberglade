# Quest Registry

Every quest in Emberglade, by status. Read it with [world-lore.md](world-lore.md) before adding or changing a quest (the `quest-narrative-coherence` skill). The table a quest sits in is its status, and the three quest tables use the same columns.

**Seeded 2026-12-04** from the quests already in the game.

- **Active:** quests that are in the game now.
- **Completed:** quests whose world consequence has happened in the canon. None yet: Emberglade is a sandbox and every quest can still be played, so nothing has changed the world for good.
- **Planned:** quests in a design doc that are not built.

Generated quests (World Chronicles chapters, Elder chains, villager jobs, guild boards) get one row per kind, not one per copy.

**Types** used in the Type column, until the `quest-mission-design` skill supplies its list:

- **Main:** Hesper's story.
- **Boss:** a guardian or great creature.
- **Restoration:** winning a hearth back.
- **Arc:** a generated chain of chapters.
- **Path:** a teacher's line of lessons.
- **Chain:** an Elder's story.
- **Job:** a single errand.
- **Trial:** a promotion test.
- **Tutorial:** the guided goals.

## Active Quests

| Quest ID | Name | Type | Quest Giver NPC | Primary Location | Factions Affected | Rewards Summary | Prerequisites | Story Arc |
|----------|------|------|-----------------|------------------|-------------------|-----------------|---------------|-----------|
| PRO-1 | Day one: speak to Hesper, make a campfire before dark, live through the night (`src/game/story/story.js:35-37`) | Main | Hesper | Hesper's camp, Green Meadow | Hesper's Watch | none until the prologue ends | A Story world, or finding Hesper's camp in an Exploration world (`src/game/story/story.js:13-14`) | Hesper's Prologue |
| PRO-2 | Day two: stone axe and pickaxe, a shelter with 4 walls, a door and a floor, sleep in a bed (`src/game/story/story.js:43-45`) | Main | Hesper | Hesper's camp | Hesper's Watch | none until the prologue ends | PRO-1 | Hesper's Prologue |
| DEW-1 | The Outer Wards: restore Northwatch Totem and Eastbrook Totem in Dewhaven, repel Dewhaven Raid I, report to Hesper (`src/game/story/story.js`) | Main | Hesper | Dewhaven (Northwatch & Eastbrook Totems) | Hesper's Watch | 73 XP across steps, plus raid defense coins and XP | PRO-2 | Hesper's Prologue |
| DEW-2 | The Gathering Dusk: restore Westvale Totem in Dewhaven, repel Dewhaven Raid II, report to Hesper (`src/game/story/story.js`) | Main | Hesper | Dewhaven (Westvale Totem) | Hesper's Watch | 69 XP across steps, plus raid defense coins and XP | DEW-1 | Hesper's Prologue |
| DEW-3 | The Fifth Totem: raid Dunstan’s Blackthorn Palisade and claim the banner, restore Duskhollow Totem (5/5 with Hesper's house totem), report to Hesper (`src/game/story/story.js`) | Main (boss) | Hesper | Dewhaven (Duskhollow Totem) | Hesper's Watch | 100 XP across steps and the fortress reward | DEW-2 | Hesper's Prologue |
| DEW-H | The Duskhollow Hunt | Side hunt | Hesper | Duskhollow, Dewhaven | Hesper’s Watch | Duskmaw’s one-time drops | Restore the ward and speak to Hesper at level 65 | Dewhaven |
| PRO-3 | The City of Beginning: walk to the City of Beginning, speak to anyone there, go back to Hesper (`src/game/story/story.js`) | Main | Hesper; in the city, Elder Rowan, the Guildmaster or any citizen | City of Beginning, then Hesper's camp | Hesper's Watch, Villages, the Unbound (first named) | 30 coins and 0.45 of a level of XP (`src/game/story/story.js:23-24`); opens World Chronicles | DEW-3 | Hesper's Prologue |
| TW-01 | The Seal of Sight | Boss | Hesper (points the way after PRO-3) | Griffin's seal site, Green Meadow | The Twelve, the Unbound | the seal | none: a site found before PRO-3 can be taken (`src/game/story/twelve.js:14`) | The Twelve |
| TW-02 | The Seal of Guile | Boss | Hesper | Kitsune's seal site, Blossom Grove | The Twelve, the Unbound | the seal | as TW-01 | The Twelve |
| TW-03 | The Seal of Roots | Boss | Hesper | Leshy's seal site, Autumn Woods | The Twelve, the Unbound | the seal | as TW-01 | The Twelve |
| TW-04 | The Seal of Hunger | Boss | Hesper | Troll's seal site, Pine Forest | The Twelve, the Unbound | the seal | as TW-01 | The Twelve |
| TW-05 | The Seal of Silence | Boss | Hesper | Sphinx's seal site, Sandy Flats | The Twelve, the Unbound | the seal | as TW-01 | The Twelve |
| TW-06 | The Seal of Ways | Boss | Hesper | Minotaur's seal site, Canyon Lands | The Twelve, the Unbound | the seal | as TW-01 | The Twelve |
| TW-07 | The Seal of Strength | Boss | Hesper | Cyclops's seal site, Mountains | The Twelve, the Unbound | the seal | as TW-01 | The Twelve |
| TW-08 | The Seal of the Depths | Boss | Hesper | Kraken's ring of stone, Open Ocean | The Twelve, the Unbound | the seal | as TW-01 | The Twelve |
| TW-09 | The Seal of Stillness | Boss | Hesper | Jotun's seal site, Snowy Peaks | The Twelve, the Unbound | the seal | as TW-01 | The Twelve |
| TW-10 | The Seal of Memory | Boss | Hesper | Elder mammoth's seal site, Frozen Wastes | The Twelve, the Unbound | the seal | as TW-01 | The Twelve |
| TW-11 | The Seal of the Gate | Boss | Hesper | Cerberus's seal site, Ashlands | The Twelve, the Unbound | the seal | as TW-01 | The Twelve |
| TW-12 | The Seal of the Heart | Boss | Hesper | Dragon Lord's seal site, Volcano | The Twelve, the dragons, the Unbound | the seal | as TW-01 | The Twelve |
| TW-CH | The Twelve: bring Hesper all twelve seals (`src/game/story/twelve.js:22`) | Main | Hesper | Hesper's camp | Hesper's Watch | 120 coins and one level of XP (`src/game/story/twelve.js:17,193-194`); the title Seal-Bearer (`src/game/progression/titles-data.js:6677`) | TW-01 to TW-12 and PRO-3 | The Twelve |
| KEEP | Restore all twelve hearths (`src/game/progression/goals.js:130`) | Restoration | the guided goals; each keeper wakes when brought its item (`src/game/creatures/encounters.js:207`) | the twelve keeper sites (world-lore.md, The keepers) | the keepers | a workbench carving and drops per keeper (`src/game/creatures/encounters.js:225-227`); at twelve, "The long dusk lifts" (`src/game/creatures/encounters.js:7`) | the country's gear for the sea, frozen and volcanic sites (`src/game/settlements/keepers.js:9-14`) | The Hearths |
| arc_meadow | Chronicles of the First Watch | Arc (12 chapters) | Hesper (every chapter carries a Hesper link) | Green Meadow sector 0 | Hesper's Watch, the Unbound, Free Companies, Elders and Guildmasters | per chapter: coins (45 + level × 3.2, ×1.5 at a fortress), XP, stat and skill points (`src/game/story/world-story.js:348-360`) | none in code; chapter levels run across the country's band (`src/game/story/world-story.js:194-196`) | World Chronicles |
| arc_autumn | Whispering Leaves & Spies | Arc (12) | Hesper | Autumn Woods sector 1 | as arc_meadow | as arc_meadow | as arc_meadow | World Chronicles |
| arc_blossom | Petals of the Choir | Arc (12) | Hesper | Blossom Grove sector 2 | as arc_meadow | as arc_meadow | as arc_meadow | World Chronicles |
| arc_pine | Timber & Traitors | Arc (12) | Hesper | Pine Forest sector 3 | as arc_meadow | as arc_meadow | as arc_meadow | World Chronicles |
| arc_sand | Sun-Scrolls of the Flats | Arc (12) | Hesper | Sandy Flats sector 4 | as arc_meadow | as arc_meadow | as arc_meadow | World Chronicles |
| arc_canyon | Echoes in Red Sandstone | Arc (12) | Hesper | Canyon Lands sector 5 | as arc_meadow | as arc_meadow | as arc_meadow | World Chronicles |
| arc_mountain | Stones of the Titan | Arc (12) | Hesper | Mountains sector 6 | as arc_meadow | as arc_meadow | as arc_meadow | World Chronicles |
| arc_snow | Pale Signal Fires | Arc (12) | Hesper | Snowy Peaks sector 7 | as arc_meadow | as arc_meadow | as arc_meadow | World Chronicles |
| arc_winter | Frozen Watchers of the Wastes | Arc (12) | Hesper | Frozen Wastes sector 8 | as arc_meadow | as arc_meadow | as arc_meadow | World Chronicles |
| arc_ash | Cinders of the Pact | Arc (12) | Hesper | Ashlands sector 9 | as arc_meadow | as arc_meadow | as arc_meadow | World Chronicles |
| arc_volcano | Heart of the Unmade | Arc (12) | Hesper | Volcano sector 10 | as arc_meadow | as arc_meadow | as arc_meadow | World Chronicles |
| arc_ocean | Watchers Beyond the Tide | Arc (12) | Hesper | Open Ocean sector 11 | as arc_meadow | as arc_meadow | as arc_meadow | World Chronicles |
| merc_iron_company | Mercenary Saga I: The Iron Company Betrayal | Arc (12) | Hesper | fortresses 0, 1, 4, 9, 12 and 15 (`src/game/story/world-story.js:73`) | Free Companies (Iron Company), Hesper's Watch, the Unbound | per chapter: 110 + level × 5.2 coins, ×1.4 for a raid, ×2 for the Velaris pact chapter (`src/game/story/world-story.js:389-431`), with XP, stat and skill points | levels 15–150 (`src/game/story/world-story.js:72`) | Mercenary Sagas |
| merc_warlord_wars | Mercenary Saga II: Blood & Banner of the Warlords | Arc (12) | Hesper | canyons, peaks and frozen passes (`src/game/story/world-story.js:82`) | Free Companies (Warlords), the Unbound | as merc_iron_company | levels 160–500 (`src/game/story/world-story.js:83`) | Mercenary Sagas |
| merc_sovereign_watch | Mercenary Saga III: Velaris Pact & Hesper's Guard | Arc (12) | Hesper; High Arbiter Morvain for the pact (`src/game/story/world-story.js:425`) | Velaris and the Unbound Citadels | Velaris, Hesper's Watch, Free Companies, the Unbound | as merc_iron_company | levels 520–960 (`src/game/story/world-story.js:94`) | Mercenary Sagas |
| WS-MS | Hesper's milestones, at 5 to 180 chapters done | Arc reward | Hesper | none (counted) | Hesper's Watch | titles from Scout of the Watchfire to Eternal Witness of the Watch, with coins, XP, stat and skill points (`src/game/story/world-story.js:37-46`) | chapters done | World Chronicles |
| forge | Path of the Forge | Path (6) | Mistress Orelda Emberforge | her Hermitage, Autumn Woods or Pine Forest (`src/game/story/teachers.js:31`) | Teachers | 7,640 coins and 17.5 levels of XP in all, stat and skill points, two arts | level 20 | The Paths |
| hunter | Path of the Beast Hunter | Path (6) | Warden Thorne Greystalk | Pine Forest or Mountains (`src/game/story/teachers.js:53`) | Teachers, the Twelve (the "Breaker of Seals" step, `src/game/story/questlines.js:192`) | 12,445 coins and 19.5 levels of XP, points, two arts | level 60 | The Paths |
| hearths | Path of the Hearths | Path (6) | Keeper Elowen Mossmantle | Green Meadow, Blossom Grove or Pine Forest (`src/game/story/teachers.js:97`) | Teachers, the keepers | 14,810 coins and 20 levels of XP, points, two arts | level 100 | The Paths / The Hearths |
| arcanist | Path of the Arcanist | Path (6) | Archmage Ottilie Starweave | Blossom Grove or Autumn Woods (`src/game/story/teachers.js:64`) | Teachers | 16,220 coins and 20.5 levels of XP, points, two arts | level 96 | The Paths |
| vanguard | Path of the Vanguard | Path (6) | Commander Rael Ironward | Mountains or Canyon Lands (`src/game/story/teachers.js:75`) | Teachers, the Guild, Villages | 22,150 coins and 20.5 levels of XP, points, one art | level 161 | The Paths |
| sovereign | Path of the Sovereign & Hero | Path (6) | Ex-Marshal Caelen Highwall | Canyon Lands or Mountains (`src/game/story/teachers.js:86`) | Teachers, the crowns, Free Companies | 14,330 coins and 20.5 levels of XP, points; six titles, among them Hero, King and Savior of Emberglade (`src/game/progression/titles-data.js:6657,6667,6715`) | level 250 | The Paths |
| artisan | Path of the Loom & Rune | Path (6) | Matriarch Sable Threadweaver | Blossom Grove or Green Meadow (`src/game/story/teachers.js:42`) | Teachers | 14,570 coins and 20 levels of XP, points; silks, threads, rune vellum and a mythic relic | level 36 | The Paths |
| pardon | Path of Absolute Pardon | Path (6) | Arch-Confessor Vaelen | Velaris | Velaris, the crowns (bounties) | 28,400 coins and 22.5 levels of XP; one piece of the Sovereign's Absolution armour per step, six in all | level 350 and a clue (`src/game/story/questlines.js:607-608`) | The Paths |
| invocations | Path of the Kindled Will | Path (10) | Master Kaien Arashi | Autumn Woods or Pine Forest (`src/game/story/teachers.js:20`) | Teachers | 182,240 coins and 89 levels of XP, points, Haki and Invocation arts | level 100 | The Paths |
| CHAIN-caravan | The missing caravan (`src/game/progression/chains.js:19`) | Chain | any village Elder | the Elder's village and its surroundings | Villages | each step 0.15 of a level; the end two levels of XP, five times the rank's purse and a piece of gear for the rank (`src/game/progression/chains.js:11-15`) | none; told at the player's guild rank | Village life |
| CHAIN-shadows | Shadows over {place} (`src/game/progression/chains.js:25`) | Chain | any village Elder | as CHAIN-caravan | Villages | as CHAIN-caravan | as CHAIN-caravan | Village life |
| CHAIN-masterwork | The smith's masterwork (`src/game/progression/chains.js:31`) | Chain | any village Elder | as CHAIN-caravan | Villages | as CHAIN-caravan | as CHAIN-caravan | Village life |
| CHAIN-oldroad | The old road (`src/game/progression/chains.js:37`) | Chain | any village Elder | as CHAIN-caravan | Villages | as CHAIN-caravan | as CHAIN-caravan | Village life |
| JOB | Villager jobs: bring, see off, carry, hunt (`src/ui/story/lore-notes.js:21`) | Job | any villager | the villager's village | Villages | a bounty (`src/game/story/quests.js`) | none; up to twenty carried at once | Village life |
| HUNT | Great hunts: follow the trail, bring what the creature's weakness is made from, face it; the Absolute has a herald first (`src/ui/story/lore-notes.js:22`) | Job (chain) | villagers | the creature's territory | Villages | a bounty (`src/game/story/quests.js`) | a creature of the Mythical tier or above | Village life |
| GUILD-BOARD | Guild board quests, new each morning, sized to the reader's rank (`src/ui/story/lore-notes.js:16`) | Job | any guild board or hall | villages and castles | the Guild | the rank's pay (`src/game/settlements/guild.js:20-29`) | a guild rank | The Guild |
| GUILD-RANK | Promotion trials, F to EX; EX is EX-WARDEN (it was the slaying of an Absolute) | Trial | the guild master | a guild hall | the Guild | the rank, its armour set and 5% more XP per rank; EX grants the EX arts (`src/ui/story/lore-notes.js:16-18`) | the rank's level, merit, quests and fee, up to 150,000 coins for EX (`src/game/settlements/guild.js:20-29`) | The Guild |
| GOALS | The guided goals: 33 steps through every core system (`src/game/progression/goals.js:27`) | Tutorial | the HUD | anywhere | none | none recorded here | none | Hesper's Prologue (alongside) |
| TW-FIN | The Unmade Titan: Hesper tells where it sleeps (`src/game/story/finale.js`); with all twelve seals held and the Warden beaten, the Titan rises from its throne in the Caldera of the Unmade (`src/world/features/caldera.js`) and, beaten down, is bound again with the twelve seals | Main (boss) | Hesper | the Caldera of the Unmade, Volcano | Hesper's Watch, the Unbound, the Twelve, the dragons | the Titan's drops, a level's worth of XP and the title Titan Breaker; the long dusk lifts (provisional, Q16) | TW-CH; past the Last Warden (EX-WARDEN) | The Twelve |
| aegis | Path of the Aegis: turn back great creatures on the march, restore six hearths, liberate six fortresses, bring down the Behemoth, reach rank EX (`src/game/story/questlines.js`) | Path (6) | the guild master (tracked in the Chronicle) | anywhere; the Behemoth's territory | the Guild, Villages, the Free Companies | 51,000 coins, 22.5 levels of XP, 19 stat and 20 skill points, the six Aegis Prime pieces | Guild rank SSS | The Guild |
| eclipse | Path of the Eclipse: slay three Legendaries, defeat ten mercenaries, liberate twelve fortresses, slay the Ashen archon and the Cinder wyrm, slay five Abominations | Path (6) | the guild master (tracked in the Chronicle) | Ashlands and Volcano for the archon and the wyrm | the Guild, the Unbound, the Free Companies | 51,000 coins, 22.5 levels of XP, 19 stat and 20 skill points, the six Eclipse Reaver pieces | Guild rank SSS | The Guild |
| tempest | Path of the Tempest: walk six countries, bring down a Stormcrow, walk all twelve, slay the Storm giant, take eight seals, then all twelve | Path (6) | the guild master (tracked in the Chronicle) | every country; the Storm giant on the peaks | the Guild, the Twelve | 51,000 coins, 22.5 levels of XP, 19 stat and 20 skill points, the six Tempest Zero pieces | Guild rank SSS | The Guild |
| vigil | Path of the Last Vigil: beat Oswin, hold all twelve seals, restore every hearth, slay three Abominations, reach level 1000, bind the Titan; Oswin rekindles Ember Vigil from the fallen wardens' plate, a piece a step | Path (6) | Oswin Lastlight, at the stair (tracked in the Chronicle) | the stair of the Caldera of the Unmade, Volcano | the Twelve's wardens, the Twelve, the Unbound | 91,000 coins, 14 levels of XP, 25 stat and 25 skill points, the six Ember Vigil pieces | EX-WARDEN (Oswin has yielded) | The Twelve |
| EX-WARDEN | The Last Warden: beat Oswin Lastlight (level 990), in his EX suit Ember Vigil, at the head of the caldera stair; at his last blow he yields and leaves the stair (`src/game/story/finale.js`) | Trial | the guild master (the EX trial, `src/game/settlements/guild.js`), or Oswin himself at the stair | the stair of the Caldera of the Unmade, Volcano | the Guild, the Twelve's wardens | his XP; counts as the EX trial, and with the other EX requirements gives rank EX and its armour | none to fight him; rank SSS and the EX requirements for the trial | The Guild / The Twelve |

## Completed Quests

None yet. Every quest above can still be played, and none has changed the canon for good.

| Quest ID | Name | Type | Quest Giver NPC | Primary Location | Factions Affected | Rewards Summary | Prerequisites | Story Arc |
|----------|------|------|-----------------|------------------|-------------------|-----------------|---------------|-----------|

## Planned Quests

| Quest ID | Name | Type | Quest Giver NPC | Primary Location | Factions Affected | Rewards Summary | Prerequisites | Story Arc |
|----------|------|------|-----------------|------------------|-------------------|-----------------|---------------|-----------|
| UNB-LEAD | Leaders of the Unbound, beaten in a raid or a stealth mission (`docs/superpowers/specs/2026-11-30-the-twelve-design.md:234`) | Boss | not designed | the Unbound Citadels, perhaps | the Unbound | not designed | not designed; who they are is backbone to write (world-lore.md, Q6) | The Twelve |

## Economy Impact Log

One row per registered quest. The twelve seal quests share a row, as do the generated arcs and chains of one kind. "XP" is given in levels' worth, as the code counts it.

| Quest ID | Currency Given | Items Given | Estimated Player Level |
|----------|----------------|-------------|------------------------|
| PRO-1 | 0 | none | first days |
| PRO-2 | 0 | none (the player crafts their own tools) | first days |
| DEW-1 | raid defense reward (22 coins) | none | 3–6 |
| DEW-2 | raid defense reward (28 coins) | none | 5–8 |
| DEW-H | Duskmaw drop (24–34 coins) | Duskmaw drops (gloom shards, hide, bone) | 65 |
| PRO-3 | 30 coins, plus 0.45 of a level of XP | none | first days |
| TW-01 to TW-12 | 0 | the seal (a story item) | the guardian's level: 35, 95, 160, 230, 310, 400, 500, 600, 700, 800, 880, 940 |
| TW-CH | 120 coins, plus one level of XP | none | about 940 (the last guardian's level) |
| KEEP | 0 | a carving recipe and the keeper's drops, per keeper | by the keeper's country |
| arc_meadow to arc_ocean | 45 + level × 3.2 coins per chapter (×1.5 at a fortress), 12 chapters an arc | none | the country's band |
| merc_iron_company | 110 + level × 5.2 coins per chapter (×1.4 for a raid) | none | 15–150 |
| merc_warlord_wars | as merc_iron_company | none | 160–500 |
| merc_sovereign_watch | as merc_iron_company, ×2 for the Velaris pact chapter | none | 520–960 |
| WS-MS | 250 to 50,000 coins per milestone, 120,300 in all (`src/game/story/world-story.js:38-46`) | titles | by chapters done |
| forge | 7,640 coins in all | two arts | 20–600 |
| hunter | 12,445 | two arts | 60–600 |
| hearths | 14,810 | two arts | 100–800 |
| arcanist | 16,220 | two arts | 96–700 |
| vanguard | 22,150 | one art | 161–600 |
| sovereign | 14,330 | six titles | 250–700 |
| artisan | 14,570 | silk thread, sunweave cloth, rune vellum, tide pearl, ember heart, astral thread, gale feathers, a mythic relic | 36–650 |
| pardon | 28,400 | the six Absolution pieces: sabatons, vambraces, greaves, pauldrons, cuirass, helm | 350 and up |
| invocations | 182,240 | arts | 100–1000 |
| CHAIN-* | five times the rank's purse at the end (50 at F to 12,500 at SSS) | one piece of gear for the rank (`src/game/progression/chains.js:15`) | by guild rank |
| JOB | the job's bounty | none | any |
| HUNT | the hunt's bounty | none | 35 and up (the Mythical tier starts with the Griffin) |
| GUILD-BOARD | the rank's pay | none | any |
| GUILD-RANK | the fee is paid, not given: 0 to 150,000 coins | the rank's armour set | 1–1000 |
| GOALS | none recorded | none recorded | 1 and up |
| TW-FIN | the Titan's coin drop | the Titan's drops; a level's worth of XP | 1000 |
| EX-WARDEN | 0 (the EX fee is paid at promotion) | none; Oswin's XP | 990–1000 |
| aegis | 51,000 | the six Aegis Prime pieces | 880–1000 (rank SSS to EX) |
| eclipse | 51,000 | the six Eclipse Reaver pieces | 880–1000 (rank SSS and up) |
| tempest | 51,000 | the six Tempest Zero pieces | 880–1000 (rank SSS and up) |
| vigil | 91,000 | the six Ember Vigil pieces, never crafted | 990–1000 |

## Story Arcs

| Arc | Theme | Quests |
|-----|-------|--------|
| Hesper's Prologue | Fire, roof and bed against the first nights; the five Dewhaven totems and the Blackthorn raid; then the City of Beginning | PRO-1, PRO-2, DEW-1, DEW-2, DEW-3, PRO-3, GOALS |
| The Twelve | Reach the seals before the Unbound do, then bind the Titan again | TW-01 to TW-12, TW-CH, EX-WARDEN, vigil, TW-FIN, UNB-LEAD (planned) |
| The Hearths | Win the keepers' hearths back and push the dusk away | KEEP, hearths |
| World Chronicles | Hesper's Watch against the Unbound Choir, country by country | arc_meadow to arc_ocean, WS-MS |
| Mercenary Sagas | The Free Companies' betrayal, the Warlords, then the Velaris pact | merc_iron_company, merc_warlord_wars, merc_sovereign_watch |
| The Paths | Nine teachers, nine disciplines; then the four EX suits, earned by deed | forge, hunter, hearths, arcanist, vanguard, sovereign, artisan, pardon, invocations, aegis, eclipse, tempest, vigil |
| Village life | The work and stories of ordinary people | CHAIN-*, JOB, HUNT |
| The Guild | Rising from F to EX | GUILD-BOARD, GUILD-RANK, EX-WARDEN, vanguard, aegis, eclipse, tempest |
