# Water Running and Poseidon Armor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Let players sprint across water, dive with a distinct control, and use Poseidon armor to breathe, swim, and cast skills underwater.

**Architecture:** Route the existing descend binding and a new touch/gamepad Dive input into the current vertical physics dive signal. Add Poseidon as an existing six-piece quest set, grant missing pieces for defeating the Kraken, and expose set passives to breath, stamina, swim-speed, and skill gates.

**Tech Stack:** JavaScript ES modules, Three.js voxel armor models, HTML/CSS touch controls.

**Spec:** `docs/superpowers/specs/2026-12-03-water-running-poseidon-armor-design.md`

## Global Constraints

- Gameplay rules and state stay in `src/game/`; rendering and UI consume game state.
- Keep save compatibility and do not change world-generation behavior.
- Retain seven-slot armor order and the established six-piece set shape.

## Review Focus

- Sprint input on water-walking deep ocean must not trigger a dive.
- Dive input must lower the player while leaving the character upright; jump must still rise.
- Touch Dive must be held and released cleanly, including blur/cancel.
- Poseidon passives must activate only with all six pieces worn.
- Submerged skill use remains blocked without Poseidon and respects vehicle/neutral-zone rules with it.

---

### Task 1: Distinct surface sprint and dive inputs

**Files:** `src/main.js`, `src/settings.js`, `src/ui/controllers.js`, `src/ui/hud.css`, `src/ui/hud.js`, `index.html`

- [x] Keep Shift/left trigger mapped to sprint; route Alt and a held left bumper to dive outside flight. A quick left bumper tap still selects the previous hotbar slot.
- [x] Add a held touch Dive button and clear its held state on release, cancel, and blur.
- [x] Update control help to show sprint and dive separately.

### Task 2: Poseidon set data, reward, and visuals

**Files:** `src/game/armour.js`, `src/game/sets.js`, `src/game/game.js`, `src/render/mecha-armour.js`, `src/ui/set-badges.js`, `src/main.js`

- [x] Add the six Poseidon pieces as a quest set with a three-piece stat bonus and full-set breathing, swim-speed, swim-stamina, and underwater-skill passives.
- [x] Grant each still-unowned Poseidon piece when the Kraken is defeated and announce the award.
- [x] Add a teal-and-gold Poseidon mecha style with a trident crest and wave motifs.

### Task 3: Underwater capability gates

**Files:** `src/game/game.js`, `src/game/actives.js`

- [x] Use the full-set breathing passive to keep breath from draining underwater.
- [x] Apply the set's reduced swim stamina drain and increased underwater swim speed.
- [x] Permit submerged skill casts only when the full Poseidon passive is active, preserving all other existing blockers.

### Verification

- [x] Review the diff for input conflicts, gear lookup completeness, and preservation of existing workspace edits.

## Execution Rulings

- Ruling: Use a held left bumper for gamepad Dive and keep its tap action for previous hotbar slot selection — this preserves the more ergonomic shoulder input without removing an existing control — a brief hold must exceed the input threshold before diving begins.
