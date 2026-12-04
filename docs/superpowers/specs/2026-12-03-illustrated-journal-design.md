# Illustrated journal

Status: implemented as fullscreen Your Chronicle. Follow-up requests added nine generated path paintings, a catalog showing every path before discovery, gold quest instructions, and a Skills chapter with every active and passive skill. Locked paths show artwork, summaries, and entry requirements; progression and undiscovered trial details stay gated.

2026-12-04: Renamed the UI class, modules, DOM controls, and artwork directory to Chronicle. The Stories chapter is now named Chronicle. The Skills chapter supports family, active/passive, learned-status, and text filters, with generated icons for all 55 active skills. Browsing is read-only. Legacy `game.journal` save data, `journalRows()` data-provider methods, and the `journal` key-binding key remain compatible; player-facing controls and notifications use Chronicle.

## Intent

Make Emberglade's journal feel like an illustrated record of the player's journey, following the supplied framed-art reference. Put a centered picture at the heart of lore, paths, skills, and story browsing.

## Approaches

1. Illustrated chapter reader (recommended): a compact thumbnail index beside one selected entry, with a large centered painting and readable details underneath. Gives the art enough space and reduces simultaneous text.
2. Illustrated card gallery: retain the current multi-column arrangement and add paintings above each card. Faster to scan several entries, but long path milestones still produce dense columns.

## Proposed design

- Keep the journal's warm dark leather colors, gold accents, chapter tabs, progress counts, and Close (J) control.
- Paths, Story World, and Seals use the chapter reader. Selection shows the entry's title, a centered framed landscape illustration, narrative, then objectives and rewards.
- The thumbnail index shows title, progress/state, and selected state. On narrow screens it moves above the reader and remains keyboard accessible.
- Keep existing story category and arc filters. Preserve Claim Reward, Claim All Ready, Track on HUD, and Track & Locate behavior.
- Add a Skills chapter as an illustrated reference to the existing skill families and arts; skill spending and loadout editing stay in the existing character interface.
- Illustrate world lore using the same visual language. Keep practical reference information readable and preserve discovery restrictions; unknown entries must not expose hidden story or guardian identities through artwork.
- Use painterly fantasy scenes consistent with the existing NPC portraits and Hesper camp art. Generate distinct path paintings for Forge, Beast Hunter, Hearths, Arcanist, Vanguard, Sovereign & Hero, Loom & Rune, Absolute Pardon, and Unbound Will. Provide matching story/lore and skill-family artwork, reusing a relevant family illustration for related entries instead of inventing different canonical scenes for every quest.
- Artwork contains no baked-in titles, rewards, interface controls, or lettering. Text remains accessible HTML.
- Store optimized assets in public/journal/ with an explicit asset-to-entry mapping. Load selected art eagerly and thumbnails lazily; preserve readable content if art cannot load.

## Scope and constraints

This is a presentation change. Existing progression, rewards, quest definitions, saves, and discovery rules remain authoritative. Creature and item reference behavior remains available. Use the existing JavaScript DOM UI and Vite asset serving.

## Verification

Check desktop and narrow layouts in the browser, keyboard navigation and selection, filtering, tracking and claim actions, undiscovered states, and missing-image behavior. Run the existing automated suite and production build after implementation.
