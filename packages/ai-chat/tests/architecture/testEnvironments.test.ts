/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');

/** A pragma that runs a file in jsdom, which this package doesn't use. */
const JSDOM_PRAGMA = /@vitest-environment\s+jsdom\b/;

function testFiles(folder: string): string[] {
  return fs
    .readdirSync(path.join(root, folder), { withFileTypes: true })
    .flatMap((entry) => {
      const child = `${folder}/${entry.name}`;
      if (entry.name === 'node_modules' || entry.isSymbolicLink()) {
        return [];
      }
      if (entry.isDirectory()) {
        return testFiles(child);
      }
      return /\.test\.tsx?$/.test(entry.name) ? [child] : [];
    });
}

describe('test environments', () => {
  it('runs no test file in jsdom', () => {
    // jsdom is still installed for other workspaces, so a pragma would load.
    const files = testFiles('src').filter((file) =>
      JSDOM_PRAGMA.test(fs.readFileSync(path.join(root, file), 'utf8'))
    );
    expect(files).toEqual([]);
  });
});
