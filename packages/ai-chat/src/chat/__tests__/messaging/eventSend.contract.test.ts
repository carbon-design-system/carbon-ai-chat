/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { act, waitFor } from '@testing-library/react';

import {
  BusEvent,
  BusEventPreSend,
  BusEventSend,
  BusEventType,
  ChatInstance,
  EventInput,
  MessageInput,
  MessageInputType,
  MessageRequest,
  MessageSendSource,
  OnErrorData,
  OnErrorType,
} from '../../../aiChatEntry';
import {
  advance,
  contractChat,
  contractSetup,
  describeShared,
  fakeBackend,
  finishSend,
  ids,
  instanceSender,
  mainPanelText,
  recordEvents,
  startSend,
  textResponse,
} from '../helpers/contract';

type EventRequest = MessageRequest<EventInput & MessageInput>;

/** An event message, as a host sends one to tell its backend something. */
function eventMessage(extra: Partial<EventRequest> = {}): EventRequest {
  return {
    input: {
      message_type: MessageInputType.EVENT,
      event: { name: 'page_view' },
    },
    ...extra,
  };
}

/** Whether a bus event carries an event message. */
function carriesEvent(event: BusEvent): boolean {
  return (
    (event as BusEventSend).data?.input?.message_type === MessageInputType.EVENT
  );
}

// @covers instance.messaging.send event.pre:send event.send config.messaging.customSendMessage
// @covers export.aiChatEntry.MessageInputType
describeShared('event message sends', (makeDriver) => {
  it('fires pre:send, then send, then calls customSendMessage', async () => {
    const chat = await makeDriver();
    const order: string[] = [];
    const backendCalls = () => chat.backend.requests.length;
    chat.on([
      {
        type: BusEventType.PRE_SEND,
        handler: (event: BusEventPreSend) =>
          order.push(
            `pre:send ${event.data.input.message_type} after ${backendCalls()} calls`
          ),
      },
      {
        type: BusEventType.SEND,
        handler: (event: BusEventSend) =>
          order.push(
            `send ${event.data.input.message_type} after ${backendCalls()} calls`
          ),
      },
    ]);
    const { sent } = await startSend(chat, eventMessage());
    expect(order).toEqual([
      'pre:send event after 0 calls',
      'send event after 0 calls',
    ]);
    expect(sent.request.input).toMatchObject({
      message_type: MessageInputType.EVENT,
      event: { name: 'page_view' },
    });
  });

  it('fires no send and calls no customSendMessage when pre:send cancels', async () => {
    const chat = await makeDriver();
    chat.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        event.cancel = true;
      },
    });
    const events = recordEvents(chat, [
      BusEventType.PRE_SEND,
      BusEventType.SEND,
    ]);
    let result: unknown = 'pending';
    await act(async () => {
      result = await chat.send(eventMessage());
    });
    expect(result).toBeUndefined();
    expect(events.types()).toEqual([BusEventType.PRE_SEND]);
    expect(chat.backend.requests).toHaveLength(0);
  });

  it('rejects with the pre:send failure, and fires no send', async () => {
    const chat = await makeDriver();
    const failure = new Error('event check failed');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const events = recordEvents(chat, [
        BusEventType.PRE_SEND,
        BusEventType.SEND,
      ]);
      chat.on({
        type: BusEventType.PRE_SEND,
        handler: () => {
          throw failure;
        },
      });
      let rejection: unknown;
      await act(async () => {
        rejection = await chat.send(eventMessage()).catch((error) => error);
      });
      expect(rejection).toBe(failure);
      expect(events.types()).toEqual([BusEventType.PRE_SEND]);
      expect(chat.backend.requests).toHaveLength(0);
    } finally {
      log.mockRestore();
    }
  });

  it('fires no send for an event message a restart drops from the queue', async () => {
    const chat = await makeDriver();
    await startSend(chat, 'hello');
    const events = recordEvents(chat, [
      BusEventType.PRE_SEND,
      BusEventType.SEND,
    ]);
    let queued: Promise<void>;
    await act(async () => {
      queued = chat.send(eventMessage({ id: 'queued-event' }));
    });
    // The event waits behind the turn that's still running.
    await waitFor(() => expect(ids(chat)).toContain('queued-event'));
    await act(() => chat.messaging.restartConversation());
    let result: unknown = 'pending';
    await act(async () => {
      result = await queued;
    });
    expect(result).toBeUndefined();
    expect(events.events.filter(carriesEvent).map(({ type }) => type)).toEqual([
      BusEventType.PRE_SEND,
    ]);
    expect(
      chat.backend.requests.filter(
        ({ request }) => request.input.message_type === MessageInputType.EVENT
      )
    ).toHaveLength(0);
  });

  it('adds no inline error response when customSendMessage rejects an event message', async () => {
    const chat = await makeDriver();
    const started = await startSend(chat, eventMessage({ id: 'failed-event' }));
    let rejection: unknown;
    await act(async () => {
      started.sent.reject(new Error('backend down'));
      rejection = await started.done.catch((error) => error);
    });
    expect((rejection as Error).message).toBe('backend down');
    expect(chat.status()).toBe('error');
    expect(chat.messages().map(({ id }) => id)).toEqual(['failed-event']);
  });

  it('keeps the thread_id an event message brings after a response with context', async () => {
    const chat = await makeDriver();
    await act(() =>
      chat.messaging.addMessage(
        textResponse('Hi', 'context-reply', { context: { step: 1 } })
      )
    );
    const event = await startSend(
      chat,
      eventMessage({ thread_id: 'side-thread' })
    );
    expect(event.sent.request.thread_id).toBe('side-thread');
    await finishSend(event);
    // A text send in the same spot goes to the main thread.
    const text = await startSend(chat, {
      thread_id: 'side-thread',
      input: { text: 'hello' },
    });
    expect(text.sent.request.thread_id).toBe('main');
  });

  it("leaves the caller's event message as it was, lets pre:send edit a copy, and sends a frozen copy", async () => {
    const chat = await makeDriver();
    const writable: boolean[] = [];
    chat.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        writable.push(!Object.isFrozen(event.data.input));
        (event.data.input as EventInput).event = { name: 'edited' };
      },
    });
    const events = recordEvents(chat, [BusEventType.SEND]);
    const request = eventMessage();
    const before = structuredClone(request);
    const started = await startSend(chat, request);
    await finishSend(started);
    expect(writable).toEqual([true]);
    expect(request).toEqual(before);
    expect(Object.isFrozen(request)).toBe(false);
    expect(Object.isFrozen(request.input)).toBe(false);
    const [sendEvent] = events.of<BusEventSend>(BusEventType.SEND);
    expect(Object.isFrozen(sendEvent.data)).toBe(true);
    expect(Object.isFrozen(sendEvent.data.input)).toBe(true);
    expect(sendEvent.data.input).toMatchObject({ event: { name: 'edited' } });
    expect(started.sent.request.input).toMatchObject({
      event: { name: 'edited' },
    });
  });

  it('hands customSendMessage the same send event the bus fired', async () => {
    const chat = await makeDriver();
    const events = recordEvents(chat, [BusEventType.SEND]);
    const { sent } = await startSend(chat, eventMessage());
    const [sendEvent] = events.of<BusEventSend>(BusEventType.SEND);
    expect(sendEvent.source).toBe(MessageSendSource.INSTANCE_SEND);
    expect(sent.options.busEventSend).toEqual({
      type: BusEventType.SEND,
      data: sendEvent.data,
      source: sendEvent.source,
    });
  });
});

// @covers instance.messaging.send event.pre:send event.send
// @covers config.messaging.messageLoadingIndicatorTimeoutSecs state.isMessageLoadingCounter
// @covers event.customRequestFooterSlot
describe('event message sends in the prebuilt chat', () => {
  contractSetup();

  async function mount(
    renderCustomRequestFooter?: () => React.ReactNode,
    onError?: (data: OnErrorData) => void
  ): Promise<{
    instance: ChatInstance;
    backend: ReturnType<typeof fakeBackend>;
  }> {
    const backend = fakeBackend();
    const { instance } = await contractChat({
      openChatByDefault: true,
      onError,
      messaging: {
        skipWelcome: true,
        messageLoadingIndicatorTimeoutSecs: 1,
        customSendMessage: backend.customSendMessage,
      },
      renderCustomRequestFooter,
    });
    return { instance, backend };
  }

  it('shows no message for an event send', async () => {
    const { instance, backend } = await mount(() =>
      React.createElement('span', null, 'Request footer')
    );
    const events = recordEvents(instance, [
      BusEventType.CUSTOM_REQUEST_FOOTER_SLOT,
    ]);
    const sender = instanceSender(instance, backend);
    await finishSend(await startSend(sender, 'Visible request'));
    await waitFor(() => expect(mainPanelText()).toContain('Visible request'));
    await waitFor(() => expect(events.types()).toHaveLength(1));
    const shown = mainPanelText();
    // A label would give a visible request a bubble, and so a footer slot.
    await finishSend(
      await startSend(
        sender,
        eventMessage({ history: { label: 'Event label' } })
      )
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mainPanelText()).toBe(shown);
    expect(events.types()).toHaveLength(1);
  });

  it('shows nothing when an event message fails, and reports the error through onError', async () => {
    const errors: OnErrorData[] = [];
    const { instance, backend } = await mount(undefined, (data) => {
      errors.push(data);
    });
    const sender = instanceSender(instance, backend);
    await finishSend(await startSend(sender, 'Visible request'));
    await waitFor(() => expect(mainPanelText()).toContain('Visible request'));
    const shown = mainPanelText();
    const started = await startSend(
      sender,
      eventMessage({ id: 'failed-event' })
    );
    await act(async () => {
      started.sent.reject(new Error('backend down'));
      await started.done.catch((): void => undefined);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mainPanelText()).toBe(shown);
    expect(errors).toEqual([
      expect.objectContaining({
        errorType: OnErrorType.MESSAGE_COMMUNICATION,
        messageID: 'failed-event',
      }),
    ]);
  });

  it('starts no loading indicator for an event send', async () => {
    const { instance, backend } = await mount();
    const sender = instanceSender(instance, backend);
    vi.useFakeTimers();
    const event = await startSend(sender, eventMessage());
    await advance(5000);
    expect(instance.state.get().isMessageLoadingCounter).toBe(0);
    await finishSend(event);
    // A text send in the same chat counts the indicator once the wait ends.
    const text = await startSend(sender, 'hello');
    text.done.catch((): void => undefined);
    await advance(1000);
    expect(instance.state.get().isMessageLoadingCounter).toBe(1);
  });
});
