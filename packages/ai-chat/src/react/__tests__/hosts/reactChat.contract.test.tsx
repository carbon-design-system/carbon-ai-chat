/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * `Chat`'s own props: it renders `cds-aichat` with no wrapper, the element
 * takes the host's `className` and `id`, and, with no `onViewChange`, it
 * hides while the chat is closed. `ChatCustomElement` is a deprecated alias
 * and renders the same DOM. The props `Chat` shares with `ChatContainer` run
 * through both React hosts in `reactContainer.contract.test.tsx`.
 */

import React from 'react';
import { act, render, waitFor } from '@testing-library/react';

import {
  Chat,
  ChatCustomElement,
  PageObjectId,
  ViewType,
} from '../../../aiChatEntry.js';
import {
  changeView,
  contractCustomElementChat,
  contractSetup,
  countChatReady,
  getByTestId,
  isShownWithin,
  mainPanelText,
  pause,
  recordEvents,
  textResponse,
} from '../../../chat/__tests__/helpers/contract/index.js';

/** A chat that opens at mount and sends no welcome request. */
const OPEN = {
  openChatByDefault: true,
  messaging: { skipWelcome: true },
};

// @covers react.Chat.className react.Chat.id
describe('Chat className and id', () => {
  contractSetup();

  it('renders cds-aichat with the host’s class and id', async () => {
    const { wrapper } = await contractCustomElementChat({
      ...OPEN,
      className: 'host-chat-class',
      id: 'host-chat',
    });
    // No wrapper: the first node React renders is the element itself.
    expect(wrapper.localName).toBe('cds-aichat');
    expect(wrapper.id).toBe('host-chat');
    expect(wrapper.classList.contains('host-chat-class')).toBe(true);
    expect(isShownWithin(getByTestId(PageObjectId.MAIN_PANEL), wrapper)).toBe(
      true
    );
    expect(
      Array.from(document.getElementsByClassName('host-chat-class'))
    ).toEqual([wrapper]);
  });

  it('gives the element no id when the host passes none', async () => {
    const { wrapper } = await contractCustomElementChat({
      ...OPEN,
      className: 'host-chat-class',
    });
    expect(wrapper.hasAttribute('id')).toBe(false);
    expect(isShownWithin(getByTestId(PageObjectId.MAIN_PANEL), wrapper)).toBe(
      true
    );
  });

  it('moves the same chat to the new class and id when the host rerenders with them', async () => {
    const ready = countChatReady();
    const onBeforeRender = vi.fn(ready.onBeforeRender);
    const onAfterRender = vi.fn();
    const props = (className: string, id: string) => ({
      ...OPEN,
      className,
      id,
      onBeforeRender,
      onAfterRender,
    });
    const chat = await contractCustomElementChat(props('class-one', 'id-one'));
    await waitFor(() => expect(ready.count()).toBe(1));
    await act(() =>
      chat.instance.messaging.addMessage(textResponse('Kept reply', 'r1'))
    );
    const events = recordEvents(chat.instance);

    await chat.rerender(props('class-two', 'id-two'));
    expect(chat.wrapper.id).toBe('id-two');
    expect(chat.wrapper.classList.contains('class-two')).toBe(true);
    expect(chat.wrapper.classList.contains('class-one')).toBe(false);
    expect(document.getElementById('id-one')).toBeNull();
    expect(
      isShownWithin(getByTestId(PageObjectId.MAIN_PANEL), chat.wrapper)
    ).toBe(true);
    // A short wait to show the chat doesn't start again.
    await pause();
    expect(onBeforeRender).toHaveBeenCalledTimes(1);
    expect(onAfterRender).toHaveBeenCalledTimes(1);
    expect(ready.count()).toBe(1);
    expect(events.types()).toEqual([]);
    expect(mainPanelText()).toContain('Kept reply');
  });
});

/** The class `Chat`'s JSDoc names for its closed element. */
const HIDDEN = 'cds-aichat--hidden';

/** A chat that starts closed and sends no welcome request. */
const CLOSED = { messaging: { skipWelcome: true } };

// @covers react.Chat.className
describe('Chat hiding its element', () => {
  contractSetup();

  it('marks its element cds-aichat--hidden while the chat is closed, and not while it is open', async () => {
    const { instance, wrapper } = await contractCustomElementChat(CLOSED);
    await waitFor(() => expect(wrapper.classList.contains(HIDDEN)).toBe(true));
    await changeView(instance, ViewType.MAIN_WINDOW);
    await waitFor(() => expect(wrapper.classList.contains(HIDDEN)).toBe(false));
    await changeView(instance, { mainWindow: false });
    await waitFor(() => expect(wrapper.classList.contains(HIDDEN)).toBe(true));
  });

  it('leaves the class off when the host passes its own onViewChange', async () => {
    const onViewChange = vi.fn();
    const { instance, wrapper } = await contractCustomElementChat({
      ...CLOSED,
      onViewChange,
    });
    await waitFor(() => expect(onViewChange).toHaveBeenCalled());
    expect(wrapper.classList.contains(HIDDEN)).toBe(false);
    const calls = onViewChange.mock.calls.length;
    await changeView(instance, ViewType.MAIN_WINDOW);
    await changeView(instance, { mainWindow: false });
    await waitFor(() => expect(onViewChange).toHaveBeenCalledTimes(calls + 2));
    expect(wrapper.classList.contains(HIDDEN)).toBe(false);
  });

  it('keeps the class when the host rerenders a closed chat with a new className', async () => {
    const chat = await contractCustomElementChat({
      ...CLOSED,
      className: 'class-one',
    });
    await waitFor(() =>
      expect(chat.wrapper.classList.contains(HIDDEN)).toBe(true)
    );
    await chat.rerender({ ...CLOSED, className: 'class-two' });
    expect(chat.instance.getState().viewState.mainWindow).toBe(false);
    expect(Array.from(chat.wrapper.classList).sort()).toEqual(
      [HIDDEN, 'class-two'].sort()
    );
    await changeView(chat.instance, ViewType.MAIN_WINDOW);
    await waitFor(() =>
      expect(Array.from(chat.wrapper.classList)).toEqual(['class-two'])
    );
  });
});

/** An element's tag, attributes, and the tags of its shadow root's children. */
function shape(element: Element) {
  return {
    tag: element.localName,
    attributes: Array.from(element.attributes, ({ name, value }) => [
      name,
      value,
    ]),
    shadow: Array.from(
      element.shadowRoot?.children ?? [],
      (child) => child.localName
    ),
  };
}

// @covers react.ChatCustomElement
describe('ChatCustomElement', () => {
  contractSetup();

  it('renders the same DOM as Chat', async () => {
    const shapes = [];
    for (const Host of [Chat, ChatCustomElement]) {
      const ready = vi.fn();
      let view: ReturnType<typeof render>;
      await act(async () => {
        view = render(
          <Host
            {...OPEN}
            className="same-chat"
            id="same-chat"
            onAfterRender={ready}
          />
        );
      });
      await waitFor(() => expect(ready).toHaveBeenCalled());
      shapes.push(shape(view.container.firstElementChild));
      view.unmount();
    }
    expect(ChatCustomElement).toBe(Chat);
    expect(shapes[1]).toEqual(shapes[0]);
    expect(shapes[0].tag).toBe('cds-aichat');
  });
});
