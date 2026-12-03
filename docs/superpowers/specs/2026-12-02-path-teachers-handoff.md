# Path Teachers — Design & Codex Handoff

Date: 2026-12-02
Status: design approved by the user in chat; Phase 1 ready to implement
Project: Emberglade (`D:\Code\GameDev\survival-craft`), plain ES modules + Three.js, Vite, Vitest

## Goal

Today every Progression Path (Journal → Paths, `src/game/questlines.js`) is a passive checklist:
steps complete themselves from kill counts and levels, and the player clicks Claim in the Journal.
The **Path of the Unbound Will** (Haki & anime Invocations) finishes on its own between Lv 10 and
Lv 100, which makes those skills trivial.

The user wants:

1. Every path has a **teacher NPC**: a high-level **retired hero/master** who lives on an island.
2. The teacher **starts the path's quest line** and **teaches the path's skills one at a time**.
3. The Unbound Will teacher is on a **high-level island** and the path opens at **Lv 100**.
4. Each other teacher sits on an island whose level fits its own path (not all at Lv 100).
5. Each step is a **hand-made trial** from the teacher, getting harder step by step, "hard till hardest".

## Phases

- **Phase 1 (this handoff):** the generic teacher system + the Unbound Will teacher with all 6 trials.
- **Phase 2 (later, own spec):** the other 7 teachers (Forge, Beast Hunter, Hearths, Arcanist,
  Vanguard, Sovereign & Hero, Loom & Rune). Phase 1 must be built so Phase 2 is mostly data.
  The Pardon path already has its teacher (Arch-Confessor Vaelen in Velaris) and is out of scope.

---

## Phase 1 design

### The teacher

| Field | Value |
|---|---|
| id / role | `teacher_unbound` / villager role `teacher` (one role for all teachers; `teacherOf` field picks the path) |
| Name | **Master Kaien Arashi**, title "the Unbound Blade" |
| Lore | A retired hero who once fought beside the Twelve's wardens; laid down his sword and now trains only those who reach him |
| Level | 900 (`calm: true`, never hostile, cannot be attacked outside a duel trial) |
| Home | **The Hermitage of the Unbound Will**: a small cliff-top dojo, training yard and sparring ring |
| Placement | First **autumn** sub-band region (`REGIONS.autumn`, Lv 96–160) nearest the start, preferring a region that is an island (not land-connected to the start region). Fallbacks: the next autumn region, then any pine region. Deterministic from the seed. |
| Map | Marked on world map / minimap once the player is Lv 100+ **or** has come within 60 tiles |

### Path flow (applies to every teacher path)

1. A path with a `teacher` field is **hidden** in Journal → Paths until the player has **met the
   teacher** (counter `teacher:<pathId>:met`) **and** is at or above the path's `minLevel`
   (Unbound Will: 100). Reuse the `isUnlocked()` / `clueGated` pattern already used by `pardon`.
2. Talking to the teacher (F) opens a **teacher dialog** (model on `openVelarisQuest` in
   `src/ui/bounty.js`): lore line, the current step, its level requirement, and a button:
   - **Accept Trial** when the player meets the step's `minLevel` and no trial is active
   - **Abandon Trial** while it is active
   - **Learn <Skill>** when the trial is won → this is the claim; it calls `Questlines.completeStep`
3. Only **one active trial per path**. Trial state is saved.
4. **Failing** (death, or breaking a trial rule) resets that trial to "not started"; toast
   `"<Teacher>: Again. Come back when you are ready."` The player retries by talking to the teacher.
5. Teacher paths are **not claimable from the Journal** (`claim()` / `claimAll()` skip them);
   the Journal shows "Return to Master Kaien to learn this skill" instead of a Claim button.
6. HUD tracker shows the active trial with its live counter (e.g. `Dodged 12/30 · Hits 2/5`).

### The six Unbound Will trials

Replace the six `invocations_*` steps in `QUESTLINES` (keep the same step ids and `invocation`
rewards so saves and `skilltree.js` `questStep` links keep working).

| # | Step id | Min Lv | Trial | Kind + rules | Teaches |
|---|---|---|---|---|---|
| 1 | `invocations_1` | 100 | **Blindfold Spar** — Kaien's student strikes from the shadows in the sparring ring | `spar`: student NPC (Lv = player Lv) makes 30 telegraphed strikes; win = 30 strikes resolved with **≤ 5 hits taken** | Observation Haki |
| 2 | `invocations_2` | 160 | **Iron Body** — hold the training yard | `waves`: 4 waves of creatures at the yard, region level +10; rule **noHeal** (no potions, food, regen skills) | Armament Haki |
| 3 | `invocations_3` | 250 | **King's Disposition** — face a great beast without flinching | `hunt`: slay a **Legendary** creature in a region whose `min ≥ 250`; rule **minHp 30%** (falling below 30% HP fails it) | Conqueror's Haki |
| 4 | `invocations_4` | 400 | **Shunpo: Step Beyond Sight** — duel Kaien's echo | `duel`: echo NPC Lv 450 using boss rules; it **only takes damage within 1.5 s after the player dodges**; win = echo slain | Flash Step |
| 5 | `invocations_5` | 600 | **Blade That Parts Space** | `hunt`: claim **2 Seals of the Twelve** after accepting (count seals taken since accept, not lifetime) | Dimensional Cleave |
| 6 | `invocations_6` | 800 | **Sovereign's Departure** — Kaien draws his sword one last time | `duel`: Kaien himself, Lv 900, all 4 boss skills from `bossfight.js`, Haki phases at the 2/3 and 1/3 gates; rule **noHeal**; win = drop Kaien to 1 HP (he yields, he never dies) | Divine Departure |

Step rewards keep their coins/stat/skill points (bump them ~2× to match the new levels) and the
same `invocation`. Update `src/game/skilltree.js` invocation nodes so their `level` matches the
trial: observation 100, armament 160, conquerors 250, flash_step 400, dimensional_cleave 600,
divine_departure 800. Update the `questPath` text to `Master Kaien — Path of the Unbound Will (Step N)`.

Old saves: progress already earned is **never removed**. A save at stage N keeps its N
invocations; the teacher simply starts at step N+1. A save at 6/6 sees Kaien as a finished
master (dialog: "There is nothing left I can teach you.").

### Trial kinds (the reusable building blocks)

Put these in a new pure module `src/game/trials.js` (no Three.js, no DOM), so they are unit-testable.

```js
// trial definition (data, lives on the questline step as `step.trial`)
{ kind: 'spar' | 'waves' | 'duel' | 'hunt' | 'craft',  // 'craft' is for Phase 2
  rules: { noHeal?: true, maxHits?: number, minHp?: number /* 0..1 */ },
  // kind-specific:
  strikes?: number,                 // spar
  waves?: number, levelBonus?: number, // waves
  foe?: { name, level, look, bossTier?: 'legendary'|'mythical', onlyAfterDodge?: number, yieldsAt?: number }, // duel
  tier?: string, regionMin?: number, seals?: number, // hunt
}

// runtime state (saved)
{ pathId, stepId, startedAt, progress: {...}, hits: 0, failed: false, won: false, base: {...} }
```

API sketch:

- `class Trials { constructor(game, saved) ; accept(pathId) ; abandon(pathId) ; active(pathId) ;
  tick(dt) ; onPlayerHit(dmg) ; onPlayerHeal(src) ; onDodge() ; onSlain(enemy, tier) ;
  onSeal() ; onPlayerDeath() ; won(pathId) ; toJSON() }`
- `Questlines` step `measure` for a teacher step becomes `(g) => g.trials?.won(pathId) ? 1 : 0`.
- `Questlines.completeStep` clears the trial after paying out.
- `base` stores counters at accept time (e.g. seals taken) so "since accept" goals work.

Hook points to wire (verify each before using; line numbers drift):

| Event | Where today |
|---|---|
| creature slain | `src/game/game.js` ~5836: `this.quests.slain(e); this.questlines?.slain(e, tier);` — add `this.trials?.onSlain(e, tier)` |
| seal taken | `src/game/twelve.js` (where `taken` grows) |
| player hit / heal / death / dodge | search `game.js` and `src/game/melee.js` for player damage, potion/food use, death and dodge-roll |
| boss skills for duels | `src/game/bossfight.js` (`bossSkillsOf`, `nextBossSkill`, `GATES`, `HIT_CEILING`) |
| humanoid hostile NPC for duels/spar | `src/game/mercenaries.js` already spawns, steers and fights human foes with skills — reuse its spawn/fight path for the student, echo and Kaien |
| waves around a point | `src/game/raids.js` spawns timed creature waves — reuse its spawn helper, centred on the yard |

### World: the hermitage

New file `src/world/hermitage.js`, modelled on `src/world/exile-city.js`:

- `planHermitage(gen, teacher)` → `{ x, z, radius, pathId }`, placement as in the table above.
  Use `gen.regionMap.regions` (fields `rid, tier, min, cap, dist, sea, x, z`) and
  `regionCells(map, rid)` from `src/world/region-map.js`, the same loop `planExileCity` uses
  (`exile-city.js` ~669–705), plus `flatGround()` and a clear-of-settlements check.
- Small structure via `Plan` from `src/world/structures.js`: walled yard (~24×24), a dojo hall,
  a sparring ring (circle of posts), a few training dummies. Keep it small; it is not a city.
- Save the spot like Velaris does (`game.js` ~502–505, `save.exileCity`): add `save.hermitages`.
- NPC spawn: add a block to `src/game/villagers.js` next to the Velaris block (~1006–1016) that
  pushes the teacher NPC when the player is near.
- Make the data generic: `TEACHERS` table in `src/game/teachers.js`:
  `{ id, pathId, name, title, lore, level, tiers: ['autumn','pine'], minLevel, look }`. Phase 1 has
  one row; Phase 2 adds seven.

### UI and NPC wiring

- `src/game/villagers.js`: `ROLES.teacher = { title: 'Retired Master', buys: [], sells: [] }`.
- `src/main.js`: in the talk-action switch (~1434, the `exile_questgiver` branch is the model) add a
  `teacher` branch: label `Train with Master Kaien` / `Learn <Skill>!` / `Trial in progress`,
  `run` notes `teacher:<pathId>:met` and opens `openTeacher(game, v, refresh)`.
- New `src/ui/teacher.js` with `openTeacher(...)`, using the same `windowed(...)` helper as
  `openVelarisQuest` in `src/ui/bounty.js`.
- `src/render/characters.js` ~1827: give teachers a mark (e.g. `'☯'`).
- `src/ui/creature-tip.js` ~350/405/424/462: add role label, talker flag, idle line, note.
- Journal (`src/ui/sheet.js` ~526) and `progress.js` `blocker()` (~222): lock text becomes
  `Learn from Master Kaien (Lv N trial)`.

---

## Phase 2 outline (do not build yet)

Seven more `TEACHERS` rows, each on an island matching its path, six trials each from the same
kinds plus `craft` (forge/weave a named piece at the teacher's bench under a rule, e.g. no failed
enhances). Rough island bands: Forge ~Lv 20–35, Loom & Rune ~Lv 36–95, Beast Hunter ~Lv 60–95,
Arcanist ~Lv 96–160, Vanguard ~Lv 161–250, Sovereign & Hero ~Lv 250–400, Hearths ~Lv 100+.
Each path's trials ramp from its teacher's band up to Lv 600–900 for the last step.

---

## Constraints for the implementer (read before touching files)

- **Other agents edit this working tree at the same time.** Make surgical edits only, never
  reformat files, never `git add -A`; stage only your own files at commit time.
- **Line endings are CRLF.** Keep CRLF on existing files (tools that rewrite whole files may turn
  them LF; check `git diff --stat` shows only your real changes).
- **Run Vitest from PowerShell at `D:\`** (`cd D:\Code\GameDev\survival-craft; npx vitest run tests/<file>`),
  not Git Bash `/d/...` (every suite fails with "reading config"). A few tests flake under load;
  stop any dev server before a full run.
- Another plan is open in the tree: `docs/superpowers/plans/2026-12-02-world-regions-phase1.md`.
  Only use the region-map API already committed (`gen.regionMap`, `gen.regionAt`, `regionCells`);
  don't change `region-map.js`.
- Code style: JSDoc block on every exported function/class (How / Why / Benefits, as in
  `questlines.js`), pure rule modules under `src/game/`, rendering under `src/render/`, DOM under `src/ui/`.
- Game content must stay original: no names, art or lore from existing anime/games beyond the
  generic words already in the codebase (Haki, Shunpo are already used — don't add more).

## Tests to add (Vitest, `tests/`)

1. `tests/trials.test.js` — pure `Trials` rules:
   - spar: 30 strikes with ≤5 hits → won; 6th hit → failed and reset
   - waves + `noHeal`: any heal event fails; all waves cleared → won
   - hunt `minHp`: HP below 30% fails; Legendary kill in region `min ≥ 250` → won; kill in a lower region does not count
   - seals "since accept": seals taken before accept don't count
   - duel `onlyAfterDodge`: damage outside the window is ignored
   - death fails any trial; `toJSON` round-trips
2. `tests/teachers-questline.test.js`:
   - Unbound Will hidden before meeting Kaien or below Lv 100; visible after both
   - `claim('invocations')` / `claimAll()` do nothing for teacher paths
   - learning at the teacher grants the invocation and advances the stage
   - an old save at stage 3 keeps its 3 invocations and offers trial 4
3. `tests/hermitage.test.js` — over 8 seeds: hermitage is on dry flat land, in an autumn (or
   fallback pine) region, not inside any settlement, same spot for the same seed.
4. Update any existing test that expects the old `invocations_*` measures or Journal claiming
   (grep `tests/` for `invocations_` and `Unbound Will`).

## Done when

- All new tests pass, and the existing suite has no new failures (compare against a clean-HEAD run).
- In the dev server (`npm run dev`), a Lv 100 player can fly to the hermitage, meet Kaien,
  accept trial 1, fail it by taking 6 hits, retry, win, and learn Observation Haki at Kaien.
- Below Lv 100 the path is hidden from Journal → Paths and Kaien's dialog says to return at Lv 100.
