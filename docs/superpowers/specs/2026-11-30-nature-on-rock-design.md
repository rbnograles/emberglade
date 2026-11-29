# Nature on the Rock Design (3D ground phase 2, build 6)

## Intent

The high places and the dark places should look and feel alive. Plants grow on the tops of arches, overhangs and ledges. Caves have things to find in them: glowing mushrooms to eat and to see by, and crystal to mine. The caves you dig slowly grow mushrooms of their own.

Phase 2 scope: `2026-11-28-3d-ground-phase-2-scope.md`, section B, the line "natural objects on slab tops, and cave things under rock".

## Decisions already made

- Both ledges and caves.
- Dug caves grow mushrooms slowly, spreading from ones already there.
- Glowcaps are food and give a faint light.

## What is there today

- Plateau and mesa tops are ordinary ground, so plants and trees already grow on them.
- Only the tops of rock over open space (arch tops, overhang lips, natural bridges, ledges) are bare: nothing natural is ever generated on them.
- Under rock, nothing grows but pebbles, sticks and boulders. Natural caves hold nothing to find.

## Plants on ledges

The world generates natural objects on the top of a slab when:

- nothing is over it (open sky);
- at least three of its four neighbours have a floor at the same height, so a thin edge or a narrow arch crest stays bare;
- it is dry land.

Which plants come from the biome's own table (grass, flowers, bushes, sticks, pebbles), a little thinner than on the ground. A tree needs all four neighbours level with it, and is rarer still.

They are like any natural object: gathered by hand or cut with the right tool, regrown after their days, and blocking a body by their size. They live on the seat of the slab top (the floor level added in "build and farm anywhere"), generated from the seed and kept as an override once changed, as the natural things of ground and settlements already are.

## Things in caves

- A **natural cave** is a floor under rock with the roof within four tiles. In it, instead of nothing, the world rolls a cave table: glowcap mushrooms (the commonest find), crystal clusters, pebbles, sticks, boulders, and a little coal and iron.
- Arches whose roof is high above the ground, where light reaches, keep the old rule: no plants under them.

**Glowcap.** A mushroom no taller than a hand, glowing blue-green.

- Picked by hand, as a berry bush is, and grown back after six days.
- Gives a **glowcap**: raw, a little food. At a campfire it becomes a **roasted glowcap**, which fills more.
- A glowcap gives light like a torch for two things: crops within three tiles of it grow, and no cave monster is born within six tiles of it.
- Taking it dims the cave.

**Crystal cluster.** The existing crystal rock, found more often in caves than anywhere on the ground. It takes a pickaxe, as it always has, and gives crystal.

## Dug caves

Each morning, within about 24 tiles of the player, glowcaps may spread to the floors of hollows (the ones the player dug, and natural ones):

- the tile is a floor under rock (a hollow, or a cave), bare, with no built floor, piece or soil on it;
- a glowcap is on the same floor within two tiles;
- no torch, lamp, lantern or fire is within four tiles: they like the dark;
- a one-in-five chance for each such tile, and at most four new in a morning.

A spread glowcap stands on the seat it grew on, saved with the world and picked like the rest. They do not spread onto the surface.

## Looks and sound of it

- Models for the glowcap (a small cluster) and its two foods, and a glow in the cave's light.
- Crystal clusters and glowcaps show on the minimap and map as nothing: they are for finding.

## Not in this build

- Creatures that live in caves (bats, cave fish), stalactites and drips, water in caves.
- Vines and moss on cliff lips (phase 4).
- Plants spreading by themselves on ledges and the surface, or growing in dug caves other than glowcaps.

## Testing

- Ledge generation: a slab top with sky over it and level neighbours gets plants from the biome's table; a thin one, one under another slab, and one over water get none; trees only on a fully level top; deterministic for a seed.
- Natural objects on a seat: read, gathered, regrown; blocking by size; saved and loaded; a tile with a stored override.
- Caves: the cave table under rock within four of the roof, not under a high arch; the old arch rule still holds; seeds give the same cave every time.
- Glowcap: picked, regrown after six days, eaten, roasted, its light counted for crops and for cave spawns, taking it removes the light.
- Spread: the conditions (floor, neighbour, no human light, chance, the daily limit, within range), saved, and never onto built floors or soil.
- The drawing: ledge plants and glowcaps appear on their floors in the running game, and glow.
