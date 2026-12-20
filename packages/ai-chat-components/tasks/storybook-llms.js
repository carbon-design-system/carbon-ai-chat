/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createProcessor } from '@mdx-js/mdx';
import remarkGfm from 'remark-gfm';
import remarkStringify from 'remark-stringify';
import { readDocsInputs } from './manifest-docs-inputs.js';
import { mdxTables } from './manifest-react-docs-mdx.js';
import {
  docsTableContext,
  matchesDocsFilter,
  visibleArgTypeRows,
} from './manifest-react-docs-coverage.js';
import { sourceValues } from './manifest-react-docs-values.js';
import { readWrappers } from './manifest-wrappers.js';
import { reactEventRegistry } from './manifest-react-docs-registry.js';

// Writes llms.txt and a Markdown copy of every docs page into a built
// Storybook. Docs pages are SPA routes (`?path=/docs/<id>`) that a fetch
// without JS can't read, so each copy lives at `docs/<id>.md` instead.

export const FLAVORS = {
  wc: {
    config: '.storybook',
    output: 'storybook-static',
    label: 'web components',
    summary: 'web components',
  },
  react: {
    config: '.storybook-react',
    output: 'storybook-react-static',
    label: 'React',
    summary: 'React wrappers of the web components',
  },
};

// The MDX parser, with remark-stringify as its compiler, so MDX nodes left in
// a tree still print. Tables aren't padded to align their pipes: the padding
// adds bytes and no meaning.
const processor = createProcessor({
  remarkPlugins: [[remarkGfm, { tablePipeAlign: false }]],
})().use(remarkStringify, { bullet: '-', rule: '-' });

const text = (value) => ({ type: 'text', value });
const code = (value) => ({ type: 'inlineCode', value });
const strong = (value) => ({
  type: 'paragraph',
  children: [{ type: 'strong', children: [text(value)] }],
});
const oneLine = (value) => (value ?? '').replace(/\s+/g, ' ').trim();

function table(head, rows) {
  const row = (cells) => ({
    type: 'tableRow',
    children: cells.map((cell) => ({
      type: 'tableCell',
      children: [cell ?? []].flat(),
    })),
  });
  return {
    type: 'table',
    align: head.map(() => null),
    children: [row(head.map(text)), ...rows.map(row)],
  };
}

// Columns with no value in any row (React rows often lack Type and
// Default) drop out.
function section(label, head, rows) {
  if (!rows.length) {
    return [];
  }
  const keep = head.map((_, i) => i === 0 || rows.some((row) => row[i]));
  const only = (cells) => cells.filter((_, i) => keep[i]);
  return [strong(label), table(only(head), rows.map(only))];
}

const typeCell = (value) => (oneLine(value) ? code(oneLine(value)) : null);
// Descriptions are Markdown; one that doesn't parse as a single paragraph
// (MDX rejects a bare `{` or `<`) goes in as plain text.
function textCell(value) {
  const line = oneLine(value);
  if (!line) {
    return null;
  }
  try {
    const [node, ...rest] = processor.parse(line).children;
    if (node?.type === 'paragraph' && !rest.length) {
      return node.children;
    }
  } catch {
    // Fall through to plain text.
  }
  return text(line);
}

/** API tables for one custom element, from its manifest declaration. */
export function elementTables(declaration, filters = {}) {
  const shown = (name) =>
    (!filters.include || matchesDocsFilter(filters.include, name)) &&
    !matchesDocsFilter(filters.exclude, name);
  const pick = (items) => (items ?? []).filter((item) => shown(item.name));
  const tag = declaration.tagName;
  const properties = pick(declaration.members).filter(
    (m) =>
      m.kind === 'field' && !m.static && (m.privacy ?? 'public') === 'public'
  );
  const nameDescType = ['Name', 'Description', 'Type', 'Default'];
  return [
    ...section(
      `${tag} attributes`,
      nameDescType,
      pick(declaration.attributes).map((a) => [
        code(a.name),
        textCell(a.description),
        typeCell(a.type?.text),
        typeCell(a.default),
      ])
    ),
    ...section(
      `${tag} properties`,
      nameDescType,
      properties.map((p) => [
        code(p.name),
        textCell(p.description),
        typeCell(p.type?.text),
        typeCell(p.default),
      ])
    ),
    ...section(
      `${tag} slots`,
      ['Name', 'Description'],
      pick(declaration.slots).map((s) => [
        s.name ? code(s.name) : text('(default)'),
        textCell(s.description),
      ])
    ),
    ...section(
      `${tag} events`,
      ['Name', 'Description', 'Type'],
      pick(declaration.events).map((e) => [
        code(e.name),
        textCell(e.description),
        typeCell(e.type?.text),
      ])
    ),
    ...section(
      `${tag} CSS parts`,
      ['Name', 'Description'],
      pick(declaration.cssParts).map((p) => [
        code(p.name),
        textCell(p.description),
      ])
    ),
    ...section(
      `${tag} CSS custom properties`,
      ['Name', 'Description', 'Default'],
      pick(declaration.cssProperties).map((p) => [
        code(p.name),
        textCell(p.description),
        typeCell(p.default),
      ])
    ),
  ];
}

/** The rows a story's ArgTypes block shows, grouped by table category. */
function argTypeTables(rows) {
  const groups = new Map();
  for (const [name, row] of rows) {
    const category = row.table?.category ?? 'Props';
    groups.set(category, [...(groups.get(category) ?? []), [name, row]]);
  }
  return [...groups].flatMap(([category, entries]) =>
    section(
      category,
      ['Name', 'Description', 'Type', 'Default'],
      entries.map(([name, row]) => [
        code(name),
        textCell(row.description),
        typeCell(row.table?.type?.summary),
        typeCell(row.table?.defaultValue?.summary),
      ])
    )
  );
}

// Same text as cdnJs() and cdnCss() in src/globals/internal/storybook-cdn.ts,
// which Node can't import (TypeScript with a bare JSON import).
function cdnJs(components, version) {
  const scripts = components
    .map(
      (c) =>
        `<script type="module" src="https://chat.carbondesignsystem.com/components/version/v${version}/${c}.min.js"></script>`
    )
    .join('\n');
  return `## JS (via CDN)\n\n> NOTE: Only one version of artifacts should be used. Mixing versions will cause rendering issues.\n\n\`\`\`html\n${scripts}\n\`\`\`\n`;
}

function cdnCss() {
  return `### Carbon CDN style helpers (optional)\n\nThere are optional CDN artifacts available that can assist with global Carbon styles in lieu of including into your specific application bundle.\n\n[Click here to learn more](https://github.com/carbon-design-system/carbon-for-ibm-dotcom/blob/main/packages/web-components/docs/carbon-cdn-style-helpers.md)\n`;
}

function evaluate(node, version, where) {
  switch (node?.type) {
    case 'Literal':
      return node.value;
    case 'ArrayExpression':
      return node.elements.map((e) => evaluate(e, version, where));
    case 'TemplateLiteral':
      return node.quasis
        .map(
          (q, i) =>
            q.value.cooked +
            (i < node.expressions.length
              ? evaluate(node.expressions[i], version, where)
              : '')
        )
        .join('');
    case 'CallExpression':
      if (node.callee.name === 'cdnJs') {
        return cdnJs(evaluate(node.arguments[0], version, where), version);
      }
      if (node.callee.name === 'cdnCss') {
        return cdnCss();
      }
  }
  throw new Error(`${where}: Can't render this MDX expression as text.`);
}

/** An expression's text, or undefined for a comment. */
function expressionText(node, version, where) {
  const body = node.data?.estree?.body ?? [];
  if (!body.length) {
    return undefined;
  }
  return String(evaluate(body[0].expression, version, where));
}

const escapeHtml = (value) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Raw HTML for a lowercase JSX element; expression attributes drop. */
function html(node, version, where) {
  const inline = (child) => {
    switch (child.type) {
      case 'text':
        return escapeHtml(child.value.replace(/\s+/g, ' '));
      case 'inlineCode':
        return `<code>${escapeHtml(child.value)}</code>`;
      case 'paragraph':
        return child.children.map(inline).join('');
      case 'mdxFlowExpression':
      case 'mdxTextExpression':
        return escapeHtml(expressionText(child, version, where) ?? '');
      case 'mdxJsxFlowElement':
      case 'mdxJsxTextElement':
        return html(child, version, where);
      default:
        throw new Error(
          `${where}: Can't render ${child.type} inside <${node.name}>.`
        );
    }
  };
  const attrs = node.attributes
    .filter((a) => a.type === 'mdxJsxAttribute' && typeof a.value === 'string')
    .map((a) => ` ${a.name}="${escapeHtml(a.value)}"`)
    .join('');
  return `<${node.name}${attrs}>${node.children.map(inline).join('')}</${node.name}>`;
}

const DOCS_LINK = /^(?:\.?\/?\?path=)?\/docs\/([^#?]+)(#.*)?$/;

/**
 * Markdown for one docs page. `tablesAt(line)` returns the mdast nodes that
 * replace the `<ArgTypes>` block starting on that line.
 */
export function mdxToMarkdown(source, { filename, version, tablesAt }) {
  const convert = (node) => {
    const where = `${filename}:${node.position?.start.line}`;
    switch (node.type) {
      case 'mdxjsEsm':
        return [];
      case 'mdxFlowExpression':
      case 'mdxTextExpression': {
        const value = expressionText(node, version, where);
        return value === undefined ? [] : [text(value)];
      }
      case 'mdxJsxFlowElement':
      case 'mdxJsxTextElement':
        if (node.name === 'Meta' || node.name === 'Canvas') {
          return [];
        }
        if (node.name === 'ArgTypes') {
          return tablesAt(node.position.start.line);
        }
        if (node.name === 'Markdown') {
          const markdown = node.children
            .map((c) =>
              c.type === 'text'
                ? c.value
                : (expressionText(c, version, where) ?? '')
            )
            .join('');
          return processor.parse(markdown).children.flatMap(convert);
        }
        if (/^[a-z]/.test(node.name ?? '')) {
          return [{ type: 'html', value: html(node, version, where) }];
        }
        throw new Error(`${where}: Can't convert <${node.name}> to Markdown.`);
      case 'link': {
        const match = DOCS_LINK.exec(node.url);
        const url = match ? `./${match[1]}.md${match[2] ?? ''}` : node.url;
        return [{ ...node, url, children: node.children.flatMap(convert) }];
      }
      default:
        return [
          node.children
            ? { ...node, children: node.children.flatMap(convert) }
            : node,
        ];
    }
  };
  const tree = processor.parse(source);
  return processor.stringify({
    ...tree,
    children: tree.children.flatMap(convert),
  });
}

/** The llms.txt index for one Storybook. */
function llmsTxt(entries, { label, summary, version }) {
  const lines = [
    `# @carbon/ai-chat-components (${label})`,
    '',
    `> Storybook docs for the Carbon AI Chat ${summary}. This index links a Markdown copy of every docs page, with each component's API tables.`,
    '',
    `Version ${version}. Storybook serves each page at \`?path=/docs/<id>\`; its Markdown copy is \`docs/<id>.md\`.`,
  ];
  const groups = new Map();
  for (const entry of entries) {
    const [head, ...rest] = entry.title.split('/');
    const named = entry.name && !['Overview', 'Docs'].includes(entry.name);
    const title = [...rest, ...(named ? [entry.name] : [])].join(' / ') || head;
    groups.set(head, [
      ...(groups.get(head) ?? []),
      `- [${title}](docs/${entry.id}.md): page at ?path=/docs/${entry.id}`,
    ]);
  }
  for (const [head, items] of groups) {
    lines.push('', `## ${head}`, '', ...items);
  }
  return `${lines.join('\n')}\n`;
}

const LINK = /\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+"[^"]*")?\)/g;

/** Relative Markdown links outside code that point at nothing. */
export function brokenLinks(files, exists) {
  const broken = [];
  for (const [file, content] of Object.entries(files)) {
    const prose = content
      .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '')
      .replace(/`[^`\n]*`/g, '');
    for (const [, href] of prose.matchAll(LINK)) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) {
        continue;
      }
      const target = path.posix.normalize(
        path.posix.join(path.posix.dirname(file), href.split(/[#?]/)[0])
      );
      if (!Object.hasOwn(files, target) && !exists(target)) {
        broken.push({ file, href });
      }
    }
  }
  return broken;
}

/** Tables for every ArgTypes block in one MDX file, keyed by start line. */
function pageTables(inputs, filename, source) {
  const { model, values, preview, tags, flavor } = inputs;
  const byLine = new Map();
  for (const block of mdxTables(source, filename, model)) {
    let nodes;
    const context = block.tagName
      ? undefined
      : docsTableContext(model, values, block, preview);
    const declaration =
      flavor === 'wc' && tags.get(block.tagName ?? context?.meta.component);
    if (declaration) {
      const filters = context?.filters ?? {
        ...preview?.parameters?.docs?.argTypes,
        ...(block.include !== undefined && { include: block.include }),
        ...(block.exclude !== undefined && { exclude: block.exclude }),
      };
      nodes = elementTables(declaration, filters);
    } else {
      nodes = argTypeTables(
        visibleArgTypeRows(context ?? { filters: {}, argTypes: {} })
      );
    }
    byLine.set(block.line, nodes);
  }
  return (line) => byLine.get(line) ?? [];
}

/**
 * Every file for one Storybook's llms output, keyed by output-relative path.
 * `inputs` carries what readDocsInputs returns plus the manifest.
 */
export function storybookFiles(inputs, index, { root, flavor, version }) {
  const registry =
    flavor === 'react'
      ? reactEventRegistry(
          readWrappers(inputs.model),
          inputs.manifest,
          inputs.model
        )
      : [];
  const tags = new Map(
    inputs.manifest.modules
      .flatMap((m) => m.declarations ?? [])
      .filter((d) => d.tagName)
      .map((d) => [d.tagName, d])
  );
  const context = {
    ...inputs,
    values: sourceValues(inputs.model, registry),
    tags,
    flavor,
  };
  const entries = Object.values(index.entries).filter((e) => e.type === 'docs');
  const files = {
    'llms.txt': llmsTxt(entries, { ...FLAVORS[flavor], version }),
  };
  for (const entry of entries) {
    const filename = path.join(root, entry.importPath);
    const source = inputs.documents[filename] ?? readFileSync(filename, 'utf8');
    files[`docs/${entry.id}.md`] = mdxToMarkdown(source, {
      filename: entry.importPath,
      version,
      tablesAt: pageTables(context, filename, source),
    });
  }
  return files;
}

/** Writes llms.txt and docs/*.md into `outDir`; returns the broken links. */
export async function writeStorybookLlms({ root, outDir, flavor }) {
  const inputs = await readDocsInputs(root, FLAVORS[flavor].config);
  inputs.manifest = JSON.parse(
    readFileSync(path.join(root, 'custom-elements.json'), 'utf8')
  );
  const index = JSON.parse(
    readFileSync(path.join(outDir, 'index.json'), 'utf8')
  );
  const { version } = JSON.parse(
    readFileSync(path.join(root, 'package.json'), 'utf8')
  );
  const files = storybookFiles(inputs, index, { root, flavor, version });
  for (const [relative, content] of Object.entries(files)) {
    const file = path.join(outDir, relative);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  console.info(
    `Wrote llms.txt and ${Object.keys(files).length - 1} Markdown pages to ${outDir}.`
  );
  return brokenLinks(files, (relative) =>
    existsSync(path.join(outDir, relative))
  );
}
