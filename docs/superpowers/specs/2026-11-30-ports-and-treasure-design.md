# Ports, Cargo Runs and a Reason to Visit Landmarks: Design

## Intent

Landmarks (lighthouse, ruined tower, cottage, pier, shipwreck) are pretty but give nothing to do. This build gives each one a purpose, and adds sea travel: ports on the coast where a harbourmaster sets cargo runs that you sail between ports in a boat. It is two builds, in this order, each its own pull request:

1. **Landmark depth:** treasure maps, a lighthouse that guards its coast, and a ruined tower you can restore.
2. **Ports and cargo runs.**

## 1. Landmark depth

### Treasure maps

- The chests in the lighthouse, ruin and wreck become `treasure_chest`s (opened once with F, then an empty chest stays). They are plain storage chests today, and empty. `treasure_chest` and `sunken_chest` hoards gain a `treasure_map` item, about one chest in two.
- Using a map (right click) reveals a cache: the nearest unopened one to the player within 400 tiles. It is marked on the big map and compass with a diamond named "Buried treasure", and the toast gives its bearing and distance. The map is used up.
- A cache is a pure function of the seed: one per landmark, 10 to 24 tiles from it in a hashed direction, on dry ground clear of settlements, a `treasure_chest` one tier richer than a wild one. `Worldgen.object` answers for it. Whether it is opened is read from the tile itself (the open chest replaces the closed one in the world's edits), so nothing new is saved but the map item in the pack.
- Old saves (`noLandmarks`) have no caches.

### The lit lighthouse

- Its lamps are lit always. No night creature spawns, or steps, within 28 tiles of a lighthouse (`enemyCanStand`, as for a campfire's ward but wide). A creature already inside walks out.
- A bed stands in the lamp room, so sleeping there is safe and sets the respawn.

### Restoring the ruined tower

- The ruin's campfire becomes a `ruin_hearth`. Pressing F on it with 30 stone and 15 wood in the pack, with a torch or lantern held, restores the tower: the walls, floors, stair and roof the ruin lacks are laid as placed pieces through the world's own edit calls (as if the player had built them), so they save, draw and break like anything built. No landmark plan changes.
- A restored tower gets a bed, a chest, and a lit lantern in each room, and a warded circle of 12 tiles. The map names it "Restored Tower". It is remembered by the pieces standing, plus a `restored` list in the save so the hearth does not ask again.
- Cost: 30 stone, 15 wood, once. It pays 60 experience and a toast.

## 2. Ports and cargo runs

### A port

- A new landmark kind `port`, planned on the landmark grid like the pier but larger: a deck forty tiles of coast long with several slips, a stone warehouse with crate stacks, a harbour lantern, and a harbourmaster who stands on the deck. Needs a straight stretch of beach with deep sea in front (as the pier). Roughly one coast in four holds one.
- Not in `settlementFor`. Villagers and the map gain a small `portsNear` lookup alongside `landmarksNear`, so quests, disasters and the chart table stay unchanged.
- The harbourmaster is a villager figure with role `harbourmaster`. He buys raw fish, kelp and pearls, sells rope, planks and boat parts, and holds the cargo board.

### As built

Differences from the plan below: a port's deck is five wide and thirteen long, with a small shed, not forty tiles of coast; the harbourmaster's contracts come through the ordinary job offer in his trade window (one job at a time, like any villager's), not a board of three; the destination is within 900 tiles (every square of the landmark grid in reach is planned once, and 1,800 tiles would stall the first offer); a boat's hold is six (the sailboat is the same boat); and a cargo run pays coins and experience but no guild merit.

### Cargo contracts

- A board of 3 contracts per port, redrawn each morning, like the guild's: "Carry 3 crates of {goods} to {port}": goods are grain, salt fish, timber, glass or ore; crates are 2 to 6; the destination is another port 120 to 1800 tiles away, with a bearing.
- Pay is coins by distance and crate count, experience, and guild merit at about the same rate as a `deliver` job. A contract is a quest of type `cargo` in the existing job list (up to the existing carry limit), and shows its destination on the map as a diamond.
- Crates are loaded into a boat's hold, not the pack: a boat takes 4 crates, a sailboat 8 (new `hold` field in `vehicle-rules.js`; a jet ski has none). Speak to the harbourmaster with a boat tied up within 8 tiles of him to load; speak to the destination's harbourmaster, boat within 8 tiles, to unload and be paid. The hold is saved with the vehicle.
- A boat that sinks takes its cargo with it and fails the contract, with a toast. The sea's snappers and great creatures are the danger: that is the game of it.
- Ports are named on the big map and minimap in blue; a contract's destination is a diamond.

## What stays

Worlds saved before landmarks have none of this. The landmark grid, the settlement grid, `noLandmarks`, and the guild's quest board are unchanged; cargo reuses the guild's draw and payout functions where they fit.

## Testing

- Treasure map: a cache is deterministic, 10 to 24 tiles from its landmark, dry and clear; using a map marks the nearest unopened cache and consumes the map; an opened cache is skipped; old saves have none.
- Lighthouse: spawns and steps refused inside 28 tiles and allowed outside; a creature inside is moved out; the bed exists in the lamp room.
- Restoration: needs the materials and a light; consumes them; lays the missing pieces as ordinary placed pieces; is saved and not repeated; the ward works.
- Port: deterministic, on a straight beach with deep water in front; the harbourmaster stands on deck; the board draws three contracts a day; contracts load and unload by the boat's distance; cargo is lost with the boat; the pay and merit are as stated; a saved world with cargo in a hold loads again.
