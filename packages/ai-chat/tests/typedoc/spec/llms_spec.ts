/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Unit tests for the llms.txt serializers and the plugin's EVENT_END work
 * (docs/typedoc/llmsSerializer.js, llmsOutput.js). `typedoc` is mocked as in api_index_spec.ts; the
 * records and guides below stand in for what the plugin reads from a resolved
 * project and router.
 */

jest.mock('typedoc', () => {
  const ReflectionKind: Record<string, any> = {
    Project: 0x1,
    Module: 0x2,
    Interface: 0x100,
    Property: 0x400,
    Document: 0x800000,
  };
  for (const [name, value] of Object.entries({ ...ReflectionKind })) {
    ReflectionKind[value] = name;
  }
  return {
    ReflectionKind,
    Comment: {
      combineDisplayParts: (parts: any[]) => parts.map((p) => p.text).join(''),
    },
  };
});

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { serializeMarkdown } from '../../../docs/typedoc/apiIndexMarkdown';
import { writeLlms } from '../../../docs/typedoc/llmsOutput';
import {
  findBrokenLinks,
  llmsMarkdownOptions,
  serializeGuide,
  serializeLlmsFiles,
  serializeLlmsTxt,
} from '../../../docs/typedoc/llmsSerializer';

function record(o: any): any {
  return {
    parent: null,
    category: '*',
    summary: '',
    description: '',
    signature: '',
    signatures: [],
    members: [],
    related: [],
    examples: [],
    deprecated: false,
    deprecatedMessage: '',
    experimental: false,
    anchor: null,
    kind: 'Interface',
    ...o,
    name: o.name ?? o.key.split('.').pop(),
  };
}

const RECORDS = [
  record({
    key: 'Color',
    kind: 'Enum',
    category: 'Theme',
    summary: 'A color. Pick one.',
    url: 'enums/Type_reference.Color.html',
  }),
  record({
    key: 'Widget',
    category: 'Config',
    summary: 'A widget.\n\nMore detail.',
    members: ['Widget.id'],
    related: ['Color', 'Missing'],
    url: 'interfaces/Type_reference.Widget.html',
  }),
  record({
    key: 'Widget.id',
    kind: 'Property',
    parent: 'Widget',
    category: 'Config',
    url: 'interfaces/Type_reference.Widget.html#id',
    anchor: 'id',
  }),
  record({
    key: 'make',
    kind: 'Function',
    category: 'Utilities',
    url: 'functions/Type_reference.make.html',
  }),
];

const META = { version: '1.2.3', categoryOrder: ['Config', '*', 'Utilities'] };

const text = (t: string) => ({ kind: 'text', text: t });
const link = (t: string, href?: string) => ({
  kind: 'inline-tag',
  tag: '@link',
  text: t,
  href,
});
const relative = (t: string, href?: string) => ({
  kind: 'relative-link',
  text: t,
  href,
});

const GUIDES: any[] = [
  {
    title: 'Overview',
    url: 'documents/Overview.html',
    parts: [
      text('## Start\n\nSee '),
      link(' Widget', 'interfaces/Type_reference.Widget.html'),
      text(', its '),
      link('id', 'interfaces/Type_reference.Widget.html#id'),
      text(', the '),
      link('launcher', 'interfaces/Type_reference.Widget.html'),
      text(' and [Legacy]('),
      relative('./Legacy.md', 'documents/Guide.Legacy_(old).html'),
      text('). Try the [demo]('),
      relative('../../demo/index.html'),
      text(').\n\n```md\n[not a link](nowhere.md)\n```\n'),
    ],
    children: [
      {
        title: 'Legacy (old)',
        url: 'documents/Guide.Legacy_(old).html',
        parts: [text('# Legacy\n\nOld '), link('Gone')],
        children: [] as any[],
      },
    ],
  },
  {
    title: 'API notes',
    url: 'documents/API_notes.html',
    parts: [],
    children: [],
  },
];

describe('serializeLlmsTxt', () => {
  const txt = serializeLlmsTxt(RECORDS, GUIDES, META);

  it('opens with an H1, a blockquote summary, and the version', () => {
    const lines = txt.split('\n');
    expect(lines[0]).toBe('# @carbon/ai-chat');
    expect(lines[2]).toMatch(/^> \S/);
    expect(lines[4]).toMatch(/^Version 1\.2\.3\./);
    expect(txt).not.toContain('Base URL');
  });

  it('lists guides in order with children nested', () => {
    expect(txt).toContain(
      [
        '## Guides',
        '',
        '- [Overview](documents/Overview.html.md)',
        '  - [Legacy (old)](documents/Guide.Legacy_%28old%29.html.md)',
        '- [API notes](documents/API_notes.html.md)',
      ].join('\n')
    );
  });

  it('groups top-level symbols by categoryOrder, unlisted categories in the * slot', () => {
    const headings = txt.split('\n').filter((l) => l.startsWith('## '));
    expect(headings).toEqual([
      '## Guides',
      '## API: Config',
      '## API: Theme',
      '## API: Utilities',
    ]);
    expect(txt).toContain(
      '- [Widget](interfaces/Type_reference.Widget.html.md): A widget.\n'
    );
    expect(txt).toContain(
      '- [Color](enums/Type_reference.Color.html.md): A color.\n'
    );
    expect(txt).toContain('- [make](functions/Type_reference.make.html.md)\n');
    expect(txt).not.toContain('Widget.id');
  });
});

describe('serializeMarkdown with the llms options', () => {
  const mdPages = new Set([
    'interfaces/Type_reference.Widget.html.md',
    'enums/Type_reference.Color.html.md',
    'functions/Type_reference.make.html.md',
  ]);
  const files = serializeMarkdown(
    RECORDS,
    { version: 'v1', baseUrl: 'https://x/', generator: 't' },
    llmsMarkdownOptions(RECORDS, mdPages)
  );

  it('writes each page beside its HTML page, never under an anchor', () => {
    expect(Object.keys(files).sort()).toEqual([...mdPages].sort());
    expect(Object.keys(files).some((p) => /#.*\.md$/.test(p))).toBe(false);
  });

  it('links related symbols across folders and references the HTML beside it', () => {
    const page = files['interfaces/Type_reference.Widget.html.md'];
    expect(page).toContain(
      '- [Color](../enums/Type_reference.Color.html.md)\n- Missing\n'
    );
    expect(page).toContain('- Reference: ./Type_reference.Widget.html\n');
    expect(page).toContain('[Reference](./Type_reference.Widget.html#id)');
    expect(page).not.toContain('https://x/');
  });
});

describe('serializeGuide', () => {
  const mdPages = new Set([
    'documents/Overview.html.md',
    'documents/Guide.Legacy_(old).html.md',
    'interfaces/Type_reference.Widget.html.md',
  ]);
  const page = serializeGuide(GUIDES[0] as any, mdPages);

  it('adds the title as H1 and keeps no inline tags', () => {
    expect(page.startsWith('# Overview\n\n## Start\n')).toBe(true);
    expect(page).not.toContain('{@link');
  });

  it('renders symbol, member, and link-text links relative to the guide', () => {
    expect(page).toContain(
      'See [Widget](../interfaces/Type_reference.Widget.html.md), its [id](../interfaces/Type_reference.Widget.html.md#id), the [launcher](../interfaces/Type_reference.Widget.html.md)'
    );
  });

  it('rewrites resolved relative links and keeps unresolved ones as written', () => {
    expect(page).toContain('[Legacy](./Guide.Legacy_%28old%29.html.md)');
    expect(page).toContain('[demo](../../demo/index.html)');
  });

  it('keeps an existing H1 and renders unresolved links as text', () => {
    const child = serializeGuide(GUIDES[0].children[0] as any, mdPages);
    expect(child).toBe('# Legacy\n\nOld Gone\n');
  });
});

describe('findBrokenLinks', () => {
  const files = serializeLlmsFiles(RECORDS, GUIDES as any, META);

  it('passes when every link resolves to a written file or an existing page', () => {
    const html = new Set([
      'interfaces/Type_reference.Widget.html',
      'enums/Type_reference.Color.html',
      'functions/Type_reference.make.html',
    ]);
    expect(findBrokenLinks(files, (p) => html.has(p))).toEqual([]);
  });

  it('reports a dangling link, outside code, inside the output', () => {
    expect(
      findBrokenLinks(
        {
          'a/b.md':
            '[x](./gone.md#top) [y](../../up.html) [z](https://e.com) `[q](no.md)`',
        },
        () => false
      )
    ).toEqual([{ file: 'a/b.md', href: './gone.md#top' }]);
  });
});

describe('writeLlms', () => {
  function run(parts: any[]) {
    const out = mkdtempSync(join(tmpdir(), 'llms-'));
    const doc: any = { name: 'Guide', content: parts, children: [] };
    const project: any = {
      kind: 0x1,
      children: [],
      documents: [doc],
      files: {
        resolve: () => 'media-file',
        getName: () => 'missing.png',
        getReflectionPath: (): string | undefined => undefined,
      },
      getReflectionsByKind: () => [doc],
    };
    const errors: string[] = [];
    const app: any = {
      renderer: {
        router: {
          hasUrl: (r: any) => r === doc,
          getFullUrl: () => 'documents/Guide.html',
          getAnchor: (): string | undefined => undefined,
        },
      },
      options: { getValue: (): string[] => [] },
      logger: {
        error: (m: string) => errors.push(m),
        info: () => {},
        warn: () => {},
      },
    };
    writeLlms(app, { project, outputDirectory: out } as any, '1.0.0');
    const written = readFileSync(join(out, 'documents/Guide.html.md'), 'utf8');
    rmSync(out, { recursive: true, force: true });
    return { errors, written };
  }

  it('writes the guide copy and logs an error for a link that resolves to nothing', () => {
    const { errors, written } = run([
      text('![chart]('),
      { kind: 'relative-link', text: './chart.png', target: 1 },
      text(')'),
    ]);
    expect(written).toBe('# Guide\n\n![chart](../media/missing.png)\n');
    expect(errors).toEqual([
      'llmsPlugin: documents/Guide.html.md links to missing ../media/missing.png',
    ]);
  });

  it('logs nothing when every link resolves', () => {
    expect(run([text('Plain text.')]).errors).toEqual([]);
  });
});
