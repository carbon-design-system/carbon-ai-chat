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
  type BusEventChunkUserDefinedResponse,
  type OnErrorData,
} from '../../../aiChatEntry';
import {
  addChunk,
  contractChat,
  contractSetup,
  finalChunk,
  handlerErrorLog,
  partialUserDefined,
  textItem,
  textResponse,
  userDefinedItem,
} from '../helpers/contract';

describe('public legacy chunk callbacks', () => {
  contractSetup();
  const handlerErrors = handlerErrorLog();

  it('ignores chunk event edits, and isolates later host mutation from the streamed public value', async () => {
    const mount = await contractChat({ messaging: { skipWelcome: true } });
    const chunk = partialUserDefined('chunk-owned', 'item', {
      value: 'before',
    });
    let editError: unknown;
    const handler = (event: BusEventChunkUserDefinedResponse) => {
      if (event.data.messageItem.user_defined?.value === 'before') {
        try {
          event.data.messageItem.user_defined.value = 'after';
        } catch (error) {
          editError = error;
        }
      }
    };
    const listener = {
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE,
      handler,
    };
    mount.instance.on(listener);
    const item = () =>
      mount.instance.state
        .get()
        .messageItems.find((entry) => entry.messageID === 'chunk-owned').item;
    try {
      await addChunk(mount.instance, chunk);
      expect(editError).toBeInstanceOf(TypeError);
      expect(chunk.partial_item.user_defined.value).toBe('before');
      expect(item().user_defined.value).toBe('before');
      const retained = mount.instance.state.get();
      chunk.partial_item.user_defined.value = 'late host mutation';
      await addChunk(
        mount.instance,
        partialUserDefined('chunk-owned', 'item', { next: 'owned next chunk' })
      );
      expect(item().user_defined).toMatchObject({
        value: 'before',
        next: 'owned next chunk',
      });
      expect(
        retained.messageItems.find((entry) => entry.messageID === 'chunk-owned')
          .item.user_defined.value
      ).toBe('before');
      await addChunk(
        mount.instance,
        finalChunk('chunk-owned', [
          userDefinedItem('item', {
            value: 'before',
            next: 'owned next chunk',
          }),
        ])
      );
    } finally {
      mount.instance.off(listener);
      await act(async () => mount.unmount());
    }
  });

  it('logs an async falsy chunk rejection without failing addMessageChunk or raising a conversation error', async () => {
    const errors: OnErrorData[] = [];
    const mount = await contractChat({
      messaging: { skipWelcome: true },
      onError: (error) => {
        errors.push(error);
      },
    });
    const listener = {
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE,
      handler: async () => {
        throw false;
      },
    };
    mount.instance.on(listener);
    handlerErrors.watch();
    try {
      await addChunk(
        mount.instance,
        partialUserDefined('rejected-chunk', 'item', { value: 'before' })
      );
      await handlerErrors.expectLogged(
        BusEventType.CHUNK_USER_DEFINED_RESPONSE,
        false
      );
      expect(errors).toEqual([]);
      // The chunk was added, so its message is still streaming.
      expect(mount.instance.state.get().status).toBe('streaming');
      expect(mount.instance.state.get().error).toBeNull();
      mount.instance.off(listener);
      await addChunk(
        mount.instance,
        finalChunk('next-chunk', [textItem('Healthy later chunk', 'text')])
      );
      expect(
        mount.instance.state
          .get()
          .messages.find(({ id }) => id === 'next-chunk')
      ).toMatchObject({
        output: { generic: [{ text: 'Healthy later chunk' }] },
      });
    } finally {
      mount.instance.off(listener);
      await act(async () => mount.unmount());
    }
  });

  it('keeps a falsy chunk rejection out of each send that streams the chunk', async () => {
    const errors: OnErrorData[] = [];
    let calls = 0;
    const mount = await contractChat({
      messaging: {
        skipWelcome: true,
        customSendMessage: async (_request, _options, instance) => {
          calls += 1;
          const id = `rejected-send-${calls}`;
          await instance.messaging.addMessageChunk(
            partialUserDefined(id, 'item', { value: 'before' })
          );
          await instance.messaging.addMessageChunk(
            finalChunk(id, [userDefinedItem('item', { value: 'before' })])
          );
        },
      },
      onError: (error) => {
        errors.push(error);
      },
    });
    const listener = {
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE,
      handler: async () => {
        throw false;
      },
    };
    mount.instance.on(listener);
    handlerErrors.watch();
    try {
      for (const text of ['First send', 'Second send']) {
        await act(async () => {
          await expect(
            mount.instance.messaging.send(text)
          ).resolves.toBeUndefined();
        });
      }
      expect(calls).toBe(2);
      expect(errors).toEqual([]);
    } finally {
      mount.instance.off(listener);
      await act(async () => mount.unmount());
    }
  });

  it('finishes the later reply when a chunk callback fails, with nothing for the sender to catch', async () => {
    const errors: OnErrorData[] = [];
    const caught: unknown[] = [];
    const mount = await contractChat({
      messaging: {
        skipWelcome: true,
        customSendMessage: async (request, _options, instance) => {
          await instance.messaging
            .addMessageChunk(
              partialUserDefined('caught-chunk', 'item', { value: 'before' })
            )
            .catch((error): void => {
              caught.push(error);
            });
          await instance.messaging.addMessage({
            ...textResponse('Recovered by sender', 'caught-reply'),
            request_id: request.id,
          });
        },
      },
      onError: (error) => {
        errors.push(error);
      },
    });
    const listener = {
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE,
      handler: async () => {
        throw false;
      },
    };
    mount.instance.on(listener);
    handlerErrors.watch();
    try {
      await act(() =>
        mount.instance.messaging.send('Handle the callback failure')
      );
      expect(caught).toEqual([]);
      expect(errors).toEqual([]);
      expect(
        mount.instance.state
          .get()
          .messages.find(({ id }) => id === 'caught-reply')
      ).toMatchObject({
        output: { generic: [{ text: 'Recovered by sender' }] },
      });
      expect(mount.instance.state.get().status).not.toBe('error');
    } finally {
      mount.instance.off(listener);
      await act(async () => mount.unmount());
    }
  });
});
