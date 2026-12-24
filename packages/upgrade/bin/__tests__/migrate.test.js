/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { afterEach, beforeEach, describe, it } = require('node:test');

const BIN = path.join(__dirname, '..', 'migrate.js');
const FIXTURES = path.join(
  __dirname,
  '..',
  '..',
  'transforms',
  '__testfixtures__',
  '2.0.0-type-renames'
);
const INPUT = fs.readFileSync(
  path.join(FIXTURES, 'meaning-changes.input.tsx'),
  'utf8'
);
const OUTPUT = fs.readFileSync(
  path.join(FIXTURES, 'meaning-changes.output.tsx'),
  'utf8'
);

describe('ai-chat-upgrade migrate', () => {
  let dir;
  let app;
  let dependency;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-chat-upgrade-'));
    app = path.join(dir, 'src', 'app.tsx');
    dependency = path.join(dir, 'node_modules', 'pkg', 'index.tsx');
    for (const file of [app, dependency]) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, INPUT);
    }
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  function migrate(...args) {
    const env = { ...process.env };
    delete env.INIT_CWD;
    delete env.npm_package_name;
    return spawnSync(
      process.execPath,
      [BIN, 'migrate', 'type-renames', ...args],
      { cwd: dir, env, encoding: 'utf8' }
    );
  }

  it('prints a diff and writes nothing on a dry run', () => {
    const result = migrate('.');
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /Run this once, on 1\.x code/);
    assert.match(result.stdout, /^--- a\/src\/app\.tsx$/m);
    assert.match(result.stdout, /^-\s+ChatInstance,$/m);
    assert.match(result.stdout, /^\+\s+ChatUIInstance,$/m);
    assert.match(result.stderr, /1 to change, 0 unchanged/);
    assert.equal(fs.readFileSync(app, 'utf8'), INPUT);
  });

  it('writes the changes with --write, and skips node_modules', () => {
    const result = migrate('.', '--write');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, '');
    assert.equal(fs.readFileSync(app, 'utf8'), OUTPUT);
    assert.equal(fs.readFileSync(dependency, 'utf8'), INPUT);
  });

  it('applies only the named rows with --only', () => {
    const result = migrate(
      'src',
      '--write',
      '--only',
      'ChatInstance,UploadConfig'
    );
    assert.equal(result.status, 0, result.stderr);
    const written = fs.readFileSync(app, 'utf8');
    assert.match(written, /instance: ChatUIInstance/);
    assert.match(written, /upload: ChatUIUploadConfig/);
    assert.match(written, /type: OnErrorType/);
    assert.match(written, /lifecycle: LifecycleConfig/);
  });

  it('leaves history, drafts, and generated docs alone in repo scope', () => {
    const skipped = [
      'CHANGELOG.md',
      'docs/adr/0001-names.md',
      '.github/plan-drafts/names/PLAN.md',
      'packages/ai-chat/docs/api/markdown/ChatInstance.md',
      'packages/ai-chat-components/references/ids.md',
      'packages/upgrade/README.md',
    ];
    for (const file of [...skipped, 'docs/guide.md']) {
      fs.mkdirSync(path.join(dir, path.dirname(file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), 'Use `ChatInstance`.\n');
    }
    const result = migrate('.', '--repo', '--write');
    assert.equal(result.status, 0, result.stderr);
    for (const file of skipped) {
      assert.equal(
        fs.readFileSync(path.join(dir, file), 'utf8'),
        'Use `ChatInstance`.\n',
        file
      );
    }
    assert.equal(
      fs.readFileSync(path.join(dir, 'docs/guide.md'), 'utf8'),
      'Use `ChatUIInstance`.\n'
    );
  });

  it('skips git-ignored files inside a git work tree', () => {
    const git = (...args) =>
      spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
    assert.equal(git('init', '--quiet').status, 0);
    const generated = path.join(dir, '.generated', 'types.tsx');
    const untracked = path.join(dir, 'src', 'new.tsx');
    fs.mkdirSync(path.dirname(generated), { recursive: true });
    fs.writeFileSync(generated, INPUT);
    fs.writeFileSync(untracked, INPUT);
    fs.writeFileSync(path.join(dir, '.gitignore'), '.generated/\n');
    assert.equal(git('add', '.gitignore', 'src/app.tsx').status, 0);

    const result = migrate('.', '--write');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(app, 'utf8'), OUTPUT);
    assert.equal(fs.readFileSync(untracked, 'utf8'), OUTPUT);
    assert.equal(fs.readFileSync(generated, 'utf8'), INPUT);
    assert.equal(fs.readFileSync(dependency, 'utf8'), INPUT);

    // A tracked file in a folder named like output is still source.
    const tracked = path.join(dir, 'src', 'locales', 'es', 'strings.tsx');
    const untrackedOutput = path.join(dir, 'build', 'app.tsx');
    for (const file of [tracked, untrackedOutput]) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, INPUT);
    }
    assert.equal(git('add', 'src/locales/es/strings.tsx').status, 0);
    const byFolder = migrate('.', '--write');
    assert.equal(byFolder.status, 0, byFolder.stderr);
    assert.equal(fs.readFileSync(tracked, 'utf8'), OUTPUT);
    assert.equal(fs.readFileSync(untrackedOutput, 'utf8'), INPUT);

    fs.writeFileSync(app, INPUT);
    const named = migrate('src/app.tsx', '.generated/types.tsx', '--write');
    assert.equal(named.status, 0, named.stderr);
    assert.equal(fs.readFileSync(app, 'utf8'), OUTPUT);
    assert.equal(fs.readFileSync(generated, 'utf8'), INPUT);
  });

  it('fails on a path that does not exist, and writes nothing', () => {
    const result = migrate('src', 'srcc', '--write');
    assert.equal(result.status, 2);
    assert.match(result.stderr, /These paths don't exist: srcc/);
    assert.equal(fs.readFileSync(app, 'utf8'), INPUT);
  });

  it('rejects an --only name the migration does not rename', () => {
    const result = migrate('src', '--only', 'ChatSDKInstance');
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Unknown --only names: ChatSDKInstance/);
    assert.equal(fs.readFileSync(app, 'utf8'), INPUT);
  });
});
