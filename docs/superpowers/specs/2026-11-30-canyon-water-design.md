# Canyon Water Design (3D ground phase 3)

## Intent

Water joins the ground's third dimension. Streams run along the canyon floors and widen into deep pools, waterfalls drop where the water steps down, and the sea's shallows read as bands of depth.

Phase 3 of `2026-11-28-3d-ground-design.md`: "canyon rivers, waterfalls, banded shallows".

## Decisions already made

- All three in this build: shallows, rivers, waterfalls.
- Rivers are shallow streams you can wade, drinkable, widening into deep pools you must swim and where a boat fits.
- A waterfall carries you over the edge, unhurt, and cannot be climbed. Rivers stay where the world put them: nothing you mine or lay changes them.

## What is there today

- One water height for the whole world: `WATER_Y = -0.3`, written into about 40 places in the rules, the camera and the drawing. Every water tile's surface (`h`) equals it.
- Water is the sea (a bed that steps down in half-tile bands to trenches) and small fresh ponds (always wadeable). There are no rivers and no flowing water, and the water mesh is flat top quads only.
- Canyon floors are ordinary lowland, 0 to 2.5 high, at the zero contour of a noise field. They run for hundreds of tiles, a median 13 wide, and carry only a few scattered ponds.
- The sea's bands exist in the data, but are drawn as a smooth blend.

## Step 1: water at its own height

A water tile already has its own surface in the data: `h`, with the bed below it. The rules now read it.

- `waterTop(tile)` is `tile.h` for a water tile, and `WATER_Y` elsewhere. Wherever the rules ask where the water is at a spot (swimming and wading, floating, the breath, the underwater look, the camera's floor, boats and submarines, rain splashes, the arrow sinking, the fish), they ask this of the tile there.
- Depth is surface minus bed: `deepAt` is `t.h - t.bed > SWIM_DEPTH`.
- Sea tiles have `h = WATER_Y`, so nothing in the sea changes.

## Step 2: banded shallows

- The sea's bed and water are drawn in five bands of depth, with the colour changing at each band's edge instead of blending: pale turquoise to 0.5, turquoise to 1, blue to 2, deeper blue to 4, deep beyond. The bed takes the matching tones, from sand outward.
- A lighter line marks the edge between wading and swimming.
- The island aprons' shallows use the same bands.
- The coast's bed bands in the generator stay as they are; the objects of the seabed keep their depth tables.
- The maps use the same five bands.

## Step 3: canyon rivers

Within a mesa, a canyon floor can carry a river. Everything is derived from the same noise as the canyon, so a river follows the canyon's own line.

- **Stream:** the middle of the floor band, about 45% of its width (3 to 6 tiles). Fresh water, 0.6 deep, so it is waded and drunk from; the flask and can fill there.
- **Pool:** where a slower noise says so, the river widens to 80% of the band and the bed drops to 1.6 under the surface, so it is swum, and a boat fits.
- **Surface:** terraced. A slow noise gives each stretch of river one of a few levels, 1 apart (0.2, 1.2, 2.2). The water is level within a stretch.
- **Drops:** where two river tiles of different levels meet, the higher falls into the lower: a waterfall. The tiles on the low side within three of a drop become a plunge pool.
- **Banks:** terrain within the floor band is raised to at least a third of a tile above the river beside it, so water never stands above dry ground. It rises in one-tile steps with the river.
- **Routes** (the paths up to a mesa) never go under water: where one meets a river, the water gives way to a dry ford.
- Pillars and bridges avoid river tiles; the bridges cross high above them.
- **Old saves:** no new generation version. Tiles the player has changed (built on, floored, dug, laid) stay dry; a player, bed or spawn found on a tile that is now water is moved to the nearest dry ground by the existing relocation.
- Rivers are fresh water: no seabed life, no sea creatures. Land creatures and animals treat them as they do ponds, a wall; the dry fords are the crossings.

## Step 4: waterfalls

- **Drawing:** a vertical sheet of water between a river tile and its lower neighbour: white-blue, streaked, falling, with foam where it lands and a mist of splashes at the foot. It is part of the water mesh and the water shader, with its own flow.
- **Riding down:** water at the lip of a drop carries the player toward the lower tile at a steady pace, and over into the pool. The fall does not hurt: it is never more than two tiles.
- **No climbing up:** a body in water cannot enter a water tile whose surface is a tile higher than its own, from the pool into the stream above.
- **Boats:** keep to one level. A boat cannot cross a drop in either direction.
- **Creatures:** nothing changes: water is a wall to them.
- The water stays out of the rest of the rules: arrows sink at the surface of the tile they fall on; rain splashes land at it.

## Mining and placing near water

- Mining beside a water tile is refused below the neighbour's surface ("Water would pour in"), not below sea level.
- Laying blocks, building, tilling and torches stay refused on water tiles, as on the sea.
- A river is not changed by anything the player does.

## Maps

Rivers appear on the world map and minimap in the fresh-water blue. The sea on the maps uses the same five bands as the sea itself. (A mark for each waterfall is not drawn: the maps work from one tile at a time.)

## Not in this build

- Flowing water that can be dammed, diverted or dug into.
- Fish and fishing in rivers.
- Rivers outside canyon floors, lakes on plateaus, and underground water.
- Sound for waterfalls.
- Swimming up a waterfall, or boats that carry over one.

## Testing

- `waterTop` and the depth rules on sea and river tiles; the sea unchanged.
- The five bands for sea tiles and the aprons.
- Rivers: where they run (inside canyon floor bands), width, depth, fresh, drinkable; pools; levels and the 1-tile steps; banks never lower than the water beside them; routes dry; pillars and bridges clear; determinism for a seed; old saves keep their changed tiles dry.
- Waterfalls: found only where levels meet; the pool below; the player carried over and unhurt; cannot climb up; a boat cannot cross.
- Mining: refused beside a river below its surface and allowed above; placing refused on river water.
- The existing sea, swimming, diving, boat and submarine tests keep passing.
- A check in the running game: wade a stream, swim a pool, ride a fall, see the bands and the fall.
