/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAVORS, writeStorybookLlms } from './storybook-llms.js';

// `storybook build`, then llms.txt and docs/*.md into the same folder.
// Chromatic appends `--output-dir=<tmp> --stats-json=<tmp>` to the npm
// script, so this wrapper takes every flag the script receives and reads the
// output folder from them; a chained `&& node …` would get the flags instead.
//
//   node tasks/storybook-build.js --flavor wc|react [storybook build flags]

const OUTPUT_FLAGS = new Set(['--output-dir', '-o']);

/** Splits off `--flavor` and finds the output folder; the last flag wins. */
export function parseArgs(argv) {
  const args = [];
  let flavor;
  let outDir;
  for (let i = 0; i < argv.length; i++) {
    const [flag, inline] = argv[i].split(/=(.*)/s);
    const value = () => inline ?? argv[++i];
    if (flag === '--flavor') {
      flavor = value();
      continue;
    }
    if (OUTPUT_FLAGS.has(flag)) {
      outDir = value();
      continue;
    }
    args.push(argv[i]);
  }
  if (!FLAVORS[flavor]) {
    throw new Error(`Pass --flavor ${Object.keys(FLAVORS).join('|')}.`);
  }
  return {
    flavor,
    outDir: outDir ?? FLAVORS[flavor].output,
    args,
  };
}

async function main() {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const { flavor, outDir, args } = parseArgs(process.argv.slice(2));
  const require = createRequire(import.meta.url);
  const bin = path.join(
    path.dirname(require.resolve('storybook/package.json')),
    require('storybook/package.json').bin
  );
  const build = spawnSync(
    process.execPath,
    [bin, 'build', '-c', FLAVORS[flavor].config, '-o', outDir, ...args],
    { cwd: root, stdio: 'inherit' }
  );
  if (build.status !== 0) {
    process.exit(build.status ?? 1);
  }
  const broken = await writeStorybookLlms({
    root,
    outDir: path.resolve(root, outDir),
    flavor,
  });
  for (const { file, href } of broken) {
    console.error(`storybook-llms: ${file} links to missing ${href}`);
  }
  process.exit(broken.length ? 1 : 0);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main();
}
