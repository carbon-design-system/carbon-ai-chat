/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

const { createRequire } = require('node:module');

// Tests use the root Babel 8 tools while Rollup still requires Babel 7.
const requireFromRoot = createRequire(`${__dirname}/../../package.json`);

module.exports = {
  preset: 'ts-jest/presets/default-esm',
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/spec/**/*_spec.ts', '**/spec/**/*_spec.tsx'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'mjs'],
  transform: {
    '^.+\\.(ts|tsx)$': [
      'ts-jest',
      {
        useESM: true,
        tsconfig: {
          module: 'esnext',
          target: 'es2022',
          lib: ['es2022', 'dom', 'dom.iterable'],
          moduleResolution: 'bundler',
          jsx: 'react-jsx',
        },
      },
    ],
    '^.+\\.(js|jsx|mjs)$': [
      requireFromRoot.resolve('babel-jest'),
      {
        babelrc: false,
        configFile: false,
        presets: [
          [
            requireFromRoot.resolve('@babel/preset-env'),
            {
              targets: { node: 'current' },
              modules: 'commonjs',
            },
          ],
          requireFromRoot.resolve('@babel/preset-react'),
        ],
      },
    ],
    '^.+\\.(css|scss)$': ['<rootDir>/tests/transforms/cssTransform.cjs'],
  },
  moduleNameMapper: {
    '^(\\.\\.?/.+)\\.js$': '$1',
    '\\.(css|less|scss|sass)$': '<rootDir>/tests/transforms/cssTransform.cjs',
  },
  transformIgnorePatterns: [
    '/node_modules/(?!(?:@lit|lit|lit-html|lit-element|@carbon|lodash-es|@floating-ui|uuid|csv-stringify|compute-scroll-into-view|@ibm|classnames|tabbable|dayjs|dompurify|intl-messageformat|markdown-it|@formatjs|@codemirror|@lezer|crelt|style-mod|w3c-keyname|flatpickr)/).*\\.js$',
  ],
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/index.ts',
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  // Above the 10 s a mount may take (`MOUNT_TIMEOUT` in `tests/test_helpers.ts`), so
  // a mount that never finishes fails with its own message.
  testTimeout: 20000,
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
  // Recycle a worker once it exceeds this between tests, before accumulated
  // jsdom/Lit/timer state can crash it (SIGSEGV). Workers here peak near 1.4GB, so a
  // 512MB limit recycled them after nearly every spec file, and each new worker
  // re-imports the whole app graph. On a 34-file sample that cost 48s against 35s
  // without the limit. 2GB keeps the crash guard without the churn.
  workerIdleMemoryLimit: '2GB',
  // Local machines keep half their cores free. CI runners are dedicated to the job,
  // so they use every core.
  maxWorkers: process.env.CI ? '100%' : '50%',
};
