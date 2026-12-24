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
  BusEventPreSend,
  BusEventSend,
  BusEventType,
  ChatInstance,
  MessageRequest,
  MessageSendSource,
  PageObjectId,
} from '../../../aiChatEntry';
import {
  allByRole,
  deferred,
  describeShared,
  contractSetup,
  finishSend,
  getByTestId,
  ids,
  openChat,
  recordEvents,
  startSend,
  textResponse,
} from '../helpers/contract';

/**
 * Waits a moment of real time. Handlers use it in place of `pause`, which
 * wraps `act` and would nest it inside the call that fired the handler.
 */
function handlerDelay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

// @covers instance.send event.pre:send event.send state.messages state.status
// @covers config.messaging.customSendMessage export.aiChatEntry.MessageSendSource
describeShared('send', (makeDriver) => {
  it('passes the request to customSendMessage with its text', async () => {
    const chat = await makeDriver();
    const { sent } = await startSend(chat, 'hello');
    expect(sent.request.input.text).toBe('hello');
    // On `main` a plain send leaves `silent` unset, though its type is
    // `boolean`; a host can only rely on it being falsy.
    expect(sent.options.silent).toBeFalsy();
    expect(sent.options.signal).toBeInstanceOf(AbortSignal);
    expect(sent.options.signal.aborted).toBe(false);
  });

  it('resolves only after customSendMessage settles', async () => {
    const chat = await makeDriver();
    const started = await startSend(chat, 'hello');
    let settled = false;
    started.done.then(() => {
      settled = true;
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(settled).toBe(false);
    await finishSend(started);
    expect(settled).toBe(true);
  });

  it('fires pre:send, then send, then calls customSendMessage', async () => {
    const chat = await makeDriver();
    const order: string[] = [];
    const backendCalls = () => chat.backend.requests.length;
    chat.on([
      {
        type: BusEventType.PRE_SEND,
        handler: () => order.push(`pre:send after ${backendCalls()} calls`),
      },
      {
        type: BusEventType.SEND,
        handler: () => order.push(`send after ${backendCalls()} calls`),
      },
    ]);
    await startSend(chat, 'hello');
    expect(order).toEqual(['pre:send after 0 calls', 'send after 0 calls']);
    expect(backendCalls()).toBe(1);
  });

  it('shows, stores, and sends the text a pre:send handler edited', async () => {
    const chat = await makeDriver();
    chat.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        event.data.input.text = 'edited';
      },
    });
    const events = recordEvents(chat, [BusEventType.SEND]);
    const { sent } = await startSend(chat, 'hello');
    expect(sent.request.input.text).toBe('edited');
    expect(events.of<BusEventSend>(BusEventType.SEND)[0].data.input.text).toBe(
      'edited'
    );
    expect(chat.messages()[0]).toMatchObject({ input: { text: 'edited' } });
    await waitFor(() => expect(allByRole('heading', 'edited')).toHaveLength(1));
    expect(allByRole('heading', 'hello')).toHaveLength(0);
  });

  it("keeps a request's history.label in the bubble when a pre:send handler edits its text", async () => {
    const chat = await makeDriver();
    chat.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        event.data.input.text = 'edited value';
      },
    });
    const { sent } = await startSend(chat, {
      input: { text: 'value' },
      history: { label: 'Visible label' },
    });
    expect(sent.request.input.text).toBe('edited value');
    await waitFor(() =>
      expect(allByRole('heading', 'Visible label')).toHaveLength(1)
    );
    expect(allByRole('heading', 'edited value')).toHaveLength(0);
  });

  it('marks a programmatic send with the INSTANCE_SEND source', async () => {
    const chat = await makeDriver();
    const events = recordEvents(chat, [
      BusEventType.PRE_SEND,
      BusEventType.SEND,
    ]);
    const { sent } = await startSend(chat, 'hello');
    expect(sent.options.busEventSend?.source).toBe(
      MessageSendSource.INSTANCE_SEND
    );
    expect(events.of<BusEventSend>(BusEventType.SEND)[0].source).toBe(
      MessageSendSource.INSTANCE_SEND
    );
    expect(events.of<BusEventPreSend>(BusEventType.PRE_SEND)[0].source).toBe(
      MessageSendSource.INSTANCE_SEND
    );
  });

  it('keeps an ID the host set on the request', async () => {
    const chat = await makeDriver();
    const request: MessageRequest = { id: 'host-id', input: { text: 'hello' } };
    const { sent } = await startSend(chat, request);
    expect(sent.request.id).toBe('host-id');
    expect(ids(chat)).toEqual(['host-id']);
  });

  it.each<[string, string | MessageRequest]>([
    ['a string', 'hello'],
    ['a request with no thread_id', { input: { text: 'hello' } }],
  ])('gives %s the main thread_id, before pre:send', async (_case, message) => {
    const chat = await makeDriver();
    const seen: string[] = [];
    chat.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        seen.push(event.data.thread_id);
      },
    });
    const { sent } = await startSend(chat, message);
    expect(seen).toEqual(['main']);
    expect(sent.request.thread_id).toBe('main');
  });

  it("keeps the host's thread_id when no response has a context", async () => {
    const chat = await makeDriver();
    const { sent } = await startSend(chat, {
      input: { text: 'hello' },
      thread_id: 'host-thread',
    });
    expect(sent.request.thread_id).toBe('host-thread');
  });

  it('sends on the main thread_id after a response with a context, unless a pre:send handler sets its own', async () => {
    const chat = await makeDriver();
    await act(() =>
      chat.messaging.addMessage({
        ...textResponse('Hi', 'r1'),
        context: { turn: 1 },
      })
    );
    const seen: string[] = [];
    chat.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        seen.push(event.data.thread_id);
        if (event.data.input.text === 'edited') {
          event.data.thread_id = 'handler-thread';
        }
      },
    });
    const request = (text: string): MessageRequest => ({
      input: { text },
      thread_id: 'host-thread',
    });
    const first = await startSend(chat, request('plain'));
    await finishSend(first);
    const second = await startSend(chat, request('edited'));
    expect(seen).toEqual(['main', 'main']);
    expect(first.sent.request.thread_id).toBe('main');
    expect(second.sent.request.thread_id).toBe('handler-thread');
  });

  it("leaves the caller's message unfrozen and unchanged, and sends a frozen copy", async () => {
    const chat = await makeDriver();
    chat.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        event.data.input.text = 'edited';
      },
    });
    const events = recordEvents(chat, [BusEventType.SEND]);
    const request: MessageRequest = { input: { text: 'hello' } };
    const before = structuredClone(request);
    const started = await startSend(chat, request);
    await finishSend(started);
    const sentEvent = events.of<BusEventSend>(BusEventType.SEND)[0].data;
    expect(sentEvent).not.toBe(request);
    expect(sentEvent.input.text).toBe('edited');
    expect(Object.isFrozen(sentEvent)).toBe(true);
    expect(Object.isFrozen(request)).toBe(false);
    expect(Object.isFrozen(request.input)).toBe(false);
    expect(request).toEqual(before);
    request.input.text = 'changed after the send';
    expect(chat.messages()).toHaveLength(1);
    expect(chat.messages()[0]).toMatchObject({ input: { text: 'edited' } });
  });

  it("leaves a function the caller's message holds unfrozen", async () => {
    const chat = await makeDriver();
    const events = recordEvents(chat, [BusEventType.SEND]);
    const hook = () => {};
    const request = {
      input: { text: 'hello' },
      host_data: { hook },
    } as MessageRequest;
    const started = await startSend(chat, request);
    await finishSend(started);
    const sentEvent = events.of<BusEventSend>(BusEventType.SEND)[0].data;
    expect(Object.isFrozen(sentEvent)).toBe(true);
    expect(Object.isFrozen(hook)).toBe(false);
  });

  it('gives a string send an ID, and the same ID in state and to the backend', async () => {
    const chat = await makeDriver();
    const { sent } = await startSend(chat, 'hello');
    expect(typeof sent.request.id).toBe('string');
    expect(sent.request.id.length).toBeGreaterThan(0);
    expect(chat.messages().map((message) => message.id)).toEqual([
      sent.request.id,
    ]);
  });

  it('moves status from submitted to ready as the turn completes', async () => {
    const chat = await makeDriver();
    expect(chat.status()).toBe('ready');
    const started = await startSend(chat, 'hello');
    expect(chat.status()).toBe('submitted');
    await act(() =>
      chat.messaging.addMessage(
        textResponse('hi there', 'r1', {
          request_id: started.sent.request.id,
        })
      )
    );
    expect(chat.status()).toBe('streaming');
    await finishSend(started);
    await waitFor(() => expect(chat.status()).toBe('ready'));
    expect(chat.messages().map((message) => message.id)).toEqual([
      started.sent.request.id,
      'r1',
    ]);
  });

  it('fires pre:send before the message shows', async () => {
    const chat = await makeDriver();
    const shownAtPreSend: number[] = [];
    chat.on({
      type: BusEventType.PRE_SEND,
      handler: () => {
        shownAtPreSend.push(chat.messages().length);
      },
    });
    await finishSend(await startSend(chat, 'hello'));
    expect(shownAtPreSend).toEqual([0]);
    expect(chat.messages()).toHaveLength(1);
  });

  it('resolves undefined, shows nothing, and fires no send when a pre:send handler cancels after an await', async () => {
    const chat = await makeDriver();
    chat.on({
      type: BusEventType.PRE_SEND,
      handler: async (event: BusEventPreSend) => {
        await handlerDelay();
        event.cancel = true;
      },
    });
    const events = recordEvents(chat, [BusEventType.SEND]);
    let result: unknown = 'unset';
    await act(async () => {
      result = await chat.send('hello');
    });
    expect(result).toBeUndefined();
    expect(chat.messages()).toEqual([]);
    expect(chat.backend.requests).toHaveLength(0);
    expect(events.types()).toEqual([]);
    expect(chat.status()).toBe('ready');
  });

  it('sends the next message right after a canceled one', async () => {
    const chat = await makeDriver();
    chat.on({
      type: BusEventType.PRE_SEND,
      handler: async (event: BusEventPreSend) => {
        if (event.data.input.text === 'first') {
          await handlerDelay();
          event.cancel = true;
        }
      },
    });
    let first: Promise<void>;
    let second: Promise<void>;
    await act(async () => {
      first = chat.send('first');
      second = chat.send('second');
    });
    await expect(first).resolves.toBeUndefined();
    const sent = await chat.backend.next();
    expect(sent.request.input.text).toBe('second');
    await finishSend({ sent, done: second });
    expect(chat.backend.texts()).toEqual(['second']);
    expect(chat.messages().map((message) => message.id)).toEqual([
      sent.request.id,
    ]);
  });

  // Deliberate for now: whether Stop should cancel a send that is still in
  // pre:send is an open Stop decision. Until then, there's no turn to stop.
  it('ignores a Stop made while a pre:send handler is pending, and sends once it accepts', async () => {
    const chat = await makeDriver();
    const release = deferred();
    chat.on({ type: BusEventType.PRE_SEND, handler: () => release.promise });
    const stops = recordEvents(chat, [BusEventType.STOP_STREAMING]);
    let done: Promise<void>;
    await act(async () => {
      done = chat.send('held');
    });
    await act(() => chat.messaging.stop());
    expect(stops.types()).toEqual([]);
    expect(chat.backend.requests).toHaveLength(0);
    await act(async () => {
      release.resolve();
    });
    const sent = await chat.backend.next();
    expect(sent.request.input.text).toBe('held');
    expect(sent.options.signal.aborted).toBe(false);
    await finishSend({ sent, done });
    expect(stops.types()).toEqual([]);
  });

  it('sends a request that holds a typed array', async () => {
    const chat = await makeDriver();
    const request: MessageRequest = {
      input: {
        text: 'bytes',
        structured_data: Object.freeze({
          user_defined: { bytes: new Uint8Array([1, 2]) },
        }),
      },
    };
    const started = await startSend(chat, request);
    const { user_defined: data } = started.sent.request.input.structured_data;
    expect(Array.from(data.bytes as Uint8Array)).toEqual([1, 2]);
    await finishSend(started);
    expect(chat.messages()).toHaveLength(1);
  });

  it('keeps a silent request in messages, marked history.silent', async () => {
    const chat = await makeDriver();
    const { sent } = await startSend(chat, 'quiet', { silent: true });
    expect(sent.options.silent).toBe(true);
    const messages = chat.messages();
    expect(messages.map((message) => message.id)).toEqual([sent.request.id]);
    expect(messages[0].history?.silent).toBe(true);
  });
});

/** A rich document holding one paragraph of text. */
function paragraphDoc(text: string) {
  return {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

/** Puts a one-paragraph rich document in the input, so the send carries `display_content`. */
async function typeRich(instance: ChatInstance, text: string): Promise<void> {
  await act(async () => {
    await instance.input.getEditor();
    await instance.input.updateContent(() => paragraphDoc(text));
  });
}

async function clickSend(): Promise<void> {
  await act(async () => {
    getByTestId(PageObjectId.INPUT_SEND).click();
  });
}

// @covers event.pre:send instance.input
describe('send from the input, with a pre:send edit', () => {
  contractSetup();

  it('keeps showing what the user typed when a handler edits only the text', async () => {
    const { instance, backend } = await openChat();
    instance.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        event.data.input.text = 'edited';
      },
    });
    await typeRich(instance, 'hello');
    await clickSend();
    await waitFor(() => expect(backend.requests).toHaveLength(1));
    const [{ request }] = backend.requests;
    expect(request.input.text).toBe('edited');
    expect(request.input.display_content).toEqual(paragraphDoc('hello'));
    await waitFor(() => expect(allByRole('heading', 'hello')).toHaveLength(1));
    expect(allByRole('heading', 'edited')).toHaveLength(0);
  });

  it('shows the display_content a handler edited', async () => {
    const { instance, backend } = await openChat();
    instance.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        event.data.input.display_content = paragraphDoc('rich edit');
      },
    });
    await typeRich(instance, 'hello');
    await clickSend();
    await waitFor(() => expect(backend.requests).toHaveLength(1));
    expect(backend.requests[0].request.input.display_content).toEqual(
      paragraphDoc('rich edit')
    );
    expect(instance.getState().messages[0]).toMatchObject({
      input: { display_content: paragraphDoc('rich edit') },
    });
    await waitFor(() =>
      expect(allByRole('heading', 'rich edit')).toHaveLength(1)
    );
    expect(allByRole('heading', 'hello')).toHaveLength(0);
  });
});
