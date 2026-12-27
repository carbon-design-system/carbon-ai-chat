/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const library = new URL('./packed-consumer-lib.mjs', import.meta.url).href;

/** Run a check in its own process, with a private temporary folder. */
function runCheck(context, body, environment = {}) {
  const temporary = mkdtempSync(join(tmpdir(), 'packed-consumer-test-'));
  context.after(() => rmSync(temporary, { recursive: true, force: true }));
  mkdirSync(join(temporary, 'consumer-another-run'));
  const script = `
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { createConsumerFolder, markCheckPassed } from ${JSON.stringify(library)};
for (const prefix of ['consumer-', 'nested-']) {
  const folder = createConsumerFolder(prefix);
  fs.mkdirSync(join(folder, 'node_modules'));
  fs.writeFileSync(join(folder, 'node_modules/evidence.log'), '');
}
${body}`;
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '--eval', script],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        CAIC_KEEP_CONSUMERS: '',
        TMPDIR: temporary,
        TEMP: temporary,
        TMP: temporary,
        ...environment,
      },
    }
  );
  const own = readdirSync(temporary).filter(
    (name) => name !== 'consumer-another-run'
  );
  return { ...result, temporary, own };
}

function assertKept({ own, stdout, temporary }) {
  assert.equal(own.length, 2);
  for (const name of own) {
    assert.ok(stdout.includes(join(temporary, name)));
  }
}

test('a passing check removes only the folders it created', (context) => {
  const result = runCheck(context, 'markCheckPassed();');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Removed 2 temporary folder/);
  assert.deepEqual(readdirSync(result.temporary), ['consumer-another-run']);
});

test('a failing check keeps its folders and its exit code', (context) => {
  const result = runCheck(context, "throw new Error('failed check');");
  assert.equal(result.status, 1);
  assertKept(result);
});

test('an error after the last statement keeps the folders', (context) => {
  const result = runCheck(
    context,
    "setTimeout(() => { throw new Error('late'); }); markCheckPassed();"
  );
  assert.equal(result.status, 1);
  assertKept(result);
});

test('a check that never settles keeps its folders', (context) => {
  const result = runCheck(
    context,
    'await new Promise(() => {}); markCheckPassed();'
  );
  assert.equal(result.status, 13);
  assertKept(result);
});

test('an early exit with code 0 keeps the folders', (context) => {
  const result = runCheck(context, 'process.exit(0); markCheckPassed();');
  assert.equal(result.status, 0);
  assertKept(result);
});

test('an interrupted check keeps its folders', (context) => {
  const result = runCheck(
    context,
    "process.kill(process.pid, 'SIGTERM'); await new Promise((resolve) => setTimeout(resolve, 5000)); markCheckPassed();"
  );
  assert.equal(result.signal, 'SIGTERM');
  assert.equal(result.own.length, 2);
});

test('CAIC_KEEP_CONSUMERS keeps the folders after a pass', (context) => {
  const result = runCheck(context, 'markCheckPassed();', {
    CAIC_KEEP_CONSUMERS: '1',
  });
  assert.equal(result.status, 0, result.stderr);
  assertKept(result);
});

test('a failed removal warns and the check still passes', (context) => {
  const result = runCheck(
    context,
    "fs.rmSync = () => { throw new Error('busy'); }; syncBuiltinESMExports(); markCheckPassed();"
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Could not remove .*: busy/);
  assert.equal(result.own.length, 2);
});
