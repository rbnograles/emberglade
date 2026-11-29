# Great Creatures: Tiers in the Journal, Territories and Disasters

## Intent

The creatures of the Legendary, Mythical and Absolute tiers are meant to be events, not the next thing over the hill. Today the 36 country creatures pop up at random near the player, and the Hydra, Behemoth and Titan roll on the wanderer dice. In this build each one lives in a fixed **territory** on the map and fights only those who walk into it. Every few days one leaves its territory and attacks the castle or village nearest the player as a **disaster**, smashing walls and towers that rebuild themselves afterwards. Great hunts send the player to a real territory.

The journal's creature chapter is reorganised so that each tier has its own section.

## Decisions already made (with the user, 2026-11-29)

- "Legendary and above" means every creature of the Legendary, Mythical and Absolute tiers: the 36 country creatures (all Mythical), the Hydra (Legendary), the Behemoth (Mythical) and the Unmade Titan (Absolute). These are the **great creatures**.
- Great creatures can still be found on the map, at fixed places. They never pop up at random and never raid villages or castles on their own. They fight the player only inside their own territory.
- During a disaster a great creature attacks a castle or village. What it breaks is repaired by itself a few days later.
- A disaster comes about once every six days from day 7, at the castle or village nearest the player.
- A great creature that is killed returns to its territory after some days: Legendary 5, Mythical 10, Absolute 20.

## Goals

- The journal's creature chapter has one section per tier, Common to Absolute, after the animals.
- Great creatures have fixed territories, the same for the same world seed.
- No great creature spawns at random.
- A great creature in its territory chases the player only while the player is inside it.
- Great hunts point at real territories.
- Disasters: warned, marked, fought at the place, with damage that repairs itself.

## Non-goals

- Great creatures fighting each other, or territories moving.
- Sea creatures attacking settlements (the Kraken, Megalodon and Leviathan keep to their territories).
- Disasters at places far from the player, or more than one at a time.
- Changes to Common, Rare and Unique creatures, night spawns, golems, sea snappers or keepers.
- New art: territories and disasters use the existing creature models, toasts and map markers.

## 1. The journal: one section per tier

The Creatures chapter is, in order:

1. **Animals** (unchanged).
2. **Common**: Gloomling, Spitter, Snapper, Mosshound.
3. **Rare**: Brute, Golem, Frostprowler, Kilncrab, Stormcrow.
4. **Unique**: Glasswalker.
5. **Legendary**: Hydra.
6. **Mythical**: the 36 country creatures in country order (the order of `MYTHICS_OF`), then the Behemoth.
7. **Absolute**: the Unmade Titan.

Each heading reads like `Mythical · 37`, the tier name and how many creatures it holds. Within a section, the creatures keep the order they have in `ENEMY_KINDS`, except Mythical, which is in country order. The "Wanderers" and "Mythical · <country>" sections are gone. The tier tag on each page stays.

**The "where" line** on a page:
- Country great creatures: `Keeps a territory in the <Country>`.
- Hydra, Behemoth and Titan: `Keeps a territory in any country`.
- The unmet page of a great creature: `Something great keeps a territory in the <Country>.`, or `... in some country.` for the three wanderers.
- Common, Rare and Unique creatures: as today.

**Notes in "The world" chapter:**
- *Tiers* — unchanged.
- *Mythical creatures* — reworded: each country has three; they keep territories and do not roam.
- *Wanderers* — reworded: three wanderers (Common, Rare, Unique) cross the whole map; the greater three keep territories.
- New *Territories* — a great creature keeps to its own ground and fights only those who come into it. Once seen, a territory is marked on the maps. A slain one returns after 5, 10 or 20 days by tier.
- New *Disasters* — every few days a great creature leaves its territory and attacks the castle or village nearest you. It smashes walls, towers and houses. Kill it for a bounty; what it broke is rebuilt three days later.
- *Great hunts* — adds that the lair is the creature's territory.

## 2. Territories

A new module `src/game/territories.js` owns where territories are, what lives in each, and their saved state.

**The grid.** The world is divided into squares of `TERRITORY_CELL = 256` tiles. Each square holds at most one territory, decided by `hash2` from the world seed and the square, so nothing about placement is saved. Each square has a 0.6 chance of holding a territory.

**The site.** A point in the square, at least 24 tiles from its edges, is chosen by hash. Up to 12 tries are made, each a different hashed point. A try is accepted when the tile there:
- is not `settled`, `lava`, `ice`, `land` (stacks, plateaus) or `boiling`;
- is at least 60 tiles from every castle and village anchor (`settlementsNear(x, z, 60)` is empty) and at least 150 tiles from the world origin;
- is either dry ground, or deep salt water (`salt && water && bed <= -4`).

If no try works, the square has no territory.

New worlds start at a random spot, so the start cannot be kept clear by placement. Instead, the spot chosen for a new world's start is at least 150 tiles from every territory.

**Who lives there.** A hashed roll on the site:
- below 0.01: the Unmade Titan;
- below 0.05: the Behemoth;
- below 0.15: the Hydra;
- otherwise, one of the three creatures of the country (`MYTHICS_OF[biome]`, or `MYTHICS_OF.ocean` on deep salt water), chosen by hash.

Wanderers need dry ground; on water the roll always picks a sea creature. On dry ground a sea creature is never chosen. A biome with no creatures listed gives no territory.

**Shape.** A territory is a circle of `TERRITORY_RADIUS = 24` tiles around its site.

**A territory record** (worked out, not saved): `{ key: 'cx,cz', x, z, kind, tier, sea }`.

**Saved state** (`territories` in the save): `{ seen: [key...], slain: { key: dayItReturns }, wounds: { key: hp } }`.
- `seen`: territories the player has come within the territory radius of. These are marked on the maps.
- `slain`: when a killed great creature comes back.
- `wounds`: the health of one left alive and hurt. This is cleared at dawn, when it has healed.

Worlds saved before this build load with an empty state.

**Lookups.** `territoriesNear(x, z, radius)` lists the territory records whose site is within `radius`, working outward through the grid squares the circle touches. Records are cached per square.

## 3. A great creature at home

The territory system runs once a second:

- **Waking.** For each territory within `TERRITORY_WAKE = 32` tiles of the player, if its creature is alive (not in `slain`, or its return day has come) and not already out, the creature is spawned at the site. If the site has no room for its body (`enemyCanStand` with `bodyOf`), it is spawned at the nearest spot that does, searching outward ring by ring as the quests do today. A sea creature wakes only while the player is in the water or in a boat over salt water, and is placed at the bed as sea spawns are now. The enemy carries `home: key`. Its health is `wounds[key]` if set, otherwise full.
- **Seeing.** The first time the player is within the radius, the key is added to `seen` and the toast reads `<Name>'s territory. Marked on your map`.

Each frame, a creature with `home` behaves as now, with two changes:
- **The leash.** It hunts only while the player is within `TERRITORY_RADIUS + 2` of its site. Otherwise it walks back toward the site, using `chase`, and stops when it is within 3 tiles. It never preys on villagers (`preyNear` is skipped).
- **Leaving.** As today, when the player is more than 48 tiles away it is removed. Its current health goes into `wounds` if it is below full.

**Dying.** When it is killed by the player (`killEnemy`), `slain[key] = day + RETURN_DAYS[tier]`, with `RETURN_DAYS = { legendary: 5, mythical: 10, absolute: 20 }`, and `wounds[key]` is cleared. If tower bolts or guards finish one off, the same applies, but no loot is dropped, as today.

**Dawn.** `wounds` is emptied. A slain creature whose return day has come is alive again; its key is removed from `slain`.

**Maps.** Seen territories are drawn on the big map and the minimap. The marker is dark red (`#c0392b`) with the creature's name, or grey with `<Name> (returns day N)` while it is slain.

## 4. No random great creatures

- `trySpawnMythic`, `MYTHIC_EVERY` and the `mythicTimer` are removed.
- The wanderer dice (`trySpawnWanderer` without a tier) roll only Common, Rare and Unique, with the same relative odds (42 : 26 : 15). `WANDER_ODDS` keeps only those three.
- `trySpawnWanderer(tier)` with a tier still works. It is used by the dev tools, and nothing else asks for a great tier.
- The count that holds back night spawns (`mythics` in `updateEnemies`) becomes the count of enemies with `home` or `disaster`.

## 5. Great hunts point at territories

In `Quests.lair`:
- **Lesser wanderers.** When the roll picks a Common, Rare or Unique wanderer, the hunt is made as today: a random lair 70–170 tiles from the village, and the creature is called out there by the quest.
- **Great creatures.** When the roll would pick a great creature (a great wanderer tier, or the local mythical branch), the hunt is instead for a territory:
  - It is one of the land territories 70–400 tiles from the village whose creature is alive.
  - Its tier is the one the villager trusts the player with (today's `round` rule: `TIERS[(round >> 1) + bump]`) when such a territory is in range. Otherwise it is any lower great tier. Mythical-branch rolls accept only Mythical territories.
  - It is chosen by the roll.
  - If there is none, it falls back to the Unique wanderer hunt at a random lair.
- The hunt's `x, z` are the territory's site, and it carries `territory: key`. The quest tick does not call out its own copy of the creature, because the territory wakes it. `slain` matches by kind as now.
- The great-hunt chain (trail, bait, the Hydra herald before the Titan) is unchanged. The herald is still called out by the quest at its own marked spot; it is a hunting event, which the user allowed.

## 6. Disasters

A new module `src/game/disasters.js` holds the schedule and the state of the current disaster. `game.js` calls it from its update loop and at dawn.

**The schedule.** `nextDisaster` (saved) is the day the next disaster begins. A new world starts at day 7. After each disaster ends, the next is `day + 5 + (hash2(day, 17, seed) * 3 | 0)`, which is 5 to 7 days later. A world loaded with no value gets `max(day + 1, 7)`. When the clock reaches dusk (`time >= 0.56`) on a day `>= nextDisaster`, with hostile creatures enabled (`rules.enemies > 0`) and no disaster running, one is started:

- **The place.** The castle or village whose anchor is nearest the player, within `DISASTER_REACH = 250` tiles.
- **The attacker.** The land territory nearest to that place, within 600 tiles, whose creature is alive and not currently out chasing the player.
- If either is missing, nothing happens and `nextDisaster` moves to tomorrow.

**The state** (saved): `{ place: settlementKey, name, x, z, kind, territory: key, hp, broken: number }`.

**The warning.** The toast reads `The <Name> has left its territory and is marching on <Place>! Defend it before dawn`. The HUD shows a line under the goal while it lasts: `Disaster: the <Name> is attacking <Place>`. Both maps show a red marker at the place: `Disaster: <Name>`.

**At the place.** While the player is within `DISASTER_NEAR = 60` tiles of the place and the creature is not out:
- It is spawned 8 tiles outside the place's edge, on the side facing its territory, at its saved `hp` (full at the start). The enemy carries `disaster: true` and `home: key`. It has no leash.
- It walks toward the middle of the place (the keep for a castle, the square for a village). It uses `chase`, with its standing test allowing tiles inside castle walls (`enemyCanStand` skips the castle-wall rule for a disaster creature).
- **Smashing.** When it makes no headway for 0.4 seconds, it strikes the nearest built piece within its reach, once every 1.3 seconds. A built piece is a ground-storey object that blocks movement (a wall, window or door), whether from the settlement or placed by the player. Each piece takes `SMASH_HITS = 3` blows. A broken ground piece is removed together with the wall pieces on the storeys above it at that tile (the whole column, roofs included), so a tower or wall section falls as one. Floors are left. Each broken column is recorded as ruins (below), and the `broken` counter goes up.
- **Fighting.** It attacks guards, villagers and the player within reach. It goes for whichever is nearest, guards included: `preyNear` is used without the guard exception.
- **The defenders.** Towers and guards target it as they do any creature, but their blows do a fifth of the damage (`TOWER_HIT / 5`, `GUARD_HIT / 5`). A tower whose tile has been broken does not fire.
- When the player goes more than 60 tiles away, the creature is removed and its `hp` is saved in the state.

**Away from the place.** If the player is never close, the place is still attacked. At dawn, if the disaster is still running, `OFFSCREEN_BREAKS = 20` pieces minus those already broken (never below 0) are broken. They are chosen by hash from the place's wall pieces: the curtain wall and towers of a castle, or house walls of a village. They are recorded as ruins like the rest.

**The end.**
- **Killed by the player:** a bounty is paid. It is the hunt bounty for its tier (`BOUNTY` in quests.js) in coins and experience, plus its normal loot. The toast reads `You have saved <Place> from the <Name>`. The territory is marked slain with its return day.
- **Killed by towers or guards** (unlikely at a fifth damage): the place is saved, with no bounty or loot, and the territory is marked slain.
- **Dawn:** the creature goes home (it is removed and its `hp` is kept as `wounds`). The toast reads `The <Name> has gone back to its territory. <Place> will rebuild`.

In every case the disaster state is cleared, the next one is scheduled, and the HUD line and marker go.

**Ruins and repair.** `ruins` (saved) is a list of `{ x, z, day }`, one for each tile column a disaster broke. At dawn, each entry at least `REBUILD_DAYS = 3` old is repaired, if the column is still as the disaster left it (no object on the ground storey). Repair means:
- deleting the ground override at `x, z`;
- deleting the player-copy cells of the storeys above (`upper` keys `x,z,1` to `x,z,TOP_LEVEL`) that the disaster made;

so the settlement's own plan shows through again. A column the player has built on since is dropped from the list and not repaired.

Ruins are recorded only for columns whose ground piece comes from the settlement's plan (`gen.settledCell(x, z)?.obj`). A piece the player built themselves can still be broken by a disaster, but it is not rebuilt.

## 7. Saving

`serialize()` gains `territories: territories.toJSON()` and `disasters: disasters.toJSON()`, the latter `{ next, current, ruins }`. Both load safely from older saves, where they are missing: missing fields mean empty state, and malformed entries are dropped.

## 8. Testing

Unit tests (vitest, in a new `tests/territories.test.js`, plus additions to `quests.test.js` and `ui.test.js`):

- The same seed gives the same territories; sites are never within 60 of a settlement or 150 of the origin; sea creatures sit only in deep salt water and land creatures only on dry ground.
- No great creature is spawned by `updateEnemies` over many simulated minutes on many days; the wanderer dice never give a great tier.
- A creature wakes when the player comes within 32 tiles, walks home when the player leaves the territory, and keeps its wounds until dawn.
- Killing one marks it slain until day + 5 / 10 / 20; it wakes again after that.
- A great hunt's lair is a living territory's site, and no second copy is called out.
- A disaster starts at dusk on the scheduled day at the nearest place, breaks wall columns, pays a bounty when the player kills it, and ends at dawn otherwise.
- Off-screen breaks happen at dawn. Ruins are repaired after 3 days, but not when the player has built on the tile.
- Saves round-trip, and an old save without the new fields loads.
- The journal shows the seven sections in order, each creature in the section of its tier.

Then in the running game (dev server): open the journal, walk into a territory, and force a disaster with a dev hook (`game.disasters.start()`), watch the walls fall, kill it, sleep three nights, and see the walls back.
