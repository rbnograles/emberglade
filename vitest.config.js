import { defineConfig, configDefaults } from 'vitest/config';

// Only this checkout's own tests. Other work in progress lives in copies of the whole project under
// .claude/worktrees/, each with its own tests: left in, a run takes several times as long, tests time
// out under the load, and a failure may belong to someone else's unfinished branch.
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, '.claude/**'] },
});
