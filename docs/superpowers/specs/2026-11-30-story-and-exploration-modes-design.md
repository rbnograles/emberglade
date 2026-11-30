# Story and Exploration Modes, and Hesper's Prologue

## Intent

Emberglade has no one who tells the player what the world is about. This adds a choice of how to begin a world, Story or Exploration, and the first story NPC: Hesper, a seal-watcher who keeps a lone camp in the wild. In Story the player wakes beside her camp with a task for the first day; in Exploration they wake somewhere random and the story starts when they find her. Her three-day prologue teaches survival and ends by telling of the seals, the Twelve and the Unmade Titan.

## Decisions made with the user (2026-11-30)

- The whole story is built in four pieces, each with its own spec, in this order: (1) this one, modes and the first NPC; (2) the Twelve; (3) NPC bosses, beaten by raid or stealth; (4) the Unmade Titan as the finale. See "Later pieces" at the end.
- The lore: the Unmade Titan was bound with twelve seals, and each of the Twelve, the greatest mythical creatures, guards one. The seals are weakening, which is why the dusk deepens, and a cult wants them broken. The player must reach the seals first and bind the Titan again. The twelve keepers and their hearths stay as they are.
- The first NPC is a one-of-a-kind wanderer with a camp in the wild, not a village Elder.
- In Exploration the camp is 300 to 700 tiles from the random start; its smoke can be seen from afar and villagers tell which way it lies.
- The prologue lasts three days.

## 1. Choosing how to begin

- A new first step in the new-game screens, before Character: **How do you want to begin?** Two cards:
  - **Story** (chosen by default): "Wake beside Hesper's camp, with a task for your first day."
  - **Exploration**: "Wake somewhere in the wild. Hesper's camp is out there; find it to begin the story."
- The steps become Mode, Character, Difficulty, World, Rules, Begin (the last is the summary, as now). The summary shows the mode; so does the world's line in the save slots ("Story" or "Exploration" between the world type and the difficulty).
- The mode is kept as `mode` in the new-game setup and in the save: `'story'` or `'exploration'`.
- A world saved before this has no mode. It loads as an Exploration world, with the camp planned for it like any other.

## 2. Hesper's camp

- **One camp per world**, planned from the seed when the world is made (or first loaded, for a world from before this), so the same seed always plans the same camp for a new world; then kept in the save, so it never moves. It is worked out once, and a saved camp is rebuilt at its spot with no search.
- **Where:** friendly ground, by the same standard as a new start: one of the lowland biomes (Green Meadow, Autumn Woods, Blossom Grove, Pine Forest), not shore and not in the rugged country, level for 4 tiles around, at least 3 trees within 10 tiles, fresh water within 24, the sea within 700. It is kept well clear of both harsh regions (as a start is), at least 60 tiles from any settlement, at least 150 from any great creature's territory, and at least 30 from any landmark. If no spot passes all of these after a long seeded search, the conditions are eased in order (sea, then water, then trees) until one does.
- **What is there**, laid out like a landmark's plan around the camp's anchor (the campfire):
  - a small canvas **tent** three tiles north of the fire, open to the south, with Hesper's bedroll drawn inside it (a new voxel model, `camp_tent`);
  - the **campfire** itself (an ordinary placed campfire: it cooks, warms and lights like any other);
  - two **chairs** as log seats, two tiles either side of the fire.
- Every piece of the camp is marked `fixed`: it cannot be broken or taken, and the camp's ground (7 by 7 tiles) cannot be dug. (No bed or chest: a planned bed could be broken for a free bed on day 1, which would make day 2 trivial.)
- The camp's ground counts as settled the way a landmark's does. Nothing else that asks about settlements (quests, disasters, the chart table) sees it.
- **The smoke column:** while the camp's campfire stands, a tall column of smoke rises from it, drawn apart from the chunks so that it shows far beyond them, hazed with distance like the far terrain.

## 3. Hesper

- **Hesper, the seal-watcher**, stands beside the fire. She is added to the villager list whenever the player is within villager range of the camp, as a person of her own place (`camp`), with id `camp:hesper` and role `wanderer`.
- She keeps to her spot (`still`). Creatures never choose her as prey and she cannot be hurt; she does not run from them.
- Her look: long white hair, a hooded travelling cloak in deep blue, a lantern-gold accent. Her name tag reads "Hesper".
- Over her head, the same marks as an Elder: **!** when she has something new to say (the next day's steps are open, or the player has not met her), **?** when the step in hand is to come back to her.
- **Use** beside her says **Talk** and opens her dialog: her words for where the story stands, the step in hand, and a Close button. Speaking to her records the event `talk:hesper`.

## 4. Where the player starts

- **Story:** the nearest clear, dry, walkable tile 8 to 12 tiles south of the campfire (the first free one on rings around that point). The camp is marked on the maps from the first moment.
- **Exploration:** a start found the way a new start is now (lowland, trees, fresh water, the sea in reach, clear of settlements, harsh regions and great creatures), but sampled only between 300 and 700 tiles from the camp. If no spot in that ring passes after a long search, the conditions are eased in order (sea, then water, then trees), and the last resort is any dry lowland tile in the ring.
- Either way the start becomes `player.spawn` as now, so waking after fainting still falls back to it.

## 5. Finding the camp (Exploration)

- **Seen:** the first time the player comes within 200 tiles of the camp, a toast says "A thin line of smoke rises to the north-east" (with the right bearing), and from then on the camp is on the compass, the minimap and the world map as "Hesper's camp". This is kept as `story.seen`.
- **Rumours:** until the player has met Hesper, any villager's trade window opens with one line: "There's an old watcher, Hesper, who keeps a fire about 450 tiles to the north-east of here." The distance is rounded to the nearest 50 and the bearing is taken from the villager's settlement. The first rumour is kept as `story.rumoured`, and the HUD shows it (see 7) until the camp is seen.
- In Story the camp counts as seen from the start, and no rumours are told.

## 6. The prologue

The prologue is three story days. Each day is a list of steps done one at a time, in order. A step is done by events recorded after it became the step in hand, through the same `game.record()` events the guided goals use, plus a few the story adds.

**Day 1**
1. *Speak to Hesper at her camp.* (`talk:hesper`)
2. *Make a campfire and place it before dark.* (`place:campfire`) The words are advice: placing it after dark still counts.
3. *Live through the night.* Done at the next dawn (`dawn`), but only if the player has not fainted since this step began. A faint resets it: it waits for the following dawn instead, and Hesper's words say so.

**Day 2**
1. *Craft a stone axe and a stone pickaxe.* (`craft:stone_axe`, `craft:stone_pickaxe`)
2. *Build a shelter: 4 walls, a door and a floor.* (`place:wall` 4, `place:door` 1, `place:floor` 1)
3. *Sleep in a bed.* (`sleep`)

**Day 3**
1. *Find {village}, {far} tiles to the {bearing}.* The settlement is the nearest village to the camp, fixed when Day 3 opens (kept as `story.village`). Done on coming within 30 tiles of it (`reach`, noted by the story's own once-a-second check). If there is no village within 3,000 tiles of the camp, Day 3 goes straight to its last step.
2. *Speak to anyone in {village}.* Done on using any villager who lives there (`talk:village`).
3. *Go back to Hesper.* (`talk:hesper`)

**Days open at dawn.** When the last step of a day is done, the next day's steps open at the next dawn (`story.opens` holds the game day on which they open). A step that is itself done by a dawn (Day 1's night) opens the next day at that same dawn, not a day later. Until then the HUD reads "Hesper: rest now. More at dawn". Sleeping in a bed brings the dawn as it does now, so Day 2's last step (sleep) opens Day 3 on waking.

**In Exploration**, the prologue starts the first time the player speaks to Hesper: that talk is Day 1's first step, so Day 1 goes straight on to the campfire.

**The end.** Going back to Hesper on Day 3 ends the prologue. Her dialog tells, in a few short paragraphs, of the Unmade Titan, the twelve seals, the Twelve who guard them, the weakening seals behind the long dusk, and the cult that wants them broken. She gives 30 coins and experience worth half of the player's current level. `story.done` is set; the story line leaves the HUD; her dialog afterwards repeats her last words. (The Twelve's spec picks up from here.)

**What she says.** Each day has an opening line when it opens, a line for each step in hand, and a closing line; Day 1 has a first-meeting line for each mode. They are kept in one table in `story.js`, in the game's own plain voice.

## 7. Showing it

- **HUD:** a story line at the top of the list of jobs under the goal, in the same style as a job: a title such as `Story · day 1 · 2/3`, the step's words, and its count. Before meeting Hesper in Exploration it shows only once a rumour has been heard ("RUMOUR" and "Hesper keeps a camp about 450 tiles to the north-east"), and once the camp is seen ("Find Hesper at her camp"). It works on phones like the goal line.
- **Toasts:** a step done ("Story: Live through the night, done"), a new day open ("Story, day 2: …"), the camp seen.
- **Maps and compass:** "Hesper's camp" with its own mark, once seen.

## 8. Saving

- Saves gain `mode`, `camp` (`{ x, z }`, the camp's anchor) and `story`: `{ met, day, step, progress, opens, fainted, village, rumoured, seen, fresh, done }` (`fresh`: a day has opened that Hesper has not yet been spoken to about, for her **!**). `progress` is event key to count for the step in hand, as the goals keep theirs.
- A save without these loads as an Exploration world whose story has not begun, with its camp planned from the seed and saved from then on.
- Cloud sync carries them as part of the save, with nothing more to do.

## 9. Code layout

- `src/world/camp.js`: plans the camp (where, and its cells) from the seed and the untouched terrain, like `landmarks.js`. Worldgen asks it for the camp and folds the camp's cells in where it folds landmarks in.
- `src/game/story.js`: the `Story` class (mode, progress, events, dawn, faints, rumours, seen, saving) and the prologue table. No rendering.
- `src/game/game.js`: starts, picks the start by mode, sends `record()` events, dawn and faints to the story, and saves it.
- `src/game/villagers.js`: adds Hesper near the camp; keeps creatures off her.
- `src/ui/frontdoor.js`: the Begin step. `src/ui/hud.js`: the story line. `src/ui/trade.js`: the rumour line. A small Hesper dialog in `src/ui/`. Maps, minimap and compass gain the camp's mark.
- `src/render/`: the tent model, Hesper's look, and the smoke column.

## 10. Tests

Vitest, as the repo's other game-rule tests:

- The camp is the same for the same seed, stands on ground that meets its conditions, and keeps clear of settlements, territories and landmarks.
- A Story start is 8 to 12 tiles from the campfire; an Exploration start is 300 to 700 tiles from it.
- Steps move on from recorded events, and only from events after they became the step in hand.
- The night step is withheld after a faint and done at the next dawn without one.
- A finished day's next day opens at the next dawn, not before.
- In Exploration the first talk to Hesper begins Day 1 and moves past its first step.
- The rumour's distance and bearing are right; rumours stop once Hesper is met.
- The prologue's end pays once and sets `done`.
- A save from before this loads as Exploration with the story not begun, and a saved story loads back as it was.

## Later pieces (not in this spec)

2. **The Twelve.** Of the 36 Mythical creatures (three to each of twelve countries), one per country is raised into the Twelve and made stronger; the other 24 become Legendary with lower stats. Each of the Twelve has one fixed site, shown as **?** on the world map until found, where it guards one of the seals.
3. **NPC bosses.** Leaders of the cult, beaten in a raid (fighting through their followers, building on the castle garrison) or a stealth mission (a new detection system).
4. **The Unmade Titan.** The finale, once the seals are gathered.
