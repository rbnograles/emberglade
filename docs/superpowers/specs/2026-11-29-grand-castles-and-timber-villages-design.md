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

## Merged with the castle defences, the great gate and the garrison

While this was built, main gained castle defences, a great gate, and a garrison with a king. They are kept and fitted to the new scale:

- The six ballista towers (corners and the middle of the east and west walls) and the two cannon towers at the gate are round towers with open, battlemented tops; their weapons stand on storey 10 and 12. The tower in the middle of the north wall is gone, as on main. Spires stay on the citadel, the keep's turrets, the great tower and the gate's turret.
- The great gate's dressed arch, banded columns, ribbed vault and portcullis spring from storey 3 of the fifteen-tile gatehouse; the crest and banners hang under its teeth on storey 9, and the rose-window turret stands on its roof.
- Archers keep watch on the outer walk (storey 6) and the citadel's (storey 7), placed clear of the round towers. The walk's tower doors stand open.
- The garrison's posts moved off walls: knights inside the citadel gate, the king in the keep's hall before the great tower's door with the elite at the keep's door, gate soldiers on the ward side of the outer gate. The guild board and guild master are in the citadel's smithy.
- A shot at a wanted player clears the parapet measured across the ground (3.6 tiles), so a weapon high on a round tower does not hit its own wall.

## More castles, fuller villages, better landmarks (2026-11-30)

- **Three keeps**, chosen per castle from the seed (`castleDesign`): the *palace* (hip-roofed keep, corner turrets, great tower to storey 16), the *donjon* (a square keep twelve storeys high with a fighting roof, arrow loops low and windows high, corner turrets, a square watch tower to storey 15), and the *hall* (a gable-roofed nave with rose windows front and back between two towers to storey 14). Every keep keeps the hoard at (0, -8), the king's hall at (0, -4), and a chart table at its lookout (`castleLookout`).
- **Round or square towers** (about a third square): square towers carry pyramid roofs in the castle's roof material, square gate towers stand a tile further out so the gate's columns stay whole. With the four colour schemes, 24 kinds of castle.
- **Villages**: each has a stone chapel (rose window, pews, a round bell tower under a spire) and an inn (three storeys, its sign beside the door, tables outside); the other quarters get a round tower, a field, an orchard or a plank barn. Houses vary their upper walls (timber or plank), and most have an outside stone chimney or a porch roof over the door.
- **Landmarks**: the lighthouse is a round tower nine storeys high banded in stone and brick, with a glazed lamp room under a red cone; the ruin is a crumbling round tower with fallen stones round it; and a new landmark, the cottage, is a lone timber house with a chimney and porch in a fenced plot with a vegetable patch.

## Guild halls and highways (2026-11-30)

- **Guild hall**: every village has the Adventurers' Guild's hall on the north-east corner of its square (x 7..15, z -9..-3): three storeys, a banner either side of the door, the guild board out front at (9, -2), and a guild master at a desk inside at (11, -5), so village players get guild jobs and rank trials as in a castle. The Elder stays on the street.
- **Highways** (`src/world/roads.js`): each village links to its two nearest within 600 tiles whose way over is mostly dry (no more than 12% water) with no cliff to climb. A road runs from the end of one village's street to the other's in a gentle curve the seed bends, drawn three tiles wide with a lantern beside it every 28 tiles or so. (It was first found with a grid search round water; that made starting a new world take seconds, because picking a spawn point samples land far and wide and every sample set routes searching, so the search was dropped.) Village plans are drawn on first visit, like castles', so the highways can learn where villages are cheaply. Road tiles are cobbled (`floorAt`), kept clear of trees and rocks, and never laid on water, under rock or up a landform. Roads are drawn into 64-tile buckets the first time a tile near them is asked about. Creatures keep off built floors, so a road is safe going. A world saved before the highways gets none (`noRoads`), as its ground may already be built across.

## A town in every castle's ward (2026-11-30)

- The ward's plots (`wardPlots`) are a town: the plot nearest where the gate street turns is a market square (cobbles round a covered well, stalls under little roofs at its corners, lamps and flower boxes), the next an inn, the next a chapel with its bell tower; every fourth of the rest is a field and the others village-style houses, each different: narrow or broad, two or three storeys, timber or plank above, gable to the street or along it, most with a chimney or a porch.
- Seven townsfolk live there (`wardTownsfolk`, `st.town`): five about the square and one each at the inn and chapel doors, each with a trade of their own. They are not of the garrison, so a castle's quarrel with the player is not theirs. They come after everyone else in the castle's list, so no one's id moves. A castle now has more people than names, so the name list grew by 24.
