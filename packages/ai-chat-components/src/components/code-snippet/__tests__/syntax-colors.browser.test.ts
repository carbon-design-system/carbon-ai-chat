/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, waitUntil } from '@open-wc/testing';
import '../index.js';
import '../../card/index.js';
import { emulateMedia } from '../../../__tests__/browser/input.js';
import type CDSAIChatCodeSnippet from '../src/code-snippet.js';

// Carbon's `syntax-definition-keyword` in the white/g10 and g90/g100 palettes.
const LIGHT_KEYWORD = 'rgb(0, 83, 154)';
const DARK_KEYWORD = 'rgb(51, 177, 255)';
// Carbon's `syntax-inserted` in the same two palettes.
const LIGHT_INSERTED = 'rgb(167, 240, 186)';
const DARK_INSERTED = 'rgb(25, 128, 56)';

const DARK_TOKENS =
  '--cds-color-scheme: dark; --cds-chat-shell-background: #262626; --cds-text-primary: #f4f4f4;';

async function renderSnippet(
  wrapperStyle: string,
  code: string,
  language = 'javascript',
  snippetStyle = ''
) {
  const wrapper = await fixture<HTMLDivElement>(html`
    <div style=${wrapperStyle}>
      <cds-aichat-code-snippet
        highlight
        style=${snippetStyle}
        language=${language}
        .code=${code}></cds-aichat-code-snippet>
    </div>
  `);
  const snippet = wrapper.querySelector(
    'cds-aichat-code-snippet'
  ) as CDSAIChatCodeSnippet;
  await snippet.updateComplete;
  return snippet;
}

function lines(snippet: CDSAIChatCodeSnippet) {
  return Array.from(
    snippet.shadowRoot!.querySelectorAll<HTMLElement>('.cm-line')
  );
}

function spans(snippet: CDSAIChatCodeSnippet) {
  return lines(snippet).flatMap((line) =>
    Array.from(line.querySelectorAll<HTMLElement>('span'))
  );
}

/** The highlighted span whose text is `text`, once the language has loaded. */
async function highlightedSpan(snippet: CDSAIChatCodeSnippet, text: string) {
  let found: HTMLElement | undefined;
  await waitUntil(
    () => {
      found = spans(snippet).find((span) => span.textContent === text);
      return !!found;
    },
    `no highlighted "${text}" span`,
    { timeout: 5000 }
  );
  return found!;
}

function colorOf(element: Element) {
  return getComputedStyle(element).color;
}

/** The first non-transparent background at or above `element`, across shadow roots. */
function paintedBackground(element: Element): string {
  let node: Element | null = element;
  while (node) {
    const background = getComputedStyle(node).backgroundColor;
    if (parseColor(background)[3] > 0) {
      return background;
    }
    node =
      node.parentElement ??
      ((node.getRootNode() as ShadowRoot).host as Element | undefined) ??
      null;
  }
  return 'rgb(255, 255, 255)';
}

function parseColor(value: string): [number, number, number, number] {
  const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
  const [r = 0, g = 0, b = 0, a = 1] = parts;
  return [r, g, b, value.startsWith('rgba') ? a : 1];
}

function luminance(value: string) {
  const [r, g, b] = parseColor(value)
    .slice(0, 3)
    .map((channel) => {
      const c = channel / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string) {
  const [light, dark] = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a
  );
  return (light + 0.05) / (dark + 0.05);
}

describe('code snippet syntax colors', function () {
  afterEach(async () => {
    document.head
      .querySelectorAll('meta[name="color-scheme"]')
      .forEach((meta) => meta.remove());
    await emulateMedia({ colorScheme: null });
  });

  describe('layout', () => {
    it('displays as a block', async () => {
      const snippet = await renderSnippet('', 'const answer = 42;');
      expect(getComputedStyle(snippet).display).to.equal('block');
    });

    it('rounds its header inside a card', async () => {
      const card = await fixture<HTMLElement>(html`
        <cds-aichat-card is-flush>
          <div slot="body">
            <cds-aichat-code-snippet
              language="javascript"
              code="const answer = 42;"></cds-aichat-code-snippet>
          </div>
        </cds-aichat-card>
      `);
      const snippet = card.querySelector(
        'cds-aichat-code-snippet'
      ) as CDSAIChatCodeSnippet;
      await snippet.updateComplete;
      const header = snippet.shadowRoot!.querySelector('[data-rounded="top"]');
      expect(header).to.exist;
      expect(
        parseFloat(getComputedStyle(header!).borderStartStartRadius)
      ).to.be.greaterThan(0);
    });
  });

  describe('theme', () => {
    it('uses a syntax token set on an ancestor', async () => {
      const snippet = await renderSnippet(
        '--cds-syntax-definition-keyword: rgb(1, 2, 3); --cds-color-scheme: light;',
        'const answer = 42;'
      );
      const keyword = await highlightedSpan(snippet, 'const');
      expect(colorOf(keyword)).to.equal('rgb(1, 2, 3)');
    });

    it('uses the dark palette when the color scheme token is dark', async () => {
      const snippet = await renderSnippet(
        '--cds-color-scheme: dark;',
        'const answer = 42;'
      );
      const keyword = await highlightedSpan(snippet, 'const');
      expect(colorOf(keyword)).to.equal(DARK_KEYWORD);
    });

    it('uses the light palette with no tokens', async () => {
      const snippet = await renderSnippet('', 'const answer = 42;');
      const keyword = await highlightedSpan(snippet, 'const');
      expect(colorOf(keyword)).to.equal(LIGHT_KEYWORD);
    });

    it('ignores a data-theme attribute on an ancestor', async () => {
      const wrapper = await fixture<HTMLDivElement>(html`
        <div data-theme="g90">
          <cds-aichat-code-snippet
            highlight
            language="javascript"
            code="const answer = 42;"></cds-aichat-code-snippet>
        </div>
      `);
      const snippet = wrapper.querySelector(
        'cds-aichat-code-snippet'
      ) as CDSAIChatCodeSnippet;
      const keyword = await highlightedSpan(snippet, 'const');
      expect(colorOf(keyword)).to.equal(LIGHT_KEYWORD);
    });

    it('prefers a syntax token set on the element over an ancestor', async () => {
      const snippet = await renderSnippet(
        '--cds-syntax-definition-keyword: rgb(1, 2, 3);',
        'const answer = 42;',
        'javascript',
        '--cds-syntax-definition-keyword: rgb(4, 5, 6);'
      );
      const keyword = await highlightedSpan(snippet, 'const');
      expect(colorOf(keyword)).to.equal('rgb(4, 5, 6)');
    });

    it('colors inserted diff lines in both palettes', async () => {
      const diff = '+added line\n-removed line';
      const light = await renderSnippet('', diff, 'diff');
      await waitUntil(
        () => !!light.shadowRoot!.querySelector('.cm-diff-line-inserted'),
        'no inserted line'
      );
      expect(
        getComputedStyle(
          light.shadowRoot!.querySelector('.cm-diff-line-inserted')!
        ).backgroundColor
      ).to.equal(LIGHT_INSERTED);

      const dark = await renderSnippet(DARK_TOKENS, diff, 'diff');
      await waitUntil(
        () => !!dark.shadowRoot!.querySelector('.cm-diff-line-inserted'),
        'no inserted line'
      );
      expect(
        getComputedStyle(
          dark.shadowRoot!.querySelector('.cm-diff-line-inserted')!
        ).backgroundColor
      ).to.equal(DARK_INSERTED);
    });
  });

  describe('contrast', () => {
    const sample = [
      '// Adds a fixed offset',
      'function add(value) {',
      '  return value + 42;',
      '}',
      'const label = "total";',
      'console.log(label, add(1));',
    ].join('\n');

    async function expectAA(wrapperStyle: string) {
      const snippet = await renderSnippet(wrapperStyle, sample);
      await highlightedSpan(snippet, 'function');
      const highlighted = spans(snippet).filter((span) =>
        span.textContent?.trim()
      );
      expect(highlighted.length).to.be.greaterThan(5);
      for (const span of highlighted) {
        const ratio = contrast(colorOf(span), paintedBackground(span));
        expect(
          ratio,
          `"${span.textContent}" ${colorOf(span)} on ${paintedBackground(span)}`
        ).to.be.at.least(4.5);
      }
    }

    it('meets AA contrast with no tokens', async () => {
      await expectAA('');
    });

    it('meets AA contrast with dark tokens', async () => {
      await expectAA(DARK_TOKENS);
    });

    it('meets AA contrast when only the page color scheme is dark', async () => {
      await expectAA('color-scheme: dark;');
    });

    it('meets AA contrast under a light-dark meta tag with a dark OS', async () => {
      const meta = document.createElement('meta');
      meta.name = 'color-scheme';
      meta.content = 'light dark';
      document.head.append(meta);
      await emulateMedia({ colorScheme: 'dark' });
      await expectAA('');
    });
  });
});
