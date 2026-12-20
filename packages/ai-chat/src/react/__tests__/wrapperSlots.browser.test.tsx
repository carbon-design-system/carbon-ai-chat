/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The app's slots project React render-prop hosts from the shared container's
 * shadow root. These cases read real slot assignment, so they run in a
 * browser; `wrapperSlots.test.tsx` covers the rest of the render-prop
 * lifecycle.
 */

import React, { useState } from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react';

import '../../web-components/cds-aichat-container/index.js';
import { ChatContainer } from '../ChatContainer.js';
import { Chat } from '../Chat.js';
import { ChatInstance } from '../../types/instance/ChatInstance.js';
import {
  createBaseConfig,
  getChatHost,
  setupAfterEach,
  setupBeforeEach,
} from '../../chat/__tests__/helpers/chat.js';
import { untilCalled, untilDom } from '../../chat/__tests__/helpers/waits.js';

const config = { ...createBaseConfig(), openChatByDefault: true };

/** A stateful child, so a remount shows as a reset count. */
function Counter({ id }: { id: string }) {
  const [count, setCount] = useState(0);
  return (
    <button
      type="button"
      data-probe={id}
      onClick={() => setCount((value) => value + 1)}>
      {count}
    </button>
  );
}

/**
 * The element whose light DOM holds the host's content: `cds-aichat` for
 * `Chat`, which renders the container in its shadow root, and the container
 * itself for `ChatContainer`.
 */
function slotHostFor(chat: HTMLElement) {
  const outer = chat.getRootNode();
  return outer instanceof ShadowRoot ? (outer.host as HTMLElement) : chat;
}

/** The app slot `node` shows in, through any forwarding slots. */
function appSlot(node: Element, root: ShadowRoot) {
  let slot = node.assignedSlot;
  while (slot && slot.getRootNode() !== root) {
    slot = slot.assignedSlot;
  }
  return slot;
}

function probe(id: string) {
  return document.querySelector<HTMLElement>(`[data-probe="${id}"]`);
}

describe('React render props through the shared container', () => {
  beforeEach(setupBeforeEach);
  afterEach(setupAfterEach);

  it.each([
    ['ChatContainer', ChatContainer],
    ['Chat', Chat],
  ] as const)(
    'keeps native home content and its assigned slot stable through %s',
    async (_name, Wrapper) => {
      let instance: ChatInstance;
      const after = vi.fn();
      const homescreen = { isOn: true, greeting: 'Welcome' };
      const host = (withPortal: boolean, greeting = 'Welcome') => (
        <Wrapper
          {...config}
          className=""
          homescreen={{ ...homescreen, greeting }}
          onBeforeRender={(chat) => {
            instance = chat;
          }}
          onAfterRender={after}
          renderWriteableElements={
            withPortal
              ? {
                  homeScreenAfterStartersElement: (
                    <Counter id="home-react-counter" />
                  ),
                }
              : undefined
          }
        />
      );
      const mounted = render(host(false));
      await untilCalled(after);
      expect(after).toHaveBeenCalledTimes(1);
      const chat = getChatHost();
      const slotHost = slotHostFor(chat);
      const native = chat.shadowRoot.querySelector('cds-aichat-home-screen');
      expect(native).not.toBeNull();
      expect(native.shadowRoot).toBeNull();
      const writable =
        instance.writeableElements.homeScreenAfterStartersElement;
      const slot = native.querySelector<HTMLSlotElement>(
        'slot[name="homeScreenAfterStartersElement"]'
      );
      const body = () => native.querySelector('.cds-aichat--home-screen__body');
      expect(writable.parentNode).toBe(slotHost);
      expect(appSlot(writable, chat.shadowRoot)).toBe(slot);
      expect(slot.getRootNode()).toBe(chat.shadowRoot);
      expect(
        body().classList.contains(
          'cds-aichat--home-screen__body--no-custom-content'
        )
      ).toBe(true);

      const imperative = document.createElement('button');
      imperative.textContent = '0';
      imperative.onclick = () => {
        imperative.textContent = String(Number(imperative.textContent) + 1);
      };
      writable.appendChild(imperative);
      // The home screen samples writable content when it renders, as on main, so a settled DOM write alone leaves
      // the class.
      await Promise.resolve();
      await (native as HTMLElement & { updateComplete: Promise<boolean> })
        .updateComplete;
      expect(
        body().classList.contains(
          'cds-aichat--home-screen__body--no-custom-content'
        )
      ).toBe(true);
      mounted.rerender(host(false, 'With content'));
      await untilDom(chat.shadowRoot, () =>
        expect(
          body().classList.contains(
            'cds-aichat--home-screen__body--custom-content'
          )
        ).toBe(true)
      );
      imperative.click();
      imperative.remove();
      mounted.rerender(host(false, 'Without content'));
      await untilDom(chat.shadowRoot, () =>
        expect(
          body().classList.contains(
            'cds-aichat--home-screen__body--no-custom-content'
          )
        ).toBe(true)
      );
      writable.appendChild(imperative);
      mounted.rerender(host(false, 'Content again'));
      await untilDom(chat.shadowRoot, () =>
        expect(
          body().classList.contains(
            'cds-aichat--home-screen__body--custom-content'
          )
        ).toBe(true)
      );
      expect(imperative.textContent).toBe('1');

      mounted.rerender(host(true));
      await untilDom(document, () =>
        expect(probe('home-react-counter')).not.toBeNull()
      );
      const counter = probe('home-react-counter');
      fireEvent.click(counter);
      expect(counter.textContent).toBe('1');
      mounted.rerender(host(true, 'Updated greeting'));
      await untilDom(chat.shadowRoot, () =>
        expect(native.querySelector('h2')?.textContent).toBe('Updated greeting')
      );
      expect(probe('home-react-counter')).toBe(counter);
      expect(counter.textContent).toBe('1');
      expect(imperative.parentNode).toBe(writable);
      expect(imperative.textContent).toBe('1');
      expect(instance.writeableElements.homeScreenAfterStartersElement).toBe(
        writable
      );
      expect(appSlot(writable, chat.shadowRoot)).toBe(slot);
      expect(
        native.querySelector('slot[name="homeScreenAfterStartersElement"]')
      ).toBe(slot);
      expect(after).toHaveBeenCalledTimes(1);
    }
  );

  const HEADER_WRAPPERS = [
    ['ChatContainer', ChatContainer],
    ['Chat', Chat],
  ] as const;

  /**
   * Mounts `Wrapper` with a counter in the header's fixed actions, and returns
   * the native header's parts plus a `rerender` that can change the title or
   * swap in a custom header.
   */
  async function mountHeader(Wrapper: (typeof HEADER_WRAPPERS)[number][1]) {
    let instance: ChatInstance;
    const after = vi.fn();
    const host = (custom = false, title = 'Original header') => (
      <Wrapper
        {...config}
        className=""
        header={{ title }}
        onBeforeRender={(chat) => {
          instance = chat;
        }}
        onAfterRender={after}
        renderWriteableElements={{
          headerFixedActionsElement: <Counter id="native-header-counter" />,
          ...(custom
            ? {
                customHeader: (
                  <p data-probe="replacement-header">Custom header</p>
                ),
              }
            : {}),
        }}
      />
    );
    const mounted = render(host());
    await waitFor(() => expect(after).toHaveBeenCalledTimes(1));
    const chat = getChatHost();
    const slotHost = slotHostFor(chat);
    const native = chat.shadowRoot.querySelector('cds-aichat-header-view');
    const base = native.querySelector<HTMLElement & { headerTitle?: string }>(
      'cds-aichat-chat-header'
    );
    const content = instance.writeableElements.explainabilityPopoverContent;
    const fixed = instance.writeableElements.headerFixedActionsElement;
    const counter = probe('native-header-counter');
    fireEvent.click(counter);
    return {
      after,
      chat,
      slotHost,
      native,
      base,
      content,
      fixed,
      counter,
      slot: appSlot(content, chat.shadowRoot),
      label: native.querySelector('cds-ai-label'),
      instance: () => instance,
      rerender: (custom?: boolean, title?: string) =>
        mounted.rerender(host(custom, title)),
    };
  }

  it.each(HEADER_WRAPPERS)(
    'renders the native header and its slots in the chat shadow root through %s',
    async (_name, Wrapper) => {
      const { chat, native, base, label, slot, fixed, counter } =
        await mountHeader(Wrapper);
      expect(native).not.toBeNull();
      expect(native.shadowRoot).toBeNull();
      expect(label.parentElement).toBe(base);
      expect(label.slot).toBe('decorator');
      expect(slot.getRootNode()).toBe(chat.shadowRoot);
      expect(slot.parentElement.slot).toBe('body-text');
      expect(slot.parentElement.parentElement).toBe(label);
      expect(appSlot(fixed, chat.shadowRoot).parentElement.slot).toBe(
        'fixed-actions'
      );
      expect(counter.textContent).toBe('1');
    }
  );

  it.each(HEADER_WRAPPERS)(
    'keeps the label, slots and consumer state through a %s title update',
    async (_name, Wrapper) => {
      const {
        chat,
        native,
        base,
        label,
        content,
        slot,
        counter,
        rerender,
        after,
      } = await mountHeader(Wrapper);
      const customExplanation = document.createElement('button');
      customExplanation.textContent = 'Host explanation';
      content.appendChild(customExplanation);
      await waitFor(() =>
        expect(
          native.querySelector('.cds-aichat--header__slug-label')
        ).toBeNull()
      );

      rerender(false, 'Updated header');

      await waitFor(() => expect(base.headerTitle).toBe('Updated header'));
      expect(native.querySelector('cds-ai-label')).toBe(label);
      expect(appSlot(content, chat.shadowRoot)).toBe(slot);
      expect(customExplanation.parentNode).toBe(content);
      expect(probe('native-header-counter')).toBe(counter);
      expect(counter.textContent).toBe('1');
      expect(after).toHaveBeenCalledTimes(1);
    }
  );

  it.each(HEADER_WRAPPERS)(
    'keeps the header hosts and consumer state through a %s custom-header swap and back',
    async (_name, Wrapper) => {
      const {
        chat,
        slotHost,
        content,
        fixed,
        counter,
        rerender,
        after,
        instance,
      } = await mountHeader(Wrapper);
      const customExplanation = document.createElement('button');
      content.appendChild(customExplanation);

      rerender(true);

      await waitFor(() => expect(probe('replacement-header')).not.toBeNull());
      expect(content.parentNode).toBe(slotHost);
      expect(fixed.parentNode).toBe(slotHost);
      expect(customExplanation.parentNode).toBe(content);
      expect(probe('native-header-counter')).toBe(counter);
      expect(counter.textContent).toBe('1');

      rerender(false);

      await waitFor(() =>
        expect(appSlot(content, chat.shadowRoot)).not.toBeNull()
      );
      expect(instance().writeableElements.explainabilityPopoverContent).toBe(
        content
      );
      expect(instance().writeableElements.headerFixedActionsElement).toBe(
        fixed
      );
      expect(customExplanation.parentNode).toBe(content);
      expect(probe('native-header-counter')).toBe(counter);
      expect(counter.textContent).toBe('1');
      expect(after).toHaveBeenCalledTimes(1);
    }
  );
});
