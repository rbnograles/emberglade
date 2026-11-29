# Dressing and Distance Design (3D ground phase 4)

## Intent

The rugged country and its coast get their finishing: moss and vines on the cliffs (that can be climbed), landmarks to steer by (lighthouses, ruined towers, piers), and a view long enough to see them from far off.

Phase 4 of `2026-11-28-3d-ground-design.md`: "vines and moss over cliff lips, landmark towers and piers, a longer view".

## Decisions already made

- Vines are climbable; moss goes with them.
- Lighthouses, ruined towers and piers.
- The longer view is a far terrain layer beyond the built chunks, not a bigger chunk radius.

## What is there today

- Cliffs are one quad from foot to lip, shaded in layered rock by the terrain shader. Nothing grows on them.
- There is no climbing: cliffs are climbed by the generated routes, or glided.
- There are villages and castles, and no other structure. The word "pier" is a build piece, a pillar.
- The view is seven by seven chunks (48 to 64 tiles) behind fog that closes in at 40 to 66 tiles from the camera, with a far plane of 300. Land beyond is not drawn.

## Moss and vines

**Moss** is a tint, with no new geometry. The terrain mesh gets one more value per vertex of a cliff face: the height of its lip. The terrain shader greens the rock from the lip down, in blotches (the same grain it already uses), further down on some faces than on others. Only the cliffs of the rugged country (stacks, plateaus, mesas) get it; mountains and banks do not.

**Vines** hang from a lip down a cliff face.

- A pure function of the seed says whether a face has one: a face of rugged-country rock at least 3 tiles high, about one face in six, for faces from 3 to 16 tiles high. A vine hangs the whole height of its face, from the lip to the foot, so it can be climbed from the ground. It is not saved. It is the same function for the drawing and the climbing.
- They are drawn as chunky voxel strips against the wall, merged into the chunk's object mesh.
- A tile you have changed (dug, laid, built on) or whose neighbour has been dug loses its vines.

**Climbing.**

- Where a vine hangs, moving into the cliff face begins a climb: you go up slowly (1.6 tiles a second) with no gravity, and the camera and body follow. Letting go (moving away, jumping, or running out of stamina) drops you.
- A climb costs stamina, as swimming does. It is slower than the routes up, so the routes remain the way for a heavy pack.
- At the lip you step onto the top.
- Creatures do not climb. A vine is not a path for them.
- The prompt reads "Climb" while the vine is under your hand.

## Landmarks

Standalone structures planned from the seed, in their own grid, separate from the villages and castles: nothing that looks for the nearest settlement (disasters, quests, the chart table, villagers, the maps) sees them. They are drawn and used as built pieces are: floors, walls, stairs and objects on the ground, and its storeys.

- **Lighthouse.** On a coast or on top of an island: a stone tower of storeys with a stair inside, and a crystal lantern at the top that is lit at night, a light to steer a boat by. Nothing is kept in it.
- **Ruined tower.** On the top of a mesa or a plateau: a stone watchtower of up to three storeys with some of its walls and floors fallen, a stair inside, and a chest at the top with a treasure to open once (as the treasure chests elsewhere in the world).
- **Pier.** At a beach: a wooden strip with a rail and posts running out over the shallows, with a lantern at its end. A boat docks beside it, and you step from it onto the boards, since a pier is dry ground. It reads as a causeway on posts.

Where they go:

- One chance per large square, with a lighthouse or pier only where there is a coast and a tower only where there is a mesa or plateau top, found by trying places in the square.
- Never within 200 tiles of the start, nor in or beside a settlement, nor within 24 tiles of another landmark. The site must be level and dry enough for its footprint; the world levels the ground under it as it does for a castle.
- In a world saved before this build, a landmark is not placed where the player has changed any tile of its footprint, and a world saved after it is marked, as with the rivers. Nobody is moved.

## The longer view

A far terrain layer, a coarse mesh of the land beyond the built chunks.

- It is sampled from the generator every 8 tiles out to about 320 tiles from the player, with a square cut out where the real chunks stand so the two never overlap. It shows the height of the land, the colour of its biome (as the maps do), the sea in the five bands of depth, and a darker patch where a settlement or a landmark stands.
- It does not show trees, objects, edits, arches, rivers or storeys: those matter only close up.
- It is built a few rows each frame, so it never stalls a frame, and it is built again once the player has moved far enough (about 40 tiles).
- The fog is moved back to suit: the edge of the chunks is no longer hidden but meets the far layer, which fades into the haze. The camera's far plane, the sky dome and the sun and moon go out with it, so nothing is clipped. Flying and a thick haze (rain, night) still draw the fog in.
- A tall cliff or a lighthouse is seen whole from far off.

## Not in this build

- Trees and objects in the far layer, or buildings and storeys drawn there.
- A beam from the lighthouse, ladders, or climbing anywhere but vines.
- Piers that boats must dock at, and docking rules.
- Moss on mountains, on banks and on the cliffs the player has cut.
- More kinds of landmark.

## Testing

- Moss: the lip value on cliff faces, none on mountains or banks; the mesher's quad counts and rock values unchanged.
- Vines: the function is the same for the same seed and different for another; only on tall rugged-country faces; never on a changed tile; length within the face.
- Climbing: moving into a vine begins it; it rises at its speed with no gravity and costs stamina; at the lip you step on; stamina out or letting go drops you; a cliff with no vine is not climbed; creatures unaffected.
- Landmarks: deterministic; a lighthouse or pier only at a coast, a tower only on rugged top; level and dry; off the start and the settlements; the plans give floors, walls, stairs and objects; the settlement lookups ignore them; old-save protection.
- Far view: the layer's cells outside the cut-out and none inside; the colours by biome and by sea band; built in slices; rebuilt after a move; the fog and clip distances consistent.
- A check in the running game: climb a vine, see a lighthouse lit at night from far off, walk a pier, step into a ruined tower, see a mesa from across the plain.
