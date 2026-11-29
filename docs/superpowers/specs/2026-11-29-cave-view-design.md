# Seeing Underground Design (3D ground phase 2, build 2)

## Intent

Make tunnels and caves readable. Today the character underground is seen through a small dithered circle in the land above. In this build the land above the character's head lifts away, the dark is dim but workable, and torches can be placed to light it.

Phase 2 scope: `2026-11-28-3d-ground-phase-2-scope.md`. The mining build this follows: `2026-11-28-mine-and-place-design.md`.

## Decisions already made

- Lift the lid: under rock, everything above head height is cut away across the whole screen. No fog of war: every tunnel and cave at that level is shown.
- Dim underground, not dark: always readable, and a torch helps.
- A torch can be placed on the ground or on a wall.

## Goals

- Under a close roof, the level the character is on is shown as a cutaway.
- Solid rock at the cut is drawn as flat dark stone, never as a hole.
- Underground is dimmer the farther it is from open sky, and a held torch gives full light there at any hour.
- Torches can be placed on floors and walls, on the surface and in tunnels and caves, picked up again, and are saved.
- The cursor points at what is shown, not at what was cut away.
- Outside, the camera no longer sinks into cliffs, arches and stacks.

## Non-goals (this build)

- Hiding tunnels and caves the player has not explored.
- Cast shadows underground, or light that is blocked by walls.
- Other building pieces inside tunnels; creatures entering tunnels.
- Changes to the see-through circle used outdoors.

## The lid

**When it lifts.** The character is *roofed* when their tile has rock overhead within `LID_REACH = 6` tiles of their head: `ceilingAbove(tile, feet) - (feet + PLAYER_HEIGHT) <= LID_REACH`. Under a higher roof (a tall sea arch, a high overhang) nothing changes and the outdoor see-through circle is used as today. Riding the dev plane never lifts it.

**Where it cuts.** At `lid = floor(feet * 2) / 2 + PLAYER_HEIGHT + 0.5`: half a tile above the head, on the block grid, so it steps with the level the character stands on and does not wobble while they jump.

**What is cut.** Every pixel of ground, objects, built storeys and roofs whose world height is above the lid is not drawn. Creatures, animals, villagers and vehicles standing on ground above the lid are hidden.

**Caps.** For each tile near the character whose rock is solid at the lid height, a flat square is drawn at the lid, in dark stone (`0x2b2826`), a little lighter (`0x3a3632`) on tiles next to open space so that tunnel walls have an edge. Caps are one mesh covering the loaded chunks, rebuilt when the lid height changes, when the character crosses into another chunk, or when ground in view changes.

**Fading.** A lid amount eases from 0 to 1 over 0.25 seconds on entering and back on leaving. While it is between, cut pixels are dithered by that amount (the same pattern the see-through circle uses), and caps fade with it. The outdoor see-through circle is off while the amount is above 0.

**Pointing.** While the lid is lifted, cursor hits above the lid are skipped.

## Light

- `gloom`: 0 in the open, rising to 1 four tiles or more from open sky, measured at the character's tile as the mesher's `cover` already measures it. It eases over 0.4 seconds.
- Sunlight and sky light are scaled by `1 - 0.7 * gloom` (sun) and `1 - 0.55 * gloom` (sky), so the deepest tunnel keeps about a third of daylight. At night the same factors apply to moonlight.
- The fog colour is mixed toward dark stone by `gloom`, so the far end of a long tunnel fades to dark, not to sky.
- A held torch shines at its night strength whenever `gloom > 0.3`.
- Lamps, campfires and placed torches light their surroundings through the light pool that lamps and campfires use today.

## Placed torches

A torch is the first thing that can be placed inside a tunnel, so it does not use the storey system that building pieces use. Torches are their own small layer.

- Stored in `WorldState.torches`: `"x,z,y" -> { wall }` where `x, z` is the tile, `y` the height of the floor the torch is over, and `wall` is `null` for a standing torch or `0..3` for the side of the tile it hangs on (0 toward +x, 1 +z, 2 -x, 3 -z).
- Placing uses the block target the mining build made. With a torch in hand:
  - aiming at a **top** face: a standing torch on that floor, in the open block above it;
  - aiming at a **side** face: a hanging torch in the open block outside that face, on the wall the face belongs to, at head height above the floor of that open block (or at the aimed height if there is no floor within two tiles below);
  - aiming at an underside: refused.
- Refused: out of reach (the block reach rule); a torch already in that tile at that floor; inside rock; on water; on a settlement's ground. Messages: `Too far away: step closer`, `A torch is already there`, `It cannot stand on water`, `This ground belongs to the settlement`.
- Left click on a placed torch (the cursor's tile and floor match) picks it up.
- A torch falls as an item when the block under a standing torch, or the block a hanging torch is fixed to, is mined, or when a block is laid where it is.
- Drawn with a small torch model with a flame: upright, or leaning out from its wall. It is added to the light pool like a lamp, with a warm colour.
- Saved in a new save field `torches`. The existing "hold it to light your way" use of the torch is unchanged; right click now places one.

## Camera

Outside, the camera's floor is the highest surface (ground or rock) under and around it, not the ground alone. While the lid is lifted the floor is the lid plus one tile.

## Testing

Unit tests in `tests/caveview.test.js`:

- `roofed` and the lid height: open ground, a tunnel, a high arch beyond `LID_REACH`, standing on a slab top, a shaft open to the sky.
- Caps: which tiles of a hand-made chunk get one at a given height, and which are lighter.
- `gloom` at 0, 1, 2 and 4 or more tiles from open sky.
- Torches: standing and hanging placement, each refusal, picking up, falling when their block is mined or covered, saving and loading.

In the running game: walk into a dug tunnel and a generated cave; go down a shaft a level at a time; place torches on the floor and on walls; step back out; check the fade, the dimming and that pointing works under the lid; outside, fly and walk beside cliffs and under arches to check the camera.
