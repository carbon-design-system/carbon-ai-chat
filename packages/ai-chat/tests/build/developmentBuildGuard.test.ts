/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The chat prints warnings only in a development build, and the host's
 * bundler decides which build it is. So the published modules must keep the
 * `process.env.NODE_ENV` check for that bundler to replace, not a value our
 * own build baked in. It needs a current build.
 */

import { readdirSync, readFileSync } from 'fs';
import { join, resolve } from 'path';

const DIST_ES = resolve(import.meta.dirname, '../../dist/es');

/** Every JavaScript file under `dir`. */
function jsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return jsFiles(path);
    }
    return entry.name.endsWith('.js') ? [path] : [];
  });
}

describe('the development build check in the published modules', () => {
  it('keeps process.env.NODE_ENV for the host bundler to replace', () => {
    const source = readFileSync(
      join(DIST_ES, 'sdk/utils/miscUtils.js'),
      'utf8'
    );
    expect(source).toMatch(
      /process\.env\.NODE_ENV\s*!==\s*["']production["']/
    );
  });

  it('bakes no build mode into any module', () => {
    const baked = jsFiles(DIST_ES).filter((file) =>
      /["'](?:production|development)["']\s*[!=]==?\s*["']production["']/.test(
        readFileSync(file, 'utf8')
      )
    );
    expect(baked).toEqual([]);
  });
});
