/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect } from '@open-wc/testing';
import '../index.js';
import type CDSAIChatHistoryToolbar from '../src/history-toolbar.js';

const LABEL = 'close-button-label-text';

async function renderToolbar(closeButtonLabelText?: string) {
  const toolbar = await fixture<CDSAIChatHistoryToolbar>(
    closeButtonLabelText === undefined
      ? html`<cds-aichat-history-toolbar></cds-aichat-history-toolbar>`
      : html`<cds-aichat-history-toolbar
          close-button-label-text=${closeButtonLabelText}></cds-aichat-history-toolbar>`
  );
  return toolbar;
}

function searchLabel(toolbar: CDSAIChatHistoryToolbar) {
  return toolbar.shadowRoot!.querySelector('cds-search')!.getAttribute(LABEL);
}

async function setSearchAttributes(
  toolbar: CDSAIChatHistoryToolbar,
  searchAttributes: CDSAIChatHistoryToolbar['searchAttributes']
) {
  toolbar.searchAttributes = searchAttributes;
  await toolbar.updateComplete;
}

describe('cds-aichat-history-toolbar clear button label', () => {
  it('uses the default label when nothing sets one', async () => {
    const toolbar = await renderToolbar();
    expect(searchLabel(toolbar)).to.equal('Clear search');

    await setSearchAttributes(toolbar, { placeholder: 'Search' });
    expect(searchLabel(toolbar)).to.equal('Clear search');
  });

  it('uses the searchAttributes label while it is set', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, { [LABEL]: 'Erase' });
    expect(searchLabel(toolbar)).to.equal('Erase');
  });

  it('restores the default label after searchAttributes drops it', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, { [LABEL]: 'Erase' });
    await setSearchAttributes(toolbar, { placeholder: 'Search' });
    expect(searchLabel(toolbar)).to.equal('Clear search');

    await setSearchAttributes(toolbar, { [LABEL]: 'Erase' });
    await setSearchAttributes(toolbar, undefined);
    expect(searchLabel(toolbar)).to.equal('Clear search');
  });

  it('restores the configured label after searchAttributes drops it', async () => {
    const toolbar = await renderToolbar('Reset search');
    expect(searchLabel(toolbar)).to.equal('Reset search');

    await setSearchAttributes(toolbar, { [LABEL]: 'Erase' });
    expect(searchLabel(toolbar)).to.equal('Erase');

    await setSearchAttributes(toolbar, { placeholder: 'Search' });
    expect(searchLabel(toolbar)).to.equal('Reset search');
  });
});

describe('cds-aichat-history-toolbar searchAttributes', () => {
  function search(toolbar: CDSAIChatHistoryToolbar) {
    return toolbar.shadowRoot!.querySelector('cds-search')!;
  }

  it('removes the attributes it set once searchAttributes is undefined', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, {
      placeholder: 'Search chats',
      'label-text': 'Chat search',
    });
    expect(search(toolbar).getAttribute('placeholder')).to.equal(
      'Search chats'
    );
    expect(search(toolbar).getAttribute('label-text')).to.equal('Chat search');

    await setSearchAttributes(toolbar, undefined);
    expect(search(toolbar).hasAttribute('placeholder')).to.be.false;
    expect(search(toolbar).hasAttribute('label-text')).to.be.false;
    expect(searchLabel(toolbar)).to.equal('Clear search');
  });

  it('removes the attributes a new searchAttributes object leaves out', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, {
      placeholder: 'Search chats',
      'label-text': 'Chat search',
    });

    await setSearchAttributes(toolbar, { 'label-text': 'Find a chat' });
    expect(search(toolbar).hasAttribute('placeholder')).to.be.false;
    expect(search(toolbar).getAttribute('label-text')).to.equal('Find a chat');
  });

  it('applies searchAttributes set again after undefined', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, { placeholder: 'Search chats' });
    await setSearchAttributes(toolbar, undefined);

    await setSearchAttributes(toolbar, { placeholder: 'Search chats' });
    expect(search(toolbar).getAttribute('placeholder')).to.equal(
      'Search chats'
    );
  });
});
