# Creatures Respect Height Design (3D ground phase 2, build 5)

## Intent

The ground has floors above and below the surface, and the player lives on them. Now everything that moves does too: a monster on the surface cannot bite someone in a tunnel under it, a cliff stops a walking creature, creatures can stand on ledges and fight in caves, spit stops at rock, and the rain stays out of caves.

Phase 2 scope: `2026-11-28-3d-ground-phase-2-scope.md`, section B, second part.

## Decisions already made

- All creature kinds in one build: enemies, great creatures and disasters; animals; villagers; ridden mounts.
- Dark caves spawn their own monsters, at any hour, until lit.
- A monster under rock survives the daylight that burns those in the open.

## What is wrong today

Every creature gets its height from the tile's surface (`ground(x, z)`), and every step, spawn and strike is judged by it.

- A monster on the surface over a tunnel hunts the player below, held off only by a 1.1 height gap.
- Nothing can stand on a ledge or in a cave, and a creature walks into rock freely.
- Spit and castle bolts fly through cliffs and cave roofs; only the player's arrows stop at rock.
- Disaster creatures ignore cliffs altogether, and strike at any height.
- Animals and villagers have no height at all; they are drawn at the surface.
- A ridden horse is tied to the surface and rides through rock overhead.
- The rain falls through every roof and cave.

## One rule for every body: the floor it stands on

A new pure function `floorFor(tile, y, { up, down, height })` in `src/world/floors.js` answers: which floor of this tile column can a body whose feet are at `y` step to? It picks the floor nearest `y` that is no more than `up` above or `down` below it and that has `height` of clear space over it, or returns none.

| Body | Up | Down | Height |
| --- | --- | --- | --- |
| Gloomling, brute, spitter, other walkers | 1.05 | 3.05 | 1.5 × its size, at most 6 |
| Great creatures and wanderers | 1.05 | 3.05 | the same, so a dragon cannot enter a tunnel |
| Animals | 0.55 | 0.55 | 1 |
| Villagers | 0.55 | 1.05 | 1.5 |
| Mounts and land vehicles | their `climb` (0.55 by default) | 1.05 | the lower of seat plus 1.5 and 2, so they pass under any arch |

A body moves to a tile only if `floorFor` finds a floor there; a cliff taller than its step is a wall, and a ledge it can climb is a ledge. A body never snaps: its height is the floor it last stood on, and the picture follows it.

## Every creature has a height

- Enemies keep `y` but it comes from `floorFor`, not `ground`.
- Animals and villagers get a `y` (animals saved with it; an old save starts them on the surface), and the drawing reads it.
- Mounts keep `y` from `floorFor`; the rider sits on it.
- Sea creatures are unchanged.

## Walls and doors made on a floor

`blocked` for a creature takes a height. Things built on a seat (walls, doors, fences, furniture) stop a creature at their height, as they stop the player. A monster hunting into your cave meets the door you built at its mouth. As today, monsters cannot open doors.

## Seeing and striking

- **Melee** needs the target within 1.1 of the striker's height and no rock between them (a straight line, sampled each 0.4).
- **Spit, arrows from creatures and the great creatures' volleys** stop at rock, at walls built on a seat, and at the ground.
- **Villager guards and castle bolts** strike only what they can see: no rock between, and within reach in height.
- **Disaster creatures** are giants: they step up a cliff of three and down one of six, they strike only what they can see within three of their own height, and they still smash walls, doors and furniture on their floor.
- **Hunting** needs the target within the hunting range in three dimensions, so a monster on the surface does not hunt a player 10 down.

## Paths

`findPath` stays a flat search over tiles, but its step callback now also gives the height reached, so a path rises up a ledge or drops down a step, and follows a tunnel. One floor per tile per search: two floors stacked on the same tile are not both usable in one path.

## Daylight and spawning

- A monster burns in daylight only with open sky over it: rock within about four tiles over its head shelters it.
- **Night spawns** are unchanged, but on a surface floor.
- **Dark caves spawn their own monsters at any hour.** Every few seconds, near an underground player, a gloomling (a brute from day 4) may appear on a floor of a cave or tunnel about 10 to 20 tiles off that is dark and unlit: no torch, lamp, lantern or fire within six tiles, and in a hollow or under rock. At most three at a time. Lighting the floor keeps new ones off; they still hunt the player in the dark.
- Campfires keep their ward, now only on the floor they stand on.

## Rain

Rain lands on the highest surface at each spot, including a built roof, instead of falling to the ground under everything. Streaks and splashes stop at it, so caves and the ground under an arch or a roof stay dry. The sound is muffled when the player is covered. `raining` stays the weather of the day.

## Mounts

A ridden horse climbs ledges within its step, stands on a slab top, and cannot go into rock. It is judged by the same rule as the player, with the headroom above.

## Not in this build

- Flying creatures (their wings are still for show).
- Keepers: they stay where they stand.
- Cave animals and cave plants.
- Villagers using doors or storeys.
- Creatures using two floors of one tile in the same path.

## Testing

- `floorFor`: each body's step up and down, headroom, hollows, slabs, water, a tile with several floors.
- Enemies: stand on the surface over a tunnel and do not bite someone under it; enter a tunnel mouth, fight in it, and stop at a door; stop at a cliff; stand on a ledge; the burn rule under rock; dark-cave spawn and its limits, light, cap and hour.
- Spit: stopped by a cliff, a cave roof, a wall on a seat; still stopped by a wall; still hits in the open.
- Disasters: step and strike rules.
- Animals and villagers: heights, steps, ledges, fences, pens, saves.
- Mounts: ledge, slab top, tunnel, rock overhead.
- Rain: covered spots dry, an open ledge wet, the splash height.
- Existing tests keep passing on flat ground.
- A check in the running game: a surface monster over a tunnel, one at the cave door, spit at a cliff, a horse up a ledge, rain at a cave mouth.
