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
  BusEventHistoryBegin,
  BusEventHistoryEnd,
  BusEventPreReceive,
  BusEventPreSend,
  BusEventReceive,
  BusEventSend,
  BusEventType,
  HistoryItem,
  Message,
  MessageState,
} from '../../../aiChatEntry';
import {
  ContractDriver,
  EventRecorder,
  addChunk,
  contractChat,
  contractSetup,
  describeShared,
  fakeBackend,
  finalChunk,
  finishSend,
  partialText,
  recordEvents,
  startSend,
  textItem,
  textResponse,
} from '../helpers/contract';

/** Thread values a host keeps on its own messages. The chat never reads them. */
const HOST_THREAD = {
  thread_id: 'host-thread',
  parent_thread_id: 'host-parent',
};

const T0 = '2024-01-01T00:00:00.000Z';
const T1 = '2024-01-01T00:00:01.000Z';

const stored = (chat: Pick<ContractDriver, 'messages'>, id: string) =>
  chat.messages().find((message) => message.id === id);

/**
 * The path to every `thread_id` or `parent_thread_id` key in a value. DOM
 * nodes are skipped: no message lives in one.
 */
function threadKeyPaths(
  value: unknown,
  path = '$',
  seen = new Set<object>()
): string[] {
  if (
    !value ||
    typeof value !== 'object' ||
    seen.has(value) ||
    (typeof Node !== 'undefined' && value instanceof Node)
  ) {
    return [];
  }
  seen.add(value);
  return Object.entries(value).flatMap(([key, child]) => [
    ...(key === 'thread_id' || key === 'parent_thread_id'
      ? [`${path}.${key}`]
      : []),
    ...threadKeyPaths(child, `${path}.${key}`, seen),
  ]);
}

/** Thread keys anywhere in the messages or in any recorded event. */
function threadKeysSeen(
  chat: Pick<ContractDriver, 'messages'>,
  events: EventRecorder
): string[] {
  return [
    ...threadKeyPaths(chat.messages(), 'messages'),
    ...events.events.flatMap((event, index) =>
      threadKeyPaths(event, `events[${index}](${event.type})`)
    ),
  ];
}

// @covers instance.send instance.messaging.addMessage instance.messaging.addMessageChunk
// @covers instance.messaging.upsertMessage instance.messaging.insertHistory
// @covers event.pre:send event.send event.pre:receive event.receive event.history:begin event.history:end
// @covers config.messaging.customSendMessage state.messages
describeShared('thread values a host sets', (makeDriver) => {
  it('stay unchanged on a sent request in pre:send, send, customSendMessage, and messages', async () => {
    const chat = await makeDriver();
    const events = recordEvents(chat, [
      BusEventType.PRE_SEND,
      BusEventType.SEND,
    ]);
    const started = await startSend(chat, {
      id: 'q1',
      input: { text: 'hello' },
      ...HOST_THREAD,
    });
    await finishSend(started);
    expect(
      events.of<BusEventPreSend>(BusEventType.PRE_SEND)[0].data
    ).toMatchObject(HOST_THREAD);
    expect(events.of<BusEventSend>(BusEventType.SEND)[0].data).toMatchObject(
      HOST_THREAD
    );
    expect(started.sent.request).toMatchObject(HOST_THREAD);
    expect(stored(chat, 'q1')).toMatchObject(HOST_THREAD);
  });

  it('stay unchanged on an added response in pre:receive, receive, and messages', async () => {
    const chat = await makeDriver();
    const events = recordEvents(chat, [
      BusEventType.PRE_RECEIVE,
      BusEventType.RECEIVE,
    ]);
    await act(() =>
      chat.messaging.addMessage(textResponse('Hi', 'r1', HOST_THREAD))
    );
    expect(
      events.of<BusEventPreReceive>(BusEventType.PRE_RECEIVE)[0].data
    ).toMatchObject(HOST_THREAD);
    expect(
      events.of<BusEventReceive>(BusEventType.RECEIVE)[0].data
    ).toMatchObject(HOST_THREAD);
    expect(stored(chat, 'r1')).toMatchObject(HOST_THREAD);
  });

  it('stay unchanged on a final_response chunk', async () => {
    const chat = await makeDriver();
    const events = recordEvents(chat, [BusEventType.RECEIVE]);
    await addChunk(chat, partialText('s1', 'item-1', 'Hel'));
    await addChunk(
      chat,
      finalChunk('s1', [textItem('Hello', 'item-1')], HOST_THREAD)
    );
    expect(
      events.of<BusEventReceive>(BusEventType.RECEIVE)[0].data
    ).toMatchObject(HOST_THREAD);
    expect(stored(chat, 's1')).toMatchObject(HOST_THREAD);
  });

  it('stay unchanged on a message written through upsertMessage', async () => {
    const chat = await makeDriver();
    await act(() =>
      chat.messaging.upsertMessage('u1', MessageState.COMPLETE, () =>
        textResponse('Done', 'u1', HOST_THREAD)
      )
    );
    expect(stored(chat, 'u1')).toMatchObject(HOST_THREAD);
  });

  it('stay unchanged on inserted history, in both history events and messages', async () => {
    const chat = await makeDriver();
    const events = recordEvents(chat, [
      BusEventType.HISTORY_BEGIN,
      BusEventType.HISTORY_END,
    ]);
    const history: HistoryItem[] = [
      {
        message: { id: 'q1', input: { text: 'hello' }, ...HOST_THREAD },
        time: T0,
      },
      { message: textResponse('hi', 'a1', HOST_THREAD), time: T1 },
    ];
    await act(() => chat.messaging.insertHistory(history));
    const [begin] = events.of<BusEventHistoryBegin>(BusEventType.HISTORY_BEGIN);
    const [end] = events.of<BusEventHistoryEnd>(BusEventType.HISTORY_END);
    for (const messages of [begin.messages, end.messages, chat.messages()]) {
      expect(messages).toEqual([
        expect.objectContaining({ id: 'q1', ...HOST_THREAD }),
        expect.objectContaining({ id: 'a1', ...HOST_THREAD }),
      ]);
    }
  });

  it('reach customSendMessage unchanged after a reply that carried context', async () => {
    const chat = await makeDriver();
    await act(() =>
      chat.messaging.addMessage(
        textResponse('Hi', 'r1', { context: { session: 'kept' } })
      )
    );
    const started = await startSend(chat, {
      id: 'q1',
      input: { text: 'hello' },
      ...HOST_THREAD,
    });
    await finishSend(started);
    expect(started.sent.request).toMatchObject(HOST_THREAD);
    expect(stored(chat, 'q1')).toMatchObject(HOST_THREAD);
  });
});

// @covers instance.send instance.messaging.addMessage instance.messaging.addMessageChunk
// @covers instance.messaging.upsertMessage instance.messaging.insertHistory
// @covers config.messaging.customSendMessage state.messages response-type.inline_error
describeShared('messages without thread values', (makeDriver) => {
  it('get none from the chat in messages or in any event', async () => {
    const chat = await makeDriver();
    const events = recordEvents(chat);
    await act(() =>
      chat.messaging.insertHistory([
        { message: { id: 'h1', input: { text: 'earlier' } }, time: T0 },
        { message: textResponse('before', 'h2'), time: T1 },
      ])
    );
    const typed = await startSend(chat, 'typed');
    await finishSend(typed);
    const built = await startSend(chat, { id: 'q2', input: { text: 'built' } });
    await finishSend(built);
    await act(() => chat.messaging.addMessage(textResponse('Added', 'r1')));
    await addChunk(chat, partialText('s1', 'item-1', 'Str'));
    await addChunk(chat, finalChunk('s1', [textItem('Streamed', 'item-1')]));
    await act(() =>
      chat.messaging.upsertMessage('u1', MessageState.COMPLETE, () =>
        textResponse('Upserted', 'u1')
      )
    );
    expect(chat.messages().map(({ id }) => id)).toEqual([
      'h1',
      'h2',
      typed.sent.request.id,
      'q2',
      'r1',
      's1',
      'u1',
    ]);
    expect(threadKeyPaths(typed.sent.request)).toEqual([]);
    expect(threadKeyPaths(built.sent.request)).toEqual([]);
    expect(threadKeysSeen(chat, events)).toEqual([]);
  });

  it('get none on the inline error the chat adds after a silent send fails', async () => {
    const chat = await makeDriver();
    const started = await startSend(chat, 'hello', { silent: true });
    await act(async () => {
      started.sent.reject('backend down');
      await started.done.catch((): void => undefined);
    });
    await waitFor(() => expect(chat.messages()).toHaveLength(2));
    expect(threadKeyPaths(chat.messages())).toEqual([]);
  });

  it('get none on the inline error the chat adds for a response with no output', async () => {
    const chat = await makeDriver();
    const events = recordEvents(chat, [
      BusEventType.PRE_RECEIVE,
      BusEventType.RECEIVE,
    ]);
    await act(() =>
      chat.messaging.addMessage({ id: 'no-output' } as Message as never)
    );
    await waitFor(() =>
      expect(events.of(BusEventType.RECEIVE)).toHaveLength(2)
    );
    expect(threadKeysSeen(chat, events)).toEqual([]);
  });
});

// @covers config.messaging.customLoadHistory config.messaging.customSendMessage
// @covers config.openChatByDefault state.messages
describe('thread values at startup', () => {
  contractSetup();

  it('stay unchanged on messages customLoadHistory returns, and none are added', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: {
        customSendMessage: backend.customSendMessage,
        customLoadHistory: async () => [
          {
            message: { id: 'q1', input: { text: 'hello' }, ...HOST_THREAD },
            time: T0,
          },
          { message: textResponse('hi', 'a1'), time: T1 },
        ],
      },
    });
    await waitFor(() =>
      expect(instance.state.get().messages.map(({ id }) => id)).toEqual([
        'q1',
        'a1',
      ])
    );
    const [request, response] = instance.state.get().messages;
    expect(request).toMatchObject(HOST_THREAD);
    expect(threadKeyPaths(response)).toEqual([]);
  });

  it('sends the welcome request with none', async () => {
    const backend = fakeBackend();
    await contractChat({
      openChatByDefault: true,
      messaging: { customSendMessage: backend.customSendMessage },
    });
    const welcome = await backend.next();
    expect(welcome.request.history?.is_welcome_request).toBe(true);
    expect(threadKeyPaths(welcome.request)).toEqual([]);
  });
});
