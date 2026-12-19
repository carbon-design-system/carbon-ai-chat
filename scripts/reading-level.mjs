/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * reading-level.mjs — score the reading level of Markdown docs.
 *
 * Gives one number everyone can reproduce, so "simpler" is measured, not
 * argued. Uses the `text-readability` package (a port of the widely used
 * Python `textstat`) to compute the Flesch-Kincaid grade level — the U.S.
 * school grade needed to read the text on a first pass.
 *
 * It scores the prose a reader actually sees. Before scoring, it strips
 * what a reader does not read as sentences: YAML frontmatter, fenced code
 * blocks, GFM tables, TypeDoc `{@link}` references, and Markdown syntax.
 *
 * Usage:
 *   node scripts/reading-level.mjs <file.md> [more.md ...]
 *   node scripts/reading-level.mjs <file.md> --max 9   # exit 1 if any file is above grade 9
 *
 * Run over the docs:
 *   node scripts/reading-level.mjs packages/ai-chat/docs/*.md
 */

import { score } from '../tools/reading-level-lib.mjs';

const args = process.argv.slice(2);
const maxIdx = args.indexOf('--max');
const max = maxIdx === -1 ? null : Number(args[maxIdx + 1]);
const files = args.filter(
  (a, i) => a !== '--max' && !(maxIdx !== -1 && i === maxIdx + 1)
);

if (files.length === 0) {
  console.error(
    'usage: node scripts/reading-level.mjs <file.md> [...] [--max <grade>]'
  );
  process.exit(2);
}

const rows = files.map(score);
const pad = (s, n) => String(s).padEnd(n);
console.log(
  pad('grade', 7) + pad('ease', 7) + pad('w/sent', 8) + pad('words', 7) + 'file'
);
for (const r of rows) {
  console.log(
    pad(r.grade.toFixed(1), 7) +
      pad(r.ease.toFixed(0), 7) +
      pad(r.perSentence.toFixed(1), 8) +
      pad(r.words, 7) +
      r.file
  );
}

if (max !== null) {
  const over = rows.filter((r) => r.grade > max);
  if (over.length) {
    console.error(
      `\n${over.length} file(s) above grade ${max}: ` +
        over.map((r) => `${r.file} (${r.grade.toFixed(1)})`).join(', ')
    );
    process.exit(1);
  }
  console.log(`\nAll ${rows.length} file(s) at or below grade ${max}.`);
}
