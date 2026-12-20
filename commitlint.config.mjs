/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import local from './tools/commitlint-plugin.mjs';

export default {
  extends: ['@commitlint/config-conventional'],
  plugins: [local],
  rules: {
    'header-max-length': [2, 'always', 72],
    'body-max-line-length': [0, 'always', 90],
    'scope-case': [0, 'always', 'lower-case'],
    'type-enum': [
      2,
      'always',
      [
        'build',
        'ci',
        'chore',
        'docs',
        'feat',
        'fix',
        'perf',
        'refactor',
        'revert',
        'test',
        'style',
      ],
    ],
    'no-agent-co-author': [2, 'always'],
    'no-generated-with': [2, 'always'],
    'no-commit-hash-in-body': [2, 'always'],
  },
};
