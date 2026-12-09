/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';

import { ChatInstance, MessageState } from '../../../aiChatEntry';
import {
  FakeBackend,
  addChunk,
  contractChat,
  contractSetup,
  fakeBackend,
  finalChunk,
  finishSend,
  instanceSender,
  partialText,
  startSend,
  textItem,
  textResponse,
} from '../helpers/contract';

/** Runs a host call that changes chat state. */
async function host(call: () => unknown): Promise<void> {
  await act(async () => {
    await call();
  });
}

const activeResponseId = (instance: ChatInstance) =>
  instance.state.get().activeResponseId;

// @covers state.activeResponseId state.status instance.messaging.addMessage
// @covers instance.messaging.send instance.messaging.addMessageChunk
// @covers instance.messaging.removeMessages instance.messaging.stop
// @covers instance.messaging.failTurn instance.messaging.clearConversation
// @covers instance.messaging.restartConversation
describe('activeResponseId', () => {
  contractSetup();

  async function mount(): Promise<{
    instance: ChatInstance;
    backend: FakeBackend;
  }> {
    const backend = fakeBackend();
    const { instance } = await contractChat({
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    return { instance, backend };
  }

  /** Mounts and starts a send that stays in flight until the test settles it. */
  async function mountInTurn() {
    const { instance, backend } = await mount();
    const turn = await startSend(instanceSender(instance, backend), 'hello');
    const reply = (text: string, id: string) =>
      host(() =>
        instance.messaging.addMessage(
          textResponse(text, id, { request_id: turn.sent.request.id })
        )
      );
    return { instance, backend, turn, reply };
  }

  it('starts null', async () => {
    const { instance } = await mount();
    expect(activeResponseId(instance)).toBeNull();
  });

  it('stays null for a response added with no turn in flight', async () => {
    const { instance } = await mount();
    await host(() => instance.messaging.addMessage(textResponse('a', 'r1')));
    expect(activeResponseId(instance)).toBeNull();
  });

  it('names a reply of the turn in flight until the send settles', async () => {
    const { instance, turn, reply } = await mountInTurn();
    expect(activeResponseId(instance)).toBeNull();
    await reply('b', 'r1');
    expect(activeResponseId(instance)).toBe('r1');
    await finishSend(turn);
    expect(activeResponseId(instance)).toBeNull();
  });

  it('names a reply with no request_id while a send is in flight', async () => {
    const { instance, turn } = await mountInTurn();
    await host(() => instance.messaging.addMessage(textResponse('a', 'r1')));
    expect(activeResponseId(instance)).toBe('r1');
    await finishSend(turn);
    expect(activeResponseId(instance)).toBeNull();
  });

  it('moves to a later reply of the same turn', async () => {
    const { instance, reply } = await mountInTurn();
    await reply('a', 'r1');
    await reply('b', 'r2');
    expect(activeResponseId(instance)).toBe('r2');
  });

  it('names a streamed reply from its first chunk until the turn ends', async () => {
    const { instance, turn } = await mountInTurn();
    await addChunk(instance, partialText('stream-1', 'item-1', 'hi'));
    expect(activeResponseId(instance)).toBe('stream-1');
    await addChunk(
      instance,
      finalChunk('stream-1', [textItem('hi', 'item-1')])
    );
    expect(activeResponseId(instance)).toBe('stream-1');
    await finishSend(turn);
    expect(activeResponseId(instance)).toBeNull();
  });

  it('clears when the turn is stopped', async () => {
    const { instance } = await mountInTurn();
    await addChunk(instance, partialText('stream-1', 'item-1', 'hi'));
    expect(activeResponseId(instance)).toBe('stream-1');
    await host(() => instance.messaging.stop());
    expect(activeResponseId(instance)).toBeNull();
  });

  it('clears when the turn fails', async () => {
    const { instance, turn, reply } = await mountInTurn();
    turn.done.catch((): void => undefined);
    await reply('a', 'r1');
    expect(activeResponseId(instance)).toBe('r1');
    await host(() =>
      instance.messaging.failTurn({ error: { message: 'Stream closed' } })
    );
    expect(activeResponseId(instance)).toBeNull();
  });

  it('clears in the same update that sets status to error while a reply still streams', async () => {
    const { instance, turn } = await mountInTurn();
    turn.done.catch((): void => undefined);
    await addChunk(instance, partialText('stream-1', 'item-1', 'hi'));
    expect(activeResponseId(instance)).toBe('stream-1');
    const seen: [string, string | null][] = [];
    const stop = instance.state.subscribe(() => {
      const { status, activeResponseId: id } = instance.state.get();
      seen.push([status, id]);
    });
    await host(() =>
      instance.messaging.failTurn({ error: { message: 'Stream closed' } })
    );
    stop();
    expect(seen).toContainEqual(['error', null]);
    expect(seen.filter(([status, id]) => status === 'error' && id)).toEqual([]);
  });

  it('never names a late reply of a stopped turn during the next turn', async () => {
    const { instance, backend, turn } = await mountInTurn();
    await host(() => instance.messaging.stop());
    await act(async () => {
      turn.sent.resolve();
      await turn.done.catch((): void => undefined);
    });
    const second = await startSend(instanceSender(instance, backend), 'second');
    await host(() =>
      instance.messaging.addMessage(
        textResponse('late', 'a-late', { request_id: turn.sent.request.id })
      )
    );
    expect(activeResponseId(instance)).toBeNull();
    await host(() =>
      instance.messaging.addMessage(
        textResponse('b', 'b-reply', { request_id: second.sent.request.id })
      )
    );
    expect(activeResponseId(instance)).toBe('b-reply');
    await finishSend(second);
  });

  it('clears in the same update that sets status to ready', async () => {
    const { instance, turn, reply } = await mountInTurn();
    await reply('a', 'r1');
    const seen: [string, string | null][] = [];
    const stop = instance.state.subscribe(() => {
      const { status, activeResponseId: id } = instance.state.get();
      seen.push([status, id]);
    });
    await finishSend(turn);
    stop();
    expect(seen).toContainEqual(['ready', null]);
    expect(
      seen.filter(([status, id]) => (status === 'ready') !== (id === null))
    ).toEqual([]);
  });

  it('keeps the reply of a streaming turn while the next send waits in the queue', async () => {
    const { instance, backend, turn } = await mountInTurn();
    await addChunk(instance, partialText('a-reply', 'item-a', 'first'));
    let queued: Promise<void>;
    await host(() => {
      queued = instance.messaging.send('second');
    });
    expect(backend.requests).toHaveLength(1);
    expect(activeResponseId(instance)).toBe('a-reply');
    await addChunk(
      instance,
      finalChunk('a-reply', [textItem('first', 'item-a')])
    );
    await finishSend(turn);
    const second = await backend.next();
    expect(activeResponseId(instance)).toBeNull();
    await host(() =>
      instance.messaging.addMessage(
        textResponse('b', 'b-reply', { request_id: second.request.id })
      )
    );
    expect(activeResponseId(instance)).toBe('b-reply');
    await finishSend({ sent: second, done: queued });
  });

  it('never carries a reply with no request_id into the next queued turn', async () => {
    const { instance, backend, turn } = await mountInTurn();
    await host(() =>
      instance.messaging.addMessage(textResponse('a', 'a-reply'))
    );
    expect(activeResponseId(instance)).toBe('a-reply');
    let queued: Promise<void>;
    await host(() => {
      queued = instance.messaging.send('second');
    });
    const seen: (string | null)[] = [];
    const stop = instance.state.select(
      (state) => state.activeResponseId,
      (id) => seen.push(id)
    );
    await finishSend(turn);
    const second = await backend.next();
    stop();
    expect(seen).not.toContain('a-reply');
    expect(activeResponseId(instance)).toBeNull();
    await finishSend({ sent: second, done: queued });
  });

  it('never gives the ID back to an earlier turn’s reply that still streams', async () => {
    const { instance, backend, turn } = await mountInTurn();
    const upsertA = (text: string, state: MessageState) =>
      host(() =>
        instance.messaging.upsertMessage('a-reply', state, () =>
          textResponse(text, 'a-reply', { request_id: turn.sent.request.id })
        )
      );
    await upsertA('one', MessageState.STREAMING);
    expect(activeResponseId(instance)).toBe('a-reply');
    let queued: Promise<void>;
    await host(() => {
      queued = instance.messaging.send('second');
    });
    // An upsert stream doesn't hold the queue, so the next send starts while it streams.
    await finishSend(turn);
    const second = await backend.next();
    const seen: (string | null)[] = [];
    const stop = instance.state.select(
      (state) => state.activeResponseId,
      (id) => seen.push(id)
    );
    await upsertA('one two', MessageState.STREAMING);
    expect(activeResponseId(instance)).toBeNull();
    await host(() =>
      instance.messaging.addMessage(
        textResponse('b', 'b-reply', { request_id: second.request.id })
      )
    );
    await upsertA('one two three', MessageState.STREAMING);
    expect(activeResponseId(instance)).toBe('b-reply');
    await upsertA('one two three', MessageState.COMPLETE);
    stop();
    expect(seen).not.toContain('a-reply');
    await finishSend({ sent: second, done: queued });
  });

  it('clears when the named reply is removed, and names no other message', async () => {
    const { instance, reply } = await mountInTurn();
    await reply('a', 'r1');
    await reply('b', 'r2');
    await host(() => instance.messaging.removeMessages(['r1']));
    expect(activeResponseId(instance)).toBe('r2');
    await host(() => instance.messaging.removeMessages(['r2']));
    expect(activeResponseId(instance)).toBeNull();
  });

  it('clears on clearConversation', async () => {
    const { instance, reply } = await mountInTurn();
    await reply('a', 'r1');
    expect(activeResponseId(instance)).toBe('r1');
    await host(() => instance.messaging.clearConversation());
    expect(activeResponseId(instance)).toBeNull();
  });

  it('clears on restartConversation', async () => {
    const { instance, reply } = await mountInTurn();
    await reply('a', 'r1');
    expect(activeResponseId(instance)).toBe('r1');
    await host(() => instance.messaging.restartConversation());
    expect(activeResponseId(instance)).toBeNull();
  });
});
