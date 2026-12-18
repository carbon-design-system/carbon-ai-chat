/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { Mock as VitestMock } from 'vitest';
import { act } from '@testing-library/react';

import {
  BusEvent,
  BusEventPreReceive,
  BusEventReceive,
  BusEventType,
  TypeAndHandler,
} from '../../../aiChatEntry';
import {
  ContractDriver,
  advance,
  contractChat,
  contractSetup,
  deferred,
  describeShared,
  finishSend,
  ids,
  pause,
  recordEvents,
  startSend,
  textResponse,
} from '../helpers/contract';

/** Adds a complete text response with the given ID, which fires pre:receive and receive. */
async function add(chat: ContractDriver, id: string): Promise<void> {
  await act(() => chat.messaging.addMessage(textResponse(id, id)));
}

/** The ID of each event's message, for events that carry one. */
function idsOf(handler: VitestMock): string[] {
  return handler.mock.calls.map(
    ([event]: [BusEventReceive | BusEventPreReceive]) => event.data.id
  );
}

// @covers instance.on
describeShared('on', (makeDriver) => {
  it('calls a handler with each event of its type', async () => {
    const chat = await makeDriver();
    const handler = vi.fn();
    chat.on({ type: BusEventType.RECEIVE, handler });
    await add(chat, 'r1');
    await add(chat, 'r2');
    expect(handler.mock.calls.map(([event]) => event.type)).toEqual([
      'receive',
      'receive',
    ]);
    expect(idsOf(handler)).toEqual(['r1', 'r2']);
  });

  it('registers every handler in an array', async () => {
    const chat = await makeDriver();
    const order: string[] = [];
    chat.on([
      { type: BusEventType.RECEIVE, handler: () => order.push('receive') },
      {
        type: BusEventType.PRE_RECEIVE,
        handler: () => order.push('pre:receive'),
      },
    ]);
    await add(chat, 'r1');
    expect(order).toEqual(['pre:receive', 'receive']);
  });

  it('runs the handlers for one type in the order they were added', async () => {
    const chat = await makeDriver();
    const order: string[] = [];
    chat.on({ type: BusEventType.RECEIVE, handler: () => order.push('first') });
    chat.on([
      { type: BusEventType.RECEIVE, handler: () => order.push('second') },
      { type: BusEventType.RECEIVE, handler: () => order.push('third') },
    ]);
    chat.once({
      type: BusEventType.RECEIVE,
      handler: () => order.push('once'),
    });
    chat.on({ type: BusEventType.RECEIVE, handler: () => order.push('last') });
    await add(chat, 'r1');
    expect(order).toEqual(['first', 'second', 'third', 'once', 'last']);
  });

  it('calls a handler added twice twice per event', async () => {
    const chat = await makeDriver();
    const handler = vi.fn();
    chat.on({ type: BusEventType.RECEIVE, handler });
    chat.on({ type: BusEventType.RECEIVE, handler });
    await add(chat, 'r1');
    expect(idsOf(handler)).toEqual(['r1', 'r1']);
  });

  it("doesn't call a handler for events of another type", async () => {
    const chat = await makeDriver();
    const onSend = vi.fn();
    const onReceive = vi.fn();
    chat.on([
      { type: BusEventType.SEND, handler: onSend },
      { type: BusEventType.RECEIVE, handler: onReceive },
    ]);
    await add(chat, 'r1');
    expect(onSend).not.toHaveBeenCalled();
    expect(onReceive).toHaveBeenCalledTimes(1);
    await finishSend(await startSend(chat, 'hello'));
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onReceive).toHaveBeenCalledTimes(1);
  });

  it('returns an object whose on, off, and once act on the same chat', async () => {
    const chat = await makeDriver();
    const order: string[] = [];
    const removed = vi.fn();
    chat
      .on({ type: BusEventType.RECEIVE, handler: () => order.push('on') })
      .on({ type: BusEventType.RECEIVE, handler: removed })
      .once({ type: BusEventType.RECEIVE, handler: () => order.push('once') })
      .off({ type: BusEventType.RECEIVE, handler: removed })
      .on({ type: BusEventType.RECEIVE, handler: () => order.push('last') });
    await add(chat, 'r1');
    await add(chat, 'r2');
    expect(order).toEqual(['on', 'once', 'last', 'on', 'last']);
    expect(removed).not.toHaveBeenCalled();
  });

  it('throws for a handler with no type', async () => {
    const chat = await makeDriver();
    expect(() =>
      chat.on({ type: undefined, handler: vi.fn() } as TypeAndHandler)
    ).toThrow();
  });

  it('skips an entry whose handler is not a function, and adds the rest', async () => {
    const chat = await makeDriver();
    const handler = vi.fn();
    expect(() =>
      chat.on([
        {
          type: BusEventType.RECEIVE,
          handler: 'not a function',
        } as unknown as TypeAndHandler,
        { type: BusEventType.RECEIVE, handler },
      ])
    ).not.toThrow();
    await add(chat, 'r1');
    expect(idsOf(handler)).toEqual(['r1']);
  });
});

// @covers instance.off
describeShared('off', (makeDriver) => {
  it('stops calling a handler', async () => {
    const chat = await makeDriver();
    const handler = vi.fn();
    chat.on({ type: BusEventType.RECEIVE, handler });
    await add(chat, 'r1');
    chat.off({ type: BusEventType.RECEIVE, handler });
    await add(chat, 'r2');
    expect(idsOf(handler)).toEqual(['r1']);
  });

  it('removes only the handler for the type it names', async () => {
    const chat = await makeDriver();
    const shared = vi.fn();
    const other = vi.fn();
    chat.on([
      { type: BusEventType.PRE_RECEIVE, handler: shared },
      { type: BusEventType.RECEIVE, handler: shared },
      { type: BusEventType.RECEIVE, handler: other },
    ]);
    chat.off({ type: BusEventType.RECEIVE, handler: shared });
    await add(chat, 'r1');
    expect(shared.mock.calls.map(([event]) => event.type)).toEqual([
      'pre:receive',
    ]);
    expect(idsOf(other)).toEqual(['r1']);
  });

  it('removes one registration of a handler added twice', async () => {
    const chat = await makeDriver();
    const handler = vi.fn();
    chat.on({ type: BusEventType.RECEIVE, handler });
    chat.on({ type: BusEventType.RECEIVE, handler });
    chat.off({ type: BusEventType.RECEIVE, handler });
    await add(chat, 'r1');
    expect(idsOf(handler)).toEqual(['r1']);
  });

  it('ignores a handler that was never added', async () => {
    const chat = await makeDriver();
    const handler = vi.fn();
    chat.on({ type: BusEventType.RECEIVE, handler });
    expect(() => {
      chat.off({ type: BusEventType.RECEIVE, handler: vi.fn() });
      chat.off({ type: BusEventType.SEND, handler: vi.fn() });
      chat.off({ type: BusEventType.PRE_RECEIVE, handler });
    }).not.toThrow();
    await add(chat, 'r1');
    expect(idsOf(handler)).toEqual(['r1']);
  });

  it('removes every handler in an array', async () => {
    const chat = await makeDriver();
    const first = vi.fn();
    const second = vi.fn();
    const kept = vi.fn();
    const handlers: TypeAndHandler[] = [
      { type: BusEventType.PRE_RECEIVE, handler: first },
      { type: BusEventType.RECEIVE, handler: second },
    ];
    chat.on([...handlers, { type: BusEventType.RECEIVE, handler: kept }]);
    chat.off(handlers);
    await add(chat, 'r1');
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
    expect(idsOf(kept)).toEqual(['r1']);
  });

  // `TypeAndHandler.handler` is required, but `main` treats a missing one as
  // "remove every handler of this type" (MAIN-NOTES M34).
  it('removes every handler of a type when given no handler', async () => {
    const chat = await makeDriver();
    const first = vi.fn();
    const second = vi.fn();
    const otherType = vi.fn();
    chat.on([
      { type: BusEventType.RECEIVE, handler: first },
      { type: BusEventType.RECEIVE, handler: second },
      { type: BusEventType.PRE_RECEIVE, handler: otherType },
    ]);
    chat.off({ type: BusEventType.RECEIVE } as TypeAndHandler);
    await add(chat, 'r1');
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
    expect(idsOf(otherType)).toEqual(['r1']);
  });

  it('removes a once handler given the function passed to once', async () => {
    const chat = await makeDriver();
    const handler = vi.fn();
    chat.once({ type: BusEventType.RECEIVE, handler });
    chat.off({ type: BusEventType.RECEIVE, handler });
    await add(chat, 'r1');
    await add(chat, 'r2');
    expect(handler).not.toHaveBeenCalled();
  });

  it('removes the on registration first for a function given to both on and once', async () => {
    const chat = await makeDriver();
    const handler = vi.fn();
    chat.on({ type: BusEventType.RECEIVE, handler });
    chat.once({ type: BusEventType.RECEIVE, handler });
    chat.off({ type: BusEventType.RECEIVE, handler });
    await add(chat, 'r1');
    await add(chat, 'r2');
    expect(idsOf(handler)).toEqual(['r1']);
  });

  it('removes the on registration first even when once came first', async () => {
    const chat = await makeDriver();
    const handler = vi.fn();
    chat.once({ type: BusEventType.RECEIVE, handler });
    chat.on({ type: BusEventType.RECEIVE, handler });
    chat.off({ type: BusEventType.RECEIVE, handler });
    await add(chat, 'r1');
    await add(chat, 'r2');
    expect(idsOf(handler)).toEqual(['r1']);
  });
});

// @covers instance.once
describeShared('once', (makeDriver) => {
  it('calls a handler for the first event of its type only', async () => {
    const chat = await makeDriver();
    const handler = vi.fn();
    chat.once({ type: BusEventType.RECEIVE, handler });
    await add(chat, 'r1');
    await add(chat, 'r2');
    expect(idsOf(handler)).toEqual(['r1']);
  });

  it('calls a handler once when two events of its type fire back to back', async () => {
    const chat = await makeDriver();
    const handler = vi.fn();
    const every = vi.fn();
    chat.once({ type: BusEventType.RECEIVE, handler });
    chat.on({ type: BusEventType.RECEIVE, handler: every });
    await act(async () => {
      await Promise.all([
        chat.messaging.addMessage(textResponse('r1', 'r1')),
        chat.messaging.addMessage(textResponse('r2', 'r2')),
      ]);
    });
    expect(idsOf(every)).toEqual(['r1', 'r2']);
    expect(idsOf(handler)).toEqual(['r1']);
  });

  it('adds every handler in an array, each for one event of its own type', async () => {
    const chat = await makeDriver();
    const onPreReceive = vi.fn();
    const onReceive = vi.fn();
    chat.once([
      { type: BusEventType.PRE_RECEIVE, handler: onPreReceive },
      { type: BusEventType.RECEIVE, handler: onReceive },
    ]);
    await add(chat, 'r1');
    await add(chat, 'r2');
    expect(idsOf(onPreReceive)).toEqual(['r1']);
    expect(idsOf(onReceive)).toEqual(['r1']);
  });

  it('calls a handler given to once and to on for each registration', async () => {
    const chat = await makeDriver();
    const handler = vi.fn();
    chat.on({ type: BusEventType.RECEIVE, handler });
    chat.once({ type: BusEventType.RECEIVE, handler });
    await add(chat, 'r1');
    await add(chat, 'r2');
    expect(idsOf(handler)).toEqual(['r1', 'r1', 'r2']);
  });
});

// @covers instance.on instance.off
describeShared('handlers while an event runs', (makeDriver) => {
  it('calls a handler added during an event from the next event on', async () => {
    const chat = await makeDriver();
    const added = vi.fn();
    chat.once({
      type: BusEventType.RECEIVE,
      handler: () => {
        chat.on({ type: BusEventType.RECEIVE, handler: added });
      },
    });
    await add(chat, 'r1');
    await add(chat, 'r2');
    expect(idsOf(added)).toEqual(['r2']);
  });

  it('still calls a handler removed during an event for that event, not the next', async () => {
    const chat = await makeDriver();
    const removed = vi.fn();
    chat.on([
      {
        type: BusEventType.RECEIVE,
        handler: () => {
          chat.off({ type: BusEventType.RECEIVE, handler: removed });
        },
      },
      { type: BusEventType.RECEIVE, handler: removed },
    ]);
    await add(chat, 'r1');
    await add(chat, 'r2');
    expect(idsOf(removed)).toEqual(['r1']);
  });

  it('waits for a pre:send handler’s promise before it fires send or calls customSendMessage', async () => {
    const chat = await makeDriver();
    const gate = deferred();
    const onSend = vi.fn();
    chat.on([
      { type: BusEventType.PRE_SEND, handler: () => gate.promise },
      { type: BusEventType.SEND, handler: onSend },
    ]);
    let done: Promise<void>;
    await act(async () => {
      done = chat.send('hello');
    });
    await pause();
    expect(onSend).not.toHaveBeenCalled();
    expect(chat.backend.requests).toHaveLength(0);
    await act(async () => {
      gate.resolve();
    });
    const sent = await chat.backend.next();
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(sent.request.input.text).toBe('hello');
    await finishSend({ sent, done });
  });

  it('doesn’t wait for a send handler’s promise before it calls customSendMessage', async () => {
    const chat = await makeDriver();
    chat.on({
      type: BusEventType.SEND,
      handler: () => new Promise<void>(() => {}),
    });
    const started = await startSend(chat, 'hello');
    expect(started.sent.request.input.text).toBe('hello');
    await finishSend(started);
    expect(chat.messages()).toHaveLength(1);
  });

  it('skips the later pre:receive handlers when one throws, and runs them all for the next', async () => {
    const chat = await makeDriver();
    const later = vi.fn();
    chat.once({
      type: BusEventType.PRE_RECEIVE,
      handler: () => {
        throw new Error('pre:receive failed');
      },
    });
    chat.on({ type: BusEventType.PRE_RECEIVE, handler: later });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      // The call rejects with the handler's error; the messaging specs cover
      // that, so it is only caught here.
      await act(async () => {
        await chat.messaging
          .addMessage(textResponse('r1', 'r1'))
          .catch((): void => undefined);
      });
    } finally {
      log.mockRestore();
    }
    expect(later).not.toHaveBeenCalled();
    await add(chat, 'r2');
    expect(idsOf(later)).toEqual(['r2']);
  });

  it('holds an event until the handlers for the earlier event of its type settle', async () => {
    const chat = await makeDriver();
    const gate = deferred();
    const seen: string[] = [];
    chat.on({
      type: BusEventType.PRE_RECEIVE,
      handler: async (event: BusEventPreReceive) => {
        seen.push(`start ${event.data.id}`);
        if (event.data.id === 'r1') {
          await gate.promise;
          seen.push('end r1');
        }
      },
    });
    let both: Promise<unknown>;
    await act(async () => {
      both = Promise.all([
        chat.messaging.addMessage(textResponse('r1', 'r1')),
        chat.messaging.addMessage(textResponse('r2', 'r2')),
      ]);
    });
    await pause();
    expect(seen).toEqual(['start r1']);
    await act(async () => {
      gate.resolve();
      await both;
    });
    expect(seen).toEqual(['start r1', 'end r1', 'start r2']);
    expect(ids(chat)).toEqual(['r1', 'r2']);
  });

  it("doesn't hold an event behind a pending handler of another type", async () => {
    const chat = await makeDriver();
    const gate = deferred();
    chat.on({ type: BusEventType.PRE_RECEIVE, handler: () => gate.promise });
    const events = recordEvents(chat, [
      BusEventType.PRE_SEND,
      BusEventType.SEND,
      BusEventType.RECEIVE,
    ]);
    let pending: Promise<void>;
    let added = false;
    await act(async () => {
      pending = chat.messaging.addMessage(textResponse('r1', 'r1'));
      pending.then(() => {
        added = true;
      });
    });
    const started = await startSend(chat, 'hello');
    await finishSend(started);
    // The send went all the way through while pre:receive is still held.
    expect(events.types()).toEqual(['pre:send', 'send']);
    expect(started.sent.request.input.text).toBe('hello');
    expect(added).toBe(false);
    await act(async () => {
      gate.resolve();
      await pending;
    });
    expect(events.types()).toEqual(['pre:send', 'send', 'receive']);
  });
});

// @covers instance.on
describeShared('a handler waiting on its own event type', (makeDriver) => {
  it('rejects the inner call after 10 seconds and skips its handlers', async () => {
    const chat = await makeDriver();
    vi.useFakeTimers();
    // Real timers come back inside the test, so cleanup never runs under fake
    // ones.
    try {
      let innerError: unknown;
      let innerSettled = false;
      const handler = vi.fn(async (event: BusEventPreReceive) => {
        if (event.data.id !== 'outer') {
          return undefined;
        }
        // After an await, as a check on a server would be, so the outer
        // event is already running when the inner one fires.
        await Promise.resolve();
        return chat.messaging.addMessage(textResponse('inner', 'inner')).then(
          () => {
            innerSettled = true;
          },
          (error) => {
            innerSettled = true;
            innerError = error;
          }
        );
      });
      chat.on({ type: BusEventType.PRE_RECEIVE, handler });
      let outer: Promise<void>;
      await act(async () => {
        outer = chat.messaging.addMessage(textResponse('outer', 'outer'));
      });
      await advance(9_000);
      expect(innerSettled).toBe(false);
      await advance(1_000);
      await act(() => outer);
      expect(innerError).toBeInstanceOf(Error);
      expect(idsOf(handler)).toEqual(['outer']);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('handler arguments', () => {
  contractSetup();

  // @covers instance.on
  it('passes the instance as the second argument', async () => {
    const { instance } = await contractChat({
      messaging: { customSendMessage: vi.fn() },
    });
    const handler = vi.fn<(...args: [BusEvent, unknown]) => void>();
    instance.on({ type: BusEventType.RECEIVE, handler });
    await act(() => instance.messaging.addMessage(textResponse('r1', 'r1')));
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler.mock.calls[0][1]).toBe(instance);
  });
});
