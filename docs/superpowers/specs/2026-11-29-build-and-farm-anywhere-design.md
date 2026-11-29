# Build and Farm Anywhere Design (3D ground phase 2, build 4)

## Intent

A cave you dug can become a home, and a rock ledge can carry a workshop. Building pieces, furniture, stations and crops work on any floor the player can stand on, not only on the surface of a tile.

Phase 2 scope: `2026-11-28-3d-ground-phase-2-scope.md`, section B, first part. Creatures that respect height, and nature on the rock, are later builds.

## Decisions already made

- This build first; creatures and nature after.
- Crops under rock grow only with a light close by.
- Rock overhead is full shelter, the same as a built roof.

## What works today, and what does not

Plateau and mesa tops are ordinary ground, and so are blocks laid on the surface: building and farming already work there. Natural caves at ground level work too.

What does not work:

- **Dug tunnels and caves below the surface:** building is refused, or worse, the piece lands on the surface far above while the preview shows white.
- **Rock that hangs over open space** (overhang lips, arches, natural bridges, blocks laid in mid-air): "Nothing can be built up here yet".
- **Across a cliff:** a piece aimed from a cliff top lands at its foot; a chest on the surface opens through the rock from a tunnel beneath it.
- **Shelter:** standing in a tunnel reads the floor of the house above as your shelter; rock overhead counts for nothing.

## The idea: a level is a storey or a seat

Today everything placed is stored by tile and `level`, a storey number counted up from the tile's surface, and stands at `tile.h + level * STOREY`.

A level becomes one of two things:

- a **storey**: a number from 0 to 5, as now;
- a **seat**: any other floor in the column that can be stood on (the floor of a dug hollow, the top of rock or laid blocks over open space), named by its height.

One function, `baseY(tile, level)`, gives the height either kind stands at, and replaces every `tile.h + level * STOREY` in the rules and the drawing. `playerLevel` gives the seat the player stands on when they are not on the surface or a storey above it. Everything that already passes a level along (placing, using, picking up, collision, the floor under a bed) then works on a seat without being told.

Seats are saved in the same table as upper storeys, keyed by tile and seat. Old saves load unchanged.

## What a seat takes

- Floors, walls, doors, windows, fences and gates.
- Furniture and stations: bed, chest, workbench, campfire, table, chair, shelf, cabinet, lamp, lantern, planter.
- Tilled soil and crops, irrigators.

Not on a seat in this build: roof pieces (the rock is the roof, and a ledge is open sky), stairs, and storeys built above the seat. A piece needs a tile and a half of clear height, as it does under rock today; otherwise "No room under the rock".

## Reach that respects height

A tile is in reach only if its floor is within one step (a little over a tile) of the player's feet. This closes the leaks:

- nothing is placed, used, opened or picked up across a cliff or through a tunnel roof;
- the preview is drawn where the piece will really stand, and turns red where it cannot;
- "Nothing can be built up here yet" goes away. What remains is "Too far above you" or "Too far below you".

## Farming

- A hoe tills an earth floor anywhere. A stone floor cannot be tilled: "Lay earth here first". This gives laid earth a use.
- Soil under rock is not wetted by rain. A watering can or an irrigator does it.
- A crop under rock grows on a morning only if a torch, lamp, lantern or campfire is within three tiles of it. Otherwise it waits, and its tip says "Needs light to grow".
- On the surface nothing changes.

## Shelter

- Rock overhead within reach of a roof (the same test the cave camera uses) counts as shelter: out of the cold, out of the rain, and the status reads "Sheltered under rock".
- The floor of a house on the surface no longer shelters someone in a tunnel beneath it.
- A campfire warms only those near its own height, and a workbench or campfire is a station only for someone on its own floor.
- A bed on a seat works as a bed anywhere: sleeping, waking after fainting, and the home checkpoint all use the seat's height.

## When the floor is mined

Mining the block a seat's things stand on takes them up into the pack, as mining the surface under a wall does today; a full chest still has to be emptied first. Soil and crops on the block are lost. If the pack is full the block cannot be mined: "Make room in your pack first", so nothing is silently lost (this fixes the same loss on the surface).

## Drawing

Things on a seat are drawn at the seat's height and lit like the cave around them. The placement preview, the target ring and hit particles use the same height. Cursor picking inside a tunnel aims at the tunnel's floor, not at the surface above.

## Not in this build

Creatures, animals and villagers that respect height; spit stopped by rock; trees and grass on ledges and cave growths; vehicles on cave roofs; storeys, stairs and roofs on a seat.

## Testing

- `baseY` for storeys and seats; `playerLevel` on the surface, on a storey, in a hollow, on a ledge.
- Placing, using and picking up each kind of piece on a hollow floor and on a ledge; a save and load with pieces on seats; an old save.
- Reach: refused across a cliff both ways, and through a tunnel roof; a surface chest cannot be opened from below.
- Farming: tilling earth and stone floors; rain and soil under rock; growth with and without a light.
- Shelter: rock overhead; a house above a tunnel; campfire warmth and stations by height; a bed in a cave as home.
- Mining a seat's floor: pieces returned, a full chest refused, a full pack refused.
- Meshing: pieces on a seat appear at its height.
- A check in the running game: dig a room, floor it, set a bed, a chest, a fire and a lit patch of crops, save and reload.
