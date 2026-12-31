/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');

// A call that registers a custom element, or a registering decorator.
const REGISTERS =
  /@carbonElement\(|@customElement\(|\bdefineCustomElement\(|\bcustomElements\s*\??\.\s*define\s*\(/;

/**
 * Every TypeScript source file under `src/`, relative to the package root.
 * Colocated tests and their helpers are skipped: they define test-only
 * elements and never ship.
 */
function sourceFiles(folder = 'src'): string[] {
  return fs
    .readdirSync(path.join(root, folder), { withFileTypes: true })
    .flatMap((entry) => {
      const file = `${folder}/${entry.name}`;
      if (entry.isDirectory()) {
        return entry.name === '__tests__' ? [] : sourceFiles(file);
      }
      return /\.tsx?$/.test(entry.name) &&
        !/\.d\.ts$|\.test\.tsx?$/.test(entry.name)
        ? [file]
        : [];
    });
}

/** A `sideEffects` glob as a regular expression over built paths. */
function globToRegExp(glob: string) {
  const pattern = glob
    .split(/(\*\*\/|\*)/)
    .map((part) => {
      if (part === '**/') {
        return '(?:.*/)?';
      }
      if (part === '*') {
        return '[^/]*';
      }
      return part.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('');
  return new RegExp(`^${pattern}$`);
}

describe('registration side effects', () => {
  const { sideEffects } = JSON.parse(
    fs.readFileSync(path.join(root, 'package.json'), 'utf8')
  ) as { sideEffects: string[] };
  const globs = sideEffects.map(globToRegExp);
  const registering = sourceFiles().filter((file) =>
    REGISTERS.test(fs.readFileSync(path.join(root, file), 'utf8'))
  );

  it('finds the registering modules', () => {
    expect(registering).toContain('src/chat/components/register.ts');
  });

  it('lists every module that registers an element in sideEffects', () => {
    // Bundlers drop modules that sideEffects doesn't name when nothing uses
    // their exports, and a registration call is not a use.
    const unlisted = registering.filter((file) => {
      const built = `dist/es/${file
        .replace(/^src\//, '')
        .replace(/\.tsx?$/, '.js')}`;
      return !globs.some((glob) => glob.test(built));
    });
    expect(unlisted).toEqual([]);
  });

  it('matches globs the way bundlers do', () => {
    expect(
      globToRegExp('**/chat/components/register.js').test(
        'dist/es/chat/components/register.js'
      )
    ).toBe(true);
    expect(
      globToRegExp('**/chat/components/register.js').test(
        'dist/es/chat/components/shell/ChatShell.js'
      )
    ).toBe(false);
  });
});
