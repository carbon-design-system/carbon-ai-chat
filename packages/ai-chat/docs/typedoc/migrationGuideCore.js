/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

import MarkdownIt from 'markdown-it';

/**
 * Validates the 2.0.0 migration entries and renders them as Markdown. Pure:
 * no file system, no TypeDoc imports. [migrationGuidePlugin.js](./migrationGuidePlugin.js)
 * reads the files, passes in TypeDoc's slug function, and splices the output
 * into the guide's pages. The entry format is documented for authors in
 * [../migration/README.md](../migration/README.md).
 */

const KINDS = [
  'symbol',
  'config',
  'css-property',
  'css-class',
  'event',
  'element',
  'attribute',
  'slot',
  'language-key',
  'import-path',
];

/** Each `change` value and its label on the page. */
const CHANGE_LABELS = {
  removed: 'Removed',
  renamed: 'Renamed',
  deprecated: 'Deprecated',
  reshaped: 'Reshaped',
  behavior: 'Behavior',
};

/** Each `detection` value and its label on the page. */
const DETECTION_LABELS = {
  compile: 'Build time',
  runtime: 'Run time',
  silent: 'Silent',
};

/** Shown on a topic page that has no entries. */
export const NO_CHANGES = 'This release has no breaking changes in this area.';

const ENTRY_FIELDS = ['title', 'summary', 'issues', 'items'];
const ITEM_FIELDS = [
  'key',
  'kind',
  'element',
  'change',
  'detection',
  'replacement',
  'aliases',
];
const NEEDS_ELEMENT = ['attribute', 'slot'];
const MAY_HAVE_ELEMENT = [...NEEDS_ELEMENT, 'event'];

const isObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isText = (value) => typeof value === 'string' && value.trim() !== '';

/** A key, alias, or element that fits in one code span on one line. */
const isCodeSpanText = (value) => isText(value) && !/[`\n]/.test(value);

const isOneOf = (labels, value) =>
  typeof value === 'string' && Object.hasOwn(labels, value);

const isListOf = (value, check) =>
  Array.isArray(value) && value.length > 0 && value.every(check);

/**
 * One line with no code span, HTML, emphasis, link, or `{@link}`. Those would
 * take effect on the page instead, so `<cds-aichat>` would vanish from it.
 */
const isPlainLine = (value) =>
  isText(value) && !/[`\n<*[\]\\]/.test(value) && !value.includes('{@');

/** A 2.0 key. A symbol becomes a `{@link}`, which takes only a dotted name. */
const isReplacementKey = (key, kind) =>
  kind === 'symbol'
    ? typeof key === 'string' && /^[\w$]+(?:\.[\w$]+)*$/.test(key)
    : isCodeSpanText(key);

const isReplacement = (target, itemKind) =>
  isObject(target)
    ? KINDS.includes(target.kind) &&
      isReplacementKey(target.key, target.kind) &&
      Object.keys(target).length === 2
    : isReplacementKey(target, itemKind);

const unknownFields = (object, allowed) =>
  Object.keys(object).filter((name) => !allowed.includes(name));

/** Parses as TypeDoc does, with HTML on, so tags in a body are found too. */
const markdown = new MarkdownIt({ html: true });

/**
 * The source line of each level-1 and level-2 heading, in Markdown or as an
 * HTML block. Entries start at `###`.
 */
function topLevelHeadings(body) {
  const lines = body.split('\n');
  return markdown
    .parse(body, {})
    .filter(
      ({ type, tag, content }) =>
        (type === 'heading_open' && /^h[12]$/.test(tag)) ||
        (type === 'html_block' && /<h[12][\s>]/i.test(content))
    )
    .map(({ map }) => lines[map[0]].trim());
}

/**
 * Links to `.md` files that don't start three folders up, in `docs/`, or that
 * lead back into `migration/`. TypeDoc only warns when a file is missing, and
 * it publishes a linked entry file as a raw download.
 */
function misplacedLinks(body) {
  const targets = [];
  const fromHtml = (html) => {
    for (const [, target] of html.matchAll(
      /\b(?:href|src)\s*=\s*["']([^"']*)/g
    )) {
      targets.push(target);
    }
  };
  for (const token of markdown.parse(body, {})) {
    if (token.type === 'html_block') {
      fromHtml(token.content);
    }
    for (const child of token.children ?? []) {
      if (child.type === 'link_open') {
        targets.push(child.attrGet('href'));
      } else if (child.type === 'html_inline') {
        fromHtml(child.content);
      }
    }
  }
  return targets
    .map((target) => target.replace(/[?#].*$/, ''))
    .filter(
      (target) =>
        target.endsWith('.md') &&
        !/^[a-z][a-z\d+.-]*:/i.test(target) &&
        !/^(?:\.\.\/){3}(?!\.\.\/|migration\/)/.test(target)
    );
}

/** Where an item's `element` is wrong, or null. */
function elementProblem(item) {
  if (item.element === undefined) {
    return NEEDS_ELEMENT.includes(item.kind)
      ? `is required for kind ${item.kind}: name the tag it belongs to.`
      : null;
  }
  if (!MAY_HAVE_ELEMENT.includes(item.kind)) {
    return `applies only to kinds ${MAY_HAVE_ELEMENT.join(', ')}.`;
  }
  return isCodeSpanText(item.element) ? null : 'must be a tag name.';
}

/** Changes that point the host at a new name, so they need a replacement. */
const NEEDS_REPLACEMENT = ['renamed', 'deprecated'];

/** Where an item's `replacement` is wrong, or null. */
function replacementProblem(item) {
  if (item.replacement === undefined) {
    return NEEDS_REPLACEMENT.includes(item.change)
      ? `is required when change is ${item.change}.`
      : null;
  }
  return isListOf(item.replacement, (target) =>
    isReplacement(target, item.kind)
  )
    ? null
    : `must be a list of 2.0 keys, each a string or { key, kind } with kind one of: ${KINDS.join(', ')}. A symbol is a dotted name, such as ChatInstance.state.`;
}

function validateItem(item, field, report) {
  if (!isObject(item)) {
    report(field, 'must be an object with key, kind, change, and detection.');
    return;
  }
  const check = (name, ok, message) =>
    ok || report(`${field}.${name}`, message);

  for (const name of unknownFields(item, ITEM_FIELDS)) {
    report(
      `${field}.${name}`,
      `is not a field. Item fields: ${ITEM_FIELDS.join(', ')}.`
    );
  }
  check(
    'key',
    isCodeSpanText(item.key),
    'is required: one line of text with no backticks.'
  );
  check(
    'kind',
    KINDS.includes(item.kind),
    `must be one of: ${KINDS.join(', ')}.`
  );
  check(
    'change',
    isOneOf(CHANGE_LABELS, item.change),
    `must be one of: ${Object.keys(CHANGE_LABELS).join(', ')}.`
  );
  check(
    'detection',
    isOneOf(DETECTION_LABELS, item.detection),
    Array.isArray(item.detection)
      ? 'takes one value, not a list. Use the worst case: silent, then runtime, then compile.'
      : `must be one of: ${Object.keys(DETECTION_LABELS).join(', ')}.`
  );
  const element = elementProblem(item);
  check('element', !element, element);
  const replacement = replacementProblem(item);
  check('replacement', !replacement, replacement);
  check(
    'aliases',
    item.aliases === undefined || isListOf(item.aliases, isCodeSpanText),
    'must be a list of one-line strings with no backticks.'
  );
}

function validateEntry(entry, topics, report) {
  const data = entry.frontmatter;
  if (!topics.includes(entry.topic)) {
    report(
      'topic',
      `folder "${entry.topic}" has no topic page. Topics: ${topics.join(', ')}.`
    );
  }
  if (!isObject(data) || !Object.keys(data).length) {
    report(
      'front matter',
      'must be a YAML mapping of title, summary, issues, and items between --- lines, with no links, images, or href or src attributes.'
    );
    return;
  }
  for (const name of unknownFields(data, ENTRY_FIELDS)) {
    report(name, `is not a field. Entry fields: ${ENTRY_FIELDS.join(', ')}.`);
  }
  if (!isPlainLine(data.title)) {
    report(
      'title',
      'is required: one line of plain text, with no {@link} and none of ` < * [ ] \\.'
    );
  }
  if (!isPlainLine(data.summary)) {
    report(
      'summary',
      'is required: one plain-text sentence, with no links and none of ` < * [ ] \\.'
    );
  }
  if (!isListOf(data.issues, (issue) => Number.isInteger(issue) && issue > 0)) {
    report('issues', 'is required: a list of one or more issue numbers.');
  }
  if (Array.isArray(data.items) && data.items.length) {
    data.items.forEach((item, index) =>
      validateItem(item, `items[${index}]`, report)
    );
  } else {
    report('items', 'is required: a list of one or more changed items.');
  }
  if (entry.body.includes('{@include')) {
    report(
      'body',
      'must not use {@include} or {@includeCode}. Write the text in the entry.'
    );
  }
  for (const heading of topLevelHeadings(entry.body)) {
    report(
      'body',
      `heading "${heading}" must start at ###. The guide writes the ## heading from the title.`
    );
  }
  for (const target of misplacedLinks(entry.body)) {
    report(
      'body',
      `link "${target}" must be a page in docs/, written as ../../../<page>.md. Entry files aren't published pages.`
    );
  }
}

/**
 * Splits an entry file for TypeDoc's Markdown parser. That parser drops the
 * whole front matter when it holds a brace or backtick, or when no body
 * follows it, so those characters are escaped and a stand-in body is added.
 * `content` keeps the front matter's line breaks, so warnings about the body
 * name the right line.
 *
 * @param {string} text The file, with `\n` line endings.
 * @returns {{ frontmatter: string, body: string, content: string }}
 *   `frontmatter` is empty when the file has none.
 */
export function splitEntry(text) {
  const [block, yaml] = /^---\n([\s\S]*?\n)---(?:\n|$)/.exec(text) ?? [''];
  const body = text.slice(block.length);
  return {
    frontmatter: yaml
      ? `---\n${yaml.replace(/[{}@`]/g, '\\$&')}---\n\nbody`
      : '',
    body,
    content: block.replace(/[^\n]/g, '') + body,
  };
}

/** Every well-formed item, with where it came from. */
function itemsOf(entries) {
  return entries.flatMap((entry) => {
    const items = entry.frontmatter?.items;
    return (Array.isArray(items) ? items : [])
      .map((item, index) => ({ entry, item, field: `items[${index}]` }))
      .filter(({ item }) => isObject(item) && isCodeSpanText(item.key));
  });
}

/**
 * Collisions across entries. They run on whatever is well formed, so one bad
 * file doesn't hide a clash in another.
 */
function collisions(entries) {
  const errors = [];
  const firstClaim = (map, id, owner) => {
    if (map.has(id)) {
      return map.get(id);
    }
    map.set(id, owner);
    return null;
  };

  const titles = new Map();
  for (const entry of entries) {
    const title = entry.frontmatter?.title;
    const owner = isText(title)
      ? firstClaim(
          titles,
          `${entry.topic}\n${title.trim().toLowerCase()}`,
          entry.file
        )
      : null;
    if (owner) {
      errors.push({
        file: entry.file,
        field: 'title',
        message: `repeats the title of ${owner} in topic ${entry.topic}. Titles become anchors, so each must differ.`,
      });
    }
  }

  // One key may appear under two kinds, so items are unique by key, kind,
  // and element. An alias may repeat no key or alias at all, so a lookup by
  // spelling finds one entry.
  const items = new Map();
  const keys = new Map();
  const aliases = new Map();
  const all = itemsOf(entries);
  for (const { entry, item, field } of all) {
    const at = `${entry.file} ${field}`;
    keys.set(item.key, keys.get(item.key) ?? at);
    const owner = firstClaim(
      items,
      `${item.kind}\n${item.element ?? ''}\n${item.key}`,
      at
    );
    if (owner) {
      errors.push({
        file: entry.file,
        field: `${field}.key`,
        message: `${item.key} (${item.kind}) is already listed by ${owner}. Each item belongs to one entry.`,
      });
    }
  }
  for (const { entry, item, field } of all) {
    (Array.isArray(item.aliases) ? item.aliases : []).forEach(
      (alias, index) => {
        const at = `${field}.aliases[${index}]`;
        const owner = keys.has(alias)
          ? `a key in ${keys.get(alias)}`
          : firstClaim(aliases, alias, `an alias in ${entry.file} ${at}`);
        if (owner) {
          errors.push({
            file: entry.file,
            field: at,
            message: `${alias} is already ${owner}.`,
          });
        }
      }
    );
  }
  return errors;
}

/**
 * Checks every entry against the format and against each other.
 *
 * @param {Array<{ topic: string, slug: string, file: string, frontmatter: unknown, body: string }>} entries
 *   One per entry file. `topic` is its folder; `body` is the Markdown after
 *   the front matter.
 * @param {string[]} topics The topic names the hub registers.
 * @returns {{ errors: Array<{ file: string, field: string, message: string }> }}
 */
export function validateEntries(entries, topics) {
  const errors = [];
  for (const entry of entries) {
    validateEntry(entry, topics, (field, message) =>
      errors.push({ file: entry.file, field, message })
    );
  }
  return { errors: [...errors, ...collisions(entries)] };
}

/**
 * The replacement list in one shape: `{ key, kind }`. A bare string takes the
 * item's kind.
 */
function normalizeReplacement(item) {
  return (item.replacement ?? []).map((target) =>
    typeof target === 'string' ? { key: target, kind: item.kind } : target
  );
}

const topicPage = (topic) => `./Migration-2.0.0-${topic}.md`;
/**
 * Builds the render model from validated entries.
 *
 * @param {Array<{ topic: string, slug: string, file: string, frontmatter: object }>} entries
 * @param {(text: string) => string} slug Turns a title into its heading anchor.
 *   The plugin passes TypeDoc's slugger, so the anchor matches the rendered page.
 */
export function buildModel(entries, slug) {
  const all = entries.map((entry) => ({
    id: `${entry.topic}/${entry.slug}`,
    topic: entry.topic,
    file: entry.file,
    title: entry.frontmatter.title.trim(),
    summary: entry.frontmatter.summary.trim(),
    issues: entry.frontmatter.issues,
    anchor: slug(entry.frontmatter.title.trim()),
    items: entry.frontmatter.items.map((item) => ({
      ...item,
      replacement: normalizeReplacement(item),
      aliases: item.aliases ?? [],
    })),
  }));
  const byTitle = (a, b) =>
    a.title.localeCompare(b.title, 'en', { sensitivity: 'base' });

  const byTopic = new Map();
  for (const entry of [...all].sort(byTitle)) {
    if (!byTopic.has(entry.topic)) {
      byTopic.set(entry.topic, []);
    }
    byTopic.get(entry.topic).push(entry);
  }
  return { entries: all, byTopic };
}

const code = (text) => `\`${text}\``;

/** Table cells can't hold a raw pipe, even inside a code span. */
const cell = (text) => text.replace(/\|/g, '\\|');

function itemName(item) {
  const name = item.element
    ? `${code(item.key)} on ${code(item.element)}`
    : code(item.key);
  return item.aliases.length
    ? `${name} (also ${item.aliases.map(code).join(', ')})`
    : name;
}

/**
 * 2.0 keys. Symbols link, so the docs build proves each one exists. With no
 * replacement, a reshaped or behavior change keeps its 1.x name.
 */
function replacementText(item) {
  if (!item.replacement.length) {
    return item.change === 'removed' || item.change === 'renamed'
      ? '-'
      : 'Same name';
  }
  return item.replacement
    .map((target) =>
      target.kind === 'symbol' ? `{@link ${target.key}}` : code(target.key)
    )
    .join(', ');
}

const entryLink = (entry, text) =>
  `[${text}](${topicPage(entry.topic)}#${entry.anchor})`;

const byKey = (a, b) =>
  a.item.key.localeCompare(b.item.key, 'en', { sensitivity: 'base' }) ||
  a.item.kind.localeCompare(b.item.kind) ||
  (a.item.element ?? '').localeCompare(b.item.element ?? '');

/**
 * The hub's generated sections: the silent changes, then one lookup row per
 * changed item.
 *
 * @param {ReturnType<typeof buildModel>} model
 * @param {Map<string, string>} topicTitles Each topic's page title. A topic
 *   missing from the map shows its folder name.
 */
export function renderMap(model, topicTitles = new Map()) {
  const rows = model.entries
    .flatMap((entry) => entry.items.map((item) => ({ entry, item })))
    .sort(byKey);
  const silent = rows.filter(({ item }) => item.detection === 'silent');

  const lines = ['## Changes nothing warns about', ''];
  if (silent.length) {
    lines.push(
      'Nothing fails or warns when your code hits one of these changes. Search your code for each one.',
      ''
    );
    for (const { entry, item } of silent) {
      lines.push(`- ${itemName(item)}: ${entryLink(entry, entry.title)}`);
    }
  } else {
    lines.push(
      'Every change listed so far fails a build or warns at run time.'
    );
  }

  lines.push('', '## Lookup map', '');
  if (rows.length) {
    lines.push(
      'Find a 1.x name, then follow its topic link for what to do.',
      '',
      '| 1.x item | Kind | Change | 2.0 | Topic |',
      '| --- | --- | --- | --- | --- |'
    );
    for (const { entry, item } of rows) {
      lines.push(
        `| ${[
          itemName(item),
          item.kind,
          CHANGE_LABELS[item.change],
          replacementText(item),
          entryLink(entry, topicTitles.get(entry.topic) ?? entry.topic),
        ]
          .map(cell)
          .join(' | ')} |`
      );
    }
  } else {
    lines.push('No breaking changes are listed yet.');
  }
  return `${lines.join('\n')}\n`;
}

/**
 * An entry's generated top: its heading, a table of its items, and its
 * summary. The entry's own body follows it on the topic page.
 */
function renderTopicHeader(entry) {
  const lines = [
    `## ${entry.title}`,
    '',
    '| 1.x item | Change | Detected | 2.0 |',
    '| --- | --- | --- | --- |',
  ];
  for (const item of entry.items) {
    lines.push(
      `| ${[
        itemName(item),
        CHANGE_LABELS[item.change],
        DETECTION_LABELS[item.detection],
        replacementText(item),
      ]
        .map(cell)
        .join(' | ')} |`
    );
  }
  lines.push('', entry.summary, '');
  return `${lines.join('\n')}\n`;
}

/**
 * What a topic page gets after its own text, in order: generated Markdown,
 * and the entries whose parsed bodies follow it.
 *
 * @returns {Array<{ markdown: string } | { entry: object }>}
 */
export function topicParts(entries) {
  if (!entries.length) {
    return [{ markdown: `${NO_CHANGES}\n` }];
  }
  return entries.flatMap((entry) => [
    { markdown: renderTopicHeader(entry) },
    { entry },
  ]);
}

/**
 * Entries whose rendered heading anchor isn't the one the map links. A
 * heading's anchor counts every earlier heading on its page, so a title that
 * repeats one, such as "Overview", gets a numbered anchor. Entry bodies can't
 * hold `##` headings, so a topic page's last level-2 headings are its
 * entries, in order.
 *
 * @param {Array<{ level: number, link: string }>} headings The page's
 *   headings, as TypeDoc records them while rendering.
 * @param {object[]} entries The topic's entries, in page order.
 * @returns {Array<{ entry: object, link: string | undefined }>}
 */
export function anchorMismatches(headings, entries) {
  if (!entries.length) {
    return [];
  }
  const entryHeadings = headings
    .filter((heading) => heading.level === 2)
    .slice(-entries.length);
  return entries
    .map((entry, index) => ({ entry, link: entryHeadings[index]?.link }))
    .filter(({ entry, link }) => link !== `#${entry.anchor}`);
}
