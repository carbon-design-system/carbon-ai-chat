/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Unit tests for docs/typedoc/releaseSitePlugin.js: the release check, the
 * canonical URL builder, and the plugin wiring against a stand-in app.
 * `typedoc` is mocked to the two names the plugin imports.
 */

jest.mock('typedoc', () => ({
  Converter: { EVENT_BEGIN: 'begin' },
  JSX: {
    Fragment: 'fragment',
    createElement: (tag: string, props: object | null) => ({ tag, props }),
  },
}));

import { join } from 'node:path';

import {
  canonicalUrl,
  HOSTED_BASE_URL,
  isFullRelease,
  load,
} from '../../../docs/typedoc/releaseSitePlugin';

describe('isFullRelease', () => {
  it.each([
    ['2.0.0', '1.16.0', undefined, true],
    ['2.0.0-rc.3', '1.17.0', undefined, false],
    ['2.0.0', '1.17.0-rc.0', undefined, false],
    ['2.0.0-alpha.1', '1.17.0-alpha.1', undefined, false],
    ['2.0.0', '1.16.0', '2.0.0-rc.1', false],
    ['2.0.0-rc.3', '1.17.0-rc.0', '2.0.0', true],
    ['2.0.0', '1.16.0', '', true],
    ['2.0.0+sha-abc', '1.16.0', undefined, true],
    ['2.0.0-rc.1+sha-abc', '1.16.0', undefined, false],
  ])('(%s, %s, override %s) is %s', (chat, components, override, expected) => {
    expect(isFullRelease(chat, components, override)).toBe(expected);
  });
});

describe('canonicalUrl', () => {
  it('resolves a page against the tag/latest base', () => {
    expect(
      canonicalUrl('interfaces/Type_reference.Foo.html', HOSTED_BASE_URL)
    ).toBe(
      'https://chat.carbondesignsystem.com/tag/latest/docs/interfaces/Type_reference.Foo.html'
    );
  });

  it('keeps the parentheses a guide title puts in its file name, as the sitemap does', () => {
    expect(
      canonicalUrl(
        'documents/Server_communication.Adding_messages_(legacy).html',
        HOSTED_BASE_URL
      )
    ).toBe(
      'https://chat.carbondesignsystem.com/tag/latest/docs/documents/Server_communication.Adding_messages_(legacy).html'
    );
  });
});

describe('load', () => {
  const ENTRY = join(__dirname, '../../../src/aiChatEntry.tsx');
  const saved = process.env.DOCS_RELEASE_VERSION;

  afterEach(() => {
    if (saved === undefined) {
      delete process.env.DOCS_RELEASE_VERSION;
    } else {
      process.env.DOCS_RELEASE_VERSION = saved;
    }
  });

  function setup({ begin = true } = {}) {
    const values: Record<string, unknown> = { entryPoints: [ENTRY] };
    const options = {
      getValue: (name: string) => values[name],
      setValue: (name: string, value: unknown) => {
        values[name] = value;
      },
    };
    const converterEvents: string[] = [];
    const hookNames: string[] = [];
    let onBegin: () => void = () => {};
    let headBegin: (context: any) => any = () => undefined;
    load({
      options,
      converter: {
        on: (event: string, fn: () => void) => {
          converterEvents.push(event);
          onBegin = fn;
        },
      },
      renderer: {
        hooks: {
          on: (name: string, fn: (context: any) => any) => {
            hookNames.push(name);
            headBegin = fn;
          },
        },
      },
    });
    // 'begin' is the mocked Converter.EVENT_BEGIN.
    expect(converterEvents).toEqual(['begin']);
    expect(hookNames).toEqual(['head.begin']);
    if (begin) {
      onBegin();
    }
    const head = (url: string) => headBegin({ options, page: { url } });
    return { values, head };
  }

  it('sets hostedBaseUrl and a canonical link on a full release', () => {
    process.env.DOCS_RELEASE_VERSION = '2.0.0';
    const { values, head } = setup();
    expect(values.hostedBaseUrl).toBe(HOSTED_BASE_URL);
    expect(head('enums/Type_reference.Color.html')).toEqual({
      tag: 'link',
      props: {
        rel: 'canonical',
        href: `${HOSTED_BASE_URL}enums/Type_reference.Color.html`,
      },
    });
  });

  it("leaves index.html to TypeDoc's own canonical", () => {
    process.env.DOCS_RELEASE_VERSION = '2.0.0';
    expect(setup().head('index.html')).toEqual({
      tag: 'fragment',
      props: null,
    });
  });

  it('sets a noindex meta instead of either on a prerelease', () => {
    process.env.DOCS_RELEASE_VERSION = '2.0.0-rc.1';
    const { values, head } = setup();
    const noindex = {
      tag: 'meta',
      props: { name: 'robots', content: 'noindex' },
    };
    expect(values.hostedBaseUrl).toBeUndefined();
    expect(head('enums/Type_reference.Color.html')).toEqual(noindex);
    expect(head('index.html')).toEqual(noindex);
  });

  it('sets a noindex meta when Converter begin never fires', () => {
    process.env.DOCS_RELEASE_VERSION = '2.0.0';
    expect(
      setup({ begin: false }).head('enums/Type_reference.Color.html')
    ).toEqual({
      tag: 'meta',
      props: { name: 'robots', content: 'noindex' },
    });
  });

  it('reads both package versions when nothing overrides them', () => {
    delete process.env.DOCS_RELEASE_VERSION;
    expect(() => setup()).not.toThrow();
  });
});
