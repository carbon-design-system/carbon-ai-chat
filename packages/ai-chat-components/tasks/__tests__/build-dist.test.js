/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Checks the CDN bundles that `tasks/build-dist.js` writes to `dist/`, so it
// reads built output: run `npm run build` first. The exit-code tests build a
// fixture instead and need no built output.

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';
import { globby } from 'globby';

const packageRoot = fileURLToPath(new URL('../../', import.meta.url));
const distDir = path.join(packageRoot, 'dist');
const buildDistScript = path.join(packageRoot, 'tasks/build-dist.js');
const buildTimeoutMs = 120_000;

// The script bundles a fixed list of component entries, so the fixture needs a
// file at every one of those paths.
const entryPaths = [
  ...readFileSync(buildDistScript, 'utf8').matchAll(
    /'(src\/components\/[^']+\/index\.ts)'/g
  ),
].map(([, entryPath]) => entryPath);

// Runs `tasks/build-dist.js` in a scratch folder that holds `entrySource` at
// every entry path. The script reads `src/components/` and writes `dist/` relative to its
// working directory, so the real package is never touched. The fixture needs
// its own tsconfig.build.json: TypeScript's defaults fail the build on their own.
async function runBuildDist(entrySource, { distIsFile = false } = {}) {
  const cwd = mkdtempSync(path.join(tmpdir(), 'build-dist-'));
  try {
    writeFileSync(
      path.join(cwd, 'tsconfig.build.json'),
      JSON.stringify({
        compilerOptions: {
          target: 'es2021',
          module: 'es2020',
          moduleResolution: 'bundler',
          types: [],
        },
        include: ['src/**/*.ts'],
      })
    );
    for (const entryPath of entryPaths) {
      mkdirSync(path.dirname(path.join(cwd, entryPath)), { recursive: true });
      writeFileSync(path.join(cwd, entryPath), entrySource);
    }
    if (distIsFile) {
      writeFileSync(path.join(cwd, 'dist'), '');
    }
    const { error, stderr } = await new Promise((resolve) => {
      execFile(
        process.execPath,
        [buildDistScript],
        { cwd, timeout: buildTimeoutMs, killSignal: 'SIGKILL' },
        (error, _stdout, stderr) => resolve({ error, stderr })
      );
    });
    // A build that logs its error and never exits must fail the test, not
    // count as a non-zero exit once the timeout kills it.
    assert.equal(
      error?.signal ?? null,
      null,
      `build-dist.js did not exit on its own within ${buildTimeoutMs} ms`
    );
    return {
      status: error ? error.code : 0,
      stderr,
      wroteBundle:
        statSync(path.join(cwd, 'dist')).isDirectory() &&
        readdirSync(path.join(cwd, 'dist')).filter((file) =>
          file.endsWith('.min.js')
        ).length === entryPaths.length,
    };
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

// Each case starts a full Rollup process, so they run side by side.
describe('the CDN build exit code', { concurrency: true }, () => {
  test('is 0, and the bundle is written, for a valid entry', async () => {
    const { status, stderr, wroteBundle } = await runBuildDist(
      'export const fixture = 1;\n'
    );
    assert.equal(status, 0, stderr);
    assert.ok(wroteBundle, 'dist/ is missing a bundle for some entry');
  });

  test('is non-zero when an entry fails to bundle', async () => {
    const { status, stderr } = await runBuildDist(
      "import './does-not-exist.js';\nexport const fixture = 1;\n"
    );
    assert.notEqual(status, 0, 'a failed bundle exited 0');
    assert.match(stderr, /does-not-exist/);
  });

  test('is non-zero when dist/ cannot be written', async () => {
    const { status } = await runBuildDist('export const fixture = 1;\n', {
      distIsFile: true,
    });
    assert.notEqual(status, 0, 'a failed write exited 0');
  });
});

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
