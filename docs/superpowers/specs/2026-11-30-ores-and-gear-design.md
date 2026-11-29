# Ores, Tools and Armour Design (3D ground phase 2, build 3)

## Intent

Give mining something to mine for. Four new ores lie in the rock below the iron, and each makes a set of tools, a weapon and a suit of armour better than the last.

Phase 2 scope: `2026-11-28-3d-ground-phase-2-scope.md`, section F. Clothing enhancements and better vehicle parts are the next build.

## Decisions already made

- Four new ores: silver, gold, diamond and starmetal.
- Diamond gear sits above rimeglass and emberglass.
- This build covers ores, tools, weapons and armour only.

## The ores

| Ore | First found | Share of ore | Blows by hand | Mined as |
| --- | --- | --- | --- | --- |
| Silver | 12 tiles down | 12% | 9 | `silver_ore` |
| Gold | 16 | 6% | 10 | `gold_ore` |
| Diamond | 22 | 4% | 12 | `diamond` |
| Starmetal | 27 | 2% | 16 | `starmetal_ore` |

- Depth is measured as it is for the other ores: below the natural surface, or below the top of the rock a block is part of.
- How much of the rock is ore at a given depth does not change. The new ores take their share from the old ones, which become a little less common deep down: coal 26%, copper 22%, iron 20%, crystal 8% of the ore found where all are present.
- Any tool mines them; the right pickaxe is faster.

## Smelting and making

- At a campfire: `silver_ore` + coal gives a silver bar; `gold_ore` + coal a gold bar; `starmetal_ore` + two coal a starmetal bar. Diamonds are used as mined.
- At a workbench, in the shapes copper and iron gear already use: an axe, a pickaxe and a sword per tier, and a helmet, chestplate and boots per tier. Iron gains the three armour pieces it lacked.

## Tools and weapons

| Tier | Tool strength | Uses | Sword damage |
| --- | --- | --- | --- |
| Silver | 3 | 800 | 8 |
| Gold | 4 | 600 | 9 |
| Diamond | 5 | 2000 | 11 |
| Starmetal | 6 | 3500 | 13 |

For comparison: iron is 3 / 500 / 7; rimeglass and emberglass tools are 4 / 1200; the ember pike does 9.

## Armour

Defence per piece: iron 3, silver 3, gold 4, diamond 5, starmetal 6.

The share of a blow that armour stops was a tenth per point, capped at 60%, which a full copper suit (6 points) already reached. It is now:

- up to 6 points: a tenth per point, as before;
- beyond: `0.6 + 0.3 * (points - 6) / (points + 6)`.

That gives 66% for an iron or silver suit, 70% for gold, 73% for diamond and 75% for starmetal, and never reaches 90%.

## Looks

Tools, bars, ore lumps and armour use the existing shapes in each tier's colour: silver `0xdfe6ee`, gold `0xf2c94c`, diamond `0x7fe9f5`, starmetal `0x9a7cf0`. The diamond has a small gem model. Ore shows as flecks of its colour in the rock.

## Not in this build

Enhancements for clothing and armour; vehicle part upgrades; new shovel or hoe tiers; creatures dropping the new ores; new shapes for the new gear.

## Testing

`tests/gear.test.js`: each ore's first depth and their order of rarity; every new item and its recipe; tool strength and life against iron, rimeglass and emberglass; blows needed on stone and starmetal; the armour rule at each tier and through `Game.hurt`.
