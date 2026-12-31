/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { EventBus } from '../EventBus';
import { BusEvent, BusEventType } from '../../../types/events/eventBusTypes';
import type { ChatInstance } from '../../../types/instance/ChatInstance';
import type { EventBusHandler } from '../../../types/instance/EventHandlers';
import {
  controlTimeouts,
  deferred,
  nextTurn,
} from '../../__tests__/helpers/lifecycleControl';

// The gate, notice, and cleanup outcomes are a matrix of handler results that
// public tests reach only one event family at a time.

const instance = {} as ChatInstance;

type PreEvent = BusEvent & { cancel?: boolean };

function preEvent(): PreEvent {
  return { type: BusEventType.PRE_RECEIVE };
}

function busWith(...handlers: EventBusHandler[]) {
  const bus = new EventBus();
  handlers.forEach((handler) =>
    bus.on({ type: BusEventType.PRE_RECEIVE, handler })
  );
  return bus;
}

function errorLog() {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  spy.mockClear();
  return spy;
}

describe('gate', () => {
  it('returns accepted when no handler cancels', async () => {
    const bus = busWith(vi.fn());
    await expect(bus.gate(preEvent(), instance)).resolves.toEqual({
      kind: 'accepted',
    });
  });

  it('returns canceled when a handler sets cancel', async () => {
    const bus = busWith((event: PreEvent) => {
      event.cancel = true;
    });
    await expect(bus.gate(preEvent(), instance)).resolves.toEqual({
      kind: 'canceled',
    });
  });

  it('returns canceled when a handler sets cancel after an await', async () => {
    const bus = busWith(async (event: PreEvent) => {
      await nextTurn();
      event.cancel = true;
    });
    await expect(bus.gate(preEvent(), instance)).resolves.toEqual({
      kind: 'canceled',
    });
  });

  it('runs the later handlers after one sets cancel', async () => {
    const later = vi.fn();
    const bus = busWith((event: PreEvent) => {
      event.cancel = true;
    }, later);
    await bus.gate(preEvent(), instance);
    expect(later).toHaveBeenCalledTimes(1);
  });

  it('fails on a throw, with the thrown value itself', async () => {
    errorLog();
    const error = new Error('handler threw');
    const bus = busWith(() => {
      throw error;
    });
    const outcome = await bus.gate(preEvent(), instance);
    expect(outcome.kind).toBe('failed');
    expect(outcome.kind === 'failed' && outcome.error).toBe(error);
  });

  it('fails on a rejection, with the rejected value itself', async () => {
    errorLog();
    const reason = { code: 'not an Error' };
    const bus = busWith(() => Promise.reject(reason));
    const outcome = await bus.gate(preEvent(), instance);
    expect(outcome).toEqual({ kind: 'failed', error: reason });
    expect(outcome.kind === 'failed' && outcome.error).toBe(reason);
  });

  it('fails rather than cancels when a handler sets cancel and then throws', async () => {
    errorLog();
    const bus = busWith((event: PreEvent) => {
      event.cancel = true;
      throw new Error('after cancel');
    });
    const outcome = await bus.gate(preEvent(), instance);
    expect(outcome.kind).toBe('failed');
  });

  it('skips the later handlers after a failure', async () => {
    errorLog();
    const later = vi.fn();
    const bus = busWith(() => {
      throw new Error('first failed');
    }, later);
    await bus.gate(preEvent(), instance);
    expect(later).not.toHaveBeenCalled();
  });

  it('skips the later handlers after a rejection', async () => {
    errorLog();
    const later = vi.fn();
    const bus = busWith(
      () => Promise.reject(new Error('first rejected')),
      later
    );
    await bus.gate(preEvent(), instance);
    expect(later).not.toHaveBeenCalled();
  });

  it('logs a failure once, naming the event type', async () => {
    const log = errorLog();
    const error = new Error('handler threw');
    const bus = busWith(() => {
      throw error;
    });
    await bus.gate(preEvent(), instance);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('"pre:receive"'),
      error
    );
  });

  it('logs nothing for a cancel', async () => {
    const log = errorLog();
    const bus = busWith((event: PreEvent) => {
      event.cancel = true;
    });
    await bus.gate(preEvent(), instance);
    expect(log).not.toHaveBeenCalled();
  });

  it('returns canceled without running handlers when the action is already stale', async () => {
    const handler = vi.fn();
    const bus = busWith(handler);
    const outcome = await bus.gate(preEvent(), instance, () => false);
    expect(outcome).toEqual({ kind: 'canceled' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('returns canceled when the action goes stale while the handlers run', async () => {
    let current = true;
    const bus = busWith(async () => {
      await nextTurn();
      current = false;
    });
    const outcome = await bus.gate(preEvent(), instance, () => current);
    expect(outcome).toEqual({ kind: 'canceled' });
  });

  it('returns canceled when the action goes stale and then a handler fails', async () => {
    const log = errorLog();
    let current = true;
    const bus = busWith(async () => {
      await nextTurn();
      current = false;
      throw new Error('aborted');
    });
    const outcome = await bus.gate(preEvent(), instance, () => current);
    expect(outcome).toEqual({ kind: 'canceled' });
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('runs overlapping gates of one type in call order', async () => {
    const hold = deferred<void>();
    const order: string[] = [];
    const bus = busWith(async (event: PreEvent & { id?: string }) => {
      order.push(`start ${event.id}`);
      if (event.id === 'a') {
        await hold.promise;
      }
      order.push(`end ${event.id}`);
    });
    const first = bus.gate({ ...preEvent(), id: 'a' } as PreEvent, instance);
    const second = bus.gate({ ...preEvent(), id: 'b' } as PreEvent, instance);
    await nextTurn();
    expect(order).toEqual(['start a']);
    hold.resolve();
    await Promise.all([first, second]);
    expect(order).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  it('queues a gate of the same type that a handler starts synchronously', async () => {
    const order: string[] = [];
    let inner: Promise<unknown>;
    const bus = busWith(async (event: PreEvent & { id?: string }) => {
      order.push(`start ${event.id}`);
      if (event.id === 'outer') {
        inner = bus.gate({ ...preEvent(), id: 'inner' } as PreEvent, instance);
        await nextTurn();
      }
      order.push(`end ${event.id}`);
    });
    await bus.gate({ ...preEvent(), id: 'outer' } as PreEvent, instance);
    await inner;
    expect(order).toEqual([
      'start outer',
      'end outer',
      'start inner',
      'end inner',
    ]);
  });

  describe('behind a gate that never settles', () => {
    beforeEach(() => controlTimeouts());
    afterEach(() => vi.useRealTimers());

    it('fails after 10 seconds with the queue message', async () => {
      errorLog();
      const bus = busWith((event: PreEvent & { id?: string }) =>
        event.id === 'stuck' ? new Promise(() => undefined) : undefined
      );
      bus.gate({ ...preEvent(), id: 'stuck' } as PreEvent, instance);
      let outcome: Awaited<ReturnType<EventBus['gate']>>;
      bus.gate(preEvent(), instance).then((result) => {
        outcome = result;
      });
      await vi.advanceTimersByTimeAsync(9_999);
      expect(outcome).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      expect(outcome.kind).toBe('failed');
      expect(outcome.kind === 'failed' && outcome.error).toEqual(
        expect.objectContaining({
          message: expect.stringContaining('waited 10 seconds'),
        })
      );
    });
  });
  describe('when a handler waits for a gate of its own type', () => {
    beforeEach(() => controlTimeouts());
    afterEach(() => vi.useRealTimers());

    it('fails the inner gate after 10 seconds, and the outer one goes on', async () => {
      errorLog();
      let inner: Awaited<ReturnType<EventBus['gate']>>;
      const bus = busWith(async (event: PreEvent & { id?: string }) => {
        if (event.id === 'outer') {
          inner = await bus.gate(
            { ...preEvent(), id: 'inner' } as PreEvent,
            instance
          );
        }
      });
      let outer: Awaited<ReturnType<EventBus['gate']>>;
      bus
        .gate({ ...preEvent(), id: 'outer' } as PreEvent, instance)
        .then((result) => {
          outer = result;
        });
      await vi.advanceTimersByTimeAsync(9_999);
      expect(inner).toBeUndefined();
      expect(outer).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      expect(inner.kind).toBe('failed');
      expect(outer).toEqual({ kind: 'accepted' });
    });
  });
});

describe('notify', () => {
  it('calls every handler synchronously, in registration order', () => {
    const order: string[] = [];
    const bus = busWith(
      () => order.push('first'),
      () => order.push('second')
    );
    bus.notify(preEvent(), instance);
    expect(order).toEqual(['first', 'second']);
  });

  it('passes the event and the instance', () => {
    const handler = vi.fn();
    const bus = busWith(handler);
    const event = preEvent();
    bus.notify(event, instance);
    expect(handler).toHaveBeenCalledWith(event, instance);
  });

  it('calls every handler even when one throws', () => {
    errorLog();
    const later = vi.fn();
    const bus = busWith(() => {
      throw new Error('first failed');
    }, later);
    bus.notify(preEvent(), instance);
    expect(later).toHaveBeenCalledTimes(1);
  });

  it("doesn't wait for a handler that never settles", () => {
    const later = vi.fn();
    const bus = busWith(() => new Promise(() => undefined), later);
    expect(bus.notify(preEvent(), instance)).toBeUndefined();
    expect(later).toHaveBeenCalledTimes(1);
  });

  it("doesn't hold the next notice of its type behind a pending handler", () => {
    const handler = vi.fn(() => new Promise(() => undefined));
    const bus = busWith(handler);
    bus.notify(preEvent(), instance);
    bus.notify(preEvent(), instance);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('logs a throw with the event type', () => {
    const log = errorLog();
    const error = new Error('handler threw');
    const bus = busWith(() => {
      throw error;
    });
    bus.notify(preEvent(), instance);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('"pre:receive"'),
      error
    );
  });

  it('logs a rejection with the event type', async () => {
    const log = errorLog();
    const error = new Error('handler rejected');
    const bus = busWith(() => Promise.reject(error));
    bus.notify(preEvent(), instance);
    await nextTurn();
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('"pre:receive"'),
      error
    );
  });

  it('ignores cancel', () => {
    const later = vi.fn();
    const bus = busWith((event: PreEvent) => {
      event.cancel = true;
    }, later);
    bus.notify(preEvent(), instance);
    expect(later).toHaveBeenCalledTimes(1);
  });
});

describe('notifyAndWait', () => {
  it('calls every handler right away, and resolves once the last one settles', async () => {
    let release: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const later = vi.fn();
    const bus = busWith(() => held, later);
    let settled = false;
    const waiting = bus.notifyAndWait(preEvent(), instance).then(() => {
      settled = true;
    });
    expect(later).toHaveBeenCalledTimes(1);
    await nextTurn();
    expect(settled).toBe(false);
    release();
    await waiting;
    expect(settled).toBe(true);
  });

  it('resolves when a handler throws and another rejects, and logs each', async () => {
    const log = errorLog();
    const bus = busWith(
      () => {
        throw new Error('handler threw');
      },
      () => Promise.reject(new Error('handler rejected'))
    );
    await expect(
      bus.notifyAndWait(preEvent(), instance)
    ).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledTimes(2);
  });
});

describe('gateForCleanup', () => {
  beforeEach(() => controlTimeouts());
  afterEach(() => vi.useRealTimers());

  it('returns settled when the handlers settle, and ignores cancel', async () => {
    const later = vi.fn();
    const bus = busWith(async (event: PreEvent) => {
      event.cancel = true;
    }, later);
    await expect(bus.gateForCleanup(preEvent(), instance)).resolves.toBe(
      'settled'
    );
    expect(later).toHaveBeenCalledTimes(1);
  });

  it('lets a handler set the payload before it settles', async () => {
    const event = preEvent() as PreEvent & { payload?: string };
    const bus = busWith(async (busEvent: typeof event) => {
      await nextTurn();
      busEvent.payload = 'for the desk';
    });
    await bus.gateForCleanup(event, instance);
    expect(event.payload).toBe('for the desk');
  });

  it('returns timedOut after 5 seconds and logs it once, naming the event', async () => {
    const log = errorLog();
    const bus = busWith(() => new Promise(() => undefined));
    let outcome: string | undefined;
    bus.gateForCleanup(preEvent(), instance).then((result) => {
      outcome = result;
    });
    await vi.advanceTimersByTimeAsync(4_999);
    expect(outcome).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(outcome).toBe('timedOut');
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain('"pre:receive"');
  });

  it('bounds all the handlers together, not each one', async () => {
    errorLog();
    const slow = () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, 3_000);
      });
    const bus = busWith(slow, slow);
    let outcome: string | undefined;
    bus.gateForCleanup(preEvent(), instance).then((result) => {
      outcome = result;
    });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(outcome).toBe('timedOut');
  });

  it('returns failed on a throw, logs it once, and logs nothing more later', async () => {
    const log = errorLog();
    const error = new Error('handler threw');
    const bus = busWith(() => {
      throw error;
    });
    await expect(bus.gateForCleanup(preEvent(), instance)).resolves.toBe(
      'failed'
    );
    await vi.advanceTimersByTimeAsync(5_000);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('"pre:receive"'),
      error
    );
  });

  it('tells a handler that rejects with a string from a timeout', async () => {
    errorLog();
    const bus = busWith(() =>
      Promise.reject('The operation timed out after 5000ms')
    );
    await expect(bus.gateForCleanup(preEvent(), instance)).resolves.toBe(
      'failed'
    );
  });

  it('frees its event type when it times out, for a waiting gate and a new one', async () => {
    errorLog();
    const bus = busWith((event: PreEvent & { id?: string }) =>
      event.id === 'stuck' ? new Promise(() => undefined) : undefined
    );
    bus.gateForCleanup({ ...preEvent(), id: 'stuck' } as PreEvent, instance);
    const waiting = bus.gate(preEvent(), instance);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(waiting).resolves.toEqual({ kind: 'accepted' });
    await expect(bus.gate(preEvent(), instance)).resolves.toEqual({
      kind: 'accepted',
    });
  });

  it('never runs its handlers late, and keeps the queue order, when it times out behind a slow gate', async () => {
    errorLog();
    const slow = deferred<void>();
    const seen: string[] = [];
    const bus = busWith((event: PreEvent & { id?: string }) => {
      seen.push(event.id);
      return event.id === 'slow' ? slow.promise : undefined;
    });
    const fire = (id: string) => ({ ...preEvent(), id }) as PreEvent;
    bus.gate(fire('slow'), instance);
    const cleanup = bus.gateForCleanup(fire('cleanup'), instance);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(cleanup).resolves.toBe('timedOut');
    const next = bus.gate(fire('next'), instance);
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual(['slow']);
    slow.resolve();
    await expect(next).resolves.toEqual({ kind: 'accepted' });
    expect(seen).toEqual(['slow', 'next']);
  });

  it('calls none of its later handlers once it times out, so a newer fire reaches them first', async () => {
    errorLog();
    const slow = deferred<void>();
    const seen: string[] = [];
    const bus = busWith(
      (event: PreEvent & { id?: string }) => {
        seen.push(`first ${event.id}`);
        return event.id === 'cleanup' ? slow.promise : undefined;
      },
      (event: PreEvent & { id?: string }) => {
        seen.push(`second ${event.id}`);
      }
    );
    const fire = (id: string) => ({ ...preEvent(), id }) as PreEvent;
    const cleanup = bus.gateForCleanup(fire('cleanup'), instance);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(cleanup).resolves.toBe('timedOut');
    await bus.gate(fire('next'), instance);
    slow.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual(['first cleanup', 'first next', 'second next']);
  });

  it('logs nothing more when a timed-out handler rejects later', async () => {
    const log = errorLog();
    const late = deferred<void>();
    const bus = busWith(() => late.promise);
    const outcome = bus.gateForCleanup(preEvent(), instance);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(outcome).resolves.toBe('timedOut');
    late.reject(new Error('too late'));
    await vi.advanceTimersByTimeAsync(0);
    expect(log).toHaveBeenCalledTimes(1);
  });
});

describe('fireSync', () => {
  it('logs a handler that rejects, and still calls the others', async () => {
    const log = errorLog();
    const error = new Error('state handler failed');
    const later = vi.fn();
    const bus = busWith(() => Promise.reject(error), later);
    bus.fireSync(preEvent(), instance);
    expect(later).toHaveBeenCalledTimes(1);
    await nextTurn();
    expect(log).toHaveBeenCalledWith(expect.any(String), error);
  });
});
