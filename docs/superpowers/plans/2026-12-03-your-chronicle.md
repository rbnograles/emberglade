# Your Chronicle Implementation Plan

**Goal:** Redesign the journal as Your Chronicle, an illustrated reader for the player's journey.

**Architecture:** Preserve existing journal renderers and their game action handlers. A presentation helper turns narrative cards into a thumbnail index and selected reading pane. Use existing local paintings and portraits.

**Tech Stack:** JavaScript DOM, CSS, Vite.

**Spec:** ../specs/2026-12-03-illustrated-journal-design.md

## Scope ruling

The user's follow-up narrows this pass to redesigning and renaming the journal. Reuse current art rather than generating a new collection or adding a skill catalog. Keep all existing chapters and functionality.

## Design

Deep teal #14282c, ink #0c1a1e, antique gold #c6a66c, parchment text #eee5d2, muted sage #a6b7ad. Georgia for chapter titles, existing Nunito for controls and body. Narrow framed thumbnail index on the left; centered art above left-aligned narrative in the reading pane. At mobile widths the index becomes a horizontal strip.

## Tasks

- [x] Add a reusable narrative reader in src/ui/chronicle.js, preserving original article nodes and event handlers. Persist selected entry per chapter and retain focus after selection.
- [x] Integrate it into paths, story, seals, and world lore in src/ui/journal.js. Add corresponding existing artwork and respect undiscovered entries. Rename visible journal labels to Your Chronicle and Story World to Stories.
- [x] Add responsive styles in src/ui/chronicle.css and import them through the reader module. Keep other reference chapters usable within the new shell.
- [x] Run npm test and npm run build. Inspect desktop and narrow layouts, entry selection, filters, hidden entries, and tracking controls in a browser.

## Verification results

- Production build passes (existing large-chunk advisory remains).
- Full suite: 1,340 passed, 6 failed across 5 files. Failures concern existing quality limits, armor set counts/emblems, sovereign story expectations, questline step totals, and a homestead timeout. No affected source modules were changed by this work. Log: output/chronicle-test-results.log.
- Browser preview at 1360×960 and 390×844: rendered art inspected; no Chronicle horizontal overflow; selection persists after Track on HUD; story filters clear and repopulate the reader; undiscovered world entries have no artwork; empty paths and seals remain readable. Used a local Journal preview with unlocked paths to exercise populated views, because the fresh dev session gates them behind discovery.
- Screenshots: output/chronicle-desktop.png and output/chronicle-mobile.png.

## Review focus

## Illustrated path catalog follow-up

Implemented the user's subsequent requests: fullscreen shell; all nine paths browsable from a fresh game; nine distinct generated landscape paintings integrated through PATH_ART; gold path, story, and seal instructions; reward text on a separate muted line. Original artwork is retained in Codex generated_images; optimized 1536×1024 JPEG assets in public/journal total about 5 MB.

Validation: 95 targeted UI/teacher tests passed, production build passed, all nine unique artwork URLs decoded in the real browser, locked entries expose no tracking action, unlocked entries retain rewards, and computed quest text color is gold. Desktop and mobile screenshots inspected; mobile has no horizontal overflow. Latest previews: output/chronicle-new-art-desktop.png and output/chronicle-new-art-mobile.png.

Selection after filtering or claiming must stay valid. Hidden entries must not reveal artwork. Missing images must leave readable content. A narrow viewport must not overflow the screen. Keyboard focus must remain visible and useful after entry selection.
