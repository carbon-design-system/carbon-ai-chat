/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import base from './vitest.config';

const here = path.dirname(fileURLToPath(import.meta.url));

// Each React major and the node_modules folder that installs it. The React 17
// and 18 examples install their own copies.
const versions = [
  [17, '../../examples/react/frameworks-react-17/node_modules'],
  [18, '../../examples/react/frameworks-react-18/node_modules'],
  [19, '../../node_modules'],
] as const;

// Runs the React wrapper interop probe once per React major and DOM
// implementation. The default config runs the same file once, on React 19
// and happy-dom.
export default defineConfig({
  plugins: base.plugins,
  css: base.css,
  oxc: base.oxc,
  resolve: base.resolve,
  test: {
    globals: true,
    allowOnly: false,
    passWithNoTests: false,
    testTimeout: 10_000,
    hookTimeout: 10_000,
    clearMocks: true,
    mockReset: true,
    restoreMocks: true,
    // One file at a time, as the Jest runner's `--runInBand` did.
    fileParallelism: false,
    server: base.test?.server,
    projects: versions.flatMap(([major, modules]) => {
      const root = path.resolve(here, modules);
      return (['happy-dom', 'jsdom'] as const).map((environment) => ({
        extends: true,
        define: { CAIC_INTEROP_REACT_MAJOR: JSON.stringify(major) },
        resolve: {
          alias: [
            { find: /^react$/, replacement: path.join(root, 'react/index.js') },
            { find: /^react\/(.*)$/, replacement: path.join(root, 'react/$1') },
            {
              find: /^react-dom$/,
              replacement: path.join(root, 'react-dom/index.js'),
            },
            {
              find: /^react-dom\/(.*)$/,
              replacement: path.join(root, 'react-dom/$1'),
            },
          ],
        },
        test: {
          name: `react-${major}-${environment}`,
          environment,
          include: ['src/react/__tests__/web-component-interop.test.tsx'],
          setupFiles: ['src/react/__tests__/interop.setup.ts'],
        },
      }));
    }),
  },
});
