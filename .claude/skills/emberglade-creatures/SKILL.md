---
name: emberglade-creatures
description: How Emberglade creatures are sculpted, animated and wired into the game, to the standard set by the dragons (render/creature-rigs/country/dragon-rigs.js). Use when creating a new creature or monster, re-sculpting or "polishing" an existing one, making a creature more detailed or less generic, adding a colour or rank variant (a lord, king, elder or alpha of a family), adding wings, jaws or other moving parts, changing a creature's tier, level or arena, or reviewing how a creature looks in the bestiary (creatures.html).
---

# Emberglade creatures

Every creature is a voxel **rig**: a body plus moving parts, each a `Vox` sculpture that is refined
and meshed at load. The dragons (`src/render/creature-rigs/country/dragon-rigs.js`) are the bar. The user asked for them
"more like a polished dragon", signed off on the result, and wants every creature brought to that
level. A creature should read as a specific animal with anatomy, not a box with eyes. When in doubt,
open `dragon-rigs.js` and copy its approach.

## What made the dragons read as polished (do all of these)

1. **Sculpt at a higher resolution.** The dragon is about 65 voxels nose to tail at `size: 0.11`. The
   old one-builder beasts are about 12 at `size: 0.17`. Detail comes from more voxels per tile, not
   from more colours. To re-sculpt an old creature, scale its grid up 3 to 5 times and drop
   `rig.size` to match, so its height in the world stays about the same (measure it, see Verify).
2. **Build the mass from overlapping blobs, never one ellipsoid.** Use chest, barrel and hips
   (`blob` x3), each with its own seed. Run necks and tails through `tube()` along a curved polyline
   of `[x, y, r]` that tapers. An S-curve neck or a sagging tail does most of the work.
3. **Build the head from pieces.** Give it a skull and cheeks wider than the snout, and taper the
   snout in steps. Add a brow that overhangs the eyes in the dark colour, eyes set into the corners
   (two voxels each, front and side), nostrils, and teeth that show with the mouth shut. The jaw is
   its own part (`kind: 'jaw'`, `parent` = the head's part index), with the mouth colour on its top
   face so it shows when it opens.
4. **Draw thin features with `path()`.** Horns, antlers, spines, whiskers and fingers each step one
   axis at a time, so a diagonal is a solid line, never loose dots. Make them thicker at the root
   (two paths) and give them a tip colour on the last 1 or 2 voxels. Lone diagonal `set()`s read as
   noise, and were the first thing wrong with the first dragon render.
5. **Give the legs joints and feet.** Forelegs are straight. Hind legs have a thigh blob, then bend
   back at the hock like a cat's. Feet are wider than the leg, with toes and claws in their own
   colour, plus a spur at the heel. Pivot each leg at the hip or shoulder.
6. **Make the tail taper to a distinct tip.** Use a spade, club, fan, stinger or flukes, drawn flat
   and sharp. A blob at the end of a tail reads as a mistake; the first dragon had one.
7. **Run a ridge down the spine.** `ridge()` (in `dragon-rigs.js`) puts swept-back plates on the
   spine tops, taller over the shoulders and hips, each tipped in the accent colour.
   `spineTops()` finds the spine for you.
8. **Give the surface a pattern, not noise.** The colour is a function: `scales()` staggers rows of
   three tones, with every third scale darker. `paintBelly()` turns the lowest two voxels near the
   middle into pale banded plates. Fur, feathers, bark and stone each get their own pattern
   function in the same way: rows, bands, stripes or plates, stable by position.
9. **Give a rank its own silhouette, not just its own colour.** The Dragon Lord is the dragon
   builder with a palette flag (`crown`). It adds a crown band with five points per side, longer horns
   that curl, a cheek frill, a beard of spines, taller ridge plates, a barbed spade and glowing veins.
   A lord, king, elder or alpha needs extra parts on the outline that can be seen from game distance.

## Model space and the pipeline

- **Facing and symmetry.** A rig faces **+x**, its feet are at **y = 0**, and it is mirrored about
  z = 0: the mirror of `z` is `-1 - z`. Draw one side and mirror it. Use `pair()` or `sbox()` for
  boxes, a `zs = (z) => side ? -1 - z : z` helper for loops, and `path(..., both = true)` for
  lines. `blob()` never goes below y = 0.
- **The `Vox` API** (`render/engine/voxel.js`) is `set`, `box`, `blob(cx, cy, cz, rx, ry, rz, c, rough,
  seed)`, `refine()` and `build()`. A colour can be a function `(x, y, z) => hex`.
- **Shared helpers:**
  - `render/characters/animals.js`: `coat`, `pair`, `legs`, `part`, and the `EYE`, `BONE` and `WHITE` colours.
  - `render/creature-rigs/shared.js`: `limb`, `shade`, `tones`, `bellied` and `sbox`.
  - `render/creature-rigs/country/dragon-rigs.js`: `tube`, `paintBelly`, `spineTops`, `path`, `ridge`, `wingParts` and
    `scales`. Export a helper from there, or move it into a shared module, rather than copying it.
- **The rig object** is `{ size, gait, glow, body: Vox, parts: [{ kind, phase, pivot: [x, y, z], v:
  Vox, parent? }] }`. `pivot` is in voxel units; `buildRigs` multiplies it by `size`. Every model is
  built around the creature's own origin, so the parts line up without offsets.
- **Refining.** `buildRigs` (`render/characters/animals.js`) refines every model: twice the resolution, outer
  corners shaved round, lit from above across the creature's whole height, with a fine grain. So
  don't pre-shade the top and bottom yourself, and don't make 1-voxel features rely on staying
  square.
- **Which files hold which rigs.** In `render/creature-rigs/creatures.js`, `RIGS` merges in order: the common
  creatures, then `MYTHIC_RIGS`, `DENIZEN_RIGS`, `WANDERER_RIGS`, `REGIONAL_RIGS` and `DRAGON_RIGS`.
  **A later map wins**, so a re-sculpt goes into a later map (or replaces the entry where it is) and
  keeps the creature's id.
- **Families.** Write one builder per family and one palette per member (`DRAGON_COLOURS`). Give
  palettes named roles: scale, dark, belly, arm, bone, mem, memEdge, horn, hornTip, claw, eye, spike,
  spikeTip, glow, plus optional extras such as vein and crown. A variant is a palette plus a flag,
  never a pasted copy of the builder.

## Colour and glow

- Give each creature one main colour in three tones, a dark for the legs, brow and claws, a pale
  underside, and **one** accent used for eyes, tips, membrane edges and ridge tips. Accents go on
  edges and tips, never on large areas.
- `rig.glow` is an **emissive colour on the whole creature's material**, so it tints everything. At
  0x401606 it turned the obsidian Dragon Lord maroon. Keep it dark (around 0x100604 to 0x200a06, or
  0x0e2a34 for icy creatures). Make the eyes, veins and molten mouth bright through their own voxel
  colours instead.
- Check the palette in the bestiary in day and in **Night**, and at **Game distance**. A palette that
  only reads up close has failed.

## Moving parts (what `Enemies.update` in render/characters/characters.js does with each kind)

| kind | how it moves | notes |
|---|---|---|
| `leg` | swings about z with the stride (`phase` ±1) | Diagonal legs share a phase. Pivot at the hip. |
| `arm` | swings with the stride, and is thrown up on a strike | For claws, fists, and the old slab wings. |
| `head` | nods; rears back to spit (ranged) or snaps down to bite | Pivot at the base of the neck. |
| `jaw` | hangs a little open and drops wide on a strike | Set `parent` to the head's index, so it moves with the head. |
| `wing` | the arm of a jointed wing: folds along the back at rest, beats in flight | `flapWings` in `render/effects/gusts.js` |
| `wingtip` | the hand of the wing, carried on the arm, lagging the beat | Set `parent` to its arm's index. |
| `tail` | sways (faster and wider at sea), lifts on a strike | Pivot where it leaves the body. |

- **Parenting.** `parent` is the index of another part. `Enemies.add` nests the mesh under that
  part, at `pivot - parent.pivot`, and `buildRigs` passes `parent` through. Use it for any chain:
  jaw on head, hand on arm, a second tail segment on the first.
- **Mirrored sides.** Give the left and right copies opposite `phase`, so one rotation folds both
  wings in, not one in and one out.
- **Gaits** (`RIG_GAITS`) set pace, hop and sway: `walk`, `hop`, `swim`, `crawl`, `scuttle`,
  `drift`.
- **Wings and gusts.** A rig with any `wing` part is `winged`. Its wings rest raised and folded,
  stretch every 7 to 13 s, flare on a strike and beat in flight. Each downstroke near the ground
  calls `Gusts.blow` (wind streaks and dust; a downdraft when aloft). The poses are the `FOLDED` and
  `SPREAD` constants. The gusts are visual only.
- **New motions.** A new kind of part needs a new branch in `Enemies.update`, and it must keep
  everything else still when the part is not there.

## Size and budget

- **Drawn size** = sculpture × `rig.size` × the kind's `size` (`ENEMY_KINDS`). Country creatures in
  `ROWS` are drawn at `size * MYTHIC_SIZE` (3). Denizens and regional creatures are drawn at their
  row's size.
- **Game rules use the kind's `size`, not the sculpture.** These all follow from it:
  - `bodyOf`, `heightOfKind` and `hitRadiusOf` in `game/simulation/game.js`;
  - the arena, `arenaRadius` in `game/creatures/territories.js`: `size × 9`, from 25 up to 90 tiles.
  If a re-sculpt changes the creature's height in the world, fix `rig.size`, not the kind's size,
  unless the creature really should be bigger.
- **Triangle budget** (built rigs, measured December 2026):

  | creatures | triangles |
  |---|---|
  | the dragons | 36–39k |
  | the biggest older creatures | 8–9k |
  | the median | 5.6k |

  Bosses that appear one at a time (Legendary and up, the Twelve) may go up to about 40k.
  Creatures that come in numbers (common, regional, roaming) should stay under about 12k. Spend
  detail on the head and outline; hidden interiors are culled by `build()`, but bumpy surfaces are
  not.

## Wiring a new creature into the game

Data lives in `src/game/creatures/mythics.js`. Pick the right table:
- `ROWS`: country creatures and the Twelve (`TWELVE_ROWS`).
- `DENIZEN_ROWS`: denizens with a level of their own. Add the id to `ROAMING_DENIZENS` or
  `ABOMINATION_DENIZENS` when it is one of those; otherwise it is Legendary.
- `WANDER_ROWS`: wanderers.
- `regional-rows.js`: regional creatures.

Then:
1. **Level.** It must sit inside its region's band (`world/geography/regions.js`) and be **unique**, so might
   rises with level. The Twelve own the Mythical tier; a denizen is Legendary however high its level.
2. **Hooks** in `mythics.js`:
   - `SHOTS` (and `SHOT_SPEED` for a new shot look) for a ranged creature, or `THROW_SHOTS` for a
     melee creature;
   - `FLYING_KINDS` for one that flies;
   - `VOLLEYS` for a fan of shots;
   - the essence sets in `enrichEssenceDrops` (FIRE, FROST, WIND, SEA, SILK).
3. **Armour.** Add `SPECIES_TIER_ARMOR_PART` in `game/equipment/armour.js` for any great creature.
4. **Titles** in `game/progression/titles-data.js`. Every Legendary needs `slay_<kind>_{1,10,25,50}` and
   `apex_<kind>_100` (a definition **and** a rule entry each), plus a `LEGENDARY_SLAY_SPECS` row.
   Clone an existing kind's blocks with a script and assert each anchor matches once.
5. **Hunt lists.** Add the creature's name to `tierSetHuntTargets` in `game/equipment/weapons.js`.
6. **Tests that count:**
   - `tests/creatures/territories.test.js`: the great territory kinds;
   - `tests/progression/titles.test.js`: the Legendary kinds;
   - tests that name a creature (`hover`, `announcements`, `weapons`).
7. **Renaming or demoting a creature that saves refer to.** Keep the id and change the name. This is
   how the Dragon Lord took over `dragon`'s seal, quests and hunt counts, while the red Fire dragon
   became the new id `firedragon`.

Re-sculpting an existing creature touches only its rig. Keep the id, and keep its drawn height
unless asked otherwise.

## Verify, every time

1. **It builds in Node.** Every rig must build without throwing, and the creature must be inside its
   budget:
   ```js
   const { ENEMY_RIGS } = await import('file:///D:/Code/GameDev/survival-craft/src/render/creature-rigs/creatures.js');
   const tri = (m) => m.idx.length / 3;
   const r = ENEMY_RIGS.dragon;
   console.log(tri(r.body) + r.parts.reduce((s, p) => s + tri(p.model), 0));
   ```
2. **Look at it in the bestiary.** Start the `dev-second` launch config (port 5183) with
   `preview_start` and open `http://localhost:5183/creatures.html?kind=<id>`. Make the view
   fullscreen for screenshots:
   ```js
   document.querySelector('aside').style.display = 'none';
   Object.assign(document.getElementById('screen').style, { position: 'fixed', inset: '0', zIndex: '50' });
   dispatchEvent(new Event('resize'));
   ```
   Take a 3/4 view, zoom on the head (`computer` zoom on a region, or scroll the wheel), and use the
   toggles: `#walk`, `#strike` (jaw and wings flare), `#fly` (wingbeat and gusts), `#night` and
   `#far` (game distance). The card's text gives the tier, level, measured height and length, and
   arena width. Read the console for errors.
3. **Run the tests** from PowerShell at `D:\` (never Git Bash `/d/`). Run the suites the change
   touches: territories, titles, hover, announcements, weapons, twelve, boss-arenas-skills-armor,
   bossfight, creatures and ascension. Some suites time out or flake under load; rerun those alone
   before blaming the change.
4. **The working tree is shared.** Other sessions edit `game.js`, `characters.js`, `armour.js` and
   others at the same time.
   - Make surgical edits. For scripted edits, assert that each anchor matches exactly once.
   - Keep each file's line endings.
   - Never stage early.
   - To commit only your hunks from a shared file, rebuild the file from `HEAD` plus your hunks in a
     temporary index (`GIT_INDEX_FILE`). Don't use `git apply --unidiff-zero`: it misplaced hunks.

## Bringing every creature up to standard

Work in this order, one family or builder at a time, checking each in the bestiary before moving on:
1. The Twelve and the Legendary territory bosses: the fights players see up close and for longest.
2. The Abominations, the Behemoth and the Titan.
3. Denizens and wanderers.
4. Regional creatures (eight per tier), then the common night creatures. These come in numbers, so
   hold them to the lower budget.

For each one, go through the nine points at the top of this skill. Then write down what names the
creature at a glance, so the bestiary entry, the lore and the sculpture all agree: the Kitsune's nine
tails, the Minotaur's horns and axe-stance, the Kraken's arms.
