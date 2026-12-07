# Chronicle path illustrations

Generated for Emberglade with the built-in image-generation tool on 2026-12-03, using the path scenes and summaries in src/game/story/questlines.js. One distinct landscape painting per path. JPEG copies use quality 88 at original resolution; source PNGs remain in Codex generated_images.

- forge.jpg — Orelda Emberforge at the cliff-top forge
- hunter.jpg — Thorne Greystalk tracking a great beast
- hearths.jpg — Elowen Mossmantle restoring an elemental hearth
- arcanist.jpg — Ottilie Starweave channeling starlight
- vanguard.jpg — Rael Ironward protecting a mountain settlement
- sovereign.jpg — Caelen Highwall overlooking a canyon fortress
- artisan.jpg — Sable Threadweaver weaving luminous sunweave
- pardon.jpg — Sovereign's Absolution armor in Velaris's cathedral
- invocations.jpg — Kaien Arashi at the cliff-top dojo

Mapped explicitly by PATH_ART in src/ui/story/chronicle.js. These paintings illustrate path themes; displaying them does not unlock trials or rewards.

## Skill icons

`skill-icons-design.png` is the approved 1254 × 1254 sheet of 55 active skill icons,
generated on 2026-12-04. `src/ui/skills/skill-icons.js` maps skill IDs to measured tile bounds;
the shared renderer in `src/ui/skills/skillbar.js` uses those crops in the desktop and touch
bars, loadout editor, skill tree, and skill picker. Captions and the brand tile are
excluded. Replacing or resizing the sheet requires updating the crop coordinates.

`src/ui/story/chronicle.js` provides a Skills chapter for every active and passive skill.
The chapter reader reuses the same skill artwork mapping; passive entries use a
family illustration. The catalog displays current ranks and unlock requirements
without changing skill points or loadouts.
