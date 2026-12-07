---
name: emberglade-movement
description: How the Emberglade player moves and how the camera follows them on foot, so running, jumping, climbing terraces, sprinting through grass and dashing feel like the user's references (close third-person, Minecraft-style). Use when changing walk or sprint speed, stamina, jumping, stepping up ledges, the follow camera (distance, pitch, easing, field of view), footsteps, grass and foliage reacting to the player, held light at night, or when building terrain, stairs and terraces the player must cross. For a skill's own dash or charge, use emberglade-skills.
---

# Emberglade movement

The bar is the user's movement references, listed at the end: anime-world mod gameplay, where a
swordsman sprints over hills, leaps along a roof ridge and dashes in a red streak, and an ambience
clip of a slow run through waist-high golden grass at sunset. Both are filmed from a camera close
behind the character's shoulder. The user has also said it outright, more than once: on foot the
camera is "always Minecraft style". It stays near the player everywhere and never zooms out or in
on its own. This skill holds the lessons so far. Add to it as the user teaches more.

## What makes movement feel right (do all of these)

1. **The camera stays close behind and a little above the shoulder.** The character sits in the
   lower middle of the frame, and the view looks along the direction of travel.
   - On foot it never changes distance by itself: not entering caves, passing walls or crossing
     canyons. Only the player's own zoom moves it.
   - Height follows more slowly than position, so steps and jumps don't shake the view. Across
     the ground the close camera stays locked to the character, as in Minecraft. It only eases
     up and down.
2. **Speed shows in the world, not only in a number.** A sprint should read without the HUD:
   - quicker footsteps;
   - dust or grass kicked at the feet;
   - foliage swaying as the player passes;
   - hair, cape or scarf swinging;
   - a slight widening of the field of view.
   Today the footsteps quicken and the field of view opens 5° on a sprint. The rest are still to
   do.
3. **Tall grass and crops close round the legs.** In the field clip the camera runs low, and the
   grass fills the bottom of the frame, hiding the legs and swaying as the player pushes through.
   Grass already sways in the wind (`WIND_IN` in `render/environment/chunks.js`). The next step is grass and
   crops that part and spring back around the player.
4. **Ledges the player walks up must be walkable.**
   - A climb of up to `STEP_LIP` (0.15 tiles) needs no jump.
   - Village terraces step in 0.5-tile rises (`emberglade-villages`), and a jump clears about
     0.95 tiles. So a path that crosses terraces must have stairs or steps at each rise:
     `stone_steps` rise 0.75 tiles (half a storey) across their tile. Otherwise the player hops
     at every terrace.
   - Never make a road the player must jump along.
5. **Jumps keep their momentum.** The references leap gaps and run along ridges without stopping:
   - a sprint jump carries its speed through the air;
   - landing doesn't stall the run;
   - steering in the air is light but present.
6. **A dash is a short burst with a trail.** The red anti-magic streak and the wind slash are
   skill effects. Their dash, aim preview and trail belong to `emberglade-skills`, whose standard
   covers dashes and charges.
7. **At night the player carries light.** In the lighthouse clip the walker holds a lantern that
   lights the path. A torch or lamp in hand already lights the ground (`torch` light in
   `main.js`, brighter at night and in gloom). Keep it bright enough to read a path by, and warm.

8. **Action poses come from one library.** The key art's eight poses (kneel to gather, float, spear
   lunge, bow draw, overhead cast, shield brace, spin slash and dash lean) are in
   `../emberglade-skills/references/poses.md`, with values for the game rig. When movement needs a
   body pose, start there: gathering, a dash's lean, a landing crouch, or a stance while holding a
   shield. A run that leans, and a cape that streams with speed, follow its rules (cape 0.12 at rest
   to 1.0 at a dash).

## The code

- **Speeds** (`main.js`, around the movement update):
  - walking 4.2 and sprinting 6.5 tiles a second, both times `game.footSpeedScale`;
  - wading 3.2 and swimming 2.4, both times `game.swimSpeedScale`, and surfing `SURF_SPEED`.
  - `game.canSprint` needs stamina, no winding and no water, and no mount (`game/simulation/game.js`).
  - Footsteps come every 0.34 s walking and 0.24 s sprinting.
- **Jumping and climbing** (`game/simulation/game.js`):
  - `JUMP_SPEED` 6.2 and `GRAVITY` 20 give a jump about 0.95 tiles high;
  - `STEP_LIP` is 0.15;
  - `BANK_LIP` 1.45 is the bank a swimmer can climb out onto, and `SWIM_JUMP` 5.6 jumps from deep
    water;
  - vines are climbed for `CLIMB_SECONDS` (20) on full stamina;
  - gliding sinks at `GLIDE_FALL`, and soaring climbs at `SOAR_RISE`.
- **The follow camera** (`main.js`):
  - `CLOSE = { dist: 4.6, minDist: 1.6, maxDist: 14, pitch: 0.34, head: 1.3 }` is the
    on-foot camera;
  - its easing rates are 10 for turning and tilting and 8 for zoom (`ease(rate, dt)` in
    `render/cameras/follow-camera.js`). The far view follows at 9 across the ground and 4 for height;
  - the close view turns about the head, whose height is eased by `followHeight` with
    `CLOSE_HEIGHT = { rate: 4, maxLag: 1 }`. The head never trails more than a tile, so a long
    fall or a teleport cannot strand the camera. Tests: `tests/render/follow-camera.test.js`;
  - tuning `CLOSE_HEIGHT.rate` (measured December 2026):
    - at rate 4 a jump of about 1.1 tiles lifts the camera about 0.85, and it settles about
      0.4 s after landing. Running up stairs at 3 tiles a second, it trails by 0.74;
    - at rate 6 a jump is softened by only about 20%;
    - lower rates float after a landing;
  - the field of view is `35 + (37 + 5 * sprintView) * closeK`, plus up to 12 during a sonic
    boost. `sprintView` eases in at rate 5 on a sprint on foot and out at rate 3 (`SPRINT_VIEW`).
    Swimming, riding, gliding and soaring don't widen it;
  - draw distance is `SIGHT` (walking, running, riding, flying), eased as it changes;
  - the far overhead view (`camDist` 22) is for riding only.

  - scenery never moves the camera (December 2026). Trees, walls, props, roofs and glass between
    the camera and the character are cut away in a dithered hole (`addSeeThrough` and
    `SEE_THROUGH` in `render/cameras/follow-camera.js`, hooked into the chunk object and glass materials).
    Only the ground and rock stop the camera, and they bring it in at rate 18, not in one frame.
    The camera never jumps over the head to look down, at any zoom: the user rejected that.
- **Foliage** (`render/environment/chunks.js`): `WIND_IN` sets how far trees, grass, flowers, bushes and kelp
  sway.

## Verify, every time

1. **Play it, don't only reason about it.** Start `dev-second` (port 5183), open a never-used
   `*.localhost` name with `?play`, and actually do each of these:
   - walk, sprint and jump;
   - climb a terrace and a castle stair;
   - run through tall grass;
   - walk at night with a torch.
   `window.__emberglade.camState()` reads the camera.
2. **The user watches the Browser pane.** Say what is faked, if anything, as in the
   pane-demo memory.
3. **Run the tests** that cover what changed, from PowerShell at `D:\`. Movement and camera code
   is shared by touch controls, mounts and flight, so check those too after a change.

## Taught from (the user's references, December 2026)

- iceenetwork Black Clover mod: the close third-person camera, sprinting hills, the roof-ridge
  run, leaps and the red dash. https://www.instagram.com/p/DgNY2mixZTg/
- iceenetwork anime-mods trailer: running through a market street and fields, and a wind-magic
  dash. https://www.instagram.com/p/Df_SWDlxPyE/
- glowberrynights field run: the low camera through tall golden grass, backlit at sunset.
  https://www.instagram.com/p/DfNHL_EFK7v/
- glowberrynights lighthouse and winter night: walking with a lantern on a stone walkway at
  night. https://www.instagram.com/p/DgZ0w0IvVd2/ and https://www.instagram.com/p/DgDL6feB576/
