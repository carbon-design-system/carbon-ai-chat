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

const script = path.join(__dirname, 'compute-alpha-versions.js');

function computeAlphas(t, bump) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'alpha-versions-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  for (const [folder, version] of [
    ['ai-chat', '1.26.0'],
    ['ai-chat-components', '1.16.3'],
  ]) {
    fs.mkdirSync(path.join(cwd, 'packages', folder), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'packages', folder, 'package.json'),
      JSON.stringify({ version })
    );
  }
  // Stands in for the registry, which already has one 2.0.0 alpha.
  fs.mkdirSync(path.join(cwd, 'bin'));
  fs.writeFileSync(
    path.join(cwd, 'bin/npm'),
    '#!/bin/sh\necho \'["1.26.0","2.0.0-alpha.0"]\'\n',
    { mode: 0o755 }
  );
  const env = {
    ...process.env,
    BUMP: bump,
    PATH: `${path.join(cwd, 'bin')}${path.delimiter}${process.env.PATH}`,
  };
  delete env.GITHUB_ENV;
  return execFileSync('node', [script], { cwd, encoding: 'utf8', env });
}

for (const [bump, chat, components] of [
  ['major', '2.0.0-alpha.1', '2.0.0-alpha.1'],
  ['minor', '1.27.0-alpha.0', '1.17.0-alpha.0'],
  ['patch', '1.26.1-alpha.0', '1.16.4-alpha.0'],
]) {
  test(`previews the next ${bump} release`, (t) => {
    assert.equal(
      computeAlphas(t, bump),
      `@carbon/ai-chat-components -> ${components}\n@carbon/ai-chat -> ${chat}\n`
    );
  });
}
