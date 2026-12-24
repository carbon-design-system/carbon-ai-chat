/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Each bounded scan looks a message's items up in the list's index, and falls back to the full
 * scan when a listed item is missing from the map. Both ways give the full scan's answer.
 */

import {
  messageLocalItemIDs,
  observeMessageScans,
  topLevelLocalIDsOf,
} from '../messageScans';
import { planStateMessageItems } from '../publicMessageItems';
import type { LocalMessageItem } from '../../../types/messaging/LocalMessageItem';
import {
  type Message,
  MessageResponseTypes,
} from '../../../types/messaging/Messages';
import type { AppStateMessages } from '../../../types/state/ChatMessagesState';

function text(id: string, messageID: string): LocalMessageItem {
  return {
    fullMessageID: messageID,
    item: { response_type: MessageResponseTypes.TEXT, text: id },
    ui_state: { id },
  };
}

/** Two messages, m1's two items apart in the list, and a card in m2 with a nested item. */
function state(missingListed = false): AppStateMessages {
  const card: LocalMessageItem = {
    fullMessageID: 'm2',
    item: { response_type: MessageResponseTypes.CARD, body: [] },
    ui_state: { id: 'card', bodyLocalMessageItemIDs: ['inCard'] },
  };
  return {
    allMessagesByID: {
      m1: { id: 'm1', output: { generic: [] } } as Message,
      m2: { id: 'm2', output: { generic: [] } } as Message,
    },
    allMessageItemsByID: {
      a: text('a', 'm1'),
      card,
      inCard: text('inCard', 'm2'),
      b: text('b', 'm1'),
    },
    assistantMessageState: {
      messageIDs: ['m1', 'm2'],
      localMessageIDs: missingListed
        ? ['a', 'gone', 'card', 'b']
        : ['a', 'card', 'b'],
    },
  } as unknown as AppStateMessages;
}

/** Runs `scan` and returns what it found, with the items the observer saw it visit. */
function observed<T>(scan: () => T) {
  let visited = 0;
  observeMessageScans({ onScan: (_, items) => (visited += items) });
  try {
    return { found: scan(), visited };
  } finally {
    observeMessageScans(undefined);
  }
}

describe('topLevelLocalIDsOf', () => {
  it('finds the listed IDs of a message from the index', () => {
    const { found, visited } = observed(() =>
      topLevelLocalIDsOf(state(), 'm1', 'test')
    );
    expect(found).toEqual(['a', 'b']);
    expect(visited).toBe(2);
  });

  it('scans the list when a listed item is missing', () => {
    const { found, visited } = observed(() =>
      topLevelLocalIDsOf(state(true), 'm1', 'test')
    );
    expect(found).toEqual(['a', 'b']);
    expect(visited).toBe(4);
  });
});

describe('messageLocalItemIDs', () => {
  it('finds the items of a message, nested ones too, from the index', () => {
    const { found, visited } = observed(() =>
      messageLocalItemIDs(state(), 'm2', 'test')
    );
    expect([...found]).toEqual(['card', 'inCard']);
    expect(visited).toBe(2);
  });

  it('scans every stored item when a listed item is missing', () => {
    const { found, visited } = observed(() =>
      messageLocalItemIDs(state(true), 'm2', 'test')
    );
    expect([...found].sort()).toEqual(['card', 'inCard']);
    expect(visited).toBe(4);
  });
});

describe('a listed item stored under a key other than its own ID', () => {
  // A chunk item without a stream ID is stored under the message's no-stream-id key.
  function keyed(missingListed: boolean): AppStateMessages {
    const slices = state(missingListed);
    const { b, ...items } = slices.allMessageItemsByID;
    const chunkKey = 'm1-__no_stream_id__';
    const order = slices.assistantMessageState.localMessageIDs.map((id) =>
      id === 'b' ? chunkKey : id
    );
    return {
      ...slices,
      allMessageItemsByID: { ...items, [chunkKey]: b },
      assistantMessageState: {
        ...slices.assistantMessageState,
        localMessageIDs: order,
      },
    } as AppStateMessages;
  }

  it.each([false, true])(
    'is found by its key (a listed item missing: %s)',
    (missingListed) => {
      const found = messageLocalItemIDs(keyed(missingListed), 'm1', 'test');
      expect(found).toContain('m1-__no_stream_id__');
    }
  );
});

describe('planStateMessageItems for one message', () => {
  it.each([false, true])(
    'plans what the whole plan has for that message (a listed item missing: %s)',
    (missingListed) => {
      const slices = state(missingListed);
      const whole = planStateMessageItems(slices).filter(
        (plan) => plan.local.fullMessageID === 'm1'
      );
      expect(planStateMessageItems(slices, ['m1'])).toEqual(whole);
    }
  );

  it("visits only that message's IDs, by index", () => {
    const { visited } = observed(() => planStateMessageItems(state(), ['m1']));
    expect(visited).toBe(2);
  });
});
