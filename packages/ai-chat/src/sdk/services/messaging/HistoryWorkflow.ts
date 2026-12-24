/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cloneDeep from 'lodash-es/cloneDeep.js';
import merge from 'lodash-es/merge.js';
import actions from '../../store/actions';
import {
  captureMessageOwnership,
  retainHistoryOwnership,
} from '../../store/messageOwnership';
import type { AppStateMessages } from '../../../types/state/ChatMessagesState';
import { BusEventType } from '../../../types/events/eventBusTypes';
import { isResponse } from '../../utils/messageUtils';
import type {
  HistoryItem,
  HistoryNote,
} from '../../../types/messaging/History';
import type { LoadedHistory } from '../../schema/historyToMessages';
import type { ServiceManager } from '../ServiceManager';

class HistoryWorkflow {
  constructor(private serviceManager: ServiceManager) {}

  /** Tells handlers the restored messages are in the store. */
  private notifyLoaded(history: LoadedHistory) {
    this.serviceManager.eventBus.notify(
      { type: BusEventType.HISTORY_LOAD, messages: history.messages },
      this.serviceManager.instance
    );
  }

  async insertHistory(messages: HistoryItem[]) {
    // The chat writes its defaults onto each message, which a frozen one can't take.
    const items = messages?.map((item) =>
      item && Object.isFrozen(item.message)
        ? { ...item, message: cloneDeep(item.message) }
        : item
    );

    const notes: { notes: HistoryNote[] } = {
      notes: [{ body: items }],
    };
    const { restartCount } = this.serviceManager;
    const history = await this.serviceManager.historyService.loadHistory(notes);

    // If no history was loaded, or a `history:pre:load` handler canceled, there's nothing to do. After a restart or a
    // clear while the handlers ran, these messages belong to the conversation it replaced.
    if (!history || this.serviceManager.restartCount !== restartCount) {
      return;
    }

    // Read after the load: a `history:pre:load` handler can wait, and messages added meanwhile must stay.
    // Inserting history into a chat that already has messages keeps their distance from the bottom.
    const scrollBottom =
      this.serviceManager.messageCoordinator.getMessagesScrollBottom();
    const state = this.serviceManager.store.getState();
    const ownership = captureMessageOwnership(this.serviceManager.store);

    // Merge the existing state on top of the new state (with the current state taking precedence over anything
    // that that's in the inserted state).
    const currentAppStateMessages: AppStateMessages = {
      allMessageItemsByID: state.allMessageItemsByID,
      allMessagesByID: state.allMessagesByID,
      assistantMessageState: state.assistantMessageState,
    };
    const inserted = history.messageHistory;
    const newAppStateMessages: AppStateMessages = merge(
      {},
      inserted,
      currentAppStateMessages
    );

    // A message inserted again appears once, at its first position, and takes the later call's content and items.
    const repeatedIDs = new Set(
      inserted.assistantMessageState.messageIDs.filter(
        (id) => state.allMessagesByID[id]
      )
    );
    const isRepeatedItem = (
      itemsByID: AppStateMessages['allMessageItemsByID'],
      localID: string
    ) => repeatedIDs.has(itemsByID[localID]?.fullMessageID);
    const currentLocalIDs =
      currentAppStateMessages.assistantMessageState.localMessageIDs;
    currentLocalIDs
      .filter((localID) => isRepeatedItem(state.allMessageItemsByID, localID))
      .forEach((localID) => {
        delete newAppStateMessages.allMessageItemsByID[localID];
      });
    inserted.assistantMessageState.localMessageIDs
      .filter((localID) =>
        isRepeatedItem(inserted.allMessageItemsByID, localID)
      )
      .forEach((localID) => {
        newAppStateMessages.allMessageItemsByID[localID] = merge(
          {},
          {
            [localID]: inserted.allMessageItemsByID[localID],
          }
        )[localID];
      });
    repeatedIDs.forEach((id) => {
      newAppStateMessages.allMessagesByID[id] = merge(
        {},
        {
          [id]: inserted.allMessagesByID[id],
        }
      )[id];
    });

    // Now make sure the message arrays are merged correctly.
    newAppStateMessages.assistantMessageState.messageIDs = [
      ...new Set([
        ...inserted.assistantMessageState.messageIDs,
        ...currentAppStateMessages.assistantMessageState.messageIDs,
      ]),
    ];
    newAppStateMessages.assistantMessageState.localMessageIDs = [
      ...inserted.assistantMessageState.localMessageIDs,
      ...currentLocalIDs.filter(
        (localID) => !isRepeatedItem(state.allMessageItemsByID, localID)
      ),
    ];

    this.serviceManager.store.dispatch(
      retainHistoryOwnership(
        actions.hydrateMessageHistory(
          newAppStateMessages,
          true,
          history.optionsSelected
        ),
        ownership
      )
    );

    // History messages are semantically COMPLETE — record so a later upsertMessage on
    // a historical id suppresses `pre:receive` / `receive`.
    const messageCoordinator = this.serviceManager.messageCoordinator;
    for (const historicalID of history.messageHistory.assistantMessageState
      .messageIDs) {
      const historicalMessage =
        history.messageHistory.allMessagesByID[historicalID];
      if (historicalMessage && isResponse(historicalMessage)) {
        messageCoordinator.markIncomingComplete(historicalID);
      }
    }

    const mergedIDs = newAppStateMessages.assistantMessageState.messageIDs;
    // The active response is simply the last message response in order (requests are ignored).
    const lastId =
      mergedIDs.length > 0 ? mergedIDs[mergedIDs.length - 1] : null;
    const lastMessage = lastId
      ? newAppStateMessages.allMessagesByID[lastId]
      : null;
    const activeResponseId =
      lastMessage && isResponse(lastMessage) ? lastMessage.id : null;

    this.serviceManager.store.dispatch(
      actions.setActiveResponseId(activeResponseId)
    );
    this.notifyLoaded(history);
    await this.serviceManager.messageCoordinator.createElementsForUserDefinedResponses(
      history.messageHistory
    );
    await this.serviceManager.messageCoordinator.replayFooterSlots(
      history.messageHistory
    );

    // Restore the scroll position.
    this.serviceManager.messageCoordinator.restoreMessagesScroll(scrollBottom);
  }

  async applyLoadedHistory(history: LoadedHistory): Promise<void> {
    const { serviceManager } = this;
    // User-defined response handlers read history from the store when their events fire.
    serviceManager.store.dispatch(
      actions.hydrateMessageHistory(
        history.messageHistory,
        false,
        history.optionsSelected
      )
    );
    const { messageIDs } = history.messageHistory.assistantMessageState;
    const lastId = messageIDs[messageIDs.length - 1];
    const lastMessage = lastId
      ? history.messageHistory.allMessagesByID[lastId]
      : null;
    serviceManager.store.dispatch(
      actions.setActiveResponseId(
        lastMessage && isResponse(lastMessage) ? lastMessage.id : null
      )
    );
    this.notifyLoaded(history);
    await serviceManager.actions.createElementsForUserDefinedResponses(
      history.messageHistory
    );
    await serviceManager.actions.replayFooterSlots(history.messageHistory);

    if (history.latestPanelLocalMessageItem) {
      serviceManager.messageCoordinator.openHistoryResponsePanel(
        history.latestPanelLocalMessageItem
      );
    }
  }
}

export { HistoryWorkflow };
