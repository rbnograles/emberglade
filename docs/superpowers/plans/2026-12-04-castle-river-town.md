# Castle and river town, part 1 (done 2026-12-04)

**Goal:** a castle city that reads like the featherfamous "Forever world" reel: a tall citadel on the high ground,
looking down on a packed river town with canals, bridges and many-coloured roofs.

**Reference:** https://www.instagram.com/p/DgUzRtJAg6O/ (see `emberglade-castles` rule 11, `emberglade-villages` rule 13).

## Scope of part 1

1. **Materials (code voxels, no downloads).**
   - Two roof materials in `ROOF_MATERIALS`: `copper` (weathered teal) and `terracotta` (orange). Their roof
     courses, items and recipes follow from the table; `homestead.js` gets their `ROOF_LOOK`.
   - `fieldstone_wall`: a low wall of mixed cobble and mossy stone, for quays and field edges.
   - `stone_rail`: a bridge parapet.
   - `paving`: a pale slab floor for quays and the wall walk.
2. **Canals.** Two canals cross the outer ward east to west, gently curving, 5 tiles of water between 1-tile
   paved quays. The ground under them is water (`castleWater` in `structures.js`, read by `Worldgen.build`).
   Where a street crosses, the canal stops under a paved bridge with parapets and lanterns.
3. **Packed town.** Each outer-ward house plot becomes two back-to-back rows of narrow townhouses (5 wide, 3–4
   storeys, gable to the street), each house rolling its own roof from slate, clay, shingle, copper and
   terracotta. Plots cut by a canal are left as open quay.
4. **A taller citadel.** Inner wall, inner towers, keep, turrets and great tower all rise, so the castle stands
   over the town. Wall walks are paved.
5. **Saves.** `SETTLEMENT_LAYOUT_VERSION` 3: older saves drop overlays on castle tiles the new plan covers.

## As built

- Canals sit at 68 and -72 tiles from the court (the first try, 44, ran into the market square). None in mountain castles, whose terraces would step the water.
- The great tower stops at 18, `TOP_LEVEL`. Keep 10, inner wall 9, inner towers 14.
- A plot a canal cuts keeps whichever row the canal misses.
- Roof recipes: copper adds a copper bar, terracotta a flower, so neither hides the slate or clay recipe.
- A castle plan takes about 0.1 to 0.2 s, once, when first reached.

## Later (part 2)

- Patchwork fields outside the outer wall, ringed by curving `fieldstone_wall`, with winding dirt roads.
- The mine under the castle: a timber door in the undercroft, an amethyst cavern and a timbered shaft.
- Chimney smoke, a harbour quarter with copper roofs.
- A distant silhouette, so a castle shows on the skyline past the ~60-tile draw distance.
- Quay lanterns did not glow in the night shot; check the fire-light pool.

## Verify

- `castle-gate`, `castle-defences`, `garrison`, `raids`, `guild`, `settled-memo`, `roads`, `homestead`,
  `world-story`, `house-types`.
- In game: the town from the citadel wall walk, the canal and bridge, a row of townhouses, and a night view.
