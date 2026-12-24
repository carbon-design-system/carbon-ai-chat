#!/usr/bin/env node
/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

// Names the file in every relative module specifier of the TypeScript files it
// reads: `./x` becomes `./x.js` for `x.ts` or `x.tsx`, and `./dir` becomes
// `./dir/index.js`. TypeScript copies the specifier into the `.d.ts` files it
// emits, and hosts on `moduleResolution: node16` can't load one without it.
//
//   node scripts/add-import-extensions.mjs [--check] [paths...]
//
// With no paths it reads @carbon/ai-chat's source, tests, and Vitest config.
// `--check` writes nothing and exits 1 while a specifier is left to rewrite.

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import ts from 'typescript';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_PATHS = [
  'packages/ai-chat/src',
  'packages/ai-chat/tests',
  'packages/ai-chat/vitest.config.ts',
].map((path) => join(ROOT, path));

const SKIPPED_FOLDERS = new Set([
  'node_modules',
  'dist',
  'es',
  '__snapshots__',
]);
const SOURCE_FILE = /\.(ts|tsx|mts|cts)$/;
// The order TypeScript's `bundler` resolution tries for an extensionless path.
const TARGET_EXTENSIONS = ['.ts', '.tsx', '.d.ts', '.js'];
const VI_MODULE_METHODS = new Set([
  'mock',
  'doMock',
  'unmock',
  'doUnmock',
  'importActual',
  'importMock',
]);

function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function listSourceFiles(path) {
  if (isFile(path)) {
    return SOURCE_FILE.test(path) ? [path] : [];
  }
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      return SKIPPED_FOLDERS.has(entry.name)
        ? []
        : listSourceFiles(join(path, entry.name));
    }
    return entry.isFile() && SOURCE_FILE.test(entry.name)
      ? [join(path, entry.name)]
      : [];
  });
}

function isRelative(specifier) {
  return (
    specifier === '.' ||
    specifier === '..' ||
    specifier.startsWith('./') ||
    specifier.startsWith('../')
  );
}

// Returns the specifier that names a file, the same string when it already
// does, or undefined when nothing on disk matches it.
function nameFile(fromFile, specifier) {
  const queryStart = specifier.indexOf('?');
  const path = queryStart === -1 ? specifier : specifier.slice(0, queryStart);
  const query = queryStart === -1 ? '' : specifier.slice(queryStart);
  const target = resolve(dirname(fromFile), path);

  const namesFile =
    isFile(target) ||
    (target.endsWith('.js') &&
      ['.ts', '.tsx', '.d.ts'].some((extension) =>
        isFile(target.slice(0, -'.js'.length) + extension)
      ));
  if (namesFile) {
    return specifier;
  }
  // `.`, `..`, and a trailing slash name a folder, even beside `<folder>.ts`.
  const namesFolder = path === '.' || path === '..' || path.endsWith('/');
  // Appending, not reading the extension, keeps dotted names like `a.helpers`.
  if (
    !namesFolder &&
    TARGET_EXTENSIONS.some((extension) => isFile(target + extension))
  ) {
    return `${path}.js${query}`;
  }
  if (
    TARGET_EXTENSIONS.some((extension) =>
      isFile(join(target, `index${extension}`))
    )
  ) {
    return `${path.replace(/\/$/, '')}/index.js${query}`;
  }
  return undefined;
}

// The string literal of each site that loads a module: import and export
// declarations, `import()`, `import("…")` types, and the first argument of the
// `vi` calls that take a module path. Other strings stay, so source text held
// in a fixture string is never touched.
function moduleSpecifiers(sourceFile) {
  const literals = [];
  const add = (node) => {
    if (node && ts.isStringLiteralLike(node)) {
      literals.push(node);
    }
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      add(node.moduleSpecifier);
    } else if (ts.isImportTypeNode(node)) {
      if (ts.isLiteralTypeNode(node.argument)) {
        add(node.argument.literal);
      }
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const loadsModule =
        callee.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isPropertyAccessExpression(callee) &&
          ts.isIdentifier(callee.expression) &&
          callee.expression.text === 'vi' &&
          VI_MODULE_METHODS.has(callee.name.text));
      if (loadsModule) {
        add(node.arguments[0]);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return literals;
}

function planFile(file) {
  const text = readFileSync(file, 'utf8');
  const sourceFile = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );
  const edits = [];
  const errors = [];
  for (const literal of moduleSpecifiers(sourceFile)) {
    const specifier = literal.text;
    if (!isRelative(specifier)) {
      continue;
    }
    const start = literal.getStart(sourceFile);
    const named = nameFile(file, specifier);
    if (named === undefined) {
      const { line } = sourceFile.getLineAndCharacterOfPosition(start);
      errors.push({ file, line: line + 1, specifier });
    } else if (named !== specifier) {
      const quote = text[start];
      edits.push({ start, end: literal.getEnd(), text: quote + named + quote });
    }
  }
  return { file, text, edits, errors };
}

function applyEdits(text, edits) {
  return edits
    .toSorted((a, b) => b.start - a.start)
    .reduce(
      (result, edit) =>
        result.slice(0, edit.start) + edit.text + result.slice(edit.end),
      text
    );
}

const { values, positionals } = parseArgs({
  options: { check: { type: 'boolean', default: false } },
  allowPositionals: true,
});
const paths = positionals.length
  ? positionals.map((path) => resolve(path))
  : DEFAULT_PATHS;
const display = (file) => relative(process.cwd(), file);

const plans = paths.flatMap(listSourceFiles).map(planFile);
const errors = plans.flatMap((plan) => plan.errors);
if (errors.length) {
  console.error(
    'add-import-extensions: these specifiers match no file, so nothing was written. Fix them, then run it again.'
  );
  errors.forEach(({ file, line, specifier }) =>
    console.error(`  ${display(file)}:${line}: '${specifier}'`)
  );
  process.exit(1);
}

const pending = plans.filter((plan) => plan.edits.length);
const count = pending.reduce((sum, plan) => sum + plan.edits.length, 0);
if (values.check) {
  if (count) {
    console.error(
      `add-import-extensions: ${count} specifiers in ${pending.length} files don't name a file. Run \`npm run repair:import-extensions${positionals.length ? ` -- ${positionals.join(' ')}` : ''}\`.`
    );
    pending.forEach((plan) =>
      console.error(`  ${display(plan.file)}: ${plan.edits.length}`)
    );
    process.exit(1);
  }
  console.log('add-import-extensions: every relative specifier names a file.');
  process.exit(0);
}

pending.forEach((plan) =>
  writeFileSync(plan.file, applyEdits(plan.text, plan.edits))
);
console.log(
  `add-import-extensions: rewrote ${count} specifiers in ${pending.length} files.`
);
