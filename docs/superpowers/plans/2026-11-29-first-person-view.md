# First-Person View Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Minecraft-like first-person mode with a top-right toggle beside fullscreen, centred targeting, desktop pointer-lock/touch look, a lower-right held-item model, and support while riding existing vehicles.

**Architecture:** Keep one Three.js camera and add an explicit session-only view-mode controller. Put first-person camera math and the camera-mounted held-item model in a focused render module, then select either the existing orbit path or the first-person path from `main.js`; all world actions continue through the existing raycaster and game rules.

**Tech Stack:** JavaScript ES modules, Three.js 0.187, Vite 8, Vitest 5, CSS.

**Spec:** `docs/superpowers/specs/2026-11-29-first-person-view-design.md`

## Global Constraints

- The HUD order is exactly `[Day and time] [First person] [Fullscreen] [Menu]`; the first-person button sits immediately left of fullscreen.
- Desktop toggle is `V`; desktop look uses pointer lock; touch look keeps the existing one-finger drag controller.
- First-person aiming always uses screen centre `(0, 0)` and preserves all existing reach and action rules.
- View mode is session state and a fresh load starts in third-person.
- Do not add dependencies or change save data, tool balance, vehicle movement, tank cannon behavior, inventory layout, or item art.

## Review Focus

- Pointer lock can be denied or lost: first-person must stay selected, the UI must remain usable, and clicking the world must allow a retry.
- Opening any menu, map, sheet, journal or inventory must hide the crosshair and release pointer lock without silently switching view mode.
- Touch taps used for world actions must not displace the fixed first-person aim; one-finger drag must still turn the camera.
- Enclosed and open vehicles must both produce a usable eye position while the world player model remains hidden.
- Rapid toggling near cave walls must restore the prior third-person yaw, pitch, distance and FOV without leaving the peek shader or character visibility in the wrong state.

---

### Task 1: View-mode state, HUD toggle and crosshair

**Files:**
- Create: `src/ui/view-mode.js`
- Modify: `index.html:28-30`
- Modify: `src/ui/style.css:273-276,783-791`
- Modify: `tests/ui.test.js`

**Interfaces:**
- Consumes: a game canvas, the `#btn-view` button, `#crosshair`, and a document-like pointer-lock owner.
- Produces: `createViewMode({ canvas, button, crosshair, documentRef, onChange })` returning `{ active, toggle(), set(active), updateBlocked(blocked), reset(), requestPointerLock() }`.

- [ ] **Step 1: Write failing view-mode tests in `tests/ui.test.js`**

Add plain fake elements/document objects and tests named:

- `starts in third person and toggles button and crosshair state`
- `releases pointer lock while blocked without leaving first person`
- `resets to third person and tolerates rejected pointer lock`

Assert `aria-pressed`, `.active`, `.hidden`, `exitPointerLock()` and `requestPointerLock()` behavior rather than source text.

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `npm test -- tests/ui.test.js`

Expected: FAIL because `src/ui/view-mode.js` does not exist.

- [ ] **Step 3: Implement `createViewMode(...)` and the HUD elements**

Create the session-only controller in `src/ui/view-mode.js`. In `index.html`, add `#btn-view` immediately before `#btn-full`, with a reticle/eye-level SVG, tooltip `First-person view (V)`, `aria-label="First-person view"`, and `aria-pressed="false"`; add `#crosshair` after the HUD. Match fullscreen dimensions, focus/hover styling and coarse-pointer 30px sizing, with accent color/border for `#btn-view.active`. Crosshair is a small high-contrast four-arm reticle and ignores pointer events.

- [ ] **Step 4: Run the focused tests and verify GREEN**

Run: `npm test -- tests/ui.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/view-mode.js index.html src/ui/style.css tests/ui.test.js
git commit -m "feat: add first-person view controls"
```

### Task 2: First-person camera pose and centred aiming

**Files:**
- Create: `src/render/firstperson.js`
- Modify: `tests/ui.test.js`

**Interfaces:**
- Consumes: Three.js camera/vector objects, `{ x, y, z }` player position, yaw, pitch, and optional `VEHICLES[kind]` metadata.
- Produces: `FIRST_PERSON_FOV`, `aimNdc(firstPerson, mouse)`, and `placeFirstPersonCamera(camera, player, yaw, pitch, vehicleSpec)`.

- [ ] **Step 1: Write failing camera behavior tests**

Use a real `THREE.PerspectiveCamera` and literal expected coordinates. Add tests named:

- `uses the screen centre only in first person without mutating mouse aim`
- `places the first-person eye at player head height and looks along yaw and pitch`
- `adds the ridden vehicle seat height to the eye`
- `clamps pitch short of turning the camera upside down`

The screen-centre assertion must equal `{ x: 0, y: 0 }`; the ordinary mode result must preserve the supplied mouse coordinates.

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `npm test -- tests/ui.test.js`

Expected: FAIL because `src/render/firstperson.js` does not exist.

- [ ] **Step 3: Implement the camera helpers**

Set `FIRST_PERSON_FOV = 72`, normal eye height to `1.42`, and clamp pitch to `[-1.48, 1.48]`. `placeFirstPersonCamera(...)` must set camera position, orientation and FOV from player/vehicle state without allocating per frame; use `vehicleSpec?.seat ?? 0` as the vehicle lift.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm test -- tests/ui.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/render/firstperson.js tests/ui.test.js
git commit -m "feat: add first-person camera pose"
```

### Task 3: Camera-mounted held-item model

**Files:**
- Modify: `src/render/firstperson.js`
- Modify: `tests/ui.test.js`

**Interfaces:**
- Consumes: `itemModels`, item id, `isTool`, swing progress, camera.
- Produces: `FirstPersonItem` with `setHeld(id, isTool)`, `startSwing()`, `update(dt)`, and `dispose()`; exposes one `THREE.Group` attached to the camera.

- [ ] **Step 1: Write failing held-item tests**

Build a tiny real voxel model fixture and add tests named:

- `hides with no held item and reuses geometry for the same item`
- `places tools in the lower-right camera corner`
- `animates a swing and returns exactly to the resting pose`
- `never renders in third person when its camera group is disabled`

Assert group/mesh visibility, stable geometry object identity, literal rest position, and the final rotation after `update()` completes.

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `npm test -- tests/ui.test.js`

Expected: FAIL because `FirstPersonItem` is not exported.

- [ ] **Step 3: Implement `FirstPersonItem`**

Use `toGeometry()` with an internal `(id,isTool)` geometry cache. Attach the group to the camera, set `renderOrder` and materials so the view model is not hidden by nearby terrain, position the rest pose in the lower-right, and animate only presentation state. Do not change `PlayerModel` item state or game inventory state.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm test -- tests/ui.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/render/firstperson.js tests/ui.test.js
git commit -m "feat: render held items in first person"
```

### Task 4: Integrate first-person play, vehicles and reset paths

**Files:**
- Modify: `src/main.js:38-50,152-166,240-368,370-470,476-595,785-810,973-1027,1058-1200,1236-1273,1362-1368`
- Modify: `tests/ui.test.js`
- Modify: `README.md:1-65`

**Interfaces:**
- Consumes: `createViewMode`, `aimNdc`, `placeFirstPersonCamera`, `FirstPersonItem`, existing `VEHICLES`, camera goals, input handlers and action raycaster.
- Produces: complete `V`/button/pointer-lock/touch first-person gameplay; no new public game/save API.

- [ ] **Step 1: Add failing integration-boundary tests**

Extend the view helper tests to cover the integration decisions that can be tested outside the browser:

- `keeps first-person selected through a blocked panel and reacquires on request`
- `reset restores third person after faint or title transition`
- `centred aim remains centred after a touch tap updates the stored cursor`
- `open and enclosed vehicle specs both use their seat while hiding the player model`

The last assertion uses a small exported pure helper `firstPersonPresentation(active, vehicleSpec)` returning `{ hidePlayer, eyeLift }`.

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `npm test -- tests/ui.test.js`

Expected: FAIL because `firstPersonPresentation` and integration behavior are incomplete.

- [ ] **Step 3: Wire input and UI in `src/main.js`**

Import the new modules; instantiate the view controller and held item. Bind `#btn-view` and non-repeating `KeyV` to `toggle()`. In first-person, plain mouse movement applies `movementX/Y` to `yawGoal`/`pitchGoal`, canvas click retries pointer lock, wheel zoom is ignored, and right click remains secondary action. Existing third-person right-drag and zoom stay unchanged.

- [ ] **Step 4: Select centred targets and camera path**

Pass `aimNdc(view.active, mouse)` to `raycaster.setFromCamera`. In the frame camera section, branch before orbit/underground blending: first-person calls `placeFirstPersonCamera(camera, p, yawGoal, pitchGoal, riding && VEHICLES[riding.kind])`; third-person runs the current camera code unchanged and restores its stored FOV. Disable the see-through peek in first-person, face the player/vehicle consistently with view-relative movement, and keep placement direction tied to the view.

- [ ] **Step 5: Integrate visibility, held animation and blocking/reset behavior**

Hide `playerModel.group` whenever first-person is active, regardless of open/enclosed vehicle. Keep `FirstPersonItem` synchronized with `game.held`, tool/weapon status and swing events. Treat pause, front door, inventory, map, sheet and journal as blocked: release pointer lock and hide crosshair but retain mode. Call `reset()` on `faint`, relocation startup and return to title. Ensure the original orbit goals and 35-degree FOV are intact when returning to third-person.

- [ ] **Step 6: Update player documentation**

Add first-person to the feature list and controls table, document `V`, pointer-lock mouse look, the top-right phone button, centred crosshair and vehicle behavior. Correct the stale phone copy from two-finger turning to one-finger drag.

- [ ] **Step 7: Run focused and full automated verification**

Run: `npm test -- tests/ui.test.js`

Expected: PASS.

Run: `npm test`

Expected: all suites PASS with no warnings or unreported failures.

Run: `npm run build`

Expected: Vite production build succeeds.

- [ ] **Step 8: Run browser checks at desktop and phone sizes**

Start `npm run dev -- --host 127.0.0.1`, open `/?play`, and verify: HUD order and active state; `V`; button; pointer capture/release/retry; centred mining/placing/attacking; held item and swing; panels/maps; caves; underwater; boat, submarine, trail cart, motorbike, car, tractor and tank; third-person restoration; landscape phone one-finger drag and button reachability. Record any browser console error as a failure.

- [ ] **Step 9: Commit**

```bash
git add src/main.js src/render/firstperson.js src/ui/view-mode.js index.html src/ui/style.css tests/ui.test.js README.md
git commit -m "feat: add first-person gameplay"
```

### Task 5: Final regression and scope audit

**Files:**
- Modify only files needed to fix a regression found by this task.

**Interfaces:**
- Consumes: completed Tasks 1-4.
- Produces: verified feature with no unrelated gameplay or save-format changes.

- [ ] **Step 1: Inspect the complete diff against the approved spec**

Run: `git diff main...HEAD --stat` and `git diff main...HEAD` (or the equivalent range for the execution branch).

Expected: only first-person UI, camera/presentation integration, tests and documentation; no inventory, cannon, quest, castle, item-art or save-schema changes.

- [ ] **Step 2: Re-run clean verification**

Run: `npm test && npm run build`

Expected: all tests and build PASS from a clean process.

- [ ] **Step 3: Commit any verification fixes**

```bash
git add <only-files-fixed>
git commit -m "fix: harden first-person view"
```

Skip this commit when no files changed.
