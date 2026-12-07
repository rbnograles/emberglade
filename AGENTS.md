# Emberglade

Read [ASD-STE100](.agents/skills/asd-ste100/SKILL.md) before you respond to an Emberglade prompt or use a project skill. Use the 80% rules for explanations, plans, and technical writing. Use strict rules for player instructions. Keep the voice of lore, dialogue, quest flavour, and item descriptions. Use the language the user requests.

If a project skill and a user-installed skill have the same name, use the copy in `.agents/skills/` for this project.

## Obsidian vault and graph context

Always use the Emberglade Obsidian vault (`D:\Code\Obsidian\Ryan's Personal Collections\Emberglade`) and its graphs when you check the current state of the game before planning changes or edits.

1. Read `00 - Start Here.md` and `Maps/Vault Sync Report.md` first to confirm the vault commit and drift.
2. Inspect the Obsidian graph views and maps to trace dependencies and impact:
   - `Emberglade Brain.canvas` for the system ring, top files, and cross-system import links.
   - `Maps/Systems Map.md`, `Maps/Hotspots.md`, and `Maps/Repo Map.md` for architecture shape and high-coupling files.
   - `Systems/<name>.md` and `Repo/<path>.md` for the area you plan to change.
3. Read the matching hand-written context notes (`01 - Current Product Spec.md` through `05 - Working Knowledge.md`) for active rules, known issues, and gotchas.
4. After you finish changes, run the [emberglade-vault](.agents/skills/emberglade-vault/SKILL.md) skill to sync the generated notes, graphs, and stale hand-written notes.
