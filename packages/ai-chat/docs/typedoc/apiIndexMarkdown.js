/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Format C — serialize {@link ApiRecord} array to one markdown reference page
 * per top-level symbol (members rendered as `##` sections). Returns a map of
 * `markdown/<Symbol>.md` → content, ready for an ingestion pipeline to embed as
 * self-contained chunks. Output is deterministic: sections with no content are
 * omitted, every file ends in a single trailing newline.
 *
 * The defaults produce the committed `docs/api/markdown/` layout. The options
 * let llmsPlugin.js write the same pages beside the HTML in the docs output.
 */

/**
 * @typedef {object} MarkdownOptions
 * @property {(record: import("./apiIndexCore.js").ApiRecord) => string} [outputPath]
 *   Relative path of a top-level record's page.
 * @property {(from: import("./apiIndexCore.js").ApiRecord, targetKey: string) => string | null} [linkFor]
 *   Href for a `## Related` entry; `null` renders the key as plain text.
 * @property {(record: import("./apiIndexCore.js").ApiRecord) => string} [referenceFor]
 *   Href for a record's `Reference` line.
 */

/**
 * @param {import("./apiIndexCore.js").ApiRecord[]} records Sorted by key.
 * @param {{ version: string, baseUrl: string, generator: string }} meta
 * @param {MarkdownOptions} [options]
 * @returns {Record<string, string>} Relative path → file content.
 */
export function serializeMarkdown(records, meta, options = {}) {
  const byKey = new Map(records.map((r) => [r.key, r]));
  const opts = {
    outputPath: (r) => `markdown/${r.name}.md`,
    linkFor: (_from, key) => `./${key.split('.')[0]}.md`,
    referenceFor: (r) => meta.baseUrl + r.url,
    ...options,
  };
  const files = {};
  for (const r of records) {
    if (r.parent === null) {
      files[opts.outputPath(r)] = renderSymbol(r, byKey, opts);
    }
  }
  return files;
}

function badges(r) {
  const out = [];
  if (r.deprecated) {
    out.push(
      `**Deprecated.**${r.deprecatedMessage ? ` ${r.deprecatedMessage}` : ''}`
    );
  }
  if (r.experimental) {
    out.push('**Experimental.**');
  }
  return out;
}

function renderExamples(examples, lines) {
  if (!examples.length) {
    return;
  }
  lines.push('## Examples', '');
  for (const example of examples) {
    if (example.includes('```')) {
      lines.push(example, '');
    } else {
      lines.push('```ts', example, '```', '');
    }
  }
}

function renderSymbol(r, byKey, opts) {
  const lines = [`# ${r.name}`, ''];

  const topBadges = badges(r);
  if (topBadges.length) {
    lines.push(topBadges.join(' '), '');
  }

  lines.push(
    `- Kind: ${r.kind}`,
    `- Category: ${r.category}`,
    `- Reference: ${opts.referenceFor(r)}`,
    ''
  );

  if (r.summary) {
    lines.push(r.summary, '');
  }
  if (r.description) {
    lines.push(r.description, '');
  }

  if (r.signature) {
    lines.push('## Signature', '', '```ts', r.signature, '```', '');
  }
  if (r.signatures.length > 1) {
    lines.push('## Overloads', '', '```ts', ...r.signatures, '```', '');
  }

  renderExamples(r.examples, lines);

  if (r.members.length) {
    lines.push('## Members', '');
    for (const key of r.members) {
      const m = byKey.get(key);
      if (!m) {
        continue;
      }
      lines.push(`### ${m.name}`, '');
      if (m.signature) {
        lines.push('`' + m.signature + '`', '');
      }
      const memberBadges = badges(m);
      if (memberBadges.length) {
        lines.push(memberBadges.join(' '), '');
      }
      if (m.summary) {
        lines.push(m.summary, '');
      }
      renderExamples(m.examples, lines);
      lines.push(`[Reference](${opts.referenceFor(m)})`, '');
    }
  }

  if (r.related.length) {
    lines.push('## Related', '');
    for (const key of r.related) {
      const href = opts.linkFor(r, key);
      lines.push(href ? `- [${key}](${href})` : `- ${key}`);
    }
    lines.push('');
  }

  return `${lines.join('\n').replace(/\n+$/, '')}\n`;
}
