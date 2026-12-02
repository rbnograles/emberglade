# Story, Prologue, Chapter I (The Twelve), Questlines & RPG Dialogue Rules

Source modules: `src/game/` (`story.js`, `twelve.js`, `questlines.js`, `goals.js`), `src/world/` (`camp.js`, `twelve.js`), `src/ui/` (`story.js`, `npc-dialogue.js`).

---

## 1. World Start Modes (`story.js`, `camp.js`)

- **Two Modes (`MODES = ['story', 'exploration']`):**
  - **Story Mode:** Player spawns `STORY_START = 10` (±2) tiles south of Hesper's camp (`seen: true` from frame 1).
  - **Exploration Mode:** Player spawns `300–700` tiles away (`EXPLORE_NEAR = 300`, `EXPLORE_FAR = 700`). Camp smoke becomes visible at `SEEN_RANGE = 200` tiles; villagers give directional rumours rounded to `RUMOUR_ROUND = 50` tiles; `BigMap` marks unfound camp with amber `?` (`Hesper's camp`) until `seen`.
- **Hesper's Camp (`world/camp.js`):**
  - 1 per world (`SPREAD = 9000`, `CAMP_RADIUS = 3`, `7×7` ground around `(0, 0)` with fixed `campfire`, `camp_tent`, 2 `chair`s, Hesper at `[1, 1]`, `calm: true`, `still: true`).
  - Clearances: `60` from settlements, `30` from landmarks, `150` from territories; `friendlyGround` avoids harsh regions (`frost + 800`, `heat + 800`) and requires nearby trees/freshwater/sea (eased in 4 fallback steps).

---

## 2. Hesper's 3-Day Prologue (`story.js`)

Each day's `steps` complete sequentially from game events (`story.note(key, n)`):
- **Day 1:**
  1. `Speak to Hesper at her camp` (`talk:hesper: 1`)
  2. `Make a campfire and place it before dark` (`place:campfire: 1`)
  3. `Live through the night` (`dawn: 1`, `night: true`) — **Invariant:** Fainting (`story.faint()`) during a `night` step resets night survival; `dawn()` only completes it if `!this.fainted`.
- **Day 2:**
  1. `Craft a stone axe and a stone pickaxe` (`craft:stone_axe: 1, craft:stone_pickaxe: 1`)
  2. `Build a shelter: 4 walls, a door and a floor` (`place:wall: 4, place:door: 1, place:floor: 1`)
  3. `Sleep in a bed` (`sleep: 1`)
- **Day 3:**
  1. `Find {village}, {far} tiles to the {way}` (`reach: 1` within `REACH_VILLAGE = 30` of `nearestVillage()` up to `3000` tiles; skips straight to step 3 if no village exists)
  2. `Speak to anyone in {village}` (`talk:village: 1`)
  3. `Go back to Hesper` (`talk:hesper: 1`)
- **Day Transition Rule:** Completing a day via `dawn` or `sleep` (`byDawn = true`) opens the next day immediately; otherwise the next day opens when `game.day >= story.opens` (`g.day + 1`).
- **Prologue Completion (`finish()`):**
  - Sets `story.done = true`, awards `END_COINS = 30` coins + `Math.round(xpToNext(level) * END_SHARE (0.5))` XP, runs `checkTitleUnlocks` and `questlines.check()`.
  - Hesper delivers the 6-beat **ENDING** revelation: the **Unmade Titan**, the **Twelve Seals**, **the Unbound** choir, **Path of the Sovereign & Hero** (Hero + King titles), and marks all 12 Seal sites on the World Map.

---

## 3. Chapter I: The Twelve (`game/twelve.js`, `world/twelve.js`)

- **Map & Journal Visibility:** Until `story.done` (`told === true`), Twelve sites stay hidden on `BigMap` and Journal unless physically approached within `TWELVE_REVEAL = 60`. Once `told`, all 12 appear scattered across the map (`? <Country>` if unfound, violet when revealed, gold `✓` when seal taken).
- **Waking & Fighting:**
  - Guardian wakes at `TWELVE_WAKE = 32` (`kraken` sea site only rises when player is afloat/in vehicle on salt water or on its stone ring).
  - Once `slain`, a guardian **never respawns**; partial wounds reset at `newDay()`.
- **Seal Stones (`seal_stone`):** State transitions `lit` (guardian alive) -> `open` (guardian slain OR `rules.enemies === 0`) -> `dark` (seal taken via Use). Taken seals are tracked in `twelve.taken`, not inventory items.
- **Hesper Chapter I Reactions:** Overhead indicator shows `'!'` when holding unheard seals and `'?'` at `12/12`. Reporting all 12 seals closes Chapter I (`done = true`), awarding `CHAPTER_COINS = 120` coins + 1 full level XP (`xpToNext(level)`), updating titles/questlines.

---

## 4. Questlines & Guided Goals (`questlines.js`, `goals.js`)

- **6 Parallel Questlines (`questlines.js`):** `forge`, `hunter`, `hearths`, `arcanist`, `vanguard`, and `sovereign` (*Path of the Sovereign & Hero*, unlocking `title_adventurer`, `title_hero` [step 2], `title_commander`, `title_king` [step 4], `title_protector`, `title_world_saver`). Each has 6 steps (36 total). Claims are manual (`claim(id)` / `claimAll()`) and auto-equip authority titles.
- **33 Guided Goals (`goals.js`):** Sequential tutorial chain from sticks/stones to all 12 Keepers. Goal rewards are granted directly to inventory without triggering `record()` so a reward never silently completes the next goal.

---

## 5. RPG Story & NPC Dialogue UI (`ui/story.js`, `ui/npc-dialogue.js`)

- **Hesper Story Window (`ui/story.js`):**
  - Opens in `windowed('hesper', ...)` with `/scenes/hesper-camp.jpg` backdrop, `/portraits/hesper.jpg` frame, and chapter badge (`Prologue · Day X`, `Chapter I · The Twelve`, or `Chapter I · Complete`).
  - Beat-by-beat typewriter box (`TYPE_DELAY_MS = 15`, click/Space/Enter advance, `Back` / `Reveal` / `Continue` buttons, instant reveal under `prefers-reduced-motion`).
  - Displays a Twelve Seals progress strip in Chapter I and a quest objective plaque synced to `game.story.hudLine()`.
- **Shared NPC Dialogue Primitives (`ui/npc-dialogue.js`):** All NPC conversation headers resolve portraits (`NPC_PORTRAITS`) and wide scene backdrops (`DIALOGUE_SCENES`) through `portraitForRole()` and `sceneBackdrop()`, with stylized initial emblems if an image fails to load.
