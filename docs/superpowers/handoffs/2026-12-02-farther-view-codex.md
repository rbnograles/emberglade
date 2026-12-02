# Handoff: Farther view, project 2, Tasks 3–6 (for Codex)

You are picking up a plan that is about one third done. Read these three files first, in this order:

1. `docs/superpowers/specs/2026-12-02-farther-view-design.md`: what to build and the success criteria
2. `docs/superpowers/plans/2026-12-02-farther-view.md`: the task-by-task plan, with the test code and the
   implementation code for each step. **Follow it step by step.** The Results table at the top holds the
   numbers so far.
3. `docs/superpowers/plans/2026-12-02-smoothness-and-quality-governor.md`: project 1 (done). Read it for
   context on `Quality`, the perf probe and the benchmarks, and for the list of known test failures.

## Where things stand (2026-12-02)

| Task | State |
|---|---|
| 1. Benchmark script (`scripts/bench-chunks.mjs`) and baseline | **done**, on origin/main (1331318) |
| 2. Flight build budget (`src/render/build-budget.js`, `chunks.reachAhead`, `aheadTiles` per level) | **done**, on origin/main (81966bc). 30 fps reaches 102.7–109.8 tiles ahead (target 110; was 62). Accepted as is. |
| 3. Distant chunks (`src/render/distant.js`) | **not started**, except that Step 3 is already on disk: `ahead` in `src/render/chunks.js` line 40 is `export const ahead = ...`. That edit is **uncommitted**. Commit it with Task 3. |
| 4. The ring in the game, sized by quality level | not started |
| 5. No gaps: FarLand cut by both kinds of chunk, `FAR_RADIUS` 384, camera far 420, fog cap | not started |
| 6. Final check and verdict | not started |

The user works in Taglish (Tagalog and English). "smooth mesh lang minsan pag naka flight di na rerender ung
distant place" means: "sometimes, while flying, it's only the smooth mesh, and the distant places don't get
drawn". Task 2 fixed the flight half of that. Tasks 3–5 add detail on foot out to about 120 tiles, and make
sure nothing inside the fog is ever left undrawn.

## Rules for this repository (read before touching anything)

- **Work directly on `main`.** The user asked for this. Other agent sessions edit the same working tree and
  commit to `main` at the same time.
  - **Never stage ahead of time.** Another session's `git commit` once swept a staged delete of ours into
    its own commit. Add and commit in one command, naming only your task's files:
    `git add -- <paths> && git commit -m "..." -- <paths>`. Never `git add -A`, `git add .` or `git commit -a`.
  - Never revert, reformat or "clean up" files you did not change. `git status` will show many modified files
    that belong to other sessions. Leave them alone.
  - Before editing a shared file (`src/main.js`, `src/render/chunks.js`, `src/world/worldgen.js`), re-read
    the lines you are about to change. They may have moved.
- **Files are CRLF on disk** (`core.autocrlf=true`). `sed -i` and whole-file rewrites silently turn a file to
  LF. Make small, anchored edits that keep the line endings. New files may be LF (git normalises them).
- **Tests:** Vitest 5. On Windows, run it from PowerShell at the `D:\` path:
  `cd D:\Code\GameDev\survival-craft; npx vitest run tests/<file>.test.js`. From Git Bash with `/d/...`
  paths, every suite fails with "reading config".
  - Add `--silent=false` to see `console.log` from passing tests.
  - The main `vitest.config.*` excludes `.claude/**`. A clean worktree under `.claude/worktrees/` therefore
    finds no tests. Run it there with a local config that uses `configDefaults.exclude` only, via `--config`.
  - Stop any dev server before a full run. Under load, world-building tests can still hit the 30 s
    `testTimeout` and then pass alone.
- **Benchmarks** (headless, deterministic, seed 7). Run from the project root in Git Bash:
  ```
  node scripts/bench-chunks.mjs flight --fps 60 --adapt
  node scripts/bench-chunks.mjs flight --fps 30 --adapt
  node scripts/bench-chunks.mjs walk --distant 7     # needs src/render/distant.js (Task 3)
  ```
  The machine is shared, and other sessions' test runs add noise. Run each twice. Trust the median and
  p95, not the worst frame. Compare changes in alternating A/B runs.
- **Commit messages** end with the attribution line used in this repo's history
  (`Co-Authored-By: ...`), or with your own tool's equivalent.

## In-browser checks (Tasks 4 and 5)

- Start the dev server with **no hot reload**: `npx vite --port 5185 --strictPort --bypass-lock --config
  .claude/vite.still.mjs`. Port 5173 belongs to whichever session started it. This server caches modules,
  so **restart it after every edit** before judging a change.
  `.claude/` is git-ignored, so that config exists only in the user's own checkout
  (`D:\Code\GameDev\survival-craft`). In a fresh clone, plain `npx vite --port 5185` works the same way,
  except that it hot-reloads.
- Open a **never-used** `*.localhost` host name, for example `http://fv-codex1.localhost:5185/?play&perf`.
  Saves from other builds crash the page on load. `castle.localhost` is polluted. **Never clear
  localStorage**: it holds the user's worlds.
- The page opens on a sign-in screen (there is no guest mode). For local measuring only, hide it and
  unpause from the console:
  `document.getElementById('front').classList.add('hidden'); __emberglade.setPaused(false)`.
  Do **not** sign in or enter any credentials.
- Dev handles: `window.__game`, `window.__emberglade` (`game`, `chunks`, `camera`, `scene`, `setPaused`,
  `setView(yaw, pitch)`, which takes **numbers only**: anything else makes the camera NaN until reload),
  `window.__quality`, `window.__bench('flight'|'fight'|'town')`, and the `?perf` overlay (`#perf-overlay`).
- **Hold the quality level** before reading draw calls. The governor steps a slow page down to shadows-off
  within seconds: `__quality.frame = () => false; __quality.index = 7`.
- The renderer: `__emberglade.scene.onBeforeRender = (r) => { window.__R = r; __emberglade.scene.onBeforeRender = () => {}; }`,
  then `__R.info.render.calls`, `.triangles`, `__R.info.memory.geometries`.
- Teleport: set `game.player.x`, `.z` and `.y = game.topAt(x, z)`. The City of Beginning is at
  `game.gen.beginningCity.{x, z}`. The dev plane is `game.devPlane()` (call it again to land). Move it with
  `game.vehicle.x += n` together with `game.player.x += n`.
- A browser tab that is hidden or behind other windows runs at 3–16 fps. **Its frame times are meaningless.**
  Draw calls, triangles, geometry counts, shader programs and screenshots are still valid. Use the headless
  benchmark for timings.
- The user sometimes watches or plays in the same browser page. If they take it over, stop driving it. Say
  what you faked (for example, the hidden sign-in screen).

## Task notes beyond the plan

**Task 3 (distant chunks)**
- The plan's code for `src/render/distant.js` and `tests/distant.test.js` is complete. Facts already checked:
  - `world.set(x, z, obj)` exists and fires `onChange`.
  - `buildTerrain()` parts are `{ pos, norm, col, idx }` (plus `rock` and `lip` for the land), so
    `t.water.pos.length === 0` means no water.
  - `roofItem(id)` gives the model id that `Chunks.buildObjects` uses.
- `DistantChunks` reuses `chunks.terrainMat` and `chunks.objectMat`. Those carry the see-through dither and
  wind shader patches, which is fine. Do not create a new material per chunk.
- Acceptance: the `walk --distant 7` reach median ≥ 112 tiles, and distant ms p95 ≤ 3.

**Task 4 (ring in the game)**
- `distantRadius` per level index 0..7 is `0, 0, 0, 0, 5, 7, 7, 7`, and `distantMs` is `0, 0, 0, 0, 1.5, 2, 2, 2`.
  Levels 0–3 cut the resolution. The test in the plan checks the ring is cut first.
- Call `distant.update(...)` **after** `chunks.update(...)` in `step()` (`src/main.js`, near the line
  `const buildMs = game.flying ? flightBudget(...)`), and before `farLand.update(...)`. That order is what
  guarantees no hole on a swap.
- Turn the ring off in the air (radius 0 while `aloft || airView > 0.05`).
- `builtOut` (the haze) must use `Math.max(chunks.reach ?? 0, distant.reach)`.
- Add `distant` to the `window.__emberglade = { ... }` dev object.
- Pass marks: the ring adds ≤ 400 calls in open country, the City of Beginning stays at or under 973 calls
  at level 7 (project 1 measured 649), and there are no holes while walking 80 tiles.

**Task 5 (no gaps)**
- `FarLand`'s `built(cx, cz)` callback must check **both** `chunks.map` and `distant.map`, and its version
  argument must change when either does: `chunks.version + distant.version`. Construct `distant` before
  `farLand` in `main.js`.
- `Sky.update(...)` gains a last parameter, `fogLimit`, called with `FAR_RADIUS - 24`. `FAR_RADIUS` becomes 384,
  and the camera far plane (`new THREE.PerspectiveCamera(35, 1, 0.5, 300)` in `main.js`) becomes 420.
- Time one FarLand rebuild headless (97 × 97 samples). If an `update()` call takes over 4 ms, lower `ROWS`
  from 9 to 6.
- `tests/dressing.test.js` already asserts things about `FAR_RADIUS`; the plan's new tests are appended
  there. If `Sky` needs `document` in Node, stub it as `tests/fx-programs.test.js` does.

**Task 6 (final check)**
- Known failures on `main` without this work: 14 test files and about 19–24 tests, mostly world-generation
  tests that time out under load or expect the old world, plus `tests/twelve.test.js` (two, from earlier
  work). Treat a failure as yours only if a clean worktree of the commit before your work passes it. Rerun a
  timed-out test alone before deciding.
- Write the verdict into the plan file (`## Verdict`): one line per success criterion, PASS or FAIL with
  numbers. Say plainly what was not verified (for example, a real phone).

## When you finish

- Commit each task separately (code, tests and the plan's Results table row together), then
  `git fetch && git rebase origin/main` if needed, and `git push origin main`.
- Report back:
  - the commit hashes
  - the Results table rows
  - the verdict lines
  - anything you skipped or could not check, and why
