/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import {
  BusEventType,
  type BusEventViewPreChange,
  ChatInstance,
  KeyboardShortcuts,
  PageObjectId,
  ViewType,
  WriteableElementName,
} from '../../../aiChatEntry';
import {
  byRole,
  byTestId,
  changeView,
  contractChat,
  contractSetup,
  deepActiveElement,
  focusHostButton,
  focusIsInInput,
  isShownWithin,
  pause,
  recordEvents,
  textResponse,
} from '../helpers/contract';

// @covers config.shouldTakeFocusIfOpensAutomatically config.openChatByDefault
describe('shouldTakeFocusIfOpensAutomatically', () => {
  contractSetup();

  it('moves focus into the input when the chat opens by default', async () => {
    await contractChat({
      messaging: { skipWelcome: true },
      openChatByDefault: true,
    });
    await waitFor(() => expect(focusIsInInput()).toBe(true));
  });

  it('leaves focus outside the chat when false and the chat opens by default', async () => {
    const button = focusHostButton();
    await contractChat({
      messaging: { skipWelcome: true },
      openChatByDefault: true,
      shouldTakeFocusIfOpensAutomatically: false,
    });
    await pause(100);
    expect(deepActiveElement()).toBe(button);
  });

  it('leaves focus outside the chat when false and a view:pre:change handler delays the default open', async () => {
    const button = focusHostButton();
    await contractChat({
      messaging: { skipWelcome: true },
      openChatByDefault: true,
      shouldTakeFocusIfOpensAutomatically: false,
      onBeforeRender: (instance) => {
        instance.on({
          type: BusEventType.VIEW_PRE_CHANGE,
          handler: () => pause(50),
        });
      },
    });
    await pause(150);
    expect(deepActiveElement()).toBe(button);
  });

  it('moves focus into the input on a changeView open by default', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
    });
    focusHostButton();
    await changeView(instance, ViewType.MAIN_WINDOW);
    await waitFor(() => expect(focusIsInInput()).toBe(true));
  });

  it('leaves focus outside when false and the host opens the main window during boot', async () => {
    const button = focusHostButton();
    await contractChat({
      messaging: { skipWelcome: true },
      shouldTakeFocusIfOpensAutomatically: false,
      onBeforeRender: (instance) => {
        instance.once({
          type: BusEventType.VIEW_PRE_CHANGE,
          handler: (event: BusEventViewPreChange) => {
            event.newViewState.mainWindow = true;
          },
        });
      },
    });
    await pause(100);
    expect(deepActiveElement()).toBe(button);
    expect(focusIsInInput()).toBe(false);
  });

  it('moves focus into the input on a changeView open after page load when false', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
      shouldTakeFocusIfOpensAutomatically: false,
    });
    focusHostButton();
    await changeView(instance, ViewType.MAIN_WINDOW);
    await waitFor(() => expect(focusIsInInput()).toBe(true));
  });

  it('moves focus into the input on requestFocus when false', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
      shouldTakeFocusIfOpensAutomatically: false,
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    focusHostButton();
    let result: boolean;
    await act(async () => {
      result = await instance.requestFocus();
    });
    expect(result).toBe(true);
    await waitFor(() => expect(focusIsInInput()).toBe(true));
  });

  it('lets requestFocus move focus after the chat opens by default when false', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
      openChatByDefault: true,
      shouldTakeFocusIfOpensAutomatically: false,
    });
    const button = focusHostButton();
    await pause(100);
    expect(deepActiveElement()).toBe(button);
    let result: boolean;
    await act(async () => {
      result = await instance.requestFocus();
    });
    expect(result).toBe(true);
    await waitFor(() => expect(focusIsInInput()).toBe(true));
  });

  it('leaves focus outside the chat when false and the welcome request is sent at page load', async () => {
    const button = focusHostButton();
    const { instance } = await contractChat({
      openChatByDefault: true,
      shouldTakeFocusIfOpensAutomatically: false,
    });
    await waitFor(() =>
      expect(instance.state.get().isHydratingCounter).toBe(0)
    );
    await pause(100);
    expect(deepActiveElement()).toBe(button);
    expect(focusIsInInput()).toBe(false);
  });

  it('moves focus into a custom panel that opens after page load with the flag false, and back on close', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
      openChatByDefault: true,
      shouldTakeFocusIfOpensAutomatically: false,
    });
    const panel = instance.customPanels.getPanel();
    const content = document.createElement('button');
    content.type = 'button';
    content.textContent = 'Contract panel action';
    // jsdom has no layout; give the host's button a rendered rectangle.
    vi.spyOn(content, 'getClientRects').mockReturnValue([
      new DOMRect(0, 0, 100, 20),
    ] as unknown as DOMRectList);
    await act(async () => {
      instance.writeableElements[
        WriteableElementName.CUSTOM_PANEL_ELEMENT
      ].append(content);
    });
    const button = focusHostButton();
    await pause(100);
    expect(deepActiveElement()).toBe(button);
    const events = recordEvents(instance, [BusEventType.CUSTOM_PANEL_OPEN]);
    await act(async () => panel.open());
    await waitFor(() =>
      expect(events.types()).toEqual([BusEventType.CUSTOM_PANEL_OPEN])
    );
    expect(instance.state.get().customPanels.default.isOpen).toBe(true);
    await waitFor(() =>
      expect(deepActiveElement()).toBe(
        byRole('button', 'Contract panel action')
      )
    );
    await act(async () => panel.close());
    await waitFor(() => expect(deepActiveElement()).toBe(button));
  });
});

// Names the tests set through `strings` and `assistantName`, so the message
// a shortcut moves focus to is found by a name they own.
const STRINGS = { messages_assistantSaid: 'Reply from {assistantName}' };
const REPLY_NAME = 'Reply from Contract bot Hi';

/**
 * Mounts an open chat with one reply and these shortcuts, with focus in the
 * input.
 */
async function openWithReply(
  keyboardShortcuts?: KeyboardShortcuts
): Promise<ChatInstance> {
  const { instance } = await contractChat({
    messaging: { skipWelcome: true },
    assistantName: 'Contract bot',
    strings: STRINGS,
    keyboardShortcuts,
  });
  await changeView(instance, ViewType.MAIN_WINDOW);
  await act(() => instance.messaging.addMessage(textResponse('Hi', 'r1')));
  await act(async () => {
    await instance.requestFocus();
  });
  await waitFor(() => expect(focusIsInInput()).toBe(true));
  return instance;
}

/** Presses a key on the focused element, the way a user would. */
async function press(init: KeyboardEventInit): Promise<void> {
  await act(async () => {
    deepActiveElement().dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, composed: true, ...init })
    );
  });
}

const F6 = { key: 'F6', code: 'F6' };

// @covers instance.requestFocus
describe('requestFocus after the chat shuts down', () => {
  contractSetup();

  it('resolves to false and leaves focus where it was', async () => {
    const { instance, unmount } = await contractChat({
      messaging: { skipWelcome: true },
      openChatByDefault: true,
      lifecycle: { onUnmount: 'destroy' },
    });
    await waitFor(() => expect(focusIsInInput()).toBe(true));
    await act(async () => unmount());
    const button = focusHostButton();
    await expect(instance.requestFocus()).resolves.toBe(false);
    expect(deepActiveElement()).toBe(button);
  });
});

// @covers config.keyboardShortcuts config.keyboardShortcuts.messageFocusToggle
describe('keyboardShortcuts.messageFocusToggle', () => {
  contractSetup();

  it('does nothing by default', async () => {
    await openWithReply();
    await press(F6);
    await pause(100);
    expect(focusIsInInput()).toBe(true);
  });

  it('moves focus from the input to the last message with isOn, and back', async () => {
    await openWithReply({ messageFocusToggle: { isOn: true } });
    await press(F6);
    await waitFor(() =>
      expect(deepActiveElement()).toBe(byRole('button', REPLY_NAME))
    );
    expect(
      isShownWithin(deepActiveElement(), byTestId(PageObjectId.MAIN_PANEL))
    ).toBe(true);
    await press(F6);
    await waitFor(() => expect(focusIsInInput()).toBe(true));
  });

  it('does nothing with key or modifiers set but isOn unset', async () => {
    await openWithReply({
      messageFocusToggle: { key: 'm', modifiers: { ctrl: true } },
    });
    await press({ key: 'm', code: 'KeyM', ctrlKey: true });
    await pause(100);
    expect(focusIsInInput()).toBe(true);
  });

  it('uses the configured key and modifiers in place of F6', async () => {
    await openWithReply({
      messageFocusToggle: { isOn: true, key: 'm', modifiers: { ctrl: true } },
    });
    await press(F6);
    await pause(100);
    expect(focusIsInInput()).toBe(true);
    await press({ key: 'm', code: 'KeyM', ctrlKey: true });
    await waitFor(() =>
      expect(deepActiveElement()).toBe(byRole('button', REPLY_NAME))
    );
  });

  it('does not match when an unset modifier is held', async () => {
    await openWithReply({
      messageFocusToggle: { isOn: true, key: 'm', modifiers: { ctrl: true } },
    });
    await press({ key: 'm', code: 'KeyM', ctrlKey: true, shiftKey: true });
    await pause(100);
    expect(focusIsInInput()).toBe(true);
  });

  it('matches the key case-insensitively', async () => {
    await openWithReply({ messageFocusToggle: { isOn: true, key: 'f6' } });
    await press(F6);
    await waitFor(() =>
      expect(deepActiveElement()).toBe(byRole('button', REPLY_NAME))
    );
  });
});
