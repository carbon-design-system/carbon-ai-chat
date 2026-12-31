/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { waitFor } from '@testing-library/react';

import { BusEventType, type HistoryItem } from '../../../aiChatEntry';
import {
  contractChat,
  contractSetup,
  fakeBackend,
  textResponse,
} from '../helpers/contract';

const RESTORED: HistoryItem[] = [
  {
    message: { id: 'q1', input: { text: 'Restored question' } },
    time: '2024-01-01T00:00:00.000Z',
  },
  {
    message: textResponse('Restored answer', 'a1', { request_id: 'q1' }),
    time: '2024-01-01T00:00:01.000Z',
  },
];

// @covers event.history:load config.messaging.customLoadHistory state.messages
describe('history:load on the first load', () => {
  contractSetup();

  it('fires once the restored messages are in the state', async () => {
    const seen: string[][] = [];
    const backend = fakeBackend({ autoResolve: true });
    await contractChat({
      openChatByDefault: true,
      onBeforeRender: (instance) => {
        instance.on({
          type: BusEventType.HISTORY_LOAD,
          handler: () => {
            seen.push(instance.state.get().messages.map(({ id }) => id));
          },
        });
      },
      messaging: {
        customSendMessage: backend.customSendMessage,
        customLoadHistory: async () => RESTORED,
      },
    });
    await waitFor(() => expect(seen).toEqual([['q1', 'a1']]));
  });
});
