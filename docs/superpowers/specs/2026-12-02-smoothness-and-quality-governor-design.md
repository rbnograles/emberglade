# Smoothness and quality governor (project 1 of 3)

Date: 2026-12-02
Status: approved design, awaiting implementation plan

## Context

The player wants three things, built in this order, each with its own spec:

1. **Smoothness and an automatic quality governor** (this spec)
2. Farther view distance: a middle ring of simplified chunks between the built chunks and `FarLand`
3. Better atmosphere: height fog tinted by the sky, haze past the middle ring, sun glow, water

Project 2 depends on this one. A farther view is only stable once chunk building leaves the main thread.

Where the player feels stutter today: **flying / fast travel**, **fights and crowds**, **towns and castles**.
Walking into new land on foot is not reported as a problem.

Targets: **60 fps on desktop, a steady 30 on touch devices**. Strong machines climb toward their chosen
preset; weak ones scale down on their own.

### What the code does now

- `src/render/chunks.js` `Chunks.update()` builds missing chunks on the main thread: 2 per frame on foot,
  8 when flying, within a 4–5 ms budget (`src/main.js` ~line 2749). Radius is `RADIUS = 3` on foot and
  `FLY_RADIUS = 8` in the air.
- `buildTerrain(gen, cx, cz)` in `src/render/terrain.js` depends on the generator (`gen.tile`), on
  `world/columns.js` and `world/blocks.js`, and on colour tables. It does not touch the scene.
- `Chunks.buildObjects(c)` reads live world state heavily (`world.get`, `cell`, `getFloor`, `getRoof`,
  `seatsAt`, `torchesIn`).
- `src/render/resolution.js` is the only adaptive control. It changes the pixel ratio in steps of 0.15
  down to 0.5 when frames average over 40 ms across 2 s, and sharpens again after two judgements under 20 ms.
- `settings.graphics` is `low | balanced | high` (`src/settings.js`). `src/main.js` ~line 261 turns it into
  pixel density and shadows on or off.
- `src/render/skillfx.js` creates new `MeshBasicMaterial` / `MeshLambertMaterial` instances on most casts
  (`glow()`, `stoneOf()`, `markOf()` and inline `new` calls) and disposes them afterwards. A new material
  can mean a new shader program, compiled mid-fight.

## Goals

- Measurable gains in the three scenarios that stutter: flying, a crowd fight, a castle town.
- No new way for the game to break. Every new path has a fallback to today's behaviour.
- One governor that decides resolution, view radius, shadows and effect density together, inside the
  ceiling set by the player's preset.

## Non-goals

- A farther view on foot (project 2), and atmosphere changes (project 3).
- Moving object or roof meshing off the main thread.
- Rewriting creature rigs or animals.

## Design

### 1. Performance probe (dev only, built first)

- `src/render/perf-probe.js`: collects frame times in a ring buffer and reports the average, the 95th
  percentile, the 99th percentile and the worst frame. Each frame it also records `renderer.info.render.calls`,
  `renderer.info.render.triangles`, and the ms spent in `chunks.update` and in uploads.
- A small overlay, shown only on dev pages or behind a URL flag (`?perf`), never in a normal game.
- Three repeatable benchmark scenarios, run through dev hooks in the Browser pane:
  - **flight**: a fixed route on a fixed seed, at full plane speed, for 30 s
  - **fight**: a fixed crowd of creatures spawned around the player, with a scripted cast loop for 30 s
  - **town**: standing, then turning the camera slowly, in a dense castle town for 20 s
- Each scenario prints one summary line (avg / p95 / p99 / worst ms, peak calls, peak triangles).
- A baseline is recorded at the start of the plan. Every later step re-runs the scenarios. A change that
  does not move its scenario's p95 or p99 is reverted or dropped.

### 2. Terrain built on a background thread

- `src/render/terrain-worker.js`: a module Web Worker. It builds its own generator from the world seed and
  world type (the same constructor the game uses), and runs `buildTerrain(gen, cx, cz)` unchanged.
- The worker receives mining and block edits as they happen (the same events `world.onChange` already
  raises), so its column state matches the main thread's. A chunk's request carries an edit version, and a
  result built from an older version is thrown away and requested again.
- It returns `{ pos, norm, col, idx, sway, rock, lip }` for land, water and lava as transferable typed
  arrays. The main thread only calls `toGeometry` and adds the meshes to the scene.
- **Upload budget:** at most a set number of chunk uploads per frame (start at 2, 4 when flying), so a
  burst of finished chunks does not land in one frame.
- **Objects and roofs** stay on the main thread. They are built after the chunk's terrain arrives, and their
  building is spread across frames using the existing `ms` budget.
- **Flying prefetch:** the missing-chunk list is sorted by distance with chunks ahead of the velocity
  weighted first, so the plane flies into built ground.
- `this.reach` keeps its meaning (how far out the world is fully built), so the sky haze still draws back
  only as chunks arrive.
- **Fallback:** if the worker fails to start, throws, or does not answer within a timeout, `Chunks` switches
  for the rest of the session to today's main-thread path. Tests and headless runs use the main-thread path.
- **Correctness:** a test builds a set of chunks both ways, including chunks with mined columns, and requires
  the arrays to be identical.

### 3. Fights: no new materials mid-fight

- `skillfx.js` takes its materials from a cache keyed by (kind, colour, opacity, flags). Effects that fade
  hold their own opacity through a per-effect copy taken from a small pool, never from a fresh `new`.
- Shared geometries (`ringGeometry`, `puffGeometry`, `cubeGeometry`, `crystalGeometry`) stay shared. Inline
  geometry built per cast is cached where its shape does not change.
- **Shader warm-up:** at load time, one hidden instance of each effect material is rendered with
  `renderer.compile(scene, camera)`, so no program compiles during play.
- **Effect cap:** the governor's effect density sets how many live particles and effects there can be.
  Over the cap, the oldest cosmetic pieces end early. Hit markers and aim guides are never cut.

### 4. Towns: led by the measurements

- Measure the town scenario first and fix only what it shows. The expected suspects, in order:
  - shadow casting by every object mesh (limit casting to chunks near the player)
  - draw calls from per-chunk object, roof and storey meshes
  - point lights from fires and torches (`effects.js`), each one adding cost to every lit material
- Each fix is its own step with its own before-and-after numbers.

### 5. Quality governor (replaces `resolution.js`)

- `src/render/quality.js` exports a `Quality` class with the same `frame(ms)` contract as `Resolution`. It
  returns true when the level changes, and exposes the current **level** as a plain object:
  `{ scale, radius, flyRadius, shadows, shadowSize, effects }`.
- **Levels** are an ordered list from lowest to highest. The player's preset (`low | balanced | high`) is the
  ceiling, and the governor moves only at or below it. `high` starts at its ceiling. `balanced` and `low` also
  start at theirs, so a capable device never looks worse than today.
- **Target frame time:** 16.7 ms on desktop, 33.3 ms on touch. Touch is detected with
  `matchMedia('(pointer: coarse)')`, as `ui/bigmap.js` already does.
- **Stepping:** judged over 2 s windows, as today. Too slow (average over 1.15× the target, or p95 over 1.6×)
  steps down one level. Room to spare (average under 0.75× the target) twice in a row steps up one level.
  Frames over 250 ms and hidden-tab gaps are ignored, as today.
- **Order of cuts when stepping down:** effect density, then shadow size, then resolution scale, then view
  radius, with shadows off last. Stepping up restores them in reverse.
- **Cooldown:** after any change, no further change for 4 s, and no step up while a fight is on (enemies
  engaged), so quality does not flicker in combat.
- **Wiring:** `main.js` reads the level instead of `resolution.scale`, and passes `radius` and `flyRadius` to
  `chunks.update`. On foot the radius never goes above today's `RADIUS = 3`, because a larger one is
  project 2. In the air it never goes above today's `FLY_RADIUS = 8`. The settings menu stays unchanged:
  the preset is the player's ceiling.
- `resolution.js` has no tests today; `Quality` gets its own (see Testing).

## Error handling and stability

- Every new path falls back to today's behaviour: the worker falls back to main-thread building, a material
  missing from the cache is created and then cached, and a governor exception logs once and keeps the
  last good level.
- Nothing persists. Levels are worked out afresh each session, and no save data changes.
- Shared working tree: edits to `main.js` and `chunks.js` stay small and surgical, because other sessions
  edit those files at the same time.

## Testing

- Unit: the `Quality` stepping rules (window, thresholds, cooldown, ceiling, order of cuts, touch target).
- Unit: the worker's `buildTerrain` arrays match the main-thread arrays for the same chunks, including
  chunks with mined columns.
- Unit: the skill-effect material cache returns the same material for the same key, and a cast creates no
  new material once warmed up.
- Benchmarks: the flight, fight and town scenarios before and after each step, with the numbers written
  into the plan as each step lands.
- Run Vitest from PowerShell at `D:\`, with the dev server stopped for full runs.

## Success criteria

- **Flight:** p99 frame time down by at least a third from baseline on the same machine, and no frame
  spent building chunks over 6 ms.
- **Fight:** no shader compiles after load (checked with `renderer.info.programs.length` staying flat),
  and p99 down from baseline.
- **Town:** draw calls or p95 down from baseline, or a written note that the town is already within target.
- **Touch** (phone emulation in the Browser pane): the governor settles at a level that holds about 30 fps
  and does not flicker between levels.
