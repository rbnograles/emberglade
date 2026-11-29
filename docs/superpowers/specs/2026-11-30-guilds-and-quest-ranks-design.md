# Guilds, Quest Ranks F to SSS, and Chain-Quest Elders

## Intent

Levelling to 1000 needs faster, steadier sources of experience than single villager jobs. This adds an Adventurers' Guild with ranks from F to SSS, guild boards full of rank-scaled quests that refresh every day, and village Elders who tell chain quests of several linked steps.

## Decisions made with the user (2026-11-30)

- Guild halls in castles, notice boards in villages. One adventurer rank, shared everywhere.
- Promotion needs guild quests finished at the current rank, the level, a promotion trial from the guild master, and a coin fee.
- Chain quests come from special NPCs marked with a "!" (the village Elder).
- A guild quest of the player's rank pays about a third of a level.

## 1. Ranks

| Rank | Level | Quests at the rank below | Trial | Fee (coins) |
|---|---|---|---|---|
| F | 1 | (start) | none | none |
| E | 10 | 5 | See off 6 night creatures | 30 |
| D | 25 | 6 | Hunt the Mosshound at its lair | 100 |
| C | 50 | 8 | Hunt the Stormcrow at its lair | 250 |
| B | 100 | 10 | Hunt the Glasswalker at its lair | 600 |
| A | 175 | 12 | Slay the Hydra (a Legendary) | 1,500 |
| S | 300 | 15 | Slay a Mythical in its territory | 4,000 |
| SS | 500 | 18 | Slay 3 creatures of the Mythical tier or above | 10,000 |
| SSS | 800 | 20 | Slay 5 creatures of the Mythical tier or above | 25,000 |

- *Merit* counts toward the next rank: a guild quest of the player's own rank gives 1, one rank above gives 2, lower ranks give none. Merit resets on promotion.
- With the merit and the level, the guild master (castles only) offers the trial. The trial is a guild quest of its own and does not count against the three. Handing it in to a guild master with the fee in the purse promotes the player.
- Each rank above F gives +5% experience from everything (SSS: +40%).
- A trial that names a creature with no lair or territory in reach becomes "slay N of that tier" instead.

## 2. Guild boards

- **Castle hall:** the castle's barracks is the Adventurers' Guild. A guild master stands inside; the pantry cabinet there becomes the guild board. The board holds 8 quests.
- **Village board:** a notice board on the village square at (-3, -1), holding 5 quests.
- Quests are drawn from the world seed, the place and the day, so a board is the same all day and new every morning. A quest taken or finished leaves its slot empty until the next day.
- Slots offer ranks around the player's: mostly their own, some one below, one above and two below.
- A quest can be taken if its rank is at most one above the player's. Up to 3 guild quests at once, besides villager jobs.
- Any guild board or guild master takes any guild quest in.

**Kinds:**
- *Slay*: N creatures of a tier or above, counted from taking it (F 4 common, E 8 common, D 4 rare, C 8 rare, B 12 rare, A 15 rare, S 1 Mythical, SS 2 Mythical, SSS 3 Mythical).
- *Fetch*: materials for the rank (F wood, stone, fiber; up to SSS starmetal bars and diamonds).
- *Deliver*: a parcel to another settlement.
- *Hunt*: a set creature. D Mosshound, C Stormcrow, B Glasswalker (at lairs); A the Hydra, S and up a Mythical or the Behemoth or the Titan, in their territories, chosen within reach of the player's level.

**Pay** (worked out when handed in): experience = `xpToNext(L) × share`, where L is the player's level capped at the top of the quest's rank band; share is 0.33 (slay), 0.25 (fetch), 0.3 (deliver), 0.5 (hunt). Coins = the rank's purse (F 10, E 20, D 40, C 80, B 150, A 300, S 600, SS 1,200, SSS 2,500) times 1 (slay, deliver), 0.8 (fetch), 1.5 (hunt).

## 3. Elders and chain quests

- Every village has an Elder standing on the square at (0, 3), with a gold "!" over their head (a "?" when a step is ready to hand in).
- An Elder always has a chain to offer, drawn from the seed, the Elder and how many chains they have given. A finished chain is followed at once by the next.
- Four stories: *The missing caravan*, *Shadows over the village*, *The smith's masterwork*, *The old road*. Each is 3 to 6 steps of track, slay, fetch, deliver and hunt, sized to the player's rank when it is taken.
- Steps complete by themselves when done (a toast says so), except fetch steps, which are handed in to the Elder.
- Each step pays 15% of a level; the end of the chain pays two levels, the rank's purse five times, and a piece of gear for the rank.
- One chain at a time from each Elder; chains count against the villager job limit of three.

## 4. Showing it

- Guild window (`ui/guild.js`): the place, the player's rank badge, merit toward the next rank, the next rank's level and fee, the trial or promotion button (hall only), the board's quest cards (rank letter, kind, text, pay, Take), and the guild quests carried with Hand in.
- Elder window: the chain's title and steps with ticks, the current step, Take, Hand in and Give up.
- The "!" and "?" markers over Elders and guild masters.
- The rank on the character sheet and the portrait tip; guild and chain quests in the HUD job list and on the maps like other jobs.
- A journal note on the guild.

## Code layout

- `src/game/guild.js` (new): ranks, rank pay, board generation, guild state (rank, merit, boards, trial), promotion.
- `src/game/chains.js` (new): the four story templates and building a chain for a rank.
- `src/game/quests.js`: guild and chain quests live in `active` beside villager jobs (ids `guild:…`, `chain:…`), with tier-counted slays, auto-completing chain steps and guild hand-in.
- `src/game/villagers.js`: the guild master and the Elder.
- `src/world/structures.js`, `src/world/objects.js`, `src/render/models.js`: the guild board.
- `src/ui/guild.js` (new), `src/main.js`, `src/render/characters.js`: windows and markers.

## Non-goals

- New creatures or a separate guild currency.
- Several guilds with their own ranks.
- Party members or escorts.
