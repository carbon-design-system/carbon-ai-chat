/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The message list looks up each row's view flags and passes them in, so a
 * row holds no store subscription. Options and buttons still look theirs up
 * with `useMessageItemFlags`. Both must find the same flags for every item.
 */

import React, { type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';

import { useMessageItemFlags } from '../hooks/useMessageItemFlags.js';
import {
  messageItemFlagsOf,
  selectMessageItemFlagLookup,
} from '../components-legacy/MessagesComponent.js';
import { bootChat, shutdownBootedChats } from './helpers/chat.js';
import { TestChatContext } from './helpers/context.js';
import { MessageResponseTypes } from '../../types/messaging/Messages.js';
import type { AppState } from '../../types/state/AppState.js';
import type { HistoryItem } from '../../types/messaging/History.js';

afterEach(shutdownBootedChats);

/** A transcript with text, nested and system items. */
const HISTORY = [
  {
    message: {
      id: 'mixed',
      output: {
        generic: [
          { response_type: MessageResponseTypes.TEXT, text: 'First' },
          {
            response_type: MessageResponseTypes.CARD,
            body: [{ response_type: MessageResponseTypes.TEXT, text: 'Card' }],
          },
          {
            response_type: MessageResponseTypes.CAROUSEL,
            items: [
              {
                response_type: MessageResponseTypes.CARD,
                body: [
                  { response_type: MessageResponseTypes.TEXT, text: 'Slide' },
                ],
              },
            ],
          },
          { response_type: MessageResponseTypes.SYSTEM, title: 'System' },
          { response_type: MessageResponseTypes.TEXT, text: 'Last' },
        ],
      },
    },
    time: new Date(Date.UTC(2026, 0, 1)).toISOString(),
  },
  {
    message: {
      id: 'system-only',
      output: {
        generic: [
          { response_type: MessageResponseTypes.SYSTEM, title: 'Divider' },
        ],
      },
    },
    time: new Date(Date.UTC(2026, 0, 2)).toISOString(),
  },
] as HistoryItem[];

it("finds each item's flags as useMessageItemFlags does", async () => {
  const { instance, serviceManager, store } = await bootChat({
    messaging: { skipWelcome: true, customSendMessage: async () => {} },
  });
  await instance.messaging.insertHistory(HISTORY);

  const loaded = store.getState();
  const { publicStateService } = serviceManager;
  const localIDs = Object.keys(loaded.allMessageItemsByID);
  // Every item the store draws gets its own flags, so a lookup under the wrong
  // ID finds another item's flags, not nothing.
  const storeItemIDs = [...publicStateService.messageItemIDsByLocalID(loaded)];
  // The state read here no longer lists the last message, so its plan differs
  // from the store's. A lookup that read the store's state instead would still
  // find flags for that message's items.
  const { messageIDs } = loaded.assistantMessageState;
  const droppedID = messageIDs[messageIDs.length - 1];
  const droppedLocalIDs = localIDs.filter(
    (localID) => loaded.allMessageItemsByID[localID].fullMessageID === droppedID
  );
  const state: AppState = {
    ...loaded,
    assistantMessageState: {
      ...loaded.assistantMessageState,
      messageIDs: loaded.assistantMessageState.messageIDs.filter(
        (id) => id !== droppedID
      ),
      localMessageIDs: loaded.assistantMessageState.localMessageIDs.filter(
        (localID) => !droppedLocalIDs.includes(localID)
      ),
    },
    view: {
      ...loaded.view,
      messageItemFlags: Object.fromEntries(
        storeItemIDs.map(([localID, itemID]) => [
          itemID,
          { messageID: localID, cannotDraw: { missing: [localID] } },
        ])
      ),
    },
  };
  const itemIDs = [...publicStateService.messageItemIDsByLocalID(state)];
  const flaggedStore = {
    getState: () => state,
    subscribe: () => () => {},
    dispatch: store.dispatch,
  };
  const wrapper = ({ children }: { children?: ReactNode }) => (
    <TestChatContext
      store={flaggedStore}
      serviceManager={{ publicStateService }}>
      {children}
    </TestChatContext>
  );
  const lookup = selectMessageItemFlagLookup(publicStateService)(state);

  const nested = localIDs.filter(
    (localID) =>
      loaded.allMessageItemsByID[localID].ui_state.nestedSourceIndex !==
      undefined
  );
  const system = localIDs.filter(
    (localID) =>
      loaded.allMessageItemsByID[localID].item.response_type ===
      MessageResponseTypes.SYSTEM
  );
  expect(nested.length).toBeGreaterThan(0);
  expect(system.length).toBe(2);
  expect(itemIDs.length).toBeGreaterThan(0);
  expect(droppedLocalIDs.length).toBeGreaterThan(0);
  droppedLocalIDs.forEach((localID) => {
    expect(publicStateService.messageItemIDOf(localID, loaded)).toBeDefined();
    expect(messageItemFlagsOf(lookup, localID)).toBeUndefined();
  });

  localIDs.forEach((localID) => {
    const { result } = renderHook(() => useMessageItemFlags(localID), {
      wrapper,
    });
    expect({ localID, flags: messageItemFlagsOf(lookup, localID) }).toEqual({
      localID,
      flags: result.current,
    });
  });
  // Every drawn item has flags, and finds its own.
  itemIDs.forEach(([localID]) => {
    expect(messageItemFlagsOf(lookup, localID)?.cannotDraw.missing).toEqual([
      localID,
    ]);
  });
});
