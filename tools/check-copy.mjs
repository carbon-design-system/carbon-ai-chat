#!/usr/bin/env node
/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Warns on copy-rule slips (references/tone.md, references/copy/) in the lines
// a branch adds, as GitHub annotations. Exits 0 whatever it finds, so existing
// copy can be fixed first; --strict exits 1 on any warning.
//
//   node tools/check-copy.mjs --base <ref> [--strict]

import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';
import { pathToFileURL } from 'node:url';

import { scoreText } from './reading-level-lib.mjs';

export const MAX_GRADE = 10;

const SKIP = [
  'references/copy/**',
  'references/tone.md',
  '.claude/skills/**',
  '.agents/skills/**',
  '.bob/skills/carbon-builder/**',
  '**/CHANGELOG.md',
  'packages/ai-chat/docs/api/**',
  '.github/*-drafts/**',
  '**/node_modules/**',
  '**/dist/**',
  'packages/*/es/**',
  '**/es-custom/**',
  '**/storybook-static/**',
  '**/storybook-react-static/**',
];
const GRADED = [
  'packages/ai-chat/docs/**/*.md',
  'docs/adr/*.md',
  '**/README.md',
  'README.md',
];
const FILLER = [
  'in order to',
  'is able to',
  'has the ability to',
  'due to the fact that',
  'please note that',
  'utilize',
  'make use of',
  'in the event that',
  'a number of',
  'serves as',
  'acts as',
  'leverage',
  'it is important to note',
  'as you can see',
  'basically',
  'simply',
];
const FILLER_RE = new RegExp(`\\b(${FILLER.join('|')})\\b`, 'i');
const DASH_RE = /—|–| -- /;
const EMOJI_RE = /\p{Extended_Pictographic}/u;
const PRONOUN_RE = /\b(we|We|our|Our|I)\b(?![/'’])/;

const matches = (file, globs) =>
  globs.some((glob) => posix.matchesGlob(file, glob));

export function kindOf(file) {
  if (matches(file, SKIP)) {
    return null;
  }
  if (/\.mdx?$/.test(file)) {
    return 'markdown';
  }
  if (file === 'packages/ai-chat/src/chat/languages/en.json') {
    return 'strings';
  }
  if (/^packages\/[^/]+\/src\/.*\.tsx?$/.test(file)) {
    return 'comments';
  }
  return null;
}

// Added lines per file, numbered as in the new version.
export function parseDiff(diff) {
  const files = new Map();
  let file = null;
  let line = 0;
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('+++ ')) {
      // git appends a tab to a path with spaces.
      file = raw === '+++ /dev/null' ? null : raw.slice(6).replace(/\t$/, '');
      if (file && !files.has(file)) {
        files.set(file, []);
      }
    } else if (raw.startsWith('@@')) {
      line = Number(/\+(\d+)/.exec(raw)[1]);
    } else if (file && raw.startsWith('+')) {
      files.get(file).push({ line, text: raw.slice(1) });
      line++;
    }
  }
  return files;
}

// Line numbers (1-based) inside code fences or frontmatter.
export function codeLines(content) {
  const inside = new Set();
  let fence = null;
  const lines = content.split('\n');
  let start = 0;
  if (lines[0] === '---') {
    const end = lines.indexOf('---', 1);
    if (end > 0) {
      for (let i = 0; i <= end; i++) {
        inside.add(i + 1);
      }
      start = end + 1;
    }
  }
  for (let i = start; i < lines.length; i++) {
    const marker = /^\s*(```+|~~~+)/.exec(lines[i]);
    if (fence) {
      inside.add(i + 1);
      if (
        marker &&
        marker[1][0] === fence[0] &&
        marker[1].length >= fence.length
      ) {
        fence = null;
      }
    } else if (marker) {
      fence = marker[1];
      inside.add(i + 1);
    }
  }
  return inside;
}

const stripCode = (text) =>
  text
    .replace(/`[^`]*`/g, '')
    .replace(/\{@link[^}]*\}/g, '')
    .replace(/\]\([^)]*\)/g, ']')
    .replace(/<[^>]+>/g, '')
    .replace(/\bhttps?:\/\/\S+/g, '');
const stripQuotes = (text) => text.replace(/"[^"]*"|“[^”]*”/g, '');

export function lineWarnings(kind, text) {
  let prose;
  if (kind === 'strings') {
    const value = /^\s*"[^"]*"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(text);
    if (!value) {
      return [];
    }
    prose = value[1].replace(/\d\s*–\s*\d/g, '');
    return DASH_RE.test(prose) ? ['dash'] : [];
  }
  if (kind === 'comments') {
    const comment = /^\s*(?:\/\/+|\/\*+|\*(?!\/))(.*)$/.exec(text);
    // ESLint's own `-- reason` syntax isn't prose.
    if (!comment || /eslint-(?:disable|enable)/.test(comment[1])) {
      return [];
    }
    prose = stripCode(comment[1]);
  } else {
    prose = stripCode(text);
  }
  const found = [];
  if (DASH_RE.test(prose)) {
    found.push('dash');
  }
  if (EMOJI_RE.test(prose)) {
    found.push('emoji');
  }
  if (FILLER_RE.test(prose)) {
    found.push(`filler "${FILLER_RE.exec(prose)[1].toLowerCase()}"`);
  }
  if (kind === 'markdown' && PRONOUN_RE.test(stripQuotes(prose))) {
    found.push(`pronoun "${PRONOUN_RE.exec(stripQuotes(prose))[1]}"`);
  }
  return found;
}

export const escapeData = (value) =>
  String(value)
    .replace(/%/g, '%25')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A');
export const escapeProperty = (value) =>
  escapeData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');

export function annotation({ file, line, rule, text }) {
  const shown = text.trim().slice(0, 120);
  return `::warning file=${escapeProperty(file)},line=${line}::${escapeData(`${rule}: ${shown}`)}`;
}

export function run({ cwd = process.cwd(), base }) {
  const git = (args) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
  const diff = git([
    '-c',
    'core.quotePath=false',
    'diff',
    '--src-prefix=a/',
    '--dst-prefix=b/',
    '-U0',
    '--no-color',
    '--no-renames',
    '--diff-filter=AM',
    `${base}...HEAD`,
  ]);
  const warnings = [];
  for (const [file, added] of parseDiff(diff)) {
    const kind = kindOf(file);
    if (!kind || !added.length) {
      continue;
    }
    let content;
    try {
      content = git(['show', `HEAD:${file}`]);
    } catch {
      // A path this parser misread: skip it rather than fail a warnings-only step.
      continue;
    }
    const code = kind === 'markdown' ? codeLines(content) : new Set();
    for (const { line, text } of added) {
      if (code.has(line)) {
        continue;
      }
      for (const rule of lineWarnings(kind, text)) {
        warnings.push({ file, line, rule, text });
      }
    }
    if (kind === 'markdown' && file.endsWith('.md') && matches(file, GRADED)) {
      const { grade } = scoreText(content);
      if (grade > MAX_GRADE) {
        warnings.push({
          file,
          line: 1,
          rule: `reading grade ${grade.toFixed(1)} is over ${MAX_GRADE}`,
          text: 'run npm run reading-level and revise (references/copy/README.md)',
        });
      }
    }
  }
  return warnings;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const baseIndex = args.indexOf('--base');
  const base = baseIndex >= 0 ? args[baseIndex + 1] : 'origin/next';
  const warnings = run({ base });
  for (const warning of warnings) {
    console.log(annotation(warning));
  }
  console.log(`check:copy: ${warnings.length} warning(s) in added lines.`);
  process.exit(args.includes('--strict') && warnings.length ? 1 : 0);
}
