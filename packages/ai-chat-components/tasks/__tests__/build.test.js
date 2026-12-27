/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Checks how a one-time `tasks/build.js` run ends. It builds a fixture, so it
// needs no built output.

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';

const packageRoot = fileURLToPath(new URL('../../', import.meta.url));
const repoRoot = path.resolve(packageRoot, '../..');
const buildTimeoutMs = 120_000;

// `tasks/build.js` writes `es/` and `scss/` next to its own folder, wherever it
// is run from. So this runs a copy of it in a scratch folder, and the real
// package is never touched. The scratch folder has the same two levels of
// node_modules as the repo, so the copy finds the same dependencies.
async function runBuild(source) {
  const scratch = realpathSync(mkdtempSync(path.join(tmpdir(), 'build-')));
  const cwd = path.join(scratch, 'packages/fixture');
  try {
    mkdirSync(path.join(cwd, 'src/globals/scss'), { recursive: true });
    for (const file of [
      'package.json',
      'tasks/build.js',
      'tools/rollup-plugin-lit-scss.js',
    ]) {
      cpSync(path.join(packageRoot, file), path.join(cwd, file));
    }
    for (const [from, to] of [
      [repoRoot, scratch],
      [packageRoot, cwd],
    ]) {
      const modules = path.join(from, 'node_modules');
      if (existsSync(modules)) {
        symlinkSync(modules, path.join(to, 'node_modules'), 'junction');
      }
    }
    writeFileSync(
      path.join(cwd, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          target: 'es2021',
          module: 'es2020',
          moduleResolution: 'bundler',
          sourceMap: true,
          types: [],
        },
        include: ['src/**/*.ts'],
      })
    );
    writeFileSync(path.join(cwd, 'src/index.ts'), source);
    const { error, stdout } = await new Promise((resolve) => {
      execFile(
        process.execPath,
        ['tasks/build.js'],
        { cwd, timeout: buildTimeoutMs, killSignal: 'SIGKILL' },
        (error, stdout) => resolve({ error, stdout })
      );
    });
    // A build that logs its error and never exits must fail the test, not
    // count as a non-zero exit once the timeout kills it.
    assert.equal(
      error?.signal ?? null,
      null,
      `build.js did not exit on its own within ${buildTimeoutMs} ms`
    );
    return {
      status: error ? error.code : 0,
      stdout,
      wroteModule: existsSync(path.join(cwd, 'es/index.js')),
    };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

// Each case starts a full Rollup process, so they run side by side.
describe('the one-time build exit code', { concurrency: true }, () => {
  test('is 0, and the module is written, for a valid source', async () => {
    const { status, stdout, wroteModule } = await runBuild(
      'export const fixture: number = 1;\n'
    );
    assert.equal(status, 0, stdout);
    assert.ok(wroteModule, 'es/index.js is missing');
  });

  test('is 1 when the type check fails', async () => {
    const { status, stdout } = await runBuild(
      "export const fixture: number = 'text';\n"
    );
    assert.equal(status, 1, stdout);
    assert.match(stdout, /TS2322/);
  });
});
