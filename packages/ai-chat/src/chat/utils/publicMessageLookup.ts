/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { PublicChatState } from '../../types/instance/PublicChatState';

type PublicMessages = PublicChatState['messages'];

/** Each public message array's IDs. The array keeps its object until a message changes. */
const idsByMessages = new WeakMap<PublicMessages, ReadonlySet<string>>();

/** Whether public `messages` holds a message with this ID. */
function hasPublicMessage(
  messages: PublicMessages,
  messageID: string | undefined
): boolean {
  if (!messageID) {
    return false;
  }
  let ids = idsByMessages.get(messages);
  if (!ids) {
    ids = new Set(messages.map(({ id }) => id));
    idsByMessages.set(messages, ids);
  }
  return ids.has(messageID);
}

export { hasPublicMessage };
