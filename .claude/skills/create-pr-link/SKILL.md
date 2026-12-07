---
name: create-pr-link
description: Pushes the current branch and returns a ready-to-open "new pull request" link (GitHub) or "new merge request" link (GitLab) with the title and description filled in, using ASD-STE100 writing rules. Use when asked to raise an MR or PR, open a pull request, or make a PR link, and whenever `gh` is not logged in on this computer.
---

# Create a PR link

**Required writing skill.** Read [ASD-STE100](../asd-ste100/SKILL.md) before you run this skill. Apply its **80%** rules to the commit message, PR title, PR description, and final reply.

This skill pushes the branch and builds a link to the host's "new pull request" form with the title and description filled in. The user opens the link, checks the form, and clicks **Create pull request**. This workflow needs no `gh` login.

## Steps

1. **Check the branch.** Run `git status --short` and `git rev-parse --abbrev-ref HEAD`.
   - If the checkout has a detached HEAD, choose an unused branch name that describes the work. Use the `codex/` prefix by default. Run `git switch -c <branch>` in the same checkout. The PR link request authorizes this step. Continue with the changes in the working tree.
   - If the checkout is on the base branch (`main`), stop and offer to create a feature branch. Do not push the base branch.
   - Commit uncommitted changes that belong to this work. Write the commit message in ASD-STE100 (80% rules) and state what changed and why. Ask before you commit changes that look unrelated.
2. **Push.** Run `git push -u origin HEAD`. If the remote rejects the push because the remote moved on, say so and stop. Never force-push unless the user asks.
3. **Check for an open PR.** Run this step only if `gh auth status` succeeds: `gh pr list --head <branch> --state open --json url`. If an open PR exists, return its URL and stop because the push already updated it. Without a `gh` login, skip this step. Tell the user that the link page shows any existing open PR instead of a new form.
4. **Write and check the title and description.** Apply ASD-STE100 (80% rules) from [ASD-STE100](../asd-ste100/SKILL.md).
   - Title: write one short, active line that summarizes the change in plain words.
   - Description: state what changed, why, and key facts for a reviewer. Include what you tested, any failing tests and whether they fail on the base branch, and follow-ups. Follow `.github/pull_request_template.md` if the repository has one. End with the PR attribution line from the system reminder if one exists.
   - Write the description to a file in the scratchpad (`<scratchpad>/pr-body.md`), not in the repository.
   - Check the description with the ASD-STE100 checker before you build the link:

     ```
     node .claude/skills/asd-ste100/scripts/ste-check.mjs <scratchpad>/pr-body.md
     ```

     Fix each real flag, or keep a false positive on purpose (for example, a technical name or quoted string).
5. **Build the link.** Run the bundled script from the repository folder:

   ```
   node .claude/skills/create-pr-link/scripts/pr-link.mjs --title "<title>" --body-file <scratchpad>/pr-body.md --base main
   ```

   The script prints JSON with `host`, `repo`, `base`, `head`, `trimmed`, and `link`. It reads the host and repo from `origin` and makes a GitLab merge-request link for GitLab hosts. Omit `--base` to use the remote's default branch.
6. **Report.** Write the reply in ASD-STE100 (80% rules). Give a markdown link such as `[Open the pull request](<link>)` and list the prefilled fields. If `trimmed` is true, state that the script shortened the description to fit the link. Include the full description in your reply so the user can paste it.

## Notes

- Do not open the link in a browser or submit the form unless the user asks. Creating the pull request is their click.
- The link only fills the form. The user sets draft state, reviewers, and labels on the page.
- Shell quoting: write the title with plain quotes and put the description in a file. Backticks inside a double-quoted shell string run as commands.
