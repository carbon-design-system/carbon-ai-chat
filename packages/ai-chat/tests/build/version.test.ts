/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The build stamps the full package version, prerelease included, into the
 * public `VERSION` export. This imports each built entry through the package's
 * own exports map in a separate Node process. It needs a current build. While
 * the package version has no prerelease, this can't catch a stamp that drops one.
 */

import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const PACKAGE_ROOT = resolve(import.meta.dirname, '../..');

const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(resolve(PACKAGE_ROOT, 'package.json'), 'utf-8')
).version;

const SCRIPT = `
const { VERSION } = await import(process.argv[1]);
console.log(JSON.stringify(VERSION));
`;

function builtVersion(entry: string) {
  const env = { ...process.env };
  delete env.NODE_OPTIONS;
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '--eval', SCRIPT, entry],
    { cwd: PACKAGE_ROOT, env, encoding: 'utf-8', timeout: 60000 }
  );
  if (result.status !== 0) {
    throw new Error(`Node import failed:\n${result.stderr}\n${result.stdout}`);
  }
  return JSON.parse(result.stdout.trim().split('\n').pop());
}

describe('built VERSION', () => {
  it.each(['@carbon/ai-chat', '@carbon/ai-chat/server'])(
    '%s exports the full package version',
    (entry) => {
      expect(builtVersion(entry)).toBe(PACKAGE_VERSION);
    },
    70000
  );
});
