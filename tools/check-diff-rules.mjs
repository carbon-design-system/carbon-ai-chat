#!/usr/bin/env node
/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Rules a pull request's diff must meet. Prints each problem and exits 1.
//
//   node tools/check-diff-rules.mjs [--base <ref>] [--branch <name>]
//
// --base   compare HEAD with the merge base of <ref>: no new files under
//          components-legacy (test files, and files already on main, excepted)
// --branch the PR's head branch name: no leading agent-name prefix
// Always:  no tracked files under the git-ignored draft folders

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const LEGACY_DIR = 'packages/ai-chat/src/chat/components-legacy/';
export const DRAFT_DIRS = [
  '.github/plan-drafts/',
  '.github/pr-drafts/',
  '.github/issue-drafts/',
  '.github/adr-drafts/',
];
export const AGENT_PREFIX = /^(claude|codex|copilot|cursor|bob|gpt|gemini)\//i;
const TEST_FILE = /(^|\/)__tests__\/|\.(test|spec)\.[cm]?[jt]sx?$/;

// main still takes legacy fixes, so a merge from main into next can add a
// legacy file this PR didn't write.
export const LANDED_REF = 'refs/remotes/origin/main';

function onRef(cwd, ref, file) {
  try {
    execFileSync('git', ['cat-file', '-e', `${ref}:${file}`], {
      cwd,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
}

export function check({
  cwd = process.cwd(),
  base,
  branch,
  landedRef = LANDED_REF,
} = {}) {
  const problems = [];
  if (base) {
    const added = git(cwd, [
      'diff',
      '--diff-filter=A',
      '--find-renames',
      '--name-only',
      `${base}...HEAD`,
      '--',
      LEGACY_DIR,
    ]);
    const own = added.filter(
      (path) => !TEST_FILE.test(path) && !onRef(cwd, landedRef, path)
    );
    for (const file of own) {
      problems.push(
        `${file}: components-legacy is closed to new files; new UI goes in components/ (references/code-patterns.md).`
      );
    }
  }
  for (const file of git(cwd, ['ls-files', '--', ...DRAFT_DIRS])) {
    problems.push(
      `${file}: working drafts are git-ignored and never committed (AGENTS.md).`
    );
  }
  if (branch && AGENT_PREFIX.test(branch)) {
    problems.push(
      `branch ${branch}: branch names don't name a coding agent (references/conventions.md).`
    );
  }
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const value = (flag) => {
    const index = args.indexOf(flag);
    return index >= 0 ? args[index + 1] : undefined;
  };
  const problems = check({ base: value('--base'), branch: value('--branch') });
  for (const problem of problems) {
    console.error(problem);
  }
  process.exit(problems.length ? 1 : 0);
}
