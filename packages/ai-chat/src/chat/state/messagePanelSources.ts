/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Keeps each open panel opened from a message showing its source item as it
 * is now. The response, iframe, and citation panels each hold the item they
 * opened from; when a write replaces that item, the panel takes the new one.
 * A write keeps an item's local ID (`sdk/store/reducerUtils.ts`), so the ID
 * finds it again. Each panel also records the ID of its source message.
 * When that message is removed, the panel closes; the shell moves focus out
 * of it. When only the item is gone, or it is no longer the kind the panel
 * draws, the panel keeps what it had.
 */

import type { LocalMessageItem } from '../../types/messaging/LocalMessageItem';
import {
  type ButtonItem,
  type ConversationalSearchItem,
  type IFrameItem,
  MessageResponseTypes,
} from '../../types/messaging/Messages';
import type { ConversationState } from '../../types/state/AppState';
import type { ViewPartitionState } from '../../types/state/ViewPartitionState';

/** The current local item with `id`, if it belongs to the message `messageID`. */
function currentItem(
  after: ConversationState,
  id: string | undefined,
  messageID?: string
): LocalMessageItem | undefined {
  const item = id === undefined ? undefined : after.allMessageItemsByID[id];
  return item && (messageID === undefined || item.fullMessageID === messageID)
    ? item
    : undefined;
}

/**
 * Whether this write removed the message `messageID`. A message that was not
 * in `before` doesn't count, so a panel whose source is outside the message
 * list stays open.
 */
function isMessageRemoved(
  messageID: string | undefined,
  after: ConversationState,
  before: ConversationState
): boolean {
  return (
    messageID !== undefined &&
    Boolean(before.allMessagesByID[messageID]) &&
    !after.allMessagesByID[messageID]
  );
}

function followResponsePanel(
  panel: ViewPartitionState['responsePanelState'],
  after: ConversationState,
  before: ConversationState
): ViewPartitionState['responsePanelState'] {
  const opened = panel.localMessageItem;
  if (!panel.isOpen || !opened) {
    return panel;
  }
  if (isMessageRemoved(opened.fullMessageID, after, before)) {
    return { ...panel, isOpen: false };
  }
  const current = currentItem(after, opened.ui_state.id, opened.fullMessageID);
  return current && current !== opened && (current.item as ButtonItem).panel
    ? { ...panel, localMessageItem: current }
    : panel;
}

function followIFramePanel(
  panel: ViewPartitionState['iFramePanelState'],
  after: ConversationState,
  before: ConversationState
): ViewPartitionState['iFramePanelState'] {
  if (!panel.isOpen) {
    return panel;
  }
  if (isMessageRemoved(panel.sourceMessageID, after, before)) {
    return { ...panel, isOpen: false };
  }
  const item = currentItem(after, panel.sourceItemID)?.item as
    IFrameItem | undefined;
  return item &&
    item !== panel.messageItem &&
    item.response_type === MessageResponseTypes.IFRAME
    ? { ...panel, messageItem: item }
    : panel;
}

function followCitationPanel(
  panel: ViewPartitionState['viewSourcePanelState'],
  after: ConversationState,
  before: ConversationState
): ViewPartitionState['viewSourcePanelState'] {
  if (!panel.isOpen || panel.citationIndex === undefined) {
    return panel;
  }
  if (isMessageRemoved(panel.sourceMessageID, after, before)) {
    return { ...panel, isOpen: false };
  }
  const item = currentItem(after, panel.sourceItemID)?.item as
    ConversationalSearchItem | undefined;
  const citation =
    item?.response_type === MessageResponseTypes.CONVERSATIONAL_SEARCH
      ? item.citations?.[panel.citationIndex]
      : undefined;
  if (!citation) {
    return panel;
  }
  const relatedSearchResult = item.search_results?.[citation.search_result_idx];
  return citation === panel.citationItem &&
    relatedSearchResult === panel.relatedSearchResult
    ? panel
    : { ...panel, citationItem: citation, relatedSearchResult };
}

/**
 * Points each open panel opened from a message at its source item's current
 * version, and closes one whose source message was removed. Returns `state`
 * itself when no panel changes.
 */
function followMessagePanelSources(
  state: ViewPartitionState,
  after: ConversationState,
  before: ConversationState
): ViewPartitionState {
  if (
    before.allMessageItemsByID === after.allMessageItemsByID &&
    before.allMessagesByID === after.allMessagesByID
  ) {
    return state;
  }
  const responsePanelState = followResponsePanel(
    state.responsePanelState,
    after,
    before
  );
  const iFramePanelState = followIFramePanel(
    state.iFramePanelState,
    after,
    before
  );
  const viewSourcePanelState = followCitationPanel(
    state.viewSourcePanelState,
    after,
    before
  );
  return responsePanelState === state.responsePanelState &&
    iFramePanelState === state.iFramePanelState &&
    viewSourcePanelState === state.viewSourcePanelState
    ? state
    : {
        ...state,
        responsePanelState,
        iFramePanelState,
        viewSourcePanelState,
      };
}

export { followMessagePanelSources };
