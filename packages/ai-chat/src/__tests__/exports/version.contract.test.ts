/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * A host saves `VERSION` with its copy of the chat's state and drops a saved
 * value whose version differs, so `VERSION` must be the package's full
 * version, prerelease included. The build stamps it; the test config stamps
 * the same value from `package.json`. `tests/build/version.test.ts` checks the
 * built entries.
 *
 * This file mounts no chat, so it doesn't call `contractSetup()`.
 */

import { readFileSync } from 'fs';
import { resolve } from 'path';

import { VERSION } from '../../aiChatEntry';
import { VERSION as SERVER_VERSION } from '../../serverEntry';

const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../../package.json'), 'utf-8')
).version;

// @covers export.aiChatEntry.VERSION export.serverEntry.VERSION
describe('VERSION', () => {
  it('is the full package version, prerelease included', () => {
    expect(VERSION).toBe(PACKAGE_VERSION);
    expect(SERVER_VERSION).toBe(PACKAGE_VERSION);
  });
});
