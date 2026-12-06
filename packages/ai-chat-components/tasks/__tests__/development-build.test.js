/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Warnings print only in a development build, and the host's bundler decides
 * which build it is. So `es/` keeps the `process.env.NODE_ENV` check for that
 * bundler to replace, and the CDN bundle, which no bundler sees, replaces it
 * with the string "production". These read the build output, so they need a
 * current build.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

test('es keeps process.env.NODE_ENV for the host bundler to replace', async () => {
  const source = await fs.readFile(
    path.join(packageRoot, 'es/globals/internal/console.js'),
    'utf8'
  );
  assert.match(source, /process\.env\.NODE_ENV\s*!==\s*["']production["']/);
});

test('the CDN bundle compares NODE_ENV with a string, not a bare name', async () => {
  const dist = path.join(packageRoot, 'dist');
  const files = (await fs.readdir(dist)).filter((name) => name.endsWith('.js'));
  assert.ok(files.length > 0, 'dist has no bundle; build first');
  const bare = [];
  for (const name of files) {
    const source = await fs.readFile(path.join(dist, name), 'utf8');
    if (/[!=]==\s*production\b|\bproduction\s*[!=]==/.test(source)) {
      bare.push(name);
    }
  }
  assert.deepEqual(bare, []);
});
