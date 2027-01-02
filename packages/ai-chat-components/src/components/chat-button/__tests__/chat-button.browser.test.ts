/**
 * @license
 *
 * Copyright IBM Corp. 2025, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, waitUntil } from '@open-wc/testing';
import { emulateMedia, sendKeys } from '../../../__tests__/browser/input.js';
import '../index.js';
import ChatButton from '../src/chat-button.js';

function innerButton(el: ChatButton): HTMLButtonElement {
  return el.shadowRoot!.querySelector('button')!;
}

// scope for testing: test only cds-aichat-button specific functionality, no need to test cds-button functionality.
describe('chat-button', function () {
  it('should render with cds-aichat-button minimum attributes', async () => {
    const el = await fixture<ChatButton>(
      html`<cds-aichat-button> button </cds-aichat-button>`
    );

    expect(el.getAttribute('kind')).to.equal('primary');
    expect(el.getAttribute('size')).to.equal('lg');
  });

  describe('quick action selected', function () {
    it('should not fire click events when isSelected=true', async () => {
      let clicked = 0;
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button
          is-quick-action
          ?isSelected="${true}"
          @click="${() => clicked++}">
          quick action
        </cds-aichat-button>`
      );

      await el.updateComplete;
      el.click();
      expect(clicked).to.equal(0);
    });

    it('should fire click events when isSelected=false', async () => {
      let clicked = 0;
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button
          is-quick-action
          ?isSelected="${false}"
          @click="${() => clicked++}">
          quick action
        </cds-aichat-button>`
      );

      await el.updateComplete;
      el.click();
      expect(clicked).to.equal(1);
    });

    it('should keep a selected quick action in the accessibility tree as pressed and unavailable, without touching disabled', async () => {
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button is-quick-action ?isSelected="${true}">
          quick action
        </cds-aichat-button>`
      );

      await el.updateComplete;
      const button = innerButton(el);
      expect(el.inert).to.be.false;
      expect(el.hasAttribute('inert')).to.be.false;
      expect(el.hasAttribute('data-is-selected')).to.be.true;
      expect(button.getAttribute('aria-pressed')).to.equal('true');
      expect(button.getAttribute('aria-disabled')).to.equal('true');
      expect(el.disabled).to.be.false;
      expect(el.hasAttribute('disabled')).to.be.false;
      expect(button.disabled).to.be.false;
    });

    it('should not fire click events when the inner button of a selected quick action is clicked', async () => {
      let clicked = 0;
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button
          is-quick-action
          ?isSelected="${true}"
          @click="${() => clicked++}">
          quick action
        </cds-aichat-button>`
      );

      await el.updateComplete;
      innerButton(el).click();
      expect(clicked).to.equal(0);
    });

    it('should leave aria-pressed and aria-disabled unset on an unselected quick action', async () => {
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button is-quick-action>
          quick action
        </cds-aichat-button>`
      );

      await el.updateComplete;
      const button = innerButton(el);
      expect(button.hasAttribute('aria-pressed')).to.be.false;
      expect(button.hasAttribute('aria-disabled')).to.be.false;
    });

    it('should leave aria-pressed and aria-disabled unset on a selected button that is not a quick action', async () => {
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button ?isSelected="${true}">
          button
        </cds-aichat-button>`
      );

      await el.updateComplete;
      const button = innerButton(el);
      expect(button.hasAttribute('aria-pressed')).to.be.false;
      expect(button.hasAttribute('aria-disabled')).to.be.false;
    });

    it('should skip a selected quick action in the tab order and ignore Enter and Space on it', async () => {
      let clicked = 0;
      const container = await fixture<HTMLDivElement>(
        html`<div>
          <button>before</button>
          <cds-aichat-button
            is-quick-action
            ?isSelected="${true}"
            @click="${() => clicked++}">
            chosen
          </cds-aichat-button>
          <cds-aichat-button is-quick-action>other</cds-aichat-button>
        </div>`
      );
      const [chosen, other] = Array.from(
        container.querySelectorAll<ChatButton>('cds-aichat-button')
      );
      await chosen.updateComplete;
      await other.updateComplete;

      container.querySelector('button')!.focus();
      await sendKeys({ press: 'Tab' });
      expect(document.activeElement).to.equal(other);

      // Still focusable by script, as a screen reader's cursor can reach it.
      const button = innerButton(chosen);
      button.focus();
      expect(chosen.shadowRoot!.activeElement).to.equal(button);
      await sendKeys({ press: 'Enter' });
      await sendKeys({ press: 'Space' });
      expect(clicked).to.equal(0);
    });

    it('should set a role with a late selection, so WebKit reports it as pressed', async () => {
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button is-quick-action>
          quick action
        </cds-aichat-button>`
      );
      await el.updateComplete;
      const button = innerButton(el);
      expect(button.hasAttribute('role')).to.be.false;

      el.isSelected = true;
      await el.updateComplete;
      expect(button.getAttribute('aria-pressed')).to.equal('true');
      expect(button.getAttribute('role')).to.equal('button');

      el.isSelected = false;
      await el.updateComplete;
      expect(button.hasAttribute('role')).to.be.false;
    });

    it('should keep soft-disabled quick actions in the tab order and ignore clicks, Enter, and Space on them', async () => {
      let clicked = 0;
      const container = await fixture<HTMLDivElement>(
        html`<div @click="${() => clicked++}">
          <cds-aichat-button is-quick-action .softDisabled="${true}">
            first
          </cds-aichat-button>
          <cds-aichat-button
            is-quick-action
            .softDisabled="${true}"
            ?isSelected="${true}">
            chosen
          </cds-aichat-button>
        </div>`
      );
      const [first, chosen] = Array.from(
        container.querySelectorAll<ChatButton>('cds-aichat-button')
      );
      await first.updateComplete;
      await chosen.updateComplete;
      expect(innerButton(first).getAttribute('aria-disabled')).to.equal('true');
      expect(innerButton(first).hasAttribute('aria-pressed')).to.be.false;
      expect(innerButton(first).disabled).to.be.false;
      expect(innerButton(chosen).getAttribute('aria-pressed')).to.equal('true');

      innerButton(first).focus();
      await sendKeys({ press: 'Enter' });
      await sendKeys({ press: 'Space' });
      await sendKeys({ press: 'Tab' });
      expect(document.activeElement).to.equal(chosen);
      await sendKeys({ press: 'Enter' });
      await sendKeys({ press: 'Space' });
      first.click();
      innerButton(chosen).click();
      expect(clicked).to.equal(0);
    });

    it('should let disabled win over softDisabled and clear aria-disabled with softDisabled', async () => {
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button
          is-quick-action
          disabled
          .softDisabled="${true}">
          quick action
        </cds-aichat-button>`
      );
      await el.updateComplete;
      expect(el.tabIndex).to.equal(-1);
      expect(innerButton(el).disabled).to.be.true;

      el.disabled = false;
      await el.updateComplete;
      expect(el.tabIndex).to.equal(0);
      expect(innerButton(el).getAttribute('aria-disabled')).to.equal('true');

      el.softDisabled = false;
      await el.updateComplete;
      expect(innerButton(el).hasAttribute('aria-disabled')).to.be.false;
    });

    it('should ignore softDisabled on a button that is not a quick action', async () => {
      let clicked = 0;
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button
          .softDisabled="${true}"
          @click="${() => clicked++}">
          button
        </cds-aichat-button>`
      );
      await el.updateComplete;
      innerButton(el).click();
      expect(clicked).to.equal(1);
      expect(innerButton(el).hasAttribute('aria-disabled')).to.be.false;
    });

    it('should keep a selected link quick action inert, since its link would still open', async () => {
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button is-quick-action href="#chosen-link">
          link
        </cds-aichat-button>`
      );
      await el.updateComplete;
      expect(el.inert).to.be.false;

      el.isSelected = true;
      await el.updateComplete;
      expect(el.inert).to.be.true;
      el.shadowRoot!.querySelector('a')!.focus();
      await sendKeys({ press: 'Enter' });
      expect(location.hash).to.not.equal('#chosen-link');

      el.href = '';
      await el.updateComplete;
      expect(el.inert).to.be.false;
    });

    it('should use the disabled system color in forced colors when it is only aria-disabled', async () => {
      const container = await fixture<HTMLDivElement>(
        html`<div>
          <span style="color: GrayText">reference</span>
          <cds-aichat-button is-quick-action .softDisabled="${true}">
            other
          </cds-aichat-button>
          <cds-aichat-button is-quick-action ?isSelected="${true}">
            chosen
          </cds-aichat-button>
        </div>`
      );
      const hosts = Array.from(
        container.querySelectorAll<ChatButton>('cds-aichat-button')
      );
      await Promise.all(hosts.map((host) => host.updateComplete));
      const grayed = () => {
        const gray = getComputedStyle(container.querySelector('span')!).color;
        return hosts.map((host) => {
          const { color, borderTopColor } = getComputedStyle(innerButton(host));
          return color === gray && borderTopColor === gray;
        });
      };
      expect(grayed()).to.deep.equal([false, false]);
      await emulateMedia({ forcedColors: 'active' });
      try {
        // The border color changes over a transition.
        await waitUntil(() => grayed().every(Boolean));
      } finally {
        await emulateMedia({ forcedColors: 'none' });
      }
    });

    it('should have tabIndex=-1 when isSelected=true and restore to 0 when de-selected', async () => {
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button is-quick-action ?isSelected="${true}">
          quick action
        </cds-aichat-button>`
      );

      await el.updateComplete;
      expect(el.tabIndex).to.equal(-1);

      el.isSelected = false;
      await el.updateComplete;
      expect(el.tabIndex).to.equal(0);
    });

    it('should clear data-is-selected, aria-pressed, and aria-disabled when isSelected clears', async () => {
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button is-quick-action ?isSelected="${true}">
          quick action
        </cds-aichat-button>`
      );

      await el.updateComplete;

      el.isSelected = false;
      await el.updateComplete;
      const button = innerButton(el);
      expect(el.inert).to.be.false;
      expect(el.hasAttribute('data-is-selected')).to.be.false;
      expect(button.hasAttribute('aria-pressed')).to.be.false;
      expect(button.hasAttribute('aria-disabled')).to.be.false;
    });

    it('should preserve consumer disabled=true when isSelected clears', async () => {
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button
          is-quick-action
          ?disabled="${true}"
          ?isSelected="${true}">
          quick action
        </cds-aichat-button>`
      );

      await el.updateComplete;
      expect(el.disabled).to.be.true;
      expect(el.hasAttribute('data-is-selected')).to.be.true;

      el.isSelected = false;
      await el.updateComplete;
      expect(el.disabled).to.be.true;
      expect(el.hasAttribute('data-is-selected')).to.be.false;
    });

    it('should preserve consumer disabled=true when set while isSelected=true then isSelected clears', async () => {
      const el = await fixture<ChatButton>(
        html`<cds-aichat-button is-quick-action ?isSelected="${true}">
          quick action
        </cds-aichat-button>`
      );

      await el.updateComplete;

      el.disabled = true;
      await el.updateComplete;

      el.isSelected = false;
      await el.updateComplete;
      expect(el.disabled).to.be.true;
      expect(el.hasAttribute('data-is-selected')).to.be.false;
    });
  });
});
