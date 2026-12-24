/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

'use strict';

// recast reads os.EOL once, when it loads, and re-joins every file's lines
// with it before it parses. Set the Windows line ending before anything
// loads recast, so this file runs the transform as Windows does.
const os = require('node:os');
Object.defineProperty(os, 'EOL', { value: '\r\n' });

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { describe, it } = require('node:test');
const jscodeshift = require('jscodeshift');
const transform = require('../2.0.0-type-renames');

const FIXTURES = path.join(
  __dirname,
  '..',
  '__testfixtures__',
  '2.0.0-type-renames'
);

function read(name) {
  return fs.readFileSync(path.join(FIXTURES, name), 'utf8');
}

function run(source, filePath, options = {}) {
  const api = { jscodeshift, j: jscodeshift, stats: () => {}, report() {} };
  return transform({ path: filePath, source }, api, options);
}

const endings = {
  LF: (text) => text,
  CRLF: (text) => text.replace(/\n/g, '\r\n'),
};

describe('type-renames, with a CRLF platform line ending', () => {
  for (const [label, toEnding] of Object.entries(endings)) {
    it(`puts each edit in place in a ${label} file`, () => {
      const output = run(
        toEnding(read('formatting.input.tsx')),
        '/host/src/formatting.tsx'
      );
      assert.equal(output, toEnding(read('formatting.output.tsx')));
    });

    it(`puts each comment link edit in place in a ${label} file`, () => {
      const output = run(
        toEnding(read('repo-chat-instance.input.ts')),
        '/repo/packages/ai-chat/src/types/instance/ChatInstance.ts',
        { repo: true }
      );
      assert.equal(output, toEnding(read('repo-chat-instance.output.ts')));
    });
  }

  it('counts lone CR, LS, and PS as line endings, as the parser does', () => {
    const source = [
      "import type { ChatInstance } from '@carbon/ai-chat';\r",
      'let a: ChatInstance;\n',
      '/* p\u2028q */ let b: ChatInstance;\u2029',
      'let c: ChatInstance;\n',
    ].join('');
    assert.equal(
      run(source, '/host/src/endings.ts'),
      source.replaceAll('ChatInstance', 'ChatUIInstance')
    );
  });

  it('keeps edits in place after a byte order mark or a zero-width indent', () => {
    const source = [
      "\uFEFFimport type { ChatInstance } from '@carbon/ai-chat';\r\n",
      '\v\f let a: ChatInstance;\r\n',
    ].join('');
    assert.equal(
      run(source, '/host/src/bom.ts'),
      source.replaceAll('ChatInstance', 'ChatUIInstance')
    );
  });
});
