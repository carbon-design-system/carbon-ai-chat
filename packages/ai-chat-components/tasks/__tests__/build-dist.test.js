/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Checks the CDN bundles that `tasks/build-dist.js` writes to `dist/`, so it
// reads built output: run `npm run build` first.

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { globby } from 'globby';

const packageRoot = fileURLToPath(new URL('../../', import.meta.url));
const distDir = path.join(packageRoot, 'dist');

function distFiles() {
  assert.ok(
    existsSync(distDir),
    'dist/ is missing: run `npm run build` in this package first'
  );
  const files = readdirSync(distDir).filter((file) => file.endsWith('.js'));
  assert.ok(files.length > 0, 'dist/ has no .js files');
  return files.map((file) => ({
    file,
    code: readFileSync(path.join(distDir, file), 'utf8'),
  }));
}

// `production` compared as a bare identifier rather than the string
// "production", on either side of `==`, `===`, `!=`, or `!==`.
const bareProductionComparison =
  /[!=]==?\s*production(?![\w$'"`])|(?<![\w$.'"`])production\s*[!=]==?/;

test('CDN bundles compare NODE_ENV against a string, not an identifier', () => {
  for (const { file, code } of distFiles()) {
    const match = code.match(bareProductionComparison);
    assert.equal(
      match,
      null,
      `${file} compares against a bare \`production\` identifier: ${match?.[0]}`
    );
  }
});

test('CDN bundles leave no process.env.NODE_ENV lookups for the browser', () => {
  for (const { file, code } of distFiles()) {
    assert.doesNotMatch(
      code,
      /process\.env\.NODE_ENV/,
      `${file} still reads process.env.NODE_ENV`
    );
  }
});

test('Storybook CDN snippets name entries that exist in dist/', async () => {
  const available = new Set(
    distFiles().map(({ file }) => file.replace(/\.min\.js$/, ''))
  );
  const mdxFiles = await globby('src/**/*.mdx', { cwd: packageRoot });
  const calls = [];
  for (const mdx of mdxFiles) {
    const source = readFileSync(path.join(packageRoot, mdx), 'utf8');
    for (const [call, args] of source.matchAll(/cdnJs\(([^)]*)\)/g)) {
      calls.push({ mdx, call, args });
    }
  }
  assert.ok(calls.length > 0, 'found no cdnJs calls in the stories');

  for (const { mdx, call, args } of calls) {
    assert.match(
      args.trim(),
      /^\[\s*'[^']+'(?:\s*,\s*'[^']+')*\s*\]$/,
      `${mdx}: ${call} must pass an array of entry names`
    );
    for (const [, name] of args.matchAll(/'([^']+)'/g)) {
      assert.ok(
        available.has(name),
        `${mdx}: ${call} names ${name}.min.js, which the dist build doesn't produce`
      );
    }
  }
});
