---
name: implement
description: Use when asked to implement an existing repository plan or design checklist, such as `/implement docs/story-progression.md`.
---

# Implement a plan

Example prompt:

```text
/implement docs/story-progression.md
```

In Codex, use `$implement docs/story-progression.md` to select the skill explicitly. A quoted path can contain spaces. Text after the path can narrow the work to a phase, section, or task.

## Read the plan

1. Resolve the path from the repository root. If the path is missing, find the requested plan or ask for its path when several documents fit.
2. Read the full plan and the references needed for the requested scope. Check the current code, tests, and worktree before editing.
3. List the requested deliverables, dependencies, and acceptance checks. Use the plan's task order when it reflects dependencies. Turn a design checklist into concrete changes if file-level steps are missing.
4. Treat future work and optional ideas as context. A direct request to implement a named plan gives the go-ahead for the requested scope. Honor any separate approval or open design decision that the request leaves unresolved.

## Select skills for the work

Use the installed skill descriptions and the repository's `.agents/skills` and `.claude/skills`. Read the full instructions of each selected skill before the relevant work. Recheck skill selection when a later task touches a different system. Use these examples to guide the choice.

| Work in scope | Skills to consider |
| --- | --- |
| Task-by-task implementation plan | `superpowers:executing-plans`. Use `superpowers:subagent-driven-development` when delegation is requested and permitted. |
| Emberglade gameplay or story | `emberglade-rules` and the relevant references. Add `dialogue-systems` for branching dialogue or `rpg` for progression math. |
| World placement, settlements, or creatures | `world-scale-distribution` for world placement. Match the change to `emberglade-villages`, `emberglade-buildings`, `emberglade-castles`, or `emberglade-creatures`. |
| Player movement, active abilities, or game UI | `emberglade-movement`, `emberglade-skills`, or `game-ui-ux` for the affected system. Use `asd-ste100` for instructions and status text. |
| Saves, regressions, or unexpected failures | `save-systems`, `superpowers:test-driven-development`, or `superpowers:systematic-debugging` as applicable. |

Use any other matching skills from the catalog. If a skill is unavailable, follow the repository's existing workflow for that work. Map stale file names and commands to their current equivalents. Follow explicit changes to current behavior in the requested plan. Keep unaffected project rules and save compatibility. If a conflict leaves a material decision unresolved, explain it and continue with independent work.

## Execute and verify

Implement the scoped tasks in dependency order. Verify existing work before marking a task complete. Check the affected entry points and older saves when the change touches persisted state.

Use `superpowers:verification-before-completion` for the final checks. Run the relevant repository commands and any manual checks the plan requires. Update the plan's existing checkboxes only for verified tasks. Report the changes, check results, assumptions, and any unfinished items.
