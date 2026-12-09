/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The view's flags react to every upsert that builds new copies of a message's items. That
 * reaction looks only at the upserted message's items and flags, so a streamed upsert does the
 * same flag work however long the transcript.
 */

import { bootChat, shutdownBootedChats } from '../../__tests__/helpers/chat';
import { viewActions } from '..';
import { observeMessageScans } from '../../../sdk/utils/messageScans';
import { MessageState } from '../../../types/config/MessagingConfig';
import { MessageResponseTypes } from '../../../types/messaging/Messages';
import type { HistoryItem } from '../../../types/messaging/History';

afterEach(shutdownBootedChats);

/** The scans the flag reaction runs. */
const FLAG_SCANS = ['flagged items', 'undrawable copies', 'plan one message'];

/** Items each flag scan visited during one streamed upsert, after `prior` responses. */
async function flagScansForOneUpsert(prior: number) {
  // Each run's chat stays up until the test ends, so each takes its own namespace.
  const { instance, store } = await bootChat({
    namespace: `flags-${prior}`,
    messaging: { skipWelcome: true, customSendMessage: async () => {} },
  });
  const history = Array.from({ length: prior }, (_, index) => ({
    message: {
      id: `response-${index}`,
      output: {
        generic: [
          { response_type: MessageResponseTypes.TEXT, text: `a${index}` },
        ],
      },
    },
    time: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
  })) as HistoryItem[];
  await instance.messaging.insertHistory(history);
  // A mounted list records each item it announced, so every earlier item has flags.
  store
    .getState()
    .assistantMessageState.localMessageIDs.forEach((localID) =>
      store.dispatch(viewActions.setMessageItemAnnounced(localID))
    );
  expect(Object.keys(store.getState().view.messageItemFlags)).toHaveLength(
    prior
  );
  const write = (texts: string[]) =>
    instance.messaging.upsertMessage('live', MessageState.STREAMING, () => ({
      id: 'live',
      output: {
        generic: texts.map((text, index) => ({
          response_type: MessageResponseTypes.TEXT,
          text,
          streaming_metadata: { id: `item-${index}` },
        })),
      },
    }));
  await write(['First']);
  await write(['First', 'Second']);

  const visited: Record<string, number> = {};
  observeMessageScans({
    onScan: (scan, items) => {
      if (FLAG_SCANS.includes(scan)) {
        visited[scan] = (visited[scan] ?? 0) + items;
      }
    },
  });
  try {
    await write(['First part', 'Second']);
  } finally {
    observeMessageScans(undefined);
  }
  return visited;
}

describe('the flag reaction to one streamed upsert', () => {
  it('is the same after 10 and after 1,000 earlier messages', async () => {
    const short = await flagScansForOneUpsert(10);
    const long = await flagScansForOneUpsert(1000);

    // The message's plan is made only when a flag needs it, so it may not run.
    expect(short).toHaveProperty(['flagged items']);
    expect(short).toHaveProperty(['undrawable copies']);
    expect(long).toEqual(short);
  });
});
