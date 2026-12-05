/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import { ChatInstance, PageObjectId, ViewType } from '../../../aiChatEntry';
import {
  byRole,
  byTestId,
  changeView,
  click,
  contractChat,
  contractSetup,
  deepActiveElement,
  fakeBackend,
  finishSend,
  focusHostButton,
  instanceSender,
  isShownWithin,
  pause,
  startSend,
} from '../helpers/contract';

// @covers instance.requestFocus
describe('requestFocus', () => {
  contractSetup();

  async function mountOpen(): Promise<ChatInstance> {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      messaging: { customSendMessage: backend.customSendMessage },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    return instance;
  }

  it('moves focus into the input while the main window is open', async () => {
    const instance = await mountOpen();
    focusHostButton();
    await act(async () => {
      await instance.requestFocus();
    });
    await waitFor(() =>
      expect(
        isShownWithin(deepActiveElement(), byTestId(PageObjectId.INPUT))
      ).toBe(true)
    );
  });

  it('returns true when it moves focus while the main window is open', async () => {
    const instance = await mountOpen();
    focusHostButton();
    let result: boolean;
    await act(async () => {
      result = await instance.requestFocus();
    });
    expect(result).toBe(true);
  });

  it('leaves focus where it is while the main window is closed, and returns false', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
    });
    const button = focusHostButton();
    let result: boolean;
    await act(async () => {
      result = await instance.requestFocus();
    });
    expect(result).toBe(false);
    await pause();
    expect(deepActiveElement()).toBe(button);
  });

  it('resolves false when a page focus trap pulls focus back out', async () => {
    const instance = await mountOpen();
    const button = focusHostButton();
    const trap = (event: FocusEvent) => {
      if (event.target !== button) {
        button.focus();
      }
    };
    document.addEventListener('focusin', trap, true);
    try {
      let result: boolean;
      await act(async () => {
        result = await instance.requestFocus();
      });
      expect(result).toBe(false);
      expect(deepActiveElement()).toBe(button);
    } finally {
      document.removeEventListener('focusin', trap, true);
    }
  });
});

// Copy the tests set through `strings`, so they find controls by an accessible
// name they own rather than by the chat's default text.
const STRINGS = {
  homeScreen_returnToHome: 'Contract back to home',
  homeScreen_returnToAssistant: 'Contract back to conversation',
};

// @covers state.homeScreenState.showBackToAssistant
// @covers state.homeScreenState.isHomeScreenOpen config.homescreen.isOn
describe('home screen back-to-assistant flag', () => {
  contractSetup();

  async function mountWithHomeScreen() {
    const backend = fakeBackend();
    const { instance } = await contractChat({
      homescreen: { isOn: true, greeting: 'Hello' },
      strings: STRINGS,
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    return { instance, backend };
  }

  it('is false while the home screen shows on first open', async () => {
    const { instance } = await mountWithHomeScreen();
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(byTestId(PageObjectId.HOME_SCREEN_PANEL)).not.toBeNull();
    expect(instance.getState().homeScreenState).toEqual({
      isHomeScreenOpen: true,
      showBackToAssistant: false,
    });
  });

  it('stays false when a send closes the home screen', async () => {
    const { instance, backend } = await mountWithHomeScreen();
    await changeView(instance, ViewType.MAIN_WINDOW);
    const started = await startSend(instanceSender(instance, backend), 'hi');
    await finishSend(started);
    expect(instance.getState().homeScreenState).toEqual({
      isHomeScreenOpen: false,
      showBackToAssistant: false,
    });
    expect(byTestId(PageObjectId.HOME_SCREEN_PANEL)).toBeNull();
  });

  it('turns true when the user goes back to the home screen from a conversation, and the home screen offers the way back', async () => {
    const { instance, backend } = await mountWithHomeScreen();
    await changeView(instance, ViewType.MAIN_WINDOW);
    await finishSend(await startSend(instanceSender(instance, backend), 'hi'));
    await click(byRole('button', STRINGS.homeScreen_returnToHome));
    await waitFor(() =>
      expect(instance.getState().homeScreenState).toEqual({
        isHomeScreenOpen: true,
        showBackToAssistant: true,
      })
    );
    expect(byTestId(PageObjectId.HOME_SCREEN_PANEL)).not.toBeNull();

    await click(byRole('button', STRINGS.homeScreen_returnToAssistant));
    await waitFor(() =>
      expect(instance.getState().homeScreenState.isHomeScreenOpen).toBe(false)
    );
    expect(byTestId(PageObjectId.HOME_SCREEN_PANEL)).toBeNull();
  });
});
