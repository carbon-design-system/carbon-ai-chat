/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const guides = {
  'packages/ai-chat/docs/Migration-2.0.0.md':
    '---\ntitle: Migrating from 1.x to 2.0.0\n---\n',
  'packages/ai-chat-components/docs/guides/v2-migration.md': '# Guide\n',
};

function fixture(t, version, files = {}) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'changelog-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args],
      { cwd, encoding: 'utf8' }
    );
  const write = (file, content) => {
    fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
    fs.writeFileSync(path.join(cwd, file), content);
  };

  // The script reads package.json files beside itself, so it runs from a copy.
  write(
    'scripts/get-changelog.js',
    fs.readFileSync(path.join(__dirname, 'get-changelog.js'), 'utf8')
  );
  for (const folder of ['ai-chat', 'ai-chat-components']) {
    write(`packages/${folder}/package.json`, JSON.stringify({ version }));
  }
  for (const [file, content] of Object.entries(files)) {
    write(file, content);
  }
  git('init', '-q');
  git('add', '.');
  git('commit', '-qm', 'fixture');
  git('tag', 'previous');

  return {
    commit(subject, folder = 'ai-chat') {
      fs.appendFileSync(
        path.join(cwd, `packages/${folder}/log.txt`),
        `${subject}\n`
      );
      git('add', '.');
      git('commit', '-qm', subject);
    },
    changelog() {
      git('tag', `v${version}`);
      return execFileSync(
        'node',
        ['scripts/get-changelog.js', '-f', 'previous', '-t', `v${version}`],
        {
          cwd,
          encoding: 'utf8',
          env: { ...process.env, NODE_PATH: path.join(root, 'node_modules') },
        }
      );
    },
  };
}

test('lists breaking changes first and once', (t) => {
  const repo = fixture(t, '2.0.0', guides);
  repo.commit('feat!: drop the old host (#1)');
  repo.commit('feat: add a host (#2)');
  repo.commit('fix(ai-chat)!: change the default (#3)');
  repo.commit('fix(ai-chat): keep focus (#4)');
  repo.commit('chore!: raise the Node floor (#5)');
  repo.commit('chore: say hello! to: linting (#6)');
  repo.commit('refactor!: move registration (#7)', 'ai-chat-components');

  assert.equal(
    repo.changelog(),
    `## \`@carbon/ai-chat@2.0.0\`
### Breaking changes :boom:
See the [2.0.0 migration guide](https://chat.carbondesignsystem.com/version/v2.0.0/docs/documents/Migrating_from_1.x_to_2.0.0.html).

- chore!: raise the Node floor (#5)
- fix(ai-chat)!: change the default (#3)
- feat!: drop the old host (#1)

### Features :rocket:
- feat: add a host (#2)

### Bug fixes :bug:
- fix(ai-chat): keep focus (#4)

### Housekeeping :house:
- chore: say hello! to: linting (#6)

## \`@carbon/ai-chat-components@2.0.0\`
### Breaking changes :boom:
See the [2.0.0 migration guide](https://github.com/carbon-design-system/carbon-ai-chat/blob/v2.0.0/packages/ai-chat-components/docs/guides/v2-migration.md).

- refactor!: move registration (#7)


`
  );
});

test('links a release candidate to the guide in its own docs', (t) => {
  // The 1.0.0 guide's title, whose published page name is known.
  const repo = fixture(t, '2.0.0-rc.1', {
    'packages/ai-chat/docs/Migration-2.0.0.md':
      '---\ntitle: Migration 0.5.x -> 1.0.0\n---\n',
  });
  repo.commit('feat!: drop the old host (#1)');

  assert.ok(
    repo
      .changelog()
      .includes(
        '[2.0.0 migration guide](https://chat.carbondesignsystem.com/version/v2.0.0-rc.1/docs/documents/Migration_0.5.x_-__1.0.0.html)'
      )
  );
});

for (const version of ['2.1.0', '3.0.0']) {
  test(`gives ${version} no link to the 2.0.0 guides`, (t) => {
    const repo = fixture(t, version, guides);
    repo.commit('feat!: drop the old host (#1)');
    repo.commit('feat!: drop the old card (#2)', 'ai-chat-components');

    const changelog = repo.changelog();
    assert.match(changelog, /:boom:\n- feat!: drop the old host \(#1\)\n/);
    assert.match(changelog, /:boom:\n- feat!: drop the old card \(#2\)\n/);
    assert.doesNotMatch(changelog, /migration guide/);
  });
}

test('adds nothing when no change is breaking', (t) => {
  const repo = fixture(t, '2.0.0');
  repo.commit('feat: add a host (#1)');

  assert.equal(
    repo.changelog(),
    '## `@carbon/ai-chat@2.0.0`\n### Features :rocket:\n- feat: add a host (#1)\n\n\n'
  );
});
