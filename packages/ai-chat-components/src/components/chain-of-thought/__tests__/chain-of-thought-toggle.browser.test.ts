/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, oneEvent } from '@open-wc/testing';
import '../index.js';
import ChainOfThoughtToggle from '../src/chain-of-thought-toggle.js';

function toggleButton(el: ChainOfThoughtToggle): HTMLButtonElement {
  return el.shadowRoot!.querySelector('button')!;
}

describe('chain-of-thought toggle', function () {
  it('marks the button expanded or collapsed as the panel opens and closes', async () => {
    const el = await fixture<ChainOfThoughtToggle>(
      html`<cds-aichat-chain-of-thought-toggle></cds-aichat-chain-of-thought-toggle>`
    );
    expect(toggleButton(el).getAttribute('aria-expanded')).to.equal('false');
    toggleButton(el).click();
    await el.updateComplete;
    expect(toggleButton(el).getAttribute('aria-expanded')).to.equal('true');
    toggleButton(el).click();
    await el.updateComplete;
    expect(toggleButton(el).getAttribute('aria-expanded')).to.equal('false');
  });

  it('fires chain-of-thought-toggle with only the next open state', async () => {
    const el = await fixture<ChainOfThoughtToggle>(
      html`<cds-aichat-chain-of-thought-toggle></cds-aichat-chain-of-thought-toggle>`
    );
    const toggled = oneEvent(el, 'chain-of-thought-toggle');
    toggleButton(el).click();
    const event = await toggled;
    expect(event.detail).to.deep.equal({ open: true });
    expect(event.bubbles).to.equal(true);
    expect(event.composed).to.equal(true);
  });
});
