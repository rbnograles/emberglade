# Minecraft material sizes, structures, and craftables

This branch rebuilds Emberglade blocks, craftable families, and building geometry on a `16 x 16 x 16` pixel grid (`MC_PX = 1 / 16`).

## 1. Material grid and dynamics

- [src/world/materials.js](../src/world/materials.js) defines `MC_PX`, `MC_MATERIAL_CLASSES`, `MC_DIMENSIONS`, and `TERRAIN_MATERIAL_CLASS`.
- The helper functions `materialClassKey()` and `materialDimensionsOf()` return dimensions and material behavior for blocks, stairs, doors, trapdoors, bars, and lanterns.
- Doors measure `16 x 24 x 3` px, trapdoors measure `16 x 16 x 3` px, bars measure `16 x 24 x 2` px, and lanterns measure `6 x 9 x 6` px.
- [src/world/worldstate.js](../src/world/worldstate.js) updates `coveredAt()` so transparent slabs transmit sky light while opaque stone slabs still shade crops.
- [src/game/game.js](../src/game/game.js) replaces natural tall grass, sticks, and pebbles automatically when the player sets a block or wall.

## 2. Stairs, textures, and the autumn house

- [src/render/homestead.js](../src/render/homestead.js) builds 2-step L-shaped `stairModel` geometry across stair variants instead of flat wedges.
- [src/render/chunks.js](../src/render/chunks.js), [src/render/models.js](../src/render/models.js), and [src/render/fieldmodels.js](../src/render/fieldmodels.js) render `16 px` procedural textures on blocks, terrain surfaces, and crafted items.
- [src/world/quest-houses.js](../src/world/quest-houses.js) rebuilds the autumn and camp house layouts using the updated wood, stair, trapdoor, door, and lantern pieces.
- [tests/quest-houses.test.js](../tests/quest-houses.test.js) checks ceiling soffits, 2-step L-shaped stair risers, open door leaf bounds, and house entry paths.

## 3. Unified wood, stone, and metal craftables

- [src/world/blocks.js](../src/world/blocks.js) expands `BUILDING_BLOCKS` for `6` woods, `6` stones, metal storage blocks, and cut metal blocks with half slabs.
- Wood families (`WOOD_FAMILIES`) cover `oak`, `spruce`, `birch`, `blossom`, `acacia`, and `dark_oak`.
- Stone families (`STONE_FAMILIES`) cover `stone`, `cobblestone`, `stone_bricks`, `deepslate`, `brick_block`, and `sandstone`.
- Metal families (`METAL_FAMILIES`) cover `copper`, `iron`, `silver`, and `gold`, alongside `diamond_block`.
- [src/world/house-pieces.js](../src/world/house-pieces.js) generates stairs, walls, doors, trapdoors, fences, gates, metal bars, `gold_lantern`, and `silver_lantern` in `HOUSE_BLOCKS`.
- [src/world/worldstate.js](../src/world/worldstate.js) registers `gold_lantern` and `silver_lantern` in `LIGHTS`.

## 4. Tools, recipes, and collision fixes

- [src/game/items.js](../src/game/items.js) adds `shovel` and `hoe` variants from wood up to starmetal, plus `wooden_axe`, `wooden_pickaxe`, and `wooden_sword`.
- [src/game/crafting.js](../src/game/crafting.js) adds reversible `9` bars to `1` block metal recipes and `WOOD_TAG_ITEMS` and `STONE_TAG_ITEMS` fallback matching in `matchRecipe()`.
- [src/world/objects.js](../src/world/objects.js) sets `solid` to `0` on generated door objects so `isSquareBlocker()` lets opened variant doors pass.
- [src/game/game.js](../src/game/game.js), [src/game/wildlife.js](../src/game/wildlife.js), [src/game/giants.js](../src/game/giants.js), [src/render/distant.js](../src/render/distant.js), and [src/render/piece-outline.js](../src/render/piece-outline.js) handle all generated door, gate, fence, and block variants.

## 5. Verification checks

All checks ran after the final code edit in `src/world/objects.js`:

- `npm run build`: Passed (`339` modules built in `2.06s`).
- `tests/minecraft-materials.test.js`: `11/11` tests passed.
- `tests/quest-houses.test.js`: `7/7` tests passed.
- `tests/ores.test.js`: `17/17` tests passed.
- `tests/house-types.test.js`: `6/6` tests passed.
- `tests/building-blocks.test.js`: `2/2` tests passed.
- `tests/models.test.js`: `3/3` tests passed.
- `tests/house-kit.test.js`: `6/6` tests passed.
- `tests/homestead.test.js` (filtered): `2/2` tests passed, with `70` tests skipped by filter.
- `tests/blocks.test.js`: `78/78` tests passed.
- `tests/game.test.js`: `57/58` tests passed. Line `963` failed because untouched `cubeLevel(-0.2)` returns `0` for frozen sea ice.
