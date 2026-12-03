# Path Teachers Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the reusable teacher-trial framework, Master Kaien’s hermitage, and all six Unbound Will trials without breaking existing saves.

**Architecture:** Keep teacher and trial definitions data-first in pure `src/game/` modules. `Trials` owns serializable rule state and emits encounter commands; `Game` owns spawned entities and routes combat events back into `Trials`. Questlines expose a guarded teacher-only learning method, while worldgen plans a deterministic hermitage and UI reads generic teacher data.

**Tech Stack:** Plain ES modules, Three.js rendering, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-path-teachers-handoff.md`

## Global Constraints

- Preserve CRLF in existing files and make surgical edits around unrelated working-tree changes.
- Keep rules free of DOM and Three.js imports; DOM stays in `src/ui/`, rendering in `src/render/`.
- Document every exported function/class with How, Why, Benefits, `@param`, and `@returns`.
- Preserve `invocations_1..6` IDs and earned invocations in legacy saves.
- Trial 5 uses two repeatable Lv 650 Guardian echoes; it never consumes or grants Seals, story progress, normal loot, or XP.
- Trial encounters restart cleanly after reload; a won-but-unlearned trial persists.
- Trial-specific enemies use `trialId` ownership and bypass ordinary raid, bounty, loot, and quest-kill rewards.
- Hermitage placement is deterministic, requires an island disconnected from the start land component, and remains on continental scale.

## Review Focus

- Saves with 12 Seals can still complete Trial 5 through repeatable echoes.
- Reloading an active local encounter restarts it without duplicate enemies; won state persists.
- Passive RNG dodges and unrelated attackers never advance spar or echo timing.
- Journal/HUD claim paths cannot pay teacher steps; repeated Learn cannot pay twice.
- Peaceful worlds can complete scripted teacher encounters without enabling ambient enemies.

---

### Task 1: Pure teacher and trial rules

**Files:**
- Create: `src/game/teachers.js`
- Create: `src/game/trials.js`
- Create: `tests/trials.test.js`

**Interfaces:**
- Produces: `TEACHERS`, `teacherForPath(pathId)`, and `Trials` methods `accept`, `abandon`, `active`, `strikeResolved`, `waveCleared`, `onPlayerHit`, `onPlayerHeal`, `onEvade`, `canDamageFoe`, `onFoeDamage`, `onSlain`, `onPlayerHealth`, `onPlayerDeath`, `won`, `clear`, `hudLine`, `toJSON`.

- [ ] Write failing pure-rule tests for spar, waves/no-heal, hunt/min-HP, dodge-window duel, repeatable Guardian echoes, final yield, death, and save round-trip.
- [ ] Run `npx vitest run tests/trials.test.js` and verify missing-module failure.
- [ ] Implement minimal data and state machine.
- [ ] Re-run the focused test to green.

### Task 2: Questline, migration, and guarded learning

**Files:**
- Modify: `src/game/questlines.js`
- Modify: `src/game/skilltree.js`
- Modify: `src/game/progress.js`
- Modify: `src/game/game.js`
- Create: `tests/teachers-questline.test.js`
- Modify: `tests/magic-and-skills.test.js`

**Interfaces:**
- Consumes: `Trials`, `TEACHERS`.
- Produces: teacher fields on questlines/steps, generic unlock gating, `Questlines.learnFromTeacher(pathId, teacherId)`, saved `trials`, and legacy-rank grandfathering.

- [ ] Write failing tests for meet+level visibility, teacher-only claim, exact stage/reward advancement, duplicate Learn rejection, legacy stage 3/6 saves, and grandfathered invocation ranks.
- [ ] Run focused tests and confirm expected failures.
- [ ] Implement quest data, save construction/serialization, guarded learning, and claim filtering.
- [ ] Re-run focused tests to green.

### Task 3: Deterministic island hermitage

**Files:**
- Create: `src/world/hermitage.js`
- Modify: `src/world/worldgen.js`
- Modify: `src/game/game.js`
- Create: `tests/hermitage.test.js`

**Interfaces:**
- Produces: `planHermitage(gen, teacher, occupied?)`, `hermitageAtSpot(gen, saved, teacher)`, `hermitageCovers(site,x,z)`, and `hermitagePlan(site)`.

- [ ] Write failing controlled-map and seeded tests for island preference, autumn-to-pine fallback, dry flat footprint, settlement/site clearance, deterministic location, and save restoration.
- [ ] Run focused test and verify missing-module failure.
- [ ] Implement connected-land analysis, placement, descriptor, and compact Plan structure.
- [ ] Re-run focused test to green.

### Task 4: Trial encounter runtime and combat hooks

**Files:**
- Modify: `src/game/game.js`
- Modify: `src/game/twelve.js`
- Modify: `src/game/actives.js`
- Modify: `src/game/raids.js`
- Modify: `src/game/mercenaries.js`
- Create: `tests/teacher-encounters.test.js`

**Interfaces:**
- Consumes: trial encounter commands and `trialId` ownership.
- Produces: scripted spar strikes, four owned waves, Echo/Guardian/Kaien fighters, deterministic evade windows, no-heal routing, min-HP checks, cleanup/restart, and yield-before-death.

- [ ] Write failing Game-level tests for owned spawn/cleanup, source-filtered evade, four waves, peaceful scripted encounters, no incidental rewards, reload restart, and Kaien’s 1-HP yield.
- [ ] Run focused tests and confirm expected failures.
- [ ] Implement minimal encounter adapter and event routing without changing ordinary enemy semantics.
- [ ] Re-run focused tests to green.

### Task 5: Teacher NPC, dialog, tracker, maps, and journal

**Files:**
- Modify: `src/game/villagers.js`
- Modify: `src/main.js`
- Create: `src/ui/teacher.js`
- Modify: `src/ui/journal.js`
- Modify: `src/ui/hud.js`
- Modify: `src/ui/jobs.js`
- Modify: `src/ui/minimap.js`
- Modify: `src/ui/bigmap.js`
- Modify: `src/ui/creature-tip.js`
- Modify: `src/render/characters.js`
- Create: `tests/teacher-ui-state.test.js`

**Interfaces:**
- Produces: generic teacher spawn/talk action, dialog state/actions, live trial tracker, hidden/return-to-teacher Journal states, and level/proximity map reveal.

- [ ] Write failing state-level tests for generic labels/actions, map reveal thresholds, Journal claim suppression, and HUD counters.
- [ ] Run focused tests and confirm expected failures.
- [ ] Implement UI state helpers and thin DOM/render wiring.
- [ ] Re-run focused tests to green.

### Task 6: Verification and live acceptance

**Files:**
- Modify tests only when a failing pre-existing expectation describes the removed passive path.

**Interfaces:**
- Consumes: all Phase 1 behavior.
- Produces: verified build and regression evidence.

- [ ] Run all teacher-focused tests from PowerShell at the repository root.
- [ ] Run `npx vitest run` and record every failure.
- [ ] Run `npm run build`.
- [ ] Run the live game and inspect hermitage placement on BigMap/minimap and the Trial 1 accept-fail-retry-learn flow.

