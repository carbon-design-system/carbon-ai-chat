/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { readSource } from '../manifest-source.js';
import {
  brokenLinks,
  elementTables,
  mdxToMarkdown,
  storybookFiles,
} from '../storybook-llms.js';
import { parseArgs } from '../storybook-build.js';

const root = path.join(tmpdir(), 'storybook-llms-fixture');
const blocks = `import { ArgTypes, Canvas, Markdown, Meta } from '@storybook/addon-docs/blocks';\n`;
const fence =
  '```js\nimport { Card } from "x";\nexport const a = <Card />;\n```';

function declaration(tagName) {
  return {
    tagName,
    attributes: [
      {
        name: 'is-flush',
        description: 'Removes `padding`.',
        type: { text: 'boolean' },
        default: 'false',
      },
    ],
    members: [
      {
        kind: 'field',
        name: 'isFlush',
        description: 'Removes padding.',
        type: { text: 'boolean' },
      },
      { kind: 'field', name: 'hidden', privacy: 'private' },
      { kind: 'method', name: 'focus' },
    ],
    slots: [
      { name: '', description: 'Body.' },
      { name: 'footer', description: 'Footer.' },
    ],
    events: [
      {
        name: 'card-select',
        description: 'Fires on select.',
        type: { text: 'CustomEvent<Detail>' },
      },
    ],
    cssParts: [{ name: 'base', description: 'The tile.' }],
    cssProperties: [
      { name: '--card-radius', description: 'Corner radius.', default: '8px' },
    ],
  };
}

const manifest = {
  modules: [
    { declarations: [declaration('x-card'), declaration('x-card-footer')] },
  ],
};

const labels = (nodes) =>
  nodes
    .filter((n) => n.type === 'paragraph')
    .map((n) => n.children[0].children[0].value);

test('converts MDX to Markdown: fences kept, imports, JSX and blocks gone, CDN as text', () => {
  const source = `${blocks}import * as Stories from './card.stories.js';
export const local = 1;

<Meta of={Stories} />

# Card

See [Styling](/docs/introduction-styling--overview) and [API](?path=/docs/components-card--overview#component-api).

{/* prettier-ignore */}

<Canvas of={Stories.Default} />

${fence}

<Markdown>{\`\${cdnJs(['card'])}\`}</Markdown>
<Markdown>{\`\${cdnCss()}\`}</Markdown>

<table style={{ width: '100%' }}>
  <tr>
    <td><code>{'<x-card>'}</code></td>
    <td>The card.</td>
  </tr>
</table>

<ArgTypes of={Stories} />
`;
  const markdown = mdxToMarkdown(source, {
    filename: 'card.mdx',
    version: '9.9.9',
    tablesAt: (line) => [
      {
        type: 'paragraph',
        children: [{ type: 'text', value: `TABLES-${line}` }],
      },
    ],
  });
  assert.ok(markdown.includes(fence));
  const prose = markdown.replace(/```[\s\S]*?```/g, '');
  assert.doesNotMatch(prose, /^(import|export) /m);
  assert.doesNotMatch(
    prose,
    /<(Meta|Canvas|ArgTypes|Markdown)\b|prettier-ignore/
  );
  assert.match(
    markdown,
    /\[Styling\]\(\.\/introduction-styling--overview\.md\)/
  );
  assert.match(
    markdown,
    /\[API\]\(\.\/components-card--overview\.md#component-api\)/
  );
  assert.match(markdown, /components\/version\/v9\.9\.9\/card\.min\.js/);
  assert.match(markdown, /### Carbon CDN style helpers/);
  assert.match(
    markdown,
    /<table><tr><td><code>&lt;x-card&gt;<\/code><\/td><td>The card\.<\/td><\/tr><\/table>/
  );
  assert.match(markdown, /\n\nTABLES-30\n$/);
});

test('the CDN text it copies still matches src/globals/internal/storybook-cdn.ts', () => {
  const source = readFileSync(
    new URL('../../src/globals/internal/storybook-cdn.ts', import.meta.url),
    'utf8'
  ).replace(/\s+/g, ' ');
  for (const copied of [
    'https://chat.carbondesignsystem.com/components/version/',
    '## JS (via CDN)',
    '> NOTE: Only one version of artifacts should be used. Mixing versions will cause rendering issues.',
    '### Carbon CDN style helpers (optional)',
    'There are optional CDN artifacts available that can assist with global Carbon styles in lieu of including into your specific application bundle.',
    '[Click here to learn more](https://github.com/carbon-design-system/carbon-for-ibm-dotcom/blob/main/packages/web-components/docs/carbon-cdn-style-helpers.md)',
  ]) {
    assert.ok(
      source.includes(copied),
      `storybook-cdn.ts no longer has: ${copied}`
    );
  }
});

test('stops on a JSX component it cannot convert', () => {
  assert.throws(
    () =>
      mdxToMarkdown('<Callout>Important text.</Callout>\n', {
        filename: 'x.mdx',
        version: '1',
        tablesAt: () => [],
      }),
    /x\.mdx:1: Can't convert <Callout>/
  );
});

test('builds every API table for an element, honoring filters', () => {
  assert.deepEqual(labels(elementTables(declaration('x-card'))), [
    'x-card attributes',
    'x-card properties',
    'x-card slots',
    'x-card events',
    'x-card CSS parts',
    'x-card CSS custom properties',
  ]);
  const filtered = elementTables(declaration('x-card'), {
    exclude: ['card-select', 'base'],
  });
  assert.ok(!labels(filtered).includes('x-card events'));
  assert.ok(!labels(filtered).includes('x-card CSS parts'));
});

function fixture(flavor, mdx, story) {
  const model = readSource({
    root,
    files: { 'src/components/card/card.ts': 'export class Card {}' },
    additionalFiles: { 'src/stories/card.stories.js': story },
  });
  const documents = {
    [path.join(root, 'src/stories/card.mdx')]: mdx,
    [path.join(root, 'welcome.mdx')]:
      '# Welcome\n\nStart here, then read the [card](/docs/components-card--overview).\n',
  };
  const index = {
    v: 5,
    entries: {
      'introduction-welcome--overview': {
        type: 'docs',
        id: 'introduction-welcome--overview',
        title: 'Introduction/Welcome',
        name: 'Overview',
        importPath: './welcome.mdx',
      },
      'components-card--overview': {
        type: 'docs',
        id: 'components-card--overview',
        title: 'Components/Card',
        name: 'Overview',
        importPath: './src/stories/card.mdx',
      },
      'components-card--default': {
        type: 'story',
        id: 'components-card--default',
        title: 'Components/Card',
        name: 'Default',
        importPath: './src/stories/card.stories.js',
      },
    },
  };
  return storybookFiles({ model, preview: {}, documents, manifest }, index, {
    root,
    flavor,
    version: '1.0.0',
  });
}

test('writes one page per docs entry; WC pages carry manifest tables for each tag', () => {
  const mdx = `${blocks}import * as Stories from './card.stories.js';\n\n<Meta of={Stories} />\n\n# Card\n\n<ArgTypes of={Stories} />\n\n<ArgTypes of="x-card-footer" />\n`;
  const story = `export default { title: 'Components/Card', component: 'x-card' }; export const Default = {};`;
  const files = fixture('wc', mdx, story);
  assert.deepEqual(Object.keys(files).sort(), [
    'docs/components-card--overview.md',
    'docs/introduction-welcome--overview.md',
    'llms.txt',
  ]);
  const card = files['docs/components-card--overview.md'];
  for (const tag of ['x-card', 'x-card-footer']) {
    for (const kind of [
      'attributes',
      'properties',
      'slots',
      'events',
      'CSS parts',
      'CSS custom properties',
    ]) {
      assert.ok(card.includes(`**${tag} ${kind}**`), `${tag} ${kind}`);
    }
  }
  assert.match(
    card,
    /\| `is-flush` \| Removes `padding`\. \| `boolean` \| `false` \|/
  );
  assert.doesNotMatch(card, /`hidden`|`focus`/);
  assert.doesNotMatch(files['docs/introduction-welcome--overview.md'], /^\|/m);
  assert.equal(files['llms.txt'].match(/^- \[/gm).length, 2);
  assert.match(
    files['llms.txt'],
    /^## Introduction\n\n- \[Welcome\]\(docs\/introduction-welcome--overview\.md\)/m
  );
  assert.match(
    files['llms.txt'],
    /^- \[Card\]\(docs\/components-card--overview\.md\): page at \?path=\/docs\/components-card--overview$/m
  );
  assert.deepEqual(
    brokenLinks(files, () => false),
    []
  );
});

test('React pages carry the rows the story ArgTypes block shows', () => {
  const mdx = `${blocks}import * as Stories from './card.stories.js';\n\n<Meta of={Stories} />\n\n<ArgTypes of={Stories.Default} />\n`;
  const story = `export default { title: 'Components/Card' };
export const Default = { argTypes: { isFlush: { description: 'Removes padding.', table: { defaultValue: { summary: 'false' } } }, onSelect: { description: 'Fires on select.', table: { category: 'Events', type: { summary: 'CustomEvent' } } }, secret: { table: { disable: true } } } };`;
  const card = fixture('react', mdx, story)[
    'docs/components-card--overview.md'
  ];
  assert.match(
    card,
    /\*\*Props\*\*\n\n\| Name +\| Description +\| Default +\|/
  );
  assert.match(card, /\| `isFlush` \| Removes padding\. \| `false` +\|/);
  assert.match(
    card,
    /\*\*Events\*\*[\s\S]*\| `onSelect` \| Fires on select\. \| `CustomEvent` \|/
  );
  assert.doesNotMatch(card, /secret|\*\*x-card/);
});

test('reports dangling relative links outside code', () => {
  const files = {
    'llms.txt': '- [Gone](docs/gone.md)\n- [Here](docs/here.md)',
    'docs/here.md':
      '[top](#top) [ext](https://x.dev) `[q](nope.md)` [up](./here.md#a)',
  };
  assert.deepEqual(
    brokenLinks(files, () => false),
    [{ file: 'llms.txt', href: 'docs/gone.md' }]
  );
});

test('reads the output folder from Chromatic-style flags, last one winning', () => {
  assert.deepEqual(
    parseArgs([
      '--flavor',
      'react',
      '--output-dir=/tmp/sb',
      '--stats-json=/tmp/sb',
    ]),
    {
      flavor: 'react',
      outDir: '/tmp/sb',
      args: ['--stats-json=/tmp/sb'],
    }
  );
  assert.equal(
    parseArgs(['--flavor=wc', '-o', 'a', '--output-dir', 'b']).outDir,
    'b'
  );
  assert.equal(parseArgs(['--flavor', 'wc']).outDir, 'storybook-static');
  assert.throws(() => parseArgs([]), /--flavor wc\|react/);
});
