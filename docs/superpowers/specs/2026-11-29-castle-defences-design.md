# Castle defences: a raised wall-walk, tower weapons and archers

Requested 2026-11-29: "create towers with weapons on castle where the defense mechanism fires, add more
soldiers on the wall, so raise a walkable wall". Choices made with the user: ballistas and cannons, about
28 archers on the outer wall, and archers on the inner keep's wall too.

## What exists today

- The outer ward (`outerWard` in `src/world/structures.js`) has a curtain wall at ring `WALL` (45) that is
  one storey of wall with a battlement on storey 1, and no walk behind it.
- Eight outer towers (`castleTowers`): four corners, the middle of the east and west walls, and a pair
  at the gate. Each is 5 by 5, storeys 0 to 3, stairs inside, a slate roof over storey 3.
- `Game.updateDefences` already looses homing bolts from every unbroken tower at creatures within 20
  tiles. Nothing is drawn at the tower; the bolt appears out of the roof.
- A castle has three guards (`villagersOf`), all on the ground of the inner citadel.

## Design

### 1. The raised outer wall
- Ring 45: wall on storeys 0 and 1, battlement on storey 2. Over the gate arch, wall on storey 1.
- Rings 44 and 43: a stone walk on storey 2, hung from the wall and open beneath like the inner castle's
  walk. The walk bridges the gate passage. (Piers under it were tried and dropped: they broke up the
  only flat, empty 9 by 9 ground near the seed-1 start, which `tests/mounts.test.js` looks for.)
- No walk or wall piece is laid on a cell where the inner citadel already put something (a citadel
  pushed close to the outer wall by its court offset keeps its own pieces).
- Each tower gets an open door on storey 2 wherever the walk meets it, facing an interior floor tile
  (never the stairwell), so the walk runs from tower to tower. Climbing any tower's stairs reaches it.

### 2. Tower weapons
- Storey 3 of each outer tower becomes an open fighting top: battlements round the edge, a floor
  inside, no roof. A mount stands in the middle (`ballista_mount` or `cannon_mount`: solid, cannot be
  broken, named for the hover tip). The lamp moves to a corner.
- Corner and side towers carry a ballista; the two gate towers carry cannons. `castleTowers` reports
  the kind.
- `Game.defences`: one record per tower of each castle near the player (`x, z, y, kind, yaw, pitch,
  shot, target`), refreshed on the quarter-second scan. A weapon turns toward its target at a set rate
  and only fires once it is nearly on aim; with nothing to shoot it turns back to face outward.
- Ballista: range 20, reload 1.5 s, the existing bolt (5 damage). Cannon: range 26, reload 4 s, a slower
  ball that flies in an arc, hits its target for 7 and every other creature within 2.5 tiles for 3.
  Great creatures take a fifth, as now. A tower a disaster has broken stays silent.
- Projectiles share `Game.bolts`, each with `kind` (`bolt`, `ball`, `arrow`), `hit`, `speed` and, for a ball,
  `splash` and an arc height.
- Drawing (`src/render/defences.js`): the turning weapon on each mount. The ballista's arms snap forward
  and its loaded bolt vanishes when it looses, then it reloads. The cannon's barrel kicks back with a
  smoke puff and a boom. Arrows and cannon balls in flight are drawn there too; the existing bolt
  drawing stays in `characters.js`.

### 3. Archers on the walls
- `castleWallPosts(st)`: 28 posts on the outer walk (8 on the north wall, 3 and 3 on each half of the
  east and west walls, 4 and 4 either side of the gate) and 4 on the inner wall-walk, one per side. None
  stands in the gatehouse over the gate, which `grandGate` (a parallel session's work) owns. A post
  whose tile has no walk floor (a citadel in the way) is dropped.
- They join the castle's people in `villagersOf` as guards with `archer: true`, `level: 2` and their post.
  Guards trade as before. Names come from a longer list so a castle never runs out of names.
- An archer shoots the nearest creature within 18 tiles of it (2 damage, a fifth to a great creature),
  drawing the bow while the reload runs. Otherwise it paces a few tiles of its stretch and, while
  standing, looks out over the battlements. It never leaves the walk.
- Drawn on storey 2 holding a longbow with the aiming pose. Figures more than 110 tiles away are
  hidden, so 32 extra figures cost little when the castle is far.
- Talking and trading work at the archer's own height.

## Testing
- Plan: the wall is two storeys plus a battlement; the walk floor is on rings 44 and 43; storey-2 doors
  join walk and towers; the tower tops carry mounts and battlements and have no roof.
- Walking: from the yard, up a tower's stairs, out the door and along the walk on storey 2.
- Defences: weapons report their kinds; a ballista turns to aim before it shoots; a cannon ball hurts
  creatures near its target; a broken tower stays silent; the existing tower test still passes.
- Archers: a castle posts 32 archers on storey 2; they kill a creature outside the wall and give the
  player no experience; after a long time pacing they are still on the walk.
- The gate approach test and the inner-wall climb test keep passing.
