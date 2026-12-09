/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import * as AIChat from '@carbon/ai-chat';

export type Ref = AIChat.ChatUIInstance;
export const id = AIChat.PageObjectID.MAIN_PANEL;
export const optional = AIChat?.ErrorType;

export function local(AIChat: { ChatInstance: string }) {
  return AIChat.ChatInstance;
}
