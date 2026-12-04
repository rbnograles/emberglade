# The Twelve: Seals, Guardians and a New Tier Ladder

> **Since built (2026-12-04, docs/world-lore.md Q12):** the twelfth guardian is the Dragon Lord, not the Fire dragon, and the levels below were reworked in play: the Griffin is level 35 and the Dragon Lord 940.

## Intent

Hesper's prologue ends by telling of the Unmade Titan, bound with twelve seals, each guarded by one of the Twelve, the greatest mythical creatures. This is part 2 of the storyline (see `2026-11-30-story-and-exploration-modes-design.md`, "Later pieces"). It makes the Twelve real. Twelve of the 36 Mythical creatures, one to each country, become stronger and each guards one seal at a fixed site of its own, shown as **?** on the world map until found. The other 24 are declassified to Legendary with lower stats. The tiers above Legendary are re-laid as a ladder of grades, with a new Abomination tier under the Titan.

## Decisions made with the user (2026-11-30)

- **Which 12:** one per country, chosen for guardian lore: Griffin, Kitsune, Leshy, Troll, Sphinx, Minotaur, Cyclops, Kraken, Jotun, Elder mammoth, Cerberus, Dragon Lord.
- **The ladder:** Legendary has three grades (I to III) and holds the 24 declassified; Mythical has five grades (I to V), starts at level 500 and holds only the Twelve; a new **Abomination** tier holds four monsters; the Unmade Titan stays the one Absolute.
- **The Twelve are graded:** each a step above the last, gentle countries first, so there is a natural order to take the seals.
- **The Abominations:** the Behemoth and the three strongest denizens (Ashen archon, Storm giant, Cinder wyrm).
- **Seals are a kept record:** beat the guardian, then Use its seal stone to take the seal. Not an inventory item.
- **Reveal:** all twelve sites appear as **?** when Hesper tells of the Twelve; coming near one reveals it.
- **Hesper guides, with no forced returns:** the HUD names the next seal; visiting her is optional; at 12 of 12 the player goes back to her.
- **Old saves are upgraded in place.**
- **One change from the ladder as first shown:** the declassified sit at levels 150, 200 and 250, not 150, 225 and 300. At 300 the strongest eight would keep exactly today's stats, and they are meant to lose some. The grade bands start at those same levels.

## 1. The tier ladder

Every great creature has a level. Its tier and grade are read off the level; nothing stores a grade.

| Tier and grade | Levels | Who |
|---|---|---|
| Unique | below 150 | as now |
| Legendary I | 150 to 199 | Cockatrice, Ice wraith, Barghest, Banshee, Peryton, Werewolf, Manticore, Dune scorpion (all at 150); Hydra (150), Stormmare (160), Qilin (180) |
| Legendary II | 200 to 249 | Phoenix, Bloom wyrm, Wendigo, Amarok, Basilisk, Thunderbird, Roc, Ice drake (all at 200); Harvest wraith (200), Hailstag (225) |
| Legendary III | 250 to 499 | Wyvern, Dire bear, Chimera, Yeti, Ifrit, Sand wyrm, Leviathan, Megalodon (all at 250); Angler king (250), Webmother (275), Sun scarab (320), Rime wyrm (350), Grave drake (380), Mesa colossus (410) |
| Mythical I | 500 to 599 | Griffin (500), Kitsune (530), Leshy (560) |
| Mythical II | 600 to 699 | Troll (600), Sphinx (650) |
| Mythical III | 700 to 799 | Minotaur (700), Cyclops (750) |
| Mythical IV | 800 to 899 | Kraken (800), Jotun (850) |
| Mythical V | 900 to 949 | Elder mammoth (900), Cerberus (920), Dragon Lord (940) |
| Abomination | 950 to 999 | Cinder wyrm (950), Storm giant (960), Ashen archon (970), Behemoth (980) |
| Absolute | 1000 | the Unmade Titan, unchanged |

- The 24 declassified are split into eights by the health in their row (weakest eight to Legendary I). The denizens keep their levels; their tier follows from them, so the four Mythical denizens below 500 become Legendary III.
- `abomination` is a new entry in `TIERS`, between `mythical` and `absolute`, and a great tier like them.
- Names: "Legendary II", "Mythical IV", "Abomination". Common, Rare, Unique and Absolute have no grade.

## 2. Stats

- **Health, blow and kill experience follow the level**, by the curve the denizens already use (`mightAt`), with one more mark at level 1000 (health 2600, blow 250, experience 60,000) so the curve carries on up to the Titan. Levels up to 500 are unchanged by the new mark.
- **Every creature of the 36 country rows** gets its health as a denizen does: row health × 10 × the might of its level. Its blow is the row's damage × the might of its level. Its kill experience is that level's experience.
- **The Behemoth** moves to level 980 with the might of that level, on its own wanderer base, and stays below the Titan in health and blow.
- **The Unmade Titan's** health (3,328,000) and blow (1,750) do not change.
- **Examples:**

| Creature | Today | After |
|---|---|---|
| Cockatrice (Legendary I) | 11,900 health, blow 75 | 3,060, 35 |
| Megalodon (Legendary III) | 35,000, 150 | about 22,300, 116 |
| Griffin (Mythical I) | 16,100, 90 | 59,800, 240 |
| Dragon Lord (Mythical V) | 38,500, 150 | about 2.0 million, 1,090 |

- **Sizes do not change.** The `mythic` flag stays on all 36 rows (it marks the country creatures, not a tier).
- **Abomination gets its own entries:** bounty (450 coins, 15,000 experience), king's gold (5 bars), kill experience by tier (40,000, used only where a creature has none of its own), back 15 days after being slain, and a colour in the hover tip.
- **Mythical's level** for any table keyed by tier becomes 500.

## 3. Territories

- **The Twelve leave the territory grid.** They are never the resident of a grid territory.
- **An Abomination denizen** takes a territory of its own country only 1 time in 20. Otherwise the country's other keepers do.
- **The Behemoth** keeps its rare roll anywhere, as now (4 in 100 land territories).
- **The territory grid itself** (cells, chance, places) is unchanged.

## 4. The Twelve's sites

**One site to each of the Twelve**, planned from the seed when the world is made (or first loaded, for a world from before this), then kept in the save so it never moves. The plan is cached per seed, as the camp's is, and a saved site is rebuilt at its spot with no search.

**Where**
- **In its own country:** on a tile of its biome. Snowy Peaks and Frozen Wastes sites lie in the frozen region (or on high snow), and Volcano and Ashlands sites in the volcanic region.
- **Graded outward from Hesper's camp:** the search starts at 300 + 150 × the guardian's place in the order of levels (Griffin 300 tiles, Kitsune 450, and so on up to the Dragon Lord at 1,950) and spirals outward. The harsh-region sites are searched inside their region at whatever distance it lies.
- **Kept clear** of settlements (80 tiles), landmarks (30), the camp (200), grid territories (100) and each other (200).
- **Land sites** prefer ground roughly level for 4 tiles around. If nothing passes after a long seeded search, the asks are eased in turn (level ground, then spacing from territories, then the distance from the camp) until one does.
- **The Kraken's site** is in deep salt water (bed 6 or more below the surface), not boiling, with no land within 12 tiles.

**What is there**
- **On land:** a 9 by 9 patch levelled to the height of its middle, as a castle's court is. A **seal stone** stands in the middle: a carved monolith on a round dais, with a sigil in the guardian's colour (a new voxel model, `seal_stone`). Four low standing stones mark the corners.
- **At sea:** a 7 by 7 ring of old stone just above the waves, standing ground made the way a pier's deck is, with the seal stone in its middle.
- **All of it is fixed:** every piece is marked `fixed` and cannot be broken or taken, and the ground cannot be dug.
- **The ground counts as settled**, as the camp's does; nothing that asks about settlements sees it.
- **The stone has three looks:** lit while its guardian lives, flared bright once its guardian has fallen (the seal can be taken), and dark once the seal is taken.

## 5. Guardians

- **A guardian wakes** when the player comes within 32 tiles of its site, and keeps to the 24 tiles around it, as a territory's creature does. It hunts only someone inside that circle and goes back to the middle when they leave.
- **The Kraken rises** for someone afloat on the water near its site or standing on the stone ring.
- **Wounds** are kept until dawn, as a territory's are.
- **It never leaves its site:** no disasters, no hunts, no guild hunts.
- **Slaying one counts as a Mythical kill** in every other way: the journal's count, guild "Mythical or above" slays, experience and loot.
- **Once slain, it never comes back.** Its stone opens; if the player leaves without taking the seal, the stone stays open.
- **In a world with no hostile creatures** (the rule that turns them off), the guardians never wake and every stone is open from the start.

## 6. Seals

- **Use on the stone:**
  - while its guardian lives: "The Sphinx will not let you near the Seal of Silence"
  - once it has fallen: **Take the seal**
  - after the seal is taken: "The stone is dark. Its seal is in your keeping."
- **Taking a seal** adds the guardian's id to `twelve.taken`. It is a kept record, not an item: it cannot be dropped, lost when fainting, sold or stored. Toast: "You have taken the Seal of Silence (4/12)".
- **Each seal holds back one part of what the Titan was meant to be:**

| Guardian | Seal | Of the Titan |
|---|---|---|
| Griffin | Seal of Sight | its eyes |
| Kitsune | Seal of Guile | its cunning |
| Leshy | Seal of Roots | it cannot walk |
| Troll | Seal of Hunger | its appetite, paid as rent |
| Sphinx | Seal of Silence | its voice: why the Sphinx stopped asking riddles |
| Minotaur | Seal of Ways | it cannot find a way out |
| Cyclops | Seal of Strength | its might |
| Kraken | Seal of the Depths | where it was sunk |
| Jotun | Seal of Stillness | ice holds it still |
| Elder mammoth | Seal of Memory | it does not remember what it was |
| Cerberus | Seal of the Gate | the way back up |
| Dragon Lord | Seal of the Heart | its burning heart |

- **The text lives in one table:** each seal's journal lines and Hesper's line about it are kept in the `TWELVE` table in `mythics.js`, in the game's plain voice.

## 7. Revealing the sites

- **When Hesper tells of the Twelve** (the end of the prologue), all twelve sites appear on the world map at their exact spots as **?**, labelled with their country only ("? Sandy Flats"). This is `twelve.told`.
- **Coming within 60 tiles** of a site reveals it, before or after the prologue, kept in `twelve.revealed`. Toast: "The Sphinx keeps the Seal of Silence here. Marked on your map." A site revealed before the prologue's end is on the map as revealed from then on; the other eleven wait for Hesper.

## 8. Hesper, chapter 1

- **Her last ending line** becomes: "Someone has to reach the seals first. I'm too old to walk that far. You are not. I've marked on your map where the Twelve keep their seals, as near as I can tell. Start with the gentlest: somewhere in {country}." {country} is the country of the lowest-level seal not yet taken. She names countries, never creatures, so the **?** keeps its suspense.
- **After the prologue:** speaking to her gives one short line for each seal taken since she last heard (`twelve.heard`), in the order taken. With nothing new, she gives one line pointing at the next seal's country ("The next is somewhere in the Pine Forest, to the north-east of here.").
- **Her mark:** **!** while there are seals she has not heard about; **?** at 12 of 12 until she has been told.
- **At 12 of 12** the step is "Go back to Hesper". Speaking to her closes the chapter: "Twelve seals, and all of them in your keeping. Then it's time I told you where the Titan sleeps." She gives 120 coins and experience worth one whole level at the player's level, once. `twelve.done` is set; part 4 picks up from here. Afterwards her words repeat that line.

## 9. Showing it

- **HUD:** after the prologue, the story line at the top of the jobs reads:
  - `The Twelve · 3/12`, then `Next: ? Pine Forest, to the north-east` and the distance in metres, for the lowest-level seal not taken;
  - once that site is revealed: `Next: the Troll's Seal of Hunger`;
  - while the stone of the next seal stands open: `Take the Seal of Hunger`;
  - at 12 of 12: `Go back to Hesper`.

  The line leaves the HUD once `twelve.done` is set.
- **World map:** once told, all twelve. Grey `? Green Meadow` until revealed, violet `Griffin · Seal of Sight` once revealed, gold `Seal of Sight ✓` once taken. A revealed site shows even before the prologue's end.
- **Minimap:** the same marks, for sites in its view.
- **Compass:** only the next seal (the lowest level not taken), once told.
- **Journal:** a new **Seals** tab with a tally of seals taken out of 12. Twelve rows in the order of levels:
  - unknown: "Somewhere in the Sandy Flats"
  - revealed: the guardian, its seal and "Not yet taken"
  - taken: the seal's few lines on what it holds back of the Titan

  The rows are hidden until told, except those revealed.
- **Journal creature pages:** a Twelve's "where" line reads "Guards the Seal of Silence in the Sandy Flats". The creature sections run one to each tier, Common to Absolute, with Abomination among them; within a tier, by level. Grades show in each page's tier line.
- **Hover tip:** "Mythical III creature · Lv 700". For one of the Twelve the note reads "One of the Twelve: it guards the Seal of Silence".
- **Toasts:** a site revealed, a guardian slain ("The Sphinx has fallen. Its seal stone lies open"), a seal taken.

## 10. Guild, hunts and disasters

Mythical now holds only the Twelve, who never come back, so the asks that named it move to creatures that do:

| Rank | Slay | Hunt | Promotion trial |
|---|---|---|---|
| A | as now | as now (Legendary territory, else a Unique lair) | as now (Legendary hunt, else slay 1 Legendary) |
| S | 1 of Legendary III or above | a Legendary III territory, else any Legendary one | a Legendary III hunt, else slay 1 of Legendary III or above |
| SS | 2 of Legendary III or above | an Abomination territory, else any lesser great one | slay 3 of Legendary III or above |
| SSS | 1 of Mythical or above | as now (Absolute, else any lesser) | slay 2 of Mythical or above |

- **Grade floors:** a slay or hunt ask may name a grade as well as a tier, "Legendary III", meaning that grade or anything above it. The words read "of Legendary III or above".
- **Village great hunts** that asked for a Mythical territory ask for Legendary III or above.
- **Great hunts start at Legendary III:** the chain of steps before a great hunt now starts there, not at Mythical.
- **Disasters** are unchanged: they draw only on grid territories, so never on the Twelve.

## 11. Saving

- **Saves gain `twelve`:** `{ sites, revealed, slain, taken, heard, wounds, done }`.
  - `sites`: guardian id to `{ x, z }`.
  - `revealed`, `slain`, `taken`, `heard`: lists of ids.
  - `wounds`: id to health, cleared at dawn.
  - `told` is not saved; it is read from `story.done`.
- **A save without `twelve`:** the sites are planned on load and kept from then on. If its prologue is done, the twelve **?** show at once.
- **New stats apply at once** to every creature, in old saves too.
- **A territory that held one of the Twelve** now holds another creature of that country. Its seen and slain records keep their keys, and a stored wound is capped at the new creature's health.
- **Cloud sync** carries `twelve` as part of the save, with nothing more to do.

## 12. Code layout

- `src/game/mythics.js`: the ladder (`abomination`, the level bands, `gradeOf`, `tierName`), every great creature's level, `mightAt` extended to 1000, the `TWELVE` table (id, level, seal name, Hesper's line, journal text) and `TWELVE_ORDER`.
- `src/world/twelve.js`: plans the sites from the seed and the untouched terrain, as `camp.js` does, and gives their cells. Worldgen folds them in where it folds the camp in (`setTwelve`, `twelveAt`, `settledCell`, `tile`).
- `src/game/twelve.js`: the `Twelve` class: reveal, waking guardians, wounds, slain, taking seals, Hesper's chapter-1 lines, the HUD line, map and compass marks, saving. No rendering.
- `src/game/story.js`: the new ending line; once `done`, it hands talk, HUD line and mark to `Twelve`.
- `src/game/territories.js`: residents without the Twelve and with rare Abominations; `byKey` and `gone` hand `twelve:` homes to `Twelve`.
- `src/game/game.js`: makes the `Twelve`, Use on the seal stone, saving, the ticks and dawn.
- `src/game/guild.js`, `src/game/quests.js`, `src/game/disasters.js`, `src/game/progress.js`: grade floors, asks, bounty, experience, king's gold.
- `src/ui/`: `bigmap.js`, `minimap.js`, `compass.js`, `hud.js` (story line), `journal.js` and `journal-facts.js` (Seals tab, sections, where line), `creature-tip.js`.
- `src/render/`: the `seal_stone` model and its three looks.

## 13. Tests

Vitest, as the repo's other game-rule tests:

- **The ladder:**
  - Each of the Twelve is Mythical at its listed level and grade.
  - Each of the 24 declassified is Legendary I, II or III with less health and a weaker blow than before.
  - The four Abominations sit at 950 to 980.
  - The Titan's health and blow are unchanged.
  - `mightAt` rises steadily from 60 to 1000 and is unchanged up to 500.
- **Sites:**
  - The same seed plans the same sites.
  - Each stands in its own country (or region).
  - The sites keep their distance from each other, settlements and the camp, and the Griffin's is at least 300 tiles from the camp.
  - Saved sites are rebuilt with no search.
  - The stone and ground cannot be broken or dug.
- **Guardians:**
  - A guardian wakes within 32 tiles and not beyond.
  - A slain one never comes back.
  - Its stone opens.
  - A seal can be taken once, and only after its guardian has fallen.
  - In a world without hostile creatures, every stone is open.
- **Reveal:**
  - A site is revealed within 60 tiles.
  - The **?** marks appear at the prologue's end.
  - An old save with its prologue done shows them on load.
- **Hesper:**
  - The ending names the next seal's country.
  - She has one line for each seal taken since she last heard.
  - The 12 of 12 step pays once and sets `done`.
- **Territories:** over a wide sweep of cells none holds one of the Twelve, and Abominations are rare.
- **Guild:** the S to SSS asks and trials find creatures that exist, and grade floors count kills correctly.
- **Saving:** a saved `twelve` loads back as it was, and a save from before this is upgraded.
- **Existing tests:** the ones that pin today's tier list and Mythical numbers are updated to the new ladder.

Checked in the browser on a dev server of this worktree's own (a `.claude/launch.json` entry on an unused port, opened on a `*.localhost` origin): the **?** marks, a reveal, a guardian at its site, taking a seal, the HUD line, the journal's Seals tab and the hover tip.

## Later pieces (not in this spec)

3. **NPC bosses.** Leaders of the Unbound, beaten in a raid or a stealth mission.
4. **The Unmade Titan.** The finale, once the seals are gathered: Hesper tells where it sleeps.
