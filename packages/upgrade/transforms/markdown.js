/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

'use strict';

const FENCE_OPEN = /^\s*(`{3,}|~{3,})\s*([^\s`]*)/;
const HEADING = /^\s{0,3}#{1,6}\s+(.*)$/;
const CODE_SPAN = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g;
const FENCE_PARSERS = {
  ts: 'ts',
  typescript: 'ts',
  mts: 'ts',
  cts: 'ts',
  tsx: 'tsx',
  js: 'tsx',
  javascript: 'tsx',
  jsx: 'tsx',
  mjs: 'tsx',
  cjs: 'tsx',
};

/**
 * Runs a migration over a Markdown file.
 *
 * Host scope runs the transform on each JavaScript or TypeScript fence that
 * parses, so only names bound to an import change. If the transform skips one
 * fence as 2.0 code, the whole file is skipped. Repo scope renames whole
 * words in every fence and code span, and `{@link}` targets in the prose,
 * because our docs often name a type without importing it. In a migration
 * entry, repo scope leaves the 1.x side alone: `key`, `aliases`, prose code
 * spans, and every fence except the "After" ones.
 */
function transformMarkdown(file, api, options, transform) {
  const repo = Boolean(options.repo);
  const renames = transform.selectRenames(options);
  const entry = repo && isMigrationEntry(file);
  const lines = file.source.split('\n');
  const output = [];
  let index = 0;

  if (lines[0].trim() === '---') {
    const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
    if (end > 0) {
      const frontMatter = lines.slice(0, end + 1);
      output.push(
        ...(entry
          ? renameReplacements(frontMatter, renames, transform)
          : frontMatter)
      );
      index = end + 1;
    }
  }

  let heading = '';
  while (index < lines.length) {
    const line = lines[index];
    const open = FENCE_OPEN.exec(line);
    if (!open) {
      const match = HEADING.exec(line);
      heading = match ? match[1].trim() : heading;
      output.push(repo ? renameProse(line, renames, entry, transform) : line);
      index += 1;
      continue;
    }
    const close = findFenceClose(lines, index, open[1]);
    const body = lines.slice(index + 1, close).join('\n');
    const fence = { body, lang: open[2].toLowerCase(), line: index + 1 };
    const renamed = repo
      ? renameRepoFence(fence, renames, entry, heading, transform)
      : runHostFence(fence, file, api, options, transform);
    if (renamed === null) {
      return null;
    }
    output.push(line, ...(close > index + 1 ? renamed.split('\n') : []));
    if (close < lines.length) {
      output.push(lines[close]);
    }
    index = close + 1;
  }
  return output.join('\n');
}

function isMigrationEntry(file) {
  return (
    /(^|[\\/])docs[\\/]migration[\\/]/.test(file.path || '') &&
    /^---[\s\S]*?^items:/m.test(file.source)
  );
}

function findFenceClose(lines, openIndex, marker) {
  const close = new RegExp(`^\\s*${marker[0]}{${marker.length},}\\s*$`);
  const found = lines.findIndex((line, i) => i > openIndex && close.test(line));
  return found === -1 ? lines.length : found;
}

function runHostFence(fence, file, api, options, transform) {
  const parser = FENCE_PARSERS[fence.lang];
  if (!parser) {
    return fence.body;
  }
  try {
    return transform(
      { path: `${file.path}:${fence.line}`, source: fence.body },
      api,
      { ...options, parser }
    );
  } catch {
    return fence.body;
  }
}

function renameRepoFence(fence, renames, entry, heading, transform) {
  if (entry && !/^After\b/i.test(heading)) {
    return fence.body;
  }
  return transform.renameWords(fence.body, renames);
}

function renameProse(line, renames, entry, transform) {
  const linked = transform.renameLinkTargets(line, renames);
  if (entry) {
    return linked;
  }
  return linked.replace(
    CODE_SPAN,
    (span, ticks, code) => ticks + transform.renameWords(code, renames) + ticks
  );
}

/**
 * Renames the values of each item's `replacement` field, written inline or
 * as a list, and nothing else in the front matter.
 */
function renameReplacements(lines, renames, transform) {
  let fieldIndent = -1;
  return lines.map((line) => {
    const indent = line.search(/\S/);
    const field = /^(\s*(?:-\s+)?)replacement:(.*)$/.exec(line);
    if (field) {
      fieldIndent = field[1].length;
      return `${field[1]}replacement:${transform.renameWords(field[2], renames)}`;
    }
    if (fieldIndent >= 0 && indent > fieldIndent) {
      return transform.renameWords(line, renames);
    }
    fieldIndent = -1;
    return line;
  });
}

module.exports = transformMarkdown;
