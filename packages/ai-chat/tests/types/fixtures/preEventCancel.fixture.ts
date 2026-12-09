/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. A handler cancels the action a
 * `pre:` event comes before through one optional `cancel` flag, and payloads written against the
 * older types, with no `cancel`, still compile.
 */

import {
  BusEventType,
  type BusEventHistoryPanelPreOpen,
  type BusEventHumanAgentPreEndChat,
  type BusEventHumanAgentPreReceive,
  type BusEventHumanAgentPreSend,
  type BusEventHumanAgentPreStartChat,
  type BusEventPreReceive,
  type BusEventPreReset,
  type BusEventPreSend,
  type BusEventViewChange,
  type BusEventViewPreChange,
} from '../../../src/aiChatEntry';

/** One confirm step fits every event that takes the shared flag. */
async function confirmFirst(event: { cancel?: boolean }) {
  await Promise.resolve();
  event.cancel = true;
}

export function cancelEach(
  send: BusEventPreSend,
  receive: BusEventPreReceive,
  restart: BusEventPreReset,
  agentReceive: BusEventHumanAgentPreReceive,
  agentSend: BusEventHumanAgentPreSend,
  view: BusEventViewPreChange,
  start: BusEventHumanAgentPreStartChat,
  end: BusEventHumanAgentPreEndChat
) {
  return Promise.all(
    [send, receive, restart, agentReceive, agentSend, view, start, end].map(
      confirmFirst
    )
  );
}

export function cancelHistoryOpen(event: BusEventHistoryPanelPreOpen) {
  return confirmFirst(event);
}

export function noCancelViewChange(
  pre: BusEventViewPreChange,
  notice: BusEventViewChange
) {
  // @ts-expect-error The old flag is gone; set cancel in view:pre:change.
  pre.cancelViewChange = true;
  // @ts-expect-error view:change can't reverse the view.
  notice.cancelViewChange = true;
}

export const olderPreReset: BusEventPreReset = {
  type: BusEventType.PRE_RESTART_CONVERSATION,
};

export const olderPreEndChat: BusEventHumanAgentPreEndChat = {
  type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
  endedByHumanAgent: false,
  preEndChatPayload: null,
  cancelEndChat: false,
};
