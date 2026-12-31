/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import '../../aichat-markdown/index.js';

import { expect, fixture, html, waitUntil } from '@open-wc/testing';

const CODE = '```js\nconst answer = 42;\n```\n';

async function renderMarkdown(style = '') {
  const markdown = await fixture<HTMLElement>(html`
    <cds-aichat-markdown style=${style} .markdown=${CODE}></cds-aichat-markdown>
  `);
  const find = () =>
    markdown.shadowRoot?.querySelector<
      HTMLElement & { updateComplete: Promise<unknown> }
    >('cds-aichat-code-snippet');
  await waitUntil(find, 'code snippet did not render');
  const snippet = find()!;
  await snippet.updateComplete;
  return { markdown, snippet };
}

describe('markdown code block card', () => {
  it('frames the snippet in a flush Carbon card body', async () => {
    const { markdown, snippet } = await renderMarkdown();
    const body = snippet.parentElement!;
    expect(body.localName).to.equal('cds-card-body');
    expect(body.hasAttribute('is-flush')).to.equal(true);
    expect(body.parentElement!.localName).to.equal('cds-card');
    expect(markdown.shadowRoot!.querySelector('cds-aichat-card')).to.equal(
      null
    );
    expect(customElements.get('cds-card')).to.not.equal(undefined);
  });

  // The markdown host sets the corner values its blocks read, and a host can
  // override them there. The card between them adds none of its own.
  it('lets a corner value set above the card reach the snippet', async () => {
    const { snippet } = await renderMarkdown(
      '--cds-aichat-border-radius-start-start: 12px'
    );
    const surface = snippet.shadowRoot!.querySelector<HTMLElement>(
      '.cds-aichat--snippet'
    )!;
    // The rounding mixin subtracts 1px from the value it reads.
    expect(getComputedStyle(surface).borderStartStartRadius).to.equal('11px');
  });
});
