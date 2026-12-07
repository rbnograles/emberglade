# Emberglade pose library

These are the eight action poses from the Emberglade key art (`src/render/presentation/keyart.js`, shown behind the
front door and at `/keyart.html`), plus the hero's standing pose. The user approved the picture on
2026-12-04 and asked for them as a reference first. None of them is wired into `PlayerModel` yet,
apart from the bow draw, which the game already has. Use this page when a skill, an action or a
cutscene needs a body pose. Keep the numbers as a starting point, then tune them in the Browser pane.

## Conventions on the game rig (`PlayerModel`, `src/render/characters/characters.js`)

- The figure faces +z. `armL` and `legL` sit at **-x**, `armR` and `legR` at **+x**. The held item is
  always in `armR`, the bow included.
- Limbs hang from their top. `rotation.x` **negative** swings a limb forward and up: -1.57 points it
  straight ahead and -2.9 overhead. Positive swings it back.
- `rotation.z` swings a limb out to the side. It is **positive for the R limbs and negative for the
  L limbs**: `armR.z = +1.0` and `armL.z = -1.0` spread both arms.
- Elbows and knees come from `splitJoints()`, which returns `[elbowL, elbowR, kneeL, kneeR]` hinges.
  Call `joinJoints()` when the pose ends. An elbow bends with negative x, a knee with positive x.
- A pose method returns the whole-body frame as `{ lift, yaw, pitch, roll }`:
  - `lift` is in tiles, and negative crouches;
  - positive `pitch` leans forward;
  - `yaw` twists the frame.
  `poseBladeArt` and `poseHeroDive` are the two models to copy.
- Tilt the held item relative to `heldRestRot` (`tilt(x, z)` in `poseBladeArt`), never with an
  absolute rotation. Each weapon sits in the hand differently.
- Ease in with `1 - (1 - k) ** 3` over 0.12 to 0.2 s. Poses that snap read as glitches.

## Converting from the key-art rig

The key art builds its own voxel hero (`hero()` in `keyart.js`). It is mirrored against the game rig,
and its units are voxels. To convert:

- Map the key art's sword arm to the game's `armR`, and its other arm to `armL`. Map the legs by
  role: front leg and back leg.
- Keep every `x`.
- Flip the sign of every limb `z`, and of any body yaw.
- Convert `drop` from voxels to tiles at 0.042 tiles a voxel. The key-art hero is 34 voxels tall,
  and the game figure about 1.5 tiles.

The tables below are already converted to the game rig.

## The poses

Limb values are `(x, y, z)` rotations. *Frame* is the returned `{ lift, pitch, yaw, roll }`.

### Hero stance (the key art's centre, the title pose)

| Part | Value | Reads as |
|---|---|---|
| armR | (-0.42, 0, 0.22) | sword arm a little forward and out |
| held | blade tilted down and outward, tip toward the ground ahead | sword at rest, ready |
| armL | (0.08, 0, -0.14) | other hand low at the side |
| head | (-0.14, -0.22, 0) | chin up, looking off past the camera |
| cape | 0.18, with a slow ±0.05 sway | a breeze |

### 1. Gather: kneel to the ground (herbs, harvesting, planting, alchemy)

| Part | Value |
|---|---|
| legL, front | (-0.84, 0, 0). With knees: thigh -1.4 and `kneeL` +1.4, so the shin stands upright |
| legR, back | (0.84, 0, 0). With knees: thigh 0.3 and `kneeR` +1.6, so the knee rests on the ground |
| armR / armL | (-0.95, 0, 0.08) / (-1.0, 0, -0.08), both hands reaching to the ground ahead |
| head | (0.35, 0, 0), looking down at the work |
| frame | lift -0.17 (deeper, about -0.35, with knees), pitch 0.4 |
| effects | green "+" sparks rising from the plant. The pose must not hide the hands |

### 2. Ascend: float upward, arms open (ascension, revive, holy buffs, level-up)

| Part | Value |
|---|---|
| armR / armL | (0.1, 0, 1.05) / (0.1, 0, -1.05), open wide and a little down |
| legs | legL (-0.15, 0, -0.06), legR (0.22, 0, 0.06), loose and one knee slightly forward |
| head | (-0.5, 0, 0), face up to the light |
| frame | lift rises over the cast, with a ±0.05 tile bob at 1.3 Hz. Pitch about -0.1 (leaning back) |
| cape | 0.55, lifting and fluttering at 2 Hz |
| effects | a column of light, a ring turning at the waist, a star flare above the head |

### 3. Spear throw: a lunge with the throwing arm forward (spear and javelin skills, heavy throws)

| Part | Value |
|---|---|
| legL, front / legR, back | (-0.8, 0, 0) / (0.75, 0, 0) |
| armR, throwing | (-1.85, 0, 0.1), extended forward and up, just released |
| armL | (0.7, 0, -0.35), swung back to balance |
| frame | lift -0.08, pitch 0.32, yaw about ±0.5, so the body is side-on to the camera |
| cape | 0.6 |
| effects | the spear flies on ahead with a flame trail. Rocks lift from the ground beneath |

### 4. Bow draw (in the game already: `aiming` in `PlayerModel.update`)

The game draws with the bow in `armR` at `(-1.5 - 0.12k, 0.22, 0.1)` and the draw hand `armL` at
`x = -1.3 - 0.55k, z = 0.65k`. The key art matches this.

What the key art adds:

- a stance with the feet apart: legL (-0.32, 0, 0), legR (0.3, 0, 0);
- a body turned side-on, about 0.3 rad short of profile;
- a glowing arrow with a spark trail.

Keep the existing code, and take only these extras.

### 5. Overhead cast: a hand raised above the head (staff magic, elementals, summons)

| Part | Value |
|---|---|
| armR, casting | (-2.65, 0, 0.2), high overhead and a little forward |
| armL | (-1.1, 0, -0.55), out ahead, steadying |
| legs | legL (-0.2, 0, -0.12), legR (0.18, 0, 0.12), a firm stance |
| head | (-0.28, -0.1, 0), watching the hand |
| frame | yaw about 0.35, so the body turns to show the raised arm |
| effects | anchor them **above the hand**: a rune ring facing the camera and a spinning core cube. Put the element's own effect to one side: fire, lightning or ice |

### 6. Shield brace: crouch behind the guard (blocks, wards, taunts, domes)

| Part | Value |
|---|---|
| legL / legR | (-0.3, 0, -0.28) / (0.25, 0, 0.28), knees wide |
| armL, shield | (-1.35, 0, -0.15), forearm across the front |
| armR, weapon | (-0.4, 0, 0.32), low and ready |
| frame | lift -0.08, pitch 0.25, yaw about 0.35 toward the camera |
| effects | a faceted dome with bright edges and a faint fill. Stones orbit outside it |

### 7. Spin slash: arm out, body turning (whirlwind, cleave-all, spin attacks)

| Part | Value |
|---|---|
| armR, sword | (-0.15, 0, 1.48), held straight out from the side, the blade along the arm |
| armL | (0.35, 0, -0.95), out and back to balance |
| legs | legL (-0.2, 0, -0.38), legR (0.25, 0, 0.38), wide |
| frame | lift -0.08, pitch 0.18, roll 0.12. **yaw spins** at about 2.2 rad/s while the skill runs |
| cape | 0.7, flung outward |
| effects | two partial rings fading along their length, turning with the body. Lava cracks and debris round the feet |

### 8. Dash lean: flattened forward mid-burst (dashes, charges, wind steps)

| Part | Value |
|---|---|
| legL, front / legR, back | (-1.05, 0, 0) / (0.95, 0, 0) |
| armR / armL | (1.0, 0, 0.2) / (0.95, 0, -0.2), both swept back |
| head | (-0.55, 0, 0), lifted to look ahead despite the lean |
| frame | pitch 0.75 |
| cape | 1.0, streaming flat |
| effects | 2 or 3 afterimages of the same pose behind, in the skill colour, fading (0.32, 0.2, 0.11 opacity). Add speed streaks and partial swoosh rings |

## What makes these read (lessons from the key art)

- **Silhouette first.** Turn throws, shots and lunges side-on, about 0.3 rad short of profile, so the
  extended limb shows against the sky. Front-on, a forward arm points at the camera and disappears.
  `poseHeroDive` turns its thighs for the same reason.
- **One clear diagonal through the body.** A lunge runs from the back foot to the thrown hand, and a
  cast from the planted feet to the raised hand. If the arms mirror each other, the pose reads as
  standing.
- **The cape tells the speed.** Rest 0.12 to 0.18, floating 0.55, throws and spins 0.6 to 0.7, a dash
  1.0.
- **Anchor effects to the pose's point.** Put the rune above the casting hand, the trail behind the
  spear and the ghosts behind a dash. Never centre an effect on the body, where it hides the pose.
- **Keep the face toward the camera** where the pose allows it (yaw 0.25 to 0.35): the stance, the
  cast and the brace.

## Wiring a pose into the game

Follow the blade-art pattern in SKILL.md section 5:

1. `main.js` sets `playerModel.<state> = { phase, t, ... }` from the game state.
2. `PlayerModel` poses it in its own `pose<Name>(state, clock)`. That method sets the limbs, eases
   in, and returns the frame.
3. `update()` applies the returned lift, yaw, pitch and roll, as it does for `poseBladeArt`.
4. Skip the pose while paddling. End with `joinJoints()` if the pose split the limbs.

Check every pose in the Browser pane, as section 7 of SKILL.md describes. Look at it from the follow
camera's real angle, close behind and a little above, as well as from the front.
