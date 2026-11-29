# Inclusive Character Creator and Wardrobe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a generous gender-neutral character creator plus twenty Normal-to-Mythic craftable outfits that are physical perk items and permanent independent cosmetic unlocks.

**Architecture:** A new pure-data `outfits.js` catalogue is the single source for rarity, recipes, perks, palettes, and reusable voxel details. `Game` owns per-world unlocks and one physical outfit slot, while `character.look.outfit` owns cosmetic presentation; `PlayerModel` renders the chosen design beneath existing armor. The creator and inventory panels consume those contracts rather than duplicating outfit rules.

**Tech Stack:** JavaScript ES modules, Three.js voxel/mesh rendering, DOM/CSS UI, Vitest, Vite, Playwright browser verification.

**Spec:** `docs/superpowers/specs/2026-11-29-inclusive-character-wardrobe-design.md`

## Global Constraints

- All appearance controls remain gender-neutral, unrestricted, and freely combinable; add no gender selector or gender labels.
- Add exactly twenty craftable outfits spanning `normal`, `uncommon`, `rare`, `epic`, `legendary`, and `mythic`.
- Cosmetic selection never grants stats; only the physical outfit slot grants the fixed +1 through +6 rarity perk.
- Outfit items have no durability, defense, climate protection, storage, or gear enhancement ranks.
- `Trail Shirt` reproduces the legacy character silhouette exactly; old saves retain their visible colours and features.
- Rarity is always written as text and never communicated by colour alone.
- Preserve existing armor, bags, enhancements, inventory capacity, save import/export, desktop layout, and phone layout.
- Reuse the game's current dependencies; install no new package.
- Do not modify the user's unrelated `src/game/vehicle-rules.js` or `tests/vehicle-scale.test.js` changes.

## Review Focus

- A malformed or old save with unknown outfit/unlock ids must load with the Trail Shirt, retain its old colours, and discard only invalid wardrobe values (Task 1 and Task 3 tests).
- Crafting when inventory is full must consume no outfit materials and grant no unlock (Task 3 test).
- Equipping or removing a physical outfit near a vital cap must recompute effective stats and clamp current health/energy without refilling them (Task 3 test).
- Previewing a locked design then changing tabs, closing the menu, or applying another design must never persist the locked preview (Task 5 test plus Task 7 browser check).
- Existing armor must render over outfit details without permanently hiding hair/accessories after armor is removed (Task 4 test plus Task 7 browser check).

---

### Task 1: Outfit catalogue and inclusive look schema

**Files:**
- Create: `src/game/outfits.js`
- Modify: `src/game/looks.js`
- Modify: `tests/setup.test.js`
- Create: `tests/outfits.test.js`

**Interfaces:**
- Produces: `RARITIES`, `OUTFITS`, `OUTFIT_LIST`, `STARTER_CUTS`, `outfitOf(id)`, `rarityOf(id)`, `unlockedOutfits(raw)`, and `outfitBonus(item)` from `src/game/outfits.js`.
- Produces: expanded `DEFAULT_LOOK`, `LOOK_COLOURS`, `COLOUR_NAMES`, `LOOK_CHOICES`, `LOOK_LABELS`, `LOOK_TABS`, `normalizeLook(raw)`, and `randomLook(rand)` from `src/game/looks.js`.
- `look.cut` is one of six starter-cut ids; `look.outfit` is `null` or a catalogue id. `normalizeLook` validates catalogue ids structurally but world ownership is enforced by `Game.applyOutfit`.

- [x] **Step 1: Add failing catalogue and look-schema tests**

In `tests/outfits.test.js`, assert exactly 20 unique entries, all six rarity ids, the 4/4/4/4/2/2 distribution, rarity values +1..+6, valid five-stat perks, distinct detail ids/palettes, and the exact recipe/station values from the spec. Assert `outfitOf` returns `null` for unknown input, `unlockedOutfits` returns a deduplicated valid `Set`, and `outfitBonus` rejects non-outfits/malformed stacks.

In `tests/setup.test.js`, assert `cut` and `outfit` defaults are offered once, Trail Shirt is the default cut, the four new builds/four new hairstyles/three face details exist, every added numeric palette value has an accessible name, legacy looks retain their existing fields, unknown cut/outfit ids normalize safely, and 100 randomized looks round-trip through normalization.

- [x] **Step 2: Run the focused tests and verify RED**

Run: `npm test -- --run tests/outfits.test.js tests/setup.test.js`

Expected: FAIL because `src/game/outfits.js`, `cut`, expanded choices, and colour names do not exist.

- [x] **Step 3: Implement the pure catalogue**

Create `src/game/outfits.js` with the twenty exact spec rows. Use immutable plain data and these signatures:

```js
export const RARITIES = { normal: { label: 'Normal', value: 1 }, /* through mythic */ };
export const STARTER_CUTS = [['trail', 'Trail Shirt'], /* five more */];
export const OUTFIT_LIST = [/* exact twenty entries */];
export const OUTFITS = Object.fromEntries(OUTFIT_LIST.map((entry) => [entry.id, entry]));
export const outfitOf = (id) => OUTFITS[id] ?? null;
export function unlockedOutfits(raw) { /* valid deduplicated Set */ }
export function outfitBonus(item) { /* { stat, value } or null */ }
```

Each entry owns `id`, `name`, `rarity`, `stat`, `primary`, `secondary`, `accent`, `details`, `text`, `station`, and repeated `ingredients` ids matching the design recipe.

- [x] **Step 4: Expand and normalize free appearance data**

Modify `src/game/looks.js` to add `cut: 'trail'` and `outfit: null`, the exact options/palettes from the spec, and `COLOUR_NAMES`. Keep saved colours numeric. `randomLook` selects only free creator choices and always leaves `outfit: null` so a new character never receives a craftable design.

- [x] **Step 5: Run focused tests and verify GREEN**

Run: `npm test -- --run tests/outfits.test.js tests/setup.test.js`

Expected: PASS with zero failures.

- [x] **Step 6: Commit the catalogue slice**

```powershell
git add src/game/outfits.js src/game/looks.js tests/outfits.test.js tests/setup.test.js
git commit -m "feat: define inclusive looks and outfit catalogue"
```

### Task 2: Craftable outfit items, recipes, and icons

**Files:**
- Modify: `src/game/items.js`
- Modify: `src/game/crafting.js`
- Modify: `src/render/models.js`
- Modify: `tests/outfits.test.js`
- Modify: `tests/game.test.js`
- Modify: `tests/models.test.js`

**Interfaces:**
- Consumes: `OUTFIT_LIST` and each entry's recipe/palette from Task 1.
- Produces: one `ITEMS[id]` definition per outfit with `{ outfit: id, stat, tier, rarity, stack: 1 }` and one shapeless `RECIPES` row per outfit.
- Produces: `outfitItemModel(entry)` used by `buildItemModels` for all twenty icon models.

- [x] **Step 1: Add failing item, recipe, and model tests**

Assert every catalogue id is a real stack-1 item with no `armor`, `def`, `warm`, `cool`, `bag`, `uses`, or enhancement-compatible `tier`; every id has exactly one recipe whose repeated ingredients and station equal the catalogue; `ingredients(recipe)` returns the specified counts; and `buildItemModels` returns nonempty geometry for all twenty ids with at least two catalogue colours represented.

- [x] **Step 2: Run focused tests and verify RED**

Run: `npm test -- --run tests/outfits.test.js tests/game.test.js tests/models.test.js`

Expected: FAIL because outfit items, recipes, and models do not exist.

- [x] **Step 3: Generate item and recipe definitions from the catalogue**

In `items.js`, spread generated definitions from `OUTFIT_LIST` into `ITEMS`. Use an `outfitTier` or dedicated `outfitValue` field instead of `tier`, because existing `gearBonus` interprets `tier` as enhanceable armor.

In `crafting.js`, append one shapeless recipe per entry from its repeated ingredient list and station. Do not copy the twenty recipes into a second manual table.

- [x] **Step 4: Build shared folded-garment item icons**

In `models.js`, add `outfitItemModel(entry)` using primary cloth, secondary folds, accent clasp/trim, and rarity-specific border/detail. Register all twenty in `buildItemModels` without per-outfit bespoke functions.

- [x] **Step 5: Run focused tests and verify GREEN**

Run: `npm test -- --run tests/outfits.test.js tests/game.test.js tests/models.test.js`

Expected: PASS with zero failures.

- [x] **Step 6: Commit the craftable-content slice**

```powershell
git add src/game/items.js src/game/crafting.js src/render/models.js tests/outfits.test.js tests/game.test.js tests/models.test.js
git commit -m "feat: add twenty craftable outfit items"
```

### Task 3: Per-world unlocks, physical outfit slot, perks, and saves

**Files:**
- Modify: `src/game/game.js`
- Modify: `src/game/gear.js`
- Modify: `src/game/inventory.js` only if the central successful-add result needs a non-breaking hook
- Modify: `tests/gear.test.js`
- Modify: `tests/game.test.js`
- Modify: `tests/setup.test.js`
- Modify: `tests/save.test.js`

**Interfaces:**
- Consumes: `outfitOf`, `unlockedOutfits`, and `outfitBonus` from Task 1; `ITEMS[id].outfit` from Task 2.
- Produces on `Game`: `wardrobe: Set<string>`, `outfit: ItemStack|null`, `unlockOutfit(id): boolean`, `applyOutfit(id|null): boolean`, `wearOutfit(inventoryIndex): boolean`, `clickOutfit(): void`, and `outfitStats: Record<StatId, number>`.
- `effectiveStats` becomes base + existing armor gear + physical outfit perk. `gearStats` remains armor-only so existing UI/tests keep their meaning; add the outfit value separately in the sheet/UI task.
- Save keys are `wardrobe: string[]` and `outfit: ItemStack|null`.

- [x] **Step 1: Add failing state and migration tests**

Cover: valid unlock deduplication; invalid ids discarded; legacy save gets empty wardrobe/null physical outfit/Trail Shirt; crafting succeeds then unlocks once and emits one unlock toast; full inventory neither consumes materials nor unlocks; acquiring through the central inventory path unlocks; locked cosmetic apply returns false and preserves the current look; unlocked apply persists; physical equip/swap/remove and inventory-full refusal; +1..+6 perk application; cosmetic-only selection grants zero; outfit perk plus armor perk sums without mutating permanent stats; health/energy clamp but never refill; save/reload round-trip.

- [x] **Step 2: Run focused tests and verify RED**

Run: `npm test -- --run tests/gear.test.js tests/game.test.js tests/setup.test.js tests/save.test.js`

Expected: FAIL because wardrobe/outfit state and methods do not exist.

- [x] **Step 3: Implement safe state initialization and serialization**

Initialize validated wardrobe/outfit state beside existing armor initialization. If the saved cosmetic `character.look.outfit` is not in `wardrobe`, set only that field to `null`. Serialize `wardrobe` and `outfit` explicitly.

- [x] **Step 4: Implement unlock and cosmetic application paths**

`unlockOutfit(id)` adds only valid ids and returns true only on the first unlock. `applyOutfit(id)` accepts `null` or an unlocked id. Hook successful inventory acquisition after the item actually fits; do not unlock before `clickOutput`/`quickCraft` confirms ownership.

- [x] **Step 5: Implement the dedicated physical slot and effective perk**

Add equip/swap/cursor methods parallel to armor but isolated from `ARMOR_SLOTS`, bag capacity, defense, exposure, and enhancement. Update `equip(i)` so an item with `ITEMS[id].outfit` routes to `wearOutfit(i)`. Sum the fixed perk into `effectiveStats`, call `clampVitals()` on slot changes, and emit `inv`.

- [x] **Step 6: Run focused tests and verify GREEN**

Run: `npm test -- --run tests/gear.test.js tests/game.test.js tests/setup.test.js tests/save.test.js`

Expected: PASS with zero failures.

- [x] **Step 7: Commit the gameplay-state slice**

```powershell
git add src/game/game.js src/game/gear.js src/game/inventory.js tests/gear.test.js tests/game.test.js tests/setup.test.js tests/save.test.js
git commit -m "feat: add wardrobe unlocks and outfit perks"
```

### Task 4: Reusable outfit rendering beneath armor

**Files:**
- Modify: `src/render/characters.js`
- Modify: `src/main.js`
- Modify: `tests/ui.test.js`

**Interfaces:**
- Consumes: `OUTFITS` and `STARTER_CUTS` from Task 1 and `character.look.outfit` from Task 3.
- Produces on `PlayerModel`: `applyLook(raw)` renders free cuts and catalogue designs; `setOutfit(id|null)` is unnecessary unless testing shows a clearer separation. Existing `setArmor(colors)` remains compatible.
- Produces: exported pure helper `outfitVisual(id, unlocked = null)` returning normalized catalogue visual data or the Trail Shirt visual, for deterministic tests.

- [x] **Step 1: Add failing renderer-contract tests**

Instantiate `PlayerModel` and assert all six starter cuts plus one outfit per rarity change visible optional-part signatures; each of the twenty produces a distinct `[details, primary, secondary, accent]` signature; unknown ids fall back to Trail Shirt; armor head/body/feet parts remain visible over outfit parts; toggling armor off restores appropriate hair/accessory visibility; repeated `applyLook` reuses mesh objects instead of adding children.

- [x] **Step 2: Run focused tests and verify RED**

Run: `npm test -- --run tests/ui.test.js`

Expected: FAIL because outfit detail meshes and the visual helper do not exist.

- [x] **Step 3: Add reusable voxel outfit parts to `PlayerModel`**

Create one reusable set of optional meshes for collars, vest panels, sash, belt, apron, coat tails, capelet, shoulder pieces, cuffs, trim, brooch, crown trim, and crystals/glow. Catalogue `details` arrays switch and recolour these parts; do not create twenty rigs or per-frame geometry.

- [x] **Step 4: Apply starter cuts and catalogue designs in render order**

Base appearance uses `look.cut`; a valid `look.outfit` overrides cut palette/details; `setArmor` remains the final visible layer. Ensure damage tint base colours update after every look change.

- [x] **Step 5: Wire world rendering refresh**

Extend the main-loop appearance key to include `character.look.outfit`, cut, and palette changes, or call `applyLook` through the existing `applyLook()` hook so creator changes appear immediately without per-frame rebuilds.

- [x] **Step 6: Run focused tests and verify GREEN**

Run: `npm test -- --run tests/ui.test.js`

Expected: PASS with zero failures.

- [x] **Step 7: Commit the rendering slice**

```powershell
git add src/render/characters.js src/main.js tests/ui.test.js
git commit -m "feat: render reusable character outfits"
```

### Task 5: Creator history, accessibility, starter clothes, and wardrobe cards

**Files:**
- Create: `src/ui/creator-history.js`
- Create: `src/ui/wardrobe-view.js`
- Modify: `src/ui/creator.js`
- Modify: `src/ui/frontdoor.css`
- Modify: `tests/ui.test.js`

**Interfaces:**
- Consumes: expanded look data from Task 1, `OUTFIT_LIST`, and Game methods from Task 3.
- Produces: `createLookHistory(initialLook)` with `push(look)`, `undo()`, `redo()`, `reset()`, `canUndo`, and `canRedo`; snapshots are cloned normalized looks and Randomize/Reset are atomic.
- Produces: `wardrobeCards({ unlocked, applied, preview, rarity })` as pure card view models with `locked`, `state`, `perk`, and rarity label.
- Extends `Creator.mount(parent, { character, withClass, wardrobe = new Set(), applyOutfit = null, onChange })`.

- [x] **Step 1: Add failing pure history and wardrobe-view tests**

Assert atomic history, redo invalidation after a new action, Reset-to-`DEFAULT_LOOK`, fresh history on character/remount, locked/applied/preview states, rarity filters, and locked preview never becoming applied. Assert every selectable button model supplies `ariaPressed`/selected text and every colour gets its `COLOUR_NAMES` label.

- [x] **Step 2: Run focused tests and verify RED**

Run: `npm test -- --run tests/ui.test.js`

Expected: FAIL because creator history and wardrobe view models do not exist.

- [x] **Step 3: Implement history and accessible free controls**

Add Undo, Redo, Randomize, and `Reset to default`. Route each completed appearance choice through one history push. Set `aria-pressed` on swatches/styles/cards, meaningful aria-labels from `COLOUR_NAMES`, tab roles/selected states, and visible selected text.

- [x] **Step 4: Implement the Outfit tab sections and preview lifecycle**

Render `Starter clothes` first: six cuts and colour controls. Render `Crafted wardrobe` as filter chips plus twenty cards with name, written rarity, perk, lock status, Preview, Apply, or Applied. A locked Preview changes only the preview `PlayerModel`; tab change, remount, apply, or creator close restores `character.look`. Applying delegates to `applyOutfit` and only updates on true.

- [x] **Step 5: Make desktop and phone layouts responsive**

Add compact card-grid, rarity badge, focus, disabled/locked, history toolbar, and narrow-screen rules to `frontdoor.css`. Keep the preview stage usable at the existing 720px desktop height and 560px phone creator host.

- [x] **Step 6: Run focused tests and verify GREEN**

Run: `npm test -- --run tests/ui.test.js`

Expected: PASS with zero failures.

- [x] **Step 7: Commit the creator slice**

```powershell
git add src/ui/creator-history.js src/ui/wardrobe-view.js src/ui/creator.js src/ui/frontdoor.css tests/ui.test.js
git commit -m "feat: expand accessible character creator wardrobe"
```

### Task 6: Inventory, crafting, character sheet, and runtime wiring

**Files:**
- Modify: `src/ui/panels.js`
- Modify: `src/ui/hud.js`
- Modify: `src/ui/sheet.js`
- Modify: `src/ui/style.css`
- Modify: `src/main.js`
- Modify: `tests/ui.test.js`

**Interfaces:**
- Consumes: Game wardrobe/outfit methods from Task 3 and Creator mount options from Task 5.
- Produces: Clothing recipe rows sorted by `RARITIES` order and annotated with rarity/perk; one inventory `Outfit` slot calling `game.clickOutfit()`; tooltips that distinguish `Outfit perk` from armor gear; character-sheet lines for base, armor gear, outfit, and effective total.

- [x] **Step 1: Add failing presentation tests**

Assert category routing puts all twenty in Clothing; Clothing sorting is Normal-to-Mythic then name; recipe view data contains written rarity and fixed perk; tooltip identifies outfit rarity/perk and never shows armor/upgrade rank; worn view model includes a separate Outfit slot; character sheet reports armor gear and outfit separately; non-outfit tooltips/gear lines remain byte-for-byte compatible where already tested.

- [x] **Step 2: Run focused tests and verify RED**

Run: `npm test -- --run tests/ui.test.js tests/gear.test.js`

Expected: FAIL because the UI does not recognize outfit items/state.

- [x] **Step 3: Update crafting and inventory presentation**

Route `def.outfit` to Clothing. Add written rarity/perk below outfit recipe titles, rarity sort order, and the visually separate Outfit slot next to but not inside `ARMOR_SLOTS`. Extend tooltip stats without making outfits enhancement candidates.

- [x] **Step 4: Update character-sheet stat presentation**

Keep permanent base and existing armor `gearStats` semantics; show the physical outfit contribution as its own labelled addition and compute the effective result consistently with `Game.effectiveStats`.

- [x] **Step 5: Pass world wardrobe state into the shared creator**

In paused-world mounting, pass `wardrobe: game.wardrobe` and `applyOutfit: (id) => game.applyOutfit(id)`. In new-world creation, pass an empty set and no apply callback so craftable cards are visible/previewable but locked. Ensure pause-close restores any temporary preview.

- [x] **Step 6: Add responsive inventory styles**

Style the Outfit slot, rarity text/borders, and Clothing rows in `style.css`, including the existing narrow/touch layouts and text labels independent of colour.

- [x] **Step 7: Run focused tests and verify GREEN**

Run: `npm test -- --run tests/ui.test.js tests/gear.test.js`

Expected: PASS with zero failures.

- [x] **Step 8: Commit the integrated UI slice**

```powershell
git add src/ui/panels.js src/ui/hud.js src/ui/sheet.js src/ui/style.css src/main.js tests/ui.test.js tests/gear.test.js
git commit -m "feat: integrate outfit crafting and equipment UI"
```

### Task 7: Regression, browser verification, and documentation

**Files:**
- Modify: `README.md`
- Modify: `docs/superpowers/plans/2026-11-29-inclusive-character-wardrobe.md`
- Modify: test files only for defects discovered during verification

**Interfaces:**
- Consumes: all prior tasks.
- Produces: verified build, automated regression evidence, desktop/phone browser evidence, and updated player-facing documentation.

- [x] **Step 1: Run the complete automated suite**

Run: `npm test`

Expected: PASS with zero failed test files and zero failed tests.

- [x] **Step 2: Run the production build**

Run: `npm run build`

Expected: Vite exits 0 and writes `dist/` without unresolved imports or syntax errors.

- [x] **Step 3: Perform desktop browser checks with the Playwright skill**

At 1440×900 verify: unrestricted body/hair/beard/face combinations; undo/redo/random/reset; starter cuts; all 20 cards and six filters; locked preview restores on tab/close; a test-world unlock can be applied; a physical outfit equips separately, changes only its stated effective stat, and armor still overlays it; keyboard traversal exposes selected states and readable rarity text.

- [x] **Step 4: Perform phone browser checks with the Playwright skill**

At 390×844 verify: no clipped creator actions; preview remains visible; tabs, history, starter swatches, wardrobe filters/cards, inventory Outfit slot, and Craft buttons remain reachable by scrolling/touch; rarity/perk text does not overflow.

- [x] **Step 5: Verify legacy and hostile-state flows manually**

Load/import a pre-feature save and confirm its character remains visually unchanged. Inject unknown/duplicate wardrobe ids and an unknown applied outfit, reload, and confirm only invalid wardrobe state is discarded. Fill inventory, attempt an outfit craft, and confirm materials and unlock state remain unchanged.

- [x] **Step 6: Update player-facing documentation**

Update README Character and Crafting bullets to describe unrestricted combinations, six starter cuts, twenty Normal-to-Mythic craftable outfits, permanent cosmetic unlocks, and the independent physical Outfit perk slot.

- [x] **Step 7: Re-run final evidence commands after every verification fix**

Run: `npm test; if ($LASTEXITCODE -eq 0) { npm run build }`

Expected: both commands exit 0 in the same fresh run.

- [x] **Step 8: Mark completed plan checkboxes and commit documentation/evidence fixes**

```powershell
git add README.md docs/superpowers/plans/2026-11-29-inclusive-character-wardrobe.md tests src
git commit -m "docs: finish inclusive wardrobe rollout"
```


