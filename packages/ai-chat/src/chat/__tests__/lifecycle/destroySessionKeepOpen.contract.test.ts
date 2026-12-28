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
  ChatInstance,
  PersistableState,
  PublicConfig,
  ViewType,
  readCarbonChatSession,
} from '../../../aiChatEntry';
import {
  DANA,
  ELEMENT_TAGS,
  acceptDisclaimer,
  addConnect,
  changeView,
  contractChat,
  contractElement,
  contractSetup,
  fakeDesk,
  pause,
  showUnread,
  textResponse,
} from '../helpers/contract';

const CLOSED = { launcher: true, mainWindow: false };
const OPEN = { launcher: false, mainWindow: true };

const destroyKeepingView = (instance: ChatInstance) =>
  act(() => instance.destroySession(true));

/** Mounts an open chat with a reply and the unread indicator, so its saved fields differ from their defaults. */
async function usedChat(config: Partial<PublicConfig> = {}) {
  const chat = await contractChat({
    ...config,
    messaging: { skipWelcome: true },
  });
  await changeView(chat.instance, ViewType.MAIN_WINDOW);
  await act(() => chat.instance.messaging.addMessage(textResponse('Hi', 'r1')));
  await showUnread(chat.instance);
  expect(chat.instance.getState().hasSentNonWelcomeMessage).toBe(true);
  return chat;
}

// @covers instance.destroySession state.viewState state.disclaimersAccepted
// @covers state.hasSentNonWelcomeMessage state.showUnreadIndicator
describe('destroySession with keepOpenState true', () => {
  contractSetup();

  it.each([
    ['open', ViewType.MAIN_WINDOW, OPEN],
    ['closed', ViewType.LAUNCHER, CLOSED],
  ])(
    'starts the next mount %s and otherwise reset',
    async (_name, view, viewState) => {
      const config: Partial<PublicConfig> = {
        // The opposite of the saved window, so the config can't pass the test.
        openChatByDefault: view === ViewType.LAUNCHER,
        disclaimer: { isOn: true, disclaimerHTML: '<p>Contract terms</p>' },
      };
      const first = await usedChat(config);
      await acceptDisclaimer(first.instance);
      await changeView(first.instance, view);
      await destroyKeepingView(first.instance);
      first.unmount();
      const { instance } = await contractChat({
        ...config,
        messaging: { skipWelcome: true },
      });
      const state = instance.getState();
      expect(state.viewState).toEqual(viewState);
      expect(state.messages).toEqual([]);
      expect(state.hasSentNonWelcomeMessage).toBe(false);
      expect(state.showUnreadIndicator).toBe(false);
      expect(state.disclaimersAccepted).toEqual({});
    }
  );

  it.each(ELEMENT_TAGS)('starts the next mount of %s open', async (tag) => {
    const options = { properties: { messaging: { skipWelcome: true } } };
    const first = await contractElement(tag, options);
    await changeView(first.instance, ViewType.MAIN_WINDOW);
    await destroyKeepingView(first.instance);
    first.remove();
    await act(() => pause());
    const { instance } = await contractElement(tag, options);
    expect(instance.getState().viewState).toEqual(OPEN);
  });

  it('shows the home screen again in the open window', async () => {
    const config: Partial<PublicConfig> = {
      homescreen: { isOn: true, greeting: 'Hi' },
    };
    const first = await usedChat(config);
    expect(first.instance.getState().homeScreenState.isHomeScreenOpen).toBe(
      false
    );
    await destroyKeepingView(first.instance);
    first.unmount();
    const { instance } = await contractChat({
      ...config,
      messaging: { skipWelcome: true },
    });
    await waitFor(() =>
      expect(instance.getState().homeScreenState.isHomeScreenOpen).toBe(true)
    );
    expect(instance.getState().viewState).toEqual(OPEN);
  });

  it('forgets a live human agent chat', async () => {
    const desk = fakeDesk();
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      serviceDeskFactory: desk.factory,
      serviceDesk: { skipConnectHumanAgentCard: true },
    });
    await addConnect(instance);
    await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalled());
    await act(() => desk.callback().agentJoined(DANA));
    expect(readCarbonChatSession().humanAgentState.isConnected).toBe(true);
    await destroyKeepingView(instance);
    const session = readCarbonChatSession();
    expect(session.viewState).toEqual(OPEN);
    expect(session.humanAgentState.isConnected).toBe(false);
    expect(session.humanAgentState.responseUserProfile).toBeNull();
  });

  it('removes the saved session of a chat that has already shut down', async () => {
    const { instance, unmount } = await usedChat();
    unmount();
    await pause();
    expect(readCarbonChatSession()).not.toBeNull();
    await destroyKeepingView(instance);
    expect(readCarbonChatSession()).toBeNull();
  });

  // @covers config.persistedState config.persistedState.onStateChange
  it('reports the open window to onStateChange, and writes nothing to sessionStorage', async () => {
    const values: PersistableState[] = [];
    const { instance } = await usedChat({
      persistedState: { onStateChange: (state) => values.push(state) },
    });
    await destroyKeepingView(instance);
    const last = values[values.length - 1];
    expect(last.viewState).toEqual(OPEN);
    expect(last.hasSentNonWelcomeMessage).toBe(false);
    expect(readCarbonChatSession()).toBeNull();
  });
});
