/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PACKAGE = 'packages/ai-chat';
const SUITE =
  /^packages\/ai-chat\/src\/(?:.+\/)?__tests__\/.+\.contract\.test\.tsx?$/;

// Every contract suite under the package's source. A file named like a
// contract test but outside a `__tests__` folder, or with another suffix such
// as `.contract.browser.test.tsx`, throws: the coverage row runs no browser,
// so it would otherwise drop out of the row unnoticed.
export function contractSuites(root) {
  const walk = (path) =>
    readdirSync(join(root, path), { withFileTypes: true }).flatMap((entry) => {
      const child = `${path}/${entry.name}`;
      if (entry.name === 'node_modules' || entry.isSymbolicLink()) {
        return [];
      }
      if (entry.isDirectory()) {
        return walk(child);
      }
      return entry.name.includes('.contract.') ? [child] : [];
    });
  const files = ['src', 'tests']
    .map((folder) => `${PACKAGE}/${folder}`)
    .filter((path) => existsSync(join(root, path)))
    .flatMap(walk)
    .sort();
  const strays = files.filter((file) => !SUITE.test(file));
  if (strays.length) {
    throw new Error(
      `Unexpected contract file outside a __tests__ folder, or with an unsupported suffix: ${strays.join(', ')}`
    );
  }
  return files;
}

export function produceCoverage(directory) {
  const specs = contractSuites(process.cwd());
  if (!specs.length) {
    throw new Error('No contract suites found');
  }
  const environment = { ...process.env };
  delete environment.CONTRACT_COVERAGE_REPORT;
  const result = spawnSync(
    'npm',
    [
      'run',
      'test',
      '--workspace=@carbon/ai-chat',
      '--',
      ...specs.map((file) => resolve(file)),
      '--maxWorkers=2',
      '--coverage.enabled',
      '--coverage.provider=v8',
      '--coverage.reporter=json',
      `--coverage.reportsDirectory=${directory}`,
      '--coverage.include=src/**/*.{ts,tsx}',
      '--coverage.exclude=src/**/*.d.ts',
      '--coverage.exclude=src/**/__tests__/**',
    ],
    { encoding: 'utf8', maxBuffer: Infinity, env: environment }
  );
  writeFileSync(
    join(directory, 'producer.log'),
    `${result.stdout ?? ''}${result.stderr ?? ''}`
  );
  if (result.status !== 0) {
    throw new Error(
      `contract coverage producer failed; see ${join(directory, 'producer.log')}`
    );
  }
  return join(directory, 'coverage-final.json');
}
