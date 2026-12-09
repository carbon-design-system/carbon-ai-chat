/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const map = require('../2.0.0-type-renames.map.json');
const { names: oneXExports } = require('./1.x-exports.json');

const released = new Set(oneXExports);
const rows = [...map.host, ...map.repo.rows];

describe('type-renames map', () => {
  it('names each 1.x name once', () => {
    const froms = rows.map((row) => row.from);
    assert.deepEqual(
      froms.filter((name, i) => froms.indexOf(name) !== i),
      []
    );
  });

  it('marks every name another row takes over as a change of meaning', () => {
    const byFrom = new Map(rows.map((row) => [row.from, row]));
    const unmarked = rows
      .map((row) => byFrom.get(row.to))
      .filter((taken) => taken && !taken.meaning)
      .map((taken) => taken.from);
    assert.deepEqual(unmarked, []);
  });

  it('gives every row a known kind', () => {
    const kinds = new Set(['type', 'value', 'both']);
    assert.deepEqual(
      rows.filter((row) => !kinds.has(row.kind)).map((row) => row.from),
      []
    );
  });

  it('renames only released names in host scope, and none in repo scope', () => {
    assert.deepEqual(
      map.host.filter((row) => !released.has(row.from)).map((row) => row.from),
      []
    );
    assert.deepEqual(
      map.repo.rows
        .filter((row) => released.has(row.from))
        .map((row) => row.from),
      []
    );
  });

  it('lists exactly the host targets that 1.x never exported as 2.0-only', () => {
    const expected = map.host
      .map((row) => row.to)
      .filter((name) => !released.has(name));
    assert.deepEqual([...map.twoPointOhOnly].sort(), expected.sort());
  });
});
