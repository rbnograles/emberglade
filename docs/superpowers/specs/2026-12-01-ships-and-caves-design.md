# Bigger Ships and Explorable Caves: Design

## Intent

Cargo runs give the sea a point, but the only ship is the little boat. Caves exist as thin passages through rock, with nothing to find in them. This build adds two ships for the sea trade and gives the caves rooms, a look of their own, creatures and a keeper. Two builds, each its own pull request, ships first.

## 1. Ships: a cutter and a galleon

| | Boat (today) | Cutter | Galleon |
| --- | --- | --- | --- |
| Speed | 6.2 | 9 | 5 |
| Hold (crates) | 6 | 12 | 24 |
| Hull points | 40 | 80 | 240 |
| Weapons | none | none | two cannons |
| Built from | hull, mast and sail, rudder, 2 oars, seat | cutter hull, 2 masts and sails, rudder, 2 oars, seat | galleon hull, 3 masts and sails, rudder, 2 cannons, seat |

- Both are vehicles in `vehicle-rules.js` built from a frame and parts like the boat and the tank, with the same Vehicles-tab flow: set the frame down in the water, fit the parts one at a time. They need no fuel.
- New items: `cutter_hull` (iron and wood) and `galleon_hull` (iron, wood and gold bars), crafted at a workbench. A port's harbourmaster also sells the frames, at a high price, and the cannons.
- The galleon's cannons are the tank's gun (`tank.js`, `Game.fireCannon`): a click fires a shell on an arc from the hull's edge toward the aim (the guns are drawn as a row along each side), with the galleon's own numbers (reload 3 s, range 75, about as far as a shell flies). A shell that lands in the sea bursts as it goes under, with no crater, and hurts sea creatures in its blast (it goes under water before it can touch a submerged one, so a shell is made to burst there), which is what the guns are for. The galleon is the only ship that can face a great sea creature.
- A wreck's hold is lost as today: `damageVehicle` calls `cargoLost`.
- Sculptures for both in `vehiclemodels.js`, drawn from parts so a half-built ship shows what is fitted.

### Bigger cargo

- A harbourmaster offers a big run one time in three, when a ship with a hold of 8 or more is alongside him: 8 to 24 crates of the same goods, paid by the crates and the distance, needing a hold at least that large. The ordinary 2 to 6 run stays as it is.
- Loading takes the nearest ship with room, not the first in the list, and the toast names it.

## 2. Explorable caves

The generator already cuts winding passages at ground level through tall rock (`landforms.js`, the `vein` noise) and breeds dark monsters in them (`trySpawnCaveEnemy`). This build adds to those, in the same generator and on the same tile model (a tile with rock slabs over it), so mining, building, light and creatures work unchanged.

- **Chambers.** Where the passage noise crosses a second, slower noise, the passage opens into a chamber, 5 to 9 tiles across with a roof up to 8 high. Passages and chambers are a pure function of the seed, as today.
- **A look of their own.** A cave floor is darker stone; stalagmites and stalactite pillars (new `cave_spire` object, in two heights, solid) grow from chamber floors; glowcap clusters, crystals and ore outcrops are thicker in chambers than in passages. The existing `CAVE` table keeps its entries and gains these.
- **Mouths.** Each cave system has one named mouth where a passage meets open ground: a worn arch of the rock, with a lantern post beside it. The big map names each "Cave: <name>" once the mouth has been seen, so a cave is something one finds, then returns to.
- **Water and lava.** Some chambers hold a still pool (fresh water, drinkable) or, in the Volcanic Lands, a lava pool kept off the paths.
- **Creatures.** Chambers breed cave creatures a little more often than passages, and the deepest chamber of a system holds its keeper: a golem (the existing great creature) that wakes when the player comes within 12 tiles, with a `cave_hoard` chest of tier 3 or better behind it. The keeper stays down for the usual days after it falls.
- **Maps.** Treasure caches may lie in a chamber of a cave system near a landmark; a cave's mouth is a destination for hunt jobs.

### The first step is a spike

How the passage noise is turned into a tile is the one part that is not yet certain to take chambers without breaking route-finding for creatures (`standTile`, `floorFor`) and the rock-overhead logic. The build starts with chambers alone, with tests that every chamber is reachable from its mouth on foot and by a creature, before the rest is added.

## What stays

Old saves keep their passages (the passage rule is unchanged); chambers and mouths appear only where the generator is new, behind a `caves: 1` save marker like `landmarks`, so a world already built in is not carved afresh. The boat, the tank, the guild and cargo runs are unchanged.

## Testing

- Ships: both exist in the vehicle table and the Vehicles tab with parts, hulls craftable, frames and cannons sold by harbourmasters; hold sizes; the galleon's cannons fire from the nearer side and hurt a sea creature, with no crater in water; big runs offered only with a big enough ship, loaded into the nearest ship with room, lost with a wreck; saved and loaded.
- Caves: chambers are deterministic, within the sizes above, and reachable from the mouth by the player and by a creature of each body size; spires block, lights and glowcaps are placed; a mouth is named once seen; the keeper wakes only within 12 tiles, is unique per system, and its hoard pays once; old saves without the marker carve no chambers; every earlier cave test still passes.

## As built: caves

Built: chambers (the passage noise taken wider where a slower noise passes a zone line, roofed up to five half-tiles higher, marked `cave: 'chamber'` on the tile), their darker floors and the rock spire object, the richer chamber floors, and the heart of a cave: one per square of a 64-tile grid half the time, on the chamber tile nearest the square's middle, with a tier-three-or-better chest and a golem keeper of triple strength that wakes at 12 tiles, once per world, remembered in the save (`hearts`). The save marker is `caves: 1`: a world without it has no chambers and no hearts.

Not built, left for another time: named cave mouths and their marks on the big map, and the still pools and lava pools in chambers. The heart, found by walking, stands in for the mouth as the thing to look for. Whether every chamber can be reached from open ground is not guaranteed: a chamber may be a sealed pocket; the tests check only that a cave's floor can be walked from tile to tile.
