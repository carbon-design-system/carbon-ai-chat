/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  annotation,
  codeLines,
  escapeData,
  escapeProperty,
  kindOf,
  lineWarnings,
  parseDiff,
  run,
} from './check-copy.mjs';

const SCRIPT = join(
  resolve(dirname(fileURLToPath(import.meta.url))),
  'check-copy.mjs'
);

function repo(files) {
  const cwd = mkdtempSync(join(tmpdir(), 'check-copy-'));
  const git = (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
  git('init', '-q', '-b', 'base');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  writeFileSync(join(cwd, 'README.md'), 'Start here.\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  git('checkout', '-q', '-b', 'head');
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), content);
  }
  git('add', '-A');
  git('commit', '-q', '-m', 'change');
  return cwd;
}

const rules = (kind, text) =>
  lineWarnings(kind, text).map((r) => r.split(' ')[0]);

test('markdown rules', () => {
  for (const [text, expected] of [
    ['Run it — then stop.', ['dash']],
    ['Pages 3–6 load.', ['dash']],
    ['Wait -- then go.', ['dash']],
    ['Ship it 🚀', ['emoji']],
    ['Call it in order to start.', ['filler']],
    ['We recommend this.', ['pronoun']],
    ['Read our guide.', ['pronoun']],
    ['Plain prose that you can read.', []],
    ['Use `a -- b` and `x — y` in code.', []],
    ['See [the guide](https://x.dev/a—b).', []],
    ['The label reads "we did it".', []],
    ['Handle I/O errors.', []],
    ['A list item with - a hyphen.', []],
  ]) {
    assert.deepEqual(rules('markdown', text), expected, text);
  }
});

test('comment and string rules', () => {
  assert.deepEqual(rules('comments', '   * Opens the panel — fast.'), ['dash']);
  assert.deepEqual(rules('comments', '  // simply call it'), ['filler']);
  assert.deepEqual(rules('comments', '  // we call it'), []);
  assert.deepEqual(rules('comments', 'const a = b - c; // fine'), []);
  assert.deepEqual(rules('comments', 'const dash = "—";'), []);
  assert.deepEqual(
    rules('comments', '  // eslint-disable-next-line no-alert -- demo only'),
    []
  );
  assert.deepEqual(rules('strings', '  "pager": "Items 1–10 of {total}",'), []);
  assert.deepEqual(rules('strings', '  "a": "Loading — please wait",'), [
    'dash',
  ]);
});

test('skipped and covered paths', () => {
  for (const file of [
    'references/copy/revision-pass.md',
    'references/tone.md',
    '.claude/skills/caic-pr/SKILL.md',
    '.agents/skills/x.md',
    '.bob/skills/carbon-builder/SKILL.md',
    'packages/ai-chat/CHANGELOG.md',
    'packages/ai-chat/docs/api/markdown/a.md',
    'packages/ai-chat/dist/a.md',
    'package.json',
  ]) {
    assert.equal(kindOf(file), null, file);
  }
  assert.equal(kindOf('docs/adr/0001-x.md'), 'markdown');
  assert.equal(
    kindOf('packages/ai-chat/src/chat/languages/en.json'),
    'strings'
  );
  assert.equal(kindOf('packages/ai-chat-components/src/a/b.ts'), 'comments');
});

test('diff parsing numbers added lines in the new file', () => {
  const files = parseDiff(
    'diff --git a/x.md b/x.md\n--- a/x.md\n+++ b/x.md\n@@ -1,0 +2,2 @@\n+one\n+two\n@@ -9 +11 @@\n-old\n+new\n'
  );
  assert.deepEqual(files.get('x.md'), [
    { line: 2, text: 'one' },
    { line: 3, text: 'two' },
    { line: 11, text: 'new' },
  ]);
});

test('code fences and frontmatter are skipped', () => {
  const lines = codeLines(
    '---\nname: x — y\n---\nText\n```\na — b\n```\nMore\n'
  );
  assert.deepEqual([...lines].sort(), [1, 2, 3, 5, 6, 7]);
});

test('annotations escape data and properties', () => {
  assert.equal(escapeData('50%\nnext'), '50%25%0Anext');
  assert.equal(escapeProperty('a:b,c'), 'a%3Ab%2Cc');
  assert.equal(
    annotation({ file: 'a,b.md', line: 3, rule: 'dash', text: 'x — y' }),
    '::warning file=a%2Cb.md,line=3::dash: x — y'
  );
});

test('a branch with slips gets warnings and exits 0; --strict exits 1', () => {
  const cwd = repo({
    'docs/guide.md': 'Intro.\n\n```\ncode — here\n```\n\nWe ship it — fast.\n',
  });
  const warnings = run({ cwd, base: 'base' });
  assert.deepEqual(
    warnings.map((w) => [w.file, w.line, w.rule.split(' ')[0]]),
    [
      ['docs/guide.md', 7, 'dash'],
      ['docs/guide.md', 7, 'pronoun'],
    ]
  );
  const loose = spawnSync('node', [SCRIPT, '--base', 'base'], {
    cwd,
    encoding: 'utf8',
  });
  assert.equal(loose.status, 0);
  assert.match(loose.stdout, /::warning file=docs\/guide.md,line=7::dash/);
  const strict = spawnSync('node', [SCRIPT, '--base', 'base', '--strict'], {
    cwd,
    encoding: 'utf8',
  });
  assert.equal(strict.status, 1);
});

test('a hard README gets a reading-grade warning', () => {
  const hard =
    'Comprehensive organizational interoperability necessitates multidimensional infrastructural considerations, notwithstanding institutional idiosyncrasies and jurisdictional heterogeneity.\n';
  const cwd = repo({ 'examples/react/x/README.md': hard });
  const warnings = run({ cwd, base: 'base' });
  assert.ok(warnings.some((w) => /^reading grade/.test(w.rule)));
  const easy = repo({
    'examples/react/y/README.md': 'Run the app. It opens a chat.\n',
  });
  assert.deepEqual(run({ cwd: easy, base: 'base' }), []);
});

test('a path with spaces parses and gets checked', () => {
  const files = parseDiff('+++ b/docs/a b.md\t\n@@ -0,0 +1 @@\n+x\n');
  assert.deepEqual([...files.keys()], ['docs/a b.md']);
  const cwd = repo({ 'docs/my guide.md': 'Go — now.\n' });
  assert.deepEqual(
    run({ cwd, base: 'base' }).map((w) => [w.file, w.rule]),
    [['docs/my guide.md', 'dash']]
  );
});
