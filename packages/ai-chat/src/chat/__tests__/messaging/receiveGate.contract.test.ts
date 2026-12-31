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
  BusEventPreReceive,
  BusEventReceive,
  BusEventType,
  MessageResponse,
  MessageState,
} from '../../../aiChatEntry';
import {
  ContractDriver,
  deferred,
  describeShared,
  ids,
  partialText,
  recordEvents,
  textResponse,
  textsOf,
} from '../helpers/contract';

/**
 * Waits a moment of real time. Handlers use it in place of `pause`, which
 * wraps `act` and would nest it inside the call that fired the handler.
 */
function handlerDelay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

/** One way a completed assistant message reaches the chat. */
type Path = [
  name: string,
  deliver: (chat: ContractDriver, message: MessageResponse) => Promise<void>,
];

/**
 * The three ways a message completes. The chunk path streams a partial first,
 * so the reply already shows when `pre:receive` fires.
 */
const PATHS: Path[] = [
  ['addMessage', (chat, message) => chat.messaging.addMessage(message)],
  [
    'the final chunk',
    async (chat, message) => {
      await chat.messaging.addMessageChunk(
        partialText(message.id, `${message.id}-item`, 'Partial ')
      );
      await chat.messaging.addMessageChunk({ final_response: message });
    },
  ],
  [
    'upsertMessage COMPLETE',
    (chat, message) =>
      chat.messaging.upsertMessage(
        message.id,
        MessageState.COMPLETE,
        () => message
      ),
  ],
];

/** Delivers a message, recording how the call settled. */
async function settle(
  chat: ContractDriver,
  deliver: Path[1],
  message: MessageResponse
): Promise<{ resolved: true } | { resolved: false; error: unknown }> {
  let outcome: { resolved: true } | { resolved: false; error: unknown };
  await act(async () => {
    outcome = await deliver(chat, message).then(
      () => ({ resolved: true as const }),
      (error: unknown) => ({ resolved: false as const, error })
    );
  });
  return outcome;
}

/** Spies on `console.error` for a case whose handler fails, so the log stays quiet. */
function quietErrors() {
  return vi.spyOn(console, 'error').mockImplementation(() => {});
}

// @covers event.pre:receive event.receive instance.messaging.addMessage
// @covers instance.messaging.addMessageChunk instance.messaging.upsertMessage
// @covers state.messages
describeShared('pre:receive on every completed message', (makeDriver) => {
  it.each(PATHS)(
    'keeps the message out and fires no receive when a handler cancels after an await, through %s',
    async (_name, deliver) => {
      const chat = await makeDriver();
      chat.on({
        type: BusEventType.PRE_RECEIVE,
        handler: async (event: BusEventPreReceive) => {
          await handlerDelay();
          event.cancel = true;
        },
      });
      const events = recordEvents(chat, [BusEventType.RECEIVE]);
      const outcome = await settle(chat, deliver, textResponse('No', 'r1'));
      expect(outcome).toEqual({ resolved: true });
      expect(ids(chat)).toEqual([]);
      expect(events.types()).toEqual([]);
    }
  );

  it.each(PATHS)(
    'keeps the message out and rejects with the very value a handler throws, through %s',
    async (_name, deliver) => {
      const chat = await makeDriver();
      const failure = new Error('pre:receive failed');
      chat.on({
        type: BusEventType.PRE_RECEIVE,
        handler: async () => {
          await handlerDelay();
          throw failure;
        },
      });
      const events = recordEvents(chat, [BusEventType.RECEIVE]);
      const log = quietErrors();
      try {
        const outcome = await settle(chat, deliver, textResponse('No', 'r1'));
        expect(outcome).toEqual({ resolved: false, error: failure });
        expect((outcome as { error: unknown }).error).toBe(failure);
        expect(ids(chat)).toEqual([]);
        expect(events.types()).toEqual([]);
      } finally {
        log.mockRestore();
      }
    }
  );

  it.each(
    PATHS.flatMap(([name, deliver]): [string, string, Path[1]][] => [
      [name, 'id', deliver],
      [name, 'request_id', deliver],
    ])
  )(
    'fails a call through %s with a TypeError when a handler changes %s',
    async (_name, field, deliver) => {
      const chat = await makeDriver();
      chat.on({
        type: BusEventType.PRE_RECEIVE,
        handler: (event: BusEventPreReceive) => {
          (event.data as unknown as Record<string, string>)[field] = 'changed';
        },
      });
      const events = recordEvents(chat, [BusEventType.RECEIVE]);
      const outcome = await settle(chat, deliver, textResponse('No', 'r1'));
      expect(outcome.resolved).toBe(false);
      expect((outcome as { error: unknown }).error).toBeInstanceOf(TypeError);
      expect(ids(chat)).toEqual([]);
      expect(events.types()).toEqual([]);
    }
  );
});

// @covers event.receive instance.messaging.addMessage
// @covers instance.messaging.addMessageChunk instance.messaging.upsertMessage
// @covers state.messages
describeShared('receive as a notice', (makeDriver) => {
  it.each(PATHS)(
    'changes nothing stored when a handler edits its data, through %s',
    async (_name, deliver) => {
      const chat = await makeDriver();
      const errors: unknown[] = [];
      chat.on({
        type: BusEventType.RECEIVE,
        handler: (event: BusEventReceive) => {
          try {
            (event.data.output.generic[0] as { text: string }).text = 'Edited';
          } catch (error) {
            // The data is frozen, so strict-mode code can't change it.
            errors.push(error);
          }
          try {
            (event.data as { history: object }).history = {};
          } catch (error) {
            errors.push(error);
          }
        },
      });
      await settle(chat, deliver, textResponse('Stored', 'r1'));
      expect(textsOf(chat, 'r1')).toEqual(['Stored']);
      expect(errors).toHaveLength(2);
      errors.forEach((error) => expect(error).toBeInstanceOf(TypeError));
    }
  );

  it.each(PATHS)(
    "doesn't hold the next message's pre:receive behind a receive handler that never settles, through %s",
    async (_name, deliver) => {
      const chat = await makeDriver();
      const stuck = deferred();
      chat.on([{ type: BusEventType.RECEIVE, handler: () => stuck.promise }]);
      const preReceived: string[] = [];
      chat.on({
        type: BusEventType.PRE_RECEIVE,
        handler: (event: BusEventPreReceive) => {
          preReceived.push(event.data.id);
        },
      });
      const first = await settle(chat, deliver, textResponse('First', 'r1'));
      const second = await settle(chat, deliver, textResponse('Second', 'r2'));
      expect(first).toEqual({ resolved: true });
      expect(second).toEqual({ resolved: true });
      expect(preReceived).toEqual(['r1', 'r2']);
      expect(ids(chat)).toEqual(['r1', 'r2']);
      stuck.resolve();
    }
  );
});
