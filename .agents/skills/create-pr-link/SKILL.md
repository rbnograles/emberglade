---
name: create-pr-link
description: Pushes the current branch and gives back a ready-to-open "new pull request" link (GitHub) or "new merge request" link (GitLab) with the title and description already filled in. Use when asked to raise an MR or PR, open a pull request, or make a PR link, and whenever `gh` is not logged in on this computer, so the pull request cannot be created from the command line.
---

# Create a PR link

**Required writing skill.** Read [ASD-STE100](../asd-ste100/SKILL.md) when you use this skill. Apply its writing rules to your output.

Pushes the branch, then builds a link to the host's own "new pull request" form with the title and
description filled in. The person opens the link, checks it, and clicks **Create pull request**
themselves. No `gh` login is needed.

## Steps

1. **Check the branch.** Run `git status --short` and `git rev-parse --abbrev-ref HEAD`.
   - If the checkout has a detached HEAD, choose an unused branch name that describes the work.
     Use the `codex/` prefix by default. Run `git switch -c <branch>` in the same checkout.
     The PR link request authorizes this step. Continue with the changes in the working tree.
   - If the checkout is on the base branch (`main`), stop and offer to create a feature branch.
     Do not push the base branch.
   - Uncommitted changes that belong to this work: commit them, with a message that says what
     changed and why. Changes that look unrelated: ask before committing them.
2. **Push.** `git push -u origin HEAD`. If the push is rejected (the remote moved on), say so and
   stop. Never force-push unless the person asks.
3. **Look for an open PR first,** only if `gh auth status` succeeds:
   `gh pr list --head <branch> --state open --json url`. If one exists, give its URL and stop: the
   push already updated it. Without a `gh` login, skip this step and mention that an open PR for
   the branch, if any, will show on the link's page instead of a new form.
4. **Write the title and description.**
   - Title: one line that summarises the change, in plain words.
   - Description: what changed, why, and anything a reviewer should know (what was checked and
     how, tests that fail and whether they also fail on the base branch, follow-ups). Follow the
     repo's PR template if it has one (`.github/pull_request_template.md`). End with the PR
     attribution line from the system reminder, when one is given.
   - Write the description to a file in the scratchpad, not in the repo.
5. **Build the link** with the bundled script, run from the repository folder:

   ```
   node <this skill's folder>/scripts/pr-link.mjs --title "<title>" --body-file <scratchpad>/pr-body.md --base main
   ```

   It prints JSON: `host`, `repo`, `base`, `head`, `trimmed`, `link`. It reads the host and repo
   from `origin`, and makes a GitLab merge-request link when the host is GitLab. Leave `--base` out
   to use the remote's default branch.
6. **Report.** Give the link as a markdown link, such as `[Open the pull request](<link>)`, and say
   what is filled in. If `trimmed` is true, say that the description was shortened to fit the link
   and give the full text in the reply so it can be pasted in.

## Notes

- Do not open the link in a browser or submit the form unless the person asks: creating the pull
  request is their click.
- The link only fills in the form. Draft state, reviewers and labels are set on the page.
- Shell quoting: write the title with plain quotes and the description to a file. Backticks inside
  a double-quoted shell string run as commands.
