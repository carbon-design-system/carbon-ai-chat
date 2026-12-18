/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

module.exports = {
  roots: ['<rootDir>/src/react', '<rootDir>/src/globals'],
  testEnvironment: '@happy-dom/jest-environment',
  // Lit's Node entry omits browser property updates and event listeners.
  testEnvironmentOptions: { customExportConditions: ['browser'] },
  transform: {
    '^.+\\.(ts|tsx)$': [
      'babel-jest',
      { configFile: './babel.config.jest.cjs' },
    ],
    '^.+\\.(js|jsx|mjs)$': [
      'babel-jest',
      { configFile: './babel.config.jest.cjs' },
    ],
  },
  testRegex: '/__tests__/.*\\.test\\.(tsx?|jsx?)$',
  testPathIgnorePatterns: [
    '/node_modules/',
    '/src/globals/__tests__/register(?:-scoped-native|-scoped-polyfill)?\\.test\\.',
    '/src/globals/utils/__tests__/aria-announcer-manager\\.test\\.',
    '/src/globals/utils/__tests__/dynamic-css-var-sheet\\.test\\.',
    '/src/globals/utils/__tests__/root-styles\\.test\\.',
    '/src/globals/utils/__tests__/focus-utils\\.test\\.',
    '/src/globals/utils/__tests__/is-hidden-from-focus\\.test\\.',
    '/src/globals/utils/__tests__/node-to-text\\.test\\.',
    '/src/globals/__tests__/custom-tag-styles\\.test\\.',
  ],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  moduleNameMapper: {
    // Map .js imports to .ts/.tsx files for TypeScript source files
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  setupFilesAfterEnv: ['<rootDir>/src/react/__tests__/jest.setup.ts'],
  transformIgnorePatterns: [
    'node_modules/(?!(?:@lit|lit|lit-html|lit-element|@lit-labs|@carbon|lodash-es|@floating-ui|uuid|compute-scroll-into-view|@ibm|classnames|tabbable|dayjs|dompurify|intl-messageformat|markdown-it|@codemirror|@lezer|crelt|style-mod|w3c-keyname)/)',
  ],
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true,
};
