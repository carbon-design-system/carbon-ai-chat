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
  BusEventType,
  CancellationReason,
  ChatInstance,
  MessageResponse,
} from '../../../aiChatEntry.js';
import {
  FakeBackend,
  Sender,
  addChunk,
  contractChat,
  contractSetup,
  fakeBackend,
  outputTexts,
  partialText,
  recordEvents,
  startSend,
} from '../helpers/contract/index.js';

/** Sends through `messaging.send`, with the fake backend as `customSendMessage`. */
function messagingSender(instance: ChatInstance, backend: FakeBackend): Sender {
  return {
    send: (message, options) => instance.messaging.send(message, options),
    backend,
  };
}

/** A closed chat with no welcome request and a backend the test answers. */
async function stopChat() {
  const backend = fakeBackend();
  const { instance } = await contractChat({
    messaging: {
      skipWelcome: true,
      customSendMessage: backend.customSendMessage,
    },
  });
  return { instance, backend };
}

/** The text items of one stored response. */
function storedTexts(instance: ChatInstance, id: string): string[] {
  const message = instance
    .getState()
    .messages.find((value) => value.id === id) as MessageResponse;
  return outputTexts(message);
}

// @covers instance.messaging.stop event.stopStreaming export.aiChatEntry.CancellationReason
// @covers state.status state.messages
describe('messaging.stop', () => {
  contractSetup();

  it('fires stopStreaming, aborts a streaming send with STOP_STREAMING, and resolves without waiting for the host', async () => {
    const { instance, backend } = await stopChat();
    const started = await startSend(
      messagingSender(instance, backend),
      'hello'
    );
    await addChunk(instance, partialText('r1', 'a', 'Partial'));
    expect(instance.getState().status).toBe('streaming');
    const events = recordEvents(instance, [BusEventType.STOP_STREAMING]);

    await act(async () => {
      await expect(instance.messaging.stop()).resolves.toBeUndefined();
    });

    expect(events.events).toEqual([{ type: BusEventType.STOP_STREAMING }]);
    const { signal } = started.sent.options;
    expect(signal.aborted).toBe(true);
    expect(signal.reason).toBe(CancellationReason.STOP_STREAMING);
    // customSendMessage never settled, and the send still resolves.
    await act(async () => {
      await expect(started.done).resolves.toBeUndefined();
    });
    expect(instance.getState().status).toBe('ready');
    expect(storedTexts(instance, 'r1')).toEqual(['Partial']);
  });

  it('resolves at once with no turn, firing nothing and changing no state', async () => {
    const { instance } = await stopChat();
    const events = recordEvents(instance, [BusEventType.STOP_STREAMING]);
    const before = instance.state.get();

    await act(async () => {
      await expect(instance.messaging.stop()).resolves.toBeUndefined();
    });

    expect(events.events).toEqual([]);
    expect(instance.state.get()).toBe(before);
  });
});
