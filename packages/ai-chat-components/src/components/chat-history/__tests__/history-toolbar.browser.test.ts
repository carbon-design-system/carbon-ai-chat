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
import HistoryToolbar from '../src/history-toolbar.js';

function search(el: HistoryToolbar): Element {
  return el.shadowRoot!.querySelector('cds-search')!;
}

describe('history toolbar', function () {
  it('labels the search clear button "Clear search" by default', async () => {
    const el = await fixture<HistoryToolbar>(
      html`<cds-aichat-history-toolbar></cds-aichat-history-toolbar>`
    );
    expect(search(el).getAttribute('close-button-label-text')).to.equal(
      'Clear search'
    );
  });

  it('labels the search clear button from searchAttributes', async () => {
    const el = await fixture<HistoryToolbar>(
      html`<cds-aichat-history-toolbar
        .searchAttributes=${{
          'close-button-label-text': 'Clear',
        }}></cds-aichat-history-toolbar>`
    );
    expect(search(el).getAttribute('close-button-label-text')).to.equal(
      'Clear'
    );
  });
});
