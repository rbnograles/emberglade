import { defineConfig, configDefaults } from 'vitest/config';

// Only this checkout's own tests. Other work in progress lives in copies of the whole project under
// .claude/worktrees/, each with its own tests: left in, a run takes several times as long, tests time
// out under the load, and a failure may belong to someone else's unfinished branch.
// Many tests build a whole world, or every model in the game. A world (its region map, its towns and
// its road network) takes about three seconds alone, and a test may build several; with all the files
// running at once they can pass vitest's 5 s default without anything being wrong, so each test gets 30 s.
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, '.claude/**'], testTimeout: 30000 },
});
