/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isPrerelease,
  NOINDEX,
  packageVersions,
  withNoindex,
} from '../storybook-head.js';

const HEAD = '<meta name="description" content="Carbon AI Chat" />';

test('a prerelease part in either version counts', () => {
  assert.equal(isPrerelease(['1.16.0', '2.0.0']), false);
  assert.equal(isPrerelease(['1.17.0', '2.0.0-rc.3']), true);
  assert.equal(isPrerelease(['1.17.0-rc.0', '2.0.0']), true);
  assert.equal(isPrerelease(['1.17.0-alpha.1', '2.0.0-alpha.1']), true);
});

test('a hyphen in build metadata does not count', () => {
  assert.equal(isPrerelease(['1.16.0', '2.0.0+sha-abc']), false);
  assert.equal(isPrerelease(['1.16.0', '2.0.0-rc.1+sha-abc']), true);
});

test('an override stands in for both versions', () => {
  assert.equal(isPrerelease(['1.16.0', '2.0.0'], '2.0.0-rc.1'), true);
  assert.equal(isPrerelease(['1.17.0-rc.0', '2.0.0-rc.3'], '2.0.0'), false);
  assert.equal(isPrerelease(['1.16.0', '2.0.0'], ''), false);
});

test('appends the noindex meta to a prerelease head and keeps its content', () => {
  const head = withNoindex(HEAD, ['1.16.0', '2.0.0'], '2.0.0-rc.1');
  assert.ok(head.startsWith(HEAD));
  assert.equal(head.split(NOINDEX).length, 2);
});

test('leaves a full-release head unchanged', () => {
  assert.equal(withNoindex(HEAD, ['1.16.0', '2.0.0'], undefined), HEAD);
});

test('reads both package versions', () => {
  const versions = packageVersions();
  assert.equal(versions.length, 2);
  for (const version of versions) {
    assert.match(version, /^\d+\.\d+\.\d+/);
  }
});
