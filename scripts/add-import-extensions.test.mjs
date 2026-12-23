/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const SCRIPT = join(
  dirname(fileURLToPath(import.meta.url)),
  'add-import-extensions.mjs'
);

// The files every resolution case points at.
const TARGETS = {
  'x.ts': 'export const x = 1;\n',
  'V.tsx': 'export const V = () => null;\n',
  'T.d.ts': 'export interface T {}\n',
  'a.helpers.ts': 'export const helper = 1;\n',
  'dir/index.ts': 'export const inDir = 1;\n',
  'index.ts': 'export const root = 1;\n',
  'en.json': '{}\n',
  's.scss': '.s {}\n',
  'docs.js': 'export const docs = 1;\n',
};

function fixture(context, files) {
  const root = realpathSync(
    mkdtempSync(join(tmpdir(), 'add-import-extensions-'))
  );
  context.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, text] of Object.entries({ ...TARGETS, ...files })) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

function run(root, ...args) {
  return spawnSync(process.execPath, [SCRIPT, ...args, root], {
    cwd: root,
    encoding: 'utf8',
  });
}

function rewrite(context, source, path = 'main.ts') {
  const root = fixture(context, { [path]: source });
  const result = run(root);
  assert.equal(result.status, 0, result.stderr);
  return readFileSync(join(root, path), 'utf8');
}

test('names the file each kind of target resolves to', (context) => {
  const source = [
    "import { x } from './x';",
    "import { V } from './V';",
    "import type { T } from './T';",
    "import { inDir } from './dir';",
    "import { root } from '.';",
    "import { helper } from './a.helpers';",
    "import { docs } from './docs';",
    '',
  ].join('\n');

  assert.equal(
    rewrite(context, source),
    [
      "import { x } from './x.js';",
      "import { V } from './V.js';",
      "import type { T } from './T.js';",
      "import { inDir } from './dir/index.js';",
      "import { root } from './index.js';",
      "import { helper } from './a.helpers.js';",
      "import { docs } from './docs.js';",
      '',
    ].join('\n')
  );
});

test('resolves `..` and parent paths from a nested file', (context) => {
  const source = "import { root } from '..';\nimport { x } from '../x';\n";

  assert.equal(
    rewrite(context, source, 'sub/main.ts'),
    "import { root } from '../index.js';\nimport { x } from '../x.js';\n"
  );
});

test('reads `.`, `..`, and a trailing slash as folders', (context) => {
  const root = fixture(context, {
    'sub.ts': 'export const beside = 1;\n',
    'sub/index.ts': 'export const inSub = 1;\n',
    'sub/main.ts': "import { inSub } from '.';\n",
    'sub/deep/main.ts': "import { inSub } from '..';\n",
    'main.ts': "import { inSub } from './sub/';\n",
  });

  const result = run(root);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    readFileSync(join(root, 'sub/main.ts'), 'utf8'),
    "import { inSub } from './index.js';\n"
  );
  assert.equal(
    readFileSync(join(root, 'sub/deep/main.ts'), 'utf8'),
    "import { inSub } from '../index.js';\n"
  );
  assert.equal(
    readFileSync(join(root, 'main.ts'), 'utf8'),
    "import { inSub } from './sub/index.js';\n"
  );
});

test('rewrites every site that loads a module', (context) => {
  const source = [
    "export * from './x';",
    "export type { T } from './T';",
    "export { V } from './V';",
    "const lazy = () => import('./x');",
    "type X = typeof import('./x').x;",
    "vi.mock('./x');",
    "vi.doMock('./x', () => ({}));",
    "vi.unmock('./x');",
    "vi.doUnmock('./x');",
    "const actual = vi.importActual('./x');",
    "const mocked = vi.importMock('./x');",
    '',
  ].join('\n');

  assert.equal(
    rewrite(context, source),
    [
      "export * from './x.js';",
      "export type { T } from './T.js';",
      "export { V } from './V.js';",
      "const lazy = () => import('./x.js');",
      "type X = typeof import('./x.js').x;",
      "vi.mock('./x.js');",
      "vi.doMock('./x.js', () => ({}));",
      "vi.unmock('./x.js');",
      "vi.doUnmock('./x.js');",
      "const actual = vi.importActual('./x.js');",
      "const mocked = vi.importMock('./x.js');",
      '',
    ].join('\n')
  );
});

test('keeps specifiers that already name a file, and other strings', (context) => {
  const source = [
    "import { x } from './x.js';",
    "import { T } from './T.js';",
    "import data from './en.json';",
    "import styles from './s.scss?inline';",
    "import { docs } from './docs.js';",
    "import { readFile } from 'node:fs';",
    'const text = "import { x } from \'./x\';";',
    "other.mock('./x');",
    '',
  ].join('\n');

  assert.equal(rewrite(context, source), source);
});

test('keeps a query and reads `.tsx` files as TSX', (context) => {
  const source =
    "import { V } from './V?raw';\nexport const view = <div>{V}</div>;\n";

  assert.equal(
    rewrite(context, source, 'view.tsx'),
    "import { V } from './V.js?raw';\nexport const view = <div>{V}</div>;\n"
  );
});

test('a second run changes nothing', (context) => {
  const root = fixture(context, {
    'main.ts': "import { x } from './x';\nimport { inDir } from './dir';\n",
  });
  assert.equal(run(root).status, 0);
  const first = readFileSync(join(root, 'main.ts'), 'utf8');

  const second = run(root);

  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /rewrote 0 specifiers in 0 files/);
  assert.equal(readFileSync(join(root, 'main.ts'), 'utf8'), first);
});

test('a specifier with no file exits 1 and writes nothing', (context) => {
  const fine = "import { x } from './x';\n";
  const broken =
    "import { x } from './x';\n\nimport { gone } from './missing';\n";
  const root = fixture(context, { 'fine.ts': fine, 'broken.ts': broken });

  const result = run(root);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /broken\.ts:3: '\.\/missing'/);
  assert.equal(readFileSync(join(root, 'fine.ts'), 'utf8'), fine);
  assert.equal(readFileSync(join(root, 'broken.ts'), 'utf8'), broken);
});

test('--check exits 1 while a rewrite is pending and 0 after', (context) => {
  const source = "import { x } from './x';\n";
  const root = fixture(context, { 'main.ts': source });

  const pending = run(root, '--check');

  assert.equal(pending.status, 1);
  assert.match(pending.stderr, /main\.ts: 1/);
  assert.equal(readFileSync(join(root, 'main.ts'), 'utf8'), source);

  assert.equal(run(root).status, 0);
  const done = run(root, '--check');

  assert.equal(done.status, 0, done.stderr);
});
