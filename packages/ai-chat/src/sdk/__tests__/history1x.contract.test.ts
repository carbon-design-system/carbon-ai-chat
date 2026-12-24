/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cloneDeep from 'lodash-es/cloneDeep.js';

import { createChatSDK, migrateHistoryFrom1x, type HistoryItem } from '..';
import type { MessageResponse } from '../../types/messaging/Messages';
import backend from './fixtures/history-1x/backend.json';
import receive from './fixtures/history-1x/receive.json';
import stateMessages from './fixtures/history-1x/state-messages.json';

const FIXTURES: Array<[string, HistoryItem[]]> = [
  ['state-messages', stateMessages as unknown as HistoryItem[]],
  ['receive', receive as unknown as HistoryItem[]],
  ['backend', backend as unknown as HistoryItem[]],
];

/** The messages a headless chat holds after it loads the items. */
async function loadedMessages(items: HistoryItem[]) {
  const chat = await createChatSDK({
    messaging: { customLoadHistory: async () => items },
  });
  const { messages } = chat.state.get();
  chat.destroy();
  return messages;
}

// @covers sdk.config.messaging.customLoadHistory sdk.state.messages
describe('history saved by a 1.x chat, in the SDK', () => {
  it.each(FIXTURES)(
    'loads the %s fixture, leaving it as it was',
    async (_name, fixture) => {
      const before = cloneDeep(fixture);
      const messages = await loadedMessages(fixture);
      expect(messages.length).toBeGreaterThan(0);
      expect(fixture).toEqual(before);
      fixture.forEach((item) =>
        expect(Object.isFrozen(item.message)).toBe(false)
      );
    }
  );

  it.each(FIXTURES)(
    'ends in the same state when the host converts the %s fixture first',
    async (_name, fixture) => {
      expect(await loadedMessages(migrateHistoryFrom1x(fixture))).toEqual(
        await loadedMessages(fixture)
      );
    }
  );

  it('leaves request_id missing on a reply saved without one', async () => {
    const messages = await loadedMessages(backend as unknown as HistoryItem[]);
    const reply = messages.find((message) =>
      (message as MessageResponse).output?.generic?.some(
        (item) => item.response_type === 'option'
      )
    );
    expect(reply).toBeDefined();
    expect('request_id' in reply).toBe(false);
  });

  it('keeps a host field on a saved message', async () => {
    const messages = await loadedMessages(backend as unknown as HistoryItem[]);
    expect(messages).toContainEqual(expect.objectContaining({ my_ref: 'abc' }));
  });
});
