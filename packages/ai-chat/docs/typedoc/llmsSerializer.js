/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Pure serializers behind llmsPlugin.js: an `llms.txt` index (llmstxt.org
 * v2.1) plus a Markdown copy of every guide and top-level API page, each
 * written beside its HTML page as `<page>.html.md`. Every link is relative,
 * so one build works in each tree the CDN syncs it to (`tag/latest`,
 * `tag/next`, `version/vX`).
 */

import { posix } from 'node:path';

import { serializeMarkdown } from './apiIndexMarkdown.js';

/**
 * A guide, flattened from a TypeDoc `DocumentReflection` by the plugin.
 *
 * @typedef {object} Guide
 * @property {string} title
 * @property {string} url Output-relative page URL ("documents/Overview.html").
 * @property {GuidePart[]} parts The document's display parts.
 * @property {Guide[]} children
 */

/**
 * A TypeDoc `CommentDisplayPart` plus the URL its link resolved to: an
 * output-relative page URL (anchor allowed), an absolute URL, or undefined
 * when TypeDoc could not resolve it.
 *
 * @typedef {{ kind: string, text: string, tag?: string, href?: string }} GuidePart
 */

/**
 * @typedef {object} LlmsMeta
 * @property {string} version Package version, from package.json.
 * @property {string[]} categoryOrder TypeDoc's `categoryOrder` option.
 */

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;
const LINK_TAGS = new Set(['@link', '@linkcode', '@linkplain']);

function splitAnchor(url) {
  const at = url.indexOf('#');
  return at === -1 ? [url, ''] : [url.slice(0, at), url.slice(at + 1)];
}

/** `interfaces/Type_reference.Foo.html#bar` → `interfaces/Type_reference.Foo.html.md`. */
function mdPath(url) {
  return `${splitAnchor(url)[0]}.md`;
}

// Some guide titles put parentheses in the file name. Encoded, a link
// survives parsers that end the destination at the first `)`.
const ENCODED = { '(': '%28', ')': '%29', ' ': '%20' };
function encode(path) {
  return path.replace(/[() ]/g, (c) => ENCODED[c]);
}

/**
 * Relative href from the page at `fromUrl` to `toUrl`, pointing at the
 * target's `.md` copy when `mdPages` has one and at the target itself
 * otherwise. The anchor moves after the `.md` suffix.
 */
function relativeHref(fromUrl, toUrl, mdPages) {
  const [page, anchor] = splitAnchor(toUrl);
  const target = mdPages.has(`${page}.md`) ? `${page}.md` : page;
  let rel = posix.relative(posix.dirname(splitAnchor(fromUrl)[0]), target);
  if (!rel.startsWith('.')) {
    rel = `./${rel}`;
  }
  return encode(anchor ? `${rel}#${anchor}` : rel);
}

/**
 * serializeMarkdown options that place each API page beside its HTML page,
 * with relative Related links and References.
 *
 * @param {import("./apiIndexCore.js").ApiRecord[]} records
 * @param {Set<string>} mdPages Every `.md` path the build writes.
 */
export function llmsMarkdownOptions(records, mdPages) {
  const byKey = new Map(records.map((r) => [r.key, r]));
  return {
    outputPath: (r) => mdPath(r.url),
    linkFor: (from, key) => {
      const target = byKey.get(key);
      return target ? relativeHref(from.url, target.url, mdPages) : null;
    },
    referenceFor: (r) => {
      const [page, anchor] = splitAnchor(r.url);
      const href = `./${encode(posix.basename(page))}`;
      return anchor ? `${href}#${anchor}` : href;
    },
  };
}

function guideHref(part, fromUrl, mdPages) {
  if (!part.href) {
    return undefined;
  }
  return EXTERNAL.test(part.href)
    ? part.href
    : relativeHref(fromUrl, part.href, mdPages);
}

function renderPart(part, fromUrl, mdPages) {
  if (part.kind === 'inline-tag') {
    if (!LINK_TAGS.has(part.tag)) {
      return part.text;
    }
    const label = part.text.trim();
    const text = part.tag === '@linkcode' ? `\`${label}\`` : label;
    const href = guideHref(part, fromUrl, mdPages);
    return href ? `[${text}](${href})` : text;
  }
  if (part.kind === 'relative-link') {
    // Unresolved paths (`../../demo/index.html`) stay as written: the `.md`
    // sits beside the `.html`, so they resolve the same way.
    return guideHref(part, fromUrl, mdPages) ?? part.text;
  }
  return part.text;
}

/**
 * Markdown copy of one guide. TypeDoc has already stripped the front matter
 * and resolved each `{@link}` and relative link.
 *
 * @param {Guide} guide
 * @param {Set<string>} mdPages
 */
export function serializeGuide(guide, mdPages) {
  const body = guide.parts
    .map((part) => renderPart(part, guide.url, mdPages))
    .join('')
    .replace(/\r\n/g, '\n')
    .trim();
  const heading = /^# /.test(body) ? '' : `# ${guide.title}\n\n`;
  return `${heading}${body}\n`;
}

function firstSentence(text) {
  const paragraph = text
    .split(/\n\s*\n/)[0]
    .replace(/\s+/g, ' ')
    .trim();
  const end = paragraph.search(/\.(\s|$)/);
  return end === -1 ? paragraph : paragraph.slice(0, end + 1);
}

function listGuides(guides, depth, lines) {
  for (const guide of guides) {
    lines.push(
      `${'  '.repeat(depth)}- [${guide.title}](${encode(mdPath(guide.url))})`
    );
    listGuides(guide.children, depth + 1, lines);
  }
}

/** Categories in `categoryOrder`; unlisted ones sort into the `*` slot. */
function orderCategories(names, categoryOrder) {
  const listed = categoryOrder.filter((c) => c !== '*');
  const rest = names.filter((c) => !listed.includes(c) && c !== '*').sort();
  const order = [];
  for (const c of categoryOrder.includes('*')
    ? categoryOrder
    : [...categoryOrder, '*']) {
    if (c === '*') {
      order.push(...rest, '*');
    } else {
      order.push(c);
    }
  }
  return order.filter((c) => names.includes(c));
}

/**
 * The `llms.txt` index: guides in navigation order, then one section per
 * API category in `categoryOrder`.
 *
 * @param {import("./apiIndexCore.js").ApiRecord[]} records
 * @param {Guide[]} guides
 * @param {LlmsMeta} meta
 */
export function serializeLlmsTxt(records, guides, meta) {
  const lines = [
    '# @carbon/ai-chat',
    '',
    '> Carbon AI Chat is a backend-agnostic chat UI for AI flows, built as React and web components. This index links a Markdown copy of every guide and API reference page on this docs site.',
    '',
    `Version ${meta.version}. Each \`.md\` link sits beside the HTML page of the same name.`,
    '',
    '## Guides',
    '',
  ];
  listGuides(guides, 0, lines);

  const tops = records.filter((r) => r.parent === null);
  const byCategory = new Map();
  for (const r of tops) {
    byCategory.set(r.category, [...(byCategory.get(r.category) ?? []), r]);
  }
  for (const category of orderCategories(
    [...byCategory.keys()],
    meta.categoryOrder
  )) {
    lines.push('', `## API: ${category === '*' ? 'Other' : category}`, '');
    for (const r of byCategory.get(category)) {
      const note = firstSentence(r.summary);
      const link = `- [${r.name}](${encode(mdPath(r.url))})`;
      lines.push(note ? `${link}: ${note}` : link);
    }
  }
  return `${lines.join('\n')}\n`;
}

function flatten(guides) {
  return guides.flatMap((g) => [g, ...flatten(g.children)]);
}

/**
 * Every `.md` path the build writes besides `llms.txt`: one per guide and one
 * per top-level API page. The plugin's alternate links read the same set.
 *
 * @param {import("./apiIndexCore.js").ApiRecord[]} records
 * @param {Guide[]} guides
 * @returns {Set<string>}
 */
export function markdownPages(records, guides) {
  return new Set([
    ...flatten(guides).map((g) => mdPath(g.url)),
    ...records.filter((r) => r.parent === null).map((r) => mdPath(r.url)),
  ]);
}

/**
 * The `href` an HTML page uses to link its `.md` copy. Relative to the page,
 * so it works in every synced tree.
 *
 * @param {string} pageUrl Output-relative page URL ("documents/Overview.html").
 */
export function alternateHref(pageUrl) {
  return `./${encode(posix.basename(mdPath(pageUrl)))}`;
}

/**
 * Every file the plugin writes, keyed by output-relative path.
 *
 * @param {import("./apiIndexCore.js").ApiRecord[]} records
 * @param {Guide[]} guides
 * @param {LlmsMeta} meta
 * @returns {Record<string, string>}
 */
export function serializeLlmsFiles(records, guides, meta) {
  const allGuides = flatten(guides);
  const mdPages = markdownPages(records, guides);
  const files = {
    'llms.txt': serializeLlmsTxt(records, guides, meta),
    ...serializeMarkdown(records, meta, llmsMarkdownOptions(records, mdPages)),
  };
  for (const guide of allGuides) {
    files[mdPath(guide.url)] = serializeGuide(guide, mdPages);
  }
  return files;
}

function stripCode(markdown) {
  return markdown
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '')
    .replace(/`[^`\n]*`/g, '');
}

const LINK = /\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+"[^"]*")?\)/g;

/**
 * Relative Markdown links in `files` that point at nothing. `exists` answers
 * for paths outside `files`, such as the HTML pages. Links that climb out of
 * the output stay as their author wrote them and aren't checked here.
 *
 * @param {Record<string, string>} files
 * @param {(path: string) => boolean} exists
 * @returns {{ file: string, href: string }[]}
 */
export function findBrokenLinks(files, exists) {
  const broken = [];
  for (const [file, content] of Object.entries(files)) {
    for (const [, href] of stripCode(content).matchAll(LINK)) {
      if (EXTERNAL.test(href)) {
        continue;
      }
      const page = splitAnchor(href)[0].split('?')[0];
      let decoded;
      try {
        decoded = decodeURIComponent(page);
      } catch {
        decoded = page;
      }
      const target = posix.normalize(posix.join(posix.dirname(file), decoded));
      if (target.startsWith('../')) {
        continue;
      }
      if (!Object.hasOwn(files, target) && !exists(target)) {
        broken.push({ file, href });
      }
    }
  }
  return broken;
}
