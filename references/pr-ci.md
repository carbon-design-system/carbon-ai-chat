# pr-ci.md — reading a pushed PR's CI

Load this after you push a branch, to decide whether its PR is green.

Every PR gets a `ci-check` run with the full suites. Once a branch is pushed, read that run instead of rerunning the full suites locally.

- **Green needs a run for the head commit.** `gh pr checks` lists only checks that started, so a run that never started looks like "nothing failing". Confirm a passing `ci-check` run for the PR's head SHA with `gh run list --branch <branch> --workflow ci-check --json headSha,conclusion`. Report "no run" as its own state.
- **A red aggregate `test` check is often a cancelled duplicate.** Look for a later successful run at the same head before you treat it as a failure.
- **No Actions run at all** (only DCO, Mend, or Netlify show): push an empty `chore: rerun ci` commit to restart it. PRs squash-merge, so it leaves no trace.
