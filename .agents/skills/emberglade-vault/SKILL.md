---
name: emberglade-vault
description: Keeps the Emberglade context vault in Obsidian (Ryan's Personal Collections/Emberglade) in step with the repository. Use at the start of a session to load project context, when asked to check, recheck, refresh, update or sync the vault, the brain, the brain graph or the context notes, after finishing a feature or a merge, after adding, moving or deleting source files, tests, docs or skills, and when a hand-written vault note (product spec, architecture, backlog, runbook, working knowledge, a system overview) looks out of date.
---

# Emberglade vault

**Required writing skill.** Read [ASD-STE100](../asd-ste100/SKILL.md) when you use this skill. Apply its writing rules to your output.

The vault at `D:\Code\Obsidian\Ryan's Personal Collections\Emberglade` is the project's context
store. Half of it is generated from the repository by `scripts/sync-vault.mjs`; half is written by
hand. This skill rechecks the vault against the code, regenerates the generated half, and tells you
which hand-written notes to bring up to date.

## Layout

| Path in the vault | What | Written by |
| --- | --- | --- |
| `Emberglade/00 - Start Here.md` | the hub; its Snapshot block is generated | hand + script |
| `Emberglade/01`–`06 - *.md` | product spec, architecture, backlog and verification, runbook, working knowledge, vault maintenance | hand |
| `Emberglade/Systems/<name>.md` | prose overview above `## Map`, generated block below | hand + script |
| `Emberglade/Repo/<repo path>.md` | one note per repo file (markdown files keep their own name) | script |
| `Emberglade/Maps/*.md` | folder maps, Repo Map, Systems Map, Hotspots, Test Coverage, Docs Timeline, Skills Map, Assets, Vault Sync Report and Log | script |
| `Emberglade/Skills/<name>.md` | one note per project skill | script |
| `Emberglade/Emberglade Brain.canvas` | the brain: hub, systems ring, key files, import arrows | script |
| `Emberglade/Maps/.vault-sync.json` | manifest of the last sync | script |
| `Coding Standard/Emberglade Coding Standards.md` | review rules | hand |

Generated text sits between `<!-- vault-sync:start -->` / `<!-- vault-sync:end -->`, or in named
blocks `<!-- vault-sync:start:system -->` and `<!-- vault-sync:start:snapshot -->`. **Never edit
inside the markers**: the next sync overwrites it. Per-file notes go under the `## Notes` heading
after a generated note's end marker; they are kept.

## Procedure

Run from the root of the checkout being described (the main checkout `D:\Code\GameDev\survival-craft`
or a worktree). It needs only Node and git.

1. **Load context and graphs.** Read `Emberglade/00 - Start Here.md` and `Emberglade/Maps/Vault Sync Report.md`.
   Then inspect the Obsidian graphs and maps (`Emberglade/Emberglade Brain.canvas`,
   `Emberglade/Maps/Systems Map.md`, `Emberglade/Maps/Hotspots.md`) to see the current system shape
   and cross-system dependencies. If the task is in one area, read that system note too.
2. **Check drift.**
   ```powershell
   node .agents/skills/emberglade-vault/scripts/sync-vault.mjs --check
   ```
   It writes nothing; it reports files added, modified and removed since the last sync, files with
   no system or summary, stale notes and broken links. If the user only asked for context, stop here
   and summarise.
3. **Sync.** Prefer a committed state (`main`, or the branch about to merge): in the shared main
   checkout other sessions' half-done files are also picked up.
   ```powershell
   node .agents/skills/emberglade-vault/scripts/sync-vault.mjs
   ```
4. **Act on the report** (`Emberglade/Maps/Vault Sync Report.md`):
   - *File in no system* → add a `match` path or glob to the right system in `systems.json`.
   - *File with no summary* (no usable header comment) → add a one-sentence entry to `summaries` in
     `systems.json`, in the project's plain style, saying what the file does.
   - *Test or doc in the wrong system* → `testSystems` / `docSystems` override.
   - *Stale notes* (repo file deleted) → confirm, then run with `--prune` to move them to
     `Emberglade/Archive`.
   - *Broken links* → fix the hand-written note that holds them.
   Re-run the sync after changing `systems.json`.
5. **Update the hand-written notes the change made stale.** Read the changed files and the
   `Changed files since the last sync` list, then:
   - the system note's prose (how it works, rules and pitfalls, where to start reading);
   - `01 - Current Product Spec` for player-facing facts (level caps, counts, modes, regions);
   - `02 - Technical Architecture` for layers, saves, debug hooks, performance;
   - `03 - Backlog and Verification` for known failing tests and open problems (with the commit);
   - `04 - Developer Runbook` for commands, flags and controls;
   - `05 - Working Knowledge` for a gotcha learned this session.
   Verify every fact against the code before writing it. Bump the note's `updated` date and
   `checked-against` commit. Use full-path wikilinks for repo notes
   (`[[Emberglade/Repo/src/game/game.js.md|game.js]]`) and plain names for numbered, system and map
   notes (`[[Vehicles]]`, `[[Hotspots]]`).
6. **Lint.** Run `--check` again: it must report no broken links. Say what was synced and what was
   left for the owner.

## systems.json

`systems.json` beside this file holds what the script cannot judge: the vault path, the 19 systems
(name, colour, blurb, `match` globs, exact paths first), one-line `summaries`, `hubs` (files ignored
when guessing a test's system), `testSystems` and `docSystems` overrides, `snapshotNotes`,
`lintFolders`, `canvasLinksPerSystem`, and `graph`.

`graph: "clusters"` (the default) is what gives Obsidian's graph view its brain-map shape: a note
links only to files of its own system (a doc to its main system), only the three strongest
dependencies link one system to another, and every other reference is written as a plain path with
its system named. `"full"` links everything and turns the graph into one tangle. The graph view's
filter (`-path:"Emberglade/Maps"`), colour groups and forces live in the vault's
`.obsidian/graph.json`, and the folder colours in `.obsidian/snippets/emberglade-folders.css`;
keep their colours in step with any new system or folder. Adding a system means adding it here and writing its
prose in the vault, then syncing; give it a colour distinct from the others and from the graph view
groups.

## Other flags

- `--vault <dir>` / `--repo <dir>`: other locations (the vault also honours `$EMBERGLADE_VAULT`).
- `--digest <file.json>`: dump every file's header, exports, imports and outline, for an agent that
  writes summaries or system prose.

## Rules

- The vault belongs to the owner. Never delete notes outside `Emberglade/` or rewrite their
  hand-written notes wholesale; edit sections.
- Do not change Obsidian's own settings beyond the graph colour groups the vault documents.
- Never copy another game's content into the notes; the vault describes Emberglade only.
- The Obsidian CLI is off in this install. Write files directly; if the owner turns the CLI on
  (Settings → General → Advanced), `Obsidian.com` can search and read backlinks too.
