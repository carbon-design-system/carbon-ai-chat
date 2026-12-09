/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { describe, it } = require('node:test');
const jscodeshift = require('jscodeshift');
const transform = require('../2.0.0-type-renames');
const transformMarkdown = require('../markdown');

const FIXTURES = path.join(
  __dirname,
  '..',
  '__testfixtures__',
  '2.0.0-type-renames'
);

function read(name) {
  return fs.readFileSync(path.join(FIXTURES, name), 'utf8');
}

function run(source, filePath, options = {}, reports = []) {
  const api = {
    jscodeshift,
    j: jscodeshift,
    stats: () => {},
    report: (message) => reports.push(message),
  };
  return transformMarkdown({ path: filePath, source }, api, options, transform);
}

describe('type-renames, Markdown', () => {
  it('runs the transform on fences that parse, in host scope', () => {
    assert.equal(
      run(read('docs-page.input.md'), '/host/docs/instance.md'),
      read('docs-page.host.output.md')
    );
  });

  it('skips the whole file in host scope when one fence is 2.0 code', () => {
    const source = [
      '```ts',
      "import { ChatInstance } from '@carbon/ai-chat';",
      '```',
      '',
      '```ts',
      "import { ChatUIInstance } from '@carbon/ai-chat';",
      '```',
      '',
    ].join('\n');
    const reports = [];
    assert.equal(run(source, '/host/docs/mixed.md', {}, reports), null);
    assert.equal(reports.length, 1);
    assert.match(reports[0], /ChatUIInstance/);
  });

  it('renames fences, code spans, and link targets by word, in repo scope', () => {
    assert.equal(
      run(
        read('docs-page.input.md'),
        '/repo/packages/ai-chat/docs/Instance.md',
        {
          repo: true,
        }
      ),
      read('docs-page.repo.output.md')
    );
  });

  it('leaves module paths alone in repo scope', () => {
    const source = [
      'See `types/config/InputConfig` and `InputConfig.ts` for `InputConfig`.',
      '',
      '```ts',
      "import { InputConfig } from './config/InputConfig';",
      "import type { ChatInstance } from '../ChatInstance.js';",
      'const input: InputConfig = instance.config.input;',
      '```',
      '',
    ].join('\n');
    const expected = [
      'See `types/config/InputConfig` and `InputConfig.ts` for `PromptLineConfig`.',
      '',
      '```ts',
      "import { PromptLineConfig } from './config/InputConfig';",
      "import type { ChatUIInstance } from '../ChatInstance.js';",
      'const input: PromptLineConfig = instance.config.input;',
      '```',
      '',
    ].join('\n');
    assert.equal(
      run(source, '/repo/packages/ai-chat/docs/Input.md', { repo: true }),
      expected
    );
  });

  it("leaves a migration entry's 1.x side alone", () => {
    assert.equal(
      run(
        read('migration-entry.input.md'),
        '/repo/packages/ai-chat/docs/migration/2.0.0/names/custom-panels.md',
        { repo: true }
      ),
      read('migration-entry.output.md')
    );
  });
});
