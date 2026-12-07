# Emberglade

Read [ASD-STE100](.agents/skills/asd-ste100/SKILL.md) before you respond to an Emberglade prompt or use a project skill. Use the 80% rules for explanations, plans, and technical writing. Use strict rules for player instructions. Keep the voice of lore, dialogue, quest flavour, and item descriptions. Use the language the user requests.

If a project skill and a user-installed skill have the same name, use the copy in `.agents/skills/` for this project.

## Vault context and Graph View

For each Emberglade prompt, check if the task needs more project context. Use the [Emberglade vault skill](.agents/skills/emberglade-vault/SKILL.md) when the task needs that context. Use the skill when you check the current state before planning changes. Start with `00 - Start Here.md`. Read `Maps/Vault Sync Report.md` to check the vault revision. Follow links to the relevant system, repository, and hand-written notes.

Use Obsidian Graph View when you need to see how notes or systems connect. Use the local graph for one note or system. Use the full Graph View for relationships across systems. If you cannot open Obsidian, follow the note links in the vault and say so if the missing view affects your answer.

Check claims about current game behavior against the repository. Read the vault for context without running a sync. Follow the vault skill's sync procedure after changes that affect the vault.
