/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Copyright IBM Corp. 2025
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

'use strict';

import { fileURLToPath } from 'url';
import { globby } from 'globby';
import { rollup, watch } from 'rollup';
import alias from '@rollup/plugin-alias';
import autoprefixer from 'autoprefixer';
import commonjs from '@rollup/plugin-commonjs';
import cssnano from 'cssnano';
import litSCSS from '../tools/rollup-plugin-lit-scss.js';
import nodeResolve from '@rollup/plugin-node-resolve';
import path from 'path';
import postcss from 'postcss';
import { readFileSync } from 'fs';
import fs from 'fs-extra';
import typescript from '@rollup/plugin-typescript';
import ts from 'typescript';

const packageJson = JSON.parse(readFileSync('./package.json'));
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const watchMode = process.argv.includes('--watch');

// The Rollup plugin always starts a TypeScript watch program, and never closes
// it when the first type check fails. Its file watchers would then keep a failed
// one-time build running. Without these two methods, TypeScript watches nothing.
const typescriptWithoutWatchers = {
  ...ts,
  sys: { ...ts.sys, watchFile: undefined, watchDirectory: undefined },
};

let currentWatcher;
let postBuildInFlight = Promise.resolve();

function showDeathBanner(kind, err) {
  const RED = '\x1b[41;1;37m';
  const RESET = '\x1b[0m';
  const lines = [
    '',
    `${RED}================================================================${RESET}`,
    `${RED}  [ai-chat-components] WATCH DIED (${kind})${' '.repeat(Math.max(0, 41 - kind.length))}${RESET}`,
    `${RED}  es/ output is now STALE. concurrently will restart shortly.   ${RESET}`,
    `${RED}================================================================${RESET}`,
    err?.stack || String(err),
    '',
  ];
  process.stderr.write(lines.join('\n') + '\n');
}

if (watchMode) {
  process.on('unhandledRejection', (reason) => {
    showDeathBanner('unhandledRejection', reason);
    process.exit(1);
  });
  process.on('uncaughtException', (err) => {
    showDeathBanner('uncaughtException', err);
    process.exit(1);
  });
  process.on('SIGINT', () => {
    currentWatcher?.close();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    showDeathBanner('SIGTERM', new Error('process killed externally'));
    currentWatcher?.close();
    process.exit(1);
  });
}

async function build() {
  await fs.remove(path.resolve(__dirname, '../es-custom'));
  const esInputs = await globby([
    'src/**/*.ts',
    'src/**/*.tsx',
    '!src/**/*.test.ts',
    '!src/**/*.stories.ts',
    '!src/**/*.d.ts',
    '!src/**/__tests__/**',
    '!src/globals/internal/storybook-cdn.ts',
  ]);

  const entryPoint = {
    rootDir: 'src',
    outputDirectory: path.resolve(__dirname, '..'),
  };

  const formats = [
    {
      type: 'esm',
      directory: 'es',
    },
  ];

  for (const format of formats) {
    const outputDirectory = path.join(
      entryPoint.outputDirectory,
      format.directory
    );

    const cwcInputConfig = getRollupConfig(
      esInputs,
      entryPoint.rootDir,
      outputDirectory
    );

    if (watchMode) {
      currentWatcher = watch({
        ...cwcInputConfig,
        output: {
          dir: outputDirectory,
          format: format.type,
          preserveModules: true,
          preserveModulesRoot: 'src',
          banner,
          exports: 'named',
          sourcemap: true,
        },
      });

      currentWatcher.on('event', (event) => {
        if (event.code === 'START') {
          console.log('Building ai-chat-components...');
        } else if (event.code === 'END') {
          console.log('Build complete');
          postBuildInFlight = postBuildInFlight
            .catch(() => {})
            .then(() => postBuild())
            .catch((err) => {
              showDeathBanner('postBuild', err);
              process.exit(1);
            });
        } else if (event.code === 'ERROR') {
          console.error('Build error:', event.error);
        } else if (event.code === 'FATAL') {
          showDeathBanner('rollup FATAL', event.error);
          process.exit(1);
        }
      });
    } else {
      const cwcBundle = await rollup(cwcInputConfig);

      await cwcBundle.write({
        dir: outputDirectory,
        format: format.type,
        preserveModules: true,
        preserveModulesRoot: 'src',
        banner,
        exports: 'named',
        sourcemap: true,
      });

      await postBuild();
    }
  }
}

const banner = `/**
 * Copyright IBM Corp. 2025
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */
`;

function getRollupConfig(input, rootDir, outDir) {
  return {
    input,
    // Mark dependencies listed in `package.json` as external so that they are
    // not included in the output bundle.
    external: [
      ...Object.keys(packageJson.dependencies),
      ...Object.keys(packageJson.devDependencies),
    ].map((name) => {
      // Transform the name of each dependency into a regex so that imports from
      // nested paths are correctly marked as external.
      //
      // Example:
      // import 'module-name';
      // import 'module-name/path/to/nested/module';
      return new RegExp(`^${name}(/.*)?`);
    }),
    plugins: [
      alias({
        entries: [{ find: /^(.*)\.scss\?lit$/, replacement: '$1.scss' }],
      }),
      nodeResolve({
        browser: true,
        mainFields: ['jsnext', 'module', 'main'],
        extensions: ['.js', '.ts', '.tsx'],
      }),
      commonjs({
        include: [/node_modules/],
      }),
      litSCSS({
        includePaths: [
          path.resolve(__dirname, '../node_modules'),
          path.resolve(__dirname, '../../../node_modules'),
        ],
        async preprocessor(contents, id) {
          return (
            await postcss([autoprefixer(), cssnano()]).process(contents, {
              from: id,
            })
          ).css;
        },
      }),
      typescript({
        typescript: watchMode ? ts : typescriptWithoutWatchers,
        noEmitOnError: true,
        compilerOptions: {
          rootDir,
          outDir,
        },
      }),
    ],
  };
}

build().catch((error) => {
  console.log(error);
  // Not process.exit(): in Node 24 it can deadlock with a V8 compile thread that
  // is waiting for the main thread to collect garbage.
  process.exitCode = 1;
});

async function postBuild() {
  // Copy SCSS token files to scss/ for consumption by other packages
  const scssSourceDir = path.resolve(__dirname, '../src/globals/scss');
  const scssTargetDir = path.resolve(__dirname, '../scss');

  await fs.ensureDir(scssTargetDir);
  await fs.copy(scssSourceDir, scssTargetDir, {
    filter: (src) => {
      // Only copy .scss files and README.md
      return src.endsWith('.scss') || fs.statSync(src).isDirectory();
    },
  });

  console.log('Copied SCSS token files to scss/');
}
