/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The names docs/guides/v2-migration.md promises a host: what the public Sass
// functions return, and what the prefix command renames.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';
import { transformModule } from '../../bin/prefix-modules.js';

const scss = fileURLToPath(new URL('../../scss', import.meta.url));

test('get-name() and get-var() keep the --cds-aichat- names with the cds prefix', () => {
  const { css } = sass.compileString(
    `@use 'utilities';
.names {
  --prefix: #{utilities.$prefix};
  --name: #{utilities.get-name('border-radius')};
  --var: #{utilities.get-var('border-radius')};
  --fallback: #{utilities.get-var('border-radius', 4px)};
}`,
    { loadPaths: [scss] }
  );
  assert.match(css, /--prefix: cds;/);
  assert.match(css, /--name: --cds-aichat-border-radius;/);
  assert.match(css, /--var: var\(--cds-aichat-border-radius\);/);
  assert.match(css, /--fallback: var\(--cds-aichat-border-radius, 4px\)/);
});

test('the prefix command renames tags, events, and cds-- classes, and keeps --cds- tokens', async () => {
  const result = await transformModule(
    `const tag = 'cds-aichat-card';
const event = 'cds-aichat-card-footer-action';
const className = 'cds--btn cds--btn--primary';
const css = '.cds--btn { color: var(--cds-text-primary); }';
`,
    'fixture.js',
    'acme',
    async (specifier) => specifier
  );
  assert.match(result, /'acme-aichat-card'/);
  assert.match(result, /'acme-aichat-card-footer-action'/);
  assert.match(result, /'acme--btn acme--btn--primary'/);
  assert.match(result, /\.acme--btn \{ color: var\(--cds-text-primary\); \}/);
});
