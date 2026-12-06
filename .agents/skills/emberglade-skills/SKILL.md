---
name: emberglade-skills
description: "How an Emberglade character skill (an active on the skill bar) is designed, balanced, animated and wired through the game, to the standard set by the sword arts Dimensional Cleave and Divine Departure. Use whenever adding a new active skill or changing an existing one, including its numbers, mana cost, cooldown, rank scaling, aim preview, character pose (the key-art pose library: kneel, float, lunge, cast, shield brace, spin, dash lean), dash or charge, on-hit effects, visual effects (slashes, star flares, lightning, energy domes, screen darkening), skill bar icon, sounds or tests. Also use when the user sends reference pictures of an attack or effect (\"ganito yung effect\", \"make it anime style\", \"add lightning\"), asks to rebalance mana by tier or level, or says a skill \"looks ugly\" (panget) or doesn't match a theme."
---

# Emberglade character skills

**Required writing skill.** Read [ASD-STE100](../asd-ste100/SKILL.md) when you use this skill. Apply its writing rules to your output.

A skill is one idea seen through four layers, and each layer lives in its own file. Keep them apart:
the game decides **what happens**, the view only **shows** it.

| Layer | File | What goes there |
|---|---|---|
| Data | `src/game/skilltree.js` | The node: `kind`, numbers per rank, `look`, description, level, cost, quest |
| Rules | `src/game/actives.js` | `cast_<kind>`, the phases and timers, hits, immunity, events emitted |
| Look | `src/render/skillfx.js` | Effects driven by events and by reading game state each frame |
| Wiring | `src/main.js`, `src/render/characters.js`, `src/render/skillaim.js`, `src/ui/skillbar.js` | Input lock, pose, facing, aim preview, sounds, icon |

## 1. Data: the node in skilltree.js

```js
A('dimensional_cleave', 'Dimensional Cleave',
  { kind: 'blade_art', mana: 90, cd: [15, 13, 11], dash: 7, length: [16, 20, 24], width: 4.0,
    power: [11, 14, 17], stun: [1.2, 1.5, 1.8], great: 1.8, charge: 3, air: 1.5, burst: 5, look: 'dim_cleave' },
  'Take a stance, dash {dash:n} tiles and cut ... {length:n} tiles long for {power} power ...')
```

- A value is either one number or an array, one entry per rank. `atRank(value, rank)` picks it; in
  `cast_<kind>` read it with `v('key')`.
- Description placeholders: `{key}` prints a percentage, `{key:n}` a plain number. A multiplier reads
  as `{air:n}x`, never `{air}` (that prints "150%").
- `kind` picks the `cast_<kind>` handler and the aim shape. Re-use a kind when the behaviour matches;
  make a new kind when the skill has its own phases (as `blade_art` did). Two skills of one kind tell
  themselves apart by `look`, which keys their colours in skillfx.
- A new striking kind must join `STRIKING` in actives.js, or it will go off inside the Neutral Zone.

## 2. Balance: mana, cooldown, rank

Mana grows with how strong the skill is, its tier and its unlock level. The user asked for exactly
this: "the stronger the attack, the level, the tier, the bigger the mana".

- Base `mana` in the node. Rough bands in use: early elementals 25–70, mid skills such as
  `flash_step` 65 and `titan_breaker` 100, Kaien invocations 90 (Lv 600) and 125 (Lv 800), SS
  150, SSS 190, EX 200–220.
- Ranks cost more: `manaCost = mana × (1 + MANA_PER_RANK × (rank − 1)) × (1 − mod('manaCost'))`.
  Bump `MANA_PER_RANK`, not each node, to change rank scaling.
- Max mana is `(20 + spirit × 2) × (1 + mod('mana'))`, with one stat point per level. Check that a
  skill is castable at the level it unlocks with a sensible Spirit build. A tier rule that makes a top
  skill need Spirit beats an old test that says otherwise: update the test, and tell the user.
- Stronger means a longer `cd` and a higher `power`. Damage against great creatures goes in `great`.
  Calibrate real fights with the balance probe (memory: balance-fight-probe), not mental math.
- After changing mana, run the suites that cast in sequence (`magic-and-skills`, `guild`,
  `ascension`). They may need `p.mana = g.maxMana` refills between casts.

## 3. Rules: phases in actives.js

A big skill is a short sequence of **phases**, each with its own timer, held in one state object on
`Actives` (for example `this.blade = { id, phase, t, air, ... }`) and advanced in `tick()`.

- **Ground and air read differently.** Blade arts on the ground: `pose` (0.42 s) → `dash` (0.2 s) →
  `cut` (0.38 s). In the air: `charge` for `a.charge` seconds, hanging in place and untouchable,
  aiming each frame at the cursor through `adjustBladeArt(aim)`, then the cut lands where it points.
- **Untouchable while committed.** Add the state to the `immune` getter. In `game.physics()`, return
  early while an air charge holds the player, so gravity does not pull them down.
- **Lock the player.** In main.js, zero movement while the state is set (`dx = dz = 0`), and add it to
  `descentBusy` so swings, bows and magic wait.
- **Hit once per target.** Strip and area helpers (`strikeStrip`, `explode`) take a `struck` Set, so a
  target on the dash path and in the cut is hit once.
- **Emit events with everything the view needs**: `g.emit('bladeart', { phase, look, air, x, y, z, tx, ty, tz, ux, uz, length, width, burst })`.
  Then the view never has to reach back into game logic.
- **Put timings in exported constants** (`BLADE_POSE`, `BLADE_DASH`, `BLADE_CUT`) so tests can read
  them instead of repeating the numbers.
- **Terrain damage heals itself.** Use `g.carveCrater(x, z, r, depth, { shatterAt })`, where
  `shatterAt` is a day+time stamp. Seconds become days as `sec / (DAY_SECONDS × (rules.dayLength ?? 1))`.
  `restoreShatteredGround` puts the ground back.

## 4. Look: effects in skillfx.js

`SkillFx.event(type, d)` turns events into effects, and `update(dt)` runs them. Building blocks:

- `play(life, update(age, dt), dispose)` returns its entry. Set `entry.life` to end it early, for
  example when the game state it shows is gone.
- `sheet(a, b, tall, thick, mat)` is a box standing along a path (cut sheets, beams, lightning
  segments). `ring()`, `mesh()`, `drop(meshes, mats)`, `sparks.burst()` and `sparks.one()`, `impact()`.
- `zap(a, b, hex, coreHex, { thick, spread, life, segs })` makes a jagged, flickering lightning bolt.
  Its materials are shared per colour and it lives in `this.zaps`. It does not use `play()`, so dozens
  of bolts never push longer effects (such as the finale) out of the effects cap (`FX_MAX`).
- `sprite(name, x, y, z, { hex, size, grow, life, opacity, face, turn, spin, rise, drift, follow, fade, add, order, delay })`
  draws a soft textured sprite: smoke, fire, glows, rings and runes, which flat boxes can't. Textures
  are CC0 Kenney pictures in `assets/kenney_fx/` (credit in its `License.txt`), named in
  `render/fx-sprites.js`; `explosion`, `puff` and `darksmoke` are animated sheets. They are white
  shapes, tinted by `hex` with normal blending, so colour holds in daylight (`add: true` only for
  white). `face`: `'camera'`, `'ground'`, or a yaw. Sprites live in `this.puffs`, outside `FX_MAX`.
  `shockRing(x, y, z, r, hex, { dust })` is the soft ground ring and dust of a heavy landing.
- **Anything falling from the sky is a comet** (every meteor, Meteor Call's rocks, Starfall's stars):
  `cometMats(L)` once per palette, `cometParts(mats, head)` per body, then `layComet(parts, at, back,
  len, size, t)` and `shedComet(L, at, back, len, size, dt)` each frame. Four ragged tail cones cool
  from white through `gold` and `edge` to an `ember` sheath, and voxel shards are shed along the tail.
  Pass `head: false` when the body is itself the head (a rock, a voxel star). Keep each skill's
  palette: the user's fire references set the shape, not the colour. Bodies that glow, such as the
  Starfall star, use unlit vertex-coloured materials so they still glow at night.
  New picture: convert it to white-on-transparent, add it to `URLS` (and `SHEETS` if animated).

What the user has signed off on, and what was rejected:

- **One palette per skill, used everywhere.** Each `look` has an entry in `BLADE_LOOKS`: `dark`,
  `edge`, `core`, `accent`, `flare`, `dome`, `bolt`, `boltCore`. The stance, dash, cut and finale
  all draw from it: Dimensional Cleave violet and black, Divine Departure crimson and gold. Effects in
  colours that clash with the theme get rejected.
- **Daylight-safe colour.** Additive blending washes coloured light out to white against the bright
  sky. Use `glow()` (normal blending) for coloured layers seen in daylight. Keep `additive()` for white
  cores, soft halos, and anything drawn while the screen is darkened.
- **Screen-flat effects face the camera.** Copy `this.camera.quaternion` each frame (`skillFx.camera`
  is set in main.js). Layer anything bright from wide glow, to bright edge, to thin white core.
- **Star flares**: two long, thin, uneven crossing rays (`spikeGeometry`), a small blinding white core,
  and a soft halo faked with three faint stacked discs. One big flat disc looks cheap.
- **A big release has beats, where the cut lands** (`bladeFinale`, started once the crescent arrives): darken the screen (a black plane 0.7 in front of the camera,
  `depthTest: false`, `renderOrder` 2 so effects draw over it), then the flash, then a swelling dome
  with streaks and a ground ring, then lightning, then the dark lifts. Stagger them with one `T`
  timing table.
- **The bat** (asked for 2026-12-04): when a sword art's cut strikes anything, the hero swings the sword back up (`poseBladeArt`, phase `bat`) and everything it struck flies in an arc into the burst point (`batFlight`, `BLADE_BAT` s, a crimson or violet ribbon streak behind each, `bladeBat`); the burst and finale go off as they come down. Everything struck flies, great creatures and the locked target too (2026-12-05: the user asked for "kahit ano"); with a hit the burst moves to the far end of the cut (`batEnd`), from the air `BAT_ON` bursts past the locked target, always on the ground. With no hit, the burst lands at once as before. The dash goes through walls and up over steps (`BLADE_DASH_CLIMB`), and the finale's dome burns what is inside it while it shows (`tickBladeDomes`, `BLADE_DOME_*`, radius `bladeDomeRadius`, which the view's dome also uses).
- **Lightning on motion**: one bolt the full length of a dash or cut, then crackles along it while it
  travels. Crackling grows with the charge.
- **Keep the camera's view clear.** The camera sits close behind the player. A sheet starting at the
  caster floods the screen, so start it a little way down the path, keep it thin, and keep ink
  particles and black suns small.
- **Rejected:** X marks of any kind. An anime X slash hanging over the impact point, then a black-hole
  X, were both built and then removed as ugly (panget). Don't add finishing marks or delayed re-cleaves
  unless the user asks for one again. Also rejected: radial "flower" rays, thin-line icons, and one layer
  hiding another (use `renderOrder`: backgrounds 3–6, flares 11–13, cores 13–14).

## 5. Wiring

- **Camera move**: big skills move the follow camera, as Hero Descent has its own view.
  `render/skillcam.js` holds the moves (`MOVES`: `wide`, `sky`, `well`, `orbit`, `punch`, and the
  sword art phases `bladePose`, `bladeCharge`, `bladeDash`, `bladeCut`), and maps skills to them in
  `SKILL_MOVES`. A move is a list of beats, `[time, pose]`. A pose is `dist`, `pitch`, `yaw`, `fov`,
  `focus` (toward the skill's point). Main.js lays it over the player's own view, slides it along rock
  (`cameraSpot`), and skips it with reduce motion, in caves, and during Hero Descent. Every move ends
  at `REST`. Keep the hero off the strike (turn a little, over the shoulder), and keep the camera out of
  the skill's own columns and domes (EX Form's orbit is wider than the follow camera for this).
- **Aim preview**: add a `case` to `skillShape` in `skillaim.js` (`strip`, `line`, `target`, `self`,
  `cone`, `bolt`). For an air charge, draw a target ring at the aimed point in `updateSkillGuide`
  (main.js), tinted with the skill's colour.
- **Pose**: `PlayerModel` in characters.js reads `playerModel.bladeArt = { phase, t, air, time }`
  (set in main.js) and poses in its own method (`poseBladeArt`), tilting the held sword relative to
  its rest rotation. Face the cut direction (`ux`, `uz`) while it runs. Skip the pose while paddling.
  For a new skill, start from the pose library in `references/poses.md`: the key art's gather,
  ascend, spear throw, bow draw, overhead cast, shield brace, spin slash and dash lean. It gives
  joint values already converted to the game rig, the rig's sign conventions, and where each pose's
  effects belong.
- **Sound**: map the kind in the `'skill'` sound table and each phase on its own event (`draw` for the
  stance, `shoot` for the dash, `boom` for the cut).
- **Icon**: `GLYPHS[id]` in `src/ui/skillbar.js`, an SVG path on a 24×24 viewBox coloured by
  `var(--glyph)`. Use bold filled shapes (`style="fill:var(--glyph);stroke:none"`) that read at slot
  size, such as a crescent slash or a four-point star, plus a few short strokes. Thin outlines and
  busy ray fans were rejected twice.

## 6. Tests

Add a suite per skill family (see `tests/blade-arts.test.js`). Use `new Game({ seed: 1 })`, turn off
spawn timers, set `progress.level`, raise Spirit, learn the skill with `ranks.set(id, 1)`, and step
`g.tick(0.02)`. Cover:

- the phase order from the emitted events, and that the player stays put in the stance;
- immunity and no falling during an air charge, with the aim following `adjustBladeArt`;
- hits: a creature on the path is struck once (wrap `g.actives.hit` to record hits); torn ground
  that should heal is gone again after its time;
- the mana order between tiers and the rank scaling;
- the aim preview shape from `skillShape`.

Run vitest from PowerShell at `D:\Code\GameDev\survival-craft` (`npx vitest run tests/<file>`).
The Git Bash `/d/` path breaks the config.

## 7. Seeing it in the game

Tests cannot show how an effect looks. Check every visual change in the Browser pane:

- Start the `dev-still` launch config (no hot reload: stop and start it to pick up edits) and open a
  `*.localhost` name with `?play`. Hide `#front` and `#menu`, then call
  `__emberglade.setPaused(false)`. Never sign in.
- A hidden pane barely renders, and its screenshots are stale. Freeze the game (`g.tick = () => {}`
  after keeping `orig = g.tick.bind(g)`), patch `SkillFx.prototype.update` to capture the instance
  and scale its dt, and step game and effects together by hand. To see a real frame, grab the renderer
  through `scene.onBeforeRender`, render, and lay `canvas.toDataURL()` over the page as an `<img>`
  before the screenshot.
- Face open ground (`__emberglade.setView(yaw, pitch)`) so trees don't hide the effect. One beat can be
  fired straight from its method (`fx.bladeFinale({ tx, ty, tz, burst }, BLADE_LOOKS-like palette, cy, size)`).
- Afterwards, always remove the overlay, `delete g.tick`, and reset the dt scale. The user watches and
  plays in this pane.

## 8. Working in this repo

- Files are CRLF (main.js and characters.js are LF). The Edit tool keeps line endings. For scripted
  edits, write a Python patch script to the scratchpad that reads and writes with `newline=''`, asserts
  every anchor matches exactly once, and leaves no stray bare `\n`.
- Other sessions edit the same tree. When committing, stage only your own hunks (filter
  `git diff -U0` and pipe it into `git apply --cached --unidiff-zero`), and never stage early.
- The user often writes in Taglish, with reference images. Take the look from the picture, keep the
  skill's own theme colours unless told otherwise, and say which moment an effect is attached to
  (stance, dash, cut, landing), so it can be moved.

## 9. Sword blows and the sky dive

Both are drawn in skillfx.js from plain game events, with no skill node.

- **Every melee weapon has a look**, in `MELEE_FX_THEMES`, keyed by item id. `primary` and `accent`
  are its colours and `scale` its size. `style` is what the blow adds, taken from the item's `hint`
  text and drawn by `weaponTouch`: `ember`, `frost`, `gold`, `silver`, `venom`, `tide`, `storm`,
  `rune`, `abyss`, `eclipse`, `sovereign`, `beast`, `nature`. `arc` adds the wide sweep over the
  ground (blades that cleave), `wave` throws a crescent on past the blow (only where the hint
  promises waves or arcs), `dark` lays a shadow behind the cut, `double` cuts twice.
- A new weapon gets a theme entry in the same change. A hint that names an element ("icy arcs",
  "eclipse blade waves") must be matched by its `style`. `tests/dive-and-blades.test.js` runs every
  melee weapon and fails if one draws nothing or leaves something behind.
- Each swing's cut is `cut()` between hero and foe, tilted by `SLASH_COMBO` so a run of swings does
  not repeat. Keep a touch small and at the point struck: swings come every 0.3 s.
- **The sky dive** (double tap of Space in flight, `Game.soarDropping`): the game emits `soardive`
  when it starts and `soarimpact` with `dive: true` when it lands. `diveStart` flashes and lights a
  rune seal on the ground below, `updateDive` leaves fine concentric rings under the diver (a tunnel
  they fall through), streaks and crackle, and grows the seal as they near it; `diveImpact` is the
  landing (flash, star, beam, dome, seal, crawling lightning). Colours are `DIVE_LOOKS` (`sky`, or
  `fire` for one who walks in fire). The diver goes head-first while high (`soarDive`, `flyTargetPitch` in characters.js) and turns
  upright into the drop stance in the last 7 tiles: the stance was asked for earlier, so keep both.
- Tunnel rings are fine lines (`thinRingGeometry`), three at a time. Thick rings read as a target, not speed.

Taught from: https://www.instagram.com/reels/DfmiemmOAxZ/ (Arcane Vortex mod showcase: winged dive
through rings, ground seal, dome, sky beam, star glints).
