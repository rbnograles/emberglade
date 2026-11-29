# Seeing Underground Design (3D ground phase 2, build 2)

## Intent

Make tunnels and caves a place to be in, not a hole seen from above. Today the character underground is seen from the sky through a small dithered circle in the land. In this build the camera comes down into the tunnel and follows close behind the character, the dark is dim but workable, torches can be placed, and settlement ground can be mined like any other.

Phase 2 scope: `2026-11-28-3d-ground-phase-2-scope.md`. The mining build this follows: `2026-11-28-mine-and-place-design.md`.

## Decisions already made

- Underground the camera sits close behind the character, inside the tunnel, and is turned with the mouse to look around. (An earlier draft cut the land away from above instead; that is dropped.)
- Dim underground, not dark: always readable, and a torch helps.
- A torch can be placed on the ground or on a wall.
- Castle and village ground can both be mined and built on.

## Goals

- Under a close roof the camera moves into the space the character is in and follows behind their shoulder.
- The player can look along the tunnel, up at the roof and down at the floor, and mine or place what they point at.
- The camera never passes through rock: it closes in when a wall is behind the character.
- Stepping in and out changes the camera smoothly.
- Underground is dimmer the farther it is from open sky; a held torch gives full light there at any hour.
- Torches can be placed on floors and walls, on the surface and in tunnels and caves, picked up again, and are saved.
- Settlement ground is mined and laid on like any other ground.

## Non-goals (this build)

- A first-person view.
- Cast shadows underground, or light that is blocked by walls.
- Other building pieces inside tunnels; creatures entering tunnels.
- Hiding tunnels and caves the player has not explored.
- Changes to the camera or the see-through circle above ground, other than keeping the camera out of rock.

## The underground camera

**When it applies.** The character is *roofed* when their tile has rock overhead within `ROOF_REACH = 6` tiles of their head: `ceilingAbove(tile, feet) - (feet + PLAYER_HEIGHT) <= ROOF_REACH`. Under a higher roof (a tall sea arch, a high overhang) the camera stays as it is above ground. Riding the dev plane never changes it.

**Where it sits.** It looks at a point at the character's head (`feet + 1.3`) and sits behind it at a distance of `CLOSE_DIST = 3.2` tiles, along the direction the view is turned. The mouse wheel moves it between `1.6` and `5` while underground.

**Turning.** The same controls as today (right-drag, `Q` / `E`, the touch turn buttons, the gamepad stick) turn and tilt it. Underground the tilt may go from looking steeply down (`1.2` radians above level) to looking up (`-0.5`), so the roof can be seen and mined. On leaving, the tilt returns to the range allowed above ground.

**Staying out of rock.** Each frame the line from the look-at point back to where the camera wants to be is walked in steps of a quarter tile; the camera stops a quarter tile short of the first point that is inside rock (ground, the rock around a hollow, or a slab). It is never closer than `0.4`.

**The character.** Within `1.2` tiles of the camera the character's model fades out, so it does not fill the screen when the camera is pressed against it.

**Changing over.** A blend eases between the above-ground camera and the underground one over 0.5 seconds as the character becomes roofed or stops being so. The see-through circle is off while the blend is above a half.

**Pointing.** The cursor works as it does now: it picks what is under it from the camera. Close up, that is the wall, roof or floor in front of the character.

## Light

- `gloom`: 0 in the open, rising to 1 four tiles or more from open sky, measured at the character's tile and height. It eases over 0.4 seconds.
- Sunlight and sky light are scaled by `1 - 0.7 * gloom` (sun) and `1 - 0.55 * gloom` (sky), so the deepest tunnel keeps about a third of daylight. At night the same factors apply to moonlight.
- The fog colour is mixed toward dark stone (`0x2b2826`) by `gloom`, and underground the fog begins 6 tiles from the camera and is full at 26, so the far end of a long tunnel fades to dark.
- A held torch shines at its night strength whenever `gloom > 0.3`.
- Lamps, campfires and placed torches light their surroundings through the light pool that lamps and campfires use today.

## Placed torches

A torch is the first thing that can be placed inside a tunnel, so it does not use the storey system that building pieces use. Torches are their own small layer.

- Stored in `WorldState.torches`: `"x,z,y" -> { wall }` where `x, z` is the tile, `y` the height of the floor the torch is over, and `wall` is `null` for a standing torch or `0..3` for the side of the tile it hangs on (0 toward +x, 1 +z, 2 -x, 3 -z).
- Placing uses the block target the mining build made. With a torch in hand:
  - aiming at a **top** face: a standing torch on that floor, in the open block above it;
  - aiming at a **side** face: a hanging torch in the open block outside that face, on the wall the face belongs to, over the floor of that open block (the nearest floor within two tiles below; if there is none, at the aimed height);
  - aiming at an underside: refused.
- Refused: out of reach (the block reach rule); a torch already at that tile and floor; inside rock; on water. Messages: `Too far away: step closer`, `A torch is already there`, `It cannot stand on water`.
- Left click on a placed torch picks it up.
- A torch falls as an item when the block under a standing torch, or the block a hanging torch is fixed to, is mined, or when a block is laid where it is.
- Drawn with a small torch model with a flame: upright, or leaning out from its wall at head height. It is added to the light pool like a lamp.
- Saved in a new save field `torches`. Holding a torch still lights the way; right click now places one.

## Settlement ground

- `mineProblem` and `placeBlockProblem` no longer refuse settlement ground. Castles and villages are mined, tunnelled under and built up like anywhere else.
- What a settlement built comes down as items when the block it stands on is mined, by the rule the mining build already has (`unseat`); it does not grow back.
- Settlement ground is not always on the half-tile grid (castle slopes). A mined piece is still one tile tall from the aimed block's grid height; what is left of the tile's ground is whatever lies below that.
- Villagers and guards keep standing on the surface, as creatures do.

## Camera above ground

The camera's floor is the highest surface (ground or rock) under and around it, not the ground alone, so it stops sinking into cliffs, arches and stacks.

## Testing

Unit tests in `tests/caveview.test.js`:

- `roofed`: open ground, a tunnel, a high arch beyond `ROOF_REACH`, standing on a slab top, the bottom of a shaft open to the sky.
- `gloomAt` at 0, 1, 2 and 4 or more tiles from open sky.
- The camera's reach: free behind the character in a long tunnel, shortened by a wall behind, by a low roof when looking down from above, and never below the minimum.
- Torches: standing and hanging placement, each refusal, picking up, falling when their block is mined or covered, saving and loading.
- Settlement ground: a castle tile and a village tile can be mined and laid on; a settlement's own wall on a mined tile comes down as an item and stays gone after saving and loading.

In the running game: walk into a dug tunnel and a generated cave and look around, up and down; mine and place from the close camera; back the character against a wall; step in and out several times; place torches on the floor and on walls; check the dimming and the held torch by day; dig under a castle wall and in a village; outside, walk beside cliffs and under arches to check the camera; phone size.
