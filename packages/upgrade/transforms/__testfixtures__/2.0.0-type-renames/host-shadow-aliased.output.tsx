/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatUIInstance as AIChatInstance } from '@carbon/ai-chat';

interface ChatInstance {
  chat: AIChatInstance;
}

export function read(instance: ChatInstance): AIChatInstance {
  return instance.chat;
}
