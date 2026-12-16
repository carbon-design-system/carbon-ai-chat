/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

/**
 * Resolves each specifier with `import.meta.resolve` from the consumer, in a
 * child process so the consumer's own node_modules answer, and asserts that
 * every one fails with ERR_PACKAGE_PATH_NOT_EXPORTED.
 *
 * @param {string} consumer The packed consumer's directory.
 * @param {string[]} specifiers The specifiers that must not resolve.
 * @returns {{ specifier: string, code: string }[]} One failure per specifier.
 */
export function assertNotExported(consumer, specifiers) {
  const failures = JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '--eval',
        `process.stdout.write(JSON.stringify(${JSON.stringify(specifiers)}.map((specifier) => { try { return { specifier, resolved: import.meta.resolve(specifier) }; } catch (error) { return { specifier, code: error.code }; } })));`,
      ],
      { cwd: consumer, encoding: 'utf8' }
    )
  );
  assert.deepEqual(
    failures,
    specifiers.map((specifier) => ({
      specifier,
      code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
    }))
  );
  return failures;
}
