/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Unit tests for the 2.0.0 migration guide's validation and Markdown output
 * (docs/typedoc/migrationGuideCore.js). The core imports nothing from
 * TypeDoc, so these run without a mock; the slug stub stands in for TypeDoc's
 * slugger.
 */

import {
  anchorMismatches,
  buildModel,
  NO_CHANGES,
  renderMap,
  splitEntry,
  topicParts,
  validateEntries,
} from '../../docs/typedoc/migrationGuideCore.js';

/** The generated Markdown for one entry: its heading, table, and summary. */
const header = (built: any) =>
  (topicParts([built])[0] as { markdown: string }).markdown;

const TOPICS = ['removals', 'events', 'slots', 'theming', 'input'];

const slug = (text: string) => text.toLowerCase().replace(/\s+/g, '-');

let fileCount = 0;

function entry(
  frontmatter: Record<string, any>,
  topic = 'removals',
  body = '### What to do\n\nText.\n'
) {
  fileCount += 1;
  const name = `entry-${fileCount}`;
  return {
    topic,
    slug: name,
    file: `docs/migration/2.0.0/${topic}/${name}.md`,
    frontmatter,
    body,
  };
}

function item(overrides: Record<string, any> = {}) {
  return {
    key: 'ChatInstance.getState',
    kind: 'symbol',
    change: 'removed',
    detection: 'compile',
    ...overrides,
  };
}

function data(overrides: Record<string, any> = {}) {
  return {
    title: 'A change',
    summary: 'Do the thing.',
    issues: [1],
    items: [item()],
    ...overrides,
  };
}

const errorsFor = (entries: ReturnType<typeof entry>[]) =>
  validateEntries(entries, TOPICS).errors;

describe('validateEntries', () => {
  it('accepts a well-formed entry', () => {
    expect(errorsFor([entry(data())])).toEqual([]);
  });

  it('requires a title', () => {
    const bad = entry(data({ title: undefined }));
    expect(errorsFor([bad])).toEqual([
      expect.objectContaining({ file: bad.file, field: 'title' }),
    ]);
  });

  it('rejects a code span in a title or a link in a summary', () => {
    const errors = errorsFor([
      entry(data({ title: 'The `x` option', summary: 'See [x](./x.md).' })),
    ]);
    expect(errors.map((e) => e.field)).toEqual(['title', 'summary']);
  });

  it('rejects a misspelled field', () => {
    const errors = errorsFor([
      entry(data({ items: [{ ...item(), detecton: 'silent' }] })),
    ]);
    expect(errors.map((e) => e.field)).toEqual(['items[0].detecton']);
  });

  it('rejects an unknown kind', () => {
    const errors = errorsFor([
      entry(data({ items: [item({ kind: 'type' })] })),
    ]);
    expect(errors).toEqual([
      expect.objectContaining({ field: 'items[0].kind' }),
    ]);
  });

  it('rejects a list of detection values', () => {
    const errors = errorsFor([
      entry(data({ items: [item({ detection: ['compile', 'silent'] })] })),
    ]);
    expect(errors).toEqual([
      expect.objectContaining({
        field: 'items[0].detection',
        message: expect.stringContaining('worst case'),
      }),
    ]);
  });

  it.each(['renamed', 'deprecated'])(
    'requires a replacement for %s',
    (change) => {
      const errors = errorsFor([entry(data({ items: [item({ change })] }))]);
      expect(errors).toEqual([
        expect.objectContaining({
          field: 'items[0].replacement',
          message: `is required when change is ${change}.`,
        }),
      ]);
    }
  );

  it('requires an element for attributes and slots', () => {
    const errors = errorsFor([
      entry(
        data({
          items: [
            item({ key: 'header-title', kind: 'attribute' }),
            item({ key: 'header', kind: 'slot' }),
          ],
        })
      ),
    ]);
    expect(errors.map((e) => e.field)).toEqual([
      'items[0].element',
      'items[1].element',
    ]);
  });

  it('rejects an element on a kind that has none', () => {
    const errors = errorsFor([
      entry(data({ items: [item({ element: 'cds-aichat-container' })] })),
    ]);
    expect(errors.map((e) => e.field)).toEqual(['items[0].element']);
  });

  it('rejects an unknown topic', () => {
    const errors = errorsFor([entry(data(), 'widgets')]);
    expect(errors).toEqual([
      expect.objectContaining({
        field: 'topic',
        message: expect.stringContaining('"widgets"'),
      }),
    ]);
  });

  it('rejects a duplicate item and names both files', () => {
    const first = entry(data({ title: 'One' }));
    const second = entry(data({ title: 'Two' }), 'events');
    const errors = errorsFor([first, second]);
    expect(errors).toEqual([
      expect.objectContaining({
        file: second.file,
        field: 'items[0].key',
        message: expect.stringContaining(first.file),
      }),
    ]);
  });

  it('allows one key under two kinds', () => {
    const errors = errorsFor([
      entry(data({ items: [item({ key: 'launcher', kind: 'config' })] })),
      entry(
        data({
          title: 'Other',
          items: [
            item({
              key: 'launcher',
              kind: 'slot',
              element: 'cds-aichat-container',
            }),
          ],
        }),
        'slots'
      ),
    ]);
    expect(errors).toEqual([]);
  });

  it('rejects a duplicate alias', () => {
    const errors = errorsFor([
      entry(
        data({
          items: [
            item({
              key: 'BusEventType.STATE_CHANGE',
              kind: 'event',
              aliases: ['state:change'],
            }),
          ],
        }),
        'events'
      ),
      entry(
        data({
          title: 'Other',
          items: [
            item({
              key: 'BusEventType.VIEW_CHANGE',
              kind: 'event',
              aliases: ['state:change'],
            }),
          ],
        }),
        'events'
      ),
    ]);
    expect(errors).toEqual([
      expect.objectContaining({ field: 'items[0].aliases[0]' }),
    ]);
  });

  it('rejects an alias that repeats a key', () => {
    const errors = errorsFor([
      entry(data({ items: [item({ aliases: ['launcher'] })] })),
      entry(
        data({
          title: 'Other',
          items: [item({ key: 'launcher', kind: 'config' })],
        })
      ),
    ]);
    expect(errors).toEqual([
      expect.objectContaining({
        field: 'items[0].aliases[0]',
        message: expect.stringContaining('already a key'),
      }),
    ]);
  });

  it('rejects a duplicate title in a topic', () => {
    const errors = errorsFor([
      entry(data({ items: [item({ key: 'a' })] })),
      entry(data({ title: 'a change', items: [item({ key: 'b' })] })),
      entry(data({ items: [item({ key: 'c' })] }), 'events'),
    ]);
    expect(errors).toEqual([expect.objectContaining({ field: 'title' })]);
  });

  it.each([
    ['title', 'Use <cds-aichat> now'],
    ['summary', 'Replace <cds-aichat-container> with <cds-aichat>.'],
    ['summary', 'Replace --cds-aichat-*-a and --cds-aichat-*-b.'],
    ['title', 'Use {@link ChatInstance} now'],
  ])('rejects Markdown or HTML in a %s', (field, text) => {
    const errors = errorsFor([entry(data({ [field]: text }))]);
    expect(errors.map((e) => e.field)).toEqual([field]);
  });

  it('names the front matter, not each field, when none was read', () => {
    expect(errorsFor([entry({})]).map((e) => e.field)).toEqual([
      'front matter',
    ]);
  });

  it.each([
    'ChatInstance.getState()',
    'ChatInstance state',
    'ChatInstance|label',
    { key: 'ChatInstance.getState()', kind: 'symbol' },
  ])('rejects a symbol replacement that is not a name: %j', (target) => {
    const errors = errorsFor([
      entry(data({ items: [item({ replacement: [target] })] })),
    ]);
    expect(errors.map((e) => e.field)).toEqual(['items[0].replacement']);
  });

  it('rejects a link to an entry file or outside docs/', () => {
    const errors = errorsFor([
      entry(
        data(),
        'removals',
        [
          '[a](./other.md)',
          '[b](../../Migration-2.0.0-events.md)',
          '[c](../../../migration/2.0.0/events/x.md#y)',
          '[d](../../../Migration-2.0.0-events.md#y)',
          '[e](https://example.com/x.md)',
          '[f](./titled.md "Title")',
          '[g](<./angled.md>)',
          '[h][ref]',
          '<a href="./html.md">i</a>',
          '',
          '```md',
          '[j](./in-code.md)',
          '```',
          '',
          '[ref]: ./reference.md',
        ].join('\n')
      ),
    ]);
    expect(errors.map((e) => e.message.split('"')[1])).toEqual([
      './other.md',
      '../../Migration-2.0.0-events.md',
      '../../../migration/2.0.0/events/x.md',
      './titled.md',
      './angled.md',
      './reference.md',
      './html.md',
    ]);
  });

  it('rejects an underlined or HTML heading and allows a # comment in a listed fence', () => {
    const errors = errorsFor([
      entry(
        data(),
        'removals',
        'Who is affected\n---\n\n- ```sh\n  # a comment\n  ```\n\n<h2>Raw</h2>\n'
      ),
    ]);
    expect(errors.map((e) => e.message)).toEqual([
      expect.stringContaining('"Who is affected"'),
      expect.stringContaining('"<h2>Raw</h2>"'),
    ]);
  });

  it('rejects {@include} and ## headings in a body', () => {
    const errors = errorsFor([
      entry(
        data(),
        'removals',
        '## Details\n\n{@include ./other.md}\n\n```md\n## In a fence\n```\n'
      ),
    ]);
    expect(errors.map((e) => e.message)).toEqual([
      expect.stringContaining('{@include}'),
      expect.stringContaining('"## Details"'),
    ]);
  });

  it('rejects an indented ## heading and ignores one inside a longer fence', () => {
    const errors = errorsFor([
      entry(
        data(),
        'removals',
        '````md\n```\n## Still fenced\n````\n\n  ## Indented\n'
      ),
    ]);
    expect(errors.map((e) => e.message)).toEqual([
      expect.stringContaining('"## Indented"'),
    ]);
  });
});

describe('rendering', () => {
  const symbolEntry = entry(
    data({
      title: 'Three things changed',
      summary: 'Update all three.',
      items: [
        item({
          key: 'ChatInstance.getState',
          change: 'renamed',
          replacement: ['ChatInstance.state'],
        }),
        item({
          key: '--cds-aichat-width',
          kind: 'css-property',
          change: 'renamed',
          detection: 'silent',
          replacement: ['--cds-aichat-max-width'],
        }),
        item({ key: 'cds-aichat-launcher', kind: 'element' }),
      ],
    })
  );
  const model = buildModel(
    [
      symbolEntry,
      entry(
        data({
          title: 'Zeta',
          items: [item({ key: 'zeta', kind: 'config' })],
        }),
        'events'
      ),
      entry(
        data({
          title: 'Alpha',
          items: [item({ key: 'alpha', kind: 'config' })],
        }),
        'events'
      ),
    ],
    slug
  );

  it('renders one map row per item', () => {
    const map = renderMap(model, new Map([['removals', 'Removed APIs']]));
    const rows = map.split('\n').filter((line) => line.startsWith('| `'));
    expect(rows).toHaveLength(5);
    expect(rows[0]).toBe(
      '| `--cds-aichat-width` | css-property | Renamed | `--cds-aichat-max-width` | [Removed APIs](./Migration-2.0.0-removals.md#three-things-changed) |'
    );
    expect(map).toContain(
      '| `cds-aichat-launcher` | element | Removed | - | [Removed APIs](./Migration-2.0.0-removals.md#three-things-changed) |'
    );
    expect(map).toContain(
      '| `alpha` | config | Removed | - | [events](./Migration-2.0.0-events.md#alpha) |'
    );
  });

  it('links replacements, not keys', () => {
    expect(renderMap(model)).toContain(
      '| `ChatInstance.getState` | symbol | Renamed | {@link ChatInstance.state} |'
    );
  });

  it('lists silent items', () => {
    const map = renderMap(model);
    const silent = map.slice(
      map.indexOf('## Changes nothing warns about'),
      map.indexOf('## Lookup map')
    );
    expect(silent).toContain(
      '- `--cds-aichat-width`: [Three things changed](./Migration-2.0.0-removals.md#three-things-changed)'
    );
    expect(silent).not.toContain('getState');
  });

  it('sorts entries by title within a topic', () => {
    expect(
      model.byTopic.get('events').map((e: { title: string }) => e.title)
    ).toEqual(['Alpha', 'Zeta']);
  });

  it('renders a topic section', () => {
    const [built] = model.byTopic.get('removals');
    expect(header(built)).toBe(
      [
        '## Three things changed',
        '',
        '| 1.x item | Change | Detected | 2.0 |',
        '| --- | --- | --- | --- |',
        '| `ChatInstance.getState` | Renamed | Build time | {@link ChatInstance.state} |',
        '| `--cds-aichat-width` | Renamed | Silent | `--cds-aichat-max-width` |',
        '| `cds-aichat-launcher` | Removed | Build time | - |',
        '',
        'Update all three.',
        '',
        '',
      ].join('\n')
    );
  });

  it('names the element and aliases of an item', () => {
    const [built] = buildModel(
      [
        entry(
          data({
            items: [
              item({
                key: 'BusEventType.STATE_CHANGE',
                kind: 'event',
                element: 'cds-aichat-container',
                aliases: ['state:change'],
                replacement: [{ key: 'ChatInstance.state', kind: 'symbol' }],
              }),
            ],
          })
        ),
      ],
      slug
    ).entries;
    expect(header(built)).toContain(
      '| `BusEventType.STATE_CHANGE` on `cds-aichat-container` (also `state:change`) | Removed | Build time | {@link ChatInstance.state} |'
    );
  });

  it('escapes a pipe in a table cell', () => {
    const [built] = buildModel(
      [entry(data({ items: [item({ key: 'a|b', kind: 'config' })] }))],
      slug
    ).entries;
    expect(header(built)).toContain('| `a\\|b` |');
  });

  it('renders a deprecated item with its replacement', () => {
    const [built] = buildModel(
      [
        entry(
          data({
            items: [
              item({
                key: 'cds-aichat-container',
                kind: 'element',
                change: 'deprecated',
                detection: 'silent',
                replacement: ['cds-aichat'],
              }),
            ],
          })
        ),
      ],
      slug
    ).entries;
    expect(header(built)).toContain(
      '| `cds-aichat-container` | Deprecated | Silent | `cds-aichat` |'
    );
  });

  it('says a reshaped item keeps its name', () => {
    const [built] = buildModel(
      [entry(data({ items: [item({ change: 'reshaped' })] }))],
      slug
    ).entries;
    expect(header(built)).toContain('| Reshaped | Build time | Same name |');
  });

  it('renders the no-changes line for an empty topic', () => {
    expect(topicParts([])).toEqual([{ markdown: `${NO_CHANGES}\n` }]);
  });

  it('follows each entry header with that entry', () => {
    const entries = model.byTopic.get('events');
    expect(topicParts(entries).map((part: any) => part.entry ?? 'md')).toEqual([
      'md',
      entries[0],
      'md',
      entries[1],
    ]);
  });

  it('flags an entry whose heading anchor was numbered', () => {
    const [alpha, zeta] = model.byTopic.get('events');
    const headings = [
      { level: 2, link: '#overview' },
      { level: 3, link: '#who-is-affected' },
      { level: 2, link: '#alpha' },
      { level: 3, link: '#who-is-affected-1' },
      { level: 2, link: '#zeta-1' },
    ];
    expect(anchorMismatches(headings, [alpha, zeta])).toEqual([
      { entry: zeta, link: '#zeta-1' },
    ]);
    expect(anchorMismatches(headings.slice(0, 1), [])).toEqual([]);
  });

  it('renders the no-changes lines for an empty guide', () => {
    const map = renderMap(buildModel([], slug));
    expect(map).toContain(
      'Every change listed so far fails a build or warns at run time.'
    );
    expect(map).toContain('No breaking changes are listed yet.');
  });
});

describe('splitEntry', () => {
  it('escapes braces, @, and backticks in the front matter and keeps line numbers', () => {
    const text =
      '---\ntitle: A\nitems: [{ key: `x`, kind: config }]\n---\n\nBody @here.\n';
    const parts = splitEntry(text);
    expect(parts.frontmatter).toBe(
      '---\ntitle: A\nitems: [\\{ key: \\`x\\`, kind: config \\}]\n---\n\nbody'
    );
    expect(parts.body).toBe('\nBody @here.\n');
    expect(parts.content).toBe('\n\n\n\n\nBody @here.\n');
  });

  it('leaves a file without front matter as its body', () => {
    expect(splitEntry('No front matter.\n')).toEqual({
      frontmatter: '',
      body: 'No front matter.\n',
      content: 'No front matter.\n',
    });
  });
});
