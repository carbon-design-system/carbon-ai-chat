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
  BusEventHistoryLoad,
  BusEventHistoryPreLoad,
  BusEventType,
  ChatInstance,
  HistoryItem,
  Message,
  MessageResponse,
  OnErrorData,
  OnErrorType,
  ViewType,
} from '../../../aiChatEntry';
import {
  EventRecorder,
  contractChat,
  contractSetup,
  deferred,
  describeShared,
  fakeBackend,
  ids,
  outputTexts,
  pause,
  recordEvents,
  responseOf,
  textResponse,
  userDefinedItem,
} from '../helpers/contract';

const HISTORY_EVENTS = [
  BusEventType.HISTORY_PRE_LOAD,
  BusEventType.HISTORY_LOAD,
];

/** A user request as a history item. */
function historyRequest(id: string, text: string, time: string): HistoryItem {
  return { message: { id, input: { text } }, time };
}

/** A text response as a history item. */
function historyResponse(
  id: string,
  text: string,
  time: string,
  requestID?: string
): HistoryItem {
  return {
    message: textResponse(text, id, requestID ? { request_id: requestID } : {}),
    time,
  };
}

const T0 = '2024-01-01T00:00:00.000Z';
const T1 = '2024-01-01T00:00:01.000Z';
const T2 = '2024-01-01T00:00:02.000Z';

/** The texts of a response's text items. */
const texts = (message: Message) => outputTexts(message as MessageResponse);

const eventIDs = (event: BusEventHistoryPreLoad | BusEventHistoryLoad) =>
  event.messages.map(({ id }) => id);

/** A response's first text item, cast for a handler that edits it. */
const firstText = (message: Message) =>
  (message as { output: { generic: { text: string }[] } }).output.generic[0];

/** Waits a moment of real time, outside `act`, for a handler that awaits before it decides. */
const handlerDelay = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 10);
  });

/** Watches console.error, so a test can count the reports a failure makes. */
function watchConsoleErrors() {
  return vi.spyOn(console, 'error').mockImplementation(() => undefined);
}

/** Freezes the value and everything it holds, the way an immutable store does. */
function deepFrozen<T>(value: T): T {
  Object.values(value).forEach((child) => {
    if (child && typeof child === 'object') {
      deepFrozen(child);
    }
  });
  return Object.freeze(value);
}

// @covers instance.messaging.insertHistory event.history:pre:load
// @covers event.history:load state.messages
describeShared('insertHistory', (makeDriver) => {
  it('adds the items to an empty chat in order, stamped with their time', async () => {
    const chat = await makeDriver();
    await act(() =>
      chat.messaging.insertHistory([
        historyRequest('q1', 'hello', T0),
        historyResponse('a1', 'hi', T1, 'q1'),
      ])
    );
    const messages = chat.messages();
    expect(messages.map(({ id }) => id)).toEqual(['q1', 'a1']);
    expect(messages.map(({ history }) => history?.timestamp)).toEqual([
      Date.parse(T0),
      Date.parse(T1),
    ]);
    expect(messages[1]).toMatchObject({ request_id: 'q1' });
    expect(texts(messages[1])).toEqual(['hi']);
  });

  it('puts history before the messages already in the chat', async () => {
    const chat = await makeDriver();
    await act(() => chat.messaging.addMessage(textResponse('live', 'live')));
    await act(() =>
      chat.messaging.insertHistory([
        historyRequest('q1', 'hello', T0),
        historyResponse('a1', 'hi', T1, 'q1'),
      ])
    );
    expect(ids(chat)).toEqual(['q1', 'a1', 'live']);
  });

  it('puts a second batch before the first', async () => {
    const chat = await makeDriver();
    await act(() =>
      chat.messaging.insertHistory([historyResponse('a1', 'one', T1)])
    );
    await act(() =>
      chat.messaging.insertHistory([historyResponse('a0', 'zero', T0)])
    );
    expect(ids(chat)).toEqual(['a0', 'a1']);
  });

  it('adds frozen items as it adds unfrozen ones', async () => {
    const chat = await makeDriver();
    await act(() =>
      chat.messaging.insertHistory(
        deepFrozen([
          historyRequest('q1', 'hello', T0),
          historyResponse('a1', 'hi', T1, 'q1'),
        ])
      )
    );
    const messages = chat.messages();
    expect(messages.map(({ id }) => id)).toEqual(['q1', 'a1']);
    expect(messages.map(({ history }) => history?.timestamp)).toEqual([
      Date.parse(T0),
      Date.parse(T1),
    ]);
    expect(texts(messages[1])).toEqual(['hi']);
  });

  it('accepts items it was given in an earlier call', async () => {
    const chat = await makeDriver();
    const items = [historyResponse('a1', 'hi', T0)];
    await act(() => chat.messaging.insertHistory(items));
    const events = recordEvents(chat, HISTORY_EVENTS);
    await act(async () => {
      await expect(
        chat.messaging.insertHistory(items)
      ).resolves.toBeUndefined();
    });
    expect(events.types()).toEqual(['history:pre:load', 'history:load']);
    const [load] = events.of<BusEventHistoryLoad>(BusEventType.HISTORY_LOAD);
    expect(eventIDs(load)).toEqual(['a1']);
    expect(ids(chat)).toEqual(['a1']);
  });

  it('lists an ID inserted again once, at its first position, with the later content', async () => {
    const chat = await makeDriver();
    await act(() =>
      chat.messaging.insertHistory([
        historyRequest('q1', 'hello', T0),
        historyResponse('a1', 'hi', T1, 'q1'),
        historyRequest('q2', 'again', T2),
      ])
    );
    await act(() =>
      chat.messaging.insertHistory([
        historyRequest('q0', 'first', T0),
        historyRequest('q1', 'hello', T0),
        historyResponse('a1', 'hi there', T1, 'q1'),
      ])
    );
    expect(ids(chat)).toEqual(['q0', 'q1', 'a1', 'q2']);
    expect(texts(chat.messages()[2])).toEqual(['hi there']);
  });

  it('fires history:pre:load, then history:load, each with the items', async () => {
    const chat = await makeDriver();
    const events = recordEvents(chat, HISTORY_EVENTS);
    await act(() =>
      chat.messaging.insertHistory([
        historyRequest('q1', 'hello', T0),
        historyResponse('a1', 'hi', T1, 'q1'),
      ])
    );
    expect(events.types()).toEqual(['history:pre:load', 'history:load']);
    const [preLoad] = events.of<BusEventHistoryPreLoad>(
      BusEventType.HISTORY_PRE_LOAD
    );
    const [load] = events.of<BusEventHistoryLoad>(BusEventType.HISTORY_LOAD);
    expect(eventIDs(preLoad)).toEqual(['q1', 'a1']);
    expect(eventIDs(load)).toEqual(['q1', 'a1']);
  });

  it('shows an edit a history:pre:load handler makes after an await, and leaves the given item alone', async () => {
    const chat = await makeDriver();
    chat.on({
      type: BusEventType.HISTORY_PRE_LOAD,
      handler: async (event: BusEventHistoryPreLoad) => {
        await handlerDelay();
        firstText(event.messages[0]).text = 'edited';
      },
    });
    const events = recordEvents(chat, [BusEventType.HISTORY_LOAD]);
    const item = historyResponse('a1', 'original', T0);
    // A value the host keeps, shared with the stored copy.
    const keep = (): undefined => undefined;
    (firstText(item.message) as { onRender?: () => void }).onRender = keep;
    await act(() => chat.messaging.insertHistory([item]));
    const [load] = events.of<BusEventHistoryLoad>(BusEventType.HISTORY_LOAD);
    expect(texts(load.messages[0])).toEqual(['edited']);
    expect(texts(chat.messages()[0])).toEqual(['edited']);
    expect(texts(item.message)).toEqual(['original']);
    expect(Object.isFrozen(item.message)).toBe(false);
    expect(Object.isFrozen(firstText(item.message))).toBe(false);
    expect(Object.isFrozen(keep)).toBe(false);
  });

  it.each(['insertHistory', 'addMessage'] as const)(
    'settles %s without waiting for a userDefinedResponse handler that never settles, or failing when one throws',
    async (call) => {
      const chat = await makeDriver();
      const failure = new Error('Contract slot handler failure');
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      chat.on({
        type: BusEventType.USER_DEFINED_RESPONSE,
        handler: () => new Promise<void>(() => undefined),
      });
      chat.on({
        type: BusEventType.USER_DEFINED_RESPONSE,
        handler: () => {
          throw failure;
        },
      });
      const message = responseOf('u1', [
        userDefinedItem('u1-item', { kind: 'card' }),
      ]);
      try {
        await act(() =>
          call === 'insertHistory'
            ? chat.messaging.insertHistory([{ message, time: T0 }])
            : chat.messaging.addMessage(message)
        );
        expect(ids(chat)).toContain('u1');
        await pause();
        expect(logged).toHaveBeenCalledWith(
          expect.stringContaining(`"${BusEventType.USER_DEFINED_RESPONSE}"`),
          failure
        );
      } finally {
        logged.mockRestore();
      }
    }
  );

  it('adds nothing and fires no history:load when a history:pre:load handler cancels after an await', async () => {
    const chat = await makeDriver();
    await act(() => chat.messaging.addMessage(textResponse('live', 'live')));
    chat.on({
      type: BusEventType.HISTORY_PRE_LOAD,
      handler: async (event: BusEventHistoryPreLoad) => {
        await handlerDelay();
        event.cancel = true;
      },
    });
    const events = recordEvents(chat, HISTORY_EVENTS);
    await act(async () => {
      await expect(
        chat.messaging.insertHistory([historyResponse('a1', 'hi', T0)])
      ).resolves.toBeUndefined();
    });
    expect(events.types()).toEqual(['history:pre:load']);
    expect(ids(chat)).toEqual(['live']);
  });

  it('keeps a message added while a history:pre:load handler waits', async () => {
    const chat = await makeDriver();
    let releaseLoad: () => void;
    const held = new Promise<void>((resolve) => {
      releaseLoad = resolve;
    });
    let entered: () => void;
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    chat.on({
      type: BusEventType.HISTORY_PRE_LOAD,
      handler: async () => {
        entered();
        await held;
      },
    });
    let insert: Promise<void>;
    await act(async () => {
      insert = chat.messaging.insertHistory([historyResponse('a1', 'hi', T0)]);
      await started;
    });
    await act(() => chat.messaging.addMessage(textResponse('live', 'live')));
    await act(async () => {
      releaseLoad();
      await insert;
    });
    expect(ids(chat)).toEqual(['a1', 'live']);
  });

  it.each(['restartConversation', 'clearConversation'] as const)(
    'adds nothing to the new conversation when %s runs while a history:pre:load handler waits',
    async (reset) => {
      const chat = await makeDriver();
      const release = deferred();
      const started = deferred();
      const events = recordEvents(chat, HISTORY_EVENTS);
      chat.on({
        type: BusEventType.HISTORY_PRE_LOAD,
        handler: async (event: BusEventHistoryPreLoad) => {
          if (event.messages[0].id === 'old') {
            started.resolve();
            await release.promise;
          }
        },
      });
      let insert: Promise<void>;
      await act(async () => {
        insert = chat.messaging.insertHistory([
          historyResponse('old', 'from the old conversation', T0),
        ]);
        await started.promise;
      });
      await act(() => chat.messaging[reset]());
      await act(async () => {
        release.resolve();
        await expect(insert).resolves.toBeUndefined();
      });
      expect(events.types()).toEqual(['history:pre:load']);
      expect(ids(chat)).not.toContain('old');
      // The new conversation still takes its own history.
      await act(() =>
        chat.messaging.insertHistory([historyResponse('new', 'hi', T1)])
      );
      expect(ids(chat)).toContain('new');
      expect(ids(chat)).not.toContain('old');
    }
  );

  it('rejects with the value a history:pre:load handler throws, adds nothing, and logs it once', async () => {
    const chat = await makeDriver();
    const failure = new Error('history check failed');
    // Recorded first: a throw skips the handlers after it.
    const events = recordEvents(chat, HISTORY_EVENTS);
    chat.on({
      type: BusEventType.HISTORY_PRE_LOAD,
      handler: () => {
        throw failure;
      },
    });
    const consoleErrors = watchConsoleErrors();
    try {
      await act(async () => {
        await expect(
          chat.messaging.insertHistory([historyResponse('a1', 'hi', T0)])
        ).rejects.toBe(failure);
      });
      await pause();
      expect(
        consoleErrors.mock.calls.filter((call) => call.includes(failure))
      ).toHaveLength(1);
      expect(consoleErrors).toHaveBeenCalledWith(
        expect.stringContaining('"history:pre:load"'),
        failure
      );
    } finally {
      consoleErrors.mockRestore();
    }
    expect(events.types()).toEqual(['history:pre:load']);
    expect(ids(chat)).toEqual([]);
  });

  it('rejects with a TypeError, adding nothing, when a history:pre:load handler changes a message id', async () => {
    const chat = await makeDriver();
    chat.on({
      type: BusEventType.HISTORY_PRE_LOAD,
      handler: (event: BusEventHistoryPreLoad) => {
        event.messages[0].id = 'changed';
      },
    });
    const events = recordEvents(chat, HISTORY_EVENTS);
    await act(async () => {
      await expect(
        chat.messaging.insertHistory([historyResponse('a1', 'hi', T0)])
      ).rejects.toBeInstanceOf(TypeError);
    });
    expect(events.types()).toEqual(['history:pre:load']);
    expect(ids(chat)).toEqual([]);
  });

  it('keeps the list in history:pre:load fixed: a handler can edit messages but not add or remove them', async () => {
    const chat = await makeDriver();
    let addError: unknown;
    chat.on({
      type: BusEventType.HISTORY_PRE_LOAD,
      handler: (event: BusEventHistoryPreLoad) => {
        try {
          (event.messages as Message[]).push(textResponse('extra', 'x'));
        } catch (error) {
          addError = error;
        }
      },
    });
    await act(() =>
      chat.messaging.insertHistory([historyResponse('a1', 'hi', T0)])
    );
    expect(addError).toBeInstanceOf(TypeError);
    expect(ids(chat)).toEqual(['a1']);
  });

  it('fires history:load once the messages are in the state, with frozen messages a handler cannot change', async () => {
    const chat = await makeDriver();
    const seen: string[][] = [];
    let editError: unknown;
    chat.on({
      type: BusEventType.HISTORY_LOAD,
      handler: (event: BusEventHistoryLoad) => {
        seen.push(chat.messages().map(({ id }) => id));
        try {
          firstText(event.messages[1]).text = 'edited in the notice';
        } catch (error) {
          editError = error;
        }
      },
    });
    await act(() =>
      chat.messaging.insertHistory([
        historyRequest('q1', 'hello', T0),
        historyResponse('a1', 'hi', T1, 'q1'),
      ])
    );
    expect(seen).toEqual([['q1', 'a1']]);
    expect(editError).toBeInstanceOf(TypeError);
    expect(texts(chat.messages()[1])).toEqual(['hi']);
  });

  it('fires no pre:receive or receive for history items', async () => {
    const chat = await makeDriver();
    const events = recordEvents(chat, [
      BusEventType.PRE_RECEIVE,
      BusEventType.RECEIVE,
      ...HISTORY_EVENTS,
    ]);
    await act(() =>
      chat.messaging.insertHistory([historyResponse('a1', 'hi', T0)])
    );
    expect(events.types()).toEqual(['history:pre:load', 'history:load']);
  });

  it('leaves out a response marked history.silent', async () => {
    const chat = await makeDriver();
    const events = recordEvents(chat, [BusEventType.HISTORY_PRE_LOAD]);
    await act(() =>
      chat.messaging.insertHistory([
        historyResponse('a1', 'shown', T0),
        {
          message: textResponse('hidden', 'a2', { history: { silent: true } }),
          time: T1,
        },
        historyResponse('a3', 'shown too', T2),
      ])
    );
    expect(ids(chat)).toEqual(['a1', 'a3']);
    const [preLoad] = events.of<BusEventHistoryPreLoad>(
      BusEventType.HISTORY_PRE_LOAD
    );
    expect(eventIDs(preLoad)).toEqual(['a1', 'a3']);
  });

  it('does nothing for an empty list: no events, no change', async () => {
    const chat = await makeDriver();
    await act(() => chat.messaging.addMessage(textResponse('live', 'live')));
    const events = recordEvents(chat);
    await act(() => chat.messaging.insertHistory([]));
    expect(events.types()).toEqual([]);
    expect(ids(chat)).toEqual(['live']);
  });

  it('does not call customSendMessage', async () => {
    const chat = await makeDriver();
    await act(() =>
      chat.messaging.insertHistory([historyRequest('q1', 'hello', T0)])
    );
    expect(chat.backend.requests).toHaveLength(0);
    expect(chat.status()).toBe('ready');
  });
});

/** Mounts with a history loader and records history events from the start. */
async function mountWithHistory(
  customLoadHistory: (instance: ChatInstance) => Promise<HistoryItem[]>,
  {
    open = true,
    onError,
  }: { open?: boolean; onError?: (data: OnErrorData) => void } = {}
) {
  const backend = fakeBackend({ autoResolve: true });
  let events: EventRecorder;
  const { instance } = await contractChat({
    openChatByDefault: open,
    onError,
    onBeforeRender: (handed) => {
      events = recordEvents(handed, HISTORY_EVENTS);
    },
    messaging: {
      customSendMessage: backend.customSendMessage,
      customLoadHistory,
    },
  });
  return { instance, backend, events };
}

const stateIDs = (instance: ChatInstance) =>
  instance.getState().messages.map(({ id }) => id);

// @covers config.messaging.customLoadHistory event.history:pre:load
// @covers event.history:load state.messages state.status state.activeResponseId
describe('customLoadHistory at startup', () => {
  contractSetup();

  it('is not called while the main window is closed, then once with the instance when it opens', async () => {
    const calls: ChatInstance[] = [];
    const { instance, events } = await mountWithHistory(
      async (handed) => {
        calls.push(handed);
        return [historyResponse('a1', 'hi', T0)];
      },
      { open: false }
    );
    // A short wait to show the load hasn't started.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(calls).toHaveLength(0);
    expect(events.types()).toEqual([]);
    await act(() => instance.changeView(ViewType.MAIN_WINDOW));
    await waitFor(() => expect(stateIDs(instance)).toEqual(['a1']));
    expect(calls).toHaveLength(1);
    expect(calls[0]).toBe(instance);
  });

  it('makes its items the messages, fires the history events, and skips the welcome', async () => {
    const { instance, backend, events } = await mountWithHistory(async () => [
      historyRequest('q1', 'hello', T0),
      historyResponse('a1', 'hi', T1, 'q1'),
    ]);
    await waitFor(() =>
      expect(events.types()).toEqual(['history:pre:load', 'history:load'])
    );
    await waitFor(() => expect(stateIDs(instance)).toEqual(['q1', 'a1']));
    const [preLoad] = events.of<BusEventHistoryPreLoad>(
      BusEventType.HISTORY_PRE_LOAD
    );
    const [load] = events.of<BusEventHistoryLoad>(BusEventType.HISTORY_LOAD);
    expect(eventIDs(preLoad)).toEqual(['q1', 'a1']);
    expect(eventIDs(load)).toEqual(['q1', 'a1']);
    const state = instance.getState();
    expect(state.messages[1]).toMatchObject({ request_id: 'q1' });
    expect(state.activeResponseId).toBe('a1');
    expect(state.status).toBe('ready');
    expect(backend.requests).toHaveLength(0);
  });

  it('sends the welcome and fires no history events when it returns no items', async () => {
    const { instance, backend, events } = await mountWithHistory(
      async () => []
    );
    const welcome = await backend.next();
    expect(welcome.request.history?.is_welcome_request).toBe(true);
    await waitFor(() =>
      expect(stateIDs(instance)).toEqual([welcome.request.id])
    );
    expect(events.types()).toEqual([]);
  });

  it('reports a rejection to onError as HYDRATION, sets status error, and sends no welcome', async () => {
    const failure = new Error('history unavailable');
    const errors: OnErrorData[] = [];
    const { instance, backend, events } = await mountWithHistory(
      () => Promise.reject(failure),
      { onError: (data) => errors.push(data) }
    );
    await waitFor(() => expect(errors).toHaveLength(1));
    expect(errors[0]).toMatchObject({
      errorType: OnErrorType.HYDRATION,
      otherData: failure,
    });
    await waitFor(() => expect(instance.getState().status).toBe('error'));
    expect(instance.getState().messages).toEqual([]);
    expect(events.types()).toEqual([]);
    expect(backend.requests).toHaveLength(0);
  });

  it('shows an edit a history:pre:load handler makes after an await', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      openChatByDefault: true,
      onBeforeRender: (handed) => {
        handed.on({
          type: BusEventType.HISTORY_PRE_LOAD,
          handler: async (event: BusEventHistoryPreLoad) => {
            await handlerDelay();
            firstText(event.messages[0]).text = 'edited';
          },
        });
      },
      messaging: {
        customSendMessage: backend.customSendMessage,
        customLoadHistory: async () => [historyResponse('a1', 'original', T0)],
      },
    });
    await waitFor(() => expect(stateIDs(instance)).toEqual(['a1']));
    expect(texts(instance.getState().messages[0])).toEqual(['edited']);
    expect(backend.requests).toHaveLength(0);
  });

  it('sends the welcome, as with no history, when a history:pre:load handler cancels', async () => {
    const backend = fakeBackend({ autoResolve: true });
    let events: EventRecorder;
    const { instance } = await contractChat({
      openChatByDefault: true,
      onBeforeRender: (handed) => {
        events = recordEvents(handed, HISTORY_EVENTS);
        handed.on({
          type: BusEventType.HISTORY_PRE_LOAD,
          handler: async (event: BusEventHistoryPreLoad) => {
            await handlerDelay();
            event.cancel = true;
          },
        });
      },
      messaging: {
        customSendMessage: backend.customSendMessage,
        customLoadHistory: async () => [historyResponse('a1', 'hi', T0)],
      },
    });
    const welcome = await backend.next();
    expect(welcome.request.history?.is_welcome_request).toBe(true);
    await waitFor(() =>
      expect(stateIDs(instance)).toEqual([welcome.request.id])
    );
    expect(events.types()).toEqual(['history:pre:load']);
  });

  it('reports a history:pre:load throw to onError as HYDRATION, logs it once, and sends no welcome', async () => {
    const failure = new Error('history check failed');
    const errors: OnErrorData[] = [];
    const backend = fakeBackend({ autoResolve: true });
    const consoleErrors = watchConsoleErrors();
    try {
      const { instance } = await contractChat({
        openChatByDefault: true,
        onError: (data) => errors.push(data),
        onBeforeRender: (handed) => {
          handed.on({
            type: BusEventType.HISTORY_PRE_LOAD,
            handler: () => {
              throw failure;
            },
          });
        },
        messaging: {
          customSendMessage: backend.customSendMessage,
          customLoadHistory: async () => [historyResponse('a1', 'hi', T0)],
        },
      });
      await waitFor(() => expect(errors).toHaveLength(1));
      expect(errors[0]).toMatchObject({
        errorType: OnErrorType.HYDRATION,
        otherData: failure,
      });
      await waitFor(() => expect(instance.getState().status).toBe('error'));
      expect(instance.getState().messages).toEqual([]);
      expect(backend.requests).toHaveLength(0);
      expect(
        consoleErrors.mock.calls.filter((call) => call.includes(failure))
      ).toHaveLength(1);
    } finally {
      consoleErrors.mockRestore();
    }
  });

  it('is not called again on restart; the restart drops its items and sends the welcome', async () => {
    let calls = 0;
    const { instance, backend } = await mountWithHistory(async () => {
      calls += 1;
      return [historyResponse('a1', 'hi', T0)];
    });
    await waitFor(() => expect(stateIDs(instance)).toEqual(['a1']));
    await act(() => instance.messaging.restartConversation());
    expect(calls).toBe(1);
    expect(backend.requests).toHaveLength(1);
    const [welcome] = backend.requests;
    expect(welcome.request.history?.is_welcome_request).toBe(true);
    expect(stateIDs(instance)).toEqual([welcome.request.id]);
  });
});

// @covers state.wasLoadedFromBrowser
describe('state.wasLoadedFromBrowser', () => {
  contractSetup();

  it('is false on a fresh session and true when a remount restores it', async () => {
    const config = {
      openChatByDefault: true,
      messaging: { skipWelcome: true },
    };
    const first = await contractChat(config);
    expect(first.instance.getState().wasLoadedFromBrowser).toBe(false);
    first.unmount();
    const second = await contractChat(config);
    expect(second.instance.getState().wasLoadedFromBrowser).toBe(true);
  });
});
