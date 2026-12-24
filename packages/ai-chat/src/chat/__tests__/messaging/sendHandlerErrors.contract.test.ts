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
  OnErrorData,
  SendOptions,
} from '../../../aiChatEntry';
import {
  ContractDriver,
  DriverFactory,
  describeShared,
  deferred,
  finishSend,
  startSend,
} from '../helpers/contract';

type HandlerType = BusEventType.PRE_SEND | BusEventType.SEND;

/** What a send's promise settled with. */
type Outcome = { resolved: true } | { resolved: false; error: unknown };

/** A driver whose `onError` records each call. */
async function driverWithOnError(
  makeDriver: DriverFactory
): Promise<{ chat: ContractDriver; errors: OnErrorData[] }> {
  const errors: OnErrorData[] = [];
  const chat = await makeDriver({
    onError: (data) => {
      errors.push(data);
    },
  });
  return { chat, errors };
}

/** Adds a handler of the given type that throws for a request with this text. */
function throwFor(
  chat: ContractDriver,
  type: HandlerType,
  text: string,
  failure: unknown
) {
  chat.on({
    type,
    handler: (event: BusEventPreSend | BusEventSend) => {
      if (event.data.input.text === text) {
        throw failure;
      }
    },
  });
}

/** Sends and waits for the send to settle, recording how it settled. */
async function settle(
  chat: ContractDriver,
  text: string,
  options?: SendOptions
): Promise<Outcome> {
  let outcome: Outcome;
  await act(async () => {
    outcome = await chat.send(text, options).then(
      (): Outcome => ({ resolved: true }),
      (error: unknown): Outcome => ({ resolved: false, error })
    );
  });
  return outcome;
}

/** Spies on `console.error` for a case whose handler fails, so the log stays quiet. */
function quietErrors() {
  return vi.spyOn(console, 'error').mockImplementation(() => {});
}

// @covers instance.messaging.send event.pre:send state.status state.messages
// @covers config.messaging.customSendMessage config.onError
describeShared('a throwing pre:send handler', (makeDriver) => {
  it('rejects send() with the very error it throws, shows nothing, reports no onError, and calls no customSendMessage', async () => {
    const { chat, errors } = await driverWithOnError(makeDriver);
    const failure = new Error('handler failed');
    throwFor(chat, BusEventType.PRE_SEND, 'hello', failure);
    const log = quietErrors();
    try {
      const outcome = await settle(chat, 'hello');
      expect(outcome).toEqual({ resolved: false, error: failure });
      expect((outcome as { error: unknown }).error).toBe(failure);
      expect(chat.backend.requests).toHaveLength(0);
      expect(chat.messages()).toEqual([]);
      expect(chat.status()).toBe('ready');
      expect(errors).toEqual([]);
      // The gate logs the failure once, naming the event.
      expect(log).toHaveBeenCalledWith(
        expect.stringContaining('"pre:send"'),
        failure
      );
    } finally {
      log.mockRestore();
    }
  });

  it('sends the next queued message', async () => {
    const chat = await makeDriver();
    // A finished send first, so both sends below queue behind no hydration.
    await finishSend(await startSend(chat, 'warm up'));
    throwFor(chat, BusEventType.PRE_SEND, 'first', new Error('handler failed'));
    const log = quietErrors();
    try {
      let first: Promise<void>;
      let second: Promise<void>;
      await act(async () => {
        first = chat.send('first');
        // Vitest fails a run on a rejection still unhandled when its tick
        // ends; the assertion below awaits this one later.
        first.catch(() => {});
        second = chat.send('second');
      });
      await expect(first).rejects.toThrow('handler failed');
      const sent = await chat.backend.next();
      expect(sent.request.input.text).toBe('second');
      expect(chat.backend.texts()).toEqual(['warm up', 'second']);
      await finishSend({ sent, done: second });
      await waitFor(() => expect(chat.status()).toBe('ready'));
    } finally {
      log.mockRestore();
    }
  });

  it('adds no inline error response after a silent send', async () => {
    const chat = await makeDriver();
    throwFor(chat, BusEventType.PRE_SEND, 'hello', new Error('handler failed'));
    const log = quietErrors();
    try {
      await settle(chat, 'hello', { silent: true });
      expect(chat.messages()).toEqual([]);
    } finally {
      log.mockRestore();
    }
  });

  it('fails the send with a TypeError when it changes the message id', async () => {
    const chat = await makeDriver();
    chat.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        event.data.id = 'renamed';
      },
    });
    const outcome = await settle(chat, 'hello');
    expect(outcome.resolved).toBe(false);
    expect((outcome as { error: unknown }).error).toBeInstanceOf(TypeError);
    expect(chat.backend.requests).toHaveLength(0);
    expect(chat.messages()).toEqual([]);
  });

  it('resolves, shows nothing, and ignores its late rejection after clearConversation', async () => {
    const { chat, errors } = await driverWithOnError(makeDriver);
    await finishSend(await startSend(chat, 'warm up'));
    const gate = deferred();
    let entered = false;
    chat.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        if (event.data.input.text === 'first') {
          entered = true;
          return gate.promise;
        }
        return undefined;
      },
    });
    let outcome: Outcome;
    await act(async () => {
      chat.send('first').then(
        () => {
          outcome = { resolved: true };
        },
        (error) => {
          outcome = { resolved: false, error };
        }
      );
    });
    await waitFor(() => expect(entered).toBe(true));
    await act(() => chat.messaging.clearConversation());
    expect(chat.messages()).toEqual([]);
    const log = quietErrors();
    try {
      await act(async () => {
        gate.reject(new Error('late handler failure'));
      });
      await waitFor(() => expect(outcome).toEqual({ resolved: true }));
    } finally {
      log.mockRestore();
    }
    const next = await startSend(chat, 'after');
    await finishSend(next);
    expect(chat.backend.texts()).toEqual(['warm up', 'after']);
    expect(chat.messages().map((message) => message.id)).toEqual([
      next.sent.request.id,
    ]);
    expect(chat.status()).toBe('ready');
    expect(errors).toEqual([]);
  });
});

// @covers instance.send event.send config.messaging.customSendMessage
describeShared('a throwing send handler', (makeDriver) => {
  it('logs the error, and the message still goes out', async () => {
    const { chat, errors } = await driverWithOnError(makeDriver);
    const failure = new Error('handler failed');
    throwFor(chat, BusEventType.SEND, 'hello', failure);
    const log = quietErrors();
    try {
      const started = await startSend(chat, 'hello');
      expect(started.sent.request.input.text).toBe('hello');
      await finishSend(started);
      expect(chat.messages()).toHaveLength(1);
      expect(chat.messages()[0].history?.error_state).toBeUndefined();
      expect(errors).toEqual([]);
      expect(log).toHaveBeenCalledWith(
        expect.stringContaining('"send"'),
        failure
      );
    } finally {
      log.mockRestore();
    }
  });
});
