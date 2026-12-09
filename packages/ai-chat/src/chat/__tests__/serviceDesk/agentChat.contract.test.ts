// @vitest-environment jsdom
// happy-dom 21 does not retarget event.target out of shadow roots, which the chat's React handlers need.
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
  BusEventHumanAgentPreEndChat,
  BusEventHumanAgentPreSend,
  BusEventType,
  ChatInstance,
  ErrorType,
  HumanAgentMessageType,
  MessageErrorState,
  MessageRequest,
  MessageResponse,
  MessageResponseTypes,
  PageObjectId,
  PublicConfig,
  ServiceDeskCallback,
  ServiceDeskFactoryParameters,
  ViewType,
} from '../../../aiChatEntry';
import {
  ContractMount,
  DANA,
  EVE,
  FakeBackend,
  FakeDesk,
  HUMAN_AGENT_EVENTS,
  addConnect,
  byRole,
  changeView,
  click,
  contractChat,
  contractSetup,
  fakeBackend,
  fakeDesk,
  getByTestId,
  isDisabled,
  openChat,
  pause,
  pickFiles,
  recordEvents,
  typeText,
} from '../helpers/contract';

const humanAgent = (instance: ChatInstance) => instance.getState().humanAgent;

/**
 * A closed chat with the desk plugged in and an answering backend. A first
 * send hydrates it, which builds the desk.
 */
async function deskChat(
  desk: FakeDesk,
  config: Partial<PublicConfig> = {},
  backend: FakeBackend = fakeBackend({ autoResolve: true })
): Promise<ContractMount> {
  const mount = await contractChat({
    serviceDeskFactory: desk.factory,
    ...config,
    serviceDesk: { skipConnectHumanAgentCard: true, ...config.serviceDesk },
    messaging: { customSendMessage: backend.customSendMessage },
  });
  await act(() => mount.instance.send('hello'));
  return mount;
}

/** Connects (auto, agents online) and has `profile` join. */
async function joined(
  instance: ChatInstance,
  desk: FakeDesk,
  profile = DANA
): Promise<void> {
  await addConnect(instance);
  await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalledTimes(1));
  await act(() => desk.callback().agentJoined(profile));
}

// @covers state.humanAgent
describe('state.humanAgent', () => {
  contractSetup();

  // `main`'s state.humanAgent has only the first five fields. The approved
  // additions report screen sharing, reconnecting, typing, availability and
  // uploads too; with no agent chat they're all off.
  const NO_AGENT_ACTIVITY = {
    isScreenSharing: false,
    isReconnecting: false,
    isTyping: false,
    availability: null as null,
    isUploadingFile: false,
  };

  it('starts with no agent chat', async () => {
    const { instance } = await deskChat(fakeDesk());
    expect(humanAgent(instance)).toEqual({
      isConnected: false,
      isConnecting: false,
      isSuspended: false,
      responseUserProfiles: {},
      responseUserProfile: null,
      ...NO_AGENT_ACTIVITY,
    });
  });

  it('is connecting while the request waits, then connected with the agent profile', async () => {
    const desk = fakeDesk();
    const { instance } = await deskChat(desk);
    await addConnect(instance);
    await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalledTimes(1));
    expect(humanAgent(instance)).toEqual(
      expect.objectContaining({ isConnecting: true, isConnected: false })
    );
    await act(() => desk.callback().agentJoined(DANA));
    expect(humanAgent(instance)).toEqual(
      expect.objectContaining({
        isConnecting: false,
        isConnected: true,
        responseUserProfile: DANA,
        responseUserProfiles: { [DANA.id]: DANA },
      })
    );
  });

  it('tracks a transfer and an agent leaving, staying connected', async () => {
    const desk = fakeDesk();
    const { instance } = await deskChat(desk);
    await joined(instance, desk);
    await act(() => desk.callback().beginTransferToAnotherAgent(EVE));
    expect(humanAgent(instance)).toEqual(
      expect.objectContaining({
        isConnected: true,
        responseUserProfile: EVE,
        responseUserProfiles: { [DANA.id]: DANA, [EVE.id]: EVE },
      })
    );
    await act(() => desk.callback().agentLeftChat());
    expect(humanAgent(instance)).toEqual(
      expect.objectContaining({
        isConnected: true,
        responseUserProfile: null,
        responseUserProfiles: { [DANA.id]: DANA, [EVE.id]: EVE },
      })
    );
  });

  it('clears the connection and current profile at the end, keeping the known profiles', async () => {
    const desk = fakeDesk();
    const { instance } = await deskChat(desk);
    await joined(instance, desk);
    await act(() => instance.serviceDesk.endConversation());
    expect(humanAgent(instance)).toEqual({
      isConnected: false,
      isConnecting: false,
      isSuspended: false,
      responseUserProfiles: { [DANA.id]: DANA },
      responseUserProfile: null,
      ...NO_AGENT_ACTIVITY,
    });
  });

  it('clears isConnecting when the request is cancelled', async () => {
    const desk = fakeDesk();
    const { instance } = await deskChat(desk);
    await addConnect(instance);
    await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalledTimes(1));
    await act(() => instance.serviceDesk.endConversation());
    expect(humanAgent(instance)).toEqual(
      expect.objectContaining({ isConnecting: false, isConnected: false })
    );
  });

  // @covers instance.serviceDesk.updateIsSuspended
  it('follows updateIsSuspended while connected, and ignores it with no chat', async () => {
    const desk = fakeDesk();
    const { instance } = await deskChat(desk);
    await act(() => instance.serviceDesk.updateIsSuspended(true));
    expect(humanAgent(instance).isSuspended).toBe(false);
    await joined(instance, desk);
    await act(() => instance.serviceDesk.updateIsSuspended(true));
    expect(humanAgent(instance).isSuspended).toBe(true);
    await act(() => instance.serviceDesk.updateIsSuspended(false));
    expect(humanAgent(instance).isSuspended).toBe(false);
  });

  it('holds the desk state set through updatePersistedState, merged by default', async () => {
    const desk = fakeDesk();
    const { instance } = await deskChat(desk);
    await act(async () => {
      desk.callback().updatePersistedState({ token: 'a', nested: { x: 1 } });
      desk.callback().updatePersistedState({ nested: { y: 2 } });
    });
    const merged = { token: 'a', nested: { x: 1, y: 2 } };
    expect(humanAgent(instance).serviceDeskState).toEqual(merged);
    expect(desk.callback().persistedState()).toEqual(merged);
    await act(async () => {
      desk.callback().updatePersistedState({ token: 'b' }, false);
    });
    expect(humanAgent(instance).serviceDeskState).toEqual({ token: 'b' });
  });
});

// @covers config.serviceDesk config.serviceDesk.allowReconnect
// @covers config.serviceDeskFactory state.humanAgent
describe('reloading during an agent chat', () => {
  contractSetup();

  /** Joins an agent chat, saves desk state, and unmounts, keeping session storage. */
  async function joinThenUnmount(): Promise<void> {
    const desk = fakeDesk();
    const { instance, unmount } = await deskChat(desk);
    await joined(instance, desk);
    await act(async () => {
      desk.callback().updatePersistedState({ token: 'saved' });
    });
    unmount();
  }

  /** Mounts again, as a page reload would, and sends to hydrate. */
  async function remount(
    reconnect: (() => Promise<boolean>) | undefined,
    config: Partial<PublicConfig> = {}
  ) {
    const reconnectMock = reconnect && vi.fn(reconnect);
    const desk = fakeDesk({ reconnect: reconnectMock });
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      serviceDeskFactory: desk.factory,
      ...config,
      messaging: { customSendMessage: backend.customSendMessage },
    });
    return { desk, instance, reconnect: reconnectMock };
  }

  it('restores the agent state, and gives the factory the saved desk state', async () => {
    await joinThenUnmount();
    const { desk, instance } = await remount(() => Promise.resolve(true));
    expect(humanAgent(instance)).toEqual(
      expect.objectContaining({
        isConnected: true,
        responseUserProfile: DANA,
        serviceDeskState: { token: 'saved' },
      })
    );
    // `main` calls the factory at the first load, not at mount, so the restored
    // state shows before any desk exists; calling it at mount waits for 2.0.0
    // (MAIN-NOTES M85 (2.0.0)).
    expect(desk.factory).not.toHaveBeenCalled();
    await act(() => instance.send('again'));
    expect(desk.factory).toHaveBeenCalledTimes(1);
    expect(desk.factory.mock.calls[0][0].persistedState).toEqual({
      token: 'saved',
    });
  });

  it('reconnects through the desk by default, staying connected', async () => {
    await joinThenUnmount();
    const { instance, reconnect } = await remount(() => Promise.resolve(true));
    await act(() => instance.send('again'));
    await waitFor(() => expect(reconnect).toHaveBeenCalledTimes(1));
    await pause();
    expect(humanAgent(instance).isConnected).toBe(true);
  });

  // @covers event.human_agent:pre:endChat event.human_agent:endChat
  it('fires no end events and makes no desk endChat call when the desk reconnects', async () => {
    await joinThenUnmount();
    const { desk, instance, reconnect } = await remount(() =>
      Promise.resolve(true)
    );
    const events = recordEvents(instance, HUMAN_AGENT_EVENTS);
    await act(() => instance.send('again'));
    await waitFor(() => expect(reconnect).toHaveBeenCalledTimes(1));
    // A short wait proves no end follows.
    await pause();
    expect(events.types()).toEqual([]);
    expect(desk.desk.endChat).not.toHaveBeenCalled();
  });

  // MAIN-NOTES M85: reload ends locally without end events or a remote desk call.
  // @covers event.human_agent:pre:endChat event.human_agent:endChat
  it.each([
    ['returns false', () => Promise.resolve(false)],
    ['has no reconnect method', undefined],
    [
      'rejects reconnect',
      () => Promise.reject(new Error('Contract reconnect failure')),
    ],
  ] as const)(
    'ends locally when the desk %s',
    async (_case, reconnectMethod) => {
      await joinThenUnmount();
      const { desk, instance, reconnect } = await remount(reconnectMethod);
      const events = recordEvents(instance, HUMAN_AGENT_EVENTS);
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        await act(() => instance.send('again'));
        await waitFor(() =>
          expect(humanAgent(instance).isConnected).toBe(false)
        );
        await pause();
        if (reconnect) {
          expect(reconnect).toHaveBeenCalledTimes(1);
        }
        expect(events.types()).toEqual([]);
        expect(desk.desk.endChat).not.toHaveBeenCalled();
      } finally {
        error.mockRestore();
      }
    }
  );

  // @covers event.human_agent:pre:endChat event.human_agent:endChat
  it('does not reconnect when allowReconnect is false, and ends locally without end events', async () => {
    await joinThenUnmount();
    const { desk, instance, reconnect } = await remount(
      () => Promise.resolve(true),
      { serviceDesk: { allowReconnect: false } }
    );
    const events = recordEvents(instance, HUMAN_AGENT_EVENTS);
    await act(() => instance.send('again'));
    await waitFor(() => expect(humanAgent(instance).isConnected).toBe(false));
    await pause();
    expect(reconnect).not.toHaveBeenCalled();
    expect(events.types()).toEqual([]);
    expect(desk.desk.endChat).not.toHaveBeenCalled();
  });

  // @covers event.human_agent:pre:endChat event.human_agent:endChat
  it('ends locally without calling a pre:endChat handler that would cancel', async () => {
    await joinThenUnmount();
    const { desk, instance } = await remount(() => Promise.resolve(false));
    const handler = vi.fn((event: BusEventHumanAgentPreEndChat) => {
      event.cancelEndChat = true;
      event.preEndChatPayload = { reason: 'reload' };
    });
    instance.on({ type: BusEventType.HUMAN_AGENT_PRE_END_CHAT, handler });
    const events = recordEvents(instance, HUMAN_AGENT_EVENTS);
    await act(() => instance.send('again'));
    await waitFor(() => expect(humanAgent(instance).isConnected).toBe(false));
    await pause();
    expect(handler).not.toHaveBeenCalled();
    expect(events.types()).toEqual([]);
    expect(desk.desk.endChat).not.toHaveBeenCalled();
  });

  // @covers event.human_agent:pre:endChat event.human_agent:endChat
  it('ends locally without calling a pre:endChat handler that would throw', async () => {
    await joinThenUnmount();
    const { desk, instance } = await remount(() => Promise.resolve(false));
    const failure = new Error('Contract pre:endChat failure');
    const handler = vi.fn(() => {
      throw failure;
    });
    instance.on({ type: BusEventType.HUMAN_AGENT_PRE_END_CHAT, handler });
    const events = recordEvents(instance, HUMAN_AGENT_EVENTS);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await act(() => instance.send('again'));
      await waitFor(() => expect(humanAgent(instance).isConnected).toBe(false));
      await pause();
      expect(error.mock.calls.some((call) => call.includes(failure))).toBe(
        false
      );
    } finally {
      error.mockRestore();
    }
    expect(handler).not.toHaveBeenCalled();
    expect(events.types()).toEqual([]);
    expect(desk.desk.endChat).not.toHaveBeenCalled();
  });
});

// @covers config.serviceDeskFactory event.human_agent:pre:endChat
// @covers event.human_agent:endChat
describe('a new serviceDeskFactory during an agent chat', () => {
  contractSetup();

  // `main` ends a live agent chat as soon as the factory changes. The
  // approved rule (documented on `serviceDeskFactory` and in
  // CustomServiceDesks.md) is that a new factory never cuts a live agent
  // chat: the running desk stays, and the new factory takes over once that
  // chat ends.

  /** A joined agent chat on `first`, then a rerender with `second`'s factory. */
  async function swapDuringChat(first: FakeDesk, second: FakeDesk) {
    const backend = fakeBackend({ autoResolve: true });
    const props = (desk: FakeDesk) => ({
      serviceDeskFactory: desk.factory,
      serviceDesk: { skipConnectHumanAgentCard: true },
      messaging: { customSendMessage: backend.customSendMessage },
    });
    const { instance, rerender } = await contractChat(props(first));
    await act(() => instance.send('hello'));
    await joined(instance, first);
    const events = recordEvents(instance, [
      BusEventType.HUMAN_AGENT_PRE_END_CHAT,
      BusEventType.HUMAN_AGENT_END_CHAT,
    ]);
    await rerender(props(second));
    // A short wait to show no end and no new desk follow.
    await pause();
    return { instance, events };
  }

  it('keeps the live chat on the old desk', async () => {
    const first = fakeDesk();
    const second = fakeDesk();
    const { instance, events } = await swapDuringChat(first, second);
    expect(second.factory).not.toHaveBeenCalled();
    expect(first.desk.endChat).not.toHaveBeenCalled();
    expect(events.types()).toEqual([]);
    expect(humanAgent(instance).isConnected).toBe(true);
    await changeView(instance, ViewType.MAIN_WINDOW);
    await typeAndSend('still here');
    await waitFor(() =>
      expect(first.desk.sendMessageToAgent).toHaveBeenCalledTimes(1)
    );
    expect(first.desk.sendMessageToAgent.mock.calls[0][0].input.text).toBe(
      'still here'
    );
    expect(second.desk.sendMessageToAgent).not.toHaveBeenCalled();
  });

  // @covers instance.serviceDesk.endConversation
  it('builds the new desk once the live chat ends', async () => {
    const first = fakeDesk();
    const second = fakeDesk();
    const { instance, events } = await swapDuringChat(first, second);
    await act(() => instance.serviceDesk.endConversation());
    await waitFor(() => expect(second.factory).toHaveBeenCalledTimes(1));
    expect(first.desk.endChat).toHaveBeenCalledTimes(1);
    expect(events.types()).toEqual([
      BusEventType.HUMAN_AGENT_PRE_END_CHAT,
      BusEventType.HUMAN_AGENT_END_CHAT,
    ]);
    expect(humanAgent(instance).isConnected).toBe(false);
  });
});

// @covers config.serviceDeskFactory
describe('a new serviceDeskFactory with no agent chat', () => {
  contractSetup();

  /** Props whose factory is a new function on each call, recording which call made it. */
  function churningProps(
    desk: FakeDesk,
    backend: ReturnType<typeof fakeBackend>,
    calledBy: number[],
    extra: Partial<PublicConfig> = {}
  ) {
    let renders = 0;
    return () => {
      const render = renders++;
      return {
        ...extra,
        serviceDeskFactory: (parameters: ServiceDeskFactoryParameters) => {
          calledBy.push(render);
          return desk.factory(parameters);
        },
        messaging: { customSendMessage: backend.customSendMessage },
      };
    };
  }

  it('is not called before the first load; the first load calls the latest one', async () => {
    const calledBy: number[] = [];
    const props = churningProps(
      fakeDesk(),
      fakeBackend({ autoResolve: true }),
      calledBy
    );
    const { instance, rerender } = await contractChat(props());
    await rerender(props());
    await rerender(props());
    await rerender(props());
    // A short wait to show no call follows.
    await pause();
    // `main` calls the factory at the first load, not at mount (MAIN-NOTES M85
    // (2.0.0)).
    expect(calledBy).toEqual([]);
    await act(() => instance.send('hello'));
    expect(calledBy).toEqual([3]);
  });

  it('is called again on each rerender after the chat loaded', async () => {
    const desk = fakeDesk();
    const calledBy: number[] = [];
    const props = churningProps(
      desk,
      fakeBackend({ autoResolve: true }),
      calledBy,
      { serviceDesk: { skipConnectHumanAgentCard: true } }
    );
    const { instance, rerender } = await contractChat(props());
    await act(() => instance.send('hello'));
    await rerender(props());
    await rerender(props());
    // `main` rebuilds a loaded desk on every new factory, even with no agent
    // chat; keeping it idle waits for 2.0.0 (MAIN-NOTES M85 (2.0.0)).
    await waitFor(() => expect(calledBy).toEqual([0, 1, 2]));
    await addConnect(instance);
    await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalledTimes(1));
    expect(calledBy).toEqual([0, 1, 2]);
  });
});

const STRINGS = {
  agent_startChat: 'Contract connect',
  input_uploadButtonLabel: 'Contract attach',
  errors_connectingToHumanAgent: 'Contract cannot connect',
};

/** Opens the chat with the desk plugged in, and connects through the card's button. */
async function openAndConnectByCard(desk: FakeDesk) {
  const opened = await openChat({
    serviceDeskFactory: desk.factory,
    strings: STRINGS,
  });
  await addConnect(opened.instance);
  await waitFor(() => byRole('button', STRINGS.agent_startChat));
  return opened;
}

/** Types into the input and clicks send. */
async function typeAndSend(text: string): Promise<void> {
  await typeText(text);
  await act(async () => {
    getByTestId(PageObjectId.INPUT_SEND).click();
  });
}

// @covers response-type.connect_to_agent event.human_agent:pre:startChat
// @covers config.serviceDesk.skipConnectHumanAgentCard
describe('the connect-to-agent card', () => {
  contractSetup();

  it('starts the chat when the user clicks its button', async () => {
    const desk = fakeDesk();
    const { instance } = await openAndConnectByCard(desk);
    const events = recordEvents(instance, HUMAN_AGENT_EVENTS);
    expect(desk.desk.startChat).not.toHaveBeenCalled();
    await click(byRole('button', STRINGS.agent_startChat));
    await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalledTimes(1));
    expect(events.types()).toEqual([BusEventType.HUMAN_AGENT_PRE_START_CHAT]);
    expect(desk.desk.startChat.mock.calls[0][0].id).toBe('r-connect');
    expect(humanAgent(instance).isConnecting).toBe(true);
  });

  it('shows the connecting error and ends the request when the desk startChat rejects', async () => {
    const desk = fakeDesk();
    desk.desk.startChat.mockImplementation(() =>
      Promise.reject(new Error('desk down'))
    );
    const { instance } = await openAndConnectByCard(desk);
    const events = recordEvents(instance, HUMAN_AGENT_EVENTS);
    await click(byRole('button', STRINGS.agent_startChat));
    await waitFor(() =>
      expect(events.of(BusEventType.HUMAN_AGENT_END_CHAT)).toHaveLength(1)
    );
    // A short wait lets a rejection nothing caught surface and fail the test.
    await pause();
    expect(events.types()).toEqual([
      BusEventType.HUMAN_AGENT_PRE_START_CHAT,
      BusEventType.HUMAN_AGENT_END_CHAT,
    ]);
    expect(events.of(BusEventType.HUMAN_AGENT_END_CHAT)[0]).toEqual({
      type: BusEventType.HUMAN_AGENT_END_CHAT,
      endedByHumanAgent: false,
      requestCancelled: true,
    });
    const { messages } = instance.getState();
    const last = messages[messages.length - 1] as MessageResponse;
    expect(last.output.generic).toEqual([
      expect.objectContaining({
        response_type: MessageResponseTypes.INLINE_ERROR,
        text: STRINGS.errors_connectingToHumanAgent,
      }),
    ]);
    expect(humanAgent(instance)).toEqual(
      expect.objectContaining({ isConnecting: false, isConnected: false })
    );
  });
});

// @covers config.serviceDeskFactory
describe('the connect-to-agent card with no desk', () => {
  contractSetup();

  it('logs the error when the factory failed and the user clicks its button', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { instance } = await openChat({
        serviceDeskFactory: () => Promise.reject(new Error('Contract no desk')),
        strings: STRINGS,
      });
      await addConnect(instance);
      await waitFor(() => byRole('button', STRINGS.agent_startChat));
      error.mockClear();
      const events = recordEvents(instance, [
        BusEventType.HUMAN_AGENT_PRE_START_CHAT,
        BusEventType.HUMAN_AGENT_PRE_END_CHAT,
        BusEventType.HUMAN_AGENT_END_CHAT,
      ]);
      await click(byRole('button', STRINGS.agent_startChat));
      await waitFor(() => expect(error).toHaveBeenCalled());
      expect(
        error.mock.calls.some((call) =>
          call.some((value) => value instanceof Error)
        )
      ).toBe(true);
      expect(humanAgent(instance)).toEqual(
        expect.objectContaining({ isConnecting: false, isConnected: false })
      );
      expect(events.types()).toEqual([]);
    } finally {
      error.mockRestore();
    }
  });
});

/** Opens the chat and joins an agent through the card. */
async function openAndJoin(desk: FakeDesk) {
  const opened = await openAndConnectByCard(desk);
  await click(byRole('button', STRINGS.agent_startChat));
  await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalledTimes(1));
  await act(() => desk.callback().agentJoined(DANA));
  return opened;
}

// @covers event.human_agent:pre:send event.human_agent:send
describe('typing to an agent', () => {
  contractSetup();

  it('sends typed text to the desk, not to customSendMessage, between pre:send and send', async () => {
    const desk = fakeDesk();
    const { instance, backend } = await openAndJoin(desk);
    const events = recordEvents(instance, HUMAN_AGENT_EVENTS);
    const order: string[] = [];
    const deskCalls = () => desk.desk.sendMessageToAgent.mock.calls.length;
    instance.on([
      {
        type: BusEventType.HUMAN_AGENT_PRE_SEND,
        handler: () => order.push(`pre:send after ${deskCalls()} desk calls`),
      },
      {
        type: BusEventType.HUMAN_AGENT_SEND,
        handler: () => order.push(`send after ${deskCalls()} desk calls`),
      },
    ]);
    await typeAndSend('Hello agent');
    await waitFor(() =>
      expect(events.of(BusEventType.HUMAN_AGENT_SEND)).toHaveLength(1)
    );
    expect(order).toEqual([
      'pre:send after 0 desk calls',
      'send after 1 desk calls',
    ]);
    expect(backend.requests).toHaveLength(0);
    const [message, , additionalData] =
      desk.desk.sendMessageToAgent.mock.calls[0];
    expect(message.input).toEqual(
      expect.objectContaining({
        text: 'Hello agent',
        agent_message_type: HumanAgentMessageType.FROM_USER,
      })
    );
    expect(additionalData).toEqual({ filesToUpload: [] });
    const sent = events.of<BusEventHumanAgentPreSend>(
      BusEventType.HUMAN_AGENT_SEND
    )[0];
    expect(sent.data.id).toBe(message.id);
    expect(sent.files).toEqual([]);
    const stored = instance
      .getState()
      .messages.find((stored) => stored.id === message.id) as MessageRequest;
    expect(stored.input.text).toBe('Hello agent');
    expect(stored.history.error_state).toBe(MessageErrorState.NONE);
  });

  it('sends the edits a pre:send handler makes', async () => {
    const desk = fakeDesk();
    const { instance } = await openAndJoin(desk);
    instance.on({
      type: BusEventType.HUMAN_AGENT_PRE_SEND,
      handler: (event: BusEventHumanAgentPreSend) => {
        event.data.input.text = 'edited';
      },
    });
    await typeAndSend('original');
    await waitFor(() =>
      expect(desk.desk.sendMessageToAgent).toHaveBeenCalledTimes(1)
    );
    expect(desk.desk.sendMessageToAgent.mock.calls[0][0].input.text).toBe(
      'edited'
    );
  });

  it('fires no send and marks the message failed when the desk rejects it', async () => {
    const desk = fakeDesk();
    desk.desk.sendMessageToAgent.mockImplementation(() =>
      Promise.reject(new Error('desk refused'))
    );
    const { instance } = await openAndJoin(desk);
    const events = recordEvents(instance, HUMAN_AGENT_EVENTS);
    await typeAndSend('refused');
    await waitFor(() => expect(instance.getState().status).toBe('error'));
    expect(events.types()).toEqual([BusEventType.HUMAN_AGENT_PRE_SEND]);
    const [message] = desk.desk.sendMessageToAgent.mock.calls[0];
    const stored = instance
      .getState()
      .messages.find((stored) => stored.id === message.id);
    expect(stored.history.error_state).toBe(MessageErrorState.FAILED);
  });

  it.each([
    ['the messageID the desk was given', 'given'],
    ["the message's own id", 'own'],
  ])(
    'marks a sent message failed for a USER_MESSAGE error naming %s',
    async (_case, named) => {
      const desk = fakeDesk();
      const { instance } = await openAndJoin(desk);
      await typeAndSend('later failed');
      await waitFor(() =>
        expect(desk.desk.sendMessageToAgent).toHaveBeenCalledTimes(1)
      );
      const [message, messageID] = desk.desk.sendMessageToAgent.mock.calls[0];
      const errorState = () =>
        instance.getState().messages.find((stored) => stored.id === message.id)
          .history.error_state;
      await waitFor(() => expect(errorState()).toBe(MessageErrorState.NONE));
      expect(messageID).not.toBe(message.id);
      await act(() =>
        desk.callback().setErrorStatus({
          type: ErrorType.USER_MESSAGE,
          messageID: named === 'given' ? messageID : message.id,
        })
      );
      expect(errorState()).toBe(MessageErrorState.FAILED);
    }
  );

  it('tells the desk the user is typing', async () => {
    const desk = fakeDesk();
    await openAndJoin(desk);
    await typeText('typing');
    await waitFor(() =>
      expect(desk.desk.userTyping.mock.calls[0]).toEqual([true])
    );
  });

  // @covers instance.serviceDesk.updateIsSuspended
  it('sends typed text to the assistant while the agent chat is suspended', async () => {
    const desk = fakeDesk();
    const { instance, backend } = await openAndJoin(desk);
    await act(() => instance.serviceDesk.updateIsSuspended(true));
    const events = recordEvents(instance, HUMAN_AGENT_EVENTS);
    await typeAndSend('to the assistant');
    await waitFor(() => expect(backend.texts()).toEqual(['to the assistant']));
    expect(desk.desk.sendMessageToAgent).not.toHaveBeenCalled();
    expect(events.types()).toEqual([]);
  });
});

const DESK_STRINGS = {
  ...STRINGS,
  fileSharing_removeButtonTitleWithName: 'Contract remove {filename}',
  fileSharing_unsupportedType: 'Contract wrong type {filename}',
  fileSharing_tooManyFiles: 'Contract too many, at most {maxFiles}',
};

/** The text of every live region on the page, through shadow roots. */
function liveText(root: ParentNode = document): string {
  let text = '';
  for (const element of Array.from(root.querySelectorAll('*'))) {
    if (element.getAttribute('aria-live')) {
      text += ` ${element.textContent ?? ''}`;
    }
    if (element.shadowRoot) {
      text += liveText(element.shadowRoot);
    }
  }
  return text;
}

/** Opens the chat, joins an agent, and sets the desk's upload capabilities. */
async function joinWithUploads(
  desk: FakeDesk,
  capabilities: Parameters<ServiceDeskCallback['updateCapabilities']>[0]
) {
  const opened = await openChat({
    serviceDeskFactory: desk.factory,
    strings: DESK_STRINGS,
  });
  await addConnect(opened.instance);
  await waitFor(() => byRole('button', STRINGS.agent_startChat));
  await click(byRole('button', STRINGS.agent_startChat));
  await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalledTimes(1));
  await act(() => desk.callback().agentJoined(DANA));
  await act(async () => {
    desk.callback().updateCapabilities({
      allowFileUploads: true,
      ...capabilities,
    });
  });
  return opened;
}

const pdf = (name: string) =>
  new File(['x'], name, { type: 'application/pdf' });

// @covers config.serviceDeskFactory state.pendingUploads
describe('files picked during an agent chat', () => {
  contractSetup();

  it('shows a picked file as attached and sends it to the desk with the next message', async () => {
    const desk = fakeDesk();
    const { instance } = await joinWithUploads(desk, {
      allowMultipleFileUploads: true,
    });
    await pickFiles(STRINGS.input_uploadButtonLabel, [pdf('report.pdf')]);
    await waitFor(() =>
      expect(instance.state.get().pendingUploads).toEqual([
        expect.objectContaining({ status: 'complete' }),
      ])
    );
    expect(instance.state.get().pendingUploads[0].file.name).toBe('report.pdf');
    expect(byRole('button', 'Contract remove report.pdf')).not.toBeNull();
    expect(desk.desk.filesSelectedForUpload).toHaveBeenCalledTimes(1);
    await typeAndSend('with a file');
    await waitFor(() =>
      expect(desk.desk.sendMessageToAgent).toHaveBeenCalledTimes(1)
    );
    const [, , { filesToUpload }] = desk.desk.sendMessageToAgent.mock.calls[0];
    expect(filesToUpload.map((upload) => upload.file.name)).toEqual([
      'report.pdf',
    ]);
    expect(instance.state.get().pendingUploads).toEqual([]);
  });

  it('sends no file after the user removes it', async () => {
    const desk = fakeDesk();
    await joinWithUploads(desk, { allowMultipleFileUploads: true });
    await pickFiles(STRINGS.input_uploadButtonLabel, [pdf('report.pdf')]);
    await click(byRole('button', 'Contract remove report.pdf'));
    await typeAndSend('without the file');
    await waitFor(() =>
      expect(desk.desk.sendMessageToAgent).toHaveBeenCalledTimes(1)
    );
    expect(desk.desk.sendMessageToAgent.mock.calls[0][2]).toEqual({
      filesToUpload: [],
    });
  });

  it('keeps Send disabled while the desk marks a picked file as failed', async () => {
    const desk = fakeDesk();
    const { instance } = await joinWithUploads(desk, {
      allowMultipleFileUploads: true,
    });
    await pickFiles(STRINGS.input_uploadButtonLabel, [pdf('report.pdf')]);
    const [id] = instance.state.get().pendingUploads.map(({ id }) => id);
    await act(() =>
      desk.callback().setFileUploadStatus(id, true, 'The desk refused it.')
    );
    await typeText('with a failed file');
    expect(isDisabled(getByTestId(PageObjectId.INPUT_SEND))).toBe(true);
    await click(getByTestId(PageObjectId.INPUT_SEND));
    await pause();
    expect(desk.desk.sendMessageToAgent).not.toHaveBeenCalled();
  });

  it('announces and stages nothing for a file type the desk does not take', async () => {
    const desk = fakeDesk();
    const { instance } = await joinWithUploads(desk, {
      allowMultipleFileUploads: true,
      allowedFileUploadTypes: 'image/*',
    });
    await pickFiles(STRINGS.input_uploadButtonLabel, [pdf('report.pdf')]);
    await waitFor(() =>
      expect(liveText()).toContain('Contract wrong type report.pdf')
    );
    expect(instance.state.get().pendingUploads).toEqual([]);
    expect(desk.desk.filesSelectedForUpload).not.toHaveBeenCalled();
  });

  it('stages one file for a desk that takes one, announces the rest, then disables the button', async () => {
    const desk = fakeDesk();
    const { instance } = await joinWithUploads(desk, {
      allowMultipleFileUploads: false,
    });
    await pickFiles(STRINGS.input_uploadButtonLabel, [
      pdf('first.pdf'),
      pdf('second.pdf'),
    ]);
    await waitFor(() =>
      expect(liveText()).toContain('Contract too many, at most 1')
    );
    expect(
      instance.state.get().pendingUploads.map(({ file }) => file.name)
    ).toEqual(['first.pdf']);
    expect(desk.desk.filesSelectedForUpload).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(
        isDisabled(byRole('button', STRINGS.input_uploadButtonLabel))
      ).toBe(true)
    );
  });
});
