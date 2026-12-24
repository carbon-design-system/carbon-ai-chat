/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The public state's work for one `upsertMessage(STREAMING)` write doesn't grow with the
 * transcript. An upsert that rewrites a message already in the list, keeping its top-level items,
 * records which keys it changed, so `messages` and `messageItems` compare only that message. Each
 * case counts the fields projected and the messages compared for one write.
 */

import { EventBus } from '../../events/EventBus';
import { PublicStateService } from '../PublicStateService';
import type { ServiceManager } from '../ServiceManager';
import actions from '../../store/actions';
import { MessageState } from '../../../types/config/MessagingConfig';
import type { LocalMessageItem } from '../../../types/messaging/LocalMessageItem';
import {
  type GenericItem,
  type Message,
  type MessageResponse,
  MessageResponseTypes,
  type TextItem,
} from '../../../types/messaging/Messages';
import { sdkTestStore } from '../../__tests__/helpers/store';
import { withSDK } from '../../__tests__/helpers/publicContract';
import { observeMessageScans } from '../../utils/messageScans';
import type { ChatSDKHandle } from '../../handle';
import type { HistoryItem } from '../../../types/messaging/History';

const LIVE = 'live';

/** A chat whose transcript holds `prior` responses, with a listener that reads both message fields. */
function chatWith(prior: number) {
  const work: string[] = [];
  const store = sdkTestStore();
  const serviceManager = {
    store,
    eventBus: new EventBus(),
    instance: {},
  } as unknown as ServiceManager;
  const service = new PublicStateService(serviceManager, {
    onProject: (field) => work.push(`project ${field}`),
    onCompareMessage: (field) => work.push(`compare ${field}`),
  });
  serviceManager.publicStateService = service;

  const messages: Record<string, Message> = {};
  const items: Record<string, LocalMessageItem> = {};
  for (let index = 0; index < prior; index++) {
    const id = `response-${index}`;
    const item: TextItem = {
      response_type: MessageResponseTypes.TEXT,
      text: `Answer ${index}`,
    };
    messages[id] = { id, output: { generic: [item] } };
    items[`${id}-local`] = {
      fullMessageID: id,
      item,
      ui_state: { id: `${id}-local` },
    };
  }
  store.dispatch(
    actions.changeState({
      allMessagesByID: messages,
      allMessageItemsByID: items,
      assistantMessageState: {
        messageIDs: Object.keys(messages),
        localMessageIDs: Object.keys(items),
      },
    })
  );
  service.subscribe(() => {
    const { messages, messageItems } = service.get();
    return [messages, messageItems];
  });
  return { service, store, work };
}

/** Upserts the live response with these texts, one streamed text item each, as `upsertMessage(STREAMING)` does. */
function upsert(store: ReturnType<typeof sdkTestStore>, texts: string[]) {
  const message: MessageResponse = {
    id: LIVE,
    output: {
      generic: texts.map((text, index) => ({
        response_type: MessageResponseTypes.TEXT,
        text,
        streaming_metadata: { id: `item-${index}` },
      })),
    },
  };
  store.dispatch(
    actions.upsertMessage(message, true, undefined, {
      nativeMessageState: MessageState.STREAMING,
    })
  );
}

/** The work one upsert of the streaming response causes, after `prior` responses. */
function workForOneUpsert(prior: number) {
  const { service, store, work } = chatWith(prior);
  upsert(store, ['First']);
  upsert(store, ['First', 'Second']);
  upsert(store, ['First part', 'Second']);
  work.length = 0;

  upsert(store, ['First part and more', 'Second']);

  const state = service.get();
  const live = state.messages.find(({ id }) => id === LIVE) as MessageResponse;
  expect(live.output.generic.map((item) => (item as TextItem).text)).toEqual([
    'First part and more',
    'Second',
  ]);
  expect(state.messageItems).toHaveLength(prior + 2);
  return work;
}

describe('the work for one streamed upsert', () => {
  it('is the same after 10 and after 1,000 earlier messages', () => {
    const short = workForOneUpsert(10);
    const long = workForOneUpsert(1000);

    expect(long).toEqual(short);
    // Each field projects once, and `messages` compares the one message the upsert changed.
    expect(short.filter((step) => step === 'project messages')).toHaveLength(1);
    expect(short.filter((step) => step === 'compare messages')).toHaveLength(1);
    expect(
      short.filter((step) => step === 'project messageItems')
    ).toHaveLength(1);
    // The live response has two top-level items, and its item IDs depend on both.
    expect(
      short.filter((step) => step === 'compare messageItems')
    ).toHaveLength(2);
  });
});

/**
 * Items each scan visited during one write, by scan name. With `held`, the write puts a pause
 * between its two items, so the second waits behind it.
 */
async function scansForOneUpsert(prior: number, held = false) {
  const visited: Record<string, number> = {};
  await withSDK(async (handle: ChatSDKHandle) => {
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
    await handle.messaging.insertHistory(history);
    const write = (texts: string[], pauseAt = Infinity) =>
      handle.messaging.upsertMessage(LIVE, MessageState.STREAMING, () => {
        const generic: GenericItem[] = texts.map((text, index) => ({
          response_type: MessageResponseTypes.TEXT,
          text,
          streaming_metadata: { id: `item-${index}` },
        }));
        if (pauseAt < generic.length) {
          generic.splice(pauseAt, 0, {
            response_type: MessageResponseTypes.PAUSE,
            time: 1,
          } as GenericItem);
        }
        return { id: LIVE, output: { generic } };
      });
    await write(['First']);
    await write(['First', 'Second']);
    observeMessageScans({
      onScan: (scan, items) => {
        visited[scan] = (visited[scan] ?? 0) + items;
      },
    });
    try {
      await write(['First part', 'Second'], held ? 1 : Infinity);
    } finally {
      observeMessageScans(undefined);
    }
    expect(handle.state.get().messages).toHaveLength(prior + 1);
  });
  return visited;
}

describe('the scans for one streamed upsert', () => {
  it("scans only the message's own items", async () => {
    const short = await scansForOneUpsert(10);
    const long = await scansForOneUpsert(1000);

    // Every scan the write runs reports, so one left walking the transcript can't hide. The
    // pause filter runs only for a message held behind a pause, which this write isn't.
    expect(Object.keys(short).sort()).toEqual(
      [
        'error state',
        'event capture',
        'fan-out',
        'orphans',
        'previous items',
        'snapshot refs',
        'undrawable report',
      ].sort()
    );
    expect(long).toEqual(short);
  });

  it("scans only the message's own items while a pause holds the rest", async () => {
    const short = await scansForOneUpsert(10, true);
    const long = await scansForOneUpsert(1000, true);

    expect(short['pause filter']).toBeGreaterThan(0);
    expect(long).toEqual(short);
  });
});
