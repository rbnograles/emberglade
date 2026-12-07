# Emberglade

Read [ASD-STE100](.agents/skills/asd-ste100/SKILL.md) before you respond to an Emberglade prompt or use a project skill. Use the 80% rules for explanations, plans, and technical writing. Use strict rules for player instructions. Keep the voice of lore, dialogue, quest flavour, and item descriptions. Use the language the user requests.

If a project skill and a user-installed skill have the same name, use the copy in `.agents/skills/` for this project.

## Vault context and Graph View

For each Emberglade prompt, check if the task needs project context beyond the prompt or the files it names. If it does, use the [Emberglade vault skill](.agents/skills/emberglade-vault/SKILL.md). Start with `00 - Start Here.md` and follow links to the relevant notes.

Use Obsidian Graph View when you need to see how notes or systems connect. Use the local graph for one note or system. Use the full Graph View for relationships across systems. If you cannot open Obsidian, follow the note links in the vault and say so if the missing view affects your answer.

Check claims about current game behavior against the repository. Read the vault for context without running a sync. Follow the vault skill's sync procedure when the task calls for a sync.
