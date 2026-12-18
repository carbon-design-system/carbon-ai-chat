/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const { linePatch } = require('../line-patch');

describe('linePatch', () => {
  it('prints one hunk for each changed line', () => {
    const source = 'import { A } from "x";\nconst a: A = 1;\nkeep();\n';
    const output = 'import { B } from "x";\nconst a: B = 1;\nkeep();\n';
    assert.equal(
      linePatch('src/app.ts', source, output),
      [
        '--- a/src/app.ts',
        '+++ b/src/app.ts',
        '@@ -1 +1 @@',
        '-import { A } from "x";',
        '+import { B } from "x";',
        '@@ -2 +2 @@',
        '-const a: A = 1;',
        '+const a: B = 1;',
        '',
      ].join('\n')
    );
  });

  it('names the file and points to --write when the line count changes', () => {
    const patch = linePatch('src/app.ts', 'a\nb\n', 'a\nb\nc\n');
    assert.match(patch, /^--- a\/src\/app\.ts$/m);
    assert.match(patch, /the line count changes; run with --write/);
    assert.doesNotMatch(patch, /^[-+][abc]$/m);
  });
});
