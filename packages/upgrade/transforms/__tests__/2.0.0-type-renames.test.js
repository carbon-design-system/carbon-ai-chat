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
const { applyTransform } = require('jscodeshift/dist/testUtils');
const transform = require('../2.0.0-type-renames');

const FIXTURES = path.join(
  __dirname,
  '..',
  '__testfixtures__',
  '2.0.0-type-renames'
);
const REPO_SRC = '/repo/packages/ai-chat/src';

function read(name) {
  return fs.readFileSync(path.join(FIXTURES, name), 'utf8');
}

function run(source, filePath, options = {}) {
  const reports = [];
  const api = {
    jscodeshift,
    j: jscodeshift,
    stats: () => {},
    report: (message) => reports.push(message),
  };
  const output = transform({ path: filePath, source }, api, options);
  return { output, reports };
}

function expectFixture(name, extension, options = {}, filePath) {
  const input = read(`${name}.input${extension}`);
  const output = applyTransform(transform, options, {
    path: filePath || `/host/src/${name}${extension}`,
    source: input,
  });
  assert.equal(output, read(`${name}.output${extension}`).trim());
}

function expectUnchanged(name, extension, options = {}, filePath) {
  const input = read(`${name}.input${extension}`);
  const { output } = run(
    input,
    filePath || `/host/src/${name}${extension}`,
    options
  );
  assert.equal(output, input);
}

describe('type-renames, host scope', () => {
  it('renames every host row, with enum member access', () => {
    expectFixture('all-host-rows', '.tsx');
  });

  it('reads each name once, so a name another row takes over is never chained', () => {
    expectFixture('meaning-changes', '.tsx');
  });

  it("leaves a host's own type and imports from other modules alone", () => {
    expectUnchanged('host-shadow-local', '.tsx');
    expectUnchanged('host-shadow-relative', '.tsx');
  });

  it('changes only the imported name of an aliased import', () => {
    expectFixture('host-shadow-aliased', '.tsx');
  });

  it('skips references a nested declaration shadows, and keys', () => {
    expectFixture('host-shadow-scope', '.tsx');
  });

  for (const form of [
    'form-aliased',
    'form-namespace',
    'form-inline-type',
    'form-type-query',
    'form-re-export',
  ]) {
    it(`renames the ${form.slice('form-'.length)} form`, () => {
      expectFixture(form, '.tsx');
    });
  }

  it('parses .ts files with the ts parser, so angle-bracket casts work', () => {
    expectFixture('form-import-type', '.ts');
  });

  it('renames deep paths under the package and no other package', () => {
    expectFixture('deep-paths', '.tsx');
  });

  it('keeps comments, blank lines, trailing commas, and JSX as written', () => {
    expectFixture('formatting', '.tsx');
  });

  it('keeps tab indentation, with each edit in place', () => {
    expectFixture('formatting-tabs', '.tsx');
  });

  it('renames a computed member and leaves a plain member alone', () => {
    expectFixture('computed-member', '.ts');
  });

  it('keeps CRLF line endings', () => {
    const crlf = (text) => text.replace(/\n/g, '\r\n');
    const { output } = run(
      crlf(read('formatting.input.tsx')),
      '/host/src/formatting.tsx'
    );
    assert.equal(output, crlf(read('formatting.output.tsx')));
  });
});

describe('type-renames, the 2.0 guard', () => {
  const mixed = [
    "import { ChatUIInstance, PublicConfig } from '@carbon/ai-chat';",
    'export type Uses = [ChatUIInstance, PublicConfig];',
    '',
  ].join('\n');

  it('skips a host file that imports a 2.0-only name, and warns', () => {
    const { output, reports } = run(mixed, '/host/src/app.ts');
    assert.equal(output, null);
    assert.equal(reports.length, 1);
    assert.match(reports[0], /ChatUIInstance/);
    assert.match(reports[0], /--force/);
  });

  it('renames it anyway with force', () => {
    const { output, reports } = run(mixed, '/host/src/app.ts', {
      force: true,
    });
    assert.deepEqual(reports, []);
    assert.equal(
      output,
      [
        "import { ChatUIInstance, ChatUIConfig } from '@carbon/ai-chat';",
        'export type Uses = [ChatUIInstance, ChatUIConfig];',
        '',
      ].join('\n')
    );
  });

  it('looks only at the targets of the rows being applied', () => {
    const source = [
      "import { ChatInstance, PromptLineConfig } from '@carbon/ai-chat';",
      'export type Uses = [ChatInstance, PromptLineConfig];',
      '',
    ].join('\n');
    assert.equal(run(source, '/host/src/app.ts').output, null);
    const { output, reports } = run(source, '/host/src/app.ts', {
      only: 'ChatInstance',
    });
    assert.deepEqual(reports, []);
    assert.equal(
      output,
      [
        "import { ChatUIInstance, PromptLineConfig } from '@carbon/ai-chat';",
        'export type Uses = [ChatUIInstance, PromptLineConfig];',
        '',
      ].join('\n')
    );
  });

  it('never skips in repo scope', () => {
    const { output, reports } = run(
      read('repo-importer.input.ts'),
      `${REPO_SRC}/chat/services/ChatService.ts`,
      { repo: true }
    );
    assert.deepEqual(reports, []);
    assert.equal(output, read('repo-importer.output.ts'));
  });
});

describe('type-renames, repo scope', () => {
  const tree = [
    ['repo-sdk-instance', '.ts', 'types/instance/ChatSDKInstance.ts'],
    ['repo-chat-instance', '.ts', 'types/instance/ChatInstance.ts'],
    ['repo-entry', '.tsx', 'aiChatEntry.tsx'],
    ['repo-importer', '.ts', 'chat/services/ChatService.ts'],
  ];

  for (const [name, extension, file] of tree) {
    it(`renames ${file}`, () => {
      expectFixture(name, extension, { repo: true }, `${REPO_SRC}/${file}`);
    });

    it(`leaves ${file} alone in host scope`, () => {
      expectUnchanged(name, extension, {}, `${REPO_SRC}/${file}`);
    });
  }

  it('leaves relative imports of modules outside the map alone', () => {
    const source = [
      "import { PageObjectId } from './PageObjectId';",
      'export const id = PageObjectId.MAIN_PANEL;',
      '',
    ].join('\n');
    const { output } = run(
      source,
      '/repo/packages/ai-chat-components/src/testing/ids.ts',
      { repo: true }
    );
    assert.equal(output, source);
  });
});
