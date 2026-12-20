/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';

import {
  BusEvent,
  BusEventHumanAgentEndChat,
  BusEventType,
  ChatInstance,
  PageObjectId,
  ViewType,
} from '../../../aiChatEntry.js';
import {
  DANA,
  FakeDesk,
  changeView,
  contractChat,
  contractSetup,
  deferred,
  fakeBackend,
  fakeDesk,
  getByTestId,
  openChat,
  pause,
  recordEvents,
  textResponse,
  typeText,
} from '../helpers/contract/index.js';

/**
 * A handler that sets `cancel` after an `await`, which the docs allow, and
 * resolves `entered` when it runs.
 */
function cancelAfterAwait() {
  const entered = deferred();
  const handler = async (event: BusEvent & { cancel?: boolean }) => {
    entered.resolve();
    await Promise.resolve();
    event.cancel = true;
  };
  return { handler, entered: entered.promise };
}

const ids = (instance: ChatInstance) =>
  instance.getState().messages.map((message) => message.id);

/** A closed chat with an answering backend and no welcome request. */
async function plainChat() {
  const backend = fakeBackend({ autoResolve: true });
  const { instance } = await contractChat({
    messaging: {
      skipWelcome: true,
      customSendMessage: backend.customSendMessage,
    },
  });
  return instance;
}

/** Opens the chat with the desk plugged in, starts an agent chat, and has Dana join. */
async function joinedChat(desk: FakeDesk) {
  const { instance } = await openChat({ serviceDeskFactory: desk.factory });
  await act(() => instance.serviceDesk.startConversation());
  await act(() => desk.callback().agentJoined(DANA));
  return instance;
}

// @covers event.pre:receive event.receive instance.messaging.addMessage state.messages
describe('cancel on pre:receive', () => {
  contractSetup();

  it('keeps the message out, and receive does not fire', async () => {
    const instance = await plainChat();
    await act(() => instance.messaging.send('hello'));
    const before = ids(instance);
    const events = recordEvents(instance, [BusEventType.RECEIVE]);
    const cancel = cancelAfterAwait();
    instance.on({ type: BusEventType.PRE_RECEIVE, handler: cancel.handler });

    await act(() =>
      instance.messaging.addMessage(textResponse('Kept out', 'r-cancelled'))
    );

    expect(ids(instance)).toEqual(before);
    expect(events.types()).toEqual([]);
  });
});

// @covers event.pre:restartConversation event.restartConversation
// @covers instance.messaging.restartConversation state.messages
describe('cancel on pre:restartConversation', () => {
  contractSetup();

  it('keeps the conversation, restartConversation resolves, and restartConversation does not fire', async () => {
    const instance = await plainChat();
    await act(() => instance.messaging.send('hello'));
    await act(() =>
      instance.messaging.addMessage(textResponse('Still here', 'r-kept'))
    );
    const before = ids(instance);
    const events = recordEvents(instance, [BusEventType.RESTART_CONVERSATION]);
    const cancel = cancelAfterAwait();
    instance.on({
      type: BusEventType.PRE_RESTART_CONVERSATION,
      handler: cancel.handler,
    });

    await act(async () => {
      await expect(
        instance.messaging.restartConversation()
      ).resolves.toBeUndefined();
    });

    expect(ids(instance)).toEqual(before);
    expect(events.types()).toEqual([]);
  });
});

// @covers event.view:pre:change event.view:change instance.changeView state.viewState
describe('cancel on view:pre:change', () => {
  contractSetup();

  it('keeps the view, and view:change does not fire', async () => {
    const instance = await plainChat();
    expect(instance.getState().viewState.mainWindow).toBe(false);
    const events = recordEvents(instance, [BusEventType.VIEW_CHANGE]);
    const cancel = cancelAfterAwait();
    instance.on({
      type: BusEventType.VIEW_PRE_CHANGE,
      handler: cancel.handler,
    });

    await changeView(instance, ViewType.MAIN_WINDOW);

    expect(instance.getState().viewState.mainWindow).toBe(false);
    expect(events.types()).toEqual([]);
  });
});

// @covers event.human_agent:pre:startChat event.human_agent:endChat
// @covers instance.serviceDesk.startConversation state.humanAgent
describe('cancel on human_agent:pre:startChat', () => {
  contractSetup();

  it('skips the desk, startConversation resolves, and endChat fires with requestCancelled', async () => {
    const desk = fakeDesk();
    const { instance } = await openChat({ serviceDeskFactory: desk.factory });
    const events = recordEvents(instance, [BusEventType.HUMAN_AGENT_END_CHAT]);
    const cancel = cancelAfterAwait();
    instance.on({
      type: BusEventType.HUMAN_AGENT_PRE_START_CHAT,
      handler: cancel.handler,
    });

    await act(async () => {
      await expect(
        instance.serviceDesk.startConversation()
      ).resolves.toBeUndefined();
    });

    expect(desk.desk.startChat).not.toHaveBeenCalled();
    expect(
      events
        .of<BusEventHumanAgentEndChat>(BusEventType.HUMAN_AGENT_END_CHAT)
        .map((event) => event.requestCancelled)
    ).toEqual([true]);
    expect(instance.state.get().humanAgent.isConnecting).toBe(false);
  });
});

// @covers event.human_agent:pre:endChat event.human_agent:endChat
// @covers instance.serviceDesk.endConversation state.humanAgent
describe('cancel on human_agent:pre:endChat', () => {
  contractSetup();

  it('keeps the agent chat: no desk endChat, and endChat does not fire', async () => {
    const desk = fakeDesk();
    const instance = await joinedChat(desk);
    const events = recordEvents(instance, [BusEventType.HUMAN_AGENT_END_CHAT]);
    const cancel = cancelAfterAwait();
    instance.on({
      type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
      handler: cancel.handler,
    });

    await act(() => instance.serviceDesk.endConversation());

    expect(desk.desk.endChat).not.toHaveBeenCalled();
    expect(events.types()).toEqual([]);
    expect(instance.state.get().humanAgent.isConnected).toBe(true);
  });
});

// @covers event.human_agent:pre:send event.human_agent:send state.messages
describe('cancel on human_agent:pre:send', () => {
  contractSetup();

  it('stops the typed message: the desk never gets it, and send does not fire', async () => {
    const desk = fakeDesk();
    const instance = await joinedChat(desk);
    const before = ids(instance);
    const events = recordEvents(instance, [BusEventType.HUMAN_AGENT_SEND]);
    const cancel = cancelAfterAwait();
    instance.on({
      type: BusEventType.HUMAN_AGENT_PRE_SEND,
      handler: cancel.handler,
    });

    await typeText('Never sent');
    await act(async () => {
      getByTestId(PageObjectId.INPUT_SEND).click();
    });
    await act(() => cancel.entered);
    // A short wait proves no send follows.
    await pause();

    expect(ids(instance)).toEqual(before);

    expect(desk.desk.sendMessageToAgent).not.toHaveBeenCalled();
    expect(events.types()).toEqual([]);
  });
});

// @covers event.human_agent:pre:receive event.human_agent:receive state.messages
describe('cancel on human_agent:pre:receive', () => {
  contractSetup();

  it("keeps an agent's message out, and receive does not fire", async () => {
    const desk = fakeDesk();
    const instance = await joinedChat(desk);
    const before = ids(instance);
    const events = recordEvents(instance, [BusEventType.HUMAN_AGENT_RECEIVE]);
    const cancel = cancelAfterAwait();
    instance.on({
      type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
      handler: cancel.handler,
    });

    await act(() => desk.callback().sendMessageToUser('Kept out'));

    expect(ids(instance)).toEqual(before);
    expect(events.types()).toEqual([]);
  });
});
