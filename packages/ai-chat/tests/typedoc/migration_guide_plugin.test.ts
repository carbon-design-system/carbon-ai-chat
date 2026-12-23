/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Runs the migration guide's TypeDoc plugin (docs/typedoc/migrationGuidePlugin.js)
 * on entry files in a temporary folder. TypeDoc is real here: its parser
 * decides which front matter an author can write.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { Application } from 'typedoc';

import { load } from '../../docs/typedoc/migrationGuidePlugin.js';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'migration-guide-'));
  write('index.ts', 'export const ready = true;\n');
  write(
    'tsconfig.json',
    JSON.stringify({ compilerOptions: { types: [] }, files: ['index.ts'] })
  );
  write(
    'docs/Migration-2.0.0.md',
    '---\ntitle: Guide\nchildren:\n  - ./Migration-2.0.0-events.md\n---\n\n## Overview\n'
  );
  write(
    'docs/Migration-2.0.0-events.md',
    '---\ntitle: Events\n---\n\nIntro.\n'
  );
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, text: string) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

const writeEntry = (text: string, name = 'entry.md') =>
  write(`docs/migration/2.0.0/events/${name}`, text);

/** Front matter for one entry whose item takes the given extra lines. */
const frontMatter = (summary: string, itemLines = '') =>
  `---\ntitle: A change\nsummary: ${summary}\nissues: [1]\nitems:\n  - key: old:event\n    kind: event\n    change: removed\n    detection: silent\n${itemLines}---\n`;

async function start() {
  const app = await Application.bootstrap({
    entryPoints: [join(root, 'index.ts')],
    tsconfig: join(root, 'tsconfig.json'),
    projectDocuments: [join(root, 'docs/Migration-2.0.0.md')],
    readme: 'none',
    logLevel: 'None',
  });
  const errors: string[] = [];
  const logError = app.logger.error.bind(app.logger);
  app.logger.error = (message, ...args: any[]) => {
    errors.push(String(message));
    return (logError as any)(message, ...args);
  };
  load(app);
  /** Converts the folder, and returns the pages' text and the errors logged. */
  const convert = async () => {
    errors.length = 0;
    const project = await app.convert();
    const hub = project?.documents?.[0];
    const text = (page: typeof hub) =>
      (page?.content ?? []).map((part) => part.text).join('');
    return {
      errors: [...errors],
      hub: text(hub),
      topic: text(hub?.children?.[0]),
    };
  };
  return { convert };
}

it('reads a replacement written as { key, kind }, and a summary with braces', async () => {
  writeEntry(
    `${frontMatter(
      "'Pass { size } to it.'",
      '    replacement: [{ key: launcher.isOn, kind: config }]\n'
    )}\n### What to do\n\nMove it.\n`
  );
  const { errors, hub, topic } = await (await start()).convert();
  expect(errors).toEqual([]);
  expect(hub).toContain('| `old:event` | event | Removed | `launcher.isOn` |');
  expect(topic).toContain('Pass { size } to it.');
  expect(topic).toContain('### What to do\n\nMove it.');
});

it('reads an entry with no body, and one with Windows line endings', async () => {
  writeEntry(frontMatter('Move it.').replaceAll('\n', '\r\n'));
  const { errors, topic } = await (await start()).convert();
  expect(errors).toEqual([]);
  expect(topic).toContain('## A change');
});

it('says a code span is not allowed in a summary', async () => {
  writeEntry(`${frontMatter("'Call `x`.'")}\nText.\n`);
  const { errors } = await (await start()).convert();
  expect(errors).toEqual([expect.stringContaining('entry.md: summary ')]);
});

it('reports a file that is not an entry', async () => {
  writeEntry('stray', 'notes.txt');
  const { errors } = await (await start()).convert();
  expect(errors).toEqual([expect.stringContaining('notes.txt: only Markdown')]);
});

it('renders the guide on the conversion after a broken entry is fixed', async () => {
  writeEntry('No front matter.\n');
  const { convert } = await start();
  const broken = await convert();
  expect(broken.errors).toEqual([
    expect.stringContaining('entry.md: front matter '),
  ]);
  expect(broken.topic).not.toContain('## A change');

  writeEntry(frontMatter('Move it.'));
  const fixed = await convert();
  expect(fixed.errors).toEqual([]);
  expect(fixed.topic).toContain('## A change');
});
