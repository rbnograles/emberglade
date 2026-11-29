# Mine and Place Blocks Design (3D ground phase 2, build 1)

## Intent

Let the player mine any block of ground and place earth and stone back, the way built pieces can already be broken and placed. Shafts, tunnels into cliffs and rooms under a house all become possible.

This is the first build of phase 2. The scope of the whole phase is in `2026-11-28-3d-ground-phase-2-scope.md`; phase 1 is in `2026-11-28-3d-ground-design.md`.

## Decisions already made

- What is inside the rock goes by depth, worked out from the seed. Only changed blocks are saved.
- This build covers mining and placing. Creatures in tunnels, building on rock tops and the wider cave view are later builds.
- Any tool mines anything, bare hands included. The right tool is only faster.
- Ground never falls. Things resting on a mined block fall or break.
- The world ends in bedrock.

## Goals

- Aim at any face of the ground (side, ceiling, floor) and mine the block behind it.
- Mined ground yields earth, stone or ore.
- Earth and stone can be placed as blocks against any face in reach.
- Changes are saved per world and survive reloading.
- Whatever stands on the surface stays there when the ground beneath it is tunnelled.
- Worlds saved before this build load with their shovel-dug ground intact.

## Non-goals (this build)

- Creatures, animals, villagers or vehicles entering player-made tunnels. They stay on the surface.
- Water flowing into shafts, falling sand or earth, lava.
- Building pieces (walls, floors, furniture) inside tunnels or on rock tops. Only raw blocks are placed there.
- A wider view inside tunnels; the existing see-through circle is used as it is.
- Ore in connected veins.

## Blocks

- A block is one tile wide and `0.5` tall, on the grid the ground already uses.
- `BEDROCK = -30`: nothing below this height can be mined.
- The material of a natural block at height `y` in a tile, by its depth below the tile's natural surface:
  - the top block: `turf`, taking the look of the tile's ground (grass, sand, snow, ash) as today;
  - the next two blocks: `earth`;
  - below that: `stone`, except where a hash of the block's position picks an ore.
- Ore chance rises with depth below the surface and is higher inside mountains and mesas. Order of first appearance going down: coal, copper, iron, crystal. Rimeglass rock only in the Frozen Wastes and emberglass rock only in the Volcanic Lands, as their surface rocks are today.
- Rock above open space from phase 1 (slabs) is `stone` with the same ore rule, with `turf` on its top block.
- A new pure module `src/world/blocks.js` answers `materialAt(gen, x, y, z)` and holds the table of materials: name, what it yields, how many hits it takes with hands, and which tool is the right one.

## Mining

- Aim: the cursor's hit on the ground mesh gives a point and a face. The aimed block is the one just inside that face. A highlight outlines the piece that will be removed.
- One mining action removes a piece one tile wide and `1.0` tall: from above, the aimed block and the one under it; from below, the aimed block and the one over it; from the side, the aimed block and the one over it, or centred on it when it is at head height, so a tunnel comes out level with the floor the miner stands on. Where only half of that piece is solid, the solid half is removed.
- Hits: each material has a number of hits with bare hands. The right tool (shovel for `turf` and `earth`, pickaxe for `stone` and ore) divides it, and better pickaxes divide it further. Any other tool counts as hands. Progress on a piece is kept while the player keeps aiming at it and is lost when they aim elsewhere.
- Yield: one item per block removed: `dirt` for turf and earth (the item that exists today), `stone` for stone, and the ore's own item for ore.
- Reach is the existing reach, measured to the block in three dimensions, so a block more than a storey above or below is out of reach.
- Refused, with a message:
  - below `BEDROCK` or the bedrock itself: `This rock will not break`;
  - settlement ground: `This ground belongs to the settlement` (the existing message);
  - a block whose removal would join open space to a water tile's water: `Water would pour in`;
  - a block the player is standing on is allowed (they fall), but a block that would leave them inside rock cannot arise from mining.

## Placing

- `dirt` and `stone` items place one block (`0.5` tall) against the aimed face: on top of a floor, under a ceiling, or beside a wall, filling the block just outside that face.
- Refused where the block would overlap the player, a creature, a natural object or a built piece, on water, on settlement ground, or above the highest height building is allowed today.
- A placed block remembers its material, so mining it gives back what was placed.
- The existing right-click "build the ground up half a step" with `dirt` becomes this action on a floor face; its four-step limit is removed.

## What happens around a changed block

- Ground never moves by itself.
- When the block under the player's feet goes, they fall under the existing rules, fall damage included.
- A natural object or a ground-storey built piece whose supporting block is removed breaks and drops what it gives when broken normally. Upper storeys built above it drop as items too.
- Creatures and animals standing on a removed surface block drop to the new surface.

## How the ground remembers it

Phase 1 fixed `h` as a tile's lowest floor. Tunnelling under a tile would then pull everything standing on it down into the tunnel. So:

- `h` becomes the tile's **surface**: the top of the ground that things stand on. For every tile the generator makes, this is the same number as today (in a generated cave, the cave floor; the roof is still a slab).
- A tile gains `hollows`: `[[lo, hi], ...]`, gaps in the ground below `h`, lowest first, each at least `0.5` tall, never touching each other, never reaching below `BEDROCK` or up to `h`.
- Mining down from the surface lowers `h`. Mining from the side or below adds or grows a hollow. A hollow that reaches the surface block lowers `h` to the hollow's floor and stops being a hollow.
- Mining a slab shortens it, splits it or removes it. Placing blocks raises `h`, fills a hollow, or adds to or creates a slab.
- Player-made gaps need no headroom: a gap `0.5` tall is allowed. Movement already refuses to enter space the body does not fit.
- `src/world/columns.js` is the one place that turns `h`, `hollows` and `slabs` into the solid ranges of a tile. Its helpers (`solids`, `surfaces`, `slabTopBelow`, `ceilingAbove`, `solidAt`) are extended to hollows, and two pure functions are added: `mine(column, y0, y1)` and `place(column, y0, y1, material)`, each returning the new column. All rules above live there and are tested there.
- Player movement uses those helpers for every tile, so it walks hollows as it walks under arches. Creatures and everything else that reads `h` stay on the surface.

**Saving.** A new save field `ground`: for each changed tile `"x,z"`, its `h`, `hollows`, `slabs`, and the placed blocks with their materials. Tiles never changed are not stored. Loading a world saved before this build converts its `dug` steps into this form; the `dug` field is no longer written.

**Generator changes.** `Worldgen.tile` applies a tile's saved ground after the settlement rule. No landform, biome or object rule changes, and `GEN_VERSION` is not raised.

## Drawing

- The ground mesher already draws every face between solid ranges and open space; it is given hollows through `solids`.
- Faces are coloured by material: turf as the ground is coloured today, earth brown, stone grey, ore as stone with flecks of the ore's colour. In the rugged country the layered-rock look of cliffs is kept for natural stone.
- Mining or placing redraws the changed tile's chunk and any neighbour chunk it borders.
- The aim highlight is an outline box around the piece to be removed, or the block to be placed.

## Controls and messages

- Left click (and the Tool button on touch) mines the aimed ground when no object or creature is the target, with whatever is held.
- Right click with `dirt` or `stone` in hand places a block.
- The action hint shows `Mine` or `Place` with the material's name.

## Testing

Unit tests in a new `tests/blocks.test.js`:

- `materialAt`: turf on top, two earth, then stone; ore more common deeper; same seed, same answer; bedrock.
- `mine` and `place` on hand-made columns: from above, from the side, from below; splitting and removing slabs; hollows merging, reaching the surface, and filling; every rule in "How the ground remembers it".
- Mining with each kind of tool: hits, progress kept and lost, yield.
- Refusals: bedrock, settlement, water, overlap when placing, out of reach by height.
- Support: an object, a built piece with storeys above, and the player on a mined block.
- A tunnel under a tile with a tree and a house leaves both standing at the same height.
- Saving and loading changed ground, and loading an old save with `dug` steps.
- Movement through a dug tunnel and shaft: walk in, be stopped by a gap too low, fall down a shaft.
- Mesher: faces of a hollow; a placed block; chunk-border redraw list.
- The phase 1 suites keep passing.

In the running game: dig a shaft to bedrock, a tunnel into a cliff and out the other side, a room under a house; place blocks to make steps up a cliff; reload and find it all there.
