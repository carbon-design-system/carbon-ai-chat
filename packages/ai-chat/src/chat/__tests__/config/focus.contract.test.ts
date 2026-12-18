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
  ViewType,
  WriteableElementName,
} from '../../../aiChatEntry';
import {
  byRole,
  changeView,
  contractChat,
  contractSetup,
  deepActiveElement,
  focusHostButton,
  focusIsInInput,
  pause,
  recordEvents,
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

  // MAIN-NOTES M55 (2.0.0): false blocks the shared focus manager in 1.x.
  it('leaves focus outside on a changeView open when false', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
      shouldTakeFocusIfOpensAutomatically: false,
    });
    const button = focusHostButton();
    await changeView(instance, ViewType.MAIN_WINDOW);
    await pause(100);
    expect(deepActiveElement()).toBe(button);
    expect(focusIsInInput()).toBe(false);
  });

  it('returns false and leaves focus outside on requestFocus when false', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
      shouldTakeFocusIfOpensAutomatically: false,
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    const button = focusHostButton();
    let result: boolean | void;
    await act(async () => {
      result = instance.requestFocus();
    });
    expect(result).toBe(false);
    await pause(100);
    expect(deepActiveElement()).toBe(button);
    expect(focusIsInInput()).toBe(false);
  });

  it('keeps requestFocus blocked after the chat opens by default when false', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
      openChatByDefault: true,
      shouldTakeFocusIfOpensAutomatically: false,
    });
    const button = focusHostButton();
    await pause(100);
    expect(deepActiveElement()).toBe(button);
    let result: boolean | void;
    await act(async () => {
      result = instance.requestFocus();
    });
    expect(result).toBe(false);
    await pause(100);
    expect(deepActiveElement()).toBe(button);
    expect(focusIsInInput()).toBe(false);
  });

  it('leaves outside focus in place when a custom panel opens and closes with the flag false', async () => {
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
    const events = recordEvents(instance, [BusEventType.CUSTOM_PANEL_OPEN]);
    await act(async () => panel.open());
    await waitFor(() =>
      expect(events.types()).toEqual([BusEventType.CUSTOM_PANEL_OPEN])
    );
    expect(instance.state.get().customPanels.default.isOpen).toBe(true);
    expect(byRole('button', 'Contract panel action')).not.toBeNull();
    expect(deepActiveElement()).toBe(button);
    expect(focusIsInInput()).toBe(false);
    await act(async () => panel.close());
    expect(instance.state.get().customPanels.default.isOpen).toBe(false);
    await pause(100);
    expect(deepActiveElement()).toBe(button);
    expect(focusIsInInput()).toBe(false);
  });
});
