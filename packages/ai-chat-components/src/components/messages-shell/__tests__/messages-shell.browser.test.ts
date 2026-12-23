/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { fixture, html, expect, oneEvent, aTimeout } from '@open-wc/testing';
import { sendKeys } from '../../../__tests__/browser/input.js';
import prefix from '../../../globals/settings.js';
import '../index.js';
import '../../message-item-shell/index.js';
import type CDSAIChatMessagesShell from '../src/messages-shell.js';
import type CDSAIChatMessageItemShell from '../../message-item-shell/src/message-item-shell.js';

const blockClass = `${prefix}-aichat-messages-shell`;
const scrollerSelector = `.${blockClass}__scroller`;
const handleSelector = `.${blockClass}__scroll-handle`;
const scrollEvent = `${blockClass}-scroll`;

/** Renders an empty shell and returns its shadow root. */
async function renderShell() {
  const el = await fixture<CDSAIChatMessagesShell>(
    html`<cds-aichat-messages-shell></cds-aichat-messages-shell>`
  );
  return el.shadowRoot!;
}

/** Renders a shell with both handles and returns the shell. */
function renderShellWithHandles() {
  return fixture<CDSAIChatMessagesShell>(html`
    <cds-aichat-messages-shell
      top-handle-label="Top"
      bottom-handle-label="Bottom">
    </cds-aichat-messages-shell>
  `);
}

/**
 * Renders a shell in a 200px-tall box so its content can overflow.
 * Pass the row height to control whether the content scrolls.
 */
async function renderInBox(rowHeight: number, extraContent = html``) {
  const box = await fixture<HTMLElement>(html`
    <div style="block-size:200px;inline-size:200px">
      <cds-aichat-messages-shell>
        <div style="block-size:${rowHeight}px"></div>
        ${extraContent}
      </cds-aichat-messages-shell>
    </div>
  `);
  const shell = box.querySelector<CDSAIChatMessagesShell>(
    'cds-aichat-messages-shell'
  )!;
  const scroller =
    shell.shadowRoot!.querySelector<HTMLElement>(scrollerSelector)!;
  return { shell, scroller };
}

/** Returns the position of each shadow-root child, to compare their order. */
function indexOfChildren(root: ShadowRoot) {
  const children = Array.from(root.children);
  const slotIndex = (name: string) =>
    children.findIndex(
      (child) => child.tagName === 'SLOT' && child.getAttribute('name') === name
    );
  return {
    children,
    notifications: slotIndex('notifications'),
    error: slotIndex('error'),
    scroller: children.findIndex((child) =>
      child.classList.contains(`${blockClass}__scroller`)
    ),
  };
}

describe(blockClass, () => {
  describe('layout', () => {
    it('renders all named slots in shadow DOM', async () => {
      const root = await renderShell();
      expect(root.querySelector('slot[name="notifications"]')).to.exist;
      expect(root.querySelector('slot:not([name])')).to.exist;
      expect(root.querySelector('slot[name="processing"]')).to.exist;
      expect(root.querySelector('slot[name="scroll-down"]')).to.exist;
      expect(root.querySelector('slot[name="error"]')).to.exist;
    });

    it('notifications slot is above the scroller', async () => {
      const order = indexOfChildren(await renderShell());
      expect(order.notifications).to.be.lessThan(order.scroller);
    });

    it('error slot is below the scroller', async () => {
      const order = indexOfChildren(await renderShell());
      expect(order.error).to.be.greaterThan(order.scroller);
    });

    it('default, processing, spacer, and scroll-down are inside the scroller', async () => {
      const root = await renderShell();
      const scroller = root.querySelector(scrollerSelector)!;
      expect(scroller.querySelector('slot:not([name])')).to.exist;
      expect(scroller.querySelector('slot[name="processing"]')).to.exist;
      expect(scroller.querySelector(`.${blockClass}__spacer`)).to.exist;
      expect(scroller.querySelector('slot[name="scroll-down"]')).to.exist;
    });

    it('keeps the processing slot height when its content is hidden', async () => {
      const el = await fixture(html`
        <cds-aichat-messages-shell>
          <div slot="processing" style="visibility:hidden">Typing</div>
        </cds-aichat-messages-shell>
      `);
      const slot = el.shadowRoot!.querySelector<HTMLElement>(
        'slot[name="processing"]'
      )!;
      expect(slot.getBoundingClientRect().height).to.be.greaterThan(0);
    });

    it('keeps the scroll-down slot inside the scroller while it scrolls', async () => {
      const { shell, scroller } = await renderInBox(
        600,
        html`<div slot="scroll-down" style="block-size:20px">Down</div>`
      );
      const control = shell.querySelector<HTMLElement>('[slot="scroll-down"]')!;

      // Scroll part of the way down. A sticky control stays in view, and a
      // control that is not sticky would move 150px up and out of view.
      scroller.scrollTop = 150;

      const scrollerRect = scroller.getBoundingClientRect();
      const controlRect = control.getBoundingClientRect();
      expect(controlRect.bottom).to.be.at.most(scrollerRect.bottom);
      expect(controlRect.top).to.be.at.least(scrollerRect.top);
    });
  });

  describe('scroll handles', () => {
    it('renders handles with the supplied labels', async () => {
      const el = await renderShellWithHandles();
      const handles = el.shadowRoot!.querySelectorAll(handleSelector);
      expect(handles.length).to.equal(2);
      expect(handles[0].getAttribute('aria-label')).to.equal('Top');
      expect(handles[1].getAttribute('aria-label')).to.equal('Bottom');
    });

    it('renders no handles when labels are empty', async () => {
      const root = await renderShell();
      expect(root.querySelectorAll(handleSelector).length).to.equal(0);
    });

    it('puts the top handle before the scroller and the bottom handle after it', async () => {
      const el = await renderShellWithHandles();
      const { children, scroller } = indexOfChildren(el.shadowRoot!);
      const [top, bottom] = el.shadowRoot!.querySelectorAll(handleSelector);
      expect(children.indexOf(top)).to.be.lessThan(scroller);
      expect(children.indexOf(bottom)).to.be.greaterThan(scroller);
    });

    it('puts the focus ring on the scroller while a handle has focus', async () => {
      const el = await renderShellWithHandles();
      const scroller = el.shadowRoot!.querySelector(scrollerSelector)!;
      const handle =
        el.shadowRoot!.querySelector<HTMLButtonElement>(handleSelector)!;
      const ringClass = `${blockClass}__scroller--handle-focused`;

      handle.focus();
      expect(scroller.classList.contains(ringClass)).to.be.true;

      handle.blur();
      expect(scroller.classList.contains(ringClass)).to.be.false;
    });

    for (const [index, position] of ['top', 'bottom'].entries()) {
      it(`keeps the full ${position} handle label visible when focused`, async () => {
        const label =
          'Chat history begin. Select this button to focus the first message then use the arrow keys to move between messages. Press escape to exit the message list. Press the keyboard shortcut to toggle between the message list and the input field.';
        const box = await fixture<HTMLElement>(html`
          <div style="block-size:400px;inline-size:600px">
            <cds-aichat-messages-shell
              .topHandleLabel=${label}
              .bottomHandleLabel=${label}>
              <div slot="notifications" style="block-size:56px">Notice</div>
              <div style="block-size:600px">Messages</div>
              <div slot="error" style="block-size:56px">Error</div>
            </cds-aichat-messages-shell>
          </div>
        `);
        const shell = box.querySelector<CDSAIChatMessagesShell>(
          'cds-aichat-messages-shell'
        )!;
        const handle =
          shell.shadowRoot!.querySelectorAll<HTMLButtonElement>(handleSelector)[
            index
          ];

        await sendKeys({ press: 'Tab' });
        handle.focus();

        expect(handle.matches(':focus-visible')).to.be.true;
        expect(handle.clientHeight).to.be.at.least(handle.scrollHeight);
      });
    }

    it('blurs a handle when Escape is pressed', async () => {
      const el = await renderShellWithHandles();
      const handle =
        el.shadowRoot!.querySelector<HTMLButtonElement>(handleSelector)!;
      handle.focus();
      expect(el.shadowRoot!.activeElement).to.equal(handle);

      handle.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          cancelable: true,
        })
      );
      expect(el.shadowRoot!.activeElement).to.equal(null);
    });
  });

  describe('scroll event', () => {
    it('reports scroll position, geometry, and scrollability', async () => {
      const { shell, scroller } = await renderInBox(600);

      const eventPromise = oneEvent(shell, scrollEvent);
      scroller.scrollTop = 50;
      const { detail } = await eventPromise;

      expect(detail.scrollTop).to.equal(50);
      expect(detail.scrollHeight).to.equal(scroller.scrollHeight);
      expect(detail.clientHeight).to.equal(scroller.clientHeight);
      expect(detail.isScrollable).to.be.true;
      expect(detail.isAtBottom).to.be.false;
    });

    it('reports isAtBottom when the scroller is at the bottom', async () => {
      const { shell, scroller } = await renderInBox(600);

      const eventPromise = oneEvent(shell, scrollEvent);
      scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
      const { detail } = await eventPromise;

      expect(detail.isScrollable).to.be.true;
      expect(detail.isAtBottom).to.be.true;
    });

    it('reports isScrollable as false when the content fits', async () => {
      const { shell, scroller } = await renderInBox(20);

      // Nothing can scroll, so send the event by hand.
      const eventPromise = oneEvent(shell, scrollEvent);
      scroller.dispatchEvent(new Event('scroll'));
      const { detail } = await eventPromise;

      expect(detail.isScrollable).to.be.false;
      expect(detail.isAtBottom).to.be.true;
    });

    it('keeps reporting scroll after the element is moved in the DOM', async () => {
      const { shell, scroller } = await renderInBox(600);
      const parent = shell.parentElement!;
      parent.removeChild(shell);
      parent.appendChild(shell);

      const eventPromise = oneEvent(shell, scrollEvent);
      scroller.scrollTop = 50;
      const { detail } = await eventPromise;

      expect(detail.scrollTop).to.equal(50);
    });
  });

  describe('autoscroll engine', () => {
    const buttonSelector = '[part="scroll-down-button"]';

    /**
     * Renders a scrollable shell with both handles and the built-in scroll-down button.
     * The shell is placed inside a 200 px tall box so content taller than that will overflow.
     */
    async function renderWithButton(rowHeight: number) {
      const box = await fixture<HTMLElement>(html`
        <div style="block-size:200px;inline-size:200px">
          <cds-aichat-messages-shell
            scroll-down-button-label="Scroll to bottom"
            top-handle-label="Top"
            bottom-handle-label="Bottom">
            <div
              id="row1"
              data-message-id="row1"
              style="block-size:${rowHeight}px"></div>
          </cds-aichat-messages-shell>
        </div>
      `);
      const shell = box.querySelector<CDSAIChatMessagesShell>(
        'cds-aichat-messages-shell'
      )!;
      const scroller =
        shell.shadowRoot!.querySelector<HTMLElement>(scrollerSelector)!;
      const button =
        shell.shadowRoot!.querySelector<HTMLButtonElement>(buttonSelector)!;
      return { shell, scroller, button };
    }

    it('renders the built-in scroll-down button when a label is provided', async () => {
      const el = await fixture<CDSAIChatMessagesShell>(html`
        <cds-aichat-messages-shell scroll-down-button-label="Go to bottom">
        </cds-aichat-messages-shell>
      `);
      const button = el.shadowRoot!.querySelector(buttonSelector);
      expect(button).to.exist;
      expect(button!.textContent?.trim()).to.equal('Go to bottom');
    });

    it('does not render the scroll-down button when no label is provided', async () => {
      const root = await renderShell();
      expect(root.querySelector(buttonSelector)).to.be.null;
    });

    it('shows the scroll-down button when scrolled away from the bottom', async () => {
      // Render with a tall row so the list overflows.
      const { scroller, button } = await renderWithButton(600);

      // Start at the top — far from the bottom.
      scroller.scrollTop = 0;
      scroller.dispatchEvent(new Event('scroll'));

      // Wait for the 200 ms trailing throttle to fire.
      await aTimeout(250);

      expect(button.hidden).to.be.false;
      expect(getComputedStyle(button).display).to.equal('block');
    });

    it('hides the scroll-down button when back at the bottom', async () => {
      const { scroller, button } = await renderWithButton(600);

      // Scroll away first so the button can appear.
      scroller.scrollTop = 0;
      scroller.dispatchEvent(new Event('scroll'));
      await aTimeout(250);

      // Scroll back to the bottom.
      scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
      scroller.dispatchEvent(new Event('scroll'));
      await aTimeout(250);

      expect(button.hidden).to.be.true;
      expect(getComputedStyle(button).display).to.equal('none');
    });

    it('hides the scroll-down button while a scroll handle has focus', async () => {
      const { shell, scroller, button } = await renderWithButton(600);

      // Scroll away so the button would normally be visible.
      scroller.scrollTop = 0;
      scroller.dispatchEvent(new Event('scroll'));
      await aTimeout(250);

      // Now focus one of the handles — button must be suppressed.
      const handle =
        shell.shadowRoot!.querySelector<HTMLButtonElement>(handleSelector)!;
      handle.focus();
      await aTimeout(250);

      expect(button.hidden).to.be.true;
    });

    it('clicking the scroll-down button scrolls the list to the bottom', async () => {
      const { scroller, button } = await renderWithButton(600);

      // Scroll to the top.
      scroller.scrollTop = 0;
      scroller.dispatchEvent(new Event('scroll'));
      await aTimeout(250);

      // Click the button and wait for the rAF + scroll to settle.
      button.click();
      // Allow two rAF cycles plus some breathing room.
      await aTimeout(200);

      // The scroller should be at or near the bottom.
      // Smooth scroll may not complete fully in headless browsers, so accept
      // any position past the halfway mark as evidence the scroll fired.
      const maxScrollTop = scroller.scrollHeight - scroller.clientHeight;
      expect(scroller.scrollTop).to.be.greaterThan(maxScrollTop / 2);
    });

    it('button is hidden when at the bottom and visible when scrolled away', async () => {
      const { scroller, button } = await renderWithButton(600);

      // At the bottom on mount — button must be hidden.
      scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
      scroller.dispatchEvent(new Event('scroll'));
      await aTimeout(250);
      expect(button.hidden).to.be.true;
      expect(getComputedStyle(button).display).to.equal('none');

      // Scroll away — button must become visible.
      scroller.scrollTop = 0;
      scroller.dispatchEvent(new Event('scroll'));
      await aTimeout(250);
      expect(button.hidden).to.be.false;
      expect(getComputedStyle(button).display).to.equal('block');
    });

    it('stops scroll handling after removal from the DOM', async () => {
      const { shell, scroller } = await renderWithButton(600);
      const parent = shell.parentElement!;

      // Scroll away so the button is visible before removal.
      scroller.scrollTop = 0;
      scroller.dispatchEvent(new Event('scroll'));
      await aTimeout(250);
      const buttonBefore = shell.shadowRoot!.querySelector<HTMLButtonElement>(
        '[part="scroll-down-button"]'
      )!;
      expect(buttonBefore.hidden).to.be.false;

      // Remove — disconnectedCallback must run and cancel the throttle.
      parent.removeChild(shell);

      // getContainerScrollBottom must return a safe default after disconnect.
      expect(shell.getContainerScrollBottom()).to.equal(0);
      // isScrolledAwayFromBottom must return false after disconnect.
      expect(shell.isScrolledAwayFromBottom()).to.be.false;
    });

    it('re-connects the engine after the shell is moved in the DOM', async () => {
      const { shell, scroller } = await renderWithButton(600);
      const parent = shell.parentElement!;

      // Move the element (remove + re-append triggers disconnect + reconnect).
      parent.removeChild(shell);
      parent.appendChild(shell);
      await shell.updateComplete;

      // Engine should be alive again: scroll events still fire.
      const eventPromise = oneEvent(shell, scrollEvent);
      scroller.scrollTop = 50;
      const { detail } = await eventPromise;
      expect(detail.scrollTop).to.equal(50);
    });

    it('builds a portable message list from slotted rows', async () => {
      const el = await fixture<CDSAIChatMessagesShell>(html`
        <cds-aichat-messages-shell>
          <div id="msg1" data-message-id="msg1" data-aichat-pinnable></div>
          <div id="msg2" data-message-id="msg2" data-aichat-response></div>
        </cds-aichat-messages-shell>
      `);
      await el.updateComplete;

      const messages = el.getMessages();
      expect(messages.length).to.equal(2);
      expect(messages[0].id).to.equal('msg1');
      expect(messages[0].isPinnable).to.be.true;
      expect(messages[0].isStreaming).to.be.false;
      expect(messages[1].id).to.equal('msg2');
      expect(messages[1].isResponse).to.be.true;
    });

    it('hasMessage returns true for a slotted row id', async () => {
      const el = await fixture<CDSAIChatMessagesShell>(html`
        <cds-aichat-messages-shell>
          <div id="m1" data-message-id="owner1"></div>
        </cds-aichat-messages-shell>
      `);
      await el.updateComplete;

      expect(el.hasMessage('owner1')).to.be.true;
      expect(el.hasMessage('unknown')).to.be.false;
    });

    it('reflects streaming flag changes on existing rows without a slotchange', async () => {
      // slotchange does not fire when an attribute is mutated in place.
      // The MutationObserver must pick up the change and update getMessages().
      const el = await fixture<CDSAIChatMessagesShell>(html`
        <cds-aichat-messages-shell>
          <div id="row1" data-message-id="row1"></div>
        </cds-aichat-messages-shell>
      `);
      await el.updateComplete;

      expect(el.getMessages()[0].isStreaming).to.be.false;

      // Add the streaming attribute in place — no slot reassignment.
      const row = el.querySelector<HTMLElement>('#row1')!;
      row.setAttribute('data-aichat-streaming', '');

      // MutationObserver fires asynchronously; wait a microtask.
      await aTimeout(0);

      expect(el.getMessages()[0].isStreaming).to.be.true;

      // Remove it — simulates stream end.
      row.removeAttribute('data-aichat-streaming');
      await aTimeout(0);

      expect(el.getMessages()[0].isStreaming).to.be.false;
    });

    it('reflects streaming flag changes after the shell is moved in the DOM', async () => {
      const el = await fixture<CDSAIChatMessagesShell>(html`
        <cds-aichat-messages-shell>
          <div id="row1" data-message-id="row1"></div>
        </cds-aichat-messages-shell>
      `);
      await el.updateComplete;

      const parent = el.parentElement!;
      parent.removeChild(el);
      parent.appendChild(el);
      await el.updateComplete;

      expect(el.getMessages()[0].isStreaming).to.be.false;

      const row = el.querySelector<HTMLElement>('#row1')!;
      row.setAttribute('data-aichat-streaming', '');
      await aTimeout(0);

      expect(el.getMessages()[0].isStreaming).to.be.true;

      row.removeAttribute('data-aichat-streaming');
      await aTimeout(0);

      expect(el.getMessages()[0].isStreaming).to.be.false;
    });
  });

  describe('keyboard navigation', () => {
    const rowTag = 'cds-aichat-message-item-shell';

    /** Renders a shell with handles and one row per spec: `[id, extra attributes]`. */
    async function renderList(
      rows: Array<{ id: string; messageId?: string; wrapper?: string }> = [
        { id: 'a' },
        { id: 'b' },
        { id: 'c' },
      ]
    ) {
      const el = await fixture<CDSAIChatMessagesShell>(html`
        <cds-aichat-messages-shell
          top-handle-label="Top"
          bottom-handle-label="Bottom">
          ${rows.map(
            (row) =>
              html`<cds-aichat-message-item-shell
                id=${row.id}
                data-message-id=${row.messageId ?? row.id}
                focus-handle-label="Said"
                >Text ${row.id}</cds-aichat-message-item-shell
              >`
          )}
        </cds-aichat-messages-shell>
      `);
      await el.updateComplete;
      await aTimeout(0);
      return el;
    }

    const row = (el: HTMLElement, id: string) =>
      el.querySelector<CDSAIChatMessageItemShell>(`#${id}`)!;
    const focusedRowId = (el: HTMLElement) =>
      el.querySelector(`${rowTag}:focus-within`)?.id ?? null;
    const press = (target: HTMLElement, key: string) => {
      const handle =
        target.shadowRoot!.querySelector<HTMLElement>('[role="button"]')!;
      handle.dispatchEvent(
        new KeyboardEvent('keydown', {
          key,
          bubbles: true,
          cancelable: true,
          composed: true,
        })
      );
    };
    const clickHandle = (
      el: CDSAIChatMessagesShell,
      position: 'top' | 'bottom'
    ) => {
      const handles =
        el.shadowRoot!.querySelectorAll<HTMLElement>(handleSelector);
      handles[position === 'top' ? 0 : 1].click();
    };

    it('moves to the next and previous row and stops at each end', async () => {
      const el = await renderList();
      row(el, 'a').focusHandle();

      press(row(el, 'a'), 'ArrowUp');
      expect(focusedRowId(el)).to.equal('a');

      press(row(el, 'a'), 'ArrowDown');
      expect(focusedRowId(el)).to.equal('b');
      press(row(el, 'b'), 'ArrowDown');
      expect(focusedRowId(el)).to.equal('c');
      press(row(el, 'c'), 'ArrowDown');
      expect(focusedRowId(el)).to.equal('c');

      press(row(el, 'c'), 'ArrowUp');
      expect(focusedRowId(el)).to.equal('b');
    });

    it('skips rows that are inert, aria-hidden, or not displayed', async () => {
      const el = await fixture<CDSAIChatMessagesShell>(html`
        <cds-aichat-messages-shell>
          <cds-aichat-message-item-shell id="a"
            >A</cds-aichat-message-item-shell
          >
          <cds-aichat-message-item-shell id="inert" inert
            >x</cds-aichat-message-item-shell
          >
          <cds-aichat-message-item-shell id="hidden" aria-hidden="true"
            >x</cds-aichat-message-item-shell
          >
          <cds-aichat-message-item-shell id="none" style="display:none"
            >x</cds-aichat-message-item-shell
          >
          <cds-aichat-message-item-shell id="b"
            >B</cds-aichat-message-item-shell
          >
        </cds-aichat-messages-shell>
      `);
      await aTimeout(0);
      el.focusMessage('a');
      press(row(el, 'a'), 'ArrowDown');
      expect(focusedRowId(el)).to.equal('b');
      press(row(el, 'b'), 'ArrowUp');
      expect(focusedRowId(el)).to.equal('a');
      ['inert', 'hidden', 'none'].forEach(
        (id) => expect(el.focusMessage(id), id).to.be.false
      );
    });

    it('skips rows when the list itself is aria-hidden', async () => {
      const el = await renderList();
      el.setAttribute('aria-hidden', 'true');
      expect(el.focusMessage('a')).to.be.false;
      expect(el.focusFirstItemOfLastMessage()).to.be.false;
    });

    it('does not scroll the panel for the arrow keys', async () => {
      const el = await renderList();
      row(el, 'a').focusHandle();
      const handle = row(el, 'a').shadowRoot!.querySelector<HTMLElement>(
        '[role="button"]'
      )!;
      const event = new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      handle.dispatchEvent(event);
      expect(event.defaultPrevented).to.be.true;
    });

    it('lets rows without a focusHandle method be skipped', async () => {
      const el = await fixture<CDSAIChatMessagesShell>(html`
        <cds-aichat-messages-shell>
          <cds-aichat-message-item-shell id="a"
            >A</cds-aichat-message-item-shell
          >
          <div id="plain">plain</div>
          <cds-aichat-message-item-shell id="b"
            >B</cds-aichat-message-item-shell
          >
        </cds-aichat-messages-shell>
      `);
      await aTimeout(0);
      expect(el.focusMessage('plain')).to.be.false;
      el.focusMessage('a');
      press(row(el, 'a'), 'ArrowDown');
      expect(focusedRowId(el)).to.equal('b');
    });

    it('focuses the first row from the top handle and the last from the bottom handle', async () => {
      const el = await renderList();
      clickHandle(el, 'bottom');
      expect(focusedRowId(el)).to.equal('c');
      clickHandle(el, 'top');
      expect(focusedRowId(el)).to.equal('a');
    });

    it('lets Enter on a scroll handle open a row, as on a native button', async () => {
      const el = await renderList();
      const handle =
        el.shadowRoot!.querySelectorAll<HTMLElement>(handleSelector)[1];
      handle.focus();
      await sendKeys({ press: 'Enter' });
      expect(focusedRowId(el)).to.equal('c');
    });

    it('fires exit, composed, when Escape is pressed on a row', async () => {
      const el = await renderList();
      row(el, 'b').focusHandle();
      setTimeout(() => press(row(el, 'b'), 'Escape'));
      const event = await oneEvent(el, `${blockClass}-exit`);
      expect(event.composed).to.be.true;
      expect(event.bubbles).to.be.true;
    });

    it('focusMessage reports whether the row took focus', async () => {
      const el = await renderList();
      expect(el.focusMessage('b')).to.be.true;
      expect(focusedRowId(el)).to.equal('b');
      expect(el.focusMessage('missing')).to.be.false;
    });

    it('focusFirstItemOfLastMessage focuses the first row that shares the last message id', async () => {
      const el = await renderList([
        { id: 'a', messageId: 'm1' },
        { id: 'b', messageId: 'm2' },
        { id: 'c', messageId: 'm2' },
      ]);
      expect(el.focusFirstItemOfLastMessage()).to.be.true;
      expect(focusedRowId(el)).to.equal('b');
    });

    it('focusFirstItemOfLastMessage reports false for an empty list', async () => {
      const el = await renderList([]);
      expect(el.focusFirstItemOfLastMessage()).to.be.false;
    });

    it('reads a row label aloud when the row asks to announce it', async () => {
      const el = await renderList();
      row(el, 'a').focusHandle();
      press(row(el, 'a'), 'Enter');
      await aTimeout(350);
      const text = Array.from(
        el.shadowRoot!.querySelectorAll(`.${blockClass}__live-region`)
      )
        .map((region) => region.textContent)
        .join('');
      expect(text).to.equal('Said Text a');
    });

    it('skips rows inside an aria-hidden wrapper in a parent component shadow tree', async () => {
      const host = document.createElement('div');
      host.attachShadow({ mode: 'open' }).innerHTML =
        '<div aria-hidden="true"><slot></slot></div>';
      const el = document.createElement(
        'cds-aichat-messages-shell'
      ) as CDSAIChatMessagesShell;
      el.innerHTML =
        '<cds-aichat-message-item-shell id="a">A</cds-aichat-message-item-shell>';
      host.appendChild(el);
      document.body.appendChild(host);
      await el.updateComplete;
      await aTimeout(0);
      expect(el.focusMessage('a')).to.be.false;
      expect(el.focusFirstItemOfLastMessage()).to.be.false;
      host.remove();
    });

    it('focusFirstItemOfLastMessage treats rows with no ids as separate messages', async () => {
      const el = await fixture<CDSAIChatMessagesShell>(html`
        <cds-aichat-messages-shell>
          <cds-aichat-message-item-shell>One</cds-aichat-message-item-shell>
          <cds-aichat-message-item-shell>Two</cds-aichat-message-item-shell>
        </cds-aichat-messages-shell>
      `);
      await aTimeout(0);
      expect(el.focusFirstItemOfLastMessage()).to.be.true;
      const rows = el.querySelectorAll(rowTag);
      expect(rows[1].matches(':focus-within')).to.be.true;
      expect(rows[0].matches(':focus-within')).to.be.false;
    });

    it('ignores a move-focus event from a row that is not a direct child', async () => {
      const el = await fixture<CDSAIChatMessagesShell>(html`
        <cds-aichat-messages-shell>
          <cds-aichat-message-item-shell id="a"
            >A</cds-aichat-message-item-shell
          >
          <div>
            <cds-aichat-message-item-shell id="nested"
              >N</cds-aichat-message-item-shell
            >
          </div>
        </cds-aichat-messages-shell>
      `);
      await aTimeout(0);
      row(el, 'nested').focusHandle();
      press(row(el, 'nested'), 'ArrowDown');
      expect(focusedRowId(el)).to.equal('nested');
    });

    describe('when focus is lost while the user is on a row', () => {
      it('returns to the row after it is replaced by one with the same id', async () => {
        const el = await renderList();
        row(el, 'b').focusHandle();
        const old = row(el, 'b');
        const fresh = document.createElement(
          rowTag
        ) as CDSAIChatMessageItemShell;
        fresh.id = 'b';
        fresh.dataset.messageId = 'b';
        fresh.focusHandleLabel = 'Said';
        fresh.textContent = 'Text b again';
        old.replaceWith(fresh);
        await fresh.updateComplete;
        await aTimeout(0);
        expect(focusedRowId(el)).to.equal('b');
        expect(row(el, 'b')).to.equal(fresh);
      });

      it('returns to the row after it is moved within the list', async () => {
        const el = await renderList();
        row(el, 'a').focusHandle();
        el.appendChild(row(el, 'a'));
        await aTimeout(0);
        expect(focusedRowId(el)).to.equal('a');
      });

      it('navigates from the row current position after another row is inserted above it', async () => {
        const el = await renderList();
        row(el, 'b').focusHandle();
        const added = document.createElement(
          rowTag
        ) as CDSAIChatMessageItemShell;
        added.id = 'new';
        el.insertBefore(added, row(el, 'a'));
        await aTimeout(0);
        press(row(el, 'b'), 'ArrowUp');
        expect(focusedRowId(el)).to.equal('a');
      });

      it('does not take focus back after the user tabbed or scripted focus elsewhere', async () => {
        const outside = document.createElement('button');
        document.body.appendChild(outside);
        const el = await renderList();
        row(el, 'a').focusHandle();
        outside.focus();
        // The user then clicks blank page, so focus is on <body> again.
        outside.blur();
        expect(document.activeElement).to.equal(document.body);
        el.appendChild(row(el, 'a'));
        await aTimeout(0);
        expect(focusedRowId(el)).to.be.null;
        outside.remove();
      });

      it('does not take focus back after a pointer press anywhere', async () => {
        const el = await renderList();
        row(el, 'a').focusHandle();
        document.body.dispatchEvent(
          new PointerEvent('pointerdown', { bubbles: true })
        );
        (document.activeElement as HTMLElement).blur();
        el.appendChild(row(el, 'a'));
        await aTimeout(0);
        expect(focusedRowId(el)).to.be.null;
      });

      it('does not take focus back after Escape', async () => {
        const el = await renderList();
        row(el, 'a').focusHandle();
        press(row(el, 'a'), 'Escape');
        (document.activeElement as HTMLElement).blur();
        el.appendChild(row(el, 'a'));
        await aTimeout(0);
        expect(focusedRowId(el)).to.be.null;
      });

      it('does not pull focus when a row is added and the user is not in the list', async () => {
        const el = await renderList();
        const added = document.createElement(
          rowTag
        ) as CDSAIChatMessageItemShell;
        added.id = 'late';
        el.appendChild(added);
        await aTimeout(0);
        expect(focusedRowId(el)).to.be.null;
      });

      it('does not return to a row that was removed for good', async () => {
        const el = await renderList();
        row(el, 'b').focusHandle();
        row(el, 'b').remove();
        await aTimeout(0);
        expect(focusedRowId(el)).to.be.null;
      });
    });
  });
});
