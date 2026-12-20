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
  BusEventHumanAgentPreStartChat,
  BusEventType,
  MessageResponseTypes,
} from '../../../aiChatEntry.js';
import {
  DANA,
  FakeDesk,
  HUMAN_AGENT_EVENTS,
  addConnect,
  contractChat,
  contractSetup,
  fakeBackend,
  fakeDesk,
  recordEvents,
} from '../helpers/contract/index.js';

/** A closed chat with the desk plugged in and an answering backend, not yet loaded. */
async function deskChat(desk: FakeDesk) {
  const backend = fakeBackend({ autoResolve: true });
  const { instance } = await contractChat({
    serviceDeskFactory: desk.factory,
    messaging: {
      skipWelcome: true,
      customSendMessage: backend.customSendMessage,
    },
  });
  return instance;
}

// @covers instance.serviceDesk.startConversation event.human_agent:pre:startChat
// @covers config.serviceDeskFactory state.humanAgent state.messages
describe('serviceDesk.startConversation', () => {
  contractSetup();

  it('with no options, asks the desk to start from a connect response that never joins the conversation', async () => {
    const desk = fakeDesk();
    const instance = await deskChat(desk);
    const events = recordEvents(instance, HUMAN_AGENT_EVENTS);

    await act(() => instance.serviceDesk.startConversation());

    expect(desk.desk.startChat).toHaveBeenCalledTimes(1);
    const [message, options] = desk.desk.startChat.mock.calls[0];
    expect(message.output.generic).toEqual([
      { response_type: MessageResponseTypes.CONNECT_TO_HUMAN_AGENT },
    ]);
    expect(options).toEqual({ preStartChatPayload: undefined });
    expect(events.types()).toEqual([BusEventType.HUMAN_AGENT_PRE_START_CHAT]);
    expect(
      instance.getState().messages.some((stored) => stored.id === message.id)
    ).toBe(false);
    expect(instance.state.get().humanAgent.isConnecting).toBe(true);
  });

  it('starts from the connect response messageID names', async () => {
    const desk = fakeDesk();
    const instance = await deskChat(desk);
    await act(() => instance.messaging.send('hello'));
    await addConnect(instance, 'r-named');

    await act(() =>
      instance.serviceDesk.startConversation({ messageID: 'r-named' })
    );

    expect(desk.desk.startChat).toHaveBeenCalledTimes(1);
    expect(desk.desk.startChat.mock.calls[0][0].id).toBe('r-named');
  });

  it('hands the payload to pre:startChat, and the desk gets what a handler leaves there', async () => {
    const desk = fakeDesk();
    const instance = await deskChat(desk);
    const seen: unknown[] = [];
    instance.on({
      type: BusEventType.HUMAN_AGENT_PRE_START_CHAT,
      handler: (event: BusEventHumanAgentPreStartChat) => {
        seen.push(event.preStartChatPayload);
        event.preStartChatPayload = { topic: 'replaced' };
      },
    });

    await act(() =>
      instance.serviceDesk.startConversation({ payload: { topic: 'billing' } })
    );

    expect(seen).toEqual([{ topic: 'billing' }]);
    expect(desk.desk.startChat).toHaveBeenCalledWith(expect.anything(), {
      preStartChatPayload: { topic: 'replaced' },
    });
  });

  it('rejects with no serviceDeskFactory, before any event', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    const events = recordEvents(instance, HUMAN_AGENT_EVENTS);

    await act(async () => {
      await expect(instance.serviceDesk.startConversation()).rejects.toThrow();
    });
    expect(events.types()).toEqual([]);
  });

  it('rejects while an agent chat is connected, leaving it as it was', async () => {
    const desk = fakeDesk();
    const instance = await deskChat(desk);
    await act(() => instance.serviceDesk.startConversation());
    await act(() => desk.callback().agentJoined(DANA));
    const events = recordEvents(instance, HUMAN_AGENT_EVENTS);

    await act(async () => {
      await expect(instance.serviceDesk.startConversation()).rejects.toThrow();
    });
    expect(desk.desk.startChat).toHaveBeenCalledTimes(1);
    expect(events.types()).toEqual([]);
    await waitFor(() =>
      expect(instance.state.get().humanAgent.isConnected).toBe(true)
    );
  });
});
