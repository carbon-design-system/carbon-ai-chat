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
  BusEventType,
  MessageState,
  type BusEventChunkUserDefinedResponse,
} from '../../../aiChatEntry';
import {
  addChunk,
  contractChat,
  contractSetup,
  deferred,
  finalChunk,
  handlerErrorLog,
  mainPanelText,
  partialUserDefined,
  responseOf,
  textItem,
  userDefinedItem,
} from '../helpers/contract';

const schedule = globalThis.setTimeout.bind(globalThis);
const cancel = globalThis.clearTimeout.bind(globalThis);

async function bounded<T>(work: Promise<T>, label: string): Promise<T> {
  let timer: ReturnType<typeof schedule>;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_resolve, reject) => {
        timer = schedule(
          () => reject(new Error(`${label} did not settle`)),
          5000
        );
      }),
    ]);
  } finally {
    cancel(timer);
  }
}

describe('public streamed callback writeback', () => {
  contractSetup();
  const handlerErrors = handlerErrorLog();

  it('ignores chunk edits, and neither waits for a held callback nor fails when it rejects', async () => {
    const entered = deferred();
    const release = deferred();
    const failure = new Error('Current chunk callback failed');
    const editErrors: unknown[] = [];
    const mount = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
    });
    const chunk = partialUserDefined('held-current', 'custom', {
      value: 'before',
    });
    const handler = {
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE as const,
      handler: async (
        event: BusEventChunkUserDefinedResponse
      ): Promise<void> => {
        expect(Object.isFrozen(event.data.messageItem)).toBe(true);
        expect(Object.isFrozen(event.data.chunk)).toBe(true);
        try {
          event.data.messageItem.user_defined.value = 'during';
        } catch (error) {
          editErrors.push(error);
        }
        entered.resolve();
        await release.promise;
        throw failure;
      },
    };
    mount.instance.on(handler);
    handlerErrors.watch();
    try {
      await bounded(addChunk(mount.instance, chunk), 'Chunk write');
      await bounded(entered.promise, 'Current chunk callback entry');
      expect(editErrors).toHaveLength(1);
      expect(editErrors[0]).toBeInstanceOf(TypeError);
      expect(
        mount.instance.state
          .get()
          .messages.find(({ id }) => id === 'held-current')
      ).toMatchObject({
        output: { generic: [{ user_defined: { value: 'before' } }] },
      });
      expect(chunk.partial_item.user_defined.value).toBe('before');
      await act(async () => {
        release.resolve();
      });
      await handlerErrors.expectLogged(
        BusEventType.CHUNK_USER_DEFINED_RESPONSE,
        failure
      );
      await addChunk(
        mount.instance,
        finalChunk('held-current', [
          textItem('Recovered after the rejected chunk'),
        ])
      );
      await waitFor(() =>
        expect(mainPanelText()).toContain('Recovered after the rejected chunk')
      );
    } finally {
      release.resolve();
      try {
        await act(() => mount.instance.messaging.stop());
      } finally {
        mount.instance.off(handler);
        await act(async () => mount.unmount());
      }
    }
  });

  it('lets a same-ID replacement land while an old chunk callback is still held', async () => {
    const entered = deferred();
    const release = deferred();
    const calls: string[] = [];
    const mount = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
    });
    const handler = {
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE as const,
      handler: async (
        event: BusEventChunkUserDefinedResponse
      ): Promise<void> => {
        const value = event.data.messageItem.user_defined.value;
        calls.push(String(value));
        if (value !== 'original') {
          return;
        }
        entered.resolve();
        await release.promise;
      },
    };
    mount.instance.on(handler);
    try {
      await addChunk(
        mount.instance,
        partialUserDefined('same-chunk', 'custom', { value: 'original' })
      );
      await bounded(entered.promise, 'Old chunk callback entry');
      await act(async () => {
        await mount.instance.messaging.removeMessages(['same-chunk']);
        await mount.instance.messaging.upsertMessage(
          'same-chunk',
          MessageState.STREAMING,
          () =>
            responseOf('same-chunk', [
              userDefinedItem('custom', { value: 'replacement' }),
              textItem('Current replacement content', 'caption'),
            ])
        );
      });
      await waitFor(() =>
        expect(mainPanelText()).toContain('Current replacement content')
      );
      await act(async () => {
        release.resolve();
      });
      expect(
        mount.instance.state
          .get()
          .messages.find(({ id }) => id === 'same-chunk')
      ).toMatchObject({
        output: {
          generic: [
            { user_defined: { value: 'replacement' } },
            { text: 'Current replacement content' },
          ],
        },
      });
      expect(mount.instance.state.get().status).toBe('streaming');
      await addChunk(
        mount.instance,
        partialUserDefined('fresh-chunk', 'custom', { value: 'clean' })
      );
      expect(calls).toEqual(['original', 'clean']);
      expect(mainPanelText()).toContain('Current replacement content');
    } finally {
      release.resolve();
      try {
        await act(() => mount.instance.messaging.stop());
      } finally {
        mount.instance.off(handler);
        await act(async () => mount.unmount());
      }
    }
  });

  it('lands a final chunk without waiting for a held chunk callback', async () => {
    const entered = deferred();
    const release = deferred();
    const mount = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
    });
    const handler = {
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE as const,
      handler: async (
        event: BusEventChunkUserDefinedResponse
      ): Promise<void> => {
        if (event.data.messageItem.user_defined.value !== 'held') {
          return;
        }
        entered.resolve();
        await release.promise;
      },
    };
    mount.instance.on(handler);
    try {
      await addChunk(
        mount.instance,
        partialUserDefined('held-chunk', 'custom', { value: 'held' })
      );
      await bounded(entered.promise, 'Held chunk callback entry');
      await bounded(
        addChunk(
          mount.instance,
          finalChunk('queued-chunk', [
            textItem('Final chunk beside the held callback', 'text'),
          ])
        ),
        'Final chunk'
      );
      expect(
        mount.instance.state
          .get()
          .messages.find(({ id }) => id === 'queued-chunk')
      ).toMatchObject({
        output: {
          generic: [{ text: 'Final chunk beside the held callback' }],
        },
      });
      await waitFor(() =>
        expect(mainPanelText()).toContain(
          'Final chunk beside the held callback'
        )
      );
    } finally {
      release.resolve();
      try {
        await act(() => mount.instance.messaging.stop());
      } finally {
        mount.instance.off(handler);
        await act(async () => mount.unmount());
      }
    }
  });
});
