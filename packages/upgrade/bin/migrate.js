#!/usr/bin/env node

/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

'use strict';

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { parseArgs } = require('util');
const jscodeshift = require('jscodeshift');
const migrations = require('../migrations');
const { linePatch } = require('./line-patch');

const USAGE = `Usage: ai-chat-upgrade migrate <name> <paths...> [options]

Prints the changes as a diff. Nothing is written unless you pass --write.

Options:
  --write          Write the changes to the files.
  --only <names>   Apply only these 1.x names, separated by commas.
  --force          Rename files that already use 2.0 names.
  --repo           Carbon AI Chat's own tree: also rename declarations,
                   relative imports, and doc comment links.

Migrations:
${Object.entries(migrations)
  .map(
    ([name, { version, description }]) =>
      `  ${name} (${version})  ${description}`
  )
  .join('\n')}`;

const CODE_FILE = /\.[cm]?[jt]sx?$/;
const MARKDOWN_FILE = /\.mdx?$/;
const SKIPPED_DIRECTORIES = new Set([
  '.git',
  '.next',
  'build',
  'coverage',
  'dist',
  'es',
  'es-custom',
  'node_modules',
  'storybook-react-static',
  'storybook-static',
]);
// History and release-owned output keep the names they were written with.
const REPO_SKIPPED_PATHS = [
  /(^|\/)CHANGELOG\.md$/,
  /(^|\/)docs\/adr\//,
  /(^|\/)\.github\/[^/]*-drafts\//,
  /(^|\/)packages\/ai-chat\/docs\/api\//,
  // The components package has its own PageObjectId, which these renames don't cover.
  /(^|\/)packages\/ai-chat-components\/.*\.mdx?$/,
  // The codemod's own README and fixtures name the 1.x types on purpose.
  /(^|\/)packages\/upgrade\//,
];

function main(argv, cwd) {
  let args;
  try {
    args = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        write: { type: 'boolean', default: false },
        repo: { type: 'boolean', default: false },
        force: { type: 'boolean', default: false },
        only: { type: 'string' },
        help: { type: 'boolean', short: 'h', default: false },
      },
    });
  } catch (error) {
    return fail(error.message);
  }
  const { values, positionals } = args;
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  const [command, name, ...paths] = positionals;
  if (command !== 'migrate' || !name || !paths.length) {
    return fail('Name a migration and at least one path.');
  }
  const migration = migrations[name];
  if (!migration) {
    return fail(`There's no migration named "${name}".`);
  }
  const options = { repo: values.repo, force: values.force, only: values.only };
  const unknown = unknownNames(migration, options);
  if (unknown.length) {
    return fail(
      `Unknown --only names: ${unknown.join(', ')}. Use the 1.x names this migration renames.`
    );
  }

  console.error(`${name}: ${migration.banner}\n`);
  const missing = paths.filter(
    (target) => !fs.existsSync(path.resolve(cwd, target))
  );
  if (missing.length) {
    return fail(`These paths don't exist: ${missing.join(', ')}.`);
  }
  const files = paths.flatMap((target) =>
    collectFiles(path.resolve(cwd, target), values.repo)
  );
  const counts = { changed: 0, unchanged: 0, skipped: 0, failed: 0 };
  for (const file of files) {
    const result = migrateFile(file, migration, options);
    counts[result.status] += 1;
    result.warnings.forEach((warning) => console.error(`warning: ${warning}`));
    if (result.status === 'failed') {
      console.error(
        `error: couldn't migrate ${relative(cwd, file)}: ${result.error}`
      );
    }
    if (result.status !== 'changed') {
      continue;
    }
    if (values.write) {
      fs.writeFileSync(file, result.output);
    } else {
      process.stdout.write(
        linePatch(relative(cwd, file), result.source, result.output)
      );
    }
  }

  const verb = values.write ? 'changed' : 'to change';
  console.error(
    `\n${counts.changed} ${verb}, ${counts.unchanged} unchanged, ` +
      `${counts.skipped} skipped, ${counts.failed} failed.` +
      (values.write ? '' : ' Nothing was written. Pass --write to apply.')
  );
  return counts.failed ? 1 : 0;
}

function unknownNames(migration, options) {
  if (!options.only) {
    return [];
  }
  const known = migration.transform.selectRenames({ repo: options.repo });
  return options.only
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name && !known.has(name));
}

function migrateFile(file, migration, options) {
  const source = fs.readFileSync(file, 'utf8');
  const warnings = [];
  const api = {
    jscodeshift,
    j: jscodeshift,
    stats: () => {},
    report: (message) => warnings.push(message),
  };
  const input = { path: file, source };
  let output;
  try {
    output = MARKDOWN_FILE.test(file)
      ? migration.markdown(input, api, options, migration.transform)
      : migration.transform(input, api, options);
  } catch (error) {
    return { status: 'failed', error: error.message, warnings };
  }
  if (output === null || output === undefined) {
    return { status: 'skipped', warnings };
  }
  const status = output === source ? 'unchanged' : 'changed';
  return { status, source, output, warnings };
}

function collectFiles(target, repo) {
  const files = gitFiles(target) ?? walk(target);
  return files.filter((file) => isMigratable(file, repo));
}

// Inside a git work tree, ask git for the tracked and untracked files so
// git-ignored output, such as demo/.generated/, is left alone. A tracked file
// is source wherever it sits, such as src/locales/es/; only untracked files
// skip the output folders. Returns null outside a work tree, or when git isn't
// installed.
function gitFiles(target) {
  const isFile = fs.statSync(target).isFile();
  const dir = isFile ? path.dirname(target) : target;
  const list = (...flags) => {
    const result = spawnSync(
      'git',
      ['ls-files', '-z', ...flags, '--', isFile ? path.basename(target) : '.'],
      { cwd: dir, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }
    );
    return result.error || result.status !== 0
      ? null
      : result.stdout.split('\0').filter(Boolean);
  };
  const tracked = list('--cached');
  const untracked = list('--others', '--exclude-standard');
  if (!tracked || !untracked) {
    return null;
  }
  const isOutput = (file) =>
    file.split('/').some((segment) => SKIPPED_DIRECTORIES.has(segment));
  return [...new Set([...tracked, ...untracked.filter((f) => !isOutput(f))])]
    .sort()
    .map((file) => path.join(dir, file))
    .filter((file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile());
}

function walk(target) {
  if (fs.statSync(target).isFile()) {
    return [target];
  }
  return fs
    .readdirSync(target, { withFileTypes: true })
    .filter(
      (entry) => !(entry.isDirectory() && SKIPPED_DIRECTORIES.has(entry.name))
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => walk(path.join(target, entry.name)));
}

function isMigratable(file, repo) {
  const posix = file.replace(/\\/g, '/');
  if (repo && REPO_SKIPPED_PATHS.some((pattern) => pattern.test(posix))) {
    return false;
  }
  return CODE_FILE.test(file) || MARKDOWN_FILE.test(file);
}

function relative(cwd, file) {
  return path.relative(cwd, file).replace(/\\/g, '/');
}

function fail(message) {
  console.error(`${message}\n\n${USAGE}`);
  return 2;
}

// `npm run migrate --workspace=…` runs in this package's folder; INIT_CWD is
// where the developer typed the command.
const ownScript = process.env.npm_package_name === '@carbon/ai-chat-upgrade';
process.exitCode = main(
  process.argv.slice(2),
  (ownScript && process.env.INIT_CWD) || process.cwd()
);
