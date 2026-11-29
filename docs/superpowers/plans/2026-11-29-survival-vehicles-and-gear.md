# Survival, Vehicles, and Gear Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add safe random starts, recency-based recovery checkpoints, tiered/enhanceable gear stats, real-scale fuelled and repairable vehicles, one craftable light aircraft, and current README screenshots.

**Architecture:** Keep `Game` as the owner of saved runtime state, but move new pure gear and vehicle rules into focused modules. Existing save objects migrate in the constructor, UI consumes public `Game` getters/actions, and rendering reads scale/footprint metadata from the same vehicle definitions used by gameplay.

**Tech Stack:** JavaScript ES modules, Three.js voxel models, Vitest, Vite, Playwright CLI.

**Spec:** `docs/superpowers/specs/2026-11-29-survival-vehicles-and-gear-design.md`

## Global Constraints

- Work on the current `main` checkout; preserve unrelated user changes.
- Follow strict red-green-refactor TDD for every production behavior.
- One tile is approximately one metre; target lengths are motorbike 2.2, buggy 3.2, tractor 4.0, car 4.5, boat 5.0, tank 6.5, submarine 8.0, and aircraft 9.0 metres with an 11.0-metre wingspan.
- Old saves must load without losing inventory, gear, progress, checkpoints, or vehicles.
- Development runtime has unlimited fuel; production runtime always consumes saved fuel.
- Sailboats never use fuel; all other finished vehicles do.
- Armor bonuses are fixed by family/tier, have ranks 0–3, and never modify permanent `Progress.stats`.
- Existing tool/weapon enhancements and first-person/cave camera behavior must remain unchanged.

## Review Focus

- A legacy or malformed save with missing/NaN vehicle and checkpoint fields must normalize without moving the player unexpectedly (Task 1 and Task 3 tests).
- Removing a bed/campfire or blocking a checkpoint after it was recorded must fall back to the next-most-recent valid checkpoint (Task 1 test).
- Fuel must charge only accepted movement distance, including partial movement against obstacles, and never charge idle frames (Task 3 test).
- A vehicle disabled over water or in the air must eject to a valid survivable position and remain repairable (Task 3 test).
- Swapping/removing enhanced vitality/endurance gear must preserve rank through storage/save and clamp current health/energy without granting a refill (Task 2 test).

---

### Task 1: Random Start and Recovery Checkpoints

**Files:**
- Modify: `src/game/game.js:115-270, 1780-1990, 2420-2590`
- Modify: `src/ui/bigmap.js:135-145`
- Modify: `src/ui/compass.js:85-100`
- Test: `tests/game.test.js:730-770, 1140-1235`
- Test: `tests/homestead.test.js:760-840`

**Interfaces:**
- Produces: `Game.recordCheckpoint(kind, spot)`, `Game.validCheckpoint(record)`, `Game.wakeCheckpoint()`, and `Game.startDay(reason = 'natural')`.
- Saved player fields: `checkpoints: {camp?, morning?, sleep?}` and `checkpointOrder: number`; records are `{kind, x, z, l, day, order}`.

- [ ] **Step 1: Write failing checkpoint tests**

Add tests proving: `pickSpawn()` returns the safe `wildSpawn()` instead of a castle foot; camp placement/use, natural dawn, and successful sleep create monotonically ordered records; faint chooses the greatest valid `order`; removed bed/camp and blocked morning records fall back in recency order; `startDay('faint')` does not record the death location; legacy saves without checkpoints still wake at bed/start.

- [ ] **Step 2: Run the focused tests and confirm RED**

Run: `npm test -- tests/game.test.js tests/homestead.test.js`
Expected: FAIL because checkpoint methods/records do not exist and castle-biased `pickSpawn()` remains.

- [ ] **Step 3: Implement checkpoint recording, validation, migration, and wake selection**

Use `startDay('natural' | 'sleep' | 'faint')`; preserve emitted `newday.skipped`. Record a camp only for `placed: true` campfires and find an unblocked neighboring wake tile. Validate bed level/floor and campfire existence at wake time. Make map/compass home markers use `wakeCheckpoint()` while retaining the original-start marker.

- [ ] **Step 4: Run focused and full tests**

Run: `npm test -- tests/game.test.js tests/homestead.test.js && npm test`
Expected: focused checkpoint tests and the complete suite PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/game.js src/ui/bigmap.js src/ui/compass.js tests/game.test.js tests/homestead.test.js
git commit -m "feat: add recovery checkpoints"
```

### Task 2: Tiered Gear Stats and Armor Enhancement

**Files:**
- Create: `src/game/gear.js`
- Create: `tests/gear.test.js`
- Modify: `src/game/items.js:80-180`
- Modify: `src/game/game.js:830-860, 1120-1245, 2340-2410, 2500-2540`
- Modify: `src/ui/panels.js:140-180, 300-345`
- Modify: `src/ui/sheet.js:45-85`
- Modify: `src/ui/hud.js:25-115`
- Modify: `src/ui/style.css`
- Test: `tests/homestead.test.js:470-510, 860-905`
- Test: `tests/ui.test.js`

**Interfaces:**
- Produces from `src/game/gear.js`: `GEAR_UPGRADE_COSTS`, `gearBonus(slot) -> {stat, value} | null`, `sumGearStats(slots) -> Record<stat, number>`, and `nextGearUpgrade(slot) -> {rank, cost} | null`.
- Produces on `Game`: getters `gearStats`, `effectiveStats`, `needsScale`, `damageScale`, `speedScale`; action `upgradeGear(armorSlot)`.
- Wearable slot schema gains `u: 0 | 1 | 2 | 3`.

- [ ] **Step 1: Write failing pure-rule and integration tests**

Assert literal family bonuses: woven +1 Agility; leather/fur/diving-mask tier 2 +2 to their specified stat; crystal/copper tier 3 +3; bags none; rank `u` adds exactly its number. Assert costs for ranks 1–3 match the spec, rank 3 cannot advance, effective derived stats use base plus gear, permanent points stay unchanged, rank survives inventory/save/lost-pack paths, and removing vitality/endurance gear clamps but never refills health/stamina.

- [ ] **Step 2: Run focused tests and confirm RED**

Run: `npm test -- tests/gear.test.js tests/homestead.test.js tests/ui.test.js`
Expected: FAIL because `gear.js`, effective getters, and armor upgrade UI/action do not exist.

- [ ] **Step 3: Implement pure rules, Game integration, and UI**

Add `stat`/`tier` metadata only to non-bag wearables. Replace direct `Progress` scale consumers with `Game` effective getters. In the Enhance tab, let the user select one worn slot, show current/resulting fixed stat and exact next cost, and call `upgradeGear`; keep existing tool/weapon enhancement behavior intact. Show base plus `(+N gear)` in the character sheet and rank/stat in item tooltips/signatures.

- [ ] **Step 4: Run focused and full tests**

Run: `npm test -- tests/gear.test.js tests/homestead.test.js tests/ui.test.js && npm test`
Expected: all gear and regression tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/gear.js src/game/items.js src/game/game.js src/ui/panels.js src/ui/sheet.js src/ui/hud.js src/ui/style.css tests/gear.test.js tests/homestead.test.js tests/ui.test.js
git commit -m "feat: add tiered gear stats"
```

### Task 3: Fuel, Condition, Damage, and Repair Rules

**Files:**
- Create: `src/game/vehicle-rules.js`
- Create: `tests/vehicles.test.js`
- Modify: `src/game/game.js:35-60, 155-220, 320-525, 680-760, 2335-2365`
- Modify: `src/game/items.js:15-75`
- Modify: `src/game/crafting.js:90-135`
- Modify: `src/main.js:55-75`
- Test: `tests/game.test.js:650-735`
- Test: `tests/ground.test.js:795-850`
- Test: `tests/homestead.test.js:195-360`

**Interfaces:**
- Produces from `src/game/vehicle-rules.js`: `VEHICLES`, `normalizeVehicle(v, dev)`, `fuelCost(kind, metres, climb)`, and `vehicleCondition(v)`; `src/game/game.js` re-exports `VEHICLES` for compatibility.
- Vehicle schema gains `fuel`, `hp`, and optional `dev`; powered specs gain `fuelCapacity`, `fuelPerMetre`, `maxHp`, and `protect`.
- Produces on `Game`: `refuel(v)`, `repairVehicle(v)`, `damageVehicle(amount, from)`, and `vehicleAction(v)`.

- [ ] **Step 1: Write failing vehicle-state tests**

Pin max HP values (motorbike 30, boat 40, buggy 45, car 60, tractor 70, aircraft 80, submarine 100, tank 160), protection shares (open 0.25, car/aircraft 0.40, enclosed 0.50, tank 0.75), 100-unit tanks, and per-metre burn (bike .017, car .020, buggy .022, tractor .030, submarine .035, tank .040, aircraft .0045). Assert legacy normalization to full, malformed values clamp, a canister adds 25 and returns `empty_canister`, idle/rejected distance costs zero, accepted distance costs fuel, dev mode is infinite, zero fuel blocks motion, damage splits correctly, zero HP disables/ejects safely, and a repair kit restores exactly 25% without being wasted at full HP.

- [ ] **Step 2: Run focused tests and confirm RED**

Run: `npm test -- tests/vehicles.test.js tests/game.test.js tests/ground.test.js tests/homestead.test.js`
Expected: FAIL because persistent vehicle state and actions do not exist.

- [ ] **Step 3: Implement vehicle rules, migration, consumables, and recipes**

Move/re-export `VEHICLES` without breaking imports. Pass `{dev: import.meta.env.DEV}` from `main.js`; tests inject `setup.dev`. Charge the actual `Math.hypot` distance after collision resolution, plus aircraft climb. Add `empty_canister`, `fuel_canister`, and `repair_kit` with the exact recipes in the spec. Route absorbed riding damage into the vehicle, leave unfinished frames immune, and mark zero-HP vehicles disabled rather than deleting them.

- [ ] **Step 4: Run focused and full tests**

Run: `npm test -- tests/vehicles.test.js tests/game.test.js tests/ground.test.js tests/homestead.test.js && npm test`
Expected: all vehicle-state and regression tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/vehicle-rules.js src/game/game.js src/game/items.js src/game/crafting.js src/main.js tests/vehicles.test.js tests/game.test.js tests/ground.test.js tests/homestead.test.js
git commit -m "feat: add vehicle fuel and condition"
```

### Task 4: Real-Scale Models, Footprints, and Craftable Aircraft

**Files:**
- Modify: `src/game/vehicle-rules.js`
- Modify: `src/game/game.js:345-525, 680-750`
- Modify: `src/game/items.js:15-75`
- Modify: `src/game/crafting.js:90-135`
- Modify: `src/render/vehiclemodels.js`
- Modify: `src/render/models.js:190-230, 250-370`
- Modify: `src/render/characters.js:720-770`
- Test: `tests/vehicles.test.js`
- Test: `tests/homestead.test.js:195-360`
- Test: `tests/ground.test.js:795-850`

**Interfaces:**
- Consumes: normalized fuel/HP state and `VEHICLES` from Task 3.
- Produces: `vehicleFits(game, kind, x, z, dir)`, per-kind `halfLength`/`halfWidth`/`modelSize`, craftable `plane`, and aircraft part models/recipes.

- [ ] **Step 1: Write failing scale, footprint, and aircraft tests**

Assert completed model spans within ±0.25 m of every target length and plane wingspan within ±0.35 m of 11 m; each construction stage exists and grows; rotated footprint corner/edge samples reject water, lava, objects, and rock while allowing clear ground; large vehicles cannot pass one-tile gaps; plane has `airframe`, two `wing`s, engine, propeller, landing gear, controls, fuel tank, and seat recipes; production planes serialize while `dev: true` shortcut planes do not.

- [ ] **Step 2: Run focused tests and confirm RED**

Run: `npm test -- tests/vehicles.test.js tests/homestead.test.js tests/ground.test.js`
Expected: FAIL on target spans, footprints, aircraft parts, and production serialization.

- [ ] **Step 3: Implement per-kind model sizes, oriented clearance, and the aircraft build**

Use voxel build sizes derived from the current sculpture spans: buggy `.200`, boat `.217`, submarine `.296`, motorbike `.169`, car `.205`, tractor `.267`, tank `.271`; inventory models remain `.05`. Set footprint half-length/half-width to motorbike `1.10/.40`, buggy `1.60/.90`, tractor `2.00/1.10`, car `2.25/1.00`, boat `2.50/1.10`, tank `3.25/1.60`, submarine `4.00/1.30`, and plane `4.50/5.50`. Move the plane into the staged vehicle-model system at target dimensions. Give it `land: true, fly: true`, normal launch/board/pickup/save behavior, and retain `P` as a `dev: true` spawn/remove shortcut.

- [ ] **Step 4: Run focused and full tests**

Run: `npm test -- tests/vehicles.test.js tests/homestead.test.js tests/ground.test.js && npm test`
Expected: scale, footprint, aircraft, and full regression suites PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/vehicle-rules.js src/game/game.js src/game/items.js src/game/crafting.js src/render/vehiclemodels.js src/render/models.js src/render/characters.js tests/vehicles.test.js tests/homestead.test.js tests/ground.test.js
git commit -m "feat: add real-scale aircraft and vehicles"
```

### Task 5: Vehicle HUD and Player Interactions

**Files:**
- Modify: `index.html`
- Modify: `src/main.js:630-690, 1080-1180, 1400-1440`
- Modify: `src/ui/hud.js`
- Modify: `src/ui/touch-actions.js`
- Modify: `src/ui/style.css`
- Test: `tests/ui.test.js`
- Test: `tests/vehicles.test.js`

**Interfaces:**
- Consumes: `Game.vehicleAction`, `refuel`, `repairVehicle`, normalized vehicle state, and dev capability from Tasks 3–4.
- Produces: `Hud.refreshVehicle()` presentation and Use-button/keyboard interaction routing for refuel, repair, board, and disabled states.

- [ ] **Step 1: Write failing interaction and presentation tests**

Test label priority (`Repair` when damaged and holding a kit, `Refuel` when holding fuel, otherwise `Board`/disabled reason), Fuel omission for boat, `∞` in dev, percentage values for production Fuel/Condition, and phone Use label parity.

- [ ] **Step 2: Run focused tests and confirm RED**

Run: `npm test -- tests/ui.test.js tests/vehicles.test.js`
Expected: FAIL because vehicle HUD elements/routing do not exist.

- [ ] **Step 3: Implement HUD meters and interaction routing**

Add compact `#vehicle-status` Fuel/Condition bars near the survival bars, hidden off-vehicle. Route `F`/touch Use through repair/refuel before boarding, with throttled empty/disabled messages. Update hints and tooltips.

- [ ] **Step 4: Run focused/full tests and production build**

Run: `npm test -- tests/ui.test.js tests/vehicles.test.js && npm test && npm run build`
Expected: tests PASS and Vite exits 0 (the existing large-chunk advisory is non-fatal).

- [ ] **Step 5: Commit**

```bash
git add index.html src/main.js src/ui/hud.js src/ui/touch-actions.js src/ui/style.css tests/ui.test.js tests/vehicles.test.js
git commit -m "feat: add vehicle status controls"
```

### Task 6: README, Fresh Screenshots, and Release Verification

**Files:**
- Modify: `README.md`
- Replace/Add: `docs/screenshots/*.png`

**Interfaces:**
- Consumes: completed UI/gameplay from Tasks 1–5 and the existing development browser hooks.
- Produces: current README feature/control copy and a verified screenshot gallery.

- [ ] **Step 1: Update README copy and gallery layout**

Document recovery checkpoints, fixed gear stats/upgrades, fuel/repair, real-scale vehicles, plane controls, production versus dev fuel, and current desktop/phone controls. Add gallery entries for `first-person.png`, `vehicles.png`, and `armor-enhancement.png`; retain only fresh, representative existing images.

- [ ] **Step 2: Capture screenshots in a real browser**

Use the Playwright CLI workflow against `npm run dev -- --host 127.0.0.1 --bypass-lock`. Freshly capture `village.png`, `castle.png`, `blossom-grove.png`, `coast.png`, `crafting.png`, `character-sheet.png`, `world-map.png`, `first-person.png`, `vehicles.png`, `armor-enhancement.png`, and `phone.png`; use 1280×720 except `phone.png` at 844×390/coarse pointer. Arrange deterministic dev state through `window.__game`/`window.__emberglade`, but capture with debug labels hidden. Verify every image visually at README-rendered size.

- [ ] **Step 3: Exercise critical desktop and phone flows**

Browser-check new game random spawn; checkpoint wake; gear stat and +1 upgrade; production fuel drain through a production build preview; dev infinite fuel; damage/repair; aircraft takeoff/landing; first-person on foot/in aircraft; phone HUD and Use labels. Require zero console errors.

- [ ] **Step 4: Run final verification and review the complete diff**

Run: `git diff --check && npm test && npm run build`
Expected: 0 diff errors, all tests PASS, build exits 0. Then inspect `git status --short`, `git diff --stat`, and every changed file for scope, save compatibility, and accidental screenshot artifacts.

- [ ] **Step 5: Commit documentation and screenshots**

```bash
git add README.md docs/screenshots
git commit -m "docs: refresh game guide and screenshots"
```

