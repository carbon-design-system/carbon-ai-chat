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
    expect(search(toolbar).getAttribute('label-text')).to.equal(
      'Search chat history'
    );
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

describe('cds-aichat-history-toolbar boolean and unset searchAttributes', () => {
  function search(toolbar: CDSAIChatHistoryToolbar) {
    return toolbar.shadowRoot!.querySelector('cds-search')!;
  }

  it('leaves a boolean attribute off when its value is false', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, { disabled: false });
    expect(search(toolbar).hasAttribute('disabled')).to.be.false;
  });

  it('sets a boolean attribute to an empty string when its value is true', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, { disabled: true });
    expect(search(toolbar).getAttribute('disabled')).to.equal('');

    await setSearchAttributes(toolbar, { disabled: false });
    expect(search(toolbar).hasAttribute('disabled')).to.be.false;
  });

  it('removes an attribute whose key is kept with an undefined value', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, { placeholder: 'Search chats' });

    await setSearchAttributes(toolbar, { placeholder: undefined });
    expect(search(toolbar).hasAttribute('placeholder')).to.be.false;
  });

  it('removes an attribute whose key is kept with a null value', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, { placeholder: 'Search chats' });

    await setSearchAttributes(toolbar, {
      placeholder: null as unknown as string,
    });
    expect(search(toolbar).hasAttribute('placeholder')).to.be.false;
  });
});

describe('cds-aichat-history-toolbar autofocus', () => {
  function search(toolbar: CDSAIChatHistoryToolbar) {
    return toolbar.shadowRoot!.querySelector('cds-search')!;
  }

  async function searchInput(toolbar: CDSAIChatHistoryToolbar) {
    const searchElement = search(toolbar) as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await searchElement.updateComplete;
    return searchElement.shadowRoot!.querySelector('input')!;
  }

  it('leaves autofocus off the search when autofocus is unset', async () => {
    const toolbar = await renderToolbar();
    expect(search(toolbar).hasAttribute('autofocus')).to.be.false;
    expect((await searchInput(toolbar)).hasAttribute('autofocus')).to.be.false;
  });

  it('leaves autofocus off the search when autofocus is false', async () => {
    const toolbar = await renderToolbar();
    toolbar.autofocus = false;
    await toolbar.updateComplete;
    expect(search(toolbar).hasAttribute('autofocus')).to.be.false;
    expect((await searchInput(toolbar)).hasAttribute('autofocus')).to.be.false;
  });

  it('turns autofocus on for the search when autofocus is true', async () => {
    const toolbar = await renderToolbar();
    toolbar.autofocus = true;
    await toolbar.updateComplete;
    expect(search(toolbar).getAttribute('autofocus')).to.equal('');
    expect((await searchInput(toolbar)).hasAttribute('autofocus')).to.be.true;

    toolbar.autofocus = false;
    await toolbar.updateComplete;
    expect(search(toolbar).hasAttribute('autofocus')).to.be.false;
  });
});

describe('cds-aichat-history-toolbar search label', () => {
  async function searchInput(toolbar: CDSAIChatHistoryToolbar) {
    const searchElement = toolbar.shadowRoot!.querySelector(
      'cds-search'
    ) as HTMLElement & { updateComplete: Promise<boolean> };
    await searchElement.updateComplete;
    return searchElement.shadowRoot!.querySelector('input')!;
  }

  /**
   * Returns the text of the labels tied to the input, which is where its
   * accessible name comes from before the browser falls back to the
   * placeholder.
   */
  async function inputLabel(toolbar: CDSAIChatHistoryToolbar) {
    const input = await searchInput(toolbar);
    return Array.from(input.labels ?? [])
      .map((label) => label.textContent?.trim() ?? '')
      .join(' ')
      .trim();
  }

  it('names the search input with a label, not the placeholder', async () => {
    const toolbar = await renderToolbar();
    const input = await searchInput(toolbar);
    const label = await inputLabel(toolbar);

    expect(label).to.equal('Search chat history');
    expect(label).not.to.equal(input.placeholder);
    expect(input.hasAttribute('aria-label')).to.be.false;
  });

  it('uses the search-label-text attribute for the label', async () => {
    const toolbar = await fixture<CDSAIChatHistoryToolbar>(
      html`<cds-aichat-history-toolbar
        search-label-text="Search conversations"></cds-aichat-history-toolbar>`
    );
    expect(await inputLabel(toolbar)).to.equal('Search conversations');
  });

  it('uses the searchAttributes label while it is set', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, { 'label-text': 'Find a chat' });
    expect(await inputLabel(toolbar)).to.equal('Find a chat');
  });

  it('uses the default label when searchAttributes sets an empty one', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, { 'label-text': '' });
    expect(await inputLabel(toolbar)).to.equal('Search chat history');
  });

  it('uses the search-label-text label when searchAttributes sets an empty one', async () => {
    const toolbar = await fixture<CDSAIChatHistoryToolbar>(
      html`<cds-aichat-history-toolbar
        search-label-text="Search conversations"></cds-aichat-history-toolbar>`
    );
    await setSearchAttributes(toolbar, { 'label-text': '' });
    expect(await inputLabel(toolbar)).to.equal('Search conversations');
  });

  it('keeps the default label when searchAttributes sets only other attributes', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, { placeholder: 'Search chats' });
    expect(await inputLabel(toolbar)).to.equal('Search chat history');
  });

  it('restores the default label after searchAttributes drops it', async () => {
    const toolbar = await renderToolbar();
    await setSearchAttributes(toolbar, { 'label-text': 'Find a chat' });
    await setSearchAttributes(toolbar, { placeholder: 'Search chats' });
    expect(await inputLabel(toolbar)).to.equal('Search chat history');

    await setSearchAttributes(toolbar, { 'label-text': 'Find a chat' });
    await setSearchAttributes(toolbar, undefined);
    expect(await inputLabel(toolbar)).to.equal('Search chat history');
  });
});
