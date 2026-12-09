/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ChatSDKHandlers } from '../index';
import {
  BusEventType,
  type BusEventPreSend,
} from '../../types/events/eventBusTypes';
import type { MessageRequest } from '../../types/messaging/Messages';
import { withSDK } from './helpers/publicContract';

/** Records each request the transport gets. */
function transport() {
  const sent: MessageRequest[] = [];
  return {
    sent,
    send: (request: MessageRequest) => {
      sent.push(request);
    },
  };
}

describe('SDK public pre:send gate', () => {
  it('resolves undefined and calls no transport when a handler cancels after an await', async () => {
    const backend = transport();
    await withSDK(async (sdk) => {
      const handler: ChatSDKHandlers = {
        type: BusEventType.PRE_SEND,
        handler: async (event: BusEventPreSend) => {
          await Promise.resolve();
          event.cancel = true;
        },
      };
      sdk.on(handler);
      await expect(sdk.messaging.send('Canceled')).resolves.toBeUndefined();
      expect(backend.sent).toEqual([]);
      expect(sdk.state.get().messages).toEqual([]);
      expect(sdk.state.get().status).toBe('ready');
    }, backend.send);
  });

  it('rejects with the very value a handler throws, and calls no transport', async () => {
    const backend = transport();
    const failure = new Error('Owned pre:send failure');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await withSDK(async (sdk) => {
        sdk.on({
          type: BusEventType.PRE_SEND,
          handler: () => {
            throw failure;
          },
        });
        const outcome = await sdk.messaging.send('Failed').then(
          () => 'resolved',
          (error: unknown) => error
        );
        expect(outcome).toBe(failure);
        expect(backend.sent).toEqual([]);
        expect(sdk.state.get().messages).toEqual([]);
        expect(sdk.state.get().status).toBe('ready');
      }, backend.send);
    } finally {
      log.mockRestore();
    }
  });

  it('rejects with a TypeError when a handler changes the message id', async () => {
    const backend = transport();
    await withSDK(async (sdk) => {
      sdk.on({
        type: BusEventType.PRE_SEND,
        handler: (event: BusEventPreSend) => {
          event.data.id = 'renamed';
        },
      });
      await expect(sdk.messaging.send('Renamed')).rejects.toBeInstanceOf(
        TypeError
      );
      expect(backend.sent).toEqual([]);
      expect(sdk.state.get().messages).toEqual([]);
    }, backend.send);
  });
});
