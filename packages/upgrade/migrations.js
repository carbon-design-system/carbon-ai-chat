/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

'use strict';

module.exports = {
  'type-renames': {
    version: '2.0.0',
    description: 'Renames the 1.x type names to their 2.0 names.',
    banner:
      'Run this once, on 1.x code, before any other 2.0.0 codemod. ' +
      'A second run renames names that are already correct.',
    transform: require('./transforms/2.0.0-type-renames'),
    markdown: require('./transforms/markdown'),
  },
};
