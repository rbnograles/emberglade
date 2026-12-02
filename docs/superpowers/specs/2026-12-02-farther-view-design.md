# Farther view: detail that keeps up, and reaches about twice as far (project 2 of 3)

Date: 2026-12-02
Status: approved design, awaiting implementation plan
Follows: `2026-12-02-smoothness-and-quality-governor-design.md` (project 1, done)

## What the player sees today

| Distance from the player | Drawn by |
|---|---|
| 0 to about 56 tiles on foot (chunk radius 3), about 136 in the air (radius 8) | full chunks (`render/chunks.js`) |
| beyond, out to 256 tiles | `FarLand` (`render/farland.js`): one height every 8 tiles, map colours, no trees, buildings or water detail |

The player's report: **"smooth mesh lang minsan pag naka flight di na rerender ung distant place"**. While
flying, the distant places sometimes show only the smooth far mesh, because the full chunks have not been built.
The smooth mesh itself is fine with the player in the far distance.

Measured with the headless flight benchmark (72 tiles a second, `chunks.reach`, which is the distance to the
nearest chunk still missing):

| Frame rate | Flight build budget | Detail reaches |
|---|---|---|
| 60 fps | 1 ms (project 1: one chunk a frame) | 124 tiles |
| 30 fps | 1 ms | **62 tiles** |
| 30 fps | 5 ms (before project 1) | 96 tiles |

Project 1's one-chunk-a-frame flight budget keeps up at 60 fps but falls behind on a slower device. This
project fixes that first.

## Goals

1. Detail keeps up in flight at both 30 and 60 fps: **at least 110 tiles ahead** of the plane at the top
   quality level, measured by the benchmark.
2. On foot, detail reaches **about 120 tiles** (twice today) at the top quality level. Lower levels reach less.
3. No visible gaps: wherever the fog lets the eye reach, something is drawn.
4. Frame cost stays within project 1's targets. The quality governor still holds 60 fps on desktop and 30 on touch.

## Non-goals

- Making the far mesh blocky or more detailed. The player is fine with it smooth.
- Creatures, villagers, animals or effects in the distant ring.
- Atmosphere (fog colour, haze, sun glow, water look): that is project 3.

## Design

### 1. Flight build budget follows the need

`chunks.update` takes a frame budget in ms. Today, in flight, that is a fixed 1 ms (one chunk a frame). It becomes:

- **target:** how far ahead detail should reach, from the quality level (`level.aheadTiles`, 112 at the top).
- **ahead reach:** the distance to the nearest missing chunk within a 60° cone in the direction of travel
  (`chunks.reachAhead`, set by `update()` like `reach`).
- Each frame, the budget is 1 ms while ahead reach ≥ target. When it is short, the budget is
  `min(cap, 1 + (target - aheadReach) / 8)` ms, where `cap` is 6 ms on desktop and 10 ms on touch. Touch frames
  are 33 ms, so it can spend more per frame and still build about as much per second as a 60 fps desktop.
- On foot nothing changes (4 ms, 2 chunks).

Benchmark acceptance: at 30 and 60 fps, the median ahead reach is at least 110 tiles, and chunk work p95 is at
most 10 ms at 60 fps and at most 16 ms at 30 fps.

### 2. A ring of distant chunks

A **distant chunk** is a cheap stand-in for a full chunk, built for chunks past the full radius:

- **What it has:** the ground (`buildTerrain`'s land), the water surface (opaque, in its depth colour, no
  animated swell), and the **ground-level objects and roofs**: trees, rocks, walls, houses with their roofs, and
  castle towers to their first storey. All of these merged into at most **3 meshes**: land, water, objects.
- **What it does not have:** upper storeys and their roofs as separate pieces, vines, fires, chests, seats,
  shadows (neither casting nor receiving), the see-through circle, and click or aim targets (`nearMeshes` never
  returns them).
- **Ring sizes by quality level** (`level.distantRadius`, in chunks): top levels 7 (about 120 tiles), middle 5,
  lowest 0 (no ring: today's view). On foot only; in the air the full radius is already 8.
- **Building:** distant chunks are built only with time left over after full chunks, nearest first (ahead
  first while travelling), with their own budget (`level.distantMs`, 2 ms at the top).
- **Swapping:** when a chunk comes inside the full radius, its full chunk is built first and the distant one
  is removed in the same frame. There is never a frame with neither. A distant chunk outside `distantRadius + 1`
  is let go.
- **Edits:** a change to the world (mining, building) marks the distant chunk for rebuilding, the same way
  `dirty` marks full chunks. It is rebuilt with distant-chunk time, nearest first.
- **Code:** a new `render/distant.js` holds the `DistantChunks` class (map, update, build, dispose). It reuses
  `buildTerrain`, `toGeometry` and the object-model merging from `chunks.js`. `buildObjects` is split, so the
  ground-level part can be called for a distant chunk without the storeys, vines, fires and chests.

### 3. No gaps

- `FarLand`'s holes are cut where a **full or distant** chunk is built. `built(cx, cz)` checks both maps, and the
  version it watches changes when either changes.
- `FAR_RADIUS` grows from 256 to 384 tiles (`FAR_STEP` stays 8, so 97 × 97 samples). The camera's far plane
  goes from 300 to 420. In flight, the fog's far distance is capped at `FAR_RADIUS - 24`, so the edge of the
  far mesh is always inside thick fog.
- The FarLand rebuild already runs a few rows a frame. With more rows, `ROWS` is tuned so a rebuild still
  finishes before the plane crosses the next 32-tile snap: at 72 tiles a second that is under 0.4 s.

## Error handling and stability

- The distant ring is optional at every level: `distantRadius: 0` gives exactly today's view. The governor
  shrinks it before cutting resolution or the full radius.
- A distant chunk that throws while building is logged once and left as far mesh. It is not retried until the
  world there changes, so a bad chunk cannot stall every frame.
- Memory: at radius 7, a distant ring is about 15 × 15 − 7 × 7 = 176 chunks of about 3 small meshes each. The
  benchmark records the geometry count (`renderer.info.memory.geometries`) before and after.

## Testing

- Unit:
  - The flight budget rule (target, cone reach, cap per device).
  - The distant chunk map: which chunks are distant at a given position and radius, and the swap order
    (full first, then the distant one goes).
  - A distant chunk's meshes: count ≤ 3, no shadows, and not returned by `nearMeshes`.
  - FarLand cuts holes for distant chunks too.
- Benchmarks (headless):
  - flight at 30 and 60 fps: ahead reach median and minimum, chunk work avg / p95 / p99
  - a walking route at 60 fps: detail reach on foot, distant-chunk work per frame
- In the Browser pane: draw calls, triangles and geometries in the City of Beginning and in open country, with
  the ring at 0, 5 and 7, and a screenshot from on foot looking across a valley.

## Success criteria

- Flight: median ahead reach of at least 110 tiles at both 30 and 60 fps.
- On foot, at the top level: detail (full or distant) reaches at least 112 tiles once settled.
- The draw calls added by the ring at radius 7 in open country are at most 400. In the City of Beginning, total
  calls with the ring are at most 1.5 times project 1's figure.
- No frame where a chunk position inside the fog has neither a chunk nor far mesh (unit-tested on the index rule).
