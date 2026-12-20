/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

import { check, LEGACY_DIR } from './check-diff-rules.mjs';

function repo() {
  const cwd = mkdtempSync(join(tmpdir(), 'diff-rules-'));
  const git = (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
  git('init', '-q', '-b', 'base');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  const write = (file, content = 'x\n') => {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), content);
  };
  write(`${LEGACY_DIR}old/Old.tsx`, 'export const Old = 1;\n'.repeat(20));
  write('README.md');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  git('checkout', '-q', '-b', 'head');
  const commit = () => {
    git('add', '-A');
    git('commit', '-q', '-m', 'change');
  };
  return { cwd, git, write, commit };
}

test('a clean diff passes', () => {
  const { cwd, write, commit } = repo();
  write('packages/ai-chat/src/chat/components/New.tsx');
  commit();
  assert.deepEqual(check({ cwd, base: 'base' }), []);
});

test('a new file under components-legacy fails', () => {
  const { cwd, write, commit } = repo();
  write(`${LEGACY_DIR}New.tsx`);
  commit();
  const problems = check({ cwd, base: 'base' });
  assert.equal(problems.length, 1);
  assert.match(
    problems[0],
    /components-legacy\/New\.tsx: components-legacy is closed/
  );
});

test('edits, deletes, moves and new tests in components-legacy pass', () => {
  const { cwd, write, commit } = repo();
  write(
    `${LEGACY_DIR}old/Old.tsx`,
    `${'export const Old = 1;\n'.repeat(20)}export const Fix = 1;\n`
  );
  write(`${LEGACY_DIR}old/__tests__/Old.test.tsx`);
  commit();
  renameSync(
    join(cwd, `${LEGACY_DIR}old/Old.tsx`),
    join(cwd, `${LEGACY_DIR}Old.tsx`)
  );
  commit();
  assert.deepEqual(check({ cwd, base: 'base' }), []);
});

test('a tracked draft fails', () => {
  const { cwd, write, git } = repo();
  write('.github/plan-drafts/x/PLAN.md');
  git('add', '-f', '.github/plan-drafts/x/PLAN.md');
  git('commit', '-q', '-m', 'draft');
  const problems = check({ cwd });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /plan-drafts\/x\/PLAN\.md: working drafts/);
});

test('an agent-name branch prefix fails', () => {
  const { cwd } = repo();
  for (const branch of ['claude/fix', 'codex/x', 'Copilot/y', 'gemini/z']) {
    assert.equal(check({ cwd, branch }).length, 1, branch);
  }
  for (const branch of ['fix-cursor-position', '3031-llms', 'bobcat/x']) {
    assert.deepEqual(check({ cwd, branch }), [], branch);
  }
});

test('a legacy file that main already has passes', () => {
  const { cwd, git, write, commit } = repo();
  git('checkout', '-q', '-b', 'main', 'base');
  write(`${LEGACY_DIR}FromMain.tsx`);
  commit();
  git('checkout', '-q', 'head');
  git('merge', '-q', '--no-edit', 'main');
  assert.deepEqual(check({ cwd, base: 'base', landedRef: 'main' }), []);
  assert.equal(check({ cwd, base: 'base', landedRef: 'missing' }).length, 1);
});
