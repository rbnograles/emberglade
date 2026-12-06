---
name: emberglade-armour
description: How Emberglade armour is designed, built and worn. Use when adding or changing any armour piece or set (crafted families, Guild rank sets, EX suits, creature drop sets, quest sets), armour icons, how the player or an NPC (guards, knights, kings, mercenaries, guild enforcers, wardens) wears armour, crowns, set auras or the size a full set gives.
---

# Emberglade armour

**Required writing skill.** Read [ASD-STE100](../asd-ste100/SKILL.md) when you use this skill. Apply its writing rules to your output.

Every armour piece in the game is a voxel sculpture, and the inventory icon is built from the very
parts the character wears, so the icon and the worn piece can never disagree. Keep that rule above all.

## The look (what the user signed off on)

- **Voxel only.** Sharp, flat-faced boxes with a thin dark outline along every corner edge
  (`EdgesGeometry(g, 30)` in `render/characters.js`). No smoothing, no `refine()`, no jitter, and no
  low-poly "angular plates": both were tried and rejected.
- **Two families of design, clearly apart:**
  - **Mecha** (`render/mecha-armour.js`): Guild rank sets (E to EX), the EX suits, the creature drop
    sets and the quest sets. White plate plus the set colour over dark joints, a Gundam touch: V-fin
    crest, closed face with lit eyes from rank S up, chest vents, backpack and thrusters, wings, a shield
    on the left forearm for the EX suits. The rank or `visualRank` adds parts as it rises.
  - **Crafted** (`render/crafted-armour.js`): the ten workbench families (woven, leather, fur, heat,
    copper, iron, silver, gold, diamond, starmetal) and everything NPCs wear. They look handmade:
    cloth, stitched leather, fur, crystal, medieval plate with rivets, straps and mail. Faces stay
    open, with no V-fins, thrusters or wings. The family tier adds trim, engraving, a plume, and gems.
  - Kings wear crafted **royal** plate (gold over crimson with an ermine collar) and a **crown** that
    sits on the hair instead of a helmet.
- A suit can have a **style** (`set.style`), which adds its own frame through `STYLES` in
  `mecha-armour.js`: aegis, eclipse, tempest, sol. Use a style for a set that needs its own
  silhouette, not just its own colours.

## Frames: one voxel frame per piece end

Every builder draws in the frame `WORN_FIT` (in `render/characters.js`) expects, so worn pieces line
up with no per-set fitting:

| end | slot | frame |
|---|---|---|
| helm | head | x/z 0..7, y 0..6 head; face toward +z; `side: 'open'` is the worn cut |
| cuirass | body | x 0..7, hips y 0..2, chest y 5..10, z 0..3 (front plate z 4); `'worn'` drops what reaches past the sides near the body |
| pauldrons | shoulders | pair, limb frame w 4, outer edge x = 0 (more outward is negative x); block y 3..6 |
| vambraces | arms | pair; elbow y 0..1, forearm y 2..6, hand y 7..13; worn upside down (`flip`), so high y is toward the hand |
| greaves | legs | `waist` skirt (frame 10 wide, y 8..11) plus `L`/`R` legs (x 0..3, y 0..9) |
| sabatons | feet | pair; sole y 0, foot z -1..8, ankle y 3..7 |

Use `frame(v, ox, flip, w)` to draw mirrored halves and pairs, and `pairOf(pairs, side)` to draw one of
a pair alone. The `Vox` class has `set` and `box` only. `paint`, `cut` and `has` live on frames.

## Palette roles

- **Mecha** (`mechaPalette`): `P` plate (`D` shadow, `L` light), `T` trim, `G` glow, `W` white plate,
  `WD` white in shadow, `J` joints, `core` white light. A style may override `W`, `WD` and `J`, and add
  `S` (shins).
- **Crafted** (`craftedLook`): `P` main material, `D`/`L` its shades, `T` straps or cloth, `A` metal
  fittings or rivets, `F` fur, `G` gem light. `kind` is one of cloth, leather, fur, crystal, plate,
  royal. `tier` runs 0..7.

## Glow

A builder lists the voxels that shine in `v.glow` (keys `"x,y,z"`). These are the eyes of a closed helm,
a chest core, and gems. `wornArmourParts` builds them as a second model, and `characters.js` draws it
unlit and brighter than white, with a small additive halo per cluster. Keep the glow small. A big white
blob reads as a light bulb, not an eye.

## Wiring a new piece or set

1. **Data** (`game/armour.js`): add the set's pieces (6 ids, `RANK_PIECES` order) and items. Keep
   recipe patterns unique (`rankPiecePattern` and a unique `[plate, trim, crest]` trio). Add the set
   row in `game/sets.js` with an existing emblem from `ui/set-badges.js`.
2. **Models** (`render/armour-models.js`): map every piece id to `[set, r, end]` in `SET_PIECES`
   (mecha) or to a crafted look in `CRAFTED_PIECES`. `addArmourModels` then builds each icon from the
   worn parts (`iconVox`), so there is nothing else to draw.
3. **NPCs** wear looks by virtual id: `npcArmourIds(lookKey)` gives seven ids (`look:<key>:<end>`) to
   pass to `PlayerModel.setWornArmour`, after `setArmor`. Register new looks in `NPC_LOOKS`
   (`crafted-armour.js`). Guild enforcers wear their rank's real set; mercenaries wear their
   `ARMOR_THEMES` colours as a crafted look of their tier (`hunterArmourIds` in `characters.js`, which
   registers the look with `registerArmourLook`). A crown helm sets `v.crown`, so the hair stays.
4. **Size:** a full set grows its wearer: 5% to 20% by tier, and 2x for rank EX and the Velaris set
   (`setAura` in `characters.js`). The close camera follows the size (`bodySize` in `main.js`).

## Verify, every time

- In Node, build every piece once: `wornArmourParts(id)` and `addArmourModels(new Map())` must not
  throw.
- In the Browser pane, on a fresh `*.localhost` origin (never wipe save slots):
  - hide `#front` and `#menu`, then call `E.setPaused(false)`;
  - grab the renderer through `scene.onBeforeRender`;
  - on the dev server, `game.equipSet(id)` hands over missing pieces. Clear old set pieces from the
    pack first, or it may be full.
  - Render the player's root group in a temp scene with daylight lights: a front 3/4 view and a back
    view. Put the icons from `iconURL(id)` beside them, then remove the overlay.
- Run vitest from PowerShell at `D:\`. Two failures in `tests/sets.test.js` were already there before
  this work: the catalogue count and the badge of `tier_uncommon`.
- The working tree is shared with other sessions. Make surgical edits, keep each file's line endings
  (some are CRLF), and never stage early.
