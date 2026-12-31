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
import ts from 'typescript';

const root = path.resolve(import.meta.dirname, '../..');

/** A contract suite: `*.contract.test.ts(x)` in a `__tests__` folder. */
const SUITE = /^src\/(?:.+\/)?__tests__\/.+\.contract\.test\.tsx?$/;
const REGISTRARS = new Set(['it', 'test', 'describe', 'suite']);
const MODIFIERS = new Set(['skip', 'skipIf', 'runIf', 'todo', 'only']);
const SHORTHANDS = new Set(['xit', 'xtest', 'xdescribe', 'fit', 'fdescribe']);

function contractFiles(folder: string): string[] {
  return fs
    .readdirSync(path.join(root, folder), { withFileTypes: true })
    .flatMap((entry) => {
      const child = `${folder}/${entry.name}`;
      if (entry.name === 'node_modules' || entry.isSymbolicLink()) {
        return [];
      }
      if (entry.isDirectory()) {
        return contractFiles(child);
      }
      return entry.name.includes('.contract.') ? [child] : [];
    });
}

/** The property names along a callee, root first: `it.skip.each` → it, skip, each. */
function calleeNames(node: ts.Expression): string[] {
  if (ts.isIdentifier(node)) {
    return [node.text];
  }
  if (ts.isPropertyAccessExpression(node)) {
    return [...calleeNames(node.expression), node.name.text];
  }
  return [];
}

/** Each registration in a file that skips, focuses, or defers a case. */
function skippedRegistrations(file: string): string[] {
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(path.join(root, file), 'utf8'),
    ts.ScriptTarget.Latest,
    true
  );
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const [first, ...rest] = calleeNames(node.expression);
      const skipped =
        (REGISTRARS.has(first) && rest.some((name) => MODIFIERS.has(name))) ||
        (SHORTHANDS.has(first) && rest.length === 0) ||
        rest[rest.length - 1] === 'skip';
      if (skipped) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart());
        found.push(`${file}:${line + 1} ${node.expression.getText(source)}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const files = ['src', 'tests'].flatMap(contractFiles).sort();

describe('contract tests', () => {
  it('finds the contract suites', () => {
    expect(files.filter((file) => SUITE.test(file)).length).toBeGreaterThan(0);
  });

  // A contract test runs in the `node` or `happy-dom` project. The coverage
  // row runs no browser, and code-owner review matches `*.contract.test.*`
  // only, so another suffix or folder would escape both.
  it('uses only the supported name and folder', () => {
    expect(files.filter((file) => !SUITE.test(file))).toEqual([]);
  });

  // Skipping a case is the easy way around the stop rule, so no contract
  // suite skips, focuses, or defers one.
  it('registers no skipped, focused, or todo cases', () => {
    expect(
      files.filter((file) => SUITE.test(file)).flatMap(skippedRegistrations)
    ).toEqual([]);
  });
});
