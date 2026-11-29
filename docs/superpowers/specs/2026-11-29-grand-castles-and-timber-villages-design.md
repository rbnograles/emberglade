# Grand Castles and Timber Villages Design

## Intent

Castles and villages were built at the player's own scale: castle walls two storeys high, towers four, villages of four five-by-five huts. The user asked for them to be reshaped after great castles and timber villages (references: big stone castles with clusters of round towers under tall cone spires, a tall gatehouse, a keep; villages of timber-framed houses with steep gable roofs round a square), and scaled so that "the castle entrance is 15 tiles in height".

## Scale

A storey is 1.5 tiles, the player's height. "Fifteen tiles" is read as fifteen units, ten storeys: the outer gatehouse's teeth stand on storey 10. Everything else is scaled from that (all in `structures.js`):

| Part | Storeys |
| --- | --- |
| Outer curtain wall | 6 of wall, teeth on the 7th, wall-walk behind |
| Outer round towers (radius 3) | 11, spire on top |
| Gatehouse | arch 4 high (5 in the middle), teeth on storey 10 |
| Gate towers (radius 3) | 13 |
| Citadel wall | 7, teeth on the 8th |
| Citadel towers (radius 2) | 12 |
| Keep (13 by 9) | 9 under a hip roof, a turret at each corner |
| Great tower (radius 2) | 17, rising from the keep's middle; the lookout is at its top |

`TOP_LEVEL` went from 5 to 18 to hold the great tower. Players can build that high too.

## What stayed

The castle's site, its cliff and raised court, the stair up the cliff face, the outer ward plots, the hoard at (0, -8), the barracks chest at (-6, 7) on storey 1, and guard and villager spots on open ground. A castle whose outer ward is pushed hard against its citadel lays the ward's wall and towers clear of the citadel's court (`wardSheet`); in the rarest offsets that cuts the outer gate short, as the old layout overlapped there too.

## New pieces

- Round-tower spires in three widths (radius 1, 2, 3) and three colours (slate, red tile, verdigris). Wider ones have an oak band at the eave.
- Roof courses in three materials (slate keeps its `castle_` ids; clay tile and shingle are new) and six tiers, so a roof spans eleven tiles. Recipes take stone, brick or wood floors.
- A timber-framed wall: plaster between oak posts and beams.

## Villages

Radius 19 (the most a square of the settlement grid allows). A paved square with the hearth, a covered well and two market stalls; streets crossing it; in each quarter two timber houses (stone or brick storey at the street, timber storeys above, flower boxes under the upper windows, eaves overhanging the long sides), a garden, and one of a round tower, a field or an orchard. Three styles: stone and timber under shingle, stone and plank under slate, brick and timber under clay.

## Keeping it light to draw

A castle at this scale is about five thousand wall blocks. Measured in the Browser pane, the first build ran near 1 fps by the castle. What was done:

- `mergeModels` leaves out faces nobody can see: the sides of a wall, parapet or floor that a neighbour covers (`sides`, worked out by the chunk builder from what stands beside it, allowing for ground height), the top of a piece with a floor or wall on it (`coverTop`), and coincident faces between roof pieces (`cull`, matched by plane, centre and size).
- Roof courses have four steps to the tile instead of eight; battlements and arrow loops are cut on a wall's grid; spires are solid; arrow loops come every third storey.
- Chunk loading stops for the frame once a chunk has taken 12 ms.

Result in the Browser pane at the normal camera: 14 and 24 fps by the castle in two runs, against 17 in open country, so about the same; the whole castle seen from far above is still slow (2-4 fps), but the game camera never sees that much. The worst citadel chunk builds in about 60 ms, which shows as one long frame when it first loads or is edited.
